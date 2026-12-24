// What the everyday places (kitchen.js, park.js, dayclinic.js, pool.js) are
// built with: bevelled shapes, small baked textures, and daylight.
//
// Daylight is what makes an ordinary room look like one, and it can't be had
// from the few live lights a phone can pay for. So each room says where its
// windows are, and the kit works out once, while the room is built, how much
// of them every point of wall, floor and furniture can see (`bake`). That goes
// in with the vertices; at run time it costs one varying. The live lights are
// left for the sun, which has the one shadow, and for whatever moves.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sceneQuality, texAniso } from "./renderer.js";
import { rng } from "./textures.js";

const FLOOR = -1;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const isLow = () => sceneQuality() === "low";

// ---------- Noise ----------
// One tileable 256² picture of four unrelated cloud fields, coarse to fine.
const NN = 256;
let _noise = null;
function noise() {
  if (_noise) return _noise;
  const r = rng(4021), ch = [], px = new Uint8Array(NN * NN * 4);
  for (const [p0, octaves, gain] of [[3, 6, 0.5], [5, 6, 0.55], [8, 5, 0.6], [24, 3, 0.7]]) {
    const out = new Float32Array(NN * NN);
    for (let o = 0, p = p0, amp = 1; o < octaves; o++, p *= 2, amp *= gain) {
      const L = new Float32Array(p * p);
      for (let i = 0; i < L.length; i++) L[i] = r();
      for (let y = 0, k = 0; y < NN; y++) {
        const v = y / NN * p, j = v | 0, fv = v - j, sv = fv * fv * (3 - 2 * fv), a = (j % p) * p, b = ((j + 1) % p) * p;
        for (let x = 0; x < NN; x++, k++) {
          const u = x / NN * p, i = u | 0, fu = u - i, su = fu * fu * (3 - 2 * fu), i0 = i % p, i1 = (i + 1) % p;
          const A = L[a + i0] + (L[a + i1] - L[a + i0]) * su, B = L[b + i0] + (L[b + i1] - L[b + i0]) * su;
          out[k] += amp * (A + (B - A) * sv);
        }
      }
    }
    let lo = Infinity, hi = -Infinity;
    for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < out.length; i++) { out[i] = (out[i] - lo) / (hi - lo); px[i * 4 + ch.length] = out[i] * 255; }
    ch.push(out);
  }
  return (_noise = { ch, tex: dataTex(px, NN, false) });
}
// A field at (u, v), in repeats of the tile.
function nz(c, u, v) {
  const A = noise().ch[c]; u = (u - Math.floor(u)) * NN; v = (v - Math.floor(v)) * NN;
  const x = u | 0, y = v | 0, fx = u - x, fy = v - y, x1 = (x + 1) & 255, r0 = (y & 255) << 8, r1 = ((y + 1) & 255) << 8, x0 = x & 255;
  const p = A[r0 + x0] + (A[r0 + x1] - A[r0 + x0]) * fx, q = A[r1 + x0] + (A[r1 + x1] - A[r1 + x0]) * fx;
  return p + (q - p) * fy;
}

// ---------- Textures, baked once per graphics tier, cloned per mount ----------
function bakedOnce(bake) {
  const cache = new Map();
  return () => {
    const key = sceneQuality();
    let tpl = cache.get(key);
    if (!tpl) { tpl = bake(key === "low"); cache.set(key, tpl); }
    if (tpl.isTexture) return tpl.clone();
    const out = {};
    for (const k in tpl) out[k] = tpl[k] ? tpl[k].clone() : null;
    return out;
  };
}
function canvas(w, h = w) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
function tex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = texAniso();
  return t;
}
function dataTex(px, S, srgb) {
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = texAniso(); t.needsUpdate = true;
  return t;
}
// `at(u, v, out)` for every pixel of a unit tile T metres wide: out = [r, g, b
// (0–1, as painted), height (m), roughness]. Colour keeps roughness in alpha.
function surface(S, T, at) {
  const px = new Uint8Array(S * S * 4), h = new Float32Array(S * S), n = new Uint8Array(S * S * 4), o = [0, 0, 0, 0, 0.8], k = S / (2 * T);
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
    at((x + 0.5) / S, (y + 0.5) / S, o);
    px[i * 4] = clamp01(o[0]) * 255; px[i * 4 + 1] = clamp01(o[1]) * 255; px[i * 4 + 2] = clamp01(o[2]) * 255; px[i * 4 + 3] = clamp01(o[4]) * 255; h[i] = o[3];
  }
  for (let y = 0, i = 0; y < S; y++) {
    const up = ((y + 1) % S) * S, dn = ((y + S - 1) % S) * S, row = y * S;
    for (let x = 0; x < S; x++, i += 4) {
      const nx = (h[row + (x ? x - 1 : S - 1)] - h[row + (x + 1 < S ? x + 1 : 0)]) * k, ny = (h[dn + x] - h[up + x]) * k;
      const l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
      n[i] = nx * l + 127.5; n[i + 1] = ny * l + 127.5; n[i + 2] = l + 127.5; n[i + 3] = 255;
    }
  }
  return { map: dataTex(px, S, true), normal: dataTex(n, S, false) };
}

// Wood, near white: the vertex colour is the timber. Grain runs along u; the
// tile is 1.2 m by 1.2 m and holds five boards' worth of different grain.
const WOOD_T = 1.2;
const makeWood = bakedOnce((low) => surface(low ? 256 : 1024, WOOD_T, (u, v, o) => {
  const b = Math.floor(v * 5), w = v * 5 - b, s = b * 0.37 + 0.11;
  const warp = nz(0, u * 1 + s, w * 0.35 + s) - 0.5, cat = Math.abs(w - 0.5 - warp * 0.8);
  const ring = 0.5 + 0.5 * Math.sin((cat * 26 + warp * 9 + nz(1, u + s, w * 0.4) * 3) * (1.1 - cat * 0.6));
  const fibre = nz(3, u * 0.7 + s, v * 11), pore = smooth(0.66, 0.82, nz(3, u * 2 + s, v * 23));
  const l = 0.93 - ring * 0.115 - (fibre - 0.5) * 0.12 - pore * 0.10;
  o[0] = l; o[1] = l * 0.985 - ring * 0.012; o[2] = l * 0.965 - ring * 0.03; o[3] = -pore * 0.00028 - ring * 0.00006; o[4] = 0.52 + ring * 0.08 + pore * 0.2;
}));
// Rolled wall paint: nearly nothing, which is what a painted wall has.
const makePaint = bakedOnce((low) => surface(low ? 128 : 256, 0.5, (u, v, o) => {
  const a = nz(3, u * 2, v * 2), b = nz(2, u * 2 + 0.3, v * 2);
  o[0] = o[1] = o[2] = 0.985 - a * 0.025; o[3] = a * 0.0006 + b * 0.0005; o[4] = 0.86;
}));
// Woven cloth, near white, 8 cm to the tile.
const makeCloth = bakedOnce((low) => surface(low ? 128 : 256, 0.08, (u, v, o) => {
  const n = 32, x = u * n, y = v * n, over = (Math.floor(x) + Math.floor(y)) & 1;
  const p = Math.sin((x % 1) * Math.PI), q = Math.sin((y % 1) * Math.PI), t = over ? p : q, d = nz(3, u, v);
  o[0] = o[1] = o[2] = 0.80 + t * 0.16 - d * 0.08; o[3] = t * 0.00035; o[4] = 0.95;
}));
// Square or oblong tiles: nx × ny to a tile of T metres. `face(u, v, i, j, r)`
// paints one; the joint and the pillowed edge are the same for all.
function tiles({ T, nx, ny, joint = 0.004, edge = 0.006, lift = 0.0011, half = false, grout = [0.62, 0.60, 0.57], rough = 0.3, seed = 5, size = 1024, face }) {
  return bakedOnce((low) => {
    const r = rng(seed), rnd = Array.from({ length: nx * ny }, () => [r(), r(), r(), (r() - 0.5) * 0.0016, (r() - 0.5) * 0.0016]);
    return surface(low ? size / 2 : size, T, (u, v, o) => {
      const j = Math.min(ny - 1, Math.floor(v * ny)), uu = half && (j & 1) ? (u + 0.5 / nx) % 1 : u, i = Math.min(nx - 1, Math.floor(uu * nx));
      const a = uu * nx - i, b = v * ny - j, R = rnd[j * nx + i], w = T / nx, h = T / ny;
      const d = Math.min(a * w, (1 - a) * w, b * h, (1 - b) * h) + (nz(3, u * 3, v * 3) - 0.5) * 0.0006;
      if (d < joint / 2) { const g = 0.92 + nz(3, u * 4, v * 4) * 0.14; o[0] = grout[0] * g; o[1] = grout[1] * g; o[2] = grout[2] * g; o[3] = -0.0016; o[4] = 0.92; return; }
      face(u, v, R, o, a, b);
      const e = smooth(joint / 2, joint / 2 + edge, d);
      o[3] = (o[3] || 0) + lift * (e - 1) + (a - 0.5) * R[3] + (b - 0.5) * R[4]; o[4] = mix(0.8, o[4] || rough, e);
    });
  });
}

// ---------- Shapes ----------
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, "YXZ")), typeof s === "number" ? _s.set(s, s, s) : _s.set(...s));

// A box whose edges are taken off: they catch the light, and that is most of
// what makes a made thing look made. 24 points, 44 triangles.
function box(w, h, d, b = 0.004) {
  const H = [w / 2, h / 2, d / 2], P = [], N = [], I = [], id = {};
  b = Math.min(b, H[0] * 0.9, H[1] * 0.9, H[2] * 0.9);
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) for (const p of [-1, 1]) for (const q of [-1, 1]) {
    const v = [0, 0, 0], n = [0, 0, 0], a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
    v[ax] = s * H[ax]; v[a1] = p * (H[a1] - b); v[a2] = q * (H[a2] - b); n[ax] = s;
    const S = [0, 0, 0]; S[ax] = s; S[a1] = p; S[a2] = q; id[ax + "|" + S.join()] = P.length / 3;
    P.push(...v); N.push(...n);
  }
  const V = (i) => new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  const tri = (a, b2, c) => { const A = V(a), n = V(b2).sub(A).cross(V(c).sub(A)); if (n.dot(A) < 0) I.push(a, c, b2); else I.push(a, b2, c); };
  const g = (ax, S) => id[ax + "|" + S.join()];
  for (let ax = 0; ax < 3; ax++) {
    const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
    for (const s of [-1, 1]) {
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const S = [0, 0, 0]; S[ax] = s; S[a1] = p; S[a2] = q; return g(ax, S); });
      tri(c[0], c[1], c[2]); tri(c[0], c[2], c[3]);
    }
    // the edges that run along `ax`
    for (const p of [-1, 1]) for (const q of [-1, 1]) {
      const S0 = [0, 0, 0], S1 = [0, 0, 0]; S0[ax] = -1; S1[ax] = 1; S0[a1] = S1[a1] = p; S0[a2] = S1[a2] = q;
      const A = g(a1, S0), B = g(a1, S1), C = g(a2, S0), D = g(a2, S1); tri(A, B, C); tri(B, D, C);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const S = [x, y, z]; tri(g(0, S), g(1, S), g(2, S)); }
  const G = new THREE.BufferGeometry();
  G.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  G.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  G.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
  G.setIndex(I);
  return G;
}
const lathe = (pts, seg = 20) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), isLow() ? Math.max(7, Math.round(seg * 0.6)) : seg); return g; };
// A round bar or disc with its rims eased, standing on y = 0.
const cyl = (r, h, seg = 16, b = 0.002, r1 = r) => lathe([[0, 0], [r - b, 0], [r, b], [r1, h - b], [r1 - b, h], [0, h]], seg);
const ball = (r, seg = 14) => new THREE.SphereGeometry(r, isLow() ? Math.max(7, seg >> 1) : seg, isLow() ? Math.max(5, seg >> 2) : Math.max(6, seg * 0.7 | 0));
const rod = (pts, r, seg = 14, rad = 7, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), isLow() ? Math.max(3, seg >> 1) : seg, r, isLow() ? 5 : rad, closed);
// Straight, from a to b.
function bar(a, b, r, rad = 8) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), l = D.length();
  const g = new THREE.CylinderGeometry(r, r, l, isLow() ? 5 : rad, 1);
  g.applyMatrix4(new THREE.Matrix4().compose(A.addScaledVector(D, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()), new THREE.Vector3(1, 1, 1)));
  return g;
}
// A flat face of a room, cut into a grid fine enough to carry its light and
// left open where `holes` ([u0, u1, v0, v1]) are. `put(u, v)` → [x, y, z];
// `lines` are extra grid lines, for the edges of what stands against it.
function sheet({ u0, u1, v0, v1, put, normal, step = 0.28, holes = [], lines = { u: [], v: [] }, uv = (u, v) => [u, v] }) {
  if (isLow()) step *= 1.5;
  const cuts = (a, b, extra) => {
    const c = [a, b, ...extra.filter((x) => x > a + 0.004 && x < b - 0.004)].sort((p, q) => p - q), out = [];
    for (let i = 0; i + 1 < c.length; i++) { if (i && c[i] - c[i - 1] < 0.004) continue; const n = Math.max(1, Math.round((c[i + 1] - c[i]) / step)); for (let k = 0; k < n; k++) out.push(mix(c[i], c[i + 1], k / n)); }
    out.push(b); return out;
  };
  const U = cuts(u0, u1, [...lines.u, ...holes.flatMap((h) => [h[0], h[1]])]), V = cuts(v0, v1, [...lines.v, ...holes.flatMap((h) => [h[2], h[3]])]);
  const P = [], N = [], T = [], I = [], W = U.length;
  for (const v of V) for (const u of U) { P.push(...put(u, v)); N.push(...normal); T.push(...uv(u, v)); }
  const a = new THREE.Vector3(...put(u0, v0)), e1 = new THREE.Vector3(...put(u1, v0)).sub(a), e2 = new THREE.Vector3(...put(u0, v1)).sub(a);
  const flip = e1.cross(e2).dot(new THREE.Vector3(...normal)) < 0;
  for (let j = 0; j + 1 < V.length; j++) for (let i = 0; i + 1 < W; i++) {
    const cu = (U[i] + U[i + 1]) / 2, cv = (V[j] + V[j + 1]) / 2;
    if (holes.some((h) => cu > h[0] && cu < h[1] && cv > h[2] && cv < h[3])) continue;
    const p = j * W + i, q = p + 1, r = p + W, s = r + 1;
    if (flip) I.push(p, r, q, q, r, s); else I.push(p, q, r, q, s, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(T, 2));
  g.setIndex(I);
  return g;
}

// ---------- The room ----------
const _c = new THREE.Color(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n3 = new THREE.Matrix3();
const HAMM = (n) => Array.from({ length: n }, (_, i) => { let f = 0.5, x = 0, k = i + 1; while (k) { x += f * (k & 1); k >>= 1; f /= 2; } return [(i + 0.5) / n, x]; });

class Room {
  // shell: the box of air (or several, joined by doorways). windows: { c, u, v, n, L }: middle, half-width and
  // half-height vectors, the way in, and its light [r, g, b].
  // fill: the light that has been round the room already, from above and below.
  constructor({ name, shell, windows = [], fill = { up: [1, 1, 1], down: [1, 1, 1] }, seed = 1 }) {
    this.group = new THREE.Group(); this.group.name = name;
    this.shell = Array.isArray(shell) ? null : shell; this.shells = [].concat(shell || []); this.fill = fill; this.r = rng(seed); this.low = isLow();
    this.windows = windows.map((w) => ({ c: new THREE.Vector3(...w.c), u: new THREE.Vector3(...w.u), v: new THREE.Vector3(...w.v), n: new THREE.Vector3(...w.n).normalize(), L: w.L, spec: w.spec == null ? 1 : w.spec, bake: w.bake !== false, shell: w.shell || null }));
    this.solids = []; this.occ = []; this.parts = {}; this.proxies = []; this.disposables = [];
    this.uDay = { value: 1 }; this.uNoise = { value: noise().tex.clone() };
  }
  // Something you can't walk through. It throws soft shade too, unless told not to.
  solid(x0, x1, z0, z1, y1, o = {}) {
    const b = { x0, x1, y0: o.y0 ?? FLOOR, y1, z0, z1, ...o };
    this.solids.push(b);
    if (o.shade !== false) this.shade(x0, x1, b.y0, y1, z0, z1);
    return b;
  }
  shade(x0, x1, y0, y1, z0, z1) { this.occ.push(x0, x1, y0, y1, z0, z1); }
  // Light for one point: what it sees of the windows, plus the room's own.
  light(px, py, pz, nx, ny, nz2, out, fine) {
    let O = this.occ;
    px += nx * 0.012; py += ny * 0.012; pz += nz2 * 0.012;
    const S = this.shells.length > 1 ? this.shells.find((b) => px > b.x0 && px < b.x1 && py > b.y0 && py < b.y1 && pz > b.z0 && pz < b.z1) || this.shells[0] : this.shells[0];
    // A door front lies just inside the block that stands for its cupboard:
    // what is about to come out of a block isn't shaded by it.
    for (let i = 0; i < this.occ.length; i += 6) {
      const B = this.occ; if (px <= B[i] || px >= B[i + 1] || py <= B[i + 2] || py >= B[i + 3] || pz <= B[i + 4] || pz >= B[i + 5]) continue;
      const ex = Math.min(nx > 0 ? (B[i + 1] - px) / nx : nx < 0 ? (B[i] - px) / nx : 9, ny > 0 ? (B[i + 3] - py) / ny : ny < 0 ? (B[i + 2] - py) / ny : 9, nz2 > 0 ? (B[i + 5] - pz) / nz2 : nz2 < 0 ? (B[i + 4] - pz) / nz2 : 9);
      if (ex < 0.08) { if (O === this.occ) O = O.slice(); O[i] = O[i + 1] = O[i + 2] = O[i + 3] = O[i + 4] = O[i + 5] = 1e6; }
    }
    const blocked = (dx, dy, dz, far) => {
      let near = far;
      for (let i = 0; i < O.length; i += 6) {
        let t0 = 0, t1 = near;
        const ix = 1 / (dx || 1e-9), ax = (O[i] - px) * ix, bx = (O[i + 1] - px) * ix; if (ax < bx) { if (ax > t0) t0 = ax; if (bx < t1) t1 = bx; } else { if (bx > t0) t0 = bx; if (ax < t1) t1 = ax; }
        if (t0 >= t1) continue;
        const iy = 1 / (dy || 1e-9), ay = (O[i + 2] - py) * iy, by = (O[i + 3] - py) * iy; if (ay < by) { if (ay > t0) t0 = ay; if (by < t1) t1 = by; } else { if (by > t0) t0 = by; if (ay < t1) t1 = ay; }
        if (t0 >= t1) continue;
        const iz = 1 / (dz || 1e-9), az = (O[i + 4] - pz) * iz, bz = (O[i + 5] - pz) * iz; if (az < bz) { if (az > t0) t0 = az; if (bz < t1) t1 = bz; } else { if (bz > t0) t0 = bz; if (az < t1) t1 = az; }
        if (t0 < t1 && t0 < near) near = t0;
      }
      return near;
    };
    // How boxed-in it is: a few rays over the half of the room it faces.
    const nr = this.low ? 6 : fine ? 14 : 10, D = (this._dirs = this._dirs || {})[nr] || (this._dirs[nr] = HAMM(nr));
    _v.set(Math.abs(ny) > 0.9 ? 1 : 0, Math.abs(ny) > 0.9 ? 0 : 1, 0); _w.set(nx, ny, nz2); _v.cross(_w).normalize(); const tx = _v.x, ty = _v.y, tz = _v.z; _w.cross(_v); const wx = _w.x, wy = _w.y, wz = _w.z;
    const REACH = 0.75; let ao = 0, up = 0;
    for (const [a, b] of D) {
      const r = Math.sqrt(a), ph = b * 6.2832, c = Math.cos(ph) * r, s = Math.sin(ph) * r, k = Math.sqrt(1 - a);
      const dx = tx * c + wx * s + nx * k, dy = ty * c + wy * s + ny * k, dz = tz * c + wz * s + nz2 * k;
      let t = blocked(dx, dy, dz, REACH);
      // the walls themselves close a corner in, though they are lit
      if (S) { const e = Math.min(dx > 0 ? (S.x1 - px) / dx : (S.x0 - px) / (dx || -1e-9), dy > 0 ? (S.y1 - py) / dy : (S.y0 - py) / (dy || -1e-9), dz > 0 ? (S.z1 - pz) / dz : (S.z0 - pz) / (dz || -1e-9)); if (e < t && e > 0) t = Math.min(t, REACH * (0.45 + 0.55 * e / REACH)); }
      const f = t / REACH; ao += f; up += dy * f;
    }
    ao /= nr; up = clamp01(up / nr / Math.max(0.05, ao) * 0.5 + 0.5);
    const F = this.fill, g = ao * (0.35 + 0.65 * ao);
    for (let i = 0; i < 3; i++) out[i] = mix(F.down[i], F.up[i], up) * g;
    const m = this.low ? 2 : 3;
    for (const w of this.windows) {
      if (!w.bake || (w.shell && w.shell !== S)) continue;
      const fx = w.c.x - px, fy = w.c.y - py, fz = w.c.z - pz, R = w.u.length() + w.v.length();
      if (fx * nx + fy * ny + fz * nz2 < -R || fx * w.n.x + fy * w.n.y + fz * w.n.z > 0) continue;
      const dA = 4 * w.u.length() * w.v.length() / (m * m);
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
        const a = (i + 0.5) / m * 2 - 1, b = (j + 0.5) / m * 2 - 1;
        let dx = fx + w.u.x * a + w.v.x * b, dy = fy + w.u.y * a + w.v.y * b, dz = fz + w.u.z * a + w.v.z * b;
        const d2 = dx * dx + dy * dy + dz * dz + 0.03, d = Math.sqrt(d2); dx /= d; dy /= d; dz /= d;
        const c1 = dx * nx + dy * ny + dz * nz2, c2 = -(dx * w.n.x + dy * w.n.y + dz * w.n.z);
        if (c1 <= 0 || c2 <= 0 || blocked(dx, dy, dz, d - 0.02) < d - 0.03) continue;
        const e = Math.min(2.6, c1 * c2 * dA / d2);
        out[0] += w.L[0] * e; out[1] += w.L[1] * e; out[2] += w.L[2] * e;
      }
    }
    out[3] = g;
    return out;
  }
  // geo joins everything else made of `kind`. o.wood: grain down its longest
  // side; o.uv: metres of texture to a repeat, laid flat on each face; o.fine:
  // light worked out at every point (big things), not once for the whole.
  add(kind, geo, color, m, o = {}) {
    if (m) geo.applyMatrix4(m);
    if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
    const P = geo.attributes.position, N = geo.attributes.normal, n = P.count;
    geo.computeBoundingBox(); const B = geo.boundingBox, size = [B.max.x - B.min.x, B.max.y - B.min.y, B.max.z - B.min.z];
    if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    const U = geo.attributes.uv;
    if (o.wood || o.uv) {
      const long = o.along != null ? o.along : size.indexOf(Math.max(...size)), T = o.uv || WOOD_T, ou = o.wood ? this.r() : 0, ov = o.wood ? this.r() : 0;
      for (let i = 0; i < n; i++) {
        const p = [P.getX(i), P.getY(i), P.getZ(i)], a = [Math.abs(N.getX(i)), Math.abs(N.getY(i)), Math.abs(N.getZ(i))], ax = a.indexOf(Math.max(...a));
        const t = [0, 1, 2].filter((k) => k !== ax), al = o.wood ? (t.includes(long) ? long : t[0]) : (ax === 1 ? 0 : t[0] === 1 ? t[1] : t[0]), ac = t[0] === al ? t[1] : t[0];
        U.setXY(i, p[al] / T + ou, p[ac] / T + ov);
      }
    }
    const col = new Float32Array(n * 3), own = geo.attributes.color, vary = o.vary || 0, k0 = 1 + (vary ? (this.r() - 0.5) * vary * 2 : 0);
    _c.set(color);
    for (let i = 0; i < n; i++) {
      const s = o.tint ? o.tint(P.getX(i), P.getY(i), P.getZ(i)) * k0 : k0;
      col[i * 3] = _c.r * s * (own ? own.getX(i) : 1); col[i * 3 + 1] = _c.g * s * (own ? own.getY(i) : 1); col[i * 3 + 2] = _c.b * s * (own ? own.getZ(i) : 1);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.userData = { fine: o.fine ?? Math.max(...size) > 0.7, size, glow: o.glow || 0 };
    for (const a in geo.attributes) if (!["position", "normal", "uv", "color"].includes(a)) geo.deleteAttribute(a);
    (this.parts[kind] = this.parts[kind] || []).push(geo);
    return geo;
  }
  // Work the light out for everything, merge it, and hang it in the room.
  // materials: { kind: material or { material, cast, receive } }
  finish(materials) {
    const out = [0, 0, 0, 0], meshes = {};
    for (const kind in this.parts) {
      for (const g of this.parts[kind]) {
        const P = g.attributes.position, N = g.attributes.normal, n = P.count, lit = new Float32Array(n * 4), { fine, size, glow } = g.userData, B = g.boundingBox;
        if (fine) {
          for (let i = 0; i < n; i++) { this.light(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), out, true); lit.set(out, i * 4); }
        } else {
          // Six readings round it, blended by which way each point faces.
          const c = [(B.min.x + B.max.x) / 2, (B.min.y + B.max.y) / 2, (B.min.z + B.max.z) / 2], cube = [];
          for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const p = c.slice(), d = [0, 0, 0]; p[a] += s * size[a] / 2; d[a] = s; cube.push(this.light(p[0], p[1], p[2], d[0], d[1], d[2], [0, 0, 0, 0]).slice()); }
          for (let i = 0; i < n; i++) {
            const v = [N.getX(i), N.getY(i), N.getZ(i)];
            for (let e = 0; e < 4; e++) lit[i * 4 + e] = v[0] * v[0] * cube[v[0] > 0 ? 1 : 0][e] + v[1] * v[1] * cube[v[1] > 0 ? 3 : 2][e] + v[2] * v[2] * cube[v[2] > 0 ? 5 : 4][e];
            // it stands on something: the lowest finger's width goes darker
            const f = size[1] > 0.05 ? 0.72 + 0.28 * smooth(0, 0.05, P.getY(i) - B.min.y) : 1; for (let e = 0; e < 4; e++) lit[i * 4 + e] *= f;
          }
        }
        if (glow) for (let i = 0; i < n * 4; i++) lit[i] += glow;
        g.setAttribute("aLit", new THREE.BufferAttribute(lit, 4)); g.userData = {};
      }
      const spec = materials[kind];
      if (!spec) { this.parts[kind].forEach((g) => g.dispose()); continue; }
      const { material, cast = false, receive = true } = spec.material ? spec : { material: spec };
      const geo = this.parts[kind].length > 1 ? mergeGeometries(this.parts[kind]) : this.parts[kind][0];
      if (this.parts[kind].length > 1) this.parts[kind].forEach((g) => g.dispose());
      const x = new THREE.Mesh(geo, material);
      x.castShadow = cast; x.receiveShadow = receive; x.userData.noCollide = true;
      if (material.transparent) { x.userData.noPick = true; x.renderOrder = 2; }
      this.group.add(x); meshes[kind] = x;
    }
    this.parts = {};
    return meshes;
  }
  // A material lit by the bake. gloss: how much of the windows and the room
  // it mirrors; detail: fine speckle, for when your face is up against it.
  mat(p, { gloss = 0.3, detail = 0, noShade = false, extra = "" } = {}) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.6, metalness: 0 }, p, { envMapIntensity: gloss }));
    const W = this.windows.filter((w) => w.spec > 0), nw = W.length, day = this.uDay, noiseU = this.uNoise;
    const uni = {
      uDay: day, uNoise: noiseU, uPc: { value: W.map((w) => w.c) }, uPn: { value: W.map((w) => w.n) },
      uPu: { value: W.map((w) => w.u.clone().divideScalar(w.u.lengthSq())) }, uPv: { value: W.map((w) => w.v.clone().divideScalar(w.v.lengthSq())) },
      uPs: { value: W.map((w) => new THREE.Vector2(1 / w.u.length(), 1 / w.v.length())) }, uPl: { value: W.map((w) => new THREE.Vector3(...w.L).multiplyScalar(0.11 * w.spec)) },
    };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uni);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aLit; varying vec4 vLit; varying vec3 vWP;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvLit = aLit; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec4 vLit; varying vec3 vWP; uniform float uDay; uniform sampler2D uNoise;
        ${nw ? `uniform vec3 uPc[${nw}], uPn[${nw}], uPu[${nw}], uPv[${nw}], uPl[${nw}]; uniform vec2 uPs[${nw}];
        // The windows, mirrored: blurred by how rough the surface is and how far off they are.
        vec3 windowsIn(vec3 R, float rough) {
          vec3 s = vec3(0.0);
          for (int i = 0; i < ${nw}; i++) {
            float dn = dot(R, uPn[i]); if (dn > -0.02) continue;
            float t = dot(uPc[i] - vWP, uPn[i]) / dn; if (t < 0.0) continue;
            vec3 h = vWP + R * t - uPc[i]; vec2 q = abs(vec2(dot(h, uPu[i]), dot(h, uPv[i])));
            vec2 b = 0.03 + rough * rough * t * 1.5 * uPs[i];
            vec2 e = smoothstep(1.0 + b, max(vec2(0.0), 1.0 - b), q);
            s += uPl[i] * e.x * e.y / ((1.0 + b.x) * (1.0 + b.y));
          }
          return s;
        }` : ""}`)
        .replace("#include <map_fragment>", `#include <map_fragment>
          ${detail ? `{ vec3 aN = abs(normalize(cross(dFdx(vWP), dFdy(vWP)))); vec2 g = aN.y > max(aN.x, aN.z) ? vWP.xz : (aN.x > aN.z ? vWP.zy : vWP.xy);
            diffuseColor.rgb *= 1.0 + ${detail.toFixed(3)} * ((texture2D(uNoise, g * 5.3).a - 0.5) + (texture2D(uNoise, g * 0.37).g - 0.5) * 0.8); }` : ""}
          ${p.map && !p.transparent ? "float mapRough = diffuseColor.a; diffuseColor.a = opacity;" : ""}`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
          ${p.map && !p.transparent ? "roughnessFactor = clamp(roughnessFactor * mapRough * 1.6, 0.05, 1.0);" : ""}`)
        .replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>
          irradiance = vLit.rgb * uDay; iblIrradiance = vec3(0.0);
          { float open = clamp(vLit.a * 1.15, 0.0, 1.0); radiance *= open * open * uDay;
            ${nw ? `vec3 Rw = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
            radiance += windowsIn(Rw, material.roughness) * ${Math.min(1, gloss * 1.6).toFixed(2)} * uDay * mix(1.0, open, 0.7);` : ""} }
          ${extra}`);
    };
    m.customProgramCacheKey = () => ["room", nw, gloss, detail, !!p.map, !!p.transparent, extra.length].join("-");
    return m;
  }
  // Hidden boxes for the walls and for everything solid: the set itself is a
  // handful of merged meshes, and the engine sizes a collider from each one.
  colliders(walls = []) {
    const hidden = new THREE.MeshBasicMaterial(), T = 0.3, S = this.shell, box3 = (b, noCollide) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0), hidden);
      m.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2); m.visible = false; m.userData.noPick = true; m.userData.noCollide = !!noCollide;
      this.group.add(m); return m;
    };
    // (Low things are given knee height, or you could step through them.)
    const things = this.solids.map((b) => box3({ ...b, y1: Math.max(b.y1, b.near ? FLOOR + 0.32 : b.tall === false ? b.y1 : 0) }));
    const shell = S ? [{ ...S, x0: S.x0 - T, x1: S.x0 }, { ...S, x0: S.x1, x1: S.x1 + T }, { ...S, z0: S.z0 - T, z1: S.z0 }, { ...S, y0: S.y1, y1: S.y1 + T }].map((b) => box3(b, true)) : [];
    return [...things.filter((_, i) => this.solids[i].wall), ...shell, ...walls];
  }
  dispose() {
    const { group } = this;
    if (group.parent) group.parent.remove(group);
    group.traverse((o) => {
      if (o.isLight) { if (o.map) o.map.dispose(); if (o.dispose) o.dispose(); }
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) { for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); }
    });
    this.uNoise.value.dispose();
  }
}

// A round soft dot: contact shade, glows, dust.
const makeSoft = bakedOnce(() => {
  const c = canvas(64), x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [k, a] of [[0, 1], [0.35, 0.72], [0.7, 0.2], [1, 0]]) g.addColorStop(k, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return tex(c, { repeat: false });
});
// Panes of light on the floor: what a window lets through of the sun, its bars
// softened by how far they fell. A spot light is round, so the window sits
// inside its circle, w × h of the way across. `leaf`: a plant on the sill.
function paneMask({ cols = 2, rows = 2, w = 0.8, h = 0.58, bar: e = 0.035, soft = 0.014, leaf = 0 } = {}) {
  const S = 256, c = canvas(S), x = c.getContext("2d"), im = x.createImageData(S, S);
  for (let j = 0, k = 0; j < S; j++) for (let i = 0; i < S; i++, k += 4) {
    const u = ((i + 0.5) / S - 0.5) / w + 0.5, v = ((j + 0.5) / S - 0.5) / h + 0.5;
    let l = 0;
    if (u > 0 && u < 1 && v > 0 && v < 1) {
      const line = (t, n) => { let d = 1; for (let q = 0; q <= n; q++) d = Math.min(d, Math.abs(t - q / n)); return smooth(e / 2, e / 2 + soft, d); };
      l = line(u, cols) * line(v, rows);
      if (leaf) l *= 1 - leaf * smooth(0.50, 0.62, nz(1, u * 0.5 + 0.2, v * 0.5)) * smooth(0.38, 0.55, nz(2, u * 0.7, v * 0.7));
    }
    im.data[k] = im.data[k + 1] = im.data[k + 2] = l * 255; im.data[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  return tex(c, { repeat: false });
}

// ---------- What is outside ----------
// A garden by day, a little out of focus: sky, trees, a hedge, a border and a
// lawn. `horizon`: how far down the picture the ground begins.
function gardenView({ w = 1024, h = 512, horizon = 0.56, seed = 3, grey = 0, lawn = true } = {}) {
  const c = canvas(w, h), x = c.getContext("2d"), r = rng(seed), H = h * horizon;
  const col = (hue, sat, l, a = 1) => `hsla(${hue}, ${sat * (1 - grey * 0.5)}%, ${mix(l, 62, grey * 0.22)}%, ${a})`;
  let g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, grey > 0.5 ? "#c9d3da" : "#8fbfea"); g.addColorStop(1, grey > 0.5 ? "#e6eaea" : "#e2eff6"); x.fillStyle = g; x.fillRect(0, 0, w, H + 4);
  for (let i = 0; i < 26; i++) { const cx = r() * w, cy = H * (0.1 + r() * 0.6), s = h * (0.05 + r() * 0.12), q = x.createRadialGradient(cx, cy, 0, cx, cy, s); q.addColorStop(0, `rgba(255,255,255,${0.35 - grey * 0.15})`); q.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = q; x.save(); x.translate(cx, cy); x.scale(2.2, 0.7); x.translate(-cx, -cy); x.fillRect(cx - s, cy - s, s * 2, s * 2); x.restore(); }
  g = x.createLinearGradient(0, H - 4, 0, h);
  g.addColorStop(0, col(84, 40, 48)); g.addColorStop(1, col(90, 44, 36)); x.fillStyle = g; x.fillRect(0, H, w, h - H);
  // Foliage: many small leaves of light over a dark mass.
  const mass = (cx, cy, rx, ry, hue, l, n) => {
    x.fillStyle = col(hue, 34, l * 0.55); x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.fill();
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, q = Math.sqrt(r()) * 1.06, px = cx + Math.cos(a) * rx * q, py = cy + Math.sin(a) * ry * q, up = clamp01(0.5 - (py - cy) / ry * 0.5 + (px - cx) / rx * 0.18), s = (0.0035 + r() * 0.0075) * h;
      x.fillStyle = col(hue + (r() - 0.5) * 22, 38 + r() * 12, l * (0.55 + up * 0.75 + (r() - 0.5) * 0.24), 0.55); x.beginPath(); x.ellipse(px, py, s, s * 0.7, r() * 3, 0, 7); x.fill();
    }
  };
  for (let i = 0; i < 11; i++) mass(w * (i + r()) / 11, H - h * 0.09, w * (0.05 + r() * 0.05), h * (0.10 + r() * 0.13), 118 + r() * 18, 56, 520);
  for (let i = 0; i < 4; i++) { const cx = w * (i + 0.2 + r() * 0.6) / 4; x.fillStyle = col(28, 22, 30); x.fillRect(cx - h * 0.012, H - h * 0.22, h * 0.024, h * 0.24); for (let k = 0; k < 5; k++) mass(cx + (r() - 0.5) * w * 0.07, H - h * (0.24 + r() * 0.14), w * 0.042, h * 0.095, 88 + r() * 14, 47, 420); }
  for (let i = 0; i < 14; i++) mass(w * i / 13, H - h * 0.015, w * 0.055, h * (0.06 + r() * 0.025), 100, 41, 420);
  for (let i = 0; i < 1500; i++) { const px = r() * w, py = H + h * (0.015 + r() * 0.055); x.fillStyle = r() < 0.62 ? col(100 + r() * 20, 40, 34 + r() * 18, 0.8) : col([340, 48, 280, 12][Math.floor(r() * 4)], 58, 66 + r() * 14, 0.9); x.beginPath(); x.arc(px, py, h * (0.002 + r() * 0.0042), 0, 7); x.fill(); }
  if (lawn) for (let i = 0; i < 2600; i++) { const k = r(), py = H + h * 0.07 + (h - H) * k * k; x.fillStyle = col(82 + r() * 18, 44, 36 + r() * 20, 0.32); x.fillRect(r() * w, py, (2 + r() * 9) * (0.4 + k), 1 + k * 2); }
  // Seen through a window, with your eyes on something nearer.
  const s = canvas(w / 3, h / 3), y = s.getContext("2d"); y.imageSmoothingQuality = "high"; y.drawImage(c, 0, 0, s.width, s.height);
  x.imageSmoothingEnabled = true; x.globalAlpha = 0.62; x.drawImage(s, 0, 0, w, h); x.globalAlpha = 1;
  return tex(c, { repeat: false });
}

export { FLOOR, clamp01, mix, smooth, isLow, nz, noise, rng, bakedOnce, canvas, tex, dataTex, surface, WOOD_T, makeWood, makePaint, makeCloth, tiles, at, box, lathe, cyl, ball, rod, bar, sheet, Room, makeSoft, paneMask, gardenView };
