// The Old Cellar's room: rubble walls under old limewash, two arches on a stone
// pier, joists, uneven flags, one small window and one tired bulb. Nobody has
// swept it in twenty years: it is damp, nearly empty, and it belongs to whatever
// spun the webs. Pure set: the spider, its lights' behaviour and every rule of
// the trial live in realms/spiders.js.
//
// Everything static is merged by material, so the whole room is about a dozen
// draws; soft contact shade is baked into vertex colours, and the large stains
// (damp, salt, mould, wet stone, dust) are added in the shader from one small
// noise texture in world space, so nothing tiles and the maps can stay small.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sceneQuality, texAniso } from "./renderer.js";
import { rng } from "./textures.js";

const FLOOR = -1;
const ROOM = { x0: -3.2, x1: 3.2, z0: -5.0, z1: 5.5, ceilY: 1.6 };
// The pier the last trial's spider sits on. Its front face is dead flat and
// exactly at `z`: the claws are placed on that plane.
const PIER = { x: 1.0, w: 1.0, z: -2.6, d: 0.5 };
const ARCHES = [
  { a0: -2.8, a1: 0.5, spring: 0.35, crown: 1.12 },
  { a0: 1.5, a1: 2.85, spring: 0.5, crown: 1.12 },
];
const WINDOW = { x0: -2.05, x1: -0.9, y0: 0.36, y1: 1.06, depth: 0.55 };
const STAIR = { a0: -1.95, a1: -0.8, spring: 0.75, crown: 1.12, run: 0.27, rise: 0.2, n: 6 };
const POST = { x: -1.62, z: 1.0 };   // left of the walk: on the right it stood in the over-the-shoulder view

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// ---------- Noise ----------
// One tileable 256² picture of four unrelated cloud fields, coarse to fine.
// The bakes below read the numbers; the shader reads it as a texture.
const NN = 256;
let _noise = null;
function noise() {
  if (_noise) return _noise;
  const r = rng(911), ch = [], px = new Uint8Array(NN * NN * 4);
  for (const [p0, octaves, gain] of [[3, 6, 0.52], [4, 6, 0.5], [6, 5, 0.62], [14, 4, 0.72]]) {
    const out = new Float32Array(NN * NN);
    for (let o = 0, p = p0, amp = 1; o < octaves; o++, p *= 2, amp *= gain) {
      const L = new Float32Array(p * p), X0 = new Uint16Array(NN), X1 = new Uint16Array(NN), F = new Float32Array(NN);
      for (let i = 0; i < L.length; i++) L[i] = r();
      for (let x = 0; x < NN; x++) { const u = x / NN * p, i = u | 0, f = u - i; X0[x] = i; X1[x] = (i + 1) % p; F[x] = f * f * (3 - 2 * f); }
      for (let y = 0, k = 0; y < NN; y++) {
        const a = X0[y] * p, b = X1[y] * p, fy = F[y];
        for (let x = 0; x < NN; x++, k++) {
          const A = L[a + X0[x]] + (L[a + X1[x]] - L[a + X0[x]]) * F[x], B = L[b + X0[x]] + (L[b + X1[x]] - L[b + X0[x]]) * F[x];
          out[k] += amp * (A + (B - A) * fy);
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
// A field read a row at a time, `kx` × `ky` repeats across a tile of S pixels.
function rows(c, S, kx, ky = kx, ox = 0, oy = 0) {
  const A = noise().ch[c], out = new Float32Array(S), sx = kx * NN / S, sy = ky * NN / S;
  return (y) => {
    const v = y * sy + oy, y0 = Math.floor(v), fy = v - y0, r0 = (y0 & 255) << 8, r1 = ((y0 + 1) & 255) << 8;
    for (let x = 0; x < S; x++) {
      const u = x * sx + ox, x0 = u | 0, f = u - x0, a = x0 & 255, b = (a + 1) & 255;
      const p = A[r0 + a] + (A[r0 + b] - A[r0 + a]) * f, q = A[r1 + a] + (A[r1 + b] - A[r1 + a]) * f;
      out[x] = p + (q - p) * fy;
    }
    return out;
  };
}

// ---------- Baked textures (once per graphics tier, cloned per mount) ----------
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
function tex(c, srgb = true, repeat = true) {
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
// Colour bytes and a height field (metres) → the two maps of a tile T metres wide.
function surface(px, h, S, T) {
  const n = new Uint8Array(S * S * 4), k = S / (2 * T);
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
// Courses of irregular stones filling a unit tile, wrapping left to right.
function courses(r, rowH, stoneW, jitterRow) {
  const hs = []; let y = 0;
  while (y < 0.97) { const h = rowH * (1 + (r() - 0.5) * jitterRow); hs.push(h); y += h; }
  const out = []; let yy = 0;
  for (const h0 of hs) {
    const h = h0 / y, ws = []; let x = 0;
    while (x < 0.95) { const w = stoneW * (0.6 + r() * 0.9); ws.push(w); x += w; }
    const row = { y: yy, h, st: [] }; let xx = r() * 0.3;
    for (const w0 of ws) { const w = w0 / x; row.st.push({ x: xx, w, s: r(), tx: (r() - 0.5), ty: (r() - 0.5), c: r() }); xx += w; }
    out.push(row); yy += h;
  }
  return out;
}

// Rubble under many coats of lime. Where the wash and render still hold the
// stones are only swellings; where they've let go there's bare stone, and
// joints that go in further than you can see.
const STONE_T = 2.4;
const makeStone = bakedOnce((low) => {
  const S = low ? 512 : 1024, W = S / 2, nx = 13, ny = 18, r = rng(71);
  const C = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) C.push((i + 0.5 + (r() - 0.5) * 0.8 + (j & 1) * 0.5), j + 0.5 + (r() - 0.5) * 0.6, r(), r() - 0.5);
  // Which stone, and how far from its edge (in stones), at half size.
  const E = new Float32Array(W * W), ID = new Uint16Array(W * W);
  const wa = rows(2, W, 1), wb = rows(2, W, 1, 1, 91, 37);
  for (let y = 0, k = 0; y < W; y++) {
    const a = wa(y), b = wb(y);
    for (let x = 0; x < W; x++, k++) {
      const u = (x / W + (a[x] - 0.5) * 0.07) * nx, v = (y / W + (b[x] - 0.5) * 0.06) * ny, j0 = Math.floor(v);
      let f1 = 9, f2 = 9, id = 0;
      for (let dj = -1; dj <= 1; dj++) {
        const j = j0 + dj, jj = ((j % ny) + ny) % ny, i0 = Math.floor(u - (jj & 1) * 0.5);
        for (let di = -1; di <= 1; di++) {
          const i = i0 + di, ii = ((i % nx) + nx) % nx, q = (jj * nx + ii) * 4;
          const dx = C[q] + i - ii - u, dy = C[q + 1] + j - jj - v, d = dx * dx + dy * dy;
          if (d < f1) { f2 = f1; f1 = d; id = q; } else if (d < f2) f2 = d;
        }
      }
      E[k] = Math.sqrt(f2) - Math.sqrt(f1); ID[k] = id;
    }
  }
  const px = new Uint8Array(S * S * 4), h = new Float32Array(S * S);
  const R1 = rows(0, S, 1, 1, 13, 7), R2 = rows(1, S, 1, 1, 40, 99), R3 = rows(2, S, 2), R4 = rows(3, S, 4), R5 = rows(1, S, 3, 3, 5, 5);
  const BARE = [[142, 133, 119], [118, 111, 101], [154, 137, 113], [106, 100, 93]];
  for (let y = 0, k = 0, p = 0; y < S; y++) {
    const n1 = R1(y), n2 = R2(y), n3 = R3(y), n4 = R4(y), n5 = R5(y), wy = y >> 1, wy1 = (wy + 1) % W, fy = (y & 1) * 0.5;
    for (let x = 0; x < S; x++, k++, p += 4) {
      const wx = x >> 1, wx1 = (wx + 1) % W, fx = (x & 1) * 0.5;
      const e0 = E[wy * W + wx], e1 = E[wy * W + wx1], e2 = E[wy1 * W + wx], e3 = E[wy1 * W + wx1];
      const e = e0 + (e1 - e0) * fx + (e2 - e0) * fy + (e0 - e1 - e2 + e3) * fx * fy, id = ID[wy * W + wx];
      const s = smooth(n3[x] * 0.09 - 0.02, 0.07 + n3[x] * 0.12, e), bury = smooth(0.30, 0.54, n1[x]);
      const face = s * (0.62 + C[id + 2] * 0.38 + (n5[x] - 0.5) * 0.35);
      const lumps = 0.66 + (n5[x] - 0.5) * 0.5 + s * 0.16;
      const body = mix(face, lumps, bury * 0.92);
      // The wash clings to the high, smooth places and lets go in sheets.
      const cling = n2[x] * 0.9 + bury * 0.22 + s * 0.10 - 0.55 + (n4[x] - 0.5) * 0.18, wash = smooth(0, 0.035, cling);
      h[k] = 0.024 * body + 0.0016 * wash + 0.0035 * (n4[x] - 0.5) * (1.3 - wash * 0.7);
      const b = BARE[(C[id + 2] * 3.99) | 0], g = 0.72 + n4[x] * 0.56, st = 0.62 + 0.38 * s;
      const grey = 0.70 + 0.42 * n3[x], foul = smooth(0.42, 0.75, n5[x]) * 0.55 + (1 - s) * (1 - bury) * 0.2;
      for (let c = 0; c < 3; c++) {
        const bare = mix([112, 99, 81][c], b[c], s) * g * st;
        const lime = mix([171, 165, 150][c], [118, 104, 82][c], foul) * grey * (0.93 + n4[x] * 0.14);
        px[p + c] = Math.min(255, mix(bare, lime, wash));
      }
      px[p + 3] = 255;
    }
  }
  return surface(px, h, S, STONE_T);
});

// Flags worn by feet and never level: each one is its own stone, tipped a
// little its own way (which is what makes a raking lamp catch them one by one),
// the joints packed with dirt to different depths.
const FLAG_T = 2.8;
const makeFlags = bakedOnce((low) => {
  const S = low ? 512 : 1024, r = rng(23), CO = courses(r, 0.155, 0.205, 0.5);
  const px = new Uint8Array(S * S * 4), h = new Float32Array(S * S);
  const Wa = rows(2, S, 1, 1, 9, 70), Wb = rows(2, S, 1, 1, 130, 11), R1 = rows(0, S, 2), R2 = rows(1, S, 2, 2, 60, 21), R3 = rows(2, S, 3), R4 = rows(3, S, 5);
  const TONE = [[101, 95, 86], [116, 107, 93], [86, 82, 76], [106, 96, 82], [93, 91, 87]];
  for (let y = 0, k = 0, p = 0; y < S; y++) {
    const wa = Wa(y), wb = Wb(y), n1 = R1(y), n2 = R2(y), n3 = R3(y), n4 = R4(y);
    for (let x = 0; x < S; x++, k++, p += 4) {
      const u = x / S + (wa[x] - 0.5) * 0.022, v = (y / S + (wb[x] - 0.5) * 0.022 + 1) % 1;
      let R = CO[CO.length - 1]; for (const q of CO) if (v < q.y + q.h) { R = q; break; }
      let st = R.st[0], du = 0; for (const q of R.st) { du = (u - q.x + 2) % 1; if (du < q.w) { st = q; break; } }
      const ex = Math.min(du, st.w - du) * FLAG_T, ey = Math.min(v - R.y, R.y + R.h - v) * FLAG_T, q = 0.05 + st.c * 0.05;
      const d = ex < q && ey < q ? q - Math.hypot(q - ex, q - ey) : Math.min(ex, ey);
      const gap = 0.003 + n3[x] * 0.016, s = smooth(gap, gap + 0.012, d), arris = smooth(gap, gap + 0.07, d);
      const lie = (du / st.w - 0.5) * st.tx + ((v - R.y) / R.h - 0.5) * st.ty;
      const pit = smooth(0.66, 0.78, n4[x] * 0.7 + n3[x] * 0.3), crack = st.s < 0.26 ? (1 - smooth(0, 0.009, Math.abs(n1[x] - 0.5))) * smooth(0.46, 0.56, n3[x]) : 0;
      const top = 0.012 + lie * 0.010 + arris * 0.0022 + (n1[x] - 0.5) * 0.007 - pit * 0.0022 + (n4[x] - 0.5) * 0.0018 - crack * 0.004;
      h[k] = mix(0.002 + n2[x] * 0.009 + n4[x] * 0.002, top, s);
      const t = TONE[(st.s * 4.99) | 0], g = (0.68 + n1[x] * 0.42) * (0.84 + n4[x] * 0.3) * (1 - crack * 0.5) * (1 - pit * 0.22);
      // Dirt swept to the edges by nobody, and trodden in.
      const dirt = clamp01((1 - smooth(0, 0.13, d)) * (0.35 + n2[x]) + smooth(0.56, 0.78, n2[x]) * 0.55) * 0.85;
      for (let c = 0; c < 3; c++) px[p + c] = mix([50, 43, 34][c] * (0.7 + n4[x] * 0.6), mix(t[c], [64, 55, 43][c], dirt) * g, 0.25 + 0.75 * s);
      px[p + 3] = 255;
    }
  }
  return surface(px, h, S, FLAG_T);
});

// Dry, pale, near-neutral grain along U, split and raised: vertex colours turn
// it into every piece of timber in the room, so they are one draw.
const makeWood = bakedOnce((low) => {
  const S = low ? 256 : 512, r = rng(7), px = new Uint8Array(S * S * 4), h = new Float32Array(S * S);
  const line = (p0, oct, gain) => {
    const o = new Float32Array(S); let amp = 1, sum = 0;
    for (let i = 0, p = p0; i < oct; i++, p *= 2, amp *= gain) { const L = Array.from({ length: p }, r); for (let y = 0; y < S; y++) { const u = y / S * p, a = u | 0, f = u - a; o[y] += amp * mix(L[a], L[(a + 1) % p], f * f * (3 - 2 * f)); } sum += amp; }
    return o.map((v) => v / sum);
  };
  const G = line(8, low ? 5 : 6, 0.8), K = line(16, 4, 0.7), A = rows(0, S, 1, 1), B = rows(1, S, 2, 1), D = rows(3, S, 1, 2);
  const knots = [0, 1, 2, 3].map(() => [r() * S, r() * S, S * (0.018 + r() * 0.02)]);
  for (let y = 0, k = 0, p = 0; y < S; y++) {
    const a = A(y), b = B(y), d = D(y);
    for (let x = 0; x < S; x++, k++, p += 4) {
      let w = (a[x] - 0.5) * S * 0.09, knot = 0;
      for (const q of knots) {
        const dx = ((x - q[0] + S * 1.5) % S - S / 2) / (q[2] * 3.2), dy = ((y - q[1] + S * 1.5) % S - S / 2) / q[2], e = Math.exp(-(dx * dx + dy * dy * 0.3));
        w -= e * dy * q[2] * 0.8; knot = Math.max(knot, smooth(1.3, 0.5, Math.hypot(dx * 3.2, dy)));
      }
      const yy = ((y + w) % S + S) % S | 0, g = G[yy], split = smooth(0.30, 0.22, K[yy]) * smooth(0.45, 0.62, b[x]);
      h[k] = 0.0022 * g - 0.004 * split + 0.0006 * d[x] - knot * 0.0006;
      const v = (0.46 + g * 0.66) * (0.80 + b[x] * 0.34) * (1 - split * 0.72) * (1 - knot * 0.55) * (0.92 + d[x] * 0.16);
      px[p] = Math.min(255, 205 * v); px[p + 1] = Math.min(255, 197 * v); px[p + 2] = Math.min(255, 186 * v); px[p + 3] = 255;
    }
  }
  return surface(px, h, S, 1.1);
});

// A coarse weave for sacks and rope; plain things sample one pale texel of it.
const makeWeave = bakedOnce(() => {
  const S = 128, c = canvas(S), a = c.getContext("2d"), r = rng(5);
  a.fillStyle = "rgb(232,226,214)"; a.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 4) for (let x = 0; x < S; x += 4) {
    const v = 150 + r() * 90 | 0;
    a.fillStyle = `rgb(${v},${v - 6},${v - 18})`;
    if (((x + y) >> 2) & 1) a.fillRect(x, y + 0.6, 4, 2.6); else a.fillRect(x + 0.6, y, 2.6, 4);
  }
  a.fillStyle = "rgb(236,232,224)"; a.fillRect(0, 0, 10, 10);
  return tex(c);
});

// Four kinds of old silk on one sheet: a dusty hammock, a torn rag of it
// hanging, what's left of an orb, and a funnel with a hole at the back.
const makeSilk = bakedOnce((low) => {
  const Q = low ? 256 : 512, c = canvas(Q * 2), a = c.getContext("2d"), r = rng(12), px = Q / 512;
  const silk = (al) => `rgba(${214 + r() * 20 | 0},${208 + r() * 18 | 0},${194 + r() * 16 | 0},${al})`;
  const puff = (x, y, R, al, op) => { const g = a.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(206,199,184,${al})`); g.addColorStop(1, "rgba(206,199,184,0)"); a.globalCompositeOperation = op || "source-over"; a.fillStyle = g; a.fillRect(x - R, y - R, R * 2, R * 2); a.globalCompositeOperation = "source-over"; };
  const cell = (ix, iy, draw) => { a.save(); a.translate(ix * Q, iy * Q); a.beginPath(); a.rect(1, 1, Q - 2, Q - 2); a.clip(); draw(); a.restore(); };
  a.lineCap = "round";
  // Hammock: slung between its corners, so every edge is drawn in.
  cell(0, 0, () => {
    const e = 0.16 * Q, m = Q / 2;
    a.beginPath(); a.moveTo(0, 0); a.quadraticCurveTo(m, e, Q, 0); a.quadraticCurveTo(Q - e, m, Q, Q); a.quadraticCurveTo(m, Q - e, 0, Q); a.quadraticCurveTo(e, m, 0, 0); a.closePath(); a.clip();
    for (let i = 0; i < 26; i++) puff(r() * Q, r() * Q, (0.08 + r() * 0.2) * Q, 0.05 + r() * 0.16);
    for (let i = 0; i < 420; i++) {
      const an = r() * 6.28, l = (0.1 + r() * 0.5) * Q, x = r() * Q, y = r() * Q;
      a.strokeStyle = silk(0.05 + r() * r() * 0.5); a.lineWidth = (0.5 + r() * r() * 1.8) * px;
      a.beginPath(); a.moveTo(x, y); a.quadraticCurveTo(x + Math.cos(an) * l * 0.5 + (r() - 0.5) * l * 0.3, y + Math.sin(an) * l * 0.5 + (r() - 0.5) * l * 0.3, x + Math.cos(an) * l, y + Math.sin(an) * l); a.stroke();
    }
    for (let i = 0; i < 150; i++) puff(r() * Q, r() * Q, (1.5 + r() * r() * 7) * px, 0.35 + r() * 0.5);
    for (let i = 0; i < 9; i++) puff(r() * Q, r() * Q, (0.03 + r() * 0.09) * Q, 1, "destination-out");
    a.lineWidth = 5 * px; a.strokeStyle = silk(0.55); a.stroke();
  });
  // Rag: held at the top edge only, more cloth than string.
  cell(1, 0, () => {
    const strips = [], edge = (u) => (0.42 + 0.34 * Math.sin(u * 5.1 + 0.6) * Math.sin(u * 2.2) + 0.2 * Math.sin(u * 13)) * Math.pow(Math.sin(Math.min(1, u * 1.04) * Math.PI), 0.35);
    for (let i = 0; i < 90; i++) { const u = r(), y = Math.pow(r(), 1.5) * edge(u) * Q; puff(u * Q, y, (0.04 + r() * 0.09) * Q, 0.07 + r() * 0.17); }
    for (let i = 0; i < 34; i++) {
      const u = 0.03 + r() * 0.94, x0 = u * Q, len = edge(u) * (0.6 + r() * 0.6) * Q, dx = (r() - 0.5) * 0.3 * Q;
      strips.push([x0, len, dx]); a.strokeStyle = silk(0.1 + r() * 0.4); a.lineWidth = (0.6 + r() * r() * 3) * px;
      a.beginPath(); a.moveTo(x0, 0); a.bezierCurveTo(x0 - dx * 0.2, len * 0.4, x0 + dx + (r() - 0.5) * 40 * px, len * 0.6, x0 + dx, len); a.stroke();
      if (r() < 0.2) puff(x0 + dx, len, (2 + r() * 4) * px, 0.7);
    }
    for (let i = 0; i < 520; i++) {
      const u = r(), y = r() * edge(u) * 0.95 * Q, an = (r() - 0.5) * 2.6, l = (0.05 + r() * 0.2) * Q;
      a.strokeStyle = silk(0.05 + r() * r() * 0.4); a.lineWidth = (0.5 + r() * 0.9) * px;
      a.beginPath(); a.moveTo(u * Q, y); a.quadraticCurveTo(u * Q + Math.cos(an) * l * 0.5, y + Math.sin(an) * l * 0.5 + r() * 14 * px, u * Q + Math.cos(an) * l, y + Math.sin(an) * l); a.stroke();
    }
    for (let i = 0; i < 80; i++) { const u = r(); puff(u * Q, r() * edge(u) * Q, (1 + r() * 4) * px, 0.3 + r() * 0.4); }
    // It hangs from a few points, not from a rail: sag between them.
    a.globalCompositeOperation = "destination-out"; a.fillStyle = "#000";
    for (let u = -0.04; u < 1;) { const w = 0.10 + r() * 0.2; a.beginPath(); a.ellipse((u + w / 2) * Q, -1, w * 0.47 * Q, (0.012 + w * (0.10 + r() * 0.22)) * Q, 0, 0, 6.2832); a.fill(); u += w; }
    a.globalCompositeOperation = "source-over";
  });
  // A quarter of an orb, half its rungs gone.
  cell(0, 1, () => {
    const n = 9, ang = [], len = [];
    for (let i = 0; i < n; i++) { ang.push((i / (n - 1)) * Math.PI / 2); len.push(0.72 + r() * 0.26); }
    for (let i = 0; i < n; i++) { a.strokeStyle = silk(0.5); a.lineWidth = 1.5 * px; a.beginPath(); a.moveTo(0, 0); a.lineTo(Math.cos(ang[i]) * len[i] * Q, Math.sin(ang[i]) * len[i] * Q); a.stroke(); }
    for (let k = 1; k <= 17; k++) for (let i = 1; i < n; i++) {
      if (r() < 0.2 + (i > 5 ? 0.35 : 0)) continue;
      const q = (k / 18) * Q, P = (j) => [Math.cos(ang[j]) * len[j] * q, Math.sin(ang[j]) * len[j] * q], [x0, y0] = P(i - 1), [x1, y1] = P(i), am = (ang[i - 1] + ang[i]) / 2;
      a.strokeStyle = silk(0.22 + r() * 0.4); a.lineWidth = (0.7 + r() * 0.8) * px;
      a.beginPath(); a.moveTo(x0, y0); a.quadraticCurveTo(Math.cos(am) * q * 0.74, Math.sin(am) * q * 0.74, x1, y1); a.stroke();
    }
    for (let i = 0; i < 60; i++) { const q = r() * 0.8 * Q, t = r() * 1.57; puff(Math.cos(t) * q, Math.sin(t) * q, (1.5 + r() * 5) * px, 0.4 + r() * 0.4); }
    puff(0, 0, Q * 0.45, 0.4);
  });
  // Funnel: a slack sheet spread from a mouth near the top, up against the
  // crack it lives in.
  cell(1, 1, () => {
    const m = Q / 2, hx = m, hy = Q * 0.24, reach = (an) => { const dn = Math.max(0, Math.sin(an)), sd = Math.abs(Math.cos(an)); return Q * (0.16 + 0.54 * Math.pow(dn, 0.8) + 0.26 * sd) * (0.86 + 0.14 * Math.sin(an * 7)); };
    for (let i = 0; i < 110; i++) { const an = r() * 6.28, q = Math.sqrt(r()) * 0.8 * reach(an); puff(hx + Math.cos(an) * q, hy + Math.sin(an) * q, (0.05 + r() * 0.12) * Q, 0.07 + r() * 0.15); }
    for (let i = 0; i < 520; i++) {
      const an = r() * 6.28, q = Math.sqrt(r()) * 0.95 * reach(an), x = hx + Math.cos(an) * q, y = hy + Math.sin(an) * q, near = q < Q * 0.2, d = near ? an + (r() - 0.5) * 0.8 : r() * 6.28, l = (near ? 0.12 : 0.05 + r() * 0.2) * Q;
      a.strokeStyle = silk(0.06 + r() * r() * 0.45); a.lineWidth = (0.5 + r() * r() * 1.6) * px;
      a.beginPath(); a.moveTo(x - Math.cos(d) * l / 2, y - Math.sin(d) * l / 2); a.quadraticCurveTo(x + (r() - 0.5) * l * 0.3, y + (r() - 0.5) * l * 0.3, x + Math.cos(d) * l / 2, y + Math.sin(d) * l / 2); a.stroke();
    }
    for (let i = 0; i < 5; i++) { const an = 0.4 + r() * 2.3, q = (0.35 + r() * 0.4) * reach(an); puff(hx + Math.cos(an) * q, hy + Math.sin(an) * q, (0.03 + r() * 0.05) * Q, 0.9, "destination-out"); }
    for (let i = 0; i < 90; i++) { const an = r() * 6.28, q = r() * reach(an); puff(hx + Math.cos(an) * q, hy + Math.sin(an) * q, (1.5 + r() * 5) * px, 0.3 + r() * 0.4); }
    a.save(); a.translate(hx, hy); a.scale(1, 0.62);
    const g = a.createRadialGradient(0, 0, 0, 0, 0, Q * 0.115);
    g.addColorStop(0, "rgba(4,3,2,.95)"); g.addColorStop(0.45, "rgba(8,7,5,.8)"); g.addColorStop(1, "rgba(20,17,13,0)");
    a.fillStyle = g; a.fillRect(-Q * 0.12, -Q * 0.12, Q * 0.24, Q * 0.24); a.restore();
    for (let i = 0; i < 22; i++) { const x = hx + (r() - 0.5) * Q * 0.2; a.strokeStyle = silk(0.12 + r() * 0.35); a.lineWidth = (0.5 + r()) * px; a.beginPath(); a.moveTo(x, hy - Q * 0.05); a.quadraticCurveTo(x + (r() - 0.5) * 20 * px, hy, x + (r() - 0.5) * Q * 0.12, hy + Q * 0.07); a.stroke(); }
  });
  return tex(c, true, false);
});

const makeSoft = bakedOnce(() => {
  const c = canvas(64), a = c.getContext("2d"), g = a.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.45)"); g.addColorStop(0.6, "rgba(255,255,255,.1)"); g.addColorStop(1, "rgba(255,255,255,0)");
  a.fillStyle = g; a.fillRect(0, 0, 64, 64);
  return tex(c, true, false);
});
// Shaft: bright at the window (v = 1), gone before the floor, soft both sides.
const makeShaft = bakedOnce(() => {
  const W = 64, H = 128, c = canvas(W, H), a = c.getContext("2d"), img = a.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const across = Math.pow(Math.sin((x + 0.5) / W * Math.PI), 1.4), along = 1 - y / (H - 1);
    const v = 255 * across * Math.pow(along, 0.9) * (y < 6 ? y / 6 : 1), i = (y * W + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  a.putImageData(img, 0, 0);
  return tex(c, true, false);
});
// The light a dirty four-pane window throws: smeared glass, bars, a rag of web.
const makePanes = bakedOnce(() => {
  const S = 256, c = canvas(S), a = c.getContext("2d"), r = rng(31);
  a.fillStyle = "#000"; a.fillRect(0, 0, S, S);
  for (const [x, y, w, h] of [[44, 62, 78, 62], [134, 62, 78, 62], [44, 134, 78, 62], [134, 134, 78, 62]]) {
    for (let k = 0; k < 9; k++) { a.fillStyle = "rgba(255,255,255,.15)"; const o = (k - 4) * 1.7; a.fillRect(x + o, y + o, w - o * 2, h - o * 2); }
  }
  for (let i = 0; i < 46; i++) { const x = r() * S, y = r() * S, R = 8 + r() * 34, g = a.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(0,0,0,${0.1 + r() * 0.32})`); g.addColorStop(1, "rgba(0,0,0,0)"); a.fillStyle = g; a.fillRect(x - R, y - R, R * 2, R * 2); }
  a.strokeStyle = "rgba(0,0,0,.4)";
  for (let i = 0; i < 14; i++) { a.lineWidth = 0.6 + r() * 1.6; a.beginPath(); a.moveTo(40, 58 + r() * 70); a.quadraticCurveTo(80, 70 + r() * 30, 44 + r() * 120, 60); a.stroke(); }
  return tex(c, false, false);
});
// Outside, at grass level: a strip of sky through glass nobody has wiped.
const paneTex = {};
function makePane(top, low) {
  const key = top + low;
  if (!paneTex[key]) {
    const W = 128, H = 80, c = canvas(W, H), a = c.getContext("2d"), r = rng(9);
    const g = a.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, low);
    a.fillStyle = g; a.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) {
      const x = r() * W, h = 10 + r() * 34, l = (r() - 0.5) * 16;
      a.strokeStyle = r() < 0.5 ? "rgba(34,38,26,.85)" : "rgba(22,24,18,.9)"; a.lineWidth = 0.7 + r() * 1.5;
      a.beginPath(); a.moveTo(x, H); a.quadraticCurveTo(x + l * 0.2, H - h * 0.6, x + l, H - h); a.stroke();
    }
    for (let i = 0; i < 40; i++) { const x = r() * W, y = i < 22 ? H - r() * r() * 34 : r() * H, R = 6 + r() * 20, q = a.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(38,34,26,${0.12 + r() * 0.3})`); q.addColorStop(1, "rgba(38,34,26,0)"); a.fillStyle = q; a.fillRect(x - R, y - R, R * 2, R * 2); }
    paneTex[key] = tex(c, true, false);
  }
  return paneTex[key].clone();
}

// ---------- Twenty years of neglect, in the shader ----------
// Damp that climbs the walls to a crusted tide line, black mould, runs under
// the joists; flags that stay wet in the low places; dust on anything that
// faces up. All of it from world position, so it never repeats and it crosses
// from one mesh to the next the way dirt does.
function weathered(params, kind, uni) {
  const m = new THREE.MeshStandardMaterial(params), fine = sceneQuality() !== "low";
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = mat3(modelMatrix) * objectNormal;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uNoise; uniform vec3 uHome, uBounce, uLit; varying vec3 vWP; varying vec3 vWN;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 wN = normalize(vWN), aN = abs(wN);
        vec2 gp = aN.y > max(aN.x, aN.z) ? vWP.xz : (aN.x > aN.z ? vWP.zy : vWP.xy);
        vec4 nA = texture2D(uNoise, gp * 0.13 + 0.21), nB = texture2D(uNoise, gp * vec2(0.61, 0.57) + 0.4), nC = texture2D(uNoise, gp * 3.1);
        ${fine ? "vec4 nD = texture2D(uNoise, gp * vec2(11.3, 10.7) + 0.17); diffuseColor.rgb *= 0.72 + 0.34 * nD.a + 0.22 * nD.b;" : ""}
        float gRough = 0.0, gWet = 0.0, gH = vWP.y + 1.0;
        ${kind === "wall" ? `
        float side = 1.0 - smoothstep(0.5, 0.8, aN.y);
        float tide = 0.42 + (nA.r - 0.5) * 1.7 + (nB.g - 0.5) * 0.42;
        float damp = (1.0 - smoothstep(tide - 0.16, tide + 0.05, gH + (nC.r - 0.5) * 0.10)) * side;
        float salt = smoothstep(-0.02, 0.05, gH - tide) * (1.0 - smoothstep(0.05, 0.26, gH - tide)) * smoothstep(0.42, 0.66, nC.g * 0.55 + nB.b * 0.45) * side;
        float mould = smoothstep(0.58, 0.78, nA.g * 0.55 + nB.r * 0.45 + 0.13 * smoothstep(1.7, 2.6, gH)) * (0.45 + 0.55 * smoothstep(0.3, 0.6, nC.b));
        float runs = smoothstep(0.56, 0.78, texture2D(uNoise, vec2(gp.x * 1.35, gp.y * 0.07 + nA.b)).a) * smoothstep(0.2, 2.3, gH) * side;
        // The pier's face kept most of its wash, high up where it's dry: a dark
        // spider on dark rubble can't be found, however long you look.
        float keep = smoothstep(0.62, 0.42, length((vWP.xy - vec2(1.02, 0.56)) * vec2(1.0, 0.8)) + (nB.g - 0.5) * 0.5 + (nC.r - 0.5) * 0.12) * step(abs(vWP.z + 2.6), 0.02);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.305, 0.262) * (0.66 + 0.5 * nB.b + 0.24 * nC.g), keep * 0.9);
        diffuseColor.rgb *= 0.80 + 0.36 * nC.a;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.40, 0.42, 0.36), damp);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.88, 0.60), damp * smoothstep(0.5, 0.7, nB.a));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.33, 0.33, 0.30), mould);
        diffuseColor.rgb *= 1.0 - 0.42 * runs;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.43, 0.39), salt * 0.62);
        gRough = -0.42 * damp - 0.12 * runs; gWet = max(damp * 0.35, keep * 0.7);` : kind === "floor" ? `
        float pool = nA.b * 0.55 + nB.r * 0.45;
        // One dry, dusty stretch, ragged at the edge: a brown spider on black
        // damp can't be found however long you look for it.
        float dry = smoothstep(0.62, 0.30, length(vWP.xz - uHome.xz) + (nB.g - 0.5) * 0.7 + (nC.r - 0.5) * 0.12) * uHome.y;
        pool -= dry * 0.14;
        float wet = smoothstep(0.50, 0.63, pool), stand = smoothstep(0.62, 0.68, pool + (nC.r - 0.5) * 0.03);
        diffuseColor.rgb *= 0.74 + 0.52 * nC.a;
        diffuseColor.rgb *= 0.78 + 0.44 * nB.g;
        diffuseColor.rgb *= mix(1.0, 0.46, wet);
        float grit = smoothstep(0.56, 0.72, nB.b * 0.6 + nC.g * 0.4) * (1.0 - stand);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.052, 0.043, 0.031) * (0.6 + nC.a), grit * 0.75 * (1.0 - dry * 0.6));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.120, 0.108, 0.088) * (0.7 + 0.6 * nC.g), dry * 0.26) * (1.0 + dry * 0.42);
        // Damp, not polished: a mirror here threw the bulb back at you as a
        // white disc that outshone everything it was meant to rake across.
        gRough = mix(0.10 * grit, -0.16 - 0.2 * stand, wet); gWet = stand * 0.9;` : `
        float dust = smoothstep(0.35, 0.92, wN.y) * (0.30 + 0.62 * nB.r) * (0.45 + 0.8 * nC.g);
        diffuseColor.rgb *= 0.66 + 0.40 * nB.g + 0.22 * nC.a;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.112, 0.101, 0.084), clamp(dust, 0.0, 0.66));
        gRough = clamp(dust, 0.0, 1.0);`}
        // Filthy, but still stone: kept bright enough that the lamps can stay
        // low, or your own hands burn out white under them.
        diffuseColor.rgb *= 1.7;`)
      // What the lit floor sends back up. Without it the joists and every web
      // slung between them were simply black.
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        { vec3 toL = uLit - vWP; totalEmissiveRadiance += diffuseColor.rgb * uBounce * max(0.0, dot(normalize(vWN), normalize(toL)) * 0.8 + 0.2) / (1.0 + dot(toL, toL) * 0.16); }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gRough, 0.12, 1.0);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        ${fine ? `{
          // Grain finer than the baked tile, for when your face is up against it.
          const float o = 1.0 / 256.0;
          vec2 g = vec2(texture2D(uNoise, gp * 3.1 + vec2(o, 0.0)).a, texture2D(uNoise, gp * 3.1 + vec2(0.0, o)).a) - nC.a;
          vec3 T = aN.y > max(aN.x, aN.z) ? vec3(g.x, 0.0, g.y) : (aN.x > aN.z ? vec3(0.0, g.y, g.x) : vec3(g.x, g.y, 0.0));
          normal = normalize(normal - (viewMatrix * vec4(T, 0.0)).xyz * ${kind === "wall" ? "1.5" : kind === "floor" ? "1.2" : "0.8"} * (1.0 - gWet));
        }` : ""}
        normal = normalize(mix(normal, nonPerturbedNormal, gWet));`);
  };
  m.customProgramCacheKey = () => "cellar-" + kind + (fine ? "-f" : "");
  return m;
}

// ---------- Merged geometry ----------
const _c = new THREE.Color(), _w = new THREE.Color(), DIRT = new THREE.Color(0x4a4238);
// Whatever colour a thing was bought in, this is what's left of it.
const aged = (color, k = 0.62) => { _w.set(color); const l = _w.r * 0.3 + _w.g * 0.59 + _w.b * 0.11; return _w.lerp(DIRT, k * 0.7).lerp(_c.setRGB(l, l, l), k * 0.45).multiplyScalar(0.78).getHex(); };
class Batch {
  constructor() { this.parts = []; }
  // `shade(x,y,z)` multiplies the colour per vertex (contact shade, painted light).
  add(geo, color, matrix, shade) {
    if (matrix) geo.applyMatrix4(matrix);
    if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));   // chips come loose; everything merged is indexed
    const p = geo.attributes.position, n = p.count, col = new Float32Array(n * 3);
    const own = geo.attributes.color;
    _c.set(color);
    for (let i = 0; i < n; i++) {
      const s = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
      const sr = s.length ? s[0] : s, sg = s.length ? s[1] : s, sb = s.length ? s[2] : s;
      col[i * 3] = _c.r * sr * (own ? own.getX(i) : 1);
      col[i * 3 + 1] = _c.g * sg * (own ? own.getY(i) : 1);
      col[i * 3 + 2] = _c.b * sb * (own ? own.getZ(i) : 1);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.parts.push(geo);
  }
  mesh(material, { cast = false, receive = true } = {}) {
    if (!this.parts.length) return null;
    const g = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    const m = new THREE.Mesh(g, material);
    m.castShadow = cast; m.receiveShadow = receive;
    m.userData.noCollide = true;
    return m;
  }
}
const _mm = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, "YXZ")), typeof s === "number" ? _s.set(s, s, s) : _s.set(...s));
// Flat colour: every vertex samples the weave's one plain texel.
function plain(geo) { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.03, 0.97); return geo; }

// A curved or flat sheet: `fn(u, v, out)` writes the point, uv is in metres of
// texture, and the winding is fixed to face `face`.
function sheet(nu, nv, fn, face, uvOf) {
  const P = [], U = [], I = [], p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    fn(i / nu, j / nv, p); P.push(p.x, p.y, p.z);
    const [a, b] = uvOf(p); U.push(a, b);
  }
  const W = nu + 1, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  const k = Math.floor(nv / 2) * W + Math.floor(nu / 2);
  A.fromArray(P, k * 3); B.fromArray(P, (k + 1) * 3).sub(A); C.fromArray(P, (k + W) * 3).sub(A);
  const flip = B.cross(C).dot(face) < 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

// A spider you'd meet in passing: 220 triangles, legs out, drawn as one
// instanced batch. Unit leg span, head +z, belly on y = 0.
function smallSpider() {
  const P = [], I = [];
  const blob = (cx, cy, cz, rx, ry, rz) => {
    const g = new THREE.SphereGeometry(1, 7, 5), p = g.attributes.position, o = P.length / 3;
    for (let i = 0; i < p.count; i++) P.push(cx + p.getX(i) * rx, cy + p.getY(i) * ry, cz + p.getZ(i) * rz);
    for (const i of g.index.array) I.push(o + i); g.dispose();
  };
  blob(0, 0.075, -0.10, 0.062, 0.055, 0.085); blob(0, 0.065, 0.035, 0.042, 0.032, 0.055);
  const limb = (a, b, w0, w1) => {
    const d = _p.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().clone(), s = new THREE.Vector3(-d.z, 0, d.x).normalize(), t = new THREE.Vector3().crossVectors(d, s), o = P.length / 3;
    for (const [q, w] of [[a, w0], [b, w1]]) for (let k = 0; k < 3; k++) { const an = k * 2.094, c = Math.cos(an) * w, n = Math.sin(an) * w; P.push(q[0] + s.x * c + t.x * n, q[1] + s.y * c + t.y * n, q[2] + s.z * c + t.z * n); }
    for (let k = 0; k < 3; k++) { const m = (k + 1) % 3; I.push(o + k, o + m, o + 3 + k, o + m, o + 3 + m, o + 3 + k); }
  };
  for (const [fx, fz, cz] of [[0.24, 0.45, 0.06], [0.40, 0.19, 0.045], [0.38, -0.12, 0.02], [0.27, -0.46, 0]]) for (const s of [-1, 1]) {
    const K = [s * mix(0.03, fx, 0.42), 0.21, mix(cz, fz, 0.42)], A = [s * mix(0.03, fx, 0.74), 0.13, mix(cz, fz, 0.74)];
    limb([s * 0.03, 0.065, cz], K, 0.010, 0.008); limb(K, A, 0.008, 0.006); limb(A, [s * fx, 0, fz], 0.005, 0.003);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

// ---------- The room ----------
// opts: { mood, rung 0–4, lamp {x,y,z,tx,ty,tz}, home {x,z} | null (wall trial),
//         stand {kind,x,z,ry}, cover {x,z,ry} | null, seed }
function buildCellar(opts) {
  const { mood, home, stand, cover } = opts, rung = opts.rung || 0;
  const low = sceneQuality() === "low";
  const r = rng(opts.seed || 1);
  const group = new THREE.Group();
  group.name = "old-cellar";
  const wood = new Batch(), iron = new Batch(), matte = new Batch(), gloss = new Batch(), brick = new Batch(), stone = new Batch(), floor = new Batch();
  // Things you can't walk through (and the spider won't): axis-aligned boxes.
  // They also drive the baked contact shade.
  const solids = [];
  const solid = (x0, x1, z0, z1, y1, o = {}) => solids.push({ x0, x1, y0: o.y0 ?? FLOOR, y1, z0, z1, ...o });
  const seg = (hi, lo) => (low ? lo : hi);
  const L = opts.lamp;

  // ---- timber ----
  // A board: grain runs down its longest side, each one sampling its own strip.
  const board = (w, h, d, m, color, vary = 0.2, shade) => {
    const g = new THREE.BoxGeometry(w, h, d), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const dim = [w, h, d], long = dim.indexOf(Math.max(w, h, d)), ou = r(), ov = r();
    for (let i = 0; i < P.count; i++) {
      const p = [P.getX(i), P.getY(i), P.getZ(i)], n = Math.abs(N.getX(i)) > 0.5 ? 0 : Math.abs(N.getY(i)) > 0.5 ? 1 : 2;
      const t = [0, 1, 2].filter((k) => k !== n), along = t.includes(long) ? long : t[0], across = t[0] === along ? t[1] : t[0];
      U.setXY(i, p[along] / 1.1 + ou, p[across] / 0.7 + ov);
    }
    const col = new THREE.Color(aged(color)).multiplyScalar(1 + (r() - 0.5) * vary * 2).getHex();
    wood.add(g, col, m, shade);
  };
  // `rot`: how many of its slats have let go.
  const crate = (x, y, z, w, h, d, ry, color, { open = true, rot = 0 } = {}) => {
    const M = at(x, y, z, 0, ry), T = (lx, ly, lz, rx = 0, rz = 0) => M.clone().multiply(at(lx, ly, lz, rx, 0, rz));
    const t = 0.016, n = 3, sh = h / n;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) board(0.035, h, 0.035, T(sx * (w / 2 - 0.035), h / 2, sz * (d / 2 - 0.035)), color);
    for (let k = 0; k < n; k++) {
      const yy = sh * (k + 0.5);
      for (const sz of [-1, 1]) { const gone = r() < rot; if (gone && r() < 0.6) continue; board(w, sh * 0.78, t, T(0, yy - (gone ? sh * 0.35 : 0), sz * (d / 2 - t / 2), 0, gone ? (r() - 0.5) * 0.5 : (r() - 0.5) * 0.03), color, 0.3); }
      for (const sx of [-1, 1]) if (r() >= rot * 0.6) board(t, sh * 0.78, d - t * 2, T(sx * (w / 2 - t / 2), yy, 0, (r() - 0.5) * 0.03), color, 0.3);
    }
    if (open) board(w - 0.04, t, d - 0.04, T(0, 0.02, 0), color, 0.2, () => 0.35);
    else for (let k = 0; k < 4; k++) if (r() >= rot * 0.5) board(w, t, d / 4 - 0.008, T(0, h - t / 2, (k - 1.5) * d / 4, 0, (r() - 0.5) * 0.02), color, 0.3);
    return M;
  };
  // Staves with a shadowed seam each, four hoops, a sunk head.
  const barrel = (x, y, z, R, H, o = {}) => {
    const M = at(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), n = seg(18, 12), nr = seg(8, 5), base = aged(o.color || 0x7c5a3c);
    const rad = (t) => R * (0.83 + 0.17 * Math.sin(Math.PI * t));
    for (let s = 0; s < n; s++) {
      if (o.gap && s === o.gap) continue;
      const a0 = s / n * Math.PI * 2, a1 = (s + 1) / n * Math.PI * 2, ov = r(), tint = 0.7 + r() * 0.45;
      const P = [], U = [], C = [], I = [];
      for (let j = 0; j <= nr; j++) for (let i = 0; i < 3; i++) {
        const a = mix(a0, a1, [0.02, 0.5, 0.98][i]), rr = rad(j / nr), v = (i === 1 ? 1 : 0.42) * tint * mix(0.45, 1, smooth(0, 0.3, j / nr));
        P.push(Math.sin(a) * rr, j / nr * H, Math.cos(a) * rr); U.push(j / nr * H / 1.1, ov + i * 0.05); C.push(v, v, v);
      }
      for (let j = 0; j < nr; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
      g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
      wood.add(g, base, M);
    }
    for (const t of [0.035, 0.24, 0.76, 0.965]) {
      const h = 0.045 * H / 0.85, slip = o.gap && t === 0.76 ? 0.06 : 0, g = new THREE.CylinderGeometry(rad(t + 0.026) + 0.006, rad(t - 0.026) + 0.006, h, seg(24, 14), 1, true);
      iron.add(plain(g), 0x2a1f18, M.clone().multiply(at(0, (t - slip) * H, 0, slip, 0, slip)));
    }
    const g = new THREE.CircleGeometry(rad(1) - 0.008, seg(24, 14));
    g.applyMatrix4(at(0, H - 0.03, 0, -Math.PI / 2));
    const P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / 1.1, P.getZ(i) / 0.5);
    wood.add(g, base, M, () => 0.7);
  };

  // ---- pottery, glass, sacks ----
  // A brick that has lived: edges gone, faces out of true.
  // Edges worn by a few millimetres whatever the size of the thing: scaled to
  // it, a brick on end came out as a cushion.
  const block = (w, h, d) => {
    const g = new THREE.BoxGeometry(w, h, d, seg(5, 2), seg(5, 1), seg(5, 2)), P = g.attributes.position, o = r() * 99;
    const pull = (a, m, k) => a - Math.sign(a) * Math.min(Math.abs(a), k) * smooth(m / 2 - 0.02, m / 2, Math.abs(a));
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = Math.sin(x * 31 + o) * Math.cos(z * 33 + o) + Math.sin(y * 37 + x * 20 + o);
      const on = (Math.abs(x) > w / 2 - 0.001) + (Math.abs(y) > h / 2 - 0.001) + (Math.abs(z) > d / 2 - 0.001);
      const k = on < 2 ? 0 : (on - 1) * (0.0014 + 0.0010 * Math.abs(n));
      P.setXYZ(i, pull(x, w, k) + n * 0.0009, pull(y, h, k * 1.6) + n * 0.0012, pull(z, d, k * 0.6));
    }
    g.computeVertexNormals(); return plain(g);
  };
  const lathe = (prof, n) => new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), n);
  const JAR = [[0, 0], [0.05, 0], [0.055, 0.012], [0.056, 0.09], [0.05, 0.108], [0.041, 0.116], [0.041, 0.13]];
  const LID = [[0.045, 0.126], [0.046, 0.146], [0.04, 0.15], [0, 0.151]];
  const FILL = [0x1c0f0b, 0x1a1a10, 0x2a1a10, 0x120d0a, 0x2c2416, 0x211410];
  // Whatever's in them stopped being food a long time ago.
  const jar = (x, y, z, s = 1, tip) => {
    const n = seg(12, 8), sy = s * (0.9 + r() * 0.35), M = tip ? at(x, y + 0.052 * s, z, 0, r() * 6, Math.PI / 2, [s, sy, s]) : at(x, y, z, 0, r() * 6, 0, [s, sy, s]);
    gloss.add(plain(lathe(JAR, n)), FILL[Math.floor(r() * FILL.length)], M);
    if (r() < 0.8) iron.add(plain(lathe(LID, n)), r() < 0.5 ? 0x3a2418 : 0x34302a, M);
  };
  const BOTTLE = [[0, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.16], [0.03, 0.19], [0.014, 0.215], [0.013, 0.27], [0.016, 0.272], [0.016, 0.285], [0, 0.285]];
  const bottle = (x, y, z, s = 1, tip) => gloss.add(plain(lathe(BOTTLE, seg(10, 7))), [0x0d140c, 0x17100a, 0x10170f][Math.floor(r() * 3)], tip ? at(x, y + 0.037 * s, z, 0, r() * 6, Math.PI / 2, s) : at(x, y, z, 0, 0, 0, s));
  const POT = [[0, 0], [0.12, 0], [0.16, 0.05], [0.2, 0.13], [0.228, 0.22], [0.236, 0.31], [0.222, 0.41], [0.182, 0.5], [0.135, 0.56], [0.112, 0.6], [0.13, 0.64], [0.135, 0.66], [0.11, 0.66], [0.1, 0.6], [0.12, 0.5], [0, 0.42]];
  const pot = (x, y, z, s, color, o = {}) => matte.add(plain(lathe(o.cut ? POT.slice(0, o.cut) : POT, seg(26, 13))), color, at(x, y, z, o.rx || 0, r() * 6, o.rz || 0, s),
    (a, b) => (0.42 + 0.6 * clamp01((b - y) / s / 0.5)) * (0.86 + 0.22 * Math.sin(a * 23 + b * 31)));
  // Slumped, mildewed, tied at the neck.
  const sack = (x, z, s, ry, sink = 0) => {
    const n = seg(18, 12), prof = [[0, 0], [0.19, 0.0], [0.25, 0.05], [0.26, 0.15], [0.22, 0.27], [0.14, 0.35], [0.05, 0.385], [0.045, 0.41], [0.075, 0.46], [0.03, 0.45]];
    const g = lathe(prof, n), P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), th = Math.atan2(px, pz);
      const k = 1 + 0.08 * Math.sin(th * 3 + py * 9) + 0.06 * Math.sin(th * 5 - py * 14) * clamp01(py / 0.1);
      P.setXYZ(i, px * k + py * sink, py * (1 - sink * 0.6), pz * k); U.setXY(i, U.getX(i) * 9, U.getY(i) * 5);
    }
    g.computeVertexNormals();
    matte.add(g, 0x4c4130, at(x, FLOOR, z, 0, ry, 0, s), (a, b, c) => (0.4 + 0.6 * clamp01((b + 1) / (0.3 * s))) * (0.8 + 0.3 * Math.sin(a * 17 + c * 11 + b * 9)));
    solid(x - 0.25 * s, x + 0.25 * s, z - 0.25 * s, z + 0.25 * s, FLOOR + 0.42 * s);
  };
  const coil = (x, y, z, rx, ry, R) => {
    for (let k = 0; k < 5; k++) {
      const g = new THREE.TorusGeometry(R * (0.9 + r() * 0.2), 0.0125, seg(6, 4), seg(22, 14)), U = g.attributes.uv;
      for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 14, U.getY(i) * 1.5);
      matte.add(g, 0x5a4a34, at(x, y, z, rx, ry, 0).multiply(at((r() - 0.5) * 0.012, (r() - 0.5) * 0.024, (k - 2.5) * 0.017, (r() - 0.5) * 0.14, (r() - 0.5) * 0.14)));
    }
  };
  // Shelves: `alongZ` for the side wall, otherwise across the back wall. One
  // plank of each has rotted through at one end.
  const shelves = (x, z, len, dep, ys, alongZ, load) => {
    const col = 0x6d543c, fallen = 1 + Math.floor(r() * (ys.length - 2));
    const B = (w, h, d, a, y, b, tip = 0) => (alongZ ? board(d, h, w, at(x + b, y, z + a, tip), col, 0.26) : board(w, h, d, at(x + a, y, z + b, 0, 0, tip), col, 0.26));
    const top = ys[ys.length - 1] + 0.42;
    for (const a of [-len / 2 + 0.03, len / 2 - 0.03]) for (const b of [-dep / 2 + 0.025, dep / 2 - 0.025]) B(0.045, top - FLOOR, 0.045, a, (top + FLOOR) / 2, b);
    ys.forEach((y, k) => {
      const front = k === fallen;
      B(len, 0.024, dep / 2 - 0.008, 0, y, -dep / 4 * (alongZ ? 1 : 1));
      B(len, 0.024, dep / 2 - 0.008, 0, y - (front ? 0.11 : 0), dep / 4, front ? 0.2 * (0.9 / len) : (r() - 0.5) * 0.008);
      load(k, y + 0.012, (a, b) => (alongZ ? [x + b, z + a] : [x + a, z + b]), front);
    });
  };

  // ================= What was left down here =================
  // Through the wide arch, under the window: two dry barrels, one coming apart.
  barrel(-2.35, FLOOR, -4.45, 0.36, 0.92, { ry: r() * 6, gap: 4 });
  barrel(-1.52, FLOOR, -4.52, 0.34, 0.86, { ry: r() * 6 });
  solid(-2.71, -1.99, -4.81, -4.09, -0.08); solid(-1.86, -1.18, -4.86, -4.18, -0.14);
  pot(-2.42, -0.08, -4.42, 0.5, 0x4b3a2c);
  shelves(-0.18, -4.78, 1.25, 0.32, [-0.72, -0.28, 0.14, 0.54], false, (k, y, P, hurt) => {
    if (k === 0) { const [x, z] = P(-0.3, 0); pot(x, y, z, 0.46, 0x43372b); return; }
    for (let i = 0; i < 2; i++) { const [x, z] = P(-0.5 + r() * 1.0, -0.06 + r() * 0.05); if (hurt) continue; r() < 0.4 ? bottle(x, y, z, 0.95) : jar(x, y, z, 0.95 + r() * 0.2); }
  });
  solid(-0.82, 0.46, -4.96, -4.6, 1.0);
  // Behind the narrow arch: crates going back to earth.
  crate(2.45, FLOOR, -4.4, 0.6, 0.42, 0.5, 0.12, 0x7e6246, { open: false, rot: 0.3 });
  crate(2.5, FLOOR + 0.40, -4.42, 0.5, 0.36, 0.44, -0.24, 0x6b543c, { open: false, rot: 0.5 });
  barrel(1.75, FLOOR, -4.5, 0.3, 0.78, { color: 0x5e452f });
  solid(2.12, 2.8, -4.7, -4.1, -0.2); solid(1.45, 2.05, -4.8, -4.2, -0.22);

  // Left wall, this side of the arch: the long shelves, all but empty.
  shelves(-2.98, -1.05, 2.3, 0.36, [-0.74, -0.3, 0.12, 0.54], true, (k, y, P, hurt) => {
    if (k === 0) { const [x, z] = P(-0.75, 0); pot(x, y, z, 0.5, 0x54402f); const [x2, z2] = P(0.6, 0.02); pot(x2, y, z2, 0.42, 0x3b342b, { cut: 7 }); return; }
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const [x, z] = P(-1.0 + (i + r() * 0.8) * 2.0 / n, -0.09 + r() * 0.06), tip = r() < 0.18;
      if (hurt && i > 1) continue;
      r() < 0.35 ? bottle(x, y, z, 1, tip) : jar(x, y, z, 0.95 + r() * 0.3, tip);
    }
  });
  solid(-3.2, -2.8, -2.2, 0.1, 1.0);
  // …then a crate that gave way, two sacks nobody wants to lift, a rope.
  crate(-2.72, FLOOR, 0.62, 0.66, 0.36, 0.52, 0.1, 0x7e6246, { rot: 0.45 });
  solid(-3.06, -2.38, 0.34, 0.9, FLOOR + 0.4);
  sack(-2.62, 1.36, 1.05, 0.4, 0.22);
  sack(-2.92, 1.78, 0.9, 1.9, 0.05);
  board(0.05, 0.09, 1.2, at(-3.15, 0.86, 1.1), 0x5a4330);
  for (const z of [0.72, 1.1, 1.5]) iron.add(plain(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6)), 0x2c2018, at(-3.09, 0.86, z, 0, 0, Math.PI / 2 - 0.3));
  coil(-3.07, 0.6, 0.72, 0, Math.PI / 2, 0.2);

  // Right wall: a stone sink on two brick piers, stained brown, dry for years.
  {
    const x0 = 2.58, x1 = 3.17, z0 = -0.8, z1 = 0.06, top = -0.17, t = 0.055, H = 0.25, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const rust = (x, y, z) => { const k = smooth(0.42, 0.02, Math.hypot(x - cx, z - cz)) * 0.8 + 0.5 * smooth(0.12, 0, top - y) * (0.5 + 0.5 * Math.sin(z * 29)); return [mix(1, 0.5, k), mix(1, 0.36, k), mix(1, 0.24, k)]; };
    const slab = (w, h, d, x, y, z) => gloss.add(plain(new THREE.BoxGeometry(w, h, d, seg(5, 2), seg(3, 1), seg(6, 3))), 0x5d594e, at(x, y, z), rust);
    slab(t, H, z1 - z0, x0 + t / 2, top - H / 2, cz); slab(t, H, z1 - z0, x1 - t / 2, top - H / 2, cz);
    slab(x1 - x0 - t * 2, H, t, cx, top - H / 2, z0 + t / 2); slab(x1 - x0 - t * 2, H, t, cx, top - H / 2, z1 - t / 2);
    slab(x1 - x0 - t * 2, 0.04, z1 - z0 - t * 2, cx, top - H + 0.02, cz);
    for (const z of [z0 + 0.1, z1 - 0.1]) for (let i = 0; i < 6; i++) brick.add(plain(new THREE.BoxGeometry(x1 - x0 - 0.12 + r() * 0.02, 0.088, 0.13)), [0x4a3128, 0x553b2e, 0x3d2c25, 0x5c4c3e][i & 3], at(cx + 0.02, FLOOR + 0.048 + i * 0.097, z + (r() - 0.5) * 0.012, 0, (r() - 0.5) * 0.05), () => 0.75);
    iron.add(plain(new THREE.CylinderGeometry(0.014, 0.014, 1.5, 7)), 0x2e2a26, at(3.15, 0.66, cz, 0, 0, 0)); iron.add(plain(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 7)), 0x2e2a26, at(3.08, 0.05, cz, 0, 0, Math.PI / 2)); iron.add(plain(new THREE.CylinderGeometry(0.011, 0.013, 0.07, 7)), 0x2e2a26, at(3.0, 0.02, cz));
    bottle(2.98, top, z1 - 0.03, 0.9); jar(3.12, top, z0 + 0.03, 1);
    solid(x0 - 0.02, 3.2, z0 - 0.02, z1 + 0.02, top);
  }
  // …and a tall cupboard whose door has never quite closed.
  {
    const x0 = 2.74, x1 = 3.19, z0 = 0.72, z1 = 1.62, y1 = 0.86, H = y1 - FLOOR, cy = (y1 + FLOOR) / 2, cz = (z0 + z1) / 2, cx = (x0 + x1) / 2, col = 0x5b4634, dark = () => 0.16;
    for (const z of [z0 + 0.012, z1 - 0.012]) board(x1 - x0, H - 0.05, 0.024, at(cx, cy + 0.025, z), col, 0.1);
    board(x1 - x0 + 0.04, 0.03, z1 - z0 + 0.05, at(cx - 0.01, y1 - 0.015, cz), col); board(x1 - x0, 0.03, z1 - z0, at(cx, FLOOR + 0.09, cz), col, 0.1, dark);
    board(0.012, H - 0.1, z1 - z0 - 0.03, at(x1 - 0.01, cy, cz), col, 0.1, dark);
    for (const y of [-0.42, 0.18]) board(x1 - x0 - 0.05, 0.02, z1 - z0 - 0.06, at(cx + 0.01, y, cz), col, 0.1, () => 0.3);
    const door = (M, w) => {
      const D = (a, b, c, x, y, z) => board(a, b, c, M.clone().multiply(at(x, y, z)), col, 0.16);
      for (const z of [0.035, w - 0.035]) D(0.024, H - 0.16, 0.07, 0, 0, z);
      for (const y of [-H / 2 + 0.12, 0.05, H / 2 - 0.12]) D(0.022, 0.08, w - 0.13, 0, y, w / 2);
      for (const [y, h] of [[-0.41, 0.72], [0.42, 0.62]]) D(0.008, h, w - 0.13, 0.004, y, w / 2);
      iron.add(plain(new THREE.SphereGeometry(0.014, 7, 5)), 0x2a2018, M.clone().multiply(at(-0.026, 0.02, w - 0.035)));
    };
    const w = (z1 - z0) / 2 - 0.004;
    door(at(x0 - 0.012, cy + 0.04, z0 + 0.004), w);
    door(at(x0 - 0.012, cy + 0.025, z1 - 0.004, 0, Math.PI + 0.62), w);   // ajar, sagging on its hinge
    jar(2.98, -0.41, 1.02, 1.1); jar(3.02, -0.41, 1.3, 1); bottle(2.95, 0.19, 1.12, 1);
    solid(2.7, 3.2, 0.7, 1.64, y1);
  }
  // Right front: logs for a stove that was taken out.
  {
    const z0 = 2.35, R = 0.082;
    for (let row = 0; row < 5; row++) for (let i = 0; i < 10 - (row > 2 ? row * 2 - 3 : 0); i++) {
      const rr = R * (0.78 + r() * 0.36), y = FLOOR + R + row * R * 1.72, z = z0 + i * R * 2.02 + (row & 1) * R, len = 0.40 + r() * 0.08, n = seg(9, 6);
      const M = at(2.96, y, z, r() * 6, (r() - 0.5) * 0.06, 0).multiply(at(0, 0, 0, 0, 0, Math.PI / 2));
      const g = new THREE.CylinderGeometry(rr, rr * (0.9 + r() * 0.15), len, n, 1, true), U = g.attributes.uv; for (let k = 0; k < U.count; k++) U.setXY(k, U.getY(k) * 0.4, U.getX(k) * 0.8 + r());
      wood.add(g, [0x2c241c, 0x352b21, 0x231c16][Math.floor(r() * 3)], M);
      const cap = new THREE.CircleGeometry(rr, n), cu = cap.attributes.uv, v = 0.6 + r() * 0.5;
      for (let k = 0; k <= n + 1; k++) cu.setXY(k, cu.getX(k) * 0.12, cu.getY(k) * 0.2 + i * 0.13);
      wood.add(cap, [0x57483a, 0x4c4034, 0x3d342b][Math.floor(r() * 3)], M.clone().multiply(at(0, len / 2, 0, -Math.PI / 2)), () => v);
    }
    solid(2.72, 3.2, 2.25, 4.0, FLOOR + 0.72);
  }
  // Left front: the crocks. One lost its lid, one is on its side.
  pot(-2.8, FLOOR, 2.72, 1.2, 0x3e3830); solid(-3.1, -2.5, 2.42, 3.02, FLOOR + 0.8);
  pot(-2.84, FLOOR, 3.4, 1.36, 0x4c3a2b); solid(-3.17, -2.51, 3.07, 3.73, FLOOR + 0.9);
  board(0.34, 0.022, 0.34, at(-2.84, FLOOR + 0.905, 3.4, 0.05, 0.4), 0x5d4a37);
  pot(-2.62, FLOOR + 0.235, 4.28, 1.0, 0x3a342d, { rx: Math.PI / 2 - 0.08 }); solid(-2.95, -2.3, 4.0, 4.95, FLOOR + 0.46);
  // A broom, for what it's worth.
  matte.add(plain(new THREE.CylinderGeometry(0.013, 0.013, 1.25, 6)), 0x4f4030, at(-0.42, -0.2, 5.3, 0.16, 0, 0.07)); matte.add(plain(new THREE.CylinderGeometry(0.03, 0.12, 0.3, seg(12, 8))), 0x443522, at(-0.38, FLOOR + 0.15, 5.16, 0.16, 0, 0.07, [1, 1, 0.5]));
  // A prop somebody put under a joist when it started to sag.
  board(0.13, 2.36, 0.13, at(POST.x, FLOOR + 1.18, POST.z, 0, 0.12), 0x6a523b); board(0.62, 0.07, 0.17, at(POST.x, 1.385, POST.z, 0, 0.12), 0x5f4935);
  solid(POST.x - 0.09, POST.x + 0.09, POST.z - 0.09, POST.z + 0.09, 1.38);

  // Where the trial's lantern stands: an upturned crate, or a keg at the foot
  // of the pier.
  let standTop = FLOOR;
  if (stand.kind === "keg") {
    barrel(stand.x, FLOOR, stand.z, 0.2, 0.92, { color: 0x6a4c34 }); standTop = FLOOR + 0.892;
    solid(stand.x - 0.2, stand.x + 0.2, stand.z - 0.2, stand.z + 0.2, standTop, { near: true });
  } else {
    crate(stand.x, FLOOR, stand.z, 0.42, 0.2, 0.32, stand.ry || 0, 0x806448, { open: false }); standTop = FLOOR + 0.2;
    // Under the engine's knee-high threshold for auto colliders: it gets its
    // box below, like everything else here.
    solid(stand.x - 0.24, stand.x + 0.24, stand.z - 0.2, stand.z + 0.2, standTop, { near: true });
  }
  // Something to disappear under: a plank that slid off its brick. You can't
  // see into the gap from standing height.
  if (cover) {
    const M = at(cover.x, FLOOR, cover.z, 0, cover.ry);
    board(0.66, 0.02, 0.165, M.clone().multiply(at(0, 0.058, 0.036, 0.03, 0, 0.052)), 0x66503a, 0.05); board(0.585, 0.02, 0.072, M.clone().multiply(at(0.036, 0.056, -0.084, 0.03, 0.012, 0.050)), 0x5a4633, 0.05);
    board(0.52, 0.018, 0.10, M.clone().multiply(at(0.16, 0.021, -0.25, 0, -0.22, 0.02)), 0x5a4634, 0.05);
    brick.add(block(0.10, 0.064, 0.20), 0x4a332a, M.clone().multiply(at(0.29, 0.031, 0.0, 0, 0.1)));
    brick.add(block(0.075, 0.052, 0.09), 0x46322a, M.clone().multiply(at(0.43, 0.025, 0.17, 0, 0.7, 0.1)));
  }

  // ---- structure ----
  solid(PIER.x - PIER.w / 2, PIER.x + PIER.w / 2, PIER.z - PIER.d, PIER.z, ROOM.ceilY, { wall: true });
  solid(ROOM.x0, ARCHES[0].a0, PIER.z - PIER.d, PIER.z, ROOM.ceilY, { wall: true });
  solid(ARCHES[1].a1, ROOM.x1, PIER.z - PIER.d, PIER.z, ROOM.ceilY, { wall: true });

  // Soft contact shade: how boxed-in a point of floor or wall is.
  const contact = (x, y, z, own) => {
    let f = 1;
    for (const b of solids) {
      if (b === own || (own && b.wall)) continue;
      const dx = Math.max(b.x0 - x, 0, x - b.x1), dy = Math.max(b.y0 - y, 0, y - b.y1), dz = Math.max(b.z0 - z, 0, z - b.z1);
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 0.42) f = Math.min(f, mix(0.22, 1, smooth(-0.08, 0.42, d)));
    }
    return f;
  };
  const wob = (a, b) => Math.sin(a * 1.7 + 0.4) * Math.cos(b * 2.3) * 0.5 + Math.sin(a * 4.1 + b * 3.3) * 0.3 + Math.sin(a * 7.3 - b * 5.9) * 0.2;
  const WX = (WINDOW.x0 + WINDOW.x1) / 2, WY = (WINDOW.y0 + WINDOW.y1) / 2;
  const cool = new THREE.Color(mood.day), glow = mood.dayI;
  // Daylight on the wall round the window is painted: it reaches no further.
  const daylight = (x, y, z) => glow * 1.1 * Math.exp(-((x - WX) ** 2 + (y - WY) ** 2 * 1.4 + (z - ROOM.z0) ** 2) / 0.34);
  const zf = PIER.z, zb = PIER.z - PIER.d, rings = [];
  const wallShade = (own) => (x, y, z) => {
    const h = y - FLOOR, w = wob(x + z * 1.3, y);
    let v = mix(0.5, 1, smooth(0, 0.7, h + w * 0.2)) * mix(0.34, 1, smooth(0, 0.6, ROOM.ceilY - y + w * 0.12)) * (0.95 + w * 0.12);
    if (z < ROOM.z1 + 0.01) v *= mix(0.4, 1, smooth(0, 0.7, Math.min(x - ROOM.x0 + (Math.abs(x - ROOM.x0) < 0.06 ? 9 : 0), ROOM.x1 - x + (Math.abs(x - ROOM.x1) < 0.06 ? 9 : 0))));
    if (Math.abs(x) > 3.1) v *= mix(0.45, 1, smooth(0, 0.6, Math.min(z - ROOM.z0, ROOM.z1 - z, Math.abs(z - PIER.z))));
    if (Math.abs(z - zf) < 0.01 || Math.abs(z - zb) < 0.01) for (const q of rings) { const d = Math.hypot(x - q.cx, y - q.cy) - q.R; if (d > -0.05 && d < 0.21 && y > q.y0) v *= 0.34; }
    v *= contact(x, y, z, own);
    const dl = daylight(x, y, z);
    return [v + dl * cool.r, v + dl * cool.g, v + dl * cool.b];
  };
  // Bulge: old walls aren't plumb. Fades out at every edge so sheets meet.
  const edge = (a, a0, a1) => smooth(0, 0.3, Math.min(a - a0, a1 - a));
  const LIME = 0xf2efe6;
  const side = (x, dir) => stone.add(sheet(seg(56, 28), seg(14, 8), (u, v, p) => {
    const z = mix(ROOM.z0, ROOM.z1, u), y = mix(FLOOR, ROOM.ceilY, v);
    p.set(x + dir * 0.05 * (0.5 + 0.5 * wob(z, y)) * edge(z, ROOM.z0, ROOM.z1) * edge(y, FLOOR - 0.3, ROOM.ceilY), y, z);
  }, new THREE.Vector3(dir, 0, 0), (p) => [p.z / STONE_T, p.y / STONE_T]), LIME, null, wallShade());
  side(ROOM.x0, 1); side(ROOM.x1, -1);
  // A flat piece of cross wall between two x's, from `lo(x)` to the ceiling.
  const piece = (z, dir, a0, a1, lo, hi, own) => {
    const nu = Math.max(1, Math.round((a1 - a0) / seg(0.14, 0.28)));
    stone.add(sheet(nu, seg(12, 7), (u, v, p) => { const x = mix(a0, a1, u); p.set(x, mix(lo(x), hi, v), z); },
      new THREE.Vector3(0, 0, dir), (p) => [p.x * dir / STONE_T + z * 0.37, p.y / STONE_T]), LIME, null, wallShade(own));
  };
  const flat = (y) => () => y;
  const archCurve = (A) => {
    const s = (A.a1 - A.a0) / 2, rise = A.crown - A.spring, R = (s * s + rise * rise) / (2 * rise), cx = (A.a0 + A.a1) / 2, cy = A.crown - R;
    return { R, cx, cy, th: Math.asin(s / R), y: (x) => cy + Math.sqrt(Math.max(0, R * R - (x - cx) ** 2)) };
  };
  // Jambs, soffit and a ring of brick for one opening through a wall.
  const opening = (A, zf, zb) => {
    const K = archCurve(A), zm = (zf + zb) / 2, dep = Math.abs(zf - zb);
    for (const [x, d] of [[A.a0, 1], [A.a1, -1]]) stone.add(sheet(seg(4, 2), seg(8, 5), (u, v, p) => p.set(x, mix(A.y0 ?? FLOOR, A.spring, v), mix(zf, zb, u)), new THREE.Vector3(d, 0, 0), (p) => [p.z / STONE_T + x, p.y / STONE_T]), LIME, null, wallShade(true));
    const n = Math.round(2 * K.th * K.R / 0.095);
    for (let i = 0; i < n; i++) {
      const t = mix(-K.th, K.th, (i + 0.5) / n), rr = K.R + 0.085, step = 2 * K.th / n * K.R;
      // Limewashed once with the wall; most of it has gone from the brick.
      const w = r(), g = block(step - 0.003 - r() * 0.004, 0.175 + r() * 0.02, dep + 0.006), P = g.attributes.position, o1 = r() * 9;
      for (let k = 0; k < P.count; k++) P.setX(k, P.getX(k) * (K.R + 0.085 + P.getY(k)) / K.R);   // wedge-cut
      brick.add(g, w < 0.34 ? 0x3f2e27 : w < 0.6 ? 0x382923 : w < 0.85 ? 0x463931 : 0x51483d, at(K.cx + Math.sin(t) * rr, K.cy + Math.cos(t) * rr, zm, 0, 0, -t), (x, y, z) => (y < K.cy + Math.cos(t) * (rr - 0.05) ? 0.6 : 1) * (0.82 + 0.3 * Math.sin(i * 7.7) + 0.16 * Math.sin(x * 47 + o1) * Math.cos(y * 39 + z * 21)));
    }
    // Mortar behind the bricks. (They stand 3 mm proud, no more: the last
    // trial's spider climbs across them with its claws on the wall's plane.)
    stone.add(sheet(seg(20, 10), 1, (u, v, p) => { const t = mix(-K.th, K.th, u), R = K.R + 0.012; p.set(K.cx + Math.sin(t) * R, K.cy + Math.cos(t) * R, mix(zf, zb, v)); }, new THREE.Vector3(0, -1, 0), (p) => [p.x / STONE_T, p.z / STONE_T]), 0x3b352c, null);
    // …and on both faces, or the pale wall shines out between the bricks.
    // (With the bricks, not the stone: the pier's limewash would cover it.)
    for (const [z, d] of [[zf, 1], [zb, -1]]) brick.add(sheet(seg(22, 12), 1, (u, v, p) => { const t = mix(-K.th, K.th, u) * 1.004, R = K.R + v * 0.165; p.set(K.cx + Math.sin(t) * R, K.cy + Math.cos(t) * R, z + d * 0.0016); }, new THREE.Vector3(0, 0, d), (p) => [p.x / STONE_T, p.y / STONE_T]), 0x241f19, null);
    return K;
  };
  // The cross wall: both faces.
  const [AL, AR] = ARCHES;
  for (const A of ARCHES) { const K = archCurve(A); rings.push({ cx: K.cx, cy: K.cy, R: K.R, y0: A.spring - 0.05 }); }
  const KL = opening(AL, zf, zb), KR = opening(AR, zf, zb);
  for (const [z, d] of [[zf, 1], [zb, -1]]) {
    piece(z, d, ROOM.x0, AL.a0, flat(FLOOR), ROOM.ceilY, true); piece(z, d, AL.a0, AL.a1, KL.y, ROOM.ceilY, true);
    piece(z, d, AL.a1, AR.a0, flat(FLOOR), ROOM.ceilY, true); piece(z, d, AR.a0, AR.a1, KR.y, ROOM.ceilY, true);
    piece(z, d, AR.a1, ROOM.x1, flat(FLOOR), ROOM.ceilY, true);
  }
  // Back wall, round the window, and the well behind it (a splayed sill).
  piece(ROOM.z0, 1, ROOM.x0, WINDOW.x0, flat(FLOOR), ROOM.ceilY); piece(ROOM.z0, 1, WINDOW.x1, ROOM.x1, flat(FLOOR), ROOM.ceilY);
  piece(ROOM.z0, 1, WINDOW.x0, WINDOW.x1, flat(FLOOR), WINDOW.y0); piece(ROOM.z0, 1, WINDOW.x0, WINDOW.x1, flat(WINDOW.y1), ROOM.ceilY);
  const sillZ = ROOM.z0 - WINDOW.depth;
  {
    const W = WINDOW, zo = sillZ, i0 = W.x0 + 0.13, i1 = W.x1 - 0.13, j0 = W.y0 + 0.16, uv = (p) => [p.x / STONE_T, p.z / STONE_T], uvS = (p) => [p.z / STONE_T, p.y / STONE_T];
    const lit = (k) => (x, y, z) => { const d = k * glow * mix(0.55, 1, (ROOM.z0 - z) / W.depth); return [0.3 + d * cool.r, 0.3 + d * cool.g, 0.3 + d * cool.b]; };
    stone.add(sheet(4, 3, (u, v, p) => p.set(mix(mix(W.x0, i0, v), mix(W.x1, i1, v), u), mix(W.y0, j0, v), mix(ROOM.z0, zo, v)), new THREE.Vector3(0, 1, 0), uv), LIME, null, lit(2.0));
    stone.add(sheet(4, 3, (u, v, p) => p.set(mix(mix(W.x0, i0, v), mix(W.x1, i1, v), u), W.y1, mix(ROOM.z0, zo, v)), new THREE.Vector3(0, -1, 0), uv), LIME, null, lit(0.5));
    for (const [a, b, d] of [[W.x0, i0, 1], [W.x1, i1, -1]]) stone.add(sheet(3, 4, (u, v, p) => p.set(mix(a, b, u), mix(mix(W.y0, j0, u), W.y1, v), mix(ROOM.z0, zo, u)), new THREE.Vector3(d, 0, 0), uvS), LIME, null, lit(d > 0 ? 1.4 : 0.9));
    // Frame, one mullion, two iron bars.
    const cx = (i0 + i1) / 2, cy = (j0 + W.y1) / 2, w = i1 - i0, h = W.y1 - j0;
    for (const y of [j0 + 0.015, W.y1 - 0.02]) board(w, 0.045, 0.05, at(cx, y, zo + 0.05), 0x4a3b2d);
    for (const x of [i0 + 0.02, cx, i1 - 0.02]) board(0.035, h, 0.045, at(x, cy, zo + 0.05), 0x4a3b2d);
    board(w, 0.028, 0.04, at(cx, cy, zo + 0.05), 0x4a3b2d);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: makePane(mood.sky[0], mood.sky[1]), fog: false }));
    pane.material.color.setScalar(mood.paneI); pane.position.set(cx, cy, zo + 0.012); pane.userData.noCollide = true;
    group.add(pane);
  }
  // Front wall: inward faces only, so the third-person opening shot can look
  // through it from outside. The steps go up through an arch to the house.
  {
    const S = STAIR, z = ROOM.z1, K = opening(S, z, z + 0.35);
    piece(z, -1, ROOM.x0, S.a0, flat(FLOOR), ROOM.ceilY); piece(z, -1, S.a0, S.a1, K.y, ROOM.ceilY); piece(z, -1, S.a1, ROOM.x1, flat(FLOOR), ROOM.ceilY);
    const zEnd = z + 0.1 + S.n * S.run, yTop = FLOOR + S.n * S.rise, uv = (p) => [(p.x + p.z) / STONE_T, (p.y + p.z * 0.3) / STONE_T];
    // Warmer toward the top: the kitchen door doesn't quite meet its frame.
    // It is the way out, and the one warm thing down here.
    const warm = (k) => (x, y, zz) => { const t = clamp01((zz - z) / (zEnd - z)), v = k * mix(0.5, 1.7, t * t); return [v * mix(1, 1.45, t), v * mix(1, 1.05, t), v * mix(1, 0.66, t)]; };
    for (const [x, d] of [[S.a0, 1], [S.a1, -1]]) stone.add(sheet(6, 6, (u, v, p) => p.set(x, mix(FLOOR, 2.1, v), mix(z, zEnd + 0.4, u)), new THREE.Vector3(d, 0, 0), uv), LIME, null, warm(0.9));
    for (let i = 0; i < S.n; i++) {
      const y = FLOOR + (i + 1) * S.rise, zs = z + 0.1 + i * S.run;
      stone.add(sheet(6, 1, (u, v, p) => p.set(mix(S.a0, S.a1, u), y - S.rise + v * S.rise, zs + 0.012 * Math.sin(u * 9 + i)), new THREE.Vector3(0, 0, -1), uv), 0x9b9482, null, warm(0.55));
      stone.add(sheet(6, 1, (u, v, p) => p.set(mix(S.a0, S.a1, u), y - 0.014 * Math.sin(u * Math.PI), zs + v * (S.run + (i === S.n - 1 ? 0.5 : 0.02))), new THREE.Vector3(0, 1, 0), uv), 0xa59d8a, null, warm(0.95));
    }
    const dz = zEnd + 0.24, dw = S.a1 - S.a0, cx = (S.a0 + S.a1) / 2;
    for (let i = 0; i < 5; i++) { const w = dw / 5; const g = new THREE.PlaneGeometry(w - 0.008, 1.9); const U = g.attributes.uv; for (let k = 0; k < 4; k++) U.setXY(k, U.getY(k) * 1.6, U.getX(k) * 0.2 + i * 0.21); wood.add(g, aged(i % 2 ? 0x7a563a : 0x855f40), at(S.a0 + (i + 0.5) * w, yTop + 0.975, dz, 0, Math.PI), (x, y) => { const k = mix(4.2, 1.6, clamp01((y - yTop) / 1.4)); return [k * 1.25, k, k * 0.7]; }); }
    for (const y of [0.35, 1.45]) { const g = new THREE.PlaneGeometry(dw * 0.94, 0.13); wood.add(g, aged(0x6a4a32), at(cx, yTop + y, dz - 0.02, 0, Math.PI), () => 1.9); }
    iron.add(plain(new THREE.TorusGeometry(0.05, 0.009, 6, 16)), 0x3c3a38, at(cx - 0.34, yTop + 0.92, dz - 0.05));
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(dw, 0.03), new THREE.MeshBasicMaterial({ color: 0xffc27a })); crack.rotation.y = Math.PI; crack.position.set(cx, yTop + 0.016, dz - 0.004); crack.userData.noCollide = true;
    group.add(crack);
  }
  // Overhead: boards between rough joists, black with damp away from the lamp.
  const JOISTS = [];
  {
    const zc = (ROOM.z0 + ROOM.z1) / 2, len = ROOM.z1 - ROOM.z0, n = 11, w = (ROOM.x1 - ROOM.x0) / n;
    for (let i = 0; i < n; i++) board(w - 0.008 - r() * 0.012, 0.04, len, at(ROOM.x0 + (i + 0.5) * w, ROOM.ceilY + 0.02, zc), 0x7a6b5a, 0.3);
    for (let z = ROOM.z0 + 0.35; z < ROOM.z1 - 0.1; z += 0.7) {
      if (z > zb - 0.12 && z < zf + 0.12) continue;
      JOISTS.push(z);
      board(ROOM.x1 - ROOM.x0, 0.17, 0.13, at(0, ROOM.ceilY - 0.085, z, (r() - 0.5) * 0.14, (r() - 0.5) * 0.02, (r() - 0.5) * 0.012), 0x86725a, 0.26);
    }
  }
  // Flagstones, one sheet, a little out of level; grimed at the walls.
  floor.add(sheet(seg(44, 22), seg(72, 34), (u, v, p) => p.set(mix(ROOM.x0, ROOM.x1, u), FLOOR, mix(ROOM.z0, ROOM.z1 + 0.12, v)), new THREE.Vector3(0, 1, 0), (p) => [p.x / FLAG_T + 0.13, p.z / FLAG_T]),
    0xffffff, null, (x, y, z) => {
      const w = wob(x * 0.8, z * 0.7), e = Math.min(x - ROOM.x0, ROOM.x1 - x, z - ROOM.z0, ROOM.z1 - z + 0.4);
      const v = mix(0.3, 1, smooth(-0.05, 0.85, e + w * 0.16)) * contact(x, FLOOR, z) * (0.94 + w * 0.16);
      return [v, v * 0.985, v * 0.95];
    });

  // ---- what collects on a floor nobody sweeps ----
  // Clear of the spider's own spot: a bit of leaf there would be a cheat.
  const free = (x, z, q = 0.55) => (!home || Math.hypot(x - home.x, z - home.z) > q) && !solids.some((b) => !b.wall && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 - FLOOR > 0.3);
  const drift = () => { // corners, wall feet and the foot of the steps
    const k = r();
    if (k < 0.3) return [mix(STAIR.a0 - 0.5, STAIR.a1 + 0.9, r()), ROOM.z1 - Math.pow(r(), 2) * 1.6];
    if (k < 0.65) return [(r() < 0.5 ? -1 : 1) * (ROOM.x1 - 0.06 - Math.pow(r(), 2) * 0.9), mix(ROOM.z0, ROOM.z1, r())];
    if (k < 0.8) return [mix(ROOM.x0, ROOM.x1, r()), PIER.z + 0.05 + Math.pow(r(), 2) * 0.5];
    return [mix(-2.4, 2.4, r()), mix(-2.2, 4.4, r())];
  };
  for (let i = 0; i < seg(110, 54); i++) {
    const [x, z] = drift(); if (!free(x, z)) continue;
    const l = 0.03 + r() * 0.045, g = new THREE.PlaneGeometry(l, l * (0.45 + r() * 0.3), 2, 1), P = g.attributes.position;
    for (let k = 0; k < P.count; k++) { const u = P.getX(k) / l; P.setZ(k, l * (0.16 + r() * 0.12) * (4 * u * u)); if (Math.abs(u) > 0.4) P.setY(k, P.getY(k) * 0.25); }
    g.computeVertexNormals();
    matte.add(plain(g), [0x33261a, 0x2a2017, 0x3f2f1d, 0x231b14][i & 3], at(x, FLOOR + 0.004, z, -Math.PI / 2 + (r() - 0.5) * 0.35, r() * 6.28, 0));
  }
  for (let i = 0; i < seg(230, 90); i++) {
    const [x, z] = drift(); if (!free(x, z, 0.35)) continue;
    const s = 0.003 + r() * r() * 0.016, lime = r() < 0.35;
    matte.add(plain(new THREE.TetrahedronGeometry(1)), lime ? 0x8b8778 : [0x3a342b, 0x2b2620, 0x4b4336][i % 3], at(x, FLOOR + s * 0.3, z, r() * 6, r() * 6, 0, [s, s * 0.6, s * (0.7 + r())]));
  }
  // Woodlice, long dead; flies on the sill.
  for (let i = 0; i < seg(16, 9); i++) {
    const [x, z] = drift(); if (!free(x, z)) continue;
    const g = new THREE.SphereGeometry(1, 7, 4, 0, 6.2832, 0, 1.5708);
    matte.add(plain(g), 0x5b574e, at(x, FLOOR + (r() < 0.3 ? 0.004 : 0), z, r() < 0.3 ? Math.PI : 0, r() * 6.28, 0, [0.0034, 0.0032, 0.0066]));
  }
  for (let i = 0; i < 7; i++) {
    const x = mix(WINDOW.x0 + 0.2, WINDOW.x1 - 0.2, r()), k = 0.2 + r() * 0.75, z = mix(ROOM.z0, sillZ, k), y = mix(WINDOW.y0, WINDOW.y0 + 0.16, k) + 0.003;
    matte.add(plain(new THREE.SphereGeometry(1, 6, 4)), 0x0d0c0b, at(x, y, z, 0, r() * 6, 0, [0.0024, 0.0022, 0.0045]));
  }

  // ---- materials ----
  const S = makeStone(), F = makeFlags(), W = makeWood(), weave = makeWeave();
  const sunny = !!mood.fromWindow;   // the first trial is lit by the window, the rest by the bulb
  const lit = opts.beam || home || { x: L.tx, z: L.tz }, bounceC = new THREE.Color(sunny ? mood.day : mood.bulbC).multiplyScalar(sunny ? 0.16 : 0.2);
  const uni = {
    uNoise: { value: noise().tex.clone() }, uHome: { value: new THREE.Vector3(home ? home.x : 0, home ? 1 : 0, home ? home.z : 0) },
    uLit: { value: new THREE.Vector3(lit.x, FLOOR, lit.z) }, uBounce: { value: bounceC.clone() },
  };
  const env = 0.06, V2 = (a) => new THREE.Vector2(a, a), mats = {
    stone: weathered({ map: S.map, normalMap: S.normal, normalScale: V2(1), vertexColors: true, roughness: 0.96, envMapIntensity: env }, "wall", uni),
    floor: weathered({ map: F.map, normalMap: F.normal, normalScale: V2(1), vertexColors: true, roughness: 0.88, envMapIntensity: env }, "floor", uni),
    wood: weathered({ map: W.map, normalMap: low ? null : W.normal, normalScale: V2(1), vertexColors: true, roughness: 0.88, envMapIntensity: env }, "prop", uni),
    matte: weathered({ map: weave, vertexColors: true, roughness: 0.96, side: THREE.DoubleSide, envMapIntensity: env }, "prop", uni),
    iron: weathered({ vertexColors: true, roughness: 0.62, metalness: 0.35, envMapIntensity: 0.2 }, "prop", uni),
    gloss: weathered({ vertexColors: true, roughness: 0.26, envMapIntensity: 0.22 }, "prop", uni),
  };
  const add = (b, m, o) => { const x = b.mesh(m, o); if (x) group.add(x); return x; };
  const winP = new THREE.Vector3(WX, WY, ROOM.z0 - 0.2), lampP = new THREE.Vector3(L.x, L.y, L.z);

  // ---- webs ----
  // Silk is lit through as much as on: every sheet's normals point at the lamp
  // (or the window), and both windings are drawn, so it glows from either side
  // and goes out where the light does.
  const silkPos = [], silkNor = [], silkUv = [], silkCol = [], silkSway = [], silkIdx = [], v3 = (a) => new THREE.Vector3(...a);
  const veil = (cell, c00, c10, c11, c01, { nu = 5, nv = 4, sag = 0, tint = 1, push = null, hang = false } = {}) => {
    const [A, B, C, D] = [c00, c10, c11, c01].map(v3), o = silkPos.length / 3, p = new THREE.Vector3(), q = new THREE.Vector3(), W = nu + 1;
    if (low) { nu = Math.min(nu, 3); nv = Math.min(nv, 3); }
    const w = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv, belly = hang ? t * t : 16 * s * (1 - s) * t * (1 - t);
      p.copy(A).lerp(B, s); q.copy(D).lerp(C, s); p.lerp(q, t);
      if (!push) p.y -= sag * belly; if (hang) { p.x += Math.sin(t * 5 + o) * 0.03 * t; p.z += Math.sin(t * 4 + s * 3 + o) * 0.04 * t; }
      if (push) p.addScaledVector(push, 0.012 + 0.30 * sag * smooth(0.2, 1, t));
      silkPos.push(p.x, p.y, p.z);
      q.copy(sunny && p.z < PIER.z ? winP : lampP).sub(p).normalize(); silkNor.push(q.x, q.y, q.z);
      silkUv.push((cell[0] + mix(0.004, 0.996, s)) / 2, 1 - (cell[1] + mix(0.004, 0.996, t)) / 2);
      const e = tint * (p.z < PIER.z && !sunny ? 0.7 : 1); silkCol.push(e, e, e); silkSway.push(push ? 0 : belly);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * w + i, b = a + 1, c = a + w, d = c + 1; silkIdx.push(a, b, c, b, d, c, a, c, b, b, c, d); }
  };
  const HAMMOCK = [0, 0], RAG = [1, 0], ORB = [0, 1], FUNNEL = [1, 1], J = ROOM.ceilY - 0.165;
  // Slung under the joists, thickest at the walls.
  for (let k = 0; k + 1 < JOISTS.length; k++) {
    const a = JOISTS[k] + 0.05, b = JOISTS[k + 1] - 0.05; if (b - a > 0.8) continue;
    for (const s of [-1, 1]) if (r() < 0.8 + rung * 0.05) {
      const w = 0.45 + r() * 1.0, x = s * (ROOM.x1 - 0.03);
      veil(HAMMOCK, [x, J + 0.06, a], [x - s * w, J, a], [x - s * w * (0.6 + r() * 0.5), J + 0.01, b], [x, J - 0.02 - r() * 0.2, b], { sag: 0.08 + r() * 0.2 });
    }
    if (r() < 0.34 + rung * 0.09) { const x = mix(-1.7, 1.7, r()), w = 0.35 + r() * 0.6; veil(HAMMOCK, [x, J, a], [x + w, J + 0.01, a], [x + w * 0.8, J, b], [x - 0.1, J + 0.01, b], { sag: 0.05 + r() * 0.12, tint: 0.85 }); }
  }
  // Rags of old sheet hanging from them; over the way through they stay above
  // your head, until the last trial.
  for (let i = 0; i < 9 + rung * 3; i++) {
    const z = JOISTS[Math.floor(r() * JOISTS.length)], mid = rung > 1 && r() < 0.3, x = mid ? (r() - 0.5) * 2.2 : (r() < 0.5 ? -1 : 1) * mix(1.25, 3.0, r());
    if (Math.hypot(x - L.x, z - L.z) < 0.4) continue;
    const w = 0.12 + r() * 0.34, h = mid ? 0.2 + r() * 0.28 : 0.25 + r() * 0.6, ry = (r() - 0.5) * 0.8, dx = Math.cos(ry) * w / 2, dz = Math.sin(ry) * w / 2;
    veil(RAG, [x - dx, J + 0.01, z - dz], [x + dx, J + 0.01, z + dz], [x + dx * 0.7, J - h, z + dz * 0.7], [x - dx * 0.7, J - h, z - dz * 0.7], { nu: 2, nv: 5, hang: true });
  }
  if (rung === 4) for (const [x, z, w, h] of [[0.28, -0.62, 0.62, 0.86], [0.98, -0.98, 0.7, 0.98], [1.66, -1.5, 0.5, 1.1], [-0.5, -1.55, 0.45, 0.7]]) {
    veil(RAG, [x - w / 2, J + 0.02, z - 0.04], [x + w / 2, J + 0.02, z + 0.05], [x + w * 0.36, J - h, z + 0.03], [x - w * 0.36, J - h, z], { nu: 4, nv: 7, hang: true, tint: 0.9 });
  }
  // Corners of the cross wall, the window, the shelves, the sink, the logs.
  veil(HAMMOCK, [ROOM.x0 + 0.02, 1.38, zf + 0.02], [ROOM.x0 + 0.85, 1.42, zf + 0.02], [ROOM.x0 + 0.4, 1.16, zf + 0.36], [ROOM.x0 + 0.03, 1.0, zf + 0.5], { sag: 0.12 });
  veil(HAMMOCK, [ROOM.x1 - 0.02, 1.38, zf + 0.02], [ROOM.x1 - 0.8, 1.42, zf + 0.02], [ROOM.x1 - 0.35, 1.1, zf + 0.4], [ROOM.x1 - 0.03, 0.9, zf + 0.55], { sag: 0.14 });
  veil(ORB, [AL.a0 + 0.02, 0.62, zf - 0.06], [AL.a0 + 0.62, 0.86, zf - 0.06], [AL.a0 + 0.6, 0.3, zf - 0.08], [AL.a0 + 0.02, 0.02, zf - 0.04], { tint: 0.9 });
  veil(ORB, [AR.a1 - 0.01, 0.70, zf - 0.07], [AR.a1 - 0.62, 1.0, zf - 0.07], [AR.a1 - 0.55, 0.44, zf - 0.1], [AR.a1 - 0.01, 0.1, zf - 0.05]);
  veil(HAMMOCK, [WINDOW.x0 + 0.02, WINDOW.y1 - 0.01, ROOM.z0 - 0.06], [WINDOW.x1 - 0.02, WINDOW.y1 - 0.01, ROOM.z0 - 0.08], [WINDOW.x1 - 0.06, WINDOW.y1 - 0.34, ROOM.z0 - 0.2], [WINDOW.x0 + 0.05, WINDOW.y1 - 0.5, ROOM.z0 - 0.12], { sag: 0.06 });
  veil(ORB, [WINDOW.x1 - 0.03, WINDOW.y1 - 0.02, ROOM.z0 - 0.3], [WINDOW.x0 + 0.3, WINDOW.y1 - 0.02, ROOM.z0 - 0.3], [WINDOW.x0 + 0.34, WINDOW.y0 + 0.2, ROOM.z0 - 0.32], [WINDOW.x1 - 0.1, WINDOW.y0 + 0.16, ROOM.z0 - 0.28], { tint: 0.8 });
  for (const [z, d, y] of [[-2.17, 1, 0.90], [0.07, -1, 0.94], [-2.17, 1, 0.5], [0.07, -1, 0.08], [-1.2, 1, 0.52]]) veil(r() < 0.5 ? ORB : HAMMOCK, [-2.81, y, z], [-2.81, y - 0.02, z + d * (0.34 + r() * 0.3)], [-2.9, y - 0.34, z + d * 0.4], [-2.82, y - 0.36, z + d * 0.02], { tint: 0.9, sag: 0.03 });
  veil(HAMMOCK, [-2.8, -0.31, -1.9], [-2.8, -0.31, -0.6], [-2.86, -0.72, -0.8], [-2.86, -0.7, -1.7], { sag: 0.05 });
  veil(HAMMOCK, [2.6, -0.42, -0.68], [2.6, -0.42, -0.06], [2.7, -0.97, -0.1], [2.7, -0.95, -0.66], { sag: 0.04, tint: 0.8 });
  veil(HAMMOCK, [2.73, 0.80, 1.60], [2.43, 0.74, 1.24], [2.5, 0.42, 1.30], [2.73, 0.36, 1.58], { sag: 0.03 });
  for (let i = 0; i < 4; i++) { const z = 2.4 + i * 0.42, y = -0.96 + r() * 0.3; veil(HAMMOCK, [2.72, y + 0.42, z], [2.72, y + 0.36, z + 0.4], [2.66, y, z + 0.44], [2.68, y + 0.02, z - 0.02], { sag: 0.02, tint: 0.85 }); }
  veil(ORB, [STAIR.a0 + 0.02, 0.98, ROOM.z1 + 0.05], [STAIR.a0 + 0.42, 1.08, ROOM.z1 + 0.05], [STAIR.a0 + 0.36, 0.64, ROOM.z1 + 0.05], [STAIR.a0 + 0.02, 0.5, ROOM.z1 + 0.05]);
  veil(HAMMOCK, [-0.36, 0.0, 5.42], [-0.3, 0.5, 5.46], [0.25, 0.3, 5.47], [0.1, -0.3, 5.46], { sag: 0.05 });
  // Funnels: a mouth in the wall with a sheet spread round it. Something lives
  // in the ones you pass closest.
  const funnels = [];
  const funnel = (x, y, z, nx, ny, nz, s) => {
    const n = new THREE.Vector3(nx, ny, nz).normalize(), u = new THREE.Vector3(0, 1, 0).cross(n).normalize(), w = n.clone().cross(u), c = new THREE.Vector3(x, y, z);
    const at2 = (a, b) => c.clone().addScaledVector(u, a * s / 2).addScaledVector(w, b * s / 2).toArray();
    veil(FUNNEL, at2(-1, 1), at2(1, 1), at2(1, -1), at2(-1, -1), { nu: 4, nv: 5, push: n, sag: s });
    funnels.push({ c: c.addScaledVector(w, 0.26 * s), n, s });
  };
  for (const d of [-1, 1]) veil(HAMMOCK, [POST.x + d * 0.06, 1.34, POST.z + 0.05], [POST.x + d * (0.5 + r() * 0.2), 1.42, POST.z + 0.08], [POST.x + d * 0.30, 1.16, POST.z + 0.12], [POST.x + d * 0.07, 0.78 + r() * 0.2, POST.z + 0.07], { sag: 0.05 });
  // (Its keeper sits out on the sheet, and goes round the back of the post.)
  funnels.push({ c: new THREE.Vector3(POST.x + 0.17, 1.17, POST.z + 0.085), n: new THREE.Vector3(0.2, 0.1, 0.97).normalize(), s: 0, hole: new THREE.Vector3(POST.x - 0.02, 1.2, POST.z + 0.02) });
  funnel(3.13, 0.24, 0.4, -1, 0, 0, 0.56); funnel(-3.13, 0.52, 0.34, 1, 0, 0.1, 0.52);
  if (rung === 4) funnel(1.40, 0.93, zf + 0.006, 0, 0, 1, 0.40); else funnel(-2.95, 0.55, zf + 0.006, 0, 0, 1, 0.44);
  if (rung === 4) for (const [w, h, y] of [[0.30, 0.22, 1.02], [0.2, 0.16, 1.0]]) veil(HAMMOCK, [0.62 - w / 2, y + h / 2, zf + 0.03], [0.62 + w / 2, y + h * 0.6, zf + 0.02], [0.64 + w * 0.4, y - h / 2, zf + 0.012], [0.62 - w * 0.45, y - h * 0.4, zf + 0.012]);
  const uT = { value: 0 }, uEye = { value: new THREE.Vector3(0, 9, 0) };
  {
    const g = new THREE.BufferGeometry();
    for (const [n, a, k] of [["position", silkPos, 3], ["normal", silkNor, 3], ["uv", silkUv, 2], ["color", silkCol, 3], ["aSway", silkSway, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    g.setIndex(silkIdx);
    const m = new THREE.MeshLambertMaterial({ map: makeSilk(), vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, emissive: mood.fillC, emissiveIntensity: 0.05 + mood.fillI * 0.18 });
    m.color.setScalar(1.6);
    m.emissiveMap = m.map;
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = uT; s.uniforms.uEye = uEye;
      // A draught that never quite stops, and whoever walks through them.
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aSway; uniform float uT; uniform vec3 uEye;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          transformed += vec3(sin(uT * 0.7 + position.z * 3.0 + position.y * 2.0), 0.0, cos(uT * 0.53 + position.x * 3.0)) * 0.014 * aSway;
          vec3 dE = transformed - uEye; float qE = exp(-dot(dE, dE) * 8.0) * aSway;
          transformed += normalize(dE + vec3(0.0001)) * qE * 0.17;`);
    };
    m.customProgramCacheKey = () => "cellar-silk";
    const x = new THREE.Mesh(g, m); x.userData.noCollide = x.userData.noPick = true; x.frustumCulled = false; x.renderOrder = 3; group.add(x);
  }

  // Single threads: hanging, slung from beam to wall, and (from the second
  // trial on) across the way at the height of your face.
  const lp = [], lc = [], light = (p, k) => {
    const a = p.distanceToSquared(lampP), b = p.distanceToSquared(winP), v = k * (0.05 + (sunny ? 0.14 : 1) * 0.85 / (0.7 + a) + mood.dayI * 0.9 / (0.8 + b));
    return [v, v * 0.96, v * 0.88];
  };
  const thread = (a, b, sag, k = 1, n = 7) => {
    const P = []; for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t); P.push(p); }
    for (let i = 0; i < n; i++) for (const q of [P[i], P[i + 1]]) { lp.push(q.x, q.y, q.z); lc.push(...light(q, k)); }
    return P;
  };
  const jp = (x) => new THREE.Vector3(x, J, JOISTS[Math.floor(r() * JOISTS.length)] + (r() - 0.5) * 0.1), morsels = [];
  for (let i = 0; i < 26 + rung * 6; i++) {
    const s = r() < 0.5 ? -1 : 1, a = jp(s * mix(0.9, 3.0, r())), b = r() < 0.6 ? new THREE.Vector3(s * 3.15, mix(0.2, 1.3, r()), a.z + (r() - 0.5) * 1.6) : new THREE.Vector3(a.x + (r() - 0.5) * 1.1, J, a.z + 0.7 * (r() < 0.5 ? -1 : 1));
    const P = thread(a, b, 0.02 + r() * 0.12, 0.5 + r() * 0.7); if (r() < 0.28) morsels.push(P[2 + Math.floor(r() * 4)]);
  }
  for (let i = 0; i < 34 + rung * 5; i++) { const a = jp(mix(-3.1, 3.1, r())), l = 0.06 + r() * r() * 0.42; if (Math.hypot(a.x - L.x, a.z - L.z) < 0.25) continue; const P = thread(a, new THREE.Vector3(a.x + (r() - 0.5) * 0.12, a.y - l, a.z + (r() - 0.5) * 0.12), 0, 0.5 + r() * 0.8, 3); if (r() < 0.16) morsels.push(P[3]); }
  for (let i = 0; i < 5; i++) thread(new THREE.Vector3(L.x, mix(L.y + 0.12, J, r()), L.z), new THREE.Vector3(L.x + (r() - 0.5) * 1.4, J, JOISTS.reduce((m, z) => (Math.abs(z - L.z) < Math.abs(m - L.z) ? z : m), 9) + (r() - 0.5) * 0.1), 0.03, 0.4);
  // What was caught, wrapped and kept for later; and what comes of it.
  for (const p of morsels) { const s = 0.8 + r() * 1.3; matte.add(plain(new THREE.SphereGeometry(1, 7, 5)), 0x77715f, at(p.x, p.y - 0.004, p.z, r() * 6, r() * 6, 0, [0.0036 * s, 0.0036 * s, 0.0078 * s])); }
  const sac = (x, y, z, s) => { const g = new THREE.SphereGeometry(1, seg(12, 8), seg(9, 6)), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 + 0.07 * Math.sin(P.getX(i) * 9 + s * 900) * Math.cos(P.getY(i) * 11); P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k); } g.computeVertexNormals(); matte.add(plain(g), 0x9d957c, at(x, y, z, 0, r() * 6, 0, [s, s * 0.92, s])); };
  for (const [x, y, z, s] of [[-2.86, 0.095, -0.7, 0.013], [-2.84, 0.092, -0.655, 0.011], [-2.88, 0.094, -0.64, 0.012], [3.13, 0.44, 0.28, 0.012]]) sac(x, y, z, s);
  if (rung > 1) { sac(POST.x + 0.075, 0.42, POST.z + 0.02, 0.012); sac(POST.x + 0.078, 0.455, POST.z - 0.01, 0.0105); }
  if (rung === 4) { sac(0.60, 0.98, zf + 0.012, 0.014); sac(0.645, 1.01, zf + 0.012, 0.012); sac(0.62, 1.035, zf + 0.011, 0.012); }
  // The ones across the way: they part when you walk into them.
  const NC = 14, crossers = [];
  for (const z of [[], [1.7], [2.2, 0.8], [2.5, 0.7], [2.3, 0.9, -0.7]][rung]) {
    const a = z > 0.3 ? new THREE.Vector3(POST.x, 0.72 + r() * 0.6, POST.z) : new THREE.Vector3(-2.79, 0.95, z + 0.2), b = new THREE.Vector3(2.75, 0.85 + r() * 0.5, z - 0.5 + (r() - 0.5) * 0.9), t = -a.x / (b.x - a.x);
    const sag = (mix(a.y, b.y, t) - (0.60 + r() * 0.13)) / (4 * t * (1 - t));
    crossers.push({ a, b, sag, len: a.distanceTo(b), cut: -1, t: 0, at: 0.5 });
  }
  const cPos = new Float32Array((crossers.length * NC + 1) * 6), cCol = new Float32Array(cPos.length);
  const cGeo = new THREE.BufferGeometry(), cAttr = new THREE.BufferAttribute(cPos, 3), cTint = new THREE.BufferAttribute(cCol, 3);
  cAttr.setUsage(THREE.DynamicDrawUsage); cGeo.setAttribute("position", cAttr); cGeo.setAttribute("color", cTint);
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const crossAt = (c, t, out) => {
    out.lerpVectors(c.a, c.b, t); out.y -= c.sag * 4 * t * (1 - t);
    if (c.cut < 0) return out;
    // Let go: each half swings down to hang from its own end.
    const left = t < c.cut, end = left ? c.a : c.b, k = smooth(0, 1, c.t / 1.9), d = (left ? t : 1 - t) * c.len;
    _b.set(end.x + Math.sin(d * 3 + c.t * 1.7) * 0.05 * Math.exp(-c.t * 0.3), end.y - d * 0.92, end.z + Math.cos(d * 2 + c.t * 1.3) * 0.05 * Math.exp(-c.t * 0.3));
    _b.y = Math.max(_b.y, FLOOR + 0.01);
    return out.lerp(_b, k);
  };
  const writeCross = (c, i) => {
    for (let k = 0; k < NC; k++) for (let e = 0; e < 2; e++) {
      let t = (k + e) / NC; if (c.cut >= 0 && e && k === Math.floor(c.cut * NC)) t = c.cut - 0.001;
      crossAt(c, t, _a); const o = ((i * NC + k) * 2 + e) * 3; cPos[o] = _a.x; cPos[o + 1] = _a.y; cPos[o + 2] = _a.z;
      const l = light(_a, 1.2); cCol[o] = l[0]; cCol[o + 1] = l[1]; cCol[o + 2] = l[2];
    }
  };
  crossers.forEach(writeCross);
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false });
  // A line is always a pixel wide; silk isn't. It thins out with distance
  // instead, so across the room only the odd glint is left of it.
  lineMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vD;").replace("#include <fog_vertex>", "#include <fog_vertex>\nvD = -mvPosition.z;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vD;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= clamp(0.5 / vD, 0.03, 1.0);");
  };
  lineMat.customProgramCacheKey = () => "cellar-thread";
  {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(lc, 3));
    for (const l of [new THREE.LineSegments(g, lineMat), rung ? new THREE.LineSegments(cGeo, lineMat) : null]) if (l) { l.frustumCulled = false; l.renderOrder = 3; l.userData.noCollide = l.userData.noPick = true; group.add(l); }
  }

  add(stone, mats.stone); add(brick, mats.matte); add(floor, mats.floor);
  add(wood, mats.wood, { cast: true }); add(matte, mats.matte, { cast: !low }); add(iron, mats.iron, { cast: !low }); add(gloss, mats.gloss, { cast: true });

  // ---- the others ----
  // Small, still, and not the one you came for: hung in their webs, or at the
  // mouth of a funnel until you get close. Husks hang there too.
  const others = [], Q = (rx, ry, rz = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ"));
  {
    const live = [0, 0, 1, 2, 4][rung], shed = [0, 1, 2, 3, 3][rung];
    for (let i = 0; i < live + shed; i++) {
      const s = r() < 0.5 ? -1 : 1, z = i === 0 ? JOISTS.find((q) => q > 1.4) : JOISTS[2 + Math.floor(r() * (JOISTS.length - 3))], husk = i >= live;
      others.push({ p: new THREE.Vector3(s * (i === 0 ? 1.5 : mix(1.4, 2.9, r())), J - 0.05 - r() * 0.06, z + 0.3), q: Q(Math.PI + (r() - 0.5) * 0.7, r() * 6.28, (r() - 0.5) * 0.5), s: husk ? 0.03 + r() * 0.03 : 0.045 + r() * 0.03, c: husk ? 0x6e6350 : 0x17110c });
    }
    if (rung > 1) for (const f of [funnels[0], ...(rung === 4 ? [funnels[3]] : [])]) {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), f.n), out = f.c.clone().addScaledVector(f.n, 0.03);
      out.y -= f.s * 0.07;
      others.push({ p: out.clone(), out, hole: f.hole || f.c.clone().addScaledVector(f.n, -0.03), q, s: 0.055, c: 0x17110c, hide: 0, away: 0, near: rung === 4 && f === funnels[3] ? 1.25 : 2.05 });
    }
    // One lets itself down on a thread, over there, taking its time about it.
    if (rung > 2) others.push({ p: new THREE.Vector3(), drop: rung === 4 ? new THREE.Vector3(-0.35, 0, -2.15) : new THREE.Vector3(-1.75, 0, -1.4), q: Q(-1.45, 0.6), s: 0.06, c: 0x17110c, y0: 1.02, y1: 0.12 });
  }
  let crowd = null; const dropper = others.find((o) => o.drop);
  if (others.length) {
    const g = smallSpider(), m = new THREE.MeshStandardMaterial({ roughness: 0.55, envMapIntensity: 0.25 });
    crowd = new THREE.InstancedMesh(g, m, others.length); crowd.frustumCulled = false;
    others.forEach((o, i) => { crowd.setMatrixAt(i, _mm.compose(o.p, o.q, _s.setScalar(o.s))); crowd.setColorAt(i, _c.set(o.c).multiplyScalar(1.6)); });
    crowd.userData.noCollide = crowd.userData.noPick = true; group.add(crowd);
  }

  // The shaft of window light, thin with dust.
  const addv = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false };
  const beamTo = opts.beam || { x: WX + 1.42, z: ROOM.z0 + 2.0 }, dir = new THREE.Vector3(beamTo.x - WX, FLOOR - WY, beamTo.z - ROOM.z0 + 0.1).normalize();
  {
    const len = sunny ? 3.6 : 2.6, parts = [];
    const quad = (o, w, wv) => {
      const g = new THREE.BufferGeometry(), a = o.clone().addScaledVector(wv, -w / 2), b = o.clone().addScaledVector(wv, w / 2), grow = 1.25;
      const c = o.clone().addScaledVector(dir, len).addScaledVector(wv, w / 2 * grow), d = o.clone().addScaledVector(dir, len).addScaledVector(wv, -w / 2 * grow);
      g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, d].flatMap((q) => q.toArray()), 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
      parts.push(g);
    };
    const c0 = new THREE.Vector3(WX, WY + 0.05, ROOM.z0 - 0.1), X = new THREE.Vector3(1, 0, 0), Yp = new THREE.Vector3(0, 1, 0.8).normalize();
    for (const k of [-0.2, 0, 0.2]) quad(c0.clone().addScaledVector(Yp, k), 0.78, X);
    for (const k of [-0.2, 0.18]) quad(c0.clone().addScaledVector(X, k), 0.6, Yp);
    const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ map: makeShaft(), color: mood.day, opacity: (sunny ? 0.085 : 0.05) * mood.dayI, side: THREE.DoubleSide, ...addv })); parts.forEach((g) => g.dispose());
    m.userData.noCollide = m.userData.noPick = true; m.renderOrder = 4; group.add(m);
  }

  // ---- the hanging bulb ----
  const lamp = new THREE.Group();
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x2a1c0c, emissive: mood.bulbC, emissiveIntensity: mood.bulbE });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.033, 14, 10), bulbMat);
  const shadeGeo = lathe([[0.02, 0.1], [0.026, 0.075], [0.05, 0.062], [0.125, 0.012], [0.13, 0.006], [0.122, 0.008], [0.048, 0.054], [0.0, 0.058]], seg(24, 14));
  const shade = new THREE.Mesh(shadeGeo, new THREE.MeshStandardMaterial({ color: 0x231c16, roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide, envMapIntensity: 0.2, emissive: 0x1c0e04, emissiveIntensity: sunny ? 0.1 : 0.5 }));
  const cordLen = ROOM.ceilY - 0.1 - L.y;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, cordLen, 5), new THREE.MeshStandardMaterial({ color: 0x14110e, roughness: 0.9 }));
  shade.position.y = 0.012; cord.position.y = 0.1 + cordLen / 2;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeSoft(), color: mood.bulbC, opacity: sunny ? 0.12 : 0.34, ...addv }));
  halo.scale.setScalar(0.5); halo.position.y = -0.01;
  lamp.add(bulb, shade, cord, halo);
  lamp.traverse((o) => { o.userData.noCollide = o.userData.noPick = true; });
  lamp.position.copy(lampP);
  group.add(lamp);

  // ---- lights: one key with the one shadow, a weak bounce, hardly any fill ----
  const spot = sunny
    ? new THREE.SpotLight(mood.day, mood.spotI, 0, 0.21, 0.35, 0)
    : new THREE.SpotLight(mood.bulbC, mood.spotI, 9, 1.12, 0.85, 2);
  if (sunny) { spot.position.set(WX, WY, ROOM.z0 - 0.35).addScaledVector(dir, -0.9); spot.target.position.set(beamTo.x, FLOOR, beamTo.z); spot.map = makePanes(); }
  else { spot.position.set(L.x, L.y - 0.02, L.z); spot.target.position.set(L.tx, L.ty, L.tz); }
  spot.castShadow = true;
  {
    const q = sceneQuality(), sh = spot.shadow;
    sh.mapSize.setScalar(q === "high" ? 2048 : q === "medium" ? 1024 : 512);
    // The phone's 512 map covers the middle of the cone only: enough for the
    // spider, the crate and your own feet, at a texel small enough to show legs.
    if (!sunny) sh.focus = 0.62;
    // Near plane well out: the depths that matter are a leg's height apart, two
    // metres away, and with the plane at 0.3 m they were lost in the bias.
    sh.camera.near = sunny ? 1.6 : 0.85; sh.camera.far = sunny ? 9 : 6; sh.bias = -0.00025; sh.normalBias = 0.004;
  }
  const point = new THREE.PointLight(mood.bulbC, mood.pointI, 9, 1.8);
  point.position.set(L.x, L.y - 0.06, L.z);
  const hemi = new THREE.HemisphereLight(mood.fillC, mood.groundC, mood.fillI);
  group.add(spot, spot.target, point, hemi);
  // Contact shade under the spider: the one real shadow has a texel wider than
  // its claws; this is what sets it ON the stone.
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: makeSoft(), color: 0x000000, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  if (home) blob.rotation.x = -Math.PI / 2;
  blob.userData.noCollide = blob.userData.noPick = true; blob.renderOrder = 2;
  group.add(blob);

  // ---- dust, in the shaft and under the lamp ----
  const nDust = seg(sceneQuality() === "high" ? 130 : 80, 30), dPos = new Float32Array(nDust * 3), dVel = [];
  const spawn = (i) => {
    const inBeam = sunny ? i % 4 : !(i % 3);
    if (inBeam) { const t = Math.random() * (sunny ? 3.4 : 2.4); dPos.set([WX + dir.x * t + (Math.random() - 0.5) * 0.8, WY + dir.y * t + (Math.random() - 0.5) * 0.4, ROOM.z0 + dir.z * t + (Math.random() - 0.5) * 0.4], i * 3); }
    else { const a = Math.random() * 6.28, q = Math.random() * 1.3; dPos.set([L.x + Math.cos(a) * q, FLOOR + Math.random() * (L.y + 1), L.z + Math.sin(a) * q], i * 3); }
  };
  for (let i = 0; i < nDust; i++) { spawn(i); dVel.push([(Math.random() - 0.5) * 0.03, -0.012 - Math.random() * 0.022, (Math.random() - 0.5) * 0.03, Math.random() * 6.28]); }
  const dGeo = new THREE.BufferGeometry(), dAttr = new THREE.BufferAttribute(dPos, 3); dAttr.setUsage(THREE.DynamicDrawUsage);
  dGeo.setAttribute("position", dAttr);
  const dust = new THREE.Points(dGeo, new THREE.PointsMaterial({ size: 0.008, map: makeSoft(), color: sunny ? mood.day : mood.bulbC, opacity: 0.4, sizeAttenuation: true, ...addv }));
  dust.frustumCulled = false; dust.userData.noCollide = dust.userData.noPick = true; dust.renderOrder = 4;
  group.add(dust);

  // ---- colliders ----
  // The set is a handful of merged meshes, and the engine sizes a collider
  // from each mesh's own box — so it gets plain hidden boxes instead.
  const hidden = new THREE.MeshBasicMaterial(), proxies = [];
  const proxy = (b, h) => {
    const y1 = Math.max(b.y1, h || -9), m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, y1 - b.y0, b.z1 - b.z0), hidden);
    m.position.set((b.x0 + b.x1) / 2, (b.y0 + y1) / 2, (b.z0 + b.z1) / 2);
    m.visible = false; m.userData.noPick = true;
    group.add(m); proxies.push(m);
    return m;
  };
  for (const b of solids) proxy(b, b.near ? FLOOR + 0.32 : 0);
  const T = 0.3, lid = { x0: ROOM.x0 - T, x1: ROOM.x1 + T, z0: ROOM.z0 - T, z1: ROOM.z1 };
  const walls = [
    proxy({ ...lid, x1: ROOM.x0, y0: FLOOR, y1: ROOM.ceilY }), proxy({ ...lid, x0: ROOM.x1, y0: FLOOR, y1: ROOM.ceilY }),
    proxy({ ...lid, z1: ROOM.z0, y0: FLOOR, y1: ROOM.ceilY }), proxy({ ...lid, y0: ROOM.ceilY, y1: ROOM.ceilY + T }),
  ];
  walls.forEach((m) => { m.userData.noCollide = true; });

  let dropT = 2 + r() * 4;
  return {
    group, room: ROOM, pier: PIER, solids, standTop, sunny,
    // What a third-person camera may not pass: walls, ceiling, the cross wall.
    blockers: proxies.filter((m, i) => i >= solids.length || solids[i].wall),
    lamp, bulbMat, spot, point, hemi, blob,
    onBrush: null,   // (x, y, z) → a thread has just parted across your face
    // `eye`: where your head is; `slow`: reduced motion, so nothing scurries.
    tick(t, d, eye, slow) {
      for (let i = 0; i < nDust; i++) {
        const v = dVel[i];
        dPos[i * 3] += v[0] * d + Math.sin(t + v[3]) * 0.03 * d;
        dPos[i * 3 + 1] += v[1] * d;
        dPos[i * 3 + 2] += v[2] * d + Math.cos(t * 0.9 + v[3]) * 0.03 * d;
        if (dPos[i * 3 + 1] < FLOOR + 0.03) spawn(i);
      }
      dAttr.needsUpdate = true;
      uni.uBounce.value.copy(bounceC).multiplyScalar(spot.intensity / mood.spotI);
      uT.value = t;
      if (!eye) return;
      uEye.value.set(eye.x, eye.y, eye.z);
      let wrote = false;
      crossers.forEach((c, i) => {
        if (c.cut < 0) {
          const s = clamp01(((eye.x - c.a.x) * (c.b.x - c.a.x) + (eye.z - c.a.z) * (c.b.z - c.a.z)) / ((c.b.x - c.a.x) ** 2 + (c.b.z - c.a.z) ** 2));
          crossAt(c, s, _a);
          if (Math.hypot(_a.x - eye.x, _a.z - eye.z) > 0.09 || Math.abs(_a.y - eye.y) > 0.3) return;
          c.cut = s; c.t = 0;
          if (this.onBrush) this.onBrush(_a.x, _a.y, _a.z);
        }
        if (c.t < 9) { c.t += d; writeCross(c, i); wrote = true; }
      });
      if (dropper) {
        // Down a little, stop, down a little, back up: never the whole way.
        dropT += d;
        const k = dropT % 46, y = mix(dropper.y0, dropper.y1, k < 24 ? smooth(0, 1, (Math.floor(k / 6) + smooth(0, 0.6, (k % 6) / 6)) / 4) : k < 32 ? 1 : 1 - smooth(32, 46, k));
        dropper.p.set(dropper.drop.x + Math.sin(t * 0.6) * 0.012, y, dropper.drop.z + Math.cos(t * 0.5) * 0.01);
        const o = crossers.length * NC * 6; cPos.set([dropper.drop.x, J, dropper.drop.z, dropper.p.x, y + 0.012, dropper.p.z], o);
        light(dropper.p, 1.3).forEach((q, e) => { cCol[o + e] = cCol[o + 3 + e] = q; });
        wrote = true;
      }
      if (wrote) { cAttr.needsUpdate = cTint.needsUpdate = true; }
      let moved = !!dropper;
      for (const o of others) {
        if (!o.hole) continue;
        const near = Math.hypot(eye.x - o.out.x, eye.z - o.out.z) < o.near;
        o.away = near ? 0 : o.away + d;
        const want = near ? 1 : o.away > 7 ? 0 : o.hide > 0.5 ? 1 : 0;
        if (Math.abs(want - o.hide) < 0.001) continue;
        o.hide += Math.max(-d * 0.5, Math.min(d * (slow ? 1.2 : 7), want - o.hide));
        o.p.lerpVectors(o.out, o.hole, smooth(0, 1, o.hide)); moved = true;
      }
      if (moved && crowd) { others.forEach((o, i) => { if (o.hole || o.drop) crowd.setMatrixAt(i, _mm.compose(o.p, o.q, _s.setScalar(o.s * (o.hole ? 1 - 0.5 * o.hide : 1)))); }); crowd.instanceMatrix.needsUpdate = true; }
    },
    dispose() {
      if (group.parent) group.parent.remove(group);
      group.traverse((o) => {
        if (o.isLight) { if (o.map) o.map.dispose(); if (o.dispose) o.dispose(); }
        if (o.isInstancedMesh) o.dispose();
        if (o.geometry) o.geometry.dispose();
        if (o.material) { for (const k in o.material) { const v = o.material[k]; if (v && v.isTexture) v.dispose(); } o.material.dispose(); }
      });
      uni.uNoise.value.dispose();
    },
  };
}

// Everything painted here, a sheet at a time, for whoever wants it done before
// the first visit rather than all at once inside it (main.js).
const warmCellar = (rung) => [noise, makeStone, makeFlags, makeWood, makeWeave, makeSilk, makeShaft, makeSoft, ...(rung === 0 ? [makePanes] : [])];

export { buildCellar, warmCellar, ROOM as CELLAR_ROOM, PIER as CELLAR_PIER };
