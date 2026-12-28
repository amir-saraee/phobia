// The valley by day: the one place in the game with nothing in it to be
// afraid of. A square with a fountain, the houses of the people in the story,
// a garden, a sheep field, paths between them and hills all round. You walk
// about in it (realms/valley.js); the nine trials are somewhere else.
//
// Everything stands where LAYOUT says; realms/valley.js reads the same table.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SKY_FRAG, FRONT_NORMAL, KEEP_ALPHA, baked, bakeNoise, canvas, finish, dirOf, vnoise } from "./yard.js";
import { Leaves, limb, bench, bakeLawn, makeGravel, bakeLeaves, bakeBlades, bakeFarTrees, IRON, SLAT, SLAT2 } from "./park.js";
import { FLOOR, clamp01, mix, smooth, isLow, nz, noise as kitNoise, rng, bakedOnce, surface, makeWood, at, box, lathe, cyl, ball, rod, bar, Room } from "./room-kit.js";
import { sceneQuality } from "./renderer.js";

const col = (h) => new THREE.Color(h);

// ---------- Where everything is ----------
// x to the right, z towards you as you come down the road. `face`: which way
// a house looks: s (towards the road), n, e, w.
const LAYOUT = {
  spawn: { x: 0.4, z: 21.5 },
  bounds: { minX: -31, maxX: 31, minZ: -33, maxZ: 25.5 },
  square: { x: 0, z: -2, r: 8.4 },
  fountain: { x: 0, z: -2, r: 1.55 },
  sign: { x: 3.1, z: 7.6 },
  hooks: { x: -9, z: -14.05, y: 1.18, gap: 0.52 },
  houses: {
    mira: { x: -9, z: -17, w: 6.4, d: 4.6, face: "s", h: 2.7, wall: 0xe9dfc9, roof: 0x8a5a44, door: 0x3f7a4c, porch: 1 },
    mahin: { x: -15, z: -4, w: 5.4, d: 4.2, face: "e", h: 2.7, wall: 0xf1ead9, roof: 0x7d5a4a, door: 0x4a4f7c },
    leyla: { x: 15, z: -4, w: 5.8, d: 4.4, face: "w", h: 2.8, wall: 0xdfe6e4, roof: 0x94604a, door: 0x2f6da8 },
    red: { x: 18.5, z: -20, w: 5.2, d: 4.2, face: "w", h: 2.6, wall: 0xeadcc2, roof: 0x7c5242, door: 0xb23a30 },
    yellow: { x: -20.5, z: -15, w: 5.0, d: 4.2, face: "e", h: 2.6, wall: 0xe4dccb, roof: 0x86604e, door: 0xe0a92e },
    white: { x: -10.5, z: 17, w: 4.8, d: 4.0, face: "e", h: 2.6, wall: 0xc9b79a, roof: 0x805646, door: 0xf4f1e8 },
    orange: { x: 23.5, z: -8.5, w: 4.8, d: 4.0, face: "w", h: 2.6, wall: 0xe8e2d2, roof: 0x8a5c48, door: 0xd8702a },
  },
  forge: { x: 9.5, z: -17, w: 6.0, d: 4.4 },
  beds: [[-20.2, 8.2], [-17.2, 8.2], [-20.2, 11.4], [-17.2, 11.4], [-18.7, 14.4]],
  quince: { x: -25.6, z: 4.4 },
  bells: { x: -3.6, z: -24.6, gap: 0.46, y: 0.18 },
  wall: { x: 5.4, z: -29.4, w: 3.4 },
  kick: { x: 5.4, z: -22.4 },
  pen: { x0: 23.6, x1: 29.6, z0: 5.2, z1: 11.2, gate: [7.0, 9.4] },
  field: { x0: 13.4, x1: 29.8, z0: 5.0, z1: 23.4 },
  table: { x: 10.4, z: -0.6 },
  easel: { x: 6.6, z: 11.6 },
  lamps: [[-1.9, 14.6], [6.7, 4.3], [-6.8, 4.2], [-6.6, -9.0], [6.4, -9.4], [-2.2, -19.4], [-13.4, 5.6], [14.2, -12.2]],
  mint: [[-13.3, 11.0], [-13.6, 14.8], [-22.8, 13.2], [-15.0, 16.6], [-22.6, 7.6]],
  milestone: { x: -2.7, z: 23.6 },
  gatebox: { x: 2.7, z: 23.3 },
};
const DIR = { s: [0, 1, 0], n: [0, -1, Math.PI], e: [1, 0, Math.PI / 2], w: [-1, 0, -Math.PI / 2] };
// Just outside a house's door.
const doorOf = (id, out = 0.9) => { const h = LAYOUT.houses[id], [dx, dz] = DIR[h.face]; return { x: h.x + dx * (h.d / 2 + out), z: h.z + dz * (h.d / 2 + out), dx, dz }; };
// Paths, said once: painted on the ground, and the far trees keep off them.
const PATHS = [
  [[0.2, 40], [0.6, 30], [0.3, 22], [-0.5, 14], [0, 6]],
  [[-5, -7.6], [-8, -11.5], [-9, -14]], [[5, -7.6], [8.4, -11], [9.4, -14.4]],
  [[-8, -3.4], [-12.6, -4]], [[8, -3], [12.6, -4]], [[8, -4], [14, -7], [21.2, -8.5]],
  [[-6.5, 3], [-12, 7.2], [-15.6, 9.8]], [[6.6, 3], [12, 6.6], [14.6, 9]], [[14.6, 9], [23.4, 8.2]],
  [[-1.2, -10], [-2.8, -17], [-3.6, -23.4]], [[1.6, -10], [4.6, -17], [5.4, -23]],
  [[-11, -11.6], [-15, -14], [-18, -15]], [[11, -12.6], [14, -18], [15.8, -20]],
  [[-0.4, 16], [-5, 17.2], [-8, 17]], [[-3.6, -23.4], [1, -24.6], [5.4, -23]], [[-12, 7.2], [-20, 4.6], [-25, 5.4]],
];

// ---------- Hours ----------
// Always a good day, never the same one twice running. `light`: degrees from
// straight ahead (right is positive) and height.
const DAY = { top: 0x2f6fb4, mid: 0x78aede, hz: 0xd3e4ec, gain: 1.0, cloud: 0xffffff, cloudShade: 0xc3d2de, cover: 0.92, glow: 0xfff2d8, glowI: 0.10, sun: 0, cloudAmt: 0.54, haze: 0.0036 };
const HOURS = [
  { ...DAY, id: "morning", key: 0xffedcf, keyI: 4.3, light: [-118, 40], hemiSky: 0xb7d2ec, hemiGnd: 0x7d8a50, hemiI: 2.5 },
  { ...DAY, id: "noon", key: 0xfff6e6, keyI: 4.6, light: [142, 56], hemiSky: 0xc4d9ec, hemiGnd: 0x82904f, hemiI: 2.7, cloudAmt: 0.6 },
  { ...DAY, id: "afternoon", key: 0xffe6c0, keyI: 4.4, light: [126, 38], hemiSky: 0xb9d2ea, hemiGnd: 0x84874c, hemiI: 2.6, hz: 0xefe6d2, mid: 0x8fb8da, cloudShade: 0xd9cfc4 },
];

// Flat as far as anyone walks; then the sides of the valley.
const land = (x, z) => {
  const dx = Math.max(0, Math.abs(x) - 33), dz = Math.max(0, -z - 35, z - 27), r = Math.hypot(dx, dz);
  if (!r) return 0;
  // (The road you came down by climbs out through a dip.)
  const dip = z > 27 ? 1 - 0.7 * Math.exp(-(x * x) / 90) : 1;
  return (smooth(0, 26, r) * ((vnoise(x * 0.04 + 7, z * 0.04 + 3) - 0.2) * 5) + Math.pow(r, 1.32) * 0.085 * (0.7 + vnoise(x * 0.016, z * 0.016) * 0.8)) * dip;
};

// ---------- Textures ----------
const MASK = 84, MASK_C = { x: 0, z: -4 };
// What the ground is, seen from above: red, a trodden path; green, the paved
// square; blue, dug earth.
function bakeMask() {
  const S = isLow() ? 512 : 1024, [c, g] = canvas(S, S), k = S / MASK, X = (x) => (x - MASK_C.x + MASK / 2) * k, Z = (z) => (z - MASK_C.z + MASK / 2) * k;
  g.fillStyle = "#000"; g.fillRect(0, 0, S, S); g.globalCompositeOperation = "lighter"; g.lineCap = g.lineJoin = "round";
  const soft = (style, w, draw) => { for (const [e, a] of [[1.24, 0.34], [1, 0.33], [0.78, 0.33]]) { g.globalAlpha = a; g.strokeStyle = g.fillStyle = style; g.lineWidth = w * e * k; draw(e); } g.globalAlpha = 1; };
  PATHS.forEach((P, i) => soft("#f00", i ? 1.5 : 2.6, () => {
    g.beginPath(); g.moveTo(X(P[0][0]), Z(P[0][1]));
    for (let j = 1; j < P.length; j++) { const [a, b] = P[j], n = P[j + 1]; if (n) g.quadraticCurveTo(X(a), Z(b), X((a + n[0]) / 2), Z((b + n[1]) / 2)); else g.lineTo(X(a), Z(b)); }
    g.stroke();
  }));
  // trodden in front of every door, round the wall, where the ball is kicked
  const spot = (x, z, r, style = "#f00") => { const q = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * k); q.addColorStop(0, style); q.addColorStop(0.6, style); q.addColorStop(1, "#000"); g.fillStyle = q; g.beginPath(); g.arc(X(x), Z(z), r * k, 0, 7); g.fill(); };
  for (const id in LAYOUT.houses) { const d = doorOf(id, 0.6); spot(d.x, d.z, 1.5); }
  spot(LAYOUT.kick.x, LAYOUT.kick.z, 1.8); spot(LAYOUT.wall.x, LAYOUT.wall.z + 1.2, 2.2); spot(LAYOUT.bells.x, LAYOUT.bells.z + 1.2, 1.8); spot(23.2, 8.2, 1.8); spot(LAYOUT.forge.x, LAYOUT.forge.z + 1.2, 3.4);
  g.globalCompositeOperation = "source-over";
  const S0 = LAYOUT.square; for (const [e, a] of [[1.015, 0.5], [1, 1]]) { g.globalAlpha = a; g.fillStyle = "#0f0"; g.beginPath(); g.arc(X(S0.x), Z(S0.z), S0.r * e * k, 0, 7); g.fill(); }
  const F = LAYOUT.forge; g.fillStyle = "#0f0"; g.fillRect(X(F.x - F.w / 2), Z(F.z - F.d / 2), F.w * k, F.d * k);
  g.globalAlpha = 1; g.fillStyle = "#00f"; for (const [x, z] of LAYOUT.beds) g.fillRect(X(x - 1.05), Z(z - 0.62), 2.1 * k, 1.24 * k);
  return finish(new THREE.CanvasTexture(c), false);
}
// Setts: rounded stones, a hand's breadth each. 1.6 m to the tile.
const makeSetts = bakedOnce((low) => {
  const n = 11, r = rng(12), T = Array.from({ length: n * n }, () => [r(), r(), r()]);
  return surface(low ? 256 : 512, 1.6, (u, v, o) => {
    const j = Math.floor(v * n) % n, uu = (u + (j & 1) * 0.5 / n + 1) % 1, i = Math.floor(uu * n) % n, R = T[j * n + i], a = uu * n - i - 0.5, b = v * n - j - 0.5;
    const d = Math.pow(Math.pow(Math.abs(a) * 2, 4) + Math.pow(Math.abs(b) * 2.1, 4), 0.25) + (nz(3, u * 3, v * 3) - 0.5) * 0.16, s = 1 - smooth(0.76, 0.98, d);
    const l = mix(0.32, 0.56 + (R[0] - 0.5) * 0.20 + (nz(3, u * 2, v * 2) - 0.5) * 0.18, s);
    o[0] = l * mix(0.96, 1.04 + R[1] * 0.04, s); o[1] = l * 0.98; o[2] = l * mix(0.80, 0.90 + R[2] * 0.06, s); o[3] = s * 0.006; o[4] = 0.9;
  });
});
// Clay tiles in rows, near white: the vertex colour is the clay. 1.2 m across.
const makeRoof = bakedOnce((low) => {
  const nx = 8, ny = 6, r = rng(77), T = Array.from({ length: nx * ny }, () => r());
  return surface(low ? 256 : 512, 1.2, (u, v, o) => {
    const j = Math.floor(v * ny) % ny, a0 = (u * nx + (j & 1) * 0.5 + nx) % nx, i = Math.floor(a0), a = a0 - i, b = v * ny - j, k = T[j * nx + i];
    const round = Math.sin(a * Math.PI), gap = smooth(0, 0.10, Math.min(a, 1 - a)), lap = smooth(0, 0.16, b);
    const l = (0.68 + k * 0.30) * mix(0.45, 1, gap) * mix(0.50, 1, lap) * (0.86 + 0.16 * nz(3, u * 2, v * 2)) + (nz(1, u, v) - 0.5) * 0.10;
    o[0] = l; o[1] = l * (0.96 - k * 0.05); o[2] = l * (0.92 - k * 0.05); o[3] = round * 0.012 + b * 0.012; o[4] = 0.86;
  });
});
// Limewash over old plaster: brushed, patched, near white.
const makeLime = bakedOnce((low) => surface(low ? 256 : 512, 2.2, (u, v, o) => {
  const a = nz(0, u, v), b = nz(3, u * 2, v * 5), c = nz(1, u * 2, v * 2), l = 0.93 + (b - 0.5) * 0.08 - smooth(0.62, 0.85, a) * 0.09 + (c - 0.5) * 0.05;
  o[0] = l; o[1] = l * 0.992; o[2] = l * 0.972; o[3] = c * 0.0016 + b * 0.0008; o[4] = 0.92;
}));
// Field stone.
const makeStone = bakedOnce((low) => {
  const n = 7, r = rng(5), P = Array.from({ length: n * n }, () => [r() * 0.7 + 0.15, r() * 0.7 + 0.15, r(), r()]);
  return surface(low ? 256 : 512, 1.4, (u, v, o) => {
    let d1 = 9, d2 = 9, w = 0; const x = u * n, y = v * n * 1.3 % n, i0 = Math.floor(x), j0 = Math.floor(y);
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = (i0 + i + n) % n, b = (j0 + j + n) % n, q = P[b * n + a], d = Math.hypot(i0 + i + q[0] - x, j0 + j + q[1] - y); if (d < d1) { d2 = d1; d1 = d; w = b * n + a; } else if (d < d2) d2 = d; }
    const s = smooth(0.03, 0.14, d2 - d1), k = P[w], l = mix(0.40, 0.60 + (k[2] - 0.5) * 0.24 + (nz(3, u * 2, v * 2) - 0.5) * 0.22, s);
    o[0] = l * 1.02; o[1] = l * (0.98 - k[3] * 0.02); o[2] = l * (0.90 + k[3] * 0.05); o[3] = s * 0.012; o[4] = 0.94;
  });
});
// The mountains round it, paler as they go back, snow on the last of them.
function bakeRange() {
  const W = isLow() ? 1024 : 2048, H = W / 8, [c, g] = canvas(W, H), im = g.createImageData(W, H), D = im.data;
  const R = [[0.30, 0.42, [0.74, 0.81, 0.87], 3, 0.9], [0.52, 0.24, [0.60, 0.70, 0.74], 5, 0.3], [0.70, 0.15, [0.46, 0.57, 0.50], 8, 0.7]];
  for (let x = 0; x < W; x++) {
    const u = x / W, T = R.map(([b, a, , f, s]) => (b - a * (nz(0, u * f / 3, s) * 0.62 + nz(1, u * f / 2, s + 0.3) * 0.28 + nz(3, u * f, s) * 0.10 - 0.30)) * H);
    for (let y = 0; y < H; y++) {
      const i = (y * W + x) * 4; let q = -1; for (let n = 0; n < 3; n++) if (y > T[n]) q = n;
      if (q < 0) continue;
      const [, , C] = R[q], deep = clamp01((y - T[q]) / (H * 0.4)), t = (nz(3, u * 6, y / H * 1.4) - 0.5) * (0.05 + q * 0.03) + (nz(1, u * 9 + y / H * 0.5, y / H) - 0.5) * 0.10;
      const snow = q === 0 ? (1 - smooth(0.0, 0.10 + 0.10 * nz(1, u * 8, 0.2), (y - T[0]) / H)) * 0.9 : 0;
      for (let e = 0; e < 3; e++) D[i + e] = clamp01(mix(mix(C[e] + t, 0.96, snow), [0.80, 0.87, 0.89][e], deep * 0.38)) * 255;
      D[i + 3] = 255 * clamp01(y - T[0]);
    }
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return finish(t, false);
}

const GROUND_HEAD = `#include <common>
varying vec3 vGW; uniform sampler2D uLawn, uGravel, uSetts, uNoise, uMask;`;
const GROUND_MAP = `
{
  vec2 w = vGW.xz;
  vec4 n = texture2D(uNoise, w * 0.07); float n2 = texture2D(uNoise, w * 0.55 + 0.3).r;
  vec3 T = texture2D(uLawn, w / 1.5).rgb;
#ifdef GROUND_FINE
  T = mix(T, texture2D(uLawn, mat2(0.79, -0.61, 0.61, 0.79) * w * 0.42 + 0.31).rgb, smoothstep(0.38, 0.62, n.g));
#endif
  T *= vec3(1.02, 1.0, 0.92) * (1.0 + (n.g - 0.5) * 0.44);
  T = mix(T, T * vec3(1.26, 1.10, 0.78), smoothstep(0.46, 0.80, n.r) * 0.6);
  T = mix(T, T * vec3(0.86, 0.94, 0.86), smoothstep(6.0, 26.0, vGW.y) * 0.8);
  vec2 q = (w - vec2(${MASK_C.x.toFixed(1)}, ${MASK_C.z.toFixed(1)})) / ${MASK.toFixed(1)} + 0.5;
  vec4 k = q.x > 0.002 && q.x < 0.998 && q.y > 0.002 && q.y < 0.998 ? texture2D(uMask, vec2(q.x, 1.0 - q.y)) : vec4(0.0);
  float path = smoothstep(0.34, 0.62, k.r + (n2 - 0.5) * 0.42), rim = smoothstep(0.08, 0.45, k.r) * (1.0 - path);
  vec3 G = texture2D(uGravel, w / 0.9).rgb * (0.78 + 0.34 * n.g) * vec3(0.80, 0.72, 0.60);
  T = mix(T * (1.0 - 0.20 * rim), G, path);
  T = mix(T, texture2D(uSetts, w / 1.6).rgb * (0.78 + 0.40 * n.g) * vec3(0.98, 0.95, 0.90), smoothstep(0.42, 0.58, k.g));
  T = mix(T, vec3(0.105, 0.070, 0.045) * (0.55 + 1.1 * n2), smoothstep(0.4, 0.6, k.b));
  diffuseColor.rgb = T;
}`;

// ---------- Houses ----------
// Built looking at +z, then turned. Plaster over a stone foot, a tiled roof, a
// painted door with a letter slot, shutters the colour of the door.
function house(K, id, h) {
  const [, , ry] = DIR[h.face], M = at(h.x, FLOOR, h.z, 0, ry), w = h.w / 2, d = h.d / 2, H = h.h;
  const put = (kind, g, c, m, o) => { if (m) g.applyMatrix4(m); return K.add(kind, g, c, M, o); };
  put("lime", box(h.w, H - 0.38, h.d, 0.02), h.wall, at(0, 0.38 + (H - 0.38) / 2, 0), { uv: 2.2, fine: true });
  put("stone", box(h.w + 0.12, 0.44, h.d + 0.12, 0.03), 0xb9b0a0, at(0, 0.22, 0), { uv: 1.4 });
  // gables and roof
  const rise = h.d * 0.40, over = 0.42, L = h.w + 0.7;
  { const s = new THREE.Shape([[-d, 0], [d, 0], [0, rise]].map((p) => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: h.w - 0.04, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(-w + 0.02, H, 0); put("lime", g, h.wall, null, { uv: 2.2, fine: true }); }
  const run = d + over, a = Math.atan2(rise, d), len = run / Math.cos(a);
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(L, 0.10, len, 1, 1, 1), U = g.attributes.uv, P = g.attributes.position;
    for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / 1.2, -P.getZ(i) * s / 1.2);
    put("roof", g, h.roof, at(0, H + rise - Math.sin(a) * len / 2 + 0.07, s * Math.cos(a) * len / 2, s * a), { vary: 0.06, fine: true });
  }
  put("roof", cyl(0.10, L, 9).rotateZ(Math.PI / 2), h.roof, at(L / 2, H + rise + 0.10, 0));
  put("stone", box(0.56, 1.25, 0.56, 0.03), 0xa79d8d, at(w * 0.55, H + rise * 0.72 + 0.3, -d * 0.35), { uv: 1.4 });
  // the door
  const dx = h.w > 5.5 ? -h.w * 0.12 : 0;
  put("wood", box(1.16, 2.16, 0.10, 0.01), 0xefe7d6, at(dx, 1.12, d + 0.02), { wood: true });
  put("wood", box(0.94, 2.02, 0.08, 0.01), h.door, at(dx, 1.05, d + 0.06), { wood: true });
  for (const [y, e] of [[1.55, 0.66], [0.52, 0.62]]) put("wood", box(0.66, e, 0.03, 0.012), h.door, at(dx, y, d + 0.10), { wood: true, vary: 0.05 });
  put("brass", box(0.26, 0.055, 0.02, 0.008), 0xc9a24a, at(dx, 1.03, d + 0.115)); put("brass", ball(0.032, 12), 0xc9a24a, at(dx + 0.36, 1.03, d + 0.14));
  put("stone", box(1.5, 0.14, 0.6, 0.02), 0xb9b0a0, at(dx, 0.07, d + 0.36), { uv: 1.4 });
  // windows, front and ends
  const win = (x, z, r, s = 1) => {
    const m = at(x, 1.52, z, 0, r), p = (kind, g, c, m2, o) => { g.applyMatrix4(m2); put(kind, g, c, m, o); };
    p("wood", box(1.02 * s, 1.14, 0.09, 0.008), 0xf0e9da, at(0, 0, 0), { wood: true }); p("pane", box(0.86 * s, 0.98, 0.02, 0.002), 0x5b7480, at(0, 0, 0.042));
    for (const e of [0]) p("wood", box(0.04, 1.0, 0.03, 0.004), 0xf0e9da, at(e, 0, 0.055)); p("wood", box(0.88 * s, 0.04, 0.03, 0.004), 0xf0e9da, at(0, 0.12, 0.055));
    p("stone", box(1.2 * s, 0.08, 0.22, 0.01), 0xc4bbaa, at(0, -0.62, 0.06));
    for (const e of [-1, 1]) p("wood", box(0.44, 1.12, 0.04, 0.008), h.door, at(e * (0.51 * s + 0.24), 0, 0.02), { wood: true, vary: 0.05 });
  };
  const wx = h.w > 5.5 ? h.w * 0.27 : h.w * 0.34;
  if (h.w > 5.5) win(wx, d + 0.02, 0); else { win(wx, d + 0.02, 0, 0.6); win(-wx, d + 0.02, 0, 0.6); }
  win(0, 0, 0); // (inside the walls: never seen, keeps the grain stream the same for every house)
  { const m = [[w + 0.02, Math.PI / 2], [-w - 0.02, -Math.PI / 2]]; for (const [x, r] of m) win(x, 0, r); }
  if (h.porch) {
    for (const s of [-1, 1]) put("wood", box(0.13, 2.36, 0.13, 0.01), 0x8a6a4a, at(s * (w - 0.1), 1.18, d + 1.05), { wood: true });
    put("wood", box(h.w + 0.1, 0.12, 0.14, 0.01), 0x8a6a4a, at(0, 2.38, d + 1.05), { wood: true });
    const g = new THREE.BoxGeometry(h.w + 0.5, 0.08, 1.5), U = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / 1.2, -P.getZ(i) / 1.2);
    put("roof", g, h.roof, at(0, 2.58, d + 0.66, 0.19), { fine: true });
  }
  const out = h.porch ? 0 : 0, cs = Math.abs(Math.round(Math.cos(ry))), hw = cs ? w : d, hd = cs ? d : w;
  K.solid(h.x - hw - 0.1, h.x + hw + 0.1, h.z - hd - 0.1, h.z + hd + 0.1 + out, FLOOR + H, { wall: true, shade: false });
}

// ---------- Build ----------
function build(scene, { renderer = null, visit = 0, calm = false, dress = 0 } = {}) {
  const M = HOURS[visit % HOURS.length], q = sceneQuality(), low = q === "low", high = q === "high", A = LAYOUT;
  const group = new THREE.Group(); group.name = "valley"; group.userData.noCollide = group.userData.noPick = true; scene.add(group);
  const owned = [], keep = (t) => { if (t) owned.push(t); return t; };
  const uTime = { value: 0 }, noise = keep(baked("noise", bakeNoise)), mask = keep(baked("valley-mask", bakeMask));
  const quiet = (m, shadow = false) => { m.castShadow = shadow; m.receiveShadow = false; m.userData.ssaoSkip = true; m.userData.noCollide = m.userData.noPick = true; m.frustumCulled = false; m.raycast = () => {}; return m; };

  // ---- light: one sun; its shadow goes where you go ----
  const lightDir = dirOf(M.light), key = new THREE.DirectionalLight(M.key, M.keyI), SPAN = low ? 13 : 20;
  key.castShadow = true; key.shadow.mapSize.setScalar(high ? 2048 : 1024); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -SPAN, right: SPAN, bottom: -SPAN, top: SPAN, near: 1, far: 90 }); key.shadow.camera.updateProjectionMatrix();
  scene.add(key, key.target);
  const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _c = new THREE.Vector3();
  const follow = (x, z) => {
    // (In whole texels, or every edge of every shadow crawls as you walk.)
    _y.set(0, 1, 0); _x.crossVectors(_y, lightDir).normalize(); _y.crossVectors(lightDir, _x);
    const s = SPAN * 2 / key.shadow.mapSize.x; _c.set(x, FLOOR, z);
    const a = _c.dot(_x), b = _c.dot(_y); _c.addScaledVector(_x, Math.round(a / s) * s - a).addScaledVector(_y, Math.round(b / s) * s - b);
    key.target.position.copy(_c); key.position.copy(_c).addScaledVector(lightDir, 45); key.target.updateMatrixWorld();
  };
  follow(A.spawn.x, A.spawn.z - 8);
  const hemi = new THREE.HemisphereLight(M.hemiSky, M.hemiGnd, M.hemiI); scene.add(hemi);
  scene.fog = new THREE.FogExp2(col(M.hz).multiplyScalar(0.94), M.haze); scene.background = scene.fog.color.clone();

  // ---- sky, mountains ----
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: col(M.top) }, uMid: { value: col(M.mid) }, uHz: { value: col(M.hz) }, uGlow: { value: col(M.glow) }, uDisc: { value: lightDir },
      uCloud: { value: col(M.cloud) }, uCloudShade: { value: col(M.cloudShade) }, uCloudAmt: { value: M.cloudAmt }, uCover: { value: M.cover },
      uGain: { value: M.gain }, uGlowI: { value: M.glowI }, uSun: { value: M.sun }, uTime, uDim: { value: 1 }, uNoise: { value: noise },
    },
    side: THREE.BackSide, depthWrite: false, fog: false, fragmentShader: SKY_FRAG,
    vertexShader: "varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }",
  });
  const sky = quiet(new THREE.Mesh(new THREE.SphereGeometry(20, 40, 24), skyMat)); sky.renderOrder = 5; group.add(sky);
  {
    const t = baked("valley-range", bakeRange); t.repeat.set(2, 1);
    const ring = quiet(new THREE.Mesh(new THREE.CylinderGeometry(300, 300, 110, 48, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, color: col(M.hz).lerp(col(0xffffff), 0.55) })));
    ring.position.y = FLOOR + 38; ring.renderOrder = 6; group.add(ring);
  }

  // ---- ground ----
  {
    const N = low ? 56 : 84, pos = [], idx = [], warp = (u) => 40 * u + 130 * u * u * u * u * u;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = warp(i / N * 2 - 1), z = warp(j / N * 2 - 1) - 4; pos.push(x, FLOOR + land(x, z), z); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * (N + 1) + i, s = p + N + 1; idx.push(p, s, p + 1, s, s + 1, p + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const gravel = makeGravel(), setts = makeSetts(); for (const s of [gravel, setts]) { keep(s.map); if (s.normal) s.normal.dispose(); }
    const U = { uLawn: { value: keep(baked("park-lawn", bakeLawn)) }, uGravel: { value: gravel.map }, uSetts: { value: setts.map }, uNoise: { value: noise }, uMask: { value: mask } };
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.25 }); mat.defines = { STANDARD: "" }; if (!low) mat.defines.GROUND_FINE = "";
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGW = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", GROUND_HEAD).replace("#include <map_fragment>", GROUND_MAP);
    };
    const ground = new THREE.Mesh(g, mat); ground.receiveShadow = true; ground.frustumCulled = false; ground.userData.noCollide = ground.userData.noPick = true; group.add(ground);
  }

  // ---- everything built ----
  const up = col(M.hemiSky).multiplyScalar(M.hemiI), dn = col(M.hemiGnd).multiplyScalar(M.hemiI * 0.8);
  const K = new Room({ name: "valley-things", shell: null, fill: { up: up.toArray(), down: dn.toArray() }, seed: 9 });
  group.add(K.group);
  for (const id in A.houses) house(K, id, A.houses[id]);
  // the fountain: two basins and a finial, water in both
  {
    const F = A.fountain, m = at(F.x, FLOOR, F.z);
    K.add("stone", lathe([[0, 0.02], [1.62, 0.02], [1.62, 0.10], [1.50, 0.14], [1.46, 0.46], [1.56, 0.50], [1.56, 0.58], [1.34, 0.58], [1.30, 0.50], [1.28, 0.16], [0, 0.16]], 40), 0xc9c1b1, m, { uv: 1.4, fine: true });
    K.add("stone", lathe([[0.30, 0.10], [0.24, 0.20], [0.16, 0.34], [0.15, 0.80], [0.22, 0.90], [0.58, 1.02], [0.64, 1.10], [0.58, 1.12], [0.50, 1.07], [0.16, 1.02], [0.10, 1.12], [0.08, 1.34], [0.13, 1.42], [0.06, 1.54], [0, 1.58]], 24), 0xc9c1b1, m, { fine: true });
    K.solid(F.x - 1.5, F.x + 1.5, F.z - 1.1, F.z + 1.1, FLOOR + 0.58, { shade: false }); K.solid(F.x - 1.1, F.x + 1.1, F.z - 1.5, F.z + 1.5, FLOOR + 0.58, { shade: false });
  }
  // the forge: a back wall, four posts and a roof; hearth, anvil, trough
  {
    const F = A.forge, M2 = at(F.x, FLOOR, F.z), put = (kind, g, c, m, o) => { g.applyMatrix4(m); K.add(kind, g, c, M2, o); }, w = F.w / 2, d = F.d / 2;
    put("stone", box(F.w, 2.5, 0.34, 0.03), 0xa99f8f, at(0, 1.25, -d), { uv: 1.4, fine: true }); put("stone", box(0.34, 2.5, F.d * 0.55, 0.03), 0xa99f8f, at(-w, 1.25, -d * 0.45), { uv: 1.4, fine: true });
    for (const s of [-1, 1]) put("wood", box(0.18, 2.5, 0.18, 0.012), 0x6f5238, at(s * w, 1.25, d), { wood: true }); put("wood", box(F.w + 0.3, 0.18, 0.18, 0.012), 0x6f5238, at(0, 2.5, d), { wood: true });
    const rf = new THREE.BoxGeometry(F.w + 0.9, 0.10, F.d + 1.1), U = rf.attributes.uv, P = rf.attributes.position; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / 1.2, -P.getZ(i) / 1.2);
    put("roof", rf, 0x6e5a50, at(0, 2.86, 0, 0.10), { fine: true });
    put("stone", box(1.7, 0.92, 1.1, 0.04), 0x8f8577, at(-1.3, 0.46, -1.35), { uv: 1.4 }); put("stone", box(1.3, 1.5, 0.7, 0.04), 0x8f8577, at(-1.3, 2.1, -1.62), { uv: 1.4 });
    put("glow", box(0.95, 0.10, 0.6, 0.03), 0xff7a2a, at(-1.3, 0.95, -1.2), { glow: 3.0 });
    put("wood", cyl(0.27, 0.56, 14), 0x6a5038, at(0.9, 0, -0.2)); put("iron", box(0.62, 0.17, 0.17, 0.03), 0x4a4d50, at(0.9, 0.74, -0.2)); put("iron", box(0.24, 0.13, 0.15, 0.02), 0x4a4d50, at(0.9, 0.61, -0.2)); put("iron", cyl(0.075, 0.30, 10, 0.004, 0.012).rotateZ(-Math.PI / 2), 0x4a4d50, at(1.2, 0.77, -0.2));
    put("wood", box(1.9, 0.06, 0.55, 0.01), 0x7d5f42, at(1.6, 0.88, -d + 0.5), { wood: true }); for (const s of [-1, 1]) put("wood", box(0.07, 0.86, 0.5, 0.008), 0x7d5f42, at(1.6 + s * 0.85, 0.43, -d + 0.5), { wood: true });
    for (let i = 0; i < 6; i++) put("iron", bar([0.75 + i * 0.3, 1.9, -d + 0.2], [0.75 + i * 0.3, 1.35 + (i % 3) * 0.12, -d + 0.2], 0.012), 0x55585a, at(0, 0, 0));
    K.solid(F.x - w, F.x + w, F.z - d - 0.2, F.z - d + 0.75, FLOOR + 2.4, { wall: true, shade: false }); K.solid(F.x - 2.2, F.x - 0.4, F.z - 1.95, F.z - 0.75, FLOOR + 0.95, { shade: false }); K.solid(F.x + 0.55, F.x + 1.4, F.z - 0.48, F.z + 0.08, FLOOR + 0.85, { shade: false });
    K.solid(F.x - w - 0.2, F.x - w + 0.2, F.z - d, F.z + 0.3, FLOOR + 2.4, { wall: true, shade: false });
  }
  // the post office's counter, under its window
  {
    const h = A.houses.mahin, x = h.x + h.d / 2 + 0.62, z = h.z + 1.75;
    K.add("wood", box(0.55, 0.96, 1.5, 0.012), 0x6c5a86, at(x, FLOOR + 0.48, z), { wood: true }); K.add("wood", box(0.70, 0.05, 1.66, 0.01), SLAT, at(x, FLOOR + 0.985, z), { wood: true });
    for (let i = 0; i < 3; i++) K.add("cloth", box(0.26, 0.05 + i * 0.05, 0.34, 0.01), [0xb99a6a, 0xcdb48a, 0xa8895c][i], at(x, FLOOR + 1.04 + i * 0.025, z - 0.5 + i * 0.48, 0, i * 0.3));
    K.solid(x - 0.35, x + 0.35, z - 0.83, z + 0.83, FLOOR + 1.0, { shade: false });
    // and the box at the top of the road, long unused
    const g = A.gatebox; K.add("wood", box(0.10, 1.15, 0.10, 0.008), 0x6a5038, at(g.x, FLOOR + 0.57, g.z), { wood: true }); K.add("iron", box(0.34, 0.42, 0.26, 0.03), 0x6d7a6c, at(g.x, FLOOR + 1.32, g.z)); K.add("iron", box(0.24, 0.03, 0.01, 0.004), 0x20241f, at(g.x, FLOOR + 1.42, g.z - 0.135));
  }
  // Leyla's table, laid for whoever comes: samovar, glasses, two benches
  {
    const T = A.table, y = FLOOR + 0.76;
    K.add("cloth", box(1.0, 0.04, 2.1, 0.01), 0xb8453c, at(T.x, y, T.z)); for (const s of [-1, 1]) { K.add("cloth", box(0.012, 0.26, 2.1, 0.004), 0xb8453c, at(T.x + s * 0.5, y - 0.12, T.z)); for (const e of [-1, 1]) K.add("wood", box(0.07, 0.74, 0.07, 0.006), SLAT2, at(T.x + s * 0.4, FLOOR + 0.37, T.z + e * 0.9), { wood: true }); }
    K.add("brass", lathe([[0, 0], [0.12, 0], [0.12, 0.02], [0.06, 0.06], [0.05, 0.12], [0.13, 0.20], [0.17, 0.32], [0.16, 0.46], [0.10, 0.52], [0.11, 0.55], [0.05, 0.58], [0.05, 0.64], [0.09, 0.66], [0.08, 0.74], [0.02, 0.78], [0, 0.80]], 20), 0xc79a4a, at(T.x, y + 0.02, T.z - 0.55));
    K.add("brass", rod([[0, 0.24, 0.14], [0, 0.23, 0.22], [0, 0.18, 0.23]], 0.012, 8, 6), 0xc79a4a, at(T.x, y + 0.02, T.z - 0.55));
    K.solid(T.x - 0.5, T.x + 0.5, T.z - 1.05, T.z + 1.05, FLOOR + 0.78, { near: 1 });
    for (const s of [-1, 1]) { K.add("wood", box(0.32, 0.045, 1.9, 0.008), SLAT, at(T.x + s * 0.92, FLOOR + 0.45, T.z), { wood: true }); for (const e of [-1, 1]) K.add("wood", box(0.28, 0.44, 0.06, 0.006), SLAT2, at(T.x + s * 0.92, FLOOR + 0.22, T.z + e * 0.75), { wood: true }); K.solid(T.x + s * 0.92 - 0.17, T.x + s * 0.92 + 0.17, T.z - 0.95, T.z + 0.95, FLOOR + 0.47, { near: 1, shade: false }); }
  }
  // the garden: a wattle edge to each bed, a low fence along the lane side
  for (const [x, z] of A.beds) { for (const s of [-1, 1]) { K.add("wood", box(2.2, 0.20, 0.06, 0.01), 0x7a5e42, at(x, FLOOR + 0.09, z + s * 0.64), { wood: true }); K.add("wood", box(0.06, 0.20, 1.3, 0.01), 0x7a5e42, at(x + s * 1.08, FLOOR + 0.09, z), { wood: true }); } K.solid(x - 1.0, x + 1.0, z - 0.55, z + 0.55, FLOOR + 0.30, { near: 1, shade: false }); }
  const fence = (x0, z0, x1, z1, c = 0x8b7355) => {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.6)), r = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i <= n; i++) K.add("wood", box(0.10, 1.12, 0.10, 0.01), c, at(mix(x0, x1, i / n), FLOOR + 0.54, mix(z0, z1, i / n), 0, i * 0.7), { wood: true, vary: 0.12 });
    for (const y of [0.42, 0.88]) for (let i = 0; i < n; i++) K.add("wood", box(l / n + 0.12, 0.10, 0.045, 0.008), c, at(mix(x0, x1, (i + 0.5) / n), FLOOR + y + (i % 2) * 0.015, mix(z0, z1, (i + 0.5) / n), 0, r, (i % 3 - 1) * 0.012), { wood: true, vary: 0.12 });
    K.solid(Math.min(x0, x1) - 0.08, Math.max(x0, x1) + 0.08, Math.min(z0, z1) - 0.08, Math.max(z0, z1) + 0.08, FLOOR + 1.0, { shade: false });
  };
  // the sheep field and the pen in its corner
  const P = A.pen, D = A.field;
  fence(P.x0, P.z0, P.x1, P.z0); fence(P.x1, P.z0, P.x1, D.z1); fence(P.x0, P.z1, P.x1, P.z1); fence(P.x0, P.z0, P.x0, P.gate[0]); fence(P.x0, P.gate[1], P.x0, P.z1);
  fence(D.x0, D.z1, P.x1, D.z1); fence(D.x0, 11.6, D.x0, D.z1);
  K.add("wood", box(1.5, 0.34, 0.45, 0.02), 0x7a5e42, at(27.6, FLOOR + 0.17, 5.9), { wood: true }); K.add("straw", box(1.36, 0.12, 0.34, 0.05), 0xcdb163, at(27.6, FLOOR + 0.36, 5.9));
  // bells on a rail, a stone wall for the tins, an easel, benches
  {
    const B = A.bells; for (const s of [-1, 1]) { K.add("wood", box(0.12, 1.9, 0.12, 0.01), 0x7d5f42, at(B.x + s * 1.35, FLOOR + 0.95, B.z), { wood: true }); K.add("wood", box(0.10, 0.10, 0.9, 0.01), 0x7d5f42, at(B.x + s * 1.35, FLOOR + 0.05, B.z), { wood: true }); }
    K.add("wood", box(3.0, 0.12, 0.14, 0.01), 0x7d5f42, at(B.x, FLOOR + 1.86, B.z), { wood: true }); K.solid(B.x - 1.45, B.x + 1.45, B.z - 0.18, B.z + 0.12, FLOOR + 1.5, { shade: false });
    const W = A.wall; K.add("stone", box(W.w, 0.86, 0.52, 0.06), 0xb3a998, at(W.x, FLOOR + 0.43, W.z), { uv: 1.4, fine: true }); K.solid(W.x - W.w / 2, W.x + W.w / 2, W.z - 0.26, W.z + 0.26, FLOOR + 0.86, { shade: false });
    K.add("wood", box(2.4, 0.03, 0.07, 0.004), 0xf2ead8, at(A.kick.x, FLOOR + 0.012, A.kick.z - 1.1), { wood: true });
    const E = A.easel; for (const [a, b] of [[-0.34, 0.02], [0.34, 0.02], [0, -0.52]]) K.add("wood", bar([E.x + a, FLOOR, E.z + b], [E.x + a * 0.2, FLOOR + 1.62, E.z - 0.14], 0.018), 0x8b6b49);
    K.add("wood", box(0.72, 0.03, 0.06, 0.006), 0x8b6b49, at(E.x, FLOOR + 0.82, E.z + 0.02), { wood: true }); K.add("cloth", box(0.64, 0.48, 0.02, 0.004), 0xf4efe2, at(E.x, FLOOR + 1.09, E.z - 0.02, -0.12)); K.solid(E.x - 0.34, E.x + 0.34, E.z - 0.5, E.z + 0.06, FLOOR + 1.3, { shade: false });
  }
  const seats = [[-5.6, 1.4, 2.2], [5.8, 1.0, -2.2], [-4.4, -7.4, 0.62], [4.6, -7.4, -0.62], [-11.8, -13.6, 0], [9.0, 12.6, Math.PI]];
  for (const [x, z, r] of seats) { bench(K, x, z, r, 1.5); const s = Math.abs(Math.sin(r)), c = Math.abs(Math.cos(r)), hx = 0.75 * c + 0.3 * s, hz = 0.75 * s + 0.3 * c; K.solid(x - hx, x + hx, z - hz, z + hz, FLOOR + 0.80, { tall: false, near: 1, shade: false }); }
  // the post of nine arms, the milestone
  {
    const S = A.sign; K.add("wood", box(0.15, 3.1, 0.15, 0.015), 0x6f5238, at(S.x, FLOOR + 1.55, S.z), { wood: true }); K.add("wood", lathe([[0.13, 0], [0.13, 0.03], [0, 0.17]], 4), 0x6f5238, at(S.x, FLOOR + 3.1, S.z, 0, Math.PI / 4));
    for (let i = 0; i < 9; i++) {
      const a = [-0.5, 0.45, -0.2, 0.75, -0.85, 0.15, 0.6, -0.65, 0.3][i], s = i % 2 ? 1 : -1, y = 2.92 - i * 0.215;
      const g = new THREE.ExtrudeGeometry(new THREE.Shape([[0.06, -0.08], [0.86, -0.08], [1.0, 0], [0.86, 0.08], [0.06, 0.08]].map((p) => new THREE.Vector2(...p))), { depth: 0.03, bevelEnabled: false });
      K.add("wood", g, [0xd9c29a, 0xcdb489, 0xe0cba6][i % 3], at(S.x, FLOOR + y, S.z, 0, (s > 0 ? 0 : Math.PI) + a * 0.6), { wood: true, vary: 0.08 });
    }
    K.solid(S.x - 0.12, S.x + 0.12, S.z - 0.12, S.z + 0.12, FLOOR + 2.5, { shade: false });
    const Q = A.milestone, g = box(0.46, 0.92, 0.26, 0.09); K.add("stone", g, 0xbab2a4, at(Q.x, FLOOR + 0.40, Q.z, -0.05, 0.25, 0.04), { uv: 1.4, fine: true }); K.solid(Q.x - 0.26, Q.x + 0.26, Q.z - 0.2, Q.z + 0.2, FLOOR + 0.9, { shade: false });
  }
  // the lane's stone walls, at the top
  for (const s of [-1, 1]) { K.add("stone", box(0.5, 0.8, 7.2, 0.08), 0xada392, at(s * 4.3, FLOOR + 0.38, 22.6), { uv: 1.4, fine: true }); K.solid(s * 4.3 - 0.25, s * 4.3 + 0.25, 19, 26.2, FLOOR + 0.78, { shade: false }); }
  // the path lamps: an iron post, the lamp itself is alive (realms/valley.js)
  for (const [x, z] of A.lamps) {
    K.add("iron", lathe([[0, 0], [0.10, 0], [0.10, 0.08], [0.06, 0.13], [0.045, 0.5], [0.034, 0.9], [0.030, 1.62], [0.05, 1.65], [0.03, 1.68], [0.02, 1.70]], 12), IRON, at(x, FLOOR, z)); K.solid(x - 0.08, x + 0.08, z - 0.08, z + 0.08, FLOOR + 1.6, { shade: false });
  }

  // ---- trees, shrubs ----
  const L = new Leaves(low), GREEN = [0xffffff, 0xe9f4c8, 0xd6eec0, 0xfaf3c0, 0xe2f0d2], trunks = [];
  const tree = (x, z, h, R, seed, n = 260, hue = 0, flower = null, flowers = 0) => {
    const y = FLOOR + land(x, z), r = rng(seed), top = y + h * 0.62, r0 = 0.12 + h * 0.022, lx = (r() - 0.5) * 0.5, lz = (r() - 0.5) * 0.5;
    K.add("bark", limb([[x, y - 0.15, z], [x + lx * 0.2, y + h * 0.12, z + lz * 0.2], [x + lx * 0.6, y + h * 0.36, z + lz * 0.6], [x + lx, top, z + lz]], (t) => r0 * (1 + 0.75 * Math.pow(1 - t, 9)) * mix(1, 0.45, t), { sides: 12, seg: 10, seed, rough: 0.12 }), 0x7d6b58);
    for (let i = 0; i < (low ? 2 : 4); i++) { const a = i * 2.4 + r(), y0 = y + h * (0.30 + 0.05 * i), e = R * (0.55 + r() * 0.2); K.add("bark", limb([[x + lx * 0.5, y0, z + lz * 0.5], [x + Math.cos(a) * e * 0.45, y0 + h * 0.13, z + Math.sin(a) * e * 0.45], [x + Math.cos(a) * e, y0 + h * 0.24, z + Math.sin(a) * e]], (t) => r0 * mix(0.46, 0.13, t), { sides: 7, seg: 5, seed: seed + i, rough: 0.08 }), 0x7d6b58); }
    L.crown(x + lx, y + h * 0.68, z + lz, R, h * 0.36, { seed, n, size: R * 0.46, hue: GREEN[hue], flower, flowers });
    K.solid(x - r0 - 0.08, x + r0 + 0.08, z - r0 - 0.08, z + r0 + 0.08, FLOOR + 2.4, { wall: true, shade: false }); trunks.push([x, z]);
  };
  tree(-6.9, 8.6, 8.4, 3.2, 21, 300, 1); tree(11.6, 16.6, 9.0, 3.5, 33, 300, 0); tree(-26.4, 4.2, 5.2, 2.5, 45, 260, 3, 0xf2c4d6, 0.4); tree(1.6, -29.6, 9.2, 3.6, 57, 280, 2); tree(-14.6, -22.6, 8.8, 3.4, 69, 280, 4); tree(27.2, -17, 9.4, 3.8, 81, 260, 0);
  tree(-27.6, -8.6, 9.2, 3.7, 93, 260, 2); tree(20.2, 1.4, 7.6, 3.0, 105, 240, 1); tree(-20.4, 20.4, 8.6, 3.4, 117, 260, 0); tree(15.6, -28.4, 8.8, 3.5, 129, 240, 3);
  if (!low) { tree(-24.4, 11.8, 4.2, 1.9, 141, 170, 3, 0xffffff, 0.3); tree(-24.8, 16.6, 4.4, 2.0, 153, 170, 1, 0xf2c4d6, 0.3); }
  {
    const r = rng(17), PETAL = [0xf2c4d6, 0xffffff, 0xe99aa8, 0xf6d96b, 0xb9a2e0, 0xd8705a];
    const bush = (x, z, k = r(), f = 0.3) => { const h = 0.42 + k * 0.5; L.crown(x, FLOOR + h * 0.5, z, 0.5 + r() * 0.3, h, { seed: 200 + L.p.length % 997, n: 44, size: 0.42, boughs: 5, hue: GREEN[Math.floor(r() * 5)], flower: PETAL[Math.floor(r() * 6)], flowers: f }); };
    for (const id in A.houses) { const h = A.houses[id], [dx, dz] = DIR[h.face], n = low ? 3 : 5; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const u = h.w / 2 * (0.52 + 0.5 * i / n), v = h.d / 2 + 0.42; if (h.porch) continue; bush(h.x + dx * v + dz * u * s, h.z + dz * v + dx * u * s, r() * 0.5, 0.4); } }
    for (let i = 0; i < (low ? 16 : 34); i++) { const s = i % 2 ? 1 : -1, z = 26 - i * 0.9; if (z < 9 || (s < 0 && z > 13.6 && z < 19.8) || Math.abs(z - 14.6) < 0.8) continue; bush(s * (2.3 + r() * 0.7) + (s > 0 ? 0.4 : -0.6), z, r() * 0.5, 0.35); }
    // along the back of the walk, and behind the bells
    for (let i = 0; i < (low ? 20 : 44); i++) { const a = i / 44; bush(-29 + a * 58 + (r() - 0.5), -32.6 - r() * 1.4, 0.5 + r() * 0.8, 0.16); }
    // the square's tubs of flowers: more of them as the valley is looked after
    const tubs = Math.min(8, 2 + dress);
    for (let i = 0; i < tubs; i++) { const a = [0.35, 2.2, 3.7, 5.4, 1.25, 2.85, 4.55, 6.0][i], x = A.square.x + Math.cos(a) * 7.4, z = A.square.z + Math.sin(a) * 7.4; if (Math.hypot(x - A.sign.x, z - A.sign.z) < 1.4) continue; K.add("wood", cyl(0.36, 0.42, 14, 0.01, 0.42), 0x7a5e42, at(x, FLOOR, z)); K.solid(x - 0.36, x + 0.36, z - 0.36, z + 0.36, FLOOR + 0.45, { near: 1 }); L.crown(x, FLOOR + 0.62, z, 0.44, 0.30, { seed: 900 + i, n: 60, size: 0.30, boughs: 5, hue: GREEN[i % 5], flower: PETAL[i % 6], flowers: 0.6 }); }
  }
  // bunting over the square, once the valley has something to be glad about
  if (dress >= 3) {
    const C = [0xd8705a, 0xf6d96b, 0x6fae9c, 0xf4efe2, 0x7c8fc4], ring = 6, pole = [];
    for (let i = 0; i < ring; i++) { const a = i / ring * 6.2832 + 0.5; pole.push([A.square.x + Math.cos(a) * 8.0, A.square.z + Math.sin(a) * 8.0]); K.add("wood", cyl(0.045, 3.3, 8), 0x8b6b49, at(pole[i][0], FLOOR, pole[i][1])); K.solid(pole[i][0] - 0.06, pole[i][0] + 0.06, pole[i][1] - 0.06, pole[i][1] + 0.06, FLOOR + 2, { shade: false }); }
    for (let i = 0; i < ring; i++) {
      const [x0, z0] = pole[i], [x1, z1] = pole[(i + 1) % ring], ry = Math.atan2(-(z1 - z0), x1 - x0), y = (t) => FLOOR + 3.24 - Math.sin(t * Math.PI) * 0.55; K.add("cloth", rod([0, 0.25, 0.5, 0.75, 1].map((t) => [mix(x0, x1, t), y(t), mix(z0, z1, t)]), 0.008, 16, 4), 0xe9e2d0);
      for (let j = 0; j < 14; j++) { const t = (j + 0.5) / 14, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, -0.30, 0.02], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); K.add("flag", g, C[(i * 14 + j) % 5], at(mix(x0, x1, t), y(t), mix(z0, z1, t), 0, ry), { glow: 0.5 }); }
    }
  }
  const leafRes = low ? 128 : 256, leafMat = new THREE.MeshLambertMaterial({ map: keep(baked("park-leaves", bakeLeaves)), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide });
  leafMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
{ float h = clamp((position.y + 1.0) * 0.25, 0.0, 1.0); transformed.xz += h * ${calm ? "0.0" : "0.045"} * vec2(sin(uTime * 1.1 + position.x * 0.7 + position.z * 0.4) + 0.5 * sin(uTime * 2.7 + position.y * 2.1), cos(uTime * 0.9 + position.x * 0.5)); }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL).replace("#include <alphatest_fragment>", KEEP_ALPHA([leafRes * 2, leafRes]))
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\nreflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.05, 0.55) * directionalLights[0].color * 0.055;\n#endif");
  };
  group.add(quiet(L.mesh(leafMat), true));

  // ---- woods up the sides ----
  {
    const res = high ? 384 : 192, card = new THREE.PlaneGeometry(1, 1); card.translate(0, 0.5, 0);
    { const n = card.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.86, 0.5); }
    const mat = new THREE.MeshLambertMaterial({ map: keep(baked("park-trees", bakeFarTrees)), alphaTest: 0.40, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aTile;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.98 + 0.01 + aTile) * 0.25, uv.y * 0.99);")
        .replace("#include <begin_vertex>", "vec2 tc = normalize(cameraPosition.xz - instanceMatrix[3].xz);\nvec3 transformed = vec3(position.x * tc.y, position.y, -position.x * tc.x);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL).replace("#include <alphatest_fragment>", KEEP_ALPHA([res * 4, res]));
    };
    const R = rng(23), T = [], want = low ? 110 : 260;
    for (let tries = 0; T.length < want && tries < 9000; tries++) {
      const a = R() * 6.2832, r = 38 + Math.pow(R(), 0.8) * 100, x = Math.sin(a) * r, z = -4 - Math.cos(a) * r * 0.95;
      if (Math.abs(x) < 34 && z > -37 && z < 30) continue;
      if (z > 0 && Math.abs(x) < 6) continue;                            // the road
      if (vnoise(x * 0.03 + 5, z * 0.03) < 0.40) continue;               // clearings
      const gap = r < 60 ? 3.4 : 2.6; if (T.some((o) => Math.abs(o[0] - x) < gap && Math.abs(o[1] - z) < gap)) continue;
      T.push([x, z, 7 + R() * 5, Math.floor(R() * 4)]);
    }
    const im = new THREE.InstancedMesh(card, mat, T.length), m = new THREE.Matrix4(), c = new THREE.Color(), tile = new Float32Array(T.length);
    T.forEach(([x, z, h, f], i) => { const w = h * (f === 1 ? 0.86 : 1.05) * (R() < 0.5 ? -1 : 1); m.makeScale(w, h, w).setPosition(x, FLOOR + land(x, z) - 0.12, z); im.setMatrixAt(i, m); const k = 0.9 + R() * 0.4; im.setColorAt(i, c.setRGB(k * (0.96 + R() * 0.16), k, k * 0.90)); tile[i] = f; });
    card.setAttribute("aTile", new THREE.InstancedBufferAttribute(tile, 1)); group.add(quiet(im));
  }

  // ---- grass, wherever you are ----
  // One patch of it goes along with the eye; every blade keeps its place in
  // the world, and none stands on a path (the mask says).
  const uEye = { value: new THREE.Vector3() };
  if (!low) {
    const S = 26, quad = (ry) => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); g.rotateY(ry); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; };
    const geo = mergeGeometries([quad(0.2), quad(0.2 + Math.PI / 2)], false), R = rng(77), n = high ? 11000 : 5200, tile = new Float32Array(n);
    const mat = new THREE.MeshLambertMaterial({ map: keep(baked("park-blades", bakeBlades)), alphaTest: 0.40, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uEye = uEye; sh.uniforms.uMask = { value: mask }; sh.uniforms.uNoise = { value: noise };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aTile; uniform vec3 uEye; uniform sampler2D uMask, uNoise;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.94 + 0.03 + aTile) * 0.5, uv.y * 0.97);")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
vec2 home = instanceMatrix[3].xz, go = home + ${S.toFixed(1)} * floor((uEye.xz - home) / ${S.toFixed(1)} + 0.5);
vec2 mq = (go - vec2(${MASK_C.x.toFixed(1)}, ${MASK_C.z.toFixed(1)})) / ${MASK.toFixed(1)} + 0.5; vec4 mk = texture2D(uMask, vec2(mq.x, 1.0 - mq.y));
float tall = 1.0 - smoothstep(0.10, 0.34, max(mk.r, max(mk.g, mk.b)));
tall *= 1.0 - smoothstep(${(S * 0.36).toFixed(1)}, ${(S * 0.49).toFixed(1)}, distance(go, uEye.xz));
tall *= 0.55 + 0.9 * texture2D(uNoise, go * 0.07).g;
transformed *= tall;`)
        .replace("#include <project_vertex>", `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0); mvPosition.xz += go - home; if (tall < 0.05) mvPosition.y -= 1.0; mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL).replace("#include <alphatest_fragment>", KEEP_ALPHA([256, 128]));
    };
    const im = new THREE.InstancedMesh(geo, mat, n), m = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const d = R() < 0.05 ? 1 : 0, k = 0.8 + R() * 0.28, w = d ? 0.09 : 0.09 + R() * 0.07; qt.setFromEuler(e.set((R() - 0.5) * 0.5, R() * 6.2832, (R() - 0.5) * 0.5)); im.setMatrixAt(i, m.compose(new THREE.Vector3((R() - 0.5) * S, FLOOR - 0.004, (R() - 0.5) * S), qt, new THREE.Vector3(w, d ? 0.13 : 0.06 + R() * 0.08, w))); im.setColorAt(i, c.setRGB(k, k * 0.96, k * 0.9)); tile[i] = d; }
    geo.setAttribute("aTile", new THREE.InstancedBufferAttribute(tile, 1)); quiet(im); group.add(im);
  }

  // ---- light from this very sky ----
  let envTex = null;
  if (renderer) {
    try {
      const gen = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), dome = new THREE.Mesh(sky.geometry, skyMat), disc = new THREE.Mesh(new THREE.CircleGeometry(18, 24), new THREE.MeshBasicMaterial({ color: 0x5c7236 }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = -1.4; es.add(dome, disc);
      envTex = gen.fromScene(es, 0.03, 0.1, 100).texture; disc.geometry.dispose(); disc.material.dispose(); gen.dispose(); scene.environment = envTex;
    } catch (e) { console.warn("[valley] environment:", e); }
  }

  const lime = makeLime(), roof = makeRoof(), stone = makeStone();
  const meshes = K.finish({
    wood: { material: K.mat({ map: makeWood().map, roughness: 0.8 }, { gloss: 0.25 }), cast: true },
    lime: { material: K.mat({ map: lime.map, normalMap: low ? null : lime.normal, roughness: 0.95 }, { gloss: 0.1 }), cast: true },
    roof: { material: K.mat({ map: roof.map, normalMap: low ? null : roof.normal, roughness: 0.9 }, { gloss: 0.15 }), cast: true },
    stone: { material: K.mat({ map: stone.map, normalMap: low ? null : stone.normal, roughness: 0.95 }, { gloss: 0.1 }), cast: true },
    iron: { material: K.mat({ roughness: 0.42, metalness: 0.15 }, { gloss: 0.7 }), cast: true },
    brass: { material: K.mat({ roughness: 0.28, metalness: 0.5 }, { gloss: 1.2 }), cast: false },
    pane: { material: K.mat({ roughness: 0.12 }, { gloss: 1.4 }), cast: false },
    cloth: { material: K.mat({ roughness: 0.95 }, { gloss: 0.1, detail: 0.5 }), cast: true },
    flag: { material: K.mat({ roughness: 0.95, side: THREE.DoubleSide }, { gloss: 0.1, noShade: true }), cast: false },
    straw: { material: K.mat({ roughness: 1 }, { gloss: 0.05, detail: 1.6 }), cast: false },
    glow: { material: K.mat({ roughness: 1 }, { gloss: 0 }), cast: false },
    bark: { material: K.mat({ roughness: 0.95 }, { gloss: 0.1, detail: 0.9 }), cast: true },
  });
  for (const k in meshes) { meshes[k].userData.noPick = true; meshes[k].frustumCulled = false; }
  const blockers = K.colliders();

  // ---- the fountain's water ----
  const water = new THREE.MeshStandardMaterial({ color: 0x7fb0b8, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.72, envMapIntensity: 1.1 });
  for (const [r, y] of [[1.30, 0.44], [0.52, 1.085]]) { const m = quiet(new THREE.Mesh(new THREE.CircleGeometry(r, 32), water)); m.rotation.x = -Math.PI / 2; m.position.set(A.fountain.x, FLOOR + y, A.fountain.z); group.add(m); }
  const drops = quiet(new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 6, 4), new THREE.MeshStandardMaterial({ color: 0xdff1f5, roughness: 0.1, transparent: true, opacity: 0.75 }), low ? 40 : 110));
  group.add(drops);
  const _m = new THREE.Matrix4(), N = drops.count;
  const spill = (t) => {
    for (let i = 0; i < N; i++) { const a = (i % 8) / 8 * 6.2832 + (i * 0.013), u = (t * 1.5 + i * 0.6180) % 1, r = 0.60 + u * 0.30, y = 1.09 - 0.66 * u * u; _m.makeScale(1, 1.6 + u * 2.2, 1).setPosition(A.fountain.x + Math.cos(a) * r, FLOOR + y, A.fountain.z + Math.sin(a) * r); drops.setMatrixAt(i, _m); }
    drops.instanceMatrix.needsUpdate = true;
  };
  spill(0);

  return {
    hour: M.id, group, key, hemi, blockers, trunks, seats, uTime,
    update(t, x, z, eye) { uTime.value = t; follow(x, z); if (eye) uEye.value.copy(eye); spill(calm ? t * 0.5 : t); },
    dispose() { if (envTex) { if (scene.environment === envTex) scene.environment = null; envTex.dispose(); envTex = null; } owned.forEach((t) => t.dispose()); owned.length = 0; },
  };
}

const warm = () => [
  () => baked("noise", bakeNoise), kitNoise, makeGravel, makeSetts, makeRoof, makeLime, makeStone, makeWood,
  () => baked("valley-mask", bakeMask), () => baked("valley-range", bakeRange), () => baked("park-lawn", bakeLawn), () => baked("park-leaves", bakeLeaves), () => baked("park-trees", bakeFarTrees),
  ...(isLow() ? [] : [() => baked("park-blades", bakeBlades)]),
];

export { LAYOUT, FLOOR, HOURS, doorOf, land, build, warm };
