// Needles — "The Late Clinic". A small old treatment room at the end of the
// day: the place, its things and its people are built in ../clinic.js; what
// happens in it is here.
//
//   0 a sealed syringe on a tray, across the room · 1 the same one in your hand
//   2 in the chair: a dose is drawn up · 3 strap, vein, cold swab, no needle
//   4 the injection itself
//
// Nothing here happens to you. Every step waits for "ready", every step stops
// at "wait", and if you look away the nurse stops too. This is the one fear in
// which people really do faint, so the skill is tension, never relaxation.

import * as THREE from "three";
import { IS_COARSE_POINTER, sceneQuality } from "../renderer.js";
import { makePrivateRig, applyPrivateRig } from "../human-rig.js";
import { sceneContext } from "../scene-context.js";
import { makeCreatureCoach } from "../coach.js";
import { active, steadyLight } from "../live.js";
import { warmClinic, ROOM, HALL, WIN, CHAIR, ARM_TOP, SYR, clamp01, smooth, lerp, clinicArt, boxEnvironment, makeKit, buildRoom, buildChair, buildTrolley, buildLamp, makeSyringe, makePouch, makeVial, makeSwab, makeCotton, buildNurse, buildPatient, handQuat, reachArm, gripHand } from "../clinic.js";

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);

function setupNeedles(scene, camera, level, levelIdx, ctx) {
  const rung = Math.max(0, Math.min(4, levelIdx || 0)), SEAT = rung >= 2, ARM = rung >= 3;
  // Tensing comes with the strap, at trial 4; for someone who faints (the safety
  // check, src/app/safety.js) as soon as there is a chair to do it in.
  const canTense = () => ARM || (SEAT && !!(window.PhobiaCare && window.PhobiaCare.has("faint")));
  const V = ctx || sceneContext("needles", rung, false);
  const LOW = sceneQuality() === "low";
  const add = (o) => { scene.add(o); return o; };
  const r = scene.userData && scene.userData.renderer;
  // In the day clinic (V.room: ../dayclinic.js) the room is another room, light
  // and new; where everything stands, and what happens, is the same.
  const R = V.room || null, SET = R ? R.SET : null;
  if (r) r.toneMappingExposure = SET ? SET.exposure : 1.0;
  scene.background = new THREE.Color(SET ? SET.back : 0x070807); scene.fog = null;
  let calm = false;                                            // reduced motion
  try { calm = localStorage.getItem("fobia.reducedMotion") === "1" || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch {}
  const me = { bodyType: "woman", skinHex: "#d4a07a", topHex: "#4d7f7a", hairHex: "#4a3222" };
  try { const C = window.Character, c = C && C.loadCharacter(); if (c) { me.bodyType = c.bodyType || me.bodyType; for (const k of ["skinHex", "topHex", "hairHex"]) { const h = C[k] && C[k](c); if (h) me[k] = h; } } } catch {}

  // ---------------- The place ----------------
  const warm = V.range(0.2, 0.9), seed = R ? Math.floor(V.rng() * 997) : 0, K = R ? R.kit(scene, seed) : makeKit(scene), art = clinicArt();
  const TROLLEY = SEAT ? (ARM ? { x: 0.40, z: -1.04, ry: 0.06 } : { x: 0.47, z: -0.87, ry: 0.16 }) : { x: 0.12, z: -1.22, ry: 0.05 };
  const place = R ? R.build(scene, K, { rung, calm, seed, sunny: !/^(overcast|rain)$/.test(V.weather.id), trolley: TROLLEY }) : buildRoom(scene, K, { rung, calm, warm });
  K.bake().forEach((m) => { m.castShadow = false; });          // the lamp's pool never reaches the walls
  const tray = buildTrolley(scene, K, { ...TROLLEY, rung });
  buildChair(K);
  const EYE = v3(1.115, 0.245, -0.15), ELBOW = v3(0.955, ARM_TOP + 0.045, -0.425);
  const lampSet = ARM ? { base: { x: 0.20, z: 0.52 }, head: { x: 0.84, y: 0.88, z: 0.10 }, aim: { x: 0.97, y: -0.08, z: -0.42 }, power: 2.8 }
    : SEAT ? { base: { x: -0.22, z: -0.98 }, head: { x: -0.06, y: 0.80, z: -0.56 }, aim: { x: 0.45, y: -0.04, z: -0.93 }, power: 4.2 }
      : { base: { x: 0.70, z: -1.62 }, head: { x: 0.40, y: 0.50, z: -1.46 }, aim: { x: 0.08, y: -0.13, z: -1.20 }, power: 2.0 };
  const lamp = buildLamp(scene, K, { ...lampSet, map: LOW ? 512 : 1024 });
  K.bake();
  if (SET) { lamp.light.intensity *= SET.lamp; lamp.light.penumbra = 1; }
  const LAMP_I = lamp.light.intensity, TUBE_I = place.lights.tube.intensity, HEMI_I = place.lights.hemi.intensity;
  const envRT = boxEnvironment(r, { x: 4.2, y: 2.72, z: 4.0 }, { x: 2.2, y: 1.0, z: 1.3 }, R ? R.env : (c, ax, x, y, z) => {
    const set = (a, b, d) => { c[0] = a; c[1] = b; c[2] = d; };
    if (ax === 1) { const t = Math.abs(x - 0.53) < 0.05 && Math.abs(z - 0.49) < 0.16; t ? set(9, 9.4, 8.4) : set(0.22, 0.23, 0.19); }
    else if (ax === -2) set(0.07, 0.07, 0.06);
    else if (ax === -3 && Math.abs(x - 0.38) < 0.15 && y > 0.39 && y < 0.875) set(0.34, 0.46, 0.66);
    else { const k = y < 0.55 ? 0.15 : 0.20; set(k, k * 1.04, k * 0.90); }
  });
  const mesh1 = (o, shadow = true) => { o.traverse((q) => { q.userData.noCollide = q.userData.noPick = true; if (q.isMesh && !shadow) q.castShadow = false; }); return add(o); };

  // ---------------- Things that move ----------------
  const _a = v3(0, 0, 0), _b = v3(0, 0, 0), _c = v3(0, 0, 0), _d = v3(0, 0, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
  // Orientation of a syringe lying along `axis` (toward the needle), its scale turned to `face`.
  const axisQuat = (out, axis, face) => { _c.copy(axis).normalize(); _d.copy(face).addScaledVector(_c, -_c.dot(face)).normalize(); _b.crossVectors(_c, _d); return out.setFromRotationMatrix(_m.makeBasis(_b, _c, _d)); };
  const trayDir = v3(1, 0, 0).applyAxisAngle(UP, TROLLEY.ry);
  let pouch = null, syr = null, vial = null, swab = null, cotton = null, capObj = null;
  if (!SEAT) {
    pouch = makePouch(K, art); mesh1(pouch.group);
    pouch.home = { p: tray.place(0.0, 0.008, 0.0022), q: new THREE.Quaternion().setFromAxisAngle(UP, TROLLEY.ry + 0.22) };
    pouch.group.position.copy(pouch.home.p); pouch.group.quaternion.copy(pouch.home.q);
  } else {
    syr = makeSyringe(K, { cap: true, art }); mesh1(syr.group);
    syr.home = { p: tray.place(ARM ? 0.030 : -0.055, ARM ? -0.046 : rung === 2 ? 0.020 : 0.030, 0.0078), q: axisQuat(new THREE.Quaternion(), (ARM ? v3(-0.5, 0, 0.86) : v3(1, 0, 0)).applyAxisAngle(UP, TROLLEY.ry + 0.12), UP) };
    if (rung !== 2) syr.draw(0.5);
    syr.group.position.copy(syr.home.p); syr.group.quaternion.copy(syr.home.q);
    vial = makeVial(K, art); mesh1(vial.group); vial.home = { p: tray.place(ARM ? -0.085 : 0.055, -0.050, 0.0004), q: new THREE.Quaternion().setFromAxisAngle(UP, 0.7) };
    vial.group.position.copy(vial.home.p); vial.group.quaternion.copy(vial.home.q);
  }

  // ---------------- You, in the chair ----------------
  let PT = null, spot = null, priv = null, skin = null;
  const patient = { fist: 0, tremble: 0 };
  if (SEAT) {
    PT = buildPatient(K, me); mesh1(PT.fig);
    PT.fig.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const rig = PT.rig, H = rig.dims.H;
    PT.fig.rotation.y = -Math.PI / 2;
    PT.fig.position.set(CHAIR.x + 0.085, -0.495 + 0.090 * H - rig.pelvis.position.y, CHAIR.z);
    rig.pelvis.rotation.set(-0.10, 0, 0); rig.spine.rotation.set(0.10, 0, 0); rig.chest.rotation.set(0.05, 0, 0);
    rig.legs.forEach((l) => { l.hip.rotation.set(-1.42, 0, (l.side || Math.sign(l.hip.position.x)) * 0.10); l.knee.rotation.set(1.36, 0, 0); if (l.foot) l.foot.rotation.x += 0.06; });
    PT.fig.updateMatrixWorld(true);
    priv = makePrivateRig(); applyPrivateRig(PT.fig, priv); priv.uniforms.uPrivNear.value = 0.12; priv.uniforms.uPrivTone.value = SET ? SET.selfTone : 0.80;
    const S = PT.R.root.getWorldPosition(v3(0, 0, 0)), a = rig.dims.upperLen, b = rig.dims.foreLen, E = ELBOW.clone();
    const dy = S.y - E.y, dz = E.z - S.z, dx = Math.sqrt(Math.max(0.0004, a * a - dy * dy - dz * dz)); E.x = S.x - dx;
    const W = v3(E.x - b * 0.985, ARM_TOP + 0.030, E.z + 0.018);
    PT.wrist = W; PT.elbow = E; PT.shoulder = S;
    PT.palmQ = handQuat(new THREE.Quaternion(), v3(-1, -0.02, 0.10), v3(0, 1, 0.12));
    PT.poleR = v3(0, -1, 0.2); { const inv = _q.copy(PT.R.root.parent.getWorldQuaternion(new THREE.Quaternion())).invert(); PT.poleR = E.clone().sub(S).applyQuaternion(inv); }
    // The other hand waits in your lap.
    PT.lap = v3(CHAIR.x - 0.21, -0.335, CHAIR.z + 0.10); PT.lapQ = handQuat(new THREE.Quaternion(), v3(-0.75, -0.18, -0.62), v3(0, -1, 0));
    poseSelf(0);
    if (ARM) skin = readSkin();
  }
  function poseSelf(clock) {
    const rig = PT.rig, br = Math.sin(clock * 1.5) * 0.008, k = patient.fist, tr = patient.tremble * (calm ? 0.3 : 1);
    rig.chest.rotation.x = 0.05 - br;
    const t1 = Math.sin(clock * 53) * 0.0012 * tr, t2 = Math.sin(clock * 47 + 1) * 0.0014 * tr;
    reachArm(rig, PT.R, _a.copy(PT.wrist).add(_b.set(t1, Math.abs(t2) * 0.4, t2)), PT.palmQ, PT.poleR);
    PT.R.hand.userData.setCurl(lerp(0.10, 1.0, PT.keepOpen ? 0.06 : k), 0, lerp(0.15, 0.75, PT.keepOpen ? 0.06 : k));
    reachArm(rig, PT.L, _a.copy(PT.lap).add(_b.set(t2, 0.012 * k + t1, t1)), PT.lapQ, _d.set(1, -0.3, -0.5));
    PT.L.hand.userData.setCurl(lerp(0.16, 1.0, k), 0, lerp(0.2, 0.75, k));
    rig.legs.forEach((l, i) => { l.knee.rotation.x = 1.36 - 0.10 * k + t2 * (i ? 6 : -6); l.hip.rotation.x = -1.42 - 0.03 * k; });
  }
  // The arm's own skin, once, as triangles in the world: where a vein lies,
  // where a strap goes round, where a plaster sticks.
  function readSkin() {
    const m = PT.rig.mesh, P = m.geometry.attributes.position, ix = m.geometry.index, E = PT.elbow; PT.fig.updateMatrixWorld(true); m.skeleton.update();
    const world = new Float32Array(P.count * 3), keep = new Uint8Array(P.count), v = v3(0, 0, 0);
    for (let i = 0; i < P.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); world[i * 3] = v.x; world[i * 3 + 1] = v.y; world[i * 3 + 2] = v.z; keep[i] = v.x > E.x - 0.24 && v.x < E.x + 0.24 && Math.abs(v.z - E.z) < 0.16 && v.y > ARM_TOP - 0.05 && v.y < PT.shoulder.y ? 1 : 0; }
    const T = [], n = ix ? ix.count : P.count, at = (i) => (ix ? ix.getX(i) : i), pt = (i) => v3(world[i * 3], world[i * 3 + 1], world[i * 3 + 2]);
    for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); if (keep[a] && keep[b] && keep[c]) T.push([pt(a), pt(b), pt(c)]); }
    const ray = new THREE.Ray(), hit = v3(0, 0, 0);
    const cast = (o, d) => { ray.origin.copy(o); ray.direction.copy(d).normalize(); let best = null, bd = 9; for (const t of T) { if (!ray.intersectTriangle(t[0], t[1], t[2], false, hit)) continue; const q = hit.distanceTo(o); if (q < bd) { bd = q; best = hit.clone(); } } return best; };
    const top = (x, z) => cast(v3(x, PT.shoulder.y + 0.05, z), v3(0, -1, 0)) || v3(x, ARM_TOP + 0.08, z);
    const normal = (x, z, e = 0.004) => { const A = top(x - e, z), B = top(x + e, z), C = top(x, z - e), D = top(x, z + e); return B.sub(A).cross(D.sub(C)).negate().normalize(); };
    return { cast, top, normal, tris: T.length };
  }
  // A patch of something lying on the skin: disc or ribbon, following it.
  function onSkin(cx, cz, rx, rz, lift, nr = 6, na = 20) {
    const pos = [], uv = [], col = [], idx = [], c = skin.top(cx, cz), N = skin.normal(cx, cz); pos.push(c.x + N.x * lift, c.y + N.y * lift, c.z + N.z * lift); uv.push(0.5, 0.5); col.push(1);
    for (let j = 1; j <= nr; j++) for (let i = 0; i < na; i++) { const a = i / na * 6.2832, k = j / nr, p = skin.top(cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k); pos.push(p.x + N.x * lift, p.y + N.y * lift, p.z + N.z * lift); uv.push(0.5 + Math.cos(a) * k / 2, 0.5 + Math.sin(a) * k / 2); col.push(1 - k); }
    for (let i = 0; i < na; i++) idx.push(0, 1 + (i + 1) % na, 1 + i); for (let j = 1; j < nr; j++) for (let i = 0; i < na; i++) { const a = 1 + (j - 1) * na + i, b = 1 + (j - 1) * na + (i + 1) % na; idx.push(a, b, a + na, b, b + na, a + na); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData.k = col; return g;
  }
  // A round plaster: a soft disc with its pad showing through and its edge stuck down.
  const plasterAt = (s) => { const g = onSkin(s.x, s.z, 0.0118, 0.0118, 0.0022, 7, LOW ? 20 : 32), p = g.attributes.position; g.userData.k.forEach((k, i) => { p.setY(i, p.getY(i) + (k > 0.52 ? 0.0007 : k > 0.36 ? 0.0004 : k < 0.05 ? -0.0040 : 0)); }); g.computeVertexNormals(); return g; };
  const withAlpha = (g, hex, fn) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = c.r; a[i * 4 + 1] = c.g; a[i * 4 + 2] = c.b; a[i * 4 + 3] = fn(g.userData.k[i], i); } g.setAttribute("color", new THREE.BufferAttribute(a, 4)); return g; };
  const arm = {};
  if (ARM) {
    const E = PT.elbow; spot = { p: skin.top(E.x - 0.016, E.z + 0.006), n: skin.normal(E.x - 0.016, E.z + 0.006) };
    // Veins: a Y in the crook of the elbow, blue-green under the skin; they
    // stand up when the strap is on.
    const ribbon = (pts, w0, w1) => {
      const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => v3(x, 0, z))), n = 26, m = 6, pos = [], k = [], idx = [], up = [];
      for (let j = 0; j <= n; j++) { const p = c.getPoint(j / n), t = c.getTangent(j / n), sx = -t.z, sz = t.x, w = lerp(w0, w1, j / n), end = Math.min(1, Math.min(j, n - j) / 5); for (let i = 0; i <= m; i++) { const u = i / m * 2 - 1, q = skin.top(p.x + sx * u * w, p.z + sz * u * w), hump = Math.cos(u * Math.PI / 2); pos.push(q.x, q.y + 0.0006, q.z); up.push(hump * end); k.push(Math.pow(hump, 1.4) * end); } }
      for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + 1; idx.push(a, a + m + 1, b, b, a + m + 1, b + m + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.userData.k = k; g.userData.up = up; return g;
    };
    const s = spot.p, parts = [ribbon([[s.x + 0.050, s.z - 0.012], [s.x + 0.022, s.z - 0.006], [s.x, s.z], [s.x - 0.030, s.z + 0.007], [s.x - 0.075, s.z + 0.012], [s.x - 0.115, s.z + 0.008]], 0.0052, 0.0044), ribbon([[s.x + 0.002, s.z + 0.001], [s.x - 0.020, s.z - 0.010], [s.x - 0.055, s.z - 0.017], [s.x - 0.10, s.z - 0.014]], 0.0044, 0.0036)];
    const veinM = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.55, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    arm.veins = parts.map((g) => { withAlpha(g, new THREE.Color(me.skinHex).multiplyScalar(0.55).lerp(new THREE.Color(0x3c7088), 0.66), (k) => k * 0.44); const base = g.attributes.position.array.slice(); g.computeVertexNormals(); if (g.attributes.normal.getY(40) < 0) { const ix = g.index; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } g.computeVertexNormals(); } const m = add(new THREE.Mesh(g, veinM)); m.receiveShadow = true; m.renderOrder = 1; m.userData = { base, noCollide: true, noPick: true, ssaoSkip: true }; return m; });
    arm.rise = -1;
    arm.setVein = (k) => { if (Math.abs(k - arm.rise) < 0.02) return; arm.rise = k; veinM.opacity = 0.45 + 0.55 * k; for (const m of arm.veins) { const p = m.geometry.attributes.position, b = m.userData.base, up = m.geometry.userData.up; for (let i = 0; i < p.count; i++) p.setY(i, b[i * 3 + 1] + up[i] * (0.0003 + 0.0014 * k)); p.needsUpdate = true; m.geometry.computeVertexNormals(); } };
    arm.setVein(0);
    // The strap, a few fingers above the elbow, and its buckle and tail.
    const U = PT.shoulder.clone().sub(E).normalize(), C = E.clone().addScaledVector(U, 0.082), X = v3(0, 0, 1), Y = v3(0, 0, 0).crossVectors(U, X).normalize(); if (Y.y < 0) Y.negate(); X.crossVectors(Y, U).normalize();
    const NA = LOW ? 20 : 40, rows = [-0.5, -0.42, 0, 0.42, 0.5], rad = []; for (const w of [-0.5, 0, 0.5]) for (let i = 0; i < NA; i++) { const a = i / NA * 6.2832, D = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)), c = C.clone().addScaledVector(U, w * 0.025), h = skin.cast(c.clone().addScaledVector(D, 0.11), D.clone().negate()); rad.push(h ? Math.min(0.062, h.distanceTo(c)) : 0.044); }
    const sm = rad.map((_, i) => { const w = Math.floor(i / NA) * NA, j = i % NA; return Math.max(rad[i], (rad[w + (j + 1) % NA] + rad[w + (j + NA - 1) % NA] + rad[i]) / 3); });
    const sg = new THREE.BufferGeometry(), sp = new Float32Array(rows.length * NA * 3), su = [], si = []; for (let j = 0; j < rows.length; j++) for (let i = 0; i < NA; i++) su.push(i / NA * 2.4, j / 4 * 0.25); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < NA; i++) { const a = j * NA + i, b = j * NA + (i + 1) % NA; si.push(a, b, a + NA, b, b + NA, a + NA); }
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); sg.setAttribute("uv", new THREE.Float32BufferAttribute(su, 2)); sg.setIndex(si);
    const strapM = K.surf("cloth", { color: 0x2f4f78, vertexColors: false, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.25 });
    arm.strap = add(new THREE.Mesh(sg, strapM)); arm.strap.castShadow = arm.strap.receiveShadow = true; arm.strap.visible = false;
    const buckleAt = Math.PI * 0.62, tailG = K.box(0.0200, 0.085, 0.0014);
    arm.buckle = new THREE.Group(); { const b = new THREE.Mesh(K.rbox(0.024, 0.019, 0.0062, 0.0022, 3), new THREE.MeshStandardMaterial({ color: 0x8d918b, roughness: 0.45, envMapIntensity: 0.5 })), t = new THREE.Mesh(tailG, strapM); b.castShadow = t.castShadow = true; t.position.set(0, -0.046, 0.0022); t.rotation.x = 0.10; arm.buckle.add(b, t); } arm.buckle.visible = false; add(arm.buckle);
    arm.setStrap = (loose) => {
      for (let j = 0; j < rows.length; j++) for (let i = 0; i < NA; i++) { const a = i / NA * 6.2832, w = rows[j], R = sm[(w < -0.2 ? 0 : w > 0.2 ? 2 : 1) * NA + i] + (Math.abs(w) > 0.45 ? 0.0010 : 0.0028) + loose * (0.010 + 0.010 * Math.max(0, -Math.sin(a))) - (1 - loose) * 0.0009, c = _a.copy(C).addScaledVector(U, w * 0.025).addScaledVector(X, Math.cos(a) * R).addScaledVector(Y, Math.sin(a) * R); sp[(j * NA + i) * 3] = c.x; sp[(j * NA + i) * 3 + 1] = c.y; sp[(j * NA + i) * 3 + 2] = c.z; }
      sg.attributes.position.needsUpdate = true; sg.computeVertexNormals(); sg.computeBoundingSphere();
      const R = sm[NA + Math.round(buckleAt / 6.2832 * NA) % NA] + 0.006 + loose * 0.012, D = _b.copy(X).multiplyScalar(Math.cos(buckleAt)).addScaledVector(Y, Math.sin(buckleAt)); arm.buckle.position.copy(C).addScaledVector(D, R); _c.crossVectors(U, D).normalize(); arm.buckle.quaternion.setFromRotationMatrix(_m.makeBasis(U, _c.clone().negate().cross(U).cross(U).lengthSq() ? _d.crossVectors(D, U) : _c, D));
    };
    arm.setStrap(1); arm.strapC = C; arm.strapU = U; arm.strapY = Y; arm.strapX = X;
    // Wet from the swab; a plaster; and a pinprick, for as long as it takes to
    // put cotton on it.
    const wetG = withAlpha(onSkin(s.x, s.z, 0.026, 0.020, 0.0003), new THREE.Color(me.skinHex).multiplyScalar(0.55), (k) => 0.34 * smooth(0, 0.35, k)); arm.wet = add(new THREE.Mesh(wetG, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.12, envMapIntensity: 1.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); arm.wet.material.opacity = 0; arm.wet.renderOrder = 2;
    if (rung === 4) {
      const pg = plasterAt(s), pk = pg.userData.k, c0 = new THREE.Color(me.skinHex).multiply(new THREE.Color(0.86, 0.72, 0.60)), a = new Float32Array(pg.attributes.position.count * 3); pk.forEach((k, i) => { const q = k > 0.52 ? 1.08 : k > 0.36 ? 0.93 : k > 0.05 ? 1.0 : 0.8; a[i * 3] = c0.r * q; a[i * 3 + 1] = c0.g * q; a[i * 3 + 2] = c0.b * q; }); pg.setAttribute("color", new THREE.BufferAttribute(a, 3)); pg.computeVertexNormals();
      arm.plaster = add(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, envMapIntensity: 0.3 }))); arm.plaster.visible = false; arm.plaster.receiveShadow = true;
      arm.dot = add(new THREE.Mesh(new THREE.SphereGeometry(0.0009, 10, 6).scale(1, 0.45, 1), new THREE.MeshStandardMaterial({ color: 0x5a100c, roughness: 0.25 }))); arm.dot.position.copy(s).addScaledVector(spot.n, 0.0002); arm.dot.visible = false;
    }
    for (const o of [arm.strap, arm.buckle, arm.wet, arm.plaster, arm.dot]) if (o) o.traverse((q) => { q.userData.noCollide = q.userData.noPick = true; });
    arm.wet.userData.ssaoSkip = true;
    swab = makeSwab(K); add(swab); swab.home = v3(E.x + 0.045, ARM_TOP + 0.004, E.z - 0.072); swab.position.copy(swab.home);
    if (rung === 4) { cotton = makeCotton(K); add(cotton); cotton.home = v3(E.x - 0.015, ARM_TOP + 0.0095, E.z - 0.074); cotton.position.copy(cotton.home); }
    // Before it goes on, the strap lies on the board too.
    { const g = K.pipe([[0, 0, 0], [0.03, 0.002, 0.010], [0.062, 0.001, -0.004], [0.090, 0.002, 0.008], [0.118, 0.001, 0.0]], 0.0045, 24); g.scale(1, 0.5, 2.0); arm.coil = add(new THREE.Mesh(g, strapM)); arm.coil.position.set(E.x - 0.215, ARM_TOP + 0.004, E.z - 0.060); arm.coil.rotation.y = 0.12; arm.coil.castShadow = arm.coil.receiveShadow = true; arm.coil.userData.noCollide = arm.coil.userData.noPick = true; }
  }

  // ---------------- The nurse ----------------
  let NR = null;
  const N = SEAT ? (ARM ? { x: 0.93, z: -0.85, face: 0.10, lean: 0.24 } : { x: 0.26, z: -1.34, face: 0.54, lean: 0.05 }) : null;
  const nurse = { lean: 0, look: v3(0, 0, 0), yaw: 0, pitch: 0, back: 0, backV: v3(0, 0, 0), near: false };
  if (SEAT) {
    NR = buildNurse(K, SET ? SET.nurse : undefined); mesh1(NR.fig); if (SET) for (const o of NR.fig.children) if (o !== NR.rig.group) o.visible = false;      // (the figure's own floor disc, too dark for a light floor)
    if (SET && NR.rig.face) { NR.rig.face.setSmile(SET.smile); NR.rig.face.setSoft(SET.smile); } NR.fig.position.set(N.x, -1, N.z); NR.fig.rotation.y = N.face; NR.fig.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); nurse.lean = N.lean;
    // A little of the room's light on her face, which the ceiling tube leaves dark.
    NR.priv = makePrivateRig(); applyPrivateRig(NR.fig, NR.priv); NR.priv.set(0, v3(lerp(N.x, EYE.x, 0.55), 0.30, lerp(N.z, EYE.z, 0.55)), new THREE.Color(0xe8ead8), 0.30, 2.2);
    NR.fig.updateMatrixWorld(true);
  }
  // Nurse-side coordinates: x to her left, y above the floor, z in front.
  const NL = (x, y, z) => v3(x, y, z).applyAxisAngle(UP, N.face).add(v3(N.x, -1, N.z));
  const ND = (x, y, z) => v3(x, y, z).applyAxisAngle(UP, N.face);
  const HANDS = NR ? NR.hands : {};
  // A hand's pose: where thumb meets finger, and which way it is turned.
  const restPose = (k) => { const s = k === "L" ? 1 : -1; return { p: NL(s * 0.045, 1.02, 0.235), q: handQuat(new THREE.Quaternion(), ND(-s * 0.82, 0.05, 0.42), ND(0, -0.45, -0.9)) }; };
  // Holding something long: `A` its axis (thumb side), `B` the way the fingers come in.
  const gripQ = (k, A, B) => { const p = v3(0, 0, 0).crossVectors(A, B).multiplyScalar(k === "R" ? 1 : -1); return handQuat(new THREE.Quaternion(), B, p); };
  if (NR) for (const k of ["R", "L"]) { const h = HANDS[k], z = restPose(k); h.k = k; h.p.copy(z.p); h.q.copy(z.q); h.fp = z.p.clone(); h.fq = z.q.clone(); h.tp = z.p.clone(); h.tq = z.q.clone(); h.t = 1; h.dur = 1; h.live = null; h.grip = h.gripFrom = "rest"; h.arc = 0; h.hl = h.arm.hand.quaternion.clone(); h.out = z.p.clone(); }
  const move = (k, dur, p, q, grip, arc = 0.02) => { const h = HANDS[k]; h.fp.copy(h.p); h.fq.copy(h.q); h.t = 0; h.dur = dur; if (typeof p === "function") h.live = p; else { h.live = null; h.tp.copy(p); if (q) h.tq.copy(q); } if (grip) { h.gripFrom = h.grip; h.grip = grip; } h.arc = arc; };
  const home = (k, dur = 1.1) => { const z = restPose(k); move(k, dur, z.p, z.q, "rest"); };
  const objs = [];                                           // everything a hand can carry
  const thing = (o3, extra) => { const o = { o: o3, by: null, at: v3(0, 0, 0), offQ: new THREE.Quaternion(), q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), ...extra }; objs.push(o); return o; };
  // Taken hold of at the point the fingers have reached; from then on it goes
  // where that hand goes, and can turn in the fingers on the way.
  const grab = (k, o) => { const h = HANDS[k]; o.by = h; o.rest = o.goal = null; _q.copy(o.o.quaternion).invert(); o.at = h.p.clone().sub(o.o.position).applyQuaternion(_q); o.offQ.copy(_q.copy(h.q).invert()).multiply(o.o.quaternion); o.q0 = o.offQ.clone(); o.q1 = o.offQ.clone(); };
  const letGo = (o) => { o.by = null; o.rest = o.goal || null; };       // and it settles the last few millimetres to where it was going
  // Carry `o` until it is at p, turned to q (the hand turned to hq, if it matters how).
  const bring = (k, o, dur, p, q, arc = 0.02, hq = null) => { o.goal = { p: p.clone(), q: q.clone() }; o.q0.copy(o.offQ); if (hq) o.q1.copy(hq).invert().multiply(q); else { hq = q.clone().multiply(o.offQ.clone().invert()); o.q1.copy(o.offQ); } move(k, dur, p.clone().add(o.at.clone().applyQuaternion(q)), hq, null, arc); };
  const _hp = v3(0, 0, 0), _hq = new THREE.Quaternion();
  function stepHands(d) {
    const rig = NR.rig;
    for (const k of ["R", "L"]) {
      const h = HANDS[k]; h.t = Math.min(1, h.t + d / Math.max(0.05, h.dur)); const e = h.t * h.t * h.t * (h.t * (h.t * 6 - 15) + 10);
      if (h.live) h.live(h.tp, h.tq);
      h.p.lerpVectors(h.fp, h.tp, e); h.p.y += Math.sin(Math.PI * e) * h.arc; h.q.slerpQuaternions(h.fq, h.tq, e);
      _hp.copy(h.p).addScaledVector(nurse.backV, nurse.back); _hq.copy(h.q);
      if (h.grip === "rest" && h.t >= 1) _hp.y += Math.sin(clock * 1.35) * 0.0025;
      h.out.copy(_hp); h.outQ = h.outQ || new THREE.Quaternion(); h.outQ.copy(_hq);
      const S = h.arm.hand.scale.x, W = _a.copy(h.grip === "tap" ? h.tip : h.grip === "flat" ? PALM : h.pin).multiplyScalar(S).applyQuaternion(_hq).negate().add(_hp);
      _q2.copy(_hq).multiply(_q.copy(h.hl).invert()); W.sub(_b.copy(h.arm.hand.position).applyQuaternion(_q2));
      reachArm(rig, h.arm, W, _hq, _d.set(k === "L" ? 0.75 : -0.75, -0.75, -0.25));
      gripHand(h.arm.hand, h.t < 0.45 && h.gripFrom ? h.gripFrom : h.grip, 1); if (h.t < 1 && h.grip === "pinch" && h.t >= 0.45) gripHand(h.arm.hand, "pinch", clamp01((h.t - 0.45) / 0.4));
      h.arm.hand.updateWorldMatrix(true, false); h.arm.hand.localToWorld(h.out.copy(h.grip === "tap" ? h.tip : h.grip === "flat" ? PALM : h.pin)); h.arm.hand.getWorldQuaternion(h.outQ); h.short = h.out.distanceTo(_hp);
    }
    { let m = 0; for (const k of ["R", "L"]) m = Math.max(m, HANDS[k].t > 0.3 ? HANDS[k].short || 0 : 0); nurse.extra = Math.max(0, Math.min(0.55, (nurse.extra || 0) + (m > 0.006 ? d * Math.min(1.1, m * 14) : m < 0.002 ? -d * 0.35 : 0))); }
    for (const o of objs) if (o.rest && !o.by) { const e = Math.min(1, d * 14); o.o.position.lerp(o.rest.p, e); o.o.quaternion.slerp(o.rest.q, e); if (o.o.position.distanceTo(o.rest.p) < 0.0004) o.rest = null; }
    for (const o of objs) if (o.by) { const h = o.by, e = h.t * h.t * (3 - 2 * h.t); o.offQ.slerpQuaternions(o.q0, o.q1, e); o.o.quaternion.copy(h.outQ).multiply(o.offQ); o.o.position.copy(h.out).sub(_a.copy(o.at).applyQuaternion(o.o.quaternion)); }
  }
  const PALM = v3(0, -0.075, -0.012);
  const _hw = v3(0, 0, 0);
  function poseNurse(d) {
    const rig = NR.rig, fig = NR.fig; fig.userData.animate(clock);
    const sway = nurse.near ? 0.2 : 1; for (const x of ["x", "y", "z"]) rig.pelvis.rotation[x] *= sway; rig.group.position.y *= 0.5;
    const ln = nurse.lean + (nurse.extra || 0); rig.spine.rotation.x += ln * 0.6; rig.chest.rotation.x += ln * 0.4;
    fig.updateMatrixWorld(true);
    // She looks at her work, and up at you when she has stopped for you.
    const nb = rig.headBone || rig.neck; rig.neck.parent.updateWorldMatrix(true, false); _hw.copy(nurse.look); rig.neck.parent.worldToLocal(_hw).sub(rig.neck.position); _hw.y -= 0.12;
    const wy = Math.max(-0.8, Math.min(0.8, Math.atan2(_hw.x, _hw.z))), wp = Math.max(-0.5, Math.min(0.75, -Math.atan2(_hw.y, Math.hypot(_hw.x, _hw.z)))), e = Math.min(1, d * 3.2);
    nurse.yaw += (wy - nurse.yaw) * e; nurse.pitch += (wp - nurse.pitch) * e;
    rig.neck.rotation.set(nurse.pitch * 0.45, nurse.yaw * 0.45, 0); if (nb !== rig.neck) nb.rotation.set(nurse.pitch * 0.5, nurse.yaw * 0.5, 0);
    stepHands(d * flow);
  }

  // ---------------- Going grey ----------------
  // The edges of sight close in and lose their colour; tensing opens them. One
  // ring held in front of the eye: no pass, no filter, the same on every tier.
  let grey = null, greyK = 0;
  if (SEAT) {
    const n = 40, rr = [0.42, 0.60, 0.82, 1.12, 3.2], al = [0, 0.16, 0.55, 0.90, 1], pos = [], col = [], idx = [], c = new THREE.Color(0x24262a);
    rr.forEach((R, j) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832; pos.push(Math.cos(a) * R, Math.sin(a) * R, 0); col.push(c.r, c.g, c.b, al[j]); } }); for (let j = 0; j < rr.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
    grey = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide })); grey.position.z = -0.10; grey.renderOrder = 60; grey.frustumCulled = false; grey.visible = false; grey.userData.noCollide = grey.userData.noPick = grey.userData.ssaoSkip = true; camera.add(grey); if (!camera.parent) scene.add(camera);
  }

  // ---------------- The coach ----------------
  const NC = [[0.40, 11, 0.30], [0.52, 12, 0.32], [0.64, 14, 0.34], [0.74, 16, 0.36], [0.86, 18, 0.38]][rung];
  const skill = [
    { id: "nLook", icon: "👁", verb: "look", need: 3, text: window.t("dc.n.gLook", "Look straight at it, up close") },
    { id: "nPick", icon: "✋", verb: "pick", need: 2, text: window.t("dc.n.gPick", "Pick it up and turn it over") },
    { id: "nWatch", icon: "👁", verb: "ready", text: window.t("dc.n.gWatch", "Say go ahead, and watch the dose being drawn") },
    { id: "nTense", icon: "✊", verb: "tense", need: 2, text: window.t("dc.n.gTense", "Tense everything until you feel warm, twice") },
    { id: "nArm", icon: "💪", verb: "ready", text: window.t("dc.n.gArm", "Say when, and keep your arm still") },
  ][rung];
  const dare = [
    { id: "over", icon: "👣", need: 5, text: window.t("dare.n.over", "Stand right over the tray for five breaths") },
    { id: "rest", icon: "✋", verb: "pick", text: window.t("dare.n.rest", "Rest it, still wrapped, on your own arm") },
    { id: "air", icon: "👁", verb: "look", text: window.t("dare.n.air", "Keep watching while the nurse taps out the air") },
    { id: "spot", icon: "👁", verb: "look", text: window.t("dare.n.spot", "Look at the spot on your arm, not away") },
    { id: "goin", icon: "💉", verb: "ready", text: window.t("dare.n.goin", "One more small one: watch it go in") },
  ][rung];
  const coach = makeCreatureCoach({
    dare, kit: creatureKit("needles"), stage: document.getElementById("stage"),
    levelIdx: rung, intensity: rung >= 4 ? "apex" : rung >= 2 ? "alert" : "calm",
    dogName: window.t("coach.n.name", "the needle"), title: window.t(`level.needles.${rung}.title`, level.title),
    inZoneDist: SEAT ? 1.4 : 1.7, nearD: 0.35, farSpan: SEAT ? 1.6 : 3.0,
    sizeMul: NC[0], tau: NC[1], hFloor: NC[2], minHold: level.minHold || 12, coarse: IS_COARSE_POINTER,
    holdText: SEAT ? { begin: () => window.t("dc.n.hBeginSeat", "Say go ahead when you're ready. Nothing happens before that"), back: () => window.t("dc.n.hBackSeat", "Paused. Look back at it to carry on") } : null,
    expect: (() => { const e = window.__pendingExpect; return (e && e.phobia === "needles" && e.level === levelIdx) ? e : null; })(),
    goals: [skill,
      { id: "read", icon: "👁", need: 2, text: window.t("dc.n.gRead", "Name what your body and the room are doing") },
      { id: "settle", icon: "〰", need: 2, text: window.t("dc.gCheck", "Stay, and rate your fear twice") }],
  });
  coach.setFoot(window.t(`dc.n.foot.${rung}`, ["sealed, on the tray", "sealed, in your hand", "in the chair, a dose being drawn", "strap and swab, no needle", "the injection, when you say"][rung]));
  window.__coach = coach;
  let lastDist = 9;
  if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(() => coach.target(), (st) => coach.pulse(st, "event", lastDist));
  window.__holdPolicy = coach.holdPolicy;
  const sig = (id) => { if (disposed || document.hidden || document.querySelector(".tour-overlay:not(.dismiss), .countdown") || !coach.engaged) return false; return coach.signal(id, { dist: lastDist }); };
  const snd = (name, p, g) => { try { window.PhobiaAudio?.object?.(name, p ? { x: p.x, y: p.y, z: p.z } : undefined, g); } catch {} };
  const say = (key, en, ms = 4200) => coach.teach("nurse." + key + "." + Math.floor(clock), window.t("dc.n.t" + key, en), ms, true);
  const experiment = (n) => { try { window.PhobiaExperiments && window.PhobiaExperiments.signal(n); } catch {} };

  // ---------------- State ----------------
  let clock = 0, disposed = false, moved = 0, prevX = null, prevZ = null, ctl = null;
  let lookHeld = false, tenseHeld = false, tenseT = 0, tenseDone = false, tensed = 0, greyPulse = 0, warmth = 0, started = !SEAT, halted = false, flow = 1, awayT = 0, awaySaid = false;
  let dist = 9, sigGap = 5, bodyAt = 0, stare = 0, stareTotal = 0, dareT = 0, sightT = 9, focus = v3(0, 0, 0), watched = 0, frame = 0;
  // ---- the one long list of small steps ----
  const steps = []; let stepT = 0, step = null, waitingFor = null, loop = null, inLoop = false;
  const then = (dur, start, tick) => { steps.push({ dur, start, tick }); return then; };
  const gate = (name, start) => { steps.push({ dur: 0, gate: name, start }); };
  function runSteps(d) {
    if (!SEAT || !started) return;
    if (!step) {
      if (!steps.length) { if (loop) { inLoop = true; loop(); } if (!steps.length) return; }
      step = steps.shift(); stepT = 0; step.start && step.start(); if (step.gate) waitingFor = step.gate;
    }
    if (step.gate) { if (waitingFor) return; step = null; return; }
    stepT += d * flow; if (step.tick) step.tick(clamp01(stepT / step.dur), d * flow);
    if (stepT >= step.dur) step = null;
  }
  const syrO = syr ? thing(syr.group) : null, vialO = vial ? thing(vial.group) : null, swabO = swab ? thing(swab) : null, cottonO = cotton ? thing(cotton) : null;
  let capO = null;
  if (syr) { capO = thing(new THREE.Group()); add(capO.o); }
  const syrPt = (y) => v3(0, y, 0).applyQuaternion(syr.group.quaternion).add(syr.group.position), syrAx = () => v3(0, 1, 0).applyQuaternion(syr.group.quaternion);
  // The cap comes off as its own thing, and goes on again as part of the syringe.
  const capOff = () => { syr.group.updateMatrixWorld(true); capO.o.position.copy(syr.group.position); capO.o.quaternion.copy(syr.group.quaternion); capO.o.add(syr.cap); syr.capOn = false; };
  const capOn = () => { syr.group.add(syr.cap); syr.capOn = true; };
  if (syr) syr.capOn = true;
  const sight = (st, d2 = dist) => { coach.pulse(st, "sight", d2); };

  // ---------------- Drawing it up ----------------
  const FACE = SEAT ? EYE.clone().sub(ARM ? v3(0.8, 0, -0.6) : v3(0.44, 0.1, -1.0)).setY(0).normalize() : null;
  const W0 = v3(0.445, 0.110, -1.035);                         // where she holds it up, between you and the window
  const upQ = SEAT ? axisQuat(new THREE.Quaternion(), v3(0.03, 1, 0.02), FACE) : null;
  function drawUp() {
    const right = ND(-1, 0, 0), left = ND(1, 0, 0), dose = 0.5;
    then(1.1, () => { say("Draw", "Nurse: “I'll draw it up where you can see it.”"); move("L", 0.9, NL(-0.03, 1.05, 0.27), gripQ("L", ND(0, 0.5, 1), ND(-1, 0, 0.2)), "pinch"); move("R", 0.9, NL(-0.10, 1.06, 0.29), handQuat(new THREE.Quaternion(), ND(0.5, 0.2, 0.9), ND(0.5, -0.8, 0)), "rest"); });
    then(0.7, () => { move("L", 0.45, NL(-0.09, 1.03, 0.20), gripQ("L", ND(0, 0.5, 1), ND(-1, 0, 0.2)), "pinch", 0); });
    then(0.5, () => { snd("glove_snap", HANDS.R.p); sig("snap"); coach.pulse(0.22, "sound", dist); home("L", 0.8); });
    // up from the tray
    then(1.25, () => { nurse.look.copy(syr.group.position); const A = syrAx(); move("R", 1.15, syrPt(0.030), gripQ("R", A, v3(0, -0.8, 0).addScaledVector(right, -0.35).add(ND(0, 0, 0.35))), "pinch", 0.03); });
    then(1.5, () => { grab("R", syrO); snd("tray", syr.group.position, 0.5); bring("R", syrO, 1.4, W0, upQ, 0.02, gripQ("R", UP, right.clone().negate().add(ND(0, 0, 0.35)))); dist = 1.0; }, () => nurse.look.copy(syr.group.position));
    then(0.9, () => { move("L", 0.8, syrPt(0.106), gripQ("L", UP, left.clone().negate().add(v3(0, 0.05, 0))), "pinch", 0.02); });
    then(0.55, () => { capOff(); grab("L", capO); snd("cap_off", syr.group.position); bring("L", capO, 0.5, W0.clone().add(v3(0, 0.062, 0)), upQ, 0); dist = 0.8; });
    then(0.9, () => { sight(0.5); coach.note("bare"); });
    // the vial, upside down on the needle
    const capHome = tray.place(0.02, 0.000, 0.0046), capQ = axisQuat(new THREE.Quaternion(), v3(-0.9, 0, 0.30), UP);
    then(1.1, () => { bring("L", capO, 1.0, capHome.clone().addScaledVector(v3(-0.9, 0, 0.30).normalize(), -0.095), capQ, 0.04, gripQ("L", v3(-0.9, 0, 0.30), v3(0.25, -0.75, 0.65))); });
    then(0.95, () => { letGo(capO); move("L", 0.85, vial.group.position.clone().add(v3(0, 0.014, 0)), gripQ("L", UP, v3(0, -0.45, 0).addScaledVector(left, -0.6).add(ND(0, 0, 0.5))), "pinch", 0.05); });
    const vialHand = gripQ("L", v3(0, -1, 0), left.clone().negate().add(v3(0, 0.12, 0))), backHand = gripQ("L", UP, v3(0, -0.45, 0).addScaledVector(left, -0.6).add(ND(0, 0, 0.5)));
    const downQ = axisQuat(new THREE.Quaternion(), v3(0.03, -1, 0.02), FACE), vialAt = W0.clone().add(v3(0, SYR.point - 0.010 + 0.047, 0));
    then(1.7, () => { grab("L", vialO); bring("L", vialO, 1.6, vialAt.clone().add(v3(0, 0.030, 0)), downQ, 0.05, vialHand); });
    then(0.8, () => { bring("L", vialO, 0.75, vialAt, downQ, 0, vialHand); });
    then(0.7, () => { letGo(syrO); move("R", 0.65, () => {}, null, "pinch", 0.0); const h = HANDS.R; h.live = (p, q) => { p.copy(syrPt(syr.plateY() + 0.002)); q.copy(gripQ("R", UP, right.clone().negate().add(v3(0, 0.15, 0)))); }; });
    then(3.4, () => { coach.note("dose"); }, (k) => { const e = smooth(0, 1, k); syr.draw(0.02 + (dose + 0.05) * e, 0.0016 + 0.0016 * e); syr.bubbles.forEach((b, i) => { b.visible = e > 0.1 + i * 0.12; b.position.set(Math.cos(i * 2.2) * 0.0030, SYR.len - 0.0055 - i * 0.0052 - 0.004 * Math.sin(k * 6 + i), Math.sin(i * 2.2) * 0.0030); }); vial.drawn = e; if (looking) watched += 1 / 60; });
    then(0.8, () => { move("R", 0.7, syrPt(0.022), gripQ("R", UP, right.clone().negate()), "pinch", 0); coach.goalDone("nWatch"); });
    then(0.7, () => { grab("R", syrO); bring("L", vialO, 0.65, vialAt.clone().add(v3(0, 0.040, 0)), downQ, 0, vialHand); });
    then(1.6, () => { bring("L", vialO, 1.5, vial.home.p, vial.home.q, 0.05, backHand); });
    then(0.3, () => { letGo(vialO); snd("tray", vial.group.position, 0.4); });
    airOut();
    loop = airOut;
  }
  // Tapping the air up and out: a bead at the point says it is done.
  let rounds = 0;
  function airOut() {
    const left = ND(1, 0, 0), first = rounds === 0, watch0 = { on: 0, all: 0 };
    rounds++;
    if (!first) {
      then(1.2, () => { bring("R", syrO, 1.1, W0.clone().add(v3(-0.02, -0.055, 0.02)), axisQuat(new THREE.Quaternion(), v3(0.22, 1, 0.12), FACE), 0); nurse.look.copy(EYE); });
      then(2.4, () => { if (rounds % 2) { snd("glove_snap", HANDS.L.p, 0.8); sig("snap"); } });
      then(1.2, () => { bring("R", syrO, 1.1, W0, upQ, 0); nurse.look.copy(syrPt(0.05)); sight(0.42); });
    }
    then(0.9, () => { move("L", 0.8, syrPt(0.050).addScaledVector(left, 0.030), gripQ("L", UP, left.clone().negate()), "tap", 0.01); });
    for (let i = 0; i < 3; i++) {
      then(0.16, () => { move("L", 0.12, syrPt(0.050).addScaledVector(left, 0.007), gripQ("L", UP, left.clone().negate()), "tap", 0); });
      then(0.42, () => { snd("vial_tap", syr.group.position); move("L", 0.3, syrPt(0.050).addScaledVector(left, 0.028), gripQ("L", UP, left.clone().negate()), "tap", 0); syr.jolt = 1; }, (k) => { syr.bubbles.forEach((b, j) => { if (b.visible) b.position.y += (SYR.len - 0.0010 - b.position.y) * Math.min(1, k * 0.10 * (1 + j * 0.2)); }); });
    }
    then(0.5, () => home("L", 1.0));
    then(1.3, () => { syr.bubbles.forEach((b) => { b.visible = false; }); }, (k) => { const from = first ? 0.55 : 0.5; syr.draw(lerp(from, 0.5, k), 0.0032 * (1 - k)); syr.bead.visible = true; syr.bead.scale.setScalar(0.15 + 0.95 * smooth(0, 1, k)); });
    then(0.6, () => { sig("bead"); sight(0.40); dist = 0.68; });
    then(2.6, () => { if (coach.dareOpen && looking && dareT > 6) coach.dareDone(); });
    then(1.4, null, (k) => { syr.bead.scale.setScalar(1.1 * (1 - k)); syr.bead.position.y = SYR.point - 0.006 * k * k; if (k >= 1) { syr.bead.visible = false; syr.bead.position.y = SYR.point; } });
    then(1.6);
    void watch0;
  }

  // ---------------- The arm ----------------
  const toward = v3(0.05, -0.5, 0.86);                         // from her side, down onto your arm
  function strapOn() {
    const C = arm.strapC, X = arm.strapX;
    then(1.2, () => { nurse.look.copy(C); move("R", 1.1, arm.coil.position.clone().add(v3(0.03, 0.006, 0)), gripQ("R", v3(1, 0, 0), toward), "pinch"); move("L", 1.1, C.clone().add(v3(0.0, 0.10, -0.07)), gripQ("L", v3(-1, 0, 0), toward), "pinch"); dist = 1.0; });
    then(1.3, () => { arm.coil.visible = false; arm.strap.visible = arm.buckle.visible = true; arm.setStrap(1); snd("coat", C, 0.6); move("R", 1.2, () => {}, null, "pinch", 0.05); HANDS.R.live = (p, q) => { p.copy(arm.buckle.position).add(_a.set(0, 0.012, -0.008)); q.copy(gripQ("R", v3(1, 0, 0), toward)); }; move("L", 1.2, C.clone().addScaledVector(X, -0.066).add(v3(0, 0.026, 0)), gripQ("L", v3(-1, 0, 0), v3(0.0, -0.45, 1)), "pinch"); });
    then(1.6, () => { snd("strap", C); }, (k) => { arm.setStrap(1 - smooth(0.05, 0.9, k)); patient.squeeze = k; });
    then(0.5, () => { sig("strap"); coach.pulse(0.34, "touch", dist); arm.on = true; });
    then(1.6, null, (k) => arm.setVein(smooth(0, 1, k)));
  }
  const pressVein = () => {
    then(1.1, () => { nurse.look.copy(spot.p); move("L", 1.0, spot.p.clone().add(v3(0.075, 0.012, -0.045)), gripQ("L", v3(-1, 0, 0), v3(0.1, -0.35, 0.95)), "rest"); move("R", 1.0, spot.p.clone().add(v3(-0.004, 0.030, -0.006)), gripQ("R", v3(1, 0, 0), v3(0.12, -0.80, 0.6)), "tap"); });
    for (let i = 0; i < 2; i++) { then(0.35, () => move("R", 0.3, spot.p.clone().add(v3(-0.004, 0.006, -0.004)), gripQ("R", v3(1, 0, 0), v3(0.12, -0.80, 0.6)), "tap", 0), (k) => arm.setVein(1 - 0.6 * k)); then(0.45, () => { sight(0.18); move("R", 0.35, spot.p.clone().add(v3(-0.004, 0.026, -0.008)), gripQ("R", v3(1, 0, 0), v3(0.12, -0.80, 0.6)), "tap", 0); }, (k) => arm.setVein(0.4 + 0.6 * k)); }
  };
  const swabIt = () => {
    const q = gripQ("R", v3(1, 0, 0), v3(0.05, -0.75, 0.65)), lift = 0.0045;
    then(1.0, () => { nurse.look.copy(spot.p); move("R", 0.9, swab.position.clone().add(v3(0, 0.004, -0.004)), q, "pinch", 0.03); });
    then(0.9, () => { grab("R", swabO); move("R", 0.85, spot.p.clone().add(v3(0, lift, 0)), q, "pinch", 0.02); });
    then(2.8, () => { snd("swab", spot.p); sig("swab"); coach.pulse(0.30, "touch", dist); HANDS.R.live = null; }, (k) => { const a = k * 6.2832 * 2.2, R = 0.003 + 0.013 * k, x = spot.p.x + Math.cos(a) * R, z = spot.p.z + Math.sin(a) * R * 0.8, t = skin.top(x, z); const h = HANDS.R; h.tp.set(t.x, t.y + lift, t.z); h.fp.copy(h.tp); h.t = 1; arm.wet.material.opacity = smooth(0, 0.8, k); });
    then(1.0, () => { bring("R", swabO, 0.95, swab.home, new THREE.Quaternion(), 0.04); wetFor = 9; });
    then(0.3, () => { letGo(swabO); });
  };
  let wetFor = 0, swabbed = 0;
  function armCheck() {
    say("Arm", "Nurse: “Just the strap and the swab. The needle stays on the tray.”", 5000);
    strapOn(); pressVein(); swabIt();
    then(1.4, () => { home("R"); home("L"); nurse.look.copy(EYE); dist = 0.85; });
    loop = () => { then(5.5, () => { nurse.look.copy(EYE); }); if (swabbed++ % 2) { swabIt(); } else pressVein(); then(1.3, () => { home("R"); home("L"); sight(0.2); if (swabbed % 2) sig("strap"); }); };
  }

  // ---------------- The injection ----------------
  const IN = ARM ? v3(0.925, -0.372, 0.06).normalize() : null, jabQ = ARM ? axisQuat(new THREE.Quaternion(), IN, UP) : null;
  const jabAt = (depth, up = 0) => spot.p.clone().addScaledVector(IN, depth - SYR.point).add(v3(0, up, 0));
  let jabs = 0, inArm = false, afterJab = false;
  function injection() {
    say("Plan", "Nurse: “Strap, swab, and then I stop. You tell me when.”", 5200);
    strapOn(); pressVein(); swabIt(); prepare(); goIn();
  }
  const barrelGrip = () => gripQ("R", IN, v3(0.10, -0.42, 0.90));
  function prepare() {
    const right = ND(-1, 0, 0), up = v3(0.62, 0.0, -0.66), hq = axisQuat(new THREE.Quaternion(), v3(0.55, 0.80, 0.1), FACE);
    then(1.6, () => { nurse.look.copy(syr.group.position); NRturn = 0.45; move("R", 1.5, syrPt(0.006), gripQ("R", syrAx(), v3(-0.80, -0.55, -0.35)), "pinch", 0.04); move("L", 1.4, NL(0.02, 1.08, 0.28), restPose("L").q, "rest"); });
    then(1.7, () => { grab("R", syrO); snd("tray", syr.group.position, 0.5); NRturn = 0; bring("R", syrO, 1.6, up, hq, 0.05, gripQ("R", v3(0.55, 0.80, 0.1), v3(-0.25, -0.05, 1))); }, () => nurse.look.copy(syr.group.position));
    then(0.9, () => { move("L", 0.8, syrPt(0.106), gripQ("L", syrAx(), ND(-1, -0.1, 0.25)), "pinch", 0.02); });
    then(0.6, () => { capOff(); grab("L", capO); snd("cap_off", syr.group.position); bring("L", capO, 0.55, up.clone().addScaledVector(syrAx(), 0.065), hq, 0); dist = 0.75; });
    then(1.1, () => { sight(0.5); }, (k) => { syr.bead.visible = true; syr.bead.scale.setScalar(smooth(0.2, 1, k)); });
    then(1.2, () => { sig("bead"); });
    then(1.0, () => { bring("L", capO, 0.9, v3(PT.elbow.x - 0.02, ARM_TOP + 0.005, PT.elbow.z - 0.052).addScaledVector(v3(-1, 0, 0), -0.02), axisQuat(new THREE.Quaternion(), v3(-1, 0, 0.05), UP), 0.03); }, (k) => syr.bead.scale.setScalar(1 - k));
    then(1.3, () => { letGo(capO); syr.bead.visible = false; });
  }
  let NRturn = 0;
  const DISH = tray.dish.clone().add(v3(-0.050, 0.030, 0.006)), dishQ = axisQuat(new THREE.Quaternion(), v3(0.93, -0.16, 0.10), UP);
  function goIn() {
    // Ten centimetres off, and there she stops.
    then(2.0, () => { nurse.near = true; nurse.look.copy(spot.p); bring("R", syrO, 1.9, jabAt(-0.055, 0.020), jabQ, 0.02, barrelGrip()); move("L", 1.6, spot.p.clone().add(v3(0.070, 0.010, -0.050)), gripQ("L", v3(-1, 0, 0), v3(0.1, -0.35, 0.95)), "rest"); PT.keepOpen = true; });
    then(0.4, () => { dist = 0.55; sight(0.55); if (rung === 4) sig("pull"); });
    gate("when", () => { say(jabs ? "When2" : "When", jabs ? "Nurse: “Same again, just as small. Say when.”" : "Nurse: “Ready when you are. Say when.”", 5200); });
    const d0 = 0.011;
    then(1.0, () => { dist = 0.38; bring("R", syrO, 0.95, jabAt(-0.002), jabQ, 0); });
    then(0.55, () => { inArm = true; dareSeen = dareAll = 0; coach.pulse(0.62, "sight", 0.3); snd("coat", spot.p, 0.25); bring("R", syrO, 0.5, jabAt(d0), jabQ, 0); });
    then(2.0, () => { sig("pull"); jabV = syr.vol; }, (k) => { syr.draw(jabV * (1 - smooth(0.05, 0.95, k))); arm.setStrap(smooth(0.1, 0.5, k)); arm.setVein(1 - 0.8 * smooth(0.2, 0.9, k)); });
    then(0.55, () => { bring("R", syrO, 0.5, jabAt(-0.030, 0.004), jabQ, 0); });
    then(0.5, () => { inArm = false; afterJab = true; nurse.near = false; arm.dot.visible = true; jabs++; coach.note("jab"); coach.goalDone("nArm"); if (jabs > 1 && coach.dareOpen && dareSeen > dareAll * 0.6) coach.dareDone(); say("Done", "Nurse: “All done. That was the whole of it.”", 4200); dist = 0.7; arm.strap.visible = arm.buckle.visible = false; arm.on = false; });
    // cotton, pressed for a moment; then the round plaster
    then(0.9, () => { move("L", 0.8, cotton.position.clone().add(v3(0, 0.003, 0)), gripQ("L", v3(-1, 0, 0), v3(-0.1, -0.7, 0.7)), "pinch"); NRturn = 0.5; nurse.look.copy(tray.dish); bring("R", syrO, 1.6, DISH.clone().add(v3(0, 0.10, 0)), dishQ, 0.05); });
    then(0.8, () => { grab("L", cottonO); bring("L", cottonO, 0.75, spot.p.clone().addScaledVector(spot.n, 0.0075), new THREE.Quaternion(), 0.015); });
    then(0.9, () => { arm.dot.visible = false; snd("swab", spot.p, 0.6); if (sig("swab")) swabbed++; nurse.look.copy(spot.p); bring("R", syrO, 0.8, DISH, dishQ, 0); });
    then(2.2, () => { snd("tray", tray.dish); letGo(syrO); NRturn = 0; move("R", 1.3, arm.sheet, gripQ("R", v3(1, 0, 0), v3(0, -0.8, 0.6)), "pinch", 0.05); });
    then(0.9, () => { arm.patch.visible = true; arm.patch.position.copy(arm.sheet); grab("R", patchO); bring("L", cottonO, 0.85, cotton.home, new THREE.Quaternion(), 0.03); move("R", 0.85, spot.p.clone().add(v3(0, 0.022, -0.004)), gripQ("R", v3(1, 0, 0), v3(0, -0.8, 0.6)), "pinch", 0.02); });
    then(0.6, () => { letGo(cottonO); move("R", 0.5, spot.p.clone().add(v3(0, 0.006, -0.002)), gripQ("R", v3(1, 0, 0), v3(0, -0.8, 0.6)), "tap", 0); });
    then(1.0, () => { letGo(patchO); arm.patch.visible = false; arm.plaster.visible = true; snd("wrapper", spot.p, 0.5); });
    then(1.4, () => { home("R"); home("L"); nurse.look.copy(EYE); PT.keepOpen = false; });
    loop = afterCare;
  }
  let jabV = 0.5, dareSeen = 0, dareAll = 0, patchO = null, second = false;
  if (rung === 4) {
    arm.patch = add(new THREE.Mesh(K.cyl(0.0112, 0.0112, 0.0010, 24), new THREE.MeshStandardMaterial({ color: 0xcf9f76, roughness: 0.7 }))); arm.patch.visible = false; arm.patch.userData.noCollide = arm.patch.userData.noPick = true; patchO = thing(arm.patch);
    arm.sheet = v3(PT.elbow.x - 0.055, ARM_TOP + 0.003, PT.elbow.z - 0.074); const p = add(new THREE.Mesh(K.box(0.030, 0.0008, 0.030), new THREE.MeshStandardMaterial({ color: 0xdfe0da, roughness: 0.9 }))); p.position.copy(arm.sheet).y -= 0.001; const dd = add(new THREE.Mesh(K.cyl(0.0112, 0.0112, 0.0010, 24), arm.patch.material)); dd.position.copy(arm.sheet); arm.spare = dd; for (const q of [p, dd]) q.userData.noCollide = q.userData.noPick = q.receiveShadow = true;
  }
  // Afterwards she tidies: the arm, the plaster, the cotton still in sight.
  function afterCare() {
    if (coach.dareOpen && !second) { if (waitingFor !== "again") gate("again", () => { second = true; }); then(0.1, () => secondOne()); return; }
    then(6, () => { nurse.look.copy(EYE); });
    then(1.0, () => { nurse.look.copy(spot.p); move("R", 0.95, spot.p.clone().add(v3(0, 0.007, -0.002)), gripQ("R", v3(1, 0, 0), v3(0, -0.8, 0.6)), "tap", 0.02); });
    then(1.2, () => { snd("swab", spot.p, 0.6); sig("swab"); coach.pulse(0.18, "touch", dist); });
    then(1.2, () => home("R"));
  }
  function secondOne() {
    // A fresh one from the tray; the same steps, a little quicker for being known.
    { const used = syr.group.clone(); used.traverse((o) => { o.userData = { noCollide: true, noPick: true }; }); add(used); }
    capOn(); afterJab = false; syr.draw(0.35); syr.group.position.copy(syr.home.p); syr.group.quaternion.copy(syr.home.q); spot.p = skin.top(PT.elbow.x - 0.046, PT.elbow.z + 0.016); spot.n = skin.normal(PT.elbow.x - 0.046, PT.elbow.z + 0.016); arm.dot.position.copy(spot.p).addScaledVector(spot.n, 0.0002);
    arm.plaster = arm.plaster2(); arm.spare.visible = true;
    say("Second", "Nurse: “One more, just as small. This one you can watch.”", 4600);
    strapOn(); swabIt(); prepare(); goIn();
  }
  if (rung === 4) arm.plaster2 = () => { const m = arm.plaster.clone(); const g = plasterAt(spot.p); g.setAttribute("color", arm.plaster.geometry.attributes.color.clone()); m.geometry = g; m.visible = false; m.userData.noCollide = m.userData.noPick = true; add(m); return m; };

  // ---------------- What you can do ----------------
  function ready() {
    if (!SEAT) return;
    if (halted) { halted = false; return; }
    if (!started) { started = true; coach.note("ready"); [null, null, drawUp, armCheck, injection][rung](); return; }
    if (waitingFor) waitingFor = null;
  }
  function wait() {
    if (!SEAT || !started || halted) { if (SEAT && !started) say("NotYet", "Nurse: “Of course. I haven't started.”", 3000); return; }
    halted = true; coach.note("stop"); coach.safety("wait");
    nurse.backV.copy(rung === 4 && syrO.by ? IN.clone().multiplyScalar(-0.075).add(v3(0, 0.020, 0)) : ARM ? v3(0, 0.05, -0.06) : v3(0, -0.02, 0));
    say("Stop", "Nurse: “Of course. I've stopped. Take your time.”", 4000);
  }
  // ---- the wrapped one, in your own hand ----
  const RESTP = { p: v3(0, 0, 0), q: new THREE.Quaternion() };
  let held = false, heldK = 0, turnK = 0, turned = false, onArm = 0, armRest = false, pickAt = -9, nearTray = false;
  const HOLD = { pos: [0.135, -0.150, -0.330], rot: [0.62, 0.10, -0.62], grip: "pinch" };
  function pick() {
    if (rung !== 1) return;
    if (!held) {
      if (!nearTray) { coach.teach("near" + Math.floor(clock / 5), window.t("dc.n.tNearer", "A little closer to the tray first."), 2600, true); return; }
      held = true; pickAt = clock; snd("wrapper", pouch.group.position); coach.note("pick"); coach.goalCount("nPick", turned ? 2 : 1); coach.setVerb("nPick", "look"); coach.pulse(0.45, "sight", 0.4); return;
    }
    if (coach.dareOpen) { armRest = !armRest; snd("wrapper"); return; }
    if (armRest) { armRest = false; return; }
    if (!nearTray) { coach.teach("back" + Math.floor(clock / 5), window.t("dc.n.tPutBack", "Put it back on the tray, over by the lamp."), 2600, true); return; }
    held = false; snd("tray", pouch.home.p); coach.safety("put");
  }
  function setLook(on) { if (on === lookHeld) return; lookHeld = on; }
  function setTense(on) {
    if ((on && !canTense()) || on === tenseHeld) return; tenseHeld = on;
    if (on) { tenseT = 0; tenseDone = false; snd("coat"); } else if (!tenseDone && tenseT > 1.2) coach.teach("tenseMore" + Math.floor(clock / 4), window.t("dc.n.tTenseMore", "Good. Hold it a little longer next time, about eight seconds."), 3200, true);
  }
  const press = { look: setLook, tense: setTense }, tap = { pick, ready, wait };
  function wireCmds() {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="needles"]'); if (!bar || bar.dataset.wired === "1") return; bar.dataset.wired = "1";
    bar.querySelectorAll("[data-cmd]").forEach((b) => {
      const c = b.dataset.cmd;
      if (press[c]) { const off = () => { press[c](false); b.classList.remove("pressed"); }; b.addEventListener("pointerdown", (e) => { e.stopPropagation(); press[c](true); b.classList.add("pressed"); }); for (const n of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(n, off); b.onclick = (e) => e.stopPropagation(); }
      else if (tap[c]) b.onclick = (e) => { e.stopPropagation(); tap[c](); };
    });
  }
  const timers = [setTimeout(wireCmds, 0), setTimeout(wireCmds, 400)];
  const KEYS = { KeyZ: ["look"], KeyT: ["tense"], KeyE: [rung === 1 ? "pick" : "ready"] };
  const onKey = (e) => { const k = KEYS[e.code]; if (!k || e.repeat || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return; const c = k[0], down = e.type === "keydown"; if (press[c]) { press[c](down); document.querySelector(`.scene-cmd-bar[data-scene="needles"] [data-cmd="${c}"]`)?.classList.toggle("pressed", down); } else if (down) tap[c](); };
  const letAll = () => { setLook(false); setTense(false); document.querySelectorAll('.scene-cmd-bar[data-scene="needles"] .pressed').forEach((b) => b.classList.remove("pressed")); };
  window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKey); window.addEventListener("blur", letAll); document.addEventListener("visibilitychange", letAll);
  const label = (c, txt) => { const l = document.querySelector(`.scene-cmd-bar[data-scene="needles"] [data-cmd="${c}"] .cmd-label`); if (l && l.textContent !== txt) l.textContent = txt; };

  // ---------------- Seeing ----------------
  const _dir = v3(0, 0, 0), _eye = v3(0, 0, 0), _t = v3(0, 0, 0);
  const cosTo = (p) => { camera.getWorldDirection(_dir); camera.getWorldPosition(_eye); return _dir.dot(_t.copy(p).sub(_eye).normalize()); };
  let looking = false, baseFov = null, fovMode = null, fromTp = false, synced = false, leanK = 0;
  function whereItIs() {
    if (!SEAT) return focus.copy(held ? pouch.group.position : pouch.home.p);
    if (rung === 2) return focus.copy(syr.group.position).add(_t.set(0, 0.045, 0).applyQuaternion(syr.group.quaternion));
    if (rung === 3 || !syrO.by || afterJab) return focus.copy(spot.p);
    { const p = syrPt(0.085), far = smooth(0.12, 0.24, p.distanceTo(spot.p)); return focus.copy(spot.p).lerp(p, lerp(0.5, 1, far)); }
  }
  function lookCloser(c, d) {
    if (baseFov == null || c.cameraMode !== fovMode) { baseFov = camera.fov; fovMode = c.cameraMode; }
    const on = lookHeld && !(rung === 1 && held);
    if (on && !fromTp && c.cameraMode === "tp") { fromTp = true; synced = false; c.cameraMode = "fp"; fovMode = "fp"; }
    if (fromTp) {
      if (on && !synced && c.cameraMode === "fp" && c.tpBlend < 0.3) { synced = true; const f = camera.fov; c.setCameraMode("fp", false); if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } }
      if (on && c.cameraMode === "fp") c.tpBlend -= c.tpBlend * Math.min(1, d * 6);
      if (!on) { if (c.cameraMode === "fp") { const f = camera.fov; c.setCameraMode("tp", false); if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } } fromTp = false; fovMode = c.cameraMode; }
    }
    const f = whereItIs(); camera.getWorldPosition(_eye); const D = Math.max(0.2, _eye.distanceTo(f)), eyeK = clamp01((0.3 - (c.tpBlend || 0)) / 0.3);
    const size = [0.24, 0.24, 0.24, 0.24, 0.24][rung], lens = Math.max(15, Math.min(48, 2 * Math.atan(size / 2 / D) * 57.3)) * (camera.aspect < 0.8 ? 1.5 : 1), want = on ? baseFov + (Math.min(baseFov, lens) - baseFov) * eyeK : baseFov;
    if (Math.abs(camera.fov - want) > 0.05) { camera.fov += (want - camera.fov) * Math.min(1, d * (on ? 3.6 : 5)); camera.updateProjectionMatrix(); }
    if (on && c._lookTo) {
      const ex = f.x - _eye.x, ey = f.y - _eye.y, ez = f.z - _eye.z, dy = Math.atan2(Math.sin(Math.atan2(-ex, -ez) - c.yaw), Math.cos(Math.atan2(-ex, -ez) - c.yaw)), dp = Math.atan2(ey, Math.hypot(ex, ez)) - c.pitch, reach = SEAT ? 2.4 : 1.3;
      if (Math.abs(dy) < reach && D < 4.5) { const k = Math.min(1, d * (3 + 2 * eyeK)); c._lookTo(c.yaw + dy * k, c.pitch + dp * k); }
    }
  }

  // Walking up to a tray, your eyes go down to it. Someone who only walks (one
  // thumb on the stick) used to arrive looking at the wall above it, and was
  // told they had turned away. A hand on the view always wins, for good.
  let eyesY = null, eyesP = null, eyesOwn = false;
  function eyesDown(c, d, flat) {
    if (SEAT || eyesOwn || held || lookHeld || !c._lookTo) { eyesY = null; return; }
    const y0 = c._yawT ?? c.yaw, p0 = c._pitchT ?? c.pitch;
    if (c.dragging || (eyesY != null && (Math.abs(y0 - eyesY) > 0.015 || Math.abs(p0 - eyesP) > 0.015))) { eyesOwn = true; return; }
    eyesY = y0; eyesP = p0; if (flat > 2.3 || clock < 1) return;
    const f = whereItIs(); camera.getWorldPosition(_eye); const ex = f.x - _eye.x, ey = f.y - _eye.y, ez = f.z - _eye.z, w = Math.atan2(-ex, -ez) - y0, dy = Math.atan2(Math.sin(w), Math.cos(w));
    if (Math.abs(dy) > 1.0) return; const k = Math.min(1, d * 1.9 * clamp01((2.3 - flat) / 0.8));
    c._lookTo(y0 + dy * k, p0 + (Math.atan2(ey, Math.hypot(ex, ez)) - (camera.aspect < 0.8 ? 0.12 : 0) - p0) * k); eyesY = c._yawT ?? c.yaw; eyesP = c._pitchT ?? c.pitch;
  }

  // Only what throws a shadow you could see is drawn into the shadow map: at
  // 512 a cap or a collar is one texel, and each is one more draw.
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return; if (/^(cuffs|neck)$/.test(o.name) || /_wrist$/.test(o.parent && o.parent.name || "") || (PT && o.name === "hand" && o.parent === PT.L.hand)) { o.castShadow = false; return; }
    if (!LOW || o.isSkinnedMesh) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() < 0.075) o.castShadow = false;
  });

  // ---------------- The return ----------------
  const LANTERN = { x: WIN.cx + 0.36, y: -1 + WIN.y0 + 0.017, z: ROOM.z0 - 0.075, mount: "ground", ry: 0.3, scale: 0.62, maxI: SET ? SET.lanternMax : 0.30, kindleAt: "end" };
  const _n = v3(0, 0, 0), _f = v3(0, 0, 0), _p = v3(0, 0, 0), _x = v3(0, 0, 0), _y = v3(0, 0, 0), _z = v3(0, 0, 0), pocket = { p: v3(0, 0, 0), q: new THREE.Quaternion() };
  // Where the pouch is while you have it, every frame after the hands are posed.
  function placePouch() {
    const hh = active && active.hands, g = pouch.group; if (!held && heldK <= 0.001) { g.position.copy(pouch.home.p); g.quaternion.copy(pouch.home.q); return; }
    const fp = hh && hh.cameraMode === "fp" && !(ctl && ctl.tpBlend > 0.4); let ok = false;
    camera.updateMatrixWorld();
    if (fp) {
      // Across the view, from the fingers up toward the left; turning about its length.
      hh.getPinchPoint(_p); const a = -0.34 - 0.10 * leanK, ph = turnK * Math.PI; _x.set(-Math.cos(a), -Math.sin(a), 0.10).normalize(); _y.set(0.05, 0.42, 0.90); _y.addScaledVector(_x, -_x.dot(_y)).normalize(); _y.applyAxisAngle(_x, ph); _z.crossVectors(_x, _y);
      pocket.q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); pocket.p.copy(_p).addScaledVector(_x, 0.074); camera.localToWorld(pocket.p); pocket.q.premultiply(camera.getWorldQuaternion(_q)); ok = true;
    } else {
      const b = active && active.body, h = b && b.arms && b.arms.find((q) => q.side < 0); if (h) { h.hand.updateWorldMatrix(true, true); pocket.p.set(0.012, -0.098, -0.030); h.hand.localToWorld(pocket.p); h.hand.getWorldQuaternion(_q); pocket.q.setFromAxisAngle(_x.set(0, 0, 1), 0.35).multiply(_q2.setFromAxisAngle(_y.set(1, 0, 0), -1.35 + turnK * Math.PI)); pocket.q.premultiply(_q); pocket.p.add(_x.set(0.062, 0, 0).applyQuaternion(pocket.q)); ok = true; }
    }
    if (!ok) return;
    if (onArm > 0.01) { const w = restOnArm(fp); if (w) { const e = smooth(0, 1, onArm); pocket.p.lerp(w.p, e); pocket.q.slerp(w.q, e); } }
    const e = smooth(0, 1, heldK); g.position.lerpVectors(pouch.home.p, pocket.p, e); g.quaternion.slerpQuaternions(pouch.home.q, pocket.q, e);
  }
  // On the inside of your own left forearm, held out palm up.
  function restOnArm(fp) {
    const hh = active && active.hands; let fore = null;
    if (fp) fore = hh && hh.left && hh.left.userData.arm && hh.left.userData.arm.fore;
    if (fp && fore) { fore.updateWorldMatrix(true, false); const e = fore.matrixWorld.elements; _y.set(e[4], e[5], e[6]).normalize(); RESTP.p.set(e[12], e[13], e[14]); }
    else { const b = active && active.body, h = b && b.arms && b.arms.find((q) => q.side > 0); if (!h) return null; h.wrist.getWorldPosition(RESTP.p); h.elbow.getWorldPosition(_y); _y.sub(RESTP.p); RESTP.p.addScaledVector(_y, 0.42); _y.normalize(); }
    _n.set(0, 1, 0).addScaledVector(_y, -_y.y).normalize(); _z.crossVectors(_y, _n); RESTP.q.setFromRotationMatrix(_m.makeBasis(_y, _n, _z)); RESTP.p.addScaledVector(_n, fp ? 0.034 : 0.036); return RESTP;
  }

  let flickT = 6, flick = 1, wasEng = false, spotShown = null;
  function roomLife(d, k) {
    if (R) { place.tick(clock, k); lamp.light.intensity = LAMP_I * (1 - 0.18 * k) * (1 + 0.10 * warmth); return; }
    // The tube: a slow hum of a flicker, and now and then two quick dips.
    const still = calm || steadyLight();
    flickT -= d; if (flickT < 0) flickT = 9 + Math.random() * 14;
    const dip = flickT < 0.5 && !still ? 1 - 0.30 * Math.max(0, Math.sin(flickT * 25)) : 1; flick += (dip - flick) * Math.min(1, d * 30);
    const f = flick * (1 + (still ? 0 : 0.018 * Math.sin(clock * 9.1) * Math.sin(clock * 2.3)));
    place.lights.tube.intensity = TUBE_I * f * (1 - 0.30 * k); place.glow[0].material.color.copy(place.glow[0].userData.base).multiplyScalar(0.80 + 0.20 * f); if (place.glow[1]) place.glow[1].material.color.copy(place.glow[1].userData.base).multiplyScalar(0.55 + 0.45 * Math.max(0, Math.sin(clock * 7.3) * Math.sin(clock * 3.1)) * (still ? 0 : 1));
    place.lights.hemi.intensity = HEMI_I * (1 - 0.32 * k); lamp.light.intensity = LAMP_I * (1 - 0.18 * k) * (1 + 0.10 * warmth);
    if (place.clockSec) place.clockSec.rotation.z = -Math.floor(clock) / 60 * Math.PI * 2;
  }
  // (By day the clinic's other rooms are in its sound bed: audio.js, startDayClinicLife.)
  const ELSE = R ? [] : [["far_door", v3(-3.0, 0, 2.9)], ["steps_above", v3(0.4, 1.9, -0.4)], ["vent_swell", v3(1.4, 1.6, -1.6)]];
  let elseAt = 11;

  const out = {
    controls: SEAT ? {
      mode: "walkable", initialPos: [EYE.x, 0, EYE.z], initialYaw: rung === 2 ? 0.72 : 0.56, initialPitch: rung === 2 ? -0.17 : -0.42,
      bounds: { minX: EYE.x, maxX: EYE.x, minZ: EYE.z, maxZ: EYE.z }, speed: 0, lookSpeed: 0.003,
      pitchMin: -1.15, pitchMax: 0.8, yawMin: -0.35, yawMax: 2.75, cameraModeLocked: "fp", neck: false,
    } : {
      mode: "walkable", initialPos: [-1.32, 0, 3.20], initialYaw: -0.30, initialPitch: -0.12,
      bounds: { minX: HALL.x0 + 0.35, maxX: ROOM.x1 - 0.35, minZ: ROOM.z0 + 0.35, maxZ: HALL.z1 - 0.35 },
      speed: 1.1, runSpeed: 1.85, lookSpeed: 0.0035,
      tpContain: { minX: HALL.x0 + 0.15, maxX: HALL.x1 - 0.15, minZ: ROOM.z0 + 0.15, maxZ: HALL.z1 - 0.12, maxY: HALL.top - 0.10, after: 0 },
    },
    still: SEAT, eyeY: SEAT ? EYE.y : undefined,
    body: SEAT ? false : undefined, hands: SEAT ? undefined : { skinColor: 0xd4a07a, sleeveColor: 0x3d3d45 },
    travelerTone: SET ? SET.travelerTone : 0.80, travelerEnv: SET ? SET.travelerEnv : 0.6,
    collisionObjects: K.solids,
    corners: SET ? SET.corners : undefined, bloom: SET ? SET.bloom : { strength: 0.24, threshold: 0.95 }, environment: envRT ? envRT.texture : false,
    surface: "hard", groundY: -1, cameraFar: 40, lantern: LANTERN,
    afterPose() { if (pouch) placePouch(); },
    update(t, controls, dt) {
      const d = Math.min(0.1, dt || 0.016); clock += d; frame++; if (!controls) return; ctl = controls;
      const px = controls.position.x, pz = controls.position.z;
      if (prevX != null) moved += Math.hypot(px - prevX, pz - prevZ); prevX = px; prevZ = pz;
      // ---- how far, how closely ----
      const f = whereItIs(), c = cosTo(f), blockedView = !SEAT && pz > ROOM.z1 && Math.abs(px + 1.05) > 0.9;
      looking = !blockedView && (c > (SEAT ? 0.80 : 0.78) || (held && !armRest) || (rung >= 3 && NR && cosTo(NR.fig.position.clone().setY(0.35)) > 0.90));
      const close = !blockedView && (c > 0.965 || (held && lookHeld));
      const flat = Math.hypot(px - tray.place(0, 0).x, pz - tray.place(0, 0).z);
      nearTray = !SEAT && flat < 1.15; eyesDown(controls, d, flat);
      if (looking) awayT = 0; else awayT += d;
      if (awayT > 3.2 && !awaySaid && coach.engaged) { awaySaid = true; coach.note("away"); coach.safety("away"); } else if (looking) awaySaid = false;
      const blocked = awayT > 3.2;
      if (!SEAT) lastDist = held ? (armRest ? 0.30 : lookHeld ? 0.36 : 0.5) : Math.max(0.35, flat - 0.25);
      else lastDist = !started ? 9 : dist + (halted ? 0.25 : 0);
      // Each time it comes back into view, or you come closer, is its own small wave.
      if (!SEAT) { if (!looking) sightT += d; else { if (sightT > 4 && flat < 2.6) coach.pulse(0.30, "sight", lastDist); sightT = 0; } }
      // ---- unbroken looking ----
      if (close && coach.engaged) { stare += d; if (stare > 5) { stare = 0; experiment("needle.look"); } } else stare = 0;
      if (rung === 0 && lookHeld && close && flat < 1.35) { const was = Math.floor(stareTotal / 2.4); stareTotal += d; if (Math.floor(stareTotal / 2.4) > was) { coach.goalCount("nLook", Math.floor(stareTotal / 2.4)); coach.pulse(0.14, "sight", lastDist); } }
      // ---- the nurse, and what she is holding ----
      // (and she never starts the injection behind a card: she waits until it is gone)
      const go = SEAT && !halted && !(blocked && rung >= 2) && !(rung === 4 && !inArm && coach.reading); flow += ((go ? 1 : 0) - flow) * Math.min(1, d * 9); if (flow < 0.01) flow = 0;
      if (SEAT) {
        nurse.back += ((halted ? 1 : 0) - nurse.back) * Math.min(1, d * 3.4);
        if (halted) nurse.look.copy(EYE);
        runSteps(d);
        NR.fig.rotation.y += (N.face - NRturn * 0.55 - NR.fig.rotation.y) * Math.min(1, d * 2.4);
        poseNurse(d);
        if (vial) { vial.liquid.position.y += (((_t.set(0, 1, 0).applyQuaternion(vial.group.quaternion).y) < 0 ? 0.0092 : 0) - vial.liquid.position.y) * Math.min(1, d * 6); vial.liquid.scale.y = 1 - 0.22 * (vial.drawn || 0); }
        if (inArm) { dareAll += d; if (close || c > 0.93) dareSeen += d; }
        if (wetFor > 0) { wetFor -= d * flow; arm.wet.material.opacity = Math.min(arm.wet.material.opacity, smooth(0, 5, wetFor)); }
        // ---- you ----
        const still = rung === 4 && (nurse.near || inArm);
        if (tenseHeld) { tenseT += d; if (tenseT > 8 && !tenseDone) { tenseDone = true; warmth = 1; tensed++; coach.note("tense"); coach.goalCount("nTense", tensed); experiment("needle.tense"); snd("gasp", null, 0.5); } }
        patient.fist += ((tenseHeld ? 1 : 0) - patient.fist) * Math.min(1, d * 6); patient.tremble = patient.fist * clamp01(tenseT / 3) * (tenseHeld ? 1 : 0.4); PT.keepOpen = still;
        poseSelf(clock); PT.fig.updateMatrixWorld(true);
        warmth = Math.max(tenseHeld ? clamp01(tenseT / 6) : 0, warmth - d / 14);
      }
      if (rung === 1) {
        heldK = clamp01(heldK + (held ? d / 0.55 : -d / 0.5)); const hh = active && active.hands, tpv = hh && hh.cameraMode === "tp";
        leanK += ((held && lookHeld && !armRest ? 1 : 0) - leanK) * Math.min(1, d * 4);
        if (held && lookHeld && !armRest) { turnK += d / 2.6; if (turnK >= 1 && !turned) { turned = true; coach.goalCount("nPick", 2); snd("wrapper"); coach.pulse(0.28, "sight", 0.36); } if (turnK >= 2) turnK -= 2; } else { const to = Math.round(turnK); turnK += (to - turnK) * Math.min(1, d * 3); if (turnK > 1.98) turnK = 0; }
        onArm = clamp01(onArm + (armRest && held ? d / 0.9 : -d / 0.7));
        if (hh) {
          camera.getWorldDirection(_f); const fl = Math.max(0.2, Math.hypot(_f.x, _f.z)), fx = _f.x / fl, fz = _f.z / fl;
          if (held && !tpv) { HOLD.pos[0] = 0.135 - 0.050 * leanK; HOLD.pos[1] = -0.150 + 0.045 * leanK - 0.02 * onArm + Math.max(0, -controls.pitch - 0.5) * 0.10; HOLD.pos[2] = -0.330 + 0.045 * leanK - 0.02 * onArm; hh.setHold(HOLD); } else if (hh._hold) hh.clearHold();
          if (armRest && held) { _p.set(px + fx * 0.36 + fz * 0.02, tpv ? 0.16 : 0.30 + Math.max(-0.12, controls.pitch * 0.18), pz + fz * 0.36 - fx * 0.02); hh.setReachTarget(_p, { hand: "left", grip: "flat", normal: _n.set(0, -1, 0), palm: true, fingers: _x.set(fx * 0.55 - fz * 0.8, 0.05, fz * 0.55 + fx * 0.8).normalize(), contact: false, maxReach: 0.8, curl: 0.12 }); }
          else if (held && tpv) { _p.set(px + fx * 0.40 - fz * 0.10, 0.22, pz + fz * 0.40 + fx * 0.10); hh.setReachTarget(_p, { hand: "right", grip: "wrap", normal: _n.set(0.2 * fx, -1, 0.2 * fz), palm: true, fingers: _x.set(fx + fz * 0.4, 0.1, fz - fx * 0.4).normalize(), contact: false, maxReach: 0.8, curl: 0.55 }); }
          else if (!held && clock - pickAt > 0.1 && hh._reach) hh.clearReachTarget();
        }
        if (coach.dareOpen) { dareT = armRest && onArm > 0.95 ? dareT + d : 0; if (dareT > 4) coach.dareDone(); }
        label("pick", !held ? window.t("cmd.n.pick", "Pick it up") : armRest ? window.t("dc.n.cLift", "Lift it off") : coach.dareOpen ? window.t("dc.n.cRest", "Rest it on your arm") : window.t("dc.n.cBack", "Put it back"));
      }
      if (rung === 0 && coach.dareOpen) { const over = flat < 0.82 && cosTo(pouch.home.p) > 0.86; dareT = over ? dareT + d : dareT; coach.dareCount(Math.floor(dareT / 3.2)); }
      if (rung === 2 && coach.dareOpen) { dareT = looking ? dareT + d : 0; if (dareT > 14 && syr.bead.visible) coach.dareDone(); }
      if (rung === 3 && coach.dareOpen) { dareT = cosTo(spot.p) > 0.955 ? dareT + d : Math.max(0, dareT - d); if (dareT > 8) coach.dareDone(); }
      lookCloser(controls, d);
      // ---- the button that matters now ----
      if (SEAT) {
        const need = !started || halted || waitingFor ? "ready" : null; if (need !== spotShown) { spotShown = need; try { window.TrialHud && window.TrialHud.want("spot", need); } catch {} }
        if (rung === 2) coach.setVerb("nWatch", started && !halted ? "look" : "ready");
        if (rung === 3) coach.setVerb("nTense", arm.on ? "tense" : started ? "look" : "ready");
        if (rung === 4) coach.setVerb("nArm", !started || halted || waitingFor ? "ready" : "tense");
      }
      // ---- the coach ----
      coach.update(d, { dist: lastDist, gaze: looking ? 1 : 0.3, dogToward: 0, px: null, pz: null, dogX: null, dogZ: null, onScreen: true, dogGazing: false, trust: null, exposureBlocked: blocked });
      const eng = coach.engaged, al = coach.alarm || 0; if (eng && !wasEng) sigGap = Math.max(sigGap, 5); wasEng = eng;
      const open = !window.__rungHoldComplete || coach.goalOpen("read");
      if (eng && open) {
        sigGap -= d;
        if (sigGap <= 0 && !coach.readOpen && !inArm) {
          const L = [["palms", "queasy", "faint"], ["palms", "queasy", "faint"], ["queasy", "faint"], ["palms", "pull"], ["pull", "faint"]][rung], id = L[bodyAt % L.length];
          // (Going grey belongs to a loud alarm; when it is quiet, the next one along.)
          if (id === "faint" && al < 24 && L.length > 1 && bodyAt < 6) bodyAt++; else if (sig(id)) { bodyAt++; sigGap = 11; if (id === "faint") greyPulse = 1; } else sigGap = 2;
        }
      }
      if (ELSE.length && clock > elseAt && open) { const [n, p] = ELSE[Math.floor(Math.random() * ELSE.length)]; snd(n, p); elseAt = clock + 17 + Math.random() * 14; }
      // ---- going grey ----
      greyPulse = Math.max(0, greyPulse - d / 9);
      const gk = SEAT && started ? clamp01((al - 34) / 46) * 0.75 + 0.55 * greyPulse : 0, target = clamp01(gk) * (1 - 0.95 * clamp01(warmth * 1.3)); greyK += (target - greyK) * Math.min(1, d * (target > greyK ? 0.55 : 1.8));
      if (grey) { grey.visible = greyK > 0.02; const half = Math.tan(camera.fov * Math.PI / 360) * 0.10, R = lerp(2.5, 1.20, greyK); grey.scale.set(half * R * Math.max(0.72, Math.min(1.5, camera.aspect)), half * R, 1); grey.material.opacity = clamp01(greyK * 1.5) * 0.86; }
      roomLife(d, greyK);
      if (SEAT && lamp.light.castShadow && (!LOW || frame % 3 === 0)) lamp.light.shadow.needsUpdate = true;
      if (!SEAT && (frame < 4 || frame % (LOW ? 6 : 2) === 0)) lamp.light.shadow.needsUpdate = true;
    },
    dispose() {
      disposed = true; timers.forEach((id) => clearTimeout(id));
      window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); window.removeEventListener("blur", letAll); document.removeEventListener("visibilitychange", letAll);
      try { active?.hands?.clearReachTarget?.(); active?.hands?.clearHold?.(); } catch {}
      try { if (grey) { camera.remove(grey); grey.geometry.dispose(); grey.material.dispose(); } } catch {}
      try { if (envRT) { envRT.dispose(); envRT.src.dispose(); } lamp.light.dispose(); if (R) place.dispose(); } catch {}
      try { const ev = coach.evidence(); ev.notes.moved = +moved.toFixed(1); window.__lastTrialEvidence = Object.assign(ev, { phobia: "needles", level: levelIdx, ts: Date.now() }); } catch {}
      try { coach.dispose(); } catch {}
      try { if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(null); } catch {}
      try { if (window.__holdPolicy === coach.holdPolicy) window.__holdPolicy = null; } catch {}
      try { if (window.__coach === coach) window.__coach = null; } catch {}
      try { const bar = document.querySelector('.scene-cmd-bar[data-scene="needles"]'); if (bar) bar.dataset.wired = ""; } catch {}
    },
  };
  return out;
}

// The one-time work of a first visit, in pieces (main.js does it ahead).
setupNeedles.warm = (rung, room, me) => (room ? room.warm(rung, me) : warmClinic(rung, me));

export { setupNeedles };
