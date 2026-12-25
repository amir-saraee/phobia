// The Day Clinic: where the needle trials happen when the player picks the
// everyday place (src/app/places.js). A modern treatment room by day: a big
// window, light panels in the ceiling, pale walls, oak, a plant. The floor
// plan is the old clinic's to the centimetre (clinic.js: ROOM, DOOR, HALL,
// WIN, CHAIR), so the nurse, the steps and every rule of the trial stay in
// realms/needles.js. The chair, the trolley and the lamp are the same things
// too, new instead of worn out.

import * as THREE from "three";
import { FLOOR, mix, isLow, nz, noise as kitNoise, rng, bakedOnce, canvas, tex, surface, tiles, makeWood, makePaint, at, box, lathe, cyl, ball, rod, bar, sheet, Room, paneMask, gardenView } from "./room-kit.js";
import { warmClinic, ROOM, DOOR, HALL, WIN, CHAIR, TROLLEY_H, makeKit } from "./clinic.js";

const BAND = 0.10;                                  // where the coloured half of the wall ends
const WD = { x0: -1.42, x1: 0.42, y0: WIN.y0 - 1, y1: WIN.y1 - 1 };      // wider than the old window, same sill
const PANELS = [[-0.95, -0.15], [0.78, -0.15]];     // ceiling lights, 0.6 × 1.2
const C = { wall: 0xf8f4eb, white: 0xf6f6f3, oak: 0xecd0a6, stone: 0xe0dcd2, lino: 0xe2d8c8, steel: 0xcdd1d3, dark: 0x3a3f42, leaf: 0x55804a, leaf2: 0x74a05a, clay: 0xc98a68, coral: 0xe0836a, sun: 0xe9b949 };
// How it is painted, by the visit.
const PAINT = [{ band: 0xb9d2cf, uph: 0x5f9a9c }, { band: 0xccd8bd, uph: 0x86a586 }, { band: 0xc5d4e2, uph: 0x7396b6 }];
let paintNow = PAINT[0];

// ---------- The clinic's own things, new ----------
function kit(scene, seed = 0) {
  paintNow = PAINT[Math.abs(seed | 0) % PAINT.length];
  const uph = paintNow.uph;
  const TONE = { enamel: () => 0xf0f2f1, vinyl: () => uph,
    cloth: (h) => ({ 0x6d8076: 0xe4ecee, 0x5f7d70: 0xc4dde4 }[h] || h),
    plastic: (h) => ({ 0xb98d1c: 0xf4c531, 0x7a2f22: 0xe2583e }[h] || h), plain: (h) => (h === 0x7a2f22 ? 0x3d86b8 : h),
    metal: (h) => (h === 0x3b3d3a || h === 0x6f716b || h === 0x7c7d77 || h === 0x8d938a ? 0xc9cdce : h),
    art: () => 0xffffff, glow: () => 0xfff4dc };
  return makeKit(scene, {
    make: (surf, vc) => ({
      steel: () => surf("steel", { envMapIntensity: 1.1, roughness: 1.0 }, 0.3),
      enamel: () => vc({ roughness: 0.32, envMapIntensity: 0.5 }),
      vinyl: () => surf("grain", { roughness: 0.62, envMapIntensity: 0.4 }, 0.28),
    }),
    tone: (key, hex) => (TONE[key] ? TONE[key](hex) : hex),
    dirt: (k, a) => (k === "blob" ? a * 0.32 : 0),              // contact shade, and nothing else
  });
}

// ---------- Its textures ----------
const LINO_T = 1.4;
const makeLino = bakedOnce((low) => surface(low ? 256 : 1024, LINO_T, (u, v, o) => {
  const a = nz(0, u, v), b = nz(1, u * 2, v * 2), c = nz(3, u * 5, v * 5), d = nz(3, u * 5 + 0.37, v * 5 + 0.61);
  const l = 0.86 + (a - 0.5) * 0.035 + (b - 0.5) * 0.03 - Math.max(0, c - 0.70) * 0.55 + Math.max(0, d - 0.72) * 0.34;
  o[0] = l; o[1] = l * 0.975; o[2] = l * 0.93; o[3] = (c - 0.5) * 0.00012; o[4] = 0.40 + a * 0.10 + b * 0.05;
}));
const makeCeil = tiles({ T: 1.2, nx: 2, ny: 2, size: 512, joint: 0.022, edge: 0.004, lift: 0.0035, seed: 21, grout: [0.90, 0.90, 0.89], rough: 0.9, face: (u, v, R, o) => {
  const p = nz(3, u * 6 + R[0], v * 6 + R[1]), l = 0.93 + (R[2] - 0.5) * 0.02 - (p > 0.74 ? (p - 0.74) * 0.9 : 0); o[0] = o[1] = l; o[2] = l * 0.985; o[3] = p > 0.74 ? -0.0006 : 0; o[4] = 0.92;
} });
// Everything printed, on one sheet: pictures and pictograms, no words.
const ART = { hills: [0, 0, 5, 6.5], fern: [5, 0, 5, 6.5], wash: [10, 0, 6, 4], clock: [10, 4, 4, 4], two: [14, 4, 2, 2], three: [14, 6, 2, 2], glove: [0, 6.5, 4, 2], glove2: [4, 6.5, 4, 2], screen: [0, 8.5, 6, 4], keys: [6, 8.5, 5, 2], card1: [11, 8, 2.5, 3], card2: [13.5, 8, 2.5, 3], mag1: [6, 10.5, 2.5, 3.3], mag2: [8.5, 10.5, 2.5, 3.3], out: [11, 11, 4, 2], boxA: [0, 12.5, 3, 2], boxB: [3, 12.5, 3, 2], page: [11, 13, 2.5, 3], page2: [13.5, 13, 2.5, 3] };
const makeArt = bakedOnce((low) => {
  const S = low ? 512 : 1024, c = canvas(S), x = c.getContext("2d"), r = rng(41), U = S / 16;
  const on = (k, bg, draw) => { const [a, b, w, h] = ART[k]; x.save(); x.beginPath(); x.rect(a * U, b * U, w * U, h * U); x.clip(); x.translate(a * U, b * U); x.fillStyle = bg; x.fillRect(0, 0, w * U, h * U); x.scale(U, U); draw(w, h); x.restore(); };
  const lines = (x0, y0, w, n, gap, ink = "#8b9499", a = 0.8) => { x.fillStyle = ink; x.globalAlpha = a; for (let i = 0; i < n; i++) x.fillRect(x0, y0 + i * gap, w * (i % 4 === 3 ? 0.55 : 0.86 + r() * 0.14), gap * 0.36); x.globalAlpha = 1; };
  const disc = (col, cx, cy, q) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, q, 0, 7); x.fill(); };
  const hill = (col, y, a, f, w, h) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 24; i++) x.lineTo(w * i / 24, y + Math.sin(i / 24 * f + y) * a); x.lineTo(w, h); x.fill(); };
  on("hills", "#f7f2e6", (w, h) => { x.save(); x.beginPath(); x.rect(0.55, 0.55, w - 1.1, h - 1.1); x.clip(); x.fillStyle = "#dfeaec"; x.fillRect(0, 0, w, h); disc("#f0c265", 3.4, 1.7, 0.55); hill("#b9cfd0", 2.8, 0.35, 5, w, h); hill("#8fb5ae", 3.5, 0.32, 6, w, h); hill("#6d9b87", 4.2, 0.28, 5, w, h); hill("#dfa57f", 5.0, 0.2, 4, w, h); x.restore(); });
  on("fern", "#f7f3ea", (w, h) => { x.strokeStyle = x.fillStyle = "#5e8a68"; x.lineWidth = 0.06; x.beginPath(); x.moveTo(w / 2, h - 0.8); x.quadraticCurveTo(w / 2 + 0.3, h / 2, w / 2 - 0.1, 0.9); x.stroke(); for (let i = 0; i < 11; i++) { const t = i / 11, y = mix(h - 1.3, 1.0, t), s = i & 1 ? 1 : -1; x.save(); x.translate(w / 2 + 0.07, y); x.rotate(s * (1.0 - t * 0.4)); x.beginPath(); x.ellipse(0, -0.6, 0.18, 0.62 * (1 - t * 0.35), 0, 0, 7); x.fill(); x.restore(); } });
  // washing your hands, in six round pictures
  on("wash", "#fbfcfb", () => {
    for (let i = 0; i < 6; i++) { const cx = 1.1 + (i % 3) * 1.9, cy = 1.1 + (i / 3 | 0) * 1.8; disc("#4a9ac4", cx, cy, 0.74); x.strokeStyle = "#ffffff"; x.lineWidth = 0.11; x.lineCap = "round"; x.beginPath();
      if (i === 0) { x.moveTo(cx - 0.35, cy - 0.32); x.lineTo(cx + 0.12, cy - 0.32); x.lineTo(cx + 0.12, cy - 0.1); } else { x.moveTo(cx - 0.42, cy + 0.12); x.quadraticCurveTo(cx - 0.05, cy - 0.35 + (i % 2) * 0.2, cx + 0.40, cy + 0.05); x.moveTo(cx - 0.40, cy + 0.32); x.quadraticCurveTo(cx, cy + (i % 3) * 0.1, cx + 0.42, cy + 0.26); } x.stroke();
      for (let k = 0; k < 3; k++) disc("#d9eef7", cx - 0.2 + k * 0.2, cy + (i === 0 ? 0.18 + (k & 1) * 0.16 : -0.42 + (k & 1) * 0.12), 0.06); }
  });
  on("clock", "#fdfdfb", (w) => { const m = w / 2; x.fillStyle = "#3a4043"; for (let i = 0; i < 60; i++) { x.save(); x.translate(m, m); x.rotate(i * Math.PI / 30); const b = i % 5 === 0; x.fillRect(b ? -0.04 : -0.012, -1.80, b ? 0.08 : 0.024, b ? 0.30 : 0.12); x.restore(); } });
  const num = (k, s) => on(k, "#f7f5ef", (w, h) => { x.fillStyle = "#3f5559"; x.font = "600 1.35px Helvetica, Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(s, w / 2, h / 2 + 0.08); });
  num("two", "2"); num("three", "3");
  for (const [k, bg, ink] of [["glove", "#eef4f7", "#3c8fc4"], ["glove2", "#f3f1fa", "#7a6fc0"]]) on(k, bg, (w, h) => { x.fillStyle = ink; x.fillRect(0, h - 0.5, w, 0.5); x.save(); x.translate(0.95, 1.0); for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(-0.24 + i * 0.16, -0.36 + Math.abs(i - 1.5) * 0.06, 0.07, 0.3, 0, 0, 7); x.fill(); } x.beginPath(); x.ellipse(0, 0.12, 0.33, 0.34, 0, 0, 7); x.fill(); x.restore(); lines(1.7, 0.45, 1.8, 3, 0.28, ink, 0.7); });
  on("screen", "#e9f0f3", (w, h) => { x.fillStyle = "#4d8fa6"; x.fillRect(0, 0, w, 0.45); x.fillStyle = "#ffffff"; x.fillRect(0.3, 0.75, 1.5, 2.9); x.fillRect(2.1, 0.75, 3.6, 1.7); x.fillRect(2.1, 2.7, 3.6, 0.95); lines(0.45, 1.0, 1.15, 8, 0.32, "#a9b8bf"); for (let i = 0; i < 7; i++) { x.fillStyle = i === 3 ? "#e2a35c" : "#8cc0cf"; x.fillRect(2.35 + i * 0.47, 2.2 - (0.4 + r() * 0.9), 0.3, 1.3); } x.fillStyle = "#ffffff"; x.fillRect(2.1, 2.25, 3.6, 0.2); lines(2.3, 2.9, 3.0, 3, 0.25, "#a9b8bf"); });
  on("keys", "#dfe2e3", (w, h) => { x.fillStyle = "#fbfbfa"; for (let j = 0; j < 5; j++) for (let i = 0; i < 14; i++) x.fillRect(0.12 + i * 0.342, 0.12 + j * 0.36, 0.30, 0.30); });
  const crayon = (col, w2, fn) => { x.strokeStyle = col; x.lineWidth = w2; x.lineCap = "round"; x.beginPath(); fn(); x.stroke(); };
  on("card1", "#fffdf6", () => { ["#e2705a", "#eaa646", "#8bb86a", "#5b9fc9"].forEach((k, i) => crayon(k, 0.15, () => x.arc(1.25, 2.1, 0.95 - i * 0.18, Math.PI, 0))); disc("#f0c84f", 0.55, 0.55, 0.26); });
  on("card2", "#f4faf8", () => { crayon("#6aa564", 0.09, () => { for (const a of [0.7, 1.25, 1.8]) { x.moveTo(1.25, 2.7); x.lineTo(a, 1.35); } }); for (const [a, k] of [[0.7, "#e2705a"], [1.25, "#8a6fc0"], [1.8, "#eaa646"]]) { for (let i = 0; i < 6; i++) disc(k, a + Math.cos(i) * 0.2, 1.1 + Math.sin(i) * 0.2, 0.15); disc("#fff3c8", a, 1.1, 0.11); } });
  on("mag1", "#cfe2dd", (w, h) => { hill("#7fae9f", 1.7, 0.2, 5, w, h); hill("#4f8a7a", 2.3, 0.2, 6, w, h); x.fillStyle = "#fbf8ee"; x.fillRect(0.25, 0.25, w - 0.5, 0.55); });
  on("mag2", "#f0d9b8", (w, h) => { disc("#dd8255", w / 2, 1.95, 0.75); disc("#f5c56a", w / 2, 1.95, 0.42); x.fillStyle = "#5a4636"; x.fillRect(0.25, 0.25, w - 0.9, 0.4); });
  on("out", "#2f9e62", () => { disc("#ffffff", 1.55, 0.45, 0.17); crayon("#ffffff", 0.17, () => { x.moveTo(1.5, 0.72); x.lineTo(1.3, 1.15); x.lineTo(1.6, 1.4); x.lineTo(1.45, 1.75); x.moveTo(1.3, 1.15); x.lineTo(0.95, 1.5); x.moveTo(1.15, 0.8); x.lineTo(1.5, 0.75); x.lineTo(1.85, 1.0); }); x.fillStyle = "#ffffff"; x.fillRect(2.4, 0.35, 0.95, 1.35); x.fillStyle = "#2f9e62"; x.fillRect(2.52, 0.47, 0.71, 1.23); });
  on("boxA", "#f6f8f8", () => { x.fillStyle = "#56a3a8"; x.fillRect(0, 0, 3, 0.5); lines(0.3, 0.8, 1.6, 3, 0.3); disc("#56a3a8", 2.4, 1.25, 0.3); });
  on("boxB", "#fbf7ef", () => { x.fillStyle = "#e29a5e"; x.fillRect(0, 1.5, 3, 0.5); lines(0.3, 0.4, 2.0, 3, 0.3); });
  on("page", "#ffffff", (w) => { x.fillStyle = "#4d9298"; x.fillRect(0.3, 0.3, 1.0, 0.25); lines(0.3, 0.8, w - 0.6, 9, 0.2); });
  on("page2", "#fefcf5", (w) => { x.fillStyle = "#e0836a"; x.fillRect(0.3, 0.3, 1.3, 0.25); x.fillStyle = "#dfe9ea"; x.fillRect(0.3, 0.75, w - 0.6, 0.8); lines(0.3, 1.8, w - 0.6, 5, 0.2); });
  return tex(c, { repeat: false });
});

// ---------- The room ----------
// K: kit() above, which the realm also builds its small things with. opts:
// { rung, calm, seed, trolley }. Answers like clinic.js's buildRoom.
function build(scene, K, opts = {}) {
  const low = isLow(), r = rng(100 + (opts.seed || 0)), seat = (opts.rung | 0) >= 2, sunny = opts.sunny !== false, day = sunny ? 1 : 0.92;
  const X0 = ROOM.x0, X1 = ROOM.x1, Z0 = ROOM.z0, Z1 = ROOM.z1, CY = ROOM.top, HY = HALL.top, OUT = 0.20;
  const A = { x0: X0, x1: X1, y0: FLOOR, y1: CY, z0: Z0, z1: Z1 }, B = { x0: HALL.x0, x1: HALL.x1, y0: FLOOR, y1: HY, z0: HALL.z0, z1: HALL.z1 };
  const mid = (a, b) => (a + b) / 2, sky = [0.98, 1.0, 1.05], led = [1.0, 0.985, 0.95], HD = { z0: HALL.z0 + 0.20, z1: HALL.z1 - 0.20, y1: 1.12 };
  const R = new Room({
    name: "dayclinic", seed: 7 + (opts.seed || 0), shell: [A, B],
    windows: [
      { c: [mid(WD.x0, WD.x1), mid(WD.y0, WD.y1) - 0.1, Z0], u: [(WD.x1 - WD.x0) / 2, 0, 0], v: [0, (WD.y1 - WD.y0) / 2 - 0.1, 0], n: [0, 0, 1], L: sky.map((v) => v * 8.6 * day), shell: A },
      ...PANELS.map(([x, z]) => ({ c: [x, CY - 0.01, z], u: [0.3, 0, 0], v: [0, 0, 0.6], n: [0, -1, 0], L: led.map((v) => v * 5.4), shell: A })),
      { c: [HALL.x0, mid(FLOOR, HD.y1), mid(HD.z0, HD.z1)], u: [0, 0, (HD.z1 - HD.z0) / 2], v: [0, 1.0, 0], n: [1, 0, 0], L: sky.map((v) => v * 9 * day), shell: B },
      { c: [-0.7, HY - 0.01, mid(HALL.z0, HALL.z1)], u: [1.6, 0, 0], v: [0, 0, 0.3], n: [0, -1, 0], L: led.map((v) => v * 5.0), shell: B, spec: 0 },
    ],
    fill: { up: [0.98, 0.98, 0.96], down: [1.28, 1.25, 1.17] },
  });
  const G = R.group, add = (...a) => R.add(...a), T = (M, ...a) => M.clone().multiply(at(...a));
  const oak = (w, h, d, m, b = 0.004, c = C.oak, along) => add("wood", box(w, h, d, b), c, m, { wood: true, vary: 0.05, along });
  // Long things carry their own light along them, so they need points along them.
  const long = (w, h, d) => new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w / 0.26)), 1, Math.max(1, Math.round(d / 0.26)));
  const lacq = (w, h, d, m, c = C.white, b = 0.004, o) => add("paint", box(w, h, d, b), c, m, o);
  const print = (key, w, h, m) => { const [a, b, c, d] = ART[key], g = new THREE.PlaneGeometry(w, h), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, (a + U.getX(i) * c) / 16, 1 - (b + (1 - U.getY(i)) * d) / 16); return add("print", g, 0xffffff, m); };
  const boxOf = (key, w, h, d, m, c) => { lacq(w, h, d, m, c, 0.0015); print(key, w - 0.004, h - 0.004, T(m, 0, 0, d / 2 + 0.0006)); };
  const pull = (M, x, y, z, w = 0.12, up = false) => add("steel", rod(up ? [[0, -w / 2, 0], [0, -w / 2, 0.026], [0, w / 2, 0.026], [0, w / 2, 0]] : [[-w / 2, 0, 0], [-w / 2, 0, 0.026], [w / 2, 0, 0.026], [w / 2, 0, 0]], 0.0048, 16, 6), C.steel, T(M, x, y, z));
  const solid = (x0, x1, z0, z1, h, shade = true) => { K.room0(); K.solid(x1 - x0, h, z1 - z0, mid(x0, x1), FLOOR + h / 2, mid(z0, z1)); if (shade) R.shade(x0, x1, FLOOR, FLOOR + h, z0, z1); };

  // ---- the shell: lino, painted walls in two halves, a tiled ceiling ----
  const fl = (S, step) => add("floor", sheet({ u0: S.x0, u1: S.x1, v0: S.z0, v1: S.z1, put: (u, v) => [u, FLOOR, v], normal: [0, 1, 0], step, uv: (u, v) => [u / LINO_T, v / LINO_T] }), C.lino, null, { fine: true });
  fl(A, 0.20); fl(B, 0.26);
  add("floor", sheet({ u0: DOOR.cx - DOOR.w / 2, u1: DOOR.cx + DOOR.w / 2, v0: Z1, v1: HALL.z0, put: (u, v) => [u, FLOOR, v], normal: [0, 1, 0], uv: (u, v) => [u / LINO_T, v / LINO_T] }), C.lino, null, { fine: true });
  for (const S of [A, B]) add("ceil", sheet({ u0: S.x0, u1: S.x1, v0: S.z0, v1: S.z1, put: (u, v) => [u, S.y1, v], normal: [0, -1, 0], step: 0.5, uv: (u, v) => [(u + 0.05) / 1.2, (v + 0.15) / 1.2] }), 0xffffff, null, { fine: true });
  const wall = (S, side, holes = [], lines = [], up = []) => {
    const f = { n: { u0: S.x0, u1: S.x1, put: (u, v) => [u, v, S.z0], normal: [0, 0, 1] }, s: { u0: S.x0, u1: S.x1, put: (u, v) => [u, v, S.z1], normal: [0, 0, -1] }, w: { u0: S.z0, u1: S.z1, put: (u, v) => [S.x0, v, u], normal: [1, 0, 0] }, e: { u0: S.z0, u1: S.z1, put: (u, v) => [S.x1, v, u], normal: [-1, 0, 0] } }[side];
    for (const [v0, v1, c] of [[FLOOR, BAND, paintNow.band], [BAND, S.y1, C.wall]]) add("wall", sheet({ ...f, v0, v1, holes, lines: { u: lines, v: up }, step: 0.24, uv: (u, v) => [u / 0.5, v / 0.5] }), c, null, { fine: true });
    // an oak rail where the two meet, and the lino turned up at the foot
    let a = f.u0; const spans = []; for (const h of holes.filter((h) => h[2] < BAND).sort((p, q) => p[0] - q[0])) { spans.push([a, h[0] - 0.075]); a = h[1] + 0.075; } spans.push([a, f.u1]);
    for (const [p, q] of spans) { if (q - p < 0.05) continue; const strip = (kind, y, h, d, c, o) => { const [x, , z] = f.put(mid(p, q), 0), sx = Math.abs(f.normal[0]) > 0.5; add(kind, long(sx ? d : q - p, h, sx ? q - p : d), c, at(x + f.normal[0] * d / 2, y, z + f.normal[2] * d / 2), { fine: true, ...o }); }; strip("wood", BAND, 0.070, 0.016, C.oak, { wood: true }); strip("paint", FLOOR + 0.05, 0.10, 0.007, 0xd9d2c4); }
  };
  const dh = [DOOR.cx - DOOR.w / 2, DOOR.cx + DOOR.w / 2, FLOOR, FLOOR + DOOR.h];
  wall(A, "n", [[WD.x0, WD.x1, WD.y0, WD.y1]], [-1.74, 0.59, 1.01], [-0.095, 0.61, 1.25]); wall(A, "w", [], [-2.05, -1.11, -1.01, 0.97], [-0.27, 0.93]); wall(A, "e", [], [-1.67, 0.61, 1.75], [-0.27, -0.09, 0.61, 1.25]); wall(A, "s", [dh]);
  wall(B, "n", [dh]); wall(B, "s"); wall(B, "w", [[HD.z0, HD.z1, FLOOR, HD.y1]]); wall(B, "e");
  { const y = FLOOR, h = 2.7, z = (Z1 + HALL.z0) / 2, a = DOOR.cx - DOOR.w / 2, b = DOOR.cx + DOOR.w / 2; K.room0(); K.solid(a - HALL.x0, h, 0.10, mid(HALL.x0, a), y + h / 2, z); K.solid(HALL.x1 - b, h, 0.10, mid(b, HALL.x1), y + h / 2, z);
    // (and the outer walls, which hold the third-person camera in)
    for (const [S, t] of [[A, CY], [B, HY]]) { const H = t - FLOOR, W = S.x1 - S.x0, D = S.z1 - S.z0; K.solid(0.1, H, D, S.x0 - 0.05, FLOOR + H / 2, mid(S.z0, S.z1)); K.solid(0.1, H, D, S.x1 + 0.05, FLOOR + H / 2, mid(S.z0, S.z1)); K.solid(W, H, 0.1, mid(S.x0, S.x1), FLOOR + H / 2, S === A ? Z0 - 0.05 : S.z1 + 0.05); } }

  // ---- the ceiling's lights ----
  const lampG = [];
  const panel = (x, z, w, d, y) => { for (const [px, pz, a, b] of [[0, d / 2, w + 0.03, 0.02], [0, -d / 2, w + 0.03, 0.02], [w / 2, 0, 0.02, d], [-w / 2, 0, 0.02, d]]) lacq(a, 0.014, b, at(x + px, y - 0.005, z + pz), 0xffffff, 0.002, { glow: 0.5 }); const g = new THREE.PlaneGeometry(w - 0.01, d - 0.01); g.rotateX(Math.PI / 2); g.translate(x, y - 0.006, z); lampG.push(g); };
  for (const [x, z] of PANELS) panel(x, z, 0.6, 1.2, CY); for (const x of [-1.7, 0.6]) panel(x, mid(HALL.z0, HALL.z1), 1.2, 0.3, HY);
  const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 1.53, 1.47) });
  for (const g of lampG) { const m = new THREE.Mesh(g, glowM); m.userData.noPick = m.userData.noCollide = m.userData.ssaoSkip = true; G.add(m); }

  // ---- the window: garden behind it, a blind over the sunny half ----
  {
    const face = (o) => add("wall", sheet({ step: 0.3, uv: (u, v) => [u / 0.5, v / 0.5], ...o }), C.white, null, { fine: true, tint: () => 1 });
    face({ u0: WD.x0, u1: WD.x1, v0: 0, v1: OUT, put: (u, v) => [u, WD.y1, Z0 - v], normal: [0, -1, 0] });
    for (const [x, n] of [[WD.x0, 1], [WD.x1, -1]]) face({ u0: WD.y0, u1: WD.y1, v0: 0, v1: OUT, put: (u, v) => [x, u, Z0 - v], normal: [n, 0, 0] });
    const w = WD.x1 - WD.x0, h = WD.y1 - WD.y0, cx = mid(WD.x0, WD.x1), z = Z0 - 0.15, P = (x, y, a, b, d = 0.05) => lacq(a, b, d, at(x, y, z), C.white, 0.004, { fine: true, glow: 0.28 });
    P(cx, WD.y0 + 0.03, w, 0.06); P(cx, WD.y1 - 0.03, w, 0.06); for (const x of [WD.x0 + 0.03, WD.x1 - 0.03, cx]) P(x, mid(WD.y0, WD.y1), 0.06, h, x === cx ? 0.06 : 0.05);
    add("wood", long(w + 0.10, 0.028, 0.265), C.oak, at(cx, WD.y0 + 0.002, Z0 - 0.085), { wood: true, fine: true });
    // the blinds hang inside the reveal; daylight comes through the cloth
    for (const [x, d] of [[WD.x0 + w / 4 + 0.006, 0.24], [WD.x1 - w / 4 - 0.006, seat ? 0.62 : 0.40]]) { add("blind", box(w / 2 - 0.07, d, 0.004, 0.001), 0xfbf6ea, at(x, WD.y1 - 0.02 - d / 2, Z0 - 0.085), { fine: true, glow: 0.85 }); lacq(w / 2 - 0.06, 0.018, 0.012, at(x, WD.y1 - 0.02 - d, Z0 - 0.085), 0xffffff); add("paint", bar([x - w / 4 + 0.03, WD.y1 - 0.03, Z0 - 0.075], [x + w / 4 - 0.03, WD.y1 - 0.03, Z0 - 0.075], 0.020, 10), 0xffffff); }
    // the radiator under it: a plain white panel
    const rx = -0.62; lacq(1.10, 0.52, 0.055, at(rx, FLOOR + 0.42, Z0 + 0.065), 0xf4f4f1, 0.010, { fine: true }); for (let i = 0; i < 16; i++) lacq(0.030, 0.46, 0.006, at(rx - 0.51 + i * 0.068, FLOOR + 0.42, Z0 + 0.0945), 0xfafaf8, 0.002); add("steel", cyl(0.010, 0.18, 10), C.steel, at(rx + 0.50, FLOOR, Z0 + 0.06)); lacq(0.045, 0.06, 0.045, at(rx + 0.50, FLOOR + 0.20, Z0 + 0.06), 0xffffff, 0.012);
    solid(rx - 0.56, rx + 0.56, Z0, Z0 + 0.12, 0.70);
  }

  // ---- the door, standing open, oak with a pane in it ----
  {
    const a = DOOR.cx - DOOR.w / 2, b = DOOR.cx + DOOR.w / 2, zz = mid(Z1, HALL.z0), t = HALL.z0 - Z1;
    for (const x of [a, b]) oak(0.03, DOOR.h, t + 0.03, at(x + (x === a ? 0.015 : -0.015), FLOOR + DOOR.h / 2, zz), 0.003, 0xe2c49c); oak(DOOR.w, 0.03, t + 0.03, at(DOOR.cx, FLOOR + DOOR.h - 0.015, zz), 0.003, 0xe2c49c);
    for (const z of [Z1 - 0.010, HALL.z0 + 0.010]) { for (const x of [a - 0.035, b + 0.035]) oak(0.075, DOOR.h + 0.07, 0.022, at(x, FLOOR + (DOOR.h + 0.07) / 2, z), 0.004, 0xe2c49c); oak(DOOR.w + 0.145, 0.075, 0.022, at(DOOR.cx, FLOOR + DOOR.h + 0.035, z), 0.004, 0xe2c49c, 0); }
    lacq(DOOR.w, 0.006, t + 0.02, at(DOOR.cx, FLOOR + 0.003, zz), 0xb9b6ae, 0.002);
    const w = DOOR.w - 0.012, h = DOOR.h - 0.012, M = at(a + 0.004, FLOOR, Z1 - 0.015, 0, Math.PI / 2 + 0.14);
    // stiles and rails round a tall pane
    const gx0 = w - 0.34, gx1 = w - 0.14, gy0 = 0.98, gy1 = 1.86, O = (x0, x1, y0, y1) => oak(x1 - x0, y1 - y0, 0.042, T(M, mid(x0, x1), mid(y0, y1) + 0.008, 0), 0.002, 0xdcb78b, 1);
    O(0, gx0, 0, h); O(gx1, w, 0, h); O(gx0, gx1, 0, gy0); O(gx0, gx1, gy1, h); add("glass", new THREE.PlaneGeometry(gx1 - gx0, gy1 - gy0), 0xdfeeee, T(M, mid(gx0, gx1), mid(gy0, gy1), 0));
    for (const s of [-1, 1]) { add("steel", box(w - 0.10, 0.20, 0.002, 0.0006), C.steel, T(M, w / 2, 0.14, s * 0.0222)); add("steel", cyl(0.026, 0.008, 18), C.steel, T(M, w - 0.065, 1.02, s * 0.021, s * Math.PI / 2)); add("steel", rod([[0, 0, 0], [0, 0, s * 0.045], [-0.02, 0, s * 0.055], [-0.115, 0, s * 0.055]], 0.0085, 12, 8), C.steel, T(M, w - 0.065, 1.02, s * 0.02)); }
    print("two", 0.12, 0.12, T(M, w * 0.30, 1.58, -0.0225, 0, Math.PI)); print("two", 0.13, 0.13, at(b + 0.24, 0.55, HALL.z0 + 0.004));
    K.room0(); K.solid(0.10, 2, 0.9, a - 0.05, 0, Z1 - 0.47); R.shade(a - 0.09, a - 0.02, FLOOR, FLOOR + 2.0, Z1 - 0.9, Z1 - 0.02);
  }

  // ---- the couch along the west wall ----
  {
    const M = at(-1.72, FLOOR, -0.02, 0, Math.PI / 2), uph = paintNow.uph;
    lacq(1.72, 0.30, 0.50, T(M, 0, 0.42, -0.02), C.white, 0.012); for (const x of [-0.43, 0.43]) { lacq(0.83, 0.26, 0.018, T(M, x, 0.42, 0.238), 0xfcfcfa, 0.004); pull(M, x, 0.47, 0.247, 0.16); } for (const x of [-0.74, 0.74]) for (const z of [-0.18, 0.16]) add("steel", cyl(0.018, 0.27, 12), C.steel, T(M, x, 0, z));
    add("vinyl", box(1.38, 0.085, 0.62, 0.030), uph, T(M, -0.25, 0.625, 0)); add("vinyl", box(0.50, 0.085, 0.62, 0.030), uph, T(M, 0.69, 0.685, 0, 0, 0, 0.26));
    const g = new THREE.PlaneGeometry(1.74, 0.48, low ? 16 : 40, 4); g.rotateX(-Math.PI / 2); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, 0.671 + (x > 0.44 ? (x - 0.44) * 0.266 : 0) + 0.0015 * Math.sin(x * 31 + z * 9) + 0.0012 * Math.sin(z * 44)); } g.computeVertexNormals(); add("paper", g, 0xffffff, M, { fine: true });
    add("paper", cyl(0.05, 0.48, 18), 0xffffff, T(M, 0.985, 0.76, -0.24, Math.PI / 2));
    // a pillow, plumped
    { const p = new THREE.SphereGeometry(1, 20, 12), Q = p.attributes.position; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), s = (v) => Math.sign(v) * Math.abs(v) ** 0.55; Q.setXYZ(i, s(x) * 0.17, y * 0.055 * (1 - 0.35 * Math.max(Math.abs(x), Math.abs(z)) ** 3), s(z) * 0.23); } p.computeVertexNormals(); add("cloth", p, 0xf4f1ea, T(M, 0.72, 0.785, 0, 0, 0, 0.26), { fine: true, uv: 0.08 }); }
    lacq(0.42, 0.18, 0.28, T(M, -0.55, 0.09, 0.40), 0xeef0ee, 0.012); add("rubber", box(0.38, 0.006, 0.25, 0.002), 0x6d7679, T(M, -0.55, 0.183, 0.40));
    solid(-2.03, -1.41, -1.0, 0.96, 0.73, false); R.shade(-2.03, -1.41, FLOOR + 0.27, FLOOR + 0.72, -1.0, 0.96);
  }

  // ---- the cupboard in the far corner: doors below, shelves above ----
  {
    const M = at(X0 + 0.19, FLOOR, -1.58, 0, Math.PI / 2), w = 0.88, h = 1.92, d = 0.36, y1 = 0.92;
    for (const s of [-1, 1]) lacq(0.018, h, d, T(M, s * (w / 2 - 0.009), h / 2, 0), C.white, 0.002, { glow: 0.22 }); lacq(w, 0.018, d, T(M, 0, h - 0.009, 0), C.white, 0.002, { glow: 0.22 }); lacq(w - 0.03, h - 0.04, 0.008, T(M, 0, h / 2, -d / 2 + 0.006), 0xf3f4f0, 0.001, { glow: 0.45 }); lacq(w - 0.04, 0.07, d - 0.05, T(M, 0, 0.035, -0.015), 0xd4d4cf);
    for (const s of [-1, 1]) { lacq(w / 2 - 0.006, y1 - 0.09, 0.018, T(M, s * w / 4, mid(0.08, y1), d / 2 + 0.004), 0xfbfbf8, 0.003); pull(M, s * 0.045, 0.70, d / 2 + 0.013, 0.14, true); }
    for (const y of [y1, 1.24, 1.56]) oak(w - 0.036, 0.022, d - 0.02, T(M, 0, y, 0), 0.002);
    const q = (x, y, z = 0, ry = 0) => T(M, x, y, z, 0, ry);
    for (let i = 0; i < 3; i++) boxOf(i & 1 ? "boxB" : "boxA", 0.19, 0.125, 0.13, q(-0.30 + i * 0.205, y1 + 0.075, 0.03, (r() - 0.5) * 0.12), i & 1 ? 0xf7efe2 : 0xf3f7f7);
    for (let i = 0; i < 4; i++) add("cloth", box(0.20, 0.036, 0.24, 0.015), [0xf5f4ef, paintNow.band, 0xf5f4ef, paintNow.band][i], q(0.30, y1 + 0.030 + i * 0.038, 0), { uv: 0.08 });
    for (let i = 0; i < 5; i++) { const x = -0.33 + i * 0.085, k = i % 2; add("satin", lathe([[0, 0], [0.028, 0], [0.030, 0.004], [0.030, 0.105 - k * 0.02], [0.013, 0.128 - k * 0.02], [0.013, 0.145 - k * 0.02], [0, 0.145 - k * 0.02]], 16), k ? 0xffffff : 0xe7f0f1, q(x, 1.251, 0.05)); add("satin", cyl(0.0155, 0.018, 14), k ? 0x4d9298 : 0xe0836a, q(x, 1.251 + 0.130 - k * 0.02, 0.05)); }
    boxOf("boxA", 0.22, 0.13, 0.14, q(0.24, 1.318, 0.02, 0.06), 0xf3f7f7); boxOf("boxB", 0.17, 0.10, 0.12, q(-0.28, 1.622, 0.03, -0.08), 0xf7efe2); lacq(0.30, 0.17, 0.24, q(0.18, 1.658, 0), 0xdfe8e6, 0.008); pull(M, 0.18, 1.66, 0.120, 0.08);
    solid(X0, X0 + 0.38, -2.03, -1.13, h, false); R.shade(X0, X0 + 0.38, FLOOR, FLOOR + y1, -2.03, -1.13); for (const y of [1.24, 1.56, h]) R.shade(X0, X0 + 0.37, FLOOR + y - 0.018, FLOOR + y, -2.02, -1.14); for (const z of [-2.03, -1.15]) R.shade(X0, X0 + 0.37, FLOOR + y1, FLOOR + h, z, z + 0.02);
  }

  // ---- the worktop along the far wall, with the sink ----
  {
    const x0 = 0.60, x1 = X1, d = 0.52, zf = Z0 + d, top = 0.90, M = at(0, FLOOR, Z0);
    lacq(x1 - x0, 0.10, d - 0.07, T(M, mid(x0, x1), 0.05, (d - 0.07) / 2), 0xcfd2cf, 0.002); lacq(x1 - x0, top - 0.14, d - 0.03, T(M, mid(x0, x1), mid(0.10, top - 0.04), (d - 0.03) / 2), 0xf0f1ee, 0.002);
    const n = 3, W = (x1 - x0) / n; for (let i = 0; i < n; i++) { const cx = x0 + W * (i + 0.5); if (i === 0) for (let k = 0; k < 3; k++) { lacq(W - 0.006, 0.245, 0.018, T(M, cx, 0.235 + k * 0.252, d - 0.022), 0xfbfbf8, 0.003); pull(M, cx, 0.30 + k * 0.252, d - 0.013, 0.16); } else { lacq(W - 0.006, 0.75, 0.018, T(M, cx, 0.487, d - 0.022), 0xfbfbf8, 0.003); pull(M, cx + (i === 1 ? 1 : -1) * (W / 2 - 0.05), 0.72, d - 0.013, 0.14, true); } }
    // the top, left open for the sink
    const sx = 1.34, sw = 0.42, sd = 0.32, sz = 0.275, slab = (a, b, c, e) => add("stone", long(b - a, 0.032, e - c), C.stone, T(M, mid(a, b), top - 0.016, mid(c, e)), { fine: true });
    slab(x0 - 0.01, sx - sw / 2, 0, d + 0.01); slab(sx + sw / 2, x1, 0, d + 0.01); slab(sx - sw / 2, sx + sw / 2, 0, sz - sd / 2); slab(sx - sw / 2, sx + sw / 2, sz + sd / 2, d + 0.01);
    for (const [a, b, c, e] of [[-sw / 2, 0, 0.006, sd], [sw / 2, 0, 0.006, sd], [0, -sd / 2, sw, 0.006], [0, sd / 2, sw, 0.006]]) add("steel", box(c, 0.16, e, 0.001), 0xd9dcdd, T(M, sx + a, top - 0.08, sz + b)); add("steel", box(sw, 0.006, sd, 0.001), 0xd0d3d4, T(M, sx, top - 0.16, sz)); add("steel", cyl(0.028, 0.004, 16), 0x9ea3a5, T(M, sx, top - 0.157, sz));
    add("steel", rod([[0, 0, 0], [0, 0.20, 0], [0, 0.29, 0.03], [0, 0.31, 0.09], [0, 0.28, 0.15], [0, 0.245, 0.155]], 0.011, 22, 10), 0xdfe2e3, T(M, sx, top, 0.075)); add("steel", rod([[0.02, 0.06, 0], [0.05, 0.075, 0.01], [0.15, 0.085, 0.05]], 0.0065, 10), 0xdfe2e3, T(M, sx, top, 0.075));
    add("stone", long(x1 - x0, 0.10, 0.012), C.stone, T(M, mid(x0, x1), top + 0.05, 0.006), { fine: true, glow: 0.35 });
    // wall cupboard, and what hangs beside it
    const wx = 1.02, wh = 0.62, wy = 1.62; lacq(x1 - wx, wh, 0.30, T(M, mid(wx, x1), wy + wh / 2, 0.15), 0xf4f4f1, 0.003, { fine: true }); for (let i = 0; i < 2; i++) { const W2 = (x1 - wx) / 2; lacq(W2 - 0.005, wh - 0.006, 0.018, T(M, wx + W2 * (i + 0.5), wy + wh / 2, 0.31), 0xfdfdfa, 0.003); pull(M, x1 - W2 + (i ? 0.05 : -0.05), wy + 0.10, 0.319, 0.12, true); }
    R.shade(wx, x1, FLOOR + wy, FLOOR + wy + wh, Z0, Z0 + 0.32);
    ["glove", "glove2", "glove"].forEach((k, i) => boxOf(k, 0.235, 0.122, 0.085, T(M, 0.775, 1.36 + i * 0.13, 0.055), 0xf0f4f6)); add("steel", box(0.25, 0.006, 0.10, 0.001), C.steel, T(M, 0.775, 1.296, 0.052));
    print("wash", 0.42, 0.28, T(M, 1.30, 1.42, 0.004)); lacq(0.44, 0.30, 0.004, T(M, 1.30, 1.42, 0.001), 0xffffff, 0.001);
    lacq(0.10, 0.20, 0.09, T(M, 1.62, 1.40, 0.05), 0xffffff, 0.014); add("satin", box(0.045, 0.016, 0.05, 0.005), 0x4d9298, T(M, 1.62, 1.292, 0.07)); lacq(0.27, 0.30, 0.11, T(M, 1.87, 1.36, 0.058), 0xffffff, 0.016); add("paper", box(0.20, 0.05, 0.004, 0.001), 0xffffff, T(M, 1.87, 1.195, 0.075));
    // on the worktop: a pump bottle, tissues, a jar of stickers, something green
    add("satin", lathe([[0, 0], [0.034, 0], [0.036, 0.006], [0.036, 0.115], [0.016, 0.135], [0.012, 0.150], [0, 0.150]], 20), 0xdff0f3, T(M, 1.68, top, 0.13)); add("satin", rod([[0, 0.15, 0], [0, 0.178, 0], [0.01, 0.184, 0.01], [0.022, 0.182, 0.028]], 0.0045, 10), 0xffffff, T(M, 1.68, top, 0.13));
    boxOf("boxB", 0.22, 0.075, 0.115, T(M, 0.80, top + 0.038, 0.18, 0, 0.12), 0xf7efe2); add("paper", new THREE.PlaneGeometry(0.09, 0.07, 6, 3), 0xffffff, T(M, 0.80, top + 0.105, 0.18, -0.2, 0.4));
    const jar = T(M, 0.98, top, 0.30); add("glass", lathe([[0, 0.002], [0.046, 0.002], [0.050, 0.008], [0.050, 0.105], [0.046, 0.112]], 24), 0xe6f3f3, jar); add("wood", cyl(0.050, 0.016, 22), C.oak, T(jar, 0, 0.112, 0), { wood: true }); for (let i = 0; i < 14; i++) { const a = i * 2.4, q = 0.030 * Math.sqrt((i % 7) / 7); add("satin", ball(0.0125, 10), [C.coral, C.sun, 0x5b9fc9, 0x8bb86a, 0x9a7cc4][i % 5], T(jar, Math.cos(a) * q, 0.018 + (i / 14) * 0.070, Math.sin(a) * q)); }
    solid(x0, x1, Z0, zf, top);
  }
  { // the bin beside it, pedal and all
    const M = at(0.44, FLOOR, Z0 + 0.19); add("paint", cyl(0.115, 0.40, 26, 0.006, 0.120), 0xfafaf8, T(M, 0, 0.012, 0)); add("steel", lathe([[0.123, 0], [0.123, 0.018], [0.10, 0.040], [0.05, 0.052], [0, 0.055]], 26), C.steel, T(M, 0, 0.412, 0)); add("steel", box(0.06, 0.010, 0.07, 0.003), C.steel, T(M, 0, 0.03, 0.135)); solid(0.32, 0.56, Z0 + 0.07, Z0 + 0.31, 0.46);
  }

  // ---- plants ----
  const leafGeo = (l, w, bend) => { const g = new THREE.PlaneGeometry(w, l, 2, low ? 3 : 5), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const t = P.getY(i) / l + 0.5, u = P.getX(i) / w * 2; P.setXYZ(i, u * w / 2 * Math.max(0, Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9))) ** 0.7, l * t * (1 - bend * t * 0.35), bend * l * t * t * 0.7 - Math.abs(u) * w * 0.12); } g.computeVertexNormals(); return g; };
  const plant = (x, z, s, n, potC) => {
    const M = at(x, FLOOR, z, 0, r() * 6, 0, s); add("clay", lathe([[0, 0.01], [0.13, 0.01], [0.14, 0.02], [0.175, 0.30], [0.178, 0.315], [0.160, 0.315], [0.155, 0.27], [0, 0.27]], 26), potC, M); add("crumb", cyl(0.154, 0.006, 20), 0x57422f, T(M, 0, 0.268, 0));
    for (let i = 0; i < (low ? n * 0.6 : n); i++) { const a = i * 2.4, h = 0.52 + (i % 6) * 0.15, o = 0.13 + (i % 3) * 0.085; add("leaf", rod([[0, 0.26, 0], [Math.cos(a) * o * 0.4, h * 0.7, Math.sin(a) * o * 0.4], [Math.cos(a) * o, h, Math.sin(a) * o]], 0.0055, 8, 5), 0x5c7a45, M); add("leaf", leafGeo(0.34, 0.19, 0.9), i % 3 ? C.leaf : C.leaf2, T(M, Math.cos(a) * o, h, Math.sin(a) * o, 0.75, -a + Math.PI / 2, 0), { vary: 0.16 }); }
    R.shade(x - 0.13 * s, x + 0.13 * s, FLOOR, FLOOR + 0.30 * s, z - 0.13 * s, z + 0.13 * s); R.shade(x - 0.12 * s, x + 0.12 * s, FLOOR + 0.7 * s, FLOOR + 1.1 * s, z - 0.12 * s, z + 0.12 * s); K.room0(); K.solid(0.30 * s, 1.0, 0.30 * s, x, FLOOR + 0.5, z);
  };
  plant(1.80, -1.28, 0.94, 15, 0xf1ece2); plant(2.24, HALL.z1 - 0.36, 1.05, 16, C.clay);
  { const M = at(-1.16, WD.y0 + 0.016, Z0 - 0.06), n = low ? 16 : 30; add("clay", lathe([[0, 0], [0.042, 0], [0.056, 0.085], [0.058, 0.092], [0.050, 0.092], [0.048, 0.075], [0, 0.075]], 20), C.clay, M); for (let i = 0; i < n; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.05; add("leaf", leafGeo(0.055 + r() * 0.03, 0.036, 0.7), i % 3 ? C.leaf2 : C.leaf, T(M, Math.cos(a) * q, 0.08 + r() * 0.09, Math.sin(a) * q, 0.6 + r() * 0.6, -a + Math.PI / 2, 0), { vary: 0.2 }); } }

  // ---- the desk in the near corner ----
  {
    const M = at(X1 - 0.30, FLOOR, 1.18, 0, -Math.PI / 2), top = 0.74;
    oak(1.10, 0.028, 0.58, T(M, 0, top - 0.014, 0), 0.005); for (const s of [-1, 1]) for (const z of [-0.25, 0.25]) add("paint", bar([s * 0.50, top - 0.02, z], [s * 0.53, 0, z * 1.04], 0.016, 10), 0xf2f2ef, M); lacq(0.38, 0.50, 0.46, T(M, 0.30, top - 0.29, -0.02), 0xf6f6f2, 0.005); for (let k = 0; k < 3; k++) { lacq(0.36, 0.155, 0.014, T(M, 0.30, top - 0.125 - k * 0.162, 0.212), 0xfdfdfa, 0.003); pull(M, 0.30, top - 0.09 - k * 0.162, 0.219, 0.10); }
    const S = T(M, -0.12, top, -0.12, 0, 0.12); lacq(0.24, 0.010, 0.17, T(S, 0, 0.005, 0), 0xe4e6e6, 0.004); add("satin", box(0.04, 0.16, 0.02, 0.004), 0xe4e6e6, T(S, 0, 0.09, -0.02)); add("satin", box(0.52, 0.31, 0.022, 0.006), 0x2f3537, T(S, 0, 0.31, 0.0)); print("screen", 0.495, 0.285, T(S, 0, 0.312, 0.0116));
    add("satin", box(0.40, 0.014, 0.135, 0.004), 0xe9ebeb, T(M, -0.14, top + 0.007, 0.13, 0, 0.05)); { const m = T(M, -0.14, top + 0.0146, 0.13, -Math.PI / 2, 0); print("keys", 0.385, 0.12, m); } add("satin", ball(0.032, 12), 0xf0f1f1, T(M, 0.15, top + 0.008, 0.14, 0, 0, 0, [0.9, 0.5, 1.5]));
    const mug = T(M, 0.40, top, 0.05); add("satin", lathe([[0, 0], [0.036, 0], [0.038, 0.004], [0.040, 0.090], [0.037, 0.090], [0.035, 0.010], [0, 0.008]], 22), C.coral, mug); add("satin", rod([[0.036, 0.075, 0], [0.066, 0.068, 0], [0.068, 0.030, 0], [0.037, 0.020, 0]], 0.005, 14), C.coral, mug);
    print("page", 0.21, 0.297, T(M, 0.34, top + 0.002, -0.13, -Math.PI / 2, 0, 0.2)); print("page2", 0.21, 0.297, T(M, 0.31, top + 0.0035, -0.10, -Math.PI / 2, 0, -0.12));
    // the chair pushed in under it
    const Q = T(M, -0.16, 0, 0.42, 0, 2.7); add("cloth", box(0.46, 0.07, 0.44, 0.028), paintNow.uph, T(Q, 0, 0.47, 0), { uv: 0.08 }); add("cloth", box(0.42, 0.46, 0.06, 0.028), paintNow.uph, T(Q, 0, 0.80, -0.22, -0.10), { uv: 0.08 }); add("satin", rod([[0, 0.44, -0.12], [0, 0.46, -0.26], [0, 0.66, -0.262]], 0.016, 12), 0xd6d8d8, Q); add("steel", cyl(0.024, 0.34, 12), C.steel, T(Q, 0, 0.09, 0)); for (let i = 0; i < 5; i++) { const a = i * 1.2566; add("satin", bar([0, 0.10, 0], [Math.cos(a) * 0.27, 0.06, Math.sin(a) * 0.27], 0.015, 8), 0xd6d8d8, Q); add("rubber", ball(0.026, 10), 0x4b5154, T(Q, Math.cos(a) * 0.27, 0.027, Math.sin(a) * 0.27)); }
    solid(X1 - 0.60, X1, 0.62, 1.74, top, false); R.shade(X1 - 0.58, X1, FLOOR + top - 0.03, FLOOR + top, 0.63, 1.73); R.shade(X1 - 0.52, X1 - 0.06, FLOOR + 0.2, FLOOR + top - 0.04, 1.30, 1.68); K.room0(); K.solid(0.44, 0.9, 0.44, X1 - 0.72, FLOOR + 0.45, 1.02);
  }

  // ---- on the walls ----
  const framed = (key, w, h, m, c = C.oak) => { for (const [x, y, a, b] of [[0, h / 2 + 0.010, w + 0.040, 0.022], [0, -h / 2 - 0.010, w + 0.040, 0.022], [w / 2 + 0.010, 0, 0.022, h], [-w / 2 - 0.010, 0, 0.022, h]]) oak(a, b, 0.022, T(m, x, y, 0.011), 0.002, c, a > b ? 0 : 1); print(key, w, h, T(m, 0, 0, 0.006)); };
  const [p1, p2] = r() < 0.5 ? ["hills", "fern"] : ["fern", "hills"];
  framed(p1, 0.44, 0.572, at(X0, 0.92, 0.46, 0, Math.PI / 2)); framed(p2, 0.40, 0.52, at(X1, 0.86, -0.42, 0, -Math.PI / 2), 0xf3f1ea);
  { // a cork board by the door: thank-you cards, a couple of notices
    const M = at(0.62, 0.62, Z1, 0, Math.PI); oak(0.92, 0.62, 0.014, T(M, 0, 0, 0.007), 0.002, 0xcfa06a); for (const [k, x, y, rz, w, h] of [["card1", -0.30, 0.10, 0.06, 0.15, 0.18], ["card2", -0.10, 0.12, -0.05, 0.15, 0.18], ["page2", 0.13, 0.08, 0.02, 0.18, 0.216], ["page", 0.33, 0.09, -0.03, 0.17, 0.204], ["card2", -0.27, -0.16, -0.08, 0.13, 0.156], ["card1", 0.02, -0.17, 0.05, 0.14, 0.168], ["page", 0.26, -0.16, 0.04, 0.16, 0.192]]) { print(k, w, h, T(M, x, y, 0.0165 + r() * 0.002, 0, 0, rz)); add("satin", ball(0.007, 8), [C.coral, C.sun, 0x5b9fc9][Math.floor(r() * 3)], T(M, x, y + h * 0.42, 0.020)); }
    lacq(0.085, 0.085, 0.010, at(-0.44, 0.10 + 0.10, Z1 - 0.005), 0xffffff, 0.003); lacq(0.030, 0.050, 0.008, at(-0.44, 0.20, Z1 - 0.012), 0xfafafa, 0.002);
  }
  // the clock
  const CK = { x: X0, y: 1.02, z: -0.42 };
  add("satin", cyl(0.155, 0.032, 40), 0xf4f4f0, at(CK.x + 0.001, CK.y, CK.z, 0, 0, -Math.PI / 2)); { const g = new THREE.CircleGeometry(0.143, 36), U = g.attributes.uv, [a, b, c, d] = ART.clock; for (let i = 0; i < U.count; i++) U.setXY(i, (a + U.getX(i) * c) / 16, 1 - (b + (1 - U.getY(i)) * d) / 16); add("print", g, 0xffffff, at(CK.x + 0.0335, CK.y, CK.z, 0, Math.PI / 2)); }
  const now = new Date(), HR = new THREE.Group(); HR.position.set(CK.x + 0.036, CK.y, CK.z); HR.rotation.y = Math.PI / 2; G.add(HR);
  const hand = (l, w, z, c) => { const h = new THREE.Group(), m = new THREE.Mesh(box(w, l, 0.002, 0.0006), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })); m.position.set(0, l / 2 - 0.018, z); m.userData.noPick = m.userData.noCollide = true; h.add(m); HR.add(h); return h; };
  // (A clinic by day keeps daytime hours, whatever yours are.)
  const hh = 9 + now.getHours() % 7; hand(0.082, 0.009, 0.002, 0x3a4043).rotation.z = -((hh % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2; hand(0.122, 0.006, 0.004, 0x3a4043).rotation.z = -now.getMinutes() / 60 * Math.PI * 2; const sec = hand(0.128, 0.0026, 0.006, 0xe0634a);

  // ---- the corridor ----
  {
    // the way out at its end: glass doors, and the garden behind them
    const x = HALL.x0, zc = mid(HD.z0, HD.z1), w = HD.z1 - HD.z0, h = HD.y1 - FLOOR, xx = x - 0.05, P = (z, y, a, b, d = 0.05, c = 0xe9ebea) => lacq(d, b, a, at(xx, y, z), c, 0.004, { fine: true });
    const face = (o) => add("wall", sheet({ step: 0.4, uv: (u, v) => [u / 0.5, v / 0.5], ...o }), C.white, null, { fine: true });
    face({ u0: HD.z0, u1: HD.z1, v0: 0, v1: 0.12, put: (u, v) => [x - v, HD.y1, u], normal: [0, -1, 0] }); for (const [z, n] of [[HD.z0, 1], [HD.z1, -1]]) face({ u0: FLOOR, u1: HD.y1, v0: 0, v1: 0.12, put: (u, v) => [x - v, u, z], normal: [0, 0, n] });
    P(zc, HD.y1 - 0.035, w, 0.07); P(zc, FLOOR + 0.05, w, 0.10); for (const z of [HD.z0 + 0.035, HD.z1 - 0.035]) P(z, mid(FLOOR, HD.y1), 0.07, h); P(zc, mid(FLOOR, HD.y1), 0.11, h); for (const s of [-1, 1]) add("steel", bar([xx + 0.055, -0.22, zc + s * 0.10], [xx + 0.055, 0.28, zc + s * 0.10], 0.012, 10), C.steel);
    lacq(0.03, 0.17, 0.33, at(x + 0.018, HD.y1 + 0.15, zc), 0x2f9e62, 0.004); print("out", 0.32, 0.16, at(x + 0.0345, HD.y1 + 0.15, zc, 0, Math.PI / 2));
    add("rubber", box(0.75, 0.010, 1.10, 0.004), 0x7c8587, at(x + 0.55, FLOOR + 0.005, zc), { fine: true });
    // a handrail, oak on steel, both sides
    const rail = (x0, x1, z, s) => { add("wood", bar([x0, -0.10, z + s * 0.075], [x1, -0.10, z + s * 0.075], 0.021, 14), C.oak, null, { wood: true, fine: true }); for (const e of [x0, x1]) add("wood", ball(0.021, 10), C.oak, at(e, -0.10, z + s * 0.075), { wood: true }); const n = Math.max(2, Math.round((x1 - x0) / 0.9)); for (let i = 0; i < n; i++) add("steel", rod([[0, -0.028, 0], [0, -0.06, 0.03], [0, -0.06, 0.07]], 0.007, 8), C.steel, at(mix(x0 + 0.15, x1 - 0.15, i / (n - 1)), -0.10 + 0.0, z + s * 0.075, 0, s > 0 ? Math.PI : 0)); };
    rail(-3.3, -1.95, HALL.z1, -1); rail(-0.36, 2.3, HALL.z0, 1); rail(-3.3, -1.75, HALL.z0, 1);
    // three chairs, a table with something to read
    const S = HALL.z1 - 0.30, chair = (cx, c) => { const M = at(cx, FLOOR, S, 0, Math.PI); add("cloth", box(0.48, 0.075, 0.46, 0.030), c, T(M, 0, 0.425, 0.02), { uv: 0.08 }); add("cloth", box(0.48, 0.40, 0.065, 0.028), c, T(M, 0, 0.68, -0.215, -0.13), { uv: 0.08 }); for (const s of [-1, 1]) { add("wood", rod([[s * 0.255, 0.004, 0.23], [s * 0.255, 0.56, 0.20], [s * 0.255, 0.60, 0.15], [s * 0.255, 0.60, -0.20], [s * 0.255, 0.38, -0.23], [s * 0.255, 0.004, -0.27]], 0.0135, 26, 8), C.oak, M, { wood: true }); } add("wood", bar([-0.25, 0.375, 0.16], [0.25, 0.375, 0.16], 0.011), C.oak, M, { wood: true }); add("wood", bar([-0.25, 0.375, -0.17], [0.25, 0.375, -0.17], 0.011), C.oak, M, { wood: true }); R.shade(cx - 0.24, cx + 0.24, FLOOR + 0.39, FLOOR + 0.46, S - 0.23, S + 0.23); };
    chair(-0.16, paintNow.uph); chair(0.42, 0xe6c88f); chair(1.60, paintNow.uph);
    { const cx = 1.01, M = at(cx, FLOOR, S + 0.02); add("wood", cyl(0.235, 0.024, 34, 0.005), C.oak, T(M, 0, 0.406, 0), { wood: true, fine: true }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; add("wood", bar([Math.cos(a) * 0.12, 0.41, Math.sin(a) * 0.12], [Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19], 0.013), C.oak, M, { wood: true }); } for (const [k, x2, z2, a, y] of [["mag1", -0.05, 0.03, 0.4, 0.436], ["mag2", 0.05, -0.05, -0.5, 0.440]]) { lacq(0.19, 0.004, 0.25, T(M, x2, y - 0.003, z2, 0, a), 0xf5f3ec, 0.001); print(k, 0.19, 0.25, T(M, x2, y, z2, -Math.PI / 2, 0, 0).multiply(at(0, 0, 0, 0, 0, a))); } R.shade(cx - 0.2, cx + 0.2, FLOOR + 0.40, FLOOR + 0.43, S - 0.18, S + 0.22); }
    K.room0(); K.solid(2.3, 0.8, 0.52, 0.72, FLOOR + 0.4, HALL.z1 - 0.26);
    framed("hills", 0.62, 0.806, at(0.72, 0.62, HALL.z1, 0, Math.PI), 0xf3f1ea); framed("fern", 0.46, 0.598, at(-1.62, 0.62, HALL.z1, 0, Math.PI)); framed("fern", 0.46, 0.598, at(-2.22, 0.62, HALL.z1, 0, Math.PI));
    { // the door at the other end, closed
      const M = at(HALL.x1, FLOOR, mid(HALL.z0, HALL.z1), 0, -Math.PI / 2); oak(0.88, 2.04, 0.03, T(M, 0, 1.02, 0.012), 0.003, 0xdcb78b, 1); for (const s of [-1, 1]) oak(0.075, 2.12, 0.024, T(M, s * 0.48, 1.06, 0.012), 0.004, 0xe2c49c, 1); oak(1.035, 0.075, 0.024, T(M, 0, 2.08, 0.012), 0.004, 0xe2c49c, 0); print("three", 0.13, 0.13, T(M, 0, 1.56, 0.0285)); add("steel", rod([[0, 0, 0], [0, 0, 0.045], [-0.02, 0, 0.055], [-0.115, 0, 0.055]], 0.0085, 12, 8), C.steel, T(M, 0.37, 1.02, 0.026)); }
  }

  // ---- what stands in it and is built with the kit: shade only ----
  if (opts.trolley) { const q = opts.trolley; for (const y of [0.30, TROLLEY_H]) R.shade(q.x - 0.30, q.x + 0.30, FLOOR + y - 0.03, FLOOR + y, q.z - 0.19, q.z + 0.19); }
  R.shade(CHAIR.x - 0.24, CHAIR.x + 0.24, FLOOR + 0.36, FLOOR + 0.50, CHAIR.z - 0.25, CHAIR.z + 0.25); R.shade(CHAIR.x + 0.20, CHAIR.x + 0.33, FLOOR + 0.5, FLOOR + 1.2, CHAIR.z - 0.24, CHAIR.z + 0.24);

  // ---- materials ----
  const ln = makeLino(), ce = makeCeil(), pt = makePaint(), wd = makeWood(), V = (a) => new THREE.Vector2(a, a), one = (o, g) => R.mat(o, g);
  const cl = K.mat("cloth");
  const X = R.finish({
    floor: { material: one({ map: ln.map, normalMap: low ? null : ln.normal, normalScale: V(0.5), roughness: 0.95 }, { gloss: 0.5, detail: 0.05 }) },
    ceil: { material: one({ map: ce.map, normalMap: low ? null : ce.normal, normalScale: V(0.8), roughness: 1 }, { gloss: 0.05 }) },
    wall: { material: one({ map: pt.map, normalMap: low ? null : pt.normal, normalScale: V(0.45), roughness: 0.92 }, { gloss: 0.14, detail: 0.035 }) },
    wood: { material: one({ map: wd.map, normalMap: low ? null : wd.normal, normalScale: V(0.6), roughness: 0.86 }, { gloss: 0.34, detail: 0.06 }), cast: false },
    paint: { material: one({ roughness: 0.40 }, { gloss: 0.38, detail: 0.02 }) },
    satin: { material: one({ roughness: 0.34, side: THREE.DoubleSide }, { gloss: 0.42 }) },
    stone: { material: one({ roughness: 0.30 }, { gloss: 0.5, detail: 0.16 }) },
    steel: { material: one({ roughness: 0.27, metalness: 0.92, side: THREE.DoubleSide }, { gloss: 1.0 }) },
    vinyl: { material: one({ roughness: 0.46 }, { gloss: 0.34, detail: 0.05 }) },
    cloth: { material: one({ normalMap: low ? null : cl.normalMap.clone(), normalScale: V(0.5), roughness: 0.95 }, { gloss: 0.08, detail: 0.10 }) },
    paper: { material: one({ roughness: 0.9, side: THREE.DoubleSide }, { gloss: 0.10, detail: 0.04 }) },
    blind: { material: one({ roughness: 0.95 }, { gloss: 0.05, detail: 0.05 }) },
    rubber: { material: one({ roughness: 0.75 }, { gloss: 0.15, detail: 0.12 }) },
    clay: { material: one({ roughness: 0.72, side: THREE.DoubleSide }, { gloss: 0.18, detail: 0.10 }) },
    crumb: { material: one({ roughness: 0.95 }, { gloss: 0.05, detail: 0.6 }) },
    leaf: { material: one({ roughness: 0.55, side: THREE.DoubleSide }, { gloss: 0.26, detail: 0.16 }) },
    print: { material: one({ map: makeArt(), roughness: 0.42 }, { gloss: 0.14 }) },
    glass: { material: one({ roughness: 0.06, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }, { gloss: 0.9 }) },
  });
  G.traverse((o) => { if (o.isMesh) o.userData.noPick = o.userData.noCollide = true; }); if (X.glass) X.glass.userData.ssaoSkip = true;
  scene.add(G);

  // ---- outside ----
  const outM = new THREE.MeshBasicMaterial({ map: gardenView({ w: 512, h: 256, horizon: 0.52, seed: 5 + (opts.seed || 0) % 3, grey: sunny ? 0.25 : 0.8 }), fog: false }); outM.color.setScalar(sunny ? 1.35 : 1.15);
  const pane = (w, h, m) => { const x = new THREE.Mesh(new THREE.PlaneGeometry(w, h), outM); x.applyMatrix4(m); x.userData.noPick = x.userData.noCollide = x.userData.ssaoSkip = true; G.add(x); return x; };
  pane(10, 5, at(-0.4, 0.62, Z0 - 2.8)); pane(9, 4.5, at(HALL.x0 - 2.6, 0.30, mid(HALL.z0, HALL.z1), 0, Math.PI / 2));
  // The sun through the open half of the window, lying on the floor. (On low
  // it is added after the picture is developed, where a little goes far.)
  if (sunny) {
    const x0 = WD.x0 + 0.06, x1 = mid(WD.x0, WD.x1) - 0.03, y0 = WD.y0 + 0.06 - FLOOR, y1 = WD.y1 - 0.26 - FLOOR, kx = 0.10, kz = 0.92, W = 0.8, H = 0.58, g = new THREE.PlaneGeometry(1, 1), P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < 4; i++) { const u = (U.getX(i) - 0.5) / W + 0.5, v = (U.getY(i) - 0.5) / H + 0.5, y = mix(y0, y1, v); P.setXYZ(i, mix(x0, x1, u) + kx * y, FLOOR + 0.0035, Z0 - 0.12 + kz * y); }
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: paneMask({ cols: 1, rows: 1, w: W, h: H, soft: 0.05, bar: 0.02, leaf: 0.35 }), color: low ? new THREE.Color(0.030, 0.021, 0.010) : new THREE.Color(0.50, 0.40, 0.25), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.userData.noPick = m.userData.noCollide = m.userData.ssaoSkip = true; m.renderOrder = 1; G.add(m);
  }

  // ---- the lights that move with things ----
  const tube = new THREE.PointLight(0xfffaf0, 1.3, 7, 1.5); tube.position.set(0.30, 1.25, -0.25); tube._lowKept = true;
  const hemi = new THREE.HemisphereLight(0xf6f8f8, 0xded6c8, 1.85); scene.add(tube, hemi);
  return {
    lights: { tube, hemi }, sunny,
    // k: how grey it is getting at the edges of your sight.
    tick(t, k) { const f = 1 - 0.30 * k; R.uDay.value = f; hemi.intensity = 1.85 * f; tube.intensity = 1.3 * f; sec.rotation.z = -Math.floor(t) / 60 * Math.PI * 2; },
    dispose() { R.dispose(); },
  };
}

// The room as its own steel sees it.
function env(c, ax, x, y, z) {
  const set = (a, b, d) => { c[0] = a; c[1] = b; c[2] = d; };
  if (ax === 1) { const X = mix(ROOM.x0, ROOM.x1, x), Z = mix(ROOM.z0, ROOM.z1, z); PANELS.some(([a, b]) => Math.abs(X - a) < 0.3 && Math.abs(Z - b) < 0.6) ? set(5, 4.95, 4.7) : set(0.80, 0.80, 0.77); }
  else if (ax === -2) set(0.52, 0.50, 0.46);
  else if (ax === -3 && Math.abs(x - 0.38) < 0.22 && y > 0.39 && y < 0.80) set(2.6, 2.8, 2.9);
  else y < 0.40 ? set(0.42, 0.50, 0.49) : set(0.72, 0.70, 0.66);
}

const NURSE = { shirt: "#8f88ba", pants: 0x6c669a, shoes: 0xf2f2f0, mask: false, hair: "#5a3a26", hairStyle: "pony" };
// What realms/needles.js otherwise says about its own room.
const SET = { exposure: 1.03, lamp: 0.28, corners: 0.10, smile: 0.45, bloom: { strength: 0.08, threshold: 0.98 }, travelerTone: 1, travelerEnv: 0.6, lanternMax: 0.4, selfTone: 0.86, back: 0xe9ecea, nurse: NURSE };

// Everything painted here, a sheet at a time, for whoever wants it done before
// the first visit rather than all at once inside it (main.js).
const warm = (rung, me) => [
  kitNoise, makeLino, makeCeil, makePaint, makeWood, makeArt, ...warmClinic(rung, me, { kinds: ["steel", "grain", "cloth", "crepe"], hair: NURSE.hairStyle }),
];

export { SET, kit, build, env, warm };
