// The Late Clinic's place and its things: worn surfaces, the treatment room,
// the trolley, and the small sharp objects themselves, all at true size.
// realms/needles.js decides what happens there.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { IS_LOW_POWER, sceneQuality, texAniso } from "./renderer.js";
import { rng } from "./textures.js";
import { buildAvatarFigure } from "./avatar.js";

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;

// ---------- Surfaces ----------
// Baked once per tier as height fields with their own colour and polish; every
// mount gets clones (the engine disposes a scene's textures when it leaves).
function field(S, cx, cy, r) {             // smooth value noise, 0..1, wraps
  const L = new Float32Array(cx * cy), row = new Float32Array(cy * S), out = new Float32Array(S * S);
  for (let i = 0; i < L.length; i++) L[i] = r();
  const xi = new Int32Array(S), xk = new Float32Array(S);
  for (let x = 0; x < S; x++) { const u = x / S * cx, i = Math.floor(u), f = u - i; xi[x] = i; xk[x] = f * f * (3 - 2 * f); }
  for (let j = 0; j < cy; j++) for (let x = 0, o = j * cx, q = j * S; x < S; x++) { const a = L[o + xi[x]], b = L[o + (xi[x] + 1) % cx]; row[q + x] = a + (b - a) * xk[x]; }
  for (let y = 0; y < S; y++) {
    const v = y / S * cy, j = Math.floor(v), f = v - j, k = f * f * (3 - 2 * f), a = j * S, b = ((j + 1) % cy) * S, o = y * S;
    for (let x = 0; x < S; x++) out[o + x] = row[a + x] + (row[b + x] - row[a + x]) * k;
  }
  return out;
}
function fbm(S, cx, cy, oct, r) {
  let out = null, amp = 1, sum = 0;
  for (let n = 0; n < oct; n++, cx = Math.min(S, cx * 2), cy = Math.min(S, cy * 2), amp *= 0.5) {
    const f = field(S, cx, cy, r); sum += amp;
    if (!out) out = f; else for (let i = 0; i < out.length; i++) out[i] += f[i] * amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
// What is drawn rather than grown: greys on black, wrapped, read back as numbers.
function ink(S, seed, draw) {
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#000"; g.fillRect(0, 0, S, S); g.strokeStyle = g.fillStyle = "#fff"; g.lineCap = "round";
  for (const [ox, oy] of [[0, 0], [-S, 0], [0, -S], [-S, -S]]) { g.setTransform(1, 0, 0, 1, ox, oy); draw(g, rng(seed), S / 512, S); }
  const px = g.getImageData(0, 0, S, S).data, out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0, a = (S - 1 - y) * S; x < S; x++) out[y * S + x] = px[(a + x) * 4] / 255;
  return out;
}
const scratches = (n, len, w, al) => (g, q, k, S) => { for (let i = 0; i < n; i++) { const x = q() * S, y = q() * S, a = q() * 6.3, l = (6 + q() * q() * len) * k; g.globalAlpha = al * (0.2 + q() * 0.8); g.lineWidth = (0.5 + q() * w) * k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (q() - 0.5) * 8 * k, y + Math.sin(a) * l * 0.5 + (q() - 0.5) * 8 * k, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } };
const chips = (n, big) => (g, q, k, S) => { for (let i = 0; i < n; i++) { const x = q() * S, y = q() * S, s = (0.7 + q() * q() * q() * big) * k; g.globalAlpha = 0.6 + q() * 0.4; g.beginPath(); for (let j = 0; j < 7; j++) g.lineTo(x + Math.cos(j * 0.9) * s * (0.45 + q()), y + Math.sin(j * 0.9) * s * (0.45 + q())); g.fill(); } };
const _surf = new Map();
function dataTex(px, S, srgb) {
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
function surface(name, size, tile, bump, bake) {
  const S = sceneQuality() === "low" ? size / 2 : size, key = name + S;
  let T = _surf.get(key);
  if (!T) {
    const n = S * S, a = new Uint8Array(n * 4), q = new Uint8Array(n * 4), N = new Uint8Array(n * 4), h = new Float32Array(n);
    const o = { r: 1, g: 1, b: 1, h: 0, q: 1, m: 0 }, px = bake(S, rng(name.length * 7919 + name.charCodeAt(0) * 31 + size));
    for (let i = 0, k = 0; i < n; i++, k += 4) {
      px(i, o, i % S, (i / S) | 0);
      a[k] = clamp01(o.r) * 255; a[k + 1] = clamp01(o.g) * 255; a[k + 2] = clamp01(o.b) * 255; a[k + 3] = 255;
      q[k + 1] = clamp01(o.q) * 255; q[k + 2] = clamp01(o.m) * 255; q[k + 3] = 255; h[i] = o.h;
    }
    const B = bump * S / 512;
    for (let y = 0, k = 0; y < S; y++) {
      const up = ((y + 1) % S) * S, dn = ((y + S - 1) % S) * S, c = y * S;
      for (let x = 0; x < S; x++, k += 4) {
        const nx = (h[c + (x + S - 1) % S] - h[c + (x + 1) % S]) * B, ny = (h[dn + x] - h[up + x]) * B, l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
        N[k] = nx * l + 127.5; N[k + 1] = ny * l + 127.5; N[k + 2] = l + 127.5; N[k + 3] = 255;
      }
    }
    T = { map: dataTex(a, S, true), normalMap: dataTex(N, S), roughnessMap: dataTex(q, S) };
    _surf.set(key, T);
  }
  const out = {};
  for (const k in T) { out[k] = T[k].clone(); out[k].anisotropy = texAniso(); out[k].repeat.set(1 / tile, 1 / tile); }
  return out;
}
const SURF = {
  // Distemper over old paint: roller marks, damp maps, flakes gone to filler.
  paint: () => surface("paint", 512, 1.9, 1.0, (S, r) => {
    const A = fbm(S, 3, 3, 3, r), B = fbm(S, 15, 15, 3, r), C = fbm(S, S >> 2, S >> 2, 2, r), chip = ink(S, 5, chips(26, 9)), hair = ink(S, 6, scratches(16, 90, 0.4, 0.5));
    return (i, o) => {
      const st = smooth(0.54, 0.80, A[i]), l = 0.90 + (B[i] - 0.5) * 0.11 + (C[i] - 0.5) * 0.05 - st * 0.13 - chip[i] * 0.20 - hair[i] * 0.10;
      o.r = l; o.g = l * (0.99 - st * 0.02); o.b = l * (0.965 - st * 0.08);
      o.h = C[i] * 0.40 + B[i] * 0.55 - chip[i] * 0.9; o.q = 0.70 + (A[i] - 0.5) * 0.2 + (B[i] - 0.5) * 0.25 + chip[i] * 0.2;
    };
  }),
  // Glazed 15 cm wall tile, stacked: grout gone black, glaze crazed, corners
  // knocked off, and here and there one that never matched.
  tile: () => surface("tile", 1024, 1.2, 1.9, (S, r) => {
    const N = 8, P = S / N, A = fbm(S, 4, 4, 3, r), B = fbm(S, 20, 20, 3, r), C = fbm(S, S >> 2, S >> 2, 1, r);
    const T = Array.from({ length: N * N }, () => [r(), r(), r(), r()]);
    const craze = ink(S, 31, (g, q, k) => { g.lineWidth = 0.55 * k; for (let i = 0; i < 210; i++) { let x = q() * S, y = q() * S, a = q() * 6.3; g.globalAlpha = 0.15 + q() * 0.5; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { a += (q() - 0.5) * 1.5; x += Math.cos(a) * 9 * k; y += Math.sin(a) * 9 * k; g.lineTo(x, y); } g.stroke(); } });
    const knock = ink(S, 33, (g, q, k) => { for (let i = 0; i < 22; i++) { const x = Math.round(q() * N) * P + (q() - 0.5) * 9 * k, y = Math.round(q() * N) * P + (q() - 0.5) * 9 * k, s = (3 + q() * q() * 11) * k; g.beginPath(); for (let j = 0; j < 8; j++) g.lineTo(x + Math.cos(j * 0.8) * s * (0.5 + q() * 0.7), y + Math.sin(j * 0.8) * s * (0.5 + q() * 0.7)); g.fill(); } });
    return (i, o, x, y) => {
      const t = T[((y / P) | 0) * N + ((x / P) | 0)], u = (x % P) / P, v = (y % P) / P, e = Math.min(u, 1 - u, v, 1 - v) + (C[i] - 0.5) * 0.003;
      const j = 1 - smooth(0.008, 0.019, e), rim = smooth(0.016, 0.075, e), k = knock[i] * (1 - j), odd = t[3] > 0.95 ? 1 : 0;
      const dirt = smooth(0.45, 0.8, A[i]) * 0.12 + (1 - rim) * 0.12, l = (0.82 + (t[0] - 0.5) * 0.11 + (B[i] - 0.5) * 0.05 - dirt - craze[i] * 0.16) * (1 - j * 0.66) - odd * 0.10;
      o.r = l * (0.985 + odd * 0.05); o.g = l * (1 + (t[1] - 0.5) * 0.02); o.b = l * (0.965 - dirt * 0.5 + (t[2] - 0.5) * 0.04);
      if (k > 0.2) { const c = 0.56 + B[i] * 0.2; o.r = c; o.g = c * 0.86; o.b = c * 0.70; }
      o.h = rim * 0.95 - j * 1.0 + (t[1] - 0.5) * (u - 0.5) * 2.2 + (t[2] - 0.5) * (v - 0.5) * 2.2 + A[i] * 0.5 - k * 0.9 - craze[i] * 0.06;
      o.q = j > 0.4 || k > 0.2 ? 0.95 : 0.20 + dirt * 1.3 + (B[i] - 0.5) * 0.16 + craze[i] * 0.1;
    };
  }),
  // Terrazzo slabs: stone chips in grey cement, the polish walked off the middle.
  terra: () => surface("terra", 1024, 1.2, 0.55, (S, r) => {
    const A = fbm(S, 3, 3, 3, r), B = fbm(S, 12, 12, 3, r), C = fbm(S, S >> 1, S >> 1, 1, r), P = S / 3;
    const T = Array.from({ length: 9 }, () => r());
    const st = ink(S, 41, (g, q, k) => { g.fillStyle = "rgb(118,118,118)"; g.fillRect(0, 0, S, S); for (let i = 0; i < 5200; i++) { const x = q() * S, y = q() * S, s = (0.7 + q() * q() * 4.6) * k, c = q() < 0.55 ? 150 + q() * 90 : 26 + q() * 70; g.fillStyle = `rgb(${c | 0},${c | 0},${c | 0})`; g.globalAlpha = 0.9; g.beginPath(); for (let j = 0; j < 6; j++) g.lineTo(x + Math.cos(j * 1.05) * s * (0.5 + q() * 0.8), y + Math.sin(j * 1.05) * s * (0.5 + q() * 0.8)); g.fill(); } g.globalAlpha = 1; g.fillStyle = "#fff"; });
    const heel = ink(S, 43, scratches(34, 60, 2.6, 0.5));
    return (i, o, x, y) => {
      const e = Math.min(x % P, P - x % P, y % P, P - y % P) / P, j = 1 - smooth(0.0022, 0.0062, e), w = smooth(0.46, 0.74, A[i]);
      const l = (0.40 + st[i] * 0.44 + (T[((y / P) | 0) * 3 + ((x / P) | 0)] - 0.5) * 0.06 + (B[i] - 0.5) * 0.10 - w * 0.09 - heel[i] * 0.22 + (C[i] - 0.5) * 0.04) * (1 - j * 0.62), warm = st[i] > 0.62 ? 0.05 : 0;
      o.r = l * (1.0 + warm); o.g = l * (0.985 + warm * 0.3); o.b = l * (0.95 - warm);
      o.h = -j * 1.4 + (st[i] - 0.4) * 0.10 + C[i] * 0.05 + B[i] * 0.10; o.q = 0.34 + w * 0.34 + heel[i] * 0.2 + j * 0.4 + (B[i] - 0.5) * 0.16;
    };
  }),
  // Stainless that has been wiped ten thousand times: fine arcs, water marks.
  steel: () => surface("steel", 512, 0.42, 0.55, (S, r) => {
    const A = fbm(S, 4, 4, 3, r), F = field(S, 4, S, r), scr = ink(S, 23, scratches(170, 210, 0.5, 0.55)), arc = ink(S, 24, (g, q, k) => { g.lineWidth = 0.6 * k; for (let i = 0; i < 420; i++) { g.globalAlpha = 0.05 + q() * 0.16; const a = q() * 6.3; g.beginPath(); g.arc(q() * S, q() * S, (20 + q() * 90) * k, a, a + 0.5 + q()); g.stroke(); } });
    const tide = ink(S, 25, (g, q, k) => { for (let i = 0; i < 15; i++) { g.globalAlpha = 0.2 + q() * 0.4; g.lineWidth = (0.8 + q()) * k; g.beginPath(); g.ellipse(q() * S, q() * S, (3 + q() * 13) * k, (3 + q() * 11) * k, q() * 3, 0, 6.3); g.stroke(); } });
    return (i, o) => {
      const s = smooth(0.42, 0.75, A[i]), l = 0.66 + (F[i] - 0.5) * 0.022 - s * 0.09 + scr[i] * 0.10 + arc[i] * 0.10 + tide[i] * 0.07;
      o.r = l; o.g = l * 0.995; o.b = l * 0.98; o.h = (F[i] - 0.5) * 0.035 - scr[i] * 0.34 - arc[i] * 0.12; o.q = 0.30 + s * 0.22 + arc[i] * 0.2 + tide[i] * 0.10 + (F[i] - 0.5) * 0.05; o.m = 0.9;
    };
  }),
  // Stove enamel on sheet steel: chipped to rust, yellowed, wiped in arcs.
  enamel: () => surface("enamel", 512, 0.9, 0.9, (S, r) => {
    const A = fbm(S, 3, 3, 3, r), B = fbm(S, 24, 24, 3, r), chip = ink(S, 51, chips(40, 9)), scr = ink(S, 52, scratches(44, 110, 0.6, 0.5));
    return (i, o) => {
      const c = smooth(0.35, 0.6, chip[i] - (1 - B[i]) * 0.25), st = smooth(0.5, 0.8, A[i]), l = 0.86 + (B[i] - 0.5) * 0.05 - st * 0.10 - scr[i] * 0.16;
      o.r = lerp(l, 0.34 + B[i] * 0.2, c); o.g = lerp(l * (0.99 - st * 0.02), 0.20 + B[i] * 0.12, c); o.b = lerp(l * (0.95 - st * 0.07), 0.13 + B[i] * 0.06, c);
      o.h = -c * 0.9 + B[i] * 0.16 - scr[i] * 0.2; o.q = lerp(0.34 + st * 0.2 + scr[i] * 0.2, 0.95, c);
    };
  }),
  // Upholstery vinyl: leather grain, split where bodies have folded it.
  vinyl: () => surface("vinyl", 1024, 0.42, 1.6, (S, r) => {
    const A = fbm(S, 3, 3, 3, r), G = fbm(S, 150, 150, 2, r), split = ink(S, 61, (g, q, k) => { for (let i = 0; i < 13; i++) { let x = q() * S, y = q() * S, a = (q() - 0.5) * 0.9 + (q() < 0.3 ? 1.57 : 0); g.globalAlpha = 0.35 + q() * 0.65; g.lineWidth = (0.5 + q() * 0.9) * k; g.beginPath(); g.moveTo(x, y); for (let j = 0, n = 3 + q() * 5; j < n; j++) { a += (q() - 0.5) * 0.9; x += Math.cos(a) * 9 * k; y += Math.sin(a) * 9 * k; g.lineTo(x, y); } g.stroke(); } });
    return (i, o) => {
      const v = Math.abs(G[i] - 0.5) * 2, w = smooth(0.48, 0.76, A[i]), l = 0.72 + (A[i] - 0.5) * 0.18 + w * 0.12 - (1 - smooth(0, 0.18, v)) * 0.12;
      o.r = lerp(l, 0.90, split[i] * 0.55); o.g = lerp(l, 0.80, split[i] * 0.55); o.b = lerp(l, 0.66, split[i] * 0.55);
      o.h = smooth(0, 0.3, v) * 0.34 - split[i] * 0.7; o.q = 0.52 - w * 0.16 + split[i] * 0.4 + (1 - v) * 0.10;
    };
  }),
  // Cotton drape and scrub cloth.
  cloth: () => surface("cloth", 256, 0.10, 1.7, (S, r) => {
    const A = fbm(S, 4, 4, 3, r), C = fbm(S, S >> 1, S >> 1, 1, r), P = Math.PI * 2 * 32 / S;
    return (i, o, x, y) => { const w = Math.sin(x * P) * Math.sin(y * P), l = 0.80 + w * 0.08 + (C[i] - 0.5) * 0.18 + (A[i] - 0.5) * 0.12; o.r = o.g = o.b = l; o.h = w * 0.55 + C[i] * 0.4; o.q = 0.96; };
  }),
  // Moulded plastic.
  grain: () => surface("grain", 256, 0.075, 2.2, (S, r) => {
    const B = fbm(S, 34, 34, 2, r), A = fbm(S, 3, 3, 2, r);
    return (i, o) => { const v = Math.abs(B[i] - 0.5) * 2; o.r = o.g = o.b = 0.94 + (A[i] - 0.5) * 0.12; o.h = smooth(0, 0.35, v) * 0.5; o.q = 0.80 + (A[i] - 0.5) * 0.2 - v * 0.12; };
  }),
  // Crêpe paper off the roll.
  crepe: () => surface("crepe", 256, 0.16, 2.6, (S, r) => {
    const F = fbm(S, 5, 46, 3, r), A = fbm(S, 4, 4, 2, r);
    return (i, o) => { const l = 0.86 + (F[i] - 0.5) * 0.16 + (A[i] - 0.5) * 0.08; o.r = l; o.g = l * 0.99; o.b = l * 0.965; o.h = F[i] * 1.3; o.q = 0.97; };
  }),
};

// ---------- Dirt and print ----------
const GRIME = { edge: 0, corner: 1, blob: 2, drips: 3, ring: 4, scuffs: 5, smear: 6, prints: 7, scratch: 8, specks: 9, bloom: 10, ghost: 11, haze: 12, rust: 13, crack: 14, tide: 15 };
const _sheets = new Map();
function painted(name, w, h, paint, extra = "") {
  const q = sceneQuality(), key = name + q + extra;
  if (!_sheets.has(key)) {
    const k = q === "low" ? 0.5 : 1, c = document.createElement("canvas"); c.width = w * k; c.height = h * k;
    paint(c.getContext("2d"), w * k, h * k);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; _sheets.set(key, t);
  }
  const t = _sheets.get(key).clone(); t.anisotropy = texAniso();
  return t;
}
const grimeSheet = () => painted("cgrime", 1024, 1024, (g, S) => {
  const Q = S / 4, k = S / 1024, r = rng(9127);
  const cell = (name, draw) => { const n = GRIME[name]; g.save(); g.translate((n % 4) * Q, ((n / 4) | 0) * Q); g.beginPath(); g.rect(1, 1, Q - 2, Q - 2); g.clip(); draw(Q); g.restore(); };
  const spot = (x, y, R, a) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.5, `rgba(255,255,255,${a * 0.42})`); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); };
  const eat = (n, a, s) => { g.globalCompositeOperation = "destination-out"; for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${r() * a})`; const q = (0.5 + r() * s) * k; g.fillRect(r() * Q, r() * Q, q, q); } g.globalCompositeOperation = "source-over"; };
  const line = (x, y, a, l, w, al, bend = 0.2) => { g.strokeStyle = `rgba(255,255,255,${al})`; g.lineWidth = w * k; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y); const c = Math.cos(a), s = Math.sin(a), b = (r() - 0.5) * l * bend; g.quadraticCurveTo(x + c * l / 2 - s * b, y + s * l / 2 + c * b, x + c * l, y + s * l); g.stroke(); };
  const ramp = (m, st) => { st.forEach(([u, a]) => m.addColorStop(u, `rgba(255,255,255,${a})`)); g.fillStyle = m; };
  cell("edge", (q) => { ramp(g.createLinearGradient(0, 0, 0, q), [[0, 1], [0.12, 0.62], [0.3, 0.30], [0.6, 0.09], [1, 0]]); g.fillRect(0, 0, q, q); eat(900, 0.10, 2); });
  cell("corner", (q) => { ramp(g.createRadialGradient(0, 0, 0, 0, 0, q), [[0, 1], [0.18, 0.55], [0.5, 0.18], [1, 0]]); g.fillRect(0, 0, q, q); });
  cell("blob", (q) => { ramp(g.createRadialGradient(q / 2, q / 2, 0, q / 2, q / 2, q / 2), [[0, 1], [0.45, 0.62], [0.75, 0.18], [1, 0]]); g.fillRect(0, 0, q, q); });
  cell("drips", (q) => { for (let i = 0; i < 15; i++) { const x = q * (0.08 + r() * 0.84), w = (2 + r() * 9) * k, l = q * (0.25 + r() * 0.7); ramp(g.createLinearGradient(0, 0, 0, l), [[0, 0.25 + r() * 0.5], [1, 0]]); g.fillRect(x, 0, w, l); } spot(q / 2, 0, q * 0.45, 0.5); eat(500, 0.25, 2); });
  cell("ring", (q) => { for (const [cx, cy, R] of [[0.46, 0.5, 0.36], [0.62, 0.42, 0.24]]) { for (let n = 0; n < 90; n++) { const a = n / 90 * 6.283, w = R * (1 + 0.10 * Math.sin(a * 3 + cx * 9) + 0.05 * Math.sin(a * 7)); spot((cx + Math.cos(a) * w) * q, (cy + Math.sin(a) * w) * q, (6 + r() * 5) * k, 0.20); } spot(cx * q, cy * q, R * q, 0.22); } eat(400, 0.12, 2); });
  cell("scuffs", (q) => { for (let i = 0; i < 26; i++) line(q * (0.1 + r() * 0.75), q * (0.12 + r() * 0.76), (r() - 0.5) * 0.7, q * (0.05 + r() * 0.20), 1 + r() * 4, 0.12 + r() * 0.6, 0.3); eat(700, 0.5, 2); });
  cell("smear", (q) => { for (let n = 0; n < 4; n++) { const x = q * (0.15 + r() * 0.3), y = q * (0.2 + n * 0.17), a = -0.35 + r() * 0.5; for (let i = 0; i < 16; i++) line(x + r() * 6 * k, y + i * 2.2 * k, a, q * (0.35 + r() * 0.25), 1.5 + r() * 2.5, 0.05 + r() * 0.16, 0.25); } eat(600, 0.3, 2); });
  cell("prints", (q) => { for (let i = 0; i < 9; i++) { const x = q * (0.18 + r() * 0.64), y = q * (0.16 + r() * 0.66), al = 0.22 + r() * 0.5; g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 1.5); for (let f = 0; f < 4; f++) { const s = (4.6 + r() * 1.4) * k; g.save(); g.translate((f - 1.5) * 14 * k, [5, 0, 1, 7][f] * k); g.scale(1, 1.4); spot(0, 0, s * 1.25, al * 0.6); g.restore(); } g.restore(); } eat(500, 0.5, 2); });
  cell("scratch", (q) => { for (let i = 0; i < 22; i++) line(q * r(), q * r(), 0.8 + (r() - 0.5) * 1.1, q * (0.1 + r() * 0.5), 0.6 + r() * 0.8, 0.2 + r() * 0.7, 0.15); });
  cell("specks", (q) => { for (let i = 0; i < 420; i++) { const a = r() * 6.3, R = Math.pow(r(), 0.7) * q * 0.48; g.fillStyle = `rgba(255,255,255,${r() * 0.8})`; const s = (0.6 + r() * r() * 5) * k; g.fillRect(q / 2 + Math.cos(a) * R, q / 2 + Math.sin(a) * R, s, s * (0.5 + r())); } });
  cell("bloom", (q) => { for (let i = 0; i < 46; i++) { const a = r() * 6.3, R = r() * q * 0.3; spot(q / 2 + Math.cos(a) * R, q / 2 + Math.sin(a) * R, q * (0.04 + r() * 0.13), 0.12 + r() * 0.16); } eat(1500, 0.4, 3); });
  cell("ghost", (q) => { g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(q * 0.12, q * 0.12, q * 0.76, q * 0.76); g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 3 * k; g.strokeRect(q * 0.12, q * 0.12, q * 0.76, q * 0.76); eat(1600, 0.35, 3); });
  cell("haze", (q) => { g.fillStyle = "rgba(255,255,255,.16)"; g.fillRect(0, 0, q, q); for (let i = 0; i < 60; i++) spot(r() * q, r() * q, q * (0.06 + r() * 0.2), 0.10); for (let i = 0; i < 34; i++) line(q * r(), q * r(), 1.3 + r() * 0.6, q * (0.2 + r() * 0.5), 3 + r() * 8, 0.04 + r() * 0.05, 0.3); });
  cell("rust", (q) => { for (let i = 0; i < 7; i++) { const x = q * (0.2 + r() * 0.6), l = q * (0.3 + r() * 0.6); ramp(g.createLinearGradient(0, 0, 0, l), [[0, 0.8], [0.3, 0.4], [1, 0]]); g.fillRect(x, 0, (3 + r() * 12) * k, l); spot(x, q * 0.03, q * 0.10, 0.6); } eat(900, 0.5, 3); });
  cell("crack", (q) => { const br = (x, y, a, l, w) => { for (let i = 0; i < 9 && w > 0.4; i++) { const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; line(x, y, a, l, w, 0.9, 0.05); x = nx; y = ny; a += (r() - 0.5) * 0.9; w *= 0.88; if (r() < 0.3) br(x, y, a + (r() - 0.5) * 2, l * 0.7, w * 0.6); } }; br(q * 0.1, q * 0.06, 1.0, q * 0.12, 1.7); });
  cell("tide", (q) => { for (let i = 0; i < 70; i++) spot(r() * q, r() * r() * q * 0.3, q * (0.05 + r() * 0.12), 0.30); eat(900, 0.4, 3); });
});

// Everything printed, on one sheet. No words: pictures, rules and numerals.
const ART = {   // u0, v0 (from the top), u1, v1
  veins: [0, 0, 0.375, 0.5], chart: [0.375, 0, 0.625, 0.375], clock: [0.625, 0, 0.875, 0.25], label: [0.875, 0, 1, 0.125], sharps: [0.875, 0.125, 1, 0.25],
  wash: [0.625, 0.25, 1, 0.5], exit: [0.375, 0.375, 0.625, 0.5], page: [0, 0.5, 0.1875, 0.765], page2: [0.1875, 0.5, 0.375, 0.765], cal: [0.375, 0.5, 0.5625, 0.75],
  gloves: [0.5625, 0.5, 0.8125, 0.625], carton: [0.8125, 0.5, 1, 0.625], pouch: [0.5625, 0.625, 1, 0.765], bottle: [0, 0.765, 0.125, 1], grad: [0.125, 0.765, 0.1875, 1], notice: [0.1875, 0.765, 0.5625, 1], swab: [0.5625, 0.765, 0.6875, 0.89], door: [0.6875, 0.765, 1, 0.89],
};
function clinicArt() {
  return painted("cart", 2048, 2048, (g, S) => {
    const r = rng(77), R = (a, b) => a + r() * (b - a), K = S / 2048;
    const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const disc = (c, x, y, q) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, q, 0, 6.29); g.fill(); };
    const line = (c, lw, pts, close) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = g.lineJoin = "round"; g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); if (close) g.closePath(); g.stroke(); };
    const text = (s, x, y, px, c, al = "center") => { g.fillStyle = c; g.font = `700 ${px}px Helvetica, Arial, sans-serif`; g.textAlign = al; g.textBaseline = "middle"; g.fillText(s, x, y); };
    const lines = (x, y, w, n, gap, c, th = 0.26) => { for (let i = 0; i < n; i++) fill(c, x, y + i * gap, w * (i % 5 === 4 ? R(0.3, 0.6) : R(0.84, 1)), Math.max(1, gap * th)); };
    const age = (w, h, a = 0.10) => { for (let i = 0; i < 9; i++) { const x = R(0, w), y = R(0, h), q = R(0.2, 0.6) * w, m = g.createRadialGradient(x, y, 0, x, y, q); m.addColorStop(0, `rgba(96,72,34,${a * R(0.3, 1)})`); m.addColorStop(1, "rgba(96,72,34,0)"); g.fillStyle = m; g.fillRect(0, 0, w, h); } for (let i = 0; i < w; i++) fill(`rgba(50,40,24,${r() * 0.10})`, R(0, w), R(0, h), 1.4, 1.4); };
    const cell = (k, paint) => { const [a, b, u, v] = ART[k]; g.save(); g.beginPath(); g.rect(a * S, b * S, (u - a) * S, (v - b) * S); g.clip(); g.translate(a * S, b * S); paint((u - a) * S, (v - b) * S); g.restore(); };
    const memo = (w, h, head) => { fill("#d3cfbf", 0, 0, w, h); fill(head, w * 0.10, h * 0.07, w * 0.46, h * 0.035); lines(w * 0.10, h * 0.16, w * 0.8, 6, h * 0.038, "#86837a"); lines(w * 0.10, h * 0.45, w * 0.8, 9, h * 0.038, "#86837a"); fill("#86837a", w * 0.6, h * 0.88, w * 0.26, h * 0.012); age(w, h, 0.16); };
    // An old anatomical plate: an arm, and every vein in it.
    cell("veins", (w, h) => {
      fill("#c9bf9f", 0, 0, w, h); g.strokeStyle = "#5e5236"; g.lineWidth = w * 0.006; g.strokeRect(w * 0.05, h * 0.035, w * 0.9, h * 0.93);
      const cx = w * 0.40, pts = [[-0.17, 0.10], [-0.165, 0.24], [-0.125, 0.40], [-0.135, 0.48], [-0.145, 0.56], [-0.095, 0.74], [-0.085, 0.79], [-0.12, 0.83], [-0.10, 0.91], [-0.03, 0.935], [0.03, 0.93], [0.09, 0.90], [0.115, 0.83], [0.085, 0.79], [0.095, 0.74], [0.15, 0.56], [0.13, 0.46], [0.13, 0.38], [0.17, 0.22], [0.18, 0.10]];
      g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](cx + x * w, y * h)); g.closePath(); const m = g.createLinearGradient(cx - w * 0.18, 0, cx + w * 0.18, 0); m.addColorStop(0, "#a07a5a"); m.addColorStop(0.4, "#cfa888"); m.addColorStop(1, "#8f6a4d"); g.fillStyle = m; g.fill(); g.strokeStyle = "#4c3a26"; g.lineWidth = w * 0.006; g.stroke();
      g.fillStyle = "#b98f70"; for (const [fx, fy, fa, fl] of [[-0.070, 0.945, 0.12, 0.042], [-0.022, 0.955, 0.03, 0.050], [0.026, 0.952, -0.05, 0.046], [0.070, 0.935, -0.16, 0.036]]) { g.save(); g.translate(cx + fx * w, (fy - 0.02) * h); g.rotate(fa); g.beginPath(); g.ellipse(0, 0, w * 0.021, h * fl, 0, 0, 6.3); g.fill(); g.stroke(); g.restore(); } g.save(); g.translate(cx - w * 0.135, h * 0.845); g.rotate(0.6); g.beginPath(); g.ellipse(0, 0, w * 0.024, h * 0.045, 0, 0, 6.3); g.fill(); g.stroke(); g.restore();
      const vein = (c, lw, p) => { g.strokeStyle = c; g.lineWidth = w * lw; g.lineJoin = g.lineCap = "round"; g.beginPath(); g.moveTo(cx + p[0][0] * w, p[0][1] * h); for (let i = 1; i < p.length; i++) g.quadraticCurveTo(cx + p[i][0] * w, p[i][1] * h, cx + (p[i][0] + (p[i + 1] || p[i])[0]) / 2 * w, (p[i][1] + (p[i + 1] || p[i])[1]) / 2 * h); g.stroke(); };
      const B = "#3a4e66", A = "#7a3226";
      vein(B, 0.016, [[-0.11, 0.10], [-0.115, 0.25], [-0.07, 0.42], [-0.085, 0.55], [-0.05, 0.70], [-0.04, 0.82]]); vein(B, 0.014, [[0.12, 0.10], [0.10, 0.28], [0.075, 0.44], [0.09, 0.58], [0.05, 0.73], [0.05, 0.84]]); vein(B, 0.013, [[-0.075, 0.41], [0.0, 0.45], [0.078, 0.43]]);
      vein(A, 0.010, [[0.02, 0.10], [0.03, 0.28], [0.01, 0.47], [-0.03, 0.62], [-0.055, 0.76]]); vein(A, 0.008, [[0.01, 0.48], [0.05, 0.62], [0.06, 0.78]]);
      for (let i = 0; i < 26; i++) { const y = R(0.14, 0.86), x = R(-0.08, 0.08); vein(i % 3 ? B : A, 0.0035, [[x, y], [x + R(-0.04, 0.04), y + 0.025], [x + R(-0.05, 0.05), y + 0.055]]); }
      for (let i = 0; i < 9; i++) { const y = 0.14 + i * 0.09; line("#5e5236", w * 0.0025, [[cx + w * R(0.0, 0.10), y * h], [w * 0.70, (y - 0.012) * h]]); fill("#5e5236", w * 0.715, (y - 0.018) * h, w * R(0.10, 0.19), h * 0.007); fill("#7d7050", w * 0.715, (y - 0.004) * h, w * R(0.06, 0.15), h * 0.005); }
      fill("#5e5236", w * 0.30, h * 0.058, w * 0.40, h * 0.014); age(w, h, 0.34);
    });
    // Tumbling E's: an eye chart that needs no alphabet.
    cell("chart", (w, h) => {
      fill("#d2cfc1", 0, 0, w, h); let y = 0.10; [[1, 0.20], [2, 0.14], [3, 0.10], [4, 0.074], [5, 0.055], [6, 0.040], [7, 0.028]].forEach(([n, s]) => { const e = s * w * 1.05; for (let i = 0; i < n; i++) { g.save(); g.translate(w * (0.5 + (i - (n - 1) / 2) * Math.min(0.32, 0.86 / n)), y * h + e / 2); g.rotate(Math.floor(r() * 4) * Math.PI / 2); fill("#1b1a18", -e / 2, -e / 2, e / 5, e); for (const q of [-0.5, -0.1, 0.3]) fill("#1b1a18", -e / 2, q * e, e, e / 5); g.restore(); } y += e / h + 0.045; }); fill("#3e6a4a", w * 0.1, h * 0.68, w * 0.8, h * 0.006); age(w, h, 0.26);
    });
    cell("clock", (w) => { fill("#cfccc0", 0, 0, w, w); age(w, w, 0.14); for (let k = 0; k < 60; k++) { const a = k / 60 * 6.2832, big = k % 5 === 0; line("#23221f", w * (big ? 0.02 : 0.007), [[w / 2 + Math.sin(a) * w * (big ? 0.38 : 0.415), w / 2 - Math.cos(a) * w * (big ? 0.38 : 0.415)], [w / 2 + Math.sin(a) * w * 0.44, w / 2 - Math.cos(a) * w * 0.44]]); } });
    cell("label", (w, h) => { fill("#d6d5cc", 0, 0, w, h); fill("#41637c", 0, 0, w, h * 0.24); fill("#8d3f35", 0, h * 0.24, w, h * 0.05); fill("#26343d", w * 0.08, h * 0.38, w * 0.62, h * 0.09); lines(w * 0.08, h * 0.56, w * 0.82, 4, h * 0.10, "#6e7478"); });
    cell("sharps", (w, h) => { fill("#b98d1c", 0, 0, w, h); line("#1c170c", w * 0.05, [[w * 0.5, h * 0.10], [w * 0.92, h * 0.86], [w * 0.08, h * 0.86]], true); line("#1c170c", w * 0.045, [[w * 0.40, h * 0.42], [w * 0.60, h * 0.74]]); line("#1c170c", w * 0.02, [[w * 0.36, h * 0.36], [w * 0.30, h * 0.27]]); line("#1c170c", w * 0.03, [[w * 0.55, h * 0.78], [w * 0.66, h * 0.71]]); });
    // Six steps of hand washing, in pictures.
    cell("wash", (w, h) => { fill("#c5cfcb", 0, 0, w, h); fill("#3a6a6c", 0, 0, w, h * 0.10); for (let i = 0; i < 6; i++) { const x = w * (0.045 + (i % 3) * 0.32), y = h * (0.15 + ((i / 3) | 0) * 0.42), a = w * 0.275, b = h * 0.37; fill("#d9ded9", x, y, a, b); g.save(); g.translate(x + a / 2, y + b * 0.46); g.rotate((i - 2.5) * 0.25); for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.rotate(0.5 + i * 0.08); g.fillStyle = "#b98f74"; g.strokeStyle = "#5a463a"; g.lineWidth = 2.4 * K; g.beginPath(); g.ellipse(a * 0.10, 0, a * 0.11, b * 0.20, 0, 0, 6.3); g.fill(); g.stroke(); for (let f = 0; f < 4; f++) { g.beginPath(); g.ellipse(a * (0.03 + f * 0.05), -b * 0.24, a * 0.024, b * 0.14, 0, 0, 6.3); g.fill(); g.stroke(); } g.restore(); } g.restore(); if (i !== 2) for (let q = 0; q < 5; q++) line("#6fa3bd", 3 * K, [[x + a * R(0.2, 0.8), y + b * 0.10], [x + a * R(0.2, 0.8), y + b * 0.22]]); disc("#3a6a6c", x + a * 0.10, y + b * 0.90, a * 0.055); fill("#8f9b97", x + a * 0.22, y + b * 0.87, a * 0.6, b * 0.05); } age(w, h, 0.22); });
    cell("exit", (w, h) => { fill("#1d6a48", 0, 0, w, h); const W = "#d9e6dc", x = w * 0.42; fill(W, w * 0.62, h * 0.16, w * 0.22, h * 0.68); fill("#1d6a48", w * 0.65, h * 0.24, w * 0.16, h * 0.60); disc(W, x + h * 0.10, h * 0.22, h * 0.09); line(W, h * 0.13, [[x + h * 0.05, h * 0.38], [x - h * 0.06, h * 0.60]]); line(W, h * 0.08, [[x + h * 0.05, h * 0.38], [x + h * 0.24, h * 0.50]]); line(W, h * 0.08, [[x + h * 0.02, h * 0.36], [x - h * 0.18, h * 0.46]]); line(W, h * 0.09, [[x - h * 0.06, h * 0.60], [x + h * 0.12, h * 0.72], [x + h * 0.10, h * 0.88]]); line(W, h * 0.09, [[x - h * 0.06, h * 0.60], [x - h * 0.16, h * 0.76], [x - h * 0.34, h * 0.78]]); });
    cell("page", (w, h) => memo(w, h, "#5d6468")); cell("page2", (w, h) => { memo(w, h, "#7a4038"); for (let i = 0; i < 5; i++) { g.strokeStyle = "#55534a"; g.lineWidth = 2 * K; g.strokeRect(w * 0.12, h * (0.17 + i * 0.05), w * 0.04, w * 0.04); } });
    cell("cal", (w, h) => { fill("#cdc8b8", 0, 0, w, h); const m = g.createLinearGradient(0, 0, 0, h * 0.46); m.addColorStop(0, "#5f7480"); m.addColorStop(0.5, "#8c9890"); m.addColorStop(1, "#495a4a"); g.fillStyle = m; g.fillRect(w * 0.05, h * 0.03, w * 0.9, h * 0.43); g.fillStyle = "#36453a"; g.beginPath(); g.moveTo(w * 0.05, h * 0.40); for (let i = 0; i <= 12; i++) g.lineTo(w * (0.05 + i * 0.075), h * (0.30 + 0.07 * Math.sin(i * 1.7) + 0.03 * r())); g.lineTo(w * 0.95, h * 0.46); g.lineTo(w * 0.05, h * 0.46); g.fill(); for (let i = 0; i < 35; i++) { const x = w * (0.07 + (i % 7) * 0.125), y = h * (0.54 + ((i / 7) | 0) * 0.085); fill(i % 7 === 6 ? "#8d4036" : "#4c4a44", x + w * 0.03, y, w * 0.045, h * 0.030); if (i < 19) line("rgba(60,50,120,.75)", 2.5 * K, [[x, y + h * 0.045], [x + w * 0.10, y - h * 0.012]]); } age(w, h, 0.2); });
    cell("gloves", (w, h) => { fill("#c3cfd6", 0, 0, w, h); fill("#3f6d92", 0, 0, w * 0.34, h); g.fillStyle = "#1a2126"; g.beginPath(); g.ellipse(w * 0.66, h * 0.45, w * 0.22, h * 0.20, 0, 0, 6.3); g.fill(); g.fillStyle = "#5f8fb8"; g.beginPath(); g.ellipse(w * 0.66, h * 0.44, w * 0.17, h * 0.13, 0, 0, 6.3); g.fill(); lines(w * 0.05, h * 0.2, w * 0.24, 5, h * 0.12, "#c3cfd6"); age(w, h, 0.14); });
    cell("carton", (w, h) => { fill("#c9c6b6", 0, 0, w, h); fill("#6c8f86", 0, 0, w, h * 0.28); disc("#c9c6b6", w * 0.5, h * 0.14, h * 0.09); lines(w * 0.12, h * 0.42, w * 0.74, 4, h * 0.12, "#65645a"); age(w, h, 0.2); });
    // The paper back of a sterile pouch: rules, pictograms, one big numeral.
    cell("pouch", (w, h) => { fill("#d8dcdc", 0, 0, w, h); const B = "#3c5f86"; fill(B, 0, h * 0.02, w, h * 0.05); fill(B, 0, h * 0.93, w, h * 0.05); text("2 ml", w * 0.20, h * 0.36, h * 0.30, B); text("0.7 × 30 mm", w * 0.215, h * 0.66, h * 0.13, B); lines(w * 0.40, h * 0.20, w * 0.26, 6, h * 0.10, "#6f8aa3", 0.30); for (let i = 0; i < 4; i++) { g.strokeStyle = B; g.lineWidth = 3.2 * K; g.strokeRect(w * (0.70 + (i % 2) * 0.065), h * (0.18 + ((i / 2) | 0) * 0.34), w * 0.05, h * 0.26); } disc(B, w * 0.725, h * 0.31, h * 0.06); line(B, 3 * K, [[w * 0.775, h * 0.24], [w * 0.80, h * 0.40]]); fill("#22303c", w * 0.86, h * 0.18, w * 0.005, h * 0.6); for (let i = 0; i < 30; i++) fill("#22303c", w * (0.86 + i * 0.0037), h * 0.18, w * (r() < 0.4 ? 0.0027 : 0.0012), h * 0.6); });
    cell("bottle", (w, h) => { fill("#ccd2cd", 0, 0, w, h); fill("#8d3f35", 0, h * 0.08, w, h * 0.16); text("70%", w * 0.5, h * 0.44, h * 0.15, "#8d3f35"); lines(w * 0.12, h * 0.60, w * 0.76, 5, h * 0.065, "#6b706c"); });
    // Barrel graduations, wrapped round the cylinder (v up the barrel).
    cell("grad", (w, h) => { g.clearRect(0, 0, w, h); const I = "#15181b", at = (ml) => h * (1 - 0.06 - ml / 2.5 * 0.86); for (let i = 0; i <= 25; i++) { const m = i / 10, y = at(m), L = i % 5 === 0 ? 0.40 : 0.22; fill(I, w * 0.24, y - 1.6 * K, w * L, 3.4 * K); if (i % 5 === 0 && i) { g.save(); g.translate(w * 0.80, y); text(String(m), 0, 0, 34 * K, I); g.restore(); } } });
    cell("notice", (w, h) => { fill("#6f5a3f", 0, 0, w, h); for (let i = 0; i < 2600; i++) fill(`rgba(${r() < 0.5 ? "42,28,14" : "168,138,98"},${R(0.05, 0.28)})`, R(0, w), R(0, h), 2, 2); [[0.04, 0.10, 0.18, 0.62, "#7a4038"], [0.25, 0.07, 0.19, 0.60, "#5d6468"], [0.47, 0.12, 0.25, 0.5, "#3f5a4a"], [0.75, 0.08, 0.2, 0.6, "#5d6468"]].forEach(([x, y, a, b, c], i) => { g.save(); g.translate(x * w, y * h); g.rotate((i - 1.5) * 0.014); fill("rgba(20,12,4,.35)", 3, 5, a * w, b * h); g.beginPath(); g.rect(0, 0, a * w, b * h); g.clip(); memo(a * w, b * h, c); disc("#4a4640", a * w / 2, 7, w / 150); g.restore(); }); });
    cell("swab", (w, h) => { fill("#b9c3c9", 0, 0, w, h); fill("#4a7d9c", w * 0.08, h * 0.08, w * 0.84, h * 0.28); text("70%", w * 0.5, h * 0.60, h * 0.22, "#4a7d9c"); lines(w * 0.14, h * 0.78, w * 0.72, 2, h * 0.08, "#74828b"); });
    cell("door", (w, h) => { fill("#b4b1a4", 0, 0, w, h); g.strokeStyle = "#5a574e"; g.lineWidth = 4 * K; g.strokeRect(w * 0.02, h * 0.06, w * 0.96, h * 0.88); const B = "#3a4d52"; fill(B, w * 0.12, h * 0.44, w * 0.20, h * 0.12); fill(B, w * 0.32, h * 0.37, w * 0.03, h * 0.26); line(B, h * 0.03, [[w * 0.35, h * 0.5], [w * 0.47, h * 0.5]]); fill(B, w * 0.05, h * 0.485, w * 0.07, h * 0.03); fill(B, w * 0.045, h * 0.40, w * 0.012, h * 0.20); text("3", w * 0.76, h * 0.53, h * 0.72, B); });
  });
}
// Things in a sterile pouch, a syringe barrel, a drip chamber: clear plastic
// and glass. The middle of a curve is nearly invisible and its edges are not;
// highlights stay solid. One term in the shader, the same on every tier.
function clearMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: o.color != null ? o.color : 0xffffff, roughness: o.rough != null ? o.rough : 0.12, metalness: 0, transparent: true, depthWrite: false,
    vertexColors: !!o.vertexColors, envMapIntensity: o.env != null ? o.env : 1.1, side: o.side != null ? o.side : THREE.FrontSide,
    normalMap: o.normalMap || null, map: o.map || null,
  });
  if (o.normalMap && o.normalScale) m.normalScale.setScalar(o.normalScale);
  const U = { uBase: { value: o.base != null ? o.base : 0.10 }, uEdge: { value: o.edge != null ? o.edge : 0.72 }, uPow: { value: o.pow != null ? o.pow : 2.2 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = "uniform float uBase; uniform float uEdge; uniform float uPow;\n" + sh.fragmentShader.replace("#include <opaque_fragment>",
      "float cNv = clamp( abs( dot( normalize( normal ), normalize( vViewPosition ) ) ), 0.0, 1.0 );\n" +
      "vec3 cSp = reflectedLight.directSpecular + reflectedLight.indirectSpecular;\n" +
      "diffuseColor.a *= clamp( mix( uBase, uEdge, pow( 1.0 - cNv, uPow ) ) + max( cSp.r, max( cSp.g, cSp.b ) ) * 0.85, 0.0, 1.0 );\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "clinic-clear";
  m.userData.U = U;
  return m;
}
// The room as its own steel sees it (one small panorama, face by face).
function boxEnvironment(r, size, eye, paint) {
  if (!r) return null;
  const W = 64, H = 32, px = new Uint16Array(W * H * 4), c = [0, 0, 0], f = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const th = (y + 0.5) / H * Math.PI, ph = ((x + 0.5) / W - 0.5) * Math.PI * 2, dy = -Math.cos(th), dx = Math.sin(th) * Math.cos(ph), dz = Math.sin(th) * Math.sin(ph);
    let best = 1e9, ax = 0;
    [[dx, eye.x, 0, size.x], [dy, eye.y, 1, size.y], [dz, eye.z, 2, size.z]].forEach(([d, e, k, s]) => { if (Math.abs(d) < 1e-6) return; const t = ((d > 0 ? s : 0) - e) / d; if (t < best) { best = t; ax = d > 0 ? k : -k - 1; } });
    paint(c, ax, (eye.x + dx * best) / size.x, (eye.y + dy * best) / size.y, (eye.z + dz * best) / size.z);
    const i = (y * W + x) * 4; px[i] = f(c[0]); px[i + 1] = f(c[1]); px[i + 2] = f(c[2]); px[i + 3] = f(1);
  }
  const src = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  src.mapping = THREE.EquirectangularReflectionMapping; src.minFilter = src.magFilter = THREE.LinearFilter; src.needsUpdate = true;
  try { const gen = new THREE.PMREMGenerator(r), out = gen.fromEquirectangular(src); gen.dispose(); out.src = src; return out; } catch { return null; }
}

// ---------- The kit ----------
// Many small parts, one mesh per material, colour in the vertices.
// `opt` is how another clinic (dayclinic.js) gets the same things in its own
// condition: make { key: material }, tone(key, hex) → hex, dirt(kind, alpha) → alpha.
function makeKit(scene, opt = {}) {
  const LOW = sceneQuality() === "low";
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _col = new THREE.Color();
  const metres = (g, w, h, d) => { const u = g.attributes.uv, n = u.count / 6; [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]].forEach(([a, b], f) => { for (let i = f * n; i < (f + 1) * n; i++) u.setXY(i, u.getX(i) * a, u.getY(i) * b); }); return g; };
  const uvBy = (g, a, b, ox = 0, oy = 0) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, ox + u.getX(i) * a, oy + u.getY(i) * b); return g; };
  const box = (w, h, d) => metres(new THREE.BoxGeometry(w, h, d), w, h, d);
  const rbox = (w, h, d, rad, seg = 3) => {
    seg = LOW ? Math.min(seg, 2) : seg;
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), inner = new THREE.Vector3();
    const hx = w / 2 - rad, hy = h / 2 - rad, hz = d / 2 - rad;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // (Pull the inner rows out to where the rounding starts, so faces stay flat.)
      if (Math.abs(v.x) < w / 2 - 1e-6) v.x = Math.sign(v.x) * hx * (Math.abs(v.x) > 1e-6 ? 1 : 0); if (Math.abs(v.y) < h / 2 - 1e-6) v.y = Math.sign(v.y) * hy * (Math.abs(v.y) > 1e-6 ? 1 : 0); if (Math.abs(v.z) < d / 2 - 1e-6) v.z = Math.sign(v.z) * hz * (Math.abs(v.z) > 1e-6 ? 1 : 0);
      inner.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
      v.sub(inner); if (v.lengthSq() > 1e-12) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(rad); }
      p.setXYZ(i, inner.x + v.x, inner.y + v.y, inner.z + v.z);
    }
    const u = g.attributes.uv, nf = p.count / 6; for (let i = 0; i < p.count; i++) { const f = (i / nf) | 0, x = p.getX(i) + w / 2, y = p.getY(i) + h / 2, z = p.getZ(i) + d / 2; if (f < 2) u.setXY(i, z + x * 0.7, y); else if (f < 4) u.setXY(i, x, z + y * 0.7); else u.setXY(i, x, y + z * 0.7); }
    return g;
  };
  const plane = (w, h, sx = 1, sy = 1) => uvBy(new THREE.PlaneGeometry(w, h, sx, sy), w, h);
  const flat = (w, d, sx, sy) => plane(w, d, sx, sy).rotateX(-Math.PI / 2);
  const cyl = (r0, r1, h, n = 16, open = false) => uvBy(new THREE.CylinderGeometry(r0, r1, h, LOW ? Math.min(n, 12) : n, 1, open), 6.283 * Math.max(r0, r1), h);
  const ball = (q, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(q, LOW ? 10 : 18, LOW ? 8 : 12).scale(sx, sy, sz);
  const ring = (R, t, a = 6.2832, n = 24) => new THREE.TorusGeometry(R, t, LOW ? 5 : 8, LOW ? Math.min(n, 16) : n, a);
  const lathe = (pts, n = 20) => { const g = new THREE.LatheGeometry(pts.map(([q, y]) => new THREE.Vector2(q, y)), LOW ? Math.min(n, 14) : n); return g; };
  const pipe = (pts, rad, n = 24) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.1); return uvBy(new THREE.TubeGeometry(c, LOW ? n >> 1 : n, rad, LOW ? 7 : 12), c.getLength(), 6.283 * rad); };
  const artUV = (g, k) => { const u = g.attributes.uv, [a, b, c, d2] = ART[k]; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); return g; };
  const pic = (k, w, h, sx = 1, sy = 1) => artUV(new THREE.PlaneGeometry(w, h, sx, sy), k);
  const vc = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const surf = (k, o, nk = 1) => { const T = SURF[k](), m = vc({ ...T, metalness: k === "steel" ? 1 : 0, roughness: 1, ...o }); m.normalScale.setScalar(nk); return m; };
  const MAKE = {
    wall: () => surf("paint", { envMapIntensity: 0.2 }, 0.55),
    gloss: () => surf("paint", { roughness: 0.70, envMapIntensity: 0.4 }, 0.16),
    tile: () => surf("tile", { envMapIntensity: 0.7 }, 0.42),
    terra: () => surf("terra", { envMapIntensity: 0.6 }),
    steel: () => surf("steel", { envMapIntensity: 1.0, roughness: 1.3 }, 0.7),
    enamel: () => surf("enamel", { envMapIntensity: 0.55 }),
    vinyl: () => surf("vinyl", { envMapIntensity: 0.35 }, 0.42),
    cloth: () => surf("cloth", { envMapIntensity: 0.12 }),
    crepe: () => surf("crepe", { envMapIntensity: 0.12 }),
    plastic: () => surf("grain", { roughness: 0.72, envMapIntensity: 0.5 }, 0.5),
    plain: () => vc({ roughness: 0.60, envMapIntensity: 0.4 }),
    metal: () => vc({ roughness: 0.34, metalness: 0.9, envMapIntensity: 1.1 }),
    rubber: () => vc({ roughness: 0.55, envMapIntensity: 0.35 }),
    art: () => vc({ map: clinicArt(), roughness: 0.74, envMapIntensity: 0.25 }),
    glass: () => clearMaterial({ vertexColors: true, base: 0.10, edge: 0.75, rough: 0.08 }),
    glow: () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    grime: () => vc({ map: grimeSheet(), roughness: 1, envMapIntensity: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
  if (opt.make) Object.assign(MAKE, opt.make(surf, vc));
  const M = {}, mat = (k) => M[k] || (M[k] = MAKE[k]());
  const SHELL = /^(wall|tile|terra|glow|grime|glass)$/;       // never worth a shadow draw
  let bins = new Map(), frame = null, frameRy = 0;
  const at = (x, y, z, ry = 0, rx = 0, rz = 0) => { frame = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")).setPosition(x, y, z); frameRy = ry; };
  const room0 = () => { frame = null; frameRy = 0; };
  const put = (key, geo, hex = 0xffffff, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, alpha = null) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k);
    g.applyMatrix4(_m4.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
    if (frame) g.applyMatrix4(frame);
    _col.set(opt.tone ? opt.tone(key, hex) : hex); const n = g.attributes.position.count, w = alpha == null ? 3 : 4, col = new Float32Array(n * w);
    for (let i = 0; i < n; i++) { col[i * w] = _col.r; col[i * w + 1] = _col.g; col[i * w + 2] = _col.b; if (w === 4) col[i * w + 3] = alpha; }
    g.setAttribute("color", new THREE.BufferAttribute(col, w));
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(g);
    return g;
  };
  const bake = (parent) => {
    const made = [];
    for (const [k, list] of bins) {
      const m = new THREE.Mesh(mergeGeometries(list), mat(k)), fx = SHELL.test(k);
      list.forEach((g) => g.dispose());
      m.castShadow = !fx; m.receiveShadow = k !== "glow" && k !== "glass"; m.name = "clinic-" + k;
      m.userData.noCollide = m.userData.noPick = true; m.userData.ssaoSkip = k === "grime" || k === "glass";
      if (k === "grime") m.renderOrder = 1; if (k === "glass") m.renderOrder = 3;
      (parent || scene).add(m); made.push(m);
    }
    bins.clear();
    return made;
  };
  const group = (fn) => { const keep = bins, f0 = frame, r0 = frameRy; bins = new Map(); room0(); fn(); const g = new THREE.Group(); bake(g); bins = keep; frame = f0; frameRy = r0; return g; };
  const unseen = new THREE.MeshBasicMaterial();
  const solids = [];
  const solid = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), unseen); m.position.set(x, y, z); if (frame) { m.position.applyMatrix4(frame); m.rotation.y = frameRy; } m.visible = false; m.userData.noPick = true; scene.add(m); solids.push(m); return m; };
  const BLACK = 0x0a0a08, FLAT = -Math.PI / 2;
  const grime = (k, w, h, x, y, z, hex = 0x14130e, a = 0.4, rx = 0, rz = 0, ry = 0) => {
    if (opt.dirt && !(a = opt.dirt(k, a))) return;
    const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv, n = GRIME[k];
    for (let i = 0; i < 4; i++) u.setXY(i, ((n % 4) + 0.01 + 0.98 * u.getX(i)) / 4, 1 - (((n / 4) | 0) + 0.99 - 0.98 * u.getY(i)) / 4);
    put("grime", g, hex, x, y, z, rx, ry, rz, a);
  };
  const shade = (w, d, x, z, y = 0.004, a = 0.6) => grime("blob", w, d, x, y, z, BLACK, a, FLAT);
  const edgesFlat = (x0, x1, z0, z1, y, a, d = 0.35, down = false) => {
    const w = x1 - x0, l = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rx = down ? Math.PI / 2 : FLAT;
    const e = (len, x, z, dir) => grime("edge", len, d, x, y, z, BLACK, a, rx, dir);
    e(w, cx, z0 + d / 2, down ? Math.PI : 0); e(w, cx, z1 - d / 2, down ? 0 : Math.PI);
    e(l, x0 + d / 2, cz, Math.PI / 2); e(l, x1 - d / 2, cz, -Math.PI / 2);
  };
  return { LOW, box, rbox, plane, flat, cyl, ball, ring, lathe, pipe, pic, artUV, uvBy, put, at, room0, bake, group, solid, solids, grime, shade, edgesFlat, mat, M, surf, FLAT, BLACK };
}

// ---------- The room ----------
const ROOM = { x0: -2.1, x1: 2.1, z0: -2.2, z1: 1.8, top: 1.72 };
const DOOR = { cx: -1.05, w: 0.94, h: 2.06 };
const HALL = { x0: -3.6, x1: 2.6, z0: 1.92, z1: 3.75, top: 1.55 };
const WIN = { cx: -0.5, w: 1.24, y0: 1.06, y1: 2.38 };   // heights above the floor
const TILE_H = 1.5;
const CHAIR = { x: 1.18, z: -0.15 };                       // the blood-draw chair, facing −x

function buildRoom(scene, K, { rung, calm, warm = 0.5 }) {
  const { LOW, box, rbox, plane, flat, cyl, ball, ring, lathe, pipe, pic, uvBy, put, at, room0, solid, grime, shade, edgesFlat, FLAT, BLACK } = K;
  const H = ROOM.top + 1, out = { glow: [], lights: {} };
  const add = (o) => { scene.add(o); return o; };
  const UP = 0xa8a897, TILE = 0xa9b0a2, TRIM = 0x46544b, SOOT = 0x14130e, BROWN = 0x3b2a14, RUST = 0x5a2c12, DUST = 0x8d8678, STEEL = 0xb4b4ae, IRON = 0x3a3c3c;

  // One wall by the middle of its room-side face: tile to chest height with a
  // dark cap, paint above, holes for the door and the window.
  const wall = (cx, cz, w, ry, h, o = {}) => {
    at(cx, -1, cz, ry);
    const th = o.tile === false ? 0 : TILE_H, holes = (o.holes || []).slice().sort((a, b) => a.x - b.x);
    const slab = (key, x0, x1, y0, y1, z, t, hex) => { if (x1 - x0 > 0.004 && y1 - y0 > 0.004) put(key, uvBy(plane(x1 - x0, y1 - y0), 1, 1, x0, y0), hex, (x0 + x1) / 2, (y0 + y1) / 2, z); };
    const run = (key, y0, y1, z, hex) => { let x = -w / 2; for (const q of holes) { const a = q.x - q.w / 2, b = q.x + q.w / 2; slab(key, x, a, y0, y1, z, 0, hex); slab(key, a, b, y0, Math.min(y1, q.y0), z, 0, hex); slab(key, a, b, Math.max(y0, q.y1), y1, z, 0, hex); x = b; } slab(key, x, w / 2, y0, y1, z, 0, hex); };
    run("wall", th, h, 0, o.up || UP);
    if (th) { run("tile", 0.09, th, 0.008, o.lo || TILE); }
    else run("wall", 0, th, 0, o.up || UP);
    // cap and skirting, only where there is wall
    let x = -w / 2; const spans = [];
    for (const q of holes.filter((q) => q.y0 < 0.2)) { spans.push([x, q.x - q.w / 2]); x = q.x + q.w / 2; } spans.push([x, w / 2]);
    for (const [a, b] of spans) { if (b - a < 0.02) continue; const l = b - a, m = (a + b) / 2;
      if (th) { const caps = []; let q0 = a; for (const q of holes.filter((q) => q.y0 >= 0.2 && q.y0 < th)) { caps.push([q0, q.x - q.w / 2]); q0 = q.x + q.w / 2; } caps.push([q0, b]); for (const [c, e] of caps) put("tile", uvBy(rbox(e - c, 0.05, 0.022, 0.006, 2), 1, 1, c, 0.05), TRIM, (c + e) / 2, th + 0.02, 0.006); put("tile", uvBy(box(l, 0.10, 0.02), 1, 1, a, 0.02), TRIM, m, 0.05, 0.007); solid(l, h, 0.1, m, h / 2, -0.05); }
      else { put("gloss", box(l, 0.10, 0.016), 0x3a3f3a, m, 0.05, 0.008); solid(l, h, 0.1, m, h / 2, -0.05); }
      grime("edge", l, 0.42, m, 0.21, 0.0186, BLACK, 0.62, 0, Math.PI); if (l > 0.6) { grime("scuffs", Math.min(l, 1.4), 0.45, m, 0.36, 0.0190, SOOT, 0.55); grime("tide", l, 0.34, m, 0.17, 0.0194, BROWN, 0.5, 0, Math.PI); }
    }
    grime("edge", w, 0.40, 0, h - 0.20, 0.003, BLACK, 0.62);
    for (const s of [-1, 1]) grime("edge", h, 0.36, s * (w / 2 - 0.18), h / 2, 0.0192, BLACK, 0.55, 0, -s * Math.PI / 2);
    room0();
  };
  const paper = (k, w, h, x, y, z, rz = 0, hex = 0xffffff) => { put("art", pic(k, w, h), hex, x, y, z + 0.004, 0, 0, rz); grime("blob", w * 1.3, h * 1.2, x + 0.004, y - 0.008, z + 0.002, BLACK, 0.35); };

  // ---- shell ----
  const rw = ROOM.x1 - ROOM.x0, rd = ROOM.z1 - ROOM.z0, rcz = (ROOM.z0 + ROOM.z1) / 2;
  put("terra", flat(rw, rd), 0x9ea399, 0, -1, rcz); put("wall", flat(rw, rd), 0x9d9f8e, 0, ROOM.top, rcz, Math.PI);
  edgesFlat(ROOM.x0, ROOM.x1, ROOM.z0, ROOM.z1, -0.9965, 0.66, 0.42); edgesFlat(ROOM.x0, ROOM.x1, ROOM.z0, ROOM.z1, ROOM.top - 0.003, 0.6, 0.5, true);
  const hole = { x: DOOR.cx, w: DOOR.w, y0: 0, y1: DOOR.h }, win = { x: WIN.cx, w: WIN.w, y0: WIN.y0, y1: WIN.y1 };
  wall(0, ROOM.z0, rw, 0, H, { holes: [win] }); wall(ROOM.x0, rcz, rd, Math.PI / 2, H); wall(ROOM.x1, rcz, rd, -Math.PI / 2, H); wall(0, ROOM.z1, rw, Math.PI, H, { holes: [{ ...hole, x: -DOOR.cx }] });
  // damp, cracks and old screw holes
  grime("ring", 1.3, 1.0, 1.1, ROOM.top - 0.004, -1.5, BROWN, 0.75, Math.PI / 2); grime("bloom", 1.1, 0.9, 1.4, ROOM.top - 0.0042, -1.8, BROWN, 0.6, Math.PI / 2); grime("crack", 1.6, 1.5, -0.6, ROOM.top - 0.004, 0.4, BLACK, 0.6, Math.PI / 2, 0.4);
  at(0, -1, ROOM.z0); grime("drips", 0.9, 1.1, 1.35, H - 0.55, 0.003, BROWN, 0.7); grime("bloom", 0.9, 0.6, 1.5, H - 0.3, 0.0028, BROWN, 0.6); grime("drips", 1.4, 0.6, WIN.cx, WIN.y0 - 0.32, 0.0098, SOOT, 0.55); room0();
  at(ROOM.x0, -1, rcz, Math.PI / 2); grime("crack", 1.0, 1.1, -0.9, 2.05, 0.003, BLACK, 0.55); grime("bloom", 1.0, 0.7, 1.4, 2.4, 0.003, BROWN, 0.45); room0();
  at(ROOM.x1, -1, rcz, -Math.PI / 2); grime("smear", 1.0, 0.7, 0.3, 1.75, 0.003, SOOT, 0.4); grime("ghost", 0.46, 0.62, 0.6, 2.02, 0.003, 0xc9ccba, 0.35); room0();

  // ---- the door, standing open, and the corridor it leads to ----
  at(DOOR.cx, -1, ROOM.z1 + 0.06); for (const s of [-1, 1]) { put("gloss", box(0.07, DOOR.h + 0.07, 0.024), 0x5b6257, s * (DOOR.w / 2 + 0.03), (DOOR.h + 0.07) / 2, 0.075); put("gloss", box(0.07, DOOR.h + 0.07, 0.024), 0x5b6257, s * (DOOR.w / 2 + 0.03), (DOOR.h + 0.07) / 2, -0.085); put("gloss", box(0.02, DOOR.h, 0.17), 0x5b6257, s * (DOOR.w / 2 + 0.004), DOOR.h / 2, 0); for (const z of [0.0875, -0.0975]) grime("scuffs", 0.07, 0.8, s * (DOOR.w / 2 + 0.03), 0.5, z, BLACK, 0.7, 0, 0, z > 0 ? 0 : Math.PI); }
  put("gloss", box(DOOR.w, 0.02, 0.17), 0x5b6257, 0, DOOR.h + 0.01, 0); for (const z of [0.075, -0.085]) put("gloss", box(DOOR.w + 0.13, 0.07, 0.024), 0x5b6257, 0, DOOR.h + 0.035, z); put("steel", box(DOOR.w, 0.006, 0.17), 0x8d8b84, 0, 0.003, 0); room0();
  const leaf = K.group(() => {
    const w = DOOR.w - 0.012, h = DOOR.h - 0.012; put("gloss", box(w, h, 0.042), 0x6f7a69, w / 2, h / 2 + 0.008, 0);
    for (const s of [1, -1]) { const ry = s > 0 ? 0 : Math.PI; put("steel", box(w - 0.06, 0.22, 0.002), 0x9a9890, w / 2, 0.14, s * 0.0218); put("steel", box(0.05, 0.20, 0.006), 0xa09e96, w - 0.065, 1.02, s * 0.0238); put("metal", cyl(0.0095, 0.0095, 0.05, 10), STEEL, w - 0.065, 1.05, s * 0.045, Math.PI / 2); put("metal", pipe([[w - 0.065, 1.05, s * 0.069], [w - 0.12, 1.05, s * 0.070], [w - 0.185, 1.048, s * 0.062]], 0.009, 8), STEEL); grime("scuffs", w, 0.5, w / 2, 0.42, s * 0.0226, BLACK, 0.75, 0, 0, ry); grime("prints", 0.26, 0.3, w - 0.14, 1.1, s * 0.0228, SOOT, 0.6, 0, 0, ry); grime("edge", w, 0.5, w / 2, 0.26, s * 0.0230, BLACK, 0.5, 0, Math.PI, ry); grime("smear", 0.5, 0.5, 0.4, 1.4, s * 0.0224, SOOT, 0.3, 0, 0, ry); }
    put("plain", box(0.24, 0.62, 0.044), 0x101413, w * 0.62, 1.52, 0); put("art", pic("door", 0.24, 0.096), 0xffffff, w * 0.32, 1.62, -0.0232, 0, Math.PI);
    // a white coat on the hook behind it
    put("metal", cyl(0.006, 0.006, 0.05, 8), STEEL, w * 0.32, 1.78, 0.045, Math.PI / 2);
    const coat = new THREE.CylinderGeometry(1, 1, 1.06, LOW ? 20 : 44, LOW ? 10 : 22, true), p = coat.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), t = 0.5 - p.getY(i) / 1.06, wd = 0.028 + 0.150 * smooth(0, 0.13, t) + 0.045 * t, dp = 0.020 + 0.040 * smooth(0.02, 0.3, t) + 0.018 * t, q = 1 + (0.03 + t * 0.17) * Math.sin(a * 7 + t * 2.2) + 0.06 * t * Math.sin(a * 13 + 1); p.setXYZ(i, Math.cos(a) * wd * q, 0.53 - Math.pow(t, 1.1) * 1.06 - (Math.abs(Math.cos(a)) * 0.05) * smooth(0, 0.10, t), Math.sin(a) * dp * q); } coat.computeVertexNormals(); put("cloth", uvBy(coat, 1.2, 1.0), 0xa3a8a0, w * 0.32, 1.27, 0.080);
    for (const s of [-1, 1]) { const sl = new THREE.CylinderGeometry(0.040, 0.052, 0.60, 14, 6, true), q = sl.attributes.position; for (let i = 0; i < q.count; i++) { q.setX(i, q.getX(i) + 0.006 * Math.sin(q.getY(i) * 26)); q.setZ(i, q.getZ(i) * 0.72); } sl.computeVertexNormals(); put("cloth", uvBy(sl, 0.3, 0.6), 0x9ca199, w * 0.32 + s * 0.182, 1.36, 0.092, 0.04, 0, s * 0.10); }
  });
  leaf.position.set(DOOR.cx - DOOR.w / 2 + 0.004, -1, ROOM.z1 - 0.015); leaf.rotation.y = Math.PI / 2 + 0.14; add(leaf);
  { const s = solid(0.10, 2, 0.9, DOOR.cx - DOOR.w / 2 - 0.05, 0, ROOM.z1 - 0.47); s.rotation.y = 0; }
  const hw = HALL.x1 - HALL.x0, hd = HALL.z1 - HALL.z0, hcx = (HALL.x0 + HALL.x1) / 2, hcz = (HALL.z0 + HALL.z1) / 2, hh = HALL.top + 1;
  put("terra", flat(hw, hd + 0.16), 0x8f9389, hcx, -1.0004, hcz - 0.06); put("wall", flat(hw, hd), 0x85877a, hcx, HALL.top, hcz, Math.PI); edgesFlat(HALL.x0, HALL.x1, HALL.z0, HALL.z1, -0.9966, 0.66, 0.4); edgesFlat(HALL.x0, HALL.x1, HALL.z0, HALL.z1, HALL.top - 0.003, 0.55, 0.4, true);
  wall(hcx, HALL.z1, hw, Math.PI, hh, { lo: 0x8c9b8c }); wall(hcx, HALL.z0, hw, 0, hh, { lo: 0x8c9b8c, holes: [{ ...hole, x: DOOR.cx - hcx }] }); wall(HALL.x0, hcz, hd, Math.PI / 2, hh, { lo: 0x8c9b8c }); wall(HALL.x1, hcz, hd, -Math.PI / 2, hh, { lo: 0x8c9b8c });
  // the end of the corridor: double doors to the street, the green sign over them
  at(HALL.x0, -1, hcz, Math.PI / 2); put("gloss", box(1.5, 2.12, 0.03), 0x474b48, 0, 1.06, 0.014); for (const s of [-1, 1]) { put("gloss", box(0.70, 2.04, 0.03), 0x6a7466, s * 0.357, 1.02, 0.03); put("plain", box(0.34, 0.72, 0.006), 0x0b1016, s * 0.357, 1.46, 0.0455); put("metal", box(0.09, 0.30, 0.004), STEEL, s * 0.075, 1.05, 0.047); put("steel", box(0.66, 0.22, 0.002), 0x8d8b84, s * 0.357, 0.14, 0.046); } put("plain", box(0.40, 0.20, 0.05), 0x3f443f, 0, 2.30, 0.03); put("art", pic("exit", 0.36, 0.18), 0xffffff, 0, 2.30, 0.056); room0();
  out.exit = add(new THREE.Mesh(pic("exit", 0.36, 0.18), new THREE.MeshBasicMaterial({ map: K.mat("art").map, color: 0x9fd8b4, toneMapped: false }))); out.exit.rotation.y = Math.PI / 2; out.exit.position.set(HALL.x0 + 0.0575, 1.30, hcz); out.exit.userData.noCollide = true;
  // benches of three seats, a notice board, a trolley of files nobody took
  at(0.45, -1, HALL.z1 - 0.32, Math.PI); put("metal", box(1.62, 0.04, 0.04), IRON, 0, 0.36, 0); for (const x of [-0.7, 0.7]) { put("metal", box(0.04, 0.36, 0.04), IRON, x, 0.18, 0); put("metal", box(0.04, 0.03, 0.44), IRON, x, 0.015, 0); } for (const x of [-0.54, 0, 0.54]) { put("plastic", rbox(0.46, 0.03, 0.42, 0.014), 0x5a6a62, x, 0.42, 0.02); put("plastic", rbox(0.45, 0.34, 0.026, 0.012), 0x5a6a62, x, 0.68, -0.21, -0.18); grime("smear", 0.36, 0.36, x, 0.4362, 0.02, SOOT, 0.4, FLAT); } shade(1.9, 0.7, 0, 0); solid(1.7, 0.8, 0.5, 0, 0.4, 0); room0();
  at(-1.3, -1, HALL.z1, Math.PI); put("metal", box(1.12, 0.74, 0.02), 0x6b6962, 0, 1.72, 0.012); put("art", pic("notice", 1.06, 0.68), 0xffffff, 0, 1.72, 0.0235); room0();

  // ---- the window: frosted, dusk behind it, the street lamp just come on ----
  const paneT = painted("dusk", 512, 512, (g, w, h) => {
    const r = rng(19), m = g.createLinearGradient(0, 0, 0, h); m.addColorStop(0, "#26384f"); m.addColorStop(0.45, "#4c5f74"); m.addColorStop(0.72, "#7a7170"); m.addColorStop(1, "#3c3a40"); g.fillStyle = m; g.fillRect(0, 0, w, h);
    const spot = (x, y, R, c, a) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.4, `rgba(${c},${a * 0.4})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); };
    g.filter = `blur(${w * 0.022}px)`; g.fillStyle = "#1b222b"; for (let i = 0; i < 7; i++) g.fillRect(w * (i * 0.16 - 0.05), h * (0.60 + r() * 0.16), w * 0.15, h); g.strokeStyle = "#151b23"; const br = (x, y, a, l, q) => { if (q < 1) return; const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; g.lineWidth = q; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); for (let i = 0; i < 3; i++) br(nx, ny, a + (r() - 0.5) * 1.3, l * 0.76, q * 0.62); }; br(w * 0.80, h, -1.7, h * 0.24, w * 0.035); g.filter = "none";
    spot(w * 0.27, h * 0.42, w * 0.34, "255,190,110", 0.85); spot(w * 0.27, h * 0.42, w * 0.08, "255,232,190", 0.9); spot(w * 0.60, h * 0.74, w * 0.12, "255,176,90", 0.4);
    // the frosting itself: a hammered pattern, streaked where it was last washed
    for (let i = 0; i < 9000; i++) { const x = r() * w, y = r() * h, s = (1 + r() * 2.4) * w / 512; g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.055})` : `rgba(0,0,0,${r() * 0.075})`; g.beginPath(); g.arc(x, y, s, 0, 6.3); g.fill(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${r() < 0.6 ? "10,12,10" : "220,220,205"},${r() * 0.05})`; g.fillRect(r() * w, 0, w * (0.004 + r() * 0.03), h); }
  });
  out.pane = add(new THREE.Mesh(new THREE.PlaneGeometry(WIN.w, WIN.y1 - WIN.y0), new THREE.MeshBasicMaterial({ map: paneT, color: 0xffffff }))); out.pane.position.set(WIN.cx, (WIN.y0 + WIN.y1) / 2 - 1, ROOM.z0 - 0.20); out.pane.userData.noCollide = out.pane.userData.noPick = true;
  at(WIN.cx, -1, ROOM.z0); const wh = WIN.y1 - WIN.y0, wm = (WIN.y0 + WIN.y1) / 2;
  for (const s of [-1, 1]) { put("tile", uvBy(plane(0.20, wh), 1, 1), 0x8a988b, s * WIN.w / 2, wm, -0.10, 0, -s * Math.PI / 2); grime("edge", wh, 0.18, s * (WIN.w / 2 - 0.002), wm, -0.10, BLACK, 0.5, 0, s * Math.PI / 2, -s * Math.PI / 2); }
  put("wall", plane(WIN.w, 0.20), UP, 0, WIN.y1, -0.10, Math.PI / 2); put("gloss", rbox(WIN.w + 0.10, 0.028, 0.265, 0.008), 0x9a9c8e, 0, WIN.y0 + 0.002, -0.085); grime("specks", WIN.w, 0.2, 0, WIN.y0 + 0.0172, -0.09, DUST, 0.7, FLAT); grime("tide", WIN.w, 0.12, 0, WIN.y0 + 0.0175, -0.14, BLACK, 0.6, FLAT);
  for (const s of [-1, 1]) put("gloss", box(0.05, wh, 0.05), 0x8f9284, s * (WIN.w / 2 - 0.025), wm, -0.175); for (const y of [WIN.y0 + 0.035, WIN.y1 - 0.025]) put("gloss", box(WIN.w, 0.05, 0.05), 0x8f9284, 0, y, -0.175); put("gloss", box(0.045, wh, 0.05), 0x8f9284, 0, wm, -0.173); put("gloss", box(WIN.w, 0.035, 0.045), 0x8f9284, 0, WIN.y1 - 0.40, -0.174); put("metal", box(0.02, 0.12, 0.02), STEEL, 0.03, wm - 0.1, -0.14);
  grime("rust", WIN.w, 0.3, 0, WIN.y0 + 0.21, -0.149, RUST, 0.35, 0, Math.PI); room0();

  // ---- the ceiling light: a twin fitting with one tube on its way out ----
  const tubeHex = new THREE.Color(0xdfeadb).lerp(new THREE.Color(0xf0ead4), warm), TX = 0.12, TZ = -0.25;
  at(TX, ROOM.top, TZ, Math.PI / 2); put("enamel", box(1.28, 0.05, 0.16), 0xb4b5a6, 0, -0.025, 0); put("enamel", box(1.30, 0.02, 0.05), 0xb4b5a6, 0, -0.06, 0); for (const s of [-1, 1]) for (const z of [-0.055, 0.055]) { put("plain", box(0.022, 0.05, 0.03), 0xb9b7a5, s * 0.615, -0.075, z); put("plain", cyl(0.0132, 0.0132, 0.05, 12), 0x35332b, s * 0.575, -0.078, z, 0, 0, Math.PI / 2); } grime("blob", 1.7, 0.7, 0, -0.0035, 0, SOOT, 0.4, Math.PI / 2); room0();
  for (const s of [-1, 1]) { const m = add(new THREE.Mesh(cyl(0.013, 0.013, 1.10, 14), new THREE.MeshBasicMaterial({ color: tubeHex.clone().multiplyScalar(s > 0 ? 1.15 : 0.35), toneMapped: false }))); m.rotation.x = Math.PI / 2; m.position.set(TX + s * 0.055, ROOM.top - 0.078, TZ); m.userData.noCollide = true; m.userData.base = m.material.color.clone(); out.glow.push(m); }
  const tube = add(new THREE.PointLight(tubeHex, 3.3, 9, 1.55)); tube.position.set(TX, ROOM.top - 0.42, TZ); tube._lowKept = true; out.lights.tube = tube;
  at(0.0, HALL.top, hcz + 0.1); put("enamel", box(1.24, 0.05, 0.12), 0x9b9c8e, 0, -0.025, 0); put("glow", cyl(0.013, 0.013, 1.12, 12), 0xb9bfa6, 0, -0.062, 0, 0, 0, Math.PI / 2); at(-2.4, HALL.top, hcz + 0.1); put("enamel", box(1.24, 0.05, 0.12), 0x9b9c8e, 0, -0.025, 0); put("glow", cyl(0.013, 0.013, 1.12, 12), 0x5b5f52, 0, -0.062, 0, 0, 0, Math.PI / 2); room0();
  if (!LOW) { const hall = add(new THREE.PointLight(0xdfe4cc, 2.1, 5.5, 1.7)); hall.position.set(-0.2, HALL.top - 0.35, hcz + 0.1); out.lights.hall = hall; const dusk = add(new THREE.PointLight(0x7f9cc6, 0.75, 3.2, 1.6)); dusk.position.set(WIN.cx, 0.72, ROOM.z0 + 0.12); out.lights.dusk = dusk; }
  out.lights.hemi = add(new THREE.HemisphereLight(0xc9d2c4, 0x4b4a3e, LOW ? 0.60 : 0.46));

  // ---- furniture that is the same on every visit ----
  // Couch along the west wall, a clean sheet of paper pulled over it.
  at(-1.72, -1, -0.02, Math.PI / 2); for (const x of [-0.82, 0.82]) for (const z of [-0.25, 0.25]) { put("metal", cyl(0.016, 0.016, 0.62, 10), 0x8b8c86, x, 0.31, z); put("rubber", cyl(0.02, 0.022, 0.03, 10), 0x151513, x, 0.015, z); } for (const z of [-0.25, 0.25]) { put("metal", cyl(0.013, 0.013, 1.64, 8), 0x8b8c86, 0, 0.20, z, 0, 0, Math.PI / 2); put("enamel", box(1.86, 0.05, 0.03), 0x8d9384, 0, 0.605, z * 1.06); }
  put("vinyl", rbox(1.40, 0.09, 0.60, 0.028), 0x4f5f54, -0.24, 0.675, 0); put("vinyl", rbox(0.50, 0.09, 0.60, 0.028), 0x4f5f54, 0.70, 0.735, 0, 0, 0, 0.26); { const g = flat(1.72, 0.50, LOW ? 20 : 48, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, (x > 0.42 ? (x - 0.42) * 0.27 : 0) + 0.004 + 0.006 * Math.sin(x * 23 + z * 9) * Math.sin(z * 15 + x * 5) + 0.006); } g.computeVertexNormals(); put("crepe", g, 0xb9bbb2, 0.0, 0.726, 0); }
  put("crepe", cyl(0.055, 0.055, 0.50, 18), 0xb4b6ad, 0.99, 0.80, 0, Math.PI / 2); shade(2.2, 0.95, 0, 0, 0.004, 0.75); solid(1.95, 0.75, 0.62, 0, 0.37, 0); room0();
  // Glass cabinet in the corner, half stocked.
  at(ROOM.x0 + 0.19, -1, -1.58, Math.PI / 2); const cw = 0.86, ch = 1.82, cd = 0.36; for (const s of [-1, 1]) { put("enamel", box(0.02, ch - 0.12, cd), 0x9aa396, s * (cw / 2 - 0.01), ch / 2 + 0.06, 0); for (const z of [-0.15, 0.15]) put("enamel", box(0.03, 0.12, 0.03), 0x9aa396, s * (cw / 2 - 0.03), 0.06, z); } put("enamel", box(cw, ch - 0.12, 0.012), 0x818a7e, 0, ch / 2 + 0.06, -cd / 2 + 0.008); for (const y of [0.12, 0.62, ch]) put("enamel", box(cw, 0.02, cd), 0x9aa396, 0, y, 0); for (const s of [-1, 1]) { put("enamel", box(cw / 2 - 0.006, 0.47, 0.016), 0x9aa396, s * cw / 4, 0.37, cd / 2); put("metal", cyl(0.007, 0.007, 0.07, 8), STEEL, s * 0.05, 0.44, cd / 2 + 0.022); const fx = s * cw / 4; for (const q of [-1, 1]) { put("enamel", box(0.03, 1.17, 0.016), 0x9aa396, fx + q * (cw / 4 - 0.018), 1.225, cd / 2); put("enamel", box(cw / 2 - 0.006, 0.03, 0.016), 0x9aa396, fx, 1.225 + q * 0.57, cd / 2); } put("glass", box(cw / 2 - 0.06, 1.12, 0.004), 0x9fb5ae, fx, 1.225, cd / 2); put("metal", cyl(0.007, 0.007, 0.07, 8), STEEL, s * 0.03, 1.18, cd / 2 + 0.022); }
  const rs = rng(303); for (const y of [0.98, 1.34]) { put("glass", box(cw - 0.05, 0.006, cd - 0.05), 0x9fb5ae, 0, y, -0.01); }
  for (const [y, n] of [[0.63, 7], [0.983, 8], [1.343, 6]]) for (let i = 0; i < n; i++) { const x = -0.36 + i * 0.72 / (n - 1) + (rs() - 0.5) * 0.02, z = -0.06 + rs() * 0.10, q = rs(); if (q < 0.42) { const hgt = 0.09 + rs() * 0.07, rr = 0.020 + rs() * 0.016, c = rs() < 0.5 ? 0x5a3214 : 0x9fb0a4; put(rs() < 0.6 ? "plain" : "plastic", lathe([[0, 0], [rr, 0], [rr, hgt * 0.66], [rr * 0.42, hgt * 0.8], [rr * 0.42, hgt * 0.86]], 14), c, x, y, z); put("plain", cyl(rr * 0.52, rr * 0.52, hgt * 0.16, 12), 0x24231f, x, y + hgt * 0.93, z); const lb = new THREE.CylinderGeometry(rr + 0.0006, rr + 0.0006, hgt * 0.38, 12, 1, true, -1.2, 2.4); put("art", K.artUV(lb, "label"), 0xd8d8d8, x, y + hgt * 0.34, z); } else if (q < 0.8) { const g = new THREE.BoxGeometry(0.075, 0.055 + rs() * 0.05, 0.10); g.computeBoundingBox(); const hh2 = g.boundingBox.max.y; put("art", K.artUV(g, rs() < 0.5 ? "carton" : "gloves"), 0xcfcfcf, x, y + hh2, z, 0, (rs() - 0.5) * 0.3); } else put("steel", rbox(0.09, 0.028, 0.14, 0.008, 2), 0xb0afa8, x, y + 0.014, z, 0, (rs() - 0.5) * 0.4); }
  grime("haze", cw, 1.1, 0, 1.2, cd / 2 + 0.004, 0xa9b4ac, 0.35); grime("prints", 0.3, 0.3, 0.1, 1.15, cd / 2 + 0.005, 0xa9b4ac, 0.5); grime("edge", cw, 0.4, 0, 0.32, cd / 2 + 0.01, BLACK, 0.5, 0, Math.PI); grime("specks", cw, cd, 0, ch + 0.0105, 0, DUST, 0.8, FLAT); shade(1.2, 0.75, 0, 0.05, 0.004, 0.85); solid(cw, ch, cd, 0, ch / 2, 0); room0();
  // Sink in the other corner, the steps of washing over it.
  at(1.38, -1, ROOM.z0); { const g = lathe([[0.001, 0.045], [0.09, 0.048], [0.150, 0.072], [0.182, 0.118], [0.190, 0.150], [0.212, 0.156], [0.224, 0.148], [0.226, 0.130], [0.200, 0.060], [0.140, 0.012], [0.05, 0.0], [0, 0]].reverse(), 40), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 0.226, z = p.getZ(i) / 0.226, e = Math.pow(Math.pow(Math.abs(x), 3.2) + Math.pow(Math.abs(z), 3.2), 1 / 3.2), l = Math.hypot(x, z), k = e > 1e-4 ? l / e : 1; p.setX(i, p.getX(i) * k * 1.12); p.setZ(i, p.getZ(i) * k * 0.88); } g.computeVertexNormals(); put("plain", g, 0xb4b8ad, 0, 0.730, 0.212); put("plain", rbox(0.50, 0.05, 0.09, 0.016), 0xb4b8ad, 0, 0.866, 0.045); } put("metal", cyl(0.02, 0.02, 0.004, 14), 0x55564f, 0, 0.778, 0.22);
  put("plain", lathe([[0.075, 0], [0.06, 0.2], [0.075, 0.6], [0.11, 0.73]], 18), 0xb0b4a9, 0, 0, 0.14); put("metal", pipe([[0, 0.94, 0.03], [0, 1.02, 0.05], [0, 1.08, 0.11], [0, 1.06, 0.18], [0, 1.015, 0.19]], 0.010, 16), STEEL); for (const s of [-1, 1]) { put("metal", cyl(0.012, 0.012, 0.05, 10), STEEL, s * 0.09, 0.95, 0.04); put("metal", box(0.10, 0.010, 0.018), STEEL, s * 0.11, 0.975, 0.055, 0, s * 0.5); } grime("blob", 0.16, 0.14, 0, 0.782, 0.20, RUST, 0.5, FLAT);
  put("plain", box(0.11, 0.21, 0.09), 0xa9ada3, -0.40, 1.34, 0.055); put("plain", box(0.05, 0.02, 0.06), 0x55605a, -0.40, 1.225, 0.07); paper("wash", 0.46, 0.307, 0.04, 1.84, 0, 0.01); put("steel", box(0.30, 0.18, 0.10), 0xaeada6, 0.42, 1.36, 0.055); put("crepe", box(0.22, 0.05, 0.03), 0xc4c5bb, 0.42, 1.25, 0.075, 0.2); shade(0.8, 0.7, 0, 0.18, 0.004, 0.7); solid(0.5, 0.95, 0.42, 0, 0.47, 0.21); room0();
  // Pedal bin and a drip stand, both parked by the wall.
  at(0.72, -1, ROOM.z0 + 0.20); put("enamel", cyl(0.125, 0.115, 0.38, 24), 0x9aa396, 0, 0.21, 0); put("steel", cyl(0.13, 0.13, 0.02, 24), 0xb0afa8, 0, 0.41, 0); put("steel", ball(0.128, 1, 0.28, 1), 0xb0afa8, 0, 0.418, 0); put("metal", box(0.06, 0.012, 0.07), IRON, 0, 0.03, 0.14); shade(0.5, 0.5, 0, 0); solid(0.26, 0.45, 0.26, 0, 0.22, 0); room0();
  at(1.78, -1, -0.95); put("metal", cyl(0.0105, 0.0105, 1.92, 10), STEEL, 0, 1.0, 0); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832; put("metal", pipe([[0, 0.10, 0], [Math.cos(a) * 0.14, 0.075, Math.sin(a) * 0.14], [Math.cos(a) * 0.27, 0.05, Math.sin(a) * 0.27]], 0.010, 8), 0x8b8c86); put("rubber", ball(0.022), 0x111110, Math.cos(a) * 0.27, 0.023, Math.sin(a) * 0.27); } put("metal", pipe([[-0.10, 1.99, 0], [-0.095, 1.95, 0], [0, 1.955, 0], [0.095, 1.95, 0], [0.10, 1.99, 0]], 0.005, 20), STEEL); shade(0.7, 0.7, 0, 0); solid(0.12, 1.9, 0.12, 0, 0.95, 0); room0();
  // A folding screen in the near corner, its cloth gone the colour of weak tea.
  for (const [x, z, ry] of [[1.25, 1.42, 0.30], [1.76, 1.36, -0.42]]) { at(x, -1, z, ry); for (const s of [-1, 1]) put("metal", cyl(0.011, 0.011, 1.72, 8), 0x9b9c94, s * 0.26, 0.86, 0); for (const y of [0.24, 1.70]) put("metal", cyl(0.009, 0.009, 0.52, 8), 0x9b9c94, 0, y, 0, 0, 0, Math.PI / 2); const g = plane(0.50, 1.44, LOW ? 24 : 48, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.013 * Math.sin(p.getX(i) * 105) * (0.7 + 0.3 * Math.sin(p.getX(i) * 31))); g.computeVertexNormals(); const b = g.clone(); { const ix = b.index; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } b.computeVertexNormals(); } put("cloth", g, 0x87907c, 0, 0.97, 0); put("cloth", b, 0x87907c, 0, 0.97, 0); grime("tide", 0.5, 0.5, 0, 0.5, -0.016, BROWN, 0.4, 0, Math.PI, Math.PI); solid(0.54, 1.7, 0.08, 0, 0.85, 0); shade(0.7, 0.35, 0, 0); room0(); }
  // What hangs on the walls.
  at(ROOM.x0, -1, 0.86, Math.PI / 2); paper("veins", 0.50, 0.667, -0.02, 1.98, 0, -0.012); room0();
  at(0.52, -1, ROOM.z0); paper("chart", 0.34, 0.51, 0.02, 2.02, 0, 0.008); room0();
  at(ROOM.x1, -1, -0.95, -Math.PI / 2); paper("cal", 0.30, 0.40, -0.05, 1.86, 0, 0.01); room0();
  at(0.35, -1, ROOM.z1, Math.PI); paper("page", 0.21, 0.297, 0.2, 1.80, 0, 0.02); paper("page2", 0.21, 0.297, -0.08, 1.78, 0, -0.03); put("plain", box(0.086, 0.086, 0.010), 0xb4b3a2, 0.72, 1.32, 0.012); put("plain", box(0.028, 0.045, 0.010), 0xc4c2b0, 0.72, 1.322, 0.019, 0.12); grime("prints", 0.26, 0.28, 0.73, 1.32, 0.0185, SOOT, 0.7); room0();
  // radiator under the window, its pipe running off along the skirting
  at(WIN.cx, -1, ROOM.z0); for (let i = 0; i < 17; i++) put("gloss", rbox(0.05, 0.58, 0.075, 0.018, 2), 0x8f9384, -0.52 + i * 0.065, 0.42, 0.075); put("metal", cyl(0.011, 0.011, 1.9, 8), 0x83867a, 0.35, 0.09, 0.06, 0, 0, Math.PI / 2); solid(1.15, 0.72, 0.14, 0, 0.36, 0.07); shade(1.5, 0.4, 0, 0.09, 0.0045, 0.8); room0();

  // The wall clock, live.
  const ck = K.group(() => { put("plain", cyl(0.155, 0.150, 0.035, 36), 0x23241f, 0, 0, 0, Math.PI / 2); put("art", K.artUV(new THREE.CircleGeometry(0.140, 36), "clock"), 0xffffff, 0, 0, 0.0185); });
  const hand = (len, w, hex) => { const g2 = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.003), new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5 })); g2.position.z = 0.022; m.position.y = len / 2 - 0.015; g2.add(m); ck.add(g2); return g2; };
  const hhd = hand(0.078, 0.010, 0x161616), mh = hand(0.115, 0.007, 0x161616), sh = hand(0.12, 0.0024, 0x7a2a1e), now = new Date(); hhd.rotation.z = -((now.getHours() % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2; mh.rotation.z = -now.getMinutes() / 60 * Math.PI * 2;
  ck.position.set(ROOM.x0 + 0.02, 1.12, -0.36); ck.rotation.y = Math.PI / 2; ck.traverse((o) => { o.userData.noCollide = true; o.castShadow = false; }); add(ck); out.clockSec = sh;
  return out;
}

// The blood-draw chair: a deep vinyl seat and a padded board for the arm that
// swings across in front, set for the right arm. Patient faces −x.
const ARM_TOP = -0.150;                                      // the board's face, world height
function buildChair(K, { board = true } = {}) {
  const { rbox, box, cyl, put, at, room0, solid, grime, shade, pipe, FLAT, BLACK } = K, V = 0x6f4a2e, FR = 0x8d938a;
  at(CHAIR.x, -1, CHAIR.z, -Math.PI / 2);                    // local +z is the way the chair faces
  put("vinyl", rbox(0.52, 0.12, 0.50, 0.040, 4), V, 0, 0.445, 0.02); put("vinyl", rbox(0.50, 0.70, 0.11, 0.040, 4), V, 0, 0.84, -0.245, -0.16); put("vinyl", rbox(0.36, 0.17, 0.09, 0.036, 4), V, 0, 1.285, -0.312, -0.12);
  for (const x of [-0.17, 0, 0.17]) grime("edge", 0.62, 0.05, x, 0.86, -0.180, BLACK, 0.45, -0.16, Math.PI / 2);
  grime("blob", 0.44, 0.44, 0, 0.5065, 0.03, BLACK, 0.42, FLAT); grime("smear", 0.42, 0.42, 0, 0.5068, 0.02, 0xb99a78, 0.35, FLAT);
  put("enamel", box(0.44, 0.05, 0.44), FR, 0, 0.36, 0); for (const s of [-1, 1]) { put("metal", pipe([[s * 0.24, 0.02, 0.26], [s * 0.24, 0.05, 0.22], [s * 0.24, 0.34, 0.0], [s * 0.24, 0.36, -0.2]], 0.014, 18), FR); put("metal", pipe([[s * 0.24, 0.02, -0.30], [s * 0.24, 0.06, -0.26], [s * 0.24, 0.34, 0.02]], 0.014, 14), FR); for (const z of [0.27, -0.31]) put("rubber", cyl(0.018, 0.020, 0.025, 10), 0x131312, s * 0.24, 0.012, z); put("metal", pipe([[s * 0.20, 0.38, -0.21], [s * 0.20, 0.8, -0.32], [s * 0.20, 1.20, -0.385]], 0.012, 12), FR); }
  put("metal", cyl(0.010, 0.010, 0.48, 8), FR, 0, 0.12, -0.22, 0, 0, Math.PI / 2);
  // plain left rest (the patient's left is local +x)
  put("metal", pipe([[0.30, 0.36, -0.14], [0.315, 0.60, -0.14], [0.315, 0.66, -0.10]], 0.012, 12), FR); put("vinyl", rbox(0.10, 0.055, 0.42, 0.022, 3), V, 0.315, 0.695, 0.02);
  // the arm board
  if (board) {
    const h = ARM_TOP + 1; put("metal", pipe([[-0.29, 0.36, -0.16], [-0.31, 0.56, -0.15], [-0.31, h - 0.10, -0.08], [-0.29, h - 0.075, 0.08]], 0.014, 18), FR); put("steel", box(0.12, 0.012, 0.44), 0xa9a8a0, -0.285, h - 0.066, 0.26);
    put("vinyl", rbox(0.185, 0.058, 0.62, 0.024, 4), V, -0.285, h - 0.029, 0.29); grime("blob", 0.15, 0.50, -0.285, h + 0.0012, 0.28, BLACK, 0.35, FLAT); grime("smear", 0.17, 0.4, -0.285, h + 0.0015, 0.32, 0xb99a78, 0.4, FLAT);
  } else put("vinyl", rbox(0.10, 0.055, 0.42, 0.022, 3), V, -0.315, 0.695, 0.02);
  shade(0.95, 1.0, 0, 0, 0.004, 0.85); solid(0.80, 1.1, 0.72, 0, 0.55, -0.02); room0();
}

// The trolley: two steel shelves on rubber wheels, and everything on it that
// is not itself a player in the scene. Returns the tray's world frame.
const TROLLEY_H = 0.86;
function buildTrolley(scene, K, { x, z, ry = 0, rung }) {
  const { LOW, box, rbox, plane, flat, cyl, ball, ring, lathe, pipe, artUV, put, at, room0, solid, grime, shade, FLAT, BLACK } = K, S = 0xb2b2ab, W = 0.66, D = 0.44, H = TROLLEY_H;
  at(x, -1, z, ry);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { put("metal", cyl(0.0105, 0.0105, H - 0.08, 12), S, sx * (W / 2 - 0.012), 0.08 + (H - 0.08) / 2 + 0.02, sz * (D / 2 - 0.012)); put("metal", box(0.03, 0.05, 0.035), 0x7c7d77, sx * (W / 2 - 0.012), 0.075, sz * (D / 2 - 0.012)); put("rubber", cyl(0.034, 0.034, 0.018, 18), 0x161614, sx * (W / 2 - 0.012), 0.034, sz * (D / 2 - 0.012), 0, 0.5 * sx, Math.PI / 2); put("metal", ball(0.013), S, sx * (W / 2 - 0.012), H + 0.022, sz * (D / 2 - 0.012)); }
  for (const y of [0.30, H - 0.006]) { put("steel", box(W - 0.02, 0.012, D - 0.02), 0xffffff, 0, y, 0); for (const s of [-1, 1]) { put("steel", box(W - 0.02, 0.026, 0.004), 0xe8e8e2, 0, y - 0.004, s * (D / 2 - 0.010)); put("steel", box(0.004, 0.026, D - 0.02), 0xe8e8e2, s * (W / 2 - 0.010), y - 0.004, 0); } }
  for (const [y, sides] of [[H + 0.022, "blr"], [0.36, "blr"]]) { put("metal", cyl(0.005, 0.005, W - 0.03, 8), S, 0, y, -(D / 2 - 0.012), 0, 0, Math.PI / 2); for (const s of [-1, 1]) if (sides) put("metal", cyl(0.005, 0.005, D - 0.03, 8), S, s * (W / 2 - 0.012), y, 0, Math.PI / 2); }
  grime("scratch", W - 0.06, D - 0.06, 0, H + 0.0006, 0, 0x3b3c38, 0.4, FLAT); grime("ring", 0.12, 0.11, 0.24, H + 0.0008, 0.13, 0x3b3c38, 0.5, FLAT);
  // lower shelf: gloves, cartons, a folded blanket
  { const g = new THREE.BoxGeometry(0.24, 0.10, 0.125); put("art", artUV(g, "gloves"), 0xd6d6d6, -0.16, 0.357, 0.05, 0, 0.12); const c = new THREE.BoxGeometry(0.15, 0.09, 0.11); put("art", artUV(c, "carton"), 0xc9c9c9, 0.07, 0.352, -0.06, 0, -0.2); put("cloth", rbox(0.20, 0.07, 0.26, 0.022), 0x6d8076, 0.20, 0.343, 0.05, 0, 0.06); }
  // sharps bin, hung off the end rail where a hand can find it without looking
  put("plastic", lathe([[0, 0], [0.058, 0], [0.072, 0.17], [0.074, 0.178]], 24), 0xb98d1c, -W / 2 - 0.085, H - 0.22, 0.02); put("plastic", lathe([[0.077, 0], [0.079, 0.012], [0.06, 0.03], [0.03, 0.034], [0, 0.034]], 24), 0x7a2f22, -W / 2 - 0.085, H - 0.046, 0.02); put("plain", box(0.045, 0.004, 0.02), 0x0d0a08, -W / 2 - 0.085, H - 0.0105, 0.02); put("metal", box(0.02, 0.05, 0.10), S, -W / 2 - 0.012, H - 0.10, 0.02); { const g = new THREE.CylinderGeometry(0.0725, 0.0660, 0.075, 16, 1, true, -0.55, 1.1); put("art", artUV(g, "sharps"), 0xffffff, -W / 2 - 0.085, H - 0.125, 0.0205); }
  // top: a green towel under the tray, spirit bottle, jar of cotton, ampoules
  { const g = flat(0.40, 0.31, 22, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i); p.setY(i, 0.0015 + 0.0016 * Math.max(0, Math.sin(a * 41 + b * 12)) + 0.0012 * Math.max(0, Math.sin(b * 52 - a * 9)) + (Math.abs(a) < 0.004 || Math.abs(b - 0.03) < 0.004 ? 0.0018 : 0)); } g.computeVertexNormals(); put("cloth", g, 0x5f7d70, -0.045, H, 0.015, 0, 0.03); }
  // the instrument tray, rolled rim, with a sheet of crêpe in it
  const tw = 0.30, td = 0.20, ty = H + 0.0068; at(x, -1, z, ry); { const rim = (o, y) => { const h = tw / 2 + o, k = td / 2 + o, c = 0.022, pts = []; for (const [cx, cz, a0] of [[h - c, k - c, 0], [-(h - c), k - c, 1], [-(h - c), -(k - c), 2], [h - c, -(k - c), 3]]) for (let i = 0; i <= 4; i++) { const a = (a0 + i / 4) * Math.PI / 2; pts.push([cx + Math.cos(a) * c, y, cz + Math.sin(a) * c]); } return pts; }; const rows = [rim(-0.012, 0.0), rim(-0.004, 0.003), rim(0.002, 0.018), rim(0.008, 0.021), rim(0.010, 0.018)], pos = [], uv = [], idx = [], n = rows[0].length; rows.forEach((R) => R.forEach((q) => { pos.push(...q); uv.push(q[0], q[2] + q[1]); })); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d2 = b + n; idx.push(a, b, c, b, d2, c); } const c0 = pos.length / 3; pos.push(0, 0, 0); uv.push(0, 0); for (let i = 0; i < n; i++) idx.push(c0, (i + 1) % n, i); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const f = g.clone(), ix = f.index; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } f.computeVertexNormals(); put("steel", g, 0xffffff, -0.045, ty, 0.015); put("steel", f, 0xffffff, -0.045, ty, 0.015); }
  { const g = flat(tw - 0.035, td - 0.035, LOW ? 12 : 30, LOW ? 8 : 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i), e = Math.max(Math.abs(a) / 0.1325, Math.abs(b) / 0.0825); p.setY(i, 0.0014 + 0.0008 * Math.sin(a * 70 + b * 31) * Math.sin(b * 83) + (e > 0.9 ? (e - 0.9) * 0.022 : 0)); } g.computeVertexNormals(); put("crepe", g, 0x9ea39a, -0.045, ty + 0.001, 0.015, 0, 0.012); }
  shade(0.40, 0.30, -0.045, 0.015, H + 0.0032, 0.5);
  // spirit bottle
  put("plastic", lathe([[0, 0], [0.030, 0], [0.032, 0.004], [0.032, 0.105], [0.026, 0.122], [0.012, 0.130], [0.012, 0.140]], 24), 0xaab3b0, 0.265, H, -0.12); put("plain", lathe([[0.0145, 0], [0.0145, 0.018], [0.006, 0.024], [0.0032, 0.040], [0, 0.040]], 18), 0x7a2f22, 0.265, H + 0.136, -0.12); { const g = new THREE.CylinderGeometry(0.0326, 0.0326, 0.072, 20, 1, true, -1.3, 2.6); put("art", artUV(g, "bottle"), 0xe4e4e4, 0.265, H + 0.058, -0.12); } shade(0.11, 0.11, 0.265, -0.12, H + 0.0012, 0.8);
  // glass jar of cotton, steel lid
  put("glass", lathe([[0, 0.002], [0.040, 0.002], [0.042, 0.006], [0.042, 0.080], [0.040, 0.085]], 26), 0xc9d8d2, 0.175, H, -0.155); put("steel", lathe([[0.043, 0], [0.044, 0.010], [0.034, 0.018], [0.008, 0.021], [0.008, 0.030], [0.011, 0.036], [0, 0.038]], 24), 0xe0e0da, 0.175, H + 0.083, -0.155); const rq = rng(88); for (let i = 0; i < (LOW ? 9 : 17); i++) { const a = rq() * 6.3, q = rq() * 0.024; put("cloth", lumpy(0.0145, LOW ? 6 : 9, i), 0xd9dad3, 0.175 + Math.cos(a) * q, H + 0.016 + (i % 4) * 0.0165, -0.155 + Math.sin(a) * q); } shade(0.13, 0.13, 0.175, -0.155, H + 0.0012, 0.8);
  // ampoules in their moulded tray: some amber, some clear, one used
  at(x, -1, z, ry); put("plastic", rbox(0.125, 0.014, 0.070, 0.004, 2), 0xb9bdb6, -0.255, H + 0.0075, -0.145, 0, 0.0); for (let i = 0; i < 8; i++) { const ax = -0.302 + i * 0.0134, amber = i % 3 !== 1, g = lathe([[0, 0], [0.0050, 0.0006], [0.0052, 0.002], [0.0052, 0.030], [0.0020, 0.0345], [0.0019, 0.0375], [0.0031, 0.043], [0.0027, 0.049], [0, 0.0515]], 14); if (i === 5) continue; put("glass", g, amber ? 0x8a4a12 : 0xc4d4d0, ax, H + 0.010, -0.145 + (i % 2) * 0.006, 0.02 * (i % 3), 0, 0.03 * ((i % 4) - 1.5)); put("plain", cyl(0.0045, 0.0045, 0.022, 10), amber ? 0x4a2408 : 0x9fb0ac, ax, H + 0.0225, -0.145 + (i % 2) * 0.006); put("plain", cyl(0.0054, 0.0054, 0.0011, 12, true), 0x3d6f9c, ax, H + 0.040, -0.145 + (i % 2) * 0.006); }
  // kidney dish
  { const n = LOW ? 18 : 34, rows = [[0.62, 0.001], [0.9, 0.002], [1, 0.012], [1.10, 0.034], [1.14, 0.035]], pos = [], uv = [], idx = []; for (const [k, y] of rows) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, c = Math.cos(a), s = Math.sin(a); pos.push(c * 0.062 * k, y, s * 0.036 * k + 0.018 * (1 - c * c) - 0.012); uv.push(c * 0.06, s * 0.04 + y); } for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); } const c0 = pos.length / 3; pos.push(0, 0.001, 0.004); uv.push(0, 0); for (let i = 0; i < n; i++) idx.push(c0, (i + 1) % n, i); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const f = g.clone(), ix = f.index; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } f.computeVertexNormals(); for (const q of [g, f]) put("steel", q, 0xffffff, 0.225, H + 0.001, 0.055, 0, 1.35); shade(0.13, 0.15, 0.225, 0.055, H + 0.0012, 0.7); }
  shade(0.95, 0.75, 0, 0, 0.004, 0.8); solid(W + 0.06, H, D + 0.02, 0, H / 2, 0); room0();
  // World frame of the tray's paper: place(u, v) in metres from its centre.
  const M = new THREE.Matrix4().makeRotationY(ry).setPosition(x, -1 + ty + 0.0030, z), yaw = ry;
  return { M, yaw, top: -1 + H, place: (u, v, h = 0) => new THREE.Vector3(-0.045 + u, h, 0.015 + v).applyMatrix4(M), dish: new THREE.Vector3(0.225, 0.012, 0.055).applyMatrix4(M), bin: new THREE.Vector3(-W / 2 - 0.085, 0.02, 0.02).applyMatrix4(M) };
}
// A ball of something soft: cotton, never round.
function lumpy(R, n, seed = 0) {
  const g = new THREE.SphereGeometry(R, n + 3, n), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const q = v.clone().normalize(), k = 1 + 0.14 * Math.sin(q.x * 5 + seed) * Math.sin(q.y * 6 + seed * 2) + 0.08 * Math.sin(q.z * 9 + q.x * 7 + seed); p.setXYZ(i, v.x * k, v.y * k * 0.92, v.z * k); }
  g.computeVertexNormals(); return g;
}

// The examination lamp: iron base, chrome stem, a bell of old enamel. It is
// the scene's one shadow light, and it is pointed at what matters.
function buildLamp(scene, K, { base, head, aim, power = 9, map }) {
  const { LOW, cyl, lathe, pipe, put, at, room0, solid, shade, grime } = K, FR = 0x9b9d96;
  at(base.x, -1, base.z); put("enamel", lathe([[0, 0.055], [0.035, 0.052], [0.06, 0.035], [0.15, 0.018], [0.155, 0]].reverse(), 28), 0x59635a, 0, 0, 0); shade(0.5, 0.5, 0, 0, 0.004, 0.8); solid(0.2, 1.4, 0.2, 0, 0.7, 0); room0();
  const H = new THREE.Vector3(head.x, head.y, head.z), A = new THREE.Vector3(aim.x, aim.y, aim.z), dir = A.clone().sub(H).normalize(), neck = H.clone().addScaledVector(dir, -0.15), y1 = 0.30;
  put("metal", cyl(0.0095, 0.0095, y1 + 0.96, 12), FR, base.x, -1 + 0.04 + (y1 + 0.96) / 2, base.z); put("metal", cyl(0.014, 0.014, 0.06, 12), 0x3b3d3a, base.x, y1 - 0.04, base.z);
  const up = new THREE.Vector3(base.x, y1, base.z), top = Math.max(neck.y, H.y) + 0.16, mid = up.clone().lerp(neck, 0.45); mid.y = top;
  put("metal", pipe([[up.x, up.y, up.z], [up.x, up.y + 0.25, up.z], [lerp(up.x, neck.x, 0.18), top - 0.08, lerp(up.z, neck.z, 0.18)], [mid.x, top, mid.z], [neck.x - dir.x * 0.10, neck.y - dir.y * 0.10, neck.z - dir.z * 0.10], [neck.x, neck.y, neck.z]], 0.0068, 40), 0x6f716b);
  // The bell, opening along `dir`.
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir), e = new THREE.Euler().setFromQuaternion(q, "YXZ");
  put("enamel", lathe([[0.076, -0.055], [0.070, -0.040], [0.046, 0.030], [0.026, 0.062], [0.020, 0.10], [0, 0.104]], 30), 0x5d6a60, H.x, H.y, H.z, e.x, e.y, e.z);
  const inner = lathe([[0.024, 0.052], [0.044, 0.028], [0.068, -0.040], [0.0745, -0.0548]], 30); put("glow", inner, 0x6e6a58, H.x, H.y, H.z, e.x, e.y, e.z);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff4dc, toneMapped: false })); bulb.position.copy(H).addScaledVector(dir, 0.004); bulb.userData.noCollide = true; scene.add(bulb);
  const L = new THREE.SpotLight(0xfff0d2, power, 4.2, 0.62, 0.75, 1.5); L.position.copy(H).addScaledVector(dir, 0.03); L.target.position.copy(A); L.castShadow = true;
  L.shadow.mapSize.set(map, map); L.shadow.camera.near = 0.12; L.shadow.camera.far = 2.6; L.shadow.bias = -0.0009; L.shadow.normalBias = 0.004; L.shadow.radius = 3; L.shadow.autoUpdate = false; L.shadow.needsUpdate = true;
  scene.add(L, L.target);
  return { light: L, bulb };
}

// ---------- The sharp things ----------
// A 2 ml syringe, true size. Local +Y runs from the flange to the needle's
// point; the origin is at the flange. `draw(k)` pulls the plunger (0..1 = 2 ml).
const SYR = { len: 0.062, tip: 0.0705, needle0: 0.0830, point: 0.1130, rO: 0.0051, rI: 0.0044, cap: 0.120, end: -0.0225 };
function makeSyringe(K, { cap = true, art } = {}) {
  const LOW = K.LOW, n = LOW ? 18 : 36, G = new THREE.Group(), { lathe, cyl, box } = K, S = SYR;
  const add = (geo, mat, order = 0, parent = G) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.castShadow = true; m.userData.noCollide = m.userData.noPick = true; parent.add(m); return m; };
  const L2 = (pts) => new THREE.LatheGeometry(pts.map(([q, y]) => new THREE.Vector2(q, y)), n);
  // barrel: outside wall, shoulder, luer; inner wall for the double edge
  const flange = (() => { const s = new THREE.Shape(), a = 0.0112, b = 0.0072; s.moveTo(a, 0); for (let i = 1; i <= 24; i++) { const t = i / 24 * 6.2832; s.lineTo(a * Math.sign(Math.cos(t)) * Math.pow(Math.abs(Math.cos(t)), 0.62), b * Math.sign(Math.sin(t)) * Math.pow(Math.abs(Math.sin(t)), 0.8)); } return new THREE.ExtrudeGeometry(s, { depth: 0.0011, bevelEnabled: true, bevelSize: 0.0003, bevelThickness: 0.0003, bevelSegments: 1 }).rotateX(-Math.PI / 2).translate(0, -0.0008, 0); })();
  const outer = L2([[S.rO, 0], [S.rO, S.len - 0.0008], [S.rO - 0.0008, S.len], [0.0028, S.len + 0.0012], [0.0024, S.len + 0.0018], [0.0021, S.tip + 0.001]]), inner = L2([[S.rI, 0.0005], [S.rI, S.len - 0.0014], [0.001, S.len - 0.0004]]);
  const strip = (g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!/^(position|normal)$/.test(k)) q.deleteAttribute(k); return q; };
  const plastic = clearMaterial({ color: 0x8d9a9d, base: 0.05, edge: 0.72, pow: 2.3, rough: 0.14, env: 0.9 });
  const barrel = add(mergeGeometries([strip(outer), strip(inner), strip(flange)]), plastic, 5);
  barrel.userData.ssaoSkip = true;
  // printed scale
  const gr = new THREE.CylinderGeometry(S.rO + 0.00006, S.rO + 0.00006, S.len - 0.003, n, 1, true, -1.15, 2.3); K.artUV(gr, "grad");
  const print = add(gr, new THREE.MeshBasicMaterial({ map: art, transparent: true, depthWrite: false, color: 0x5a5a5a, side: THREE.FrontSide }), 6); print.position.y = S.len / 2; print.castShadow = false; print.userData.ssaoSkip = true;
  // liquid, a hair inside the wall; its height is set by draw()
  const liqMat = clearMaterial({ color: 0xc8dce0, base: 0.24, edge: 0.55, pow: 1.4, rough: 0.05, env: 1.0 }), liqGeo = L2([[0, 0], [S.rI - 0.00012, 0], [S.rI - 0.00012, 1], [0, 1]]);
  const liquid = add(liqGeo, liqMat, 3); liquid.visible = false; liquid.castShadow = false; liquid.userData.ssaoSkip = true;
  const airMat = clearMaterial({ color: 0xf2f8fa, base: 0.10, edge: 0.95, pow: 1.1, rough: 0.05 }), bubbles = [];
  for (let i = 0; i < 5; i++) { const b = add(new THREE.SphereGeometry(0.0011 - i * 0.00015, 10, 8), airMat, 4); b.visible = false; b.castShadow = false; b.userData.ssaoSkip = true; bubbles.push(b); }
  // plunger: a cross-ribbed rod, thumb plate, black rubber with two sealing rings
  const plunger = new THREE.Group(); G.add(plunger);
  const paint = (g, hex) => { const q = strip(g), c = new THREE.Color(hex), a = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } q.setAttribute("color", new THREE.BufferAttribute(a, 3)); return q; };
  const L0 = S.len - 0.0075, white = 0x9fabae, rod = [box(0.0066, L0 + 0.020, 0.0011).translate(0, L0 / 2 - 0.0105, 0), box(0.0011, L0 + 0.020, 0.0066).translate(0, L0 / 2 - 0.0105, 0), L2([[0, -0.0225], [0.0062, -0.0225], [0.0066, -0.0220], [0.0066, -0.0209], [0.0060, -0.0204], [0, -0.0204]]), L2([[0, L0 - 0.0005], [0.0036, L0 - 0.0005], [0.0036, L0 + 0.0006], [0, L0 + 0.0006]])];
  add(mergeGeometries(rod.map((g) => paint(g, white))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 0.6 }), 0, plunger);
  add(L2([[0, L0], [0.0040, L0], [S.rI + 0.00005, L0 + 0.0006], [S.rI + 0.00005, L0 + 0.0016], [0.0039, L0 + 0.0022], [0.0039, L0 + 0.0038], [S.rI + 0.00005, L0 + 0.0044], [S.rI + 0.00005, L0 + 0.0054], [0.0041, L0 + 0.0060], [0, L0 + 0.0074]]), new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.5, envMapIntensity: 0.5 }), 0, plunger);
  // hub (orange-black gauge colour is a real one: black = 0.7 mm) and the needle
  const hubPts = [[0.0022, S.tip - 0.0052], [0.0034, S.tip - 0.0050], [0.0034, S.tip - 0.0036], [0.0030, S.tip - 0.0032], [0.0026, S.needle0 - 0.0045], [0.0013, S.needle0 - 0.0010], [0.0006, S.needle0 + 0.0002], [0, S.needle0 + 0.0002]];
  const hub = [L2(hubPts)]; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; hub.push(box(0.0011, 0.0065, 0.0010).translate(0.0030, S.tip + 0.0015, 0).rotateY(a)); }
  add(mergeGeometries(hub.map(strip)), new THREE.MeshStandardMaterial({ color: 0x23282b, roughness: 0.35, envMapIntensity: 0.7 }), 0);
  // The tube is cut on the slant: the last ring of vertices leans.
  const nr = 0.00036, ng = new THREE.CylinderGeometry(nr, nr, S.point - S.needle0, 12, 12, true).translate(0, (S.point + S.needle0) / 2, 0), np = ng.attributes.position;
  for (let i = 0; i < np.count; i++) if (np.getY(i) > S.point - 0.0001) np.setY(i, S.point - (1 + np.getX(i) / nr) * 0.0011);
  ng.computeVertexNormals(); const steel = new THREE.MeshStandardMaterial({ color: 0xd9dcdc, roughness: 0.22, metalness: 0.95, envMapIntensity: 2.2, side: THREE.DoubleSide });
  const needle = add(ng, steel, 0);
  // bead of liquid that comes to the point when the air is out
  const bead = add(new THREE.SphereGeometry(0.0011, 14, 10).scale(1, 1.18, 1), clearMaterial({ color: 0xe6f4f6, base: 0.30, edge: 0.95, pow: 1.3, rough: 0.02, env: 1.8 }), 7); bead.position.y = S.point; bead.visible = false; bead.castShadow = false; bead.userData.ssaoSkip = true;
  // cap: a long clear sheath with ribs at its foot
  const capG = new THREE.Group(); G.add(capG);
  const cg = [strip(L2([[0.0041, S.tip - 0.0030], [0.0041, S.tip + 0.012], [0.0034, S.tip + 0.014], [0.0027, S.cap - 0.002], [0.0019, S.cap], [0, S.cap + 0.0002]]))]; for (let i = 0; i < 6; i++) cg.push(strip(box(0.0007, 0.013, 0.0008).translate(0.0043, S.tip + 0.004, 0).rotateY(i / 6 * 6.2832)));
  const capM = add(mergeGeometries(cg), clearMaterial({ color: 0x93a5ab, base: 0.12, edge: 0.74, pow: 1.9, rough: 0.2, env: 0.8 }), 7, capG); capM.userData.ssaoSkip = true; capG.visible = cap;
  let vol = 0;
  const draw = (k, air = 0) => {      // k: 0 = empty, 1 = 2 ml; air: metres of air above the liquid
    vol = k; const y = -k * 0.0427; plunger.position.y = y;
    const top = S.len - 0.0005, face = L0 + 0.0072 + y, h = Math.max(0, top - air - face);
    liquid.visible = h > 0.0006; liquid.scale.y = Math.max(1e-4, h); liquid.position.y = face;
  };
  draw(0);
  return { group: G, plunger, liquid, bubbles, needle, bead, cap: capG, barrel, draw, get vol() { return vol; }, plateY: () => S.end + plunger.position.y };
}

// The same syringe as it comes: heat-sealed between paper and clear film.
function makePouch(K, art) {
  const LOW = K.LOW, G = new THREE.Group(), s = makeSyringe(K, { cap: true, art }), W = 0.050, L = 0.172;
  // Lying along +X in its pouch, print side up; +Y is up out of the paper.
  s.group.rotation.z = -Math.PI / 2; s.group.rotation.x = 0; s.group.position.set(-0.052, 0.0072, 0); s.group.rotation.order = "YXZ"; G.add(s.group);
  s.barrel.parent.rotateOnAxis(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const curl = (x) => 0.0030 * Math.pow(Math.abs(x) / (L / 2), 3), nx = LOW ? 30 : 64, nz = LOW ? 12 : 26;
  const sheet = (fn) => { const g = new THREE.PlaneGeometry(L, W, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, fn(p.getX(i), p.getZ(i))); g.computeVertexNormals(); return g; };
  const add = (geo, mat, order, side) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.castShadow = side === "paper"; m.receiveShadow = true; m.userData.noCollide = m.userData.noPick = true; if (side !== "paper") m.userData.ssaoSkip = true; G.add(m); return m; };
  const paperY = (x, z) => curl(x) + 0.0003 * Math.sin(x * 160 + z * 40);
  const pg = K.artUV(sheet(paperY), "pouch"); const back = pg.clone(); { const ix = back.index; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } const p = back.attributes.position, u = back.attributes.uv, [a, , c] = ART.pouch; for (let i = 0; i < p.count; i++) { p.setY(i, p.getY(i) - 0.0002); u.setX(i, a + c - u.getX(i)); } back.computeVertexNormals(); }
  const pm = new THREE.MeshStandardMaterial({ map: art, roughness: 0.85, envMapIntensity: 0.25 });
  // Inside face: blank paper with the print showing through; outside: the print.
  const blank = pg.clone(); { const u = blank.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5625 + 0.435 * 0.62 + 0.004 * (i % 3), 1 - 0.6335); }
  const cg = []; for (const [g, h] of [[blank, 0xb9c0be], [back, 0xc8ccca]]) { const q = g.toNonIndexed(), c = new THREE.Color(h), a = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } q.setAttribute("color", new THREE.BufferAttribute(a, 3)); cg.push(q); }
  pm.vertexColors = true; add(mergeGeometries(cg), pm, 0, "paper");
  // Film: a tent over the syringe, pulled into creases toward the seals.
  const prof = (x) => { const y = x + 0.052; return y < -0.026 ? 0 : y < -0.018 ? 0.0145 : y < -0.002 ? 0.011 : y < 0.003 ? 0.0150 : y < 0.062 ? 0.0132 : y < 0.12 ? 0.0118 : 0; };
  const film = sheet((x, z) => { let h = 0; for (let i = -4; i <= 4; i++) h = Math.max(h, prof(x + i * 0.004) * (1 - Math.abs(i) * 0.10)); const a = Math.abs(z) / (W / 2 - 0.004), t = Math.max(0, 1 - Math.max(0, a - 0.17) / 0.83), e = Math.max(0, 1 - Math.max(0, Math.abs(x) - 0.066) / 0.013); const w = Math.sin(x * 310 + z * 520) * Math.sin(z * 260 - x * 90) + 0.6 * Math.sin(x * 760 - z * 330); return paperY(x, z) + 0.0004 + h * Math.pow(t, 1.25) * e + 0.00042 * w * Math.min(1, t * 2.2) * e * (1 - 0.5 * t); });
  add(film, clearMaterial({ color: 0xb4c2c8, base: 0.02, edge: 0.34, pow: 2.0, rough: 0.12, env: 0.9, side: THREE.DoubleSide }), 8, "film");
  // knurled heat seals round the edge
  const seal = []; const sw = 0.0055; for (const z of [-1, 1]) seal.push(K.box(L, 0.0006, sw).translate(0, 0.0014, z * (W / 2 - sw / 2))); for (const x of [-1, 1]) seal.push(K.box(0.012, 0.0006, W).translate(x * (L / 2 - 0.006), 0.0032, 0));
  const sg = mergeGeometries(seal.map((g) => { const q = g.toNonIndexed(); q.deleteAttribute("uv"); return q; })); { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) > 0.07) p.setY(i, p.getY(i) - 0.0018 + curl(p.getX(i)) * 0.6); } add(sg, new THREE.MeshStandardMaterial({ color: 0xb9ccd8, transparent: true, opacity: 0.34, roughness: 0.35, depthWrite: false, envMapIntensity: 0.8 }), 9, "film");
  return { group: G, syringe: s, W, L };
}

// A 10 ml vial: glass, grey stopper, crimped cap, label. Origin at its base, +Y up.
function makeVial(K, art) {
  const n = K.LOW ? 18 : 34, G = new THREE.Group(), L2 = (p) => new THREE.LatheGeometry(p.map(([q, y]) => new THREE.Vector2(q, y)), n);
  const add = (g, m, o = 0) => { const q = new THREE.Mesh(g, m); q.renderOrder = o; q.castShadow = true; q.userData.noCollide = q.userData.noPick = true; G.add(q); return q; };
  const liq = add(L2([[0, 0.0012], [0.0100, 0.0012], [0.0102, 0.0022], [0.0102, 0.0240], [0, 0.0240]]), clearMaterial({ color: 0xc8dce0, base: 0.26, edge: 0.6, pow: 1.4, rough: 0.05 }), 2); liq.castShadow = false; liq.userData.ssaoSkip = true;
  const gl = add(L2([[0, 0], [0.0102, 0], [0.0112, 0.0012], [0.0112, 0.0320], [0.0098, 0.0350], [0.0064, 0.0372], [0.0060, 0.0400], [0.0078, 0.0412], [0.0078, 0.0440]]), clearMaterial({ color: 0xd3e2de, base: 0.09, edge: 0.85, pow: 2.0, rough: 0.05, env: 1.5 }), 4); gl.userData.ssaoSkip = true;
  add(L2([[0.0081, 0.0402], [0.0083, 0.0406], [0.0083, 0.0462], [0.0078, 0.0468], [0.0036, 0.0468]]), new THREE.MeshStandardMaterial({ color: 0xaeb4b6, roughness: 0.3, metalness: 0.9, envMapIntensity: 1.3 }));
  add(L2([[0.0038, 0.0464], [0.0036, 0.0470], [0, 0.0471]]), new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.8 }));
  const lb = new THREE.CylinderGeometry(0.01135, 0.01135, 0.020, n, 1, true, -2.2, 4.4); K.artUV(lb, "label"); const l = add(lb, new THREE.MeshStandardMaterial({ map: art, roughness: 0.6, envMapIntensity: 0.3 }), 0); l.position.y = 0.0165;
  return { group: G, liquid: liq };
}
// Alcohol wipe in the fingers; a ball of cotton; the round plaster.
function makeSwab(K) { const g = new THREE.BoxGeometry(0.030, 0.0032, 0.028, 8, 2, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) * (1 - 0.45 * Math.pow(Math.max(Math.abs(x) / 0.015, Math.abs(z) / 0.014), 4)) + 0.0011 * Math.sin(x * 330) * Math.cos(z * 270) + 0.022 * x * x / 0.03); } g.computeVertexNormals(); const m = new THREE.Mesh(g, K.surf("cloth", { color: 0xe4e8e6, vertexColors: false, roughness: 0.75 })); m.castShadow = true; m.userData.noCollide = true; return m; }
function makeCotton(K) { const m = new THREE.Mesh(lumpy(0.0095, K.LOW ? 9 : 16, 3), K.surf("cloth", { color: 0xe6e6e0, vertexColors: false })); m.castShadow = true; m.userData.noCollide = true; return m; }

// ---------- Hands ----------
// The shared hand is a palm and fifteen capsules: right at arm's length, a
// string of beads at the distance a needle is watched from. This is one skin
// over the same joints: a distance field round the bones, meshed once, and
// weighted so that every curl written for the old hand still works.
const _HANDS = {};
function bakeHand(hand, low) {
  const u = hand.userData, tr = u.thumb[0].parent, side = Math.sign(tr.position.x) || 1, key = side + (low ? "l" : "h"); if (_HANDS[key]) return _HANDS[key];
  // the pose it is meshed in: fingers nearly straight and well apart
  const keep = [tr.rotation.clone()], fan = [0.17, 0.05, -0.065, -0.20];
  u.setCurl(0, 0, 0); for (const f of u.fingers) { const i = u.fingers.indexOf(f); keep.push(f.seg.map((x) => x.rotation.clone())); f.seg[0].rotation.set(0.10, 0, side * fan[i]); f.seg[1].rotation.set(0.12, 0, 0); f.seg[2].rotation.set(0.06, 0, 0); }
  const kt = u.thumb.map((x) => x.rotation.clone()); tr.rotation.set(-0.30, side * -0.55, side * 0.72); u.thumb[0].rotation.set(0.16, 0, 0); u.thumb[1].rotation.set(0.10, 0, 0);
  hand.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(hand.matrixWorld).invert(), rel = (o) => new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), bones = [hand]; u.fingers.forEach((f) => bones.push(...f.seg)); bones.push(u.thumb[0], u.thumb[1]);
  const mats = bones.map((b) => (b === hand ? new THREE.Matrix4() : rel(b))), org = mats.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
  const end = (i, l) => new THREE.Vector3(0, -l, 0).applyMatrix4(mats[i]);
  // round cones: a, b, ra, rb, squash toward the palm
  const C = [], cone = (a, b, ra, rb, k, g) => C.push({ ax: a.x, ay: a.y, az: a.z, dx: b.x - a.x, dy: b.y - a.y, dz: b.z - a.z, L: 1 / Math.max(1e-9, a.distanceToSquared(b)), ra, rb, k, g }), P = (x, y, z) => new THREE.Vector3(side * x, y, z);
  const RR = [[0.0077, 0.0070, 0.0064, 0.0054], [0.0079, 0.0072, 0.0065, 0.0055], [0.0075, 0.0068, 0.0061, 0.0052], [0.0066, 0.0059, 0.0053, 0.0046]];
  u.fingers.forEach((f, i) => { const l = f.spec.len, r = RR[i], b = 1 + i * 3, k = org[b]; for (let s = 0; s < 3; s++) { const e = end(b + s, s === 2 ? l[2] - r[3] * 0.55 : l[s]); cone(org[b + s], e, r[s], r[s + 1], 0.0022, i); }
    cone(new THREE.Vector3(k.x * 0.46, -0.026, 0.0008), new THREE.Vector3(k.x, k.y - 0.002, 0.0008), 0.0104, i === 3 ? 0.0084 : 0.0093, 0.009, -1);                                  // metacarpals: the back of the hand
    C.push({ ax: k.x, ay: k.y + 0.001, az: 0.0052, dx: 0, dy: 0, dz: 0, L: 0, ra: 0.0052, rb: 0.0052, k: 0.006, g: -1 }); });                                                          // knuckles
  cone(org[13], org[14], 0.0098, 0.0084, 0.004, 4); cone(org[14], end(14, 0.0172), 0.0082, 0.0066, 0.0022, 4);
  cone(P(0.0060, -0.0250, -0.0030), org[13], 0.0110, 0.0104, 0.010, 5);                                                                                                               // ball of the thumb
  cone(P(0.0140, -0.0300, -0.0040), P(0.0125, -0.0440, -0.0020), 0.0092, 0.0070, 0.010, -1); cone(P(-0.0095, -0.0280, -0.0040), P(-0.0165, -0.0450, -0.0035), 0.0096, 0.0086, 0.010, -1);   // heel of the hand
  cone(P(-0.0010, 0.0240, 0.0002), P(-0.0036, -0.0220, 0.0004), 0.0118, 0.0128, 0.008, -1); cone(P(0.0010, 0.0240, 0.0002), P(0.0036, -0.0220, 0.0004), 0.0118, 0.0128, 0.008, -1);        // wrist
  const one = (c, x, y, z) => { const px = x - c.ax, py = y - c.ay, pz = z - c.az, t = c.L ? Math.max(0, Math.min(1, (px * c.dx + py * c.dy + pz * c.dz) * c.L)) : 0, qx = px - c.dx * t, qy = py - c.dy * t, qz = pz - c.dz * t; return Math.sqrt(qx * qx + qy * qy + qz * qz) - (c.ra + (c.rb - c.ra) * t); };
  const N0 = C.length, sdf = (x, y, z) => { let d = 1; for (let i = 0; i < N0; i++) { const c = C[i], e = one(c, x, y, z), k = c.k; if (e - d > k) continue; const h = Math.max(0, k - Math.abs(e - d)) / k; d = Math.min(e, d) - h * h * k * 0.25; } const hx = x * side, hol = Math.hypot((hx - 0.001) / 1.5, (y + 0.034) / 1.7, z + 0.0190); return smax(d, 0.0092 - hol, 0.006); };
  // naive surface nets
  const H = low ? 0.0033 : 0.0020, x0 = -0.064, y0 = -0.134, z0 = -0.060, nx = Math.ceil(0.128 / H), ny = Math.ceil(0.172 / H), nz = Math.ceil(0.084 / H), F = new Float32Array((nx + 1) * (ny + 1) * (nz + 1)), I3 = (i, j, k) => i + (nx + 1) * (j + (ny + 1) * k);
  // a coarse pass first, so empty air costs nothing
  const Q = 4, far = Q * H * 1.75; for (let k = 0; k <= nz; k += Q) for (let j = 0; j <= ny; j += Q) for (let i = 0; i <= nx; i += Q) { const c = sdf(x0 + (i + Q / 2) * H, y0 + (j + Q / 2) * H, z0 + (k + Q / 2) * H), skip = Math.abs(c) > far; for (let c2 = k; c2 < Math.min(k + Q, nz + 1); c2++) for (let b = j; b < Math.min(j + Q, ny + 1); b++) for (let a = i; a < Math.min(i + Q, nx + 1); a++) F[I3(a, b, c2)] = skip ? c : sdf(x0 + a * H, y0 + b * H, z0 + c2 * H); }
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], CI = (i, j, k) => i + nx * (j + ny * k), E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], g8 = new Float32Array(8);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let m = 0; for (let c = 0; c < 8; c++) { g8[c] = F[I3(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (g8[c] < 0) m |= 1 << c; } if (m === 0 || m === 255) continue; let sx = 0, sy = 0, sz = 0, n = 0; for (const [a, b] of E) { if (((m >> a) & 1) === ((m >> b) & 1)) continue; const t = g8[a] / (g8[a] - g8[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; } cell[CI(i, j, k)] = pos.length / 3; pos.push(x0 + (i + sx / n) * H, y0 + (j + sy / n) * H, z0 + (k + sz / n) * H); }
  const idx = [], quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) { const a = F[I3(i, j, k)] < 0; if (a !== F[I3(i + 1, j, k)] < 0) quad(cell[CI(i, j - 1, k - 1)], cell[CI(i, j, k - 1)], cell[CI(i, j, k)], cell[CI(i, j - 1, k)], a); if (a !== F[I3(i, j + 1, k)] < 0) quad(cell[CI(i - 1, j, k - 1)], cell[CI(i - 1, j, k)], cell[CI(i, j, k)], cell[CI(i, j, k - 1)], a); if (a !== F[I3(i, j, k + 1)] < 0) quad(cell[CI(i - 1, j - 1, k)], cell[CI(i, j - 1, k)], cell[CI(i, j, k)], cell[CI(i - 1, j, k)], a); }
  // settle onto the surface, normals from the field, weights from the joints
  const n = pos.length / 3, nor = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), e = 0.0007, W = new Float32Array(15), ax = u.fingers.map((f, i) => org[2 + i * 3].clone().sub(org[1 + i * 3]).normalize()), tax = org[14].clone().sub(org[13]).normalize();
  for (let i = 0; i < n; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], gx, gy, gz; for (let s = 0; s < 2; s++) { gx = sdf(x + e, y, z) - sdf(x - e, y, z); gy = sdf(x, y + e, z) - sdf(x, y - e, z); gz = sdf(x, y, z + e) - sdf(x, y, z - e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; if (!s) { const d = sdf(x, y, z); x -= gx * d; y -= gy * d; z -= gz * d; } }
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nor.set([gx, gy, gz], i * 3);
    W.fill(0); const D = [9, 9, 9, 9, 9]; let pd = 9; for (const c of C) { const d = one(c, x, y, z); if (c.g >= 0 && c.g < 5) D[c.g] = Math.min(D[c.g], d); else pd = Math.min(pd, d); } const m = Math.min(...D), tot = D.reduce((a, d) => a + Math.exp(-(d - m) / 0.0011), 0); let palm = 0;
    for (let f = 0; f < 5; f++) { const q = Math.exp(-(D[f] - m) / 0.0011) / tot; if (q < 0.02) continue; if (f < 4) { const b = 1 + f * 3, A = ax[f], al = (j) => (x - org[j].x) * A.x + (y - org[j].y) * A.y + (z - org[j].z) * A.z, k0 = smooth(-0.0075, 0.0085, al(b)), k1 = smooth(-0.0052, 0.0052, al(b + 1)), k2 = smooth(-0.0045, 0.0045, al(b + 2)); palm += q * (1 - k0); W[b] += q * k0 * (1 - k1); W[b + 1] += q * k0 * k1 * (1 - k2); W[b + 2] += q * k0 * k1 * k2; } else { const al = (j) => (x - org[j].x) * tax.x + (y - org[j].y) * tax.y + (z - org[j].z) * tax.z, k0 = smooth(-0.019, 0.004, al(13)) * smooth(0.010, 0.001, D[4] - 0.0005), k1 = smooth(-0.0055, 0.0055, al(14)); palm += q * (1 - k0); W[13] += q * k0 * (1 - k1); W[14] += q * k0 * k1; } }
    W[0] = palm; const o = [...W.keys()].sort((a, b) => W[b] - W[a]).slice(0, 4); let s = 0; for (const b of o) s += W[b]; o.forEach((b, j) => { si[i * 4 + j] = b; sw[i * 4 + j] = W[b] / (s || 1); });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); g.setIndex(idx);
  { const a = idx[0] * 3, b = idx[1] * 3, c = idx[2] * 3, fx = (pos[b + 1] - pos[a + 1]) * (pos[c + 2] - pos[a + 2]) - (pos[b + 2] - pos[a + 2]) * (pos[c + 1] - pos[a + 1]), fy = (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]), fz = (pos[b] - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[b + 1] - pos[a + 1]) * (pos[c] - pos[a]); if (fx * nor[a] + fy * nor[a + 1] + fz * nor[a + 2] < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); } }
  tr.rotation.copy(keep[0]); u.fingers.forEach((f, i) => f.seg.forEach((x, s) => x.rotation.copy(keep[1 + i][s]))); u.thumb.forEach((x, i) => x.rotation.copy(kt[i])); hand.updateWorldMatrix(true, true);
  return (_HANDS[key] = { geo: g, inv: mats.map((m) => m.clone().invert()) });
}
const smax = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.max(a, b) + h * h * k * 0.25; };
function smoothHand(hand, mat, low) {
  // a thumb of a real length, from where a real one starts
  const u = hand.userData, tr = u.thumb[0].parent, sd = Math.sign(tr.position.x) || 1; tr.position.set(sd * 0.0215, -0.0300, 0.0005); u.thumb[1].position.y = -0.0240;
  const B = bakeHand(hand, low), bones = [hand]; u.fingers.forEach((f) => bones.push(...f.seg)); bones.push(u.thumb[0], u.thumb[1]);
  hand.traverse((o) => { if (o.isMesh) { o.layers.mask = 0; o.castShadow = false; o.visible = o.children.length > 0; } });
  const m = new THREE.SkinnedMesh(B.geo.clone(), mat); m.name = "hand"; m.castShadow = m.receiveShadow = true; m.bind(new THREE.Skeleton(bones, B.inv.map((x) => x.clone())), new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.055, 0), 0.12); m.frustumCulled = false; hand.add(m); return m;
}

// ---------- People ----------
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3(), _P = new THREE.Vector3(), _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _Q2 = new THREE.Quaternion(), _Q3 = new THREE.Quaternion();
// World rotation of a hand from where its fingers and its palm point.
function handQuat(out, fingers, palm) {
  _Y.copy(fingers).normalize().negate(); _Z.copy(palm).negate(); _Z.addScaledVector(_Y, -_Z.dot(_Y)); if (_Z.lengthSq() < 1e-6) _Z.set(0, 0, 1).addScaledVector(_Y, -_Y.z); _Z.normalize(); _X.crossVectors(_Y, _Z);
  return out.setFromRotationMatrix(_M.makeBasis(_X, _Y, _Z));
}
// Two-bone arm: put the wrist at `W` (world) with the hand turned to `q`.
// The elbow falls toward `pole` (in the chest's own space).
function reachArm(rig, arm, W, q, pole) {
  const par = arm.root.parent; par.updateWorldMatrix(true, false);
  const S = _A.copy(arm.root.position), T = _B.copy(W); par.worldToLocal(T);
  const a = rig.dims.upperLen, b = rig.dims.foreLen, D = _C.copy(T).sub(S); let d = D.length(); const reach = Math.min(d, (a + b) * 0.998); D.multiplyScalar(1 / Math.max(1e-5, d)); d = Math.max(reach, Math.abs(a - b) + 0.01);
  const k = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - k * k)); _P.copy(pole).addScaledVector(D, -_P.dot(D)); if (_P.lengthSq() < 1e-6) _P.set(0, -1, 0); _P.normalize();
  const ex = D.x * k + _P.x * h, ey = D.y * k + _P.y * h, ez = D.z * k + _P.z * h, fx = D.x * d - ex, fy = D.y * d - ey, fz = D.z * d - ez;
  _Y.set(-ex, -ey, -ez).normalize(); _Z.set(fx, fy, fz); const fl = _Z.length(), cos = clamp1(-(_Z.dot(_Y)) / fl); _Z.addScaledVector(_Y, -_Z.dot(_Y)); if (_Z.lengthSq() < 1e-8) _Z.set(0, 0, 1).addScaledVector(_Y, -_Y.z); _Z.normalize(); _X.crossVectors(_Y, _Z);
  arm.root.quaternion.setFromRotationMatrix(_M.makeBasis(_X, _Y, _Z)); arm.elbow.rotation.set(-Math.acos(cos), 0, 0);
  // wrist: what is left to turn, half of the roll given to the forearm
  arm.elbow.updateWorldMatrix(true, false); arm.elbow.getWorldQuaternion(_Q);
  _Q2.copy(q).multiply(_Q3.copy(arm.hand.quaternion).invert()); _Q3.copy(_Q).invert().multiply(_Q2);
  let tw = 2 * Math.atan2(_Q3.y, _Q3.w); if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI;
  const half = Math.max(-1.1, Math.min(1.1, tw * 0.6)); arm.elbow.quaternion.multiply(_Q.setFromAxisAngle(_X.set(0, 1, 0), half));
  arm.wrist.quaternion.setFromAxisAngle(_X, -half).multiply(_Q3);
}
const clamp1 = (x) => Math.max(-1, Math.min(1, x));
// Thumb and first finger really meet, pad to pad, with a barrel's width left
// between them (solved from the hand's own bones); the rest fold behind.
const PINCH = { index: [0.919, 1.372, 0.749], rest: [0.87, 1.29, 0.66], thumb: [0.415, 0.141], root: [-0.072, 0.040, -0.083] };
const THUMB_ROOT = [-0.34, -0.48];
function gripHand(hand, name, k = 1) {
  const u = hand.userData; if (!u.setCurl) return;
  const tr = u.thumb[0].parent, sd = Math.sign(tr.position.x) || 1, L = (o, v) => { o.rotation.x += (v - o.rotation.x) * k; };
  tr.rotation.x = THUMB_ROOT[0]; tr.rotation.y = sd * THUMB_ROOT[1];
  if (name === "pinch") {
    u.setCurl(0.62 * k, 0, 0.55);
    PINCH.index.forEach((v, i) => L(u.fingers[0].seg[i], v)); for (let f = 1; f < 4; f++) PINCH.rest.forEach((v, i) => L(u.fingers[f].seg[i], v * (0.97 + f * 0.03))); PINCH.thumb.forEach((v, i) => L(u.thumb[i], v));
    L(tr, PINCH.root[0]); tr.rotation.y += (sd * PINCH.root[1] - tr.rotation.y) * k; tr.rotation.z += (sd * PINCH.root[2] - tr.rotation.z) * k;
  } else if (name === "fist") u.setCurl(1.0 * k, 0, 0.7 * k);
  else if (name === "flat") u.setCurl(0.02, 0.35 * k, 0);
  else if (name === "tap") { u.setCurl(0.75, 0, 0.6); [0.34, 0.42, 0.22].forEach((v, i) => L(u.fingers[0].seg[i], v)); }
  else u.setCurl(0.18, 0, 0.1);
}
// The point between finger and thumb, in the hand's own space.
function pinchPoint(hand, out) {
  gripHand(hand, "pinch"); hand.updateWorldMatrix(true, true); const u = hand.userData, f = u.fingers[0];
  _A.set(0, -f.spec.len[2] * 0.62, 0); f.seg[2].localToWorld(_A); _B.set(0, -0.0127, 0); u.thumb[1].localToWorld(_B); out.copy(_A).add(_B).multiplyScalar(0.5); return hand.worldToLocal(out);
}
// The tip of a pointing first finger, in the hand's own space.
function tapPoint(hand, out) {
  gripHand(hand, "tap"); hand.updateWorldMatrix(true, true); const f = hand.userData.fingers[0]; f.seg[2].localToWorld(out.set(0, -f.spec.len[2] * 0.8, -f.spec.r * 0.7)); return hand.worldToLocal(out);
}
// Nitrile: thin, slack, wrinkled across the joints, a dull shine.
function gloveMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x2f587c, roughness: 0.5, envMapIntensity: 0.5 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGl;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGl = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vGl;
float glH(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float glN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(glH(i), glH(i + vec3(1,0,0)), f.x), mix(glH(i + vec3(0,1,0)), glH(i + vec3(1,1,0)), f.x), f.y), mix(mix(glH(i + vec3(0,0,1)), glH(i + vec3(1,0,1)), f.x), mix(glH(i + vec3(0,1,1)), glH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace("#include <map_fragment>", `#include <map_fragment>
vec3 glP = vGl + 0.003 * (vec3(glN(vGl * 120.0), glN(vGl * 120.0 + 7.0), glN(vGl * 120.0 + 13.0)) - 0.5);
float glA = 1.0 - abs(2.0 * glN(glP * vec3(70.0, 210.0, 70.0)) - 1.0), glB = glN(glP * vec3(46.0, 120.0, 46.0) + 3.0) * 0.65 + glN(glP * vec3(130.0, 260.0, 130.0) + 9.0) * 0.35;
float glW = glB * 0.8 + glA * glA * glA * glA * 0.28;
diffuseColor.rgb *= 0.88 + 0.24 * glW;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + 0.08 - 0.16 * glW, 0.3, 0.9);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{ vec3 gX = dFdx(-vViewPosition), gY = dFdy(-vViewPosition), g1 = cross(gY, normal), g2 = cross(normal, gX); float gD = dot(gX, g1) * faceDirection;
  normal = normalize(abs(gD) * normal - sign(gD) * (dFdx(glW) * g1 + dFdy(glW) * g2) * 0.00055 * (1.0 - smoothstep(0.7, 2.0, length(vViewPosition)))); }`);
  };
  m.customProgramCacheKey = () => "clinic-glove";
  return m;
}
// The glove past the wrist: the forearm's own skin, lifted a millimetre and
// a half, riding the same bones, so it bends exactly as the wrist does.
function gloveCuffs(rig, mat) {
  const src = rig.mesh, G = src.geometry, P = G.attributes.position, Nn = G.attributes.normal, ix = G.index, L = rig.dims.foreLen, v = new THREE.Vector3(), keep = new Float32Array(P.count);
  rig.group.updateMatrixWorld(true);
  for (const a of rig.arms) { const toEl = new THREE.Matrix4().copy(a.elbow.matrixWorld).invert().multiply(src.matrixWorld); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(toEl); if (v.y < -L + 0.068 && v.y > -L - 0.016 && Math.hypot(v.x, v.z) < 0.055) keep[i] = 1 + (v.y + L); } }
  const map = new Map(), idx = [], pick = (i) => { if (!map.has(i)) map.set(i, map.size); return map.get(i); }, n = ix ? ix.count : P.count, at = (i) => (ix ? ix.getX(i) : i);
  for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); if (keep[a] && keep[b] && keep[c]) idx.push(pick(a), pick(b), pick(c)); }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry(), m = map.size, pos = new Float32Array(m * 3), nor = new Float32Array(m * 3), si = new Uint16Array(m * 4), sw = new Float32Array(m * 4), SI = G.attributes.skinIndex, SW = G.attributes.skinWeight;
  for (const [o, k] of map) { const y = keep[o] - 1, lift = 0.0014 + 0.0016 * smooth(0.035, 0.064, y) + 0.0006 * Math.sin(y * 420); for (let c = 0; c < 3; c++) { pos[k * 3 + c] = P.getComponent(o, c) + Nn.getComponent(o, c) * lift; nor[k * 3 + c] = Nn.getComponent(o, c); } for (let c = 0; c < 4; c++) { si[k * 4 + c] = SI.getComponent(o, c); sw[k * 4 + c] = SW.getComponent(o, c); } }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); g.setIndex(idx);
  const sm = new THREE.SkinnedMesh(g, mat); sm.bind(src.skeleton, src.bindMatrix); sm.castShadow = true; sm.frustumCulled = false; sm.name = "cuffs"; src.parent.add(sm); sm.position.copy(src.position); sm.quaternion.copy(src.quaternion); sm.scale.copy(src.scale);
  return sm;
}

// The nurse: an ordinary person at the end of a long day. Scrubs, mask, tied
// hair, blue gloves. Everything she does is slow and in front of you.
function buildNurse(K, { shirt = "#6f9a93", pants = 0x55786f, shoes = 0x8d8f8a, mask: masked = true, hair = "#2a1d16", hairStyle = "bun" } = {}) {
  const fig = buildAvatarFigure({ bodyType: "woman", skinHex: "#c99a78", hairHex: hair, shirtHex: shirt, eyeHex: "#3a2a1c", hairStyle, topStyle: "tee", glasses: "none", facialHair: "none", headwear: "none" }, "idle");
  const rig = fig.userData.rig, tone = (m, k) => { if (m && m.color) m.color.multiplyScalar(k); };
  if (rig.materials.mPants) rig.materials.mPants.color.set(pants); if (rig.materials.mShoe) rig.materials.mShoe.color.set(shoes);
  // gloves
  const glove = gloveMaterial();
  for (const a of rig.arms) smoothHand(a.hand, glove, K.LOW);
  gloveCuffs(rig, glove);
  for (const a of rig.arms) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.0165, K.LOW ? 12 : 20, K.LOW ? 8 : 14), glove); b.castShadow = true; a.wrist.add(b); }
  // mask: pleated cloth stretched from nose to chin over the real face
  const hp = rig.head.userData.headPoint;
  if (hp && masked) {
    const nu = K.LOW ? 16 : 30, nv = K.LOW ? 12 : 26, R = [], T0 = 1.12, P0 = 1.60, P1 = 2.50, v = new THREE.Vector3();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu * 2 - 1, th = u * T0, k = j / nv, ph = lerp(P0 + 0.10 * u * u, P1 - 0.34 * Math.pow(Math.abs(u), 1.6), k); const p = hp(th, ph); R.push({ th, ph, r: p.length(), u, k }); }
    const at = (i, j) => R[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
    // cloth bridges hollows: widen the high points, then soften
    for (let pass = 0; pass < 2; pass++) { const w = pass ? 1 : (K.LOW ? 2 : 4), src = R.map((q) => q.r); const val = (i, j) => src[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))]; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { let m = 0; for (let a = -w; a <= w; a++) for (let b = -w; b <= w; b++) m = Math.max(m, val(i + b, j + a) - 0.0012 * (Math.abs(a) + Math.abs(b)) * (K.LOW ? 2 : 1)); at(i, j).r = m; } }
    for (let pass = 0; pass < 4; pass++) { const src = R.map((q) => q.r); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { let s = 0, c = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const y = j + a, x = i + b; if (y < 0 || x < 0 || y > nv || x > nu) continue; s += src[y * (nu + 1) + x]; c++; } at(i, j).r = s / c; } }
    const pos = [], uv = [], idx = []; for (const q of R) { const e = Math.min(1, (1 - Math.abs(q.u)) * 5), saw = (q.k * 4) % 1, pl = q.k > 0.12 && q.k < 0.9 ? 0.0016 * saw * e : 0, r = q.r + (K.LOW ? 0.0062 : 0.0036) + pl; v.set(Math.sin(q.ph) * Math.sin(q.th), Math.cos(q.ph), Math.sin(q.ph) * Math.cos(q.th)).multiplyScalar(r); pos.push(v.x, v.y, v.z); uv.push(q.u * 0.9, q.k * 0.9); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1; idx.push(a, c, b, b, c, c + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const mm = K.surf("cloth", { color: 0x8fb0b8, vertexColors: false, side: THREE.DoubleSide, envMapIntensity: 0.15 }, 0.5), mask = new THREE.Mesh(g, mm); mask.castShadow = false; mask.receiveShadow = true; mask.name = "mask"; const lift = (() => { let y = 0; rig.head.children.forEach((c) => { if (c.isMesh && c.position.y > y && c.position.y < 0.2 && Math.abs(c.position.x) < 1e-6 && Math.abs(c.position.z) < 1e-6) y = Math.max(y, c.position.y); }); return y; })(); mask.position.y = lift; mask.userData.lift = lift; rig.head.add(mask);
    const loops = []; for (const s of [-1, 1]) for (const [j, ph] of [[1, 1.52], [nv - 1, 1.78]]) { const e = R[j * (nu + 1) + (s > 0 ? nu : 0)], pts = []; for (let n = 0; n <= 5; n++) { const t = n / 5, q = hp(lerp(e.th, s * 1.52, t), lerp(e.ph, ph, t)); pts.push(q.multiplyScalar(1 + 0.0030 / q.length())); } loops.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0011, 5)); }
    const lm = new THREE.Mesh(mergeGeometries(loops), new THREE.MeshStandardMaterial({ color: 0xc4ccc9, roughness: 0.8, envMapIntensity: 0.2 })); lm.position.y = mask.position.y; rig.head.add(lm);
  }
  fig.traverse((o) => { o.userData.noCollide = o.userData.noPick = true; });
  const byside = { R: rig.arms.find((a) => a.side < 0), L: rig.arms.find((a) => a.side > 0) };
  // Hands' working state: world pose each, what they are doing, where they rest.
  const hands = {};
  for (const k of ["R", "L"]) { const a = byside[k], pin = pinchPoint(a.hand, new THREE.Vector3()), tip = tapPoint(a.hand, new THREE.Vector3()); hands[k] = { arm: a, pin, tip, scale: 1, p: new THREE.Vector3(), q: new THREE.Quaternion(), grip: "rest", gk: 1, on: 0, side: a.side }; }
  return { fig, rig, hands, glove };
}

// The one in the chair: your own body, seen from where your eyes are.
function buildPatient(K, me) {
  const fig = buildAvatarFigure({ bodyType: me.bodyType, skinHex: me.skinHex, shirtHex: me.topHex, hairHex: me.hairHex, eyeHex: "#3a2410", hairStyle: "buzz", topStyle: "tee", glasses: "none", facialHair: "none", headwear: "none" }, "idle");
  const rig = fig.userData.rig;
  rig.head.visible = false; if (rig.head.userData.neckPart) rig.head.userData.neckPart.visible = false; if (rig.hairCurtain) rig.hairCurtain.visible = false;
  for (const o of fig.children) if (o !== rig.group) o.visible = false;                    // the figure's own floor disc
  fig.traverse((o) => { o.userData.noCollide = o.userData.noPick = true; });
  // Seen from forty centimetres, for minutes: finer pores than a passer-by needs.
  { const m = rig.materials.mSkin, prev = m.onBeforeCompile, pk = m.customProgramCacheKey; m.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace("skK = 0.000350", "skK = 0.000130"); }; m.customProgramCacheKey = function () { return (pk ? pk.call(this) : "") + "|fine"; }; }
  for (const a of rig.arms) smoothHand(a.hand, rig.materials.mSkin, K.LOW);
  return { fig, rig, R: rig.arms.find((a) => a.side < 0), L: rig.arms.find((a) => a.side > 0) };
}

export { ROOM, DOOR, HALL, WIN, CHAIR, ARM_TOP, TROLLEY_H, SYR, GRIME, clamp01, smooth, lerp, painted, clinicArt, clearMaterial, boxEnvironment, makeKit, buildRoom, buildChair, buildTrolley, buildLamp, makeSyringe, makePouch, makeVial, makeSwab, makeCotton, lumpy, buildNurse, buildPatient, handQuat, reachArm, gripHand, pinchPoint };
