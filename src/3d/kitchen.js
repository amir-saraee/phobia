// The Kitchen: where the spider trials happen when the player picks the
// everyday place (src/app/places.js). A lived-in kitchen by day: sage cupboards,
// oak worktops, pale tiles, a window over the sink, breakfast still on the
// table. It stands in for the old cellar's room (cellar.js) and answers to the
// same names, so the spider and every rule of the trial stay in
// realms/spiders.js.

import * as THREE from "three";
import { sceneQuality } from "./renderer.js";
import { FLOOR, mix, isLow, nz, noise as kitNoise, rng, bakedOnce, canvas, tex, tiles, makeWood, makePaint, makeCloth, at, box, lathe, cyl, ball, rod, bar, sheet, Room, makeSoft, paneMask, gardenView } from "./room-kit.js";
import { dress, Life } from "./kitchen-life.js";

const ROOM = { x0: -2.6, x1: 2.6, z0: -3.6, z1: 5.2, ceilY: 1.55 };
// The boxed-in bit of wall between the worktop and the back door: painted,
// dead flat, its face exactly at `z`. The last trial's spider sits on it.
const PIER = { x: 1.0, w: 1.04, z: -2.92, d: 0.68 };
const SINK = { x0: -1.72, x1: -0.24, y0: 0.08, y1: 1.16 };      // the window over the sink, in the far wall
const SIDE = { z0: 0.40, z1: 2.00, y0: -0.14, y1: 1.20 };        // the one by the table, in the left wall
const DOOR = { x0: 1.62, x1: 2.46, y1: 1.04, g0: -0.12, g1: 0.90 };
const TOP = -0.10, DEEP = 0.60;                                   // worktop height and depth
const TABLE = { x: -1.88, z: 1.24, w: 0.82, l: 1.50, y: -0.26 };

const C = {
  sage: 0x93a58c, cream: 0xf2ece0, wall: 0xf6eddd, white: 0xf7f5ef, oak: 0xd3a676, pine: 0xdcb98a, dark: 0x35312c, steel: 0xc9ccce, brass: 0xc2a265,
  terracotta: 0xb9714c, leaf: 0x5d8a48, leaf2: 0x7ba35a, blue: 0x5f7f9c, mustard: 0xd1a03f, coral: 0xd4715a,
};

// ---------- How the day is ----------
// Always daylight: morning, midday or afternoon, sun or cloud, by the visit.
// Nothing gets darker as the trials go on; the spider does the work.
const HOURS = {
  morning:   { sun: 0xffe6c0, sunI: 5.2, L: [1.00, 1.00, 1.02], el: 0.40, clock: [9, 40] },
  noon:      { sun: 0xfff3e0, sunI: 5.8, L: [1.04, 1.05, 1.08], el: 0.52, clock: [12, 20] },
  afternoon: { sun: 0xffdca8, sunI: 5.0, L: [1.03, 1.00, 0.95], el: 0.36, clock: [15, 35] },
};
function moodFor(V, rung) {
  const h = { dawn: "morning", morning: "morning", noon: "noon", afternoon: "afternoon", golden: "afternoon", dusk: "noon" }[V.hour.id] || "morning";
  const w = V.weather.id === "rain" ? "overcast" : V.weather.id, dull = w === "overcast" ? 1 : 0, hazy = w === "hazy" ? 0.4 : 0, H = HOURS[h];
  const day = 1 - dull * 0.22;
  return {
    everyday: true, hour: h, weather: w, dull, rung,
    bg: 0xdfe6ea, fog: 0.0025, fromWindow: true,
    // (Names the cellar's moods use: the room's lamps are the window here.)
    day: dull ? 0xe8eef4 : H.sun, spotI: H.sunI * (dull ? 0.30 : 1 - hazy * 0.35), soft: dull, clock: H.clock,
    bulbC: 0xfff1dc, bulbE: 0, pointI: 1.5 * day, fillC: 0xf2f5f8, groundC: 0xd9cdbb, fillI: 2.35 * day,
    L: H.L.map((v) => v * 13 * day), F: day, grey: dull, leaf: V.rng() < 0.5 ? 0.55 : 0,
  };
}

// ---------- Its own textures ----------
const TILE_T = 1.68;
const makeFloor = tiles({ T: TILE_T, nx: 4, ny: 4, size: 1024, joint: 0.004, edge: 0.005, lift: 0.0009, rough: 0.36, seed: 11, grout: [0.60, 0.575, 0.54], face: (u, v, R, o) => {
  const a = nz(0, u + R[0], v + R[1]), b = nz(1, u * 2 + R[1], v * 2), c = nz(3, u * 2, v * 2 + R[2]), vein = Math.abs(nz(1, u * 1 + R[2], v * 1 + R[0]) - 0.5);
  const l = 0.80 + (R[0] - 0.5) * 0.055 + (a - 0.5) * 0.10 + (b - 0.5) * 0.05 + (c - 0.5) * 0.06 - (vein < 0.02 ? (0.02 - vein) * 2.2 : 0);
  o[0] = l * 1.0; o[1] = l * 0.965; o[2] = l * 0.905; o[3] = (b - 0.5) * 0.0005 + (c - 0.5) * 0.00025; o[4] = 0.34 + a * 0.14 + c * 0.10;
} });
const SPLASH_T = 0.6;
const makeSplash = tiles({ T: SPLASH_T, nx: 3, ny: 6, half: true, size: 512, joint: 0.003, edge: 0.012, lift: 0.0022, seed: 7, grout: [0.80, 0.79, 0.76], face: (u, v, R, o) => {
  const l = 0.93 + (R[0] - 0.5) * 0.05 + (nz(0, u, v) - 0.5) * 0.03; o[0] = l; o[1] = l * 0.995; o[2] = l * 0.97; o[3] = (nz(0, u * 2 + R[1], v * 2) - 0.5) * 0.0022; o[4] = 0.17;
} });
// Everything printed or drawn, on one sheet. [x, y, w, h] in 1/16ths.
const ART = { news: [0, 0, 8, 6], print1: [8, 0, 4, 5.5], print2: [12, 0, 4, 5.5], kid1: [0, 6, 4, 4], kid2: [4, 6, 4, 4], kid3: [8, 6, 4, 4], clock: [12, 6, 4, 4], cereal: [0, 10, 3, 5], mag: [3, 10, 4, 5], towel: [8, 10, 4, 5], label: [12, 10, 4, 1.2] };
const makeArt = bakedOnce((low) => {
  const S = low ? 512 : 1024, c = canvas(S), x = c.getContext("2d"), r = rng(88), U = S / 16;
  const on = ([a, b, w, h], bg, draw) => { x.save(); x.beginPath(); x.rect(a * U, b * U, w * U, h * U); x.clip(); x.translate(a * U, b * U); x.fillStyle = bg; x.fillRect(0, 0, w * U, h * U); x.scale(U, U); draw(w, h); x.restore(); };
  const lines = (x0, y0, w, n, gap, ink, a = 0.62) => { x.fillStyle = ink; for (let i = 0; i < n; i++) { let q = x0; const e = x0 + (i === n - 1 ? w * 0.6 : w); while (q < e) { const l = 0.05 + r() * 0.16; x.globalAlpha = a * (0.75 + r() * 0.25); x.fillRect(q, y0 + i * gap, Math.min(l, e - q), gap * 0.42); q += l + 0.035; } } x.globalAlpha = 1; };
  on(ART.news, "#e9e5da", (w, h) => {
    for (const p of [0, 1]) {
      const o = p * w / 2; x.fillStyle = "#3a3835"; x.fillRect(o + 0.3, 0.32, 3.2, 0.34); x.fillRect(o + 0.3, 0.74, 3.4, 0.02);
      x.fillStyle = "#8e979b"; x.fillRect(o + 0.3, 0.95, 2.1, 1.35); x.fillStyle = "#c5c9c6"; x.fillRect(o + 0.3, 0.95, 2.1, 0.6); x.fillStyle = "#5e6a5c"; x.beginPath(); x.moveTo(o + 0.3, 2.3); x.lineTo(o + 1.0, 1.4); x.lineTo(o + 1.6, 1.9); x.lineTo(o + 2.4, 1.5); x.lineTo(o + 2.4, 2.3); x.fill();
      for (let k = 0; k < 4; k++) lines(o + 0.3 + k * 0.86, k < 3 ? 2.55 : 1.0, 0.76, k < 3 ? 27 : 40, 0.12, "#3d3b38");
    }
    x.fillStyle = "rgba(90,84,70,0.25)"; x.fillRect(w / 2 - 0.03, 0, 0.06, h);
  });
  const leafy = (hue, l) => (w, h) => { x.strokeStyle = `hsl(${hue},28%,${l}%)`; x.fillStyle = x.strokeStyle; x.lineWidth = 0.05; x.beginPath(); x.moveTo(w / 2, h - 0.8); x.quadraticCurveTo(w / 2 + 0.2, h / 2, w / 2 - 0.1, 0.9); x.stroke(); for (let i = 0; i < 9; i++) { const t = i / 9, y = mix(h - 1.2, 1.0, t), s = i & 1 ? 1 : -1; x.save(); x.translate(w / 2 + 0.05, y); x.rotate(s * (0.9 - t * 0.35)); x.beginPath(); x.ellipse(0, -0.55, 0.17, 0.55 * (1 - t * 0.35), 0, 0, 7); x.fill(); x.restore(); } };
  on(ART.print1, "#f3efe4", leafy(122, 34)); on(ART.print2, "#f1ece2", leafy(24, 46));
  const crayon = (col, w2, fn) => { x.strokeStyle = col; x.lineWidth = w2; x.lineCap = "round"; x.beginPath(); fn(); x.stroke(); };
  on(ART.kid1, "#fbf9f2", () => { crayon("#4b8f3f", 0.14, () => { for (let i = 0; i < 18; i++) { x.moveTo(0.2 + i * 0.2, 3.7); x.lineTo(0.3 + i * 0.2, 3.35 + r() * 0.15); } }); crayon("#c4483a", 0.1, () => { x.rect(1.1, 1.9, 1.5, 1.4); x.moveTo(0.9, 1.95); x.lineTo(1.85, 1.0); x.lineTo(2.8, 1.95); }); crayon("#3a6fb0", 0.08, () => { x.rect(1.35, 2.2, 0.4, 0.4); x.rect(2.0, 2.5, 0.35, 0.8); }); crayon("#e8a92b", 0.12, () => { x.arc(3.3, 0.75, 0.32, 0, 7); for (let i = 0; i < 8; i++) { const a = i * 0.785; x.moveTo(3.3 + Math.cos(a) * 0.45, 0.75 + Math.sin(a) * 0.45); x.lineTo(3.3 + Math.cos(a) * 0.65, 0.75 + Math.sin(a) * 0.65); } }); });
  on(ART.kid2, "#f6f3ea", () => { for (const [cx, s, k] of [[1.0, 1.25, "#3a6fb0"], [2.0, 1.0, "#c4483a"], [2.9, 0.7, "#8a55a5"]]) crayon(k, 0.09, () => { const y = 3.4, t = y - s * 1.9; x.arc(cx, t, s * 0.28, 0, 7); x.moveTo(cx, t + s * 0.28); x.lineTo(cx, y - s * 0.6); x.lineTo(cx - s * 0.25, y); x.moveTo(cx, y - s * 0.6); x.lineTo(cx + s * 0.25, y); x.moveTo(cx - s * 0.4, y - s * 1.1); x.lineTo(cx + s * 0.4, y - s * 1.1); }); });
  on(ART.kid3, "#fdfbf4", () => { ["#d0473d", "#e58b2c", "#e8c63a", "#58a052", "#3f7fc0", "#7d59a8"].forEach((k, i) => crayon(k, 0.16, () => x.arc(2, 3.1, 1.75 - i * 0.18, Math.PI, 0))); });
  on(ART.clock, "#fbfaf5", (w) => { const m = w / 2; x.fillStyle = "#fbfaf5"; x.beginPath(); x.arc(m, m, m, 0, 7); x.fill(); x.fillStyle = "#33312d"; for (let i = 0; i < 60; i++) { x.save(); x.translate(m, m); x.rotate(i * Math.PI / 30); const b = i % 5 === 0; x.fillRect(b ? -0.035 : -0.012, -1.84, b ? 0.07 : 0.024, b ? 0.27 : 0.12); x.restore(); } });
  on(ART.cereal, "#e0a63c", (w, h) => { x.fillStyle = "#f6ead0"; x.beginPath(); x.ellipse(w / 2, h * 0.68, 1.1, 0.75, 0, 0, 7); x.fill(); x.fillStyle = "#c78a35"; for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(w / 2 + (r() - 0.5) * 1.7, h * 0.66 + (r() - 0.5) * 0.9, 0.11, 0, 7); x.fill(); } x.fillStyle = "#7c3a23"; x.fillRect(0.3, 0.5, w - 0.6, 0.62); x.fillStyle = "#f6ead0"; x.fillRect(0.55, 0.68, w - 1.1, 0.26); });
  on(ART.mag, "#cfdde0", (w, h) => { x.fillStyle = "#6f98a5"; x.fillRect(0, h * 0.55, w, h * 0.45); x.fillStyle = "#f4efe4"; x.fillRect(0.3, 0.35, w - 0.6, 0.7); lines(0.3, 1.3, 1.5, 6, 0.2, "#f4efe4", 0.9); });
  on(ART.towel, "#f2eee4", (w, h) => { x.fillStyle = "#7b94a8"; for (let i = 0; i < 9; i++) x.fillRect(0, 0.35 + i * 0.52, w, i % 3 === 1 ? 0.22 : 0.07); for (let i = 0; i < 5; i++) { x.globalAlpha = 0.35; x.fillRect(0.4 + i * 0.8, 0, 0.09, h); x.globalAlpha = 1; } });
  on(ART.label, "#f5f1e6", (w) => { for (let k = 0; k < 5; k++) lines(0.15 + k * 0.78, 0.3, 0.45, 3, 0.22, "#5c5546", 0.8); });
  return tex(c, { repeat: false });
});

// ---------- The room ----------
// opts: { mood, rung 0–4, home {x,z} | null (wall trial), stand, cover, seed }
function build(opts) {
  const { mood, home, stand, cover } = opts, rung = opts.rung | 0, low = isLow(), q = sceneQuality(), r = rng(opts.seed || 1);
  const wall = 0.26, X0 = ROOM.x0, X1 = ROOM.x1, Z0 = ROOM.z0, Z1 = ROOM.z1, CY = ROOM.ceilY;
  const f = mood.F, L = mood.L, mid = (a, b) => (a + b) / 2, half = (a, b) => (b - a) / 2;
  const K = new Room({
    name: "kitchen", seed: opts.seed || 1, shell: { x0: X0, x1: X1, y0: FLOOR, y1: CY, z0: Z0, z1: Z1 },
    windows: [
      { c: [mid(SINK.x0, SINK.x1), mid(SINK.y0, SINK.y1), Z0], u: [half(SINK.x0, SINK.x1), 0, 0], v: [0, half(SINK.y0, SINK.y1), 0], n: [0, 0, 1], L },
      { c: [X0, mid(SIDE.y0, SIDE.y1), mid(SIDE.z0, SIDE.z1)], u: [0, 0, half(SIDE.z0, SIDE.z1)], v: [0, half(SIDE.y0, SIDE.y1), 0], n: [1, 0, 0], L },
      { c: [mid(DOOR.x0, DOOR.x1), mid(DOOR.g0, DOOR.g1), Z0], u: [half(DOOR.x0, DOOR.x1) - 0.08, 0, 0], v: [0, half(DOOR.g0, DOOR.g1), 0], n: [0, 0, 1], L: L.map((v) => v * 0.9) },
    ],
    // White walls and a pale floor hand the light round: warm from below.
    fill: { up: [1.06 * f, 1.03 * f, 0.98 * f], down: [1.30 * f, 1.20 * f, 1.05 * f] },
  });
  const G = K.group, add = (...a) => K.add(...a), T = (M, ...a) => M.clone().multiply(at(...a));
  const oak = (w, h, d, m, c = C.oak, b = 0.004, along) => add("wood", box(w, h, d, b), c, m, { wood: true, vary: 0.07, along });
  // A board among boards: no edge of its own to catch the light.
  const stave = (w, h, d, m, c) => add("wood", new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.3), 1, Math.ceil(d / 0.3)), c, m, { wood: true, vary: 0.08, fine: true });
  const paint = (w, h, d, m, c = C.sage, b = 0.003) => add("paint", box(w, h, d, b), c, m);
  const art = (key, w, h, m, kind = "print") => { const [a, b, c, d] = ART[key], g = new THREE.PlaneGeometry(w, h), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, (a + U.getX(i) * c) / 16, 1 - (b + (1 - U.getY(i)) * d) / 16); return add(kind, g, 0xffffff, m); };

  // ---- the shell ----
  const holes = { far: [[SINK.x0, SINK.x1, SINK.y0, SINK.y1], [DOOR.x0, DOOR.x1, FLOOR, DOOR.y1]], left: [[SIDE.z0, SIDE.z1, SIDE.y0, SIDE.y1]] };
  const fl = { u: [-1.98, -1.4, 0.48, 1.52, 1.98], v: [-2.98, -2.9, -0.95, -0.3, 0.5, 2.0] };
  add("floor", sheet({ u0: X0, u1: X1, v0: Z0, v1: Z1, put: (u, v) => [u, FLOOR, v], normal: [0, 1, 0], step: 0.22, lines: fl, uv: (u, v) => [u / TILE_T + 0.13, v / TILE_T] }), 0xffffff, null, { fine: true });
  const plain = (o) => add("wall", sheet({ step: 0.30, uv: (u, v) => [u / 0.5, v / 0.5], ...o }), C.wall, null, { fine: true });
  plain({ u0: X0, u1: X1, v0: FLOOR, v1: CY, put: (u, v) => [u, v, Z0], normal: [0, 0, 1], holes: holes.far, lines: { u: [-1.98], v: [TOP, 0.40, 1.12] } });
  plain({ u0: Z0, u1: Z1, v0: FLOOR, v1: CY, put: (u, v) => [X0, v, u], normal: [1, 0, 0], holes: holes.left, lines: { u: [-2.98, -0.86], v: [TOP, 0.40, 1.12] } });
  plain({ u0: Z0, u1: Z1, v0: FLOOR, v1: CY, put: (u, v) => [X1, v, u], normal: [-1, 0, 0], lines: { u: [-2.8, -1.05, -0.3], v: [0.8] } });
  plain({ u0: X0, u1: X1, v0: FLOOR, v1: CY, put: (u, v) => [u, v, Z1], normal: [0, 0, -1] });
  add("wall", sheet({ u0: X0, u1: X1, v0: Z0, v1: Z1, put: (u, v) => [u, CY, v], normal: [0, -1, 0], step: 0.42, uv: (u, v) => [u / 0.5, v / 0.5] }), C.white, null, { fine: true });
  // the pier
  const px0 = PIER.x - PIER.w / 2, px1 = PIER.x + PIER.w / 2;
  plain({ u0: px0, u1: px1, v0: FLOOR, v1: CY, put: (u, v) => [u, v, PIER.z], normal: [0, 0, 1], step: 0.16 });
  for (const [x, n] of [[px0, -1], [px1, 1]]) plain({ u0: Z0, u1: PIER.z, v0: FLOOR, v1: CY, put: (u, v) => [x, v, u], normal: [n, 0, 0], lines: { u: [], v: [TOP] } });
  K.solid(px0, px1, Z0, PIER.z, CY, { wall: true });
  // skirting, a little proud
  const skirt = (x0, x1, z0, z1) => { const w = Math.abs(x1 - x0), d = Math.abs(z1 - z0), g = box(Math.max(w, 0.016), 0.11, Math.max(d, 0.016), 0.005); add("paint", g, C.white, at(mid(x0, x1), FLOOR + 0.055, mid(z0, z1)), { fine: true }); };
  skirt(px0, px1, PIER.z + 0.008, PIER.z + 0.008); skirt(X0 + 0.008, X0 + 0.008, -0.86, Z1); skirt(X1 - 0.008, X1 - 0.008, -0.28, Z1); skirt(X1 - 0.008, X1 - 0.008, Z0, -2.72); skirt(px1 + 0.008, px1 + 0.008, Z0, PIER.z);

  // ---- windows, the back door, the door to the hall ----
  // Reveals, a board, and a white frame with its bars. `put(a, y, d)`: along
  // the wall, up, and out through it.
  const opening = (a0, a1, y0, y1, put, inward, cols, rowsN, sill) => {
    const tint = 1, face = (o) => add("wall", sheet({ step: 0.5, ...o }), C.white, null, { fine: true, tint: () => tint });
    const along = put(1, 0, 0).map((v, i) => v - put(0, 0, 0)[i]);
    face({ u0: a0, u1: a1, v0: 0, v1: wall, put: (u, v) => put(u, y1, v), normal: [0, -1, 0] });
    if (sill) face({ u0: a0, u1: a1, v0: 0, v1: wall, put: (u, v) => put(u, y0, v), normal: [0, 1, 0] });
    face({ u0: y0, u1: y1, v0: 0, v1: wall, put: (u, v) => put(a0, u, v), normal: along });
    face({ u0: y0, u1: y1, v0: 0, v1: wall, put: (u, v) => put(a1, u, v), normal: along.map((v) => -v) });
    const piece = (a, y, w, h, d = 0.05, dep = wall * 0.62) => { const p = put(a, y, dep), side = Math.abs(along[2]) > 0.5; add("paint", box(side ? d : w, h, side ? w : d, 0.004), C.white, at(...p), { fine: true }); };
    const w = a1 - a0, h = y1 - y0;
    piece(mid(a0, a1), y0 + 0.03, w, 0.06); piece(mid(a0, a1), y1 - 0.03, w, 0.06); piece(a0 + 0.03, mid(y0, y1), 0.06, h); piece(a1 - 0.03, mid(y0, y1), 0.06, h);
    for (let i = 1; i < cols; i++) piece(mix(a0, a1, i / cols), mid(y0, y1), 0.055, h);
    for (let i = 1; i < rowsN; i++) piece(mid(a0, a1), mix(y0, y1, i / rowsN), w, 0.03, 0.036);
  };
  opening(SINK.x0, SINK.x1, SINK.y0, SINK.y1, (a, y, d) => [a, y, Z0 - d], [0, 0, 1], 3, 1, true);
  opening(SIDE.z0, SIDE.z1, SIDE.y0, SIDE.y1, (a, y, d) => [X0 - d, y, a], [1, 0, 0], 2, 2, true);
  oak(SINK.x1 - SINK.x0 + 0.06, 0.028, 0.20, at(mid(SINK.x0, SINK.x1), SINK.y0 + 0.010, Z0 - 0.06), C.white); // sill board
  add("paint", box(0.22, 0.03, SIDE.z1 - SIDE.z0 + 0.10, 0.006), C.white, at(X0 - 0.03, SIDE.y0 + 0.012, mid(SIDE.z0, SIDE.z1)), { fine: true });
  // the back door: a stable-green slab, glazed above, with a brass handle
  {
    opening(DOOR.x0, DOOR.x1, FLOOR, DOOR.y1, (a, y, d) => [a, y, Z0 - d], [0, 0, 1], 1, 1, false);
    add("paint", box(DOOR.x1 - DOOR.x0, 0.06, wall + 0.04, 0.006), 0xb9b1a3, at(mid(DOOR.x0, DOOR.x1), FLOOR - 0.012, Z0 - wall / 2 + 0.01));
    const x = mid(DOOR.x0, DOOR.x1), w = DOOR.x1 - DOOR.x0 - 0.12, z = Z0 - 0.13, y0 = FLOOR + 0.05, y1 = DOOR.y1 - 0.06, st = 0.095;
    const P = (px, py, pw, ph, d = 0.044, dz = 0) => add("doorP", box(pw, ph, d, 0.005), 0x6d8a86, at(px, py, z + dz));
    P(x - w / 2 + st / 2, mid(y0, y1), st, y1 - y0); P(x + w / 2 - st / 2, mid(y0, y1), st, y1 - y0); P(x, y1 - st / 2, w, st); P(x, y0 + 0.11, w, 0.22); P(x, DOOR.g0 - 0.06, w, 0.12);
    P(x, mid(y0 + 0.22, DOOR.g0 - 0.12), w - st * 2 + 0.01, DOOR.g0 - 0.12 - y0 - 0.21, 0.02); P(x, mid(DOOR.g0, y1 - st), 0.028, y1 - st - DOOR.g0, 0.032); P(x, mid(DOOR.g0, y1 - st), w - st * 2, 0.028, 0.032);
    add("doorS", box(0.028, 0.16, 0.008, 0.003), C.brass, at(x - w / 2 + 0.047, -0.03, z + 0.026)); add("doorS", rod([[0, 0, 0], [0, 0, 0.045], [0.02, 0, 0.055], [0.10, 0, 0.055]], 0.008, 10), C.brass, at(x - w / 2 + 0.047, 0, z + 0.026));
    add("cloth", box(0.66, 0.016, 0.42, 0.006), 0x8c7a5f, at(x, FLOOR + 0.009, Z0 + 0.30), { uv: 0.02 });   // the mat
  }
  // the door you came in by, and its frame
  {
    const w = 0.86, z = Z1 - 0.012, h = 2.02, y = FLOOR + h / 2, paint = (w, h, d, m, c = C.white, b = 0.003) => add("near", box(w, h, d, b), c, m);
    paint(w, h, 0.03, at(0, y, z), C.white, 0.004);
    for (const [cx, cy, pw, ph] of [[-0.2, 0.45, 0.28, 0.82], [0.2, 0.45, 0.28, 0.82], [-0.2, -0.52, 0.28, 0.72], [0.2, -0.52, 0.28, 0.72]]) for (const [dx, dy, a, b] of [[0, ph / 2, pw, 0.02], [0, -ph / 2, pw, 0.02], [pw / 2, 0, 0.02, ph], [-pw / 2, 0, 0.02, ph]]) paint(a, b, 0.012, at(cx + dx, cy + dy, z - 0.018), 0xe9e5dc);
    for (const s of [-1, 1]) paint(0.08, h + 0.08, 0.05, at(s * (w / 2 + 0.045), y + 0.03, z - 0.012), C.white, 0.006); paint(w + 0.17, 0.08, 0.05, at(0, FLOOR + h + 0.045, z - 0.012), C.white, 0.006);
    add("near", ball(0.026, 12), C.brass, at(-0.36, 0, z - 0.06)); add("near", cyl(0.009, 0.05, 8), C.brass, at(-0.36, 0, z - 0.012, -Math.PI / 2));
  }

  // ---- cupboards ----
  // In a run's own frame: x along it, y up from the floor, z out of the wall.
  const far = at(0, FLOOR, Z0), left = at(X0, FLOOR, 0, 0, Math.PI / 2);   // (left: its x runs toward -z)
  const handle = (M, x, y, z, w = 0.11, upright = false) => add("steel", rod(upright ? [[0, -w / 2, 0], [0, -w / 2, 0.026], [0, w / 2, 0.026], [0, w / 2, 0]] : [[-w / 2, 0, 0], [-w / 2, 0, 0.026], [w / 2, 0, 0.026], [w / 2, 0, 0]], 0.0052, 18, 6), C.brass, T(M, x, y, z));
  const door = (M, x, y, z, w, h, c = C.sage) => {
    const e = 0.058, g = 0.004, W = w - g, H = h - g;
    paint(W - e, H - e, 0.012, T(M, x, y, z + 0.004), c); paint(e, H, 0.020, T(M, x - W / 2 + e / 2, y, z + 0.008), c); paint(e, H, 0.020, T(M, x + W / 2 - e / 2, y, z + 0.008), c);
    paint(W - e * 2, e, 0.020, T(M, x, y + H / 2 - e / 2, z + 0.008), c); paint(W - e * 2, e, 0.020, T(M, x, y - H / 2 + e / 2, z + 0.008), c);
  };
  const FRONT = DEEP - 0.055, LOW0 = 0.105, LOW1 = 0.855;
  const base = (M, x0, x1, kind) => {
    const x = mid(x0, x1), w = x1 - x0;
    if (kind === "drawers") { let y = LOW1; for (const h of [0.17, 0.26, 0.32]) { paint(w - 0.004, h - 0.004, 0.02, T(M, x, y - h / 2, FRONT + 0.008), C.sage); handle(M, x, y - h / 2 + (h > 0.2 ? h * 0.18 : 0), FRONT + 0.018, 0.14); y -= h; } } else if (kind === "pair") for (const s of [-1, 1]) { door(M, x + s * w / 4, mid(LOW0, LOW1), FRONT, w / 2, LOW1 - LOW0); handle(M, x + s * 0.045, LOW1 - 0.13, FRONT + 0.018, 0.11, true); } else { door(M, x, mid(LOW0, LOW1), FRONT, w, LOW1 - LOW0); handle(M, x + (kind === "l" ? 1 : -1) * (w / 2 - 0.05), LOW1 - 0.13, FRONT + 0.018, 0.11, true); }
  };
  const carcass = (M, x0, x1) => { paint(x1 - x0, LOW1 - LOW0 + 0.005, FRONT, T(M, mid(x0, x1), mid(LOW0, LOW1), FRONT / 2), 0x7c8d76); add("paint", box(x1 - x0, 0.10, 0.02, 0.002), 0x6f7f69, T(M, mid(x0, x1), 0.05, FRONT - 0.05), { fine: true }); };
  // the far run: drawers, the sink, a cupboard by the pier
  carcass(far, -2.0, px0 - 0.004); base(far, -1.98, -1.42, "drawers"); base(far, -1.40, -0.54, "pair"); base(far, -0.52, px0 - 0.006, "pair");
  // the left run: corner, cooker, drawers
  carcass(left, 0.86, 2.99); base(left, 0.88, 1.44, "r"); base(left, 2.06, 2.44, "l"); base(left, 2.46, 2.98, "r");
  paint(0.012, 0.76, DEEP - 0.03, T(left, 0.862, mid(LOW0, LOW1), DEEP / 2 - 0.015), C.sage);
  paint(0.07, LOW1 - LOW0, 0.02, T(far, -2.005, mid(LOW0, LOW1), FRONT + 0.008), C.sage); paint(0.07, LOW1 - LOW0, 0.02, T(left, 3.005, mid(LOW0, LOW1), FRONT + 0.008), C.sage);
  K.solid(X0, px0, Z0, Z0 + DEEP, TOP); K.solid(X0, X0 + DEEP, Z0 + DEEP, -0.86, TOP);
  // worktops: oak staves, open where the sink and hob go
  const top = (M, x0, x1, z0, z1) => { const n = Math.max(1, Math.round((z1 - z0) / 0.12)); for (let i = 0; i < n; i++) stave(x1 - x0, 0.038, (z1 - z0) / n, T(M, mid(x0, x1), 0.881, mix(z0, z1, (i + 0.5) / n)), C.oak); };
  const SX = -0.97, SW = 0.60;
  top(far, X0, SX - SW / 2, 0, DEEP + 0.02); top(far, SX + SW / 2, px0, 0, DEEP + 0.02); top(far, SX - SW / 2, SX + SW / 2, 0, 0.10);
  top(left, 0.85, 2.98, 0, DEEP + 0.02);
  // tiles behind them, and up to the shelves
  const SP = 0.42, tile = (o) => add("splash", sheet({ step: 0.3, uv: (u, v) => [u / SPLASH_T, v / SPLASH_T], ...o }), 0xffffff, null, { fine: true });
  tile({ u0: X0, u1: px0, v0: TOP, v1: SP, put: (u, v) => [u, v, Z0 + 0.007], normal: [0, 0, 1], holes: [[SINK.x0, SINK.x1, SINK.y0, SP + 1]] });
  tile({ u0: Z0, u1: -0.86, v0: TOP, v1: SP + 0.02, put: (u, v) => [X0 + 0.007, v, u], normal: [1, 0, 0] });
  tile({ u0: -2.32, u1: -1.42, v0: SP, v1: 0.72, put: (u, v) => [X0 + 0.007, v, u], normal: [1, 0, 0] });
  // the sink: a white butler's, with a swan-neck tap
  {
    const y = 0.88, z = 0.10, d = 0.54, h = 0.24, t = 0.022, W = (w, hh, dd, x, yy, zz, o) => add("china", box(w, hh, dd, 0.007), C.white, T(far, x, yy, zz), { fine: true, ...o });
    W(SW, h, t, SX, y - h / 2 + 0.012, z + d - t / 2); W(SW, h, t, SX, y - h / 2 + 0.006, z + t / 2); W(t, h, d, SX - SW / 2 + t / 2, y - h / 2 + 0.010, z + d / 2); W(t, h, d, SX + SW / 2 - t / 2, y - h / 2 + 0.010, z + d / 2); W(SW, t, d, SX, y - h + 0.02, z + d / 2);
    add("steel", cyl(0.036, 0.006, 16), C.steel, T(far, SX, y - h + 0.031, z + d / 2));
    add("steel", cyl(0.022, 0.05, 14, 0.004), C.steel, T(far, SX, 0.90, 0.055)); add("steel", rod([[0, 0, 0], [0, 0.22, 0], [0, 0.30, 0.05], [0, 0.31, 0.12], [0, 0.26, 0.17], [0, 0.22, 0.175]], 0.011, 26, 9), C.steel, T(far, SX, 0.93, 0.055)); add("steel", bar([0, 0, 0], [0.07, 0.02, 0.0], 0.006), C.steel, T(far, SX, 0.96, 0.055));
    // washing-up: a bottle, a sponge, a rack of plates
    add("gloss", lathe([[0, 0], [0.03, 0], [0.032, 0.01], [0.032, 0.12], [0.014, 0.16], [0.012, 0.18], [0.014, 0.185], [0.014, 0.205], [0, 0.207]], 14), 0x8fb98a, T(far, SX - 0.38, 0.90, 0.10)); add("cloth", box(0.09, 0.028, 0.06, 0.006), 0xe2b94a, T(far, SX - 0.42, 0.914, 0.24, 0, 0.3), { uv: 0.03 });
    const RX = -0.36; for (const s of [0, 1]) add("steel", rod([[-0.17, 0, 0], [0.17, 0, 0], [0.17, 0, 0.30], [-0.17, 0, 0.30]], 0.0035, 26, 5, true), C.steel, T(far, RX, 0.915 + s * 0.10, 0.14)); for (let i = 0; i < 9; i++) add("steel", bar([0, 0, 0], [0, 0, 0.30], 0.0022, 5), C.steel, T(far, RX - 0.16 + i * 0.04, 0.917, 0.14)); for (const [a, b] of [[-0.17, 0], [0.17, 0], [0.17, 0.3], [-0.17, 0.3]]) add("steel", bar([0, 0, 0], [0, 0.11, 0], 0.003, 5), C.steel, T(far, RX + a, 0.912, 0.14 + b));
    const plate = lathe([[0, 0], [0.06, 0], [0.075, 0.004], [0.115, 0.016], [0.118, 0.019], [0.112, 0.019], [0.072, 0.008], [0, 0.006]], 28); for (let i = 0; i < 5; i++) add("china", plate.clone(), [C.white, 0xdfe6e6, C.white, 0xaebfc8, C.white][i], T(far, RX - 0.10 + i * 0.045, 1.035, 0.29, 0, 0, Math.PI / 2 - 0.12)); plate.dispose();
    mug(T(far, RX + 0.12, 0.922, 0.22, Math.PI, 0.6, 0), 0xd4715a);
  }
  function mug(M, c, s = 1) { add("china", lathe([[0, 0.004], [0.030, 0.0], [0.036, 0.004], [0.040, 0.03], [0.040, 0.088], [0.0385, 0.091], [0.036, 0.088], [0.035, 0.012], [0, 0.010]].map(([a, b]) => [a * s, b * s]), 18), c, M); add("china", rod([[0.038, 0.074, 0], [0.062, 0.070, 0], [0.066, 0.045, 0], [0.052, 0.024, 0], [0.038, 0.022, 0]].map((p) => p.map((v) => v * s)), 0.0052 * s, 12, 6), c, M.clone()); }
  // the cooker: black glass, a steel bar with a tea towel over it, a hood
  {
    const x = 1.75, w = 0.60;
    paint(w, LOW1 - 0.03, 0.02, T(left, x, 0.03 + (LOW1 - 0.03) / 2 + 0.03, FRONT + 0.004), 0xd9dbda, 0.004);
    add("gloss", box(w - 0.07, 0.42, 0.012, 0.004), 0x1d1f21, T(left, x, 0.40, FRONT + 0.016)); add("steel", bar([-0.23, 0, 0], [0.23, 0, 0], 0.009, 10), C.steel, T(left, x, 0.67, FRONT + 0.055)); for (const s of [-1, 1]) add("steel", bar([0, 0, 0], [0, 0, 0.045], 0.006), C.steel, T(left, x + s * 0.21, 0.67, FRONT + 0.012));
    for (let i = 0; i < 4; i++) add("steel", cyl(0.018, 0.022, 14, 0.004), 0x9fa3a6, T(left, x - 0.2 + i * 0.133, 0.775, FRONT + 0.013, Math.PI / 2));
    add("gloss", box(0.58, 0.006, 0.51, 0.003), 0x17181a, T(left, x, 0.903, 0.31)); const ring = (a, b, rr) => add("paint", new THREE.TorusGeometry(rr, 0.0011, 4, low ? 20 : 36), 0x8b8f92, T(left, x + a, 0.9082, b, Math.PI / 2)); ring(-0.14, 0.20, 0.07); ring(0.14, 0.20, 0.09); ring(-0.14, 0.43, 0.09); ring(0.14, 0.43, 0.07);
    // the towel
    const g = new THREE.PlaneGeometry(0.30, 0.52, low ? 6 : 12, low ? 10 : 20), P = g.attributes.position, U = g.attributes.uv, [ax, ay, aw, ah] = ART.towel;
    for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = P.getY(i) + 0.26, s = v / 0.52, over = s < 0.62; const y = over ? -0.32 + v : 0.002 - (v - 0.3224), zz = (over ? 0.015 : -0.012) + Math.sin(u * 30) * 0.004 * (over ? 1 - s : 0.6); P.setXYZ(i, u * (1 - 0.06 * (over ? s : 1)), Math.min(y, 0.011), zz); U.setXY(i, (ax + U.getX(i) * aw) / 16, 1 - (ay + (1 - U.getY(i)) * ah) / 16); }
    g.computeVertexNormals(); add("print", g, 0xffffff, T(left, x + 0.04, 0.67, FRONT + 0.055));
    // the hood: a plain white canopy and its flue
    paint(0.60, 0.07, 0.48, T(left, x, 1.735, 0.24), C.white, 0.006); const hood = lathe([[0.42, 0], [0.42, 0.01], [0.20, 0.26], [0.17, 0.30]], 4); hood.rotateY(Math.PI / 4); hood.scale(1, 1, 0.80); hood.computeVertexNormals(); add("paint", hood.toNonIndexed(), C.white, T(left, x, 1.77, 0.24), {}); paint(0.26, CY + 1 - 2.05, 0.26, T(left, x, (CY + 1 + 2.05) / 2, 0.14), C.white);
    K.shade(X0, X0 + 0.48, 0.70, 0.80, -2.05, -1.45); K.shade(X0, X0 + 0.28, 0.8, CY, -1.90, -1.60);
    // a kettle on the front ring
    const kx = x + 0.14, kz = 0.20; add("gloss", lathe([[0, 0], [0.078, 0], [0.086, 0.012], [0.084, 0.06], [0.064, 0.12], [0.040, 0.142], [0, 0.146]], 24), 0x4f7480, T(left, kx, 0.908, kz)); add("gloss", ball(0.012, 10), 0x2c2a27, T(left, kx, 1.066, kz)); add("gloss", rod([[0.074, 0.05, 0], [0.11, 0.085, 0], [0.128, 0.118, 0]], 0.012, 10), 0x4f7480, T(left, kx, 0.908, kz, 0, 0.5)); add("gloss", rod([[-0.06, 0.12, 0], [-0.05, 0.20, 0], [0.05, 0.20, 0], [0.06, 0.12, 0]], 0.007, 18), 0x2c2a27, T(left, kx, 0.908, kz, 0, 0.5));
  }
  // things on the left worktop
  {
    paint(0.27, 0.17, 0.17, T(left, 1.10, 0.985, 0.17), 0xe9ddc4, 0.028); for (const s of [-1, 1]) add("gloss", box(0.20, 0.004, 0.026, 0.001), 0x2b2926, T(left, 1.10, 1.0705, 0.17 + s * 0.032));
    oak(0.30, 0.42, 0.02, T(left, 2.36, 1.105, 0.075, -0.16), 0xbd8a57, 0.008); oak(0.24, 0.30, 0.018, T(left, 2.52, 1.045, 0.115, -0.2), 0xe0bd8e, 0.008);
    add("china", lathe([[0, 0], [0.05, 0], [0.058, 0.01], [0.056, 0.14], [0.062, 0.155], [0.056, 0.155], [0.050, 0.02], [0, 0.015]], 18), 0xdad3c2, T(left, 2.18, 0.90, 0.13)); for (let i = 0; i < 6; i++) { const a = i * 1.05, l = 0.25 + r() * 0.07; add("wood", bar([0, 0.02, 0], [Math.cos(a) * 0.055, l, Math.sin(a) * 0.055], 0.005, 6), i % 3 ? C.pine : 0x8a5f3c, T(left, 2.18, 0.90, 0.13)); add("wood", ball(0.02, 8), i % 3 ? C.pine : 0x8a5f3c, T(left, 2.18 + Math.cos(a) * 0.058, 0.90 + l + 0.014, 0.13 + Math.sin(a) * 0.058, 0, -a, 0, [0.35, 1.4, 1])); }
    // bread on its board
    oak(0.36, 0.022, 0.22, T(left, 1.16, 0.911, 0.44, 0, 0.12), 0xc49762, 0.006); const loaf = ball(0.075, 20); loaf.scale(1.5, 0.95, 0.9); add("crumb", loaf, 0xc08646, T(left, 1.12, 0.968, 0.44, 0, 0.12)); for (let i = 0; i < 2; i++) add("crumb", box(0.012, 0.10, 0.12, 0.005), 0xecd9b2, T(left, 1.275 + i * 0.022, 0.934 + i * 0.002, 0.44, 0, 0.12, -1.35));
  }
  // jars on the far worktop and in the corner
  const jar = (M, c, h = 0.15, rr = 0.045) => { add("paint", cyl(rr * 0.92, h * 0.78, 14, 0.004), c, T(M, 0, 0.004, 0)); add("glass", cyl(rr, h, 18, 0.006), 0xf3fbf8, M.clone()); add("wood", cyl(rr * 0.86, 0.022, 14, 0.004), 0xc99c66, T(M, 0, h, 0)); };
  [[-2.36, 0.20, 0xe7dcbc, 0.20], [-2.24, 0.15, 0xb0713a, 0.16], [-2.13, 0.19, 0xf0ead8, 0.13]].forEach(([x, z, c, h]) => jar(T(far, x, 0.90, z), c, h));
  // ---- shelves and cupboards on the walls ----
  const upper = (M, x0, x1, n) => { const w = (x1 - x0) / n; paint(x1 - x0, 0.70, 0.29, T(M, mid(x0, x1), 1.77, 0.15), C.cream); for (let i = 0; i < n; i++) { door(M, x0 + w * (i + 0.5), 1.77, 0.296, w, 0.70, C.cream); handle(M, x0 + w * (i + (i % 2 ? 0.12 : 0.88)), 1.50, 0.312, 0.10, true); } };
  upper(left, 0.88, 1.40, 1); upper(left, 2.10, 2.98, 2); K.shade(X0, X0 + 0.31, 0.42, 1.12, -1.40, -0.88); K.shade(X0, X0 + 0.31, 0.42, 1.12, -2.98, -2.10);
  for (const y of [1.44, 1.80]) { oak(px0 - SINK.x1 - 0.10, 0.028, 0.21, T(far, mid(SINK.x1, px0) + 0.03, y, 0.11), C.oak); for (const x of [SINK.x1 + 0.14, px0 - 0.10]) add("steel", box(0.012, 0.09, 0.16, 0.002), 0x55524c, T(far, x, y - 0.055, 0.09)); K.shade(SINK.x1 + 0.08, px0, y - 1.02, y - 0.98, Z0, Z0 + 0.21); }
  for (let i = 0; i < 4; i++) mug(T(far, -0.05 + i * 0.125, 1.454, 0.12, 0, 0.5 + r() * 0.7), [0x5f7f9c, C.white, 0xd1a03f, 0x93a58c][i]);
  { const bowl = lathe([[0, 0], [0.035, 0], [0.04, 0.006], [0.07, 0.045], [0.078, 0.065], [0.074, 0.066], [0.036, 0.012], [0, 0.010]], 22); [0, 1, 2].forEach((i) => add("china", bowl.clone(), [C.white, 0xaebfc8, C.white][i], T(far, 0.02, 1.814 + i * 0.022, 0.11))); bowl.dispose(); jar(T(far, 0.18, 1.814, 0.10), 0xd9a94e, 0.14, 0.04); jar(T(far, 0.29, 1.814, 0.11), 0x7a4a2c, 0.11, 0.038); }
  // ---- plants ----
  const pot = (M, s, c = C.terracotta) => { add("clay", lathe([[0, 0], [0.045, 0], [0.058, 0.09], [0.064, 0.09], [0.066, 0.112], [0.058, 0.112], [0.054, 0.095], [0, 0.094]].map(([a, b]) => [a * s, b * s]), 18), c, M); };
  const leafGeo = (l, w, bend) => { const g = new THREE.PlaneGeometry(w, l, 2, low ? 3 : 5), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const t = P.getY(i) / l + 0.5, u = P.getX(i) / w * 2; P.setXYZ(i, u * w / 2 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) ** 0.7, l * t * (1 - bend * t * 0.35), bend * l * t * t * 0.7 - Math.abs(u) * w * 0.12); } g.computeVertexNormals(); return g; };
  const herb = (M, n, h, l, w, c) => { for (let i = 0; i < (low ? n * 0.6 : n); i++) { const a = r() * 6.28, rr = Math.sqrt(r()) * 0.045, y = 0.10 + r() * h; add("leaf", leafGeo(l * (0.7 + r() * 0.6), w, 0.7), c, T(M, Math.cos(a) * rr * (1 + y * 5), y, Math.sin(a) * rr * (1 + y * 5), 0.5 + r() * 0.7, -a + Math.PI / 2, 0), { vary: 0.22 }); } };
  [[-1.52, 0.9, C.leaf], [-1.30, 0.8, C.leaf2], [-0.42, 0.95, 0x6c9455]].forEach(([x, s, c], i) => { const M = at(x, SINK.y0 + 0.024, Z0 - 0.07); pot(M, s, i === 1 ? 0xe8e2d4 : C.terracotta); herb(M, [26, 34, 24][i], [0.10, 0.14, 0.08][i], 0.055, 0.034, c); });
  {
    // the big one in the corner by the hall door
    const M = at(2.14, FLOOR, 4.66); add("clay", lathe([[0, 0], [0.14, 0], [0.19, 0.30], [0.20, 0.32], [0.185, 0.32], [0.17, 0.27], [0, 0.27]], 26), 0xd9cfbd, M);
    for (let i = 0; i < (low ? 9 : 15); i++) { const a = i * 2.4, h = 0.55 + (i % 5) * 0.16, o = 0.16 + (i % 3) * 0.08; add("leaf", rod([[0, 0.26, 0], [Math.cos(a) * o * 0.4, h * 0.7, Math.sin(a) * o * 0.4], [Math.cos(a) * o, h, Math.sin(a) * o]], 0.006, 8, 5), 0x55733f, M); add("leaf", leafGeo(0.36, 0.21, 0.9), i % 3 ? 0x4f7d43 : 0x6a9850, T(M, Math.cos(a) * o, h, Math.sin(a) * o, 0.75, -a + Math.PI / 2, 0), { vary: 0.12, fine: true }); }
    K.solid(1.92, 2.36, 4.44, 4.88, -0.45);
  }
  // ---- the fridge, with the family on it ----
  {
    const x0 = 1.95, z0 = -0.95, z1 = -0.31, z = mid(z0, z1), h = 1.76;
    add("satin", box(X1 - x0 - 0.05, h - 0.04, z1 - z0, 0.018), 0xf1f1ec, at(mid(x0, X1) + 0.02, FLOOR + h / 2 + 0.02, z), { fine: true });
    for (const [y0, y1] of [[0.06, 0.66], [0.675, h - 0.01]]) add("satin", box(0.05, y1 - y0, z1 - z0, 0.014), 0xf5f5f0, at(x0 + 0.012, FLOOR + mid(y0, y1), z), { fine: true });
    for (const [y, l] of [[0.52, 0.22], [0.95, 0.34]]) add("steel", bar([0, -l / 2, 0], [0, l / 2, 0], 0.009, 10), C.steel, at(x0 - 0.045, FLOOR + y, z1 - 0.055));
    const F = at(x0 - 0.0145, FLOOR, z, 0, -Math.PI / 2); [["kid1", -0.13, 1.45, 0.21, 0.03], ["kid2", 0.11, 1.36, 0.19, -0.05], ["kid3", -0.10, 1.17, 0.19, -0.02]].forEach(([k, x, y, s, rz]) => { art(k, s, s, T(F, x, y, 0.0012, 0, 0, rz)); add("gloss", cyl(0.012, 0.007, 12), [0xd4715a, 0x5f7f9c, 0xd1a03f][Math.abs(Math.round(x * 100)) % 3], T(F, x, y + s * 0.42, 0.001, Math.PI / 2)); });
    K.solid(x0 - 0.02, X1, z0, z1, FLOOR + h);
  }
  // ---- the dresser between the back door and the fridge ----
  {
    const z0 = -2.66, z1 = -1.08, x0 = X1 - 0.36, w = z1 - z0, z = mid(z0, z1), x = mid(x0, X1), hh = 1.98, B = (a, b, c, d, y, zz, col = C.pine) => oak(a, b, c, at(d, FLOOR + y, zz), col);
    B(0.36, hh, 0.028, x, hh / 2, z0 + 0.014); B(0.36, hh, 0.028, x, hh / 2, z1 - 0.014); add("wood", box(0.012, hh - 0.1, w - 0.03, 0.001), 0xd9bb90, at(X1 - 0.012, FLOOR + hh / 2 + 0.04, z), { wood: true, fine: true });
    const ys = [0.09, 0.80, 1.17, 1.54, hh - 0.014]; for (const y of ys) B(0.355, 0.028, w - 0.05, x, y, z);
    for (const s of [-1, 1]) { const M = at(x0, FLOOR, z, 0, -Math.PI / 2); door(M, s * (w - 0.05) / 4, 0.445, -0.012, (w - 0.05) / 2, 0.68, C.cream); handle(M, s * 0.05, 0.62, 0.004, 0.10, true); }
    // books, bowls, baskets, a radio
    let zz = z0 + 0.06; const spine = [0xb5533f, 0x3f6f7d, 0xd8b45a, 0x58734d, 0xe6ddc9, 0x7a5673, 0xc98044, 0x456287]; for (let i = 0; i < 13; i++) { const t = 0.016 + r() * 0.022, h = 0.21 + r() * 0.07; add("print2", box(0.17 + r() * 0.03, h, t, 0.002), spine[(i * 5 + (r() * 3 | 0)) % 8], at(x - 0.04, FLOOR + 0.814 + h / 2, zz + t / 2, 0, 0, 0)); zz += t + 0.001; }
    paint(0.13, 0.17, 0.30, at(x - 0.03, FLOOR + 0.90, z1 - 0.26), 0x8fb0b4, 0.02); add("cloth", cyl(0.052, 0.004, 20), 0x5d5a52, at(x - 0.096, FLOOR + 0.90, z1 - 0.34, 0, 0, Math.PI / 2), { uv: 0.04 }); add("steel", cyl(0.014, 0.012, 12), C.brass, at(x - 0.096, FLOOR + 0.93, z1 - 0.18, 0, 0, Math.PI / 2)); add("steel", rod([[0, 0, -0.10], [0, 0.05, -0.10], [0, 0.05, 0.10], [0, 0, 0.10]], 0.005, 14), C.brass, at(x - 0.03, FLOOR + 0.985, z1 - 0.26));
    for (let i = 0; i < 6; i++) jar(at(x - 0.02 + (i % 2) * 0.05, FLOOR + 1.184, z0 + 0.13 + i * 0.105), [0xe5cf9c, 0x9c5b34, 0xf0ead8, 0xc9a65c, 0x6b4a34, 0xdfd3b4][i], 0.13 + (i * 7 % 3) * 0.035, 0.044);
    const teapot = at(x - 0.02, FLOOR + 1.184, z1 - 0.30, 0, 0.8); add("china", lathe([[0, 0], [0.05, 0], [0.085, 0.045], [0.088, 0.07], [0.06, 0.115], [0.03, 0.125], [0, 0.127]], 24), 0x456a86, teapot); add("china", ball(0.013, 10), 0x456a86, T(teapot, 0, 0.137, 0)); add("china", rod([[0.078, 0.05, 0], [0.12, 0.07, 0], [0.135, 0.11, 0]], 0.011, 10), 0x456a86, teapot.clone()); add("china", rod([[-0.07, 0.10, 0], [-0.125, 0.10, 0], [-0.13, 0.05, 0], [-0.08, 0.035, 0]], 0.007, 14), 0x456a86, teapot.clone());
    const plate = lathe([[0, 0], [0.07, 0], [0.12, 0.016], [0.123, 0.019], [0.072, 0.008], [0, 0.006]], 26); for (let i = 0; i < 6; i++) add("china", plate.clone(), i % 2 ? 0xdfe6e6 : C.white, at(x, FLOOR + 1.556 + i * 0.012, z0 + 0.22)); for (let i = 0; i < 3; i++) add("china", plate.clone(), [0x7e9db3, 0xf1eee6, 0xd9a38c][i], at(X1 - 0.055, FLOOR + 1.68, z0 + 0.55 + i * 0.27, 0, 0, Math.PI / 2 - 0.16)); plate.dispose();
    for (const [a, l] of [[z1 - 0.22, 0.30]]) { add("cloth", box(0.27, 0.19, l, 0.03), 0xb99566, at(x - 0.01, FLOOR + 1.652, a), { uv: 0.03 }); }
    K.solid(x0 - 0.03, X1, z0, z1, FLOOR + hh, { shade: false }); K.shade(x0, X1, FLOOR, FLOOR + 0.80, z0, z1);
    for (const a of [z0, z1 - 0.028]) K.shade(x0, X1, FLOOR + 0.80, FLOOR + hh, a, a + 0.028); for (const y of ys.slice(2)) K.shade(x0, X1, FLOOR + y - 0.014, FLOOR + y + 0.014, z0, z1);
  }
  // ---- the right wall: the clock, two prints, a radiator, a bench with boots ----
  const CK = { x: X1 - 0.02, y: 0.74, z: 0.42 };
  add("gloss", new THREE.TorusGeometry(0.135, 0.012, 8, low ? 24 : 40), 0x4b6a78, at(CK.x - 0.004, CK.y, CK.z, 0, -Math.PI / 2)); { const g = new THREE.CircleGeometry(0.135, 36), U = g.attributes.uv, [a, b, w, h] = ART.clock; for (let i = 0; i < U.count; i++) U.setXY(i, (a + U.getX(i) * w) / 16, 1 - (b + (1 - U.getY(i)) * h) / 16); add("print", g, 0xffffff, at(CK.x - 0.006, CK.y, CK.z, 0, -Math.PI / 2)); }
  { const [H, M] = mood.clock, hand = (l, w, a, d) => add("gloss", box(w, l, 0.003, 0.001), 0x2b2a27, at(CK.x - d, CK.y, CK.z, 0, -Math.PI / 2).multiply(at(0, 0, 0, 0, 0, -a)).multiply(at(0, l * 0.42, 0))); hand(0.072, 0.009, (H % 12 + M / 60) / 12 * 6.2832, 0.010); hand(0.108, 0.006, M / 60 * 6.2832, 0.014); }
  for (const [k, z] of [["print1", 1.22], ["print2", 1.72]]) { for (const [dy, dz, a, b] of [[0.265, 0, 0.020, 0.40], [-0.265, 0, 0.020, 0.40], [0, 0.19, 0.55, 0.020], [0, -0.19, 0.55, 0.020]]) oak(0.022, a, b, at(X1 - 0.012, 0.62 + dy, z + dz), 0xb98a5a, 0.003); art(k, 0.37, 0.52, at(X1 - 0.006, 0.62, z, 0, -Math.PI / 2)); }
  for (let i = 0; i < 16; i++) add("satin", box(0.052, 0.56, 0.046, 0.014), C.white, at(X1 - 0.075, -0.54, 0.02 + i * 0.054), { fine: true }); add("steel", bar([0, 0, 0], [0, -0.20, 0], 0.008), C.steel, at(X1 - 0.075, -0.80, 0.0));
  K.solid(X1 - 0.13, X1, -0.02, 0.86, -0.26, { shade: false }); K.shade(X1 - 0.07, X1, -0.8, -0.27, 0, 0.84);
  {
    const z0 = 1.30, z1 = 2.50, x = X1 - 0.20; oak(0.34, 0.036, z1 - z0, at(x, FLOOR + 0.45, mid(z0, z1)), C.oak); for (const z of [z0 + 0.10, z1 - 0.10]) oak(0.30, 0.43, 0.036, at(x, FLOOR + 0.215, z), C.oak, 0.004, 1);
    add("cloth", box(0.32, 0.05, 0.62, 0.02), 0x8aa0a8, at(x, FLOOR + 0.495, z0 + 0.38), { uv: 0.06, fine: true });
    // under it, two pairs of boots
    for (const [z, c, s] of [[1.62, 0x3f6b4d, 1], [1.76, 0x3f6b4d, 1], [2.06, 0xd1a03f, 0.72], [2.17, 0xd1a03f, 0.72]]) { const M = at(x - 0.02, FLOOR, z, 0, -Math.PI / 2 + (r() - 0.5) * 0.3); add("gloss", lathe([[0, 0], [0.042, 0], [0.046, 0.02], [0.044, 0.12], [0.056, 0.27], [0.058, 0.28], [0.052, 0.28], [0, 0.2]].map(([a, b]) => [a * s, b * s]), 14), c, T(M, 0, 0, -0.03)); const toe = ball(0.05 * s, 12); toe.scale(0.86, 0.72, 1.9); add("gloss", toe, c, T(M, 0, 0.034 * s, 0.05 * s)); }
    K.solid(X1 - 0.38, X1, z0, z1, FLOOR + 0.47, { shade: false }); K.shade(X1 - 0.36, X1, FLOOR + 0.43, FLOOR + 0.47, z0, z1);
    // coats on hooks above
    oak(0.022, 0.09, 1.0, at(X1 - 0.012, 0.66, 3.12), C.oak); for (let i = 0; i < 5; i++) add("steel", rod([[0, 0.01, 0], [-0.05, 0, 0], [-0.055, 0.03, 0]], 0.005, 8), 0x55524c, at(X1 - 0.02, 0.65, 2.72 + i * 0.2));
    for (const [z, c, l] of [[2.92, 0x55708a, 0.80], [3.32, 0xc27a4c, 0.60]]) {
      // hung by its loop: shoulders just under the hook, then straight down
      const M = at(X1 - 0.075, 0.655, z), seg = low ? 14 : 24, rows2 = low ? 8 : 14, g = new THREE.CylinderGeometry(1, 1, l, seg, rows2, true), P = g.attributes.position, k = l / 0.8;
      for (let i = 0; i < P.count; i++) {
        const t = 0.5 - P.getY(i) / l, a = Math.atan2(P.getZ(i), P.getX(i)), wd = (t < 0.14 ? mix(0.035, 0.155, Math.max(0, Math.sin(t / 0.14 * 1.5708)) ** 0.8) : mix(0.155, 0.175, t)) * (0.7 + 0.3 * k), dp = mix(0.028, 0.062, Math.min(1, t * 4)) + 0.010 * Math.sin(a * 6 + z) * t;
        P.setXYZ(i, Math.cos(a) * dp, -t * l + 0.012 * Math.sin(a * 3 + 1) * t, Math.sin(a) * wd);
      }
      g.computeVertexNormals(); add("cloth", g, c, M.clone(), { uv: 0.09, fine: true });
      for (const s of [-1, 1]) add("cloth", rod([[-0.012, -l * 0.10, s * 0.135 * (0.7 + 0.3 * k)], [-0.034, -l * 0.32, s * 0.172 * (0.7 + 0.3 * k)], [-0.040, -l * 0.74, s * 0.168 * (0.7 + 0.3 * k)]], 0.040 * (0.6 + 0.4 * k), 10, 8), c, M.clone(), { uv: 0.09, fine: true });
      for (let i = 0; i < 4; i++) add("gloss", cyl(0.009, 0.005, 10), 0x3a352d, T(M, -0.066, -l * (0.28 + i * 0.16), 0, 0, 0, Math.PI / 2));
    }
  }
  // ---- the table, laid for one, by the window ----
  {
    const { x, z, w, l, y } = TABLE; for (let i = 0; i < 6; i++) stave(w / 6, 0.03, l, at(x - w / 2 + w / 12 + i * w / 6, y - 0.015, z), C.pine);
    for (const a of [-1, 1]) { oak(0.02, 0.08, l - 0.16, at(x + a * (w / 2 - 0.06), y - 0.07, z), C.white); oak(w - 0.14, 0.08, 0.02, at(x, y - 0.07, z + a * (l / 2 - 0.07)), C.white); for (const b of [-1, 1]) add("paint", lathe([[0, 0], [0.018, 0], [0.024, 0.02], [0.034, 0.52], [0.034, 0.71], [0, 0.71]], 12), C.white, at(x + a * (w / 2 - 0.065), FLOOR, z + b * (l / 2 - 0.075))); }
    K.solid(x - w / 2, x + w / 2, z - l / 2, z + l / 2, y, { shade: false }); K.shade(x - w / 2, x + w / 2, y - 0.10, y, z - l / 2, z + l / 2);
    const Y = y + 0.001;
    if (rung === 0 || rung === 2) {   // (the other days have their own things on it: kitchen-life.js)
    const bowl = lathe([[0, 0], [0.06, 0], [0.066, 0.008], [0.12, 0.05], [0.145, 0.085], [0.140, 0.087], [0.112, 0.055], [0.06, 0.016], [0, 0.014]], 30); add("china", bowl, 0x7e9db3, at(x - 0.08, Y, z + 0.02));
    [[0, 0.05, 0.03, 0xd98a2b], [-0.065, 0.052, -0.02, 0xc2442f], [0.06, 0.052, -0.035, 0xd98a2b], [0.01, 0.052, -0.075, 0x9db04a], [-0.02, 0.105, -0.01, 0xc2442f], [0.055, 0.058, 0.06, 0x9db04a]].forEach(([a, b, c, k]) => { const g = ball(0.037, 16); g.scale(1, 0.92, 1); add("fruit", g, k, at(x - 0.08 + a, Y + b, z + 0.02 + c, r(), r() * 6)); });
    add("china", lathe([[0, 0], [0.07, 0], [0.12, 0.016], [0.123, 0.019], [0.072, 0.008], [0, 0.006]], 28), C.white, at(x + 0.16, Y, z + 0.44)); add("crumb", box(0.10, 0.014, 0.10, 0.005), 0xc98f4d, at(x + 0.15, Y + 0.014, z + 0.43, 0, 0.5, 0.02)); add("steel", box(0.016, 0.0025, 0.20, 0.001), C.steel, at(x + 0.31, Y + 0.002, z + 0.44, 0, 0.06));
    mug(at(x + 0.18, Y, z + 0.24, 0, 2.2), C.mustard); add("tea", new THREE.CircleGeometry(0.035, 18), 0x7a4420, at(x + 0.18, Y + 0.078, z + 0.24, -Math.PI / 2));
    { const b = at(x - 0.24, Y, z + 0.40, 0, 0.6); paint(0.19, 0.27, 0.06, T(b, 0, 0.135, 0), 0xe0a63c, 0.002); art("cereal", 0.186, 0.266, T(b, 0, 0.135, 0.0306)); art("cereal", 0.186, 0.266, T(b, 0, 0.135, -0.0306, 0, Math.PI)); }
    art("mag", 0.21, 0.28, at(x + 0.17, Y + 0.005, z - 0.36, -Math.PI / 2, 0, 1.2)); add("print2", box(0.21, 0.004, 0.28, 0.001), 0xe6e2d8, at(x + 0.17, Y + 0.0022, z - 0.36, 0, 1.2));
    }
    // tulips
    const v = at(x - 0.14, Y, z - 0.40); add("glass", lathe([[0, 0], [0.036, 0], [0.042, 0.01], [0.034, 0.10], [0.042, 0.19], [0.040, 0.19], [0.031, 0.10], [0.036, 0.014], [0, 0.012]], 20), 0xeaf6f4, v); for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, o = 0.05 + (i % 3) * 0.028, h = 0.30 + (i % 4) * 0.03; add("leaf", rod([[0, 0.02, 0], [Math.cos(a) * o * 0.4, h * 0.6, Math.sin(a) * o * 0.4], [Math.cos(a) * o, h, Math.sin(a) * o]], 0.003, 8, 5), 0x76a052, v.clone()); const t = lathe([[0, 0], [0.014, 0.004], [0.021, 0.022], [0.017, 0.042], [0.009, 0.050], [0, 0.046]], 10); add("petal", t, [C.coral, 0xe9b04a, 0xe48a78][i % 3], T(v, Math.cos(a) * o, h - 0.002, Math.sin(a) * o, Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25)); if (i < 5) add("leaf", leafGeo(0.22, 0.03, 0.6), 0x76a052, T(v, 0, 0.06, 0, 0.35, -a, 0)); }
    // the lamp over it, off
    const lx = x, lz = z, ly = 0.62; add("steel", bar([lx, ly + 0.2, lz], [lx, CY, lz], 0.0035, 6), 0x55524c); add("satin", lathe([[0.022, 0.205], [0.030, 0.19], [0.060, 0.17], [0.150, 0.04], [0.168, 0.0], [0.163, 0.0], [0.145, 0.038], [0.055, 0.163], [0, 0.17]], 32), 0x93a58c, at(lx, ly, lz)); add("china", ball(0.032, 14), 0xfdf9ee, at(lx, ly + 0.055, lz), { glow: 0.6 }); add("paint", cyl(0.05, 0.02, 18, 0.004), C.white, at(lx, CY - 0.02, lz));
  }
  // chairs: turned legs, a saddle seat, four spindles
  const chair = (x, z, ry, c) => {
    const M = at(x, FLOOR, z, 0, ry), P = (geo, m) => add("satin", geo, c, T(M, 0, 0, 0).multiply(m || new THREE.Matrix4()));
    const seat = box(0.42, 0.034, 0.40, 0.012); P(seat, at(0, 0.445, 0)); for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) P(bar([a * 0.15, 0.435, b * 0.14], [a * 0.19, 0, b * 0.185], 0.015, 8)); P(bar([-0.172, 0.2, 0.165], [0.172, 0.2, 0.165], 0.009)); for (const a of [-1, 1]) { P(bar([a * 0.172, 0.2, 0.165], [a * 0.172, 0.2, -0.165], 0.009)); P(bar([a * 0.18, 0.455, -0.17], [a * 0.19, 0.86, -0.235], 0.013, 8)); }
    for (let i = 0; i < 4; i++) { const a = -0.108 + i * 0.072; P(bar([a, 0.455, -0.175], [a * 1.04, 0.84, -0.235], 0.0075)); } P(box(0.43, 0.075, 0.022, 0.009), at(0, 0.86, -0.236, -0.15));
    const s = 0.22; K.solid(x - s, x + s, z - s, z + s, FLOOR + 0.46, { shade: false }); K.shade(x - s, x + s, FLOOR + 0.42, FLOOR + 0.46, z - s, z + s);
  };
  chair(-1.26, 0.96, -Math.PI / 2 - 0.12, 0xe9e4d8); chair(-1.90, 2.34, Math.PI + 0.10, 0x93a58c); if (r() > 0.4) chair(-1.90, 0.18, 0.06, 0xe9e4d8);

  dress(rung, { K, add, T, TABLE, TOP, X1, Z0, C, oak, paint, mug, jar, pot, herb, r, low });

  // ---- what the trial needs ----
  // Where its lantern stands: a low step by the spider's place, or a stool at
  // the foot of the pier.
  let standTop;
  if (stand.kind === "keg") {
    const h = 0.62; oak(0.32, 0.034, 0.32, at(stand.x, FLOOR + h - 0.017, stand.z, 0, 0.2), C.oak, 0.010); for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) add("wood", bar([a * 0.10, h - 0.03, b * 0.10], [a * 0.145, 0, b * 0.145], 0.014, 8), C.oak, at(stand.x, FLOOR, stand.z, 0, 0.2)); for (const b of [-1, 1]) add("wood", bar([-0.128, 0.22, b * 0.128], [0.128, 0.22, b * 0.128], 0.009), C.oak, at(stand.x, FLOOR, stand.z, 0, 0.2));
    standTop = FLOOR + h; K.solid(stand.x - 0.17, stand.x + 0.17, stand.z - 0.17, stand.z + 0.17, standTop, { near: true, shade: false }); K.shade(stand.x - 0.16, stand.x + 0.16, standTop - 0.034, standTop, stand.z - 0.16, stand.z + 0.16);
  } else {
    const M = at(stand.x, FLOOR, stand.z, 0, stand.ry || 0), h = 0.2; oak(0.42, 0.024, 0.30, T(M, 0, h - 0.012, 0), 0xd9b07c, 0.006); for (const s of [-1, 1]) oak(0.024, h - 0.024, 0.26, T(M, s * 0.17, (h - 0.024) / 2, 0), 0xcfa470, 0.004); oak(0.32, 0.06, 0.018, T(M, 0, h - 0.06, 0), 0xcfa470, 0.003);
    standTop = FLOOR + h; K.solid(stand.x - 0.24, stand.x + 0.24, stand.z - 0.2, stand.z + 0.2, standTop, { near: true, shade: false }); K.shade(stand.x - 0.21, stand.x + 0.21, FLOOR + 0.12, standTop, stand.z - 0.15, stand.z + 0.15);
  }
  // Something to disappear under: the paper, slid off the table and landed
  // like a tent.
  if (cover) {
    const w = 0.70, d = 0.46, g = new THREE.PlaneGeometry(w, d, low ? 12 : 22, low ? 8 : 14), P = g.attributes.position, U = g.attributes.uv, [a, b, c, e] = ART.news;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), u = x / w * 2, v = y / d * 2, k = Math.max(0, 1 - Math.abs(u) ** 1.7); P.setXYZ(i, x, 0.004 + 0.075 * k * (0.82 + 0.18 * v) + 0.010 * Math.sin(u * 4 + v * 3) * k + 0.012 * Math.max(0, Math.abs(u) - 0.8) * 5 * (v > 0 ? 1 : 0.2), -y); U.setXY(i, (a + U.getX(i) * c) / 16, 1 - (b + (1 - U.getY(i)) * e) / 16); }
    g.computeVertexNormals(); const M = at(cover.x, FLOOR, cover.z, 0, cover.ry); add("print", g, 0xffffff, T(M, 0.05, 0, -0.11), { fine: true });
  }

  // ---- materials ----
  const wd = makeWood(), fr = makeFloor(), sp = makeSplash(), pt = makePaint(), cl = makeCloth(), pr = makeArt(), V = (a) => new THREE.Vector2(a, a);
  const M = {
    floor: { material: K.mat({ map: fr.map, normalMap: fr.normal, normalScale: V(0.9), roughness: 1 }, { gloss: 0.55, detail: 0.16 }) },
    wall: { material: K.mat({ map: pt.map, normalMap: low ? null : pt.normal, normalScale: V(0.6), roughness: 0.95 }, { gloss: 0.12, detail: 0.05 }) },
    splash: { material: K.mat({ map: sp.map, normalMap: sp.normal, normalScale: V(0.8), roughness: 1 }, { gloss: 0.6 }) },
    wood: { material: K.mat({ map: wd.map, normalMap: low ? null : wd.normal, normalScale: V(0.8), roughness: 0.92 }, { gloss: 0.35, detail: 0.08 }), cast: true },
    paint: { material: K.mat({ roughness: 0.46 }, { gloss: 0.38, detail: 0.03 }), cast: true },
    // (The third-person camera can stand behind the hall door: then it isn't there.)
    near: { material: K.mat({ roughness: 0.42 }, { gloss: 0.38, extra: `if (cameraPosition.z > ${(Z1 - 0.1).toFixed(2)}) discard;` }) },
    satin: { material: K.mat({ roughness: 0.34 }, { gloss: 0.42 }), cast: true },
    doorP: { material: K.mat({ roughness: 0.46 }, { gloss: 0.38, detail: 0.03 }) },
    doorS: { material: K.mat({ roughness: 0.28, metalness: 0.92 }, { gloss: 1.0 }) },
    china: { material: K.mat({ roughness: 0.16, side: THREE.DoubleSide }, { gloss: 0.6 }), cast: true },
    gloss: { material: K.mat({ roughness: 0.20 }, { gloss: 0.6 }), cast: true },
    steel: { material: K.mat({ roughness: 0.28, metalness: 0.92 }, { gloss: 1.0 }), cast: !low },
    cloth: { material: K.mat({ map: cl.map, normalMap: low ? null : cl.normal, normalScale: V(1), roughness: 1.1, side: THREE.DoubleSide }, { gloss: 0.08 }), cast: true },
    clay: { material: K.mat({ roughness: 0.86, side: THREE.DoubleSide }, { gloss: 0.12, detail: 0.22 }), cast: true },
    crumb: { material: K.mat({ roughness: 0.92 }, { gloss: 0.08, detail: 0.5 }), cast: !low },
    fruit: { material: K.mat({ roughness: 0.42 }, { gloss: 0.4, detail: 0.22 }), cast: !low },
    petal: { material: K.mat({ roughness: 0.6, side: THREE.DoubleSide }, { gloss: 0.2 }), cast: !low },
    leaf: { material: K.mat({ roughness: 0.58, side: THREE.DoubleSide }, { gloss: 0.28, detail: 0.18 }), cast: true },
    print: { material: K.mat({ map: pr, roughness: 0.8, side: THREE.DoubleSide }, { gloss: 0.12 }), cast: true },
    print2: { material: K.mat({ roughness: 0.74 }, { gloss: 0.15, detail: 0.05 }) },
    tea: { material: K.mat({ roughness: 0.12 }, { gloss: 0.6 }) },
    glass: { material: K.mat({ roughness: 0.06, transparent: true, opacity: 0.20, depthWrite: false, side: THREE.DoubleSide }, { gloss: 0.9 }) },
  };
  M.print.material.roughness = 0.5;   // (its sheet carries no roughness of its own)
  const X = K.finish(M); X.near.userData.ssaoSkip = true;

  // ---- outside ----
  const view = gardenView({ w: low ? 512 : 1024, h: low ? 256 : 512, horizon: 0.55, seed: 3 + (opts.seed || 0) % 3, grey: mood.grey });
  const outMat = new THREE.MeshBasicMaterial({ map: view, fog: false }); outMat.color.setScalar(mood.dull ? 1.15 : 1.55);
  const pane = (w, h, u0, u1, v0, v1, m) => { const g = new THREE.PlaneGeometry(w, h), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, mix(u0, u1, U.getX(i)), mix(v0, v1, U.getY(i))); g.applyMatrix4(m); const x = new THREE.Mesh(g, outMat); x.userData.noPick = x.userData.noCollide = x.userData.ssaoSkip = true; G.add(x); };
  pane(13, 6.5, 0, 1, 0, 1, at(0.2, 0.55, Z0 - 3.4)); pane(13, 6.5, 1, 0, 0, 1, at(X0 - 3.2, 0.55, 1.0, 0, Math.PI / 2));
  { // the panes themselves: next to nothing, a skim of sky
    const g = new THREE.MeshStandardMaterial({ color: 0xdfeaf0, roughness: 0.05, transparent: true, opacity: 0.06, depthWrite: false, envMapIntensity: 0.6 });
    const sheetOf = (w, h, m) => { const x = new THREE.Mesh(new THREE.PlaneGeometry(w, h), g); x.applyMatrix4(m); x.userData.noPick = x.userData.noCollide = true; x.renderOrder = 1; G.add(x); };
    sheetOf(SINK.x1 - SINK.x0, SINK.y1 - SINK.y0, at(mid(SINK.x0, SINK.x1), mid(SINK.y0, SINK.y1), Z0 - wall * 0.62)); sheetOf(SIDE.z1 - SIDE.z0, SIDE.y1 - SIDE.y0, at(X0 - wall * 0.62, mid(SIDE.y0, SIDE.y1), mid(SIDE.z0, SIDE.z1), 0, Math.PI / 2));
  }

  // ---- the lights that move with things ----
  // The sun comes in by the table and lies where the spider is; under cloud
  // the same light goes wide and soft.
  const W = new THREE.Vector3(X0, mid(SIDE.y0, SIDE.y1), mid(SIDE.z0, SIDE.z1));
  const aim = home ? new THREE.Vector3(home.x + 0.12, FLOOR, home.z + 0.10) : new THREE.Vector3(PIER.x - 0.06, 0.34, PIER.z);
  const dir = aim.clone().sub(W).normalize(), off = 10;
  const spot = mood.soft ? new THREE.SpotLight(mood.day, mood.spotI, 0, 0.62, 1, 0) : new THREE.SpotLight(mood.day, mood.spotI, 0, 0.088, 0.08, 0);
  spot.position.copy(W).addScaledVector(dir, mood.soft ? 0.05 : -off); spot.target.position.copy(aim);
  if (!mood.soft) spot.map = paneMask({ cols: 2, rows: 2, w: 0.74, h: 0.62, leaf: mood.leaf });
  spot.castShadow = true;
  { const sh = spot.shadow; sh.mapSize.setScalar(q === "high" ? 2048 : q === "medium" ? 1024 : 512); sh.camera.near = mood.soft ? 0.5 : off + 0.4; sh.camera.far = mood.soft ? 9 : off + 8; sh.bias = -0.00025; sh.normalBias = 0.004; }
  const point = new THREE.PointLight(0xf4f7ff, mood.pointI, 8, 1.4); point.position.set(-1.5, 0.75, home ? home.z + 1.6 : -0.6);
  const hemi = new THREE.HemisphereLight(mood.fillC, mood.groundC, mood.fillI);
  G.add(spot, spot.target, point, hemi);

  // Contact shade under the spider: what sets it ON the tiles.
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: makeSoft(), color: 0x2a241c, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  if (home) blob.rotation.x = -Math.PI / 2;
  blob.userData.noCollide = blob.userData.noPick = true; blob.renderOrder = 2; G.add(blob);
  // The clock's second hand.
  const sec = new THREE.Mesh(box(0.003, 0.13, 0.002, 0.0006), new THREE.MeshStandardMaterial({ color: 0xc2442f, roughness: 0.5 })); sec.geometry.translate(0, 0.038, 0); sec.position.set(CK.x - 0.018, CK.y, CK.z); sec.rotation.order = "YXZ"; sec.rotation.y = -Math.PI / 2; sec.userData.noCollide = sec.userData.noPick = true; G.add(sec);

  const life = new Life({ rung, mood, home, seed: opts.seed, group: G, camera: opts.camera, doorParts: [X.doorP, X.doorS], ROOM, PIER, SINK, SIDE, DOOR, TABLE, X0, X1, Z0 });
  if (life.solidBox) K.solid(life.solidBox.x0, life.solidBox.x1, life.solidBox.z0, life.solidBox.z1, FLOOR + 0.3, { near: true, shade: false });
  const blockers = K.colliders(), lamp = new THREE.Group(), bulbMat = { emissiveIntensity: 0 };
  return {
    group: G, room: ROOM, pier: PIER, solids: K.solids, standTop, sunny: true, lamp, bulbMat, spot, point, hemi, blob, blockers, life, onBrush: null,
    tick(t, d, P, calm, fp) {
      life.tick(t, d, P, calm, fp);
      K.uDay.value = hemi.intensity / mood.fillI;
      const s = Math.floor(t), k = Math.min(1, (t - s) * 9); sec.rotation.z = -(s - 1 + k * (2 - k)) * Math.PI / 30;
    },
    dispose() { life.dispose(); K.dispose(); },
  };
}

// What realms/spiders.js otherwise says about its own room.
const SET = { grade: 0.3, maxY: ROOM.ceilY - 0.24, bloom: { strength: 0.10, threshold: 0.98 }, travelerTone: 1, travelerEnv: 0.5, lanternMax: 0.5 };

// Everything painted here, a sheet at a time, for whoever wants it done before
// the first visit rather than all at once inside it (main.js).
const warm = () => [kitNoise, makeWood, makeFloor, makeSplash, makePaint, makeCloth, makeArt, makeSoft];

export { ROOM, PIER, SET, moodFor, build, warm };
