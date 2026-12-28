// The Narrow Passage — tight spaces (claustrophobia).

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { IS_COARSE_POINTER, IS_LOW_POWER, sceneQuality, texAniso } from "../renderer.js";
import { sceneContext } from "../scene-context.js";
import { rng } from "../textures.js";
import { _hexMix } from "../creature-kit.js";
import { makeCreatureCoach } from "../coach.js";
import { buildHand } from "../human-rig.js";
import { holdAt } from "../grip.js";
import { bodyShade } from "../human-body.js";
import { active } from "../live.js";
import { gardenView } from "../room-kit.js";

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// ---------- Surfaces ----------
// In a small room every wall is a hand's width from your face, so a flat fill
// is the first thing that gives the place away. Each surface is baked as a
// height field with a colour and a polish of its own: broad stains, a middle
// mottle and a fine grain. Once per tier; every mount gets its own clones.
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
// What is drawn rather than grown (scratches, fissures, joints): white on
// black, wrapped at the edges, read back as numbers with y up.
function ink(S, seed, draw) {
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#000"; g.fillRect(0, 0, S, S); g.strokeStyle = g.fillStyle = "#fff"; g.lineCap = "round";
  for (const [ox, oy] of [[0, 0], [-S, 0], [0, -S], [-S, -S]]) { g.setTransform(1, 0, 0, 1, ox, oy); draw(g, rng(seed), S / 512); }
  const px = g.getImageData(0, 0, S, S).data, out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0, a = (S - 1 - y) * S; x < S; x++) out[y * S + x] = px[(a + x) * 4] / 255;
  return out;
}
const _surf = new Map();
function dataTex(px, S, srgb) {
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
// `bake(S, r)` returns the painter of one texel: (i, o, x, y) sets o.r o.g o.b
// (sRGB), o.h height, o.q roughness, o.m metalness. `tile` is metres per tile.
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
// (`c` asks for the clean twin the bright rooms use: same make, nobody's dirt.)
const SURF = {
  // Wall paint: roller stipple, a few old damp patches, chips down to filler.
  paint: (c) => surface(c ? "paint-clean" : "paint", 512, 1.7, c ? 0.35 : 1.0, (S, r) => {
    const A = fbm(S, 3, 3, 3, r), B = fbm(S, 15, 15, 3, r), C = fbm(S, S >> 2, S >> 2, 2, r);
    const chip = ink(S, 5, (g, q, k) => { for (let i = 0; i < 17; i++) { const x = q() * S, y = q() * S, s = (0.8 + q() * q() * 5) * k; g.globalAlpha = 0.5 + q() * 0.5; g.beginPath(); for (let j = 0; j < 6; j++) g.lineTo(x + Math.cos(j) * s * (0.4 + q()), y + Math.sin(j) * s * (0.4 + q())); g.fill(); } });
    if (c) return (i, o) => { const l = 0.965 + (B[i] - 0.5) * 0.02 + (C[i] - 0.5) * 0.03; o.r = l; o.g = l * 0.998; o.b = l * 0.99; o.h = C[i] * 0.4 + B[i] * 0.2; o.q = 0.78 + (B[i] - 0.5) * 0.1; };
    return (i, o) => {
      const st = smooth(0.56, 0.80, A[i]), l = 0.91 + (B[i] - 0.5) * 0.10 + (C[i] - 0.5) * 0.05 - st * 0.10 - chip[i] * 0.17;
      o.r = l; o.g = l * (0.988 - st * 0.025); o.b = l * (0.962 - st * 0.075);
      o.h = C[i] * 0.40 + B[i] * 0.55 - chip[i] * 0.8; o.q = 0.66 + (A[i] - 0.5) * 0.22 + (B[i] - 0.5) * 0.28 + chip[i] * 0.2;
    };
  }),
  // Concrete block under many coats of paint: soft joints, open pores.
  block: () => surface("block", 1024, 1.2, 1.7, (S, r) => {
    const A = fbm(S, 3, 4, 3, r), B = fbm(S, 26, 26, 3, r), C = fbm(S, S >> 2, S >> 2, 2, r), W = S / 3, H = S / 6, T = Array.from({ length: 24 }, () => r());
    return (i, o, x, y) => {
      const row = (y / H) | 0, xx = (x + (row % 2) * W / 2) % S, col = (xx / W) | 0, ex = Math.min(xx % W, W - xx % W) / W * 0.4, ey = Math.min(y % H, H - y % H) / H * 0.2;
      const e = Math.min(ex, ey) + (B[i] - 0.5) * 0.0025, j = 1 - smooth(0.002, 0.011, e), pore = smooth(0.69, 0.80, C[i]) * smooth(0.45, 0.7, B[i]) * (1 - j);
      const st = smooth(0.52, 0.80, A[i]), l = 0.86 + (T[row * 3 + col] - 0.5) * 0.05 + (B[i] - 0.5) * 0.12 - j * 0.10 - pore * 0.10 - st * 0.12;
      o.r = l; o.g = l * (0.985 - st * 0.02); o.b = l * (0.950 - st * 0.07);
      o.h = -j * 1.5 - pore * 0.55 + B[i] * 0.7 + C[i] * 0.25; o.q = 0.74 + (B[i] - 0.5) * 0.3 + pore * 0.15;
    };
  }),
  // Suspended ceiling, 60 cm tiles: fissured mineral board in a steel grid.
  ceil: (c) => surface(c ? "ceil-clean" : "ceil", 512, 1.2, c ? 0.7 : 1.6, (S, r) => {
    const A = fbm(S, 3, 3, 3, r), C = fbm(S, S >> 1, S >> 1, 1, r), T = [r(), r(), r(), r()];
    const fis = ink(S, 9, (g, q, k) => { for (let i = 0; i < 1500; i++) { g.globalAlpha = 0.35 + q() * 0.65; g.fillRect(q() * S, q() * S, (0.8 + q() * 1.4) * k, (0.8 + q() * 1.4) * k); } for (let i = 0; i < 240; i++) { const x = q() * S, y = q() * S; g.globalAlpha = 0.4 + q() * 0.5; g.lineWidth = (0.7 + q()) * k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (q() - 0.5) * 9 * k, y + (q() - 0.5) * 9 * k, x + (q() - 0.5) * 16 * k, y + (q() - 0.5) * 16 * k); g.stroke(); } });
    const H = S / 2;
    return (i, o, x, y) => {
      const e = Math.min(x % H, H - x % H, y % H, H - y % H) / H * 0.6, bar = 1 - smooth(0.0105, 0.0125, e), gap = smooth(0.0105, 0.0125, e) * (1 - smooth(0.014, 0.020, e));
      const l = c ? (bar ? 0.90 : 0.95 - fis[i] * 0.07 - gap * 0.20) : bar ? 0.80 + (C[i] - 0.5) * 0.03 : 0.83 + (T[((y / H) | 0) * 2 + ((x / H) | 0)] - 0.5) * 0.05 + (A[i] - 0.5) * 0.08 - fis[i] * 0.30 - gap * 0.32;
      o.r = l; o.g = l * (c ? 0.998 : 0.985); o.b = l * (c ? 0.99 : 0.945); o.h = bar * 1.6 - fis[i] * 0.8 - gap * 0.8 + C[i] * 0.2; o.q = bar ? 0.5 : 0.95;
    };
  }),
  // Vinyl sheet: marbled streaks, a worn path through old polish, heel marks.
  lino: (c) => surface(c ? "lino-clean" : "lino", 512, 1.3, c ? 0.3 : 0.7, (S, r) => {
    const A = fbm(S, 3, 3, 3, r), B = fbm(S, 9, 40, 3, r), C = fbm(S, S >> 1, S >> 1, 1, r);
    const heel = ink(S, 13, (g, q, k) => { for (let i = 0; i < 24; i++) { const x = q() * S, y = q() * S, a = q() * 6.3, l = (10 + q() * 46) * k; g.globalAlpha = 0.15 + q() * 0.4; g.lineWidth = (0.8 + q() * 2.4) * k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 6 * k, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } });
    if (c) return (i, o) => { const l = 0.90 + (B[i] - 0.5) * 0.07 + (C[i] - 0.5) * 0.05 + (A[i] - 0.5) * 0.04; o.r = l; o.g = l * 0.995; o.b = l * 0.985; o.h = C[i] * 0.14; o.q = 0.42 + (B[i] - 0.5) * 0.08; };
    return (i, o) => {
      const l = 0.72 + (B[i] - 0.5) * 0.20 + (C[i] - 0.5) * 0.07 - smooth(0.5, 0.8, A[i]) * 0.12 - heel[i] * 0.30;
      o.r = l; o.g = l * 0.985; o.b = l * 0.945; o.h = C[i] * 0.14 - heel[i] * 0.05 + B[i] * 0.10; o.q = 0.46 + (A[i] - 0.5) * 0.5 + heel[i] * 0.2 + (B[i] - 0.5) * 0.12;
    };
  }),
  // Office carpet tile: loops in rows, quarter-turned, flattened and grubby.
  carpet: (c) => surface(c ? "carpet-clean" : "carpet", 512, 1.0, 3.2, (S, r) => {
    const A = fbm(S, 4, 4, 3, r), C = fbm(S, S >> 1, S >> 1, 1, r), H = S / 2, T = [r(), r(), r(), r()], P = 6.2832 / (S / 128);
    return (i, o, x, y) => {
      const tx = (x / H) | 0, ty = (y / H) | 0, u = (tx + ty) % 2 ? x : y, v = (tx + ty) % 2 ? y : x, e = Math.min(x % H, H - x % H, y % H, H - y % H), seam = e < S / 400 ? 1 : 0;
      const loop = 0.5 + 0.5 * Math.sin(u * P) * Math.cos(v * P * 0.5 + (((u / (S / 128)) | 0) % 2) * 3.1), l = (c ? 0.72 : 0.50) + (T[ty * 2 + tx] - 0.5) * 0.05 + (C[i] - 0.5) * 0.24 + loop * 0.10 - (c ? 0 : smooth(0.52, 0.78, A[i]) * 0.10) - seam * 0.12;
      o.r = l; o.g = l; o.b = l * 0.99; o.h = loop * 0.5 + C[i] * 0.35 - seam; o.q = 0.97;
    };
  }),
  // Pressed felt: short crossed fibres, bobbles, the grey of years of heads.
  felt: (c) => surface(c ? "felt-clean" : "felt", 512, 0.42, c ? 0.8 : 1.2, (S, r) => {
    const A = fbm(S, 3, 3, 3, r), B = fbm(S, 40, 40, 3, r), C = fbm(S, S >> 1, S >> 1, 1, r);
    const f = ink(S, 17, (g, q, k) => { for (let i = 0; i < 1700; i++) { const x = q() * S, y = q() * S, a = q() * 6.3, l = (6 + q() * 20) * k; g.globalAlpha = 0.12 + q() * 0.5; g.lineWidth = (0.5 + q() * 0.8) * k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (q() - 0.5) * 8 * k, y + Math.sin(a) * l * 0.5 + (q() - 0.5) * 8 * k, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } });
    return (i, o) => { const l = (c ? 0.80 : 0.60) + (A[i] - 0.5) * (c ? 0.03 : 0.12) + (B[i] - 0.5) * (c ? 0.08 : 0.18) + (C[i] - 0.5) * 0.13 + f[i] * 0.15; o.r = l; o.g = l * 0.995; o.b = l * 0.985; o.h = f[i] * 0.20 + B[i] * 0.35 + C[i] * 0.55; o.q = 1; };
  }),
  // Lift steel: brushed upright, scoured, breathed on, keyed.
  steel: (c) => surface(c ? "steel-clean" : "steel", 1024, 0.62, c ? 0.35 : 0.8, (S, r) => {
    const A = fbm(S, 3, 4, 3, r), F = field(S, S, 4, r), G = field(S, S >> 2, 3, r);
    const scr = ink(S, 23, (g, q, k) => { for (let i = 0; i < 64; i++) { const x = q() * S, y = q() * S, a = q() < 0.75 ? 1.57 + (q() - 0.5) * 0.5 : q() * 6.3, l = (10 + q() * q() * q() * 330) * k; g.globalAlpha = 0.08 + q() * q() * 0.5; g.lineWidth = (0.5 + q() * 0.7) * k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (q() - 0.5) * 12 * k, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } });
    if (c) return (i, o) => { const b = (F[i] - 0.5) * 0.7 + (G[i] - 0.5) * 0.5, l = 0.80 + b * 0.05; o.r = l; o.g = l; o.b = l * 1.005; o.h = b * 0.14; o.q = 0.46 + b * 0.10; o.m = 0.72; };
    return (i, o) => {
      const b = (F[i] - 0.5) * 0.7 + (G[i] - 0.5) * 0.5, s = smooth(0.42, 0.74, A[i]), l = 0.66 + b * 0.06 - s * 0.08 + scr[i] * 0.10;
      o.r = l; o.g = l * 0.992; o.b = l * 0.968; o.h = b * 0.16 - scr[i] * 0.7; o.q = 0.38 + b * 0.16 + s * 0.24 - scr[i] * 0.10; o.m = 0.82;
    };
  }),
  // Studded rubber: worn shiny on the studs, grey dust between them.
  rubber: () => surface("rubber", 256, 0.24, 5.0, (S, r) => {
    const B = fbm(S, 5, 5, 3, r), C = fbm(S, S >> 1, S >> 1, 1, r), P = S / 6;
    return (i, o, x, y) => {
      const row = (y / P) | 0, u = ((x + (row % 2) * P / 2) % P) / P - 0.5, v = (y % P) / P - 0.5, k = 1 - smooth(0.29, 0.36, Math.hypot(u, v)), d = (1 - k) * (0.3 + B[i] * 0.9);
      const l = 0.27 + (C[i] - 0.5) * 0.08 + k * 0.05 * B[i] + d * 0.16; o.r = l; o.g = l * 0.985; o.b = l * 0.95; o.h = k * 2.2 + C[i] * 0.12; o.q = 0.86 - k * (0.22 + B[i] * 0.22);
    };
  }),
  // Chipboard and brown card: flakes, grain, greasy handling.
  board: () => surface("board", 256, 0.5, 1.6, (S, r) => {
    const A = fbm(S, 4, 4, 3, r), C = fbm(S, S >> 1, S >> 1, 1, r);
    const f = ink(S, 29, (g, q, k) => { for (let i = 0; i < 1100; i++) { g.globalAlpha = q() * 0.8; g.save(); g.translate(q() * S, q() * S); g.rotate(q() * 6.3); g.fillRect(0, 0, (4 + q() * 13) * k, (1.5 + q() * 4) * k); g.restore(); } });
    return (i, o) => { const l = 0.60 + (f[i] - 0.3) * 0.20 + (C[i] - 0.5) * 0.08 + (A[i] - 0.5) * 0.18; o.r = l * 1.04; o.g = l * 0.92; o.b = l * 0.74; o.h = f[i] * 0.4 + C[i] * 0.2; o.q = 0.86 - f[i] * 0.12; };
  }),
  // Moulded plastic: the fine leather grain every machine housing has.
  grain: () => surface("grain", 256, 0.075, 2.6, (S, r) => {
    const B = fbm(S, 34, 34, 2, r), A = fbm(S, 3, 3, 2, r);
    return (i, o) => { const v = Math.abs(B[i] - 0.5) * 2; o.r = o.g = o.b = 1; o.h = smooth(0, 0.35, v) * 0.6; o.q = 0.86 + (A[i] - 0.5) * 0.2 - v * 0.12; };
  }),
  // Cellular hospital blanket.
  waffle: () => surface("waffle", 256, 0.052, 1.5, (S, r) => {
    const C = fbm(S, S >> 1, S >> 1, 1, r), B = fbm(S, 5, 5, 2, r), P = S / 8;
    return (i, o, x, y) => { const u = Math.abs((x % P) / P - 0.5) * 2, v = Math.abs((y % P) / P - 0.5) * 2, k = smooth(0.45, 0.9, Math.max(u, v)), l = 0.78 + k * 0.10 + (C[i] - 0.5) * 0.10 + (B[i] - 0.5) * 0.06; o.r = l * 0.985; o.g = l; o.b = l * 0.985; o.h = k * 1.5 + C[i] * 0.4; o.q = 0.98; };
  }),
};

// ---------- Dirt ----------
// What use leaves on a surface, painted once as shapes in the alpha of one
// sheet and laid over walls, floors and steel wherever it would really be. The
// first two (soft edge, soft corner) double as the shade where planes meet,
// which is the only occlusion the low tier gets.
const GRIME = { edge: 0, corner: 1, blob: 2, drips: 3, ring: 4, scuffs: 5, smear: 6, prints: 7, scratch: 8, specks: 9, bloom: 10, ghost: 11, haze: 12, flies: 13, crack: 14, tide: 15 };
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
const grimeSheet = () => painted("grime", 1024, 1024, (g, S) => {
  const Q = S / 4, k = S / 1024, r = rng(4177);
  const cell = (name, draw) => { const n = GRIME[name]; g.save(); g.translate((n % 4) * Q, ((n / 4) | 0) * Q); g.beginPath(); g.rect(1, 1, Q - 2, Q - 2); g.clip(); draw(Q); g.restore(); };
  const spot = (x, y, R, a) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.5, `rgba(255,255,255,${a * 0.42})`); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); };
  const eat = (n, a, s) => { g.globalCompositeOperation = "destination-out"; for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${r() * a})`; const q = (0.5 + r() * s) * k; g.fillRect(r() * Q, r() * Q, q, q); } g.globalCompositeOperation = "source-over"; };
  const line = (x, y, a, l, w, al, bend = 0.2) => { g.strokeStyle = `rgba(255,255,255,${al})`; g.lineWidth = w * k; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y); const c = Math.cos(a), s = Math.sin(a), b = (r() - 0.5) * l * bend; g.quadraticCurveTo(x + c * l / 2 - s * b, y + s * l / 2 + c * b, x + c * l, y + s * l); g.stroke(); };
  cell("edge", (q) => { const m = g.createLinearGradient(0, 0, 0, q); [[0, 1], [0.12, 0.62], [0.3, 0.30], [0.6, 0.09], [1, 0]].forEach(([u, a]) => m.addColorStop(u, `rgba(255,255,255,${a})`)); g.fillStyle = m; g.fillRect(0, 0, q, q); eat(900, 0.10, 2); });
  cell("corner", (q) => { const m = g.createRadialGradient(0, 0, 0, 0, 0, q); [[0, 1], [0.18, 0.55], [0.5, 0.18], [1, 0]].forEach(([u, a]) => m.addColorStop(u, `rgba(255,255,255,${a})`)); g.fillStyle = m; g.fillRect(0, 0, q, q); });
  cell("blob", (q) => { const m = g.createRadialGradient(q / 2, q / 2, 0, q / 2, q / 2, q / 2); [[0, 1], [0.45, 0.62], [0.75, 0.18], [1, 0]].forEach(([u, a]) => m.addColorStop(u, `rgba(255,255,255,${a})`)); g.fillStyle = m; g.fillRect(0, 0, q, q); });
  cell("drips", (q) => { for (let i = 0; i < 15; i++) { const x = q * (0.08 + r() * 0.84), w = (2 + r() * 9) * k, l = q * (0.25 + r() * 0.7), m = g.createLinearGradient(0, 0, 0, l); m.addColorStop(0, `rgba(255,255,255,${0.25 + r() * 0.5})`); m.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = m; g.fillRect(x, 0, w, l); } spot(q / 2, 0, q * 0.45, 0.5); eat(500, 0.25, 2); });
  cell("ring", (q) => { for (const [cx, cy, R] of [[0.46, 0.5, 0.36], [0.62, 0.42, 0.24]]) { for (let n = 0; n < 90; n++) { const a = n / 90 * 6.283, w = R * (1 + 0.10 * Math.sin(a * 3 + cx * 9) + 0.05 * Math.sin(a * 7)); spot((cx + Math.cos(a) * w) * q, (cy + Math.sin(a) * w) * q, (6 + r() * 5) * k, 0.20); } spot(cx * q, cy * q, R * q, 0.22); } eat(400, 0.12, 2); });
  cell("scuffs", (q) => { for (let i = 0; i < 26; i++) line(q * (0.1 + r() * 0.75), q * (0.12 + r() * 0.76), (r() - 0.5) * 0.7, q * (0.05 + r() * 0.20), 1 + r() * 4, 0.12 + r() * 0.6, 0.3); eat(700, 0.5, 2); });
  cell("smear", (q) => { for (let n = 0; n < 4; n++) { const x = q * (0.15 + r() * 0.3), y = q * (0.2 + n * 0.17), a = -0.35 + r() * 0.5; for (let i = 0; i < 16; i++) line(x + r() * 6 * k, y + i * 2.2 * k, a, q * (0.35 + r() * 0.25), 1.5 + r() * 2.5, 0.05 + r() * 0.16, 0.25); } eat(600, 0.3, 2); });
  // Finger ends, four to a hand and life size, some of them dragged.
  cell("prints", (q) => { for (let i = 0; i < 9; i++) { const x = q * (0.18 + r() * 0.64), y = q * (0.16 + r() * 0.66), a = (r() - 0.5) * 1.5, al = 0.22 + r() * 0.5, drag = r() < 0.4 ? 10 + r() * 34 : 0; g.save(); g.translate(x, y); g.rotate(a); for (let f = 0; f < (r() < 0.3 ? 2 : 4); f++) { const fx = (f - 1.5) * (13 + r() * 3) * k, fy = [5, 0, 1, 7][f] * k + (r() - 0.5) * 4 * k, s = (4.6 + r() * 1.4) * k, b = al * (0.55 + r() * 0.45); g.save(); g.translate(fx, fy); g.scale(1, 1.4); spot(0, 0, s * 1.25, b * 0.75); g.strokeStyle = `rgba(255,255,255,${b * 0.55})`; g.lineWidth = 0.7 * k; for (let n = 1; n < 4; n++) { g.beginPath(); g.arc(0, s * 0.15, s * n / 4, r(), 5 + r()); g.stroke(); } g.restore(); if (drag) { const m = g.createLinearGradient(0, fy, 0, fy + drag * k); m.addColorStop(0, `rgba(255,255,255,${b * 0.45})`); m.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = m; g.fillRect(fx - s * 0.8, fy, s * 1.6, drag * k); } } g.restore(); } eat(500, 0.5, 2); });
  cell("scratch", (q) => { for (let i = 0; i < 22; i++) line(q * r(), q * r(), 0.8 + (r() - 0.5) * 1.1, q * (0.1 + r() * 0.5), 0.6 + r() * 0.8, 0.2 + r() * 0.7, 0.15); });
  cell("specks", (q) => { for (let i = 0; i < 420; i++) { const a = r() * 6.3, R = Math.pow(r(), 0.7) * q * 0.48; g.fillStyle = `rgba(255,255,255,${r() * 0.8})`; const s = (0.6 + r() * r() * 5) * k; g.fillRect(q / 2 + Math.cos(a) * R, q / 2 + Math.sin(a) * R, s, s * (0.5 + r())); } });
  cell("bloom", (q) => { for (let i = 0; i < 46; i++) { const a = r() * 6.3, R = r() * q * 0.3; spot(q / 2 + Math.cos(a) * R, q / 2 + Math.sin(a) * R, q * (0.04 + r() * 0.13), 0.12 + r() * 0.16); } eat(1500, 0.4, 3); });
  cell("ghost", (q) => { g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(q * 0.12, q * 0.12, q * 0.76, q * 0.76); g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 3 * k; g.strokeRect(q * 0.12, q * 0.12, q * 0.76, q * 0.76); eat(1600, 0.35, 3); });
  cell("haze", (q) => { g.fillStyle = "rgba(255,255,255,.16)"; g.fillRect(0, 0, q, q); for (let i = 0; i < 60; i++) spot(r() * q, r() * q, q * (0.06 + r() * 0.2), 0.10); for (let i = 0; i < 34; i++) line(q * r(), q * r(), 1.3 + r() * 0.6, q * (0.2 + r() * 0.5), 3 + r() * 8, 0.04 + r() * 0.05, 0.3); });
  cell("flies", (q) => { for (let i = 0; i < 24; i++) { const x = q * r(), y = q * (0.60 + r() * r() * 0.36); g.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`; g.beginPath(); g.ellipse(x, y, (1.5 + r() * 3) * k, (1 + r() * 1.6) * k, r() * 3, 0, 6.3); g.fill(); } });
  cell("crack", (q) => { const br = (x, y, a, l, w) => { for (let i = 0; i < 9 && w > 0.4; i++) { const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; line(x, y, a, l, w, 0.9, 0.05); x = nx; y = ny; a += (r() - 0.5) * 0.9; w *= 0.88; if (r() < 0.3) br(x, y, a + (r() - 0.5) * 2, l * 0.7, w * 0.6); } }; br(q * 0.1, q * 0.06, 1.0, q * 0.12, 1.7); });
  cell("tide", (q) => { for (let i = 0; i < 70; i++) spot(r() * q, r() * r() * q * 0.3, q * (0.05 + r() * 0.12), 0.30); eat(900, 0.4, 3); });
});

// ---------- Printed things ----------
// One small sheet for everything with print on it, baked once per language.
const ART = {   // u0, v0 (from the top), u1, v1
  notice: [0, 0, 0.5, 0.3125], page: [0.5, 0, 0.625, 0.17], page2: [0.625, 0, 0.75, 0.17], fire: [0.75, 0, 0.875, 0.17], load: [0.875, 0, 1, 0.17],
  exit: [0.5, 0.17, 0.6875, 0.265], mr: [0.6875, 0.17, 0.78, 0.265], phone: [0.78, 0.17, 0.875, 0.265], clock: [0.875, 0.17, 1, 0.295],
  floors: [0, 0.3125, 0.1875, 0.5625], fuse: [0.1875, 0.3125, 0.375, 0.5], screen: [0.375, 0.3125, 0.6875, 0.5], code: [0.6875, 0.3125, 1, 0.5],
  label: [0, 0.5625, 0.25, 0.6875], box: [0.25, 0.5, 0.5, 0.6875], plate: [0.5, 0.5, 0.75, 0.625], slice: [0.75, 0.5, 1, 0.6875],
};
const NEW_PAPER = { "#d8d3c4": "#f6f5f0", "#cfccc0": "#f7f6f2", "#cfd2ca": "#f4f7f4", "#c8c4b4": "#f4f2ea", "#a9a598": "#e6e7e6", "#8f8c84": "#dfe1e2", "#c6b878": "#ffe08a", "#c9cdc6": "#cfe8de", "#7d6547": "#c8a274", "#8a6f4e": "#c79f6c", "#7a4038": "#c8695a", "#5d6468": "#4f86a6", "#3f5a4a": "#4a9a7c", "#2f5f4a": "#2f8f68", "#8d8f8c": "#eceeed", "#6f726f": "#cfd4d4", "#1d6a48": "#1f9a63", "#c9a02c": "#ffd23c", "#2c3133": "#f4f3ef", "#c4c1b4": "#2f4a5c", "#8b887e": "#9aa0a4" };
function placeArt(c) {
  const fa = document.documentElement.lang === "fa";
  return painted("art", 1024, 1024, (g, S) => {
    const r = rng(77), R = (a, b) => a + r() * (b - a);
    const fill = (col, x, y, w, h) => { if (c) col = NEW_PAPER[col] || (c && col === "rgba(196,193,180,.62)" ? "rgba(47,74,92,.62)" : c && col === "rgba(196,193,180,.36)" ? "rgba(47,74,92,.34)" : col); g.fillStyle = col; g.fillRect(x, y, w, h); };
    const disc = (col, x, y, q) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, q, 0, 6.29); g.fill(); };
    const line = (col, lw, pts) => { g.strokeStyle = col; g.lineWidth = lw; g.lineCap = "round"; g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.stroke(); };
    const text = (s, x, y, px, col) => { g.fillStyle = (c && NEW_PAPER[col]) || col; g.font = `700 ${px}px ${fa ? "Vazirmatn, Tahoma" : "Helvetica, Arial"}, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, x, y); };
    const num = (n) => (window.fnum ? window.fnum(n) : String(n));
    const lines = (x, y, w, n, gap, col, th = 0.26) => { for (let i = 0; i < n; i++) fill(col, x, y + i * gap, w * (i % 5 === 4 ? R(0.3, 0.6) : R(0.84, 1)), Math.max(1, gap * th)); };
    // Paper yellows, curls and gets handled.
    const age = (w, h, a = 0.10) => { if (c) return; for (let i = 0; i < 9; i++) { const x = R(0, w), y = R(0, h), q = R(0.2, 0.6) * w, m = g.createRadialGradient(x, y, 0, x, y, q); m.addColorStop(0, `rgba(96,72,34,${a * R(0.3, 1)})`); m.addColorStop(1, "rgba(96,72,34,0)"); g.fillStyle = m; g.fillRect(0, 0, w, h); } for (let i = 0; i < w * 2; i++) fill(`rgba(50,40,24,${r() * 0.10})`, R(0, w), R(0, h), 1.2, 1.2); };
    const cell = (k, paint) => { const [a, b, u, v] = ART[k], w = (u - a) * S, h = (v - b) * S; g.save(); g.beginPath(); g.rect(a * S, b * S, w, h); g.clip(); g.translate(a * S, b * S); paint(w, h); g.restore(); };
    const memo = (w, h, head = "#5d6468") => { fill("#d8d3c4", 0, 0, w, h); fill(head, w * 0.10, h * 0.07, w * 0.46, h * 0.035); lines(w * 0.10, h * 0.16, w * 0.8, 6, h * 0.038, "#8b887e"); lines(w * 0.10, h * 0.45, w * 0.8, 9, h * 0.038, "#8b887e"); fill("#8b887e", w * 0.6, h * 0.88, w * 0.26, h * 0.012); };
    cell("notice", (w, h) => {
      fill("#7d6547", 0, 0, w, h); for (let i = 0; i < 2600; i++) fill(`rgba(${r() < 0.5 ? "42,28,14" : "178,146,104"},${R(0.05, 0.28)})`, R(0, w), R(0, h), 2, 2);
      const sheet = (x, y, a, b, rot, draw) => { g.save(); g.translate(x * w, y * h); g.rotate(rot); fill("rgba(20,12,4,.35)", 3, 5, a * w, b * h); g.beginPath(); g.rect(0, 0, a * w, b * h); g.clip(); draw(a * w, b * h); age(a * w, b * h, 0.16); disc("#4a4640", a * w / 2, 6, w / 150); g.restore(); };
      sheet(0.04, 0.10, 0.19, 0.62, -0.02, (a, b) => memo(a, b, "#7a4038")); sheet(0.26, 0.07, 0.19, 0.60, 0.015, (a, b) => memo(a, b)); sheet(0.48, 0.12, 0.29, 0.46, -0.01, (a, b) => { fill("#cfccc0", 0, 0, a, b); for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) { g.strokeStyle = "#8d8a80"; g.lineWidth = 1; g.strokeRect(a * (0.06 + x * 0.178), b * (0.10 + y * 0.105), a * 0.178, b * 0.105); if (r() < 0.5) fill("#6f7c86", a * (0.08 + x * 0.178), b * (0.14 + y * 0.105), a * R(0.05, 0.13), b * 0.03); } });
      sheet(0.80, 0.09, 0.16, 0.34, 0.04, (a, b) => { fill("#c6b878", 0, 0, a, b); lines(a * 0.14, b * 0.24, a * 0.7, 5, b * 0.13, "#6d6238"); }); sheet(0.50, 0.62, 0.17, 0.30, -0.05, (a, b) => { fill("#c9cdc6", 0, 0, a, b); lines(a * 0.12, b * 0.2, a * 0.76, 6, b * 0.11, "#7d8680"); }); sheet(0.74, 0.50, 0.21, 0.44, 0.02, (a, b) => memo(a, b, "#3f5a4a"));
    });
    cell("page", (w, h) => { memo(w, h); age(w, h); }); cell("page2", (w, h) => { memo(w, h, "#7a4038"); line("rgba(40,44,90,.7)", w * 0.012, [[w * 0.6, h * 0.86], [w * 0.68, h * 0.82], [w * 0.72, h * 0.87], [w * 0.84, h * 0.83]]); age(w, h, 0.16); });
    cell("fire", (w, h) => { fill("#cfd2ca", 0, 0, w, h); fill("#2f5f4a", 0, 0, w, h * 0.17); g.strokeStyle = "#5c625e"; g.lineWidth = w * 0.014; g.strokeRect(w * 0.12, h * 0.26, w * 0.76, h * 0.36); g.strokeRect(w * 0.12, h * 0.26, w * 0.30, h * 0.18); g.strokeRect(w * 0.58, h * 0.44, w * 0.30, h * 0.18); line("#2f6f52", w * 0.03, [[w * 0.30, h * 0.52], [w * 0.52, h * 0.52], [w * 0.52, h * 0.34], [w * 0.80, h * 0.34]]); disc("#9a3a2c", w * 0.30, h * 0.52, w * 0.035); lines(w * 0.12, h * 0.70, w * 0.76, 6, h * 0.04, "#83877f"); age(w, h); });
    cell("load", (w, h) => { fill("#8f8c84", 0, 0, w, h); for (let i = 0; i < 300; i++) fill(r() < 0.5 ? "rgba(0,0,0,.06)" : "rgba(255,255,255,.06)", 0, R(0, h), w, 1); text(num(8) + " ×", w * 0.38, h * 0.28, h * 0.17, "#25241f"); disc("#25241f", w * 0.72, h * 0.22, w * 0.055); fill("#25241f", w * 0.65, h * 0.28, w * 0.14, h * 0.09); text(num(630) + " kg", w * 0.5, h * 0.52, h * 0.125, "#25241f"); lines(w * 0.14, h * 0.68, w * 0.72, 4, h * 0.055, "#4a4842"); for (const x of [0.07, 0.93]) for (const y of [0.05, 0.95]) disc("#3a3833", w * x, h * y, w * 0.03); });
    cell("exit", (w, h) => { fill("#1d6a48", 0, 0, w, h); const W = "#d9e6dc", x = w * 0.42, k = h; fill(W, w * 0.62, k * 0.16, w * 0.22, k * 0.68); fill("#1d6a48", w * 0.65, k * 0.24, w * 0.16, k * 0.60); disc(W, x + k * 0.10, k * 0.22, k * 0.09); line(W, k * 0.13, [[x + k * 0.05, k * 0.38], [x - k * 0.06, k * 0.60]]); line(W, k * 0.08, [[x + k * 0.05, k * 0.38], [x + k * 0.24, k * 0.50]]); line(W, k * 0.08, [[x + k * 0.02, k * 0.36], [x - k * 0.18, k * 0.46]]); line(W, k * 0.09, [[x - k * 0.06, k * 0.60], [x + k * 0.12, k * 0.72], [x + k * 0.10, k * 0.88]]); line(W, k * 0.09, [[x - k * 0.06, k * 0.60], [x - k * 0.16, k * 0.76], [x - k * 0.34, k * 0.78]]); });
    cell("mr", (w, h) => { fill("#c9a02c", 0, 0, w, h); g.strokeStyle = "#1d1a12"; g.lineWidth = w * 0.045; g.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9); text("MR", w / 2, h * 0.53, h * 0.42, "#1d1a12"); age(w, h, 0.12); });
    cell("phone", (w, h) => { fill("#26282a", 0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.rotate(-0.7); g.strokeStyle = "#b9b8b0"; g.lineWidth = w * 0.11; g.lineCap = "round"; g.beginPath(); g.arc(0, h * 0.16, w * 0.28, 3.75, 5.67); g.stroke(); g.lineWidth = w * 0.17; g.beginPath(); g.moveTo(-w * 0.23, 0); g.lineTo(-w * 0.22, h * 0.05); g.moveTo(w * 0.23, 0); g.lineTo(w * 0.22, h * 0.05); g.stroke(); g.restore(); });
    cell("clock", (w) => { fill("#cfccc0", 0, 0, w, w); age(w, w, 0.14); for (let k = 0; k < 60; k++) { const a = k / 60 * 6.2832, big = k % 5 === 0; line("#23221f", w * (big ? 0.02 : 0.007), [[w / 2 + Math.sin(a) * w * (big ? 0.38 : 0.415), w / 2 - Math.cos(a) * w * (big ? 0.38 : 0.415)], [w / 2 + Math.sin(a) * w * 0.44, w / 2 - Math.cos(a) * w * 0.44]]); } });
    cell("floors", (w, h) => { fill("#2c3133", 0, 0, w, h); for (let i = 0; i < 4; i++) { const y = h * (0.86 - i * 0.24); text(num(i + 1), w * 0.17, y, h * 0.13, "#c4c1b4"); fill("rgba(196,193,180,.62)", w * 0.38, y - h * 0.03, w * [0.46, 0.34, 0.50, 0.40][i], h * 0.018); if (i !== 2) fill("rgba(196,193,180,.36)", w * 0.38, y + h * 0.015, w * [0.30, 0.42, 0.28, 0.34][i], h * 0.014); if (i) fill("rgba(196,193,180,.18)", w * 0.08, y + h * 0.12, w * 0.84, 1); } });
    cell("fuse", (w, h) => { fill("#8d8f8c", 0, 0, w, h); fill("#6f726f", w * 0.07, h * 0.12, w * 0.86, h * 0.44); for (let i = 0; i < 7; i++) { fill("#1f2122", w * (0.11 + i * 0.115), h * 0.19, w * 0.09, h * 0.30); fill(i === 4 ? "#8a3a2a" : "#b9b6aa", w * (0.13 + i * 0.115), h * (i === 4 ? 0.36 : 0.23), w * 0.05, h * 0.09); } fill("#c9c2a4", w * 0.10, h * 0.64, w * 0.80, h * 0.28); lines(w * 0.13, h * 0.68, w * 0.7, 5, h * 0.05, "#5a574c"); age(w, h, 0.2); });
    cell("screen", (w, h) => { fill("#10161b", 0, 0, w, h); fill("#25323c", 0, 0, w, h * 0.08); fill("#18222a", 0, h * 0.08, w * 0.17, h); lines(w * 0.02, h * 0.15, w * 0.12, 8, h * 0.09, "#46606f"); for (let y = 0; y < 13; y++) for (let x = 0; x < 6; x++) fill(r() < 0.12 ? "#7a5a38" : "#3f5866", w * (0.20 + x * 0.13), h * (0.15 + y * 0.062), w * R(0.05, 0.11), h * 0.018); });
    cell("code", (w, h) => { fill("#d3d8da", 0, 0, w, h); fill("#8ba0ac", 0, 0, w, h * 0.09); lines(w * 0.24, h * 0.20, w * 0.66, 14, h * 0.054, "#8f979b"); fill("#b9c2c6", 0, h * 0.09, w * 0.18, h); });
    cell("label", (w, h) => { fill("#c8c4b4", 0, 0, w, h); fill("#7a4038", 0, 0, w * 0.18, h); lines(w * 0.24, h * 0.2, w * 0.66, 5, h * 0.14, "#55534a"); age(w, h, 0.2); });
    cell("box", (w, h) => { fill("#8a6f4e", 0, 0, w, h); for (let i = 0; i < 500; i++) fill(`rgba(40,24,8,${R(0, 0.12)})`, R(0, w), R(0, h), w * 0.03, 1); fill("rgba(150,132,96,.55)", 0, h * 0.42, w, h * 0.13); fill("#c9c5b6", w * 0.58, h * 0.62, w * 0.30, h * 0.24); lines(w * 0.61, h * 0.67, w * 0.24, 4, h * 0.045, "#4c4a42"); age(w, h, 0.25); });
    cell("plate", (w, h) => { fill("#a9a598", 0, 0, w, h); g.strokeStyle = "#5a574e"; g.lineWidth = 2; g.strokeRect(w * 0.03, h * 0.06, w * 0.94, h * 0.88); lines(w * 0.08, h * 0.2, w * 0.84, 5, h * 0.14, "#4b4942"); });
    cell("slice", (w, h) => { fill("#07090a", 0, 0, w, h); for (let k = 0; k < 6; k++) { const x = w * (0.18 + (k % 3) * 0.32), y = h * (0.27 + ((k / 3) | 0) * 0.46), q = h * 0.17; disc("#5d6468", x, y, q); disc("#15191b", x, y, q * 0.86); disc("#6d757a", x, y, q * 0.78); for (let i = 0; i < 26; i++) line("#3a4144", 1.4, [[x + R(-0.6, 0.6) * q, y + R(-0.6, 0.6) * q], [x + R(-0.6, 0.6) * q, y + R(-0.6, 0.6) * q]]); disc("#1a1f22", x - q * 0.13, y, q * 0.12); disc("#1a1f22", x + q * 0.13, y, q * 0.12); } });
  }, fa + (c ? "-clean" : ""));
}
// What the bright office looks out on, and into: trees and sky, and the two
// colleagues in the meeting room, a little out of focus.
const viewOut = () => { const q = sceneQuality(), key = "garden" + q; if (!_sheets.has(key)) _sheets.set(key, gardenView({ w: q === "low" ? 512 : 1024, h: q === "low" ? 256 : 512, horizon: 0.66, seed: 11 })); return _sheets.get(key).clone(); };
const meeting = () => painted("meeting-day", 512, 470, (g, w, h) => {
  const c0 = document.createElement("canvas"); c0.width = 256; c0.height = 235; const c = c0.getContext("2d"), E = (col, x, y, a, b, t = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, t, 0, 6.3); c.fill(); }, R = (col, x, y, a, b) => { c.fillStyle = col; c.fillRect(x, y, a, b); };
  let m = c.createLinearGradient(0, 0, 0, 235); m.addColorStop(0, "#fbfaf6"); m.addColorStop(1, "#e4e0d6"); c.fillStyle = m; c.fillRect(0, 0, 256, 235);
  R("#c9b99c", 0, 192, 256, 43); R("#d8e9f2", 18, 26, 74, 88); R("#bfe0a8", 18, 84, 74, 30); E("#8fc078", 34, 84, 20, 14); E("#a4cf8a", 70, 82, 26, 16); R("#ffffff", 52, 26, 4, 88); R("#ffffff", 14, 22, 82, 5); R("#ffffff", 14, 112, 82, 5);
  R("#ffffff", 122, 34, 112, 66); c.strokeStyle = "#c3c8ca"; c.lineWidth = 3; c.strokeRect(122, 34, 112, 66); c.strokeStyle = "#4f86a6"; c.lineWidth = 2.4; c.beginPath(); c.moveTo(134, 86); c.lineTo(152, 72); c.lineTo(168, 78); c.lineTo(190, 52); c.stroke(); for (let i = 0; i < 3; i++) R(["#e08a5a", "#6fae8c", "#9aa0a4"][i], 202, 48 + i * 12, 24 - i * 5, 4);
  // someone listening, someone with an idea; both turned a little this way
  const who = (x, y, top, skin, hair, long, dir) => { if (long) E(hair, x, y + 8, 17, 24); E(top, x, y + 66, 32, 40); E(top, x - 24, y + 72, 11, 26, 0.35); E(top, x + 24, y + 72, 11, 26, -0.35); R(skin, x - 6, y + 14, 12, 18); E(skin, x, y, 13.5, 17); E(hair, x - dir * 1.5, y - 9.5, 15, 10.5); E(hair, x - dir * 11, y - 2, 4.5, 10); c.fillStyle = "#3a2c24"; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + dir * 3 + s * 5, y + 1, 1.5, 0, 6.3); c.fill(); } c.strokeStyle = "#a85a4c"; c.lineWidth = 1.8; c.beginPath(); c.arc(x + dir * 3, y + 5.5, 4.6, 0.35, 2.8); c.stroke(); };
  who(72, 96, "#5f93b8", "#e2b48e", "#5a3a26", true, 1); who(182, 92, "#e0a35a", "#b9845e", "#2c211b", false, -1);
  E("#e2b48e", 104, 168, 8, 5.5, 0.3); E("#b9845e", 146, 160, 8, 6, -0.5);
  c.fillStyle = "#e6cba4"; c.beginPath(); c.ellipse(128, 190, 118, 22, 0, 0, 6.3); c.fill(); E("#d3b48a", 128, 206, 118, 14); E("#e6cba4", 128, 188, 118, 21); R("#ffffff", 92, 180, 26, 12); R("#eceae4", 150, 178, 30, 14); E("#ffffff", 60, 182, 7, 5); E("#4f86a6", 206, 184, 7, 5);
  g.imageSmoothingQuality = "high"; g.filter = `blur(${w / 512}px)`; g.drawImage(c0, 0, 0, w, h); g.filter = "none";
  g.fillStyle = "rgba(255,255,255,.10)"; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(255,255,255,.42)"; g.fillRect(0, h * 0.60, w, h * 0.05); g.fillRect(0, h * 0.665, w, h * 0.012);
});
// A piece of sky for a ceiling: scanner rooms really do hang these over the table.
const skyPanel = () => painted("sky-panel", 256, 512, (g, w, h) => {
  const q = rng(14), m = g.createLinearGradient(0, 0, w * 0.4, h); m.addColorStop(0, "#5fa8e6"); m.addColorStop(1, "#a9d6f6"); g.fillStyle = m; g.fillRect(0, 0, w, h);
  for (const [cx, cy, s] of [[0.30, 0.30, 0.34], [0.78, 0.62, 0.30], [0.18, 0.86, 0.22]]) for (let i = 0; i < 34; i++) { const a = q() * 6.3, R = Math.sqrt(q()) * s * w, x = cx * w + Math.cos(a) * R * 1.3, y = cy * h + Math.sin(a) * R * 0.6, k = (0.07 + q() * 0.11) * w, b = g.createRadialGradient(x, y, 0, x, y, k); b.addColorStop(0, "rgba(255,255,255,.55)"); b.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = b; g.fillRect(x - k, y - k, k * 2, k * 2); }
  g.strokeStyle = "#7a5f4c"; g.lineCap = "round"; const twig = (x, y, a, l, t) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.lineWidth = t; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (t > w * 0.006) { twig(X, Y, a - 0.4 + q() * 0.2, l * 0.76, t * 0.7); twig(X, Y, a + 0.25 + q() * 0.3, l * 0.7, t * 0.62); } else for (let i = 0; i < 5; i++) { g.fillStyle = q() < 0.6 ? "rgba(255,240,244,.95)" : "rgba(248,196,212,.95)"; g.beginPath(); g.arc(X + (q() - 0.5) * w * 0.09, Y + (q() - 0.5) * w * 0.09, w * (0.012 + q() * 0.014), 0, 6.3); g.fill(); } };
  twig(w * 1.02, h * 0.10, 2.5, w * 0.20, w * 0.030); twig(w * -0.02, h * 0.98, -0.8, w * 0.20, w * 0.030);
});
// A person in brushed steel or dark glass: colours and a posture, no features.
function smearTex(me) {
  const c = document.createElement("canvas"); c.width = 48; c.height = 144;
  const g = c.getContext("2d"), css = (h, k = 1) => { const q = new THREE.Color(h).multiplyScalar(k); return "#" + q.getHexString(); };
  const lay = (col, x, y, w, h) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 6.3); g.fill(); };
  const dark = css(0x2a2d33);
  g.setTransform(0.88, 0, 0, 0.84, 2.9, 17);                    // room around it for the smear to fade into
  lay(dark, 19, 108, 6, 34); lay(dark, 29, 108, 6, 34);
  g.fillStyle = css(me.top, 0.8); g.beginPath(); g.moveTo(12, 34); g.quadraticCurveTo(24, 24, 36, 34); g.lineTo(37, 84); g.lineTo(11, 84); g.fill();
  lay(css(me.top, 0.62), 9, 50, 4, 20); lay(css(me.top, 0.62), 39, 50, 4, 20); lay(css(me.skin, 0.8), 8, 76, 3, 9); lay(css(me.skin, 0.8), 40, 76, 3, 9);
  lay(css(me.hair, 0.9), 24, 13, 8, 11); lay(css(me.skin, 0.85), 24, 16, 5.6, 8.5);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const d = g.getImageData(0, 0, 48, 144), s = d.data, out = new Float32Array(48 * 144 * 4), A = new Float32Array(48 * 144 * 4);
  for (let i = 0; i < 48 * 144; i++) { const a = s[i * 4 + 3] / 255; for (let k = 0; k < 3; k++) A[i * 4 + k] = s[i * 4 + k] * a; A[i * 4 + 3] = a; }
  // Drawn out upright, the way brushed steel drags a reflection.
  const pass = (src, dst, dx, dy, R) => { for (let y = 0; y < 144; y++) for (let x = 0; x < 48; x++) for (let k = 0; k < 4; k++) { let v = 0; for (let n = -R; n <= R; n++) { const X = x + n * dx, Y = y + n * dy; if (X >= 0 && X < 48 && Y >= 0 && Y < 144) v += src[(Y * 48 + X) * 4 + k]; } dst[(y * 48 + x) * 4 + k] = v / (2 * R + 1); } };
  pass(A, out, 0, 1, 8); pass(out, A, 1, 0, 2); pass(A, out, 0, 1, 6); pass(out, A, 1, 0, 2);
  for (let i = 0; i < 48 * 144; i++) { const a = A[i * 4 + 3]; for (let k = 0; k < 3; k++) s[i * 4 + k] = a > 0.002 ? A[i * 4 + k] / a : 60; s[i * 4 + 3] = Math.min(255, a * 285 * (0.86 + 0.28 * Math.sin((i % 48) * 5.1) * Math.sin((i % 48) * 1.7))); }
  // The steel is grey and so is everything in it.
  for (let i = 0; i < 48 * 144; i++) { const l = s[i * 4] * 0.3 + s[i * 4 + 1] * 0.55 + s[i * 4 + 2] * 0.15; for (let k = 0; k < 3; k++) s[i * 4 + k] = s[i * 4 + k] * 0.62 + l * 0.38; }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// The inside of a box as its own walls reflect it: a small panorama worked out
// face by face, so steel in a lift mirrors a lift and not a photo studio.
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

// ---------- Enclosed ----------
function setupEnclosed(scene, camera, level, levelIdx, ctx) {
  // Five real places, one door each. Nothing here ever moves toward you: the
  // old scene squeezed its walls in and hid the door, which taught the very
  // thing claustrophobia already believes. The fear comes from what a tight
  // place truly is — surfaces close enough to see their scratches, one tired
  // lamp, a ceiling that stays in the frame, a door that shuts the rest of the
  // building out — and the space keeps its size, the air keeps moving, and the
  // way out is always there and always works.
  //   0 a small interview room · 1 an office phone booth · 2 a small lift
  //   3 a storage closet · 4 an MRI scanner (you lie on the table)
  const rung = Math.max(0, Math.min(4, levelIdx || 0));
  const V = ctx || sceneContext("enclosed", rung, false);
  const MRI = rung === 4, LIFT = rung === 2;
  // The same five rooms by day and in good repair: a new office, a new lift, a
  // tidy store, a sunny scanner room. Sizes, doors and rules are untouched.
  const BRIGHT = V.place === "brightrooms";
  const add = (o) => { scene.add(o); return o; };
  const r = scene.userData && scene.userData.renderer;
  if (r) r.toneMappingExposure = 1.0;
  scene.background = new THREE.Color(BRIGHT ? 0xdfe8ec : 0x060708);
  scene.fog = null;
  let calm = false;                                            // reduced motion
  try { calm = localStorage.getItem("fobia.reducedMotion") === "1" || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch {}
  // The traveler's own colours, for reflections and for the hand on the table.
  const me = { skin: 0xd4a07a, top: 0x4d7f7a, hair: 0x4a3222 };
  try { const C = window.Character, c = C && C.loadCharacter(); if (c) for (const [k, f] of [["skin", "skinHex"], ["top", "topHex"], ["hair", "hairHex"]]) { const v = C.hexToInt(C[f](c)); if (Number.isFinite(v)) me[k] = v; } } catch {}

  // ---- Kit ----
  // Places are built out of many small parts and drawn as one mesh per
  // material: colour lives in the vertices. Collision is separate (solid()).
  const LOW = sceneQuality() === "low";
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _col = new THREE.Color();
  const mesh = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast && !IS_LOW_POWER; m.receiveShadow = true; return m; };
  const std = (hex, rough = 0.6, metal = 0, extra) => new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: rough, metalness: metal }, extra || {}));
  // Texture coordinates in metres, on every face of a box.
  const metres = (g, w, h, d) => { const u = g.attributes.uv, n = u.count / 6; [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]].forEach(([a, b], f) => { for (let i = f * n; i < (f + 1) * n; i++) u.setXY(i, u.getX(i) * a, u.getY(i) * b); }); return g; };
  const uvBy = (g, a, b, ox = 0, oy = 0) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, ox + u.getX(i) * a, oy + u.getY(i) * b); return g; };
  const rbox = (w, h, d, rad, seg = 3) => {
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
    const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), inner = new THREE.Vector3();
    const hx = w / 2 - rad, hy = h / 2 - rad, hz = d / 2 - rad;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      inner.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
      v.sub(inner); if (v.lengthSq() > 1e-9) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(rad); }
      p.setXYZ(i, inner.x + v.x, inner.y + v.y, inner.z + v.z);
    }
    return metres(g, w, h, d);
  };
  const box = (w, h, d) => metres(new THREE.BoxGeometry(w, h, d), w, h, d);
  const plane = (w, h, sx = 1, sy = 1) => uvBy(new THREE.PlaneGeometry(w, h, sx, sy), w, h);
  const flat = (w, d) => plane(w, d).rotateX(-Math.PI / 2);
  const cyl = (r0, r1, h, n = 16, open = false) => uvBy(new THREE.CylinderGeometry(r0, r1, h, LOW ? Math.min(n, 10) : n, 1, open), 6.283 * Math.max(r0, r1), h);
  const ball = (q, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(q, LOW ? 10 : 18, LOW ? 8 : 12).scale(sx, sy, sz);
  const ring = (R, t, a = 6.2832, n = 24) => new THREE.TorusGeometry(R, t, LOW ? 5 : 8, LOW ? Math.min(n, 16) : n, a);
  const pipe = (pts, rad, n = 24) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.1); return uvBy(new THREE.TubeGeometry(c, LOW ? n >> 1 : n, rad, LOW ? 7 : 12), c.getLength(), 6.283 * rad); };
  const pic = (k, w, h) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv, [a, b, c, d2] = ART[k]; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); return g; };
  const vc = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  // Bright: old greys and browns come out pale, colours come out clear. What a
  // thing is painted now can be named outright (NEW), or given as raw(hex).
  const raw = (h) => h | 0x1000000, BIRCH = 0xe2c69c, _hsl = {};
  const NEW = BRIGHT ? new Map([[0x57503f, 0x5f9c94], [0x5d6b70, 0x5f9ab4], [0x7f8074, 0xe2c69c], [0x6f654e, 0xe2c69c], [0x4b4f4b, 0xf7f6f3], [0x474b48, 0xf7f6f3], [0x6f726a, 0xe2c69c], [0x6b6f67, 0xe2c69c], [0x8f8b7e, 0xe8cfa8], [0x6a1d16, 0xd23a2c], [0x7a231a, 0xd23a2c], [0x090b0c, 0xcfe6ee], [0x0a0c0d, 0xcfe6ee], [0x2b2a27, 0xd3b286], [0x3a3936, 0xd8dbdc], [0x6b6962, 0xe2c69c], [0x5f635f, 0xf3f1ec], [0x676b66, 0xfaf9f6], [0x74716a, 0xc6cbcd], [0x6b6d68, 0xeceeec], [0x97927f, 0xfdfcf8], [0x9d998b, 0xfdfcf8], [0x8c887a, 0xfdfcf8],
    ...[[], [[0x3a3c3e, 0xf1eee7], [0x2e3031, 0xe2c69c], [0x1b1c1d, 0x747d82], [0x3d3f41, 0x6f978c], [0x5c5e61, 0x8dbcae], [0x86888a, 0xa9d0c4], [0x7d7f81, 0x9cc7ba], [0x3c3a37, 0xe2c69c], [0x8d8a82, 0xe8cfa8], [0x34383c, 0x5b8fb4], [0x55585b, 0xa5cabb], [0x63676a, 0xf3f1ec], [0x6b6f72, 0xfaf9f6], [0x7d7f7e, 0xf3f1ec], [0x888a88, 0x8fbfb1], [0x4a4844, 0xe8cfa8], [0x3d3f40, 0xf7f6f3], [0x2b2c2d, 0x5a6266], [0x4b4b49, 0xe4e6e6], [0x1f2021, 0x39434a]],
      [[0x6d6a60, 0xf3f2ee], [0x5a4436, 0xf3f2ee], [0x45433e, 0xd9dbdb], [0x55534c, 0xc9ced1], [0x080807, 0x9aa1a5], [0x5b5953, 0xc9ced1], [0x5c5a53, 0xf6f6f4], [0xb8742c, 0x2f8f9f]],
      [[0x8d897c, 0xf3f2ee], [0x6a4a34, 0xf3f2ee], [0x5b5a55, 0xf3f2ee], [0x86816f, 0xf3f2ee], [0x55534c, 0xdfe2e2], [0x4b4a45, 0xdfe2e2], [0x3f443f, 0xf7f6f3], [0x5d665e, 0xe2c69c], [0x4f5a60, 0x5f9ab4], [0x4c4f4c, 0xeef0f0], [0xa39478, 0xe8cfa8], [0x57503f, 0xf7f6f3], [0x6d5c44, 0xe2c69c], [0x3f5a6a, 0x4f9ac0], [0x8d8a80, 0xf6f3ea], [0x6a2a20, 0xe2604c], [0x5e2a20, 0xd9483a], [0x7a5a3a, 0xf0b45a], [0x5f665f, 0x86b89a], [0x4d565c, 0x5f93b8], [0x6a5a34, 0xf2cf6a], [0x7d6a4a, 0xe2c69c], [0x5f625e, 0x7fb4d0], [0x74716a, 0xf2f0ea], [0x5d5a53, 0xdfe4e4], [0x6a2a1e, 0xe2604c]],
      [[0x59646a, 0x5f9ab4], [0x7e8a8c, 0xa9d0dc], [0x9aa09d, 0xf2f3f0], [0x5f6766, 0xf7f8f8], [0x7f8785, 0xe2c69c], [0x8a918f, 0xe2c69c], [0x6f7573, 0xf2f4f4], [0x2f3638, 0x6f8f9c], [0x3b4144, 0x5f8f9c], [0x7e959b, 0x8fc0cc], [0x6b8289, 0x7fb2c0], [0x23292b, 0x4f7f90], [0x3f4645, 0xa9b6ba], [0x4d5452, 0xb9c4c8]]][rung]]) : null;
  const paint = (h) => {
    if (!BRIGHT || h >= 0x1000000) return h & 0xffffff;
    if (NEW.has(h)) return NEW.get(h);
    _col.setHex(h).getHSL(_hsl, THREE.SRGBColorSpace); const { h: H, s: S, l } = _hsl;
    if (l < 0.22) return h;
    return S > 0.28 ? _col.setHSL(H, Math.min(0.75, S * 1.2), Math.min(0.82, l * 1.3), THREE.SRGBColorSpace).getHex() : _col.setHSL(H, S * 0.35, Math.min(0.95, 0.42 + (l - 0.22) * 1.15), THREE.SRGBColorSpace).getHex();
  };
  const surf = (k, o, nk = 1) => { if (BRIGHT) k = { block: "paint", rubber: "lino", board: "paint" }[k] || k; const T = SURF[k](BRIGHT), m = vc({ ...T, metalness: 1, roughness: 1, ...o }); if (k !== "steel") m.metalness = 0; m.normalScale.setScalar(nk); return m; };
  // (No reflection map on the two rooms whose light goes off: there, metal is paint.)
  const shiny = rung !== 0 && rung !== 3;
  const MAKE = {
    wall: () => surf("paint", { envMapIntensity: 0.25 }),
    gloss: () => surf("paint", { roughness: 0.66, envMapIntensity: 0.4 }, 0.42),
    lobby: () => surf("paint", { roughness: 0.66, envMapIntensity: 0.3 }, 0.6),
    block: () => surf("block", { envMapIntensity: 0.25 }),
    ceil: () => surf("ceil", { envMapIntensity: 0.2 }),
    lino: () => surf("lino", { envMapIntensity: 0.5 }),
    carpet: () => surf("carpet", { envMapIntensity: 0.1 }),
    felt: () => surf("felt", { envMapIntensity: 0.12 }),
    steel: () => surf("steel", { envMapIntensity: 1 }),
    rubber: () => surf("rubber", { envMapIntensity: 0.4 }),
    board: () => surf("board", { envMapIntensity: 0.2 }),
    waffle: () => surf("waffle", { envMapIntensity: 0.1 }),
    plastic: () => surf("grain", { roughness: 0.72, envMapIntensity: 0.5 }, 0.5),
    plain: () => vc({ roughness: 0.62, envMapIntensity: 0.35 }),
    metal: () => vc({ roughness: 0.42, metalness: shiny ? 0.85 : 0.25, envMapIntensity: 0.9 }),
    cloth: () => vc({ roughness: 0.98, envMapIntensity: 0.1 }),
    art: () => vc({ map: placeArt(BRIGHT), roughness: 0.75, envMapIntensity: 0.2 }),
    glow: () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    // Lit, like what it lies on: a stain must go dark with the room.
    grime: () => vc({ map: grimeSheet(), roughness: 1, envMapIntensity: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
  const M = {}, mat = (k) => M[k] || (M[k] = MAKE[k]());
  const bins = new Map();
  let frame = null, frameRy = 0;          // where the next parts stand
  const at = (x, y, z, ry = 0) => { frame = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); frameRy = ry; };
  const room0 = () => { frame = null; frameRy = 0; };
  const put = (key, geo, hex = 0xffffff, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, alpha = null) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k);
    g.applyMatrix4(_m4.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
    if (frame) g.applyMatrix4(frame);
    _col.set(paint(hex)); const n = g.attributes.position.count, w = alpha == null ? 3 : 4, col = new Float32Array(n * w);
    for (let i = 0; i < n; i++) { col[i * w] = _col.r; col[i * w + 1] = _col.g; col[i * w + 2] = _col.b; if (w === 4) col[i * w + 3] = alpha; }
    g.setAttribute("color", new THREE.BufferAttribute(col, w));
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(g);
  };
  const bake = (parent) => {
    for (const [k, list] of bins) {
      const m = new THREE.Mesh(mergeGeometries(list), mat(k)), fx = /^(glow|grime)$/.test(k);
      m.castShadow = !IS_LOW_POWER && !fx; m.receiveShadow = !fx || k === "grime";
      m.userData.noCollide = true; m.userData.ssaoSkip = k === "grime"; if (k === "grime") m.renderOrder = 1;
      if (parent) parent.add(m); else { m.userData.noPick = true; add(m); }
    }
    bins.clear();
  };
  // Parts that move together (a door leaf, the lift's panel): their own group.
  const group = (fn) => { const keep = new Map(bins), f0 = frame, r0 = frameRy; bins.clear(); room0(); fn(); const g = new THREE.Group(); bake(g); keep.forEach((v, k) => bins.set(k, v)); frame = f0; frameRy = r0; return g; };
  const unseen = new THREE.MeshBasicMaterial();
  const solid = (w, h, d, x, y, z) => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), unseen)); m.position.set(x, y, z); if (frame) { m.position.applyMatrix4(frame); m.rotation.y = frameRy; } m.visible = false; m.userData.noPick = true; };
  const noCol = (o) => { o.traverse((c) => { c.userData.noCollide = true; }); return o; };
  // Dirt: a shape from the sheet, this big, facing +z of the current frame
  // (rx −π/2 lays it on a floor). `hex` is what it is made of, `a` how much.
  const DUST = 0x8d8678, BLACK = 0x0b0a08, SOOT = 0x15120d, BROWN = 0x3b2812, RUST = 0x5a2c12;
  const grime = (k, w, h, x, y, z, hex = SOOT, a = 0.4, rx = 0, rz = 0, ry = 0) => {
    if (BRIGHT) { if (GRIME[k] > 2 || hex > 0x151515) return; a *= rung === 3 || LIFT ? 0.34 : 0.28; }      // (only the soft shade in the corners stays)
    const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv, n = GRIME[k];
    for (let i = 0; i < 4; i++) u.setXY(i, ((n % 4) + 0.01 + 0.98 * u.getX(i)) / 4, 1 - (((n / 4) | 0) + 0.99 - 0.98 * u.getY(i)) / 4);
    put("grime", g, hex, x, y, z, rx, ry, rz, a);
  };
  const FLAT = -Math.PI / 2;
  const shade = (w, d, x, z, y = 0.004, a = 0.6) => grime("blob", w, d, x, y, z, BLACK, a, FLAT);
  // Shade gathered along the edges of a rectangle w × h in the frame's xy plane.
  const edges = (w, h, x, y, z, a, d = 0.3, sides = "tblr") => {
    if (sides.includes("t")) grime("edge", w, d, x, y + h / 2 - d / 2, z, BLACK, a);
    if (sides.includes("b")) grime("edge", w, d, x, y - h / 2 + d / 2, z, BLACK, a, 0, Math.PI);
    if (sides.includes("l")) grime("edge", h, d, x - w / 2 + d / 2, y, z, BLACK, a, 0, Math.PI / 2);
    if (sides.includes("r")) grime("edge", h, d, x + w / 2 - d / 2, y, z, BLACK, a, 0, -Math.PI / 2);
  };
  const edgesFlat = (x0, x1, z0, z1, y, a, d = 0.35, down = false) => {
    const w = x1 - x0, l = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rx = down ? Math.PI / 2 : FLAT;
    // (rx turns the sheet onto the floor or the ceiling; rz picks the edge.)
    const e = (len, x, z, dir) => grime("edge", len, d, x, y, z, BLACK, a, rx, dir);
    e(w, cx, z0 + d / 2, down ? Math.PI : 0); e(w, cx, z1 - d / 2, down ? 0 : Math.PI);
    e(l, x0 + d / 2, cz, Math.PI / 2); e(l, x1 - d / 2, cz, -Math.PI / 2);
  };
  // A diffuser that has been up there for years: yellow at the rim, brown at
  // the ends of the tube, small dead things along one side.
  let diffT = null;
  const diffuser = () => diffT || (diffT = painted("diffuser", 256, 256, (g, w, h) => {
    const q = rng(61); g.fillStyle = "#fffaf0"; g.fillRect(0, 0, w, h);
    for (const [x0, y0, x1, y1] of [[0, 0, w * 0.22, 0], [w, 0, w * 0.78, 0], [0, 0, 0, h * 0.2], [0, h, 0, h * 0.8]]) { const m = g.createLinearGradient(x0, y0, x1, y1); m.addColorStop(0, "rgba(140,100,40,.62)"); m.addColorStop(1, "rgba(190,150,80,0)"); g.fillStyle = m; g.fillRect(0, 0, w, h); }
    for (let i = 0; i < 5; i++) { const x = q() * w, y = q() * h, R = (0.1 + q() * 0.25) * w, m = g.createRadialGradient(x, y, 0, x, y, R); m.addColorStop(0, "rgba(120,84,30,.24)"); m.addColorStop(1, "rgba(120,84,30,0)"); g.fillStyle = m; g.fillRect(0, 0, w, h); }
    g.fillStyle = "rgba(30,20,8,.75)"; for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(q() * w, h * (0.72 + q() * 0.26), w * (0.004 + q() * 0.008), w * 0.004, q() * 3, 0, 6.3); g.fill(); }
  }));
  const evenT = () => diffT || (diffT = painted("diffuser-clean", 64, 64, (g, w, h) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.strokeStyle = "rgba(190,205,214,.5)"; g.lineWidth = w * 0.05; g.strokeRect(0, 0, w, h); }));
  const lightPanel = (w, d, x, y, z, hex = 0xf4f6ff, e = 1, T = BRIGHT ? evenT() : diffuser()) => {
    if (BRIGHT) { hex = T === diffT ? 0xfffaf0 : 0xffffff; e = Math.max(0.9, e); }
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: BRIGHT ? 0x20242a : 0x9a958a, map: T, emissive: hex, emissiveMap: T, emissiveIntensity: e, roughness: 0.5, envMapIntensity: 0.2 })));
    m.rotation.x = Math.PI / 2; m.position.set(x, y - 0.004, z); m.userData.noCollide = true; return m;
  };
  const warm = V.range(0, 1);                                  // lamp temperature drifts per visit
  const IRON = 0x2f3133, STEEL = 0x8f8d87, CREAM = 0xb9b3a2, WHITE = 0xc4c0b4;

  // One wall, given by the middle of its room-side face: the slab with its
  // holes (doors, windows), the darker gloss band to hip height, skirting, and
  // the shade that gathers where it meets floor, ceiling and the next wall.
  const wall = (cx, cz, w, ry, top, o) => {
    if (BRIGHT) o = { ...o, clean: true };
    at(cx, o.y != null ? o.y : -1, cz, ry);
    const T = o.t || 0.1, slab = (x0, x1, y0, y1) => { if (x1 - x0 > 0.004 && y1 - y0 > 0.004) { const g = box(x1 - x0, y1 - y0, T); uvBy(g, 1, 1, x0, y0); put(o.mat || "wall", g, o.up, (x0 + x1) / 2, (y0 + y1) / 2, -T / 2); } };
    let x = -w / 2, from = x; const runs = [];
    for (const q of (o.holes || []).slice().sort((a, b) => a.x - b.x)) {
      const a = q.x - q.w / 2, b = q.x + q.w / 2, y0 = q.y0 || 0;
      slab(x, a, 0, top); slab(a, b, 0, y0); slab(a, b, q.y1, top); x = b;
      if (y0 < 0.1) { runs.push([from, a]); from = b; }
    }
    slab(x, w / 2, 0, top); runs.push([from, w / 2]);
    const ao = o.ao != null ? o.ao : 0.55;
    grime("edge", w, 0.34, 0, top - 0.17, 0.002, BLACK, ao * 0.8);
    for (const s of [-1, 1]) grime("edge", top, 0.32, s * (w / 2 - 0.16), top / 2, 0.0022, BLACK, ao * 0.75, 0, -s * Math.PI / 2);
    for (const [a, b] of runs) {
      const l = b - a, m = (a + b) / 2; if (l < 0.02) continue;
      if (o.dado) { put(o.dadoMat || "gloss", uvBy(box(l, o.h, 0.004), 1, 1, a), o.dado, m, o.h / 2, 0.002); if (o.line) put("plain", box(l, 0.022, 0.003), o.line, m, o.h + 0.011, 0.0025); }
      if (o.skirt) put("plain", box(l, 0.10, 0.014), o.skirt, m, 0.05, 0.007);
      grime("edge", l, 0.42, m, 0.21, 0.0062, BLACK, ao, 0, Math.PI);
      if (!o.clean && l > 0.5) { grime("scuffs", Math.min(l, 1.5), 0.5, m + (l > 1.6 ? 0.3 : 0), 0.42, 0.0066, SOOT, 0.55); grime("tide", l, 0.34, m, 0.17 + (o.skirt ? 0.02 : 0), 0.0158, BROWN, 0.5, 0, Math.PI); }
      if (!o.thin) solid(l, top, 0.1, m, top / 2, -0.05);
    }
    room0();
  };
  const screws = (list, z, hex = 0x4a4844, q = 0.006) => { for (const [x, y] of list) { put("metal", cyl(q, q, 0.004, 10), hex, x, y, z, Math.PI / 2); put("plain", box(q * 1.6, 0.0016, 0.001), 0x141312, x, y, z + 0.0021, 0, 0, x * 40 + y * 17); } };
  // A steel troffer in a tiled ceiling (tubes behind yellowed plastic).
  const troffer = (w, d, x, y, z, hex, e, lit = true) => { put("plain", box(w + 0.05, 0.02, d + 0.05), 0x8f8c82, x, y - 0.006, z); const p = lightPanel(w, d, x, y - 0.0145, z, hex, lit ? e : 0.02); return p; };
  // An A4 sheet, taped or pinned: a hair off the wall and never quite straight.
  const paper = (k, w, h, x, y, z, rz = 0) => { put("art", pic(k, w, h), 0xffffff, x, y, z + 0.0022, 0, 0, rz); grime("blob", w * 1.35, h * 1.25, x + 0.004, y - 0.008, z + 0.001, BLACK, 0.35); };
  const carton = (w, h, d, x, y, z, ry = 0, hex = 0xffffff) => { const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, [a, b, c, d2] = ART.box; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); put("art", g, hex, x, y + h / 2, z, 0, ry); };
  const hookArm = (x, y, z, ry, len = 0.09) => { at(x, y, z, ry); put("metal", cyl(0.017, 0.017, 0.008), STEEL, 0, 0.02, 0.004, Math.PI / 2); put("metal", cyl(0.005, 0.005, len, 8), STEEL, 0, 0.012, len / 2, Math.PI / 2); put("metal", ball(0.008), STEEL, 0, 0.018, len); room0(); };
  // A stacking chair: bent tube, thin worn shell.
  const chair = (x, z, ry, hex, dress = true) => {
    at(x, -1, z, ry);
    const seat = new THREE.PlaneGeometry(0.42, 0.42, 6, 6).rotateX(FLAT), sp = seat.attributes.position; for (let i = 0; i < sp.count; i++) { const u = sp.getX(i) / 0.21, v = sp.getZ(i) / 0.21; sp.setY(i, 0.018 * u * u - 0.012 * v * v * (v < 0 ? 2.4 : 0.3)); } seat.computeVertexNormals();
    const back = new THREE.PlaneGeometry(0.40, 0.30, 6, 3), bp = back.attributes.position; for (let i = 0; i < bp.count; i++) { const u = bp.getX(i) / 0.2; bp.setZ(i, -0.05 * u * u); } back.computeVertexNormals();
    for (const [g, y, zz, rx] of [[seat, 0.45, 0, 0], [back, 0.74, 0.215, 0.16]]) { const under = g.clone(), ix = under.index; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } under.computeVertexNormals(); put("plastic", g, hex, 0, y, zz, rx); put("plastic", under, hex, 0, y - (rx ? 0 : 0.007), zz + (rx ? 0.007 : 0), rx); }
    for (const s of [-1, 1]) { put("metal", pipe([[s * 0.20, 0.0, -0.22], [s * 0.185, 0.43, -0.17], [s * 0.185, 0.435, 0.14], [s * 0.20, 0.0, 0.24]], 0.0095, 18), 0x53524e); put("metal", pipe([[s * 0.17, 0.43, 0.12], [s * 0.17, 0.60, 0.20], [s * 0.17, 0.80, 0.235]], 0.0095, 10), 0x53524e); }
    if (dress) { grime("smear", 0.3, 0.3, 0, 0.463, 0, SOOT, 0.35, FLAT); shade(0.62, 0.62, 0, 0); } solid(0.42, 0.9, 0.46, 0, 0.45, 0.02); room0();
  };

  // A pot plant, and a framed print (bright rooms only).
  const plant = (x, y, z, k = 1, pot = 0xf6f3ea) => {
    const f = frame, r0 = frameRy; at(x, y, z); put("plain", cyl(0.062 * k, 0.046 * k, 0.10 * k, 18), raw(pot), 0, 0.05 * k, 0); put("plain", cyl(0.056 * k, 0.056 * k, 0.006, 14), raw(0x5a4636), 0, 0.098 * k, 0);
    const n = (LOW ? 11 : 18) + (k > 2 ? 14 : 0), wide = k > 2 ? 0.034 : 0.052;
    for (let i = 0; i < n; i++) {
      const an = i * 2.4, lean = 0.2 + 0.8 * (i / n), H = (0.13 + 0.06 * ((i * 7) % 5) / 5) * k, g = new THREE.PlaneGeometry(wide * k, H, 2, 4), p = g.attributes.position;
      for (let j = 0; j < p.count; j++) { const t = Math.max(0, p.getY(j) / H + 0.5), px = p.getX(j) * Math.sin(Math.pow(t, 0.8) * 3.0 + 0.12), out = lean * H * t * (0.5 + t * 0.6); p.setXYZ(j, Math.cos(an) * out - Math.sin(an) * px, 0.095 * k + H * t * (1.25 - 0.55 * lean * t) + Math.abs(px) * 0.25, Math.sin(an) * out + Math.cos(an) * px); }
      const back = g.clone(), ix = back.index; for (let j = 0; j < ix.count; j += 3) { const t = ix.getX(j); ix.setX(j, ix.getX(j + 1)); ix.setX(j + 1, t); }
      for (const q of [g, back]) { q.computeVertexNormals(); put("cloth", q, raw([0x6fa866, 0x7fb872, 0x5b955c][i % 3])); }
    }
    frame = f; frameRy = r0;
  };
  const print = (w, h, x, y, z, cs) => { put("plain", box(w, h, 0.022), raw(BIRCH), x, y, z + 0.011); put("plain", box(w - 0.03, h - 0.03, 0.004), raw(0xfbfaf6), x, y, z + 0.0215); cs.forEach(([k, u, v, a, b, rz = 0], i) => put("plain", cyl(1, 1, 0.001, 28).rotateX(Math.PI / 2).scale(a * w, b * h, 1), raw(k), x + u * w, y + v * h, z + 0.0245 + i * 0.0007, 0, 0, rz)); };

  // ---- Per-rung layout: an inside (the space) and an outside (the way out) ----
  // The dividing wall sits at z = 0; the space is at −z, the way out at +z.
  // Every hinged door swings out, away from whoever shuts themselves in.
  const L = [
    { in: { x0: -1.25, x1: 1.25, z0: -3.0 }, top: 1.42, out: { x0: -2.6, x1: 2.6, z1: 2.2 }, outTop: 1.5,
      door: { x0: 0.2, w: 0.86, h: 2.04, swing: -1 }, deep: { x: 0, z: -2.2 }, spawn: { x: 0.66, z: 1.7 } },
    { in: { x0: -0.55, x1: 0.55, z0: -1.1 }, top: 1.12, out: { x0: -4, x1: 4, z0: -3.2, z1: 4 }, outTop: 1.7,
      door: { x0: -0.4, w: 0.8, h: 2.0, swing: -1, glass: true }, deep: { x: 0, z: -0.75 }, spawn: { x: 0.06, z: 2.1 } },
    { in: { x0: -0.55, x1: 0.55, z0: -1.3 }, top: 1.18, out: { x0: -2, x1: 2, z1: 3 }, outTop: 1.6,
      door: { x0: -0.4, w: 0.8, h: 2.05, sliding: true }, deep: { x: 0, z: -0.9 }, spawn: { x: 0, z: 2.0 } },
    { in: { x0: -0.5, x1: 0.5, z0: -1.0 }, top: 1.05, out: { x0: -1.5, x1: 1.5, z1: 2.6 }, outTop: 1.32,
      door: { x0: -0.375, w: 0.75, h: 1.98, swing: -1 }, deep: { x: 0, z: -0.6 }, spawn: { x: 0.06, z: 1.9 } },
    null,
  ][rung];
  // Where the trial's lantern waits: on the interview table, the booth's shelf,
  // a bracket in the lift, a hook in the closet, the scanner room's trolley
  // (in that room's own turned frame: see lampSeated).
  const LANTERN = [
    { x: -0.74, y: -0.245, z: -1.72, mount: "ground", ry: 0.3, scale: 0.9, maxI: 0.7 },
    { x: 0.345, y: 0.272, z: -0.955, mount: "ground", ry: 0.2, scale: 0.62, maxI: 0.4 },
    { x: -0.36, y: 0.98, z: -1.12, mount: "hook", ry: 0.4, scale: 0.85, maxI: 0.4 },
    { x: -0.17, y: 0.66, z: -0.85, mount: "hook", ry: 0.2, scale: 0.8, maxI: 0.12, kindleAt: "end" },
    { x: 0.98, y: -0.03, z: -3.95, mount: "ground", ry: 0.3, scale: 1.1, maxI: 0.8 },
  ][rung];

  // Interior lights (switchable), exterior lights (always on).
  const inLights = [], inGlow = [], ghosts = [];
  let lightOn = true, outL = null;
  let doorPivot = null, doorLeaves = [];
  let doorAmt = MRI ? 0 : 1, doorTarget = MRI ? 0 : 1;   // 1 = open. You come in through an open door.
  const doorBox = { minX: 1e6, maxX: 1e6 + 0.1, minZ: 1e6, maxZ: 1e6 + 0.1 };
  const leafBox = { minX: 1e6, maxX: 1e6 + 0.1, minZ: 1e6, maxZ: 1e6 + 0.1 };
  const clickables = [];     // { obj, act, reach }
  let cop = null, digitPaint = null, lobbyPaint = null, cordBead = null, callBall = null, gantryPaint = null, gapStrip = null, gapL = null, spill = null, wallClock = null, hemiL = null;
  let shaft = null, fog = null, motes = null, ribbon = null, envRT = null, mirror = null, chest = null, handOn = null;

  // A dark, stretched shape of whoever stands in front of it: a flat mirror
  // shows you at half size, right opposite your own eyes, however far you are.
  let smearT = null;
  const ghost = (ax, pos, dir, lo, hi, base, when = null) => {
    if (BRIGHT) return;
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(0.386, 1.095), new THREE.MeshStandardMaterial({ map: smearT || (smearT = smearTex(me)), transparent: true, opacity: 0, depthWrite: false, roughness: 0.8, envMapIntensity: 0.35 })));
    m.rotation.y = ax === "x" ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
    m.position.set(ax === "x" ? pos : 0, 0.22, ax === "z" ? pos : 0); m.renderOrder = 2; m.userData.noCollide = m.userData.noPick = m.userData.ssaoSkip = true;
    ghosts.push({ m, ax, pos, dir, lo, hi, base, when });
  };

  if (!MRI) {
    const I = L.in, O = L.out, D = L.door;
    const oz0 = O.z0 != null ? O.z0 : 0, ow = O.x1 - O.x0, od = O.z1 - oz0, ocz = (oz0 + O.z1) / 2;
    const oh = L.outTop + 1, ih = L.top + 1, iw = I.x1 - I.x0, id = -I.z0;
    const dx0 = D.x0, dx1 = D.x0 + D.w, dcx = (dx0 + dx1) / 2;
    const hole = { x: dcx, w: D.w, y0: 0, y1: D.h };
    // ---------------- Floors and ceilings ----------------
    const pick = (a, b) => BRIGHT ? raw(b[rung]) : a[rung];
    put(["lino", "carpet", "lino", "lino"][rung], flat(ow, od), pick([0x9a958a, 0x9a9ea2, 0x938f86, 0x77736a], [0xe6d3b4, 0xa9bcc4, 0xe6dccb, 0xdcd6c8]), 0, -1, ocz);
    put(["lino", "carpet", "rubber", "lino"][rung], flat(iw, id), pick([0x8d877a, 0x4a4b4c, 0xb8b4aa, 0x6d675a], [0xe6d3b4, 0x9fb6bd, 0xc9cfd1, 0xdcd6c8]), 0, -0.997, I.z0 / 2);
    put(rung === 3 ? "block" : rung === 2 ? "wall" : "ceil", flat(ow, od), pick([0xb5b1a4, 0x8d8c87, 0xaba79a, 0x8f8a7c], [0xfbfaf6, 0xf6f6f3, 0xfbfaf6, 0xfaf8f2]), 0, L.outTop, ocz, Math.PI);
    put(["ceil", "felt", "steel", "wall"][rung], flat(iw, id), pick([0xb7b2a2, 0x3a3b3c, 0xb4b0a6, 0x8d8674], [0xfbfaf6, 0xeef1ec, 0xe8eaeb, 0xfaf8f2]), 0, L.top, I.z0 / 2, Math.PI);
    edgesFlat(O.x0, O.x1, oz0 + 0.05, O.z1, -0.9965, 0.6); edgesFlat(O.x0, O.x1, oz0 + 0.05, O.z1, L.outTop - 0.003, 0.5, 0.4, true);
    if (rung !== 1) edgesFlat(I.x0 + 0.05, I.x1 - 0.05, I.z0 + 0.05, -0.05, -0.9945, 0.75, rung === 0 ? 0.35 : 0.22); edgesFlat(I.x0 + 0.05, I.x1 - 0.05, I.z0 + 0.05, -0.05, L.top - 0.003, 0.6, rung === 0 ? 0.4 : 0.25, true);

    // ---------------- Lights ----------------
    // One tired lamp inside, one outside, and very little else: the corners
    // are meant to stay dark. Only the lamp inside casts shadows; the hall's
    // own can't be let through the walls into a room whose switch is off, so it
    // fades as the door shuts on you (nothing of the hall is in sight then).
    outL = add(new THREE.PointLight([0xe9ecdc, 0xdfe6ee, 0xe4e8da, 0xffdfae][rung], [3.8, 3.2, 3.8, 2.9][rung], 12, 1.7));
    if (BRIGHT) { outL.color.setHex([0xfff6e8, 0xfff8ee, 0xfff4e4, 0xfff0dc][rung]); outL.intensity = [3.6, 4.2, 3.4, 2.6][rung]; }
    outL.position.set([0.5, 1.9, 0.3, 0][rung], L.outTop - (rung === 3 ? 0.34 : 0.42), [1.1, 1.2, 1.6, 1.4][rung]);
    hemiL = add(new THREE.HemisphereLight([0xe6e6dc, 0xdde2e8, 0xe6e2d4, 0xe8dcc4][rung], [0x5c5446, 0x4a4a4c, 0x4c483e, 0x453b2c][rung], [0.46, 0.46, 0.42, 0.46][rung] + (LOW ? 0.10 : 0)));
    if (BRIGHT) { hemiL.color.setHex(0xffffff); hemiL.groundColor.setHex([0xd9cdb8, 0xd3d6d2, 0xd8d0c2, 0xd8cdb8][rung]); hemiL.intensity = [1.6, 1.55, 1.5, 1.6][rung] + (LOW ? 0.12 : 0); }
    const lampHex = BRIGHT ? 0xfff6ea : [_hexMix(0xf6f0d8, 0xeef2e4, warm), _hexMix(0xf4f1e6, 0xfff0d8, warm), _hexMix(0xf8e6bc, 0xeee8ca, warm), _hexMix(0xffcc94, 0xffd8aa, warm)][rung];
    const inL = add(new THREE.PointLight(lampHex, [3.6, 1.45, 2.1, 1.7][rung] * V.range(0.94, 1.06), [9, 4, 4.5, 4][rung], [1.6, 1.5, 1.35, 1.7][rung]));
    inL.position.set([0.1, 0.0, 0, 0.14][rung], L.top - [0.34, 0.22, 0.26, 0.2][rung], [-1.5, -0.48, I.z0 / 2, -0.5][rung]);
    if (BRIGHT) inL.intensity = [3.2, 1.25, 1.9, 1.5][rung];
    inL.castShadow = !IS_LOW_POWER; inL.shadow.mapSize.set(1024, 1024); inL.shadow.bias = -0.002; inL.shadow.camera.near = 0.04; inL.shadow.radius = 3;
    inLights.push(inL);

    // ---------------- Walls ----------------
    const OUTW = [
      { up: 0xb4b2a2, dado: 0x5f6a62, line: 0x2c312e, h: 1.05, skirt: 0x34332f },
      { up: 0xa7a8a6, skirt: 0x3a3b3c, clean: true },
      { up: 0xb0ab9c, dado: 0xffffff, dadoMat: "lobby", line: 0x2c2f2d, h: 1.15, skirt: 0x34332f },
      { up: 0xa39a84, mat: "block", dado: 0x4d5650, dadoMat: "block", line: 0x2a2f2c, h: 1.0 },
    ][rung];
    if (BRIGHT) { for (const k of ["dado", "line", "mat", "dadoMat"]) delete OUTW[k]; Object.assign(OUTW, { up: raw([0xf4f1ea, 0xf6f4ef, 0xf6f4ef, 0xf5f2ea][rung]), skirt: raw(0xffffff) }); if (LIFT) Object.assign(OUTW, { dado: raw(0xffffff), dadoMat: "lobby", line: raw(0xffffff), h: 1.15 }); }
    wall(O.x0, ocz, od, Math.PI / 2, oh, rung === 1 ? { ...OUTW, holes: [-2.1, 0.4, 2.9].map((z) => ({ x: 0.4 - z, w: 1.9, y0: 0.85, y1: 2.35 })) } : OUTW);
    wall(O.x1, ocz, od, -Math.PI / 2, oh, OUTW); wall(0, O.z1, ow, Math.PI, oh, OUTW);
    if (rung === 1) wall(0, O.z0, ow, 0, oh, { ...OUTW, up: BRIGHT ? raw(0xcfe0d8) : 0x8d9093, holes: [{ x: 2.3, w: 2.4, y0: 0.1, y1: 2.3 }] });
    // The dividing wall, with the door opening; its frame is thin and never a
    // collider, so the gap stays walkable.
    if (rung !== 1) {
      wall(0, 0.05, ow, 0, oh, { ...OUTW, holes: [hole] });
      const [fm, fh] = [["gloss", 0x4b4f4b], null, ["steel", 0xa9a59b], ["gloss", 0x57503f]][rung], fw = rung === 2 ? 0.12 : 0.055;
      for (const zz of rung === 2 ? [0.06] : [0.06, -0.06]) { for (const s of [-1, 1]) put(fm, box(fw, D.h + fw, 0.024), fh, dcx + s * (D.w / 2 + fw / 2 - 0.006), -1 + (D.h + fw) / 2, zz); put(fm, box(D.w, fw, 0.024), fh, dcx, -1 + D.h + fw / 2, zz); }
      for (const s of [-1, 1]) put(fm, box(0.016, D.h, 0.10), fh, dcx + s * (D.w / 2 + 0.006), -1 + D.h / 2, 0); put(fm, box(D.w, 0.02, 0.10), fh, dcx, -1 + D.h + 0.006, 0);
      at(dcx, -1, 0.073); for (const s of [-1, 1]) grime("scuffs", fw * 1.0, 0.7, s * (D.w / 2 + fw / 2 - 0.006), 0.45, 0, BLACK, 0.7); room0();
    }
    // The rooms' own linings (faces 5 cm in from the layout's lines).
    if (rung === 0 || rung === 3) {
      const IN = rung === 0 ? { up: 0xb2ac98, dado: 0x7b7a6a, line: 0x4a493f, h: 1.0, skirt: 0x34332f, ao: 0.65 } : { up: 0x9c927a, mat: "block", ao: 0.85 };
      if (BRIGHT) { for (const k of ["dado", "line", "mat"]) delete IN[k]; Object.assign(IN, { up: raw(0xf6f3ec), skirt: raw(0xffffff) }); }
      wall(0, I.z0 + 0.05, iw, 0, ih, BRIGHT ? { ...IN, up: raw(rung === 0 ? 0xb9d6cc : 0xcfe0e4) } : IN);
      wall(I.x0 + 0.05, I.z0 / 2, id, Math.PI / 2, ih, IN); wall(I.x1 - 0.05, I.z0 / 2, id, -Math.PI / 2, ih, IN);
      wall(0, -0.05, iw, Math.PI, ih, { ...IN, t: 0.004, thin: true, clean: true, holes: [{ ...hole, x: -dcx }] });
    }

    // ---------------- The door ----------------
    if (D.sliding) {
      // Two leaves of scoured steel, each with a slot of wired glass: shut in,
      // it is the one place you can see that you are moving. At z = 0, inside
      // the landing wall's thickness: open, they vanish into it.
      const wireT = BRIGHT ? null : painted("wire", 128, 512, (g, w, h) => { const q = rng(3); g.clearRect(0, 0, w, h); g.fillStyle = "rgba(150,160,150,.16)"; g.fillRect(0, 0, w, h); for (let i = 0; i < 24; i++) { const x = q() * w, y = q() * h, R = q() * w * 0.7, m = g.createRadialGradient(x, y, 0, x, y, R); m.addColorStop(0, "rgba(190,190,176,.20)"); m.addColorStop(1, "rgba(190,190,176,0)"); g.fillStyle = m; g.fillRect(0, 0, w, h); } g.strokeStyle = "rgba(24,26,24,.85)"; g.lineWidth = w * 0.014; const p = w / 4; for (let i = -2; i < 24; i++) { g.beginPath(); g.moveTo(0, i * p); g.lineTo(w, i * p + w); g.moveTo(w, i * p); g.lineTo(0, i * p + w); g.stroke(); } });
      const glassM = new THREE.MeshStandardMaterial({ ...(BRIGHT ? { color: 0xe8f4f6, opacity: 0.14 } : { map: wireT }), transparent: true, roughness: 0.2, envMapIntensity: 0.5, depthWrite: false });
      for (const side of [-1, 1]) {
        const w = D.w / 2 - 0.003, sx = -side * (w / 2 - 0.085), sw = 0.07, sh = 0.62, sy = 0.60, H = D.h - 0.006;
        const lf = group(() => {
          const a = sx - sw / 2, b = sx + sw / 2, y0 = sy - sh / 2, y1 = sy + sh / 2;
          for (const [x0, x1, q0, q1] of [[-w / 2, a, -H / 2, H / 2], [b, w / 2, -H / 2, H / 2], [a, b, -H / 2, y0], [a, b, y1, H / 2]]) put("steel", uvBy(box(x1 - x0, q1 - q0, 0.03), 1, 1, x0 + side, q0), 0xb9b5aa, (x0 + x1) / 2, (q0 + q1) / 2, 0);
          for (const zz of [0.0155, -0.0155]) { for (const s of [-1, 1]) put("steel", box(0.008, sh + 0.02, 0.004), 0x6d6a62, sx + s * (sw / 2 + 0.003), sy, zz); for (const s of [-1, 1]) put("steel", box(sw + 0.02, 0.008, 0.004), 0x6d6a62, sx, sy + s * (sh / 2 + 0.003), zz); }
          put("steel", box(0.006, H, 0.034), 0x1c1b19, -side * (w / 2 - 0.002), 0, 0);       // the rubber nose
          for (const [zz, ry] of [[0.0158, 0], [-0.0158, Math.PI]]) { grime("scuffs", w, 0.6, 0, -0.66, zz, BLACK, 0.7, 0, 0, ry); grime("scratch", w, 0.5, 0, -0.1, zz, 0xb9b4a6, 0.5, 0, 0, ry); grime("prints", 0.26, 0.34, -side * 0.05, 0.12, zz, 0x1c1a16, 0.5, 0, 0, ry); grime("edge", w, 0.5, 0, -H / 2 + 0.25, zz, BLACK, 0.6, 0, Math.PI, ry); }
        });
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), glassM); gl.position.set(sx, sy, 0); gl.material.side = THREE.DoubleSide; gl.renderOrder = 3; lf.add(gl);
        lf.position.set(side * D.w / 4, -1 + D.h / 2, 0); lf.userData.side = side; noCol(lf); add(lf); doorLeaves.push(lf);
      }
    } else {
      // A hinged leaf, pivoted at x0 so the full opening clears when it swings.
      const lw = D.w - 0.012, gap = rung === 3 ? 0.02 : 0.01, lh = D.h - gap;
      doorPivot = group(() => {
        const X = lw / 2, Y = gap + lh / 2;
        if (D.glass) {
          for (const [w, h, x, y] of [[lw, 0.07, X, 0.045], [lw, 0.05, X, lh - 0.015], [0.045, lh, 0.0225, Y], [0.045, lh, lw - 0.0225, Y]]) put("metal", box(w, h, 0.036), 0x1b1c1d, x, y, 0);
          for (const y of [1.36, 1.42]) put("plain", box(lw - 0.09, 0.007, 0.0112), 0x8f9492, X, y, 0);
          for (const zz of [0.05, -0.05]) { put("metal", cyl(0.011, 0.011, 0.52, 12), 0x5c5b57, lw - 0.075, 1.0, zz); for (const y of [0.78, 1.22]) put("metal", cyl(0.007, 0.007, 0.05, 6), 0x5c5b57, lw - 0.075, y, zz / 2, Math.PI / 2); }
          // What hands and foreheads leave on glass.
          const G = 0xb9c2c4; for (const [zz, ry, k] of [[-0.0062, Math.PI, 1], [0.0062, 0, 0.7]]) { grime("haze", lw - 0.09, lh - 0.12, X, Y, zz, G, 0.42 * k, 0, 0, ry); grime("prints", 0.30, 0.42, lw - 0.20, 1.10, zz * 1.05, G, 0.55 * k, 0, 0, ry); grime("prints", 0.36, 0.36, X - 0.08, 1.50, zz * 1.05, G, 0.42 * k, 0, 1.4, ry); grime("smear", 0.46, 0.5, X - 0.05, 1.25, zz * 1.1, G, 0.45 * k, 0, 0.3, ry); grime("edge", lw - 0.09, 0.4, X, 0.30, zz * 1.1, 0x6d6a60, 0.5 * k, 0, Math.PI, ry); }
        } else {
          const [m, a] = rung === 0 ? ["gloss", 0x7f8074] : ["gloss", 0x6f654e];
          put(m, box(lw, lh, 0.040), a, X, Y, 0);
          for (const s of [1, -1]) {
            const ry = s > 0 ? 0 : Math.PI, z = s * 0.0205;
            put("metal", box(lw - 0.06, rung === 0 ? 0.24 : 0.16, 0.0016), 0x74716a, X, (rung === 0 ? 0.14 : 0.10) + gap, s * 0.0208);
            put("metal", box(0.045, 0.19, 0.005), 0x6d6a62, lw - 0.065, 1.0, s * 0.0225); put("metal", cyl(0.0095, 0.0095, 0.045, 10), 0x7b7870, lw - 0.065, 1.03, s * 0.043, Math.PI / 2); put("metal", pipe([[lw - 0.065, 1.03, s * 0.066], [lw - 0.12, 1.03, s * 0.067], [lw - 0.185, 1.028, s * 0.060]], 0.009, 8), 0x7b7870); put("plain", cyl(0.006, 0.006, 0.002, 8), 0x0b0b0b, lw - 0.065, 0.945, s * 0.0255, Math.PI / 2);
            grime("scuffs", lw, 0.5, X, 0.42, s * 0.0222, BLACK, 0.75, 0, 0, ry); grime("prints", 0.24, 0.3, lw - 0.13, 1.06, z * 1.03, SOOT, 0.55, 0, 0, ry); grime("smear", 0.3, 0.34, lw - 0.16, 1.16, z * 1.02, SOOT, 0.45, 0, 0, ry);
            grime("edge", lw, 0.5, X, gap + 0.25, z * 1.04, BLACK, 0.55, 0, Math.PI, ry); grime("edge", lw, 0.3, X, gap + lh - 0.15, z * 1.04, BLACK, 0.45, 0, 0, ry); grime("scratch", 0.5, 0.6, 0.42, 1.1, z * 1.01, 0xa8a390, 0.35, 0, 0, ry);
          }
          // The closer that pulls it shut on you, and what hangs at eye height.
          if (rung === 0) { put("metal", box(0.25, 0.055, 0.05), 0x5b5953, 0.26, lh - 0.075, -0.046); put("metal", box(0.27, 0.010, 0.018), 0x5b5953, 0.20, lh - 0.036, -0.075, 0, 0.32); put("metal", box(0.21, 0.010, 0.018), 0x5b5953, 0.17, lh - 0.026, -0.080, 0, -0.35); at(X, 1.56, -0.0205, Math.PI); paper("fire", 0.21, 0.285, 0, 0, 0, 0.012); room0(); }
          else { at(X, 1.52, -0.0205, Math.PI); paper("page2", 0.19, 0.26, 0.03, 0, 0, -0.035); put("plain", box(0.05, 0.016, 0.001), 0xa89f78, 0.03, 0.13, 0.004, 0, 0, 0.2); room0(); }
        }
      });
      if (D.glass) { const gl = mesh(new THREE.BoxGeometry(lw - 0.04, lh - 0.06, 0.010), new THREE.MeshStandardMaterial({ color: 0x9fb0ae, roughness: 0.22, transparent: true, opacity: 0.12, envMapIntensity: 0.5, depthWrite: false }), lw / 2, lh / 2, 0, false); gl.receiveShadow = false; doorPivot.add(gl); }
      doorPivot.position.set(dx0, -1, 0);
      noCol(doorPivot); add(doorPivot);
      doorLeaves.push(doorPivot);
      // Light round the door: from inside, the lit hall is a thin line along the
      // floor and up the latch side, and a little of it spills on the floor.
      if (rung === 3 || rung === 0) {
        const parts = [[D.w - 0.02, gap + 0.004, 0, (gap + 0.004) / 2], [rung === 3 ? 0.009 : 0.005, D.h, D.w / 2 - 0.009, D.h / 2]].map(([w, h, x, y]) => new THREE.PlaneGeometry(w, h).translate(-x, y, 0));
        gapStrip = add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ color: rung === 3 ? 0xffd79a : 0xe9e6cc, toneMapped: false, transparent: true })));
        gapStrip.position.set(dcx, -1, -0.0235); gapStrip.rotation.y = Math.PI; gapStrip.userData.noCollide = true;
        const st = painted("spill", 64, 64, (g, w, h) => { for (let y = 0; y < h; y++) { const k = Math.pow(1 - y / h, 2.4); const m = g.createLinearGradient(0, 0, w, 0), c = (q) => `rgb(${q},${q},${q})`; m.addColorStop(0, "#000"); m.addColorStop(0.16, c(Math.round(255 * k))); m.addColorStop(0.84, c(Math.round(255 * k))); m.addColorStop(1, "#000"); g.fillStyle = m; g.fillRect(0, y, w, 1); } });
        spill = add(new THREE.Mesh(new THREE.PlaneGeometry(D.w + 0.12, 0.62), new THREE.MeshBasicMaterial({ map: st, color: rung === 3 ? 0x7a5a30 : 0x55523f, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })));
        // (High tier: that light also grazes the floor and whatever stands near it.)
        if (!LOW) { gapL = add(new THREE.PointLight(rung === 3 ? 0xffc88a : 0xe6e4d0, 0, 1.7, 1.6)); gapL.position.set(dcx + 0.1, -0.970, -0.07); }
        spill.rotation.set(FLAT, 0, Math.PI); spill.position.set(dcx, -0.990, -0.33); spill.userData.noCollide = spill.userData.noPick = true;
      }
    }

    // ---------------- Furnishing ----------------
    if (rung === 0) {
      // The corridor of some municipal building, after most people have gone.
      at(-1.28, -1, 0.05); put("metal", box(1.27, 0.82, 0.018), 0x6b6962, 0, 1.52, 0.009); put("art", pic("notice", 1.21, 0.756), 0xffffff, 0, 1.52, 0.0195); grime("blob", 1.7, 0.6, 0, 1.06, 0.003, BLACK, 0.4); room0();
      at(1.72, -1, 0.05); put("plain", cyl(0.072, 0.072, 0.40, 20), 0x6a1d16, 0, 0.72, 0.10); put("plain", ball(0.072, 1, 0.6, 1), 0x6a1d16, 0, 0.92, 0.10); put("metal", cyl(0.018, 0.018, 0.07, 10), 0x2a2a28, 0, 0.98, 0.10); put("plain", box(0.03, 0.03, 0.12), 0x151515, 0, 1.01, 0.12, 0.3); put("plain", pipe([[0.02, 0.98, 0.12], [0.09, 0.93, 0.15], [0.085, 0.72, 0.16], [0.075, 0.62, 0.14]], 0.010, 12), 0x141414); put("art", pic("label", 0.10, 0.11), 0xffffff, 0, 0.74, 0.1735); put("plain", box(0.16, 0.16, 0.004), 0x7a231a, 0, 1.42, 0.002); grime("blob", 0.4, 0.7, 0.03, 0.70, 0.004, BLACK, 0.5); room0();
      // the far end: fire doors nobody has lit the other side of
      at(O.x1, -1, 1.2, -Math.PI / 2); put("gloss", box(1.62, 2.12, 0.03), 0x474b48, 0, 1.06, 0.012); for (const s of [-1, 1]) { put("gloss", box(0.74, 2.02, 0.03), 0x6f726a, s * 0.378, 1.01, 0.028); put("plain", box(0.14, 0.72, 0.006), 0x090b0c, s * 0.20, 1.46, 0.0435); put("metal", box(0.09, 0.30, 0.003), 0x77746c, s * 0.075, 1.05, 0.0445); put("metal", box(0.70, 0.22, 0.002), 0x6b6962, s * 0.378, 0.14, 0.044); grime("scuffs", 0.7, 0.5, s * 0.378, 0.42, 0.0455, BLACK, 0.7); } put("plain", box(0.36, 0.19, 0.045), 0x54564f, 0, 2.27, 0.022); put("art", pic("exit", 0.33, 0.165), 0xb9b9b9, 0, 2.27, 0.0455); room0();
      // behind you: radiator, chairs put out for no one, a closed door
      at(-1.2, -1, O.z1, Math.PI); for (let i = 0; i < 16; i++) put("gloss", rbox(0.052, 0.56, 0.075, 0.018, 2), 0x9d998b, -0.48 + i * 0.064, 0.42, 0.07); put("metal", cyl(0.011, 0.011, 1.06, 8), 0x8c887a, 0, 0.12, 0.07, 0, 0, Math.PI / 2); grime("drips", 1.0, 0.9, 0, 1.15, 0.004, SOOT, 0.45, 0, Math.PI); solid(1.1, 0.7, 0.14, 0, 0.35, 0.07); room0();
      // (clear of where you start: chair boxes there would shove you off the doorway)
      chair(1.62, O.z1 - 0.28, Math.PI + 0.06, 0x5d6b70); chair(2.19, O.z1 - 0.30, Math.PI - 0.09, 0x5d6b70);
      at(O.x0, -1, 1.15, Math.PI / 2); put("gloss", box(0.94, 2.08, 0.03), 0x474b48, 0, 1.04, 0.006); put("gloss", box(0.84, 2.02, 0.03), 0x7f8074, 0, 1.01, 0.018); put("metal", box(0.12, 0.016, 0.016), 0x7b7870, 0.32, 1.03, 0.075); put("art", pic("plate", 0.18, 0.09), 0xffffff, 0, 1.55, 0.0345); grime("scuffs", 0.84, 0.5, 0, 0.4, 0.035, BLACK, 0.7); room0();
      troffer(0.56, 1.16, 0.6, L.outTop, 1.05, 0xf2f2de, 0.85); troffer(0.56, 1.16, -1.8, L.outTop, 1.05, 0xf2f2de, 0, false);
      at(0, -1, 0.05); put("metal", box(ow, 0.07, 0.05), 0x97938a, 0, oh - 0.16, 0.026); room0();
      grime("ring", 0.8, 0.7, -0.7, L.outTop - 0.004, 1.5, BROWN, 0.5, Math.PI / 2); grime("tide", 2.6, 0.5, 0, -0.9962, 1.95, SOOT, 0.5, FLAT, Math.PI);

      // The room: a table, two chairs, and whatever had nowhere else to go.
      at(-0.82, -1, -1.72); put("plastic", rbox(0.66, 0.026, 1.06, 0.008, 2), 0x8f8b7e, 0, 0.742, 0); put("plain", box(0.664, 0.018, 1.064), 0x2b2a27, 0, 0.738, 0); for (const x of [-0.28, 0.28]) for (const z of [-0.47, 0.47]) put("metal", box(0.026, 0.73, 0.026), 0x3a3936, x, 0.365, z); for (const x of [-0.28, 0.28]) put("metal", box(0.022, 0.03, 0.94), 0x3a3936, x, 0.70, 0);
      grime("ring", 0.11, 0.11, 0.12, 0.7562, 0.24, 0x4a3216, 0.8, FLAT); grime("ring", 0.10, 0.10, 0.05, 0.7562, 0.33, 0x4a3216, 0.55, FLAT, 1); grime("scratch", 0.5, 0.6, 0.05, 0.7561, 0.0, 0x3b372e, 0.6, FLAT); grime("smear", 0.5, 0.7, 0, 0.7560, 0, SOOT, 0.4, FLAT, 1.2);
      put("art", pic("page2", 0.21, 0.297), 0xffffff, 0.16, 0.7575, 0.30, FLAT, 0, 1.35); put("plain", cyl(0.0042, 0.0042, 0.14, 7), 0x23314f, 0.10, 0.762, 0.12, Math.PI / 2, 0, 0.9); put("plain", cyl(0.036, 0.027, 0.088, 18, true), 0xaca89b, 0.20, 0.80, -0.30); put("plain", cyl(0.033, 0.033, 0.002, 16), 0x2a1c10, 0.20, 0.822, -0.30);
      solid(0.66, 0.76, 1.06, 0, 0.38, 0); shade(0.95, 1.4, 0, 0, 0.005, 0.8); room0();
      chair(-0.80, -0.88, 0.10, 0x57503f); chair(-0.86, -2.55, Math.PI - 0.12, 0x57503f);
      // archive boxes in the corner, a grey cabinet by the door
      carton(0.36, 0.27, 0.42, 0.98, -1, -2.70, 0.03); carton(0.36, 0.27, 0.42, 0.97, -0.73, -2.69, -0.05, 0xe6e2da); carton(0.36, 0.25, 0.40, 1.0, -0.46, -2.71, 0.09, 0xd2ccc0); solid(0.42, 0.8, 0.46, 0.98, -0.6, -2.70); shade(0.7, 0.75, 0.96, -2.66, -0.994, 0.8);
      at(-0.92, -1, -0.32, Math.PI / 2); put("gloss", box(0.46, 1.30, 0.55), 0x5f635f, 0, 0.65, 0); for (let i = 0; i < 4; i++) { put("gloss", box(0.44, 0.305, 0.012), 0x676b66, 0, 0.165 + i * 0.318, 0.279); put("metal", box(0.11, 0.022, 0.018), 0x7b7870, 0, 0.23 + i * 0.318, 0.292); put("art", pic("label", 0.07, 0.035), 0xffffff, 0, 0.275 + i * 0.318, 0.2862); } grime("scratch", 0.44, 0.6, 0, 0.7, 0.2868, 0x9a978a, 0.4); grime("specks", 0.44, 0.4, 0, 1.302, 0, DUST, 0.7, FLAT); solid(0.5, 1.3, 0.55, 0, 0.65, 0); shade(0.8, 0.9, 0, 0.05, 0.005, 0.8); room0();
      // the bare wall you came to touch: filled holes, the ghost of a notice, damp
      at(0, -1, I.z0 + 0.05); grime("ghost", 0.52, 0.70, -0.28, 1.58, 0.003, 0xd9d3c0, 0.40); if (!BRIGHT) for (const [x, y] of [[-0.50, 1.90], [-0.05, 1.89], [-0.51, 1.27], [0.42, 1.72], [0.47, 1.30]]) { grime("blob", 0.05, 0.05, x, y, 0.0032, 0xe2ddcc, 0.75); put("plain", cyl(0.0035, 0.0035, 0.002, 7), 0x0d0c0a, x, y, 0.0015, Math.PI / 2); } grime("crack", 0.7, 0.8, 0.55, 2.0, 0.0028, BLACK, 0.55); grime("bloom", 0.9, 0.7, -0.85, 2.12, 0.0026, BROWN, 0.6); grime("drips", 0.6, 1.0, -0.9, 1.92, 0.0027, BROWN, 0.45); grime("smear", 0.7, 0.7, 0.35, 1.35, 0.0031, SOOT, 0.42); room0();
      at(I.x1 - 0.05, -1, -1.6, -Math.PI / 2); grime("smear", 0.8, 0.7, 0.5, 1.30, 0.003, SOOT, 0.45); grime("scratch", 0.7, 0.8, -0.2, 1.2, 0.0031, 0xd0cab6, 0.4); put("gloss", rbox(1.0, 0.42, 0.09, 0.015, 2), 0x97927f, -0.1, 0.34, 0.05); for (let i = 0; i < 13; i++) put("plain", box(0.055, 0.010, 0.002), 0x14130f, -0.52 + i * 0.07, 0.50, 0.0955); for (const x of [-0.7, 1.1]) put("metal", box(0.02, ih - 1.05, 0.016), 0x97938a, x, 1.04 + (ih - 1.05) / 2, 0.009); solid(1.0, 0.6, 0.1, -0.1, 0.3, 0.05); room0();
      at(I.x0 + 0.05, -1, -1.6, Math.PI / 2); paper("page", 0.21, 0.297, 0.42, 1.52, 0, 0.02); paper("fire", 0.21, 0.297, -0.75, 1.50, 0, -0.014); grime("smear", 0.8, 0.5, 0.1, 0.95, 0.0065, SOOT, 0.5); room0();
      if (BRIGHT) { plant(-0.92, 0.302, -0.32, 1.7); at(I.x1 - 0.05, -1, -1.6, -Math.PI / 2); print(0.62, 0.46, -0.1, 1.55, 0, [[0xf6c98a, -0.16, 0.06, 0.13, 0.17], [0x7fb8c8, 0.10, -0.08, 0.19, 0.22], [0x5f9c94, 0.22, 0.12, 0.08, 0.11]]); room0(); plant(2.36, -1, 0.28, 2.9, 0x8fbfb1); }
      // a wall clock with a live second hand
      const ck = group(() => { put("plain", cyl(0.155, 0.155, 0.035, 32), 0x1f1f1e, 0, 0, 0, Math.PI / 2); const f = new THREE.CircleGeometry(0.140, 32), u = f.attributes.uv, [a, b, c, d2] = ART.clock; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); put("art", f, 0xffffff, 0, 0, 0.0185); });
      const hand = (len, w, hex) => { const g2 = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.003), std(hex, 0.5)); g2.position.z = 0.022; m.position.y = len / 2 - 0.015; g2.add(m); ck.add(g2); return g2; };
      const hh = hand(0.078, 0.010, 0x161616), mh = hand(0.115, 0.007, 0x161616), sh = hand(0.12, 0.0024, 0x7a2a1e), now = new Date();
      hh.rotation.z = -((now.getHours() % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2; mh.rotation.z = -now.getMinutes() / 60 * Math.PI * 2;
      ck.position.set(I.x0 + 0.068, 0.98, -1.85); ck.rotation.y = Math.PI / 2; ck.userData.sec = sh; wallClock = add(noCol(ck));
      // overhead: one strip light on its last tube, stained tiles, the vent and
      // the ribbon somebody tied to it to show that it works
      inGlow.push(troffer(0.28, 1.18, 0.1, L.top, -1.5, lampHex, 0.92));
      grime("ring", 0.75, 0.62, -0.62, L.top - 0.004, -2.2, BROWN, 0.75, Math.PI / 2); grime("bloom", 0.8, 0.6, -0.7, L.top - 0.0042, -2.45, BROWN, 0.55, Math.PI / 2); grime("ring", 0.45, 0.40, 0.75, L.top - 0.004, -0.7, BROWN, 0.55, Math.PI / 2, 1);
      put("metal", box(0.36, 0.012, 0.36), 0x9a978b, 0.80, L.top - 0.006, -2.1); put("plain", box(0.30, 0.004, 0.30), 0x0c0c0b, 0.80, L.top - 0.0135, -2.1); for (let k = 0; k < 9; k++) put("metal", box(0.30, 0.004, 0.022), 0x8c897e, 0.80, L.top - 0.020, -2.23 + k * 0.0325, 0.6); grime("blob", 0.75, 0.75, 0.80, L.top - 0.0035, -2.1, SOOT, 0.45, Math.PI / 2);
      ribbon = add(new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.26, 1, 10).translate(0, -0.13, 0), new THREE.MeshStandardMaterial({ color: 0x8f4a34, roughness: 0.8, side: THREE.DoubleSide }))); ribbon.position.set(0.80, L.top - 0.022, -2.06); ribbon.userData.noCollide = true; ribbon.userData.rest = ribbon.geometry.attributes.position.array.slice();
      const sw = add(mesh(new THREE.BoxGeometry(0.086, 0.086, 0.010), std(0xb9b5a4, 0.5), 0.08, 0.22, -0.057, false)); sw.userData.noCollide = true; put("plain", box(0.028, 0.045, 0.010), 0xc9c5b4, 0.08, 0.222, -0.064, 0.12); at(0.08, 0.22, -0.054, Math.PI); grime("prints", 0.24, 0.26, 0.01, 0, 0, SOOT, 0.7); room0();
      clickables.push({ obj: sw, act: "light", reach: 1.3 });
    } else if (rung === 1) {
      // The booth: a black box somebody left in the corner of an office, lined
      // with felt that swallows every sound you make.
      const H = L.top + 1.06;
      for (const s of [-1, 1]) { put("plastic", box(0.05, H, id + 0.10), 0x3a3c3e, s * 0.605, -1 + H / 2, I.z0 / 2 - 0.03); solid(0.05, H, id + 0.06, s * 0.60, -1 + H / 2, I.z0 / 2 - 0.03); at(s * 0.631, -1, I.z0 / 2, s * Math.PI / 2); grime("scuffs", 1.0, 0.5, 0, 0.35, 0, 0x8a8880, 0.4); grime("edge", 1.2, 0.5, 0, 0.25, 0.0005, BLACK, 0.6, 0, Math.PI); room0(); }
      put("plastic", box(iw + 0.18, H, 0.04), 0x3a3c3e, 0, -1 + H / 2, I.z0 - 0.07); solid(iw + 0.14, H, 0.06, 0, -1 + H / 2, I.z0 - 0.04); put("plastic", box(iw + 0.26, 0.07, id + 0.20), 0x2e3031, 0, L.top + 0.085, I.z0 / 2 - 0.03);
      shade(2.1, 2.1, 0, -0.55, -0.9955, 0.85);
      put("metal", box(iw + 0.17, 0.12, 0.05), 0x1b1c1d, 0, -1 + D.h + 0.065, 0.012); at(0, -1 + D.h + 0.065, 0.0375); put("art", pic("phone", 0.085, 0.085), 0xffffff, -0.46, 0, 0); put("glow", cyl(0.010, 0.010, 0.003, 14), 0x5f9a62, 0.48, 0, 0, Math.PI / 2); room0();
      for (const s of [-1, 1]) { put("metal", box(0.05, 2.02, 0.05), 0x1b1c1d, s * 0.592, 0.01, 0); put("metal", box(0.03, 2.0, 0.044), 0x1b1c1d, s * 0.415, 0, 0); solid(0.17, 2.0, 0.05, s * 0.50, 0, 0); }
      const sideG = new THREE.MeshStandardMaterial({ color: 0x9fb0ae, roughness: 0.22, transparent: true, opacity: 0.12, envMapIntensity: 0.5, depthWrite: false });
      const sg = add(new THREE.Mesh(mergeGeometries([-1, 1].map((s) => new THREE.BoxGeometry(0.15, 1.98, 0.010).translate(s * 0.50, 0, 0))), sideG)); sg.userData.noCollide = true; sg.renderOrder = 3;
      for (const s of [-1, 1]) { at(s * 0.5, 0, -0.0065, Math.PI); grime("haze", 0.15, 1.9, 0, 0, 0, 0xb9c2c4, 0.5); grime("prints", 0.15, 0.4, 0, 0.35, 0.0004, 0xb9c2c4, 0.45); room0(); }
      // Felt, pressed close on three sides: ribbed to the shelf, quilted in slabs
      // above it, rubbed shiny and dark where shoulders and heads have been.
      const FELT = 0x86888a, RIB = 0x5c5e61;
      for (const [w, x, z, ry, end] of [[iw - 0.1, 0, I.z0 + 0.05, 0, 1], [id - 0.06, I.x0 + 0.05, I.z0 / 2, Math.PI / 2, 0], [id - 0.06, I.x1 - 0.05, I.z0 / 2, -Math.PI / 2, 0]]) {
        at(x, -1, z, ry); put("felt", box(w, ih, 0.04), 0x3d3f41, 0, ih / 2, -0.026);
        for (let i = 0, n = Math.round(w / 0.055); i < n; i++) put("felt", uvBy(rbox(0.038, 0.90, 0.024, 0.009, 2), 1, 1, i * 0.13), RIB, (i + 0.5 - n / 2) * w / n, 0.46, 0);
        put("felt", box(w, 0.012, 0.020), 0x3d3f41, 0, 0.925, 0.002);
        const n = end ? 3 : 3;
        for (let i = 0; i < n; i++) for (const [y, h] of [[1.225, 0.572], [1.812, 0.576]]) put("felt", uvBy(rbox(w / n - 0.007, h, 0.036, 0.011, LOW ? 2 : 4), 1, 1, i * 0.41, y), i % 2 ? FELT : 0x7d7f81, (i - (n - 1) / 2) * w / n, y, 0);
        grime("blob", w * 0.8, 0.5, 0, 1.55, 0.0188, BLACK, 0.34); grime("smear", 0.6, 0.5, 0.05, 1.2, 0.0190, 0xb4b0a6, 0.30); grime("specks", w, 0.7, 0, 0.98, 0.0189, 0xb9b5aa, 0.35);
        grime("edge", w, 0.45, 0, ih - 0.225, 0.0192, BLACK, 0.7); grime("edge", ih, 0.34, -w / 2 + 0.17, ih / 2, 0.0193, BLACK, 0.7, 0, Math.PI / 2); grime("edge", ih, 0.34, w / 2 - 0.17, ih / 2, 0.0193, BLACK, 0.7, 0, -Math.PI / 2); grime("edge", w, 0.9, 0, 0.45, 0.0194, BLACK, 0.75, 0, Math.PI);
        room0();
      }
      // shelf, sockets, someone's cold cup, a notice about booking
      put("plastic", rbox(iw - 0.12, 0.030, 0.32, 0.010, 2), 0x3c3a37, 0, -0.045, I.z0 + 0.21); grime("ring", 0.10, 0.10, -0.16, -0.0290, I.z0 + 0.22, 0xa39f92, 0.55, FLAT); grime("scratch", 0.7, 0.28, 0, -0.0292, I.z0 + 0.21, 0x8f8b80, 0.45, FLAT); grime("edge", iw - 0.12, 0.2, 0, -0.0291, I.z0 + 0.155, BLACK, 0.8, FLAT);
      put("plastic", rbox(0.20, 0.018, 0.17, 0.006, 2), 0x3c3a37, 0.345, 0.262, -0.955); put("metal", box(0.14, 0.05, 0.010), IRON, 0.345, 0.225, -1.026);
      at(-0.20, -1, I.z0 + 0.069); paper("page", 0.17, 0.24, 0.02, 1.62, 0, -0.03); put("plain", box(0.148, 0.086, 0.008), 0x232425, 0.10, 1.045, 0.003); for (const x of [-0.034, 0.034]) { put("plain", cyl(0.019, 0.019, 0.003, 18), 0x121212, 0.10 + x, 1.045, 0.008, Math.PI / 2); for (const d of [-0.0085, 0.0085]) put("plain", cyl(0.0024, 0.0024, 0.002, 6), 0x000000, 0.10 + x + d, 1.045, 0.0098, Math.PI / 2); } room0();
      put("plain", cyl(0.034, 0.026, 0.095, 18, true), 0x9c988c, -0.33, 0.0175, -0.90); put("plain", cyl(0.031, 0.031, 0.002, 16), 0x1d130b, -0.33, 0.030, -0.90);
      hookArm(I.x1 - 0.069, 0.74, -0.42, -Math.PI / 2, 0.05);
      // ceiling: a perforated vent (the fan never stops) and a small flat lamp
      put("metal", cyl(0.095, 0.095, 0.008, 28), 0x6b6963, 0.27, L.top - 0.006, -0.86); for (let i = 0; i < (LOW ? 12 : 30); i++) { const a = i * 2.39996, q = 0.014 * Math.sqrt(i) + 0.004; put("plain", cyl(0.0052, 0.0052, 0.002, 7), 0x050505, 0.27 + Math.cos(a) * q, L.top - 0.0108, -0.86 + Math.sin(a) * q); } grime("blob", 0.34, 0.34, 0.27, L.top - 0.0045, -0.86, 0x9c968a, 0.35, Math.PI / 2);
      put("metal", box(0.34, 0.016, 0.20), 0x1b1c1d, 0, L.top - 0.008, -0.48); inGlow.push(lightPanel(0.30, 0.16, 0, L.top - 0.013, -0.48, lampHex, 1.0));
      ghost("z", -0.0105, -1, -0.30, 0.30, 0.30, () => doorAmt < 0.02 && inside);
      // Your own breath on the glass, when you stand close to it.
      const fogT = painted("fog", 256, 256, (g, w, h) => { const q = rng(8); for (let i = 0; i < 22; i++) { const a = q() * 6.3, R = Math.pow(q(), 0.6) * w * 0.24, x = w / 2 + Math.cos(a) * R, y = h / 2 + Math.sin(a) * R * 0.8, s = w * (0.13 + q() * 0.13), m = g.createRadialGradient(x, y, 0, x, y, s); m.addColorStop(0, "rgba(255,255,255,.30)"); m.addColorStop(0.5, "rgba(255,255,255,.12)"); m.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = m; g.fillRect(0, 0, w, h); } });
      fog = add(new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshStandardMaterial({ map: fogT, color: 0xb4bcbe, transparent: true, opacity: 0, depthWrite: false, roughness: 1, envMapIntensity: 0.6 }))); fog.rotation.y = Math.PI; fog.position.set(0, 0.5, -0.0085); fog.renderOrder = 4; fog.userData.noCollide = fog.userData.noPick = fog.userData.ssaoSkip = true;

      // The office beyond the glass: evening, nearly everyone gone.
      const nightT = BRIGHT ? viewOut() : painted("night", 256, 128, (g, w, h) => { const q = rng(19), m = g.createLinearGradient(0, 0, 0, h); m.addColorStop(0, "#0a0f18"); m.addColorStop(0.55, "#1a1f2a"); m.addColorStop(1, "#2a2420"); g.fillStyle = m; g.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { g.fillStyle = `rgb(${8 + q() * 10},${11 + q() * 10},${16 + q() * 12})`; const x = q() * w; g.fillRect(x, h * (0.25 + q() * 0.35), w * (0.06 + q() * 0.12), h); } for (let i = 0; i < 120; i++) { const x = q() * w, y = h * (0.40 + q() * 0.55), s = h * (0.008 + q() * 0.018), c = q() < 0.75 ? "255,196,120" : "190,214,255", b = g.createRadialGradient(x, y, 0, x, y, s * 2); b.addColorStop(0, `rgba(${c},${0.25 + q() * 0.55})`); b.addColorStop(1, `rgba(${c},0)`); g.fillStyle = b; g.fillRect(x - s * 2, y - s * 2, s * 4, s * 4); } });
      const nv = add(new THREE.Mesh(new THREE.PlaneGeometry(7.4, 2.0), new THREE.MeshBasicMaterial({ map: nightT }))); nv.rotation.y = Math.PI / 2; nv.position.set(O.x0 - 0.5, 0.6, 0.4); nv.userData.noCollide = nv.userData.noPick = true;
      for (const z of [-2.1, 0.4, 2.9]) { at(O.x0, -1, z, Math.PI / 2); for (const s of [-1, 1]) put("metal", box(0.05, 1.55, 0.10), 0x3d3f40, s * 0.945, 1.60, -0.04); for (const y of [0.85, 2.34]) put("metal", box(1.94, 0.05, 0.10), 0x3d3f40, 0, y, -0.04); put("metal", box(0.03, 1.5, 0.04), 0x3d3f40, 0, 1.6, -0.06); const drop0 = BRIGHT ? 0.16 : 0.35 + ((z * 7 + 30) % 5) * 0.13; for (let i = 0, n = Math.round(drop0 * 2.1 / 0.042); i < n; i++) put("plain", box(1.86, 0.002, 0.026), BRIGHT ? raw(0xffffff) : 0x8f918e, 0, 2.29 - i * 0.042, -0.01, 0.75); room0(); }
      // desks: two screens someone forgot, chairs left where they were pushed
      for (const [z, i] of [[-2.2, 0], [-0.4, 1], [1.4, 2], [3.0, 3]]) {
        at(2.8, -1, z); put("plastic", rbox(1.6, 0.028, 0.75, 0.006, 2), 0x8d8a82, 0, 0.7275, 0); for (const x of [-0.74, 0.74]) { put("metal", box(0.05, 0.70, 0.05), 0x4b4b49, x, 0.355, 0); put("metal", box(0.05, 0.03, 0.62), 0x4b4b49, x, 0.018, 0); } put("felt", box(1.56, 0.42, 0.03), 0x55585b, 0, 0.98, -0.36); solid(1.6, 0.75, 0.75, 0, 0.37, 0); shade(2.1, 1.3, 0, 0.05, 0.004, 0.75);
        put("plain", rbox(0.58, 0.345, 0.024, 0.008, 2), 0x131415, 0, 1.03, -0.20); put("metal", box(0.04, 0.16, 0.02), IRON, 0, 0.82, -0.215); put("metal", cyl(0.10, 0.10, 0.008), IRON, 0, 0.746, -0.2); if (i === 1 || i === 3) { const g = pic(i === 1 ? "code" : "screen", 0.55, 0.31); put("art", g, 0xffffff, 0, 1.03, -0.1865); } put("plain", box(0.40, 0.014, 0.13), 0x2b2c2d, -0.02, 0.749, 0.08); put("art", pic(i % 2 ? "page" : "page2", 0.21, 0.297), 0xffffff, 0.46, 0.7425, 0.05, FLAT, 0, 0.3 - i * 0.3); if (i % 2) { put("plain", cyl(0.036, 0.030, 0.085, 14), 0x6b6a64, -0.45, 0.785, 0.12); } else for (let k = 0; k < 4; k++) put("plain", box(0.22, 0.022, 0.30), [0x4d5358, 0x8b877b, 0x5a4a3a, 0x747a7d][k], -0.55, 0.753 + k * 0.023, 0.02, 0, k * 0.09);
        room0();
        const a = [0.25, -0.5, 0.1, -0.9][i], cx = 2.72 + (i % 2) * 0.16; at(cx, -1, z + 0.64, a); put("felt", rbox(0.47, 0.07, 0.45, 0.03), 0x34383c, 0, 0.47, 0); put("felt", rbox(0.44, 0.50, 0.05, 0.022), 0x34383c, 0, 0.84, 0.225, 0.10); put("metal", box(0.05, 0.30, 0.02), IRON, 0, 0.60, 0.235, 0.05); put("metal", cyl(0.024, 0.024, 0.34, 10), IRON, 0, 0.27, 0); for (let k = 0; k < 5; k++) { const b = k / 5 * 6.2832; put("plain", box(0.032, 0.026, 0.27), 0x1b1c1d, Math.sin(b) * 0.14, 0.085, Math.cos(b) * 0.14, 0, b); put("plain", ball(0.024), 0x111112, Math.sin(b) * 0.26, 0.026, Math.cos(b) * 0.26); } shade(0.8, 0.8, 0, 0); solid(0.44, 0.9, 0.46, 0, 0.45, 0.03); room0();
      }
      // The one lit room at the far end: people, through frosted glass.
      const meetT = BRIGHT ? meeting() : painted("meeting", 160, 128, (g, w, h) => {
        const q = document.createElement("canvas"); q.width = 40; q.height = 32; const c = q.getContext("2d");
        const m = c.createLinearGradient(0, 0, 0, 32); m.addColorStop(0, "#c9ccc4"); m.addColorStop(1, "#74746c"); c.fillStyle = m; c.fillRect(0, 0, 40, 32); c.fillStyle = "#e9eae0"; c.fillRect(8, 0, 10, 3); c.fillRect(24, 0, 9, 3);
        for (const [x, y, col] of [[11, 15, "#2d3338"], [29, 17, "#43362f"]]) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y + 10, 5, 8, 0, 0, 6.3); c.fill(); c.fillStyle = "#6d5444"; c.beginPath(); c.ellipse(x, y, 2.3, 3, 0, 0, 6.3); c.fill(); c.fillStyle = "#241c17"; c.beginPath(); c.ellipse(x, y - 1.6, 2.5, 2, 0, 0, 6.3); c.fill(); }
        c.fillStyle = "#4a4640"; c.fillRect(4, 24, 32, 3); g.imageSmoothingQuality = "high"; g.drawImage(q, 0, 0, w, h);
      });
      const mt = add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.2), new THREE.MeshBasicMaterial({ map: meetT, color: BRIGHT ? 0xf4f4f4 : 0x8d8d8d }))); mt.position.set(2.3, 0.2, O.z0 - 0.03); mt.userData.noCollide = mt.userData.noPick = true;
      at(2.3, -1, O.z0); for (const x of [-1.2, -0.4, 0.4, 1.2]) put("metal", box(0.045, 2.2, 0.05), 0x2b2c2d, x, 1.2, 0); for (const y of [0.1, 2.3]) put("metal", box(2.44, 0.05, 0.05), 0x2b2c2d, 0, y, 0); room0();
      // steel cupboards, a kitchenette nobody has wiped, a board
      at(-2.45, -1, O.z0 + 0.22); for (const s of [-1, 1]) { put("plain", box(0.90, 1.85, 0.42), 0x63676a, s * 0.455, 0.925, 0); for (const q of [-1, 1]) { put("plain", box(0.438, 1.78, 0.008), 0x6b6f72, s * 0.455 + q * 0.222, 0.925, 0.213); put("metal", box(0.014, 0.12, 0.014), 0x8a8780, s * 0.455 + q * 0.025, 0.98, 0.222); } } carton(0.36, 0.26, 0.36, -0.6, 1.85, 0, 0.1); carton(0.36, 0.22, 0.34, 0.3, 1.85, 0, -0.2); solid(1.86, 1.85, 0.42, 0, 0.92, 0); shade(2.3, 0.9, 0, 0.1, 0.004, 0.8); room0();
      at(O.x1, -1, 0.4, -Math.PI / 2); put("metal", box(1.66, 1.06, 0.02), 0x6b6962, 0, 1.55, 0.01); put("art", pic("notice", 1.6, 1.0), 0xffffff, 0, 1.55, 0.0215); room0();
      at(-0.6, -1, O.z1 - 0.26, Math.PI); put("plain", box(3.0, 0.84, 0.46), 0x7d7f7e, 0, 0.44, 0); put("plastic", box(3.06, 0.035, 0.52), 0x4a4844, 0, 0.88, 0); for (let k = 0; k < 5; k++) put("plain", box(0.585, 0.74, 0.010), 0x888a88, -1.2 + k * 0.6, 0.45, 0.234); solid(3.0, 0.9, 0.46, 0, 0.45, 0); put("plain", rbox(0.30, 0.36, 0.30, 0.03), 0x1f2021, 1.15, 1.08, 0); put("glow", cyl(0.006, 0.006, 0.004, 10), 0xb0522a, 1.23, 1.20, 0.152, Math.PI / 2); for (let i = 0; i < 5; i++) put("plain", cyl(0.036, 0.030, 0.085, 14), [0x6b6a64, 0x8f8b80, 0x4d5358][i % 3], 0.86 - i * 0.13, 0.94, 0.05 * (i % 2)); shade(3.6, 1.0, 0, 0.1, 0.004, 0.7); room0();
      if (BRIGHT) {
        plant(-3.72, -1, -2.6, 5.2, 0xf6f3ea); plant(3.72, -1, -1.3, 5.4, 0xe0a37c); plant(-0.45, -0.10, O.z1 - 0.26, 1.9, 0x8fbfb1); plant(2.2, -0.26, 1.3, 1.3); plant(3.36, -0.26, -2.3, 1.3, 0xe0a37c); for (const z of [-2.1, 0.4, 2.9]) plant(O.x0 + 0.02, -0.135, z + 0.5, 1.2, z > 0 ? 0xf6f3ea : 0xe0a37c);
        // sun through the three windows, lying on the carpet
        const sunT = painted("sun-patch", 128, 128, (g, w, h) => { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.filter = `blur(${w / 40}px)`; g.fillStyle = "#fff"; for (const x of [0.08, 0.52]) g.fillRect(w * x, h * 0.10, w * 0.40, h * 0.80); g.filter = "none"; });
        const quads = [-2.1, 0.4, 2.9].map((z) => { const g = new THREE.PlaneGeometry(1, 1), p = g.attributes.position; [[0.5, 0.95], [0.5, -0.95], [2.7, 0.95], [2.7, -0.95]].forEach(([a, b], i) => p.setXYZ([0, 1, 2, 3][i], O.x0 + a, -0.990, z + b - a * 0.34)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2)); g.computeVertexNormals(); return g; });
        const sun = add(new THREE.Mesh(mergeGeometries(quads), new THREE.MeshBasicMaterial({ map: sunT, color: 0x5c4c34, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }))); sun.userData.noCollide = sun.userData.noPick = sun.userData.ssaoSkip = true; sun.renderOrder = 2;
      }
      troffer(0.56, 1.16, 1.9, L.outTop, 1.2, 0xe6ecee, 0.85); for (const [x, z] of [[-1.9, 1.2], [1.9, -1.8], [-1.9, -1.8]]) troffer(0.56, 1.16, x, L.outTop, z, 0xe6ecee, 0, false);
    } else if (rung === 2) {
      // A landing in an old block. Only the paint and the number change from
      // floor to floor; nobody has spent a penny on any of them.
      const F0 = BRIGHT ? [null, 0xb9d9cc, 0xb3d2e4, 0xf3cfaa, 0xf3e2a4] : [null, 0x7d8a80, 0x74838a, 0x92806c, 0x8a8468];
      const signC = document.createElement("canvas"); signC.width = signC.height = 256; const signT = new THREE.CanvasTexture(signC); signT.colorSpace = THREE.SRGBColorSpace;
      const signM = new THREE.MeshStandardMaterial({ map: signT, transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      { const m = add(new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(0.5, 0.5).translate(1.18, 0.66, 0.056), new THREE.PlaneGeometry(0.8, 0.8).rotateY(Math.PI).translate(-0.62, 0.55, O.z1 - 0.008)]), signM)); m.userData.noCollide = m.userData.noPick = true; }
      lobbyPaint = (n) => {
        const g = signC.getContext("2d"), q = rng(n * 91); g.clearRect(0, 0, 256, 256);
        g.fillStyle = BRIGHT ? "#3a6678" : "#23272a"; g.font = "800 214px Vazirmatn, 'Helvetica Neue', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(window.fnum ? window.fnum(n) : String(n), 128, 138);
        // stencilled once, scrubbed since
        g.globalCompositeOperation = "destination-out"; for (let i = 0; i < (BRIGHT ? 0 : 900); i++) { g.fillStyle = `rgba(0,0,0,${q() * 0.55})`; const s = 1 + q() * q() * 9; g.fillRect(q() * 256, q() * 256, s, s * (0.4 + q())); } g.globalCompositeOperation = "source-over";
        signT.needsUpdate = true; mat("lobby").color.setHex(F0[n]);
      };
      at(-1.18, -1, 0.05); put("metal", box(0.36, 0.48, 0.016), 0x5b5953, 0, 1.60, 0.008); put("art", pic("floors", 0.33, 0.44), 0xffffff, 0, 1.60, 0.0172); screws([[-0.165, 1.38], [0.165, 1.38], [-0.165, 1.82], [0.165, 1.82]], 0.0185); grime("prints", 0.3, 0.3, 0, 1.55, 0.0178, SOOT, 0.4); room0();
      if (BRIGHT) { plant(1.76, -1, 0.26, 3.7, 0xf6f3ea); at(O.x0, -1, 1.5, Math.PI / 2); print(0.92, 0.66, -0.1, 1.62, 0, [[0xf0c49a, -0.18, 0.14, 0.10, 0.14], [0x9cc7ba, 0.12, -0.10, 0.28, 0.20], [0x5f9ab4, -0.14, -0.18, 0.20, 0.14]]); room0(); }
      // the stair door, a bin, the pipe that runs through every floor
      at(O.x1, -1, 1.7, -Math.PI / 2); put("gloss", box(1.02, 2.12, 0.03), 0x474b48, 0, 1.06, 0.006); put("gloss", box(0.90, 2.04, 0.03), 0x6b6f67, 0, 1.02, 0.020); put("plain", box(0.16, 0.62, 0.006), 0x0a0c0d, 0.22, 1.48, 0.0355); put("metal", box(0.80, 0.05, 0.05), 0x7b7870, 0, 1.02, 0.075); put("art", pic("exit", 0.30, 0.15), 0x9a9a9a, 0, 2.28, 0.012); grime("scuffs", 0.9, 0.5, 0, 0.42, 0.0362, BLACK, 0.7); grime("smear", 0.6, 0.4, 0, 1.12, 0.0363, SOOT, 0.6); room0();
      put("metal", cyl(0.05, 0.05, oh, 18), 0x6d6a60, O.x0 + 0.09, L.outTop - oh / 2, 0.22); put("metal", cyl(0.028, 0.028, oh, 12), 0x5a4436, O.x0 + 0.07, L.outTop - oh / 2, 0.36); for (const y of [-0.4, 0.9]) put("metal", box(0.02, 0.03, 0.30), 0x45433e, O.x0 + 0.03, y, 0.27); solid(0.16, 2, 0.4, O.x0 + 0.08, 0, 0.25);
      at(-1.62, -1, 2.55); put("metal", cyl(0.15, 0.13, 0.56, 22), 0x55534c, 0, 0.28, 0); put("plain", cyl(0.135, 0.135, 0.004, 22), 0x0b0a09, 0, 0.562, 0); shade(0.6, 0.6, 0, 0); solid(0.3, 0.6, 0.3, 0, 0.3, 0); room0();
      at(0.95, -1, O.z1, Math.PI); put("gloss", rbox(1.1, 0.46, 0.10, 0.02, 2), 0x8c887a, 0, 0.40, 0.06); for (let i = 0; i < 13; i++) put("plain", box(0.06, 0.012, 0.002), 0x100f0d, -0.45 + i * 0.075, 0.57, 0.111); solid(1.1, 0.7, 0.12, 0, 0.35, 0.06); paper("page", 0.21, 0.297, -0.1, 1.55, 0, 0.03); paper("page2", 0.21, 0.297, 0.16, 1.50, 0, -0.05); room0();
      at(O.x0, -1, 1.5, Math.PI / 2); grime("drips", 1.0, 1.3, -0.5, 1.9, 0.004, BROWN, 0.5); grime("bloom", 1.0, 0.8, -0.5, 2.3, 0.0042, BROWN, 0.55); room0();
      troffer(0.28, 1.18, 0.3, L.outTop, 1.6, 0xeef2e4, 0.85); troffer(0.28, 1.18, -1.2, L.outTop, 1.6, 0xeef2e4, 0, false);
      grime("scuffs", 1.4, 1.0, 0, -0.9958, 0.75, BLACK, 0.55, FLAT, 1.2); grime("tide", 1.6, 0.6, 0, -0.9956, 0.45, BLACK, 0.5, FLAT, Math.PI);
      // call plate: worn bright round the buttons
      const callPlate = add(mesh(rbox(0.10, 0.22, 0.010, 0.003, 2), std(0x8a877d, 0.38, 0.85), 0.62, 0.27, 0.056, false)); callPlate.userData.noCollide = true;
      at(0.62, 0.27, 0.0615); screws([[-0.04, 0.098], [0.04, 0.098], [-0.04, -0.098], [0.04, -0.098]], 0.001); for (const s of [-1, 1]) { put("metal", cyl(0.021, 0.021, 0.010, 20), 0x5c5a53, 0, s * 0.042, 0.003, Math.PI / 2); put("glow", new THREE.CircleGeometry(0.009, 3).rotateZ(s * Math.PI / 2), 0xb8742c, 0, s * 0.042, 0.0086); } grime("prints", 0.16, 0.24, 0, 0, 0.001, BLACK, 0.5); room0();
      clickables.push({ obj: callPlate, act: "open", reach: 1.6 });

      // The car: scoured steel on every side, a hand's breadth past the elbows.
      const X = I.x1 - 0.04, Z = I.z0 + 0.04, PANEL = BRIGHT ? raw(0xe4e7e9) : 0xb1ada3;
      const panel = (w, h, x, y, hex, dent) => {
        if (!dent) { put("steel", uvBy(rbox(w, h, 0.016, 0.004, 2), 1, 1, x * 1.7 + 3, y), hex, x, y, 0); return; }
        // somebody's trolley, once: a shallow dish with a crease along its rim
        const n = LOW ? 14 : 30, g = new THREE.PlaneGeometry(w, h, n, n * 2), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const u = (p.getX(i) - 0.05) / 0.16, v = (p.getY(i) + 0.10) / 0.13, q = u * u + v * v, e = Math.min(1, (w / 2 - Math.abs(p.getX(i))) / 0.03); p.setZ(i, 0.008 + e * (-0.013 * Math.exp(-q * 1.5) + 0.0026 * Math.exp(-Math.pow(Math.sqrt(q) - 1.35, 2) * 14) - 0.004 * Math.exp(-(Math.pow((p.getX(i) + 0.12) / 0.05, 2) + Math.pow((p.getY(i) - 0.32) / 0.035, 2))))); }
        uvBy(g, w, h, x * 1.7, y); g.computeVertexNormals(); put("steel", g, hex, x, y, 0);
      };
      const carWall = (w, x, z, ry, n, k) => {
        at(x, -1, z, ry); put("plain", box(w, ih, 0.03), 0x080807, 0, ih / 2, -0.024); solid(w, ih, 0.06, 0, ih / 2, -0.04);
        for (let i = 0; i < n; i++) {
          const pw = w / n - 0.006, px = (i + 0.5 - n / 2) * w / n, y0 = 0.17, y1 = ih - 0.09;
          panel(pw, y1 - y0, px, (y0 + y1) / 2, BRIGHT ? PANEL : _hexMix(PANEL, 0x9c988c, ((i + k) * 0.37) % 1), !BRIGHT && k === 0 && i === 1);
          screws([[px - pw / 2 + 0.022, y0 + 0.022], [px + pw / 2 - 0.022, y0 + 0.022], [px - pw / 2 + 0.022, y1 - 0.022], [px + pw / 2 - 0.022, y1 - 0.022], [px - pw / 2 + 0.022, 1.12], [px + pw / 2 - 0.022, 1.12]], 0.0095, 0x6b6860);
          grime("scratch", pw * 0.8, 0.5, px, 1.20 + 0.2 * i, 0.0087, 0xcfcabb, 0.16, 0, i * 3 + k); grime("scuffs", pw, 0.55, px, 0.46, 0.0089, BLACK, 0.75); grime("smear", 0.42, 0.42, px + 0.03, 1.36, 0.0091, SOOT, 0.42, 0, k);
          grime("edge", y1 - y0, 0.07, px - pw / 2 + 0.035, (y0 + y1) / 2, 0.0092, BLACK, 0.55, 0, Math.PI / 2); grime("edge", y1 - y0, 0.07, px + pw / 2 - 0.035, (y0 + y1) / 2, 0.0092, BLACK, 0.55, 0, -Math.PI / 2);
        }
        put("steel", box(w, 0.165, 0.018), 0x8c887d, 0, 0.083, 0.001); grime("scuffs", w, 0.16, 0, 0.09, 0.0106, BLACK, 0.9);
        // air: a slotted strip under the roof, and again behind the kick plate
        put("steel", box(w, 0.075, 0.014), 0x8f8b80, 0, ih - 0.045, 0); for (let i = 0, m = Math.floor((w - 0.10) / 0.055); i < m; i++) { put("plain", box(0.036, 0.0075, 0.001), 0x020202, (i + 0.5 - m / 2) * 0.055, ih - 0.034, 0.0076); put("plain", box(0.036, 0.0075, 0.001), 0x020202, (i + 0.5 - m / 2) * 0.055, ih - 0.052, 0.0076); }
        grime("edge", w, 0.5, 0, ih - 0.25, 0.0098, BLACK, 0.62); grime("edge", ih, 0.24, -w / 2 + 0.12, ih / 2, 0.0099, BLACK, 0.7, 0, Math.PI / 2); grime("edge", ih, 0.24, w / 2 - 0.12, ih / 2, 0.0099, BLACK, 0.7, 0, -Math.PI / 2); grime("edge", w, 0.8, 0, 0.40, 0.0100, BLACK, 0.65, 0, Math.PI);
        put("steel", cyl(0.0175, 0.0175, w - 0.14, 16).rotateZ(Math.PI / 2), 0xc2beb2, 0, 0.90, 0.066); for (const s of [-1, 1]) { put("steel", cyl(0.009, 0.009, 0.06, 10), 0x9b978c, s * (w / 2 - 0.12), 0.90, 0.036, Math.PI / 2); put("steel", cyl(0.024, 0.024, 0.005, 16), 0x9b978c, s * (w / 2 - 0.12), 0.90, 0.010, Math.PI / 2); }
        room0();
      };
      carWall(iw - 0.08, 0, Z, 0, 2, 0); carWall(id - 0.10, -X, I.z0 / 2 - 0.02, Math.PI / 2, 2, 1); carWall(id - 0.42, X, I.z0 / 2 - 0.18, -Math.PI / 2, 1, 2);
      at(X, -1, -0.24, -Math.PI / 2); put("steel", box(0.32, ih, 0.03), 0xa9a59a, 0, ih / 2, -0.012); solid(0.32, ih, 0.06, 0, ih / 2, -0.04); grime("edge", 0.32, 0.5, 0, ih - 0.25, 0.0034, BLACK, 0.6); grime("edge", ih, 0.2, 0.06, ih / 2, 0.0035, BLACK, 0.6, 0, -Math.PI / 2); grime("scuffs", 0.32, 0.5, 0, 0.35, 0.0036, BLACK, 0.8); room0();
      for (const [x0, x1] of [[I.x0, dx0], [dx1, I.x1]]) { put("steel", box(x1 - x0, ih, 0.05), 0xa29e93, (x0 + x1) / 2, L.top - ih / 2, -0.05); solid(x1 - x0, ih, 0.05, (x0 + x1) / 2, L.top - ih / 2, -0.05); }
      put("steel", box(iw, ih - D.h, 0.05), 0xa29e93, 0, (L.top - 1 + D.h) / 2, -0.05);
      at(0, -1, -0.0755, Math.PI); grime("edge", iw, 0.13, 0, ih - 0.065, 0, BLACK, 0.8); for (const s of [-1, 1]) { grime("scuffs", 0.12, 0.7, s * 0.465, 0.55, 0, BLACK, 0.9); grime("prints", 0.12, 0.3, s * 0.465, 1.15, 0, SOOT, 0.7); } room0();
      // the sill, with its grooves full of grit
      put("steel", box(D.w, 0.012, 0.16), 0x8c887d, 0, -0.9935, -0.01); for (const z of [-0.045, -0.015, 0.015, 0.045]) put("plain", box(D.w, 0.002, 0.007), 0x050505, 0, -0.9870, z); grime("specks", D.w, 0.16, 0, -0.9864, -0.01, DUST, 0.7, FLAT);
      grime("tide", 0.9, 0.6, 0, -0.9925, -0.95, 0x6b6558, 0.55, FLAT); grime("specks", 0.9, 1.0, 0, -0.9922, -0.65, DUST, 0.45, FLAT); grime("ring", 0.3, 0.3, 0.25, -0.9920, -0.95, 0x0d0a06, 0.6, FLAT);
      // the plate somebody screws back on once a year, and the notices
      at(-X + 0.0095, -1, -0.62, Math.PI / 2); put("steel", box(0.30, 0.24, 0.003), 0x9a968a, 0, 0.62, 0); screws([[-0.135, 0.515], [0.135, 0.515], [-0.135, 0.725], [0.135, 0.725]], 0.003, 0x55524b, 0.0075); grime("blob", 0.42, 0.36, 0, 0.61, -0.0012, BLACK, 0.55); put("art", pic("load", 0.13, 0.177), 0xd8d8d8, 0.22, 1.60, 0.0022); put("art", pic("plate", 0.15, 0.075), 0xc8c8c8, 0.22, 1.46, 0.0022); grime("scratch", 0.3, 0.3, 0.2, 1.56, 0.003, SOOT, 0.7); room0();
      // a bracket for the lantern
      put("metal", box(0.05, 0.05, 0.010), 0x6d6a60, LANTERN.x, 1.10, Z + 0.013); put("metal", cyl(0.007, 0.007, 0.17, 8), 0x6d6a60, LANTERN.x, 1.09, Z + 0.09, Math.PI / 2); put("metal", cyl(0.005, 0.005, 0.10, 6), 0x6d6a60, LANTERN.x, 1.035, LANTERN.z);
      // Car operating panel on the right side wall, near the front.
      const btnFace = (label) => painted("btn" + label, 64, 64, (g, w) => { const k = w / 64, q = rng(label.charCodeAt(0)); if (BRIGHT) { g.fillStyle = "#f3f4f4"; g.fillRect(0, 0, w, w); g.fillStyle = "#2c3a42"; g.font = `bold ${(label.length > 1 ? 22 : 36) * k}px Vazirmatn, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, 32 * k, 35 * k); return; } g.fillStyle = "#8f8c82"; g.fillRect(0, 0, w, w); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${q() < 0.5 ? "20,18,14" : "230,226,214"},${q() * 0.13})`; g.fillRect(0, q() * w, w, k); } g.fillStyle = "#1a1917"; g.font = `bold ${(label.length > 1 ? 22 : 36) * k}px Vazirmatn, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, 32 * k, 35 * k); g.globalAlpha = 0.5; g.fillStyle = "#8f8c82"; for (let i = 0; i < 60; i++) g.fillRect((14 + q() * 36) * k, (14 + q() * 36) * k, (1 + q() * 3) * k, k); }, BRIGHT ? "-clean" : "");
      const spots = [[1, -0.045, 0.12], [2, 0.045, 0.12], [3, -0.045, 0.20], [4, 0.045, 0.20]], ctl = [["◀▶", -0.045, 0.01, "open"], ["▶◀", 0.045, 0.01, "close"]];
      cop = group(() => {
        put("steel", rbox(0.22, 0.66, 0.012, 0.004, 2), 0x8f8b80, 0, 0, 0); put("plain", box(0.17, 0.095, 0.004), 0x060606, 0, 0.27, 0.0065);
        for (const [, x, y] of [...spots, ...ctl.map((c) => [0, c[1], c[2]])]) { put("metal", ring(0.0280, 0.0030, 6.2832, 24), 0x55524a, x, y, 0.007); grime("blob", 0.085, 0.085, x, y, 0.0066, BLACK, 0.55); }
        for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) put("plain", cyl(0.003, 0.003, 0.0016, 6), 0x050505, -0.036 + j * 0.012, -0.12 - i * 0.012, 0.0062, Math.PI / 2);
        put("metal", cyl(0.012, 0.012, 0.005, 16), 0x6f6c63, 0.05, -0.215, 0.008, Math.PI / 2); put("plain", box(0.0025, 0.012, 0.002), 0x040404, 0.05, -0.215, 0.0108); put("art", pic("plate", 0.09, 0.045), 0xb0b0b0, -0.045, -0.215, 0.0068);
        screws([[-0.095, 0.315], [0.095, 0.315], [-0.095, -0.315], [0.095, -0.315]], 0.007, 0x5c5952, 0.0055); grime("prints", 0.2, 0.3, 0, 0.12, 0.0070, BLACK, 0.6); grime("scratch", 0.2, 0.3, 0, 0.05, 0.0071, 0xcfcabb, 0.55);
      });
      cop.position.set(X - 0.010, 0.10, -0.24); cop.rotation.y = -Math.PI / 2; cop.userData.floorBtns = {};
      const mkBtn = (label, x, y, act) => { const g = new THREE.CylinderGeometry(0.0245, 0.0255, 0.011, 24).rotateY(Math.PI / 2).rotateX(Math.PI / 2), b = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: btnFace(label), roughness: 0.45, metalness: 0.3, emissive: 0xd2571c, emissiveIntensity: 0 })); b.position.set(x, y, 0.0085); cop.add(b); clickables.push({ obj: b, act, reach: 1.3 }); return b; };
      for (const [n, x, y] of spots) cop.userData.floorBtns[n] = mkBtn(window.fnum ? window.fnum(n) : String(n), x, y, "floor" + n);
      for (const [l, x, y, a] of ctl) mkBtn(l, x, y, a);
      const dC = document.createElement("canvas"); dC.width = 128; dC.height = 64; const dT = new THREE.CanvasTexture(dC); dT.colorSpace = THREE.SRGBColorSpace;
      const dispM = new THREE.MeshBasicMaterial({ map: dT, toneMapped: false });
      const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), dispM); disp.position.set(0, 0.27, 0.0092); cop.add(disp);
      // The floor again over the doors, inside (where people actually look) and out.
      for (const [z, ry, s] of [[-0.0775, Math.PI, 0.95], [0.0655, 0, 1.1]]) { const y = -1 + D.h + (ry ? 0.066 : 0.20), m = add(new THREE.Mesh(new THREE.PlaneGeometry(0.17 * s, 0.085 * s), dispM)); m.position.set(0, y, z); m.rotation.y = ry; m.userData.noCollide = true; put("plain", box(0.20 * s, 0.105 * s, 0.006), 0x050505, 0, y, z + (ry ? 0.0035 : -0.0035)); }
      digitPaint = (n, dir) => {
        // Segments on a dirty window: the unlit ones still show.
        const g = dC.getContext("2d"); g.fillStyle = BRIGHT ? "#0e2630" : "#0a0504"; g.fillRect(0, 0, 128, 64);
        g.textAlign = "center"; g.textBaseline = "middle"; const s = window.fnum ? window.fnum(n) : String(n), a = dir > 0 ? "▲" : dir < 0 ? "▼" : "";
        g.shadowColor = BRIGHT ? "#7fd8ea" : "#ff2a10"; g.shadowBlur = BRIGHT ? 3 : 9; g.fillStyle = BRIGHT ? "#e6fbff" : "#e8391a"; g.font = "bold 46px Vazirmatn, monospace"; g.fillText(s, a ? 82 : 64, 35); if (a) { g.font = "bold 26px sans-serif"; g.fillText(a, 38, 33); } g.shadowBlur = 0;
        if (!BRIGHT) { g.fillStyle = "rgba(0,0,0,.45)"; for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 128, 1); } dT.needsUpdate = true;
      };
      noCol(cop); add(cop);
      // overhead: the hatch, and the diffuser nobody has cleaned
      put("steel", box(0.44, 0.012, 0.62), 0x8f8b80, 0.16, L.top - 0.006, -0.62); inGlow.push(lightPanel(0.38, 0.56, 0.16, L.top - 0.0125, -0.62, lampHex, 0.92)); at(-0.30, L.top - 0.0055, -0.95); put("steel", box(0.36, 0.010, 0.40), 0x8f8b80, 0, 0, 0); put("metal", cyl(0.012, 0.012, 0.006, 6), 0x4a4844, 0, -0.007, -0.16); put("plain", box(0.004, 0.012, 0.40), 0x050505, 0.182, 0.001, 0); room0();

      // The shaft beyond the slots in the doors: the back of a landing door,
      // a beam, brick, a sliver of someone else's light, then the next one.
      const FLOOR_H = 3.2;
      const shaftT = painted(BRIGHT ? "shaft-clean" : "shaft", 256, 768, (g, w, h) => {
        const q = rng(431), y = (m) => h - m / FLOOR_H * h, R = (a, b) => a + q() * (b - a);
        // (A new shaft: pale concrete, and each landing's lit lobby through its own glass.)
        if (BRIGHT) { g.fillStyle = "#a9adad"; g.fillRect(0, 0, w, h); g.fillStyle = "#c3c7c7"; g.fillRect(0, y(2.45), w, h * 0.22 / FLOOR_H); g.fillStyle = "#8d9294"; g.fillRect(0, y(2.24), w, 3); g.fillStyle = "#cfd4d6"; g.fillRect(w * 0.12, y(2.06), w * 0.76, h * 2.06 / FLOOR_H); g.fillStyle = "#8d9294"; g.fillRect(w * 0.499, y(2.05), w * 0.006, h * 2.05 / FLOOR_H); g.fillStyle = "#fff2d6"; g.fillRect(w * 0.1, y(0.012), w * 0.8, Math.max(1, h * 0.010 / FLOOR_H)); for (const s of [-1, 1]) { g.fillStyle = "#fff6e2"; g.fillRect(w * (0.5 + s * 0.071) - w * 0.027, y(1.91), w * 0.054, h * 0.62 / FLOOR_H); } return; }
        g.fillStyle = "#1c1916"; g.fillRect(0, 0, w, h);
        const bh = h * 0.075 / FLOOR_H, bw = w * 0.215 / 1.2; for (let j = 0; j * bh < h; j++) for (let i = -1; i < 7; i++) { const l = R(20, 46); g.fillStyle = `rgb(${l * 1.12},${l * 0.94},${l * 0.80})`; g.fillRect(i * bw + (j % 2) * bw / 2, j * bh, bw * 0.95, bh * 0.86); }
        g.fillStyle = "#35322c"; g.fillRect(0, y(2.45), w, h * 0.22 / FLOOR_H); g.fillStyle = "#0a0908"; g.fillRect(0, y(2.24), w, h * 0.03 / FLOOR_H); g.fillRect(0, y(2.45) - 2, w, 3);
        g.fillStyle = "#2b2a28"; g.fillRect(w * 0.12, y(2.06), w * 0.76, h * 2.06 / FLOOR_H); for (const x of [0.14, 0.30, 0.48, 0.525, 0.70, 0.86]) { g.fillStyle = "#3a3835"; g.fillRect(w * x, y(2.05), w * 0.012, h * 2.05 / FLOOR_H); }
        g.fillStyle = "#050505"; g.fillRect(w * 0.499, y(2.05), w * 0.006, h * 2.05 / FLOOR_H); g.fillStyle = "#8a8467"; g.fillRect(w * 0.1, y(0.012), w * 0.8, Math.max(1, h * 0.010 / FLOOR_H)); for (const s of [-1, 1]) { g.fillStyle = "#6f6c56"; g.fillRect(w * (0.5 + s * 0.071) - w * 0.027, y(1.91), w * 0.054, h * 0.62 / FLOOR_H); g.fillStyle = "rgba(10,10,8,.5)"; for (let i = 0; i < 8; i++) g.fillRect(w * (0.5 + s * 0.071) - w * 0.027, y(1.91) + i * h * 0.078 / FLOOR_H, w * 0.054, 1.4); }
        for (let i = 0; i < 30; i++) { const x = R(0, w), t = R(0, h), l = R(20, 120), m = g.createLinearGradient(0, t, 0, t + l); m.addColorStop(0, "rgba(6,4,2,.5)"); m.addColorStop(1, "rgba(6,4,2,0)"); g.fillStyle = m; g.fillRect(x, t, R(2, 9), l); }
        g.fillStyle = "#17191b"; g.fillRect(w * 0.93, 0, w * 0.03, h);
      });
      shaftT.wrapT = THREE.RepeatWrapping; shaftT.repeat.set(1, 2.7 / FLOOR_H);
      shaft = add(new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.7), new THREE.MeshBasicMaterial({ map: shaftT }))); shaft.rotation.y = Math.PI; shaft.position.set(0, 0.35, 0.115); shaft.visible = false; shaft.userData.noCollide = shaft.userData.noPick = true;
      ghost("z", Z + 0.0105, 1, I.x0 + 0.22, I.x1 - 0.22, 0.50); ghost("x", -X + 0.0105, 1, I.z0 + 0.24, -0.26, 0.42); ghost("x", X - 0.0105, -1, I.z0 + 0.24, -0.62, 0.42);
      envRT = boxEnvironment(r, { x: iw, y: ih, z: id }, { x: iw / 2, y: 1.45, z: id / 2 }, (c, ax, u, v, w) => {
        let l; if (ax === 1) l = Math.abs(u - 0.64) < 0.2 && w > 0.28 && w < 0.76 ? 4.2 : 0.10; else if (ax === -2) l = 0.035;
        else { const e = Math.min(ax === 0 || ax === -1 ? Math.min(w, 1 - w) : Math.min(u, 1 - u), 0.25) * 4; l = (0.13 + 0.42 * Math.pow(v, 1.5)) * (0.55 + 0.45 * e); if (ax === 2) l *= 0.8; }
        if (BRIGHT) { l = l > 3 ? 3.4 : ax === 1 ? 0.75 : ax === -2 ? 0.5 : 0.55 + l * 0.7; c[0] = l; c[1] = l; c[2] = l * 0.99; return; } c[0] = l * 1.02; c[1] = l; c[2] = l * 0.92;
      });
    } else {
      // The basement hall outside: pipes, a caged lamp, things left to be moved.
      at(0, L.outTop, 1.35); put("metal", cyl(0.10, 0.10, 0.03, 20), 0x4b4a45, 0, -0.015, 0); put("glow", ball(0.062, 1, 0.75, 1), BRIGHT ? 0xfff6e4 : 0xffdfae, 0, -0.075, 0); for (let i = 0; i < 6; i++) put("metal", new THREE.TorusGeometry(0.086, 0.0032, 5, 14, Math.PI).rotateZ(Math.PI), 0x3a3935, 0, -0.03, 0, 0, i * Math.PI / 6); put("metal", ring(0.080, 0.0032), 0x3a3935, 0, -0.075, 0, Math.PI / 2); room0();
      put("cloth", cyl(0.075, 0.075, O.z1, 16).rotateX(Math.PI / 2), 0x8d897c, -1.22, 1.12, O.z1 / 2); for (const z of [0.5, 1.4, 2.2]) { put("metal", cyl(0.078, 0.078, 0.03, 16).rotateX(Math.PI / 2), 0x55534c, -1.22, 1.12, z); put("metal", box(0.012, 0.16, 0.02), 0x45433e, -1.22, 1.25, z); } put("metal", cyl(0.022, 0.022, O.z1, 10).rotateX(Math.PI / 2), 0x6a4a34, -1.04, 1.16, O.z1 / 2); put("metal", box(0.14, 0.06, O.z1), 0x5b5a55, 1.30, 1.22, O.z1 / 2);
      at(0.62, -1, O.z1, Math.PI); put("gloss", box(0.96, 2.10, 0.03), 0x3f443f, 0, 1.05, 0.006); put("gloss", box(0.86, 2.02, 0.03), 0x5d665e, 0, 1.01, 0.020); put("metal", box(0.12, 0.016, 0.016), 0x7b7870, -0.33, 1.03, 0.075); put("art", pic("fire", 0.19, 0.258), 0xffffff, 0.05, 1.52, 0.0362); put("metal", box(0.80, 0.18, 0.002), 0x6b6962, 0, 0.12, 0.036); grime("scuffs", 0.86, 0.5, 0, 0.40, 0.0374, BLACK, 0.8); room0();
      carton(0.42, 0.30, 0.38, -1.18, -1, 1.95, 0.08); carton(0.36, 0.26, 0.34, -1.20, -0.70, 1.96, -0.12, 0xdcd6ca); solid(0.44, 0.6, 0.4, -1.2, -0.7, 1.95); shade(0.75, 0.7, -1.18, 1.95);
      at(O.x1 - 0.20, -1, 0.95, -Math.PI / 2); for (let i = 0; i < 4; i++) { put("plastic", rbox(0.42, 0.018, 0.40, 0.006, 2), 0x4f5a60, 0, 0.45 + i * 0.055, 0); put("plastic", rbox(0.40, 0.26, 0.018, 0.006, 2), 0x4f5a60, 0, 0.74 + i * 0.055, -0.19, -0.14); } for (const x of [-0.19, 0.19]) for (const z of [-0.18, 0.18]) put("metal", cyl(0.0095, 0.0095, 0.45, 8), 0x53524e, x, 0.225, z); shade(0.7, 0.7, 0, 0); solid(0.44, 1.0, 0.42, 0, 0.5, 0); room0();
      at(-0.98, -1, 0.05); put("plain", cyl(0.012, 0.012, 1.25, 10), 0x7d6a4a, 0.18, 0.72, 0.06, 0.05); put("cloth", rbox(0.30, 0.05, 0.06, 0.02), 0x6d6a62, 0.18, 0.06, 0.10); put("metal", box(0.26, 0.34, 0.10), 0x6b6d68, -0.18, 1.62, 0.05); put("art", pic("fuse", 0.24, 0.24), 0xffffff, -0.18, 1.62, 0.101); put("metal", cyl(0.012, 0.012, 0.52, 8), 0x55534c, -0.18, 2.05, 0.05); room0();
      grime("ring", 0.9, 0.8, 0.5, -0.9958, 1.1, BLACK, 0.45, FLAT); grime("bloom", 1.1, 1.0, 0.7, L.outTop - 0.004, 1.9, BROWN, 0.5, Math.PI / 2); at(O.x1, -1, 1.9, -Math.PI / 2); grime("drips", 0.9, 1.3, 0, 1.6, 0.007, BROWN, 0.55); room0();

      if (BRIGHT) { at(O.x1, -1, 1.9, -Math.PI / 2); print(0.60, 0.80, 0.1, 1.55, 0, [[0x9cc7ba, 0, -0.16, 0.24, 0.16], [0xf0c49a, 0.08, 0.16, 0.13, 0.10]]); room0(); plant(1.30, -1, 0.26, 3.2, 0x8fbfb1); }
      // The closet: a cleaner's store under a flight of pipes. Shelves at both
      // shoulders, loaded to the edge; the way your arms can go is forward.
      const ANGLE = 0x4c4f4c, sh = [-0.62, -0.10, 0.36, 0.78];
      const bottle = (x, y, z, hex, s = 1, cap = 0x26282a) => { put("plain", cyl(0.040 * s, 0.042 * s, 0.17 * s, 14), hex, x, y + 0.085 * s, z); put("plain", cyl(0.014 * s, 0.038 * s, 0.035 * s, 14), hex, x, y + 0.187 * s, z); put("plain", cyl(0.015 * s, 0.015 * s, 0.028 * s, 10), cap, x, y + 0.216 * s, z); };
      const tin = (x, y, z, hex) => { put("metal", cyl(0.074, 0.074, 0.16, 18), 0x77756c, x, y + 0.08, z); put("plain", cyl(0.0748, 0.0748, 0.10, 18, true), hex, x, y + 0.08, z); put("metal", ring(0.072, 0.0045), 0x8a877d, x, y + 0.160, z, Math.PI / 2); grime("drips", 0.12, 0.12, x - Math.sign(x) * 0.0765, y + 0.10, z, 0x8d897a, 0.8, 0, 0, -Math.sign(x) * Math.PI / 2); };
      const roll = (x, y, z) => { put("cloth", cyl(0.055, 0.055, 0.10, 16), 0x9c988c, x, y + 0.05, z); put("plain", cyl(0.020, 0.020, 0.102, 12), 0x3b2f22, x, y + 0.0505, z); };
      const rags = (x, y, z, cs) => cs.forEach((c, i) => put("cloth", rbox(0.17, 0.034, 0.22, 0.015, 2), c, x, y + 0.018 + i * 0.033, z + (i % 2) * 0.008, 0, 0.06 * (i % 3 - 1)));
      for (const s of [-1, 1]) {
        const x = s * 0.40;
        for (const z of [-0.955, -0.175]) for (const xx of [0.305, 0.485]) { put("metal", box(0.004, ih - 0.02, 0.032), ANGLE, s * xx, -1 + ih / 2, z + (z < -0.5 ? 0.014 : -0.014)); put("metal", box(0.032, ih - 0.02, 0.004), ANGLE, s * (xx + (xx < 0.4 ? 0.014 : -0.014)), -1 + ih / 2, z); }
        if (!LOW) for (let i = 0; i < 17; i++) put("plain", cyl(0.0042, 0.0042, 0.001, 7).rotateZ(Math.PI / 2), 0x060606, s * 0.3022, -0.86 + i * 0.115, -0.189);
        for (const y of sh) { put("board", box(0.19, 0.018, 0.80), 0xa39478, x, y, -0.565); put("metal", box(0.004, 0.034, 0.80), ANGLE, s * 0.305, y - 0.004, -0.565); grime("specks", 0.8, 0.19, x, y + 0.0098, -0.565, DUST, 0.7, FLAT, Math.PI / 2); grime("edge", 0.8, 0.19, x, y - 0.0098, -0.565, BLACK, 0.7, Math.PI / 2, Math.PI / 2); }
        const Y = sh.map((y) => y + 0.0095);
        if (s < 0) { carton(0.18, 0.26, 0.32, x, Y[0], -0.77, 0.05); bottle(x, Y[0], -0.50, 0x3f5a6a, 1.15); bottle(x + 0.01, Y[0], -0.38, 0x8d8a80, 1.15, 0x6a2a20); bottle(x - 0.01, Y[0], -0.26, 0x3f5a6a, 1.15); tin(x, Y[1], -0.86, 0x7a5a3a); tin(x, Y[1], -0.70, 0x5f665f); carton(0.17, 0.20, 0.28, x, Y[1], -0.47, -0.06, 0xd9d2c6); for (const z of [-0.88, -0.76, -0.64]) roll(x, Y[2], z); roll(x, Y[2] + 0.101, -0.82); rags(x, Y[2], -0.38, [0x6d6a62, 0x55606a, 0x7d7466, 0x6d6a62]); carton(0.17, 0.16, 0.34, x, Y[3], -0.72, 0.03); bottle(x, Y[3], -0.40, 0x8d8a80, 0.8); bottle(x, Y[3], -0.30, 0x6a5a34, 0.8); }
        else { bottle(x, Y[0], -0.86, 0x8d8a80, 1.2, 0x6a2a20); carton(0.18, 0.30, 0.36, x, Y[0], -0.55, -0.04, 0xd9d2c6); rags(x, Y[1], -0.82, [0x7d7466, 0x6d6a62, 0x4d565c, 0x7d7466, 0x6d6a62]); put("plain", rbox(0.15, 0.20, 0.26, 0.02), 0x5e2a20, x, Y[1] + 0.10, -0.50); put("metal", box(0.016, 0.02, 0.15), 0x77756c, x, Y[1] + 0.215, -0.50); bottle(x, Y[1], -0.28, 0x3f5a6a); carton(0.17, 0.22, 0.30, x, Y[2], -0.78, 0.07); tin(x, Y[2], -0.50, 0x4d565c); tin(x, Y[2], -0.33, 0x7a5a3a); carton(0.17, 0.14, 0.26, x, Y[3], -0.80, -0.05, 0xd9d2c6); roll(x, Y[3], -0.52); roll(x, Y[3], -0.40); }
      }
      // pipes just over your head, one of them sweating
      put("cloth", cyl(0.055, 0.055, id - 0.1, 16).rotateX(Math.PI / 2), 0x86816f, -0.17, 0.965, I.z0 / 2 - 0.03); for (const z of [-0.88, -0.46, -0.10]) put("metal", cyl(0.0575, 0.0575, 0.022, 16).rotateX(Math.PI / 2), 0x4b4a45, -0.17, 0.965, z); grime("blob", 0.16, 0.9, -0.17, 0.9085, -0.5, BLACK, 0.5, Math.PI / 2);
      put("metal", cyl(0.018, 0.018, id - 0.1, 10).rotateX(Math.PI / 2), 0x6a4a34, -0.05, 0.995, I.z0 / 2 - 0.03); put("metal", cyl(0.018, 0.018, id - 0.1, 10).rotateX(Math.PI / 2), 0x55534c, 0.33, 0.985, I.z0 / 2 - 0.03); put("metal", ring(0.032, 0.006), 0x6a2a1e, -0.05, 0.94, -0.72, Math.PI / 2); put("metal", cyl(0.006, 0.006, 0.05, 8), 0x55534c, -0.05, 0.965, -0.72);
      // the back wall, at eye height: a fuse box, last year's rota, the hook
      at(0, -1, I.z0 + 0.05); paper("page", 0.15, 0.21, -0.17, 1.86, 0.002, 0.03); put("metal", box(0.22, 0.27, 0.07), 0x6b6d68, 0.13, 1.76, 0.035); put("art", pic("fuse", 0.20, 0.20), 0xffffff, 0.13, 1.76, 0.0712); put("metal", cyl(0.010, 0.010, 0.16, 8), 0x55534c, 0.13, 1.97, 0.035); put("board", box(0.52, 0.065, 0.018), 0x6d5c44, 0, 1.655, 0.009); grime("drips", 0.5, 0.9, 0.0, 1.15, 0.004, BROWN, 0.6); grime("smear", 0.5, 0.5, 0.12, 1.32, 0.0045, SOOT, 0.45); room0();
      hookArm(LANTERN.x, 0.655, I.z0 + 0.068, 0, 0.09); hookArm(0.05, 0.655, I.z0 + 0.068, 0, 0.05); hookArm(0.17, 0.655, I.z0 + 0.068, 0, 0.05);
      put("plain", cyl(0.0115, 0.0115, 1.30, 10), 0x7d6a4a, 0.215, -0.27, I.z0 + 0.13, 0.05, 0, -0.03); { const n = LOW ? 14 : 34, q = rng(12); for (let i = 0; i < n; i++) { const a = i / n * 6.283; put("cloth", cyl(0.0055, 0.004, 0.20, 5), i % 3 ? 0x74716a : 0x5d5a53, 0.235 + Math.cos(a) * (0.02 + q() * 0.05), -0.905, I.z0 + 0.17 + Math.sin(a) * (0.02 + q() * 0.045), Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32); } }
      put("metal", cyl(0.125, 0.095, 0.25, 22, true), 0x5f625e, -0.10, -0.870, I.z0 + 0.20); put("plain", cyl(0.118, 0.118, 0.002, 20), 0x0d0f0f, -0.10, -0.775, I.z0 + 0.20); put("metal", new THREE.TorusGeometry(0.125, 0.0035, 6, 22, Math.PI), 0x77756c, -0.10, -0.75, I.z0 + 0.20, 2.0); put("metal", ring(0.125, 0.004), 0x77756c, -0.10, -0.745, I.z0 + 0.20, Math.PI / 2); shade(0.5, 0.4, -0.1, I.z0 + 0.20, -0.994, 0.8);
      // A bare bulb on its lampholder, and the cord that works it.
      const bulb = add(mesh(new THREE.SphereGeometry(0.030, 16, 12), new THREE.MeshStandardMaterial({ color: 0xcfc6b0, emissive: BRIGHT ? 0xffe6bc : 0xffc684, emissiveIntensity: BRIGHT ? 1.6 : 2.4 }), 0.14, L.top - 0.115, -0.5, false));
      bulb.scale.y = 1.25; bulb.userData.noCollide = true; inGlow.push(bulb);
      put("plain", cyl(0.045, 0.050, 0.022), 0x6d6a60, 0.14, L.top - 0.011, -0.5); put("plain", cyl(0.018, 0.020, 0.055, 12), 0x26231f, 0.14, L.top - 0.050, -0.5); put("plain", cyl(0.0014, 0.0014, 0.66, 5), 0xa09a86, 0.235, L.top - 0.35, -0.36); put("plain", cyl(0.016, 0.018, 0.020, 12), 0x6d6a60, 0.235, L.top - 0.010, -0.36);
      cordBead = add(mesh(new THREE.SphereGeometry(0.012, 10, 8), std(0x9a917c, 0.6), 0.235, L.top - 0.69, -0.36, false)); cordBead.scale.y = 1.5; cordBead.userData.noCollide = true;
      clickables.push({ obj: cordBead, act: "light", reach: 1.4 }, { obj: bulb, act: "light", reach: 1.4 });
      // Dust hanging in the air: seen under the bulb, then only where the
      // light from under the door still finds it.
      const n = LOW ? 40 : 110, q = rng(5), pp = new Float32Array(n * 3), pc = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pp[i * 3] = (q() - 0.5) * 0.58; pp[i * 3 + 1] = -0.97 + (i % 3 ? q() * 1.9 : q() * q() * 0.35); pp[i * 3 + 2] = -0.06 - q() * 0.84; }
      const mg = new THREE.BufferGeometry(); mg.setAttribute("position", new THREE.BufferAttribute(pp, 3)); mg.setAttribute("color", new THREE.BufferAttribute(pc, 3));
      motes = add(new THREE.Points(mg, new THREE.PointsMaterial({ size: 0.0042, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: painted("mote", 16, 16, (g, w) => { const m = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); m.addColorStop(0, "#fff"); m.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = m; g.fillRect(0, 0, w, w); }) }))); motes.frustumCulled = false; motes.userData.noCollide = motes.userData.noPick = motes.userData.ssaoSkip = true;
    }
    for (const l of [inL, outL]) l._lowKept = true;          // the low tier keeps two accents: these are the two
    bake();
    // Door click target: the leaf (or the lift's leaves).
    for (const lf of doorLeaves) clickables.push({ obj: lf, act: "door", reach: 1.9 });
  }

  // ---------------- MRI ----------------
  // You lie on the table. The world is built in the patient's own frame
  // (table top y = 0, eye at y = EYE, head toward +z, feet toward −z) and
  // turned so the eye's upward gaze becomes the camera's forward: looking
  // "up" is the bore just above your face, looking "down" runs along your
  // body to your feet, and turning your head turns it about your long axis.
  // The turn stops TILT short of a right angle — the chin tucked on the
  // pillow — because the body lies just below eye level, which a camera that
  // can't pitch past straight down would otherwise never reach.
  // The table slides in by moving the room (and scanner) past you.
  const P = new THREE.Group();
  const room = new THREE.Group();
  // Head on a wedge pillow: the eye sits a hand above the chest, so a glance
  // down the body finds it (flat, the body would sit exactly at eye level).
  const EYE = 0.34, BORE_R = 0.31, BORE_Y = 0.215, SLIDE = 1.75, TILT = 0.52;
  let slideK = 0, slideTarget = 0, boreLight = null;
  if (MRI) {
    if (r) r.toneMappingExposure = BRIGHT ? 1.0 : 0.95;
    P.rotation.x = -Math.PI / 2 + TILT;
    // camera eye (groundY −1 + 1.62) lands on local (0, EYE, 0)
    P.position.set(0, 0.62 - EYE * Math.sin(TILT), EYE * Math.cos(TILT));
    add(P); P.add(room);
    const FLOOR = -0.78, TOP = 1.95, H = TOP - FLOOR, FRONT = -4.6, BACK = 3.4, W = 2.6;
    // ---- The room: hard, pale, wiped down; one panel lit over the table ----
    put("lino", flat(2 * W, BACK - FRONT), BRIGHT ? raw(0xd6dcdb) : 0x7f8482, 0, FLOOR, (FRONT + BACK) / 2);
    put("ceil", flat(2 * W, BACK - FRONT), BRIGHT ? raw(0xf8faf9) : 0xa9aca8, 0, TOP, (FRONT + BACK) / 2, Math.PI);
    edgesFlat(-W, W, FRONT, BACK, FLOOR + 0.004, 0.6, 0.6); edgesFlat(-W, W, FRONT, BACK, TOP - 0.004, 0.5, 0.6, true);
    const RW = { y: FLOOR, thin: true, up: 0xa9afad, dado: 0x8d9696, line: 0x5d6666, h: 1.0, skirt: 0x4b5252 };
    if (BRIGHT) Object.assign(RW, { up: raw(0xf6f6f2), dado: raw(0xb9dbe0), line: raw(0xffffff), skirt: raw(0xffffff) });
    wall(-W, -0.6, 8, Math.PI / 2, H, RW); wall(W, -0.6, 8, -Math.PI / 2, H, RW); wall(0, BACK, 2 * W, Math.PI, H, RW);
    const winX = -0.42, doorX = 1.60;
    wall(0, FRONT, 2 * W, 0, H, { ...RW, holes: [{ x: winX, w: 1.9, y0: 0.98, y1: 1.98 }] });
    // The control room, through two thicknesses of glass and a copper mesh:
    // dark but for the screens, and someone there the whole time.
    const ctrlT = BRIGHT ? painted("control-day", 512, 272, (g, w, h) => {
      // The same room by day: lights on, screens lit, and she looks up and smiles.
      const c0 = document.createElement("canvas"); c0.width = 256; c0.height = 136; const c = c0.getContext("2d"), q = rng(21), E = (col, x, y, a, b, t = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, t, 0, 6.3); c.fill(); }, R = (col, x, y, a, b) => { c.fillStyle = col; c.fillRect(x, y, a, b); };
      R("#eef0ea", 0, 0, 256, 136); R("#ffffff", 20, 0, 60, 7); R("#ffffff", 150, 0, 60, 7); R("#e2c69c", 10, 26, 44, 5); R("#e2c69c", 10, 54, 44, 5); for (let i = 0; i < 7; i++) { R(["#5f9ab4", "#f0b45a", "#8fbfb1", "#e2604c"][i % 4], 13 + i * 5.4, 12 + (i % 3), 4.4, 14 - (i % 3)); R(["#8fbfb1", "#5f9ab4", "#f6f3ea"][i % 3], 13 + i * 5.4, 41, 4.4, 13); }
      R("#cfe6f2", 206, 16, 40, 52); R("#a9cf92", 206, 48, 40, 20); R("#ffffff", 225, 16, 2.4, 52); c.strokeStyle = "#fff"; c.lineWidth = 3; c.strokeRect(206, 16, 40, 52);
      E("#6b4630", 128, 60, 16, 21); E("#5fa8b4", 128, 122, 34, 38); E("#4f98a6", 103, 128, 11, 26, 0.3); E("#4f98a6", 153, 128, 11, 26, -0.3); R("#dcab86", 122, 72, 12, 16); c.fillStyle = "#f4f6f6"; c.beginPath(); c.moveTo(118, 88); c.lineTo(128, 101); c.lineTo(138, 88); c.lineTo(134, 85); c.lineTo(128, 94); c.lineTo(122, 85); c.fill();
      E("#e6b892", 128, 61, 12.6, 15.6); E("#6b4630", 128, 49.5, 14.5, 8.8); E("#6b4630", 115.6, 56, 3.6, 9); E("#6b4630", 140.4, 56, 3.6, 9); for (const s of [-1, 1]) { E("#3a2820", 128 + s * 4.8, 60.5, 1.4, 1.6); c.strokeStyle = "#7a5238"; c.lineWidth = 1.1; c.beginPath(); c.arc(128 + s * 4.8, 58.4, 3, 3.6, 5.8); c.stroke(); E("rgba(224,130,110,.35)", 128 + s * 7.4, 66, 2.6, 1.8); } c.strokeStyle = "#b05a4c"; c.lineWidth = 1.7; c.beginPath(); c.arc(128, 65.4, 4.8, 0.3, 2.84); c.stroke();
      for (const x of [52, 164]) { R("#39434a", x, 82, 46, 33); R("#dcebf2", x + 2, 84, 42, 29); for (let i = 0; i < 4; i++) E(["#7fa9bd", "#9cc0d0"][i % 2], x + 11 + (i % 2) * 20, 92 + (i >> 1) * 13, 7, 5.4); R("#39434a", x + 20, 114, 6, 8); }
      R("#e8cfa8", 0, 118, 256, 18); E("#f6f3ea", 224, 112, 5.5, 7); for (let i = 0; i < 9; i++) E("#6fa866", 224 + Math.cos(i * 2.4) * 7, 98 + Math.sin(i * 2.4) * 6, 2.6, 6, i);
      g.imageSmoothingQuality = "high"; g.drawImage(c0, 0, 0, w, h); g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(0, 0, w, h);
    }) : painted("control", 256, 136, (g, w, h) => {
      const c0 = document.createElement("canvas"); c0.width = 96; c0.height = 51; const c = c0.getContext("2d"), q = rng(21);
      c.fillStyle = "#11181c"; c.fillRect(0, 0, 96, 51); const m = c.createRadialGradient(52, 30, 0, 52, 30, 50); m.addColorStop(0, "#3a4b52"); m.addColorStop(1, "rgba(17,24,28,0)"); c.fillStyle = m; c.fillRect(0, 0, 96, 51);
      c.fillStyle = "#1a2023"; c.fillRect(4, 6, 18, 34); c.fillStyle = "#8d7a4c"; c.fillRect(84, 9, 5, 3); c.fillStyle = "#3a5c46"; c.fillRect(7, 9, 2, 1); c.fillRect(11, 9, 2, 1);
      for (const [x, y, a, b] of [[22, 29, 16, 11], [62, 29, 16, 11]]) { c.fillStyle = "#86a3ad"; c.fillRect(x, y, a, b); c.fillStyle = "#33454d"; for (let i = 0; i < 9; i++) c.fillRect(x + 1 + q() * 11, y + 1 + q() * 8, 2 + q() * 3, 1); }
      // she faces you, lit from below by her screens, one hand on the microphone
      c.fillStyle = "#33505a"; c.beginPath(); c.ellipse(50, 45, 12, 13, 0, 0, 6.3); c.fill(); c.fillStyle = "#21353c"; c.beginPath(); c.ellipse(43, 46, 6, 11, 0, 0, 6.3); c.fill();
      c.fillStyle = "#6a5142"; c.fillRect(48.4, 28, 3.4, 5); c.fillStyle = "#3a261b"; c.beginPath(); c.ellipse(50, 22.6, 5, 5.8, 0, 0, 6.3); c.fill(); c.fillStyle = "#9a7a66"; c.beginPath(); c.ellipse(50, 24.4, 3.7, 4.9, 0, 0, 6.3); c.fill(); c.fillStyle = "rgba(170,205,216,.30)"; c.beginPath(); c.ellipse(50, 27, 3, 2.2, 0, 0, 6.3); c.fill();
      c.fillStyle = "#2a1c14"; c.fillRect(47.8, 23.4, 1.2, 0.9); c.fillRect(51.0, 23.4, 1.2, 0.9); c.strokeStyle = "#11181b"; c.lineWidth = 1.1; c.beginPath(); c.arc(50, 22.6, 5.3, 3.5, 5.9); c.stroke(); c.fillStyle = "#11181b"; c.fillRect(44.2, 22.6, 1.7, 3.4); c.fillRect(54.1, 22.6, 1.7, 3.4);
      c.fillStyle = "#0d1214"; c.fillRect(0, 42, 96, 9); g.imageSmoothingQuality = "high"; g.drawImage(c0, 0, 0, w, h);
      g.fillStyle = "rgba(150,140,110,.05)"; for (let x = 0; x < w; x += 2) g.fillRect(x, 0, 1, h);
    });
    const ctrl = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.04), new THREE.MeshBasicMaterial({ map: ctrlT })); ctrl.position.set(winX, FLOOR + 1.48, FRONT - 0.07); room.add(ctrl);
    at(winX, FLOOR, FRONT); for (const s of [-1, 1]) { put("metal", box(0.05, 1.10, 0.09), 0x7f8583, s * 0.96, 1.48, 0.0); put("metal", box(1.97, 0.05, 0.09), 0x7f8583, 0, 1.48 + s * 0.525, 0.0); } put("plain", box(2.04, 0.025, 0.16), 0x8f9593, 0, 0.945, 0.06); grime("edge", 1.9, 0.3, 0, 1.83, -0.055, BLACK, 0.6); room0();
    // The way out, in sight past your feet; the trolley with your lantern by it.
    at(doorX, FLOOR, FRONT); put("metal", box(1.20, 2.20, 0.05), 0x6f7573, 0, 1.10, 0.012); put("gloss", box(1.02, 2.06, 0.06), 0x8a918f, 0, 1.05, 0.030); put("metal", box(1.04, 0.012, 0.004), 0x6d5030, 0, 2.085, 0.062); for (const s of [-1, 1]) put("metal", box(0.012, 2.06, 0.004), 0x6d5030, s * 0.516, 1.05, 0.062); put("metal", box(0.05, 0.36, 0.03), 0x9a9d99, -0.42, 1.05, 0.078); put("metal", cyl(0.013, 0.013, 0.24, 12), 0xb0b3af, -0.42, 1.05, 0.12); put("art", pic("mr", 0.26, 0.265), 0xffffff, 0.10, 1.52, 0.0615); put("metal", box(1.0, 0.26, 0.002), 0x7f8583, 0, 0.17, 0.0615); grime("scuffs", 1.0, 0.5, 0, 0.45, 0.063, BLACK, 0.6); put("plain", box(0.40, 0.20, 0.05), 0x3a3f3d, 0, 2.38, 0.025); put("art", pic("exit", 0.37, 0.185), 0xffffff, 0, 2.38, 0.0515); room0();
    grime("ghost", 1.5, 0.5, doorX, FLOOR + 0.005, FRONT + 0.55, 0x9a7a20, 0.55, FLAT);
    at(LANTERN.x, FLOOR, LANTERN.z); for (const y of [0.735, 0.30]) { put("metal", box(0.52, 0.016, 0.38), 0xa3a7a4, 0, y, 0); for (const s of [-1, 1]) { put("metal", box(0.52, 0.03, 0.006), 0xa3a7a4, 0, y + 0.012, s * 0.19); put("metal", box(0.006, 0.03, 0.38), 0xa3a7a4, s * 0.26, y + 0.012, 0); } } for (const x of [-0.25, 0.25]) for (const z of [-0.18, 0.18]) { put("metal", cyl(0.011, 0.011, 0.76, 10), 0x8d918e, x, 0.42, z); put("plain", cyl(0.032, 0.032, 0.022, 12).rotateZ(Math.PI / 2), 0x1b1d1d, x, 0.034, z); } put("cloth", rbox(0.30, 0.10, 0.26, 0.03), 0xa7aba8, -0.06, 0.36, 0); shade(0.9, 0.7, 0, 0, 0.006, 0.8); room0();
    // your clothes on a plastic chair, your shoes under it
    chair(-1.75, -3.7, Math.PI + 0.55, 0x59646a, false);
    // coils on a steel rack: hard white shells that fit over parts of people
    at(W - 0.22, FLOOR, -2.3, -Math.PI / 2); for (const x of [-0.72, 0.72]) for (const z of [-0.17, 0.17]) put("metal", box(0.03, 1.95, 0.03), 0x8d918e, x, 0.975, z); for (const y of [0.14, 0.66, 1.18, 1.70]) put("metal", box(1.44, 0.022, 0.37), 0x9a9e9b, 0, y, 0);
    for (const [x, y, w, h] of [[-0.42, 0.67, 0.40, 0.26], [0.10, 0.67, 0.34, 0.22], [-0.38, 1.19, 0.34, 0.30], [0.42, 1.19, 0.46, 0.18]]) { put("plastic", rbox(w, h, 0.28, 0.05), 0xb9bcb7, x, y + h / 2 + 0.006, 0); put("plain", box(w * 0.8, 0.006, 0.281), 0x4b5252, x, y + h * 0.6, 0); } put("cloth", rbox(0.50, 0.30, 0.30, 0.05), 0x7e8a8c, 0.42, 0.82, 0); put("cloth", rbox(0.9, 0.22, 0.32, 0.05), 0x9aa09d, -0.1, 0.27, 0); shade(1.9, 0.8, 0, 0, 0.006, 0.8); room0();
    // behind the scanner: a plain wall, a clock, a plant-room door
    at(0.55, FLOOR, BACK, Math.PI); put("gloss", box(0.98, 2.12, 0.03), 0x5f6766, 0, 1.06, 0.006); put("gloss", box(0.88, 2.04, 0.03), 0x7f8785, 0, 1.02, 0.020); put("metal", box(0.12, 0.016, 0.016), 0xa3a7a4, 0.33, 1.03, 0.075); room0();
    at(-0.55, FLOOR, BACK, Math.PI); put("plain", cyl(0.16, 0.16, 0.03, 28).rotateX(Math.PI / 2), 0x1f2221, -0.36, 1.58, 0.015); put("art", pic("clock", 0.27, 0.27), 0xffffff, -0.36, 1.58, 0.031); put("metal", box(0.62, 1.42, 0.30), 0x7f8583, 0, 0.71, 0.15); for (let i = 0; i < 9; i++) put("plain", box(0.46, 0.010, 0.002), 0x0b0c0c, 0, 0.30 + i * 0.035, 0.301); put("glow", box(0.012, 0.012, 0.003), 0x4d9a5c, -0.22, 1.36, 0.301); put("glow", box(0.012, 0.012, 0.003), 0xb0742c, -0.18, 1.36, 0.301); room0();
    const lit = (w, d, x, z, e, T) => { put("plain", box(w + 0.05, 0.02, d + 0.05), 0x8f9491, x, TOP - 0.006, z); const p = lightPanel(w, d, x, TOP - 0.0145, z, 0xe9f1f4, e, T); scene.remove(p); room.add(p); return p; };
    lit(0.56, 1.16, 0, -1.2, 0.95, BRIGHT ? skyPanel() : undefined);
    // (the three that stay off are one draw)
    const off = lit(0.56, 1.16, 0, -3.4, 0.07); for (const s of [-1, 1]) room.remove(lit(0.56, 1.16, s * 1.8, -1.2, 0.07));
    { const g = off.geometry, side = (s) => g.clone().translate(s * 1.8, 2.2, 0); off.geometry = mergeGeometries([g, side(-1), side(1)]); }
    const rl1 = new THREE.PointLight(BRIGHT ? 0xfff8f0 : 0xe4eef2, BRIGHT ? 3.2 : 3.0, 12, 1.8); rl1.position.set(0, TOP - 0.3, -1.3); rl1.castShadow = !IS_LOW_POWER; rl1.shadow.mapSize.set(1024, 1024); rl1.shadow.bias = -0.002; rl1.shadow.radius = 3; rl1._lowKept = true; room.add(rl1);
    // Hemisphere "up" is the room's up — which, in this turned frame, is (0, sin, −cos) of the tilt.
    hemiL = add(new THREE.HemisphereLight(0xdfe8ea, 0x5a605e, LOW ? 0.42 : 0.32)); hemiL.position.set(0, Math.sin(TILT), -Math.cos(TILT));
    if (BRIGHT) { hemiL.color.setHex(0xffffff); hemiL.groundColor.setHex(0xcfd6d6); hemiL.intensity = LOW ? 1.3 : 1.25; }

    // ---- The scanner: a housing as thick as you are tall, with a hole in it ----
    const GZ = 0.5, GD = 1.9, MR = BORE_R + 0.17, MD = 0.20;   // mouth at z = 0.5 before sliding in
    const outer = new THREE.Shape(), gw = 1.08, gy0 = FLOOR, gy1 = FLOOR + 2.12, cr = 0.34, SEG = LOW ? 24 : 56;
    outer.moveTo(-gw + cr, gy0); outer.lineTo(gw - cr, gy0); outer.quadraticCurveTo(gw, gy0, gw, gy0 + cr); outer.lineTo(gw, gy1 - cr); outer.quadraticCurveTo(gw, gy1, gw - cr, gy1);
    outer.lineTo(-gw + cr, gy1); outer.quadraticCurveTo(-gw, gy1, -gw, gy1 - cr); outer.lineTo(-gw, gy0 + cr); outer.quadraticCurveTo(-gw, gy0, -gw + cr, gy0);
    const hole = new THREE.Path(); hole.absarc(0, BORE_Y, MR, 0, Math.PI * 2, true); outer.holes.push(hole);
    const SHELL = 0xbfc2bd;
    put("plastic", new THREE.ExtrudeGeometry(outer, { depth: GD, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: LOW ? 1 : 3, curveSegments: LOW ? 20 : 48 }), SHELL, 0, 0, GZ);
    // Each mouth narrows from the housing's hole at the face to the bore.
    const mouthPts = []; for (let k = 0; k <= 10; k++) { const u = k / 10; mouthPts.push(new THREE.Vector2(BORE_R + 0.17 * Math.pow(u, 1.7), MD * (1 - Math.cos(u * Math.PI / 2)))); }
    for (const [face, dir] of [[GZ - 0.02, 1], [GZ + GD + 0.02, -1]]) {
      const g = new THREE.LatheGeometry(mouthPts, SEG), ix = g.index; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } g.computeVertexNormals(); uvBy(g, 1.9, 0.3);
      put("plastic", g, 0xb4b8b4, 0, BORE_Y, face + dir * (MD + 0.02), dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      put("plain", ring(MR + 0.004, 0.004, 6.2832, SEG), 0x3f4645, 0, BORE_Y, face - dir * 0.012);
    }
    at(0, 0, GZ - 0.031, Math.PI); for (const s of [-1, 1]) { put("plain", box(0.004, 2.0, 0.002), 0x4d5452, s * 0.80, FLOOR + 1.06, 0); put("plain", box(0.10, 0.20, 0.006), 0x2b3130, s * 0.66, BORE_Y + 0.05, 0.002); for (let i = 0; i < 6; i++) put("plain", cyl(0.011, 0.011, 0.004, 12).rotateX(Math.PI / 2), i === 1 ? 0x7a2a1e : 0x8b9290, s * 0.66 + (i % 2 ? 0.022 : -0.022), BORE_Y + 0.11 - ((i / 2) | 0) * 0.055, 0.006); } put("plain", box(1.6, 0.004, 0.002), 0x4d5452, 0, FLOOR + 0.42, 0); grime("edge", 2.0, 0.6, 0, FLOOR + 0.32, 0.002, BLACK, 0.6, 0, Math.PI); grime("smear", 0.5, 0.5, -0.42, BORE_Y - 0.30, 0.0022, SOOT, 0.35); grime("prints", 0.3, 0.3, 0.66, BORE_Y + 0.04, 0.0066, SOOT, 0.5); room0();
    shade(2.9, 2.6, 0, GZ + GD / 2, FLOOR + 0.006, 0.9);
    // The liner, a hand's width from your nose for the length of a scan:
    // moulded plastic with a seam up the middle, rubbed grey where the coils
    // have touched it, a bruise of old wipes right above the face.
    const LEN = GD - 2 * MD + 0.02;
    const linerT = BRIGHT ? painted("liner-clean", 512, 512, (g, w, h) => { g.fillStyle = "#f6f7f5"; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(120,140,146,.30)"; for (const x of [0.36, 0.64]) g.fillRect(w * x, 0, w * 0.003, h); for (const y of [0.24, 0.52, 0.80]) g.fillRect(0, h * y, w, h * 0.003); const m = g.createLinearGradient(0, 0, w, 0); m.addColorStop(0, "rgba(40,60,70,.34)"); m.addColorStop(0.42, "rgba(40,60,70,0)"); m.addColorStop(0.58, "rgba(40,60,70,0)"); m.addColorStop(1, "rgba(40,60,70,.34)"); g.fillStyle = m; g.fillRect(0, 0, w, h); }) : painted("liner", 1024, 1024, (g, w, h) => {
      const k = w / 1024, q = rng(887), R = (a, b) => a + q() * (b - a); g.fillStyle = "#e4e5df"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { const x = R(0, w), y = R(0, h), s = R(60, 260) * k, m = g.createRadialGradient(x, y, 0, x, y, s), d = q() < 0.6; m.addColorStop(0, d ? `rgba(120,114,88,${R(0.015, 0.055)})` : `rgba(236,240,238,${R(0.04, 0.12)})`); m.addColorStop(1, "rgba(120,120,110,0)"); g.fillStyle = m; g.fillRect(x - s, y - s, s * 2, s * 2); }
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${q() < 0.6 ? "60,60,52" : "250,250,246"},${q() * 0.06})`; const s = R(0.8, 2.4) * k; g.fillRect(R(0, w), R(0, h), s, s); }
      // wiped, always the same way
      g.lineCap = "round"; for (let i = 0; i < 70; i++) { const x = w * (0.5 + (q() - 0.5) * 0.6), y = R(0, h); g.strokeStyle = `rgba(${q() < 0.5 ? "70,72,66" : "245,246,242"},${R(0.02, 0.07)})`; g.lineWidth = R(3, 15) * k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + R(20, 80) * k, y + R(-20, 20) * k, x + R(60, 190) * k, y + R(-34, 34) * k); g.stroke(); }
      for (let i = 0; i < 46; i++) { const x = w * (0.5 + (q() - 0.5) * 0.5), y = R(0, h), a = R(-0.5, 0.5) + (q() < 0.7 ? 1.57 : 0), l = R(14, 130) * k; g.strokeStyle = `rgba(66,64,56,${R(0.06, 0.24)})`; g.lineWidth = R(0.6, 1.7) * k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l / 2 + R(-6, 6) * k, y + Math.sin(a) * l / 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      const seam = (x0, y0, x1, y1) => { for (const [o, c, lw] of [[0, "rgba(40,42,38,.75)", 2.4], [2.6, "rgba(255,255,255,.38)", 1.6], [-7, "rgba(60,60,54,.12)", 12]]) { g.strokeStyle = c; g.lineWidth = lw * k; g.beginPath(); g.moveTo(x0 + (y0 === y1 ? 0 : o * k), y0 + (y0 === y1 ? o * k : 0)); g.lineTo(x1 + (y0 === y1 ? 0 : o * k), y1 + (y0 === y1 ? o * k : 0)); g.stroke(); } };
      for (const x of [0.36, 0.64]) seam(w * x, 0, w * x, h); for (const y of [0.24, 0.52, 0.80]) seam(0, h * y, w, h * y);
      for (const x of [0.345, 0.655]) for (let i = 0; i < 9; i++) { const y = h * (0.06 + i * 0.11); g.fillStyle = "rgba(40,42,38,.55)"; g.beginPath(); g.arc(w * x, y, 6 * k, 0, 6.3); g.fill(); g.fillStyle = "#b5b8b2"; g.beginPath(); g.arc(w * x, y, 4.6 * k, 0, 6.3); g.fill(); }
      g.fillStyle = "#b9a13e"; g.fillRect(w * 0.545, h * 0.33, 46 * k, 26 * k); g.fillStyle = "rgba(20,20,16,.7)"; for (let i = 0; i < 4; i++) g.fillRect(w * 0.545 + 18 * k, h * 0.33 + (5 + i * 5) * k, 23 * k, 2 * k);
      // the sides sink into shade
      const m = g.createLinearGradient(0, 0, w, 0); m.addColorStop(0, "rgba(10,12,12,.72)"); m.addColorStop(0.24, "rgba(10,12,12,.30)"); m.addColorStop(0.42, "rgba(10,12,12,0)"); m.addColorStop(0.58, "rgba(10,12,12,0)"); m.addColorStop(0.76, "rgba(10,12,12,.30)"); m.addColorStop(1, "rgba(10,12,12,.72)"); g.fillStyle = m; g.fillRect(0, 0, w, h);
    });
    const gn = SURF.grain(); gn.map.dispose(); gn.roughnessMap.dispose(); gn.normalMap.repeat.set(26, 20);
    const liner = new THREE.Mesh(new THREE.CylinderGeometry(BORE_R, BORE_R, LEN, SEG, 1, true), new THREE.MeshStandardMaterial({ map: linerT, normalMap: gn.normalMap, normalScale: new THREE.Vector2(-0.16, 0.16), color: 0xf0f1ee, roughness: 0.50, side: THREE.BackSide, envMapIntensity: 0.10 }));
    liner.rotation.x = Math.PI / 2; liner.position.set(0, BORE_Y, GZ + GD / 2); liner.receiveShadow = true; room.add(liner);
    // two thin strips of light, and the ring at the open end behind your head
    for (const s of [-1, 1]) { const a = s * 0.72; put("glow", box(0.011, 0.004, LEN - 0.04), 0xb9c6cb, Math.sin(a) * (BORE_R - 0.003), BORE_Y + Math.cos(a) * (BORE_R - 0.003), GZ + GD / 2, 0, 0, -a); put("plain", box(0.028, 0.004, LEN - 0.02), 0x6d7472, Math.sin(a) * (BORE_R - 0.0012), BORE_Y + Math.cos(a) * (BORE_R - 0.0012), GZ + GD / 2, 0, 0, -a); }
    put("glow", ring(BORE_R + 0.012, 0.0085, 6.2832, SEG), 0xe9f3f6, 0, BORE_Y, GZ + GD - MD * 0.72); put("glow", ring(BORE_R + 0.012, 0.004, 6.2832, SEG), 0x7f9298, 0, BORE_Y, GZ + MD * 0.72);
    // (Hung low, over the blanket: a lamp near the roof burns a hole in it.)
    boreLight = new THREE.PointLight(BRIGHT ? 0xfff8ee : 0xe6f0f2, LOW ? 0.50 : 0.52, 2.8, 1.5); boreLight.position.set(-0.10, BORE_Y - 0.08, GZ + (LOW ? 1.05 : 0.98)); boreLight._lowKept = true; room.add(boreLight);
    if (!LOW) { const l = new THREE.PointLight(0xeef6f8, 0.55, 4, 1.6); l.position.set(0, BORE_Y + 0.08, GZ + GD + 0.10); room.add(l); }
    for (const x of [-0.07, 0.07]) put("metal", box(0.03, 0.02, LEN), 0x7f8583, x, BORE_Y - BORE_R + 0.02, GZ + GD / 2);   // the rails the table rides on
    // a small status screen above the mouth
    const gC = document.createElement("canvas"); gC.width = 256; gC.height = 96; const gT = new THREE.CanvasTexture(gC); gT.colorSpace = THREE.SRGBColorSpace;
    const gScr = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.1125), new THREE.MeshBasicMaterial({ map: gT, toneMapped: false }));
    gScr.rotation.set(0, Math.PI, Math.PI);   // reads upright from the table
    gScr.position.set(0, BORE_Y + BORE_R + 0.36, GZ - 0.036); room.add(gScr); put("plain", box(0.34, 0.15, 0.008), 0x1b2020, 0, BORE_Y + BORE_R + 0.36, GZ - 0.0315);
    gantryPaint = (line1, line2) => {
      const g = gC.getContext("2d"); g.fillStyle = "#070b0d"; g.fillRect(0, 0, 256, 96);
      g.fillStyle = "#6fa9bd"; g.font = "bold 30px Vazirmatn, sans-serif"; g.textAlign = "center"; g.fillText(line1, 128, 42);
      g.fillStyle = "#94a7ae"; g.font = "24px sans-serif"; g.fillText(line2 || "", 128, 78); gT.needsUpdate = true;
    };
    gantryPaint("● " + window.t("mri.ready", "READY"), "");
    // table pedestal (part of the room; the table top slides over it)
    put("plastic", rbox(0.56, -0.12 - FLOOR, 1.6, 0.05), SHELL, 0, (FLOOR - 0.12) / 2, -0.4); put("plain", box(0.565, 0.10, 1.605), 0x3f4645, 0, FLOOR + 0.05, -0.4); shade(1.1, 2.2, 0, -0.4, FLOOR + 0.006, 0.9);
    bake(room);

    // ---- The patient (fixed to the camera): table, gown, blanket, hand ----
    put("plain", rbox(0.44, 0.05, 2.5, 0.02), 0x2f3638, 0, -0.027, -0.85); put("plastic", box(0.28, 0.05, 2.5), 0xb4b8b4, 0, -0.077, -0.85); put("cloth", box(0.40, 0.006, 2.2), 0xb0b4b1, 0, -0.001, -0.80);
    // How high the body lifts whatever lies on it, from the chin to the toes.
    const prof = [[0.10, 0.10], [-0.06, 0.13], [-0.25, 0.195], [-0.50, 0.215], [-0.80, 0.175], [-1.05, 0.165], [-1.40, 0.125], [-1.58, 0.145], [-1.86, 0.10], [-1.98, 0.17], [-2.05, 0.185], [-2.12, 0.10], [-2.18, 0.02]];
    const hAt = (z) => { for (let k = 0; k < prof.length - 1; k++) { const [z0, h0] = prof[k], [z1, h1] = prof[k + 1]; if (z <= z0 && z >= z1) { const u = (z0 - z) / (z0 - z1); return h0 + (h1 - h0) * u * u * (3 - 2 * u); } } return z > prof[0][0] ? prof[0][1] : 0.02; };
    // Two legs, two feet: the middle sags between them past the hips.
    const lie = (x, z, half) => { const u = Math.min(1, Math.abs(x) / half), leg = smooth(-0.85, -1.25, z), sag = leg * 0.34 * Math.exp(-Math.pow(x / 0.045, 2)); return hAt(z) * Math.sqrt(Math.max(0, 1 - Math.pow(u, 2.6 + leg * 1.4))) * (1 - sag); };
    const sheet = (half, z0, z1, nx, nz, lift, fold) => {
      const g = new THREE.PlaneGeometry(1, 1, nx, nz).rotateX(FLAT), p = g.attributes.position, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 2 * half, z = z0 + (p.getZ(i) + 0.5) * (z1 - z0) * 1, zz = z; p.setXYZ(i, x, 0.006 + lift + lie(x, zz, half) + (fold ? fold(x, zz) : 0), zz); u.setXY(i, x, zz); }
      // (z runs from z0 to z1, downwards: keep the faces up)
      if (z1 < z0) { const ix = g.index; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } }
      g.computeVertexNormals(); return g;
    };
    const nx = LOW ? 16 : 40, nz = LOW ? 60 : 170;
    const wr = (x, z) => { const e = Math.min(1, Math.abs(x) / 0.2); return 0.0045 * Math.sin(z * 23 + x * 31 + Math.sin(x * 19 + z * 7) * 2.1) * (0.35 + e) + 0.006 * Math.sin(z * 9.5 - x * 17 + Math.sin(z * 4.1) * 1.7) * e + 0.0035 * Math.sin((x * 1.3 + z) * 61 + Math.sin(z * 13) * 2) * smooth(0.05, 0.2, Math.abs(x)); };
    put("cloth", sheet(0.21, 0.10, -0.42, LOW ? 12 : 26, LOW ? 12 : 30, -0.004, (x, z) => 0.0035 * Math.sin(x * 60 + Math.sin(z * 22) * 1.6)), 0x7e959b);                     // the gown
    for (let i = 0; i < 2; i++) put("cloth", sheet(0.17 - i * 0.02, 0.012 - i * 0.022, -0.012 - i * 0.022, 12, 2, 0.006), 0x6b8289);
    const blanket = new THREE.Group(); P.add(blanket); chest = blanket;
    { const keep = new Map(bins); bins.clear();
      put("waffle", sheet(0.228, -0.27, -2.18, nx, nz, 0.006, wr), 0xd6d9d4); put("waffle", sheet(0.229, -0.235, -0.36, nx, LOW ? 6 : 14, 0.017, (x, z) => wr(x, z) - 0.010 * Math.pow(Math.abs((z + 0.2975) / 0.0625), 6)), 0xcdd0cb);   // the edge somebody folded back
      put("cloth", sheet(0.232, -0.955, -1.015, nx, 4, 0.016), 0x23292b); put("plain", box(0.05, 0.012, 0.045), 0x15191a, 0.05, hAt(-0.985) + 0.022, -0.985);                          // the strap
      bake(blanket); keep.forEach((v, k) => bins.set(k, v)); }
    // The coil over your face: bars you look out between, foam at your ears.
    const cy = EYE - 0.088, CR = 0.165;
    const cage = group(() => {
      const hoop = (z, t, from, a) => put("plain", ring(CR, t, a, 40).rotateZ(from), 0xa4a8a3, 0, cy, z);
      hoop(-0.120, 0.0085, 0.42, 2.30); hoop(0.135, 0.0085, 0, 6.2832); hoop(0.02, 0.006, -0.35, 1.05); hoop(0.02, 0.006, Math.PI - 0.70, 1.05);
      for (const a of [-0.92, -0.31, 0.31, 0.92]) { put("plain", rbox(0.0145, 0.0095, 0.262, 0.0035, 2), 0xaaaea9, Math.sin(a) * CR, cy + Math.cos(a) * CR, 0.0075, 0, 0, -a); for (const z of [-0.106, 0.120]) put("metal", cyl(0.0032, 0.0032, 0.0012, 8), 0x55595a, Math.sin(a) * (CR - 0.0054), cy + Math.cos(a) * (CR - 0.0054), z, 0, 0, -a); }
      for (const s of [-1, 1]) { put("cloth", rbox(0.05, 0.15, 0.17, 0.02), 0x3b4144, s * 0.132, cy + 0.005, 0.02); put("plain", rbox(0.02, 0.10, 0.26, 0.008), 0xa4a8a3, s * 0.172, cy - 0.07, 0.0075); }
      put("cloth", rbox(0.26, 0.09, 0.22, 0.04), 0x8d9290, 0, 0.085, 0.06);
      // the mirror's clip
      put("plain", box(0.112, 0.064, 0.004), 0x1b1f20, 0, EYE + 0.1055, -0.0345, Math.PI / 4); for (const s of [-1, 1]) put("plain", box(0.006, 0.040, 0.008), 0x1b1f20, s * 0.05, EYE + 0.088, -0.034);
      // under the hand: the call ball's cable, off over the side of the table
      put("plain", pipe([[0.075, hAt(-0.64) + 0.032, -0.655], [0.13, hAt(-0.7) + 0.012, -0.76], [0.215, 0.09, -0.86], [0.25, 0.0, -0.98], [0.255, -0.05, -1.6]], 0.0042, 30), 0x55595a);
    });
    P.add(cage);
    // A mirror clipped to the coil, tilted: straight up is the room behind you.
    const mg = new THREE.PlaneGeometry(0.104, 0.056), mu = mg.attributes.uv; for (let i = 0; i < 4; i++) mu.setX(i, 1 - mu.getX(i));
    let mt;
    if ((LOW || !r) && BRIGHT) mt = painted("behind-day", 128, 68, (g, w, h) => { g.fillStyle = "#eef0ec"; g.fillRect(0, 0, w, h); g.fillStyle = "#cfe3e6"; g.fillRect(0, h * 0.62, w, h); g.fillStyle = "#e2c69c"; g.fillRect(w * 0.60, h * 0.22, w * 0.20, h * 0.8); g.fillStyle = "#fff"; g.beginPath(); g.arc(w * 0.30, h * 0.26, h * 0.10, 0, 6.3); g.fill(); const q = g.createRadialGradient(w / 2, h * 0.5, h * 0.62, w / 2, h * 0.5, h * 0.98); q.addColorStop(0, "rgba(255,255,255,0)"); q.addColorStop(0.10, "rgba(255,255,255,.95)"); q.addColorStop(1, "rgba(214,222,224,1)"); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    else if (LOW || !r) mt = painted("behind", 128, 68, (g, w, h) => { const m = g.createLinearGradient(0, 0, 0, h); m.addColorStop(0, "#5f6665"); m.addColorStop(1, "#3d4342"); g.fillStyle = m; g.fillRect(0, 0, w, h); g.fillStyle = "#4a5251"; g.fillRect(w * 0.60, h * 0.22, w * 0.20, h * 0.8); g.fillStyle = "#2b3030"; g.fillRect(w * 0.24, h * 0.42, w * 0.13, h * 0.6); g.fillStyle = "#a9a99e"; g.beginPath(); g.arc(w * 0.30, h * 0.26, h * 0.10, 0, 6.3); g.fill(); const q = g.createRadialGradient(w / 2, h * 0.5, h * 0.62, w / 2, h * 0.5, h * 0.98); q.addColorStop(0, "rgba(233,243,246,0)"); q.addColorStop(0.10, "rgba(233,243,246,.95)"); q.addColorStop(0.24, "rgba(150,160,160,1)"); q.addColorStop(1, "rgba(40,44,44,1)"); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    else { mirror = { rt: new THREE.WebGLRenderTarget(512, 276, { type: THREE.HalfFloatType, samples: 4 }), cam: new THREE.PerspectiveCamera(31, 512 / 276, 0.05, 12), next: 0, first: true }; mirror.cam.position.set(0, EYE + 0.095, -0.13); mirror.cam.rotation.y = Math.PI; P.add(mirror.cam); mt = mirror.rt.texture; }
    const glass = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ map: mt, color: 0xc9d2d0 })); glass.rotation.x = Math.PI / 4; glass.position.set(0, EYE + 0.1055 - 0.0018, -0.0345 + 0.0018); P.add(glass);
    if (mirror) { mirror.glass = glass; mirror.hide = [glass, cage]; }
    // Your hand round the call ball, resting on your belly.
    const bx = 0.055, bz = -0.62, by = hAt(bz) + 0.028;
    callBall = mesh(new THREE.SphereGeometry(0.030, 18, 14), std(0x8f3a1c, 0.55), bx, by, bz, false); callBall.scale.set(1, 0.9, 1.25); P.add(callBall);
    try {
      const flesh = std(me.skin, 0.62, 0, { envMapIntensity: 0.25 }); bodyShade(flesh, { skin: true });
      const h = buildHand(1, flesh, std(0xb9bdb9, 0.8, 0, { envMapIntensity: 0.1 }), { scale: 1.45, forearm: 0.27, forearmMat: flesh, cuff: true });
      const Y = new THREE.Vector3(0.62, -0.30, 0.72).normalize(), Zv = new THREE.Vector3(0, 1, 0).addScaledVector(Y, -Y.y).normalize(), Xv = new THREE.Vector3().crossVectors(Y, Zv);
      h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xv, Y, Zv)); h.position.set(bx, by, bz).sub(holdAt("ball", 0.030 / 1.45, 1, new THREE.Vector3()).multiplyScalar(1.45).applyQuaternion(h.quaternion));   // the ball in the palm
      h.userData.setCurl(0.2); h.userData.setGrip("ball", { radius: 0.030 }, 1);
      h.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } }); P.add(h); handOn = h;
      // the gown's sleeve, from halfway up the forearm back to the shoulder
      const s = (t, dy) => [h.position.x + Y.x * t, h.position.y + Y.y * t + dy, h.position.z + Y.z * t], tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([s(0.13, 0), s(0.20, -0.002), s(0.275, -0.006), [0.232, 0.085, -0.27], [0.205, 0.125, -0.12], [0.15, 0.13, 0.0]].map((q) => new THREE.Vector3(...q))), LOW ? 14 : 34, 0.050, LOW ? 9 : 16);
      const tp = tube.attributes.position; for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i); tp.setXYZ(i, x + 0.0028 * Math.sin(z * 95 + y * 40), y + 0.003 * Math.sin(z * 70 + x * 90), z); } tube.computeVertexNormals(); put("cloth", tube, 0x7e959b);
      clickables.push({ obj: h, act: "ball", reach: 9 });
    } catch {}
    clickables.push({ obj: callBall, act: "ball", reach: 9 });
    bake(P);
    noCol(P);
    camera.fov = 74; camera.updateProjectionMatrix();
  }

  // ---------------- The coach ----------------
  const E_COACH = [
    { sizeMul: 0.40, tau: 11, hFloor: 0.30 },
    { sizeMul: 0.50, tau: 12, hFloor: 0.32 },
    { sizeMul: 0.62, tau: 14, hFloor: 0.34 },
    { sizeMul: 0.74, tau: 16, hFloor: 0.36 },
    { sizeMul: 0.86, tau: 18, hFloor: 0.38 },
  ][rung];
  // The skill star is the room's own actions: close the door and
  // go and touch the far wall; in the booth, a hand on two of its walls;
  // ride the lift; pull the closet light. (The scanner is lying still.)
  const eSkill = [
    { id: "shutTouch",  icon: "✋", verb: "door", when: () => inside,  need: 2, text: window.t("dc.e.gShutTouch", "Close the door, then touch the far wall") },
    { id: "touchWalls", icon: "✋", verb: "door", when: () => inside,  need: 2, text: window.t("dc.e.gTouchWalls", "Door closed, rest a hand on two of the walls") },
    { id: "ride",  icon: "↕",  verb: "ride", when: () => inside && liftState !== "moving",  need: 2, text: window.t("dc.e.gRide", "Ride two floors with the doors shut") },
    { id: "dark",  icon: "💡", verb: "light", text: window.t("dc.e.gDark", "Pull the light off for 5 seconds") },
    { id: "scan",  icon: "🥁", text: window.t("dc.e.gScan", "Lie still through a whole scan") },
  ][rung];
  // One step further, once the trial is held.
  const eDare = [
    { id: "hush", icon: "💡", verb: "light", when: () => inside && lightOn, text: window.t("dare.e.hush", "Switch the light off and stay 8 seconds") },
    { id: "nose", icon: "👃", text: window.t("dare.e.nose", "Go nose to the wall for 8 seconds") },
    { id: "backRide", icon: "↕", verb: "ride", text: window.t("dare.e.back", "Ride once more with your back to the doors") },
    { id: "feel", icon: "✋", verb: "touch", text: window.t("dare.e.feel", "Light off: find the back wall by hand") },
    { id: "scan2", icon: "🥁", text: window.t("dare.e.scan2", "Stay in for one more scan") },
  ][rung];
  const coach = makeCreatureCoach({
    dare: eDare,
    kit: creatureKit("enclosed"),
    stage: document.getElementById("stage"),
    levelIdx: rung, intensity: rung >= 4 ? "apex" : rung >= 2 ? "alert" : "calm",
    dogName: window.t("coach.e.name", "the space"), title: window.t(`level.enclosed.${rung}.title`, level.title),
    inZoneDist: 1.0, nearD: 0.2, farSpan: 2.6,
    sizeMul: E_COACH.sizeMul, tau: E_COACH.tau, hFloor: E_COACH.hFloor,
    minHold: level.minHold || 12, coarse: IS_COARSE_POINTER,
    // No door to close on the scanner table, so "close it again" is wrong here.
    escapeText: MRI ? () => window.t("dc.e.tEscapeMri", "Sliding out quiets the alarm fast, but it learns nothing. Slide back in when you're ready.") : null,
    holdText: LIFT ? { begin: () => window.t("dc.e.hBeginLift", "Step into the lift and press a floor to begin — at your pace"), back: () => window.t("dc.e.hBackLift", "Paused — the doors are open. Close them, or ride again, to carry on") }
      : MRI ? { begin: () => window.t("dc.e.hBeginMri", "Tap “Slide in” when you're ready — at your pace"), back: () => window.t("dc.e.hBackMri", "Paused — you're out of the scanner. Slide back in when you're ready") }
      : null,
    expect: (() => { const e = window.__pendingExpect; return (e && e.phobia === "enclosed" && e.level === levelIdx) ? e : null; })(),
    goals: [
      eSkill,
      { id: "read", icon: "👁", need: 2, text: window.t("dc.e.gRead", "Name what you feel and hear") },
      { id: "settle", icon: "〰", need: 2, text: window.t("dc.gCheck", "Stay, and rate your fear twice") },
    ],
  });
  const footText = () => (!lightOn && (rung === 0 || rung === 3))
    ? window.t("dc.e.footDark", "lights off, door closed")
    : window.t(`dc.e.foot.${rung}`, ["door closed, lights on", "a glass door, walls within reach", "doors shut between floors", "shelves at your shoulders", "inside the scanner"][rung]);
  coach.setFoot(footText());
  window.__coach = coach;
  let lastDist = 9;
  if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(() => coach.target(), (st) => coach.pulse(st, "event", lastDist));
  window.__holdPolicy = coach.holdPolicy;
  const sig = (id) => {
    if (document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return false;
    // The scanner's reads are of lying in it: none while the table slides
    // (in or out). A question opened mid-slide sat in front of the
    // technician's words — the arrival line, and "sliding you out now".
    if (MRI && mriState !== "in") return false;
    return coach.signal(id, { dist: lastDist });
  };

  // ---------------- State + actions ----------------
  const I = L ? L.in : null;
  let clock = 0, disposed = false, inside = false, shut = false, wasEngaged = false;
  let everClosedInside = false, darkT = 0, dareT = 0, dareScan = false, backT = 0, lampSeated = !MRI, reachT = 0, touchT = 0, sigGap = 4, moved = 0, prevX = null, prevZ = null;
  let latchSaid = false, ventSaid = false, humSaid = false, knockSaid = false, nextEventAt = 9 + Math.random() * 4;
  const bodySaid = {};
  const A = () => window.PhobiaAudio;
  // In here everything is close and gives itself back at once; and as the door
  // comes to, the rest of the building goes away behind it.
  const OUT = ["corridor", "office", "corridor", "bedroom", "scanroom"][rung], IN = ["boxroom", "booth", "lift", "closet", "bore"][rung];
  function hear(isIn, shutK) { const a = A(); if (!a || !a.place || !a.where) return; if (a.where !== (isIn ? IN : OUT)) a.place(isIn ? IN : OUT); a.wall(isIn ? shutK : 0); }
  const doorWorld = () => new THREE.Vector3(L ? L.door.x0 + L.door.w / 2 : 0, 0, 0);
  function setDoor(open, byPlayer) {
    if (MRI) return;
    const was = doorTarget;
    doorTarget = open ? 1 : 0;
    if (was === doorTarget) return;
    const dp = doorWorld();
    try {
      A()?.doorMove?.(LIFT ? "lift" : rung === 1 ? "booth" : "door", open, { x: dp.x, y: 0, z: dp.z });
    } catch {}
    if (byPlayer) reachT = 0.7;
    if (open && byPlayer && coach.engaged) { coach.note("door"); coach.safety("door"); }
  }
  // The hinged door has weight and a body can be in its way: it never shuts
  // through you, and once open it is a thing you can't walk through.
  function doorBlocked(px, pz, closing) {
    const D = L.door, x = px - D.x0, inWay = x > -0.05 && x < D.w + 0.05 && Math.abs(pz) < 0.34;
    if (closing && inWay) return true;
    if (LIFT || pz < 0) return false;
    const dist = Math.hypot(x, pz); if (dist > D.w + 0.24 || dist < 0.12) return false;
    const a = Math.atan2(pz, x), leaf = 1.5 * smooth(0, 1, doorAmt), m = Math.asin(Math.min(1, 0.27 / dist));
    return closing ? a < leaf && leaf - a < m : a > leaf && a - leaf < m;
  }
  // Lift.
  let floor = 1, liftState = "open", liftTarget = 1, moveT = 0, moveDur = 0, idleT = 0, floorsRidden = 0, rideStartInside = false, liftPrevPz = 0, liftWasInside = false;
  function liftGo(n) {
    if (!LIFT) return;
    if (!inside) { coach.teach("liftOut", window.t("dc.e.tLiftOut", "Step inside the lift first — then pick a floor."), 4500, true); return; }
    if (liftState === "moving" || n === floor) return;
    liftTarget = n;
    if (cop) { const b = cop.userData.floorBtns[n]; if (b) b.material.emissiveIntensity = 0.9; }
    try { A()?.object?.("lift_button"); } catch {}
    if (doorAmt > 0.001 || doorTarget > 0) { setDoor(false, false); liftState = "closing"; } else startRide();
  }
  function startRide() {
    liftState = "moving"; moveT = 0; backT = 0; moveDur = 2.4 + 2.6 * Math.abs(liftTarget - floor);
    rideStartInside = inside;
    // Every other ride it stops between floors for a breath, settles on its
    // ropes with a groan, and goes on: old lifts do, and the doors, the air
    // and the light are all still there while it does.
    const n = Math.abs(liftTarget - floor); haltAt = rides++ % 2 ? 0 : (Math.floor(n / 2) + 0.5) / n; haltSaid = 0;
    rideSound(haltAt ? moveDur * (0.04 + 0.76 * haltAt) + 0.25 : moveDur);
    coach.pulse(0.22, "noise", lastDist);
    if (!humSaid) setTimeout(() => { if (!disposed && sig("hum")) humSaid = true; }, 1500);
  }
  let carAt = 1, carV = 0, carPush = 0, rides = 0, haltAt = 0, haltSaid = 0, rideHandle = null, swayT = 9, dip = 0;
  function rideSound(secs) { try { if (rideHandle) rideHandle.stop(); } catch {} try { rideHandle = A()?.machine?.("lift_ride", secs, 0.32) || null; } catch { rideHandle = null; } }
  // Where the car is, 0..1 of the way: the shaft going past the glass, the
  // number over the door and the pull in your stomach all read this one line.
  const rideAt = (k) => { if (!haltAt) return smooth(0.03, 0.97, k); const a = 0.04 + 0.76 * haltAt, b = a + 0.16; return k < b ? haltAt * smooth(0.04, a, k) : haltAt + (1 - haltAt) * smooth(b, 0.97, k); };
  // MRI.
  let mriState = "out", scanOn = false, scanT = 0, scanDur = 0, nextScanAt = 0, scanHandle = null, scansDone = 0, techSaid = false, techAt = -99, squeezeT = 0, squeezed = -1;
  function slide(inward) {
    if (!MRI) return;
    if (inward && mriState === "out") {
      mriState = "sliding"; slideTarget = 1;
      try { A()?.machine?.("mri_table", 1 / 0.2 + 0.3, 0.3); } catch {}
    } else if (!inward && mriState !== "out") {
      squeezeT = 1.2;
      if (coach.engaged) { coach.note("out"); coach.note("door"); coach.safety("out"); }
      stopScan(false);
      mriState = "out"; slideTarget = 0;
      coach.teach("techOut" + Date.now(), window.t("dc.e.tTechOut", "Technician: “I'm here — sliding you out now.”"), 4000, true);
      try { A()?.machine?.("mri_table", slideK / 0.3 + 0.3, 0.3); } catch {}
    }
  }
  function startScan() {
    scanOn = true; dareScan = !!coach.dareOpen; scanT = 0; scanDur = 6 + Math.random() * 4;
    try { scanHandle = A() && A().mriSequence ? A().mriSequence(scanDur) : null; } catch { scanHandle = null; }
    coach.pulse(0.26, "noise", lastDist); coach.note("knock");
    if (!knockSaid) setTimeout(() => { if (!disposed && scanOn && sig("knock")) knockSaid = true; }, 900);
  }
  function stopScan(completed) {
    if (!scanOn) return;
    scanOn = false;
    try { if (scanHandle && !completed) scanHandle.stop(); } catch {}
    scanHandle = null;
    if (completed) {
      scansDone++; if (coach.engaged) coach.goalDone("scan");
      if (dareScan) coach.dareDone?.();
      try { window.PhobiaExperiments && window.PhobiaExperiments.signal("mri.scan"); } catch {}
    }
    nextScanAt = clock + 5 + Math.random() * 4;
  }
  function toggleLight() {
    if (MRI || LIFT) return;
    lightOn = !lightOn;
    coach.setFoot(footText());
    try { A()?.object?.(rung === 3 ? "cord_switch" : "switch"); } catch {}
    if (rung === 3 && cordBead) cordBead.userData.pull = 1;
  }
  function act(a) {
    // The lift's leaves go through the panel's own open/close rules: a raw
    // toggle opened them between floors mid-ride, and a close by hand left
    // liftState "open", so the safety edge never reopened them on you.
    if (a === "door" && LIFT) act(doorTarget < 0.5 ? "open" : "close");
    else if (a === "door") setDoor(doorTarget < 0.5, true);
    else if (a === "open") { if (LIFT) liftOpen(); else setDoor(true, true); }
    else if (a === "close") { if (LIFT) { if (liftState === "open") { setDoor(false, true); liftState = "closing-idle"; } } else setDoor(false, true); }
    else if (a === "light") toggleLight();
    else if (a === "ride") liftGo(floor <= 2 ? floor + 2 : floor - 2);
    else if (/^floor\d$/.test(a)) liftGo(+a.slice(5));
    else if (a === "slide") slide(mriState === "out");
    else if (a === "ball") slide(false);
    else if (a === "touch") touchWallNow();
  }
  // A hand flat on a wall: the one you're facing within reach (else the
  // nearest). Counted on the first two rungs with the door shut — the walls
  // of a small space, touched by choice, are the space's real size.
  const FACE = [0.055, 0.082, 0.062, 0.055, 0][rung];
  const SIDE = rung === 3 ? 0.192 : FACE;                      // in the closet the shelves' edge, not the wall behind them
  let touchWall = null;
  const touched = new Set();
  function touchWallNow() {
    touchT = 3;
    const c = controlsRef; if (!c || !I || !inside) { touchWall = null; return; }
    const px = c.position.x, pz = c.position.z, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const cands = [["left", I.x0 + SIDE, pz, 1, 0], ["right", I.x1 - SIDE, pz, -1, 0], ["back", px, I.z0 + FACE, 0, 1]];
    let best = null, score = -9;
    for (const w of cands) {
      const dx = w[1] - px, dz = w[2] - pz, dd = Math.hypot(dx, dz);
      if (dd > 0.9) continue;
      const sc = (dx * fx + dz * fz) / (dd || 1) - dd * 0.5;
      if (sc > score) { score = sc; best = w; }
    }
    touchWall = best;
    if (!best) return;
    if (!shut) return;
    if (rung === 3 && best[0] === "back" && !lightOn) coach.dareDone?.();
    if (rung === 0 && best[0] === "back") coach.goalCount("shutTouch", 2);
    if (rung === 1) { touched.add(best[0]); coach.goalCount("touchWalls", touched.size); }
    coach.note("touch");
  }
  function liftOpen() {
    if (liftState === "moving") { coach.teach("liftMoving" + Math.floor(clock / 6), window.t("dc.e.tLiftMoving", "Lift doors open at a floor — you'll be there in a few seconds."), 4000, true); return; }
    if (doorTarget < 0.5) {
      setDoor(true, true); liftState = "opening";
      if (cop) for (const n in cop.userData.floorBtns) cop.userData.floorBtns[n].material.emissiveIntensity = 0;
    }
  }

  // ---------------- Input: clicks, keys, command bar ----------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const canvasEl = r ? r.domElement : document.querySelector("#stage canvas");
  let downX = 0, downY = 0, downT = 0, downId = -1, controlsRef = null;
  const onDown = (e) => { downX = e.clientX; downY = e.clientY; downT = performance.now(); downId = e.pointerId; };
  const onUp = (e) => {
    if (e.pointerId !== downId || Math.hypot(e.clientX - downX, e.clientY - downY) > 6 || performance.now() - downT > 400) return;
    const rect = canvasEl.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(clickables.map((c) => c.obj), true);
    if (!hits.length) return;
    let o = hits[0].object, c = null;
    while (o && !(c = clickables.find((k) => k.obj === o))) o = o.parent;
    if (!c) return;
    const pp = controlsRef ? controlsRef.position : null;
    const wp = hits[0].point;
    if (pp && Math.hypot(wp.x - pp.x, wp.z - pp.z) > c.reach) return;
    if (c.act === "light" && !inside && doorAmt < 0.5) return;   // not through a shut door or its wall
    act(c.act);
  };
  if (canvasEl) { canvasEl.addEventListener("pointerdown", onDown); canvasEl.addEventListener("pointerup", onUp); }
  const onKey = (e) => {
    if (e.code !== "KeyE" || e.repeat || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    if (MRI) act(mriState === "out" ? "slide" : "ball");
    // Lift: outside, E calls it (opens the doors); inside, E rides two floors.
    // Opening the doors from inside is its own button, never a side effect.
    else if (LIFT) { if (!inside) act("open"); else if (liftState !== "moving") act("ride"); }
    else act("door");
  };
  window.addEventListener("keydown", onKey);
  function wireCmds() {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="enclosed"]');
    if (!bar || bar.dataset.wired === "1") return;
    bar.dataset.wired = "1";
    bar.querySelectorAll("[data-cmd]").forEach((b) => { b.onclick = (e) => { e.stopPropagation(); act(b.dataset.cmd); }; });
  }
  const timers = [setTimeout(wireCmds, 0), setTimeout(wireCmds, 400)];
  const syncCmdLabels = () => {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="enclosed"]');
    if (!bar) return;
    const db = bar.querySelector('[data-cmd="door"] .cmd-label');
    if (db) { const want = doorTarget > 0.5 ? window.t("cmd.e.close", "Close the door") : window.t("cmd.e.open", "Open the door"); if (db.textContent !== want) db.textContent = want; }
    const sb = bar.querySelector('[data-cmd="slide"] .cmd-label');
    if (sb) { const want = mriState === "out" ? window.t("cmd.e.slideIn", "Slide in") : window.t("cmd.e.slideOut", "Squeeze the ball"); if (sb.textContent !== want) sb.textContent = want; }
  };

  // ---------------- What the place does by itself ----------------
  const _look = new THREE.Vector3();
  function dress(controls, d, px, pz) {
    if (LIFT) {
      // One slow dip of the lamp, and a sway that dies away, when it stops short.
      swayT += d;
      dip = swayT < 1.9 ? (BRIGHT ? 0.12 : 0.62) * smooth(0.10, 0.45, swayT) * (1 - smooth(0.9, 1.9, swayT)) : 0;
      if (inside && !calm && swayT < 4) camera.rotation.z += 0.0085 * Math.exp(-swayT * 1.1) * Math.sin(swayT * 5.2);
      if (shaft) { shaft.visible = inside && doorAmt < 0.05; if (shaft.visible) shaft.material.map.offset.y = ((carAt - 1) % 1 + 1) % 1; }
    }
    for (const g of ghosts) {
      // Half your size, straight across from you; clearer the closer you are.
      const along = g.ax === "x" ? pz : px, off = Math.abs((g.ax === "x" ? px : pz) - g.pos), at = Math.max(g.lo, Math.min(g.hi, along)), on = inside && (!g.when || g.when());
      const o = on ? g.base * (1 - smooth(0.35, 1.15, off)) * (1 - smooth(0.05, 0.35, Math.abs(along - at))) * (lightOn ? 1 - dip : 0.12) : 0;
      g.m.visible = o > 0.02; g.m.material.opacity = o;
      if (g.ax === "x") g.m.position.z = at; else g.m.position.x = at;
    }
    if (fog) {
      // Breath on cold glass: builds while the door is shut and you stand
      // close to it, clears when you step back or let the air in.
      camera.getWorldDirection(_look); const near = inside && doorAmt < 0.05 && _look.z > 0.35 ? 1 - smooth(0.38, 0.72, -camera.position.z) : 0;
      const puff = 0.75 + 0.25 * Math.sin(clock * 1.55);
      fogK += ((near > 0 ? near : 0) - fogK) * Math.min(1, d * (near > fogK ? 0.16 : 0.10)); if (doorAmt > 0.05) fogK *= Math.max(0, 1 - d * 1.5);
      if (near > 0.1) { fog.position.x += (Math.max(-0.12, Math.min(0.12, camera.position.x + _look.x / Math.max(0.35, _look.z) * -camera.position.z)) - fog.position.x) * Math.min(1, d * 0.5); fog.position.y += (camera.position.y - 0.08 - fog.position.y) * Math.min(1, d * 0.5); }
      fog.material.opacity = fogK * (0.62 + 0.16 * puff); fog.visible = fogK > 0.01;
    }
    if (ribbon) {
      const p = ribbon.geometry.attributes.position, q = ribbon.userData.rest;
      for (let i = 0; i < p.count; i++) { const k = -q[i * 3 + 1] / 0.26; p.setZ(i, k * k * 0.055 + Math.sin(clock * 6.1 - k * 5) * 0.016 * k + Math.sin(clock * 2.3) * 0.012 * k * k); p.setX(i, q[i * 3] + Math.sin(clock * 4.4 - k * 4) * 0.010 * k); }
      p.needsUpdate = true;
    }
    if (motes) {
      const p = motes.geometry.attributes.position, c = motes.geometry.attributes.color, gap = doorAmt < 0.06;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) + d * 0.010 * Math.sin(i * 2.1 + clock * 0.21); if (y > 0.98) y = -0.96; else if (y < -0.98) y = -0.96;
        const x = p.getX(i) + d * 0.012 * Math.sin(clock * 0.33 + i), z = p.getZ(i) + d * 0.010 * Math.cos(clock * 0.27 + i * 1.7);
        p.setXYZ(i, Math.max(-0.3, Math.min(0.3, x)), y, Math.max(-0.92, Math.min(-0.05, z)));
        const beam = gap ? Math.exp(-(y + 1) * 9 * (1 + 0.5 * -z)) * Math.exp(z * 1.4) : 0, l = (lightOn ? 0.13 : 0) + beam * (lightOn ? 0.3 : 0.85);
        c.setXYZ(i, l, l * 0.82, l * 0.58);
      }
      p.needsUpdate = c.needsUpdate = true; motes.visible = inside || doorAmt > 0.3;
    }
    if (MRI) {
      // You breathe, so the blanket does.
      if (chest) chest.scale.y = 1 + 0.014 * Math.sin(clock * 1.5);
      if (squeezeT > 0) squeezeT -= d;
      const sq = squeezeT > 0 ? 1 - Math.abs(squeezeT - 0.6) / 0.6 : 0;
      if (sq !== squeezed) { squeezed = sq; if (handOn) { handOn.userData.setCurl(0.2 + 0.8 * sq); handOn.userData.setGrip("ball", { radius: 0.030 - 0.007 * sq }, 1); } if (callBall) callBall.scale.set(1 + 0.06 * sq, 0.9 - 0.28 * sq, 1.25 + 0.08 * sq); }
      if (mirror && r && (mirror.first || (clock > mirror.next && controls.pitch > -0.42))) {
        // A real reflection, but only a few times a second and only when it
        // is in view: it is ten centimetres wide.
        mirror.first = false; mirror.next = clock + 0.12;
        const rt = r.getRenderTarget(), sm = r.shadowMap.autoUpdate, hid = mirror.hide.map((o) => o.visible);
        mirror.hide.forEach((o) => { o.visible = false; }); r.shadowMap.autoUpdate = false;
        const vrWas = r.xr.enabled; r.xr.enabled = false;   // (in a headset it would be drawn from your own eyes)
        r.setRenderTarget(mirror.rt); r.clear(); r.render(scene, mirror.cam); r.xr.enabled = vrWas;
        r.setRenderTarget(rt); r.shadowMap.autoUpdate = sm; mirror.hide.forEach((o, i) => { o.visible = hid[i]; });
      }
    }
  }
  let fogK = 0, adaptK = 0;

  // Paint the lift displays.
  if (digitPaint) digitPaint(1, 0);
  if (lobbyPaint) lobbyPaint(1);

  const _wp = new THREE.Vector3(), _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  return {
    controls: MRI ? {
      mode: "walkable", initialPos: [0, 0, 0], initialYaw: 0, initialPitch: -0.72,
      bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }, speed: 0, lookSpeed: 0.003,
      pitchMin: -1.4, pitchMax: 1.0, yawMin: -1.1, yawMax: 1.1,
      cameraModeLocked: "fp",
      neck: false,        // the eye is framed here to the centimetre: a walker's neck put it through the coil
    } : {
      mode: "walkable",
      initialPos: [L.spawn.x, 0, L.spawn.z], initialYaw: 0, initialPitch: -0.05,
      bounds: { minX: Math.min(I.x0, L.out.x0) + 0.3, maxX: Math.max(I.x1, L.out.x1) - 0.3, minZ: Math.min(I.z0, L.out.z0 != null ? L.out.z0 : 0) + 0.3, maxZ: L.out.z1 - 0.3 },
      runSpeed: 1.75,
      speed: 1.1, lookSpeed: 0.0035,
      cameraModeLocked: "fp",
    },
    still: MRI,
    body: MRI ? false : undefined,
    hands: MRI ? undefined : { skinColor: 0xd4a07a, sleeveColor: 0x3d3d45 },
    ...(BRIGHT ? { bloom: { strength: 0.08, threshold: 0.98 }, corners: 0.10, travelerTone: 1, travelerEnv: 0.6, conditions: { hour: "morning", weather: "clear" } } : { bloom: { strength: 0.22, threshold: 0.95 } }),
    // Matte rooms get no reflection map: it lit a switched-off closet like day.
    environment: rung === 0 || rung === 3 ? false : envRT ? envRT.texture : undefined,
    surface: ["soft", "soft", "hard", "wood", "hard"][rung],
    groundY: -1,
    lantern: LANTERN,
    onStaticColliders(boxes) { if (!MRI) boxes.push(doorBox, leafBox); },
    interact(controls, hands) {
      if (!controls || MRI) return null;
      controlsRef = controls;
      const px = controls.position.x, pz = controls.position.z;
      const dp = doorWorld();
      const dDoor = Math.hypot(px - dp.x, pz - dp.z);
      // The hands carry a small light of their own; in the dark they must not glow.
      if (hands && hands.fillLight) { const fl = hands.fillLight, b = fl.userData.base != null ? fl.userData.base : (fl.userData.base = fl.intensity), dark = !lightOn && inside && rung !== 1; fl.intensity += ((dark ? b * (0.04 + 0.16 * adaptK) : b) - fl.intensity) * 0.2; }
      // Hands: onto the handle as you work the door; flat on a wall when you touch it.
      if (hands && hands.setReachTarget) {
        if (reachT > 0 && doorPivot) {
          _wp.set(px, controls.position.y, pz);
          const side = doorPivot.worldToLocal(_wp).z < 0 ? -1 : 1;
          doorPivot.localToWorld(_wp.set(L.door.w - (rung === 1 ? 0.087 : 0.137), rung === 1 ? 1.0 : 1.03, side * (rung === 1 ? 0.050 : 0.066)));
          // the glass door has an upright bar, the others a lever
          (rung === 1 ? _n.set(0, 1, 0) : _n.set(1, 0, 0)).transformDirection(doorPivot.matrixWorld);
          hands.setReachTarget(_wp, { grip: "wrap", radius: rung === 1 ? 0.011 : 0.009, axis: _n, maxReach: 0.8 });
        } else if (touchT > 0 && inside && touchWall) {
          // The wall chosen at the touch, tracked as you shift, a little to the
          // hand's own side of you; fingers up the wall, as a hand lies on one.
          const w = touchWall, back = w[0] === "back", rx = Math.cos(controls.yaw), rz = -Math.sin(controls.yaw);
          const toward = back ? -rz : (w[0] === "right" ? rx : -rx), side = toward < -0.6 ? -1 : 1;
          const wx = back ? Math.max(I.x0 + 0.16, Math.min(I.x1 - 0.16, px + side * rx * 0.13)) : w[1], wz = back ? w[2] : Math.max(I.z0 + 0.16, pz + side * rz * 0.13 - Math.cos(controls.yaw) * (controls.cameraMode === "tp" ? 0.18 : 0.60));   // (and ahead of you, where you can see it)
          if (Math.hypot(px - wx, pz - wz) < 0.95) { _wp.set(wx, 0.44, wz); _n.set(w[3], 0, w[4]); hands.setReachTarget(_wp, { hand: side < 0 ? "left" : "right", grip: "flat", normal: _n, fingers: _up, maxReach: 0.85 }); }
          else hands.clearReachTarget();
        } else hands.clearReachTarget();
      }
      if (LIFT && inside && doorTarget > 0.5) return { gesture: "rest", hint: IS_COARSE_POINTER
        ? window.tf("hint.e.floorT", "tap {btn} below — or a floor on the panel", { btn: window.t("cmd.e.ride", "Ride two floors") })
        : window.t("hint.e.floor", "press a floor on the panel · E rides two floors") };
      if (dDoor < 1.4 && !LIFT) return { gesture: "rest", hint: IS_COARSE_POINTER
        ? (doorTarget > 0.5 ? window.t("hint.e.closeT", "tap the door to close it") : window.t("hint.e.openT", "tap the door to open it · you can leave any time"))
        : (doorTarget > 0.5 ? window.t("hint.e.close", "click the door to close it · E") : window.t("hint.e.open", "click the door to open it · E · you can leave any time")) };
      return { gesture: "rest" };
    },
    update(t, controls, dt) {
      const d = Math.min(0.1, dt || 0.016);
      clock += d;
      if (reachT > 0) reachT -= d;
      if (touchT > 0) touchT -= d;
      syncCmdLabels();
      // ---- Door ----
      if (!MRI) {
        // A hinged door eases off its stop, swings, and is held by its closer
        // for the last hand's breadth before the latch goes home.
        const closing = doorTarget < doorAmt, c = controls && controls.position, stuck = !LIFT && c && doorTarget !== doorAmt && doorBlocked(c.x, c.z, closing);
        const sp = LIFT ? 0.7 : 1.3;
        if (!stuck) doorAmt += Math.sign(doorTarget - doorAmt) * Math.min(Math.abs(doorTarget - doorAmt), d * sp);
        // In its way you take the half step a person takes: in as you pull it
        // shut from the threshold, back as it swings toward you.
        else c.z += (c.z < 0.06 ? -1 : 1) * d * 0.55;
        const e2 = doorAmt * doorAmt * (3 - 2 * doorAmt);
        if (LIFT) for (const leaf of doorLeaves) leaf.position.x = leaf.userData.side * (L.door.w / 4 + e2 * L.door.w / 2);
        else if (doorPivot) doorPivot.rotation.y = L.door.swing * 1.5 * e2;
        // (Solid once it is shut far enough to stop you, but never dropped on
        // top of someone who is already standing in it.)
        const clear = !controls || Math.abs(controls.position.z) > 0.33 || doorBox.minX < 1e5;
        const blocking = doorAmt < 0.55 && clear;
        if (blocking) { doorBox.minX = L.door.x0; doorBox.maxX = L.door.x0 + L.door.w; doorBox.minZ = -0.04; doorBox.maxZ = 0.04; }
        else { doorBox.minX = doorBox.maxX = 1e6; doorBox.minZ = doorBox.maxZ = 1e6; }
        if (doorPivot) { const o = doorAmt > 0.6; leafBox.minX = o ? L.door.x0 - 0.14 : 1e6; leafBox.maxX = o ? L.door.x0 - 0.10 : 1e6; leafBox.minZ = o ? 0.12 : 1e6; leafBox.maxZ = o ? L.door.w - 0.02 : 1e6; }
      }
      // ---- Lights ----
      if (gapStrip) { gapStrip.visible = doorAmt < 0.04; gapStrip.material.opacity = lightOn ? 0.45 : 1; }
      if (spill) { const want = inside && doorAmt < 0.06 ? (lightOn ? 0.25 : 1) : 0; spill.material.opacity += (want - spill.material.opacity) * Math.min(1, d * 6); spill.visible = spill.material.opacity > 0.01; if (gapL) gapL.intensity = spill.material.opacity * (0.075 + 0.45 * adaptK); }
      // Lights off: the fill goes too, then a little of it comes back as your
      // eyes get used to it (the booth keeps the office's light through its glass).
      if (hemiL) { const hb = hemiL.userData.base != null ? hemiL.userData.base : (hemiL.userData.base = hemiL.intensity); const dark = !lightOn && inside && !MRI; adaptK = dark ? Math.min(1, adaptK + d / 9) : 0; hemiL.intensity += ((dark ? hb * (BRIGHT && rung !== 1 ? 0.42 : 1) * (rung === 1 ? 0.7 : 0.12 + (rung === 3 ? 1.7 : 0.72) * adaptK) : hb) - hemiL.intensity) * Math.min(1, d * 10); }
      if (outL && rung !== 1) { const base = outL.userData.base || (outL.userData.base = outL.intensity); outL.intensity = base * (inside ? Math.min(1, doorAmt * 1.4) : 1); }
      for (const l of inLights) { const base = l.userData.base != null ? l.userData.base : (l.userData.base = l.intensity); l.intensity += ((lightOn ? base * (1 - dip) : 0) - l.intensity) * Math.min(1, d * 14); }
      for (const g of inGlow) { const base = g.userData.base != null ? g.userData.base : (g.userData.base = g.material.emissiveIntensity); g.material.emissiveIntensity = lightOn ? base * (1 - dip * 0.8) : 0.02; }
      if (cordBead && cordBead.userData.pull > 0) { cordBead.userData.pull = Math.max(0, cordBead.userData.pull - d * 3); cordBead.position.y = L.top - 0.69 - Math.sin(cordBead.userData.pull * Math.PI) * 0.05; }
      if (wallClock) wallClock.userData.sec.rotation.z = -((Date.now() / 1000) % 60) / 60 * Math.PI * 2;
      // The scanner room is a turned frame that slides past you: the engine's
      // lantern has to live in it, not in the world.
      if (!lampSeated) { const o = scene.getObjectByName("trial-lantern"); if (o) { room.add(o); lampSeated = true; } }
      if (!controls) return;
      controlsRef = controls;
      const px = controls.position.x, pz = controls.position.z;
      if (prevX != null) moved += Math.hypot(px - prevX, pz - prevZ);
      prevX = px; prevZ = pz;

      // ---- Where you are, and how shut in ----
      if (MRI) {
        slideK += Math.sign(slideTarget - slideK) * Math.min(Math.abs(slideTarget - slideK), d * (slideTarget > slideK ? 0.2 : 0.3));
        const e3 = slideK * slideK * (3 - 2 * slideK);
        room.position.z = -SLIDE * e3;
        if (mriState === "sliding" && slideK >= 0.999) {
          mriState = "in"; nextScanAt = clock + 5;
          // The technician speaks as you arrive — urgent, so it isn't queued
          // behind Mira's lessons (it reached the screen ~40 s late, after
          // the scans it was warning about). Body reads hold off while it's
          // up (see the body signals below).
          if (!techSaid) { techSaid = true; techAt = clock; coach.teach("tech1", window.t("dc.e.tTech", "Technician, in your headphones: “All good. The scans are loud. Squeeze the ball any time.”"), 7000, true); }
        }
        inside = slideK > 0.72; shut = inside;
        hear(inside, slideK);
        lastDist = 0.2 + (1 - e3) * 2.8;
        if (window.TrialHud) window.TrialHud.want("spot", mriState === "out" ? "slide" : null);
        // scans
        // After the hold, scans go on only for the star that wants one, or for the dare (which doesn't keep you waiting).
        if (coach.dareOpen && !dareT) { dareT = 1; nextScanAt = Math.min(nextScanAt, clock + 3); }
        if (mriState === "in" && !scanOn && clock > nextScanAt && (!window.__rungHoldComplete || coach.goalOpen("scan") || coach.dareOpen)) startScan();
        if (scanOn) {
          scanT += d;
          const left = Math.max(0, Math.ceil(scanDur - scanT));
          if (gantryPaint) gantryPaint("● " + window.t("mri.scanning", "SCANNING"), "0:" + String(left).padStart(2, "0"));
          P.position.x = calm ? 0 : Math.sin(clock * 71) * 0.0005;
          if (scanT >= scanDur) { stopScan(true); if (gantryPaint) gantryPaint("● " + window.t("mri.ready", "READY"), ""); }
        } else P.position.x = 0;
        // the bore's own sounds and air, between scans
        if (mriState === "in" && !scanOn && clock > nextEventAt && clock < nextScanAt - 2) {
          nextEventAt = clock + 10 + Math.random() * 6;
          if (!ventSaid && clock > 12) { if (sig("vent")) ventSaid = true; }
          else { coach.pulse(0.1, "noise", lastDist); if (!humSaid) setTimeout(() => { if (!disposed && sig("hum")) humSaid = true; }, 1200); }
        }
      } else {
        inside = px > I.x0 && px < I.x1 && pz > I.z0 && pz < -0.12;
        shut = doorAmt < 0.06;
        hear(inside, 1 - Math.min(1, doorAmt / 0.8));
        const deep = Math.hypot(px - L.deep.x, pz - L.deep.z);
        const dp = doorWorld();
        lastDist = inside ? (shut ? 0.2 + 0.25 * deep : 1.15 + 0.6 * doorAmt) : 1.6 + 0.6 * Math.hypot(px - dp.x, pz - dp.z);
        // the latch: closing yourself in
        if (inside && shut && doorTarget === 0 && !everClosedInside) {
          everClosedInside = true;
          if (!LIFT) {
            coach.pulse(0.18, "latch", lastDist);
            // Step one of the first two rungs' stars: the door is shut by you.
            if (rung === 0) coach.goalCount("shutTouch", 1);
            if (!latchSaid) setTimeout(() => { if (!disposed && sig("latch")) latchSaid = true; }, 700);
          }
        }
        // ---- Lift ----
        if (LIFT) {
          // Safety edge, as real lifts have: doors that are closing reopen
          // for anyone in the doorway or heading out. Shutting on a player
          // who is leaving (and shoving them back in) taught "trapped" —
          // the one belief this realm exists to undo.
          const headingOut = pz - liftPrevPz > 0.002;
          const atDoor = Math.abs(px) < 0.6 && pz > -0.55;
          liftPrevPz = pz;
          // Walking out of the car is the way out, however the doors came
          // open (they open by themselves when a ride ends): the alarm's drop
          // out in the lobby is relief, and used to be praised as "you stayed".
          if (liftWasInside && !inside && (floorsRidden > 0 || coach.engaged)) { coach.note("out"); coach.safety("out"); }
          liftWasInside = inside;
          if ((liftState === "closing" || liftState === "closing-idle") && doorAmt > 0.02 && atDoor && (headingOut || Math.abs(pz) < 0.4)) {
            setDoor(true, false); liftState = "opening"; idleT = 0;
          }
          if (liftState === "closing" && doorAmt <= 0.001) startRide();
          else if (liftState === "closing-idle" && doorAmt <= 0.001) liftState = "closed";
          else if (liftState === "opening" && doorAmt >= 0.999) { liftState = "open"; idleT = 0; }
          else if (liftState === "moving") {
            moveT += d; if (inside && Math.cos(controls.yaw) > 0.5) backT += d;
            const k = Math.min(1, moveT / moveDur), dir = Math.sign(liftTarget - floor), was = carAt;
            carAt = floor + (liftTarget - floor) * rideAt(k);
            const shown = Math.round(carAt);
            if (haltAt) {
              const a = 0.04 + 0.76 * haltAt;
              if (haltSaid < 1 && k > a - 0.03) { haltSaid = 1; swayT = 0; try { A()?.object?.("cabin_creak", { x: 0, y: 1.2, z: -0.65 }); } catch {} coach.pulse(0.14, "noise", lastDist); }
              if (haltSaid < 2 && k > a + 0.13) { haltSaid = 2; rideSound(moveDur * (1 - k)); }
            }
            if (digitPaint && shown !== digitPaint._last) { digitPaint._last = shown; digitPaint(shown, dir); }
            // The rails under you, only while it is really moving, and the
            // knees giving a little as it starts and stops.
            const v = d > 0 ? Math.abs(carAt - was) / d : 0;
            carPush += (Math.max(-1, Math.min(1, (v - carV) / Math.max(d, 0.001) * dir * 0.5)) - carPush) * Math.min(1, d * 5); carV = v;
            if (inside && !calm) camera.position.y += Math.sin(clock * 41) * 0.0007 * Math.min(1, v * 2.5) + Math.sin(clock * 9.3) * 0.0011 * Math.min(1, v * 2.5) - carPush * 0.012;
            if (k >= 1) {
              const rode = Math.abs(liftTarget - floor);
              floor = liftTarget; liftState = "opening"; carAt = floor; carV = carPush = 0;
              if (digitPaint) { digitPaint._last = floor; digitPaint(floor, 0); }
              if (lobbyPaint) lobbyPaint(floor);
              if (cop) for (const n in cop.userData.floorBtns) cop.userData.floorBtns[n].material.emissiveIntensity = 0;
              try { A() && A().liftChime && A().liftChime(); } catch {}
              coach.pulse(0.1, "noise", lastDist);
              if (inside && rideStartInside) {
                floorsRidden += rode; coach.goalCount("ride", floorsRidden);
                if (backT > moveDur * 0.75) coach.dareDone?.();
                try { window.PhobiaExperiments && window.PhobiaExperiments.signal("lift.arrive"); } catch {}
              }
              setDoor(true, false);
            }
          } else if (liftState === "open") {
            idleT += d;
            const inDoorway = Math.abs(pz) < 0.4 && Math.abs(px) < 0.6;
            // After a ride, an idle lift closes its doors again with you inside —
            // as lifts do. Before the first ride it waits for you to pick a floor.
            if (inDoorway || (headingOut && pz > -0.9)) idleT = 0;
            if (floorsRidden > 0 && idleT > 7 && inside && !inDoorway) { setDoor(false, false); liftState = "closing-idle"; }
          }
        }
        // rung goals
        // (Rungs 1–2's stars land in touchWallNow; the lit button follows
        // the step you're on — the door until it's shut, then a wall.)
        // What the place you're standing in offers: the way in, or on.
        if (window.TrialHud) window.TrialHud.want("spot", LIFT
          ? (inside ? (liftState === "open" ? "ride" : null) : (doorTarget < 0.5 && liftState !== "moving" && Math.hypot(px - L.door.x0 - L.door.w / 2, pz) < 2 ? "open" : null))
          : (inside && doorTarget > 0.5 ? "door" : null));
        if (rung <= 1) coach.setVerb(rung === 0 ? "shutTouch" : "touchWalls", inside && shut ? "touch" : "door");
        if (rung === 3 && inside && shut && !lightOn) { darkT += d; if (darkT > 5) coach.goalDone("dark"); } else if (rung === 3) darkT = 0;
        if (rung === 3) coach.setVerb("feel", lightOn ? "light" : "touch");   // the light first, then the wall
        if (rung <= 1 && coach.dareOpen) {
          const fx = -Math.sin(controls.yaw), fz = -Math.cos(controls.yaw);
          const nose = (px - I.x0 - 0.05 < 0.40 && fx < -0.8) || (I.x1 - 0.05 - px < 0.40 && fx > 0.8) || (pz - I.z0 - 0.05 < 0.55 && fz < -0.8);
          dareT = inside && shut && (rung === 0 ? !lightOn : nose) ? dareT + d : 0;
          if (dareT > 8) coach.dareDone?.();
        }
        // the room's own sounds and air, one at a time, while you're in it
        // (Quiet once the trial is held — unless its read star is still open.)
        if (inside && shut && clock > nextEventAt && (!window.__rungHoldComplete || coach.goalOpen("read")) && (!LIFT || liftState !== "moving")) {
          nextEventAt = clock + 11 + Math.random() * 7;
          const kind = (rung === 0 || rung === 1 || LIFT) && !ventSaid && Math.random() < 0.6 ? "vent" : "hum";
          if (kind === "vent") { try { A()?.object?.("vent_swell", { x: 0, y: 1.2, z: -0.8 }); } catch {} coach.pulse(0.08, "noise", lastDist); if (sig("vent")) ventSaid = true; }
          else { try { if (rung === 3) A()?.object?.("pipes", { x: 0.6, y: 0.4, z: -0.8 }); else if (LIFT) A()?.object?.("cabin_creak"); else A()?.machine?.("light_hum", 5, 0.16); } catch {} coach.pulse(0.12, "noise", lastDist); if (!humSaid) setTimeout(() => { if (!disposed && sig("hum")) humSaid = true; }, 1800); }
        }
      }
      dress(controls, d, px, pz);
      // ---- The coach ----
      coach.update(d, {
        dist: lastDist, gaze: 1, dogToward: 0,
        px: null, pz: null, dogX: null, dogZ: null,
        onScreen: true, dogGazing: false, trust: null,
      });
      const eng = coach.engaged;
      if (eng && !wasEngaged) sigGap = Math.max(sigGap, 4);
      wasEngaged = eng;
      // Body signals, by how intense the scene is — one at a time.
      if (eng) {
        sigGap -= d;
        const a = coach.alarm;
        // (In the scanner: not while the technician's first words are up.)
        if (sigGap <= 0 && !coach.readOpen && !(MRI && clock - techAt < 7.5)) {
          const order = [["breath", 22], ["exit", 34], ["closer", 30], ["heat", 26]];
          for (const [id, thr] of order) {
            if (bodySaid[id] || a < thr) continue;
            if (sig(id)) { bodySaid[id] = true; sigGap = 9; }
            break;
          }
        }
      }
    },
    dispose() {
      disposed = true;
      timers.forEach((id) => clearTimeout(id));
      try { stopScan(false); } catch {}
      try { if (rideHandle) rideHandle.stop(); } catch {}
      try { if (envRT) { envRT.dispose(); envRT.src.dispose(); } if (mirror) mirror.rt.dispose(); } catch {}
      try { window.removeEventListener("keydown", onKey); } catch {}
      try { if (canvasEl) { canvasEl.removeEventListener("pointerdown", onDown); canvasEl.removeEventListener("pointerup", onUp); } } catch {}
      try {
        const ev = coach.evidence();
        ev.notes.moved = +moved.toFixed(1);
        if (MRI) { ev.notes.mri = 1; ev.notes.scans = scansDone; }
        if (LIFT) { ev.notes.lift = 1; ev.notes.floors = floorsRidden; }
        window.__lastTrialEvidence = Object.assign(ev, { phobia: "enclosed", level: levelIdx, ts: Date.now() });
      } catch {}
      try { coach.dispose(); } catch {}
      try { if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(null); } catch {}
      try { if (window.__holdPolicy === coach.holdPolicy) window.__holdPolicy = null; } catch {}
      try { if (window.__coach === coach) window.__coach = null; } catch {}
      try { const bar = document.querySelector('.scene-cmd-bar[data-scene="enclosed"]'); if (bar) bar.dataset.wired = ""; } catch {}
    },
  };
}

// The one-time work of a first visit, in pieces (main.js does it ahead).
setupEnclosed.warm = (rung, room, me, place) => place === "brightrooms" ? [
  grimeSheet, () => placeArt(true), ...[[], [viewOut, meeting], [], [], [skyPanel]][rung],
  ...["paint", ...[["lino", "ceil", "grain"], ["carpet", "ceil", "felt", "grain"], ["steel", "lino"], ["lino", "grain"], ["ceil", "lino", "grain", "waffle"]][rung]].map((k) => () => SURF[k](true)),
] : [
  grimeSheet, () => placeArt(), () => SURF.paint(),
  ...[["lino", "ceil", "grain"], ["carpet", "ceil", "felt", "grain"], ["steel", "lino", "rubber"], ["block", "lino", "board", "grain"], ["ceil", "lino", "grain", "waffle"]][rung].map((k) => () => SURF[k]()),
];

export { setupEnclosed };
