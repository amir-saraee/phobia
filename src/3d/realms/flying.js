// The Evening Flight. Five trials in one journey: the gate, the aisle, and then
// seat 14A by the window for the taxi, the take-off and a night of rough air.
// Nothing goes wrong on it. The fear is in what an ordinary flight already is:
// a narrow room full of strangers, a door that shuts, noises nobody explains,
// and a black window with the ground going away in it.
//   0 the gate, planes leaving in the rain · 1 down the aisle to row 14
//   2 doors shut, taxiing · 3 the take-off · 4 inside a cloud, at night
// Its everyday twin (ctx.place "dayflight") is the same flight on a sunny
// morning: a clean white cabin, blue sky, white clouds, and the same bumps.
import * as THREE from "three";
import { IS_COARSE_POINTER, sceneQuality } from "../renderer.js";
import { sceneContext } from "../scene-context.js";
import { makeCreatureCoach } from "../coach.js";
import { active, steadyLight } from "../live.js";
import { buildAvatarFigure } from "../avatar.js";
import { warmHead } from "../human-head.js";
import { warmCabin, makeInside, makeKit, buildCabin, passenger, seated, makeAir, buildAirport, buildOwnWing, rainPane, dimEnvironment, terrazzoMaps, pic, rowZ, wallX, WIN } from "../cabin.js";

const G = 9.81, UP = new THREE.Vector3(0, 1, 0), ALONG = new THREE.Vector3(1, 0, 0);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// Uneven, never repeating within a trial: three sines that share no period.
const wob = (t, f, s) => 0.5 * Math.sin(t * f * 6.283 + s) + 0.32 * Math.sin(t * f * 10.17 + s * 2.3 + 1.1) + 0.18 * Math.sin(t * f * 17.9 + s * 4.1 + 2.7);

function setupFlying(scene, camera, level, levelIdx, ctx) {
  const rung = Math.max(0, Math.min(4, levelIdx || 0)), V = ctx || sceneContext("flying", rung, false);
  const DAY = V.place === "dayflight", LOW = sceneQuality() === "low", SEAT = rung >= 2, add = (o) => { scene.add(o); return o; };
  const r = scene.userData && scene.userData.renderer;
  if (r) r.toneMappingExposure = 1.0;
  scene.background = new THREE.Color(DAY ? 0xbcd8ec : 0x040506); scene.fog = null;
  let calm = false;                                            // reduced motion: a third of the movement
  try { calm = localStorage.getItem("fobia.reducedMotion") === "1" || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch {}
  const EASE = calm ? 0.33 : 1;
  const me = (() => { try { const C = window.Character, c = C.loadCharacter(); return { ...c, skinHex: C.skinHex(c), hairHex: C.hairHex(c), shirtHex: C.topHex(c), eyeHex: C.eyeHex ? C.eyeHex(c) : undefined }; } catch { return {}; } })();
  const T = (k, en) => window.t(k, en);
  const A = () => window.PhobiaAudio;
  const snd = (name, pos = null, k = 1) => { try { A()?.object?.(name, pos, k); } catch {} };
  const motors = new Set();
  const motor = (name, secs, gain, pos = null) => { let h = null; try { h = A()?.machine?.(name, secs, gain, pos) || null; } catch {} if (!h) return { stop() {} }; const o = { stop() { motors.delete(o); try { h.stop(); } catch {} } }; motors.add(o); return o; };

  let clock = 0, disposed = false, controlsRef = null, lastDist = 9, coach = null;
  const own = [], queue = [], waiting = [];
  const later = (s, fn) => queue.push({ at: clock + s, fn });
  // A moment the coach may ask about: offered while it is still true.
  const sig = (id, secs = 3) => { if (!waiting.some((w) => w.id === id)) waiting.push({ id, until: clock + secs }); };
  const trySig = (id) => { if (disposed || document.hidden || !coach.engaged || document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return false; return coach.signal(id, { dist: lastDist }); };
  // ---- The sounds, and their names ----
  const NAMES = {
    cabin_door: () => T("dc.f.s.door", "That was the door closing"), belt_click: () => T("dc.f.s.belt", "A seat belt clicking shut"), engine: () => T("dc.f.s.engine", "The engines waking up"),
    roll: () => T("dc.f.s.roll", "Wheels rolling on concrete"), flaps: () => T("dc.f.s.flaps", "Flaps moving on the wing"), chime: () => T("dc.f.s.chime", "The crew's chime"),
    cabin_rattle: () => T("dc.f.s.rattle", "Lockers rattling"), gear: () => T("dc.f.s.gear", "The wheels folding away"), air: () => T("dc.f.s.air", "The air supply"), quiet: () => T("dc.f.s.quiet", "The engines easing off"),
  };
  const heard = [], humming = new Set();
  let named = 0, flashT = 0;
  const noise = (name, pos = null, k = 1, as = name) => { if (name) snd(name, pos, k); heard.push({ as, at: clock }); coach.note("noises"); };
  const label = (cmd, text, secs = 1.8) => {
    const el = document.querySelector(`.scene-cmd-bar[data-scene="flying"] [data-cmd="${cmd}"] .cmd-label`); if (!el) return;
    if (!el.dataset.base) el.dataset.base = el.textContent; el.textContent = text; flashT = clock + secs; el.dataset.till = flashT;
  };
  const labelsBack = () => { if (!flashT || clock < flashT) return; flashT = 0; document.querySelectorAll('.scene-cmd-bar[data-scene="flying"] .cmd-label[data-base]').forEach((el) => { el.textContent = el.dataset.base; delete el.dataset.base; }); };
  function nameSound() {
    let hit = null; for (let i = heard.length - 1; i >= 0 && !hit; i--) if (!heard[i].named && clock - heard[i].at < 14) hit = heard[i];
    if (!hit) for (const k of humming) if (!hit) { hit = { as: k }; humming.delete(k); }
    if (!hit) { label("name", T("dc.f.s.wait", "Listen for the next one"), 1.6); return; }
    hit.named = true; named++; label("name", NAMES[hit.as](), 2.2);
    window.PhobiaFX?.contextPrompt?.(NAMES[hit.as](), 2600, { ttl: 1, reply: true });
    coach.goalCount("fName", named); experiment("plane.sound");
  }
  const experiment = (id) => { try { window.PhobiaExperiments && window.PhobiaExperiments.signal(id); } catch {} };

  // ---- Being looked round for ----
  // A turn of the head the scene asks for; the first touch of the player's own
  // hand on the view ends it.
  let aim = null;
  const lookAt = (fn, secs, rate = 3) => { aim = { fn, till: clock + secs, rate, y: null, p: null }; };
  function stepAim(c, d) {
    if (!aim) return;
    if (aim.y != null && (Math.abs(c._yawT - aim.y) > 0.012 || Math.abs(c._pitchT - aim.p) > 0.012)) { aim = null; return; }
    if (clock > aim.till) { aim = null; return; }
    const w = aim.fn(); if (!w) return; const k = 1 - Math.exp(-aim.rate * d), y0 = c._yawT ?? c.yaw, p0 = c._pitchT ?? c.pitch;
    let dy = w.yaw - y0; if (!SEAT) dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    c._lookTo(y0 + dy * k, p0 + (w.pitch - p0) * k); aim.y = c._yawT; aim.p = c._pitchT;
  }
  const toward = (p) => { const x = p.x - camera.position.x, y = p.y - camera.position.y, z = p.z - camera.position.z; return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }; };

  // ---- Rough air, wheels on concrete, and a body in a seat ----
  // The cabin is shaken by accelerations; the head follows on its own spring,
  // a beat behind, a few centimetres at the very most.
  const body = { p: [0, 0, 0], v: [0, 0, 0], roll: 0, rollV: 0 }, jolts = [], load = { x: 0, y: 0, z: 0 };
  const shake = { buzz: 0, sway: 0, push: 0 };
  const bump = (k, secs = 1.8) => jolts.push({ t0: clock, secs, k: k * 5.2, f: 1.7 + Math.random() * 1.3, s: Math.random() * 9, side: (Math.random() - 0.5) * 1.1 });
  const drop = (k) => jolts.push({ t0: clock, secs: 2.4, k: k * 4.2, fall: true, s: Math.random() * 9 });
  function stepBody(d) {
    let ax = wob(clock, 0.55, 1) * shake.sway * 0.7 + wob(clock, 7.3, 4) * shake.buzz * 0.9, ay = wob(clock, 0.8, 7) * shake.sway + wob(clock, 9.1, 2) * shake.buzz * 1.6, az = wob(clock, 0.45, 5) * shake.sway * 0.4 + shake.push;
    for (let i = jolts.length - 1; i >= 0; i--) {
      const j = jolts[i], u = (clock - j.t0) / j.secs; if (u > 1) { jolts.splice(i, 1); continue; }
      if (j.fall) { const s = u < 0.42 ? -Math.sin(u / 0.42 * 3.1416) : u < 0.8 ? Math.sin((u - 0.42) / 0.38 * 3.1416) * 1.1 : 0.4 * Math.sin((u - 0.8) / 0.2 * 6.283); ay += j.k * s; ax += j.k * 0.16 * wob(clock, 1.6, j.s); }
      else { const e = Math.sin(Math.min(1, u * 5) * 1.5708) * Math.pow(1 - u, 1.4), q = clock - j.t0; ay += j.k * e * (Math.sin(q * j.f * 6.283 + j.s) + 0.5 * Math.sin(q * j.f * 11.3 + j.s * 2)); ax += j.k * j.side * e * Math.sin(q * j.f * 4.7 + j.s * 3); }
    }
    load.x = ax; load.y = ay; load.z = az;
    const w = 11.5, a = [ax, ay, az], n = Math.max(1, Math.ceil(d / 0.012)), h = d / n;
    for (let s = 0; s < n; s++) { for (let i = 0; i < 3; i++) { body.v[i] += (-w * w * body.p[i] - 2 * 0.34 * w * body.v[i] - a[i] * EASE) * h; body.p[i] += body.v[i] * h; } body.rollV += (-60 * body.roll - 6 * body.rollV + ax * 0.55 * EASE) * h; body.roll += body.rollV * h; }
  }

  // ---- You, sitting in it ----
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function sitter(plane, x, z) {
    const you = seated(me, { hip: 0.535, z: 0.055, own: true }), g = you.group; if (DAY && you.lens) you.lens.uniforms.uPrivTone.value = 1; g.position.set(x, 0, z); plane.add(g); g.updateWorldMatrix(true, true);
    const c = g.getWorldPosition(V3(0, 0, 0)).x, arms = you.rig.arms.map((a) => { const s = Math.sign(a.root.getWorldPosition(V3(0, 0, 0)).x - c) || a.side; return { a, s, grip: V3(s * 0.2325, 0.728, -0.135), lap: V3(s * 0.085, 0.665, -0.155), w: V3(0, 0, 0), f: V3(0, 0, 0), p: V3(0, 0, 0), pole: s < 0 ? V3(-0.05, -0.75, 0.65) : V3(0.45, -0.65, 0.5) }; });
    // Buckled in: a flat strap low over the hips, and the buckle lying in the middle of it.
    const SK = makeKit(LOW, inside.M, 4), strapGeo = (() => { const n = 26, P = [], I = [], uv = []; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, k = Math.cos(t * 1.45), xx = t * 0.205, yy = 0.505 + 0.118 * Math.pow(k, 0.55), zz = 0.075 - 0.150 * Math.pow(k, 0.8); P.push(xx, yy + 0.012, zz + 0.021, xx, yy - 0.012, zz - 0.021); uv.push(i * 0.1, 0, i * 0.1, 0.3); if (i < n) { const j = i * 2; I.push(j, j + 1, j + 2, j + 1, j + 3, j + 2, j, j + 2, j + 1, j + 1, j + 2, j + 3); } } const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(I); q.computeVertexNormals(); q.setAttribute("normal", new THREE.Float32BufferAttribute(P.map((v, i) => [0, 0.87, -0.5][i % 3]), 3)); return q; })();
    SK.put("cloth", strapGeo, 0x23262c); SK.put("metal", SK.rbox(0.062, 0.014, 0.050, 0.005, 3), 0xb4b6b5, 0.0, 0.627, -0.077, -0.5); SK.put("metal", SK.rbox(0.040, 0.007, 0.032, 0.003, 2), 0x8d9090, 0.004, 0.636, -0.080, -0.62); SK.build(g, 0.6);
    let open = 0, clench = 1;
    return { ...you, get open() { return open; }, hands(d, openTo, tight) {
      open += (openTo - open) * Math.min(1, d * 4.5); clench += (tight - clench) * Math.min(1, d);
      const k = smooth(0, 1, open), up = Math.sin(k * 3.1416) * 0.05, turn = k * 2.75;
      for (const q of arms) {
        q.w.lerpVectors(q.grip, q.lap, k); q.w.y += up + load.y * 0.0006 * EASE;
        q.f.set(mix(0, -q.s * 0.50, k), mix(-0.12, 0.10, k), -1).normalize(); q.p.set(-q.s * Math.sin(turn), -Math.cos(turn), 0.05).normalize();
        you.reach(q.a, q.w, q.f, q.p, q.pole);
        q.a.hand.userData.setCurl?.(mix(0.92 + 0.22 * clench, 0.30, k), mix(0.02, 0.10, k), mix(0.55, 0.12, k));
      }
    } };
  }
  // ---- The airport, turned round whatever stands still ----
  const M = new THREE.Matrix4(), inv = new THREE.Matrix4(), v0 = V3(0, 0, 0), v1 = V3(0, 0, 0), buf = new THREE.Vector2();
  const air = makeAir(LOW, DAY), U = air.U, inside = makeInside(LOW, DAY), HX = LOW ? 1 : 1.4, SKYX = rung === 4 ? (LOW ? 1.35 : 2.4) : rung === 3 ? (LOW ? 1.2 : 1.7) : 1, sky = (u, a, b, c) => DAY || U[u].value.setRGB(a, b, c).multiplyScalar(u === "uAmb" || u === "uGnd" ? HX : /^uSky|uFog/.test(u) ? SKYX : 1); own.push(air, inside); add(air.dome);
  // The morning outside, the same for every trial but for where the sun stands.
  const SUN = V3(...[[0.665, 0.485, -0.579], [0.55, 0.62, -0.56], [-0.42, 0.60, -0.68], [-0.50, 0.62, -0.60], [-0.55, 0.60, -0.58]][rung]).normalize();
  if (DAY) {
    const put = (u, a, b, c) => U[u].value.setRGB(a, b, c);
    put("uSkyTop", 0.022, 0.120, 0.43); put("uSkyHor", 0.24, 0.47, 0.74); put("uSkyLow", 0.20, 0.34, 0.50); put("uFog", 0.86, 0.89, 0.93); put("uAmb", 0.34, 0.43, 0.56); put("uGnd", 0.36, 0.37, 0.35); put("uSunCol", 1.45, 1.32, 1.08); U.uSunDir.value.copy(SUN); if (rung === 4) { U.uSea.value = 1; put("uSkyTop", 0.012, 0.085, 0.36); put("uFog", 0.80, 0.83, 0.88); }
  }
  // M: where on the map the frame `at` stands.
  function syncMap(at, field) {
    U.uMap.value.copy(at.matrixWorld).invert().premultiply(M);
    if (field) { field.group.matrix.multiplyMatrices(at.matrixWorld, inv.copy(M).invert()); field.group.matrixWorldNeedsUpdate = true; }
    U.uEye.value.copy(camera.position).applyMatrix4(U.uMap.value); U.uT.value = clock; U.uSteady.value = steadyLight() ? 1 : 0; inside.U.uT.value = clock;
    if (r) { r.getDrawingBufferSize(buf); U.uPx.value = buf.y / (2 * Math.tan(camera.fov * 0.00872665)); }
  }
  // The mast that shines hardest in through the windows on the −x side.
  function mastBeam(field, at, k) {
    const uo = inside.U.uOrg.value.setFromMatrixPosition(at.matrixWorld), B = inside.U.uBeam.value[0]; let bs = 0; B.w = 0;
    if (DAY) { v1.copy(SUN).transformDirection(inv.copy(U.uMap.value).invert()).multiplyScalar(400); B.set(v1.x, v1.y, v1.z, 5.5); inside.U.uBeamCol.value[0].setRGB(1.0, 0.93, 0.80); return; }
    if (!field || k <= 0) return;
    for (let i = 0; i < air.LAMPS; i++) { v1.copy(U.uLampP.value[i]).applyMatrix4(field.group.matrixWorld).sub(uo); if (v1.x > -8) continue; const a = 1 / (1 + v1.lengthSq() * 0.0011); if (a > bs) { bs = a; B.set(v1.x, v1.y, v1.z, a * 9 * k); } }
    inside.U.uBeamCol.value[0].setRGB(1.0, 0.72, 0.42);
  }
  // ---- Something leaving: rolls, lifts, climbs, is gone in the cloud ----
  function departures(field, { from, v0: start, acc, away, lift = 71 }) {
    const g = field.mover, st = { on: false, z: from, v: 0, y: 0, pitch: 0, vs: 0, up: false, gone: 0, next: 4, wheels: 0, at: V3(0, 0, 0) };
    st.go = () => { if (st.on) return; Object.assign(st, { on: true, z: from, v: start, y: 0, pitch: 0, vs: 0, up: false, wheels: 0 }); g.visible = true; g.userData.gear.visible = true; st.roar = motor("jet_power", 26, 0.26, away); };
    st.step = (d) => {
      if (!st.on) { st.next -= d; if (st.next <= 0) st.go(); return; }
      if (st.v < lift + 8) st.v += acc * d; st.z -= st.v * d;
      if (st.v > lift) st.pitch += (0.19 - st.pitch) * Math.min(1, d * 0.55);
      if (!st.up && st.pitch > 0.10) { st.up = true; st.lifted?.(); }
      if (st.up) { st.vs += (16 - st.vs) * Math.min(1, d * 0.5); st.y += st.vs * d; st.wheels += d; if (st.wheels > 4.2) g.userData.gear.visible = false; }
      g.position.set(g.userData.x, st.y, st.z); g.rotation.set(st.pitch, 0, 0); st.at.set(g.userData.x, st.y + 3, st.z).applyMatrix4(field.group.matrixWorld);
      if (st.y > U.uBase.value + 52 || st.z < -3000) { st.on = false; st.next = 8; g.visible = false; st.roar?.stop(); st.gone++; st.vanished?.(); }
    };
    return st;
  }

  const DRY = { film: 0.012, big: 1, beads: 0 };              // clean glass

  // ------------------------------------------------------------ The seat
  const tall = () => camera.aspect < 0.9;
  function seatPlace() {
    const EYE = [-1.46, 1.185, -0.035], pivot = add(new THREE.Group()), plane = new THREE.Group();
    pivot.position.set(0, 0.62, 0); plane.position.set(-EYE[0], -EYE[1], -EYE[2]); pivot.add(plane);
    const night = rung === 4, dark = rung === 3;
    buildCabin(plane, inside, LOW, { from: LOW ? 9 : 7, to: LOW ? 16 : 18, light: DAY ? 0xffffff : rung === 2 ? 0x2b2f38 : 0, winPhase: -0.12, mine: { tray: night }, blinds: true, back: true,
      people: [[13, -2, { style: "short", busy: "fold", turn: 0.05 }], [14, 1, { style: "long", busy: "phone" }], [13, 1, { style: "phones", busy: "rest" }], [12, -3, { style: "cap" }], [12, -1, {}], [12, 2, {}], [11, 1, { style: "bun" }], [11, -2, { style: "hood", busy: "rest" }], [10, 2, {}], [10, -1, { style: "long" }], [9, 1, {}], [9, -3, {}], [15, 1, {}], [15, -2, {}], [16, 2, {}]].filter((q) => !LOW || q[0] < 15) });
    // ---- Your window: the pane, its rain, and the blind up in its slot ----
    const px = -(wallX(1.05) + 0.079), pane = rainPane(air, LOW, DAY ? DRY : { film: 0.035, beads: 1 }), W2 = WIN.hw * 2.15, H2 = WIN.hh * 2.12;
    const pg = new THREE.PlaneGeometry(W2, H2).rotateY(1.5708), uv = pg.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * W2, uv.getY(i) * H2);
    const glass = new THREE.Mesh(pg, pane.m); glass.position.set(px, WIN.y, -0.12); glass.renderOrder = 6; pane.u.uLit.value.setRGB(...(rung === 2 ? [1, 0.55, 0.22] : dark ? [0.30, 0.17, 0.07] : [0.10, 0.11, 0.13])); glass.userData.noCollide = glass.userData.ssaoSkip = true; plane.add(glass);
    const BK = makeKit(LOW, inside.M, 5), blind = new THREE.Group(); BK.put("plastic", BK.rbox(0.005, H2, W2 * 1.02, 0.002, 2), 0x8f8b80); BK.put("plastic", BK.rbox(0.016, 0.022, W2 * 0.98, 0.006, 3), 0x7a766b, 0.004, -H2 / 2 + 0.012, 0); BK.put("plain", BK.rbox(0.014, 0.010, 0.07, 0.004, 2), 0x55534c, 0.012, -H2 / 2 + 0.014, 0); BK.build(blind);
    blind.position.set(px + 0.022, WIN.y, -0.12); plane.add(blind); let shut = 0, shutTo = 0.06, openTo = 0;
    // ---- Lamps ----
    const hemi = add(DAY ? new THREE.HemisphereLight(0xfffcf6, 0xc4c6ca, LOW ? 1.8 : 2.1) : new THREE.HemisphereLight(0x9aa6b8, 0x2a2622, (rung === 2 ? 2.4 : dark ? 2.3 : 2.2) * (LOW ? 1.1 : rung === 2 ? 1.5 : 2.7)));
    const lamp = (hex, I, x, y, z, D = 5, p = 1.7) => { const l = new THREE.PointLight(hex, I, D, p); l.position.set(x, y, z); l._lowKept = true; plane.add(l); return l; };
    const aisle = DAY ? lamp(0xffffff, 3.0, 0.15, 2.0, -2.1, 6.5) : lamp(rung === 2 ? 0xffe2bc : 0x8fa8d8, (rung === 2 ? 7 : 3.2) * (LOW ? 1 : rung === 2 ? 1.4 : 1.9), 0.15, 2.0, -2.1, 6.5);
    const read = new THREE.SpotLight(0xffd8a4, rung === 2 ? 6 : 8, 2.6, 0.42, 0.75, 1.5); if (night) { read.position.set(-1.20, 1.56, -0.14); read.target.position.set(-1.50, 0.70, -0.33); read.angle = 0.36; read.penumbra = 0.6; read.intensity = LOW ? 5 : 8; } else { read.position.set(-0.98, 1.56, rowZ(13) - 0.02); read.target.position.set(-0.98, 0.5, rowZ(13) - 0.20); } if (DAY) { read.color.set(0xfff4e4); read.intensity *= 0.4; } plane.add(read, read.target);
    read.castShadow = true; read.shadow.mapSize.set(LOW ? 512 : 1024, LOW ? 512 : 1024); read.shadow.camera.near = 0.1; read.shadow.camera.far = 2.6; read.shadow.bias = -0.0015;
    let front = null; if (!LOW) front = lamp(DAY ? 0xffffff : 0xffc98a, 0.8, 0.1, 1.9, rowZ(7) - 1.6, 5);
    const env = DAY ? dimEnvironment(r, (c, x, y) => { const v = y > 0.5 ? 0.5 : y < -0.2 ? 0.2 : 0.34, w = x < -0.8 && Math.abs(y) < 0.35 ? 0.6 : 0; c[0] = v + w * 0.8; c[1] = v + w * 0.95; c[2] = v * 1.02 + w * 1.1; }) : dimEnvironment(r, (c, x, y, z) => { const v = y > 0.55 ? 0.05 : y < -0.2 ? 0.008 : 0.022, s = Math.exp(-Math.pow((Math.abs(x - 0.35) - 0.3) / 0.1, 2)) * (y > 0.6 ? (rung === 2 ? 0.8 : 0.12) : 0), w = x < -0.8 && Math.abs(y) < 0.35 ? 0.05 : 0; c[0] = v + s + w * 0.8; c[1] = v * 0.98 + s * 0.92 + w * 0.9; c[2] = v * 0.94 + s * 0.8 + w * 1.1; });
    if (env) own.push({ dispose() { env.dispose(); env.src.dispose(); } });
    // ---- You ----
    const you = sitter(plane, -1.46, 0);
    // ---- Water in a plastic cup, on the tray (the last trial only) ----
    let cup = null;
    if (night) {
      const c = new THREE.Group(), R0 = 0.0265, R1 = 0.0345, H = 0.092, wR = 0.0318, wY = 0.060; c.position.set(-1.59, 0.7142, -0.352); plane.add(c);
      const wall = new THREE.MeshStandardMaterial({ color: 0xaebac2, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.20, side: THREE.DoubleSide, depthWrite: false }), rim = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, roughness: 0.18, transparent: true, opacity: 0.62 });
      const n = LOW ? 24 : 44, side = new THREE.Mesh(new THREE.CylinderGeometry(R1, R0, H, n, 1, true).translate(0, H / 2, 0), wall), lip = new THREE.Mesh(new THREE.TorusGeometry(R1, 0.0011, 6, n).rotateX(1.5708).translate(0, H, 0), rim), foot = new THREE.Mesh(new THREE.CircleGeometry(R0, n).rotateX(-1.5708).translate(0, 0.002, 0), wall);
      const ribs = new THREE.Mesh(new THREE.TorusGeometry(0.0322, 0.0006, 5, n).rotateX(1.5708).translate(0, 0.066, 0), rim);
      const blue = new THREE.MeshStandardMaterial({ color: 0x5b7683, roughness: 0.05, transparent: true, opacity: 0.30, depthWrite: false }), bulk = new THREE.Mesh(new THREE.CylinderGeometry(wR - 0.0008, R0 - 0.0008, wY, n, 1, true).translate(0, wY / 2, 0), blue);
      const top = new THREE.Mesh(new THREE.CircleGeometry(wR - 0.0006, n, 0, 6.2832).rotateX(-1.5708), new THREE.MeshStandardMaterial({ color: 0x8fa6b2, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.55, envMapIntensity: 3 })); top.position.y = wY;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(wR - 0.0004, 0.0008, 5, n).rotateX(1.5708), rim); top.add(ring);
      for (const m of [side, lip, foot, ribs, bulk, top, ring]) { m.userData.noCollide = m.userData.ssaoSkip = true; c.add(m === ring ? new THREE.Group() : m); } side.renderOrder = 9; top.renderOrder = 8; bulk.renderOrder = 7; lip.renderOrder = 10;
      cup = { g: c, top, bulk, at: new THREE.Vector3(), a: [0, 0], v: [0, 0], swirl: 0 };
    }
    // The water is level with whatever way is down for it: it leans against a
    // sideways push and springs back at the rate a cup this wide really has.
    const stepCup = (d) => {
      if (!cup) return; const g = Math.max(2, G + load.y), w2 = g * 1.84 / 0.0318 * 0.97, w = Math.sqrt(w2), z = 0.075, n = Math.max(1, Math.ceil(d / 0.004)), h = d / n, tx = clamp((load.x * 0.55 + wob(clock, 6, 3) * 0.10) / g, -0.3, 0.3), tz = clamp((load.z * 0.8 + load.y * 0.10 + wob(clock, 5, 9) * 0.08) / g, -0.3, 0.3);
      for (let i = 0; i < n; i++) { cup.v[0] += (-w2 * (cup.a[0] - tx) - 2 * z * w * cup.v[0]) * h; cup.a[0] += cup.v[0] * h; cup.v[1] += (-w2 * (cup.a[1] - tz) - 2 * z * w * cup.v[1]) * h; cup.a[1] += cup.v[1] * h; }
      cup.top.rotation.set(clamp(cup.a[1], -0.3, 0.3), 0, clamp(-cup.a[0], -0.3, 0.3)); cup.g.position.y = 0.7142 + Math.max(0, wob(clock, 13, 2)) * Math.min(0.0007, Math.abs(load.y) * 0.00012);
    };
    // ---- Outside ----
    const wingObj = buildOwnWing(air, LOW); plane.add(wingObj.group);
    const field = night ? null : buildAirport(air, LOW, rung === 2 ? { wet: DAY ? 0 : 1, planes: [-210, -140, 0, 70, 210], mover: true } : { wet: DAY ? 0 : 0.8, planes: LOW ? [-70, 70] : [-210, -70, 70, 140], city: true });
    if (field) { field.group.matrixAutoUpdate = false; add(field.group); own.push(field); }
    const set = sky;
    if (rung === 2) { set("uSkyTop", 0.006, 0.008, 0.013); set("uSkyHor", 0.030, 0.028, 0.030); set("uSkyLow", 0.010, 0.010, 0.012); set("uGlow", 0.085, 0.044, 0.018); U.uGlowDir.value.set(1, 0, -0.2).normalize(); U.uFogD.value = 0.00075; set("uAmb", 0.052, 0.058, 0.074); set("uGnd", 0.060, 0.046, 0.030); }
    else if (rung === 3) { set("uSkyTop", 0.004, 0.0055, 0.010); set("uSkyHor", 0.022, 0.020, 0.024); set("uSkyLow", 0.010, 0.0095, 0.011); set("uGlow", 0.075, 0.040, 0.017); U.uGlowDir.value.set(-1, 0, -0.5).normalize(); U.uFogD.value = 0.00013; set("uAmb", 0.092, 0.102, 0.130); set("uGnd", 0.086, 0.062, 0.040); }
    else { set("uSkyTop", 0.006, 0.007, 0.009); set("uSkyHor", 0.012, 0.013, 0.016); set("uSkyLow", 0.006, 0.0065, 0.008); set("uAmb", 0.055, 0.062, 0.075); set("uGnd", 0.030, 0.034, 0.042); U.uIn.value = 1; U.uFogD.value = 0.030; }
    set("uFog", 0.034, 0.038, 0.047); set("uFlashCol", 0.62, 0.72, 0.92); set("uNearCol", 1.0, 0.92, 0.78);
    // ---- Where the aeroplane is, on the map ----
    const fly = { x: rung === 3 ? 0 : -140, y: 2.10, z: rung === 3 ? 1380 : 196, head: 0, pitch: 0, bank: 0, v: 0, flap: rung === 3 ? 1 : 0, flex: rung === 4 ? 0.9 : -0.20, flexV: 0, wing0: rung === 4 ? 0.9 : -0.20, wind: 0, wet: rung === 2 ? 1 : rung === 3 ? 0.8 : 0.45 };
    const pos = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), one = new THREE.Vector3(1, 1, 1);
    let lean = 0, leanDown = 0, gazeOut = 0, lampsAt = -9, pushLag = 0;
    const winDir = new THREE.Vector3();
    function step(c, d) {
      stepBody(d);
      // the seat tilts a little and the world does the rest
      pushLag += (shake.push - pushLag) * Math.min(1, d * 1.6);
      pivot.rotation.set(fly.pitch * 0.42 + pushLag * 0.010 * EASE + wob(clock, 1.1, 3) * shake.sway * 0.0035 * EASE + load.y * 0.0009 * EASE, 0, fly.bank * 0.34 + body.roll * 0.5 + wob(clock, 0.7, 8) * shake.sway * 0.005 * EASE);
      pivot.updateMatrixWorld(true);
      // your head, and where it leans when you look out
      camera.getWorldDirection(v0); const wd = winDir.set(px, WIN.y, -0.12).applyMatrix4(plane.matrixWorld).sub(camera.position).normalize(), cos = v0.dot(wd); gazeOut = cos;
      const out = shutTo < 0.5 ? smooth(0.55, 0.9, -v0.x) : 0; lean += (out - lean) * Math.min(1, d * 2.6); leanDown += (smooth(-0.12, -0.55, v0.y) * out - leanDown) * Math.min(1, d * 2.4);
      camera.position.x += (tall() ? -0.03 : -0.105) * lean + body.p[0]; camera.position.y += body.p[1] - 0.045 * lean + 0.055 * leanDown + Math.sin(clock * 1.35) * 0.0016; camera.position.z += body.p[2] - 0.045 * lean + (night ? 0 : 0);
      camera.rotation.z += body.roll * 0.35 + fly.bank * 0.06; camera.updateMatrixWorld(true);
      // the map, turned round the aeroplane
      M.compose(pos.set(fly.x, fly.y, fly.z), q.setFromEuler(e.set(fly.pitch, fly.head, fly.bank)), one); syncMap(plane, field);
      if (field) { if (clock - lampsAt > 0.7) { lampsAt = clock; field.setLamps(fly.x - 20, fly.z, rung === 2 ? 3.4 * HX : 2.4 * HX * (1 - smooth(120, 500, fly.y))); } }
      // on the runway her own side lamps sweep the ground past the wing
      if (dark) { const i = air.LAMPS - 1; U.uLampP.value[i].set(fly.x - 14, fly.y + 9, fly.z - 16); U.uLampC.value[i].setRGB(0.95, 0.97, 1.0).multiplyScalar(0.34 * HX * (1 - smooth(25, 170, fly.y))); }
      // the strobe out on the tip, twice, every second and a bit
      const f = (clock * 0.78) % 1, fl = steadyLight() ? 0.12 : Math.max(0, 1 - Math.abs(f - 0.05) * 30, 1 - Math.abs(f - 0.16) * 30); U.uFlash.value = DAY ? 0 : fl * (night ? 0.55 : 0.30);   // (or one faint, even glow)
      v1.copy(wingObj.tip); v1.y += fly.flex; plane.localToWorld(v1); U.uTipAt.value.copy(v1).applyMatrix4(U.uMap.value); U.uTip.value.copy(U.uTipAt.value).sub(U.uEye.value).normalize();
      // the wing: it carries you, so it bends the way the load goes
      const want = fly.wing0 + load.y * 0.075 + wob(clock, 0.9, 3) * shake.sway * 0.05; fly.flexV += ((want - fly.flex) * 130 - fly.flexV * 5) * Math.min(d, 0.03); fly.flex += fly.flexV * Math.min(d, 0.03); wingObj.set(fly.flap, fly.flex);
      pane.u.uWind.value = fly.wind * 1.25; pane.u.uRun.value = 1 + fly.wind * 9; pane.u.uBeads.value = DAY ? 0 : fly.wet * (1 - 0.75 * fly.wind); pane.u.uSmear.value = DAY ? 0 : 1; if (DAY) pane.u.uRun.value = 0;
      // by day the last trial slips in and out of white cloud, with blue between
      if (DAY && night) { const k = smooth(0.50, 0.80, 0.5 + 0.5 * wob(clock, 0.028, 1.2)) * 0.96; U.uIn.value = k; U.uFogD.value = mix(0.0002, 0.030, k * k * k); }
      if (rung >= 3 && !DAY) { v1.set(-2.05, 0.75, -5.6); plane.localToWorld(v1).applyMatrix4(U.uMap.value); U.uNear.value.set(v1.x, v1.y, v1.z, (night ? 3.0 : 11) * HX); }   // the lamp in the fuselage that looks along the wing
      // light coming in: the nearest mast, and the strobe
      mastBeam(field, plane, fly.y < 200 ? 1 : 0); const B = inside.U.uBeam.value, BC = inside.U.uBeamCol.value, uo = inside.U.uOrg.value;
      v1.copy(wingObj.tip).applyMatrix4(plane.matrixWorld).sub(uo); B[1].set(v1.x, v1.y, v1.z, DAY ? 0 : fl * (night ? 0.75 : 0.35)); BC[1].setRGB(0.75, 0.86, 1.0);
      // hands, blind, cup
      you.hands(d, openTo, coach.alarm > 45 ? 1 : 0.35); stepCup(d);
      shut += (shutTo - shut) * Math.min(1, d * 7); blind.position.y = WIN.y + H2 * (1 - shut) * 0.97;
    }
    const at = (x, y, z) => { v1.set(x, y, z).applyMatrix4(plane.matrixWorld); return { x: v1.x, y: v1.y, z: v1.z }; };
    return { plane, pivot, field, fly, you, cup, step, at, env, wing: wingObj, lamps: { hemi, aisle, read, front }, get blindShut() { return shutTo > 0.5; }, setBlind(on) { shutTo = on ? 1 : 0.06; }, open(on) { openTo = on ? 1 : 0; }, get openK() { return you.open; }, get gazeOut() { return gazeOut; }, blind, glass, eye: EYE,
      windowAt: (down = 0) => { v1.set(px, WIN.y, -0.12 - 0.02).applyMatrix4(plane.matrixWorld); const w = toward(v1); return { yaw: tall() ? w.yaw + 0.16 : w.yaw * 0.97, pitch: w.pitch * 0.4 - down }; } };
  }

  // ------------------------------------------------------------ The gate
  // A lounge at the end of a pier: carpet tiles gone, polished stone, black
  // vinyl, half the tubes out, and one wall of it glass with the rain on it.
  function gatePlace() {
    const X0 = -9, X1 = 9, Z0 = -6, Z1 = 5.6, H = 3.9, OX = 20, UPSTAIRS = 4.6, hall = add(new THREE.Group()); hall.position.y = -1;
    const mats = { ...inside.M, floor: null }, tz = terrazzoMaps(DAY); own.push({ dispose() { tz.map.dispose(); tz.roughnessMap.dispose(); } });
    const K = makeKit(LOW, inside.M, 61), { put, box, rbox, cyl, tube, shade, at, room0, rnd, tint, bend } = K, solids = [];
    const block = (x0, z0, x1, z1, h = 1.2, y = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, z1 - z0)); m.position.set((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2); m.visible = false; m.userData.noPick = true; hall.add(m); solids.push(m); return m; };
    const wallBox = (x0, y0, z0, x1, y1, z1) => { const m = block(x0, z0, x1, z1, y1 - y0, y0); m.userData.noCollide = true; };
    // ---- Seats on a beam, four at a time ----
    const S = makeKit(LOW, inside.M, 8), P4 = 0.58, four = [];
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * P4;
      S.put("vinyl", S.bend(S.rbox(0.50, 0.075, 0.47, 0.030, 4), (v) => { if (v.y > 0) v.y -= 0.016 * Math.cos(Math.min(1, Math.abs(v.x) / 0.25) * 1.57); if (v.z < -0.15) v.y -= 0.012; }), 0x2b2c30, x, 0.425, 0, 0.07);
      S.put("vinyl", S.bend(S.rbox(0.50, 0.50, 0.055, 0.024, 4), (v) => { v.z += 0.045 * (v.x / 0.25) ** 2 * -1 + 0.018 * Math.sin(v.y * 7); }), 0x2b2c30, x, 0.735, 0.262, 0.22);
      S.put("metal", S.box(0.40, 0.42, 0.006), 0x4a4c4e, x, 0.735, 0.298, 0.22);
    }
    for (let i = 0; i <= 4; i++) { const x = (i - 2) * P4; S.put("metal", S.tube([[x, 0.37, 0.20], [x, 0.60, 0.19], [x, 0.655, 0.12], [x, 0.655, -0.14], [x, 0.60, -0.20], [x, 0.38, -0.17]], 0.011, 16, 7), 0x8a8c8c); S.put("plain", S.rbox(0.045, 0.026, 0.27, 0.011, 3), 0x17181a, x, 0.672, -0.01); }
    S.put("metal", S.box(P4 * 4 + 0.06, 0.07, 0.07), 0x5d5f60, 0, 0.345, 0.03); for (const s of [-1, 1]) { S.put("metal", S.box(0.06, 0.32, 0.06), 0x6d6f70, s * 0.78, 0.17, 0.03); S.put("metal", S.rbox(0.06, 0.03, 0.56, 0.012, 2), 0x77797a, s * 0.78, 0.018, 0.03); }
    S.shade(-1.2, 0.36, -0.24, 1.2, 0.46, 0.24); S.shade(-1.2, 0.46, 0.21, 1.2, 0.98, 0.34); S.shade(-3, -0.1, -2, 3, 0, 2);
    const one = S.flush(1), rows = [[-3.15, -2.55], [-5.55, -2.55], [3.05, -2.55], [5.45, -2.55], [-3.15, 0.10], [-5.55, 0.10], [3.05, 0.10], [5.45, 0.10], [-3.6, 2.75], [3.4, 2.75]], m4 = new THREE.Matrix4(), tone = new THREE.Color();
    for (const k in one) { const im = new THREE.InstancedMesh(one[k], inside.M[k], rows.length); rows.forEach(([x, z], i) => { im.setMatrixAt(i, m4.makeTranslation(x, 0, z)); const v = 0.82 + 0.3 * rnd(); im.setColorAt(i, tone.setRGB(v, v, v)); }); im.frustumCulled = false; im.castShadow = k !== "plain"; im.receiveShadow = true; im.userData.noCollide = true; hall.add(im); }
    for (const [x, z] of rows) { shade(x - 1.2, 0.36, z - 0.24, x + 1.2, 0.46, z + 0.24); shade(x - 1.2, 0.46, z + 0.21, x + 1.2, 0.98, z + 0.34); block(x - 1.17, z - 0.26, x + 1.17, z + 0.36, 1.0); }
    // ---- Who is waiting ----
    const sit = (x, z, o) => passenger(K, x, z, o);
    sit(-2.28, -2.55, { style: "short", busy: "phone", top: 0x2b3340, nod: 0.5 }); sit(-5.84, -2.55, { style: "long", busy: "fold", nod: 0.12, turn: 0.12, top: 0x4a3d35 }); sit(4.58, -2.55, { style: "cap", busy: "rest", nod: 0.62, tip: 0.1 }); if (!LOW) sit(-4.02, 0.10, { style: "bun", busy: "paper", nod: 0.2 }); sit(3.92, 0.10, { style: "phones", busy: "phone", nod: 0.45 });
    const bag = (x, z, ry, hex, h = 0.52) => { at(x, 0, z, ry); put("plain", rbox(0.36, h, 0.22, 0.035, 3), hex, 0, h / 2 + 0.045, 0); for (let i = 0; i < 4; i++) put("plain", box(0.008, h - 0.09, 0.004), 0x0e0f11, -0.12 + i * 0.08, h / 2 + 0.045, 0.112); put("metal", box(0.012, 0.36, 0.012), 0x8a8c8c, -0.09, h + 0.20, -0.08); put("metal", box(0.012, 0.36, 0.012), 0x8a8c8c, 0.09, h + 0.20, -0.08); put("plain", rbox(0.21, 0.024, 0.03, 0.01, 2), 0x141517, 0, h + 0.385, -0.08); for (const s of [-1, 1]) put("plain", cyl(0.024, 0.024, 0.03, 10).rotateZ(1.5708), 0x0d0d0e, s * 0.14, 0.024, 0.06); room0(); shade(x - 0.17, 0.04, z - 0.12, x + 0.17, h, z + 0.12); };
    bag(-1.62, -2.72, 0.25, 0x23303a); bag(4.05, -3.05, -0.2, 0x40211c, 0.60); bag(-5.25, -2.98, 0.5, 0x1b1c1e); if (!LOW) bag(3.32, -0.28, 0.1, 0x2c3a30);
    put("cloth", bend(rbox(0.42, 0.22, 0.28, 0.09, 3), (v) => { v.y -= v.y > 0 ? 0.03 * Math.cos(v.x * 9) : 0; }), 0x4c3f31, -4.6, 0.58, -2.55, 0, 0.3);
    // ---- The glass wall: posts, rails, a warm-air sill, the bar you lean on ----
    const post = 0x3b3e40; for (let x = X0; x <= X1; x += 2) { put("metal", box(0.075, H, 0.17), post, x, H / 2, Z0); put("plain", box(0.018, H - 0.5, 0.012), 0x0c0d0e, x - 0.05, H / 2 + 0.2, Z0 - 0.03); put("plain", box(0.018, H - 0.5, 0.012), 0x0c0d0e, x + 0.05, H / 2 + 0.2, Z0 - 0.03); }
    for (const [y, h, d] of [[0.44, 0.07, 0.17], [2.58, 0.06, 0.13], [H - 0.05, 0.10, 0.17]]) put("metal", box(18, h, d), post, 0, y, Z0);
    put("plain", box(18, 0.42, 0.05), 0x232425, 0, 0.21, Z0 - 0.02); put("metal", rbox(18, 0.035, 0.36, 0.008, 2), 0x7b7d7c, 0, 0.475, Z0 + 0.24); put("metal", box(18, 0.05, 0.30), 0x3f4143, 0, 0.03, Z0 + 0.20);
    for (let x = X0 + 1; x < X1; x += 2) { put("art", pic("sill", 1.94, 0.36), 0x8d8f8e, x, 0.255, Z0 + 0.40); put("plain", box(1.5, 0.004, 0.05), 0x111213, x, 0.4945, Z0 + 0.13); }
    shade(X0, 0, Z0 - 0.1, X1, 0.47, Z0 + 0.42);
    const RAIL = { y: 1.03, z: Z0 + 0.62, r: 0.021 }; put("metal", cyl(RAIL.r, RAIL.r, 17.9, 16).rotateZ(1.5708), 0xa2a4a3, 0, RAIL.y, RAIL.z);
    for (let x = X0 + 1; x < X1; x += 2) { put("metal", box(0.016, 1.0, 0.055), 0x6a6d6e, x, 0.51, RAIL.z); put("metal", rbox(0.09, 0.012, 0.13, 0.004, 2), 0x6a6d6e, x, 0.008, RAIL.z); }
    // ---- Two round columns, floor, ceiling, the far side of the room ----
    for (const [x, z] of [[-7.3, -3.9], [7.4, -3.9]]) { put("metal", cyl(0.30, 0.30, H, 28), 0x6f7171, x, H / 2, z); put("metal", cyl(0.315, 0.315, 0.10, 28), 0x3c3e40, x, 0.05, z); put("plain", box(0.004, H, 0.01), 0x1b1c1d, x, H / 2, z + 0.30); shade(x - 0.28, 0, z - 0.28, x + 0.28, H, z + 0.28); block(x - 0.3, z - 0.3, x + 0.3, z + 0.3, H); }
    const nx = LOW ? 40 : 76, nz = LOW ? 28 : 52, fg = new THREE.PlaneGeometry(18.4, 12, nx, nz).rotateX(-1.5708).translate(0, 0, -0.2), fu = fg.attributes.uv; for (let i = 0; i < fu.count; i++) fu.setXY(i, fg.attributes.position.getX(i) / 1.5, fg.attributes.position.getZ(i) / 1.5);
    fg.userData.mapped = true; put("floor", fg, 0x9c978e);
    { const y = H; put("plastic", new THREE.PlaneGeometry(18.4, 12, 12, 8).rotateX(1.5708).translate(0, y, -0.2), 0x34332f); for (let z = Z0 + 0.35; z < Z1; z += 0.35) put("plain", box(18.2, 0.10, 0.03), 0x23231f, 0, y - 0.10, z); put("plain", box(18.4, 0.04, 12), 0x1a1a18, 0, y + 0.05, -0.2); }
    const tubes = []; for (const [i, z] of [-3.4, -0.6, 2.2, 4.6].entries()) for (const [j, x] of [-6.6, -2.2, 2.2, 6.6].entries()) { const dead = !DAY && (i * 5 + j * 3) % 7 < 3; put("plain", box(1.62, 0.07, 0.16), 0x1a1a19, x, H - 0.17, z); put("glow", box(1.50, 0.018, 0.07), dead ? 0x1c1b18 : 0xffe2b4, x, H - 0.212, z); if (!dead) tubes.push([x, z]); }
    put("plastic", box(18.4, H, 0.1), 0x6d695f, 0, H / 2, Z1); put("plain", box(18.4, 0.14, 0.12), 0x232322, 0, 0.07, Z1 - 0.02); wallBox(-9.2, 0, Z1 - 0.05, 9.2, H, Z1 + 0.2);
    put("plain", box(4.3, 2.06, 0.10), 0x111213, -3.2, 2.45, Z1 - 0.10); put("lit", pic("board", 4.16, 1.94), 0xffffff, -3.2, 2.45, Z1 - 0.155, 0, Math.PI);
    for (const s of [-1, 1]) { put("plastic", box(0.1, H, 12), 0x5d5a52, s * 9.15, H / 2, -0.2); wallBox(s > 0 ? 9.1 : -9.3, 0, Z0, s > 0 ? 9.3 : -9.1, H, Z1); put("plain", box(0.10, 2.12, 1.46), 0x141516, s * 9.09, 1.75, 0.2); put("lit", pic("ad", 1.34, 2.0), 0xb9b4a8, s * 9.03, 1.75, 0.2, 0, -s * 1.5708); put("plain", box(0.14, 0.14, 12), 0x232322, s * 9.1, 0.07, -0.2); }
    // the desk nobody is at yet, and the way down to the plane
    at(6.3, 0, 3.55, -0.12); put("plastic", rbox(1.9, 1.04, 0.62, 0.03, 3), 0x5a5750, 0, 0.52, 0); put("metal", rbox(2.0, 0.04, 0.72, 0.01, 2), 0x3a3c3e, 0, 1.06, 0); put("plain", box(0.42, 0.28, 0.03), 0x101112, -0.35, 1.28, 0.10, 0.12); put("plain", box(0.05, 0.12, 0.05), 0x101112, -0.35, 1.13, 0.12); put("glow", new THREE.PlaneGeometry(0.38, 0.235), 0x3c5a6c, -0.35, 1.283, 0.1175, 0.12); put("art", pic("logo", 0.5, 0.25), 0xb9b5a8, 0, 0.62, -0.312, 0, Math.PI); room0(); shade(5.3, 0, 3.2, 7.3, 1.05, 3.9); block(5.3, 3.2, 7.3, 3.95, 1.1);
    put("plain", box(1.0, 1.0, 0.10), 0x15161a, 6.3, 2.75, 3.6); for (const s of [-1, 1]) { put("lit", pic("gate", 0.94, 0.94), 0xe8e2d2, 6.3, 2.75, 3.6 + s * 0.052, 0, s > 0 ? 0 : Math.PI); put("metal", box(0.02, 0.66, 0.02), 0x55575a, 6.3 + s * 0.4, 3.56, 3.6); }
    put("plain", box(1.7, 2.3, 0.06), 0x1b1d1f, 3.6, 1.15, Z1 - 0.07); put("metal", box(0.78, 2.16, 0.03), 0x53585a, 3.18, 1.10, Z1 - 0.11); put("metal", box(0.78, 2.16, 0.03), 0x53585a, 4.02, 1.10, Z1 - 0.11); put("lit", pic("exit", 0.5, 0.24), 0xffffff, 3.6, 2.52, Z1 - 0.10, 0, Math.PI);
    // left where it was put down: a cup, a wet-floor board, the clock
    at(-1.05, 0.494, Z0 + 0.26, 0.4); put("plain", K.loft([[0, 0, 0, 0.026, 0.026], [0, 0.092, 0, 0.038, 0.038], [0, 0.095, 0, 0.040, 0.040], [0, 0.100, 0, 0.039, 0.039], [0, 0.102, 0, 0.030, 0.030]], 18), 0xb9b2a2); put("plain", cyl(0.0335, 0.030, 0.045, 18), 0x5a3a24, 0, 0.050, 0); room0();
    if (DAY) for (const [x, z, h] of [[-8.3, -5.0, 1.0], [8.3, -5.0, 1.1], [-8.4, 4.9, 1.25], [1.7, 5.05, 1.15]]) {   // plants, where the wet-floor board was not
      put("plain", K.loft([[x, 0, z, 0.17, 0.17], [x, 0.02, z, 0.19, 0.19], [x, 0.46, z, 0.25, 0.25], [x, 0.47, z, 0.22, 0.22], [x, 0.42, z, 0.02, 0.02]], 22), 0xf4f4f2);
      for (let i = 0; i < (LOW ? 14 : 24); i++) { const a = i * 2.4, w = 0.18 + 0.5 * (i % 5) / 5, L = h * (0.7 + 0.4 * rnd()); put("cloth", bend(new THREE.PlaneGeometry(0.11, L, 2, 7).translate(0, L / 2, 0), (v) => { const t = v.y / L; v.x *= 0.15 + 1.5 * Math.sin(Math.min(1, t * 0.95 + 0.05) * 3.0); v.z += t * t * w + Math.abs(v.x) * 0.25; v.y -= t * t * w * 0.45; }), [0x4f8a4a, 0x3f7a44, 0x67a058][i % 3], x, 0.42, z, 0, a, 0); }
      block(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 1.0);
    }
    else for (const s of [-1, 1]) put("art", pic("wet", 0.30, 0.56), 0xb9b3a4, 1.95, 0.28, -4.1 + s * 0.09, s * -0.30, s > 0 ? 0 : Math.PI);
    put("plain", cyl(0.19, 0.19, 0.05, 28).rotateX(1.5708), 0x1d1e1f, 0.5, 3.0, Z1 - 0.08); put("art", pic("clock", 0.33, 0.33), 0xd6d0c0, 0.5, 3.0, Z1 - 0.112, 0, Math.PI);
    const floorMat = new THREE.MeshStandardMaterial({ map: tz.map, roughnessMap: tz.roughnessMap, roughness: 1, vertexColors: true, envMapIntensity: 1.5 }); inside.M.floor = floorMat; own.push(floorMat);
    K.build(hall, 0.95, true); delete inside.M.floor; void mats;
    // ---- Rain on it ----
    const pane = rainPane(air, LOW, DAY ? DRY : { film: 0.05, big: 2.4, beads: 0.9 }), pg = new THREE.PlaneGeometry(18, H - 0.5), uv = pg.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 18, uv.getY(i) * (H - 0.5));
    const glass = new THREE.Mesh(pg, pane.m); glass.position.set(0, 0.47 + (H - 0.5) / 2, Z0 - 0.02); glass.renderOrder = 6; glass.userData.noCollide = glass.userData.ssaoSkip = glass.userData.noPick = true; hall.add(glass); pane.u.uLit.value.setRGB(1.0, 0.62, 0.30); pane.u.uSmear.value = DAY ? 0 : 0.6;
    // The room, faintly, in the glass: its tubes and the board, as far behind it as they stand in front.
    const gk = []; if (!DAY) for (const [x, z] of tubes) gk.push(new THREE.BoxGeometry(1.50, 0.02, 0.09).translate(x, H - 0.21, 2 * Z0 - z)); const GH = makeKit(LOW, { glow: new THREE.MeshBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }) }, 3); gk.forEach((g, i) => GH.put("glow", g, 0xffffff)); if (gk.length) GH.build(hall).glow.renderOrder = 5;
    // ---- Light: what's left of the tubes, and a mast outside throwing the window's bars across the floor ----
    add(DAY ? new THREE.HemisphereLight(0xf2f7ff, 0xc9c6c0, LOW ? 1.05 : 1.1) : new THREE.HemisphereLight(0xaab4c4, 0x4a3e32, LOW ? 1.6 : 2.3));
    const bulb = (x, z, I) => { const l = new THREE.PointLight(DAY ? 0xffffff : 0xffd6a0, I, 9, 1.7); l.position.set(x, H - 1.45, z); l._lowKept = true; hall.add(l); return l; }, T0 = DAY ? 2 : LOW ? 13 : 20, tubeA = bulb(-2.2, 1.6, T0), tubeB = bulb(4.4, 1.0, T0);
    const mast = new THREE.SpotLight(DAY ? 0xfff0d8 : 0xffbf80, DAY ? 3000 : 2100, 60, 0.50, 0.4, 2); mast.position.set(-13, 12.5, -20); mast.target.position.set(0.5, 1.2, -4.5); hall.add(mast, mast.target); mast.castShadow = true; mast.shadow.mapSize.set(LOW ? 512 : 2048, LOW ? 512 : 2048); mast.shadow.camera.near = 12; mast.shadow.camera.far = 44; mast.shadow.bias = -0.0008;
    const env = DAY ? dimEnvironment(r, (c, x, y, z) => { const win = z < -0.35 && Math.abs(x) < 0.93 && y > -0.18 && y < 0.62 ? 1 : 0, v = y > 0.5 ? 0.42 : y < -0.2 ? 0.26 : 0.32; c[0] = v + win * 0.35; c[1] = v + win * 0.6; c[2] = v + win * 0.85; }) : dimEnvironment(r, (c, x, y, z) => { const win = z < -0.35 && Math.abs(x) < 0.93 && y > -0.18 && y < 0.62 ? 1 : 0, t = y > 0.5 && z > -0.3 ? 0.35 * Math.exp(-Math.pow(Math.sin(z * 9) / 0.25, 2)) : 0, g = win * (0.10 + 0.22 * Math.exp(-Math.abs(y - 0.05) * 9)); c[0] = 0.018 + g * 1.15 + t; c[1] = 0.017 + g + t * 0.84; c[2] = 0.017 + g * 1.05 + t * 0.6; });
    if (env) own.push({ dispose() { env.dispose(); env.src.dispose(); } });
    // ---- The field ----
    const field = buildAirport(air, LOW, { wet: DAY ? 0 : 1, terminal: false, runX: -62, taxiX: -112, planes: LOW ? [0, 70, -140] : [0, 70, 140, -140, -210], mover: true }); field.group.matrixAutoUpdate = false; add(field.group); own.push(field);
    sky("uSkyTop", 0.034, 0.042, 0.058); sky("uSkyHor", 0.115, 0.112, 0.118); sky("uSkyLow", 0.030, 0.030, 0.033); sky("uGlow", 0.120, 0.060, 0.026); U.uGlowDir.value.set(0.9, 0, -0.45).normalize(); U.uFogD.value = 0.00080; U.uBase.value = 88; sky("uAmb", 0.090, 0.098, 0.118); sky("uGnd", 0.050, 0.044, 0.036); sky("uFog", 0.10, 0.10, 0.11);
    const frame = add(new THREE.Object3D()); frame.updateMatrixWorld(true); M.copy(new THREE.Matrix4().makeRotationY(1.5708).setPosition(OX, -1 - UPSTAIRS, Z0 - 215)).invert();
    field.setLamps(-205, -OX, 1.0);
    const dep = departures(field, { from: 640, v0: 38, acc: 2.6, lift: 62, away: { x: 1, y: 0.6, z: Z0 - 0.4 } });
    // ---- Watching one ----
    let tracking = false, sawT = 0, upT = 0, offRail = false, hurry = false, flick = 0, fov0 = null, fovMode = null;
    dep.lifted = () => { sawT = upT = 0; if (coach.engaged) { sig("drop", 6); coach.pulse(0.30, "event", lastDist); } };
    dep.vanished = () => {
      experiment("plane.up"); const saw = upT > 0 && sawT / upT > 0.5;
      if (saw && coach.engaged) { if (offRail && coach.dareOpen) coach.dareDone(); coach.goalDone("fWatch"); coach.note("watched"); }
      tracking = false; aim = null; offRail = false; dep.next = coach.goalOpen("fWatch") || coach.goalOpen("read") || coach.dareOpen ? 7 : 14;
    };
    const dist = (c) => Math.max(0, c.position.z - (Z0 + 0.98));
    return {
      env, field, dep, solids, bounds: { minX: X0 + 0.7, maxX: X1 - 0.7, minZ: Z0 + 0.96, maxZ: Z1 - 0.6 },
      controls: { initialPos: [0.35, 0, 3.6], initialYaw: 0.05, initialPitch: -0.02, tpShoulder: 0.45, tpDistance: 2.4, tpHeight: 0.1 },
      lantern: { x: 1.15, y: -1 + 0.494, z: Z0 + 0.25, mount: "ground", ry: 0.5, scale: 0.85, maxI: 0.8, kindleAt: "end" },
      act(cmd) {
        if (cmd !== "watch") return; tracking = true; if (coach.dareOpen) offRail = true;
        if (!dep.on) dep.next = Math.min(dep.next, 0.8); else if (dep.up && dep.y > 45) { tracking = true; }
        lookAt(() => (dep.on ? toward(dep.at) : { yaw: -0.9, pitch: 0.01 }), 60, 2.4);
      },
      step(c, d) {
        syncMap(frame, field); dep.step(d);
        lastDist = dist(c); const near = lastDist < 1.9;
        if (near && !hurry) { hurry = true; if (!dep.on) dep.next = Math.min(dep.next, 1.5); }
        if (dep.on && dep.up) { camera.getWorldDirection(v0); v1.copy(dep.at).sub(camera.position).normalize(); upT += d; if (v0.dot(v1) > 0.86) sawT += d; if (dep.wheels > 5.2 && !dep.faded) { dep.faded = true; if (coach.engaged) { coach.note("noises"); sig("quiet", 6); } } } else dep.faded = false;
        // watching something go, the rest of the view falls away
        if (fov0 == null || fovMode !== c.cameraMode) { fov0 = camera.fov; fovMode = c.cameraMode; }
        const far = dep.on && tracking && aim ? clamp(1.12 - dep.at.distanceTo(camera.position) / 760, 0.36, 1) : 1, wantF = fov0 * far; if (Math.abs(camera.fov - wantF) > 0.03) { camera.fov += (wantF - camera.fov) * Math.min(1, d * 1.6); camera.updateProjectionMatrix(); }
        // one of the parked ones trying its flaps
        if (near && (parkedAt -= d) < 0) { parkedAt = 19 + Math.random() * 9; if (coach.goalOpen("read") || !window.__rungHoldComplete) { snd("flaps", { x: 6, y: 0.4, z: Z0 - 1 }, 1.1); coach.note("noises"); coach.pulse(0.10, "noise", lastDist); later(0.7, () => sig("whine", 5)); } }
        // a tube that can't make up its mind: two soft dips in most of a second,
        // never the ten hard flashes a second it once gave; none if lights are held
        if (DAY) { /* every tube works */ } else if (flick > 0) { flick -= d; tubeA.intensity = T0 * (flick <= 0 || steadyLight() ? 1 : 1 - 0.45 * Math.pow(Math.sin(flick / 0.9 * 6.2832), 2)); } else if (!steadyLight() && Math.random() < d * 0.06) flick = 0.9;
      },
      hands(c, hands) {
        const yw = c.yaw - Math.round(c.yaw / 6.2832) * 6.2832, both = Math.abs(yw) < 0.95;
        if (lastDist < 0.34 && Math.abs(yw) < 2.0 && !offRail) { v1.set(c.position.x - (both ? 0 : Math.sign(yw) * 0.20), -1 + RAIL.y, RAIL.z); hands.setReachTarget(v1, { hand: both ? "both" : yw > 0 ? "right" : "left", grip: "wrap", radius: RAIL.r, axis: ALONG, spread: both ? 0.24 : 0, maxReach: 0.78 }); } else hands.clearReachTarget();
      },
    };
  }
  let parkedAt = 11;

  // ------------------------------------------------------------ The aisle
  // In at the back, off the bridge, and fourteen rows up a tube with people
  // down both sides of it. Then your seat, by the window.
  function aislePlace() {
    const plane = add(new THREE.Group()); plane.position.set(0, -1, 0); plane.updateMatrixWorld(true);
    const from = LOW ? 8 : 4, DZ = 13.35, HW = 0.46, solids = [], K0 = 11.68, ZB = 14.95;
    const block = (x0, z0, x1, z1, h = 1.2, y = 0, col = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, z1 - z0)); m.position.set((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2); m.visible = false; m.userData.noPick = m.userData.noCollide = true; plane.add(m); solids.push(m); if (col) colliders.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }); return m; }, colliders = [];
    const rnd = (() => { let s = 5; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })(), people = []; for (let row = from; row <= 28; row++) for (const seat of [-3, -2, -1, 1, 2, 3]) { if (row === 14 && seat < 0) continue; if (row === 13 && seat === -3) continue; if (rnd() < (LOW ? 0.22 : 0.36)) people.push([row, seat, {}]); }
    buildCabin(plane, inside, LOW, { from, to: 28, light: DAY ? 0xffffff : 0xffe0b0, winPhase: -0.12, mine: { tray: false }, back: false, open: [[1, 9], [-1, 13], [1, 17]], people, skipBay: [DZ - 0.62, DZ + 0.62], extra(K) {
      const { put, box, rbox, cyl, bend, shade, at, room0, tube } = K;
      // ---- the back of the cabin: two closets, the galley, the open door ----
      for (const s of [-1, 1]) { put("plastic", rbox(1.34, 2.16, 0.05, 0.01, 2), 0x716d63, s * 1.075, 1.08, K0); put("metal", box(0.035, 2.10, 0.07), 0x7f8281, s * 0.405, 1.05, K0); put("art", pic("placard", 0.10, 0.13), 0xb9b5a8, s * 0.58, 1.52, K0 + 0.03); }
      put("plastic", rbox(0.84, 0.24, 0.05, 0.01, 2), 0x6f6c63, 0, 2.10, K0);
      put("carpet", new THREE.PlaneGeometry(3.5, ZB - K0, 8, 8).rotateX(-1.5708), 0x55585e, 0, 0, (K0 + ZB) / 2); put("vinyl", box(3.4, 0.006, 1.5), 0x6b6a66, 0, 0.002, ZB - 0.95);
      put("plastic", new THREE.PlaneGeometry(3.5, ZB - K0).rotateX(1.5708), 0x7f7b70, 0, 2.16, (K0 + ZB) / 2); put("glow", box(1.0, 0.014, 0.12), 0xfff0d6, -0.2, 2.150, 13.1); put("plain", box(1.12, 0.012, 0.20), 0x2a2a28, -0.2, 2.156, 13.1);
      put("metal", box(2.4, 2.16, 0.05), 0x6a6d6e, 0.45, 1.08, ZB); for (let i = 0; i < 5; i++) { put("art", pic("cart", 0.30, 0.76), 0xa8aaa9, -0.42 + i * 0.34, 0.46, ZB - 0.03, 0, Math.PI); put("metal", rbox(0.31, 0.34, 0.03, 0.008, 2), 0x7a7d7d, -0.42 + i * 0.34, 1.62, ZB - 0.04); put("plain", box(0.09, 0.02, 0.02), 0x1f2021, -0.42 + i * 0.34, 1.54, ZB - 0.065); } put("metal", rbox(1.9, 0.04, 0.42, 0.01, 2), 0x9a9c9b, 0.25, 0.90, ZB - 0.21); put("glow", box(1.4, 0.012, 0.03), 0xffe6bc, 0.25, 1.42, ZB - 0.20); put("plain", rbox(0.13, 0.24, 0.13, 0.03, 3), 0x17181a, 0.72, 1.04, ZB - 0.2); put("metal", cyl(0.035, 0.030, 0.16, 14), 0xa9abaa, 0.35, 1.0, ZB - 0.18);
      // far side: the other door, shut, with its big handle and its yellow strap
      put("plastic", box(0.05, 2.16, ZB - K0), 0x7b776c, 1.72, 1.08, (K0 + ZB) / 2); put("plastic", rbox(0.10, 1.88, 0.92, 0.04, 3), 0x8f8b80, 1.66, 0.96, DZ); for (const [y, z, h, w] of [[0.96, DZ - 0.475, 1.90, 0.012], [0.96, DZ + 0.475, 1.90, 0.012], [1.915, DZ, 0.012, 0.95]]) put("plain", box(0.02, h, w), 0x141413, 1.69, y, z);
      put("plain", rbox(0.02, 0.19, 0.13, 0.03, 3), 0x090b0e, 1.605, 1.56, DZ + 0.02); put("plastic", rbox(0.05, 0.22, 0.34, 0.03, 3), 0x7c786d, 1.605, 1.19, DZ - 0.16); put("metal", rbox(0.035, 0.045, 0.30, 0.015, 3), 0xaeb0af, 1.565, 1.17, DZ - 0.10, 0.5); put("plain", box(0.004, 0.028, 0.30), 0xa03a22, 1.606, 1.36, DZ - 0.12); put("art", pic("placard", 0.14, 0.18), 0xb9b5a8, 1.605, 1.18, DZ + 0.24, 0, -1.5708); put("metal", tube([[1.62, 0.86, DZ + 0.34], [1.55, 0.86, DZ + 0.34], [1.55, 1.42, DZ + 0.34], [1.62, 1.42, DZ + 0.34]], 0.014, 14, 8), 0x9a9c9b);
      put("plastic", rbox(0.22, 0.44, 0.88, 0.07, 4), 0x7f7b70, 1.58, 0.27, DZ); put("lit", pic("exit", 0.30, 0.14), 0xffffff, 1.60, 2.03, DZ, 0, -1.5708);
      for (const [a, b] of [[K0, DZ - HW], [DZ + HW, ZB]]) put("plastic", box(0.16, 2.16, b - a), 0x7b776c, -1.72, 1.08, (a + b) / 2); put("plastic", box(0.16, 0.26, HW * 2 + 0.1), 0x6b675d, -1.72, 2.05, DZ);
      // ---- the doorway: a frame as thick as your hand is long, a sill, the gap ----
      for (const s of [-1, 1]) { put("metal", rbox(0.23, 1.92, 0.045, 0.012, 2), 0x9a9d9c, -1.83, 0.96, DZ + s * HW); put("plain", box(0.03, 1.90, 0.03), 0x101112, -1.90, 0.95, DZ + s * (HW - 0.03)); } put("metal", rbox(0.23, 0.05, HW * 2, 0.012, 2), 0x9a9d9c, -1.83, 1.935, DZ); put("metal", box(0.25, 0.022, HW * 2), 0xa7a9a8, -1.82, 0.004, DZ); for (let i = 0; i < 6; i++) put("plain", box(0.012, 0.004, HW * 1.9), 0x3b3d3e, -1.92 + i * 0.035, 0.0165, DZ); put("plain", box(0.03, 0.004, HW * 1.96), 0xc29a2a, -1.70, 0.016, DZ);
      // the door itself, swung out and forward, a hand's breadth thick
      put("plastic", rbox(0.13, 1.88, 0.90, 0.05, 4), 0xb3b0a8, -2.08, 0.97, DZ - HW - 0.50, 0, 0.05); put("plain", rbox(0.02, 0.19, 0.13, 0.03, 3), 0x0a0c0f, -2.145, 1.52, DZ - HW - 0.50, 0, 0.05); put("plain", box(0.006, 0.05, 0.80), 0x24324a, -2.147, 1.18, DZ - HW - 0.50, 0, 0.05); put("metal", rbox(0.02, 0.09, 0.24, 0.01, 2), 0x85888a, -2.146, 1.02, DZ - HW - 0.42, 0, 0.05); put("metal", rbox(0.05, 0.10, 0.52, 0.02, 3), 0x7b7d7c, -2.0, 1.02, DZ - HW - 0.30, 0, 0.2); put("plain", box(0.004, 0.05, 0.5), 0xa3341f, -2.012, 1.30, DZ - HW - 0.5, 0, 0.05); put("metal", tube([[-1.90, 1.35, DZ - HW], [-1.98, 1.35, DZ - HW - 0.05], [-2.06, 1.35, DZ - HW - 0.20]], 0.030, 10, 8), 0x8a8d8d);
      // the plane's skin either side of it, wet
      for (const [a, b] of [[DZ - 1.9, DZ - HW - 0.02], [DZ + HW + 0.02, DZ + 1.6]]) { put("plastic", box(0.02, 2.7, b - a), 0xd6d5d0, -1.945, 0.95, (a + b) / 2); put("plain", box(0.004, 0.05, b - a), 0x24324a, -1.957, 1.18, (a + b) / 2); for (let y = 0.1; y < 2.3; y += 0.055) for (const q of [a + 0.05, b - 0.05]) if (!LOW) put("metal", box(0.003, 0.008, 0.008), 0x8a8c8b, -1.957, y, q); } put("plastic", box(0.02, 0.5, 1.0), 0xd6d5d0, -1.945, 2.15, DZ); put("plastic", box(0.02, 0.5, 1.0), 0xaaa9a4, -1.95, -0.27, DZ); put("art", pic("placard", 0.16, 0.20), 0xb9b5a8, -1.958, 1.50, DZ + 0.66, 0, -1.5708);
      // ---- the bridge: ribbed tin, a cold strip light, a rubber hood ----
      const A0 = -8.6, A1 = -1.985, W0 = DZ - 0.98, W1 = DZ + 0.98; put("vinyl", box(A1 - A0, 0.05, W1 - W0), 0x3c3c3e, (A0 + A1) / 2, -0.028, DZ); put("metal", box(0.09, 0.02, W1 - W0), 0x8c8e8d, A1 - 0.045, 0.002, DZ); put("plain", box(0.05, 0.004, W1 - W0), 0xb98f22, A1 - 0.13, 0.013, DZ);
      for (const [z, s] of [[W0, 1], [W1, -1]]) { for (let x = A0; x < A1 - 0.9; x += 0.30) { put("plastic", box(0.29, 2.3, 0.03), 0x868c88, x + 0.15, 1.15, z); put("plastic", box(0.05, 2.3, 0.05), 0x6d726f, x, 1.15, z + s * 0.02); } put("metal", cyl(0.018, 0.018, A1 - A0 - 1.1, 10).rotateZ(1.5708), 0x9b9d9c, (A0 + A1) / 2 - 0.45, 0.98, z + s * 0.08); put("plain", box(A1 - A0, 0.16, 0.05), 0x232425, (A0 + A1) / 2, 0.08, z + s * 0.02); }
      put("art", pic("ad", 1.0, 1.5), 0x9a958a, -5.2, 1.28, W0 + 0.05); put("plain", box(1.08, 1.58, 0.02), 0x1b1c1d, -5.2, 1.28, W0 + 0.035);
      put("plastic", box(A1 - A0, 0.05, W1 - W0), 0x5b5954, (A0 + A1) / 2, 2.32, DZ); for (let x = A0 + 0.9; x < A1 - 0.6; x += 2.0) { const dead = !DAY && x > -6.2 && x < -5; put("plain", box(1.30, 0.05, 0.16), 0x1c1d1d, x, 2.285, DZ + 0.3); put("glow", box(1.16, 0.014, 0.07), dead ? 0x1a1b1a : 0xe6f0ea, x, 2.256, DZ + 0.3); }
      for (let i = 0; i < 6; i++) { const x = A1 - 0.80 + i * 0.145, q = i % 2 ? 0.07 : 0; for (const s of [-1, 1]) put("plain", box(0.10, 2.36, 0.08), 0x1a1b1c, x, 1.15, DZ + s * (0.95 - q)); put("plain", box(0.10, 0.10, 1.9), 0x1a1b1c, x, 2.24 - q, DZ); }
      put("metal", box(0.05, 2.3, 2.0), 0x4d4f4f, A0, 1.15, DZ); put("plain", box(0.02, 2.1, 1.3), 0x141516, A0 + 0.03, 1.05, DZ); put("lit", pic("exit", 0.4, 0.2), 0xffffff, A0 + 0.05, 2.0, DZ, 0, 1.5708);
      shade(-1.0, 0, ZB - 0.5, 1.3, 0.9, ZB); room0(); void cyl; void bend; void at;
    } });
    // Where you can't walk.
    const zf = rowZ(from) - 0.7; for (const s of [-1, 1]) { const a = s > 0 ? 0.355 : -1.72, b = s > 0 ? 1.72 : -0.355; block(a, zf, b, K0 + 0.03, 1.24); block(s > 0 ? 0.64 : -1.72, zf, s > 0 ? 1.72 : -0.64, K0, 0.6, 1.6, false); }
    block(-0.9, ZB - 0.45, 1.6, ZB + 0.1, 2.2).userData.noCollide = false;   // one the engine finds by itself, so it asks for the rest
    // The aircraft's skin on both sides of its door, and the wall round it.
    block(1.45, K0, 1.8, ZB, 2.2); block(-1.95, K0, -1.60, DZ - HW, 2.2); block(-1.95, DZ + HW, -1.60, ZB, 2.2); block(-1.80, ZB - 0.1, -0.9, ZB + 0.1, 2.2);
    block(-8.7, DZ - 1.2, -1.9, DZ - 0.90, 2.3); block(-8.7, DZ + 0.90, -1.9, DZ + 1.2, 2.3); block(-8.9, DZ - 1.2, -8.5, DZ + 1.2, 2.3); block(-8.7, DZ - 1.2, 1.8, DZ + 1.2, 0.2, 2.2, false); block(-0.6, zf, 0.6, K0, 0.2, 2.18, false);
    // ---- Your window, a pane like the others but with weather on it ----
    const px = -(wallX(1.05) + 0.079), pane = rainPane(air, LOW, DAY ? DRY : { film: 0.035, beads: 1 }), W2 = WIN.hw * 2.15, H2 = WIN.hh * 2.12, pg = new THREE.PlaneGeometry(W2, H2).rotateY(1.5708), uv = pg.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * W2, uv.getY(i) * H2);
    const glass = new THREE.Mesh(pg, pane.m); glass.position.set(px, WIN.y, -0.12); glass.renderOrder = 6; glass.userData.noCollide = glass.userData.ssaoSkip = true; plane.add(glass); pane.u.uLit.value.setRGB(1, 0.55, 0.22); pane.u.uSmear.value = DAY ? 0 : 1;
    // ---- Light ----
    const HI = LOW ? 1 : 1.35; add(DAY ? new THREE.HemisphereLight(0xf4f8ff, 0xc0c4ca, LOW ? 1.2 : 1.25) : new THREE.HemisphereLight(0xb9bcc2, 0x4a4138, 1.6 * HI)); const lamp = (hex, I, x, y, z, D, keep = true) => { const l = new THREE.PointLight(DAY ? 0xffffff : hex, I * HI * (DAY ? 0.3 : 1), D, 1.6); l.position.set(x, y, z); l._lowKept = keep; plane.add(l); return l; };
    lamp(0xffe0b4, 5.5, 0, 1.98, 8.6, 7); lamp(0xffe0b4, 5.5, 0, 1.98, 1.4, 7); const front = lamp(0xffe0b4, 5, 0, 1.98, -3.9, 7, false), cold = lamp(0xdfeee8, 5.5, -4.4, 1.9, DZ, 6), entry = lamp(0xffeccf, 3.6, -0.7, 1.75, 13.2, 4.2); void front; void cold; void entry;
    const env = DAY ? dimEnvironment(r, (c, x, y) => { const v = y > 0.5 ? 0.55 : y < -0.3 ? 0.20 : 0.34; c[0] = v; c[1] = v; c[2] = v * 1.03; }) : dimEnvironment(r, (c, x, y) => { const s = y > 0.55 ? 0.9 * Math.exp(-Math.pow((Math.abs(x) - 0.42) / 0.10, 2)) : 0, v = y > 0.4 ? 0.10 : y < -0.3 ? 0.02 : 0.05; c[0] = v + s; c[1] = v * 0.96 + s * 0.88; c[2] = v * 0.88 + s * 0.70; }); if (env) own.push({ dispose() { env.dispose(); env.src.dispose(); } });
    // ---- Outside: the apron she is parked on ----
    const wingObj = buildOwnWing(air, LOW); plane.add(wingObj.group); wingObj.set(0, -0.2);
    const field = buildAirport(air, LOW, { wet: DAY ? 0 : 1, planes: LOW ? [70] : [70, 140, -70] }); field.group.matrixAutoUpdate = false; add(field.group); own.push(field); field.setLamps(-190, 40, 1.1);
    sky("uSkyTop", 0.014, 0.018, 0.026); sky("uSkyHor", 0.055, 0.052, 0.056); sky("uSkyLow", 0.016, 0.016, 0.018); sky("uGlow", 0.095, 0.048, 0.020); U.uGlowDir.value.set(1, 0, -0.2).normalize(); U.uFogD.value = 0.0008; sky("uAmb", 0.050, 0.055, 0.068); sky("uGnd", 0.040, 0.034, 0.026); sky("uFlashCol", 0.6, 0.7, 0.9);
    M.makeRotationY(1.5708).setPosition(-187, 2.10, 0);
    // ---- One of the crew, up the front, shutting a locker ----
    const crewFig = LOW ? null : (() => { try { const f = buildAvatarFigure({ bodyType: "woman", skinHex: "#c08d6c", hairHex: "#1d1512", shirtHex: "#1f2c46", hairStyle: "bun", topStyle: "shirt" }, "idle"), g = f.userData.rig; f.position.set(0.02, 0, rowZ(from + 3) + 0.1); f.rotation.y = Math.PI * 0.80; f.traverse((o) => { if (o.isMesh) { o.userData.noCollide = o.userData.noPick = true; o.frustumCulled = false; } }); plane.add(f); block(-0.36, zf - 0.5, 0.36, rowZ(from + 3) + 0.4, 1.7, 0); return { f, g }; } catch { return null; } })();
    // ---- You, once you're in it ----
    const you = sitter(plane, -1.46, 0); you.group.visible = false;
    let state = "walk", k = 0, start = { x: 0, z: 0 }, keepCol = null, visitedBack = false, satOnce = false, turnedIn = false, fromTp = false, out = 0, next = 5, turnN = 0, wasInside = false;
    const EYE = [-1.46, 1.185, -0.035], AISLE = { minX: -8.2, maxX: 1.3, minZ: LOW ? rowZ(from) - 0.35 : rowZ(from + 3) + 0.8, maxZ: ZB - 0.8 }, atRow = (c) => Math.abs(c.position.x) < 0.5 && Math.abs(c.position.z + 0.02) < 1.05;
    const winAt = () => { v1.set(px, WIN.y - 1, -0.14); const w = toward(v1); return { yaw: w.yaw, pitch: w.pitch * 0.4 }; };
    function sitDown(c) {
      if (state !== "walk" || !atRow(c)) { if (state === "walk") coach.teach("rowFar", T("dc.f.tRow", "Row 14 is up ahead. The lantern is on the seat next to yours."), 3800, true); return; }
      fromTp = c.cameraMode === "tp"; if (fromTp) c.setCameraMode("fp"); c._cameraModeLocked = "fp";   // no room behind a window seat for a camera
      state = "down"; k = 0; start = { x: c.position.x, z: c.position.z }; keepCol = c._staticColliders; c._staticColliders = null; c.opts.speed = 0; later(1.5, () => { snd("belt_click", { x: -1.4, y: -0.4, z: 0 }); coach.note("noises"); coach.pulse(0.22, "event", lastDist); }); snd("coat");
      lookAt(() => ({ yaw: tall() ? 1.32 : 1.0, pitch: -0.10 }), 2.6, 2.6);
    }
    function getUp(c) { if (state !== "sat") return; state = "up"; k = 1; snd("coat"); lookAt(() => ({ yaw: coach.dareOpen && !visitedBack ? Math.PI : 0, pitch: -0.05 }), 2.0, 2.4); void c; }
    return {
      env, field, solids, colliders, bounds: AISLE, cameraFar: 3000,
      controls: { initialPos: [-6.6, 0, DZ], initialYaw: -Math.PI / 2, initialPitch: -0.03, tpShoulder: 0.26, tpDistance: 1.7, tpHeight: 0.06 },
      lantern: { x: -0.995, y: -1 + 0.485, z: -0.02, mount: "ground", ry: 0.6, scale: 0.62, maxI: 0.6, kindleAt: "end" },
      get seated() { return state === "sat"; }, nearSeat: () => controlsRef && (state === "sat" || (state === "walk" && atRow(controlsRef))),
      act(cmd) { if (cmd !== "sit" || !controlsRef) return; if (state === "sat") getUp(controlsRef); else sitDown(controlsRef); },
      label: () => (state === "sat" ? T("cmd.f.up", "Get up") : T("cmd.f.sit", "Take your seat")),
      step(c, d) {
        c.bodyRadius = 0.24; stepBody(d); syncMap(plane, field);
        // One step in, the aisle is on your left: the head goes that way by itself.
        if (!turnedIn && state === "walk" && c.position.x > -0.62) { turnedIn = true; if (Math.sin(c.yaw) < -0.5) lookAt(() => ({ yaw: 0, pitch: -0.04 }), 2.2, 4.2); } mastBeam(field, plane, 1);
        const f = (clock * 0.78) % 1, fl = Math.max(0, 1 - Math.abs(f - 0.05) * 30, 1 - Math.abs(f - 0.16) * 30); U.uFlash.value = 0; void fl;
        // in and out of the seat
        if (state === "down" || state === "up") {
          k = clamp(k + d / 1.7 * (state === "down" ? 1 : -1), 0, 1); const a = smooth(0, 0.62, k), b = smooth(0.34, 1, k);
          c.position.x = mix(state === "down" ? start.x : 0, EYE[0], a); c.position.z = mix(start.z, EYE[2], smooth(0, 0.4, k)); c.setEyeDrop(0.435 * b); c._vel?.set?.(0, 0, 0);
          if (k >= 1) { state = "sat"; if (!satOnce) { satOnce = true; coach.goalDone("fSeat"); } else if (visitedBack) coach.dareDone(); }
          if (k <= 0) { state = "walk"; c._staticColliders = keepCol; c.opts.speed = 1.1; c.position.x = 0; c.setEyeDrop(0); c._cameraModeLocked = undefined; if (fromTp) c.setCameraMode("tp"); }
        }
        const sit = state !== "walk"; Object.assign(c.opts.bounds, sit ? { minX: c.position.x, maxX: c.position.x, minZ: c.position.z, maxZ: c.position.z } : AISLE);
        if (state === "sat") { out = c.hasMoveInput() ? out + d : 0; if (out > 0.45) getUp(c); }
        const show = k > 0.5; you.group.visible = show; if (show) { you.headless(c.tpBlend < 0.35); you.hands(d, coach.alarm > 34 ? 0 : 0.0, coach.alarm > 45 ? 1 : 0.3); }
        // where you are
        const z = c.position.z, x = c.position.x, inPlane = x > -1.7; if (sit) lastDist = 0.5; else lastDist = inPlane ? 0.8 : 1.3 + Math.max(0, -1.9 - x);
        if (inPlane && !wasInside) { wasInside = true; next = Math.min(next, 4); } if (coach.dareOpen && !sit && z > rowZ(28) - 0.2) visitedBack = true;
        if (coach.engaged && inPlane && (next -= d) < 0 && (coach.goalOpen("read") || !window.__rungHoldComplete)) {
          next = 10 + Math.random() * 4; const n = turnN++ % 2;
          if (n === 0) { snd("chime", { x: 0, y: 1.1, z: z - 3 }); coach.note("noises"); coach.pulse(0.14, "noise", lastDist); later(0.8, () => sig("chime", 6)); }
          else { snd("flaps", { x: -3, y: -0.6, z: 1 }, 1.2); coach.note("noises"); coach.pulse(0.18, "noise", lastDist); later(1, () => sig("whine", 6)); }
        }
        if (sit && state === "sat" && coach.alarm > 26 && !handsSaid && clock > handsAt) { if (coach.goalOpen("read")) { sig("hands", 4); handsSaid = true; } }
        // up on her toes, both hands to the locker's edge; then the next one
        if (crewFig) { const g = crewFig.g, w = Math.sin(clock * 0.9) * 0.05, L2 = 0.5 + 0.5 * Math.sin(clock * 0.31), up = 0.35 + 0.65 * smooth(0.25, 0.6, L2); crewFig.f.userData.animate?.(clock); for (const q of g.arms) { q.root.rotation.set(-2.35 * up - w, 0, q.side * 0.16); q.elbow.rotation.set(-0.55 - 0.5 * (1 - up), 0, 0); } }
      },
      after(c) { const show = k > 0.5 || (state !== "walk" && c.tpBlend < 0.2 && k > 0.12), b = active?.body, h = active?.hands; if (b?.group && show) b.group.visible = false; else if (b?.group && !show && !b.group.visible && c.tpBlend > 0.3) b.group.visible = true; if (h?.group && show) h.group.visible = false; if (b && !show && wasShown) { b.group.visible = true; } wasShown = show; },
      winAt,
    };
  }
  let handsSaid = false, handsAt = 0, wasShown = false;

  // ------------------------------------------------------------ What happens
  // The seat's three flights, told as the crew would hear them.
  function seatScript(P) {
    const F = P.fly, loud = { eng: null, roll: null }, bin = (z = -2) => P.at(0.7, 1.9, z), wing = () => P.at(-3, 0.2, -1), front = () => P.at(-1.2, 1.0, -7), over = () => P.at(0, 2.0, -1);
    const chime = (k = 1) => { noise("chime", over(), k); coach.pulse(0.14, "noise", lastDist); later(0.8, () => sig("chime", 7)); };
    const flaps = (to, secs = 7) => { noise("flaps", wing(), 1.2); flapTo = to; flapRate = Math.abs(to - F.flap) / secs; coach.pulse(0.18, "noise", lastDist); later(1.2, () => sig("whine", 7)); };
    const rough = (k, secs) => { bump(k, secs); noise("cabin_rattle", bin(-1 - Math.random() * 3), 0.55 + k * 0.7); coach.note("bumps"); coach.pulse(0.16 + k * 0.26, "bump", lastDist); try { window.PhobiaFX?.haptic?.(k > 0.7 ? 30 : 15); } catch {} };
    const readOpen = () => coach.goalOpen("read"), busy = () => !window.__rungHoldComplete || readOpen() || coach.dareOpen;
    let flapTo = F.flap, flapRate = 0.1, openT = 0, looseT = 0, looseMark = 0, held = false, winT = 0, cupT = 0, cupWatch = 0, next = 0, turnN = 0, dareDrop = 0, bankTo = 0, handsT = 9, phase = 0, dep = null;
    const flight = rung === 2 ? taxi() : rung === 3 ? takeoff() : cruise();
    // ---- 2: the taxi ----
    function taxi() {
      const R = 22.5, L = 567, LEN = 2 * L + 2 * Math.PI * R; let s = 283.5 - F.z, going = 0; dep = departures(P.field, { from: 640, v0: 40, acc: 2.6, away: { x: -0.8, y: 0.5, z: 0 } }); dep.next = 74; U.uBase.value = 95;
      queue.push({ at: 1.6, fn() { noise("cabin_door", front()); jolts.push({ t0: clock, secs: 0.9, k: 0.7, f: 2.4, s: 1, side: 0.2 }); coach.pulse(0.24, "event", lastDist); } }, { at: 5.0, fn() { noise("belt_click", P.at(-1.4, 0.5, -0.1)); } },
        { at: 8.0, fn() { loud.eng = motor("jet_power", 9999, 0.07, P.at(-1.2, 0.2, -1)); noise(null, null, 1, "engine"); shake.buzz = 0.10; humming.add("air"); } }, { at: 12.5, fn: () => chime() },
        { at: 16.0, fn() { going = 1; loud.roll = motor("taxi_roll", 9999, 0.20, P.at(-1, 0, -1)); later(1.0, () => { noise(null, null, 1, "roll"); sig("press", 5); coach.pulse(0.22, "event", lastDist); }); } }, { at: 24.0, fn: () => flaps(0.45, 8) });
      next = 36;
      return (d) => {
        const v = going ? 7.6 : 0, a = clamp((v - F.v) * 0.8, -1.4, 1.5); F.v = Math.max(0, F.v + a * d); shake.push = a * 0.8; shake.sway = 0.10 + F.v * 0.035; shake.buzz = 0.10 + F.v * 0.022; s = (s + F.v * d) % LEN; dep.step(d);
        let turn = 0;
        if (s < L) { F.x = -140; F.z = 283.5 - s; F.head = 0; } else if (s < L + Math.PI * R) { const q = (s - L) / R; F.x = -117.5 - Math.cos(q) * R; F.z = -283.5 - Math.sin(q) * R; F.head = -q; turn = 1; } else if (s < 2 * L + Math.PI * R) { F.x = -95; F.z = -283.5 + s - L - Math.PI * R; F.head = -Math.PI; } else { const q = (s - 2 * L - Math.PI * R) / R; F.x = -117.5 + Math.cos(q) * R; F.z = 283.5 + Math.sin(q) * R; F.head = -Math.PI - q; turn = 1; }
        F.bank += (turn * 0.012 - F.bank) * Math.min(1, d);
        if (clock > next && busy()) { next = clock + 11 + Math.random() * 4; const n = turnN++ % 4; if (n === 0) { rough(0.22, 1.0); } else if (n === 1) chime(); else if (n === 2) flaps(F.flap > 0.3 ? 0.2 : 0.45, 5); else { going = 0; later(3.5, () => { going = 1; later(0.8, () => { coach.pulse(0.16, "event", lastDist); sig("press", 5); }); }); } }
      };
    }
    // ---- 3: the take-off ----
    function takeoff() {
      const T0 = 4.6; F.v = 9; let tk = -1, up = -1, vs = 0, cloud = 0, cloudTo = 0, thrust = 0, said = 0; shake.buzz = 0.16; loud.eng = motor("jet_power", 9999, 0.06, P.at(-1.2, 0.2, -1)); humming.add("air");
      loud.roll = motor("taxi_roll", 9999, 0.16, P.at(-1, 0, -1)); queue.push({ at: 1.8, fn: () => chime(1.1) }, { at: T0, fn() { tk = 0; loud.eng.stop(); loud.eng = motor("jet_power", 9999, 0.50, P.at(-1.2, 0.2, -1)); noise(null, null, 1, "engine"); coach.pulse(0.40, "event", lastDist); later(3.2, () => sig("press", 9)); } }, { at: T0 + 2.2, fn() { loud.roll.stop(); loud.roll = motor("taxi_roll", 9999, 0.34, P.at(-1, 0, -1)); } }, { at: T0 + 8, fn() { noise("cabin_rattle", bin(-2), 0.8); } }, { at: T0 + 14, fn() { noise("cabin_rattle", bin(-1), 1.0); } });
      const off = [[4.2, () => { noise("gear", P.at(-0.2, -0.4, 1)); later(1.1, () => { bump(0.34, 1.4); coach.pulse(0.30, "event", lastDist); sig("thump", 7); }); }], [13.5, () => { loud.eng.stop(); loud.eng = motor("jet_power", 9999, 0.17, P.at(-1.2, 0.2, -1)); noise(null, null, 1, "quiet"); thrust = -1; drop(0.36); coach.pulse(0.34, "event", lastDist); sig("quiet", 7); }], [22, () => flaps(0, 9)], [25, () => { bankTo = 0.34; }], [31, () => { sig("ears", 7); }], [39, () => { rough(0.5); }], [41, () => { cloudTo = 0.97; }], [49, () => { cloudTo = 0; rough(0.4); }]]; let k = 0;
      next = 1e9;
      return (d) => {
        if (tk < 0) { shake.push = 0; shake.sway = 0.35; F.z -= F.v * d; return; } tk += d;
        const a = up < 0 ? 3.6 * smooth(0.3, 2.8, tk) : F.v < 96 ? 0.9 * (thrust ? 0.4 : 1) : 0; F.v += a * d; shake.push = a * 1.15;
        const g = smooth(6, 68, F.v); if (up < 0) { shake.buzz = 0.18 + g * 0.95; shake.sway = 0.15 + g * 0.55; }
        if (F.v > 67 && up < 0) { F.pitch += 0.052 * d; if (F.pitch > 0.115) { up = 0; loud.roll?.stop(); coach.note("air"); coach.pulse(0.45, "event", lastDist); drop(0.18); F.wing0 = 0.85; } }
        F.wing0 = up < 0 ? mix(-0.2, 0.55, g * g) : 0.85;
        if (up >= 0) {
          up += d; const want = F.y > 1150 ? 0.045 : thrust < 0 ? 0.115 : 0.185; F.pitch += (want - F.pitch) * Math.min(1, d * 0.55); const vw = F.y > 1150 ? 0 : thrust < 0 ? 9 : 14; vs += (vw - vs) * Math.min(1, d * 0.5); F.y += vs * d; shake.buzz += (0.10 - shake.buzz) * Math.min(1, d * 1.5); shake.sway += (0.16 + cloud * 0.5 - shake.sway) * Math.min(1, d);
          while (k < off.length && up > off[k][0]) off[k++][1]();
          if (k >= off.length && next > 1e8) next = clock + 9;
          // round and round over the town, a little tighter when it strays
          const dx = F.x + 2500, dz = F.z + 3000, far = Math.hypot(dx, dz); if (bankTo) { const aimB = bankTo * (far > 3000 ? 1.25 : 1) * levelOff; F.bank += (aimB - F.bank) * Math.min(1, d * 0.35); } F.head += (G * Math.tan(F.bank) / Math.max(60, F.v)) * d;
          if (!said && F.y > 60) { said = 1; }
          cloud += (cloudTo - cloud) * Math.min(1, d * 0.45); U.uIn.value = cloud; U.uFogD.value = mix(0.00011, 0.020, cloud * cloud * cloud); F.wet = 0.8 - 0.5 * smooth(0, 1, up / 20) + cloud * 0.4;
        }
        const h = F.pitch * 0 + F.head, gv = up >= 0 ? Math.cos(Math.atan2(vs, F.v)) : 1; F.x -= Math.sin(h) * F.v * gv * d; F.z -= Math.cos(h) * F.v * gv * d; F.wind = smooth(8, 70, F.v);
        if (clock > next && busy()) { next = clock + 10 + Math.random() * 4; const n = turnN++ % 6; if (n === 0) { thrust = thrust ? 0 : -1; loud.eng.stop(); loud.eng = motor("jet_power", 9999, thrust ? 0.12 : 0.24, P.at(-1.2, 0.2, -1)); thrust = -1; noise(null, null, 1, "quiet"); drop(0.3); coach.pulse(0.22, "event", lastDist); sig("quiet", 7); } else if (n === 1) rough(0.45); else if (n === 2) { drop(0.5); coach.pulse(0.28, "event", lastDist); sig("drop", 6); } else if (n === 3) flaps(F.flap > 0.05 ? 0 : 0.16, 5); else if (n === 4) sig("ears", 6); else { cloudTo = 0.95; later(6, () => { cloudTo = 0; }); rough(0.35); } }
        levelOff += ((window.__rungHoldComplete ? 1 : 0.75 + 0.25 * Math.sin(clock * 0.09)) - levelOff) * Math.min(1, d);
      };
    }
    // ---- 4: a night of rough air ----
    function cruise() {
      loud.eng = motor("jet_power", 9999, 0.10, P.at(-1.2, 0.2, -1)); shake.buzz = 0.09; shake.sway = 0.35; F.v = 230; F.wind = 0.75; coach.note("air"); humming.add("air"); let big = 24;
      queue.push({ at: 3.0, fn: () => chime() }); next = 6.5;
      const heave = (k) => { drop(k); noise("cabin_rattle", bin(-2), 1.1); later(0.9, () => noise("cabin_rattle", bin(0), 0.8)); coach.note("bumps"); coach.pulse(0.30 + k * 0.28, "bump", lastDist); try { window.PhobiaFX?.haptic?.(40); } catch {} later(0.7, () => sig("drop", 6)); };
      flightHeave = heave;
      return (d) => {
        shake.sway = 0.35 + 0.28 * Math.sin(clock * 0.21) * Math.sin(clock * 0.13); F.bank = 0.035 * Math.sin(clock * 0.17) + 0.02 * Math.sin(clock * 0.41); F.pitch = 0.035 + 0.008 * Math.sin(clock * 0.23);
        if (clock > next && busy()) { next = clock + 7.5 + Math.random() * 5; const n = turnN++; if (clock > big && !coach.dareOpen) { big = clock + 34 + Math.random() * 12; heave(1); } else if (n % 5 === 3) chime(); else { rough(0.45 + Math.random() * 0.55, 2.2 + Math.random()); later(0.5, () => sig(n % 2 ? "wing" : "bump", 7)); } }
      };
    }
    // ---- and what you do about it ----
    return {
      act(cmd, on) {
        if (cmd === "name") nameSound();
        else if (cmd === "window") { if (P.blindShut) { P.setBlind(false); snd("belt_click", P.at(-1.75, 1.1, -0.12), 0.8); } lookAt(() => P.windowAt(rung === 3 && F.y > 90 ? 0.50 : 0.02), 5.5, 3); }
        else if (cmd === "cup") { cupWatch = 7; lookAt(() => { const w = toward(P.at(-1.59, 0.765, -0.352)); return { yaw: w.yaw, pitch: w.pitch }; }, 7, 3.6); next = Math.min(next, clock + 1.9); }
        else if (cmd === "loose") { if (on !== held) { held = !!on; P.open(held); if (held) coach.note("loose"); } }
      },
      blind() { const on = !P.blindShut; P.setBlind(on); snd("belt_click", P.at(-1.75, 1.1, -0.12), 0.8); if (on) { coach.note("blind"); coach.safety("blind"); } },
      step(d) {
        flight(d); F.flap += clamp(flapTo - F.flap, -flapRate * d, flapRate * d);
        const looking = P.gazeOut > 0.86 && !P.blindShut;
        lastDist = P.blindShut ? 4 : rung === 3 && clock < 4.6 ? 3.2 : 0.6;
        // open hands
        openT = P.openK > 0.7 ? openT + d : 0;
        if (openT > 0.2 && coach.engaged) { looseT += d; if (rung === 3 && F.y > 4) { rideT += d; coach.goalCount("fLoose", Math.floor(rideT)); } if (looseT - looseMark > 5) { looseMark = looseT; experiment("plane.loose"); } }
        // the cup, and whether you were looking when it moved
        { const wantF = cupWatch > 0 && aim ? (tall() ? 54 : 40) : tall() ? 90 : 70; if (Math.abs(camera.fov - wantF) > 0.05) { camera.fov += (wantF - camera.fov) * (clock < 0.3 ? 1 : Math.min(1, d * 2.6)); camera.updateProjectionMatrix(); } }
        if (rung === 4) { camera.getWorldDirection(v0); v1.set(-1.59, 0.765, -0.352).applyMatrix4(P.plane.matrixWorld).sub(camera.position).normalize(); const on = v0.dot(v1) > 0.90; cupWatch -= d; cupT = on && Math.abs(load.y) > 0.9 ? cupT + d : Math.max(0, cupT - d * 0.4); if (cupT > 0.7 && clock > cupNext) { cupNext = clock + 4; cupT = 0; cups++; coach.note("cup"); coach.goalCount("fCup", cups); } }
        // dares
        if (coach.dareOpen) {
          if (rung === 2) { winT = looking ? winT + d : winT; coach.dareCount(Math.min(10, Math.floor(winT))); if (winT >= 10) coach.dareDone(); }
          if (rung === 3) { camera.getWorldDirection(v0); const down = looking && v0.y < -0.34 && U.uIn.value < 0.45; winT = down ? winT + d : winT; coach.dareCount(Math.min(5, Math.floor(winT))); if (winT >= 5) coach.dareDone(); }
          if (rung === 4) { if (!dareDrop && openT > 1.2) { dareDrop = clock + 1.6; } if (dareDrop && openT <= 0 && clock < dareDrop + 2.2) dareDrop = 0; if (dareDrop && clock > dareDrop && !dareGo) { dareGo = true; flightHeave(1.15); } if (dareGo && clock > dareDrop + 2.2) { if (openT > 2) coach.dareDone(); dareGo = false; dareDrop = 0; } }
        }
        if (rung !== 3 && coach.engaged && P.openK < 0.2 && coach.alarm > 34 && (handsT -= d) < 0 && readOpen()) { handsT = 60; sig("hands", 5); }
      },
      stop() { loud.eng?.stop(); loud.roll?.stop(); },
      get airborne() { return F.y > 4; }, get held() { return held; },
    };
  }
  let levelOff = 0.6, rideT = 0, cups = 0, cupNext = 0, dareGo = false, flightHeave = null;

  // ------------------------------------------------------------ The coach
  const place = rung === 0 ? gatePlace() : rung === 1 ? aislePlace() : seatPlace();
  let script = null;
  const skill = [
    { id: "fWatch", icon: "🛫", verb: "watch", text: T("dc.f.gWatch", "Watch one plane until it's gone into the cloud") },
    { id: "fSeat", icon: "💺", verb: "sit", when: () => place.nearSeat(), text: T("dc.f.gSeat", "Walk to row 14 and take your seat") },
    { id: "fName", icon: "👂", verb: "name", need: 3, text: T("dc.f.gName", "Name three sounds") },
    { id: "fLoose", icon: "✋", verb: "loose", need: 8, when: () => script && script.airborne, text: T("dc.f.gLoose", "Open your hands while it climbs") },
    { id: "fCup", icon: "🥛", verb: "cup", need: 2, text: T("dc.f.gCup", "Watch the water in your cup through a bump") },
  ][rung];
  const dare = [
    { id: "offRail", icon: "🙌", verb: "watch", text: T("dare.f.rail", "Watch the next one with your hands off the rail") },
    { id: "back", icon: "🚶", verb: "sit", when: () => place.nearSeat(), text: T("dare.f.back", "Get up, walk to the very last row, then come back and sit") },
    { id: "taxiOut", icon: "🪟", verb: "window", need: 10, text: T("dare.f.taxi", "Look outside for 10 seconds while it rolls") },
    { id: "down", icon: "🌃", verb: "window", need: 5, text: T("dare.f.down", "Look straight down at the lights for 5 seconds") },
    { id: "bigDrop", icon: "🎢", verb: "loose", text: T("dare.f.drop", "Hands open, eyes open, through the big drop") },
  ][rung];
  coach = makeCreatureCoach({
    dare, kit: creatureKit("flying"), stage: document.getElementById("stage"),
    levelIdx: rung, intensity: rung >= 4 ? "apex" : rung >= 2 ? "alert" : "calm",
    dogName: T("coach.f.name", "the plane"), title: window.t(`level.flying.${rung}.title`, level.title),
    inZoneDist: 1.9, nearD: 0.4, farSpan: 3.6,
    sizeMul: [0.40, 0.52, 0.64, 0.76, 0.86][rung], tau: [11, 12, 14, 16, 18][rung], hFloor: [0.30, 0.32, 0.34, 0.36, 0.38][rung],
    minHold: level.minHold || 12, coarse: IS_COARSE_POINTER,
    holdText: rung === 0 ? null : rung === 1 ? { begin: () => T("dc.f.hBegin1", "Step through the door to begin, at your pace"), back: () => T("dc.f.hBack1", "Paused. Step back inside to carry on") }
      : { begin: () => T("dc.f.hBegin2", "It begins when the engines do"), back: () => T("dc.f.hBack2", "Paused. Open the blind to carry on") },
    expect: (() => { const e = window.__pendingExpect; return (e && e.phobia === "flying" && e.level === levelIdx) ? e : null; })(),
    goals: [skill, { id: "read", icon: "👁", need: 2, text: T("dc.f.gRead", "Name what you feel and hear") }, { id: "settle", icon: "〰", need: 2, text: T("dc.gCheck", "Stay, and rate your fear twice") }],
  });
  coach.setFoot(T(`dc.f.foot.${rung}`, ["gate 14, rain on the glass", "27 rows, one aisle", "doors shut, rolling in the dark", "full power, going up", "inside a cloud, at night"][rung]));
  window.__coach = coach;
  if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(() => coach.target(), (st) => coach.pulse(st, "event", lastDist));
  window.__holdPolicy = coach.holdPolicy;
  if (SEAT) script = seatScript(place);

  // ---------------- Buttons, keys, the blind ----------------
  const act = (cmd, on = true) => { if (disposed || (document.getElementById("stage") || document.body).classList.contains("pre-start")) return; (script || place).act(cmd, on); };
  const press = new Set(["loose"]);
  function wireCmds() {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="flying"]'); if (!bar || bar.dataset.wired === "1") return; bar.dataset.wired = "1";
    bar.querySelectorAll("[data-cmd]").forEach((b) => {
      const cmd = b.dataset.cmd;
      if (press.has(cmd)) { const on = (e) => { e.stopPropagation(); b.classList.add("pressed"); act(cmd, true); }, off = () => { if (!b.classList.contains("pressed")) return; b.classList.remove("pressed"); act(cmd, false); }; b.addEventListener("pointerdown", on); for (const n of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(n, off); }
      else b.onclick = (e) => { e.stopPropagation(); act(cmd); };
    });
  }
  const timers = [setTimeout(wireCmds, 0), setTimeout(wireCmds, 400)], mainCmd = ["watch", "sit", "name", "name", "cup"][rung];
  const typing = (e) => e.target && /INPUT|TEXTAREA/.test(e.target.tagName);
  const onKey = (e) => { if (e.repeat || typing(e)) return; if (e.code === "KeyE" && e.type === "keydown") act(mainCmd); else if (e.code === "KeyT" && rung >= 3) act("loose", e.type === "keydown"); };
  const letGo = () => { if (rung >= 3 && script) { script.act("loose", false); document.querySelector('.scene-cmd-bar[data-scene="flying"] [data-cmd="loose"]')?.classList.remove("pressed"); } };
  window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKey); window.addEventListener("blur", letGo); document.addEventListener("visibilitychange", letGo);
  // The blind is a real one: a tap on it, or on the glass, slides it.
  const canvasEl = r ? r.domElement : null, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let downX = 0, downY = 0, downId = -1;
  const onDown = (e) => { downX = e.clientX; downY = e.clientY; downId = e.pointerId; };
  const onUp = (e) => { if (e.pointerId !== downId || Math.hypot(e.clientX - downX, e.clientY - downY) > 7) return; const b = canvasEl.getBoundingClientRect(); ray.setFromCamera(ndc.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera); if (ray.intersectObjects([place.glass, place.blind], true).length) script.blind(); };
  if (SEAT && canvasEl) { canvasEl.addEventListener("pointerdown", onDown); canvasEl.addEventListener("pointerup", onUp); }

  let lampSeated = !SEAT;
  if (SEAT) { camera.fov = tall() ? 90 : 70; camera.updateProjectionMatrix(); }
  return {
    controls: SEAT ? { mode: "walkable", initialPos: [0, 0, 0], initialYaw: tall() ? 1.42 : 1.06, initialPitch: -0.10, bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }, speed: 0, lookSpeed: 0.003, pitchMin: -1.15, pitchMax: 0.9, yawMin: -1.9, yawMax: 1.9, cameraModeLocked: "fp", neck: false }
      : { mode: "walkable", ...place.controls, bounds: { ...place.bounds }, runSpeed: 1.9, speed: 1.1, lookSpeed: 0.0035 },
    still: SEAT, body: SEAT ? false : undefined, hands: SEAT ? undefined : { skinColor: 0xd4a07a, sleeveColor: 0x3d3d45 },
    travelerTone: DAY ? 1 : rung === 0 ? 0.74 : 0.80, travelerEnv: DAY ? 0.6 : 0.4, ...(DAY ? { corners: 0.10 } : {}),
    bloom: DAY ? { strength: 0.08, threshold: 0.98 } : { strength: rung <= 1 ? 0.24 : 0.32, threshold: 0.92 },
    environment: place.env ? place.env.texture : false, surface: rung === 0 ? "hard" : "soft", groundY: -1, cameraFar: rung === 3 ? 14000 : 6000,
    lantern: SEAT ? { x: 0.465, y: 0.62 - 1.185 + 0.485, z: 0.0, mount: "ground", ry: 0.6, scale: 0.62, maxI: rung === 2 ? 0.55 : 0.40, kindleAt: "end" } : place.lantern,
    conditions: DAY ? { hour: "morning", weather: "clear" } : { hour: rung === 0 ? "dusk" : "night", weather: rung === 4 ? "cloud" : "rain" },
    collisionObjects: place.solids,
    onStaticColliders(boxes) { if (place.colliders) { boxes.length = 0; boxes.push(...place.colliders); } },
    interact(controls, hands) { controlsRef = controls; if (hands && place.hands) place.hands(controls, hands); return null; },
    afterPose(t, controls) { if (controls && place.after) place.after(controls); },
    update(t, controls, dt) {
      const d = Math.min(0.1, dt || 0.016); if (!controls) return; clock += d; controlsRef = controls;
      if (!lampSeated) { const o = scene.getObjectByName("trial-lantern"); if (o) { lampSeated = true; o.position.set(-0.995, 0.485, -0.02); place.plane.add(o); } }
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].at <= clock) { const q = queue.splice(i, 1)[0]; q.fn(); }
      while (waiting.length && waiting[0].until < clock) waiting.shift();
      if (waiting.length && trySig(waiting[0].id)) waiting.shift();
      stepAim(controls, d); script?.step(d); place.step(controls, d); labelsBack();
      if (rung === 1) { const el = document.querySelector('.scene-cmd-bar[data-scene="flying"] [data-cmd="sit"] .cmd-label'), want = place.label(); if (el && el.textContent !== want) el.textContent = want; }
      if (window.TrialHud) window.TrialHud.want("spot", rung === 1 && place.nearSeat() && !place.seated ? "sit" : null);
      const px = SEAT ? null : controls.position.x, pz = SEAT ? null : controls.position.z;
      coach.update(d, { dist: lastDist, gaze: 1, dogToward: 0, px: null, pz: null, dogX: null, dogZ: null, onScreen: true, dogGazing: false, trust: null }); void px; void pz;
    },
    dispose() {
      disposed = true; timers.forEach(clearTimeout); queue.length = waiting.length = 0;
      for (const m of [...motors]) m.stop();
      window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); window.removeEventListener("blur", letGo); document.removeEventListener("visibilitychange", letGo);
      if (canvasEl) { canvasEl.removeEventListener("pointerdown", onDown); canvasEl.removeEventListener("pointerup", onUp); }
      try { active?.hands?.clearReachTarget?.(); } catch {}
      try { const ev = coach.evidence(); window.__lastTrialEvidence = Object.assign(ev, { phobia: "flying", level: levelIdx, ts: Date.now() }); } catch {}
      try { coach.dispose(); } catch {}
      try { if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(null); } catch {}
      try { if (window.__holdPolicy === coach.holdPolicy) window.__holdPolicy = null; if (window.__coach === coach) window.__coach = null; } catch {}
      try { const bar = document.querySelector('.scene-cmd-bar[data-scene="flying"]'); if (bar) bar.dataset.wired = ""; } catch {}
      own.forEach((o) => { try { o.dispose(); } catch {} });
    },
  };
}

// The one-time work of a first visit, in pieces (main.js does it ahead).
setupFlying.warm = (rung, room, traveler, place) => [...warmCabin(rung, place === "dayflight"), ...(rung === 1 && sceneQuality() !== "low" ? [() => warmHead({ bodyType: "woman", hairStyle: "bun" })] : [])];

export { setupFlying };
