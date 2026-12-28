// A walk in the valley: the people of the story by day, and things to do with
// them. No fear, no trial, no clock. What is asked, what is said and what is
// remembered lives in src/app/valley.js (window.Valley); this file is where it
// happens.
//
// Each errand is a small object: `spots` (places you can do something at),
// `update`, and `aim` (what the arrow points to). The one nearest spot in
// front of you is what the button at the bottom of the screen does.

import * as THREE from "three";
import { LAYOUT, FLOOR, doorOf, build, warm as warmLand } from "../valley-land.js";
import { Leaves, bakeLeaves, limb } from "../park.js";
import { baked } from "../yard.js";
import { rng, isLow, mix, clamp01, box, cyl, lathe, ball, rod } from "../room-kit.js";
import { bringFigure } from "../avatar.js";
import { warmHead } from "../human-head.js";

const V = () => window.Valley;
const A = () => window.PhobiaAudio;
const TAU = Math.PI * 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Where they are to be found. `face`: the way they look when nobody is by.
const FOLK = {
  mira: { x: -7.2, z: -12.5, face: 0.3 }, davud: { x: 10.4, z: -15.8, face: -0.25 }, aram: { x: -14.7, z: 9.3, face: 1.9 },
  mahin: { x: -10.9, z: -4.7, face: 1.4 }, leyla: { x: 10.2, z: -2.6, face: -0.9 }, sahar: { x: -6.0, z: -23.5, face: 0.5 },
  nima: { x: 7.7, z: -21.9, face: -0.6 }, shirin: { x: 8.0, z: 12.4, face: -2.0 }, bahman: { x: 15.5, z: 10.6, face: -1.9 },
  nana: { x: -10.7, z: -12.4, face: 0.2 },
};
// Where the pieces of the traveler's own story lie, once somebody has said
// where to look (src/app/valley.js, STEPS).
const FINDS = {
  forge: { x: 10.4, z: -20.3, y: 0.62, kind: "tin" }, quince: { x: -24.7, z: 5.5, y: 0.06, kind: "tin" }, gatebox: { x: 2.7, z: 22.7, y: 1.05, kind: "letters" },
  bells: { x: -8.4, z: -26.6, y: 0.06, kind: "box" }, den: { x: 1.9, z: -28.6, y: 0.10, kind: "box" }, photo: { x: 11.9, z: -5.9, y: 0.95, kind: "paper" },
  milestone: { x: -2.7, z: 22.9, y: 0.10, kind: "paper" }, fountain: { x: 1.35, z: -3.45, y: 0.62, kind: "paper" }, road: { x: 0.2, z: 23.9, y: 0, kind: "nana" },
};
// What Shirin has old photographs of: from where, looking at what.
const VIEWS = [
  [-3.4, 4.6, 0.3, -2.2, 0.2], [-4.2, -8.6, -9.0, -15.4, 0.5], [4.4, -9.8, 9.2, -16.6, 0.2], [-9.4, 0.6, -14.6, -4.0, 0.4], [7.0, 2.2, 14.6, -3.8, 0.3],
  [-1.2, -19.6, -3.6, -24.8, 0.0], [18.6, 13.2, 27.2, 8.0, -0.3], [-13.2, 13.4, -19.6, 9.4, -0.6], [0.6, 14.4, 3.1, 7.6, 0.9], [-21.6, 7.4, -26.4, 4.2, 0.6],
];
const MARBLES = [[-26.8, 6.3], [12.4, -20.9], [-5.6, 2.0], [29.4, 12.6], [-22.9, -12.2], [7.2, -29.9], [-1.6, 24.4], [21.2, 2.8], [-13.4, 19.2], [16.9, -22.6], [-3.6, -26.2], [2.1, 10.4], [-17.2, -7.2], [18.4, -6.6], [-24.2, 13.4], [9.6, 14.2], [26.0, -10.8], [-28.8, -7.0], [5.8, -8.4], [-12.4, -20.2], [13.0, 21.8], [-19.0, 16.4], [22.6, -17.8], [-0.4, -31.2]];

function setupValley(scene, camera, level, levelIdx, ctx) {
  const api = V(), S = api.state(), low = isLow(), R = rng(api.daySeed()), calm = !!(window.PhobiaFX && window.PhobiaFX.reducedMotion && window.PhobiaFX.reducedMotion());
  const land = build(scene, { renderer: scene.userData.renderer, visit: ctx.visit, calm, dress: api.dress() });
  camera.fov = 54; camera.updateProjectionMatrix();
  const disposers = [], mine = new THREE.Group(); mine.name = "valley-life"; mine.userData.noCollide = true; scene.add(mine);
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
  const put = (g, m, x = 0, y = 0, z = 0, parent = mine) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; o.userData.noCollide = o.userData.noPick = true; parent.add(o); return o; };
  const sfx = (f) => { try { const a = A(); if (a) f(a); } catch {} };

  // ---------- The people ----------
  const people = {}, seen = new THREE.Vector3();
  for (const id of api.whoIsHere()) {
    const at = FOLK[id], p = people[id] = { id, ...at, r: 0.34, yaw: 0, turn: 0, fig: null, rig: null };
    bringFigure(api.look(id), "idle", (fig) => {
      if (!mine.parent) return;
      p.fig = fig; p.rig = fig.userData.rig; fig.position.set(at.x, FLOOR, at.z); fig.rotation.y = at.face;
      for (const o of fig.children) if (o !== p.rig.group) o.visible = false;
      fig.traverse((o) => { o.userData.noCollide = o.userData.noPick = true; if (o.isMesh) { o.frustumCulled = false; if (low && !o.isSkinnedMesh) o.castShadow = false; } });
      mine.add(fig); fig.userData.animate(1);
    });
  }
  function livePeople(t, dt, you) {
    for (const id in people) {
      const p = people[id]; if (!p.fig) continue;
      const dx = you.x - p.x, dz = you.z - p.z, d = Math.hypot(dx, dz);
      seen.set(p.x, FLOOR + 1, p.z).project(camera);
      p.fig.visible = d < 60 && (d < 3 || (seen.z < 1 && Math.abs(seen.x) < 1.35));
      if (!p.fig.visible || (d > 16 && ((t * 60 | 0) + id.length) % 3)) continue;
      p.fig.userData.animate(t);
      // They look up when you come by, and turn round to talk.
      const near = d < 5.5, want = wrap(Math.atan2(dx, dz) - p.face), e = 1 - Math.exp(-dt * 3);
      p.turn += ((d < 2.7 || talking === id ? want : 0) - p.turn) * e * 0.8;
      const head = near ? Math.max(-1.1, Math.min(1.1, wrap(want - p.turn))) : 0; p.yaw += (head - p.yaw) * e;
      p.fig.rotation.y = p.face + p.turn;
      const down = near ? Math.max(-0.3, Math.min(0.4, Math.atan2((p.rig.dims ? p.rig.dims.H * 1.6 : 1.6) - 1.62, d))) : 0;
      p.rig.neck.rotation.set(down * 0.4, p.yaw * 0.42, 0); p.rig.head.rotation.set(down * 0.5, p.yaw * 0.5, 0);
      if (p.rig.face) { p.rig.face.setGaze(0, 0); if (p.rig.face.setTalk) p.rig.face.setTalk(talking === id && speakT > 0 ? 0.35 + 0.35 * Math.sin(t * 13) * Math.sin(t * 5.1) : 0); }
    }
    if (speakT > 0) speakT -= dt;
  }
  let talking = null, speakT = 0;

  // ---------- Light, lamps ----------
  const glassOn = new THREE.MeshStandardMaterial({ color: 0xffd58a, emissive: 0xffb648, emissiveIntensity: 1.6, roughness: 0.3 }), glassOff = std(0x9fb0b0, { roughness: 0.2, transparent: true, opacity: 0.55 }), tin = std(0x33413a, { roughness: 0.45, metalness: 0.3 });
  const lampHead = (x, y, z, on, s = 1) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); mine.add(g);
    const glass = put(lathe([[0.075, 0.02], [0.095, 0.10], [0.095, 0.20], [0.07, 0.26]], 12), on ? glassOn : glassOff, 0, 0, 0, g);
    put(lathe([[0, 0], [0.10, 0], [0.10, 0.02], [0.08, 0.03]], 12), tin, 0, 0, 0, g); put(lathe([[0.10, 0.25], [0.085, 0.29], [0.03, 0.34], [0.02, 0.37], [0, 0.375]], 12), tin, 0, 0, 0, g);
    return { g, glass, set(v) { glass.material = v ? glassOn : glassOff; } };
  };
  const lamps = LAYOUT.lamps.map(([x, z]) => ({ x, z, lit: true, ...lampHead(x, FLOOR + 1.70, z, true) }));
  // Mira's nine, on their hooks under the porch, as many lit as you have lit;
  // and a tenth place at the end.
  {
    const H = LAYOUT.hooks, L = api.lanterns(), n = L.length + 1;
    L.concat([{ lit: api.tenthLit(), tenth: true }]).forEach((l, i) => { if (l.tenth && !api.tenthHung()) return; const h = lampHead(H.x + (i - (n - 1) / 2) * H.gap, FLOOR + 1.62, H.z + 0.32, l.lit, 0.86); put(rod([[0, 0.375, 0], [0, 0.50, 0], [0, 0.72, 0]], 0.006, 6, 5), tin, 0, 0, 0, h.g); });
  }
  // The lantern you came with stands by the road where you set it down.
  // ---------- The beds ----------
  const leafMap = baked("park-leaves", bakeLeaves); disposers.push(() => leafMap.dispose());
  const beds = LAYOUT.beds.map(([x, z], i) => {
    const L = new Leaves(low), C = [0xe9f4c8, 0xffffff, 0xd6eec0, 0xfaf3c0, 0xe2f0d2], F = [0xd8705a, 0xf6d96b, 0xe99aa8, 0xffffff, 0xb9a2e0][i];
    for (let k = 0; k < 8; k++) L.crown(x - 0.76 + (k % 4) * 0.5, FLOOR + 0.24, z + (k < 4 ? -0.26 : 0.28), 0.24, 0.26, { seed: 40 + i * 9 + k, n: 34, size: 0.24, boughs: 4, hue: C[i], flower: F, flowers: 0.34 });
    const mat = new THREE.MeshLambertMaterial({ map: leafMap, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide }), m = L.mesh(mat); m.userData.noCollide = m.userData.noPick = m.userData.ssaoSkip = true; m.castShadow = !low; mine.add(m);
    const b = { x, z, m, mat, wet: 1, want: 1 }; b.show = () => { const s = mix(0.42, 1, b.wet); m.scale.y = s; m.position.y = FLOOR * (1 - s); mat.color.setRGB(mix(1.25, 1, b.wet), mix(0.92, 1, b.wet), mix(0.55, 1, b.wet)); }; b.show();
    return b;
  });
  // ---------- Bells, tins, ball ----------
  const TUNE = [523.25, 587.33, 659.25, 783.99, 880.0], bronze = std(0xb78a45, { roughness: 0.32, metalness: 0.55 });
  const bells = TUNE.map((f, i) => {
    const B = LAYOUT.bells, g = new THREE.Group(), s = 1.18 - i * 0.12; g.position.set(B.x + (i - 2) * B.gap, FLOOR + 1.79, B.z); mine.add(g);
    put(lathe([[0.02, 0], [0.05, -0.02], [0.075, -0.07], [0.085, -0.16], [0.125, -0.24], [0.120, -0.25], [0.08, -0.17], [0, -0.05]], 18), bronze, 0, -0.06, 0, g).scale.setScalar(s); put(cyl(0.006, 0.08, 6), tin, 0, -0.07, 0, g); put(ball(0.022, 10), tin, 0, -0.06 - 0.23 * s, 0, g);
    return { g, f, sw: 0 };
  });
  const ring = (i, k = 1) => { bells[i].sw = 1; sfx((a) => a.chime && a.chime(TUNE[i], { x: bells[i].g.position.x, y: 0.7, z: bells[i].g.position.z }, k)); };
  const canG = cyl(0.055, 0.15, 16, 0.004), canM = [std(0xc84a3c, { metalness: 0.2, roughness: 0.4 }), std(0x3f7f9a, { metalness: 0.2, roughness: 0.4 }), std(0xe0b13a, { metalness: 0.2, roughness: 0.4 })];
  const cans = Array.from({ length: 6 }, (_, i) => ({ m: put(canG, canM[i % 3]), v: new THREE.Vector3(), w: 0, down: false, home: [0, 0, 0] }));
  const stack = () => { const W = LAYOUT.wall; let k = 0; for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++, k++) { const c = cans[k]; c.home = [W.x + (i - (2 - row) / 2) * 0.17, FLOOR + 0.86 + row * 0.152, W.z + 0.05]; c.m.position.set(...c.home); c.m.rotation.set(0, i, 0); c.v.set(0, 0, 0); c.w = 0; c.down = false; } };
  stack();
  const footM = std(0xf4f0e6, { roughness: 0.6 }), foot = { m: put(ball(0.115, 20), footM), v: new THREE.Vector3(), live: false, t: 0 };
  { const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d"); g.fillStyle = "#f4f0e6"; g.fillRect(0, 0, 256, 128); g.fillStyle = "#b8443a"; for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 18, 128); g.fillStyle = "#2d4a5a"; g.fillRect(0, 56, 256, 14); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; footM.map = tx; footM.color.set(0xffffff); disposers.push(() => tx.dispose()); }
  const tee = () => { foot.m.position.set(LAYOUT.kick.x, FLOOR + 0.115, LAYOUT.kick.z); foot.v.set(0, 0, 0); foot.live = false; };
  tee();
  function kick(power, ctl) {
    // (Aimed nearly right is aimed: half of a small error is forgiven.)
    const left = cans.filter((c) => !c.down), tx = left.reduce((a, c) => a + c.m.position.x, 0) / (left.length || 1), off = left.length ? wrap(Math.atan2(-(tx - foot.m.position.x), -(LAYOUT.wall.z - foot.m.position.z)) - ctl.yaw) : 9;
    const yaw = ctl.yaw + (Math.abs(off) < 0.16 ? off * 0.6 : 0), up = 0.20 + clamp01((ctl.pitch + 0.45) * 0.55) * 0.5, s = 6 + power * 10;
    foot.v.set(-Math.sin(yaw) * Math.cos(up) * s, Math.sin(up) * s, -Math.cos(yaw) * Math.cos(up) * s); foot.live = true; foot.t = 0;
    sfx((a) => a.ballBounce && a.ballBounce(0.5 + power * 0.5, { x: foot.m.position.x, y: FLOOR, z: foot.m.position.z }));
  }
  function balls(dt) {
    let fell = 0;
    if (foot.live) {
      const p = foot.m.position, W = LAYOUT.wall, n = 3;
      for (let k = 0; k < n; k++) {
        const h = dt / n; foot.v.y -= 9.8 * h; p.addScaledVector(foot.v, h);
        if (p.y < FLOOR + 0.115) { p.y = FLOOR + 0.115; if (foot.v.y < -1.2) sfx((a) => a.ballBounce && a.ballBounce(Math.min(1, -foot.v.y / 7), { x: p.x, y: p.y, z: p.z })); foot.v.y *= -0.52; if (Math.abs(foot.v.y) < 0.5) foot.v.y = 0; foot.v.x *= 0.985; foot.v.z *= 0.985; }
        for (const c of cans) if (!c.down && Math.hypot(c.m.position.x - p.x, c.m.position.y + 0.075 - p.y, c.m.position.z - p.z) < 0.168) { hit(c, foot.v, 0.55); foot.v.multiplyScalar(0.86); fell++; }
        // the wall
        if (p.y < FLOOR + 0.92 && Math.abs(p.x - W.x) < W.w / 2 + 0.1 && Math.abs(p.z - W.z) < 0.37) { p.z = W.z + (foot.v.z < 0 ? 0.375 : -0.375); foot.v.z *= -0.42; }
      }
      foot.v.x *= Math.exp(-dt * 0.5); foot.v.z *= Math.exp(-dt * 0.5); foot.m.rotation.x += foot.v.z * dt * 8; foot.m.rotation.z -= foot.v.x * dt * 8;
      foot.t += dt; const b = LAYOUT.bounds; if (p.x < b.minX || p.x > b.maxX || p.z < b.minZ + 0.6 || p.z > b.maxZ) { p.x = Math.max(b.minX, Math.min(b.maxX, p.x)); p.z = Math.max(b.minZ + 0.6, Math.min(b.maxZ, p.z)); foot.v.multiplyScalar(-0.3); }
      if (foot.t > 3.2) tee();                                     // (Nima runs and gets it)
    }
    for (const c of cans) {
      if (!c.down) { // nothing under it any more
        const y = c.m.position.y; if (y > FLOOR + 0.95 && !cans.some((o) => o !== c && !o.down && y - o.m.position.y > 0.1 && y - o.m.position.y < 0.2 && Math.abs(o.m.position.x - c.m.position.x) < 0.12)) { hit(c, c.v.set((R() - 0.5) * 0.6, 0, 0.3), 1); fell++; }
        continue;
      }
      if (c.m.position.y <= FLOOR + 0.056 && c.v.lengthSq() < 0.02) continue;
      c.v.y -= 9.8 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += c.w * dt; c.m.rotation.z += c.w * 0.6 * dt;
      if (c.m.position.y < FLOOR + 0.055) { if (c.v.y < -1) sfx((a) => a.metalRattle && a.metalRattle(0.35, { x: c.m.position.x, y: FLOOR, z: c.m.position.z })); c.m.position.y = FLOOR + 0.055; c.v.y *= -0.3; c.v.x *= 0.6; c.v.z *= 0.6; c.w *= 0.4; if (Math.abs(c.v.y) < 0.4) { c.v.set(0, 0, 0); c.m.rotation.set(Math.PI / 2, 0, c.m.rotation.z); } }
    }
    return fell;
  }
  function hit(c, v, k) { c.down = true; c.v = v.clone().multiplyScalar(k); c.v.y = Math.abs(c.v.y) * 0.5 + 0.8 + R() * 0.8; c.v.x += (R() - 0.5) * 1.4; c.w = 6 + R() * 8; }

  // ---------- Sheep ----------
  // Four of them, each its own mind: they graze, they drift from you when you
  // come close, and they'd rather be together.
  const wool = std(0xefe8da, { roughness: 1 }), skin = std(0x4b4038, { roughness: 0.9 });
  const fleece = (() => { const g = new THREE.IcosahedronGeometry(0.40, low ? 2 : 4), P = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const n = v.clone().normalize(), b = Math.sin(n.x * 17) * Math.sin(n.y * 15 + 1) * Math.sin(n.z * 16 + 2); v.multiplyScalar(1 + b * 0.07); P.setXYZ(i, v.x * 0.80, v.y * 0.82, v.z * 1.30); } g.computeVertexNormals(); return g; })();
  const headG = lathe([[0, 0], [0.055, 0.02], [0.065, 0.10], [0.085, 0.20], [0.075, 0.28], [0, 0.31]], 14), legG = cyl(0.028, 0.36, 8), earG = new THREE.SphereGeometry(0.05, 8, 6);
  const sheep = Array.from({ length: 4 }, (_, i) => {
    const g = new THREE.Group(); mine.add(g); put(fleece, wool, 0, 0.62, 0, g);
    const neck = new THREE.Group(); neck.position.set(0, 0.78, 0.42); g.add(neck); const h = put(headG, skin, 0, 0.06, 0.02, neck); h.rotation.x = 2.05; put(new THREE.IcosahedronGeometry(0.115, 2), wool, 0, 0.10, -0.02, neck);
    for (const s of [-1, 1]) { const e = put(earG, skin, s * 0.10, 0.06, 0.03, neck); e.scale.set(1.3, 0.4, 0.7); e.rotation.z = -s * 0.4; }
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, b]) => { const p = new THREE.Group(); p.position.set(a * 0.15, 0.40, b * 0.30); g.add(p); put(legG, skin, 0, -0.38, 0, p); return p; });
    const o = { g, neck, legs, x: 25 + i * 1.1, z: 7 + (i % 2) * 1.6, yaw: i, v: 0, ph: i, r: 0.42, graze: R() * 5, inPen: true }; g.scale.setScalar(0.94 + (i % 3) * 0.05); return o;
  });
  const P = LAYOUT.pen, F = LAYOUT.field;
  function flock(dt, t, you, working) {
    for (const s of sheep) {
      const dx = s.x - you.x, dz = s.z - you.z, d = Math.hypot(dx, dz) || 1; let vx = 0, vz = 0;
      if (d < 4.4 && working && !s.inPen) { const k = (4.4 - d) / 4.4; vx += dx / d * k * 3.4; vz += dz / d * k * 3.4; }
      if (working && !s.inPen) {
        for (const o of sheep) if (o !== s) { const ex = o.x - s.x, ez = o.z - s.z, e = Math.hypot(ex, ez) || 1; if (e < 0.95) { vx -= ex / e * 0.9; vz -= ez / e * 0.9; } else if (e < 6 && d < 5.5 && !o.inPen) { vx += ex / e * 0.25; vz += ez / e * 0.25; } }
        // a sheep that sees the gate knows it
        const round = s.x > P.x0 - 0.5 && s.z > P.z1, gx = round ? P.x0 - 1.6 : P.x0 + 1.2, gz = round ? P.z1 + 0.9 : (P.gate[0] + P.gate[1]) / 2, g = Math.hypot(gx - s.x, gz - s.z); if ((round || g < 5) && d < 5.5 && (round || s.x < P.x0 + 0.6)) { vx += (gx - s.x) / g * 1.3; vz += (gz - s.z) / g * 1.3; }
      }
      let sp = Math.hypot(vx, vz); s.graze -= dt; if (s.graze < 0) { s.graze = 3 + R() * 6; s.wander = R() < 0.5 ? null : R() * TAU; }
      if (sp < 0.12 && s.wander != null) { vx = Math.sin(s.wander) * 0.22; vz = Math.cos(s.wander) * 0.22; sp = 0.22; }
      const top = 2.5; if (sp > top) { vx *= top / sp; vz *= top / sp; sp = top; }
      s.v += ((sp > 0.12 ? sp : 0) - s.v) * Math.min(1, dt * 4); if (sp > 0.12) s.yaw += wrap(Math.atan2(vx, vz) - s.yaw) * Math.min(1, dt * 4.5);
      let nx = s.x + Math.sin(s.yaw) * s.v * dt, nz = s.z + Math.cos(s.yaw) * s.v * dt;
      if (s.inPen) { nx = Math.max(P.x0 + 0.6, Math.min(P.x1 - 0.6, nx)); nz = Math.max(P.z0 + 1.1, Math.min(P.z1 - 0.5, nz)); }
      else {
        nx = Math.max(F.x0 + 0.7, Math.min(F.x1 - 0.7, nx)); nz = Math.max(F.z0 + 0.7, Math.min(F.z1 - 0.7, nz));
        const inside = nx > P.x0 - 0.45 && nz < P.z1 + 0.45, gate = nz > P.gate[0] + 0.2 && nz < P.gate[1] - 0.2;
        if (inside && !(gate || s.x > P.x0 + 0.3)) { if (s.x <= P.x0 - 0.4) nx = P.x0 - 0.45; else nz = P.z1 + 0.45; }
        if (nx > P.x0 + 0.1 && nz < P.z1 && gate) { s.inPen = true; if (working && working.penned) working.penned(s); }
      }
      s.x = nx; s.z = nz; s.ph += dt * (2 + s.v * 5.5);
      const w = Math.min(1, s.v / 0.8), head = s.v < 0.3 && (Math.sin(t * 0.2 + s.ph * 0.01 + s.r * 9) > -0.3) ? 0.75 : 0;
      s.dip = (s.dip || 0) + (head - (s.dip || 0)) * Math.min(1, dt * 2); s.neck.rotation.x = s.dip + (s.dip > 0.5 ? Math.sin(t * 5 + s.ph) * 0.05 : 0); s.neck.position.y = 0.78 - s.dip * 0.16;
      s.legs.forEach((l, i) => { l.rotation.x = Math.sin(s.ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.42 * w; });
      s.g.position.set(s.x, FLOOR + Math.abs(Math.sin(s.ph)) * 0.018 * w, s.z); s.g.rotation.y = s.yaw;
    }
  }

  // ---------- Moths ----------
  // They go round whatever there is to be found: the traveler's own story is
  // told with their help.
  const wingG = new THREE.BufferGeometry(); wingG.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.022, 0.052, 0, 0.034, 0.058, 0, -0.004, 0, 0, -0.018, 0.034, 0, -0.034, 0, 0, 0.004], 3)); wingG.setIndex([0, 1, 2, 0, 2, 3, 5, 2, 4]); wingG.computeVertexNormals();
  const wingM = new THREE.MeshBasicMaterial({ color: 0xfffdf2, side: THREE.DoubleSide });
  const moths = Array.from({ length: 4 }, (_, i) => { const g = new THREE.Group(), a = new THREE.Mesh(wingG, wingM), b = new THREE.Mesh(wingG, wingM); b.scale.x = -1; g.add(a, b); g.visible = false; g.userData.noCollide = g.userData.noPick = true; g.scale.setScalar(1.5); mine.add(g); return { g, a, b, k: i * 1.7 }; });
  let find = null;
  const paperM = std(0xe9dcbc, { roughness: 1 }), tinM = std(0x9aa3a0, { roughness: 0.35, metalness: 0.6 }), boxM = std(0x6e4c30, { roughness: 0.8 }), ribbon = std(0x7b3b46);
  function showFind(id) {
    if (find) { if (find.g) mine.remove(find.g); find = null; }
    const f = id && FINDS[id]; if (!f) return;
    const g = new THREE.Group(); g.position.set(f.x, FLOOR + f.y, f.z); mine.add(g); find = { id, ...f, g };
    if (f.kind === "tin") { put(box(0.24, 0.10, 0.16, 0.02), tinM, 0, 0.05, 0, g); put(box(0.25, 0.02, 0.17, 0.008), tinM, 0, 0.105, 0, g); }
    if (f.kind === "box") { put(box(0.28, 0.14, 0.20, 0.01), boxM, 0, 0.07, 0, g); put(box(0.30, 0.03, 0.22, 0.008), boxM, 0, 0.15, 0, g); }
    if (f.kind === "paper") { const m = put(box(0.17, 0.006, 0.23, 0.002), paperM, 0, 0.02, 0, g); m.rotation.set(0.25, 0.5, 0.1); }
    if (f.kind === "letters") { for (let i = 0; i < 5; i++) put(box(0.12, 0.012, 0.17, 0.003), paperM, 0, i * 0.013, 0, g).rotation.y = i * 0.07; put(box(0.125, 0.07, 0.02, 0.003), ribbon, 0, 0.026, 0, g); }
    if (f.kind === "nana") {
      bringFigure(api.look("nana"), "idle", (fig) => { if (!find || find.id !== id) return; const rig = fig.userData.rig; for (const o of fig.children) if (o !== rig.group) o.visible = false; fig.traverse((o) => { o.userData.noCollide = o.userData.noPick = true; o.frustumCulled = false; }); fig.rotation.y = Math.PI; g.add(fig); fig.userData.animate(1); find.fig = fig; });
    }
  }
  function flit(t) {
    const on = !!find && find.kind !== "nana";
    for (const m of moths) {
      m.g.visible = on; if (!on) continue;
      const a = t * (0.7 + m.k * 0.06) + m.k * 2.1, r = 0.34 + 0.16 * Math.sin(t * 0.9 + m.k), y = 0.42 + 0.24 * Math.sin(t * 1.3 + m.k * 3);
      m.g.position.set(find.x + Math.cos(a) * r, FLOOR + find.y + y, find.z + Math.sin(a) * r); m.g.rotation.y = -a; const f = 0.25 + 0.95 * Math.abs(Math.sin(t * 19 + m.k * 5)); m.a.rotation.z = f; m.b.rotation.z = -f;
    }
    if (find && find.fig) find.fig.userData.animate(t);
  }

  // ---------- Marbles ----------
  const mG = new THREE.SphereGeometry(0.045, 16, 12), mCol = [0x4fb0d8, 0xe06a5a, 0x7cc06a, 0xe8b440, 0xa884d8];
  const marbles = api.marblesToday(MARBLES.length).map(({ i, got }) => { const [x, z] = MARBLES[i], m = put(mG, new THREE.MeshStandardMaterial({ color: mCol[i % 5], roughness: 0.05, emissive: mCol[i % 5], emissiveIntensity: 0.35 }), x, FLOOR + 0.045, z); m.visible = !got; return { i, x, z, m, got }; });

  // ---------- What you carry ----------
  const held = new THREE.Group(); held.position.set(0.27, -0.27, -0.52); camera.add(held); if (!camera.parent) scene.add(camera);
  const carry = {};
  const hold1 = (id, make) => { const g = new THREE.Group(); make(g); g.visible = false; g.traverse((o) => { o.castShadow = false; o.userData.noCollide = o.userData.noPick = true; }); held.add(g); carry[id] = g; };
  hold1("can", (g) => { const m = std(0x5d8f86, { metalness: 0.3, roughness: 0.4 }); put(cyl(0.075, 0.13, 18), m, 0, -0.06, 0, g); put(rod([[0, -0.03, -0.07], [0, 0.0, -0.14], [0, 0.075, -0.19]], 0.012, 8, 7), m, 0, 0, 0, g); put(lathe([[0.010, 0], [0.030, 0.03], [0, 0.032]], 12), m, 0, 0.075, -0.19, g).rotation.x = -0.9; put(rod([[0, 0.07, -0.05], [0, 0.13, 0], [0, 0.10, 0.07], [0, 0.0, 0.085]], 0.008, 12, 6), m, 0, 0, 0, g); g.rotation.y = 0.35; });
  hold1("letter", (g) => { put(box(0.17, 0.004, 0.115, 0.002), std(0xf1e8d2, { roughness: 1 }), 0, 0, 0, g); put(cyl(0.013, 0.006, 14), std(0xa83a34), 0, 0.001, 0, g); g.rotation.set(0.9, 0.25, 0.05); });
  hold1("kettle", (g) => { const m = std(0xb9793f, { metalness: 0.5, roughness: 0.3 }); put(lathe([[0, 0], [0.075, 0], [0.09, 0.05], [0.07, 0.11], [0.03, 0.125], [0, 0.14]], 20), m, 0, -0.07, 0, g); put(rod([[0, -0.03, -0.08], [0, 0.0, -0.12], [0, 0.045, -0.14]], 0.011, 8, 7), m, 0, 0, 0, g); put(rod([[0, 0.05, -0.06], [0, 0.12, 0], [0, 0.05, 0.06]], 0.007, 12, 6), m, 0, 0, 0, g); });
  hold1("mint", (g) => { const L = new Leaves(false); for (let i = 0; i < 4; i++) L.crown((i - 1.5) * 0.02, 0.02 + (i % 2) * 0.02, 0, 0.05, 0.05, { seed: i + 3, n: 12, size: 0.07, boughs: 2, hue: 0xd6eec0 }); g.add(L.mesh(new THREE.MeshLambertMaterial({ map: leafMap, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide }))); });
  let inHand = null; const take = (id) => { inHand = id; for (const k in carry) carry[k].visible = k === id; };

  // ---------- Errands ----------
  const pickN = (n, of, r) => { const a = Array.from({ length: of }, (_, i) => i); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
  const fountain = LAYOUT.fountain, T = (k, p) => api.text(k, p);
  const pour = (at) => sfx((a) => a.splash && a.splash(0.18, at));
  let E = null;       // the errand under way
  const finish = (id) => { const was = E; E = null; take(null); if (was && was.end) was.end(); api.done(id); };
  const nearest = (list, you) => list.reduce((b, s) => { const d = Math.hypot(s.x - you.x, s.z - you.z); return !b || d < b.d ? { s, d } : b; }, null)?.s || null;

  const ERRANDS = {
    // Aram's beds: fill the can, water what's dry.
    water(r) {
      const dry = pickN(5, beds.length, r).map((i) => beds[i]); dry.forEach((b) => { b.want = 0.05; b.dry = true; }); let full = 0; take("can");
      return {
        of: dry.length, n: () => dry.filter((b) => !b.dry).length, goal: () => (full ? T("water.bed") : T("water.fill")),
        aim: (you) => (full ? nearest(dry.filter((b) => b.dry), you) : fountain),
        spots: () => [
          ...(full < 3 ? [{ ...fountain, r: 2.7, label: T("water.fillBtn"), hold: 1.3, act() { full = 3; pour(fountain); } }] : []),
          ...(full ? dry.filter((b) => b.dry).map((b) => ({ x: b.x, z: b.z, r: 2.1, label: T("water.bedBtn"), hold: 1.5, during: (k) => { b.want = 0.05 + k * 0.95; }, act() { b.dry = false; b.want = 1; full--; sfx((a) => a.ui && a.ui("spark", 0.5)); if (!dry.some((q) => q.dry)) finish("water"); } })) : []),
        ],
        end() { dry.forEach((b) => { b.dry = false; b.want = 1; }); },
      };
    },
    // Mahin's round: four letters, seven doors.
    post(r) {
      const doors = ["mira", "leyla", "red", "yellow", "white", "orange"], left = pickN(4, doors.length, r).map((i) => doors[i]); let n = 0; take("letter");
      return {
        of: 4, n: () => n, goal: () => T("post.to." + left[0]), aim: () => null,
        spots: () => doors.concat("mahin").map((id) => { const d = doorOf(id, 0.75); return { ...d, r: 1.9, label: T("post.btn"), act() { if (id !== left[0]) { api.say(T("post.wrong." + left[0])); return; } left.shift(); n++; sfx((a) => a.ui && a.ui("spark", 0.5)); if (!left.length) finish("post"); } }; }),
      };
    },
    // Davud's lamps: turn the wick up, and let go while the flame is steady.
    lamps(r) {
      const out = pickN(5, lamps.length, r).map((i) => lamps[i]); out.forEach((l) => { l.lit = false; l.set(false); });
      return {
        of: 5, n: () => out.filter((l) => l.lit).length, goal: () => T("lamps.goal"), aim: (you) => nearest(out.filter((l) => !l.lit), you),
        spots: () => out.filter((l) => !l.lit).map((l) => ({ x: l.x, z: l.z, r: 1.9, label: T("lamps.btn"), meter: [0.58, 0.82], rate: 0.62, during: (k) => { l.glass.material = k > 0.2 ? glassOn : glassOff; }, act(k) {
          if (k < 0.58) { l.set(false); api.say(T("lamps.low")); return; } if (k > 0.82) { l.set(false); api.say(T("lamps.high")); return; }
          l.lit = true; l.set(true); sfx((a) => a.ui && a.ui("spark", 0.6)); if (out.every((q) => q.lit)) finish("lamps");
        } })),
        end() { out.forEach((l) => { l.lit = true; l.set(true); }); },
      };
    },
    // Sahar's bells: listen, then play it back.
    bells(r) {
      let round = 0, tune = [], at = 0, mode = "idle", clock = 0, k = 0; const B = LAYOUT.bells, spot = { x: B.x, z: B.z + 1.3 };
      const say = () => { tune = Array.from({ length: 3 + round }, () => Math.floor(r() * 5)); for (let i = 1; i < tune.length; i++) if (tune[i] === tune[i - 1]) tune[i] = (tune[i] + 1) % 5; again(); };
      const again = () => { mode = "listen"; clock = 0.5; k = 0; at = 0; api.bells({ on: true, listen: true }); };
      const me = {
        of: 3, n: () => round, goal: () => T(mode === "listen" ? "bells.listen" : mode === "play" ? "bells.play" : "bells.go"), aim: () => spot,
        spots: () => (mode === "idle" ? [{ ...spot, r: 2.6, label: T("bells.btn"), act: say }] : []),
        update(dt, you) {
          if (mode !== "idle" && Math.hypot(you.x - spot.x, you.z - spot.z) > 5) { mode = "idle"; api.bells(null); return; }
          if (mode !== "listen") return; clock -= dt; if (clock > 0) return;
          if (k < tune.length) { ring(tune[k]); api.bells({ flash: tune[k] }); k++; clock = 0.62; } else { mode = "play"; api.bells({ on: true, listen: false }); }
        },
        key(i) {
          if (mode !== "play") return; ring(i);
          if (i !== tune[at]) { api.say(T("bells.miss")); mode = "listen"; clock = 1.1; k = 0; at = 0; api.bells({ on: true, listen: true }); return; }
          if (++at < tune.length) return; round++; sfx((a) => a.ui && a.ui("spark", 0.5));
          if (round >= 3) { mode = "over"; api.bells(null); finish("bells"); } else { mode = "wait"; setTimeout(() => { if (E === me) say(); }, 900); }
        },
        end() { api.bells(null); },
      };
      return me;
    },
    // Nima's tins: six of them on the wall, and one ball.
    tins() {
      stack(); tee(); let n = 0;
      return {
        of: 6, n: () => n, goal: () => T("tins.goal"), aim: () => LAYOUT.kick,
        spots: () => (foot.live ? [] : [{ x: foot.m.position.x, z: foot.m.position.z, r: 1.9, any: true, label: T("tins.btn"), meter: null, power: true, rate: 0.9, act: (k, ctl) => kick(k, ctl) }]),
        fell() { n = cans.filter((c) => c.down).length; if (n >= 6) setTimeout(() => { if (E && E.id === "tins") finish("tins"); }, 900); },
        end() { setTimeout(() => { if (mine.parent && !(E && E.id === "tins")) stack(); }, 6000); },
      };
    },
    // Leyla's tea: mint, water, and a steady hand.
    tea(r) {
      const sprigs = pickN(3, LAYOUT.mint.length, r).map((i) => { const [x, z] = LAYOUT.mint[i], L = new Leaves(false); for (let k = 0; k < 4; k++) L.crown(x + (k - 1.5) * 0.13, FLOOR + 0.16, z + (k % 2) * 0.12, 0.13, 0.17, { seed: 60 + i * 4 + k, n: 22, size: 0.13, boughs: 3, hue: 0xd6eec0 }); const m = L.mesh(new THREE.MeshLambertMaterial({ map: leafMap, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide })); m.userData.noCollide = m.userData.noPick = true; mine.add(m); return { x, z, m }; });
      let mint = 0, water = false, glass = 0; const TB = LAYOUT.table, cups = [];
      const step = () => (mint < 3 ? "mint" : !water ? "fill" : "pour");
      return {
        of: 7, n: () => mint + (water ? 1 : 0) + glass, goal: () => T("tea." + step()),
        aim: (you) => (mint < 3 ? nearest(sprigs.filter((s) => !s.got), you) : !water ? fountain : TB),
        spots: () => (mint < 3 ? sprigs.filter((s) => !s.got).map((s) => ({ x: s.x, z: s.z, r: 1.8, label: T("tea.mintBtn"), act() { s.got = true; s.m.visible = false; mint++; take(mint < 3 ? "mint" : "kettle"); sfx((a) => a.ui && a.ui("spark", 0.4)); } }))
          : !water ? [{ ...fountain, r: 2.7, label: T("tea.fillBtn"), hold: 1.3, act() { water = true; pour(fountain); } }]
            : [{ x: TB.x, z: TB.z, r: 2.4, label: T("tea.pourBtn"), meter: [0.66, 0.84], rate: 0.5, act(k) {
              if (k < 0.66) { api.say(T("tea.short")); return; } if (k > 0.84) { api.say(T("tea.over")); return; }
              const c = put(lathe([[0.028, 0], [0.022, 0.04], [0.034, 0.085], [0.030, 0.085], [0.018, 0.04], [0, 0.01]], 14), std(0xb5642a, { roughness: 0.1, transparent: true, opacity: 0.85 }), TB.x + (glass - 1) * 0.2, FLOOR + 0.785, TB.z + 0.25 + (glass % 2) * 0.16); cups.push(c); glass++; pour(TB); if (glass >= 3) finish("tea");
            } }]),
        end() { sprigs.forEach((s) => { mine.remove(s.m); s.m.geometry.dispose(); }); setTimeout(() => cups.forEach((c) => mine.remove(c)), 60000); },
      };
    },
    // Bahman's sheep: get behind them and walk.
    sheep(r) {
      sheep.forEach((s, i) => { s.inPen = false; s.x = 15.6 + r() * 8.5; s.z = 13.4 + r() * 8.4; s.yaw = r() * TAU; s.graze = i; });
      return { of: 4, n: () => sheep.filter((s) => s.inPen).length, goal: () => T("sheep.goal"), aim: (you) => nearest(sheep.filter((s) => !s.inPen), you), spots: () => [], penned() { sfx((a) => a.ui && a.ui("spark", 0.5)); if (sheep.every((s) => s.inPen)) finish("sheep"); }, end() { sheep.forEach((s, i) => { if (!s.inPen) { s.inPen = true; s.x = 25 + i; s.z = 8; } }); } };
    },
    // Shirin's photographs: stand where somebody stood.
    photos(r) {
      const want = pickN(3, VIEWS.length, r).map((i) => VIEWS[i]); let n = 0, shown = -1;
      return {
        of: 3, n: () => n, goal: () => T("photos.goal"), aim: () => null,
        update(dt, you, ctl) {
          if (shown !== n) { shown = n; api.photo(shoot(want[n])); }
          const [x, z, tx, tz] = want[n], d = Math.hypot(you.x - x, you.z - z), off = Math.abs(wrap(Math.atan2(-(tx - you.x), -(tz - you.z)) - ctl.yaw)); this.warm = d < 3.2 && off < 0.30 ? 3 : d < 6 ? 2 : d < 13 ? 1 : 0; api.warmth(this.warm);
        },
        spots() { return this.warm === 3 ? [{ x: 0, z: 0, always: true, label: T("photos.btn"), act: () => { api.flash(); sfx((a) => a.ui && a.ui("spark", 0.6)); if (++n >= 3) { api.photo(null); finish("photos"); } } }] : []; },
        end() { api.photo(null); },
      };
    },
  };
  // One frame of the valley from somewhere else, faded the way a print fades.
  function shoot([x, z, tx, tz, ty]) {
    const rd = scene.userData.renderer, W = 300, H = 200; if (!rd) return null;
    const cam = new THREE.PerspectiveCamera(46, W / H, 0.1, 700); cam.position.set(x, 0.62, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld();
    const rt = new THREE.WebGLRenderTarget(W, H, { samples: 0 }), px = new Uint8Array(W * H * 4), was = rd.getRenderTarget(), vis = held.visible, folk = Object.values(people).map((p) => [p.fig, p.fig && p.fig.visible]);
    rt.texture.colorSpace = THREE.SRGBColorSpace; held.visible = false; folk.forEach(([f]) => { if (f) f.visible = false; });
    let url = null;
    try { const auto = rd.shadowMap.autoUpdate; rd.shadowMap.autoUpdate = false; rd.setRenderTarget(rt); rd.clear(); rd.render(scene, cam); rd.readRenderTargetPixels(rt, 0, 0, W, H, px); rd.shadowMap.autoUpdate = auto; } catch (e) { console.warn("[valley] photo:", e); }
    rd.setRenderTarget(was); rt.dispose(); held.visible = vis; folk.forEach(([f, v]) => { if (f) f.visible = v; });
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), im = g.createImageData(W, H);
    let hi = 1; for (let i = 0; i < px.length; i += 160) hi = Math.max(hi, px[i], px[i + 1]);
    for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) { const a = ((H - 1 - y) * W + q) * 4, b = (y * W + q) * 4, l = Math.pow((px[a] * 0.35 + px[a + 1] * 0.5 + px[a + 2] * 0.15) / hi, 0.85); im.data[b] = 40 + l * 208; im.data[b + 1] = 30 + l * 200; im.data[b + 2] = 22 + l * 170; im.data[b + 3] = 255; }
    g.putImageData(im, 0, 0); url = c.toDataURL("image/jpeg", 0.8); return url;
  }

  // ---------- What the button does ----------
  let cur = null, press = null, ctlNow = null;
  const spotsNow = () => {
    const out = [];
    if (E) out.push(...E.spots());
    if (find) out.push({ x: find.x, z: find.z, r: find.kind === "nana" ? 2.6 : 1.9, label: T(find.kind === "nana" ? "find.nana" : "find.btn"), main: true, act() { const id = find.id; showFind(null); api.found(id); } });
    for (const id in people) { const p = people[id]; out.push({ x: p.x, z: p.z, r: 2.4, label: T("talk", { name: api.nameOf(id) }), talk: id, act() { api.talk(id); } }); }
    for (const m of marbles) if (!m.got) out.push({ x: m.x, z: m.z, r: 1.4, label: T("marble.btn"), act() { m.got = true; m.m.visible = false; sfx((a) => a.ui && a.ui("spark", 0.5)); api.marble(m.i); } });
    out.push({ ...LAYOUT.sign, r: 2.0, label: T("sign.btn"), act() { api.sign(); } });
    out.push({ x: LAYOUT.hooks.x, z: LAYOUT.hooks.z + 0.9, r: 1.5, label: T("hooks.btn"), act() { api.hooks(); } });
    for (const [x, z] of land.seats) out.push({ x, z, r: 1.3, low: true, label: T("sit.btn"), act() { sit(x, z); } });
    return out;
  };
  const choose = (you, yaw) => {
    let best = null, bs = 1e9; const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    for (const s of spotsNow()) {
      if (s.always) return s;
      const dx = s.x - you.x, dz = s.z - you.z, d = Math.hypot(dx, dz); if (d > s.r) continue;
      const dot = d > 0.5 ? (dx * fx + dz * fz) / d : 1; if (!s.any && dot < 0.45) continue;
      const score = d - dot * 1.2 + (s.low ? 1.5 : 0) - (s.main ? 1.5 : 0); if (score < bs) { bs = score; best = s; }
    }
    return best;
  };
  const same = (a, b) => a === b || (a && b && a.label === b.label && a.x === b.x && a.z === b.z);
  // Sitting down: the eye comes down, the valley goes on. Any step gets you up.
  let sat = null;
  function sit(x, z) { sat = { x: ctlNow.position.x, z: ctlNow.position.z }; ctlNow.setEyeDrop(0.42); api.sat(); }

  const scn = {
    start(id, seed) { if (E) scn.stop(); cur = press = null; E = ERRANDS[id](rng(seed)); E.id = id; api.goal(view()); },
    stop() { const was = E; E = null; take(null); if (was && was.end) was.end(); api.goal(null); api.photo(null); },
    get busy() { return E && E.id; },
    press(on) {
      const s = press ? press.s : cur; if (!s || !ctlNow) return;
      if (on) { if (press || api.blocked()) return; if (s.hold || s.meter || s.power) press = { s, k: 0 }; else { cur = null; s.act(0, ctlNow); api.button(null); } return; }
      if (!press) return; const p = press; press = null; api.meter(null);
      if (p.s.meter || p.s.power) { cur = null; p.s.act(p.k, ctlNow); } else if (p.s.during) p.s.during(0);
    },
    key(i) { if (E && E.key) E.key(i); },
    find: showFind, talking(id) { talking = id; speakT = id ? 2.4 : 0; }, speak() { speakT = 2.2; },
    where: () => (ctlNow ? { x: ctlNow.position.x, z: ctlNow.position.z, yaw: ctlNow.yaw } : null),
    // (for whoever plays it by script)
    qa: { goto(x, z, tx, tz) { ctlNow.position.x = x; ctlNow.position.z = z; if (tx != null) ctlNow._lookTo(Math.atan2(-(tx - x), -(tz - z)), 0); }, spots: () => spotsNow().map((s) => ({ x: s.x, z: s.z, label: s.label, kind: s.meter ? "meter" : s.hold ? "hold" : s.power ? "power" : "tap", meter: s.meter })), errand: () => E, sheep, foot, cans, VIEWS, get find() { return find; }, get cur() { return cur; }, ctl: () => ctlNow },
  };
  const view = () => (E ? { id: E.id, line: E.goal(), n: E.n(), of: E.of } : null);
  let hudT = 0;

  api.ready(scn);

  return {
    controls: {
      mode: "walkable", initialPos: [LAYOUT.spawn.x, FLOOR + 1.62, LAYOUT.spawn.z], initialYaw: 0.02, initialPitch: -0.03, bounds: LAYOUT.bounds,
      speed: 2.7, runSpeed: 5.0, pointerLock: true, tpDistance: 2.7,
    },
    groundY: FLOOR, surface: "grass", hands: true, travelerTone: 1, cameraFar: 700, still: false,
    collisionObjects: land.blockers, bloom: { strength: 0.10, threshold: 0.98 }, conditions: { hour: land.hour, weather: "clear" },
    interact() { const s = cur && !cur.always && !cur.low ? cur : null; return { gesture: "rest", target: s && !s.talk ? { position: new THREE.Vector3(s.x, FLOOR, s.z) } : null, targetRadius: 0.5, targetY: FLOOR }; },
    onClick() { if (cur && !cur.hold && !cur.meter && !cur.power && !api.blocked()) scn.press(true); },
    update(t, controls, dt) {
      if (!controls) return;
      ctlNow = controls; const you = controls.position;
      land.update(t, you.x - Math.sin(controls.yaw) * 7, you.z - Math.cos(controls.yaw) * 7, camera.position);
      livePeople(t, dt, you); flock(dt, t, you, E && E.id === "sheep" ? E : null); flit(t);
      const fell = balls(dt); if (fell && E && E.fell) E.fell(); if (fell) sfx((a) => a.metalRattle && a.metalRattle(0.5, { x: LAYOUT.wall.x, y: 0, z: LAYOUT.wall.z }));
      for (const b of bells) { b.sw *= Math.exp(-dt * 1.6); b.g.rotation.x = Math.sin(t * 9) * 0.35 * b.sw; }
      for (const b of beds) if (Math.abs(b.wet - b.want) > 0.002) { b.wet += (b.want - b.wet) * Math.min(1, dt * 2.4); b.show(); }
      if (sat && Math.hypot(you.x - sat.x, you.z - sat.z) > 0.25) { sat = null; controls.setEyeDrop(0); }
      controls.setObstacles([...Object.values(people), ...sheep]);
      if (E && E.update) E.update(dt, you, controls);
      held.visible = (controls.tpBlend || 0) < 0.2; if (inHand) { held.position.y = -0.27 + Math.sin(t * 1.4) * 0.003; held.rotation.x = press && inHand !== "letter" ? 0.45 : 0; }
      // the button
      if (press) {
        const p = press, d = p.s.always ? 0 : Math.hypot(p.s.x - you.x, p.s.z - you.z);
        if (d > p.s.r + 0.6 || api.blocked()) { press = null; api.meter(null); if (p.s.during) p.s.during(0); }
        else {
          p.k = p.s.hold ? p.k + dt / p.s.hold : p.s.power ? 0.5 - 0.5 * Math.cos((p.a = (p.a || 0) + dt * p.s.rate * 3.2)) : p.k + dt * p.s.rate;
          if (p.s.during) p.s.during(Math.min(1, p.k)); api.meter({ k: Math.min(1, p.k), zone: p.s.meter || null });
          if (p.s.hold && p.k >= 1) { press = null; cur = null; api.meter(null); p.s.act(1, controls); }
          else if (p.s.meter && p.k >= 1) { press = null; api.meter(null); p.s.act(1, controls); }
        }
      } else {
        const s = api.blocked() ? null : choose(you, controls.yaw);
        if (!same(s, cur)) { cur = s; api.button(s ? { label: s.label, hold: !!(s.hold || s.meter || s.power) } : null); } else if (s) cur = s;
      }
      hudT -= dt; if (hudT > 0) return; hudT = 0.12;
      const g = view(), to = find || (E ? E.aim(you) : api.lead(people)); api.goal(g);
      if (to) { const dx = to.x - you.x, dz = to.z - you.z; api.aim({ a: wrap(Math.atan2(-dx, -dz) - controls.yaw), d: Math.hypot(dx, dz) }); } else api.aim(null);
    },
    dispose() { api.ready(null); disposers.forEach((f) => { try { f(); } catch {} }); land.dispose(); },
  };
}
setupValley.warm = () => [...warmLand(), ...(window.Valley ? window.Valley.whoIsHere().map((id) => () => warmHead(window.Valley.look(id))) : [])];

export { setupValley, FOLK, FINDS };
