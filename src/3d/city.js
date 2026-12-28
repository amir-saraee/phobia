// The city below the heights realm: one square with a fountain, the avenue
// behind it, the streets, traffic and people, seen from five heights. Also the
// sky over it, so that hour, haze and windows always agree.
//
// City space: ground (road) at y = 0, pavements at y = PAVE. The player's
// building faces -z; the fountain stands at (0, PAVE, FOUNTAIN_Z).

import * as THREE from "three";
import { sceneQuality, texAniso } from "./renderer.js";
import { rng, makeGrassMaps } from "./textures.js";

const PAVE = 0.15;
const FOUNTAIN_Z = -47;
const SQ = { x0: -40, x1: 40, z0: -77, z1: -17 };
const PITCH = 66, HALF = 6, AVE = 10;      // street grid, half street, half avenue
const RIVER_ROW = 8;                       // the block row the river runs through
const BAY = 3.2, STOREY = 3.4, SHOP_H = 4.2;

// ---------- small helpers ----------
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Same rule as textures.js: each canvas is painted once per quality tier, and
// every caller gets fresh Texture objects over the shared image.
function bakedOnce(bake) {
  const cache = new Map();
  return (...args) => {
    const key = sceneQuality() + "|" + args.join(",");
    let tpl = cache.get(key);
    if (!tpl) { tpl = bake(...args); cache.set(key, tpl); }
    const out = {};
    for (const k in tpl) out[k] = tpl[k] && tpl[k].isTexture ? tpl[k].clone() : tpl[k];
    return out;
  };
}
function ctx2d(w, h = w) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  return c.getContext("2d", { willReadFrequently: true });
}
function asTex(g, srgb, repeat = true) {
  const t = new THREE.CanvasTexture(g.canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = texAniso();
  return t;
}
// Height (red channel) → tangent-space normals. A flat loop over typed arrays:
// the shared helper samples through closures and is five times slower at 512².
function normalTex(g, strength) {
  const W = g.canvas.width, H = g.canvas.height, src = g.getImageData(0, 0, W, H).data;
  const out = ctx2d(W, H), img = out.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const up = ((y + H - 1) % H) * W, dn = ((y + 1) % H) * W, row = y * W;
    for (let x = 0; x < W; x++) {
      const l = (x + W - 1) % W, r = (x + 1) % W;
      const nx = (src[(row + l) * 4] - src[(row + r) * 4]) * strength / 64;
      const ny = (src[(dn + x) * 4] - src[(up + x) * 4]) * strength / 64;
      const k = 127 / Math.sqrt(nx * nx + ny * ny + 1), i = (row + x) * 4;
      d[i] = 128 + nx * k; d[i + 1] = 128 + ny * k; d[i + 2] = 128 + k; d[i + 3] = 255;
    }
  }
  out.putImageData(img, 0, 0);
  return asTex(out, false);
}

// ---------- geometry builder ----------
// Everything static is appended here and drawn as one mesh per material.
class Geo {
  constructor(extra) { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.b = extra ? [] : null; this.nv = 0; }
  v(x, y, z, nx, ny, nz, u, v, c, b0 = 0, b1 = 0) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]);
    if (this.b) this.b.push(b0, b1);
    return this.nv++;
  }
  // Corners counter-clockwise from the front; uv = [u0, v0, u1, v1].
  quad(a, b, c, d, col, uv = null, n = null, ex = null, col2 = null) {
    if (!n) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
    }
    const [u0, v0, u1, v1] = uv || [0, 0, 1, 1], e0 = ex ? ex[0] : 0, e1 = ex ? ex[1] : 0, k = this.nv, t = col2 || col;
    this.v(a[0], a[1], a[2], n[0], n[1], n[2], u0, v0, col, e0, e1);
    this.v(b[0], b[1], b[2], n[0], n[1], n[2], u1, v0, col, e0, e1);
    this.v(c[0], c[1], c[2], n[0], n[1], n[2], u1, v1, t, e0, e1);
    this.v(d[0], d[1], d[2], n[0], n[1], n[2], u0, v1, t, e0, e1);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // Horizontal quad facing up. `uvs` = metres per texture repeat (world-locked).
  flat(x0, z0, x1, z1, y, col, uvs = 1, ex = null) {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, [x0 / uvs, -z1 / uvs, x1 / uvs, -z0 / uvs], [0, 1, 0], ex);
  }
  box(x0, y0, z0, x1, y1, z1, col, o = {}) {
    const s = o.uvs || 1, top = o.topCol || col, lo = o.lowCol || col;
    const w = (x1 - x0) / s, d = (z1 - z0) / s, h = (y1 - y0) / s;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], lo, [0, 0, w, h], [0, 0, 1], null, col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], lo, [0, 0, w, h], [0, 0, -1], null, col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], lo, [0, 0, d, h], [1, 0, 0], null, col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], lo, [0, 0, d, h], [-1, 0, 0], null, col);
    if (!o.noTop) this.flat(x0, z0, x1, z1, y1, top, s);
    if (o.bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], lo, [0, 0, w, d], [0, -1, 0]);
  }
  // Append a three.js geometry, transformed and coloured.
  add(g, m, col) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, k0 = this.nv, a = Geo._a, b = Geo._b;
    const nm = Geo._n.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      a.fromBufferAttribute(P, i).applyMatrix4(m); b.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.v(a.x, a.y, a.z, b.x, b.y, b.z, U ? U.getX(i) : 0, U ? U.getY(i) : 0, col);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(k0 + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.i.push(k0 + i);
  }
  // Upright cylinder / cone / tube between two points.
  tube(x0, y0, z0, x1, y1, z1, r0, r1, col, seg = 8) {
    const g = new THREE.CylinderGeometry(r1, r0, 1, seg, 1);
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), d = b.clone().sub(a), len = d.length() || 1e-3;
    const m = new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len)), new THREE.Vector3(1, len, 1));
    this.add(g, m, col); g.dispose();
  }
  ball(x, y, z, r, col, w = 10, h = 7, sy = 1) {
    const g = new THREE.SphereGeometry(r, w, h);
    this.add(g, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z), col); g.dispose();
  }
  get tris() { return this.i.length / 3; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    if (this.b) g.setAttribute("aB", new THREE.Float32BufferAttribute(this.b, 2));
    g.setIndex(this.nv > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}
Geo._a = new THREE.Vector3(); Geo._b = new THREE.Vector3(); Geo._n = new THREE.Matrix3();

// ---------- painted textures ----------
// Tileable fractal noise: clouds, water ripples and the grime on the ground.
const noiseTex = bakedOnce(() => {
  const S = 256, r = rng(77), out = new Uint8Array(S * S * 4);
  const layer = (cells) => { const a = new Float32Array(cells * cells); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const field = (oct0) => {
    const f = new Float32Array(S * S); let amp = 0.5, sum = 0;
    for (let o = 0; o < 5; o++, amp *= 0.55) {
      const n = oct0 << o, L = layer(n), st = n / S; sum += amp;
      for (let y = 0; y < S; y++) {
        const fy = y * st, y0 = fy | 0, y1 = (y0 + 1) % n; let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
        for (let x = 0; x < S; x++) {
          const fx = x * st, x0 = fx | 0, x1 = (x0 + 1) % n; let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
          const a = L[y0 * n + x0], b = L[y0 * n + x1], c = L[y1 * n + x0], d = L[y1 * n + x1];
          f[y * S + x] += amp * (a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty);
        }
      }
    }
    for (let i = 0; i < f.length; i++) f[i] /= sum;
    return f;
  };
  const A = field(4), B = field(8);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, k = i * 4;
    out[k] = A[i] * 255; out[k + 1] = B[i] * 255;
    out[k + 2] = 128 + (B[y * S + (x + 1) % S] - B[y * S + (x + S - 1) % S]) * 900;
    out[k + 3] = 128 + (B[((y + 1) % S) * S + x] - B[((y + S - 1) % S) * S + x]) * 900;
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return { map: t };
});
const spriteTex = bakedOnce(() => {
  const g = ctx2d(64), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.2, "rgba(255,255,255,.62)");
  r.addColorStop(0.5, "rgba(255,255,255,.16)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return { map: asTex(g, true, false) };
});

// Facades: a tile of 4 × 4 windows. Albedo is near-neutral, so one tile makes
// many buildings through the vertex tint; the packed map holds roughness (g)
// and the window mask (b), which also decides what glows at night. Nothing on
// it is clean: water has run down from every sill for forty years. With `day`
// (the everyday city, H.day) it is the same drawing, freshly painted.
const KINDS = ["brick", "stone", "glass", "plaster", "slab", "shop"];
const facadeTex = bakedOnce((kind, day) => {
  const low = sceneQuality() === "low", S = low ? 256 : 512, shop = kind === "shop", k = S / 512;
  const W = S, H = shop ? S / 4 : S, R = rng(kind.length * 131 + kind.charCodeAt(0));
  // The relief is baked at half size: no wall is close enough to tell, and
  // the normals are the dearest part of the bake.
  const a = ctx2d(W, H), h = ctx2d(W / 2, H / 2), m = ctx2d(W, H); h.scale(0.5, 0.5);
  const put = (x, y, w, hh, col, ht, ro, win = 0) => {
    x *= k; y *= k; w *= k; hh *= k;
    if (col) { a.fillStyle = col; a.fillRect(x, y, w, hh); }
    if (ht != null) { h.fillStyle = `rgb(${ht},${ht},${ht})`; h.fillRect(x, y, w, hh); }
    if (ro != null) { m.fillStyle = `rgb(0,${ro},${win})`; m.fillRect(x, y, w, hh); }
  };
  const grey = (v, t = 0) => `rgb(${v + t | 0},${v | 0},${v - t | 0})`;
  const fade = (x, y, w, hh, c0, c1) => { const g = a.createLinearGradient(0, y * k, 0, (y + hh) * k); g.addColorStop(0, c0); g.addColorStop(1, c1); a.fillStyle = g; a.fillRect(x * k, y * k, w * k, hh * k); };
  // One pane: a dark room, and whatever hangs in it, never two at one height.
  const pane = (x, y, w, hh, o = {}) => {
    put(x, y, w, hh, "#30373d", o.ht ?? 70, 22, 255);
    if (day) fade(x, y, w, hh, "#8fb0c6", "#40596b"); else fade(x, y, w, hh, "#4c5860", "#1c2125");
    const r = R();
    if (o.plain) return;
    if (r < 0.30) { const b = hh * (0.15 + R() * 0.7), v = 128 + R() * 42; put(x, y, w, b, grey(v, 6), null, 130, 130); for (let i = 2; i < b; i += 4) put(x, y + i, w, 1, grey(v * 0.72, 5), null, 130, 130); if (R() < 0.3) put(x, y + b, w * 0.6, 3, grey(v * 0.8, 5), null, 130, 130); }
    else if (r < 0.55) { const c = grey(112 + R() * 52, 9), l = w * (0.14 + R() * 0.3), q = w * (0.1 + R() * 0.22); put(x, y, l, hh, c, null, 170, 120); put(x + w - q, y, q, hh, c, null, 170, 120); }
    else if (r < 0.62) put(x, y, w, hh, grey(122 + R() * 30, 5), null, 170, 100);
  };
  // What a sill does to the wall under it.
  const run = (x, y, w, len, al = 0.34) => { if (day) al *= 0.12; for (let i = 0; i < 5; i++) { const q = R(), sx = x + (i < 2 ? (i ? w - 4 : 0) : R() * w); fade(sx, y, 2 + R() * 6, len * (0.35 + 0.65 * q), `rgba(26,23,19,${al * (0.4 + 0.6 * q)})`, "rgba(26,23,19,0)"); } };
  const grain = (n, lo, hi) => { for (let i = 0; i < n * k * k; i++) { a.fillStyle = R() < 0.5 ? `rgba(0,0,0,${lo + R() * hi})` : `rgba(255,255,255,${lo + R() * hi})`; a.fillRect(R() * W, R() * H, 1 + R() * 3, 1 + R() * 2); } };
  const blot = (n, al, r0, r1) => { if (day) al *= 0.2; for (let i = 0; i < n; i++) { const x = R() * W, y = R() * H, r = (r0 + R() * r1) * k, q = a.createRadialGradient(x, y, r * 0.2, x, y, r); q.addColorStop(0, `rgba(${R() < 0.7 ? "34,30,25" : "225,220,210"},${al * (0.4 + R())})`); q.addColorStop(1, "rgba(60,55,48,0)"); a.fillStyle = q; a.fillRect(x - r, y - r, 2 * r, 2 * r); } };
  put(0, 0, 512, 512, day ? "#e2ddd3" : "#b9b3a9", 150, 225);
  if (kind === "brick") {
    for (let r = 0; r < 128; r++) for (let c = -1; c < 32; c++) {
      const v = (day ? 176 : 142) + R() * 66 - (R() < 0.06 ? 46 : 0), x = c * 16 + (r % 2) * 8;
      put(x + 1, r * 4 + 1, 15, 3, `rgb(${v | 0},${v * 0.89 | 0},${v * 0.82 | 0})`, low ? null : 150 + R() * 16);
    }
    if (!low) for (let r = 0; r < 128; r++) put(0, r * 4, 512, 1, null, 118);
    blot(16, 0.20, 20, 70);
  } else if (kind === "stone") {
    for (let r = 0; r < 32; r++) for (let c = -1; c < 11; c++) {
      const v = (day ? 212 : 170) + R() * 34; put(c * 48 + (r % 2) * 24, r * 16, 47, 15, grey(v, 6), 152 + R() * 8); }
    if (!low) for (let r = 0; r < 32; r++) put(0, r * 16 + 15, 512, 1, null, 105);
    grain(1800, 0.01, 0.06); blot(16, 0.20, 20, 80);
  } else if (kind === "plaster") {
    put(0, 0, 512, 512, day ? "#efebe3" : "#bdb6aa", 150, 235); grain(5200, 0.01, 0.06); blot(26, 0.20, 16, 80);
    // Render that has come away, and the places someone patched.
    if (!day) for (let i = 0; i < 5; i++) { const x = R() * 470, y = R() * 470; for (let j = 0; j < 7; j++) put(x + R() * 26, y + R() * 22, 6 + R() * 16, 5 + R() * 12, i % 2 ? "#8b7f73" : "#cbc5ba", i % 2 ? 128 : 156, 235); }
  } else if (kind === "slab") {
    put(0, 0, 512, 512, day ? "#e6e3dd" : "#a29e96", 150, 230); grain(3600, 0.01, 0.07); blot(24, 0.20, 20, 80);
  } else if (kind === "glass") {
    put(0, 0, 512, 512, day ? "#8299a8" : "#4c555c", 150, 90);
  }
  for (let cy = 0; cy < (shop ? 0 : 4); cy++) for (let cx = 0; cx < 4; cx++) {
    const x = cx * 128, y = cy * 128;
    if (kind === "brick") {
      const wx = x + 36, wy = y + 26, ww = 56, wh = 76;
      put(wx - 8, wy - 12, ww + 16, 12, "#a39b8d", 190, 220); put(wx - 8, wy + wh, ww + 16, 8, "#a8a094", 215, 220);
      put(wx, wy, ww, wh, "#c4bfb4", 96, 170);
      pane(wx + 4, wy + 4, ww - 8, 32); pane(wx + 4, wy + 40, ww - 8, 32);
      put(wx + ww / 2 - 1.5, wy + 4, 3, 68, "#c4bfb4", 96, 170, 0); run(wx - 8, wy + wh + 8, ww + 16, 60);
    } else if (kind === "stone") {
      const wx = x + 38, wy = y + 18, ww = 52, wh = 92;
      put(wx - 9, wy - 6, ww + 18, wh + 6, "#aea696", 176, 215); put(wx - 13, wy - 13, ww + 26, 8, "#b8b0a1", 214, 215);
      pane(wx, wy, ww, wh, { ht: 60 });
      put(wx + ww / 2 - 2, wy, 4, wh, "#a5a097", 92, 160); put(wx, wy + 24, ww, 3, "#a5a097", 92, 160);
      for (let i = 0; i <= 8; i++) put(wx - 5 + i * 7.6, wy + wh - 26, 2, 26, "#242527", 200, 110);
      put(wx - 8, wy + wh - 28, ww + 16, 3, "#1f2022", 220, 100); put(wx - 12, wy + wh, ww + 24, 7, "#aca494", 224, 215);
      if (cy === 3) put(x, y + 122, 128, 6, "#aca596", 205, 215);
      run(wx - 12, wy + wh + 7, ww + 24, 48, 0.42);
    } else if (kind === "plaster") {
      const wx = x + 40, wy = y + 26, ww = 48, wh = 78, sh = (cx * 3 + cy * 5) % 4 !== 1;
      put(wx - 5, wy - 5, ww + 10, wh + 10, "#c3bdb1", 172, 220);
      pane(wx, wy, ww, wh); put(wx + ww / 2 - 2, wy, 4, wh, "#bdb7ab", 96, 170); put(wx, wy + 38, ww, 3, "#bdb7ab", 96, 170);
      if (sh) for (const sx of [wx - 26, wx + ww + 2]) {
        if (R() < 0.12 && !day) continue;                           // one has blown off
        const v = (day ? 128 : 74) + R() * 26; put(sx, wy - 2, 24, wh + 4, `rgb(${v * 0.92 | 0},${v | 0},${v * 0.92 | 0})`, 188, 190);
        if (!low) for (let i = 0; i < 13; i++) if (R() > 0.08) put(sx + 3, wy + 3 + i * 6, 18, 2, `rgb(${v * 0.62 | 0},${v * 0.68 | 0},${v * 0.63 | 0})`, 168, 190);
      }
      put(wx - 9, wy + wh + 3, ww + 18, 6, "#bab4a8", 215, 220); run(wx - 9, wy + wh + 9, ww + 18, 70, 0.46);
      if (R() < 0.35) { const ax = wx + 8 + R() * 14; put(ax, wy + wh + 12, 24, 15, "#a9aaa7", 226, 160); put(ax + 3, wy + wh + 14, 12, 11, "#55585a", 200, 160); run(ax, wy + wh + 27, 24, 40, 0.5); }
    } else if (kind === "slab") {
      put(x, y + 30, 128, 64, day ? "#a9b4bb" : "#6a6e72", 105, 150);
      for (let i = 0; i < 2; i++) pane(x + 3 + i * 64, y + 34, 58, 56);
      put(x, y + 94, 128, 5, "#aaa69d", 205, 220); put(x, y + 26, 128, 4, "#86827a", 170, 225);
      put(x - 1, y, 2, 30, "#6f6b65", 110, 230); put(x - 1, y + 99, 2, 29, "#6f6b65", 110, 230);
      run(x, y + 99, 128, 30, 0.5); run(x, y + 99, 128, 44, 0.4); fade(x, y, 128, 26, "rgba(20,18,16,.05)", day ? "rgba(20,18,16,.10)" : "rgba(20,18,16,.30)");
      if (R() < 0.3) { const ax = x + 12 + R() * 80; put(ax, y + 101, 24, 15, "#9b9c99", 226, 160); put(ax + 3, y + 103, 12, 11, "#4a4d4f", 200, 160); }
    } else {
      for (let i = 0; i < 2; i++) {
        pane(x + 3 + i * 64, y + 22, 58, 103, { plain: R() < 0.62, ht: 118 + R() * 5 });
        put(x + 3 + i * 64, y + 3, 58, 17, day ? "#7d94a3" : "#495259", 126, 70, 40);
        put(x + i * 64 - 1.5, y, 4, 128, day ? "#b9c4cb" : "#717a80", 210, 80);
      }
      put(x, y + 125, 128, 3, "#656e74", 190, 80); put(x, y + 20, 128, 2, "#656e74", 180, 80);
    }
  }
  if (shop) {
    put(0, 0, 512, 128, day ? "#dcd4c6" : "#8d867b", 170, 220);
    const signs = day ? ["#2f7a62", "#c2563f", "#2f6796", "#d09a34"] : ["#3c4a45", "#5c3a33", "#333f4c", "#6a5c40"];
    for (let i = 0; i < 4; i++) {
      const x = i * 128, shut = !day && (i === 2 || i === 0);
      put(x + 3, 4, 122, 22, signs[i], 200, 150);
      for (let j = 0, lx = x + 26; j < 7; j++) { const lw = 5 + R() * 6; put(lx, 11, lw, 8, day ? "rgba(255,250,238,.92)" : "rgba(214,208,192,.6)"); lx += lw + 3; }
      put(x + 6, 28, 116, 100, "#2c2a28", 110, 170);
      const door = i % 2 ? 84 : 10;
      for (const [px, pw] of [[i % 2 ? 10 : 48, 72], [door, 32]]) {
        const ph = px === door ? 90 : 74;
        if (shut && px !== door) {                                    // a roller shutter, down, tagged and rusty at the foot
          for (let r = 0; r < 19; r++) { const v = 92 + (r % 2) * 14; put(x + px, 30 + r * 5, pw, 5, grey(v), r % 2 ? 120 : 90, 170); }
          fade(x + px, 80, pw, 46, "rgba(70,40,24,0)", "rgba(70,40,24,.45)");
          a.strokeStyle = i ? "rgba(40,48,60,.8)" : "rgba(126,60,48,.75)"; a.lineWidth = 3 * k; a.beginPath(); a.moveTo((x + px + 8) * k, 92 * k); for (let q = 0; q < 7; q++) a.quadraticCurveTo((x + px + 10 + q * 8 + R() * 6) * k, (54 + R() * 30) * k, (x + px + 14 + q * 8) * k, (70 + R() * 24) * k); a.stroke();
          continue;
        }
        pane(x + px, 32, pw, ph, { plain: true, ht: 90 });
        fade(x + px, 32, pw, ph, day ? "rgba(250,226,184,.42)" : "rgba(190,164,124,.30)", day ? "rgba(120,92,64,.35)" : "rgba(26,22,18,.5)");
        for (let j = 0; j < 6; j++) { const c = (day ? ["#c8704e", "#e0b256", "#5d9a86", "#d98f8a", "#efe6d2"] : ["#5b4a3f", "#857756", "#4a524d", "#5e4440", "#8d877a"])[R() * 5 | 0], bh = 8 + R() * 26; put(x + px + 3 + R() * (pw - 14), 32 + ph - 2 - bh, 6 + R() * 8, bh, c, null, 180, 150); }
      }
      put(x + door + 15, 32, 2, 90, "#1d1b19", 150, 120);
      if (!shut) put(x + (i % 2 ? 10 : 48), 106, 72, 22, signs[i], 150, 170);
      put(x - 5, 26, 10, 102, day ? "#ece6da" : "#99928a", 215, 215); run(x - 5, 26, 118, 30, 0.5);
      if (!day) fade(x, 100, 128, 28, "rgba(20,18,16,0)", "rgba(20,18,16,.5)");
    }
  }
  const out = { map: asTex(a, true), orm: asTex(m, false) };
  if (!low) out.normal = normalTex(h, 1.6);
  return out;
});

// Bitumen felt: strips lapped over each other, patched, bird-stained.
const roofTex = bakedOnce((day) => {
  const S = sceneQuality() === "low" ? 256 : 512, k = S / 512, g = ctx2d(S), R = rng(5);
  g.fillStyle = "#a3a19d"; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 8; i++) { const v = (day ? 206 : 146) + R() * 26; g.fillStyle = `rgb(${v | 0},${v | 0},${v * 0.98 | 0})`; g.fillRect(i * 64 * k, 0, 64 * k, S); g.fillStyle = day ? "rgba(60,60,64,.28)" : "rgba(22,22,24,.55)"; g.fillRect(i * 64 * k, 0, 2.5 * k, S); g.fillRect(i * 64 * k, (90 + (i * 197) % 400) * k, 64 * k, 2.5 * k); }
  if (!day) for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${R() < 0.6 ? "44,44,47" : "178,175,168"},${0.3 + R() * 0.4})`; g.fillRect(R() * S, R() * S, (14 + R() * 60) * k, (12 + R() * 44) * k); }
  for (let i = 0; i < 6000 * k; i++) { g.fillStyle = `rgba(${R() < 0.55 ? "0,0,0" : "255,255,255"},${0.04 + R() * 0.12})`; g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2); }
  if (!day) for (let i = 0; i < 14; i++) { const x = R() * S, y = R() * S, r = (24 + R() * 80) * k, q = g.createRadialGradient(x, y, r * 0.3, x, y, r); q.addColorStop(0, `rgba(26,25,24,${0.12 + R() * 0.22})`); q.addColorStop(1, "rgba(26,25,24,0)"); g.fillStyle = q; g.fillRect(0, 0, S, S); }
  return { map: asTex(g, true) };
});

// Asphalt with its markings. Left half: the avenue's 20 m section; right half:
// a 12 m street; 16 m of road per repeat along v.
function asphalt(g, x, y, w, h, R, n, day) {
  g.fillStyle = day ? "#77797d" : "#4b4c4f"; g.fillRect(x, y, w, h);
  for (let i = 0; i < (day ? 8 : 26); i++) { const X = x + R() * w, Y = y + R() * h, r = w * (0.04 + R() * 0.14), q = g.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, `rgba(${R() < 0.6 ? "20,20,22" : "128,126,120"},${0.10 + R() * 0.12})`); q.addColorStop(1, "rgba(60,60,60,0)"); g.fillStyle = q; g.fillRect(x, y, w, h); }
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() < 0.55 ? "0,0,0" : "230,228,222"},${0.03 + R() * 0.08})`; g.fillRect(x + R() * w, y + R() * h, 1 + R() * 2, 1 + R() * 2); }
}
const roadTex = bakedOnce((day) => {
  const S = sceneQuality() === "low" ? 512 : 1024, H = S / 2, g = ctx2d(S, H), R = rng(9), M = H / 16;
  asphalt(g, 0, 0, S, H, R, 7000, day);
  const lane = (x0, w, metres, marks) => {
    const s = w / metres, X = (m) => x0 + (m + metres / 2) * s;
    // wheel tracks and an oil line down each lane
    for (const c of marks.lanes) { for (const o of [-0.8, 0.8]) { g.fillStyle = "rgba(20,20,24,.10)"; g.fillRect(X(c + o - 0.25), 0, 0.5 * s, H); } g.fillStyle = "rgba(16,16,18,.10)"; g.fillRect(X(c - 0.15), 0, 0.3 * s, H); }
    g.fillStyle = day ? "rgba(250,249,244,.95)" : "rgba(200,199,190,.72)";
    for (const c of marks.dash) for (let i = 0; i < 2; i++) g.fillRect(X(c - 0.07), (i * 8 + 1) * M, 0.15 * s, 3 * M);
    for (const c of marks.solid) g.fillRect(X(c - 0.06), 0, 0.12 * s, H);
    // parking bays at both kerbs
    g.fillStyle = "rgba(235,235,228,.6)";
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) g.fillRect(Math.min(X(sd * metres / 2), X(sd * (metres / 2 - 2.1))), (i * 16 / 3) * M, 2.1 * s, 0.1 * M);
    g.fillStyle = "rgba(14,14,16,.35)"; g.fillRect(x0, 0, 0.35 * s, H); g.fillRect(x0 + w - 0.35 * s, 0, 0.35 * s, H);
    if (!day) for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(18,18,22,${0.12 + R() * 0.14})`; g.fillRect(X((R() - 0.5) * metres * 0.7), R() * H, (0.8 + R() * 2) * s, (1 + R() * 3) * M); }
    g.fillStyle = "rgba(30,30,32,.8)"; g.beginPath(); g.arc(X(marks.lanes[0]), 6 * M, 0.34 * s, 0, 7); g.fill();
    // The trench the gas board dug, tar run along the cracks, and paint worn
    // off wherever tyres cross it.
    if (day) return;
    g.fillStyle = "rgba(26,26,29,.5)"; g.fillRect(X(marks.lanes[0] + 0.5), 9 * M, 0.7 * s, 5.5 * M);
    g.strokeStyle = "rgba(12,12,14,.6)"; g.lineWidth = Math.max(1, 0.06 * s);
    for (let i = 0; i < 6; i++) { let cx = X((R() - 0.5) * metres * 0.8), cy = R() * H; g.beginPath(); g.moveTo(cx, cy); for (let j = 0; j < 9; j++) { cx += (R() - 0.5) * 0.9 * s; cy += (R() - 0.2) * 1.1 * M; g.lineTo(cx, cy); } g.stroke(); }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(70,71,74,${0.3 + R() * 0.5})`; g.fillRect(x0 + R() * w, R() * H, 1 + R() * 2.5, 1 + R() * 4); }
  };
  lane(0, H, 20, { lanes: [-6.3, -3, 3, 6.3], dash: [-4.6, 4.6], solid: [-1.5, 1.5, -7.9, 7.9] });
  lane(H, H, 12, { lanes: [-1.9, 1.9], dash: [0], solid: [-3.85, 3.85] });
  return { map: asTex(g, true) };
});
// Junctions: left half plain asphalt; right half the last 6 m of a street
// (lower) and of the avenue (upper): stop line and zebra.
const junctionTex = bakedOnce((day) => {
  const S = sceneQuality() === "low" ? 512 : 1024, H = S / 2, g = ctx2d(S, H), R = rng(19);
  asphalt(g, 0, 0, S, H, R, 7000, day);
  g.strokeStyle = "rgba(14,14,16,.16)"; g.lineWidth = S * 0.012;
  for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(R() < 0.5 ? 0 : H, R() < 0.5 ? 0 : H, H * (0.35 + R() * 0.3), 0, 7); g.save(); g.beginPath(); g.rect(0, 0, H, H); g.clip(); g.beginPath(); g.arc(R() < 0.5 ? 0 : H, R() < 0.5 ? 0 : H, H * (0.35 + R() * 0.3), 0, 7); g.stroke(); g.restore(); }
  const end = (y0, metres) => {
    const s = H / metres, hy = H / 2, m = hy / 6;
    g.fillStyle = day ? "rgba(252,251,247,.96)" : "rgba(196,195,187,.78)";
    for (let x = 0.5; x < metres - 0.4; x += 1) g.fillRect(H + x * s, y0 + 1.2 * m, 0.55 * s, 3 * m);
    g.fillRect(H + 0.4 * s, y0 + 5.1 * m, metres * 0.46 * s, 0.4 * m);
  };
  // canvas top = v 1: y0 is the junction side of each strip
  end(H / 2, 12); end(0, 20);
  if (!day) for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(70,71,74,${0.3 + R() * 0.5})`; g.fillRect(H + R() * H, R() * H, 1 + R() * 3, 1 + R() * 3); }
  return { map: asTex(g, true, false) };
});
const pavingTex = bakedOnce((day) => {
  const S = sceneQuality() === "low" ? 256 : 512, g = ctx2d(S), h = ctx2d(S), R = rng(29), k = S / 256;
  g.fillStyle = day ? "#a39c90" : "#4e4b46"; g.fillRect(0, 0, S, S); h.fillStyle = "#505050"; h.fillRect(0, 0, S, S);
  for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) {
    const v = (day ? 162 : 128) + R() * 34, x = (c * 64 + (r % 2) * 32) * k, y = r * 32 * k, q = 150 + R() * 18;
    for (const o of c === 3 && r % 2 ? [0, -S] : [0]) { g.fillStyle = `rgb(${v | 0},${v * 0.985 | 0},${v * 0.955 | 0})`; g.fillRect(x + o + 1, y + 1, 64 * k - 2, 32 * k - 2); h.fillStyle = `rgb(${q | 0},${q | 0},${q | 0})`; h.fillRect(x + o + 1, y + 1, 64 * k - 2, 32 * k - 2); }
  }
  if (!day) for (let i = 0; i < 26; i++) { const x = R() * S, y = R() * S, r = (6 + R() * 30) * k, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(26,24,21,${0.10 + R() * 0.22})`); q.addColorStop(1, "rgba(26,24,21,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  if (!day) for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(30,28,27,${0.3 + R() * 0.4})`; g.beginPath(); g.arc(R() * S, R() * S, (0.7 + R() * 0.9) * k, 0, 7); g.fill(); }   // chewing gum
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${R() < 0.55 ? "0,0,0" : "255,255,255"},${0.03 + R() * 0.09})`; g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2); }
  return { map: asTex(g, true), normal: normalTex(h, 0.9) };
});
// Small setts: multiplied over the square's drawing, and its joints. Mid-grey
// on average, so that fading them out far away does not change the brightness.
const settsTex = bakedOnce(() => {
  const S = sceneQuality() === "low" ? 256 : 512, g = ctx2d(S), h = ctx2d(S), R = rng(31), N = 16, w = S / N;
  g.fillStyle = "#6d6a63"; g.fillRect(0, 0, S, S); h.fillStyle = "#303030"; h.fillRect(0, 0, S, S);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const v = 176 + R() * 66 - (R() < 0.08 ? 50 : 0), q = 130 + R() * 60, x = c * w + (R() - 0.5) * w * 0.12, y = r * w + (R() - 0.5) * w * 0.12, d = w * (0.05 + R() * 0.05), n = w - 2 * d, rr = w * 0.16;
    g.fillStyle = `rgb(${v | 0},${v * 0.985 | 0},${v * 0.955 | 0})`; h.fillStyle = `rgb(${q | 0},${q | 0},${q | 0})`;
    for (const G of [g, h]) { G.beginPath(); G.moveTo(x + d + rr, y + d); G.arcTo(x + d + n, y + d, x + d + n, y + d + n, rr); G.arcTo(x + d + n, y + d + n, x + d, y + d + n, rr); G.arcTo(x + d, y + d + n, x + d, y + d, rr); G.arcTo(x + d, y + d, x + d + n, y + d, rr); G.fill(); }
    h.fillStyle = `rgba(255,255,255,.10)`; h.fillRect(x + w * 0.28, y + w * 0.28, w * 0.44, w * 0.44);
  }
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${R() < 0.6 ? "0,0,0" : "255,255,255"},${0.05 + R() * 0.12})`; g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2); }
  return { map: asTex(g, false), normal: normalTex(h, S > 256 ? 0.7 : 1.1) };
});
// The square's own drawing, 80 × 60 m: seen from thirty floors up it is the
// one thing you recognise, so it is a single picture, not a tile. Laid once,
// long ago, and dug up and patched since.
const squareTex = bakedOnce((day) => {
  const S = sceneQuality() === "low" ? 512 : 1024, H = S * 0.75, g = ctx2d(S, H), M = S / 80, R = rng(41);
  const cx = S / 2, cy = H / 2, pale = day ? "#b5a894" : "#8d8880", warm = day ? "#a5705a" : "#7b736a", dark = day ? "#7b6a5e" : "#56534f";
  g.fillStyle = pale; g.fillRect(0, 0, S, H);
  for (let x = 0; x < 40; x++) for (let y = 0; y < 30; y++) { const v = R(); g.fillStyle = v < 0.5 ? `rgba(40,34,28,${v * 0.22})` : `rgba(210,206,196,${(v - 0.5) * 0.18})`; g.fillRect(x * 2 * M, y * 2 * M, 2 * M, 2 * M); }
  g.strokeStyle = warm; g.lineWidth = 0.7 * M;
  for (let x = -36; x <= 36; x += 8) { g.beginPath(); g.moveTo(cx + x * M, 0); g.lineTo(cx + x * M, H); g.stroke(); }
  for (let y = -26; y <= 26; y += 8.66) { g.beginPath(); g.moveTo(0, cy + y * M); g.lineTo(S, cy + y * M); g.stroke(); }
  const disc = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r * M, 0, 7); g.fill(); };
  disc(18.6, dark); disc(18, pale); disc(17, warm); disc(16.4, pale);
  for (let i = 0; i < 16; i++) { const a0 = i / 16 * Math.PI * 2; g.fillStyle = i % 2 ? warm : dark; g.globalAlpha = 0.75; g.beginPath(); g.arc(cx, cy, 16 * M, a0, a0 + 0.12); g.arc(cx, cy, 9.4 * M, a0 + 0.12, a0, true); g.fill(); } g.globalAlpha = 1;
  disc(9.4, dark); disc(8.9, pale); disc(7.6, warm); disc(7.2, day ? "#b0a490" : "#8a857c");
  g.strokeStyle = dark; g.lineWidth = 0.5 * M; g.strokeRect(1.4 * M, 1.4 * M, S - 2.8 * M, H - 2.8 * M);
  // Drain runs, a filled trench, manholes, asphalt where slabs were stolen.
  if (day) return { map: asTex(g, true, false) };
  g.fillStyle = "rgba(20,20,20,.75)"; for (const y of [-21, 21]) g.fillRect(0, cy + y * M, S, 0.16 * M);
  g.fillStyle = "rgba(52,52,54,.85)"; g.save(); g.translate(cx + 13 * M, 0); g.rotate(0.13); g.fillRect(0, 0, 0.9 * M, H * 0.42); g.restore();
  for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(48,48,50,${0.5 + R() * 0.35})`; g.fillRect(R() * S, R() * H, (0.8 + R() * 3) * M, (0.8 + R() * 2.4) * M); }
  for (let i = 0; i < 10; i++) { const x = R() * S, y = R() * H; g.fillStyle = "#2b2b2c"; g.beginPath(); g.arc(x, y, 0.36 * M, 0, 7); g.fill(); g.strokeStyle = "rgba(150,146,138,.5)"; g.lineWidth = 0.1 * M; g.stroke(); }
  for (let i = 0; i < 70; i++) { const x = R() * S, y = R() * H, r = (1 + R() * 6) * M, q = g.createRadialGradient(x, y, r * 0.2, x, y, r); q.addColorStop(0, `rgba(28,25,21,${0.08 + R() * 0.22})`); q.addColorStop(1, "rgba(28,25,21,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  g.strokeStyle = "rgba(20,20,20,.12)"; g.lineWidth = 0.22 * M; for (let i = 0; i < 6; i++) { const x = R() * S, y = R() * H, a = R() * 7; for (const o of [0, 1.6 * M]) { g.beginPath(); g.arc(x, y, (14 + R() * 4) * M + o, a, a + 1.2); g.stroke(); } }
  return { map: asTex(g, true, false) };
});
// The suburbs, seen from above: two blocks by two, roofs and trees.
const carpetTex = bakedOnce((day) => {
  const S = sceneQuality() === "low" ? 256 : 512, g = ctx2d(S), e = ctx2d(S), R = rng(57), M = S / 132;
  g.fillStyle = day ? "#8b8f94" : "#4c4e52"; g.fillRect(0, 0, S, S); e.fillStyle = "#000"; e.fillRect(0, 0, S, S);
  const cols = day ? ["#cf7f5e", "#e6dccb", "#c26a4b", "#d99a76", "#f0e8da", "#b9bcc0", "#b8684c", "#ead9b8"] : ["#8d8278", "#a3978a", "#77736f", "#9c6b52", "#b0a695", "#66686c", "#8a5f4a", "#c0b7a8"];
  for (let bx = 0; bx < 2; bx++) for (let by = 0; by < 2; by++) {
    const x0 = (bx * 66 + 6) * M, y0 = (by * 66 + 6) * M;
    g.fillStyle = day ? "#6f9a4e" : "#6e7360"; g.fillRect(x0, y0, 54 * M, 54 * M);
    for (let i = 0; i < 16; i++) {
      const x = x0 + (i % 4) * 13.5 * M, y = y0 + (i / 4 | 0) * 13.5 * M, w = (9 + R() * 4) * M, h = (9 + R() * 4) * M;
      g.fillStyle = day ? "rgba(20,28,40,.28)" : "rgba(10,10,14,.45)"; g.fillRect(x + 2 * M, y + 1 * M, w, h);
      g.fillStyle = cols[R() * cols.length | 0]; g.fillRect(x, y, w, h);
      g.fillStyle = "rgba(255,255,255,.10)"; g.fillRect(x, y, w, h * 0.5);
    }
  }
  const dot = (x, y, r, c) => { const q = e.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, "rgba(0,0,0,0)"); e.fillStyle = q; e.fillRect(x - r, y - r, 2 * r, 2 * r); };
  e.globalCompositeOperation = "lighter";
  for (let i = 0; i < 2; i++) for (let j = 0; j < 7; j++) { dot(i * 66 * M + 3 * M, (j * 19 + 6) * M, 5 * M, "#ffb060"); dot((j * 19 + 12) * M, i * 66 * M + 3 * M, 5 * M, "#ffb060"); }
  for (let i = 0; i < 150; i++) dot(R() * S, R() * S, (0.8 + R() * 1.4) * M, R() < 0.8 ? "#ffcf8a" : "#cfe2ff");
  return { map: asTex(g, true), glow: asTex(e, true) };
});
// Leaves: a cluster to stamp on cards, a solid leaf patch for the core of the
// crown (bottom left) and bark (bottom right).
const leafTex = bakedOnce((day) => {
  const S = sceneQuality() === "low" ? 256 : 512, g = ctx2d(S), R = rng(63), k = S / 256, B = day ? 1.45 : 1, RD = day ? 0.80 : 1;
  const leaf = (x, y, r, a, v) => { const w = R(); g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${v * (0.86 + w * 0.34) * RD | 0},${v | 0},${v * (0.56 + w * 0.1) | 0})`; g.beginPath(); g.ellipse(0, 0, r, r * 0.48, 0, 0, 7); g.fill(); g.restore(); };
  g.strokeStyle = "#3a3128"; for (let i = 0; i < 16; i++) { const a = R() * 7, d = (40 + R() * 40) * k; g.lineWidth = (0.8 + R()) * k; g.beginPath(); g.moveTo(128 * k, 80 * k); g.quadraticCurveTo((128 + Math.cos(a + 0.4) * 26) * k, (80 + Math.sin(a + 0.4) * 26) * k, 128 * k + Math.cos(a) * d, 80 * k + Math.sin(a) * d * 0.9); g.stroke(); }
  for (let i = 0; i < 900; i++) {
    const c = i % 11, ca = c * 2.4, cr = 20 + (c * 37 % 50), a = R() * 7, d = Math.pow(R(), 0.7) * 30, sh = 0.42 + 0.58 * (i / 900);   // in tufts, with sky between them
    leaf((128 + Math.cos(ca) * cr + Math.cos(a) * d) * k, (78 + Math.sin(ca) * cr * 0.8 + Math.sin(a) * d * 0.8) * k, (2.6 + R() * 2.6) * k, R() * 7, (62 + R() * 58) * sh * B);
  }
  g.fillStyle = day ? "#4c6a2c" : "#23281a"; g.fillRect(0, 176 * k, 128 * k, 80 * k);
  for (let i = 0; i < 700; i++) { g.save(); g.beginPath(); g.rect(0, 176 * k, 128 * k, 80 * k); g.clip(); leaf(R() * 128 * k, (176 + R() * 80) * k, (3 + R() * 3) * k, R() * 7, (26 + R() * 56) * (day ? 1.7 : 1)); g.restore(); }
  g.fillStyle = "#4c453d"; g.fillRect(140 * k, 176 * k, 116 * k, 80 * k);
  for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(${R() < 0.5 ? "14,11,8" : "130,124,112"},.3)`; g.fillRect((140 + R() * 114) * k, (176 + R() * 60) * k, 2 * k, (10 + R() * 26) * k); }
  return { map: asTex(g, true, false) };
});

// ---------- hour and weather ----------
// The hour belongs to the rung (morning, noon, late afternoon, sunset, night);
// the visit's context moves the sun a little and brings its own weather, and
// everything the light touches is derived from this one record.
const HOURS = [
  // cover: how much cloud the rung always has. gap: a strip of open sky under
  // the cloud, where a low sun gets in. wet: damp that is there without rain.
  // mist: [from, to, density, patchiness], a layer of air you can see, in
  // metres above the street.
  { id: "morning", az: -108, el: 22, sun: 0xffdcb4, sunI: 3.0, zen: 0x7590ac, mid: 0xa3b2bf, hor: 0xcac8bc, glow: 0xffe9c8, glowK: 0.5, cover: 0.62, wet: 0.62, mist: [0, 11, 0.010, 0.5],
    cloudL: 0xe6e3dc, cloudD: 0x98a1ab, hemiS: 0xc3ced9, hemiG: 0x857a6a, hemiI: 1.6, env: 0.9, fog: [30, 300], night: 0, lit: 0.05 },
  { id: "midday", az: -138, el: 47, sun: 0xfff3e2, sunI: 3.4, zen: 0x6186ac, mid: 0x93a9bc, hor: 0xbac4ca, glow: 0xffffff, glowK: 0.2, cover: 0.52, wet: 0.12, mist: [0, 18, 0.0022, 0.3],
    cloudL: 0xf0f0ee, cloudD: 0x9aa4b0, hemiS: 0xc6d2e0, hemiG: 0x8f8470, hemiI: 1.4, env: 0.85, fog: [80, 480], night: 0, lit: 0.03 },
  { id: "afternoon", az: 122, el: 33, sun: 0xf4eee2, sunI: 2.1, zen: 0x6f7a86, mid: 0x8d969e, hor: 0xa9afb2, glow: 0xf4f0e6, glowK: 0.2, cover: 0.88, wet: 0.55, mist: [0, 26, 0.0016, 0.6],
    cloudL: 0xd2d5d6, cloudD: 0x838b95, hemiS: 0xc3cad1, hemiG: 0x7d766b, hemiI: 1.75, env: 0.95, fog: [90, 470], night: 0, lit: 0.10 },
  { id: "sunset", az: 21, el: 7.5, sun: 0xffb070, sunI: 3.3, zen: 0x4a5a75, mid: 0x86838c, hor: 0xd3a67a, glow: 0xffbe7c, glowK: 0.85, cover: 0.62, gap: 0.10, wet: 0.35, mist: [0, 46, 0.0018, 0.7],
    cloudL: 0xcfa58a, cloudD: 0x524f5c, hemiS: 0xa3a6b6, hemiG: 0x6d5748, hemiI: 1.4, env: 1.0, fog: [150, 620], night: 0.40, lit: 0.26 },
  { id: "night", az: 13, el: 25, sun: 0xa3b3cf, sunI: 0.75, zen: 0x0b0e16, mid: 0x181a22, hor: 0x463c37, glow: 0x93a3c4, glowK: 0.10, cover: 0.68, wet: 0.9, mist: [84, 112, 0.030, 1],
    cloudL: 0x4d4745, cloudD: 0x1a1a1f, hemiS: 0x55607a, hemiG: 0x6b5440, hemiI: 1.9, env: 1.5, fog: [280, 760], night: 1, lit: 0.33 },
];
const SKIES = {                    // cover, sun, fill, haze, greying
  clear: [0, 1, 1, 1, 0], hazy: [0.6, 0.84, 1.06, 0.72, 0.14], overcast: [0.92, 0.34, 1.12, 0.86, 0.6], rain: [1.02, 0.16, 1.05, 0.6, 0.72],
};
// The everyday city: the same hours to climb by, all of them clear and all of
// them day. White-ish light, small fair-weather clouds, a view to the hills.
const FAIR = { id: "day", sun: 0xfff2de, sunI: 2.75, zen: 0x2e6cb4, mid: 0x6ea6da, hor: 0xc3dbec, glow: 0xffffff, glowK: 0.22, cover: 0.56, wet: 0, mist: [0, 1, 0, 0],
  cloudL: 0xffffff, cloudD: 0xb6c6d8, hemiS: 0xe9edf0, hemiG: 0xd2c2a8, hemiI: 1.75, env: 0.72, fog: [180, 1900], night: 0, lit: 0 };
const FAIR_HOURS = [
  { ...FAIR, az: -112, el: 34, sun: 0xffecd0 }, { ...FAIR, az: -136, el: 46 }, { ...FAIR, az: 126, el: 50 },
  { ...FAIR, az: 128, el: 40, fog: [420, 3400] }, { ...FAIR, az: -128, el: 33, sun: 0xffeace, fog: [600, 4200] },
];
function cityHour(rung, ctx) {
  const day = !!ctx && ctx.place === "daycity", T = (day ? FAIR_HOURS : HOURS)[rung];
  let w = (ctx && ctx.weather && ctx.weather.id) || "clear"; if (!SKIES[w] || day) w = "clear";
  // Ten floors up it is always a grey, windy day: only whether it rains varies.
  if (rung === 2 && w !== "rain" && !day) w = "overcast";
  const W = SKIES[w];
  // Weather used to lean on the hour at half strength, which had rain falling
  // out of a blue sky. Now the sky obeys it; only the low sun of the roof
  // keeps most of its strength, because it shines in under the cloud.
  const k = rung === 3 ? 0.6 : 1, sk = rung === 3 ? 0.35 : rung === 2 ? 0.75 : 1;
  const jit = ctx && ctx.range ? [ctx.range(-9, 9) * (rung === 4 ? 0.4 : 1), ctx.range(-3, 3)] : [0, 0];
  const az = (T.az + jit[0]) * Math.PI / 180, el = Math.max(5, T.el + (rung === 3 ? jit[1] * 0.3 : jit[1])) * Math.PI / 180;
  const grey = (hex, v) => { const c = lin(hex), l = (c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15) * v; return mixc(c, [l * 0.97, l, l * 1.03], W[4] * k); };
  const down = 1 - 0.34 * W[4] * k, cover = Math.max(T.cover - (w === "clear" ? 0.12 : 0), W[0]);
  return {
    id: T.id, weather: w, night: T.night, lit: T.lit, rain: w === "rain", wet: w === "rain" ? 1 : T.wet, mist: T.mist, gap: T.gap || 0,
    // Azimuth 0 = straight ahead (-z), positive to the right.
    sunDir: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)),
    sunCol: grey(T.sun, 1), sunI: T.sunI * (1 + (W[1] - 1) * sk), hemiS: grey(T.hemiS, 1), hemiG: lin(T.hemiG), hemiI: T.hemiI * (1 + (W[2] - 1) * k),
    zen: mul(grey(T.zen, 1), down), mid: mul(grey(T.mid, 1), down), hor: mul(grey(T.hor, 1), rung === 3 ? 0.5 + 0.5 * down : down), glow: grey(T.glow, 1), glowK: T.glowK * (1 - 0.7 * W[4] * k),
    cloudL: mul(grey(T.cloudL, 1), down), cloudD: mul(grey(T.cloudD, 1), down), cover,
    env: T.env, fog: [T.fog[0] * W[3], T.fog[1] * W[3]], day: day || undefined,
  };
}

// The sky's colour in one direction — the shader's gradient in JavaScript, so
// the reflections and the haze come from the same sky the player sees.
function skyAt(H, x, y, z, out) {
  const k = clamp01(y), s = Math.max(0, x * H.sunDir.x + y * H.sunDir.y + z * H.sunDir.z);
  let c = mixc(H.hor, H.mid, smooth(0, 0.2, k)); c = mixc(c, H.zen, smooth(0.1, 0.8, k));
  // Clouds are most of what a grey day's glass and puddles have to reflect.
  c = mixc(c, mixc(H.cloudD, H.cloudL, 0.5), smooth(0.45, 0.95, H.cover) * smooth(H.gap + 0.02, H.gap + 0.25, k));
  const g = H.glowK * (Math.pow(s, 7) * 0.55 * (1 - smooth(0, 0.55, k)) + Math.pow(s, 48) * 0.9);
  out[0] = c[0] + H.glow[0] * g; out[1] = c[1] + H.glow[1] * g; out[2] = c[2] + H.glow[2] * g;
  return out;
}
function cityEnvironment(H) {
  const W = 128, h = 64, data = new Uint16Array(W * h * 4), F = THREE.DataUtils.toHalfFloat, c = [0, 0, 0];
  const r = rng(8), sky = []; for (let i = 0; i < W; i++) sky.push(0.05 + r() * 0.16);
  const ground = mul(mixc(H.hemiG, H.hor, 0.35), H.night > 0.9 ? 0.10 : 0.34);
  for (let y = 0; y < h; y++) {
    const v = ((y + 0.5) / h - 0.5) * Math.PI, sy = Math.sin(v), cy = Math.cos(v);
    for (let x = 0; x < W; x++) {
      const u = ((x + 0.5) / W - 0.5) * Math.PI * 2;
      skyAt(H, Math.cos(u) * cy, sy, Math.sin(u) * cy, c);
      // the buildings opposite, in the band where glass sees them
      if (sy < sky[x]) { const g = mixc(ground, H.hor, sy > 0 ? 0.35 : 0); c[0] = g[0]; c[1] = g[1]; c[2] = g[2]; }
      const i = (y * W + x) * 4; for (let j = 0; j < 3; j++) data[i + j] = F(Math.min(12, c[j] * H.env)); data[i + 3] = F(1);
    }
  }
  const t = new THREE.DataTexture(data, W, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}

const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function buildSky(H) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uZen: { value: V3(H.zen) }, uMid: { value: V3(H.mid) }, uHor: { value: V3(H.hor) }, uSun: { value: H.sunDir }, uGlow: { value: V3(H.glow) },
      uCL: { value: V3(H.cloudL) }, uCD: { value: V3(H.cloudD) }, uP: { value: new THREE.Vector4(H.cover, H.glowK, H.night > 0.9 ? 1 : 0, 0) }, uGap: { value: H.gap }, tN: { value: noiseTex().map },
    },
    vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform vec3 uZen, uMid, uHor, uSun, uGlow, uCL, uCD; uniform vec4 uP; uniform float uGap; uniform sampler2D tN; varying vec3 vD;
      float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){
        vec3 d = normalize(vD); float k = clamp(d.y, 0., 1.), s = max(dot(d, uSun), 0.), night = uP.z;
        vec3 c = mix(uHor, uMid, smoothstep(0., .2, k)); c = mix(c, uZen, smoothstep(.1, .8, k));
        float g = uP.y * (pow(s, 7.) * .55 * (1. - smoothstep(0., .55, k)) + pow(s, 48.) * .9);
        c += uGlow * g;
        float cl = 0.;
        if (d.y > .015) {
          // The layer is flat, so clouds bunch up toward the horizon as real ones do.
          vec2 p = d.xz / (d.y + .10) * .105 + vec2(uP.w * .0019, uP.w * .0007), so = normalize(uSun.xz + 1e-4);
          float n = texture2D(tN, p).r * .58 + texture2D(tN, p * 2.7 + .31).g * .30 + texture2D(tN, p * 7.3 + .7).g * .12;
          float t = 1. - uP.x;
          cl = smoothstep(t, t + mix(.17, .10, uP.x), n) * smoothstep(.015, .16, d.y);
          // A strip left open under the deck, its edge torn.
          if (uGap > 0.) cl *= smoothstep(uGap, uGap + .16, d.y + (n - .5) * .22);
          float up = texture2D(tN, p + so * .018).r * .62 + texture2D(tN, p * 2.7 + .31 + so * .03).g * .38;
          float lit = clamp(.58 + (n - up) * 3.4 - (n - t) * mix(.9, .55, uP.x) + (texture2D(tN, p * .43 + .6).r - .5) * 1.1, 0., 1.);
          lit = mix(lit, .62, .5 * smoothstep(.75, .95, uP.x));
          c = mix(c, mix(uCD, uCL, lit) + uGlow * g * .8, cl * mix(.9, .985, smoothstep(.6, .95, uP.x)));
        }
        if (night > .5) {
          // Stars sit in cells of a cube-ish grid; a few are bright, most are dust.
          vec2 sp = vec2(atan(d.z, d.x) * 62., asin(clamp(d.y, -1., 1.)) * 62.); vec2 id = floor(sp); vec2 f = fract(sp) - .5;
          float r = h2(id); vec2 o = vec2(h2(id + 7.), h2(id + 13.)) - .5; f.x *= cos(asin(clamp(d.y, -1., 1.)));
          float st = smoothstep(.085, .0, length(f - o * .7)) * step(.80, r) * (.25 + 1.6 * pow(h2(id + 3.), 6.));
          c += vec3(.86, .92, 1.) * st * smoothstep(.04, .30, d.y) * (1. - cl);
          vec3 u = normalize(cross(uSun, vec3(0., 1., 0.))), v = cross(u, uSun); vec2 m = vec2(dot(d, u), dot(d, v)) / .021;
          float disc = smoothstep(1., .94, length(m)) * step(0., dot(d, uSun));
          float sea = texture2D(tN, m * .11 + .4).r; // Behind cloud the moon is only a pale place in it.
          float th = 1. - cl; th *= th; c = mix(c, vec3(1.3, 1.27, 1.18) * (.55 + .75 * sea), disc * th);
          c += vec3(.55, .60, .70) * (pow(s, 900.) * .24 * th + pow(s, 90.) * .05 * mix(.55, 1., th) + pow(s, 420.) * .10 * cl * (1. - smoothstep(.85, 1., uP.x)));
        } else c += uGlow * smoothstep(.99985, .99994, s) * 9. * (1. - cl) + uGlow * pow(s, 1400.) * 1.6 * (1. - cl) * uP.y;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 20), mat);
  m.renderOrder = -10; m.frustumCulled = false; m.userData.noCollide = m.userData.noPick = m.userData.ssaoSkip = true;
  return m;
}

// ---------- city materials ----------
// One wrapper adds what every surface out there shares: the haze (thicker and
// warmer toward the sun, the same colour as the sky behind it), the layer of
// mist or low cloud you look down through, the city's own shadows and the shade
// at the bottom of a street. Applied before tone mapping, so the low tier,
// which has no post chain, gets the same picture.
// How much of the way to `w` is clear of the mist layer.
const MIST = `
  float mistClear(vec3 w) { vec3 v = w - cameraPosition; float dy = v.y, a = clamp((uMist.x - cameraPosition.y) / (abs(dy) < .01 ? .01 : dy), 0., 1.), b = clamp((uMist.y - cameraPosition.y) / (abs(dy) < .01 ? .01 : dy), 0., 1.);
    float inside = step(uMist.x, cameraPosition.y) * step(cameraPosition.y, uMist.y) * step(abs(dy), .01), l = length(v) * max(abs(b - a), inside);
    // (Read a little way past where the ray goes in, whatever it goes on to hit:
    // then a tower standing in a bank is never thicker with it than the air beside.)
    float L = max(length(v), .01); vec2 mp = (cameraPosition.xz + v.xz * (a + 32. / L)) * .0052 + uT * vec2(.0016, .0005); float n = texture2D(tN, mp).r * .74 + texture2D(tN, mp * 5.3 + uT * .002).g * .26;
    return exp(-uMist.z * min(l, 120.) * mix(1., smoothstep(.38, .78, n) * 1.9, uMist.w)); }`;
const HAZE = `
  { gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0., 9.); vec3 hv = vCW - cameraPosition; float hd = length(hv); hv /= hd;
    float hf = 1. - exp(-pow(max(hd - uFog.x, 0.) / uFog.y, 1.2));
    float hs = max(dot(hv, uSunD), 0.); vec3 hc = uFogC + uFogS * pow(hs, 7.) * .5;
    // The bank lies in front of whatever stands behind it, so it goes on last,
    // paled only by the air between you and its near side: laid on first, far
    // ground came out darker than the towers and each showed a grey box.
    float hm = hv.y < -.001 ? max((uMist.y - cameraPosition.y) / hv.y, 0.) + 60. : 60.; hm = min(hm, hd);
    float hg = 1. - exp(-pow(max(hm - uFog.x, 0.) / uFog.y, 1.2));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hc, hf);
    // Lit from below at night, so it glows over the avenues and is dull between.
    float hb = texture2D(tN, (cameraPosition.xz + hv.xz * hm) * vec2(.0093, .0061) + .4).r; hb = mix(1., .34 + 1.15 * hb * hb * 1.6, uNight);
    gl_FragColor.rgb = mix(mix(uMistC * hb, hc, hg), gl_FragColor.rgb, mistClear(vCW)); }`;
// The city stands still, so its shadows are drawn once, finely, when the scene
// opens (see bakeShadow) and only looked up after that. The live shadow map
// is left to the few metres round the player: at 8 cm a texel for the whole
// town it could not draw a handrail, and smeared odd patches of sun on a shirt.
const CITY_SUN = `
  uniform highp sampler2DShadow tShC; uniform mat4 uShC; uniform vec3 uShP;
  float citySun() { if (uShP.x < .5) return 1.;
    vec3 wn = normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz); vec3 q = (uShC * vec4(vCW + wn * uShP.y * 1.6, 1.)).xyz;
    if (any(greaterThan(abs(q - .5), vec3(.499)))) return 1.; q.z -= .0004;
    #ifdef CITY_LOW
      return texture(tShC, q);
    #else
      float r = uShP.z; return .25 * (texture(tShC, q + vec3(r, r * .4, 0.)) + texture(tShC, q + vec3(-r * .4, r, 0.)) + texture(tShC, q + vec3(-r, -r * .4, 0.)) + texture(tShC, q + vec3(r * .4, -r, 0.)));
    #endif
  }`;
const SUN_LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace("getDirectionalLightInfo( directionalLight, directLight );", "getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= cSunK;");
function cityMat(params, U, key, o = {}) {
  const m = new THREE.MeshStandardMaterial(Object.assign({ fog: false }, params)), low = sceneQuality() === "low";
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCW;\n" + (o.vHead || ""))
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + (o.vert || ""))
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 cw4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          cw4 = instanceMatrix * cw4;
        #endif
        vCW = (modelMatrix * cw4).xyz;`);
    s.fragmentShader = (low ? "#define CITY_LOW\n" : "") + s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vCW; uniform vec3 uFogC, uFogS, uSunD, uMistC; uniform vec2 uFog; uniform vec4 uMist; uniform float uT, uNight, uWet; uniform sampler2D tN;
        float cPud = 0.;
        float cHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\n` + MIST + (o.fHead || ""))
      .replace("#include <normal_pars_fragment>", "#include <normal_pars_fragment>\n" + CITY_SUN)
      .replace("#include <map_fragment>", "#include <map_fragment>\n" + (o.map || ""))
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n" + (o.rough || ""))
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + (o.normal || ""))
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + STREETLIGHT + (o.glow || ""))
      .replace("#include <lights_fragment_begin>", "float cSunK = citySun();\n" + SUN_LIGHTS)
      .replace("#include <tonemapping_fragment>", HAZE + "\n#include <tonemapping_fragment>");
  };
  m.customProgramCacheKey = () => "city2|" + key + (low ? "l" : "");
  return m;
}
// After dark the street lamps are what lights a street: warm at the kerb, gone
// by the third floor, uneven from lamp to lamp.
const STREETLIGHT = "totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .69, .42) * uNight * uNight * 1.25 * exp(-max(vCW.y, 0.) * .16) * (.35 + 1.3 * texture2D(tN, vCW.xz * .012).r);\n";
const SHADE = "diffuseColor.rgb *= mix(.58, 1., smoothstep(-2., 26., vCW.y));", SHADE_DAY = "diffuseColor.rgb *= mix(.86, 1., smoothstep(-2., 20., vCW.y));";

function facadeMat(kind, U, day) {
  const T = facadeTex(kind, day), glass = kind === "glass", shop = kind === "shop";
  return cityMat({
    map: T.map, normalMap: T.normal || null, roughnessMap: T.orm, metalnessMap: T.orm, roughness: 1, metalness: glass ? (day ? 0.6 : 0.9) : day ? 0.2 : 0.55, vertexColors: true,
  }, U, "facade-" + (shop ? "shop" : "w") + (T.normal ? "n" : "") + (day ? "D" : ""), {
    vHead: "attribute vec2 aB; varying vec2 vB;", vert: "vB = aB;",
    fHead: "varying vec2 vB; float cW, cR, cR2, cLod; vec2 cId, cF;",
    // Every window is its own: tint, tilt and lamp come from its cell and the
    // building's seed, so a four-window tile never shows itself repeating.
    // Over that, forty years of weather: long streaks from the roof down, big
    // blotches where render was patched, soot at the bottom.
    map: `cF = vMapUv * vec2(4., ${shop ? "1." : "4."}); cId = floor(cF); cF = fract(cF);
      cW = texture2D(roughnessMap, vMapUv).b; cR = cHash(cId + vB.x * 37.); cR2 = cHash(cId.yx * 1.7 + vB.x * 11.);
      vec2 cFw = fwidth(vMapUv) * 4.; cLod = smoothstep(.35, 1.3, max(cFw.x, cFw.y));
      diffuseColor.rgb *= mix(1., mix(.45 + 1.0 * cR, .92, cLod), cW);
      { float along = dot(vCW.xz, vec2(1., .92)); vec2 so = vec2(along * .052 + vB.x * 9., vCW.y * .0052 + vB.x);
        float st = texture2D(tN, so).r * .6 + texture2D(tN, so * vec2(3.7, 2.1)).g * .4, bl = texture2D(tN, vec2(along * .013, vCW.y * .017) + vB.x * 3.).r;
        float dirt = ${day ? "(.95 + .08 * st) * (.94 + .1 * bl)" : "mix(1., .52 + .96 * st, .8) * (.72 + .56 * bl)"}; diffuseColor.rgb *= mix(dirt, 1., cW * .75); }
      // A tower far away is not a flat box: plant floors, piers and panes that
      // took the light differently still show when no single window does.
      { float fl = floor(cId.y / 9.); float plant = step(8.5, mod(cId.y, 9.)) * step(.5, fl + 1.) * step(8., cId.y); diffuseColor.rgb *= 1. - ${day ? ".16" : ".42"} * plant;
        float pier = texture2D(tN, vec2(vMapUv.x * .21 + vB.x * 5., vMapUv.y * .008)).g, pn = texture2D(tN, vec2(vMapUv.x * .11, vMapUv.y * .13) + vB.x).g;
        diffuseColor.rgb *= mix(1., ${day ? "(.80 + .4 * pier) * (.84 + .32 * pn)" : "(.55 + .9 * pier) * (.66 + .68 * pn)"}, cLod * .85); }
      ${day ? SHADE_DAY : SHADE}`,
    normal: "normal = normalize(normal + cW * (1. - cLod) * (vec3(cR, cR2, .5) - .5) * .09);",
    glow: `{ float fl = cHash(vec2(cId.y, vB.x * 5.3)); float p = clamp(vB.y * (.35 + 1.3 * fl * fl), 0., 1.);
      float on = mix(step(cR2, p), p, cLod);
      vec3 lc = mix(vec3(1., .47, .18), vec3(1., .74, .44), cR); lc = mix(lc, vec3(.62, .80, 1.), step(.86, cR)); lc *= .16 + .95 * pow(cHash(cId * 3.1 + vB.x), 2.);
      float room = mix(.35 + .85 * cF.y + .35 * texture2D(tN, cId * .37 + cF * .22).r, 1., cLod);
      totalEmissiveRadiance += lc * on * cW * room * uNight * ${shop ? "1.3" : "1.0"}; }`,
  });
}

// ---------- props (vertex-coloured prototypes) ----------
const C = {
  iron: lin(0x23262a), steel: lin(0x7d8388), pale: lin(0xb3aea4), stone: lin(0x96908a), wood: lin(0x6a5744), dark: lin(0x15171a),
  kerb: lin(0x8f8b84), hedge: lin(0x333c27), soil: lin(0x39312a), white: [0.6, 0.6, 0.58], glass: lin(0x2a333c), red: lin(0x6e443b), cream: lin(0xa39b8b), tank: lin(0x5c4c3f), ac: lin(0x8f9190),
};
// The two paint boxes. setupHeights picks one before anything is built and puts
// the first one back when it is done (see cityPaint).
const WORN = { ...C }, FRESH = {
  iron: lin(0x3a4248), steel: lin(0xb4bcc2), pale: lin(0xf2eee4), stone: lin(0xd8d0c2), wood: lin(0xb07f4e), dark: lin(0x2a2e33),
  kerb: lin(0xcfcac0), hedge: lin(0x4f7f34), soil: lin(0x5a4433), white: [0.85, 0.85, 0.83], glass: lin(0x6f93ab), red: lin(0xcf4f3c), cream: lin(0xf6ecd6), tank: lin(0xa4764c), ac: lin(0xe2e4e4),
};
const cityPaint = (day) => { Object.assign(C, day ? FRESH : WORN); };
function carGeo(van, far) {
  const g = new Geo(), P = [1, 1, 1], D = [0.035, 0.038, 0.042], T = [0.05, 0.05, 0.05];
  const ring = (secs, col) => {
    for (let i = 0; i + 1 < secs.length; i++) {
      const [xa, wa, ba, ta, sa] = secs[i], [xb, wb, bb, tb, sb] = secs[i + 1];
      g.quad([xa, ba, wa], [xb, bb, wb], [xb, tb, sb], [xa, ta, sa], col); g.quad([xb, bb, -wb], [xa, ba, -wa], [xa, ta, -sa], [xb, tb, -sb], col);
      g.quad([xa, ta, sa], [xb, tb, sb], [xb, tb, -sb], [xa, ta, -sa], col);
    }
    const f = secs[secs.length - 1], r = secs[0];
    g.quad([f[0], f[2], f[1]], [f[0], f[2], -f[1]], [f[0], f[3], -f[4]], [f[0], f[3], f[4]], col); g.quad([r[0], r[2], -r[1]], [r[0], r[2], r[1]], [r[0], r[3], r[4]], [r[0], r[3], -r[4]], col);
  };
  if (van) {
    ring([[-2.6, 0.95, 0.35, 2.15, 0.88], [1.35, 0.95, 0.35, 2.2, 0.88], [1.9, 0.95, 0.35, 1.2, 0.9], [2.55, 0.86, 0.4, 0.95, 0.8]], P);
    g.quad([1.42, 2.1, 0.8], [1.98, 1.22, 0.86], [1.98, 1.22, -0.86], [1.42, 2.1, -0.8], D);
    for (const s of [1, -1]) { const z = 0.955 * s; const q = [[0.5, 1.2, z], [1.45, 1.2, z], [1.3, 1.95, 0.905 * s], [0.5, 1.95, 0.905 * s]]; s > 0 ? g.quad(q[0], q[1], q[2], q[3], D) : g.quad(q[1], q[0], q[3], q[2], D); }
  } else {
    ring([[-2.2, 0.76, 0.42, 0.74, 0.70], [-2.02, 0.88, 0.28, 0.90, 0.80], [-1.15, 0.90, 0.24, 0.95, 0.83], [0.95, 0.90, 0.24, 0.93, 0.83], [1.9, 0.86, 0.26, 0.80, 0.76], [2.2, 0.72, 0.38, 0.64, 0.64]], P);
    const lo = 0.93, hi = 1.42, a = -1.6, b = 1.02, c = -0.95, d = 0.22, w = 0.79, s = 0.60;
    g.quad([a, lo, w], [b, lo, w], [d, hi, s], [c, hi, s], D); g.quad([b, lo, -w], [a, lo, -w], [c, hi, -s], [d, hi, -s], D);
    g.quad([b, lo, w], [b, lo, -w], [d, hi, -s], [d, hi, s], D); g.quad([a, lo, -w], [a, lo, w], [c, hi, s], [c, hi, -s], D);
    g.quad([c, hi, s], [d, hi, s], [d, hi, -s], [c, hi, -s], P);
  }
  const wx = van ? 1.6 : 1.36, wz = van ? 0.9 : 0.85;
  if (far) for (const s of [1, -1]) { const z = (van ? 0.965 : 0.915) * s; for (const x of [-wx, wx]) { const q = [[x - 0.3, 0.05, z], [x + 0.3, 0.05, z], [x + 0.24, 0.6, z], [x - 0.24, 0.6, z]]; s > 0 ? g.quad(...q, T) : g.quad(q[1], q[0], q[3], q[2], T); } }
  else for (const x of [-wx, wx]) for (const z of [-wz, wz]) g.tube(x, 0.33, z - 0.1, x, 0.33, z + 0.1, 0.33, 0.33, T, 10);
  const fx = van ? 2.56 : 2.17, ly = van ? 0.75 : 0.62, L = [1.6, 1.55, 1.35], B = [1.5, 0.1, 0.06];
  for (const z of [-0.6, 0.6]) { g.quad([fx + 0.03, ly - 0.08, z + 0.14], [fx + 0.03, ly - 0.08, z - 0.14], [fx + 0.03, ly + 0.08, z - 0.14], [fx + 0.03, ly + 0.08, z + 0.14], L); const bx = van ? -2.62 : -2.2; g.quad([bx, ly, z - 0.16], [bx, ly, z + 0.16], [bx, ly + 0.14, z + 0.16], [bx, ly + 0.14, z - 0.16], B); }
  // The dark under a car is what seats it on the road from above.
  g.quad([-2.35, 0.03, 0.98], [2.35, 0.03, 0.98], [2.35, 0.03, -0.98], [-2.35, 0.03, -0.98], [0.012, 0.012, 0.014], null, [0, 1, 0]);
  return g.build();
}
function carGlowGeo() {
  const g = new Geo(), W = [1, 0.84, 0.6], R = [1, 0.07, 0.03];
  g.quad([1.8, 0.16, 2.6], [13, 0.16, 2.6], [13, 0.16, -2.6], [1.8, 0.16, -2.6], mul(W, 0.55), null, [0, 1, 0]);
  g.quad([-6, 0.16, 1.6], [-1.6, 0.16, 1.6], [-1.6, 0.16, -1.6], [-6, 0.16, -1.6], mul(R, 0.5), null, [0, 1, 0]);
  for (const z of [-0.62, 0.62]) {
    g.quad([1.7, 0.78, z + 0.6], [2.9, 0.78, z + 0.6], [2.9, 0.78, z - 0.6], [1.7, 0.78, z - 0.6], mul(W, 2.4), null, [0, 1, 0]);
    g.quad([-2.75, 0.78, z + 0.5], [-1.75, 0.78, z + 0.5], [-1.75, 0.78, z - 0.5], [-2.75, 0.78, z - 0.5], mul(R, 2.0), null, [0, 1, 0]);
    g.quad([2.3, 0.1, z + 0.6], [2.3, 0.1, z - 0.6], [2.3, 1.3, z - 0.6], [2.3, 1.3, z + 0.6], mul(W, 2.0));
    g.quad([-2.3, 0.2, z - 0.5], [-2.3, 0.2, z + 0.5], [-2.3, 1.2, z + 0.5], [-2.3, 1.2, z - 0.5], mul(R, 1.8));
  }
  return g.build();
}
// A walker, coat and trousers coloured per person, limbs swung in the vertex
// shader. `q` thins the rings out for people seen from a rooftop.
function walkerGeo(q) {
  const parts = [], R = (n) => Math.max(4, Math.round(n * q)), skin = lin(0xc79a78), hair = lin(0x2c221c), shoe = lin(0x1c1a1a);
  const add = (geo, col, part, limb, x, y, z, sx = 1, sy = 1, sz = 1) => { geo.scale(sx, sy, sz); geo.translate(x, y, z); parts.push([geo, col, part, limb]); };
  const cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, R(n), 1, true);
  add(new THREE.SphereGeometry(0.1, R(10), R(7)), skin, 0, 0, 0, 1.6, -0.012, 0.86, 1.18, 1);
  // The cap of hair tips back: face in front, nape behind.
  { const g = new THREE.SphereGeometry(0.112, R(10), R(6), 0, 6.283, 0, 1.62); g.rotateX(0.62); add(g, hair, 0, 0, 0, 1.622, 0.006, 0.92, 1.1, 1.02); }
  add(cyl(0.042, 0.055, 0.12, 6), skin, 0, 0, 0, 1.46, 0);
  add(cyl(0.142, 0.15, 0.52, 10), skin, 1, 0, 0, 1.16, 0, 1.2, 1, 0.76);
  add(new THREE.SphereGeometry(0.142, R(10), 3, 0, 6.283, 0, 1.57), skin, 1, 0, 0, 1.415, 0, 1.2, 0.5, 0.76);
  add(cyl(0.15, 0.178, 0.24, 10), skin, 1, 0, 0, 0.82, 0, 1.2, 1, 0.8);
  for (const s of [-1, 1]) {
    add(cyl(0.08, 0.05, 0.80, 6), skin, 2, s < 0 ? 1 : 2, s * 0.092, 0.47, 0);
    add(new THREE.BoxGeometry(0.085, 0.07, 0.24), shoe, 0, s < 0 ? 1 : 2, s * 0.092, 0.045, -0.045);
    { const g = cyl(0.05, 0.036, 0.54, 6); g.rotateZ(s * 0.10); add(g, skin, 1, s < 0 ? 4 : 3, s * 0.214, 1.13, 0); }
    add(new THREE.BoxGeometry(0.055, 0.1, 0.07), skin, 0, s < 0 ? 4 : 3, s * 0.246, 0.82, 0);
  }
  const p = [], n = [], c = [], a = [], idx = []; let nv = 0;
  for (const [g, col, part, limb] of parts) {
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(N.getX(i), N.getY(i), N.getZ(i)); c.push(...col); a.push(part, limb); }
    for (let i = 0; i < g.index.count; i++) idx.push(nv + g.index.getX(i)); nv += P.count; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); out.setAttribute("aPart", new THREE.Float32BufferAttribute(a, 2)); out.setIndex(idx);
  return out;
}
function treeGeo(cards) {
  const g = new Geo(), R = rng(71), W = [1, 1, 1], bark = [0.78, 0.78, 0.78];
  const trunk = new THREE.CylinderGeometry(0.11, 0.17, 2.6, 7, 1, true), U = trunk.attributes.uv;
  for (let i = 0; i < U.count; i++) U.setXY(i, 0.60 + U.getX(i) * 0.35, 0.03 + U.getY(i) * 0.24);
  g.add(trunk, new THREE.Matrix4().makeTranslation(0, 1.3, 0), bark); trunk.dispose();
  // A crown is a few lobes, not one ball. Each has a dark core and leaf cards
  // lying half along its surface, half askew.
  const lobes = [[0, 3.55, 0, 1.15], [0.62, 4.35, 0.2, 0.85], [-0.6, 4.15, -0.35, 0.9], [0.1, 4.95, -0.1, 0.72], [-0.15, 3.75, 0.8, 0.75], [0.45, 3.6, -0.75, 0.78]].slice(0, cards < 20 ? 4 : 6);
  const n = new THREE.Vector3(), p = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), per = Math.round(cards / lobes.length);
  lobes.forEach(([lx, ly, lz, r], L) => {
    const core = new THREE.IcosahedronGeometry(1, L ? 0 : 1), K = core.attributes.uv;
    for (let i = 0; i < K.count; i++) K.setXY(i, 0.03 + (K.getX(i) % 1) * 0.4, 0.03 + K.getY(i) * 0.24);
    g.add(core, new THREE.Matrix4().makeScale(r * 0.86, r * 0.8, r * 0.86).setPosition(lx, ly, lz), mul(W, 0.45 + 0.07 * (ly - 3.5))); core.dispose();
    for (let i = 0; i < per; i++) {
      const y = 1 - (i + 0.5) / per * 1.7, a = i * 2.39996 + L, q0 = Math.sqrt(Math.max(0, 1 - y * y));
      n.set(Math.cos(a) * q0, y, Math.sin(a) * q0); p.set(lx, ly, lz).addScaledVector(n, r * (0.9 + R() * 0.22));
      t.set(-n.z, (R() - 0.5) * 0.9, n.x).normalize(); b.crossVectors(n, t).normalize().addScaledVector(n, (R() - 0.35) * 0.9).normalize();
      const s = r * (0.72 + R() * 0.3), q = (u, v) => [p.x + t.x * u * s + b.x * v * s, p.y + t.y * u * s + b.y * v * s, p.z + t.z * u * s + b.z * v * s];
      const sh = (0.62 + 0.4 * clamp01(0.5 + n.y * 0.6)) * (0.8 + 0.11 * (p.y - 3)), m = [n.x * 0.8 + lx * 0.4, n.y * 0.8 + 0.3, n.z * 0.8 + lz * 0.4], l = Math.hypot(...m);
      g.quad(q(-1, -0.85), q(1, -0.85), q(1, 0.85), q(-1, 0.85), mul(W, sh), [0.2, 0.42, 0.8, 0.99], [m[0] / l, m[1] / l, m[2] / l]);
    }
  });
  return g.build();
}

// Striped canvas over a window of width w, on a wall facing (nx, nz).
function awning(G, x, z, w, nx, nz, y, cols, d = 1.35) {
  const n = Math.max(3, Math.round(w / 0.55)), tx = -nz, tz = nx;
  for (let i = 0; i < n; i++) {
    const a = -w / 2 + i * w / n, b = a + w / n, col = cols[i % cols.length], P = (u, o, yy) => [x + tx * u + nx * o, yy, z + tz * u + nz * o];
    G.quad(P(b, d, y - 0.55), P(a, d, y - 0.55), P(a, 0.03, y), P(b, 0.03, y), col); G.quad(P(a, d, y - 0.55), P(b, d, y - 0.55), P(b, 0.03, y), P(a, 0.03, y), mul(col, 0.45));
    G.quad(P(b, d, y - 0.8), P(a, d, y - 0.8), P(a, d, y - 0.55), P(b, d, y - 0.55), col); G.quad(P(a, d, y - 0.8), P(b, d, y - 0.8), P(b, d, y - 0.55), P(a, d, y - 0.55), mul(col, 0.6));
  }
}
function lampPost(G, bulbs, x, z, y, kind, ang = 0) {
  if (kind === "globe") {
    G.tube(x, y, z, x, y + 0.5, z, 0.13, 0.09, C.iron, 8); G.tube(x, y + 0.5, z, x, y + 3.5, z, 0.055, 0.04, C.iron, 6);
    for (const s of [-1, 1]) { G.tube(x, y + 3.3, z, x + s * 0.42, y + 3.5, z, 0.025, 0.025, C.iron, 5); bulbs.push([x + s * 0.42, y + 3.68, z, 0.17]); }
    bulbs.push([x, y + 3.82, z, 0.17]);
  } else {
    const dx = Math.cos(ang), dz = Math.sin(ang);
    G.tube(x, y, z, x, y + 6.6, z, 0.10, 0.06, C.iron, 6); G.tube(x, y + 6.5, z, x + dx * 1.7, y + 6.9, z + dz * 1.7, 0.045, 0.04, C.iron, 5);
    G.box(x + dx * 1.7 - 0.28, y + 6.82, z + dz * 1.7 - 0.13, x + dx * 1.7 + 0.28, y + 6.94, z + dz * 1.7 + 0.13, C.iron);
    bulbs.push([x + dx * 1.7, y + 6.78, z + dz * 1.7, 0.15]);
  }
}
function bench(G, x, z, y, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), P = (u, w) => [x + u * c + w * s, z - u * s + w * c];
  for (const w of [-0.18, 0, 0.18]) { const [ax, az] = P(-0.85, w), [bx, bz] = P(0.85, w); G.tube(ax, y + 0.45, az, bx, y + 0.45, bz, 0.055, 0.055, C.wood, 4); }
  for (const hh of [0.66, 0.84]) { const [ax, az] = P(-0.85, 0.27), [bx, bz] = P(0.85, 0.27); G.tube(ax, y + hh, az, bx, y + hh, bz, 0.055, 0.055, C.wood, 4); }
  for (const u of [-0.7, 0.7]) { const [ax, az] = P(u, -0.2), [bx, bz] = P(u, 0.28); G.tube(ax, y, az, ax, y + 0.43, az, 0.03, 0.03, C.iron, 4); G.tube(bx, y, bz, bx, y + 0.88, bz, 0.03, 0.03, C.iron, 4); }
}
// Parasol, round table and chairs. `cols` alternate round the canopy.
function cafeSet(G, x, z, y, cols, seed, parasol = true) {
  const R = rng(seed);
  if (parasol) {
    G.tube(x, y, z, x, y + 2.55, z, 0.03, 0.025, C.wood, 6);
    const n = 8, rr = 1.45, a0 = R() * 1; for (let i = 0; i < n; i++) {
      const a = a0 + i / n * 6.2832, b = a0 + (i + 1) / n * 6.2832, A = [x + Math.cos(a) * rr, y + 2.12, z + Math.sin(a) * rr], B = [x + Math.cos(b) * rr, y + 2.12, z + Math.sin(b) * rr], T = [x, y + 2.62, z], col = cols[i % cols.length];
      G.quad(B, A, T, T, col); G.quad(A, B, [B[0], B[1] - 0.16, B[2]], [A[0], A[1] - 0.16, A[2]], mul(col, 0.8)); G.quad(A, B, T, T, mul(col, 0.42));
    }
  }
  G.tube(x + 0.0, y, z, x, y + 0.72, z, 0.03, 0.03, C.iron, 5); G.tube(x, y + 0.72, z, x, y + 0.75, z, 0.38, 0.38, C.pale, 14); G.tube(x, y, z, x, y + 0.03, z, 0.24, 0.22, C.iron, 10);
  const k = 2 + (R() * 2 | 0); for (let i = 0; i < k; i++) chair(G, x + Math.cos(i / k * 6.28 + seed) * 0.72, z + Math.sin(i / k * 6.28 + seed) * 0.72, y, i / k * 6.28 + seed);
}
// A bistro chair whose back is away from the direction `ang` points in from.
function chair(G, x, z, y, ang, col = C.wood) {
  const c = Math.cos(ang), s = Math.sin(ang), P = (u, w) => [x + u * c - w * s, z + u * s + w * c];
  const q = [P(-0.2, -0.2), P(-0.2, 0.2), P(0.2, 0.2), P(0.2, -0.2)];
  G.quad([q[0][0], y + 0.46, q[0][1]], [q[1][0], y + 0.46, q[1][1]], [q[2][0], y + 0.46, q[2][1]], [q[3][0], y + 0.46, q[3][1]], col, null, [0, 1, 0]);
  G.quad([q[3][0], y + 0.44, q[3][1]], [q[2][0], y + 0.44, q[2][1]], [q[1][0], y + 0.44, q[1][1]], [q[0][0], y + 0.44, q[0][1]], mul(col, 0.4), null, [0, -1, 0]);
  for (const [u, w, hh] of [[-0.18, -0.18, 0.46], [-0.18, 0.18, 0.46], [0.18, -0.18, 0.88], [0.18, 0.18, 0.88]]) { const [a, b] = P(u, w); G.tube(a, y, b, a, y + hh, b, 0.014, 0.014, C.iron, 4); }
  for (const hh of [0.62, 0.74, 0.86]) { const [a, b] = P(0.18, -0.18), [d, e] = P(0.18, 0.18); G.tube(a, y + hh, b, d, y + hh, e, 0.018, 0.018, col, 4); }
}
function planterBox(G, x0, z0, x1, z1, y, h, col, plant, seed = 1) {
  const R = rng(seed);
  G.box(x0, y, z0, x1, y + h, z1, col, { topCol: C.soil, lowCol: mul(col, 0.7) });
  const n = Math.max(2, Math.round((x1 - x0 + z1 - z0) * 5)), sx = (x1 - x0) / 2 - 0.05, sz = (z1 - z0) / 2 - 0.05, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (let i = 0; i < n; i++) {
    const x = cx + (R() * 2 - 1) * sx, z = cz + (R() * 2 - 1) * sz, r = 0.09 + R() * 0.10;
    G.ball(x, y + h + r * 0.5, z, r, mul(C.hedge, 0.8 + R() * 0.7), 6, 4, 0.9);
    if (plant && R() < 0.8) G.ball(x + (R() - 0.5) * 0.1, y + h + r * 1.2, z + (R() - 0.5) * 0.1, 0.035 + R() * 0.03, plant[(R() * plant.length) | 0], 5, 4);
  }
}

// ---------- the city ----------
// opts: { rung, hour, offsetZ, reach, reserve: [x0,z0,x1,z1] | null, row: { z0, z1, gap } | null,
//   own: the player's building as wall boxes, pots: [x, z, scale, y] small trees } (own and pots in world z)
function buildCity(opts) {
  const { rung, hour: H } = opts, day = H.day, dk = day ? "D" : "", Q = sceneQuality(), low = Q === "low", seed = rng(4021);
  const group = new THREE.Group();
  group.name = "city"; group.position.z = opts.offsetZ || 0;
  group.userData.noCollide = true;
  const U = {
    uFogC: { value: V3(H.hor) }, uFogS: { value: V3(mul(H.glow, H.glowK * 0.8)) }, uSunD: { value: H.sunDir }, uFog: { value: new THREE.Vector2(H.fog[0], H.fog[1]) },
    uT: { value: 0 }, uNight: { value: H.night }, uWet: { value: H.wet }, tN: { value: noiseTex().map },
    // The mist takes the sky's colour by day and the street lamps' by night.
    uMist: { value: new THREE.Vector4(...H.mist) }, uMistC: { value: V3(H.night > 0.9 ? [0.100, 0.080, 0.066] : mixc(H.hor, H.cloudL, 0.25)) },
    tShC: { value: null }, uShC: { value: new THREE.Matrix4() }, uShP: { value: new THREE.Vector3() },
  };
  const reach = opts.reach * (low ? (rung > 1 ? 0.85 : 0.62) : 1);
  const casters = [];
  const add = (geo, mat, o = {}) => {
    const m = geo.isMesh || geo.isPoints ? geo : new THREE.Mesh(geo, mat);
    m.castShadow = false; m.receiveShadow = !!o.recv; if (o.cast) casters.push(m);
    m.userData.noCollide = m.userData.noPick = true; // No screen-space occlusion out here: over a hundred metres it found no
    // corners, it only smeared a grey ghost round every distant roofline.
    m.userData.ssaoSkip = true;
    m.matrixAutoUpdate = false; m.updateMatrix();
    group.add(m); return m;
  };

  // --- blocks ---
  // Column / row intervals of the street grid; column 0 is the square's.
  const colX = (i) => i === 0 ? [-40, 40] : i > 0 ? [40 + HALF * 2 + (i - 1) * PITCH, 40 + HALF * 2 + (i - 1) * PITCH + 54] : [-(40 + HALF * 2 + (-i - 1) * PITCH) - 54, -(40 + HALF * 2 + (-i - 1) * PITCH)];
  const rowZ = (j) => j === 0 ? [SQ.z0, SQ.z1] : j > 0 ? [-89 - (j - 1) * PITCH - 54, -89 - (j - 1) * PITCH] : [-5 + (-j - 1) * PITCH, 49 + (-j - 1) * PITCH];
  const NC = Math.ceil(reach / PITCH) + 1, blocks = [];
  const front = opts.row ? 0 : 1;           // with a house row behind you, nothing north of it shows
  for (let j = -NC; j <= NC + 2; j++) for (let i = -NC; i <= NC; i++) {
    const [x0, x1] = colX(i), [z0, z1] = rowZ(j), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, d = Math.hypot(cx, cz + 47);
    if (j < 0 && !front) continue;
    if (j === RIVER_ROW) continue;
    if (d > reach && !(i === 0 && j > 0 && d < 780)) continue;
    if (i === 0 && j === 0) continue;       // the square itself
    if (i === 0 && j > 0) { blocks.push({ x0: -40, x1: -AVE, z0, z1, i, j, d, ave: 1 }, { x0: AVE, x1: 40, z0, z1, i, j, d, ave: -1 }); continue; }
    blocks.push({ x0, x1, z0, z1, i, j, d, ave: 0, park: (i === 1 && j === 0) || (i === -2 && j === 2) || (i === 3 && j === 3) || (i === -3 && j === -1) });
  }

  const F = {}; for (const k of KINDS) F[k] = new Geo(true);
  const roofs = new Geo(), props = new Geo(), pave = new Geo(), grass = new Geo(), bulbs = [], beacons = [], trees = [];
  // Tints: many hues per material, all within what that material can be.
  const TINT = day ? {
    brick: [0xcf9478, 0xc07f6a, 0xd6ad8c, 0xdcbd9e, 0xb8796a, 0xe0c8ac].map(lin), stone: [0xf4ead6, 0xefe2cc, 0xf6f0e2, 0xe8dcc8, 0xf0dcc0].map(lin),
    glass: [0xb6d2e2, 0xa3c4d8, 0xc6dbe4, 0x9ec6d2, 0xc8d6da].map(lin), plaster: [0xf0d494, 0xeab896, 0xf4ecda, 0xbdd3bf, 0xe0a088, 0xb4cbdc, 0xe9c0b6].map(lin), slab: [0xf2eee4, 0xdfe6ea, 0xf0dcbc, 0xd6dfe0].map(lin),
  } : {
    brick: [0x9a5c49, 0x7d4a3d, 0x9c7053, 0x8a6650, 0x6e4639, 0xa3876a].map(lin), stone: [0xbcb3a2, 0xa89f90, 0xc4bcae, 0x9a9287, 0xb0a696].map(lin),
    glass: [0x84949d, 0x6f8089, 0x8c969c, 0x65757e, 0x8f9694].map(lin), plaster: [0xc4ad83, 0xb89a7e, 0xc8bda6, 0xa3ac9a, 0xb1876f, 0xbdab9c, 0x98a6ae].map(lin), slab: [0xb2aea5, 0x9b9b97, 0xa49b8c, 0x8b8e91].map(lin),
  };
  const ROOF = (day ? [0xa39c90, 0x8d9092, 0xbf7a5a, 0x7f9a68, 0xb9ae9c] : [0x5f5e5b, 0x4c4c4d, 0x76716a, 0x45474a, 0x84807a]).map(lin), TILE = (day ? [0xc96f4c, 0xb9603f, 0xd4835e, 0xa8573c] : [0x714d40, 0x65493e, 0x7a5a4c, 0x4c4e52]).map(lin);
  const pick = (a) => a[(seed() * a.length) | 0];

  const walls = (G, x0, z0, x1, z1, y0, y1, nv, tint, sd, lit, bay = BAY, vScale = 0.25) => {
    const u0 = (sd * 97 | 0) % 4 * 0.25, v1 = nv * vScale, b = [sd, lit];
    const w = (ax, az, bx, bz, n) => { const nu = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / bay)) * 0.25; G.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], tint, [u0, 0, u0 + nu, v1], n, b); };
    w(x0, z1, x1, z1, [0, 0, 1]); w(x1, z0, x0, z0, [0, 0, -1]); w(x1, z1, x1, z0, [1, 0, 0]); w(x0, z0, x0, z1, [-1, 0, 0]);
  };
  // A band standing proud of the wall: cornices, plinths, parapets.
  const band = (x0, z0, x1, z1, y0, y1, out, col) => props.box(x0 - out, y0, z0 - out, x1 + out, y1, z1 + out, col, { noTop: true, bottom: out > 0.05, lowCol: mul(col, 0.72) });
  const flatRoof = (x0, z0, x1, z1, y, rim, col, rimCol, det) => {
    roofs.flat(x0, z0, x1, z1, y, col, 8);
    if (!det) return;
    const t = 0.35, h = rim;
    band(x0, z0, x1, z1, y - 0.5, y + h, 0.02, rimCol);
    props.quad([x0, y, z0 + t], [x1, y, z0 + t], [x1, y + h, z0 + t], [x0, y + h, z0 + t], mul(rimCol, 0.8)); props.quad([x1, y, z1 - t], [x0, y, z1 - t], [x0, y + h, z1 - t], [x1, y + h, z1 - t], mul(rimCol, 0.8));
    props.quad([x0 + t, y, z1], [x0 + t, y, z0], [x0 + t, y + h, z0], [x0 + t, y + h, z1], mul(rimCol, 0.8)); props.quad([x1 - t, y, z0], [x1 - t, y, z1], [x1 - t, y + h, z1], [x1 - t, y + h, z0], mul(rimCol, 0.8));
    props.flat(x0, z0, x1, z0 + t, y + h, rimCol); props.flat(x0, z1 - t, x1, z1, y + h, rimCol); props.flat(x0, z0 + t, x0 + t, z1 - t, y + h, rimCol); props.flat(x1 - t, z0 + t, x1, z1 - t, y + h, rimCol);
  };
  const clutter = (x0, z0, x1, z1, y, det) => {
    const w = x1 - x0 - 3, d = z1 - z0 - 3; if (w < 2 || d < 2) return;
    const at = () => [x0 + 1.5 + seed() * w, z0 + 1.5 + seed() * d];
    { const [x, z] = at(), s = 1.4 + seed() * 1.2; props.box(x - s, y, z - 1.4, x + s, y + 2.5, z + 1.4, mul(C.stone, 0.7 + seed() * 0.4), { topCol: ROOF[2] }); }
    const n = det > 1 ? 4 + (seed() * 4 | 0) : 1 + (seed() * 2 | 0);
    for (let i = 0; i < n; i++) { const [x, z] = at(), s = 0.5 + seed() * 0.7; props.box(x - s, y + 0.1, z - s * 0.7, x + s, y + 0.9 + seed() * 0.5, z + s * 0.7, mul(C.ac, 0.7 + seed() * 0.5)); }
    if (det > 1 && seed() < 0.45) { const [x, z] = at(); for (const q of [-0.8, 0.8]) for (const e of [-0.8, 0.8]) props.tube(x + q, y, z + e, x + q, y + 1.8, z + e, 0.06, 0.06, C.iron, 4); props.tube(x, y + 1.7, z, x, y + 4, z, 1.15, 1.1, C.tank, 12); props.tube(x, y + 4, z, x, y + 4.9, z, 1.25, 0.05, mul(C.tank, 0.7), 12); }
    if (det > 1) for (let i = 0; i < 3; i++) { const [x, z] = at(); if (seed() < 0.5) { props.tube(x, y, z, x, y + 1.9, z, 0.025, 0.02, C.iron, 3); for (let q = 0; q < 4; q++) props.box(x - 0.36 + q * 0.03, y + 1.25 + q * 0.17, z - 0.008, x + 0.36 - q * 0.03, y + 1.27 + q * 0.17, z + 0.008, C.steel); } else { props.tube(x, y, z, x, y + 0.7, z, 0.03, 0.03, C.iron, 3); props.tube(x, y + 0.75, z, x + 0.16, y + 0.9, z + 0.16, 0.36, 0.30, mul(C.pale, 0.8), 9); } }
    if (det && seed() < 0.4) { const [x, z] = at(), hh = 3 + seed() * 4; props.tube(x, y, z, x, y + hh, z, 0.05, 0.02, C.steel, 4); for (let i = 1; i < 4; i++) props.box(x - 0.5, y + hh * (0.4 + i * 0.15), z - 0.015, x + 0.5, y + hh * (0.4 + i * 0.15) + 0.03, z + 0.015, C.steel); }
  };
  const hipRoof = (x0, z0, x1, z1, y, col) => {
    const o = 0.45, h = Math.min(x1 - x0, z1 - z0) * 0.27; x0 -= o; z0 -= o; x1 += o; z1 += o;
    const along = x1 - x0 > z1 - z0, k = Math.min(x1 - x0, z1 - z0) / 2, a = along ? [x0 + k, y + h, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h, z0 + k], b = along ? [x1 - k, y + h, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h, z1 - k];
    const A = [x0, y, z1], B = [x1, y, z1], D = [x1, y, z0], E = [x0, y, z0], uv = [0, 0, 1.5, 0.8];
    if (along) { roofs.quad(A, B, b, a, col, uv); roofs.quad(D, E, a, b, mul(col, 0.92), uv); roofs.quad(B, D, b, b, col, uv); roofs.quad(E, A, a, a, col, uv); }
    else { roofs.quad(B, D, a, b, col, uv); roofs.quad(E, A, b, a, mul(col, 0.92), uv); roofs.quad(A, B, b, b, col, uv); roofs.quad(D, E, a, a, col, uv); }
    for (let i = 0; i < 2; i++) { const x = x0 + 2 + seed() * (x1 - x0 - 4), z = z0 + 2 + seed() * (z1 - z0 - 4); props.box(x - 0.35, y + 0.4, z - 0.35, x + 0.35, y + h + 0.9, z + 0.35, lin(0x6d5247)); }
  };
  const building = (x0, z0, x1, z1, floors, kind, det, faces) => {
    const sd = 0.03 + seed() * 0.94, tint = mul(pick(TINT[kind]), 0.86 + seed() * 0.24), G = F[kind], trim = day ? lin(0xf5efe2) : kind === "brick" ? lin(0x9a9184) : mul(tint, 0.92);
    const lit = clamp01(H.lit * (0.55 + seed() * 0.9) * (kind === "glass" ? 1.15 : 1));
    let y = PAVE, top = floors;
    if (kind !== "glass" && kind !== "slab" || det > 1) {
      if (det > 0) { walls(F.shop, x0, z0, x1, z1, y, y + SHOP_H, 1, mul([1, 1, 1], 0.8 + seed() * 0.25), sd, H.night ? 0.9 : 0, BAY, 1); y += SHOP_H; if (det > 1) band(x0, z0, x1, z1, y - 0.25, y + 0.18, 0.18, trim); top--; }
    }
    if (floors > 15) {
      const tiers = floors > 26 ? 3 : 2, step = (Math.min(x1 - x0, z1 - z0)) * 0.09; let rest = top;
      for (let t = 0; t < tiers; t++) {
        const f = t === tiers - 1 ? rest : Math.round(top * (t ? 0.3 : 0.46)); rest -= f;
        walls(G, x0, z0, x1, z1, y, y + f * STOREY, f, tint, sd, lit); y += f * STOREY;
        flatRoof(x0, z0, x1, z1, y, 0.9, pick(ROOF), trim, det || t === tiers - 1);
        if (t < tiers - 1) { x0 += step; x1 -= step; z0 += step; z1 -= step; } }
      props.box(x0 + 2, y, z0 + 2, x1 - 2, y + 4, z1 - 2, mul(tint, 0.55), { topCol: ROOF[3] });
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, mh = seed() < 0.45 ? 8 + seed() * 13 : 0; if (mh) { props.tube(mx, y + 4, mz, mx, y + 4 + mh, mz, 0.25, 0.05, C.steel, 5); beacons.push([mx, y + 4 + mh, mz]); }
      return y;
    }
    walls(G, x0, z0, x1, z1, y, y + top * STOREY, top, tint, sd, lit); y += top * STOREY;
    if (det && (kind === "plaster" || (kind === "brick" && floors < 6)) && seed() < 0.62) { band(x0, z0, x1, z1, y - 0.35, y + 0.02, 0.4, trim); hipRoof(x0, z0, x1, z1, y, pick(TILE)); }
    else {
      if (det && kind !== "glass") band(x0, z0, x1, z1, y - 0.55, y - 0.05, kind === "stone" ? 0.55 : 0.32, trim);
      flatRoof(x0, z0, x1, z1, y, kind === "glass" ? 1.3 : 0.85, pick(ROOF), kind === "glass" ? lin(0x656c71) : trim, det);
      if (det || seed() < 0.8) clutter(x0, z0, x1, z1, y, det);
    }
    if (det > 1 && faces && kind !== "glass") for (const [nx, nz] of faces) {
      const wid = nx ? z1 - z0 : x1 - x0, n = Math.round(wid / BAY), tx = -nz, tz = nx, wx = nx ? (nx > 0 ? x1 : x0) : (x0 + x1) / 2, wz = nz ? (nz > 0 ? z1 : z0) : (z0 + z1) / 2;
      for (let f = 0; f < top; f++) for (let i = 0; i < n; i++) if (seed() < (low ? 0.06 : 0.13)) {
        const u = -wid / 2 + (i + 0.18) * wid / n, yy = PAVE + SHOP_H + f * STOREY + 0.15, cx = wx + tx * u + nx * 0.2, cz = wz + tz * u + nz * 0.2, hx = nx ? 0.19 : 0.42, hz = nx ? 0.42 : 0.19;
        props.box(cx - hx, yy, cz - hz, cx + hx, yy + 0.56, cz + hz, mul(C.ac, 0.75 + seed() * 0.4), { bottom: true, lowCol: mul(C.ac, 0.5) });
      }
      { const u = wid / 2 - 0.35, px = wx + tx * u + nx * 0.09, pz = wz + tz * u + nz * 0.09; props.tube(px, PAVE, pz, px, y, pz, 0.06, 0.06, mul(tint, 0.45), 5); }
    }
    // Balconies and awnings on the sides the square sees.
    if (det > 1 && faces) for (const [nx, nz] of faces) {
      const wid = nx ? z1 - z0 : x1 - x0, wx = nx ? (nx > 0 ? x1 : x0) : (x0 + x1) / 2, wz = nz ? (nz > 0 ? z1 : z0) : (z0 + z1) / 2, tx = -nz, tz = nx;
      if (seed() < 0.8) { const cols = pick(day ? [[C.red, C.cream], [lin(0x3f8f78), C.cream], [lin(0x3a78a8), C.cream], [lin(0xe0a83a), C.cream], [C.red]] : [[C.red], [lin(0x3a4a44)], [lin(0x3c4754), C.cream], [lin(0x6b604c)], [lin(0x4b4a48)]]), n = Math.max(1, Math.round(wid / 6.4)); for (let i = 0; i < n; i++) if (seed() < 0.45) { const u = -wid / 2 + (i + 0.5) * wid / n; awning(props, wx + tx * u, wz + tz * u, 4.6, nx, nz, PAVE + 3.35, cols); } }
      if (!low && (kind === "plaster" || kind === "stone") && floors < 9) {
        const n = Math.round(wid / BAY); for (let f = 0; f < top; f++) for (let i = 0; i < n; i++) if ((i * 7 + f * 3 + (sd * 9 | 0)) % (kind === "stone" ? 4 : 3) === 0) {
          const u = -wid / 2 + (i + 0.5) * wid / n, y0 = PAVE + SHOP_H + f * STOREY + 0.28, cx = wx + tx * u + nx * 0.42, cz = wz + tz * u + nz * 0.42, hx = nx ? 0.42 : 0.95, hz = nx ? 0.95 : 0.42;
          props.box(cx - hx, y0, cz - hz, cx + hx, y0 + 0.12, cz + hz, trim, { bottom: true, lowCol: mul(trim, 0.6) });
          const rx = wx + tx * u + nx * 0.8, rz = wz + tz * u + nz * 0.8, ex = Math.abs(tx) * 0.93, ez = Math.abs(tz) * 0.93;
          for (const h of [0.55, 1]) props.box(rx - ex - 0.02, y0 + h, rz - ez - 0.02, rx + ex + 0.02, y0 + h + 0.05, rz + ez + 0.02, C.iron);
          if (rung < 3) for (let b = -3; b <= 3; b++) props.box(rx + tx * b * 0.3 - 0.015, y0 + 0.1, rz + tz * b * 0.3 - 0.015, rx + tx * b * 0.3 + 0.015, y0 + 1, rz + tz * b * 0.3 + 0.015, C.iron, { noTop: true });
          if (seed() < 0.4) props.box(rx - ex * 0.8, y0 + 0.75, rz - ez * 0.8 - 0.05, rx + ex * 0.8, y0 + 1.08, rz + ez * 0.8 + 0.05, pick(day ? [C.hedge, lin(0xe26d6a), C.hedge, lin(0xf0c24c)] : [C.hedge, mul(C.pale, 0.9), lin(0x5a6470), C.ac]));
        }
      }
    }
    return y;
  };

  // How tall a place is built: low round the square, two clusters of towers.
  const clusters = [[-215, -345, 125, 38], [250, -420, 130, 46], [150, 210, 90, 16], [-330, 60, 100, 18]];
  const floorsAt = (x, z) => {
    const d = Math.hypot(x, z + 47); let f = d < 125 ? 4 + seed() * 3.4 : d < 280 ? 5 + seed() * 6 : 4 + seed() * 9;
    for (const [cx, cz, r, h] of clusters) { const q = Math.hypot(x - cx, z - cz) / r; if (q < 1) f += (0.25 + 0.75 * seed()) * h * (1 - q * q); }
    if (z < -500) f = Math.min(f, 7);         // the river opens the view
    return Math.max(3, Math.min(58, Math.round(f)));
  };
  const res = opts.reserve;
  for (const B of blocks) {
    const det = B.d < (low ? 95 : 150) ? 2 : B.d < (low ? 190 : 330) ? 1 : 0, s = 3.5, far = det === 0;
    // Pavement: slab, pale kerbstone, and a darker strip where walls meet it.
    const kerb = (x0, z0, x1, z1, T, col) => {
      if (far) { T.flat(x0, z0, x1, z1, PAVE, col, 3.2); return; }
      const t = 0.35; T.flat(x0 + t, z0 + t, x1 - t, z1 - t, PAVE, col, T === pave ? 3.2 : 5);
      props.box(x0, 0, z0, x1, PAVE, z0 + t, C.kerb); props.box(x0, 0, z1 - t, x1, PAVE, z1, C.kerb); props.box(x0, 0, z0 + t, x0 + t, PAVE, z1 - t, C.kerb); props.box(x1 - t, 0, z0 + t, x1, PAVE, z1 - t, C.kerb);
    };
    if (B.park) {
      kerb(B.x0, B.z0, B.x1, B.z1, grass, [1, 1, 1]);
      const cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, w = (B.x1 - B.x0) / 2, h = (B.z1 - B.z0) / 2;
      for (const [ax, az, bx, bz] of [[-w, -1.4, w, 1.4], [-1.4, -h, 1.4, h]]) pave.flat(cx + ax + 0.4, cz + az + 0.4, cx + bx - 0.4, cz + bz - 0.4, PAVE + 0.07 + (ax < -2 ? 0.03 : 0), lin(0xe6d3b0), 3.2);
      const n = low ? 14 : 40; for (let i = 0; i < n; i++) { const x = B.x0 + 3 + seed() * (w * 2 - 6), z = B.z0 + 3 + seed() * (h * 2 - 6); if (Math.abs(x - cx) > 3 && Math.abs(z - cz) > 3) trees.push([x, z, 1.15 + seed() * 0.7]); }
      continue;
    }
    kerb(B.x0, B.z0, B.x1, B.z1, pave, [1, 1, 1]);
    const X0 = B.x0 + s, X1 = B.x1 - s, Z0 = B.z0 + s, Z1 = B.z1 - s, narrow = X1 - X0 < 30;
    const cut = (a, b, n) => { const out = [a]; for (let i = 1; i < n; i++) out.push(a + (b - a) * (i / n + (seed() - 0.5) * 0.12)); out.push(b); return out; };
    const nx = narrow ? (B.d > 420 ? 1 : 2) : X1 - X0 > 60 ? 4 : far && B.d > 520 ? 2 : 3, nz = far && B.d > 520 ? 2 : 3, xs = cut(X0, X1, nx), zs = cut(Z0, Z1, nz);
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const x0 = xs[a], x1 = xs[a + 1], z0 = zs[b], z1 = zs[b + 1], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (res && x1 > res[0] && x0 < res[2] && z1 > res[1] && z0 < res[3]) continue;
      if (nx > 2 && nz > 2 && a > 0 && a < nx - 1 && b === 1) {      // a courtyard in the middle
        grass.flat(x0 + 1, z0 + 1, x1 - 1, z1 - 1, PAVE + 0.06, [0.9, 0.9, 0.9], 5);
        if (det) for (let i = 0; i < 2; i++) trees.push([x0 + 3 + seed() * (x1 - x0 - 6), z0 + 3 + seed() * (z1 - z0 - 6), 1 + seed() * 0.4]);
        continue;
      }
      let f = floorsAt(cx, cz);
      if (B.ave && B.d < 420) f = 6 + (seed() * 3 | 0);              // an even cornice line down the avenue
      const kind = f > 13 ? pick(["glass", "glass", "slab", "stone"]) : B.ave ? pick(["stone", "stone", "plaster", "brick"]) : B.d < 160 ? pick(["stone", "plaster", "brick", "plaster", "brick"]) : pick(["brick", "slab", "plaster", "stone", "slab", "glass"]);
      const faces = []; if (B.d < 90) { if (B.i === 1 && a === 0) faces.push([-1, 0]); if (B.i === -1 && a === nx - 1) faces.push([1, 0]); if (B.j === 1 && b === nz - 1) faces.push([0, 1]); }
      building(x0, z0, x1, z1, f, kind, det, faces.length ? faces : null);
    }
    // Street trees and lamps along the near pavements.
    if (B.d < 330) {
      const step = B.ave ? 9 : 13;
      for (let z = B.z0 + 5; z < B.z1 - 3; z += step) { if (B.ave > 0) trees.push([B.x1 - 1.5, z, 0.95 + seed() * 0.25]); else if (B.ave < 0) trees.push([B.x0 + 1.5, z, 0.95 + seed() * 0.25]); else if (det > 1 && seed() < 0.7) trees.push([B.i > 0 ? B.x0 + 1.4 : B.x1 - 1.4, z, 0.8 + seed() * 0.3]); }
      if (det) for (let z = B.z0 + 9; z < B.z1; z += 18) { const lx = B.ave > 0 ? B.x1 - 0.9 : B.ave < 0 ? B.x0 + 0.9 : B.i > 0 ? B.x0 + 0.9 : B.x1 - 0.9; lampPost(props, bulbs, lx, z, PAVE, "street", B.ave > 0 || (!B.ave && B.i < 0) ? 0 : Math.PI); }
      if (det > 1) for (let x = B.x0 + 9; x < B.x1; x += 18) lampPost(props, bulbs, x, B.j > 0 ? B.z1 - 0.9 : B.z0 + 0.9, PAVE, "street", B.j > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
  }

  // --- the row of houses you stand in front of (street-level rungs) ---
  if (opts.row) {
    const { z0, z1, gap } = opts.row;
    pave.flat(SQ.x0, z0 - 3.5, SQ.x1, SQ.z1, PAVE + 0.02, [1, 1, 1], 3.2);
    for (const s of [-1, 1]) { let a = gap; while (a < 38) { const b = Math.min(40, a + 10 + seed() * 5) > 36 ? 40 : a + 10 + seed() * 5; building(s > 0 ? a : -b, z0, s > 0 ? b : -a, z1, 3, pick(["plaster", "stone", "brick", "plaster"]), 2, [[0, -1]]); a = b; } }
  }

  const off = opts.offsetZ || 0;
  for (const o of opts.own || []) {
    const n = Math.max(1, Math.round((o.y1 - o.y0) / STOREY)), tint = lin(o.tint), z0 = o.z0 - off, z1 = o.z1 - off;
    if (o.kind === "shop") { walls(F.shop, o.x0, z0, o.x1, z1, o.y0, o.y1, 1, tint, 0.37, 0.9, BAY, 1); continue; }
    walls(F[o.kind], o.x0, z0, o.x1, z1, o.y0, o.y1, n, tint, 0.37, H.lit * 0.85);
    // The wall under your feet: a ledge at every floor, pipes and piers all the
    // way down. They crowd together toward the street, and that is what an eye
    // reads as height.
    if (rung > 1 && o.y0 < 1) {
      const gl = o.kind === "glass", w = o.x1 - o.x0;
      for (let f = 1; f < n; f++) { const y = o.y0 + (o.y1 - o.y0) * f / n; if (o.y1 - y < 2) continue; const big = f % 6 === 0, q = gl ? 0.10 : big ? 0.42 : 0.16; props.box(o.x0 - q, y - (big ? 0.24 : 0.1), z0 - q, o.x1 + q, y + 0.05, z0 + 0.05, mul(tint, big ? 0.62 : 0.8), { bottom: true, lowCol: mul(tint, 0.4) }); }
      for (let i = 0; i <= Math.round(w / BAY); i += gl ? 1 : 2) { const x = o.x0 + i * BAY * (w / BAY / Math.round(w / BAY)); if (gl) props.box(x - 0.05, o.y0, z0 - 0.34, x + 0.05, o.y1, z0, mul(tint, 0.45)); else props.box(x - 0.22, o.y0, z0 - 0.12, x + 0.22, o.y1, z0, mul(tint, 0.7)); }
      if (!gl) for (const x of [o.x0 + 2.2, 1.05, o.x1 - 3]) { props.tube(x, o.y0, z0 - 0.22, x, o.y1, z0 - 0.22, 0.075, 0.075, mul(C.iron, 1.6), 6); for (let y = o.y0 + 4; y < o.y1; y += STOREY * 2) props.box(x - 0.12, y, z0 - 0.3, x + 0.12, y + 0.08, z0, C.iron); }
      if (!gl) for (let f = 1; f < n - 1; f++) for (let i = 0; i < w / BAY - 1; i++) if (seed() < (low ? 0.05 : 0.1)) { const x = o.x0 + (i + 0.2) * BAY, y = o.y0 + (o.y1 - o.y0) * f / n + 0.2; props.box(x, y, z0 - 0.42, x + 0.82, y + 0.56, z0 - 0.05, mul(C.ac, 0.7 + seed() * 0.4), { bottom: true }); }
    }
    if (o.roof) { band(o.x0, z0, o.x1, z1, o.y1 - 0.5, o.y1, 0.4, mul(tint, 1.05)); flatRoof(o.x0, z0, o.x1, z1, o.y1, 0.8, ROOF[0], tint, 1); }
  }

  // --- streets ---
  const road = new Geo(), junc = new Geo(), W1 = [1, 1, 1], roadLen = Math.max(reach + 60, 420);
  const strip = (x0, z0, x1, z1, alongX, ave) => {            // a run of road between two junctions
    const u0 = ave ? 0.001 : 0.501, u1 = ave ? 0.499 : 0.999, vE = ave ? [0.505, 0.995] : [0.005, 0.495], E = 6, near = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2 + 47) < 420;
    const seg = (G, a, b, c, d, uv) => G.quad(a, b, c, d, W1, uv, [0, 1, 0]);
    if (alongX) {
      const a = near ? x0 + E : x0, b = near ? x1 - E : x1, n = (b - a) / 16;
      seg(road, [a, 0, z0], [a, 0, z1], [b, 0, z1], [b, 0, z0], [u0, 0, u1, n]);
      if (near) { seg(junc, [x0 + E, 0, z0], [x0, 0, z0], [x0, 0, z1], [x0 + E, 0, z1], null); fixEnd(junc, 0, vE); seg(junc, [x1 - E, 0, z1], [x1, 0, z1], [x1, 0, z0], [x1 - E, 0, z0], null); fixEnd(junc, 0, vE); }
    } else {
      const a = near ? z0 + E : z0, b = near ? z1 - E : z1, n = (b - a) / 16;
      seg(road, [x0, 0, b], [x1, 0, b], [x1, 0, a], [x0, 0, a], [u0, 0, u1, n]);
      if (near) { seg(junc, [x1, 0, z0 + E], [x1, 0, z0], [x0, 0, z0], [x0, 0, z0 + E], null); fixEnd(junc, 0, vE); seg(junc, [x0, 0, z1 - E], [x0, 0, z1], [x1, 0, z1], [x1, 0, z1 - E], null); fixEnd(junc, 0, vE); }
    }
  };
  // Corner order of an end strip: a/d on the road side (v low), b/c at the junction.
  const fixEnd = (G, _k, [v0, v1]) => { const i = (G.nv - 4) * 2, set = (o, u, v) => { G.u[i + o * 2] = u; G.u[i + o * 2 + 1] = v; }; set(0, 0.502, v0); set(1, 0.502, v1); set(2, 0.998, v1); set(3, 0.998, v0); };
  const inReach = (x, z) => Math.hypot(x, z + 47) < reach + 70 || (Math.abs(x) < 60 && z < -80 && z > -820);
  const vX = []; for (let i = -NC - 1; i <= NC + 1; i++) if (i) vX.push(i > 0 ? 46 + (i - 1) * PITCH : -46 + (i + 1) * PITCH); vX.sort((a, b) => a - b);
  const hZ = []; for (let j = -NC; j <= NC + 3; j++) hZ.push(-11 + 0 - (j <= 0 ? j * PITCH : 72 + (j - 1) * PITCH)); hZ.sort((a, b) => b - a);
  const river = (z) => z < rowZ(RIVER_ROW)[1] && z > rowZ(RIVER_ROW)[0];
  for (const z of hZ) {
    if (!front && z > -20) continue;
    const cuts = vX.map((x) => [x - HALF, x + HALF]); if (z <= -83) cuts.push([-AVE, AVE]); cuts.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < cuts.length; i++) {
      const [a, b] = cuts[i]; if (inReach((a + b) / 2, z)) junc.quad([a, 0, z + HALF], [b, 0, z + HALF], [b, 0, z - HALF], [a, 0, z - HALF], W1, [0.005, 0.01, 0.495, 0.99], [0, 1, 0]);
      if (i + 1 < cuts.length && inReach((b + cuts[i + 1][0]) / 2, z)) strip(b, z - HALF, cuts[i + 1][0], z + HALF, true, false);
    }
  }
  for (let i = 0; i + 1 < hZ.length; i++) {
    const z1 = hZ[i] - HALF, z0 = hZ[i + 1] + HALF, zc = (z0 + z1) / 2, wet = river(zc);
    if (!front && zc > -10) continue;
    for (const x of vX) if (inReach(x, zc) && (!wet || Math.abs(x) === 178)) strip(x - HALF, z0, x + HALF, z1, false, false);
    if (zc < -80 && inReach(0, zc)) { strip(-AVE, z0, AVE, z1, false, true); if (!wet) { grass.flat(-1.2, z0 + 7, 1.2, z1 - 7, PAVE, [1, 1, 1], 5); props.box(-1.3, 0, z0 + 6.8, 1.3, PAVE - 0.01, z1 - 6.8, C.kerb); if (zc > -480) for (let z = z0 + 10; z < z1 - 8; z += 11) trees.push([0, z, 0.75 + seed() * 0.2]); } }
  }

  // --- the square ---
  const plaza = new Geo(); plaza.flat(SQ.x0 + 0.4, SQ.z0 + 0.4, SQ.x1 - 0.4, SQ.z1 - 0.4, PAVE, W1);
  { const U2 = plaza.u; U2[0] = 0; U2[1] = 0; U2[2] = 1; U2[3] = 0; U2[4] = 1; U2[5] = 1; U2[6] = 0; U2[7] = 1; }
  for (const [a, b, c, d] of [[SQ.x0, SQ.z0, SQ.x1, SQ.z0 + 0.4], [SQ.x0, SQ.z1 - 0.4, SQ.x1, SQ.z1], [SQ.x0, SQ.z0 + 0.4, SQ.x0 + 0.4, SQ.z1 - 0.4], [SQ.x1 - 0.4, SQ.z0 + 0.4, SQ.x1, SQ.z1 - 0.4]]) if (!(opts.row && b > -20)) props.box(a, 0, b, c, PAVE, d, C.kerb);
  const FZ = FOUNTAIN_Z;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {                                    // two alleys of planes in stone rings
      const z = FZ - 22 + i * 11, x = s * 25; if (opts.row && z > -36) continue;
      trees.push([x, z, 1.35 + seed() * 0.2]); props.tube(x, PAVE, z, x, PAVE + 0.42, z, 1.25, 1.25, C.stone, 16); props.tube(x, PAVE + 0.42, z, x, PAVE + 0.44, z, 1.05, 1.05, C.soil, 14);
      if (i < 4) { bench(props, s * 22.6, z + 5.5, PAVE, s * -Math.PI / 2); trees.push([s * 34, z + 5.5, 1.2 + seed() * 0.2]); }
    }
    for (const z of [FZ - 20, FZ - 7, FZ + 7, FZ + 20]) if (!(opts.row && z > -36)) lampPost(props, bulbs, s * 19.5, z, PAVE, "globe");
    for (let i = 0; i < 3; i++) { const z = FZ - 15 + i * 5.2; cafeSet(props, s * 31 + (i % 2) * 2.2, z, PAVE, s > 0 ? (day ? [C.red, C.cream] : [C.red]) : day ? [lin(0x3f8f78), C.cream] : [lin(0x3d4a45)], 11 + i + (s > 0 ? 7 : 0)); }
  }
  // Scruffy shrubs in four arcs round the basin, with gaps where some died:
  // the crown of a small tree, standing in the ground up to its leaves.
  for (let q = 0; q < 4; q++) for (let i = 0; i < 9; i++) {
    if (seed() < 0.2) continue;
    const a = q * Math.PI / 2 + Math.PI / 4 - 0.42 + i * 0.105, r = 12.1 + (seed() - 0.5) * 0.3, k = 0.27 + seed() * 0.09;
    trees.push([Math.cos(a) * r, FZ + Math.sin(a) * r, k, PAVE - 2.75 * k]);
  }
  // Kiosk: a green newsstand by the west alley.
  { const x = -31, z = FZ + 13.5; if (!(opts.row && z > -34)) { const gr = lin(day ? 0x2f7a5c : 0x2c3833); props.box(x - 1.4, PAVE, z - 1.1, x + 1.4, PAVE + 2.3, z + 1.1, gr, { lowCol: mul(gr, 0.7) }); props.box(x - 1.8, PAVE + 2.3, z - 1.5, x + 1.8, PAVE + 2.45, z + 1.5, mul(gr, 1.4), { bottom: true }); props.tube(x, PAVE + 2.45, z, x, PAVE + 3.3, z, 1.5, 0.1, mul(gr, 1.2), 8); } }
  for (let x = -38; x <= 38; x += 3.8) { if (!opts.row) props.tube(x, PAVE, SQ.z1 - 1, x, PAVE + 0.8, SQ.z1 - 1, 0.07, 0.07, C.iron, 6); props.tube(x, PAVE, SQ.z0 + 1, x, PAVE + 0.8, SQ.z0 + 1, 0.07, 0.07, C.iron, 6); }

  // --- signals at the junctions round the square ---
  const signals = [];                                              // [x, y, z, axis (0 = cross street, 1 = avenue side), lamp]
  for (const [jx, jz, hx, hz] of [[-46, -11, 6, 6], [46, -11, 6, 6], [-46, -83, 6, 6], [46, -83, 6, 6], [0, -83, 10, 6]]) {
    if (!front && jz > -20) continue;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = jx + sx * (hx + 0.7), z = jz + sz * (hz + 0.7), ax = sx === sz ? 0 : 1, y = PAVE + 2.9;
      if (opts.row && z > SQ.z1) continue;
      props.tube(x, PAVE, z, x, y + 1.05, z, 0.055, 0.05, C.iron, 5); props.box(x - 0.15, y, z - 0.15, x + 0.15, y + 0.98, z + 0.15, C.dark, { bottom: true });
      const nx = ax ? 0 : -sx, nz = ax ? -sz : 0; for (let l = 0; l < 3; l++) signals.push([x + nx * 0.19, y + 0.8 - l * 0.31, z + nz * 0.19, ax, l]);
    }
  }

  // --- a tower crane, its hook hanging out in the air in front of you ---
  if (!day && (rung === 2 || rung === 3)) {
    const cx = -80, cz = -50, hy = rung === 2 ? 64 : 126, w = 0.9, yel = lin(0x8a7434), r = 0.09, hook = rung === 2 ? [-13, -21] : [-15, -19], a = Math.atan2(hook[1] - cz, hook[0] - cx), dx = Math.cos(a), dz = Math.sin(a), n = Math.round(hy / 5);
    for (const [q, e] of [[-w, -w], [w, -w], [w, w], [-w, w]]) props.tube(cx + q, 0, cz + e, cx + q, hy + 2, cz + e, r, r, yel, 4);
    for (let i = 0; i < n; i++) { const y = hy * i / n, y2 = hy * (i + 1) / n, f = i % 2 ? 1 : -1; for (const e of [-w, w]) { props.tube(cx - w * f, y, cz + e, cx + w * f, y2, cz + e, 0.05, 0.05, yel, 3); props.tube(cx + e, y, cz - w * f, cx + e, y2, cz + w * f, 0.05, 0.05, yel, 3); } }
    const J = (u, v, y) => [cx + dx * u - dz * v, hy + 2 + y, cz + dz * u + dx * v], jib = 82;
    for (const [v, y] of [[-0.6, 0], [0.6, 0], [0, 1.3]]) props.tube(...J(-22, v, y), ...J(jib, v, y), 0.08, 0.08, yel, 4);
    for (let u = -22; u < jib; u += 2.6) { props.tube(...J(u, -0.6, 0), ...J(u + 1.3, 0, 1.3), 0.04, 0.04, yel, 3); props.tube(...J(u + 1.3, 0, 1.3), ...J(u + 2.6, 0.6, 0), 0.04, 0.04, yel, 3); }
    props.tube(...J(0, 0, 0), ...J(0, 0, 9), 0.2, 0.08, yel, 5); props.tube(...J(0, 0, 9), ...J(jib * 0.66, 0, 1.3), 0.04, 0.04, C.iron, 3); props.tube(...J(0, 0, 9), ...J(-20, 0, 1), 0.04, 0.04, C.iron, 3);
    { const [bx, by, bz] = J(-19, 0, -1.2); props.box(bx - 1.6, by - 1.6, bz - 1.6, bx + 1.6, by + 1.2, bz + 1.6, C.stone, { bottom: true }); const [qx, qy, qz] = J(2.2, 1.6, -0.6); props.box(qx - 0.9, qy - 1.4, qz - 0.9, qx + 0.9, qy + 0.9, qz + 0.9, C.pale, { bottom: true, lowCol: C.glass }); }
    const [hx, hz] = hook, low2 = opts.eye - (rung === 2 ? 7 : 16);
    for (const q of [-0.22, 0.22]) props.tube(hx + q, hy + 1.9, hz, hx + q, low2 + 0.7, hz, 0.022, 0.022, C.iron, 3);
    props.box(hx - 0.4, low2, hz - 0.2, hx + 0.4, low2 + 0.75, hz + 0.2, mul(yel, 0.9), { bottom: true }); props.tube(hx, low2, hz, hx, low2 - 0.5, hz, 0.06, 0.05, C.iron, 6); props.tube(hx, low2 - 0.5, hz, hx + 0.26, low2 - 0.72, hz, 0.05, 0.05, C.iron, 5); props.tube(hx + 0.26, low2 - 0.72, hz, hx + 0.38, low2 - 0.45, hz, 0.05, 0.02, C.iron, 5);
    if (H.night) beacons.push([cx, hy + 11.2, cz], [...J(jib, 0, 1.6)]);
  }

  // --- fountain ---
  const stone = new Geo(); {
    const lathe = (pts, seg) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); stone.add(g, new THREE.Matrix4().makeTranslation(0, PAVE, FZ), C.stone); g.dispose(); };
    const n = low ? 28 : 44;
    lathe([[5.9, 0], [5.9, 0.14], [5.5, 0.14], [5.5, 0.2], [5.36, 0.3], [5.36, 0.52], [5.52, 0.58], [5.52, 0.68], [5.0, 0.68], [5.0, 0.3], [0.9, 0.3]], n);
    lathe([[1.25, 0.3], [1.2, 0.62], [0.72, 0.78], [0.55, 1.1], [0.62, 1.5], [0.85, 1.72], [1.7, 1.92], [2.25, 2.18], [2.32, 2.34], [2.18, 2.36], [2.0, 2.2], [0.5, 2.08]], n);
    lathe([[0.42, 2.0], [0.36, 2.4], [0.28, 2.9], [0.42, 3.12], [0.98, 3.3], [1.18, 3.46], [1.2, 3.56], [1.1, 3.56], [0.95, 3.44], [0.2, 3.38]], low ? 20 : 30);
    lathe([[0.2, 3.3], [0.16, 3.8], [0.24, 4.0], [0.3, 4.16], [0.2, 4.36], [0.08, 4.5], [0.001, 4.62]], 14);
  }
  const water = new Geo(), aqua = lin(day ? 0x5fa8b8 : 0x1d2a2b);
  { const disc = (r, y) => { const g = new THREE.CircleGeometry(r, 32); g.rotateX(-Math.PI / 2); water.add(g, new THREE.Matrix4().makeTranslation(0, PAVE + y, FZ), aqua); g.dispose(); }; disc(5.02, 0.52); disc(2.08, 2.29); disc(1.02, 3.5); }

  // --- river, embankment, bridge ---
  { const [rz0, rz1] = rowZ(RIVER_ROW), L = Math.max(roadLen, 900); if (rung >= 1) {
    const deep = lin(day ? 0x4b8ba6 : 0x27343a); water.quad([-L, -1.6, rz1], [L, -1.6, rz1], [L, -1.6, rz0], [-L, -1.6, rz0], deep, null, [0, 1, 0]);
    props.box(-L, -1.6, rz1, L, 0.7, rz1 + 0.8, C.stone); props.box(-L, -1.6, rz0 - 0.8, L, 0.7, rz0, C.stone);
    for (const s of [-1, 1]) {                                        // the avenue's suspension bridge
      props.box(s * (AVE + 0.6) - 0.5, -0.9, rz0, s * (AVE + 0.6) + 0.5, 0.9, rz1, lin(day ? 0xb8b0a4 : 0x4e4a46));
      for (const z of [rz0 + 9, rz1 - 9]) props.box(s * (AVE + 0.8) - 1, -3, z - 1.3, s * (AVE + 0.8) + 1, 21, z + 1.3, lin(day ? 0xd8cdbc : 0x5e5751));
      const x = s * (AVE + 0.8), zA = rz0 + 9, zB = rz1 - 9; let px = null;
      for (let i = 0; i <= 14; i++) { const k = i / 14, z = zA + (zB - zA) * k, y = 3 + 17.4 * Math.pow(2 * k - 1, 2); if (px) props.tube(x, px[0], px[1], x, y, z, 0.16, 0.16, C.iron, 4); if (i % 2) props.tube(x, 0.9, z, x, y, z, 0.05, 0.05, C.iron, 3); if (H.night) bulbs.push([x, y + 0.2, z, 0.18]); px = [y, z]; }
      props.tube(x, 20.4, zA, x, 0.9, rz0 - 14, 0.16, 0.16, C.iron, 4); props.tube(x, 20.4, zB, x, 0.9, rz1 + 14, 0.16, 0.16, C.iron, 4); beacons.push([x, 21.6, zA], [x, 21.6, zB]);
    } } }

  // --- meshes ---
  // Street-level ground still takes the live shadows: the terrace and the
  // balcony throw theirs right where you look over the edge.
  const L = rung < 2 ? 1 : 0;
  for (const k of KINDS) if (F[k].nv) add(F[k].build(), facadeMat(k, U, day), { cast: 1 });
  add(props.build(), cityMat({ vertexColors: true, roughness: 0.78, metalness: 0.05 }, U, "props" + dk, { map: day ? "diffuseColor.rgb *= .92 + .14 * texture2D(tN, vCW.xz * .11 + vCW.y * .13).r;" + SHADE_DAY : "{ float a = texture2D(tN, vCW.xz * .11 + vCW.y * .13).r, b = texture2D(tN, vec2(dot(vCW.xz, vec2(.31, .27)), vCW.y * .05)).g; diffuseColor.rgb *= .50 + .52 * a + .48 * b; }" + SHADE }), { cast: 1 });
  // Grime at two scales breaks up every tiled surface you look down on, and
  // water lies wherever the ground has sunk.
  const grime = day ? "diffuseColor.rgb *= .86 + .14 * texture2D(tN, vCW.xz * .021).r + .10 * texture2D(tN, vCW.xz * .19).g;" : `{ float a = texture2D(tN, vCW.xz * .021).r, b = texture2D(tN, vCW.xz * .19).g, c = texture2D(tN, vCW.xz * .0067 + .4).g; diffuseColor.rgb *= (.52 + .52 * a + .34 * b) * (.72 + .56 * c);
    float pn = texture2D(tN, vCW.xz * .043).r * .62 + b * .38; cPud = smoothstep(.70 - .20 * uWet, .74 - .20 * uWet, pn) * smoothstep(.05, .3, uWet) * smoothstep(.95, .99, dot(normalize(vNormal), (viewMatrix * vec4(0., 1., 0., 0.)).xyz));
    diffuseColor.rgb *= mix(1. - .28 * uWet, .46, cPud); }`;
  const damp = "roughnessFactor = mix(roughnessFactor * (1. - uWet * (.30 + .35 * smoothstep(.35, .62, texture2D(tN, vCW.xz * .07).r))), .12, cPud);";
  const flatWater = "normal = normalize(mix(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, cPud * .94));";
  add(roofs.build(), cityMat({ map: roofTex(day).map, vertexColors: true, roughness: 0.92 }, U, "roof" + dk, { map: grime, rough: damp, normal: flatWater }), { cast: 1 });
  const RT = roadTex(day).map, JT = junctionTex(day).map, PT = pavingTex(day), ST = settsTex(), GT = makeGrassMaps(), KT = carpetTex(day);
  add(road.build(), cityMat({ map: RT, roughness: 0.9 }, U, "road" + dk, { map: grime, rough: damp, normal: flatWater }));
  add(junc.build(), cityMat({ map: JT, roughness: 0.9 }, U, "road" + dk, { map: grime, rough: damp, normal: flatWater }));
  add(pave.build(), cityMat({ map: PT.map, normalMap: PT.normal, roughness: 0.86, vertexColors: true }, U, "pave" + dk, { map: grime, rough: damp, normal: "{ vec2 fw = fwidth(vCW.xz * .3125) * 8.; normal = normalize(mix(nonPerturbedNormal, normal, 1. - smoothstep(.12, .4, max(fw.x, fw.y)))); }" + flatWater }), { recv: L });
  add(grass.build(), cityMat({ map: GT.albedo, roughness: 1, vertexColors: true, color: day ? 0xd6e6a6 : 0x8d9378 }, U, "pave0" + dk, { map: grime }), {});
  // The setts are drawn on top of the picture, and only as long as one of them
  // is a few pixels wide. Left in further off, the grid beat against the
  // screen's own and shimmered like a wire screen.
  const SM = cityMat({ map: squareTex(day).map, normalMap: ST.normal, roughness: 0.84 }, U, "square" + dk, {
    fHead: "uniform sampler2D tSet; float cFine;", map: "{ vec2 fw = fwidth(vCW.xz * .42) * 16.; cFine = 1. - smoothstep(.09, .30, max(fw.x, fw.y)); diffuseColor.rgb *= mix(vec3(1.02), texture2D(tSet, vCW.xz * .42).rgb * 1.42, cFine); }" + grime, rough: damp,
    normal: "normal = normalize(mix(nonPerturbedNormal, normal, cFine));" + flatWater });
  const SU = SM.onBeforeCompile; SM.onBeforeCompile = (s) => { SU(s); s.uniforms.tSet = { value: ST.map }; };
  ST.normal.channel = 1; { const g = plaza.build(), P = g.attributes.position, uv1 = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv1[i * 2] = P.getX(i) * 0.42; uv1[i * 2 + 1] = P.getZ(i) * 0.42; } g.setAttribute("uv1", new THREE.BufferAttribute(uv1, 2)); add(g, SM, { recv: L }); }
  add(stone.build(), cityMat({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }, U, "stone", { map: "diffuseColor.rgb *= .72 + .5 * texture2D(tN, vec2(vCW.x * .11 + vCW.z * .07, vCW.y * .22)).r;" }), { cast: 1 });
  const WM = cityMat({ vertexColors: true, roughness: 0.10, metalness: 0.15 }, U, "water", {
    map: "diffuseColor.rgb *= .75 + .5 * texture2D(tN, vCW.xz * .05 + uT * .01).r;",
    normal: "{ vec2 r1 = texture2D(tN, vCW.xz * .11 + uT * vec2(.021, .013)).ba, r2 = texture2D(tN, vCW.xz * .043 - uT * vec2(.009, .015)).ba; vec2 w = (r1 + r2 - 1.004) * .55; normal = normalize((viewMatrix * vec4(w.x, 1., w.y, 0.)).xyz); }",
    glow: "totalEmissiveRadiance += vec3(.30, .27, .20) * uNight * uNight * step(-1., vCW.y) * .5;" });
  add(water.build(), WM, {});

  // The suburbs: one ground out to the hills, faded into the haze.
  { const inner = Math.max(200, reach - 30), g = new THREE.RingGeometry(inner, 2400, 48, 6); g.rotateX(-Math.PI / 2); const P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 132, P.getZ(i) / 132);
    const m = cityMat({ map: KT.map, emissive: 0xffffff, emissiveMap: KT.glow, emissiveIntensity: H.night > 0.9 ? 2.6 : H.night * 0.3, roughness: 1 }, U, "carpet", {}); const q = add(g, m, {}); q.position.set(0, -1.75, FZ); q.updateMatrix(); }

  // --- hills: the mountain wall north of a city like this, three layers deep ---
  // The mesh is only the skyline and the haze; the slopes are lit per pixel
  // from the noise's own gradient, or they read as slabs of ice.
  {
    const g = new Geo(true), dark = H.night > 0.9, hr = rng(515), rock = dark ? lin(0x141a2c) : lin(day ? 0x5d7a78 : 0x4d5a70), snow = dark ? lin(0x39435e) : lin(0xeef2f8);
    const ridge = (n) => { const a = new Float32Array(n + 1).fill(0); for (const [c, w] of [[13, 0.40], [31, 0.28], [83, 0.18], [197, 0.14]]) { const v = Array.from({ length: c }, () => hr()); for (let i = 0; i <= n; i++) { const q = i / n * c, k = q | 0, f = q - k; a[i] += w * (v[k % c] * (1 - f) + v[(k + 1) % c] * f); } } const hi = Math.max(...a), lo = Math.min(...a); return a.map((q) => (q - lo) / (hi - lo)); };
    [[2350, 380, 0.46, 1], [1950, 200, 0.34, 0], [1600, 95, 0.22, 0]].forEach(([r, h, k, high]) => {
      const N = low ? 200 : 420, top = ridge(N);
      const at = (i) => { const a = i / N * Math.PI * 2, x = Math.sin(a), z = -Math.cos(a), w = Math.pow(Math.max(0, x * H.sunDir.x + z * H.sunDir.z), 7) * 0.5 * H.glowK * 0.8; return { x, z, u: a * r / 900, y: h * (0.45 + 0.55 * smooth(-0.8, 0.4, -z)) * (0.12 + 1.05 * Math.pow(top[i], 1.5)), c: [H.hor[0] + H.glow[0] * w, H.hor[1] + H.glow[1] * w, H.hor[2] + H.glow[2] * w] }; };
      for (let i = 0; i < N; i++) {
        const A = at(i), B = at(i + 1), kk = k * (dark ? 0.7 : 1), n0 = g.nv;
        for (const [q, y] of [[A, -40], [B, -40], [B, B.y], [A, A.y]]) g.v(q.x * r, y, FZ + q.z * r, 0, 1, 0, q.u, y / 900, q.c, y > 0 ? kk : 0, high * Math.max(0, y) / h);
        g.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
      }
    });
    add(g.build(), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: false, uniforms: { tN: U.tN, uSunD: U.uSunD, uR: { value: V3(rock) }, uS: { value: V3(snow) } },
      vertexShader: "attribute vec3 color; attribute vec2 aB; varying vec3 vC, vP; varying vec2 vU, vB; void main(){ vC = color; vU = uv; vB = aB; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `uniform sampler2D tN; uniform vec3 uSunD, uR, uS; varying vec3 vC, vP; varying vec2 vU, vB;
        void main(){ vec2 p = vec2(vU.x + vU.y * .8, vU.y * 1.1); vec4 a = texture2D(tN, p), b = texture2D(tN, p * 3.1 + .37);
          float side = sign(vP.x * -uSunD.z + vP.z * uSunD.x);
          float l = clamp(.5 - side * ((a.b - .5) * 1.5 + (b.b - .5) * .8), 0., 1.);
          float sn = smoothstep(.46, .66, vB.y + (a.r - .5) * .9 + (b.g - .5) * .6) * .85;
          vec3 c = mix(uR, uS, sn) * (.5 + .8 * l);
          gl_FragColor = vec4(mix(vC, c, vB.x), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }), { noAO: 1 });
  }

  // --- trees ---
  const want = low ? 70 : Q === "medium" ? 190 : 270; trees.sort((a, b) => Math.hypot(a[0], a[1] + 47) - Math.hypot(b[0], b[1] + 47)); trees.length = Math.min(trees.length, want);
  for (const [x, z, s, y] of opts.pots || []) trees.push([x, z - off, s, y]);
  const TT = leafTex(day).map, D4 = new THREE.Object3D(), tc = new THREE.Color();
  const TM = cityMat({ map: TT, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true }, U, "tree", {
    // The leaves turn a little in the air; light also comes through them.
    vert: `{ float w = smoothstep(2., 5., position.y); vec3 o = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz; transformed.x += sin(uT * 1.3 + o.x + position.y) * .05 * w; transformed.z += sin(uT * 1.7 + o.z + position.x) * .04 * w;
      float q = fract(sin(dot(o.xz, vec2(12.9898, 78.233))) * 43758.5), q2 = fract(q * 7.31), up = smoothstep(2.0, 3.4, position.y);
      transformed.xz *= 1. + up * (q - .5) * .5; transformed.x += up * sin(position.y * 1.9 + q * 25.) * .42; transformed.z += up * cos(position.y * 1.6 + q2 * 25.) * .42; transformed.y *= mix(.82, 1.22, q2); }`, vHead: "uniform float uT;",
    glow: "totalEmissiveRadiance += diffuseColor.rgb * uFogC * .06;",
    // A leaf card seen along its edge is a spike sticking out of the crown.
    map: "if (vMapUv.y > .36) { vec3 fn = normalize(cross(dFdx(vCW), dFdy(vCW))); diffuseColor.a *= smoothstep(.10, .38, abs(dot(fn, normalize(cameraPosition - vCW)))); }" });
  const treeM = new THREE.InstancedMesh(treeGeo(low ? 16 : rung > 2 ? 18 : rung > 1 ? 30 : 48), TM, trees.length);
  trees.forEach(([x, z, s, y], i) => { D4.position.set(x, y ?? PAVE, z); D4.rotation.y = seed() * 6.28; D4.scale.set(s, s * (0.95 + seed() * 0.2), s); D4.updateMatrix(); treeM.setMatrixAt(i, D4.matrix); const v = seed(); treeM.setColorAt(i, day ? tc.setRGB(0.62 + v * 0.36, 1.02 + seed() * 0.26, 0.50 + v * 0.25) : tc.setRGB(0.70 + v * 0.42, 0.92 + seed() * 0.26, 0.58 + v * 0.3)); });
  add(treeM, null, { cast: 1, noAO: 1 }); treeM.computeBoundingSphere();

  // --- lamps ---
  const SPR = spriteTex().map;
  if (bulbs.length) {
    const g = new THREE.SphereGeometry(1, rung > 1 ? 6 : 8, rung > 1 ? 4 : 6), bm = new THREE.InstancedMesh(g, cityMat({ color: 0xffffff, roughness: 0.3, emissive: 0xffc27a }, U, "bulb", { glow: "totalEmissiveRadiance = emissive * uNight * 2.6;" }), bulbs.length);
    bulbs.forEach(([x, y, z, r], i) => { D4.position.set(x, y, z); D4.rotation.set(0, 0, 0); D4.scale.setScalar(r); D4.updateMatrix(); bm.setMatrixAt(i, D4.matrix); }); add(bm, null, { noAO: 1 }); bm.computeBoundingSphere();
  }
  const glowMat = (key, vert) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: Object.assign({ tS: { value: SPR }, uK: { value: 1 } }, U), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: `attribute vec3 color; varying vec2 vU; varying vec3 vC, vCW; void main(){ vU = uv; vC = color; vec4 p = vec4(position, 1.);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      p = modelMatrix * p; vCW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; ${vert || ""} }`,
    fragmentShader: `uniform sampler2D tS, tN; uniform float uK, uT; uniform vec2 uFog; uniform vec4 uMist; varying vec2 vU; varying vec3 vC, vCW; ${MIST} void main(){ float d = length(vCW - cameraPosition);
      gl_FragColor = vec4(vC * texture2D(tS, vU).a * uK * mistClear(vCW) * exp(-pow(max(d - uFog.x, 0.) / uFog.y, 1.2)), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  let glowPts = null;
  if (H.night) {
    const pools = new Geo(), warm = mul([1, 0.62, 0.33], H.night > 0.9 ? 0.62 : 0.10);
    for (const [x, y, z, r] of bulbs) if (y < 9) { const s = r < 0.16 ? 8.5 : 5; pools.quad([x - s, 0.2, z + s], [x + s, 0.2, z + s], [x + s, 0.2, z - s], [x - s, 0.2, z - s], warm, null, [0, 1, 0]); }
    // The square glows as one lit disc: from the skywalk it is how you find it.
    pools.quad([-19, 0.22, FZ + 19], [19, 0.22, FZ + 19], [19, 0.22, FZ - 19], [-19, 0.22, FZ - 19], mul([1, 0.70, 0.42], H.night > 0.9 ? 0.34 : 0.06), null, [0, 1, 0]);
    const pm = add(pools.build(), glowMat("pool"), { noAO: 1 }); pm.renderOrder = 2;
    const all = bulbs.concat(beacons.map(([x, y, z]) => [x, y, z, -1])), P = new Float32Array(all.length * 3), K = new Float32Array(all.length * 4);
    all.forEach(([x, y, z, r], i) => { P.set([x, y, z], i * 3); K.set(r < 0 ? [1, 0.10, 0.05, 5 + seed()] : [1, 0.66, 0.34, 2.4], i * 4); });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aK", new THREE.BufferAttribute(K, 4));
    glowPts = add(new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: Object.assign({ tS: { value: SPR }, uPx: { value: 800 } }, U),
      vertexShader: `attribute vec4 aK; uniform float uPx, uT, uNight; uniform vec2 uFog; uniform vec4 uMist; uniform sampler2D tN; varying vec3 vC; ${MIST} void main(){ vec4 p = modelMatrix * vec4(position, 1.); float d = length(p.xyz - cameraPosition);
        float red = step(4., aK.w), bl = mix(1., smoothstep(.2, .9, sin(uT * 2.1 + aK.w * 40.)), red);
        vC = aK.rgb * bl * uNight * mistClear(p.xyz) * exp(-pow(max(d - uFog.x, 0.) / uFog.y, 1.2)) * mix(.8, 1.6, red); gl_Position = projectionMatrix * viewMatrix * p; gl_PointSize = max(2.5, (red > .5 ? 3. : 2.2) * uPx / max(1., gl_Position.w)); }`,
      fragmentShader: `uniform sampler2D tS; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(tS, gl_PointCoord).a, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })), null, { noAO: 1 }); glowPts.frustumCulled = false; glowPts.renderOrder = 3;
  }

  // --- the fountain's jets ---
  { const N = low ? 110 : 420, P = new Float32Array(N * 3), J = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) { const ring = i % 3, a = (ring ? (i * 7 % 12) / 12 : seed()) * 6.283; J.set([a, ring, seed(), 0.7 + seed() * 0.6], i * 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aJ", new THREE.BufferAttribute(J, 4));
    const m = add(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: Object.assign({ tS: { value: SPR }, uPx: { value: 800 }, uC: { value: V3(mixc(H.hor, [0.9, 0.95, 1], 0.6)) } }, U),
      vertexShader: `attribute vec4 aJ; uniform float uT, uPx; varying float vA; void main(){ float t = fract(uT * .62 * aJ.w + aJ.z); float T = t * 1.25; vec2 d = vec2(cos(aJ.x), sin(aJ.x)); vec3 p;
        if (aJ.y < .5) { float v = 3.3 * aJ.w; p = vec3(d.x * .28 * T, 4.6 + v * T - 4.9 * T * T, d.y * .28 * T); }
        else if (aJ.y < 1.5) { p = vec3(d.x, 0., d.y) * (2.3 + .55 * T) + vec3(0., 2.32 - 4.2 * T * T, 0.); }
        else { p = vec3(d.x, 0., d.y) * (4.6 - 2.6 * T) + vec3(0., .55 + 4.9 * T - 4.9 * T * T, 0.); }
        p.xz += vec2(sin(aJ.z * 40.), cos(aJ.w * 50.)) * .06; float lo = aJ.y < .5 ? 3.5 : .5; vA = smoothstep(0., .06, t) * smoothstep(lo - .1, lo + .15, p.y);
        vec4 w = modelMatrix * vec4(p + vec3(0., ${PAVE.toFixed(2)}, ${FZ.toFixed(1)}), 1.); gl_Position = projectionMatrix * viewMatrix * w; gl_PointSize = max(1.5, .2 * uPx / max(1., gl_Position.w)); }`,
      fragmentShader: `uniform sampler2D tS; uniform vec3 uC; uniform float uNight; varying float vA; void main(){ gl_FragColor = vec4(uC + vec3(.5, .42, .3) * uNight, texture2D(tS, gl_PointCoord).a * vA * .75);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })), null, { noAO: 1 }); m.frustumCulled = false; m.renderOrder = 4; group.userData.jets = m; }

  // --- traffic ---
  // Lanes are loops: a car follows the one ahead, stops at red, and re-enters
  // at the far end. Everyone in the city shares one signal.
  const lanes = [], moving = [], parked = [], PAINT = (day ? [0xf2f3f3, 0x3a4046, 0xb4bcc2, 0xc8382e, 0x2f62a4, 0xf4f1e8, 0x6d7a84, 0xe4d2a6, 0x2f8a86, 0xc6ccd0, 0x9ec2dc] : [0xa9adb0, 0x17191c, 0x6b7176, 0x5e2a27, 0x25324a, 0xc3c3bd, 0x32363a, 0x5c5953, 0x1d2a2e, 0x7f8386, 0x101214]).map((h) => new THREE.Color(h)), TAXI = new THREE.Color(day ? 0xf6b92c : 0xb58a32);
  const stopsX = vX.map((x) => [x - HALF - 6, x + HALF + 6]), stopsZ = hZ.map((z) => [z - HALF - 6, z + HALF + 6]);
  const lane = (ax, c, dir, from, to, dens) => {
    const L = to - from, src = ax === "x" ? stopsX.concat(c < -80 ? [[-AVE - 6, AVE + 6]] : []) : stopsZ;
    const stops = src.map(([a, b]) => dir > 0 ? a - from : to - b).filter((s) => s > 5 && s < L - 5).sort((p, q) => p - q), Ln = { ax, c, dir, from, to, L, stops, cars: [], yields: ax === "x" && c < -5 && c > -17 ? [[-1, dir > 0 ? -41.4 : -33.2], [1, dir > 0 ? 33.2 : 41.4]].map(([sd, x]) => [sd, dir > 0 ? x - from : to - x]) : null };
    for (let s = seed() * 12; s < L - 8; s += dens * (0.55 + seed() * 1.1)) Ln.cars.push({ s, v: 7, v0: 8.5 + seed() * 4 });
    lanes.push(Ln); for (const q of Ln.cars) { q.lane = Ln; moving.push(q); }
  };
  const dl = low ? 2.1 : 1.25, span = Math.min(reach, rung >= 3 ? 420 : 200), aveEnd = rung >= 3 ? -760 : -430;
  for (const [x, d] of [[3, -1], [6.3, -1], [-3, 1], [-6.3, 1]]) lane("z", x, d, aveEnd, -92, 26 * dl);
  for (const [z, d] of [[-9.1, 1], [-12.9, -1], [-81.1, 1], [-84.9, -1]]) if (front || z < -20) lane("x", z, d, -span, span, 21 * dl);
  for (const x of [46, -46]) { lane("z", x + 1.9, -1, -Math.max(260, span), front ? span : 20, 28 * dl); lane("z", x - 1.9, 1, -Math.max(260, span), front ? span : 20, 28 * dl); }
  if (rung >= 3 && !low) for (const z of [-149, -215, -281, -347]) { lane("x", z + 1.9, 1, -span, span, 46); lane("x", z - 1.9, -1, -span, span, 46); }
  if (rung >= 3 && !low) for (const x of [112, -112, 178, -178]) { lane("z", x + 1.9, -1, -480, 200, 50); lane("z", x - 1.9, 1, -480, 200, 50); }
  const park = (x, z, ang) => { if (seed() < 0.72) parked.push([x, z, ang]); };
  // (Nobody parks on the zebra: the two end cars of each row stood on it.)
  for (let x = -34; x < 34; x += 5.4) { if (front && Math.abs(x) < 30) { park(x, -6.1, 0); park(x, -15.9, Math.PI); } park(x, -78.1, 0); }
  for (let z = -140; z < (front ? 45 : -24); z += 5.4) for (const s of [-1, 1]) if (Math.abs(z + 83) > 13 && Math.abs(z + 11) > 13) { park(s * 46 + 4.9, z, Math.PI / 2); park(s * 46 - 4.9, z, -Math.PI / 2); }
  for (let z = -330; z < -96; z += 5.4) if ((-z - 89) % 66 > 8 && (-z - 89) % 66 < 46) for (const s of [-1, 1]) park(s * 8.9, z, s * Math.PI / 2);
  const cap = low ? 130 : 330; if (parked.length + moving.length > cap) parked.length = Math.max(0, cap - moving.length);
  const carMat = cityMat({ vertexColors: true, roughness: 0.32, metalness: 0.35 }, U, "car", {}), isVan = (i) => i % 9 === 4, total = moving.length + parked.length;
  const idx = []; let nCar = 0, nVan = 0; for (let i = 0; i < total; i++) idx.push(isVan(i) ? [1, nVan++] : [0, nCar++]);
  const cars = [new THREE.InstancedMesh(carGeo(false, rung > 1 || low), carMat, nCar), new THREE.InstancedMesh(carGeo(true, rung > 1 || low), carMat, nVan)];
  const setCar = (i, x, z, ang) => { D4.position.set(x, 0, z); D4.rotation.set(0, ang, 0); D4.scale.setScalar(1); D4.updateMatrix(); const [k, j] = idx[i]; cars[k].setMatrixAt(j, D4.matrix); if (glows && i < moving.length) glows.setMatrixAt(i, D4.matrix); };
  const glows = H.night ? new THREE.InstancedMesh(carGlowGeo(), glowMat("car"), moving.length) : null;
  for (let i = 0; i < total; i++) { const [k, j] = idx[i]; cars[k].setColorAt(j, k ? PAINT[[0, 5, 2, 4][i % 4]] : i % 13 === 2 ? TAXI : PAINT[(seed() * PAINT.length) | 0]); }
  parked.forEach(([x, z, a], i) => setCar(moving.length + i, x, z, a));
  for (const c of cars) { add(c, null, {}); c.frustumCulled = false; }
  if (glows) { add(glows, null, { noAO: 1 }); glows.frustumCulled = false; glows.renderOrder = 3; if (H.night < 0.9) glows.material.uniforms.uK.value = 0.6; }
  // Three seconds of red both ways between: in two, the last car over met the
  // first of the cross traffic in the middle of the junction.
  const green = (ax, t) => { const p = ((t % 26) + 26) % 26; return ax === "x" ? p < 10 : p >= 13 && p < 22.8; };
  const sig = { value: new THREE.Vector2() }, sigAt = (ax, t) => green(ax, t) ? 2 : green(ax, t - 2) ? 1 : 0;
  const onZebra = { [-1]: 0, 1: 0 };
  const stepCars = (t, dt) => {
    let i = 0;
    for (const Ln of lanes) {
      const go = green(Ln.ax, t), n = Ln.cars.length;
      for (let q = 0; q < n; q++) {
        const c = Ln.cars[q]; let v = c.v0;
        if (n > 1) { const a = Ln.cars[(q + 1) % n]; let gap = a.s - c.s; if (gap <= 0) gap += Ln.L; v = Math.min(v, Math.sqrt(7 * Math.max(0, gap - 6.8))); }
        // (Too close to stop when it changes, a car carries on: braking anyway it
        // rolled over the line and crept across as the other street set off.)
        if (!go) for (const s of Ln.stops) if (s > c.s - 0.3) { const d = s - c.s - 2.6; if (d > c.v * c.v / 18 - 0.6) v = Math.min(v, Math.sqrt(7 * Math.max(0, d))); break; }
        // Whoever is still on the zebra goes first, whatever the light says.
        if (Ln.yields) for (const [sd, s] of Ln.yields) if (onZebra[sd] > 0 && s > c.s - 0.3) v = Math.min(v, Math.sqrt(7 * Math.max(0, s - c.s - 2.6)));
        c.v += Math.max(-9 * dt, Math.min(2.6 * dt, v - c.v)); c.s += Math.max(0, c.v) * dt; if (c.s > Ln.L) c.s -= Ln.L;
        const w = Ln.dir > 0 ? Ln.from + c.s : Ln.to - c.s;
        if (Ln.ax === "x") setCar(i++, w, Ln.c, Ln.dir > 0 ? 0 : Math.PI); else setCar(i++, Ln.c, w, Ln.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      }
    }
    cars[0].instanceMatrix.needsUpdate = cars[1].instanceMatrix.needsUpdate = true; if (glows) glows.instanceMatrix.needsUpdate = true;
  };

  // --- people ---
  // Walk along loops of points; `wait` marks a kerb where they mind the lights.
  const paths = [], P = (pts, n, o = {}) => { let L = 0; const seg = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push([L, l, a, b]); L += l; } paths.push({ seg, L, n, ...o }); };
  const nz = opts.row ? FZ + 2 : FZ + 24, ring = (r, n) => { const p = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832; p.push([Math.cos(a) * r, FZ + Math.sin(a) * r]); } P(p, n); };
  if (!opts.row) { ring(8.2, 7); ring(14.5, 6); } else P([[-15, FZ - 6], [-10, FZ - 14], [10, FZ - 14], [15, FZ - 6], [11, FZ - 15.5], [-11, FZ - 15.5]], 5);
  P([[-21, FZ - 25], [21, FZ - 25], [21, FZ - 18], [-21, FZ - 18]], 7); P([[-28, FZ - 24], [-28, nz], [-21.5, nz], [-21.5, FZ - 24]], 6); P([[28, FZ - 24], [28, nz], [21.5, nz], [21.5, FZ - 24]], 6);
  P([[53.5, -75.8], [53.5, -18.4], [54.7, -18.4], [54.7, -75.8]], 7); P([[-53.5, -75.8], [-53.5, -18.4], [-54.7, -18.4], [-54.7, -75.8]], 7);   // (round the block's pavement, not out into the road at each end)
  P([[-38, -91], [-11.6, -91], [-11.6, -140], [-12.6, -140], [-12.6, -92], [-38, -92]], 8); P([[38, -91], [11.6, -91], [11.6, -140], [12.6, -140], [12.6, -92], [38, -92]], 8);
  if (front) { P([[-38, -2.2], [38, -2.2], [38, -3.4], [-38, -3.4]], 14); P([[-37, -18.6], [37, -18.6], [37, -20], [-37, -20]], 9); P([[-37, -3.6], [-37, -19.5], [-35.8, -19.5], [-35.8, -3.6]], 6, { x: 1 }); P([[37, -3.6], [37, -19.5], [35.8, -19.5], [35.8, -3.6]], 6, { x: 1 }); }
  const folk = [], fk = low ? 0.55 : 1; for (const p of paths) { const n = Math.max(1, Math.round(p.n * fk)); for (let i = 0; i < n; i++) folk.push({ p, s: seed() * p.L, v: 1.05 + seed() * 0.5, dir: 1, off: (seed() - 0.5) * 0.9 }); }
  const wg = walkerGeo(rung > 1 || low ? 0.6 : 1), nF = folk.length, A1 = new Float32Array(nF * 3), A2 = new Float32Array(nF * 3), A3 = new Float32Array(nF * 3), TOP = (day ? [0xd9574a, 0x3b78b4, 0xf2ead8, 0x4f9a72, 0xf0b840, 0xe08a5a, 0x34405a, 0xffffff, 0x8a6fae, 0x5f8fa6] : [0x4e2f2e, 0x2a3646, 0x8b8069, 0x3a4439, 0x6b6e73, 0x74503a, 0x1f2024, 0xa7a297, 0x443c4a, 0x25282b]).map(lin), LEG = [0x23293a, 0x2a2a2c, 0x5a4b3a, 0x3d4652].map(lin);
  folk.forEach((f, i) => { A1.set(mul(pick(TOP), 0.8 + seed() * 0.4), i * 3); A2.set(pick(LEG), i * 3); A3.set([f.v * 4.3, seed() * 6.28, 0.42], i * 3); f.k = 0.94 + seed() * 0.12; });
  wg.setAttribute("aTop", new THREE.InstancedBufferAttribute(A1, 3)); wg.setAttribute("aLeg", new THREE.InstancedBufferAttribute(A2, 3)); const gait = new THREE.InstancedBufferAttribute(A3, 3); wg.setAttribute("aGait", gait);
  const FM = cityMat({ vertexColors: true, roughness: 0.85 }, U, "folk", {
    vHead: "attribute vec2 aPart; attribute vec3 aTop, aLeg, aGait; uniform float uT;",
    vert: `{ float w = sin(uT * aGait.x + aGait.y) * aGait.z; float l = aPart.y;
      if (l > .5) { float s = (l < 1.5 || (l > 2.5 && l < 3.5)) ? w : -w; float py = l < 2.5 ? .88 : 1.38; if (l > 2.5) s *= .8; vec3 q = transformed; q.y -= py; float c = cos(s), n = sin(s); q.yz = vec2(q.y * c - q.z * n, q.y * n + q.z * c); q.y += py; transformed = q; }
      transformed.y += abs(sin(uT * aGait.x + aGait.y)) * -.03 * step(.1, aGait.z);
      vColor = aPart.x > 1.5 ? aLeg : aPart.x > .5 ? aTop : vColor; }` });
  const people = new THREE.InstancedMesh(wg, FM, nF); add(people, null, {}); people.frustumCulled = false;
  // Their shadows: a soft streak laid from the feet away from the sun. From
  // above, that streak is half of what tells you a speck down there is a person.
  const flatSun = Math.hypot(H.sunDir.x, H.sunDir.z), shLen = Math.min(4.5, 1.7 * flatSun / Math.max(0.12, H.sunDir.y)) , shA = Math.min(0.62, 0.16 + H.sunI * 0.15);
  const blobG = new THREE.PlaneGeometry(1, 1); blobG.rotateX(-Math.PI / 2);
  const blob = new THREE.InstancedMesh(blobG, new THREE.MeshBasicMaterial({ map: SPR, color: 0x000000, transparent: true, opacity: shA, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), nF);
  add(blob, null, { noAO: 1 }); blob.frustumCulled = false; blob.renderOrder = 1; const shY = Math.atan2(-H.sunDir.x, -H.sunDir.z);
  const stepFolk = (t, dt) => {
    // Cars run in the cross street, or will before you could be over it: it is
    // eleven metres, and people used to be caught half way when the light went.
    // Nobody steps out until the last car over the lights is clear of the zebra:
    // stopped for them it stood in the junction, and cross traffic went through it.
    const stopX = green("x", t) || green("x", t - 4.2) || green("x", t + 5) || green("x", t + 9.5); onZebra[-1] = onZebra[1] = 0;
    for (let i = 0; i < nF; i++) {
      const f = folk[i], p = f.p; let sg = p.seg[f.g || 0]; if (f.s < sg[0] || f.s > sg[0] + sg[1]) { for (let q = 0; q < p.seg.length; q++) { sg = p.seg[q]; if (f.s <= sg[0] + sg[1]) { f.g = q; break; } } }
      const k = (f.s - sg[0]) / Math.max(1e-3, sg[1]), a = sg[2], b = sg[3], x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k;
      const hold = p.x && stopX && ((z < -4 && z > -5.2 && b[1] < a[1]) || (z > -18 && z < -16.6 && b[1] > a[1]));
      if (p.x && z < -5 && z > -17 && !hold) onZebra[x < 0 ? -1 : 1]++;
      const amp = hold ? 0 : 0.42; if (A3[i * 3 + 2] !== amp) { A3[i * 3 + 2] = amp; gait.needsUpdate = true; }
      if (!hold) f.s = (f.s + f.v * dt) % p.L;
      const dx = (b[0] - a[0]) / (sg[1] || 1), dz = (b[1] - a[1]) / (sg[1] || 1), want = Math.atan2(-dx, -dz); f.r = f.r == null ? want : f.r + Math.atan2(Math.sin(want - f.r), Math.cos(want - f.r)) * Math.min(1, dt * 5);
      D4.position.set(x - dz * f.off, p.x && z < -5 && z > -17 ? 0 : PAVE, z + dx * f.off); D4.rotation.set(0, f.r, 0); D4.scale.setScalar(f.k); D4.updateMatrix(); people.setMatrixAt(i, D4.matrix);
      D4.position.x += Math.sin(shY) * shLen * 0.42; D4.position.z += Math.cos(shY) * shLen * 0.42; D4.position.y += 0.03; D4.rotation.y = shY; D4.scale.set(0.85, 1, shLen + 0.7); D4.updateMatrix(); blob.setMatrixAt(i, D4.matrix);
    }
    people.instanceMatrix.needsUpdate = blob.instanceMatrix.needsUpdate = true;
  };

  // --- signal lamps, and steam from the drains and roof vents ---
  { const n = signals.length, P = new Float32Array(n * 3), K = new Float32Array(n * 2); signals.forEach(([x, y, z, ax, l], i) => { P.set([x, y, z], i * 3); K.set([ax, l], i * 2); });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aL", new THREE.BufferAttribute(K, 2));
    const m = add(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: Object.assign({ tS: { value: SPR }, uPx: { value: 800 }, uSig: sig }, U),
      vertexShader: `attribute vec2 aL; uniform float uPx, uNight, uT; uniform vec2 uSig, uFog; uniform vec4 uMist; uniform sampler2D tN; varying vec3 vC; ${MIST} void main(){ vec4 p = modelMatrix * vec4(position, 1.); float st = aL.x < .5 ? uSig.x : uSig.y, d = length(p.xyz - cameraPosition);
        float on = step(abs(st - aL.y), .5); vC = (aL.y < .5 ? vec3(1., .10, .05) : aL.y < 1.5 ? vec3(1., .52, .08) : vec3(.10, .95, .55)) * on * mix(.9, 1.5, uNight) * mistClear(p.xyz) * exp(-pow(max(d - uFog.x, 0.) / uFog.y, 1.2));
        gl_Position = projectionMatrix * viewMatrix * p; gl_PointSize = on * max(1.8, mix(.42, 1.1, uNight) * uPx / max(1., gl_Position.w)); }`,
      fragmentShader: `uniform sampler2D tS; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(tS, gl_PointCoord).a, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })), null, { noAO: 1 }); m.frustumCulled = false; m.renderOrder = 3; group.userData.sig = m; }
  if (!day) { const src = [[-39.5, -11, 1], [40.5, -84, 1], [7, -83, 1.2], [-6, -146, 1.2], [3, -200, 1.2], [47, -40, 1]].concat(rung > 1 ? [[-62, -30, 1.6, 21], [30, -110, 1.8, 30], [66, -118, 1.6, 26]] : []), per = low ? 7 : 12, n = src.length * per, P = new Float32Array(n * 3), K = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const q = src[(i / per) | 0]; P.set([q[0], q[3] || 0.1, q[1]], i * 3); K.set([(i % per) / per, seed(), q[2]], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aS", new THREE.BufferAttribute(K, 3));
    const c = H.night > 0.9 ? [0.20, 0.17, 0.15] : mixc(H.hor, [0.8, 0.8, 0.8], 0.25);
    const m = add(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: Object.assign({ tS: { value: SPR }, uPx: { value: 800 }, uC: { value: V3(c) } }, U),
      vertexShader: `attribute vec3 aS; uniform float uT, uPx; uniform vec2 uFog; uniform vec4 uMist; uniform sampler2D tN; varying float vA; ${MIST} void main(){ float t = fract(uT * .085 + aS.x + aS.y * .06); vec3 p = position; p.y += t * 6.5 * aS.z; p.x += (t * t * 3.6 + sin(uT * .7 + aS.y * 40. + t * 5.) * .5 * t) * aS.z; p.z += cos(uT * .5 + aS.y * 30. + t * 4.) * .6 * t;
        vec4 w = modelMatrix * vec4(p, 1.); float d = length(w.xyz - cameraPosition); vA = smoothstep(0., .12, t) * (1. - t) * (1. - t) * .34 * mistClear(w.xyz) * exp(-pow(max(d - uFog.x, 0.) / uFog.y, 1.2)) * smoothstep(3., 9., d); gl_Position = projectionMatrix * viewMatrix * w; gl_PointSize = (.9 + 3.6 * t) * aS.z * uPx / max(1., gl_Position.w); }`,
      fragmentShader: `uniform sampler2D tS; uniform vec3 uC; varying float vA; void main(){ float a = texture2D(tS, gl_PointCoord).a; gl_FragColor = vec4(uC, a * vA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })), null, { noAO: 1 }); m.frustumCulled = false; m.renderOrder = 4; group.userData.steam = m; }

  // --- pigeons and gulls: one flock, wings beaten in the shader ---
  // From the balcony up they fly below you, which no other animal does.
  if (H.night < 0.9) {
    const n = low ? 10 : 24, g = new THREE.BufferGeometry(), v = [];
    for (const s of [-1, 1]) v.push(0, 0, -0.13, s * 0.34, 0, -0.05, 0, 0, 0.12, s * 0.34, 0, -0.05, s * 0.62, 0, 0.06, 0, 0, 0.12); v.push(-0.045, 0, -0.2, 0.045, 0, -0.2, 0, 0.02, 0.3);
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); const B = new Float32Array(n * 4); for (let i = 0; i < n; i++) B.set([seed() * 6.28, seed() * 3, (seed() - 0.5) * 3.4, 0.8 + seed() * 0.4], i * 4); g.setAttribute("aF", new THREE.InstancedBufferAttribute(B, 4));
    const y0 = [8, 11, 17, 66, 150][rung], hi = rung > 1, m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: Object.assign({ uC: { value: new THREE.Vector4(rung < 2 ? 6 : -3, y0, rung < 2 ? FZ - 8 : -24, rung < 2 ? 17 : rung === 2 ? 15 : 19) }, uB: { value: V3(day ? [0.62, 0.64, 0.66] : hi ? mixc(H.hor, [0.52, 0.52, 0.52], 0.65) : mixc(H.hor, [0.10, 0.11, 0.13], 0.82)) } }, U),
      vertexShader: `attribute vec4 aF; uniform vec4 uC; uniform float uT; varying float vS; void main(){ float a = uT * .30 + aF.x * .16; float fl = sin(uT * 10. * aF.w + aF.x * 9.) * smoothstep(-.2, .5, sin(uT * .5 + aF.x)); vec3 p = position; vS = 1. - abs(p.x) * .7; p.y += abs(p.x) * fl * .8; p *= .8;
        float r = uC.w + aF.y * 2.4 + sin(a * 2.) * 3.; vec2 c = vec2(cos(a), sin(a)); vec3 w = vec3(c.x * r, aF.z + sin(a * 3. + aF.x) * 1.2, c.y * r * .7); vec2 h = normalize(vec2(-c.y, c.x * .7)); p = vec3(p.x * -h.y - p.z * h.x, p.y + p.x * .3, p.x * h.x - p.z * h.y);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p + w + uC.xyz, 1.); }`,
      fragmentShader: "uniform vec3 uB; varying float vS; void main(){ gl_FragColor = vec4(uB * mix(.55, 1., vS), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }), n);
    const I = new THREE.Matrix4(); for (let i = 0; i < n; i++) m.setMatrixAt(i, I); add(m, null, { noAO: 1 }); m.frustumCulled = false;
  }

  // A small basin you can hit with a coin. World x, z.
  const splashes = [];
  const basin = (x, z) => {
    const lz = z - off, y = PAVE + 0.44, r = 1.3, G = new Geo(), w = new Geo();
    const g = new THREE.LatheGeometry([[1.56, 0], [1.56, 0.1], [1.44, 0.14], [1.44, 0.46], [1.52, 0.5], [1.52, 0.58], [1.28, 0.58], [1.28, 0.1], [0.001, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 36); G.add(g, new THREE.Matrix4().makeTranslation(x, PAVE, lz), C.stone); g.dispose();
    const d = new THREE.CircleGeometry(1.29, 32); d.rotateX(-Math.PI / 2); w.add(d, new THREE.Matrix4().makeTranslation(x, y, lz), lin(day ? 0x6fb6c2 : 0x3f5553)); d.dispose();
    for (let i = 0; i < 14; i++) { const a = i * 2.4, q = 0.25 + (i * 0.37 % 1) * 0.9; G.tube(x + Math.cos(a) * q, y + 0.004, lz + Math.sin(a) * q, x + Math.cos(a) * q, y + 0.008, lz + Math.sin(a) * q, 0.035, 0.035, lin(0xd8b04a), 8); }
    add(G.build(), cityMat({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }, U, "stone", { map: "diffuseColor.rgb *= .72 + .5 * texture2D(tN, vec2(vCW.x * .11 + vCW.z * .07, vCW.y * .22)).r;" }), { cast: 1 }); add(w.build(), WM);
    const rings = [0, 1, 2].map(() => { const m = add(new THREE.RingGeometry(0.86, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }), { noAO: 1 }); m.matrixAutoUpdate = true; m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.012, lz); m.visible = false; return m; });
    splashes.push({ t: 9, rings });
    return { x, z, y, r, splash() { splashes[0].t = 0; } };
  };

  // Draw the city's shadows once, into a depth map of its own.
  let shadowRT = null; const shBase = new THREE.Matrix4(), shInv = new THREE.Matrix4(), z00 = group.position.z;
  const bakeShadow = (renderer) => {
    const S = low ? 1024 : Q === "medium" ? 2048 : 3072, R = [70, 74, 110, 175, 190][rung] * (low ? 0.8 : 1), c = new THREE.Vector3(0, 0, -R * 0.62 + group.position.z * 0.5), cam = new THREE.OrthographicCamera(-R, R, R, -R, 1, 900);
    cam.position.copy(c).addScaledVector(H.sunDir, 450); cam.lookAt(c); cam.updateMatrixWorld(true);
    const dt = new THREE.DepthTexture(S, S, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
    shadowRT = new THREE.WebGLRenderTarget(S, S, { depthTexture: dt, depthBuffer: true, stencilBuffer: false, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const sc = new THREE.Scene(), was = group.children.map((o) => o.visible), solid = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 }), leaves = new THREE.MeshBasicMaterial({ map: TT, alphaTest: 0.42, side: THREE.DoubleSide });
    // (Lent to this scene for two draws, not moved: the real parent stays.)
    group.updateWorldMatrix(true, true); sc.children.push(group); sc.matrixWorldAutoUpdate = false;
    const vrWas = renderer.xr.enabled; renderer.xr.enabled = false;
    const target = renderer.getRenderTarget(), auto = renderer.autoClear, col = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    try {
      renderer.setRenderTarget(shadowRT); renderer.setClearColor(0xffffff, 1); renderer.autoClear = true;
      group.children.forEach((o) => { o.visible = casters.includes(o) && o !== treeM; }); sc.overrideMaterial = solid; renderer.render(sc, cam);
      renderer.autoClear = false; group.children.forEach((o) => { o.visible = o === treeM; }); sc.overrideMaterial = leaves; renderer.render(sc, cam);
      shBase.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(group.matrixWorld);
      U.uShC.value.copy(shBase).multiply(group.matrixWorld.clone().invert());
      U.tShC.value = dt; U.uShP.value.set(1, 2 * R / S, 0.85 / S);
    } catch (e) { console.warn("city shadows skipped:", e); U.uShP.value.set(0, 0, 0); }
    sc.children.length = 0; group.children.forEach((o, i) => { o.visible = was[i]; });
    renderer.setRenderTarget(target); renderer.xr.enabled = vrWas; renderer.autoClear = auto; renderer.setClearColor(col, alpha); solid.dispose(); leaves.map = null; leaves.dispose();
  };

  stepCars(0, 0); stepFolk(0, 0);
  const jets = group.userData.jets, sized = [jets, glowPts, group.userData.sig, group.userData.steam].filter(Boolean);
  return {
    group, U, fountain: new THREE.Vector3(0, PAVE + 1.8, FZ + group.position.z),
    basin, bakeShadow,
    // Tip the whole town by `a` about a point `y` metres up (your floor).
    sway(a, y) {
      group.rotation.z = a; group.position.set(y * Math.sin(a), y * (1 - Math.cos(a)), z00); group.updateMatrixWorld(true);
      if (shadowRT) U.uShC.value.copy(shBase).multiply(shInv.copy(group.matrixWorld).invert());
    },
    update(t, dt, px) {
      U.uT.value = t; for (const m of sized) m.material.uniforms.uPx.value = px;
      sig.value.set(sigAt("x", t), sigAt("z", t));
      for (const s of splashes) if (s.t < 3) { s.t += dt; s.rings.forEach((m, i) => { const k = (s.t - i * 0.22) / 1.5; m.visible = k > 0 && k < 1; if (m.visible) { m.scale.setScalar(0.05 + 1.15 * k); m.material.opacity = 0.75 * (1 - k); } }); }
      stepFolk(t, Math.min(0.05, dt)); stepCars(t, Math.min(0.05, dt));
    },
    dispose() { if (shadowRT) { shadowRT.depthTexture.dispose(); shadowRT.dispose(); shadowRT = null; } U.tN.value.dispose(); SPR.dispose(); },
  };
}

// Dust and seed-down on the wind: a box of soft motes that travels with the eye.
function buildMotes(H, n) {
  const P = new Float32Array(n * 3), r = rng(99); for (let i = 0; i < P.length; i++) P[i] = r();
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3));
  const u = { tS: { value: spriteTex().map }, uO: { value: new THREE.Vector3() }, uE: { value: new THREE.Vector3() }, uPx: { value: 800 }, uC: { value: V3(mixc(H.hor, [1, 0.97, 0.9], 0.5)) }, uA: { value: H.night > 0.9 ? 0.16 : 0.34 } };
  const mesh = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: u,
    vertexShader: "uniform vec3 uO, uE; uniform float uPx; varying float vA; void main(){ vec3 b = vec3(16., 8., 14.); vec3 p = (fract(position + uO / b - uE / b) - .5) * b; float d = length(p); vA = smoothstep(.9, 2.2, d) * (1. - smoothstep(4.5, 7., d)); vec4 v = viewMatrix * vec4(uE + p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp((.012 + .016 * position.x) * uPx / max(.4, -v.z), 1.5, 9.); }",
    fragmentShader: "uniform sampler2D tS; uniform vec3 uC; uniform float uA; varying float vA; void main(){ gl_FragColor = vec4(uC, texture2D(tS, gl_PointCoord).a * vA * uA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.userData.noCollide = mesh.userData.noPick = mesh.userData.ssaoSkip = true;
  return { mesh, update(dt, cam, wind) { u.uO.value.x += wind * dt; u.uO.value.y -= 0.06 * dt; u.uO.value.z += wind * 0.3 * dt; u.uE.value.copy(cam.position); } };
}
// Rain near the eye, as short streaks slanting with the gusts.
function buildRain(n, deep = false) {
  const P = new Float32Array(n * 6), E = new Float32Array(n * 2), r = rng(17); for (let i = 0; i < n; i++) { const a = r(), b = r(), c = r(); P.set([a, b, c, a, b, c], i * 6); E.set([0, 1], i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aE", new THREE.BufferAttribute(E, 1));
  const u = { uT: { value: 0 }, uW: { value: 0 }, uE: { value: new THREE.Vector3() } };
  const mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: u,
    vertexShader: `attribute float aE; uniform float uT, uW; uniform vec3 uE; varying float vA; void main(){ vec3 b = vec3(18., ${deep ? "34." : "11."}, 18.); vec3 q = position; q.y -= uT * ${deep ? ".27" : ".80"} * (.9 + .25 * position.x); vec3 p = (fract(q - uE / b) - .5) * b; float d = length(p.xz); p += vec3(.05 + uW * .12, .42, 0.) * aE; vA = smoothstep(1.2, 3., d) * (1. - smoothstep(7., 9., d)) * (.35 + .65 * aE); gl_Position = projectionMatrix * viewMatrix * vec4(uE + p, 1.); }`,
    fragmentShader: "varying float vA; void main(){ gl_FragColor = vec4(vec3(.62, .66, .71), vA * .24);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.userData.noCollide = mesh.userData.noPick = mesh.userData.ssaoSkip = true;
  return { mesh, update(t, cam, w) { u.uT.value = t; u.uW.value += (w - u.uW.value) * 0.05; u.uE.value.copy(cam.position); } };
}

// Everything painted here, a sheet at a time, for whoever wants it done before
// the first visit rather than all at once inside it (main.js).
const warmCity = (day) => [
  noiseTex, ...KINDS.map((k) => () => facadeTex(k, day)), ...[roofTex, roadTex, junctionTex, pavingTex].map((f) => () => f(day)), settsTex, makeGrassMaps, ...[carpetTex, squareTex, leafTex].map((f) => () => f(day)), spriteTex,
];

export { warmCity, cityPaint, noiseTex, normalTex, buildCity, buildSky, buildRain, buildMotes, cityHour, cityEnvironment, Geo, C as cityColors, lin, mul, bakedOnce, ctx2d, asTex, awning, cafeSet, bench, planterBox, pavingTex, PAVE };
