// The landing outside Nima's room, at night: he walks it, and you walk it with
// him. What is said, and what the one button does, is src/app/walk.js
// (window.Walk); this file is the landing, and Nima in it.
//
// Nothing here moves on its own or jumps out. There is a dressing gown on a
// hook, a stair that creaks as the house cools, and a cupboard with two brass
// handles. Each looks like something else until he has been to see.

import * as THREE from "three";
import { FLOOR, mix, clamp01, isLow, noise, makeWood, makePaint, makeCloth, makeSoft, WOOD_T, at, box, cyl, ball, rod, sheet, Room, paneMask, canvas, tex, bakedOnce, rng } from "../room-kit.js";
import { Friend, framer } from "../companion.js";
import { warmHead } from "../human-head.js";

const W = () => window.Walk;
const HX = 1.05, Z0 = -8.8, Z1 = 3.4, CY = 1.5;
const GOWN = { x: -0.90, z: -0.30 }, WELL = { z0: -2.95, z1: -1.85 }, CUP = { x: 0.62, z0: -5.4, z1: -4.44 }, SWITCH = { x: -1.04, y: 0.12, z: -3.95 }, WIN = { x: 0.42, y0: -0.05, y1: 1.12 };
// Where he stops (z), and the page of the script that belongs there.
const STOPS = [{ z: 0.95, page: "gown" }, { z: -1.05, page: "stairs", creak: true }, { z: -3.35, page: "eyes" }, { z: -5.95, page: "last" }];
const LOOK = { gown: [GOWN.x, 0.15, GOWN.z], stairs: [HX + 0.5, -1.0, -2.4], cupboard: [CUP.x, 0.0, -4.92], window: [0, 0.4, Z0], door: [0, 0.2, Z1] };
const HOME = { x: 0.30, z: 1.75 };

// What you see out of the window: the village at night, one lantern brighter.
const makeNight = bakedOnce((low) => {
  const w = low ? 256 : 512, h = w, c = canvas(w, h), x = c.getContext("2d"), r = rng(5);
  let g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#0b1430"); g.addColorStop(0.55, "#25365f"); g.addColorStop(1, "#1a2440"); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(225,232,255,${0.25 + r() * 0.65})`; x.fillRect(r() * w, r() * h * 0.5, 1 + r(), 1 + r()); }
  for (const [y0, a, col] of [[0.56, 0.05, "#182340"], [0.64, 0.035, "#101930"], [0.76, 0.02, "#0a1122"]]) { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 40; i++) x.lineTo(i / 40 * w, h * (y0 + Math.sin(i * 0.31 + y0 * 20) * a + Math.sin(i * 0.83) * a * 0.35)); x.lineTo(w, h); x.fill(); }
  const lamp = (px, py, s, k) => { const q = x.createRadialGradient(px, py, 0, px, py, s * 9); q.addColorStop(0, `rgba(255,205,120,${k})`); q.addColorStop(0.25, `rgba(255,170,80,${k * 0.35})`); q.addColorStop(1, "rgba(255,150,60,0)"); x.fillStyle = q; x.fillRect(px - s * 9, py - s * 9, s * 18, s * 18); x.fillStyle = `rgba(255,232,180,${k})`; x.fillRect(px - s / 2, py - s / 2, s, s * 1.2); };
  for (let i = 0; i < 11; i++) lamp(w * (0.08 + r() * 0.84), h * (0.70 + r() * 0.16), w * 0.007, 0.45);
  lamp(w * 0.40, h * 0.735, w * 0.015, 1);      // Mira's
  return tex(c, { repeat: false });
});

function build(scene) {
  const low = isLow(), add = (...a) => K.add(...a);
  const K = new Room({
    name: "landing", seed: 4, shell: { x0: -HX, x1: HX, y0: FLOOR, y1: CY, z0: Z0, z1: Z1 },
    windows: [
      { c: [0, (WIN.y0 + WIN.y1) / 2, Z0], u: [WIN.x, 0, 0], v: [0, (WIN.y1 - WIN.y0) / 2, 0], n: [0, 0, 1], L: [1.5, 2.1, 3.6] },
      // his own room, its lamp still on behind a door left open a hand's width
      { c: [0.24, 0, Z1], u: [0.07, 0, 0], v: [0, 0.98, 0], n: [0, 0, -1], L: [3.4, 2.0, 0.95], spec: 0.5 },
    ],
    fill: { up: [0.050, 0.064, 0.105], down: [0.040, 0.050, 0.080] },
  });
  const G = K.group, C = { wall: 0xcfd3c6, wood: 0x9a6a42, white: 0xece7da, brass: 0xc2a265 };
  const mid = (a, b) => (a + b) / 2;

  // ---- shell ----
  // Boards, running the length of it.
  add("floor", sheet({ u0: -HX, u1: HX, v0: Z0, v1: Z1, put: (u, v) => [u, FLOOR, v], normal: [0, 1, 0], step: 0.24, uv: (u, v) => [v / WOOD_T, u / WOOD_T] }), 0xa9835c, null, { fine: true });
  const plain = (o, c = C.wall) => add("wall", sheet({ step: 0.32, uv: (u, v) => [u / 0.5, v / 0.5], ...o }), c, null, { fine: true });
  const well = [WELL.z0, WELL.z1, FLOOR - 3, 1.1];
  plain({ u0: Z0, u1: Z1, v0: FLOOR, v1: CY, put: (u, v) => [-HX, v, u], normal: [1, 0, 0] });
  plain({ u0: Z0, u1: Z1, v0: FLOOR, v1: CY, put: (u, v) => [HX, v, u], normal: [-1, 0, 0], holes: [well] });
  plain({ u0: -HX, u1: HX, v0: FLOOR, v1: CY, put: (u, v) => [u, v, Z0], normal: [0, 0, 1], holes: [[-WIN.x, WIN.x, WIN.y0, WIN.y1]] });
  add("near", sheet({ u0: -HX, u1: HX, v0: FLOOR, v1: CY, put: (u, v) => [u, v, Z1], normal: [0, 0, -1], step: 0.32 }), C.wall, null, { fine: true });
  plain({ u0: -HX, u1: HX, v0: Z0, v1: Z1, put: (u, v) => [u, CY, v], normal: [0, -1, 0], step: 0.5 }, C.white);
  const wbox = (w, h, d, x, y, z, c = C.white, k = "paint") => add(k, box(w, h, d, 0.004), c, at(x, y, z), { fine: Math.max(w, h, d) > 1 });
  for (const [a, b] of [[Z0, WELL.z0 - 0.07], [WELL.z1 + 0.07, Z1]]) wbox(0.018, 0.13, b - a, HX - 0.009, FLOOR + 0.065, mid(a, b));
  wbox(0.018, 0.13, Z1 - Z0, -HX + 0.009, FLOOR + 0.065, mid(Z0, Z1)); wbox(HX * 2, 0.13, 0.018, 0, FLOOR + 0.065, Z0 + 0.009);

  // ---- doors: a frame, a panelled slab, a brass knob ----
  // `M` stands at the foot of the door, looking out into the landing.
  const T = (M, ...a) => M.clone().multiply(at(...a));
  const door = (M, open = 0, k = "paint") => {
    const w = 0.76, h = 1.98, p = (m, bw, bh, bd, x, y, z, c = C.white) => add(k, box(bw, bh, bd, 0.004), c, T(m, x, y, z), { fine: bh > 1 });
    for (const s of [-1, 1]) p(M, 0.07, h + 0.07, 0.04, s * (w / 2 + 0.035), (h + 0.07) / 2, 0.012); p(M, w + 0.14, 0.07, 0.04, 0, h + 0.035, 0.012);
    const D = T(M, -w / 2, 0, 0, 0, open).multiply(at(w / 2, 0, 0));
    p(D, w - 0.01, h - 0.01, 0.03, 0, h / 2, 0.0, 0xddd6c6);
    for (const [x, y, a, b] of [[-0.17, 1.42, 0.24, 0.78], [0.17, 1.42, 0.24, 0.78], [-0.17, 0.5, 0.24, 0.62], [0.17, 0.5, 0.24, 0.62]]) { p(D, a, 0.018, 0.010, x, y + b / 2, 0.018, 0xc9c1b0); p(D, a, 0.018, 0.010, x, y - b / 2, 0.018); p(D, 0.018, b, 0.010, x - a / 2, y, 0.018, 0xc9c1b0); p(D, 0.018, b, 0.010, x + a / 2, y, 0.018); }
    add("brass", ball(0.027, 12), C.brass, T(D, 0.31, 0.98, 0.062)); add("brass", cyl(0.009, 0.05, 8), C.brass, T(D, 0.31, 0.98, 0.012, Math.PI / 2));
  };
  door(at(0, FLOOR, Z1 - 0.01, 0, Math.PI), -0.20, "near");                       // Nima's, not quite shut
  door(at(-HX + 0.01, FLOOR, 1.15, 0, Math.PI / 2)); door(at(-HX + 0.01, FLOOR, -2.4, 0, Math.PI / 2)); door(at(HX - 0.01, FLOOR, -0.5, 0, -Math.PI / 2));
  { const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 1.94), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.92, 0.45) })); glow.position.set(0.305, FLOOR + 0.99, Z1 - 0.022); glow.rotation.y = Math.PI; glow.userData.noCollide = glow.userData.noPick = true; G.add(glow); }

  // ---- the stairs, going down on the right ----
  {
    const z = mid(WELL.z0, WELL.z1), wz = WELL.z1 - WELL.z0;
    for (let i = 0; i < 9; i++) { const y = FLOOR - 0.19 * (i + 1), x = HX + 0.02 + 0.25 * i + 0.13; add("wood", box(0.27, 0.035, wz, 0.006), C.wood, at(x, y, z), { wood: true, along: 2, glow: Math.max(0, 0.05 - i * 0.007), tint: () => Math.max(0.12, 1.3 - i * 0.15) }); add("paint", box(0.02, 0.17, wz, 0.002), 0xcfc7b4, at(x - 0.125, y + 0.1, z), { glow: Math.max(0, 0.035 - i * 0.006), tint: () => Math.max(0.08, 1 - i * 0.14) }); }
    for (const s of [0, 1]) { const zz = s ? WELL.z1 : WELL.z0; add("wall", sheet({ u0: HX, u1: HX + 2.4, v0: FLOOR - 2, v1: 1.1, put: (u, v) => [u, v, zz], normal: [0, 0, s ? -1 : 1], step: 0.5 }), 0x9fa39a, null, { fine: true, tint: (x) => clamp01(1 - (x - HX) / 1.5) }); }
    add("wall", sheet({ u0: WELL.z0, u1: WELL.z1, v0: FLOOR - 2, v1: 1.1, put: (u, v) => [HX + 2.4, v, u], normal: [-1, 0, 0], step: 0.6 }), 0x0b0d12, null, {});
    for (const zz of [WELL.z0 - 0.035, WELL.z1 + 0.035]) wbox(0.04, 2.14, 0.07, HX - 0.012, FLOOR + 1.07, zz); wbox(0.04, 0.07, wz + 0.14, HX - 0.012, 1.135, z);
    add("wood", rod([[HX + 0.02, -0.08, WELL.z0 + 0.09], [HX + 0.4, -0.2, WELL.z0 + 0.09], [HX + 2.2, -1.56, WELL.z0 + 0.09]], 0.024, 14, 8), 0x7a4f2e, null, {});
    add("wood", box(0.09, 0.02, wz, 0.004), 0x7a4f2e, at(HX - 0.03, FLOOR + 0.008, z), { wood: true });
  }

  // ---- a runner down the middle ----
  { const w = 0.86, a = Z0 + 1.0, b = Z1 - 1.0; for (const [x, bw, c] of [[0, w - 0.18, 0x6f3b36], [-(w / 2 - 0.045), 0.09, 0xc7a777], [w / 2 - 0.045, 0.09, 0xc7a777]]) add("cloth", sheet({ u0: x - bw / 2, u1: x + bw / 2, v0: a, v1: b, put: (u, v) => [u, FLOOR + 0.008, v], normal: [0, 1, 0], step: 0.25, uv: (u, v) => [u / 0.05, v / 0.05] }), c, null, { fine: true }); }

  // ---- the dressing gown, on its hook ----
  // Shoulders come from the hanger. Below, folds that deepen as they fall; a
  // sleeve each side; the belt hanging out of its loops.
  {
    const seg = low ? 26 : 44, rows = low ? 14 : 24, H = 1.30, P = [], U = [], I = [], cy = 0.78;
    const half = (t) => 0.055 + 0.175 * Math.pow(clamp01(t / 0.13), 0.55) + 0.035 * t, deep = (t) => 0.035 + 0.055 * clamp01(t / 0.2) + 0.030 * t;
    for (let j = 0; j <= rows; j++) { const t = j / rows; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, f = 1 + 0.16 * t * Math.sin(a * 7 + 1.2) + 0.07 * t * Math.sin(a * 13 + t * 2), waist = 1 - 0.10 * Math.exp(-(((t - 0.44) / 0.07) ** 2)); P.push(Math.cos(a) * half(t) * f * waist, -t * H - 0.02 * Math.sin(a * 3) * t, Math.sin(a) * deep(t) * f * waist); U.push(i / seg * 9, t * 16); } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const p = j * (seg + 1) + i, q = p + seg + 1; I.push(p, p + 1, q, p + 1, q + 1, q); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const M = at(GOWN.x, cy, GOWN.z, 0, Math.PI / 2 - 0.25), c = 0x4f5f86;
    add("cloth", g, c, M, { fine: true, tint: (x, y) => (y > 0.70 ? 0.8 : 1) });
    for (const s of [-1, 1]) { const arm = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[s * 0.13, -0.07, 0], [s * 0.235, -0.18, 0.01], [s * 0.275, -0.42, 0.025], [s * 0.265, -0.68, 0.05]].map((v) => new THREE.Vector3(...v))), low ? 8 : 14, 0.062, low ? 7 : 11); add("cloth", arm, c, M, { fine: true }); add("cloth", cyl(0.068, 0.07, 12), 0x8f9bb8, T(M, s * 0.264, -0.73, 0.052)); }
    // the shawl collar, and the belt
    for (const s of [-1, 1]) add("cloth", rod([[s * 0.05, -0.01, -0.02], [s * 0.085, -0.10, 0.07], [s * 0.03, -0.42, 0.105], [s * 0.012, -0.56, 0.10]], 0.022, 16, 7), 0x8f9bb8, M, { fine: true });
    add("cloth", rod([[-0.2, -0.57, 0.05], [0, -0.58, 0.115], [0.2, -0.57, 0.05]], 0.016, 12, 6), 0x8f9bb8, M); add("cloth", rod([[0.04, -0.58, 0.118], [0.055, -0.8, 0.13], [0.05, -1.02, 0.135]], 0.014, 10, 6), 0x8f9bb8, M);
    add("brass", rod([[0, 0.05, -0.13], [0, 0.05, -0.02], [0, 0.0, 0.0], [0, 0.03, 0.03]], 0.007, 14, 6), C.brass, M); add("wood", box(0.10, 0.16, 0.02, 0.006), 0x7a4f2e, T(M, 0, 0.05, -0.135), { wood: true });
  }

  // ---- the linen cupboard: its insides here, its doors below ----
  const cz = mid(CUP.z0, CUP.z1), cw = CUP.z1 - CUP.z0, cx = mid(CUP.x, HX), cd = HX - CUP.x, ch = 1.92, cup = 0x7d8f8a;
  wbox(cd, ch, 0.025, cx, FLOOR + ch / 2, CUP.z0 + 0.012, cup); wbox(cd, ch, 0.025, cx, FLOOR + ch / 2, CUP.z1 - 0.012, cup); wbox(cd + 0.03, 0.04, cw + 0.05, cx - 0.01, FLOOR + ch, cz, cup); wbox(cd, 0.08, cw, cx, FLOOR + 0.04, cz, cup);
  { const r = rng(8); for (let i = 1; i < 5; i++) { const y = FLOOR + 0.08 + i * 0.36 - 0.36; wbox(cd - 0.05, 0.02, cw - 0.05, cx + 0.02, y, cz, 0xb9b3a4); let z = CUP.z0 + 0.16; while (z < CUP.z1 - 0.14) { let yy = y + 0.012; const n = 2 + Math.floor(r() * 3), w = 0.24 + r() * 0.05; for (let k = 0; k < n; k++) { const h = 0.045 + r() * 0.02; add("cloth", box(0.30, h, w, 0.016), [0xe6ddca, 0xb7c7c4, 0xd9a58f, 0x8aa2b5, 0xe3c98d][Math.floor(r() * 5)], at(cx + 0.02, yy + h / 2, z + w / 2 - 0.12), { uv: 0.03, glow: 0.05 }); yy += h; } z += w + 0.03; } } }
  // a basket on top of it, as every house has
  add("cloth", cyl(0.15, 0.17, 18, 0.01, 0.18), 0xb08d5b, at(cx, FLOOR + ch + 0.02, cz - 0.1), { uv: 0.09 });

  // ---- things on the walls, and the window ----
  { const r = rng(21); for (const [z, w, h, y] of [[-1.12, 0.3, 0.38, 0.38], [-1.58, 0.22, 0.28, 0.48], [-5.3, 0.42, 0.32, 0.42], [-6.6, 0.26, 0.34, 0.4]]) { wbox(0.02, h, w, -HX + 0.014, y, z, 0x3d2f25); wbox(0.006, h - 0.05, w - 0.05, -HX + 0.026, y, z, 0xe9e2d0); for (let k = 0; k < 3; k++) wbox(0.003, 0.03 + r() * (h * 0.3), 0.03 + r() * (w * 0.35), -HX + 0.030, y + (r() - 0.5) * h * 0.4, z + (r() - 0.5) * w * 0.4, [0xc4483a, 0x4b8f3f, 0xd39a35, 0x3f6fb0][Math.floor(r() * 4)]); } }
  wbox(0.012, 0.12, 0.08, SWITCH.x, SWITCH.y, SWITCH.z);
  {
    const w = WIN.x * 2, h = WIN.y1 - WIN.y0, y = mid(WIN.y0, WIN.y1), z = Z0 - 0.09;
    for (const s of [-1, 1]) { wbox(0.05, h, 0.06, s * (WIN.x - 0.025), y, z); wbox(0.075, h + 0.15, 0.03, s * (WIN.x + 0.04), y, Z0 + 0.012); add("wall", sheet({ u0: WIN.y0, u1: WIN.y1, v0: 0, v1: 0.14, put: (u, v) => [s * WIN.x, u, Z0 - v], normal: [-s, 0, 0], step: 0.5 }), C.white, null, { fine: true }); }
    wbox(w, 0.05, 0.06, 0, WIN.y1 - 0.025, z); wbox(w, 0.05, 0.06, 0, WIN.y0 + 0.025, z); wbox(0.035, h, 0.04, 0, y, z); wbox(w, 0.035, 0.04, 0, y + 0.05, z);
    wbox(w + 0.15, 0.075, 0.03, 0, WIN.y1 + 0.04, Z0 + 0.012); wbox(w + 0.22, 0.03, 0.24, 0, WIN.y0 - 0.005, Z0 + 0.02);
    // curtains, drawn back
    for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(0.30, 1.72, low ? 18 : 36, 6), Q = g.attributes.position; for (let i = 0; i < Q.count; i++) Q.setZ(i, 0.028 * Math.sin((Q.getX(i) + 0.15) / 0.30 * 26)); g.computeVertexNormals(); add("cloth", g, 0xa87c5f, at(s * (WIN.x + 0.17), 0.36, Z0 + 0.075), { fine: true, uv: 0.05 }); }
    add("wood", rod([[-0.8, 1.24, Z0 + 0.075], [0.8, 1.24, Z0 + 0.075]], 0.012, 4, 8), 0x7a4f2e, null, {});
    // a jar of marbles on the sill
    const r = rng(3); for (let i = 0; i < 16; i++) add("gloss", ball(0.011, 8), [0x4f86c6, 0xc6523f, 0x4fa36a, 0xd7b24a][i % 4], at(0.24 + (r() - 0.5) * 0.055, WIN.y0 + 0.024 + Math.floor(i / 6) * 0.019, Z0 + 0.05 + (r() - 0.5) * 0.055));
  }

  // ---- what it's made of ----
  const wd = makeWood(), pt = makePaint(), cl = makeCloth(), v2 = (a) => new THREE.Vector2(a, a), nm = (t) => (low ? null : t.normal);
  K.finish({
    floor: { material: K.mat({ map: wd.map, normalMap: nm(wd), normalScale: v2(0.8), roughness: 0.85 }, { gloss: 0.4, detail: 0.1 }) },
    wall: { material: K.mat({ map: pt.map, normalMap: nm(pt), normalScale: v2(0.6), roughness: 0.95, side: THREE.DoubleSide }, { gloss: 0.08, detail: 0.05 }), cast: true },
    // (the camera over your shoulder can stand behind this wall: then it isn't there)
    near: { material: K.mat({ roughness: 0.6 }, { gloss: 0.1, extra: `if (cameraPosition.z > ${(Z1 - 0.06).toFixed(2)}) discard;` }) },
    wood: { material: K.mat({ map: wd.map, normalMap: nm(wd), normalScale: v2(0.8), roughness: 0.8 }, { gloss: 0.3 }), cast: true },
    paint: { material: K.mat({ roughness: 0.5 }, { gloss: 0.25, detail: 0.03 }), cast: true },
    brass: { material: K.mat({ roughness: 0.3, metalness: 0.9 }, { gloss: 1 }) },
    gloss: { material: K.mat({ roughness: 0.15 }, { gloss: 0.8 }) },
    cloth: { material: K.mat({ map: cl.map, normalMap: nm(cl), roughness: 1.1, side: THREE.DoubleSide }, { gloss: 0.05 }), cast: true },
  });

  // The cupboard's two doors, that open; lit by the lamps, not the bake.
  const wood = new THREE.MeshStandardMaterial({ color: cup, roughness: 0.55, envMapIntensity: 0 }), brass = new THREE.MeshStandardMaterial({ color: 0xd8b56a, roughness: 0.25, metalness: 0.4, envMapIntensity: 0.5, emissive: 0xffd890, emissiveIntensity: 0.30 });
  const leaf = [-1, 1].map((s) => {
    const g = new THREE.Group(), w = cw / 2 - 0.028, put = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; o.userData.noCollide = o.userData.noPick = true; g.add(o); };
    const h = ch - 0.12, z = -s * w / 2; put(box(0.02, h, w, 0.004), wood, 0, 0, z); for (const [y, b] of [[h * 0.24, h * 0.42], [-h * 0.25, h * 0.40]]) { put(box(0.012, b, 0.02, 0.003), wood, -0.014, y, z - w / 2 + 0.07); put(box(0.012, b, 0.02, 0.003), wood, -0.014, y, z + w / 2 - 0.07); put(box(0.012, 0.02, w - 0.14, 0.003), wood, -0.014, y + b / 2, z); put(box(0.012, 0.02, w - 0.14, 0.003), wood, -0.014, y - b / 2, z); }
    put(ball(0.021, 14), brass, -0.040, 0.14, -s * (w - 0.055)); g.position.set(CUP.x - 0.002, FLOOR + ch / 2 + 0.03, s < 0 ? CUP.z0 + 0.026 : CUP.z1 - 0.026); G.add(g); return g;
  });

  // One towel, not put away properly: it slides off the shelf as the door opens.
  const towel = new THREE.Mesh(box(0.24, 0.05, 0.30, 0.02), new THREE.MeshStandardMaterial({ color: 0xdccfb4, roughness: 1, envMapIntensity: 0.2 })); towel.castShadow = towel.receiveShadow = true; towel.userData.noCollide = towel.userData.noPick = true; towel.position.set(CUP.x + 0.14, 0.02, -5.12); G.add(towel); let fall = 0;
  // (folded in three, with its stripes, and not quite square)
  { const put = (w, h, d, x, y, z, ry, c) => { const o = new THREE.Mesh(box(w, h, d, 0.009), new THREE.MeshStandardMaterial({ color: c, roughness: 1, envMapIntensity: 0.2 })); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; o.userData.noCollide = o.userData.noPick = true; towel.add(o); };
    put(0.25, 0.022, 0.29, 0.012, 0.036, 0.01, 0.10, 0xe2d5ba); put(0.23, 0.022, 0.28, -0.01, 0.056, -0.006, -0.07, 0xeadfc8); put(0.234, 0.0235, 0.03, -0.01, 0.0565, 0.085, -0.07, 0xa8553f); put(0.234, 0.0235, 0.012, -0.01, 0.0565, 0.045, -0.07, 0xa8553f); }

  // ---- light ----
  const night = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: makeNight(), fog: false })); night.position.set(0, 0.55, Z0 - 1.6); night.userData.noCollide = night.userData.noPick = true; night.material.color.setScalar(1.25); G.add(night);
  const moon = new THREE.SpotLight(0xa9c2ff, 5.2, 0, 0.115, 0.1, 0); moon.position.set(0.35, 5.2, Z0 - 9.4); moon.target.position.set(-0.05, 0.42, Z0); moon.map = paneMask({ cols: 2, rows: 2, w: 0.62, h: 0.80 }); moon.castShadow = true; moon.shadow.mapSize.setScalar(low ? 512 : 1024); moon.shadow.camera.near = 9; moon.shadow.camera.far = 20; moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.01;
  const hemi = new THREE.HemisphereLight(0x8ea6d8, 0x5a5058, 0.62), glow = new THREE.PointLight(0xffb765, 0.55, 5, 1.6), sky = new THREE.PointLight(0x9fb8ff, 0.7, 7, 1.5), bulb = new THREE.PointLight(0xffd7a0, 0, 9, 1.3);
  glow.position.set(0.25, 0.1, Z1 - 0.35); sky.position.set(0, 0.5, Z0 + 0.4); bulb.position.set(0, 1.12, -3.9); G.add(moon, moon.target, hemi, glow, sky, bulb);
  // somebody has left a light on in the kitchen downstairs: enough to see that stairs are stairs
  const down = new THREE.PointLight(0xffb87a, 0.9, 3.2, 1.5); down.position.set(HX + 1.25, -0.75, mid(WELL.z0, WELL.z1)); G.add(down);
  // the lamp on the ceiling: paper, and off
  const paper = new THREE.MeshStandardMaterial({ color: 0xe9dfc8, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffd7a0, emissiveIntensity: 0, envMapIntensity: 0 });
  { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.17, 0.17, low ? 16 : 28, 1, true), paper); s.position.set(0, 1.18, -3.9); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.26, 6), paper); c.position.set(0, 1.38, -3.9); for (const o of [s, c]) { o.userData.noCollide = o.userData.noPick = true; G.add(o); } }
  scene.add(G);
  const solids = K.colliders();
  let on = 0, want = 0, door01 = 0, doorWant = 0;
  return {
    group: G, solids,
    lamp(k) { want = k ? 1 : 0; }, get lit() { return want; }, open(k) { doorWant = k; }, get opened() { return door01; },
    tick(dt) {
      // (it comes up and goes down over half a second: never a flash)
      on += (want - on) * Math.min(1, dt * 5); bulb.intensity = on * 3.6; paper.emissiveIntensity = on * 1.5; brass.emissiveIntensity = 0.30 * (1 - on);
      door01 += (doorWant - door01) * Math.min(1, dt * 1.8); leaf[0].rotation.y = -door01 * 1.9;
      if (door01 > 0.55 && fall < 1) {
        if (!fall) try { window.PhobiaAudio.object("coat", { x: CUP.x, y: FLOOR, z: -5.1 }, 0.8); } catch {}
        fall = Math.min(1, fall + dt * 1.5); const out = clamp01(fall / 0.45), dn = clamp01((fall - 0.35) / 0.65);
        towel.position.set(CUP.x + 0.14 - out * 0.46, mix(0.02, FLOOR + 0.045, dn * dn), -5.12 + dn * 0.12); towel.rotation.set(dn * 0.05, dn * 0.7, Math.sin(dn * Math.PI) * 0.5);
      }
    },
    dispose() { K.dispose(); },
  };
}

// ---------- The walk ----------
function setupWalk(scene, camera, level, levelIdx, ctx) {
  const api = W(), r = scene.userData && scene.userData.renderer; if (r) r.toneMappingExposure = 1.35;
  scene.background = new THREE.Color(0x05070d); scene.fog = null;
  const land = build(scene), nima = new Friend(land.group, api.look(), { home: HOME, LOOK }), ease = api.ease();
  const sfx = (n, p, k) => { try { window.PhobiaAudio.object(n, p, k); } catch {} };
  // mode: "stand" (talking, or nothing yet), "with" you, "sent" to something,
  // "alone" for the last of it, "there" at the window.
  let mode = "stand", stop = 0, job = null, ctl = null, side = 1, wait = 0, hush = 0, crept = 0, nodded = false, turned = 0, from = 0, watch = 0, hold = null, run = 0, last = null;
  const B = { minX: -0.80, maxX: 0.80, minZ: Z0 + 0.55, maxZ: Z1 - 0.4 };
  const at3 = (n) => ({ x: LOOK[n][0], y: LOOK[n][1], z: LOOK[n][2] });

  // Things he goes to by himself. `to`: where he stands for it, `see`: what he
  // faces, `do`: what his hand does there.
  const JOBS = {
    gown: { to: [-0.32, -0.02], see: [GOWN.x, GOWN.z], do: () => sfx("coat", at3("gown")) },
    cupboard: { to: [0.0, -4.60], see: [CUP.x, -5.05], do: () => { sfx("door_open", at3("cupboard"), 0.4); land.open(1); }, },
    switch: { to: [-0.60, -3.72], see: [SWITCH.x, SWITCH.z], do: () => { sfx("switch", SWITCH); land.lamp(!land.lit); } },
  };
  const scn = {
    go() { mode = "with"; if (land.opened > 0.5) { land.open(0); sfx("door_close", at3("cupboard"), 0.3); } nima.look = null; view.to(0, -0.17); nima.fearTo = 0.22 * ease; api.goal(api.text.walk()); },
    fear(k) { nima.fearTo = k * ease; }, calm(k) { nima.fearTo = mix(nima.fearTo, 0.35 * ease, k * 0.05); }, glad(k) { nima.glad = k; }, look(n, first) { nima.look = n; view.focus = !!first; },
    creak() { sfx("joist", at3("stairs"), 0.9); }, talking(on) { nima.talking = on; if (on) { nima.said = 2.4; view.at(); } },
    send(name, page) { mode = "sent"; job = { ...JOBS[name], page, t: 0 }; view.free = false; nima.look = name === "switch" ? null : name; },
    alone() { mode = "alone"; view.free = false; crept = 0; from = ctl ? ctl.position.z : 0; nodded = false; nima.look = null; api.goal(api.text.alone()); },
    qa: { ctl: () => ctl, nima, land, mode: () => mode, stop: () => stop, goto(x, z, yaw) { ctl.position.x = x; ctl.position.z = z; if (yaw != null) ctl._lookTo(yaw, 0); } },
  };
  const line = (k, every = 6) => { if (hush > 0) return; hush = every; nima.said = 1.4; api.say(api.text[k]()); };
  const view = framer(nima, () => ctl);
  api.ready(scn);

  return {
    controls: { mode: "walkable", initialPos: [-0.40, FLOOR + 1.62, 2.80], initialYaw: 0, initialPitch: -0.10, bounds: B, speed: 1.3, runSpeed: 3.2, pointerLock: true, tpDistance: 1.5 },
    groundY: FLOOR, surface: "wood", hands: true, travelerTone: 0.55, travelerEnv: 0.1, cameraFar: 60, still: false,
    collisionObjects: land.solids, bloom: { strength: 0.12, threshold: 0.95 }, conditions: { hour: "night", weather: "clear" },
    interact() { return { gesture: "rest", target: null, targetRadius: 0.5, targetY: FLOOR }; },
    onClick() {},
    update(t, controls, dt) {
      if (!controls) return; ctl = controls; const you = controls.position, d = Math.hypot(you.x - nima.x, you.z - nima.z); hush -= dt; land.tick(dt); api.tick(dt);
      // how fast you go, over a quarter of a second (one stuttering frame isn't running)
      if (last) run += (Math.min(6, Math.hypot(you.x - last[0], you.z - last[1]) / Math.max(dt, 1e-3)) - run) * Math.min(1, dt * 4); last = [you.x, you.z];

      view.tick(dt);
      if ((mode === "sent" || mode === "alone") && !view.free && !view.turning && (watch -= dt) < 0) { watch = 0.25; view.at(false); }
      // Nobody walks past him while he has stopped: he is standing in the way.
      if (mode === "stand" || mode === "sent") { if (hold == null) hold = Math.max(Z0 + 0.55, Math.min(you.z - 0.05, nima.z + 0.85)); } else hold = null;
      (controls.opts.bounds || B).minZ = hold == null ? Z0 + 0.55 : hold;
      if (mode === "with") {
        const S = STOPS[stop];
        // A step ahead of you, on whichever side you aren't, and clear of the cupboard.
        if (you.x > 0.22) side = -1; else if (you.x < -0.22) side = 1;
        const room = nima.z < -3.9 && nima.z > -6 ? 0.18 : 0.28, x = side > 0 ? room : -0.28;
        if (wait > 0) { wait -= dt; nima.v *= 1 - Math.min(1, dt * 6); nima.look = "you"; }
        else if (run > 2.2 && d < 3) { wait = 1.6; run = 0; line("slow", 7); }
        else if (d > 3) { nima.v *= 1 - Math.min(1, dt * 6); nima.look = "you"; nima.fearTo = 0.5 * ease; if (you.z < nima.z) line("wait", 9); api.goal(api.text.behind()); }
        else {
          nima.look = null; nima.fearTo = 0.22 * ease; api.goal(api.text.walk());
          const z = Math.max(S.z, Math.min(HOME.z, you.z - 1.3)); if (Math.abs(z - nima.z) > 0.12 || nima.v > 0.2) nima.step(dt, x, z, 1.6); else { nima.v *= 1 - Math.min(1, dt * 6); nima.face(dt, nima.x, nima.z - 1); }
          if (nima.z <= S.z + 0.14) { stop++; mode = "stand"; turned = 0; if (S.creak) scn.creak(); const p = S.page; setTimeout(() => api.scene === scn && api.page(p), S.creak ? 900 : 350); nima.look = { gown: "gown", stairs: "stairs", eyes: "cupboard" }[p] || "you"; nima.fearTo = 0.7 * ease; }
        }
      } else if (mode === "sent") {
        if (job.t === 0 && nima.step(dt, job.to[0], job.to[1], 0.62)) job.t = 1e-3;
        if (job.t > 0) {
          job.t += dt; nima.v *= 1 - Math.min(1, dt * 6); nima.face(dt, job.see[0], job.see[1], 5); nima.reachTo = job.t > 0.35 && job.t < 1.7 ? 1 : 0;
          if (job.t > 1.1 && !job.done) { job.done = true; job.do(); }
          if (job.t > 2.5) { const p = job.page; mode = "stand"; job = null; nima.look = null; api.page(p); }
        }
      } else if (mode === "alone") {
        // He goes at half pace. Halfway he looks round: you nod, and he goes on.
        const half = mix(STOPS[3].z, Z0 + 0.75, 0.5), ahead = you.z < from - 0.6 && you.z < nima.z + 1.9;
        if (ahead) { nima.v *= 1 - Math.min(1, dt * 6); nima.look = "you"; line("stay", 5); api.goal(api.text.alone()); }
        else if (!nodded && nima.z <= half) { nima.v *= 1 - Math.min(1, dt * 6); nima.look = "you"; nima.face(dt, mix(nima.x - 1, you.x, 0.5), you.z, 2.2); crept += dt; if (crept > 0.9 && !api.asking) api.ask({ label: api.text.nod(), done: () => { nodded = true; nima.glad = 0.5; nima.fearTo = 0.1; } }); }
        else { nima.look = null; if (nima.step(dt, 0.16, Z0 + 0.62, nodded ? 0.8 : 0.55)) { mode = "there"; nima.glad = 1; nima.fearTo = 0; api.goal(api.text.there()); } }
      } else if (mode === "there") {
        nima.v *= 1 - Math.min(1, dt * 6); nima.look = d < 1.7 ? "window" : "you"; nima.face(dt, d < 1.7 ? 0 : you.x, d < 1.7 ? Z0 : you.z, 2.5); nima.glad = Math.max(nima.glad, 0.5);
        if (d < 1.55) { turned += dt; if (turned > 0.8) { mode = "stand"; nima.look = "window"; api.page("window"); } } else turned = 0;
      } else {
        nima.v *= 1 - Math.min(1, dt * 6);
        if (nima.talking && nima.look !== "window" && nima.look !== "gown" && nima.look !== "stairs" && nima.look !== "cupboard") nima.face(dt, mix(nima.x, you.x, 0.8), you.z, 2);
      }
      nima.x = Math.max(-0.78, Math.min(0.8, nima.x)); controls.setObstacles(mode === "with" ? [] : [nima]);
      nima.draw(t, dt, [you.x, you.y, you.z]);
    },
    dispose() { api.ready(null); land.dispose(); },
  };
}
// Painted beforehand, a piece at a time, for whoever opens it next.
setupWalk.warm = () => [noise, makeWood, makePaint, makeCloth, makeNight, makeSoft, () => warmHead(window.Walk.look())];

export { setupWalk };
