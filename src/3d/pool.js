// The Swimming Pool: where the water trials happen when the player picks the
// everyday place (src/app/places.js). A public pool by day: a wall of windows
// on a garden, a timber roof, pale tiles, a lifeguard on the chair. You walk
// in down a slope, as at the lake, and it is as deep as the lake at every
// step; so what happens, and when, stays in realms/water.js. How water moves
// and how things look through it is lake.js's.
//
// d is metres along the pool from the line where the water starts. The second
// trial comes in at the other end, so for that one the pool is turned round.

import * as THREE from "three";
import { mix, isLow, nz, noise as kitNoise, rng, bakedOnce, canvas, tex, dataTex, tiles, surface, makeWood, makePaint, makeCloth, at, box, cyl, ball, rod, bar, sheet, Room, paneMask, gardenView } from "./room-kit.js";
import { FOG_WORDS, SWELL_WORDS, rippleWords, wetter, soak, waterLife, airMaps, sat, smooth } from "./lake.js";
import { buildAvatarFigure } from "./avatar.js";
import { warmHead } from "./human-head.js";

const DECK = 0.12, DEEP = 3.8, LEN = 25;            // metres; the water is y = 0
const XL = -4.6, XR = 5.0, HX0 = -7.6, HX1 = 8.0, TOP = 6.3;             // the pool's sides, the hall's
const SILL = 0.62, HEAD = 5.1, BAY = 2.6;           // the windows
const ROPES = [-2.2, 0.2], ROPE_D = [11.5, LEN - 0.05], LAMPS = [-2.6, 3.0];
const depthAt = (d) => (d <= 0 ? 0 : d < 5.5 ? Math.min(1.25, 0.16 * d + 0.012 * d * d) : d < 9 ? 1.25 : mix(1.25, DEEP, smooth(9, 15.5, d)));
const rise = (d) => Math.min(DECK, -0.09 * d);      // the slope, above the water
const isTurned = (rung) => rung === 1;
const zOf = (rung) => (isTurned(rung) ? (d) => d - LEN : (d) => -d);
const dOf = (rung) => (isTurned(rung) ? (z) => z + LEN : (z) => -z);

// Where each trial has you, and what it holds you to.
const PIER = { x: 1.4, half: 1.5, end: 0 };         // the side of the deep end
const LADDER = { x: XR - 0.10, z0: -18.42, z1: -17.96 };
const SPAWN = [[-0.9, 2.9], [PIER.x, 5.4], [-0.9, 1.9], [LADDER.x - 0.37, LADDER.z1 + 0.06], [ROPES[1] - 0.42, -15.4]];
const CHAIR = [[XR + 0.98, -7.6], [XR + 0.98, -4.6], [XR + 0.98, -7.2], [XR + 0.98, -22.4], [XR + 0.98, -21.4]];
const floorAt = (rung) => { const D = dOf(rung); return (x, z) => { const d = D(z); return x > XL && x < XR && d < LEN ? (d > 0 ? -depthAt(d) : rise(d)) : DECK; }; };
// Somewhere on the water in front of you for a drop to land.
const ringAt = (rung, px, pz, yaw) => {
  for (let k = 0; k < 14; k++) { const a = yaw + (Math.random() - 0.5) * 0.7, r = 2.0 + Math.random() * 2.8, x = px - Math.sin(a) * r, z = pz - Math.cos(a) * r, d = dOf(rung)(z); if (x > XL + 0.5 && x < XR - 0.5 && d > 1.6 && d < LEN - 0.5 && !ROPES.some((q) => Math.abs(x - q) < 0.25 && d > ROPE_D[0])) return [x, z]; }
  return [Math.max(XL + 0.6, Math.min(XR - 0.6, px - 1.3)), Math.min(pz, 0) - 2.6];
};

const C = { wall: 0xf7f3ea, white: 0xf5f6f4, sand: 0xe9e1d2, aqua: 0xcfe9ea, tile: 0xeef6f5, navy: 0x1f4f82, blue: 0x3f86bd, oak: 0xe4c08e, beam: 0xd8a868, steel: 0xd3d7d9, dark: 0x3c4246, coral: 0xe9785a, sun: 0xf3c445, leaf: 0x55804a, leaf2: 0x74a05a, clay: 0xe6e2d8, buoy: 0xef6a34 };

// ---------- Textures ----------
const DECK_T = 1.0;
const makeDeck = tiles({ T: DECK_T, nx: 5, ny: 5, joint: 0.005, edge: 0.004, lift: 0.0009, seed: 31, grout: [0.70, 0.67, 0.61], rough: 0.36, size: 512, face: (u, v, R, o) => {
  const g = nz(3, u * 5 + R[0], v * 5 + R[1]), l = 0.93 + (R[2] - 0.5) * 0.05 + (g - 0.5) * 0.07 - (g > 0.76 ? 0.06 : 0); o[0] = l; o[1] = l * 0.985; o[2] = l * 0.96; o[3] = (g - 0.5) * 0.0005; o[4] = 0.33 + g * 0.16;
} });
const BASIN_T = 1.0;
const makeBasin = tiles({ T: BASIN_T, nx: 10, ny: 10, joint: 0.004, edge: 0.004, lift: 0.0006, seed: 11, grout: [0.80, 0.86, 0.87], rough: 0.25, size: 512, face: (u, v, R, o) => {
  const l = 0.95 + (R[2] - 0.5) * 0.055; o[0] = l * (0.985 - R[1] * 0.03); o[1] = l; o[2] = l; o[3] = 0; o[4] = 0.22;
} });
const makeGrate = bakedOnce((low) => surface(low ? 64 : 128, 0.24, (u, v, o) => { const s = Math.abs(((u * 12) % 1) - 0.5), k = smooth(0.30, 0.38, s); o[0] = o[1] = o[2] = mix(0.97, 0.20, k); o[3] = -k * 0.004; o[4] = 0.5; }));
// Light bent by the moving surface and gathered on the floor: what a grid of
// even rays lands as, once a rippled sheet has turned each of them a little.
const makeCaustic = bakedOnce((low) => {
  const S = low ? 128 : 256, N = low ? 224 : 448, r = rng(17), waves = [], acc = new Float32Array(S * S);
  for (let i = 0; i < 11; i++) { const k = 2 + r() * 4.6, a = r() * 6.283, x = Math.round(Math.cos(a) * k), y = Math.round(Math.sin(a) * k), l = Math.hypot(x, y) || 1, tb = (n) => { const c = new Float32Array(N), s = new Float32Array(N); for (let q = 0; q < N; q++) { c[q] = Math.cos(n * q / N * 6.28318); s[q] = Math.sin(n * q / N * 6.28318); } return [c, s]; }; const p = r() * 6.283; waves.push({ X: tb(x), Y: tb(y), cp: Math.cos(p), sp: Math.sin(p), gx: x / l * 0.0165, gy: y / l * 0.0165 }); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let gx = 0, gy = 0;
    for (const w of waves) { const c = w.X[0][i] * w.Y[0][j] - w.X[1][i] * w.Y[1][j], s = w.X[1][i] * w.Y[0][j] + w.X[0][i] * w.Y[1][j], q = c * w.cp - s * w.sp; gx += q * w.gx; gy += q * w.gy; }
    const x = ((i / N + gx + 2) % 1) * S, y = ((j / N + gy + 2) % 1) * S, x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, x1 = (x0 + 1) % S, y1 = (y0 + 1) % S;
    acc[y0 * S + x0] += (1 - fx) * (1 - fy); acc[y0 * S + x1] += fx * (1 - fy); acc[y1 * S + x0] += (1 - fx) * fy; acc[y1 * S + x1] += fx * fy;
  }
  const px = new Uint8Array(S * S * 4), k = 62 * S * S / (N * N);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) v += acc[((y + b + S) % S) * S + (x + a + S) % S] * (a || b ? (a && b ? 0.0625 : 0.125) : 0.25); const i = (y * S + x) * 4; px[i] = px[i + 1] = px[i + 2] = Math.min(255, v * k); px[i + 3] = 255; }
  return dataTex(px, S, false);
});
// Everything printed: how deep, what time, and pictures. No words.
const ART = { d03: [0, 0, 4, 2], d12: [4, 0, 4, 2], d38: [8, 0, 4, 2], clock: [0, 2, 4, 4], swim: [4, 2, 3, 3], shower: [7, 2, 3, 3], walk: [10, 2, 3, 3], pace: [12, 5, 4, 4], sea: [0, 9, 16, 5] };
const makeArt = bakedOnce((low) => {
  const S = low ? 512 : 1024, c = canvas(S), x = c.getContext("2d"), U = S / 16;
  const on = (k, bg, draw) => { const [a, b, w, h] = ART[k]; x.save(); x.beginPath(); x.rect(a * U, b * U, w * U, h * U); x.clip(); x.translate(a * U, b * U); x.fillStyle = bg; x.fillRect(0, 0, w * U, h * U); x.scale(U, U); draw(w, h); x.restore(); };
  const disc = (col, cx, cy, q) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, q, 0, 7); x.fill(); };
  const num = (k, s) => on(k, "#fbfcfb", () => { x.fillStyle = "#1f4f82"; x.font = "700 1.5px Helvetica, Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(s, 2, 1.08); });
  num("d03", "0.3 m"); num("d12", "1.2 m"); num("d38", "3.8 m");
  on("clock", "#fdfdfb", (w) => { const m = w / 2; x.fillStyle = "#2f4a5e"; for (let i = 0; i < 60; i++) { x.save(); x.translate(m, m); x.rotate(i * Math.PI / 30); const b = i % 5 === 0; x.fillRect(b ? -0.05 : -0.014, -1.80, b ? 0.10 : 0.028, b ? 0.34 : 0.12); x.restore(); } });
  on("pace", "#ffffff", (w) => { const m = w / 2; for (let i = 0; i < 12; i++) { x.save(); x.translate(m, m); x.rotate(i * Math.PI / 6); x.fillStyle = i % 3 ? "#2f4a5e" : "#d9553b"; x.fillRect(-0.09, -1.85, 0.18, 0.5); x.restore(); } });
  const sign = (k, bg, draw) => on(k, bg, () => { x.strokeStyle = x.fillStyle = "#ffffff"; x.lineWidth = 0.2; x.lineCap = "round"; draw(); });
  sign("swim", "#2e7fb8", () => { disc("#ffffff", 2.0, 1.05, 0.26); x.beginPath(); x.moveTo(0.7, 1.55); x.lineTo(1.35, 1.05); x.lineTo(1.75, 1.6); x.stroke(); for (const y of [2.0, 2.4]) { x.beginPath(); for (let i = 0; i <= 20; i++) x.lineTo(0.45 + i * 0.105, y + Math.sin(i * 0.95) * 0.1); x.stroke(); } });
  sign("shower", "#2e7fb8", () => { x.beginPath(); x.moveTo(0.8, 2.6); x.lineTo(0.8, 0.7); x.lineTo(1.8, 0.7); x.stroke(); x.fillRect(1.4, 0.8, 0.9, 0.25); for (let i = 0; i < 9; i++) x.fillRect(1.45 + (i % 3) * 0.33, 1.3 + (i / 3 | 0) * 0.42, 0.1, 0.24); });
  sign("walk", "#3a9b6c", () => { disc("#ffffff", 1.6, 0.55, 0.24); x.beginPath(); x.moveTo(1.55, 0.95); x.lineTo(1.45, 1.65); x.lineTo(1.05, 2.5); x.moveTo(1.45, 1.65); x.lineTo(1.9, 2.05); x.lineTo(2.0, 2.55); x.moveTo(1.55, 1.05); x.lineTo(1.05, 1.5); x.moveTo(1.55, 1.05); x.lineTo(2.05, 1.45); x.stroke(); });
  // the picture on the end wall: morning over a calm sea
  on("sea", "#f8ecd6", (w, h) => {
    disc("#f3c25c", 11.6, 1.95, 0.85); const hill = (col, y, a, f, p) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 90; i++) x.lineTo(w * i / 90, y + Math.sin(i / 90 * f + p) * a + Math.sin(i / 90 * f * 2.3 + p * 2) * a * 0.35); x.lineTo(w, h); x.fill(); };
    hill("#e9b48c", 2.1, 0.28, 7, 1); hill("#bcd8d6", 2.55, 0.16, 11, 2); hill("#8cc3cc", 3.0, 0.17, 13, 0.4); hill("#5ba5bb", 3.45, 0.17, 12, 3); hill("#3581a6", 3.9, 0.16, 14, 1.7); hill("#235f8d", 4.4, 0.14, 12, 5);
    x.fillStyle = "#ffffff"; for (const [a, b, s] of [[3.2, 2.55, 0.5], [6.4, 2.85, 0.36]]) { x.beginPath(); x.moveTo(a, b - s * 1.5); x.lineTo(a + s, b - s * 0.15); x.lineTo(a, b - s * 0.15); x.fill(); x.fillRect(a - s * 0.5, b - s * 0.05, s * 1.5, s * 0.16); }
  });
  return tex(c, { repeat: false });
});

// ---------- The lifeguard ----------
// On the chair for as long as you are here: slowly along the water and back,
// and down to you, often enough that you know you are seen.
function buildGuard(parent, x, seat, z) {
  const fig = buildAvatarFigure({ bodyType: "woman", skinHex: "#a8744f", hairHex: "#2c2320", shirtHex: "#f0b92e", eyeHex: "#3a2a1c", hairStyle: "pony", topStyle: "tee", glasses: "none", facialHair: "none", headwear: "none" }, "idle");
  const rig = fig.userData.rig, H = rig.dims.H || 1, face = -Math.PI / 2;
  if (rig.materials.mPants) rig.materials.mPants.color.set(0xc23a2e);
  for (const o of fig.children) if (o !== rig.group) o.visible = false;
  fig.position.set(x, seat + 0.085 - 0.878 * H, z); fig.rotation.y = face;
  fig.traverse((o) => { o.userData.noCollide = o.userData.noPick = true; if (o.isMesh) { o.frustumCulled = false; if (isLow() && !o.isSkinnedMesh) o.castShadow = false; } });
  parent.add(fig);
  let yaw = 0, pitch = 0;
  return {
    fig,
    update(t, d, you) {
      try { fig.userData.animate(t); } catch {}
      if (rig.group !== fig) rig.group.position.y = 0;
      for (const l of rig.legs) { l.hip.rotation.set(-1.50, 0, l.side * 0.12); l.knee.rotation.x = 1.42; l.foot.rotation.x = 0.10; }
      rig.pelvis.rotation.set(-0.02, 0, 0); rig.spine.rotation.set(0.09, 0, 0.015 * Math.sin(t * 0.4)); rig.chest.rotation.set(0.05 + 0.012 * Math.sin(t * 1.2), 0, 0);
      for (const m of rig.arms) { m.root.rotation.set(-0.62, 0, m.side * 0.07); m.elbow.rotation.x = -0.86; if (m.hand.userData.setCurl) m.hand.userData.setCurl(0.4, 0.1); }
      const onYou = (t % 15) > 8.5; let wy, p;
      if (onYou) { const dx = you.x - x, dz = you.z - z; wy = Math.atan2(dx, dz) - face; wy = Math.atan2(Math.sin(wy), Math.cos(wy)); p = Math.atan2(seat + 0.75 - you.y, Math.hypot(dx, dz)); } else { wy = 0.85 * Math.sin(t * 0.42); p = 0.24; }
      const e = Math.min(1, d * 1.8); yaw += (Math.max(-1.35, Math.min(1.35, wy)) - yaw) * e; pitch += (Math.max(0, Math.min(0.6, p)) - pitch) * e;
      rig.chest.rotation.y = yaw * 0.16; rig.neck.rotation.set(pitch * 0.4, yaw * 0.40, 0); (rig.headBone || rig.head).rotation.set(pitch * 0.5, yaw * 0.44, 0);
      if (rig.face && rig.face.setGaze) { rig.face.setGaze(yaw * 0.12, pitch * 0.2, 0.01); if (rig.face.setSmile) rig.face.setSmile(onYou ? 0.45 : 0.12); if (rig.face.setSoft) rig.face.setSoft(0.4); }
    },
  };
}

// ---------- Somebody doing lengths, two lanes over ----------
function buildSwimmer(parent, wet, r, Z, from, to) {
  const g = new THREE.Group(), mat = wet(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), { key: "swim" }), SKINC = 0xb98262, SUIT = 0x24548a, CAP = 0xe9785a;
  const part = (list) => { const m = new THREE.Mesh(mergeColoured(list), mat); m.userData.noCollide = m.userData.noPick = true; m.frustumCulled = false; g.add(m); return m; };
  const S = (geo, col, m) => { geo.applyMatrix4(m); return [geo, col]; };
  part([S(new THREE.CapsuleGeometry(0.155, 0.40, 4, 12), SUIT, at(0, -0.10, 0.28, Math.PI / 2, 0, 0, [1.12, 1, 0.66])), S(new THREE.CapsuleGeometry(0.15, 0.16, 4, 12), SKINC, at(0, -0.075, 0.08, Math.PI / 2, 0, Math.PI / 2, [0.70, 1.25, 0.80])), S(new THREE.CapsuleGeometry(0.052, 0.10, 3, 8), SKINC, at(0, -0.06, -0.10, Math.PI / 2))]);
  const head = part([S(new THREE.SphereGeometry(0.098, 14, 10), SKINC, at(0, 0, 0, 0, 0, 0, [0.90, 1, 1.12])), S(new THREE.SphereGeometry(0.104, 14, 8, 0, 6.2832, 0, 1.75), CAP, at(0, 0.004, 0.006, -0.35, 0, 0, [0.92, 1, 1.10]))]); head.position.set(0, -0.035, -0.22);
  const arm = (s) => { const a = part([S(new THREE.CapsuleGeometry(0.042, 0.24, 3, 8), SKINC, at(0, 0, -0.14, Math.PI / 2)), S(new THREE.CapsuleGeometry(0.033, 0.22, 3, 8), SKINC, at(0, -0.01, -0.40, Math.PI / 2)), S(new THREE.SphereGeometry(0.045, 8, 6), SKINC, at(0, -0.015, -0.58, 0, 0, 0, [0.95, 0.4, 1.5]))]); a.position.set(s * 0.185, -0.06, 0.02); a.rotation.order = "YXZ"; return a; };
  const arms = [arm(-1), arm(1)], leg = (s) => { const a = part([S(new THREE.CapsuleGeometry(0.062, 0.34, 3, 8), SKINC, at(0, 0, 0.22, Math.PI / 2)), S(new THREE.CapsuleGeometry(0.044, 0.34, 3, 8), SKINC, at(0, 0, 0.62, Math.PI / 2)), S(new THREE.SphereGeometry(0.05, 8, 6), SKINC, at(0, 0, 0.90, 0, 0, 0, [0.8, 0.5, 1.9]))]); a.position.set(s * 0.085, -0.12, 0.56); return a; }, legs = [leg(-1), leg(1)];
  parent.add(g); let d = mix(from, to, r()), way = 1, rest = 0;
  const x = (XL + ROPES[0]) / 2, toZ = Math.sign(Z(1) - Z(0));
  return { group: g, update(t, dt, h, ring) {
    if (rest > 0) { rest -= dt; } else { d += way * dt * 0.95; if (d > to || d < from) { d = Math.max(from, Math.min(to, d)); way = -way; rest = 2.6; } }
    const w = t * 3.4, on = rest > 0 ? 0 : 1; g.position.set(x, h - 0.01, Z(d)); g.rotation.set(0, way * toZ < 0 ? 0 : Math.PI, 0.16 * Math.sin(w) * on);
    arms.forEach((a, i) => { const p = w + i * Math.PI; a.rotation.set(on ? -p % 6.2832 : 0.9, 0, 0); });
    legs.forEach((l, i) => { l.rotation.x = 0.13 * Math.sin(t * 13 + i * Math.PI) * on + (on ? 0.02 : -0.5); });
    head.rotation.z = Math.max(0, Math.sin(w * 0.5)) > 0.8 ? 0.9 * on : 0; const beat = Math.floor(w / Math.PI);
    if (on && beat !== g.userData.beat) { g.userData.beat = beat; if (beat % 2 === 0) ring(x + 0.2, g.position.z + way * toZ * 0.5, 0.55); }
  } };
}
function mergeColoured(list) {
  const P = [], N = [], K = [], I = [], c = new THREE.Color();
  for (const [g, col] of list) { const b = P.length / 3; c.set(col); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) K.push(c.r, c.g, c.b); for (const i of g.index.array) I.push(b + i); g.dispose(); }
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(K, 3)); o.setIndex(I); return o;
}

// ---------- The hall, as the water sees it ----------
const HALL_WORDS = (Z0, Z1) => `
uniform float uSunny;
vec3 hall(vec3 o, vec3 d) {
  d.y = max(d.y, .003); vec3 e = vec3(abs(d.x) < 1e-4 ? 1e-4 : d.x, d.y, abs(d.z) < 1e-4 ? 1e-4 : d.z);
  vec3 b = (mix(vec3(${HX0.toFixed(1)}, 0., ${Z0.toFixed(1)}), vec3(${HX1.toFixed(1)}, ${TOP.toFixed(1)}, ${Z1.toFixed(1)}), step(0., e)) - o) / e;
  float t = min(b.y, min(b.x, b.z)); vec3 q = o + e * t;
  if (t >= b.y) {
    float bm = abs(fract(q.z / 3.2) - .5) * 3.2; vec3 c = mix(vec3(.34, .23, .12), vec3(.62, .50, .34), smoothstep(1.32, 1.44, 1.6 - abs(bm - 1.6) + 0. * bm));
    c = mix(vec3(.62, .50, .34), vec3(.34, .23, .12), smoothstep(.20, .10, bm));
    float lx = min(abs(q.x - ${LAMPS[0].toFixed(1)}), abs(q.x - ${LAMPS[1].toFixed(1)})), lz = abs(fract(q.z / 3.2 + .5) - .5) * 3.2;
    return c + vec3(3.4, 3.3, 3.0) * smoothstep(.16, .09, lx) * smoothstep(1.16, 1.06, lz);
  }
  if (t >= b.x && e.x < 0.) {
    float m = abs(fract((q.z - ${Z0.toFixed(1)}) / ${BAY.toFixed(1)}) - .5) * ${BAY.toFixed(1)}, open = smoothstep(${(BAY / 2 - 0.05).toFixed(2)}, ${(BAY / 2 - 0.10).toFixed(2)}, m) * smoothstep(${SILL.toFixed(2)}, ${(SILL + 0.06).toFixed(2)}, q.y) * smoothstep(${HEAD.toFixed(2)}, ${(HEAD - 0.06).toFixed(2)}, q.y);
    float tr = 2.3 + .7 * sin(q.z * .9) + .4 * sin(q.z * 2.3 + 1.);
    vec3 o2 = mix(vec3(.20, .31, .17), vec3(1.35, 1.62, 1.90), smoothstep(tr - .5, tr + .5, q.y)) * (.75 + .45 * uSunny);
    return mix(vec3(.52, .52, .50), o2, open);
  }
  return q.y < 2.1 ? vec3(.50, .60, .61) : vec3(.60, .59, .55);
}`;

// ---------- The pool ----------
// Same call and same answers as lake.js's buildLake. o: { rung, seed, sunny, calm }.
function build(scene, o) {
  const low = isLow(), rung = o.rung, turned = isTurned(rung), Z = zOf(rung), r = rng(200 + (o.seed || 0)), sunny = o.sunny !== false, day = sunny ? 1 : 0.86;
  const zs = (a, b) => { const p = Z(a), q = Z(b); return [Math.min(p, q), Math.max(p, q)]; };
  const Z1 = 8.6, Z0 = turned ? -LEN - 5.4 : -LEN - 3.6, mid = (a, b) => (a + b) / 2;
  const [B0, B1] = zs(0, LEN), sky = [0.97, 1.0, 1.06];
  const HALL = { x0: HX0, x1: HX1, y0: DECK, y1: TOP, z0: Z0, z1: Z1 };
  const bays = 4, span = (Z1 - Z0) / bays, win = (z, hz, opt) => ({ c: [HX0, mid(SILL, HEAD), z], u: [0, 0, hz], v: [0, (HEAD - SILL) / 2, 0], n: [1, 0, 0], ...opt });
  const R = new Room({
    name: "pool", seed: 9, shell: [HALL, { x0: XL, x1: XR, y0: -DEEP, y1: TOP, z0: B0, z1: B1 }],
    windows: [
      ...Array.from({ length: bays }, (_, i) => win(Z0 + span * (i + 0.5), span / 2, { L: sky.map((v) => v * 2.5 * day), spec: 0 })),
      win(mid(Z0, Z1), (Z1 - Z0) / 2, { L: sky.map((v) => v * 4.2 * day), bake: false }),
      ...LAMPS.map((x) => ({ c: [x, TOP - 0.75, mid(Z0, Z1)], u: [0.12, 0, 0], v: [0, 0, (Z1 - Z0) / 2 - 1], n: [0, -1, 0], L: [4.6, 4.45, 4.1], spec: 0 })),
    ],
    fill: { up: [1.12, 1.13, 1.12], down: [1.22, 1.27, 1.28] },
  });
  const G = R.group, add = (...a) => R.add(...a), T = (M, ...a) => M.clone().multiply(at(...a));
  G.userData.noCollide = true;
  const long = (w, h, d, k = 0.6) => new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w / k)), 1, Math.max(1, Math.round(d / k)));
  const print = (key, w, h, m) => { const [a, b, c, d] = ART[key], g = new THREE.PlaneGeometry(w, h), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, (a + U.getX(i) * c) / 16, 1 - (b + (1 - U.getY(i)) * d) / 16); return add("print", g, 0xffffff, m); };
  const flat = (kind, x0, x1, z0, z1, y, col, opt = {}) => add(kind, sheet({ u0: x0, u1: x1, v0: Math.min(z0, z1), v1: Math.max(z0, z1), put: typeof y === "function" ? (u, v) => [u, y(v), v] : (u, v) => [u, y, v], normal: [0, 1, 0], step: opt.step || 0.8, holes: opt.holes || [], lines: opt.lines || { u: [], v: [] }, uv: (u, v) => [u / (opt.T || DECK_T), v / (opt.T || DECK_T)] }), col, null, { fine: true });
  const wallOf = (kind, side, y0, y1, col, opt = {}) => { const f = { w: { u0: Z0, u1: Z1, put: (u, v) => [HX0, v, u], normal: [1, 0, 0] }, e: { u0: Z0, u1: Z1, put: (u, v) => [HX1, v, u], normal: [-1, 0, 0] }, n: { u0: HX0, u1: HX1, put: (u, v) => [u, v, Z0], normal: [0, 0, 1] }, s: { u0: HX0, u1: HX1, put: (u, v) => [u, v, Z1], normal: [0, 0, -1] } }[side]; add(kind, sheet({ ...f, v0: y0, v1: y1, step: opt.step || 0.9, holes: opt.holes || [], uv: (u, v) => [u / (opt.T || 0.5), v / (opt.T || 0.5)] }), col, null, { fine: true }); };

  // ---- the floor round the pool, its edge, and the slope ----
  const [s0, s1] = zs(-1.4, 0), beach = [Math.min(s0, s1), Math.max(s0, s1)], hole = [XL, XR, Math.min(B0, beach[0]), Math.max(B1, beach[1])];
  flat("deck", HX0, HX1, Z0, Z1, DECK, C.sand, { holes: [hole], lines: { u: [XL - 0.34, XR + 0.34], v: [hole[2] - 0.34, hole[3] + 0.34] } });
  const fall = (z) => { const d = dOf(rung)(z); return d > 0 ? -depthAt(d) : rise(d); };
  flat("deck", XL, XR, s0, s1, fall, C.sand, { step: 0.4 });
  for (const x of [XL, XR]) { const g = new THREE.PlaneGeometry(1.4, 1, 6, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const d = -((P.getX(i) + 0.7)), z = Z(d); P.setXYZ(i, x, P.getY(i) > 0 ? DECK : rise(d), z); } g.setIndex([...g.index.array, ...Array.from(g.index.array).reverse()]); const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, x < 0 ? 1 : -1, 0, 0); add("deck", g, C.sand, null, { fine: true }); }
  // the channel the top of the water runs away into, under a white grating
  const zE = Z(LEN), out = turned ? 1 : -1, [r0, r1] = zs(-1.4, LEN);
  for (const [a, b] of [[XL - 0.36, XL - 0.10], [XR + 0.10, XR + 0.36]]) flat("grate", a, b, r0, r1, DECK + 0.004, 0xffffff, { T: 0.24, step: 1.2 });
  { const g = sheet({ u0: XL - 0.10, u1: XR + 0.10, v0: Math.min(zE + out * 0.10, zE + out * 0.36), v1: Math.max(zE + out * 0.10, zE + out * 0.36), put: (u, v) => [u, DECK + 0.004, v], normal: [0, 1, 0], step: 1.2, uv: (u, v) => [v / 0.24, u / 0.24] }); add("grate", g, 0xffffff, null, { fine: true }); }
  // a rounded white lip all the way round
  for (const x of [XL, XR]) add("lip", long(0.10, 0.05, r1 - r0), C.white, at(x + Math.sign(x) * 0.045, DECK - 0.012, mid(r0, r1)), { fine: true });
  add("lip", long(XR - XL + 0.2, 0.05, 0.10), C.white, at(mid(XL, XR), DECK - 0.012, zE + out * 0.045), { fine: true });

  // ---- the basin ----
  const [b0, b1] = [B0, B1], BT = { T: BASIN_T };
  // (Seen through the ripples each wall sways by itself: they run on past the
  // corners, so that no light gets in between them.)
  const past = 0.16, [f0, f1] = Z(LEN) === b0 ? [b0 - past, b1] : [b0, b1 + past];
  flat("basin", XL - past, XR + past, f0, f1, fall, C.tile, { ...BT, step: 0.5, lines: { u: [XL, XR], v: [b0, b1] } });
  const side = (x, n) => { const g = sheet({ u0: f0, u1: f1, v0: 0, v1: 1, put: (u, v) => [x, mix(fall(u), DECK - 0.03, v), u], normal: [n, 0, 0], step: 0.5, lines: { u: [b0, b1], v: [0.25, 0.5, 0.75, 0.9] }, uv: (u, v) => [u / BASIN_T, v] }), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getZ(i) / BASIN_T, P.getY(i) / BASIN_T); add("basin", g, C.tile, null, { fine: true }); };
  side(XL, 1); side(XR, -1);
  add("basin", sheet({ u0: XL - past, u1: XR + past, v0: -DEEP - past, v1: DECK - 0.03, put: (u, v) => [u, v, zE], normal: [0, 0, -out], step: 0.5, lines: { u: [XL, XR], v: [-DEEP] }, uv: (u, v) => [u / BASIN_T, v / BASIN_T] }), C.tile, null, { fine: true });
  // a blue band at the water, and the lines a swimmer follows
  const band = (g) => add("basin", g, C.blue, null, { fine: true }), uvT = (g) => { const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < P.count; i++) Math.abs(N.getX(i)) > 0.5 ? U.setXY(i, P.getZ(i), P.getY(i)) : U.setXY(i, P.getX(i), Math.abs(N.getY(i)) > 0.5 ? P.getZ(i) : P.getY(i)); return g; };
  for (const [x, n] of [[XL + 0.004, 1], [XR - 0.004, -1]]) band(uvT(sheet({ u0: Math.min(Z(1.4), zE), u1: Math.max(Z(1.4), zE), v0: -0.12, v1: 0.08, put: (u, v) => [x, v, u], normal: [n, 0, 0], step: 0.5 })));
  band(uvT(sheet({ u0: XL, u1: XR, v0: -0.12, v1: 0.08, put: (u, v) => [u, v, zE - out * 0.004], normal: [0, 0, -out], step: 0.5 })));
  for (const x of [(XL + ROPES[0]) / 2, (ROPES[0] + ROPES[1]) / 2, (ROPES[1] + XR) / 2]) {
    const [l0, l1] = zs(7, LEN - 1.8); add("basin", uvT(sheet({ u0: x - 0.125, u1: x + 0.125, v0: l0, v1: l1, put: (u, v) => [u, fall(v) + 0.016, v], normal: [0, 1, 0], step: 0.5 })), C.navy, null, { fine: true });
    const c = Z(LEN - 1.8); add("basin", uvT(sheet({ u0: x - 0.45, u1: x + 0.45, v0: c - 0.125, v1: c + 0.125, put: (u, v) => [u, fall(v) + 0.018, v], normal: [0, 1, 0], step: 0.5 })), C.navy, null, { fine: true });
  }

  // ---- walls ----
  wallOf("wallT", "w", DECK, SILL, C.aqua, { T: BASIN_T }); wallOf("wall", "w", HEAD, TOP, C.wall);
  const doors = turned ? [-9.5, -14.5] : [1.6, -12.4], dw = 0.95, dh = 2.12, holes = doors.map((z) => [z - dw / 2, z + dw / 2, DECK, DECK + dh]);
  wallOf("wallT", "e", DECK, 2.2, C.aqua, { holes, T: BASIN_T }); wallOf("wall", "e", 2.30, TOP, C.wall, { holes });
  for (const s of ["n", "s"]) { wallOf("wallT", s, DECK, 2.2, C.aqua, { T: BASIN_T }); wallOf("wall", s, 2.30, TOP, C.wall); }
  for (const s of ["e", "n", "s"]) wallOf("wallT", s, 2.2, 2.30, C.blue, { holes: s === "e" ? holes : [], T: BASIN_T });
  for (const z of doors) {                                         // to the changing rooms: light oak, a round window
    const x = HX1; for (const s of [-1, 1]) add("wood", box(0.16, dh + 0.06, 0.07), C.oak, at(x - 0.02, DECK + dh / 2, z + s * (dw / 2 + 0.03)), { wood: true, along: 1 }); add("wood", box(0.16, 0.07, dw + 0.13), C.oak, at(x - 0.02, DECK + dh + 0.03, z), { wood: true });
    add("paint", box(0.045, dh, dw - 0.02), 0x5aa6b8, at(x + 0.035, DECK + dh / 2, z)); add("paint", new THREE.CircleGeometry(0.17, 24), 0xeaf4f4, at(x + 0.010, DECK + 1.55, z, 0, -Math.PI / 2), { glow: 0.8 }); add("steel", new THREE.TorusGeometry(0.175, 0.014, 8, 26), C.steel, at(x + 0.010, DECK + 1.55, z, 0, Math.PI / 2));
    add("steel", rod([[0, -0.14, 0], [-0.045, -0.14, 0], [-0.045, 0.14, 0], [0, 0.14, 0]], 0.010, 14, 7), C.steel, at(x + 0.012, DECK + 1.02, z - dw / 2 + 0.12));
    print("shower", 0.34, 0.34, at(x - 0.006, DECK + 1.62, z + dw / 2 + 0.36, 0, -Math.PI / 2));
  }

  // ---- the window wall: white posts, a transom, and the garden ----
  const n = Math.round((Z1 - Z0) / BAY), bay = (Z1 - Z0) / n;
  for (let i = 0; i <= n; i++) add("paint", long(0.16, HEAD - SILL, 0.09), C.white, at(HX0 + 0.02, mid(SILL, HEAD), Z0 + i * bay), { fine: true });
  for (const [y, h, w] of [[SILL, 0.09, 0.26], [HEAD, 0.10, 0.18], [3.5, 0.06, 0.12]]) add("paint", long(w, h, Z1 - Z0, 1), C.white, at(HX0 + w / 2 - 0.06, y, mid(Z0, Z1)), { fine: true });
  { const m = new THREE.MeshBasicMaterial({ map: gardenView({ w: 1024, h: low ? 256 : 512, horizon: 0.60, seed: 8 + (o.seed || 0) % 3, grey: sunny ? 0.12 : 0.8 }), fog: false }), g = new THREE.PlaneGeometry(64, 13); m.map.wrapS = THREE.MirroredRepeatWrapping; m.map.repeat.x = 2; m.color.setScalar(sunny ? 1.45 : 1.2);
    const x = new THREE.Mesh(g, m); x.position.set(HX0 - 7, 2.7, mid(Z0, Z1)); x.rotation.y = Math.PI / 2; x.userData.noPick = x.userData.noCollide = true; G.add(x); }

  // ---- the roof: timber boards on timber beams, two rows of lights ----
  add("roof", sheet({ u0: HX0, u1: HX1, v0: Z0, v1: Z1, put: (u, v) => [u, TOP, v], normal: [0, -1, 0], step: 1.3, uv: (u, v) => [u / 1.6, v / 1.6] }), 0xf2d9b0, null, { fine: true });
  for (let z = Math.ceil(Z0 / 3.2) * 3.2; z < Z1; z += 3.2) add("roof", uv16(long(HX1 - HX0, 0.52, 0.17, 1.2)), C.beam, at(mid(HX0, HX1), TOP - 0.26, z), { fine: true });
  const lampG = [];
  for (const x of LAMPS) for (let z = Math.ceil(Z0 / 3.2) * 3.2 + 1.6; z < Z1 - 0.6; z += 3.2) { lampG.push([new THREE.BoxGeometry(0.17, 0.045, 2.2).applyMatrix4(at(x, TOP - 0.80, z)), 0xffffff]); add("paint", box(0.20, 0.05, 2.24), C.white, at(x, TOP - 0.755, z)); for (const s of [-0.9, 0.9]) add("steel", bar([x, TOP - 0.73, z + s], [x, TOP, z + s], 0.004, 5), C.steel); }
  { const m = new THREE.Mesh(mergeColoured(lampG), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.1, 2.85) })); G.add(m); }

  // ---- what stands about ----
  const cx = CHAIR[rung][0], cz = CHAIR[rung][1], seat = DECK + 1.60;
  {   // the lifeguard's chair
    const M = at(cx, DECK, cz), w = 0.30; R.shade(cx - 0.3, cx + 0.3, DECK, seat, cz - 0.3, cz + 0.3);
    for (const s of [-1, 1]) { add("paint", bar([-0.44, 0.02, s * 0.40], [-0.20, 1.60, s * w], 0.022, 10), C.white, M); add("paint", bar([0.52, 0.02, s * 0.40], [0.22, 2.12, s * w], 0.022, 10), C.white, M); add("paint", bar([-0.38, 0.42, s * 0.38], [0.46, 0.42, s * 0.38], 0.014, 8), C.white, M); add("paint", bar([-0.22, 1.86, s * w], [0.26, 1.86, s * w], 0.020, 10), C.blue, M); add("paint", bar([-0.21, 1.58, s * w], [-0.22, 1.86, s * w], 0.016, 8), C.white, M); }
    for (const [y, x] of [[0.34, -0.39], [0.68, -0.34], [1.02, -0.29]]) add("paint", box(0.11, 0.028, 0.74), C.white, T(M, x, y, 0));
    add("paint", box(0.30, 0.03, 0.56), C.white, T(M, -0.44, 1.06, 0));                   // for the feet
    add("paint", box(0.50, 0.05, 0.60, 0.016), C.blue, T(M, 0, 1.575, 0)); add("paint", box(0.045, 0.40, 0.60, 0.016), C.blue, T(M, 0.27, 1.92, 0, 0, 0, -0.14));
    add("paint", bar([0.46, 0.42, -0.38], [0.46, 0.42, 0.38], 0.014, 8), C.white, M);
    // the red float every lifeguard has to hand, and a ring on the side
    const can = new THREE.CapsuleGeometry(0.085, 0.50, 5, 14); add("paint", can, 0xd9412f, T(M, 0.02, 1.70, 0.40, 0.06, 0, Math.PI / 2 - 0.1, [1, 1, 0.72]));
    add("paint", bar([-0.14, 1.12, -0.42], [0.24, 1.42, -0.40], 0.008, 6), C.dark, M);
  }
  const HOOK = [cx - 0.36, seat + 0.62, cz + 0.46];                // where the trial's lantern hangs: a bracket on the chair
  add("steel", rod([[cx + 0.20, seat + 0.44, cz + 0.30], [cx + 0.10, seat + 0.66, cz + 0.42], [cx - 0.20, seat + 0.72, cz + 0.46], [HOOK[0] - 0.02, seat + 0.68, HOOK[2]], [HOOK[0], seat + 0.63, HOOK[2]]], 0.009, 22, 7), C.steel);
  const buoy = (M) => { for (let i = 0; i < 8; i++) add("paint", new THREE.TorusGeometry(0.29, 0.062, 9, 6, Math.PI / 4), i & 1 ? C.white : C.buoy, T(M, 0, 0, 0, 0, 0, i * Math.PI / 4)); };
  const eastZ = turned ? -6.4 : -4.4; buoy(at(HX1 - 0.07, DECK + 1.45, eastZ, 0, -Math.PI / 2)); buoy(at(HX1 - 0.07, DECK + 1.45, eastZ - 13, 0, -Math.PI / 2));
  // the ladder, in from the deep side
  const lz = [LADDER.z0, LADDER.z1].map((z) => (turned ? -LEN - z : z)); for (const z of lz) add("steelW", rod([[XR + 0.56, DECK, z], [XR + 0.56, DECK + 0.62, z], [XR + 0.44, DECK + 0.84, z], [XR + 0.16, DECK + 0.84, z], [XR - 0.06, DECK + 0.62, z], [LADDER.x, DECK + 0.30, z], [LADDER.x, -0.6, z], [LADDER.x, -1.35, z]], 0.019, 46, 10), C.steel);
  for (const y of [-0.22, -0.52, -0.82, -1.12]) add("steelW", box(0.10, 0.028, 0.46, 0.006), C.steel, at(LADDER.x + 0.02, y, mid(lz[0], lz[1])));
  // flags across, for whoever swims on their back
  for (const d of [20, 5]) {
    const z = Z(d), y0 = 2.35; for (const x of [XL - 0.75, XR + 0.75]) { if (Math.abs(z - cz) < 0.7 && x > 0) continue; add("steel", cyl(0.024, y0 - DECK + 0.06, 12), C.steel, at(x, DECK, z)); add("steel", cyl(0.09, 0.02, 16), C.steel, at(x, DECK, z)); }
    const sag = (x) => y0 - 0.22 * (1 - Math.pow((x - mid(XL, XR)) / 5.55, 2)); add("paint", rod(Array.from({ length: 13 }, (_, i) => { const x = mix(XL - 0.75, XR + 0.75, i / 12); return [x, sag(x), z]; }), 0.004, 40, 4), C.white);
    for (let i = 0; i < 27; i++) { const x = XL - 0.45 + i * 0.41, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.12, 0, 0, 0.12, 0, 0, 0, -0.27, 0.015], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 2, 1]); add("flag", g, [C.coral, C.sun, 0x4aa3a8, C.blue, 0xf6f4ec][i % 5], at(x, sag(x) - 0.002, z, (r() - 0.5) * 0.16)); }
  }
  // blocks to dive from, at the lanes
  for (const x of [(XL + ROPES[0]) / 2, (ROPES[0] + ROPES[1]) / 2]) { const M = at(x, DECK, zE + out * 0.62, 0, turned ? 0 : Math.PI); add("paint", box(0.40, 0.46, 0.34, 0.012), C.white, T(M, 0, 0.23, 0.08)); add("paint", box(0.52, 0.045, 0.62, 0.012), C.blue, T(M, 0, 0.51, 0, 0.13)); }
  // along the garden: loungers, towels, plants
  const lounger = (z, towel) => {
    const M = at(HX0 + 1.02, DECK, z, 0, Math.PI / 2); for (const s of [-1, 1]) { add("paint", bar([s * 0.29, 0.30, -0.95], [s * 0.29, 0.30, 0.42], 0.016, 8), C.white, M); add("paint", bar([s * 0.29, 0.30, 0.42], [s * 0.29, 0.72, 0.98], 0.016, 8), C.white, M); for (const q of [-0.80, 0.36]) add("paint", bar([s * 0.29, 0.30, q], [s * 0.29, 0, q + 0.04], 0.015, 8), C.white, M); }
    const T0 = (y, q, l, rx, c, k, w) => add(k, box(w, 0.022, l, 0.006), c, T(M, 0, y, q, rx)); T0(0.315, -0.27, 1.34, 0, 0x8fc4cf, "cloth", 0.55); T0(0.525, 0.70, 0.70, -0.644, 0x8fc4cf, "cloth", 0.55);
    if (towel) { T0(0.334, -0.32, 1.05, 0, towel, "cloth", 0.47); T0(0.335, -0.60, 0.09, 0, C.white, "cloth", 0.475); T0(0.335, -0.76, 0.09, 0, C.white, "cloth", 0.475); }
    R.shade(HX0 + 0.1, HX0 + 1.95, DECK + 0.26, DECK + 0.33, z - 0.3, z + 0.3);
  };
  const plant = (x, z, s = 1) => {
    add("paint", cyl(0.17 * s, 0.38 * s, 20, 0.01, 0.22 * s), C.clay, at(x, DECK, z)); add("paint", cyl(0.20 * s, 0.01, 18), 0x5a4636, at(x, DECK + 0.36 * s, z)); R.shade(x - 0.17, x + 0.17, DECK, DECK + 0.38 * s, z - 0.17, z + 0.17);
    for (let i = 0; i < 13; i++) { const a = i * 2.4, tilt = 0.25 + (i % 5) * 0.17, L = (0.75 + r() * 0.45) * s, nS = 6, P = [], N = [], I = []; for (let k = 0; k <= nS; k++) { const t = k / nS, w = 0.062 * s * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)), th = tilt + t * t * 0.95, y = L * t * Math.cos(th * 0.8), h = L * t * Math.sin(th * 0.9); for (const q of [-1, 1]) { P.push(q * w, y, h); N.push(q * 0.25, Math.sin(th), Math.cos(th) * 0.4 + 0.3); } if (k < nS) { const b = k * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.normalizeNormals(); add("leaf", g, i % 3 ? C.leaf : C.leaf2, at(x, DECK + 0.34 * s, z, 0, a), { vary: 0.10 }); }
  };
  const LZ = turned ? [2.2, -4.0, -6.4, -12, -14.4] : [3.6, -1.4, -3.8, -10.5, -12.9, -19.5]; LZ.forEach((z, i) => lounger(z, [0xe9785a, 0, 0xf3c445, 0x5f9fc8, 0, 0xe9785a][i]));
  for (const z of turned ? [4.6, -1.0, -9.2, -17.2] : [5.8, 1.1, -7.2, -15.8, -22.5]) plant(HX0 + 0.62, z, 1.25);
  plant(HX1 - 0.5, Z1 - 0.6, 1.5); plant(HX1 - 0.5, Z0 + 0.6, 1.5);
  // the changing-room side: a bench with somebody's things, boards and floats
  const bz = turned ? -11.9 : -9.0, bench = (z) => { for (const q of [-0.13, 0, 0.13]) add("wood", box(0.105, 0.035, 1.7, 0.008), C.oak, at(HX1 - 0.34 + q, DECK + 0.44, z), { wood: true, vary: 0.06 }); for (const s of [-0.65, 0.65]) { add("steel", rod([[-0.16, 0, 0], [-0.16, 0.42, 0], [0.16, 0.42, 0], [0.16, 0, 0]], 0.014, 20, 7), C.steel, at(HX1 - 0.34, DECK, z + s)); } R.shade(HX1 - 0.53, HX1 - 0.15, DECK + 0.41, DECK + 0.46, z - 0.85, z + 0.85); };
  bench(bz); bench(bz + (turned ? 8.4 : 5.9));
  add("cloth", box(0.30, 0.10, 0.36, 0.03), C.coral, at(HX1 - 0.34, DECK + 0.51, bz + 0.45)); add("cloth", box(0.28, 0.07, 0.34, 0.03), C.white, at(HX1 - 0.34, DECK + 0.595, bz + 0.45)); add("cloth", box(0.24, 0.30, 0.44, 0.07), 0x3f6f9a, at(HX1 - 0.34, DECK + 0.61, bz - 0.35, 0, 0.1)); add("cloth", rod([[0, 0, -0.12], [0, 0.16, -0.07], [0, 0.16, 0.07], [0, 0, 0.12]], 0.012, 14, 6), 0x2d5273, at(HX1 - 0.34, DECK + 0.74, bz - 0.35, 0, 0.1));
  const kz = turned ? -3.6 : -6.4; for (const s of [-1, 1]) add("steel", rod([[0.18, 0, 0], [0.18, 0.95, 0], [-0.18, 0.95, 0], [-0.18, 0, 0]], 0.013, 20, 7), C.steel, at(HX1 - 0.30, DECK, kz + s * 0.62)); for (const y of [0.16, 0.56]) for (const q of [-0.16, 0.16]) add("steel", bar([HX1 - 0.30 + q, DECK + y, kz - 0.62], [HX1 - 0.30 + q, DECK + y, kz + 0.62], 0.010, 6), C.steel);
  for (let i = 0; i < 15; i++) add("paint", box(0.27, 0.33, 0.034, 0.014), [C.coral, C.sun, 0x4aa3a8, C.blue, 0x86b36a][(i * 3) % 5], at(HX1 - 0.31, DECK + (i < 8 ? 0.34 : 0.74), kz - 0.48 + (i % 8) * 0.125, 0.10 + r() * 0.05));
  // on the walls: the time, how deep, please walk, and the sea
  const ce = at(HX1 - 0.03, 3.45, turned ? -9 : -7.4, 0, -Math.PI / 2), disc = (M, R0, key) => { const g = new THREE.CircleGeometry(R0, 40), U = g.attributes.uv, [a, b, c, d] = ART[key]; for (let i = 0; i < U.count; i++) U.setXY(i, (a + U.getX(i) * c) / 16, 1 - (b + (1 - U.getY(i)) * d) / 16); add("print", g, 0xffffff, T(M, 0, 0, 0.012)); add("paint", new THREE.TorusGeometry(R0, 0.022, 8, 40), C.navy, M); };
  disc(ce, 0.44, "clock"); add("print", box(0.03, 0.22, 0.008), 0x22303a, T(ce, 0.09, 0.05, 0.02, 0, 0, -1.05)); add("print", box(0.022, 0.34, 0.008), 0x22303a, T(ce, -0.12, 0.10, 0.026, 0, 0, 0.9));
  for (const d of [12, 18, 22]) print("swim", 0.40, 0.40, at(HX1 - 0.006, DECK + 1.72, Z(d) - 0.2, 0, -Math.PI / 2)); print("walk", 0.40, 0.40, at(HX1 - 0.006, DECK + 1.72, Z(3.2), 0, -Math.PI / 2));
  { const far = at(mid(HX0, HX1), 3.95, Z0 + 0.02); print("sea", 11.2, 3.5, far); for (const [w, h, x, y] of [[11.36, 0.08, 0, 1.79], [11.36, 0.08, 0, -1.79], [0.08, 3.5, -5.64, 0], [0.08, 3.5, 5.64, 0]]) add("wood", long(w, h, 0.05), C.oak, T(far, x, y, 0), { wood: true, fine: true }); }
  const marks = [[0.32, "d12"], [18, "d38"], [24, "d38"], [7, "d12"], [2, "d03"]]; for (const [d, k] of marks.slice(1)) for (const s of [-1, 1]) print(k, 0.44, 0.22, at((s < 0 ? XL : XR) + s * 0.62, DECK + 0.004, Z(d), -Math.PI / 2, 0, -s * Math.PI / 2)); if (turned) print("d38", 0.50, 0.25, at(PIER.x + 1.9, DECK + 0.004, zE + 0.62, -Math.PI / 2));

  // ---- the water's own numbers ----
  const air = airMaps(), RINGS = low ? 5 : 8, own = [air.noise, air.wave], cau = makeCaustic(); own.push(cau);
  const U = {
    uLT: { value: 0 }, uUnder: { value: 0 }, uWL: { value: 0 }, uAbs: { value: new THREE.Vector3(...SET.abs) }, uDeep: { value: new THREE.Vector3(...SET.deep).multiplyScalar(day) },
    uNoise: { value: air.noise }, uWave: { value: air.wave }, uCau: { value: cau }, uSunny: { value: sunny ? 1 : 0.2 },
    uSwell: { value: new THREE.Vector4(0, -999, 0, 0) }, uSwellD: { value: new THREE.Vector2(0.18, 0.984) },
    uRing: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uYou: { value: new THREE.Vector4(0, 0, 0, 0) }, uYouT: { value: new THREE.Vector2(0, 0) },
    uLampP: { value: [new THREE.Vector4(0, -99, 0, 0), new THREE.Vector4(0, -99, 0, 0)] }, uLampC: { value: new THREE.Vector3(1, 0.6, 0.3) },
  };
  scene.background = new THREE.Color(SET.back); scene.fog = null;
  const wet = wetter(U), RIPPLE = rippleWords(RINGS);
  const CAUSTIC = `{ float cd = uWL - vLk.y; if (cd > 0.) {
    vec2 cp = vLk.xz * (.40 - .035 * min(cd, 4.)); float c1 = texture2D(uCau, cp + uLT * vec2(.021, .014)).r, c2 = texture2D(uCau, vec2(cp.y, -cp.x) * 1.17 + uLT * vec2(-.017, .019) + .37).r;
    float cu = min(c1, c2) * 5.4, on = smoothstep(.02, .30, cd) * (.30 + .55 * uSunny); diffuseColor.rgb *= 1. + on * (min(cu, 3.2) - .92);
  } }`;

  // ---- light it all, once ----
  const V = (k) => new THREE.Vector2(k, k), one = (p, q) => R.mat(p, q), deckT = makeDeck(), basinT = makeBasin(), wood = makeWood(), paint = makePaint(), cl = makeCloth(), grate = makeGrate(); const roofT = wood.map.clone(), roofN = low ? null : wood.normal.clone();
  const X = R.finish({
    deck: { material: one({ map: deckT.map, normalMap: low ? null : deckT.normal, normalScale: V(0.8), roughness: 1 }, { gloss: 0.42, detail: 0.05 }) },
    grate: { material: one({ map: grate.map, normalMap: low ? null : grate.normal, roughness: 1 }, { gloss: 0.2 }) },
    lip: { material: wet(one({ roughness: 0.28 }, { gloss: 0.5 }), { key: "lip" }) },
    basin: { material: wet(one({ map: basinT.map, roughness: 1 }, { gloss: 0.12 }), { key: "basin" + RINGS, wobble: true, fhead: `uniform sampler2D uCau; uniform float uSunny; ${RIPPLE}`, color: CAUSTIC, uniforms: { uCau: U.uCau, uSunny: U.uSunny } }) },
    wallT: { material: one({ map: basinT.map.clone(), normalMap: low ? null : basinT.normal, normalScale: V(0.5), roughness: 1 }, { gloss: 0.35 }) },
    wall: { material: one({ map: paint.map, normalMap: low ? null : paint.normal, roughness: 1 }, { gloss: 0.08, detail: 0.04 }) },
    roof: { material: one({ map: roofT, normalMap: roofN, roughness: 1 }, { gloss: 0.10 }) },
    wood: { material: one({ map: wood.map, normalMap: low ? null : wood.normal, roughness: 1 }, { gloss: 0.25 }) },
    paint: { material: one({ roughness: 0.42, side: THREE.DoubleSide }, { gloss: 0.32, detail: 0.04 }), cast: false },
    steel: { material: one({ roughness: 0.24, metalness: 0.92 }, { gloss: 1.0 }) },
    steelW: { material: wet(one({ roughness: 0.24, metalness: 0.92 }, { gloss: 1.0 }), { key: "steel" }) },
    cloth: { material: one({ normalMap: low ? null : cl.normal, normalScale: V(0.5), roughness: 0.95 }, { gloss: 0.08, detail: 0.10 }) },
    leaf: { material: one({ roughness: 0.5, side: THREE.DoubleSide }, { gloss: 0.26, detail: 0.14 }) },
    flag: { material: one({ roughness: 0.8, side: THREE.DoubleSide }, { gloss: 0.1 }) },
    print: { material: one({ map: makeArt(), roughness: 0.5 }, { gloss: 0.12 }) },
  });
  if (cl.map && !low) cl.map.dispose();
  G.traverse((m) => { if (m.isMesh) m.userData.noPick = m.userData.noCollide = true; });
  scene.add(G);
  const dry = G.children.filter((m) => m !== X.basin && m !== X.steelW && m !== X.lip);    // nothing of the hall is seen from under water, but through the surface

  // ---- lane ropes: floats on a line, blue and white, coral near the wall ----
  {
    const [q0, q1] = zs(...ROPE_D), step = low ? 0.13 : 0.10, k = Math.floor((q1 - q0) / step), g = new THREE.CylinderGeometry(0.052, 0.052, step * 0.86, low ? 8 : 12, 1); g.rotateX(Math.PI / 2);
    const m = wet(new THREE.MeshStandardMaterial({ roughness: 0.38, envMapIntensity: 0.6 }), { key: "rope", vhead: SWELL_WORDS, uniforms: { uSwell: U.uSwell, uSwellD: U.uSwellD }, sway: "{ vec2 rs; transformed.y += swellAt(instanceMatrix[3].xz, rs) + uWL * 0.; }" });
    const im = new THREE.InstancedMesh(g, m, k * ROPES.length), M = new THREE.Matrix4(), c = new THREE.Color(); let i = 0;
    for (const x of ROPES) for (let j = 0; j < k; j++) { const z = q0 + (j + 0.5) * step, d = dOf(rung)(z); M.makeTranslation(x + 0.02 * Math.sin(j * 0.09), 0.014, z); im.setMatrixAt(i, M); im.setColorAt(i++, c.set(d > LEN - 5 ? (j % 6 < 5 ? C.coral : C.white) : j % 12 < 6 ? 0x2f78b4 : C.white)); }
    im.frustumCulled = false; im.userData.noPick = im.userData.noCollide = true; G.add(im);
  }

  // ---- the surface ----
  let surf;
  {
    const top = Z(-0.9), a = Math.min(top, zE), b = Math.max(top, zE), nx = low ? 16 : 26, nz2 = low ? 40 : 68, g = new THREE.PlaneGeometry(XR - XL, b - a, nx, nz2); g.rotateX(-Math.PI / 2); g.translate(mid(XL, XR), 0, mid(a, b));
    const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: `uniform float uLT, uWL; varying vec3 vW; ${SWELL_WORDS}
void main() { vec4 w = modelMatrix * vec4(position, 1.); vec2 s; w.y += swellAt(w.xz, s); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vW; uniform sampler2D uNoise, uCau;
${FOG_WORDS} ${RIPPLE} ${SWELL_WORDS} ${HALL_WORDS(Z0, Z1)}
void main() {
  vec3 V = vW - cameraPosition; float L = length(V); V /= L; vec2 p = vW.xz, s; swellAt(p, s);
  float busy = texture2D(uNoise, p * .055 + uLT * vec2(.007, .011)).r;
  s += ripple(p, .7 + 1.1 * smoothstep(.34, .68, busy)) * (1.25 / (1. + L * .045));
  vec3 col; float a;
  if (uUnder < .5) {
    vec3 N = normalize(vec3(-s.x, 1., -s.y)); float c = clamp(dot(-V, N), 0., 1.), F = .024 + .976 * pow(1. - c, 5.); vec3 R = reflect(V, N); R.y = abs(R.y) + .001;
    float d = ${turned ? `p.y + ${LEN.toFixed(1)}` : "-p.y"}, dep = vW.y - (d > 0. ? -(.16 * d + .012 * d * d) : -.09 * d); if (dep <= 0.) discard;
    F *= smoothstep(0., .015, dep); col = hall(vW, R); a = F;
  } else {
    // From below: a round window with the hall in it, and past its edge the
    // surface is a mirror of the blue.
    vec3 N = normalize(vec3(s.x * 1.5, -1., s.y * 1.5)); float ci = clamp(dot(-V, N), 0., 1.), k = 1. - 1.7689 * (1. - ci * ci); vec3 mir = vec3(.05, .30, .46) + .10 * texture2D(uCau, p * .3 + V.xz + uLT * .02).r; col = mir;
    if (k > 0.) { vec3 T = 1.33 * V + (1.33 * ci - sqrt(k)) * N; float F = pow(1. - sqrt(k), 5.); col = mix(hall(vW, normalize(T)) * 1.1, col, .04 + .96 * F); }
    vec3 T3 = exp(-uAbs * L); col = col * T3 + murk(V) * (1. - T3); a = 1.;
  }
  // (Mixed in last: on low the picture is developed right here, and light
  // that is already paint can't be added to paint.)
  gl_FragColor = vec4(col, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}` });
    surf = new THREE.Mesh(g, mat); surf.frustumCulled = false; surf.renderOrder = 2; surf.userData.noPick = surf.userData.noCollide = surf.userData.ssaoSkip = true; G.add(surf);
  }
  const life = waterLife(U, surf, rung < 3 ? 0.004 : 0), { heightAt } = life;

  // ---- the sun, lying across the floor by the windows ----
  if (sunny) {
    const w = 2.7, g = new THREE.PlaneGeometry(w, Z1 - Z0); g.rotateX(-Math.PI / 2); const P = g.attributes.position, Q = g.attributes.uv; for (let i = 0; i < P.count; i++) { const u = (P.getX(i) + w / 2) / w, v = (P.getZ(i) + (Z1 - Z0) / 2) / bay; Q.setXY(i, v + u * 0.35, u); }
    const mp = paneMask({ cols: 1, rows: 1, w: 0.94, h: 0.92, soft: 0.05, bar: 0.03 }); mp.wrapS = THREE.RepeatWrapping;
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: mp, color: low ? new THREE.Color(0.034, 0.026, 0.013) : new THREE.Color(0.42, 0.34, 0.20), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); m.position.set(HX0 + 0.12 + w / 2, DECK + 0.006, mid(Z0, Z1)); m.userData.noPick = m.userData.noCollide = true; m.renderOrder = 1; G.add(m); dry.push(m);
  }

  // ---- the lights that fall on people ----
  const hemi = new THREE.HemisphereLight(0xf4f9fc, 0xcfdcd8, SET.hemi * day), key = new THREE.DirectionalLight(0xfff6e6, SET.key * day); key.position.set(SPAWN[rung][0] - 7, 7.5, SPAWN[rung][1] - 0.5); key.target.position.set(SPAWN[rung][0], DECK, SPAWN[rung][1] - 2.5);
  hemi.userData.noContextGrade = key.userData.noContextGrade = true;
  if (rung < 3) { key.castShadow = true; key.shadow.mapSize.setScalar(low ? 512 : 1024); Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 22 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; }
  scene.add(hemi, key, key.target);

  // ---- people ----
  const people = new THREE.Group(); G.add(people); dry.push(people);
  let guard = null, mate = null; try { guard = buildGuard(people, cx - 0.02, seat, cz); } catch (e) { console.warn("pool: lifeguard", e); }
  if (rung < 3) mate = buildSwimmer(G, wet, r, Z, turned ? 6.5 : 11, turned ? 21 : 23.6);

  // ---- what holds you in ----
  const wallM = new THREE.MeshBasicMaterial(), wallBox = (x0, x1, y0, y1, z0, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), wallM); m.position.set(mid(x0, x1), mid(y0, y1), mid(z0, z1)); m.visible = false; m.userData.noPick = true; scene.add(m); return m; };
  const boxes = [wallBox(HX0 - 0.3, HX0, 0, TOP, Z0, Z1), wallBox(HX1, HX1 + 0.3, 0, TOP, Z0, Z1), wallBox(HX0, HX1, 0, TOP, Z1, Z1 + 0.3), wallBox(HX0, HX1, 0, TOP, Z0 - 0.3, Z0), wallBox(cx - 0.5, cx + 0.55, 0, 2.2, cz - 0.42, cz + 0.42)];

  let clock = 0; const you = { x: 0, y: 1.6, z: 0 };
  return {
    group: G, U, H: { exp: 1 }, M: {}, boat: null, surf, key, hemi, wet, heightAt, sunny, HOOK,
    ring: life.ring, swell: life.swell, get swelling() { return life.swelling; }, swellGap: life.swellGap, idle: life.idle, lap: life.lap, you: life.you,
    strand: null, lamp() {}, soak(root) { soak(root, wet); },
    update(d, cam, wl = 0) {
      clock += d; life.step(d);
      const under = cam.y < heightAt(cam.x, cam.z); U.uUnder.value = under ? 1 : 0; U.uWL.value = rung < 3 ? surf.position.y : wl;
      for (const m of dry) m.visible = !under; surf.material.depthWrite = under;
      you.x = cam.x; you.y = cam.y; you.z = cam.z; if (guard && !under) guard.update(clock, d, you); if (mate) mate.update(clock, d, heightAt(mate.group.position.x, mate.group.position.z), life.ring);
      return under;
    },
    dispose() { own.forEach((t) => t.dispose()); key.shadow?.map?.dispose?.(); boxes.forEach((b) => b.geometry.dispose()); wallM.dispose(); R.dispose(); },
  };
}
const uv16 = (g) => { const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / 1.6, (Math.abs(N.getY(i)) > 0.5 ? P.getZ(i) : P.getY(i)) / 1.6); return g; };

// What realms/water.js otherwise says about the lake.
const SET = {
  exposure: 1.0, abs: [0.42, 0.092, 0.036], deep: [0.020, 0.42, 0.72], back: 0xdfeef0, hemi: 2.5, key: 1.5,
  tone: 1, travelerEnv: 0.6, corners: 0.08, bloom: { strength: 0.08, threshold: 0.98 }, lanternMax: 0.45,
  idle: [0.002, 0.004, 0.004, 0.009, 0.011], swell: 0.62, vest: 0xf08a3c,
};

// Everything painted here, a sheet at a time, for whoever wants it done before
// the first visit rather than all at once inside it (main.js).
const warm = () => [
  kitNoise, airMaps, makeDeck, makeBasin, makeWood, makePaint, makeCloth, makeGrate, makeCaustic, makeArt,
  () => warmHead({ bodyType: "woman", hairStyle: "pony" }),   // (the lifeguard's)
];

export { SET, SPAWN, PIER, LADDER, ROPES, build, floorAt, ringAt, warm };
