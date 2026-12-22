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
// and the window mask (b), which also decides what glows at night.
const KINDS = ["brick", "stone", "glass", "plaster", "slab", "shop"];
const facadeTex = bakedOnce((kind) => {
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
  // One pane: sky at the top, a dark room below, now and then a blind.
  const pane = (x, y, w, hh, o = {}) => {
    put(x, y, w, hh, "#56626d", o.ht ?? 70, 26, 255);
    const g = a.createLinearGradient(0, y * k, 0, (y + hh) * k);
    g.addColorStop(0, "#8295a6"); g.addColorStop(0.5, "#4d5a66"); g.addColorStop(1, "#2f373f");
    a.fillStyle = g; a.fillRect(x * k, y * k, w * k, hh * k);
    const r = R();
    if (!o.plain && r < 0.32) put(x, y, w, hh * (0.2 + R() * 0.45), grey(196 + R() * 30, 8), null, 150, 120);
    else if (!o.plain && r < 0.55) { const c = grey(170 + R() * 50, 10); put(x, y, w * 0.2, hh, c, null, 170, 130); put(x + w * 0.8, y, w * 0.2, hh, c, null, 170, 130); }
  };
  const grain = (n, lo, hi) => { for (let i = 0; i < n * k * k; i++) { a.fillStyle = R() < 0.5 ? `rgba(0,0,0,${lo + R() * hi})` : `rgba(255,255,255,${lo + R() * hi})`; a.fillRect(R() * W, R() * H, 1 + R() * 3, 1 + R() * 2); } };
  put(0, 0, 512, 512, "#cfc8be", 150, 225);
  if (kind === "brick") {
    for (let r = 0; r < 128; r++) for (let c = -1; c < 32; c++) {
      const v = 176 + R() * 44, x = c * 16 + (r % 2) * 8;
      put(x + 1, r * 4 + 1, 15, 3, `rgb(${v | 0},${v * 0.90 | 0},${v * 0.84 | 0})`, low ? null : 150 + R() * 16);
    }
    if (!low) for (let r = 0; r < 128; r++) put(0, r * 4, 512, 1, null, 118);
  } else if (kind === "stone") {
    for (let r = 0; r < 32; r++) for (let c = -1; c < 11; c++) {
      const v = 206 + R() * 22; put(c * 48 + (r % 2) * 24, r * 16, 47, 15, grey(v, 7), 152 + R() * 8); }
    if (!low) for (let r = 0; r < 32; r++) put(0, r * 16 + 15, 512, 1, null, 105);
    grain(1400, 0.01, 0.04);
  } else if (kind === "plaster") {
    put(0, 0, 512, 512, "#e2dcd2", 150, 235); grain(5200, 0.01, 0.045);
    for (let i = 0; i < 10; i++) { const x = R() * 512, w = 6 + R() * 26; const g = a.createLinearGradient(0, 0, 0, 512 * k); g.addColorStop(0, "rgba(70,60,50,.10)"); g.addColorStop(1, "rgba(70,60,50,0)"); a.fillStyle = g; a.fillRect(x * k, 0, w * k, 512 * k); }
  } else if (kind === "slab") {
    put(0, 0, 512, 512, "#c4c1ba", 150, 230); grain(2600, 0.01, 0.05);
  } else if (kind === "glass") {
    put(0, 0, 512, 512, "#6b7680", 150, 90);
  }
  for (let cy = 0; cy < (shop ? 0 : 4); cy++) for (let cx = 0; cx < 4; cx++) {
    const x = cx * 128, y = cy * 128;
    if (kind === "brick") {
      const wx = x + 36, wy = y + 26, ww = 56, wh = 76;
      put(wx - 8, wy - 12, ww + 16, 12, "#ded6c8", 190, 220); put(wx - 8, wy + wh, ww + 16, 8, "#e6dfd2", 215, 220);
      put(wx, wy, ww, wh, "#e9e5dc", 96, 170);
      pane(wx + 4, wy + 4, ww - 8, 32); pane(wx + 4, wy + 40, ww - 8, 32);
      put(wx + ww / 2 - 1.5, wy + 4, 3, 68, "#e9e5dc", 96, 170, 0);
    } else if (kind === "stone") {
      const wx = x + 38, wy = y + 18, ww = 52, wh = 92;
      put(wx - 9, wy - 6, ww + 18, wh + 6, "#e8e2d6", 176, 215); put(wx - 13, wy - 13, ww + 26, 8, "#eee8dc", 214, 215);
      pane(wx, wy, ww, wh, { ht: 60 });
      put(wx + ww / 2 - 2, wy, 4, wh, "#d9d4ca", 92, 160); put(wx, wy + 24, ww, 3, "#d9d4ca", 92, 160);
      for (let i = 0; i <= 8; i++) put(wx - 5 + i * 7.6, wy + wh - 26, 2, 26, "#2a2b2e", 200, 110);
      put(wx - 8, wy + wh - 28, ww + 16, 3, "#232427", 220, 100); put(wx - 12, wy + wh, ww + 24, 7, "#e6e0d4", 224, 215);
      if (cy === 3) put(x, y + 122, 128, 6, "#ece6da", 205, 215);
    } else if (kind === "plaster") {
      const wx = x + 40, wy = y + 26, ww = 48, wh = 78, sh = (cx + cy) % 3 !== 1;
      put(wx - 5, wy - 5, ww + 10, wh + 10, "#f3efe7", 172, 220);
      pane(wx, wy, ww, wh); put(wx + ww / 2 - 2, wy, 4, wh, "#f1ede4", 96, 170); put(wx, wy + 38, ww, 3, "#f1ede4", 96, 170);
      if (sh) for (const sx of [wx - 26, wx + ww + 2]) {
        put(sx, wy - 2, 24, wh + 4, "#6f8378", 188, 190);
        if (!low) for (let i = 0; i < 13; i++) put(sx + 3, wy + 3 + i * 6, 18, 2, "#5b6d63", 168, 190);
      }
      put(wx - 9, wy + wh + 3, ww + 18, 6, "#efeae1", 215, 220);
    } else if (kind === "slab") {
      put(x, y + 30, 128, 64, "#8d9298", 105, 150);
      for (let i = 0; i < 2; i++) { pane(x + 3 + i * 64, y + 34, 58, 56); }
      put(x, y + 94, 128, 5, "#dad6ce", 205, 220); put(x, y + 26, 128, 4, "#aaa69e", 170, 225);
      put(x - 1, y, 2, 30, "#a39f97", 110, 230); put(x - 1, y + 99, 2, 29, "#a39f97", 110, 230);
    } else {
      for (let i = 0; i < 2; i++) {
        pane(x + 3 + i * 64, y + 22, 58, 103, { plain: R() < 0.7, ht: 120 });
        put(x + 3 + i * 64, y + 3, 58, 17, "#75828d", 126, 70, 40);
        put(x + i * 64 - 1.5, y, 4, 128, "#a7b0b7", 210, 80);
      }
      put(x, y + 125, 128, 3, "#98a2aa", 190, 80); put(x, y + 20, 128, 2, "#98a2aa", 180, 80);
    }
  }
  if (shop) {
    put(0, 0, 512, 128, "#b7afa3", 170, 220);
    const signs = ["#2f5a4c", "#8c3a2c", "#29405e", "#b58a35"];
    for (let i = 0; i < 4; i++) {
      const x = i * 128;
      put(x + 3, 4, 122, 22, signs[i], 200, 150);
      for (let j = 0, lx = x + 26; j < 7; j++) { const lw = 5 + R() * 6; put(lx, 11, lw, 8, "rgba(255,244,220,.85)"); lx += lw + 3; }
      put(x + 6, 28, 116, 100, "#3a3632", 110, 170);
      const door = i % 2 ? 84 : 10;
      for (const [px, pw] of [[i % 2 ? 10 : 48, 72], [door, 32]]) {
        pane(x + px, 32, pw, px === door ? 90 : 74, { plain: true, ht: 90 });
        const g = a.createLinearGradient(0, 32 * k, 0, 110 * k);
        g.addColorStop(0, "rgba(255,214,150,.55)"); g.addColorStop(0.6, "rgba(190,130,80,.40)"); g.addColorStop(1, "rgba(60,40,30,.5)");
        a.fillStyle = g; a.fillRect((x + px) * k, 32 * k, pw * k, (px === door ? 90 : 74) * k);
        for (let j = 0; j < 6; j++) { const c = ["#7b4a35", "#c9a35a", "#5d6f63", "#94453a", "#d8cbb2"][R() * 5 | 0]; const bh = 8 + R() * 26; put(x + px + 3 + R() * (pw - 14), 32 + (px === door ? 88 : 72) - bh, 6 + R() * 8, bh, c, null, 180, 150); }
      }
      put(x + door + 15, 32, 2, 90, "#26231f", 150, 120);
      put(x + (i % 2 ? 10 : 48), 106, 72, 22, signs[i], 150, 170);
      put(x - 5, 26, 10, 102, "#d5cdbf", 215, 215);
    }
  }
  const out = { map: asTex(a, true), orm: asTex(m, false) };
  if (!low) out.normal = normalTex(h, 1.6);
  return out;
});

const roofTex = bakedOnce(() => {
  const S = sceneQuality() === "low" ? 128 : 256, k = S / 256, g = ctx2d(S), R = rng(5);
  g.fillStyle = "#b9b7b2"; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600 * k; i++) { g.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${0.03 + R() * 0.08})`; g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2); }
  for (let i = 0; i < 5; i++) { const x = R() * S, y = R() * S, r = (20 + R() * 40) * k, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, "rgba(40,36,30,.16)"); q.addColorStop(1, "rgba(40,36,30,0)"); g.fillStyle = q; g.fillRect(0, 0, S, S); }
  g.fillStyle = "rgba(40,40,42,.28)"; for (let i = 0; i < 4; i++) g.fillRect(i * 64 * k, 0, 1.5, S); g.fillRect(0, 100 * k, S, 1.5);
  return { map: asTex(g, true) };
});

// Asphalt with its markings. Left half: the avenue's 20 m section; right half:
// a 12 m street; 16 m of road per repeat along v.
function asphalt(g, x, y, w, h, R, n) {
  g.fillStyle = "#53555a"; g.fillRect(x, y, w, h);
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() < 0.55 ? "0,0,0" : "230,228,222"},${0.03 + R() * 0.08})`; g.fillRect(x + R() * w, y + R() * h, 1 + R() * 2, 1 + R() * 2); }
}
const roadTex = bakedOnce(() => {
  const S = sceneQuality() === "low" ? 512 : 1024, H = S / 2, g = ctx2d(S, H), R = rng(9), M = H / 16;
  asphalt(g, 0, 0, S, H, R, 7000);
  const lane = (x0, w, metres, marks) => {
    const s = w / metres, X = (m) => x0 + (m + metres / 2) * s;
    // wheel tracks and an oil line down each lane
    for (const c of marks.lanes) { for (const o of [-0.8, 0.8]) { g.fillStyle = "rgba(20,20,24,.10)"; g.fillRect(X(c + o - 0.25), 0, 0.5 * s, H); } g.fillStyle = "rgba(16,16,18,.10)"; g.fillRect(X(c - 0.15), 0, 0.3 * s, H); }
    g.fillStyle = "rgba(235,235,228,.86)";
    for (const c of marks.dash) for (let i = 0; i < 2; i++) g.fillRect(X(c - 0.07), (i * 8 + 1) * M, 0.15 * s, 3 * M);
    for (const c of marks.solid) g.fillRect(X(c - 0.06), 0, 0.12 * s, H);
    // parking bays at both kerbs
    g.fillStyle = "rgba(235,235,228,.6)";
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) g.fillRect(Math.min(X(sd * metres / 2), X(sd * (metres / 2 - 2.1))), (i * 16 / 3) * M, 2.1 * s, 0.1 * M);
    g.fillStyle = "rgba(14,14,16,.35)"; g.fillRect(x0, 0, 0.35 * s, H); g.fillRect(x0 + w - 0.35 * s, 0, 0.35 * s, H);
    for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(18,18,22,${0.12 + R() * 0.14})`; g.fillRect(X((R() - 0.5) * metres * 0.7), R() * H, (0.8 + R() * 2) * s, (1 + R() * 3) * M); }
    g.fillStyle = "rgba(30,30,32,.8)"; g.beginPath(); g.arc(X(marks.lanes[0]), 6 * M, 0.34 * s, 0, 7); g.fill();
  };
  lane(0, H, 20, { lanes: [-6.3, -3, 3, 6.3], dash: [-4.6, 4.6], solid: [-1.5, 1.5, -7.9, 7.9] });
  lane(H, H, 12, { lanes: [-1.9, 1.9], dash: [0], solid: [-3.85, 3.85] });
  return { map: asTex(g, true) };
});
// Junctions: left half plain asphalt; right half the last 6 m of a street
// (lower) and of the avenue (upper): stop line and zebra.
const junctionTex = bakedOnce(() => {
  const S = sceneQuality() === "low" ? 512 : 1024, H = S / 2, g = ctx2d(S, H), R = rng(19);
  asphalt(g, 0, 0, S, H, R, 7000);
  g.strokeStyle = "rgba(14,14,16,.16)"; g.lineWidth = S * 0.012;
  for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(R() < 0.5 ? 0 : H, R() < 0.5 ? 0 : H, H * (0.35 + R() * 0.3), 0, 7); g.save(); g.beginPath(); g.rect(0, 0, H, H); g.clip(); g.beginPath(); g.arc(R() < 0.5 ? 0 : H, R() < 0.5 ? 0 : H, H * (0.35 + R() * 0.3), 0, 7); g.stroke(); g.restore(); }
  const end = (y0, metres) => {
    const s = H / metres, hy = H / 2, m = hy / 6;
    g.fillStyle = "rgba(238,238,232,.9)";
    for (let x = 0.5; x < metres - 0.4; x += 1) g.fillRect(H + x * s, y0 + 1.2 * m, 0.55 * s, 3 * m);
    g.fillRect(H + 0.4 * s, y0 + 5.1 * m, metres * 0.46 * s, 0.4 * m);
  };
  // canvas top = v 1: y0 is the junction side of each strip
  end(H / 2, 12); end(0, 20);
  return { map: asTex(g, true, false) };
});
const pavingTex = bakedOnce(() => {
  const S = sceneQuality() === "low" ? 128 : 256, g = ctx2d(S), h = ctx2d(S), R = rng(29), k = S / 256;
  g.fillStyle = "#8f8a82"; g.fillRect(0, 0, S, S); h.fillStyle = "#505050"; h.fillRect(0, 0, S, S);
  for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) {
    const v = 184 + R() * 30, x = (c * 64 + (r % 2) * 32) * k, y = r * 32 * k;
    for (const o of c === 3 && r % 2 ? [0, -S] : [0]) { g.fillStyle = `rgb(${v | 0},${v * 0.975 | 0},${v * 0.94 | 0})`; g.fillRect(x + o + 1, y + 1, 63 * k, 31 * k); const q = 150 + R() * 18; h.fillStyle = `rgb(${q},${q},${q})`; h.fillRect(x + o + 1, y + 1, 63 * k, 31 * k); }
  }
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${0.03 + R() * 0.06})`; g.fillRect(R() * S, R() * S, 2, 2); }
  return { map: asTex(g, true), normal: normalTex(h, 0.9) };
});
// Small setts: multiplied over the square's drawing, and its joints.
const settsTex = bakedOnce(() => {
  const S = sceneQuality() === "low" ? 128 : 256, g = ctx2d(S), h = ctx2d(S), R = rng(31), N = 16, w = S / N;
  g.fillStyle = "#6f6a64"; g.fillRect(0, 0, S, S); h.fillStyle = "#404040"; h.fillRect(0, 0, S, S);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const v = 200 + R() * 50, q = 140 + R() * 50, x = c * w + (R() - 0.5), y = r * w + (R() - 0.5);
    g.fillStyle = `rgb(${v | 0},${v * 0.98 | 0},${v * 0.95 | 0})`; g.fillRect(x + 1, y + 1, w - 2, w - 2);
    h.fillStyle = `rgb(${q | 0},${q | 0},${q | 0})`; h.fillRect(x + 1.2, y + 1.2, w - 2.4, w - 2.4);
  }
  return { map: asTex(g, false), normal: normalTex(h, 1.1) };
});
// The square's own drawing, 80 × 60 m: seen from thirty floors up it is the
// one thing you recognise, so it is a single picture, not a tile.
const squareTex = bakedOnce(() => {
  const S = sceneQuality() === "low" ? 512 : 1024, H = S * 0.75, g = ctx2d(S, H), M = S / 80, R = rng(41);
  const cx = S / 2, cy = H / 2, pale = "#d3c4ab", warm = "#c39f83", dark = "#77716c";
  g.fillStyle = pale; g.fillRect(0, 0, S, H);
  for (let x = 0; x < 20; x++) for (let y = 0; y < 15; y++) { const v = R(); g.fillStyle = v < 0.5 ? `rgba(120,90,60,${v * 0.14})` : `rgba(255,250,240,${(v - 0.5) * 0.18})`; g.fillRect(x * 4 * M, y * 4 * M, 4 * M, 4 * M); }
  g.strokeStyle = warm; g.lineWidth = 0.7 * M;
  for (let x = -36; x <= 36; x += 8) { g.beginPath(); g.moveTo(cx + x * M, 0); g.lineTo(cx + x * M, H); g.stroke(); }
  for (let y = -26; y <= 26; y += 8.66) { g.beginPath(); g.moveTo(0, cy + y * M); g.lineTo(S, cy + y * M); g.stroke(); }
  const disc = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r * M, 0, 7); g.fill(); };
  disc(18.6, dark); disc(18, pale); disc(17, warm); disc(16.4, pale);
  for (let i = 0; i < 32; i++) {
    const a0 = i / 32 * Math.PI * 2, a1 = a0 + Math.PI / 32, am = (a0 + a1) / 2 + Math.PI / 64;
    g.fillStyle = i % 2 ? warm : dark; g.beginPath(); g.moveTo(cx + Math.cos(a0) * 9 * M, cy + Math.sin(a0) * 9 * M);
    g.lineTo(cx + Math.cos(am) * (i % 2 ? 13.4 : 16) * M, cy + Math.sin(am) * (i % 2 ? 13.4 : 16) * M); g.lineTo(cx + Math.cos(a1 + 0.1) * 9 * M, cy + Math.sin(a1 + 0.1) * 9 * M); g.fill();
  }
  disc(9.4, dark); disc(8.9, pale); disc(7.6, warm); disc(7.2, "#ddd0ba");
  g.strokeStyle = dark; g.lineWidth = 0.8 * M; g.strokeRect(1.4 * M, 1.4 * M, S - 2.8 * M, H - 2.8 * M);
  g.lineWidth = 0.35 * M; g.strokeRect(3 * M, 3 * M, S - 6 * M, H - 6 * M);
  for (let i = 0; i < 26; i++) { const x = R() * S, y = R() * H, r = (2 + R() * 6) * M, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, "rgba(60,50,40,.10)"); q.addColorStop(1, "rgba(60,50,40,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  return { map: asTex(g, true, false) };
});
// The suburbs, seen from above: two blocks by two, roofs and trees.
const carpetTex = bakedOnce(() => {
  const S = sceneQuality() === "low" ? 256 : 512, g = ctx2d(S), e = ctx2d(S), R = rng(57), M = S / 132;
  g.fillStyle = "#4c4e52"; g.fillRect(0, 0, S, S); e.fillStyle = "#000"; e.fillRect(0, 0, S, S);
  const cols = ["#8d8278", "#a3978a", "#77736f", "#9c6b52", "#b0a695", "#66686c", "#8a5f4a", "#c0b7a8"];
  for (let bx = 0; bx < 2; bx++) for (let by = 0; by < 2; by++) {
    const x0 = (bx * 66 + 6) * M, y0 = (by * 66 + 6) * M;
    g.fillStyle = "#6e7360"; g.fillRect(x0, y0, 54 * M, 54 * M);
    for (let i = 0; i < 16; i++) {
      const x = x0 + (i % 4) * 13.5 * M, y = y0 + (i / 4 | 0) * 13.5 * M, w = (9 + R() * 4) * M, h = (9 + R() * 4) * M;
      g.fillStyle = "rgba(10,10,14,.45)"; g.fillRect(x + 2 * M, y + 1 * M, w, h);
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
const leafTex = bakedOnce(() => {
  const S = sceneQuality() === "low" ? 128 : 256, g = ctx2d(S), R = rng(63), k = S / 256;
  const leaf = (x, y, r, a, v) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${v * 0.80 | 0},${v | 0},${v * 0.44 | 0})`; g.beginPath(); g.ellipse(0, 0, r, r * 0.52, 0, 0, 7); g.fill(); g.restore(); };
  for (let i = 0; i < 520; i++) {
    const a = R() * 7, d = Math.sqrt(R()) * 76 * k, sh = 0.5 + 0.5 * (i / 520);
    leaf((128 + Math.cos(a) * d / k) * k, (76 + Math.sin(a) * d * 0.9 / k) * k, (6 + R() * 5) * k, R() * 7, (88 + R() * 78) * sh);
  }
  g.fillStyle = "#42601f"; g.fillRect(0, 176 * k, 128 * k, 80 * k);
  for (let i = 0; i < 300; i++) { g.save(); g.beginPath(); g.rect(0, 176 * k, 128 * k, 80 * k); g.clip(); leaf(R() * 128 * k, (176 + R() * 80) * k, (6 + R() * 5) * k, R() * 7, 70 + R() * 70); g.restore(); }
  g.fillStyle = "#6b5946"; g.fillRect(140 * k, 176 * k, 116 * k, 80 * k);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${R() < 0.5 ? "20,14,8" : "190,170,145"},.3)`; g.fillRect((140 + R() * 114) * k, (176 + R() * 60) * k, 2 * k, (10 + R() * 26) * k); }
  const t = asTex(g, true, false);
  return { map: t };
});

// ---------- hour and weather ----------
// The hour belongs to the rung (morning, noon, late afternoon, sunset, night);
// the visit's context moves the sun a little and brings its own weather, and
// everything the light touches is derived from this one record.
const HOURS = [
  { id: "morning", az: -108, el: 35, sun: 0xffd59a, sunI: 5.2, zen: 0x2f6fc0, mid: 0x86b4dc, hor: 0xf0dcbc, glow: 0xffe2b0, glowK: 0.55,
    cloudL: 0xfff6ea, cloudD: 0xb6c0d0, hemiS: 0xdcdde4, hemiG: 0xb59a74, hemiI: 0.7, env: 0.62, fog: [120, 620], night: 0, lit: 0.03 },
  { id: "midday", az: -138, el: 54, sun: 0xfff6e6, sunI: 4.8, zen: 0x2566bd, mid: 0x6fabe2, hor: 0xd3e2ee, glow: 0xffffff, glowK: 0.2,
    cloudL: 0xffffff, cloudD: 0xb4c2d6, hemiS: 0xd6e0ee, hemiG: 0xa89678, hemiI: 0.75, env: 0.7, fog: [160, 760], night: 0, lit: 0.02 },
  { id: "afternoon", az: 122, el: 33, sun: 0xffdca6, sunI: 4.4, zen: 0x3c77bb, mid: 0x93bbdb, hor: 0xe6d8bf, glow: 0xffe0ac, glowK: 0.45,
    cloudL: 0xfff4e4, cloudD: 0xb0b4c4, hemiS: 0xd2d9e6, hemiG: 0xa08a6a, hemiI: 0.7, env: 0.68, fog: [240, 860], night: 0, lit: 0.05 },
  { id: "sunset", az: 21, el: 7.5, sun: 0xffa65a, sunI: 3.4, zen: 0x35538a, mid: 0xb98a94, hor: 0xf0a45e, glow: 0xffb25a, glowK: 1,
    cloudL: 0xffc08a, cloudD: 0x7c6484, hemiS: 0xb7a8c8, hemiG: 0x6c5348, hemiI: 0.85, env: 0.95, fog: [260, 820], night: 0.42, lit: 0.34 },
  { id: "night", az: 13, el: 25, sun: 0xa9c0ea, sunI: 1.25, zen: 0x040a1c, mid: 0x101c3e, hor: 0x343a56, glow: 0x9db4e0, glowK: 0.12,
    cloudL: 0x3a4466, cloudD: 0x0c1226, hemiS: 0x4a5f96, hemiG: 0x4a3a34, hemiI: 1.0, env: 1.1, fog: [420, 900], night: 1, lit: 0.36 },
];
const SKIES = {                    // cover, sun, fill, haze, greying
  clear: [0.34, 1, 1, 1, 0], hazy: [0.42, 0.86, 1.08, 0.72, 0.12], overcast: [0.72, 0.42, 1.22, 0.8, 0.55], rain: [0.80, 0.34, 1.18, 0.62, 0.62],
};
function cityHour(rung, ctx) {
  const T = HOURS[rung], w = (ctx && ctx.weather && ctx.weather.id) || "clear", W = SKIES[w] || SKIES.clear;
  // Weather leans on the hour, never replaces it: the sunset keeps its colour
  // and the night its moon, through whatever cloud the visit brings.
  const k = [0.5, 0.45, 0.5, 0.45, 0.35][rung];
  const jit = ctx && ctx.range ? [ctx.range(-9, 9) * (rung === 4 ? 0.4 : 1), ctx.range(-3, 3)] : [0, 0];
  const az = (T.az + jit[0]) * Math.PI / 180, el = Math.max(5, T.el + (rung === 3 ? jit[1] * 0.3 : jit[1])) * Math.PI / 180;
  const grey = (hex, v) => { const c = lin(hex), l = (c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15) * v; return mixc(c, [l * 0.97, l, l * 1.04], W[4] * k); };
  const down = 1 - 0.28 * W[4] * k;
  return {
    id: T.id, weather: w, night: T.night, lit: T.lit, wet: w === "rain" ? 1 : 0,
    // Azimuth 0 = straight ahead (-z), positive to the right.
    sunDir: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)),
    sunCol: grey(T.sun, 1), sunI: T.sunI * (1 + (W[1] - 1) * k), hemiS: grey(T.hemiS, 1), hemiG: lin(T.hemiG), hemiI: T.hemiI * (1 + (W[2] - 1) * k),
    zen: grey(T.zen, 1.25 * down), mid: grey(T.mid, down), hor: grey(T.hor, down), glow: grey(T.glow, 1), glowK: T.glowK * (1 - 0.7 * W[4] * k),
    cloudL: grey(T.cloudL, 0.9 * down), cloudD: grey(T.cloudD, 0.95 * down), cover: 0.34 + (W[0] - 0.34) * k,
    env: T.env, fog: [T.fog[0] * W[3], T.fog[1] * W[3]],
  };
}

// The sky's colour in one direction — the shader's gradient in JavaScript, so
// the reflections and the haze come from the same sky the player sees.
function skyAt(H, x, y, z, out) {
  const k = clamp01(y), s = Math.max(0, x * H.sunDir.x + y * H.sunDir.y + z * H.sunDir.z);
  let c = mixc(H.hor, H.mid, smooth(0, 0.2, k)); c = mixc(c, H.zen, smooth(0.1, 0.8, k));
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
      uCL: { value: V3(H.cloudL) }, uCD: { value: V3(H.cloudD) }, uP: { value: new THREE.Vector4(H.cover, H.glowK, H.night > 0.9 ? 1 : 0, 0) }, tN: { value: noiseTex().map },
    },
    vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform vec3 uZen, uMid, uHor, uSun, uGlow, uCL, uCD; uniform vec4 uP; uniform sampler2D tN; varying vec3 vD;
      float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){
        vec3 d = normalize(vD); float k = clamp(d.y, 0., 1.), s = max(dot(d, uSun), 0.), night = uP.z;
        vec3 c = mix(uHor, uMid, smoothstep(0., .2, k)); c = mix(c, uZen, smoothstep(.1, .8, k));
        float g = uP.y * (pow(s, 7.) * .55 * (1. - smoothstep(0., .55, k)) + pow(s, 48.) * .9);
        c += uGlow * g;
        float cl = 0.;
        if (d.y > .015) {
          // The layer is flat, so clouds bunch up toward the horizon as real ones do.
          vec2 p = d.xz / (d.y + .10) * .105 + vec2(uP.w * .0011, uP.w * .0004);
          float n = texture2D(tN, p).r * .62 + texture2D(tN, p * 2.7 + .31).g * .38;
          float t = 1. - uP.x;
          cl = smoothstep(t, t + .17, n) * smoothstep(.015, .16, d.y);
          float up = texture2D(tN, p + normalize(uSun.xz + 1e-4) * .018).r * .62 + texture2D(tN, p * 2.7 + .31 + normalize(uSun.xz + 1e-4) * .03).g * .38;
          float lit = clamp(.62 + (n - up) * 3.4 - (n - t) * .9, 0., 1.);
          c = mix(c, mix(uCD, uCL, lit) + uGlow * g * .8, cl * .9);
        }
        if (night > .5) {
          // Stars sit in cells of a cube-ish grid; a few are bright, most are dust.
          vec2 sp = vec2(atan(d.z, d.x) * 62., asin(clamp(d.y, -1., 1.)) * 62.); vec2 id = floor(sp); vec2 f = fract(sp) - .5;
          float r = h2(id); vec2 o = vec2(h2(id + 7.), h2(id + 13.)) - .5; f.x *= cos(asin(clamp(d.y, -1., 1.)));
          float st = smoothstep(.085, .0, length(f - o * .7)) * step(.80, r) * (.25 + 1.6 * pow(h2(id + 3.), 6.));
          c += vec3(.86, .92, 1.) * st * smoothstep(.04, .30, d.y) * (1. - cl);
          vec3 u = normalize(cross(uSun, vec3(0., 1., 0.))), v = cross(u, uSun); vec2 m = vec2(dot(d, u), dot(d, v)) / .021;
          float disc = smoothstep(1., .94, length(m)) * step(0., dot(d, uSun));
          float sea = texture2D(tN, m * .11 + .4).r; c = mix(c, vec3(1.5, 1.46, 1.34) * (.55 + .75 * sea), disc);
          c += vec3(.50, .60, .85) * (pow(s, 900.) * .30 + pow(s, 90.) * .06);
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
// warmer toward the sun, the same colour as the sky behind it) and the shade
// at the bottom of a street. Applied before tone mapping, so the low tier,
// which has no post chain, gets the same picture.
const HAZE = `
  { vec3 hv = vCW - cameraPosition; float hd = length(hv); hv /= hd;
    float hf = 1. - exp(-pow(max(hd - uFog.x, 0.) / uFog.y, 1.35));
    float hs = max(dot(hv, uSunD), 0.); vec3 hc = uFogC + uFogS * pow(hs, 7.) * .5;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hc, hf); }`;
function cityMat(params, U, key, o = {}) {
  const m = new THREE.MeshStandardMaterial(Object.assign({ fog: false }, params));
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
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vCW; uniform vec3 uFogC, uFogS, uSunD; uniform vec2 uFog; uniform float uT, uNight, uWet; uniform sampler2D tN;
        float cHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\n` + (o.fHead || ""))
      .replace("#include <map_fragment>", "#include <map_fragment>\n" + (o.map || ""))
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n" + (o.rough || ""))
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + (o.normal || ""))
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + (o.glow || ""))
      .replace("#include <tonemapping_fragment>", HAZE + "\n#include <tonemapping_fragment>");
  };
  m.customProgramCacheKey = () => "city|" + key;
  return m;
}
const SHADE = "diffuseColor.rgb *= mix(.58, 1., smoothstep(-3., 24., vCW.y));";

function facadeMat(kind, U) {
  const T = facadeTex(kind), glass = kind === "glass", shop = kind === "shop";
  return cityMat({
    map: T.map, normalMap: T.normal || null, roughnessMap: T.orm, metalnessMap: T.orm, roughness: 1, metalness: glass ? 0.86 : 0.62, vertexColors: true,
  }, U, "facade-" + (shop ? "shop" : "w") + (T.normal ? "n" : ""), {
    vHead: "attribute vec2 aB; varying vec2 vB;", vert: "vB = aB;",
    fHead: "varying vec2 vB; float cW, cR, cR2, cLod; vec2 cId, cF;",
    // Every window is its own: tint, tilt and lamp come from its cell and the
    // building's seed, so a four-window tile never shows itself repeating.
    map: `cF = vMapUv * vec2(4., ${shop ? "1." : "4."}); cId = floor(cF); cF = fract(cF);
      cW = texture2D(roughnessMap, vMapUv).b; cR = cHash(cId + vB.x * 37.); cR2 = cHash(cId.yx * 1.7 + vB.x * 11.);
      vec2 cFw = fwidth(vMapUv) * 4.; cLod = smoothstep(.35, 1.3, max(cFw.x, cFw.y));
      diffuseColor.rgb *= mix(1., mix(.5 + .85 * cR, .92, cLod), cW);
      diffuseColor.rgb *= .93 + .14 * texture2D(tN, vCW.xy * .03 + vCW.z * .021).r;
      ${SHADE}`,
    normal: "normal = normalize(normal + cW * (1. - cLod) * (vec3(cR, cR2, .5) - .5) * .07);",
    glow: `{ float fl = cHash(vec2(cId.y, vB.x * 5.3)); float p = clamp(vB.y * (.55 + .9 * fl), 0., 1.);
      float on = mix(step(cR2, p), p, cLod);
      vec3 lc = mix(vec3(1., .42, .12), vec3(1., .70, .36), cR); lc = mix(lc, vec3(.50, .74, 1.), step(.95, cR)); lc *= .35 + .9 * cHash(cId * 3.1 + vB.x);
      float room = mix(.35 + .85 * cF.y + .35 * texture2D(tN, cId * .37 + cF * .22).r, 1., cLod);
      totalEmissiveRadiance += lc * on * cW * room * uNight * ${shop ? "1.8" : "0.95"}; }`,
  });
}

// ---------- props (vertex-coloured prototypes) ----------
const C = {
  iron: lin(0x23262a), steel: lin(0x8c949c), pale: lin(0xe9e2d4), stone: lin(0xc9beac), wood: lin(0x8a6340), dark: lin(0x15171a),
  kerb: lin(0xb9b4aa), hedge: lin(0x3d5a26), soil: lin(0x4a3a2a), white: [0.9, 0.9, 0.88], glass: lin(0x2a333c), red: lin(0xb8452f), cream: lin(0xf2e6cf), tank: lin(0x7a5c43), ac: lin(0xaeb1b3),
};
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
  const { rung, hour: H } = opts, Q = sceneQuality(), low = Q === "low", seed = rng(4021);
  const group = new THREE.Group();
  group.name = "city"; group.position.z = opts.offsetZ || 0;
  group.userData.noCollide = true;
  const U = {
    uFogC: { value: V3(H.hor) }, uFogS: { value: V3(mul(H.glow, H.glowK * 0.8)) }, uSunD: { value: H.sunDir }, uFog: { value: new THREE.Vector2(H.fog[0], H.fog[1]) },
    uT: { value: 0 }, uNight: { value: H.night }, uWet: { value: H.wet }, tN: { value: noiseTex().map },
  };
  const reach = opts.reach * (low ? 0.62 : 1);
  const add = (geo, mat, o = {}) => {
    const m = geo.isMesh || geo.isPoints ? geo : new THREE.Mesh(geo, mat);
    m.castShadow = !!o.cast; m.receiveShadow = !!o.recv;
    m.userData.noCollide = m.userData.noPick = true; if (o.noAO) m.userData.ssaoSkip = true;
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
  const TINT = {
    brick: [0xa65a44, 0x8f4a3a, 0xb27356, 0x9a6b52, 0x7d4a40, 0xb98a6c].map(lin), stone: [0xe6d9c0, 0xd9ccb6, 0xe9e0cf, 0xcfc3b2, 0xdcc8a6].map(lin),
    glass: [0x9fb6c4, 0x8aa6b0, 0xa8b4bc, 0x7f98aa, 0xb0b8b4].map(lin), plaster: [0xe8c79a, 0xe2a88a, 0xf0e2c4, 0xcfd6c2, 0xd98f74, 0xdfc6ba, 0xc7d3da].map(lin), slab: [0xd8d3c8, 0xbfc0bd, 0xc9b9a2, 0xaeb2b4].map(lin),
  };
  const ROOF = [0x9a978f, 0x86857f, 0xb8b2a4, 0x77787a, 0xc9c5ba].map(lin), TILE = [0xa8593f, 0x9a4f39, 0xb56a4b, 0x5d6066].map(lin);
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
    if (det && seed() < 0.4) { const [x, z] = at(), hh = 3 + seed() * 4; props.tube(x, y, z, x, y + hh, z, 0.05, 0.02, C.steel, 4); for (let i = 1; i < 4; i++) props.box(x - 0.5, y + hh * (0.4 + i * 0.15), z - 0.015, x + 0.5, y + hh * (0.4 + i * 0.15) + 0.03, z + 0.015, C.steel); }
  };
  const hipRoof = (x0, z0, x1, z1, y, col) => {
    const o = 0.45, h = Math.min(x1 - x0, z1 - z0) * 0.27; x0 -= o; z0 -= o; x1 += o; z1 += o;
    const along = x1 - x0 > z1 - z0, k = Math.min(x1 - x0, z1 - z0) / 2, a = along ? [x0 + k, y + h, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h, z0 + k], b = along ? [x1 - k, y + h, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h, z1 - k];
    const A = [x0, y, z1], B = [x1, y, z1], D = [x1, y, z0], E = [x0, y, z0], uv = [0, 0, 1.5, 0.8];
    if (along) { roofs.quad(A, B, b, a, col, uv); roofs.quad(D, E, a, b, mul(col, 0.92), uv); roofs.quad(B, D, b, b, col, uv); roofs.quad(E, A, a, a, col, uv); }
    else { roofs.quad(B, D, a, b, col, uv); roofs.quad(E, A, b, a, mul(col, 0.92), uv); roofs.quad(A, B, b, b, col, uv); roofs.quad(D, E, a, a, col, uv); }
    for (let i = 0; i < 2; i++) { const x = x0 + 2 + seed() * (x1 - x0 - 4), z = z0 + 2 + seed() * (z1 - z0 - 4); props.box(x - 0.35, y + 0.4, z - 0.35, x + 0.35, y + h + 0.9, z + 0.35, lin(0x9b6a55)); }
  };
  const building = (x0, z0, x1, z1, floors, kind, det, faces) => {
    const sd = 0.03 + seed() * 0.94, tint = mul(pick(TINT[kind]), 0.86 + seed() * 0.24), G = F[kind], trim = kind === "brick" ? lin(0xd8cdb9) : mul(tint, 1.08);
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
      flatRoof(x0, z0, x1, z1, y, kind === "glass" ? 1.3 : 0.85, pick(ROOF), kind === "glass" ? lin(0x8d979e) : trim, det);
      if (det || seed() < 0.5) clutter(x0, z0, x1, z1, y, det);
    }
    // Balconies and awnings on the sides the square sees.
    if (det > 1 && faces) for (const [nx, nz] of faces) {
      const wid = nx ? z1 - z0 : x1 - x0, wx = nx ? (nx > 0 ? x1 : x0) : (x0 + x1) / 2, wz = nz ? (nz > 0 ? z1 : z0) : (z0 + z1) / 2, tx = -nz, tz = nx;
      if (seed() < 0.8) { const cols = pick([[C.red, C.cream], [lin(0x2f6a58), C.cream], [lin(0x365a86), C.cream], [lin(0xc08a2e), C.cream]]), n = Math.max(1, Math.round(wid / 6.4)); for (let i = 0; i < n; i++) if (seed() < 0.75) { const u = -wid / 2 + (i + 0.5) * wid / n; awning(props, wx + tx * u, wz + tz * u, 4.6, nx, nz, PAVE + 3.35, cols); } }
      if (!low && (kind === "plaster" || kind === "stone") && floors < 9) {
        const n = Math.round(wid / BAY); for (let f = 0; f < top; f++) for (let i = 0; i < n; i++) if ((i * 7 + f * 3 + (sd * 9 | 0)) % (kind === "stone" ? 4 : 3) === 0) {
          const u = -wid / 2 + (i + 0.5) * wid / n, y0 = PAVE + SHOP_H + f * STOREY + 0.28, cx = wx + tx * u + nx * 0.42, cz = wz + tz * u + nz * 0.42, hx = nx ? 0.42 : 0.95, hz = nx ? 0.95 : 0.42;
          props.box(cx - hx, y0, cz - hz, cx + hx, y0 + 0.12, cz + hz, trim, { bottom: true, lowCol: mul(trim, 0.6) });
          const rx = wx + tx * u + nx * 0.8, rz = wz + tz * u + nz * 0.8, ex = Math.abs(tx) * 0.93, ez = Math.abs(tz) * 0.93;
          for (const h of [0.55, 1]) props.box(rx - ex - 0.02, y0 + h, rz - ez - 0.02, rx + ex + 0.02, y0 + h + 0.05, rz + ez + 0.02, C.iron);
          if (rung < 3) for (let b = -3; b <= 3; b++) props.box(rx + tx * b * 0.3 - 0.015, y0 + 0.1, rz + tz * b * 0.3 - 0.015, rx + tx * b * 0.3 + 0.015, y0 + 1, rz + tz * b * 0.3 + 0.015, C.iron, { noTop: true });
          if (seed() < 0.5) props.box(rx - ex * 0.8, y0 + 0.75, rz - ez * 0.8 - 0.05, rx + ex * 0.8, y0 + 1.08, rz + ez * 0.8 + 0.05, pick([C.hedge, lin(0xb8405a), lin(0x4f7a34), lin(0xd9822e)]));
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
    walls(F[o.kind], o.x0, z0, o.x1, z1, o.y0, o.y1, n, tint, 0.37, H.lit * 0.55);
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
    for (let i = 0; i < 3; i++) { const z = FZ - 15 + i * 5.2; cafeSet(props, s * 31 + (i % 2) * 2.2, z, PAVE, s > 0 ? [C.red, C.cream] : [lin(0x2f6a58), C.cream], 11 + i + (s > 0 ? 7 : 0)); }
  }
  // Flower beds: four arcs of colour round the basin.
  { const bed = [lin(0xc23a4a), lin(0xe0a030), lin(0xd8628a), lin(0xf0e8d8)];
    for (let q = 0; q < 4; q++) for (let i = 0; i < 9; i++) {
      const a = q * Math.PI / 2 + Math.PI / 4 - 0.42 + i * 0.105, r = 12.1, x = Math.cos(a) * r, z = FZ + Math.sin(a) * r;
      props.ball(x, PAVE + 0.12, z, 0.72, mul(C.hedge, 0.9 + (i % 2) * 0.25), 7, 4, 0.55);
      for (let f = 0; f < (low ? 2 : 6); f++) { const e = f * 1.05 + i; props.ball(x + Math.cos(e) * 0.42, PAVE + 0.45, z + Math.sin(e) * 0.42, 0.12, bed[q], 5, 3, 0.8); }
    } }
  // Kiosk: a green newsstand by the west alley.
  { const x = -31, z = FZ + 13.5; if (!(opts.row && z > -34)) { const gr = lin(0x27493c); props.box(x - 1.4, PAVE, z - 1.1, x + 1.4, PAVE + 2.3, z + 1.1, gr, { lowCol: mul(gr, 0.7) }); props.box(x - 1.8, PAVE + 2.3, z - 1.5, x + 1.8, PAVE + 2.45, z + 1.5, mul(gr, 1.4), { bottom: true }); props.tube(x, PAVE + 2.45, z, x, PAVE + 3.3, z, 1.5, 0.1, mul(gr, 1.2), 8); } }
  for (let x = -38; x <= 38; x += 3.8) { if (!opts.row) props.tube(x, PAVE, SQ.z1 - 1, x, PAVE + 0.8, SQ.z1 - 1, 0.07, 0.07, C.iron, 6); props.tube(x, PAVE, SQ.z0 + 1, x, PAVE + 0.8, SQ.z0 + 1, 0.07, 0.07, C.iron, 6); }

  // --- fountain ---
  const stone = new Geo(); {
    const lathe = (pts, seg) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); stone.add(g, new THREE.Matrix4().makeTranslation(0, PAVE, FZ), C.stone); g.dispose(); };
    const n = low ? 28 : 44;
    lathe([[5.9, 0], [5.9, 0.14], [5.5, 0.14], [5.5, 0.2], [5.36, 0.3], [5.36, 0.52], [5.52, 0.58], [5.52, 0.68], [5.0, 0.68], [5.0, 0.3], [0.9, 0.3]], n);
    lathe([[1.25, 0.3], [1.2, 0.62], [0.72, 0.78], [0.55, 1.1], [0.62, 1.5], [0.85, 1.72], [1.7, 1.92], [2.25, 2.18], [2.32, 2.34], [2.18, 2.36], [2.0, 2.2], [0.5, 2.08]], n);
    lathe([[0.42, 2.0], [0.36, 2.4], [0.28, 2.9], [0.42, 3.12], [0.98, 3.3], [1.18, 3.46], [1.2, 3.56], [1.1, 3.56], [0.95, 3.44], [0.2, 3.38]], low ? 20 : 30);
    lathe([[0.2, 3.3], [0.16, 3.8], [0.24, 4.0], [0.3, 4.16], [0.2, 4.36], [0.08, 4.5], [0.001, 4.62]], 14);
  }
  const water = new Geo(), aqua = lin(0x3f8791);
  { const disc = (r, y) => { const g = new THREE.CircleGeometry(r, 32); g.rotateX(-Math.PI / 2); water.add(g, new THREE.Matrix4().makeTranslation(0, PAVE + y, FZ), aqua); g.dispose(); }; disc(5.02, 0.52); disc(2.08, 2.29); disc(1.02, 3.5); }

  // --- river, embankment, bridge ---
  { const [rz0, rz1] = rowZ(RIVER_ROW), L = Math.max(roadLen, 900); if (rung >= 1) {
    const deep = lin(0x2f4a55); water.quad([-L, -1.6, rz1], [L, -1.6, rz1], [L, -1.6, rz0], [-L, -1.6, rz0], deep, null, [0, 1, 0]);
    props.box(-L, -1.6, rz1, L, 0.7, rz1 + 0.8, C.stone); props.box(-L, -1.6, rz0 - 0.8, L, 0.7, rz0, C.stone);
    for (const s of [-1, 1]) {                                        // the avenue's suspension bridge
      props.box(s * (AVE + 0.6) - 0.5, -0.9, rz0, s * (AVE + 0.6) + 0.5, 0.9, rz1, lin(0x8b3f34));
      for (const z of [rz0 + 9, rz1 - 9]) props.box(s * (AVE + 0.8) - 1, -3, z - 1.3, s * (AVE + 0.8) + 1, 21, z + 1.3, lin(0xa84f3e));
      const x = s * (AVE + 0.8), zA = rz0 + 9, zB = rz1 - 9; let px = null;
      for (let i = 0; i <= 14; i++) { const k = i / 14, z = zA + (zB - zA) * k, y = 3 + 17.4 * Math.pow(2 * k - 1, 2); if (px) props.tube(x, px[0], px[1], x, y, z, 0.16, 0.16, C.iron, 4); if (i % 2) props.tube(x, 0.9, z, x, y, z, 0.05, 0.05, C.iron, 3); if (H.night) bulbs.push([x, y + 0.2, z, 0.18]); px = [y, z]; }
      props.tube(x, 20.4, zA, x, 0.9, rz0 - 14, 0.16, 0.16, C.iron, 4); props.tube(x, 20.4, zB, x, 0.9, rz1 + 14, 0.16, 0.16, C.iron, 4); beacons.push([x, 21.6, zA], [x, 21.6, zB]);
    } } }

  // --- meshes ---
  for (const k of KINDS) if (F[k].nv) add(F[k].build(), facadeMat(k, U), { cast: 1, recv: 1 });
  add(roofs.build(), cityMat({ map: roofTex().map, vertexColors: true, roughness: 0.92 }, U, "roof", { rough: "roughnessFactor *= 1. - .55 * uWet;" }), { cast: 1, recv: 1 });
  add(props.build(), cityMat({ vertexColors: true, roughness: 0.78, metalness: 0.05 }, U, "props", { map: "diffuseColor.rgb *= .9 + .2 * texture2D(tN, vCW.xz * .11 + vCW.y * .13).r;" + SHADE.replace(".58", ".66") }), { cast: 1, recv: 1 });
  // Grime at two scales breaks up every tiled surface you look down on.
  const grime = "{ float a = texture2D(tN, vCW.xz * .021).r, b = texture2D(tN, vCW.xz * .19).g; diffuseColor.rgb *= .78 + .36 * a + .14 * b; diffuseColor.rgb *= 1. - .35 * uWet; }";
  const damp = "roughnessFactor *= 1. - uWet * (.45 + .45 * smoothstep(.45, .62, texture2D(tN, vCW.xz * .07).r));";
  const RT = roadTex().map, JT = junctionTex().map, PT = pavingTex(), ST = settsTex(), GT = makeGrassMaps(), KT = carpetTex();
  add(road.build(), cityMat({ map: RT, roughness: 0.9 }, U, "road", { map: grime, rough: damp }), { recv: 1 });
  add(junc.build(), cityMat({ map: JT, roughness: 0.9 }, U, "road", { map: grime, rough: damp }), { recv: 1 });
  add(pave.build(), cityMat({ map: PT.map, normalMap: PT.normal, roughness: 0.86, vertexColors: true }, U, "pave", { map: grime, rough: damp }), { recv: 1 });
  add(grass.build(), cityMat({ map: GT.albedo, roughness: 1, vertexColors: true, color: 0xcfe0b0 }, U, "pave0", { map: grime }), { recv: 1 });
  const SM = cityMat({ map: squareTex().map, normalMap: ST.normal, roughness: 0.82 }, U, "square", {
    fHead: "uniform sampler2D tSet;", map: "diffuseColor.rgb *= mix(vec3(1.), texture2D(tSet, vCW.xz * .42).rgb * 1.16, .8);" + grime, rough: damp });
  const SU = SM.onBeforeCompile; SM.onBeforeCompile = (s) => { SU(s); s.uniforms.tSet = { value: ST.map }; };
  ST.normal.channel = 1; { const g = plaza.build(), P = g.attributes.position, uv1 = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv1[i * 2] = P.getX(i) * 0.42; uv1[i * 2 + 1] = P.getZ(i) * 0.42; } g.setAttribute("uv1", new THREE.BufferAttribute(uv1, 2)); add(g, SM, { recv: 1 }); }
  add(stone.build(), cityMat({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }, U, "stone", { map: "diffuseColor.rgb *= .72 + .5 * texture2D(tN, vec2(vCW.x * .11 + vCW.z * .07, vCW.y * .22)).r;" }), { cast: 1, recv: 1 });
  const WM = cityMat({ vertexColors: true, roughness: 0.10, metalness: 0.15 }, U, "water", {
    map: "diffuseColor.rgb *= .75 + .5 * texture2D(tN, vCW.xz * .05 + uT * .01).r;",
    normal: "{ vec2 r1 = texture2D(tN, vCW.xz * .11 + uT * vec2(.021, .013)).ba, r2 = texture2D(tN, vCW.xz * .043 - uT * vec2(.009, .015)).ba; vec2 w = (r1 + r2 - 1.004) * .55; normal = normalize((viewMatrix * vec4(w.x, 1., w.y, 0.)).xyz); }",
    glow: "totalEmissiveRadiance += vec3(.10, .34, .36) * uNight * uNight * step(-1., vCW.y) * .6;" });
  add(water.build(), WM, {});

  // The suburbs: one ground out to the hills, faded into the haze.
  { const inner = Math.max(200, reach - 30), g = new THREE.RingGeometry(inner, 2400, 48, 6); g.rotateX(-Math.PI / 2); const P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 132, P.getZ(i) / 132);
    const m = cityMat({ map: KT.map, emissive: 0xffffff, emissiveMap: KT.glow, emissiveIntensity: H.night > 0.9 ? 2.6 : H.night * 0.3, roughness: 1 }, U, "carpet", {}); const q = add(g, m, {}); q.position.set(0, -1.75, FZ); q.updateMatrix(); }

  // --- hills: the mountain wall north of a city like this, three layers deep ---
  // The mesh is only the skyline and the haze; the slopes are lit per pixel
  // from the noise's own gradient, or they read as slabs of ice.
  {
    const g = new Geo(true), dark = H.night > 0.9, hr = rng(515), rock = dark ? lin(0x141a2c) : lin(0x4d5a70), snow = dark ? lin(0x39435e) : lin(0xeef2f8);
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
  const TT = leafTex().map, D4 = new THREE.Object3D(), tc = new THREE.Color();
  const TM = cityMat({ map: TT, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true }, U, "tree", {
    // The leaves turn a little in the air; light also comes through them.
    vert: "{ float w = smoothstep(2., 5., position.y); vec3 o = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz; transformed.x += sin(uT * 1.3 + o.x + position.y) * .05 * w; transformed.z += sin(uT * 1.7 + o.z + position.x) * .04 * w; }", vHead: "uniform float uT;",
    glow: "totalEmissiveRadiance += diffuseColor.rgb * uFogC * .10;" });
  const treeM = new THREE.InstancedMesh(treeGeo(low ? 16 : rung > 2 ? 18 : rung > 1 ? 30 : 48), TM, trees.length);
  trees.forEach(([x, z, s, y], i) => { D4.position.set(x, y ?? PAVE, z); D4.rotation.y = seed() * 6.28; D4.scale.set(s, s * (0.95 + seed() * 0.2), s); D4.updateMatrix(); treeM.setMatrixAt(i, D4.matrix); const v = seed(); treeM.setColorAt(i, tc.setRGB(0.82 + v * 0.4, 0.92 + seed() * 0.25, 0.7 + v * 0.35)); });
  add(treeM, null, { cast: 1, recv: 1, noAO: 1 }); treeM.computeBoundingSphere();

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
    fragmentShader: `uniform sampler2D tS; uniform float uK; uniform vec2 uFog; varying vec2 vU; varying vec3 vC, vCW; void main(){ float d = length(vCW - cameraPosition);
      gl_FragColor = vec4(vC * texture2D(tS, vU).a * uK * exp(-pow(max(d - uFog.x, 0.) / uFog.y, 1.35)), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  let glowPts = null;
  if (H.night) {
    const pools = new Geo(), warm = mul([1, 0.55, 0.22], H.night > 0.9 ? 0.42 : 0.10);
    for (const [x, y, z, r] of bulbs) if (y < 9) { const s = r < 0.16 ? 8.5 : 5; pools.quad([x - s, 0.2, z + s], [x + s, 0.2, z + s], [x + s, 0.2, z - s], [x - s, 0.2, z - s], warm, null, [0, 1, 0]); }
    // The square glows as one lit disc: from the skywalk it is how you find it.
    pools.quad([-19, 0.22, FZ + 19], [19, 0.22, FZ + 19], [19, 0.22, FZ - 19], [-19, 0.22, FZ - 19], mul([1, 0.66, 0.34], H.night > 0.9 ? 0.55 : 0.12), null, [0, 1, 0]);
    const pm = add(pools.build(), glowMat("pool"), { noAO: 1 }); pm.renderOrder = 2;
    const all = bulbs.concat(beacons.map(([x, y, z]) => [x, y, z, -1])), P = new Float32Array(all.length * 3), K = new Float32Array(all.length * 4);
    all.forEach(([x, y, z, r], i) => { P.set([x, y, z], i * 3); K.set(r < 0 ? [1, 0.10, 0.05, 5 + seed()] : [1, 0.66, 0.34, 2.4], i * 4); });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aK", new THREE.BufferAttribute(K, 4));
    glowPts = add(new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: Object.assign({ tS: { value: SPR }, uPx: { value: 800 } }, U),
      vertexShader: `attribute vec4 aK; uniform float uPx, uT, uNight; uniform vec2 uFog; varying vec3 vC; void main(){ vec4 p = modelMatrix * vec4(position, 1.); float d = length(p.xyz - cameraPosition);
        float red = step(4., aK.w), bl = mix(1., smoothstep(.2, .9, sin(uT * 2.1 + aK.w * 40.)), red);
        vC = aK.rgb * bl * uNight * exp(-pow(max(d - uFog.x, 0.) / uFog.y, 1.35)) * mix(.8, 1.6, red); gl_Position = projectionMatrix * viewMatrix * p; gl_PointSize = max(2.5, (red > .5 ? 3. : 2.2) * uPx / max(1., gl_Position.w)); }`,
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
  const lanes = [], moving = [], parked = [], PAINT = [0xd9dcdf, 0x23262b, 0x8f979e, 0xa62f28, 0x2c4a78, 0xf0efe9, 0x5c6a5a, 0x77736c, 0x1d3a3c].map((h) => new THREE.Color(h)), TAXI = new THREE.Color(0xe8a81c);
  const stopsX = vX.map((x) => [x - HALF - 6, x + HALF + 6]), stopsZ = hZ.map((z) => [z - HALF - 6, z + HALF + 6]);
  const lane = (ax, c, dir, from, to, dens) => {
    const L = to - from, src = ax === "x" ? stopsX.concat(c < -80 ? [[-AVE - 6, AVE + 6]] : []) : stopsZ;
    const stops = src.map(([a, b]) => dir > 0 ? a - from : to - b).filter((s) => s > 5 && s < L - 5).sort((p, q) => p - q), Ln = { ax, c, dir, from, to, L, stops, cars: [] };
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
  for (let x = -34; x < 34; x += 5.4) { if (front) { park(x, -6.1, 0); park(x, -15.9, Math.PI); } park(x, -78.1, 0); }
  for (let z = -140; z < (front ? 45 : -24); z += 5.4) for (const s of [-1, 1]) if (Math.abs(z + 83) > 13 && Math.abs(z + 11) > 13) { park(s * 46 + 4.9, z, Math.PI / 2); park(s * 46 - 4.9, z, -Math.PI / 2); }
  for (let z = -330; z < -96; z += 5.4) if ((-z - 89) % 66 > 8 && (-z - 89) % 66 < 46) for (const s of [-1, 1]) park(s * 8.9, z, s * Math.PI / 2);
  const cap = low ? 70 : 330; if (parked.length + moving.length > cap) parked.length = Math.max(0, cap - moving.length);
  const carMat = cityMat({ vertexColors: true, roughness: 0.32, metalness: 0.35 }, U, "car", {}), isVan = (i) => i % 9 === 4, total = moving.length + parked.length;
  const idx = []; let nCar = 0, nVan = 0; for (let i = 0; i < total; i++) idx.push(isVan(i) ? [1, nVan++] : [0, nCar++]);
  const cars = [new THREE.InstancedMesh(carGeo(false, rung > 1 || low), carMat, nCar), new THREE.InstancedMesh(carGeo(true, rung > 1 || low), carMat, nVan)];
  const setCar = (i, x, z, ang) => { D4.position.set(x, 0, z); D4.rotation.set(0, ang, 0); D4.scale.setScalar(1); D4.updateMatrix(); const [k, j] = idx[i]; cars[k].setMatrixAt(j, D4.matrix); if (glows && i < moving.length) glows.setMatrixAt(i, D4.matrix); };
  const glows = H.night ? new THREE.InstancedMesh(carGlowGeo(), glowMat("car"), moving.length) : null;
  for (let i = 0; i < total; i++) { const [k, j] = idx[i]; cars[k].setColorAt(j, k ? PAINT[[0, 5, 2, 4][i % 4]] : i % 7 === 2 ? TAXI : PAINT[(seed() * PAINT.length) | 0]); }
  parked.forEach(([x, z, a], i) => setCar(moving.length + i, x, z, a));
  for (const c of cars) { add(c, null, { cast: 1, recv: 1 }); c.frustumCulled = false; }
  if (glows) { add(glows, null, { noAO: 1 }); glows.frustumCulled = false; glows.renderOrder = 3; if (H.night < 0.9) glows.material.uniforms.uK.value = 0.6; }
  const green = (ax, t) => { const p = t % 26; return ax === "x" ? p < 11 : p >= 13 && p < 24; };
  const stepCars = (t, dt) => {
    let i = 0;
    for (const Ln of lanes) {
      const go = green(Ln.ax, t), n = Ln.cars.length;
      for (let q = 0; q < n; q++) {
        const c = Ln.cars[q]; let v = c.v0;
        if (n > 1) { const a = Ln.cars[(q + 1) % n]; let gap = a.s - c.s; if (gap <= 0) gap += Ln.L; v = Math.min(v, Math.sqrt(7 * Math.max(0, gap - 6.8))); }
        if (!go) for (const s of Ln.stops) if (s > c.s - 0.3) { v = Math.min(v, Math.sqrt(7 * Math.max(0, s - c.s - 2.6))); break; }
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
  P([[53.5, -80], [53.5, -14], [54.7, -14], [54.7, -80]], 7); P([[-53.5, -80], [-53.5, -14], [-54.7, -14], [-54.7, -80]], 7);
  P([[-38, -91], [-11.6, -91], [-11.6, -140], [-12.6, -140], [-12.6, -92], [-38, -92]], 8); P([[38, -91], [11.6, -91], [11.6, -140], [12.6, -140], [12.6, -92], [38, -92]], 8);
  if (front) { P([[-38, -2.2], [38, -2.2], [38, -3.4], [-38, -3.4]], 14); P([[-37, -18.6], [37, -18.6], [37, -20], [-37, -20]], 9); P([[-37, -3.6], [-37, -19.5], [-35.8, -19.5], [-35.8, -3.6]], 6, { x: 1 }); P([[37, -3.6], [37, -19.5], [35.8, -19.5], [35.8, -3.6]], 6, { x: 1 }); }
  const folk = [], fk = low ? 0.4 : 1; for (const p of paths) { const n = Math.max(1, Math.round(p.n * fk)); for (let i = 0; i < n; i++) folk.push({ p, s: seed() * p.L, v: 1.05 + seed() * 0.5, dir: 1, off: (seed() - 0.5) * 0.9 }); }
  const wg = walkerGeo(rung > 1 || low ? 0.6 : 1), nF = folk.length, A1 = new Float32Array(nF * 3), A2 = new Float32Array(nF * 3), A3 = new Float32Array(nF * 3), TOP = [0x7a2f2f, 0x2e4a63, 0xc9b48a, 0x3f5a44, 0x8b8f96, 0xb5653a, 0x2a2a30, 0xd8d2c6, 0x6d4f7a, 0xc98c9a].map(lin), LEG = [0x23293a, 0x2a2a2c, 0x5a4b3a, 0x3d4652].map(lin);
  folk.forEach((f, i) => { A1.set(mul(pick(TOP), 0.8 + seed() * 0.4), i * 3); A2.set(pick(LEG), i * 3); A3.set([f.v * 4.3, seed() * 6.28, 0.42], i * 3); f.k = 0.94 + seed() * 0.12; });
  wg.setAttribute("aTop", new THREE.InstancedBufferAttribute(A1, 3)); wg.setAttribute("aLeg", new THREE.InstancedBufferAttribute(A2, 3)); const gait = new THREE.InstancedBufferAttribute(A3, 3); wg.setAttribute("aGait", gait);
  const FM = cityMat({ vertexColors: true, roughness: 0.85 }, U, "folk", {
    vHead: "attribute vec2 aPart; attribute vec3 aTop, aLeg, aGait; uniform float uT;",
    vert: `{ float w = sin(uT * aGait.x + aGait.y) * aGait.z; float l = aPart.y;
      if (l > .5) { float s = (l < 1.5 || (l > 2.5 && l < 3.5)) ? w : -w; float py = l < 2.5 ? .88 : 1.38; if (l > 2.5) s *= .8; vec3 q = transformed; q.y -= py; float c = cos(s), n = sin(s); q.yz = vec2(q.y * c - q.z * n, q.y * n + q.z * c); q.y += py; transformed = q; }
      transformed.y += abs(sin(uT * aGait.x + aGait.y)) * -.03 * step(.1, aGait.z);
      vColor = aPart.x > 1.5 ? aLeg : aPart.x > .5 ? aTop : vColor; }` });
  const people = new THREE.InstancedMesh(wg, FM, nF); add(people, null, { cast: 1 }); people.frustumCulled = false;
  const stepFolk = (t, dt) => {
    const stopX = green("x", t) || green("x", t + 5);        // cars run in the cross street, or soon will
    for (let i = 0; i < nF; i++) {
      const f = folk[i], p = f.p; let sg = p.seg[f.g || 0]; if (f.s < sg[0] || f.s > sg[0] + sg[1]) { for (let q = 0; q < p.seg.length; q++) { sg = p.seg[q]; if (f.s <= sg[0] + sg[1]) { f.g = q; break; } } }
      const k = (f.s - sg[0]) / Math.max(1e-3, sg[1]), a = sg[2], b = sg[3], x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k;
      const hold = p.x && stopX && ((z < -4 && z > -5.2 && b[1] < a[1]) || (z > -18 && z < -16.6 && b[1] > a[1]));
      const amp = hold ? 0 : 0.42; if (A3[i * 3 + 2] !== amp) { A3[i * 3 + 2] = amp; gait.needsUpdate = true; }
      if (!hold) f.s = (f.s + f.v * dt) % p.L;
      const dx = (b[0] - a[0]) / (sg[1] || 1), dz = (b[1] - a[1]) / (sg[1] || 1), want = Math.atan2(-dx, -dz); f.r = f.r == null ? want : f.r + Math.atan2(Math.sin(want - f.r), Math.cos(want - f.r)) * Math.min(1, dt * 5);
      D4.position.set(x - dz * f.off, p.x && z < -5 && z > -17 ? 0 : PAVE, z + dx * f.off); D4.rotation.set(0, f.r, 0); D4.scale.setScalar(f.k); D4.updateMatrix(); people.setMatrixAt(i, D4.matrix);
    }
    people.instanceMatrix.needsUpdate = true;
  };

  // --- pigeons and gulls: one flock, wings beaten in the shader ---
  if (H.night < 0.9) {
    const n = low ? 10 : 22, g = new THREE.BufferGeometry(), wy = [0, 0, 0], v = [];
    for (const s of [-1, 1]) v.push(0, 0, -0.13, s * 0.34, 0, -0.05, 0, 0, 0.12, s * 0.34, 0, -0.05, s * 0.62, 0, 0.06, 0, 0, 0.12); v.push(-0.045, 0, -0.2, 0.045, 0, -0.2, 0, 0.02, 0.3);
    void wy; g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); const B = new Float32Array(n * 4); for (let i = 0; i < n; i++) B.set([seed() * 6.28, seed() * 3, (seed() - 0.5) * 2.4, 0.8 + seed() * 0.4], i * 4); g.setAttribute("aF", new THREE.InstancedBufferAttribute(B, 4));
    const y0 = [9, 11, 29, 84, 150][rung], m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: Object.assign({ uC: { value: new THREE.Vector4(rung < 2 ? 6 : 10, y0, FZ - (rung < 2 ? 8 : 14), rung < 2 ? 17 : 26) }, uB: { value: V3(mixc(H.hor, [0.10, 0.11, 0.13], 0.82)) } }, U),
      vertexShader: `attribute vec4 aF; uniform vec4 uC; uniform float uT; void main(){ float a = uT * .30 + aF.x * .16; float fl = sin(uT * 10. * aF.w + aF.x * 9.) * smoothstep(-.2, .5, sin(uT * .5 + aF.x)); vec3 p = position; p.y += abs(p.x) * fl * .8; p *= .8;
        float r = uC.w + aF.y * 2.4 + sin(a * 2.) * 3.; vec2 c = vec2(cos(a), sin(a)); vec3 w = vec3(c.x * r, aF.z + sin(a * 3. + aF.x) * 1.2, c.y * r * .7); vec2 h = normalize(vec2(-c.y, c.x * .7)); p = vec3(p.x * -h.y - p.z * h.x, p.y + p.x * .3, p.x * h.x - p.z * h.y);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p + w + uC.xyz, 1.); }`,
      fragmentShader: "uniform vec3 uB; void main(){ gl_FragColor = vec4(uB, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }), n);
    const I = new THREE.Matrix4(); for (let i = 0; i < n; i++) m.setMatrixAt(i, I); add(m, null, { noAO: 1 }); m.frustumCulled = false;
  }

  // A small basin you can hit with a coin. World x, z.
  const splashes = [];
  const basin = (x, z) => {
    const lz = z - off, y = PAVE + 0.44, r = 1.3, G = new Geo(), w = new Geo();
    const g = new THREE.LatheGeometry([[1.56, 0], [1.56, 0.1], [1.44, 0.14], [1.44, 0.46], [1.52, 0.5], [1.52, 0.58], [1.28, 0.58], [1.28, 0.1], [0.001, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 36); G.add(g, new THREE.Matrix4().makeTranslation(x, PAVE, lz), C.stone); g.dispose();
    const d = new THREE.CircleGeometry(1.29, 32); d.rotateX(-Math.PI / 2); w.add(d, new THREE.Matrix4().makeTranslation(x, y, lz), aqua); d.dispose();
    for (let i = 0; i < 14; i++) { const a = i * 2.4, q = 0.25 + (i * 0.37 % 1) * 0.9; G.tube(x + Math.cos(a) * q, y + 0.004, lz + Math.sin(a) * q, x + Math.cos(a) * q, y + 0.008, lz + Math.sin(a) * q, 0.035, 0.035, lin(0xd8b04a), 8); }
    add(G.build(), cityMat({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }, U, "stone", { map: "diffuseColor.rgb *= .72 + .5 * texture2D(tN, vec2(vCW.x * .11 + vCW.z * .07, vCW.y * .22)).r;" }), { cast: 1, recv: 1 }); add(w.build(), WM);
    const rings = [0, 1, 2].map(() => { const m = add(new THREE.RingGeometry(0.86, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }), { noAO: 1 }); m.matrixAutoUpdate = true; m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.012, lz); m.visible = false; return m; });
    splashes.push({ t: 9, rings });
    return { x, z, y, r, splash() { splashes[0].t = 0; } };
  };

  stepCars(0, 0); stepFolk(0, 0);
  const jets = group.userData.jets;
  return {
    group, U, fountain: new THREE.Vector3(0, PAVE + 1.8, FZ + group.position.z),
    basin,
    update(t, dt, px) {
      U.uT.value = t; if (jets) jets.material.uniforms.uPx.value = px; if (glowPts) glowPts.material.uniforms.uPx.value = px;
      for (const s of splashes) if (s.t < 3) { s.t += dt; s.rings.forEach((m, i) => { const k = (s.t - i * 0.22) / 1.5; m.visible = k > 0 && k < 1; if (m.visible) { m.scale.setScalar(0.05 + 1.15 * k); m.material.opacity = 0.75 * (1 - k); } }); }
      stepCars(t, Math.min(0.05, dt)); stepFolk(t, Math.min(0.05, dt));
    },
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
function buildRain(n) {
  const P = new Float32Array(n * 6), E = new Float32Array(n * 2), r = rng(17); for (let i = 0; i < n; i++) { const a = r(), b = r(), c = r(); P.set([a, b, c, a, b, c], i * 6); E.set([0, 1], i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aE", new THREE.BufferAttribute(E, 1));
  const u = { uT: { value: 0 }, uW: { value: 0 }, uE: { value: new THREE.Vector3() } };
  const mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: u,
    vertexShader: "attribute float aE; uniform float uT, uW; uniform vec3 uE; varying float vA; void main(){ vec3 b = vec3(18., 11., 18.); vec3 q = position; q.y -= uT * (.75 + .2 * position.x); vec3 p = (fract(q - uE / b) - .5) * b; float d = length(p.xz); p += vec3(.05 + uW * .12, .42, 0.) * aE; vA = smoothstep(1.2, 3., d) * (1. - smoothstep(7., 9., d)) * (.35 + .65 * aE); gl_Position = projectionMatrix * viewMatrix * vec4(uE + p, 1.); }",
    fragmentShader: "varying float vA; void main(){ gl_FragColor = vec4(vec3(.72, .78, .86), vA * .26);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.userData.noCollide = mesh.userData.noPick = mesh.userData.ssaoSkip = true;
  return { mesh, update(t, cam, w) { u.uT.value = t; u.uW.value += (w - u.uW.value) * 0.05; u.uE.value.copy(cam.position); } };
}

export { buildCity, buildSky, buildRain, buildMotes, cityHour, cityEnvironment, Geo, C as cityColors, lin, mul, bakedOnce, ctx2d, asTex, awning, cafeSet, bench, planterBox, pavingTex, PAVE };
