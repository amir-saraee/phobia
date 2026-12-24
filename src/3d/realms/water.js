// The Still Lake: deep water (aquaphobia). One mountain lake, five hours of it:
// ankle-deep on the shingle, the last plank of the jetty, waist-deep, out of
// your depth beside the ladder, and the middle of it at night beside a boat.
// The place itself is built in ../lake.js; this file is what happens there.
//
// At the swimming pool (V.room: ../pool.js) the same five steps are the shallow
// end, the side of the deep end, waist-deep, the ladder, and a lane rope out in
// the middle, by day, with a lifeguard. `MID` is that last trial in either
// place; `NIGHT` is the lake's: the dark, Mira, the boat and her lamp.

import * as THREE from "three";
import { IS_COARSE_POINTER, sceneQuality } from "../renderer.js";
import { makeCreatureCoach } from "../coach.js";
import { buildAvatarFigure } from "../avatar.js";
import { active, steadyLight } from "../live.js";
import { buildLake, bed, shoreZ, outAt, smooth, mix, sat, seeded, JETTY, LADDER, POST, BOAT, Soup, IRON, IRON_DARK } from "../lake.js";

// ---------- Your own body, undressed for the water ----------
// The traveler's trousers are cut off at `cut` metres and the leg inside them
// shown, the shoes come off, and on the deep rungs a pale buoyancy vest goes
// on. All of it is written into the one skinned mesh the body already is, so
// it bends with the knees and costs at most one more draw call.
const SKIN = 0, SHIRT = 1, PANTS = 2, SHOE = 3, SOLE = 5;
const figures = (scene) => { const all = []; scene.traverse((o) => { if (o.isSkinnedMesh && Array.isArray(o.material) && o.material.length === 6 && o.skeleton && o.skeleton.bones.some((b) => b.name === "L_ankle")) all.push(o); }); return all; };
function undress(sk, { cut, vest, vestHex = 0 }) {
  const laces = [];
  const B = {}, bind = (n) => { const i = sk.skeleton.bones.findIndex((b) => b.name === n); B[n] = i; return new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.skeleton.boneInverses[i]).invert()); };
  const hip = bind("R_hip"), knee = bind("R_knee"), ank = bind("R_ankle"), chest = bind("chest"), K = hip.y / 0.878; ["L_ankle", "R_ankle", "L_knee", "L_shoulder", "R_shoulder", "L_elbow", "R_elbow", "neck"].forEach(bind);
  if (cut) for (const n of ["L_ankle", "R_ankle"]) sk.skeleton.bones[B[n]].children.forEach((c) => { if (c.isMesh && !c.isSkinnedMesh) laces.push(c); });
  laces.forEach((m) => { m.visible = false; });
  const g = sk.geometry, P = Array.from(g.attributes.position.array), N = Array.from(g.attributes.normal.array), U = Array.from(g.attributes.uv.array), SI = Array.from(g.attributes.skinIndex.array), SW = Array.from(g.attributes.skinWeight.array), idx = g.index.array;
  const tris = new Map(); for (const G of g.groups) { const a = tris.get(G.materialIndex) || []; for (let i = G.start; i < G.start + G.count; i++) a.push(idx[i]); tris.set(G.materialIndex, a); }
  const T = (m) => { if (!tris.has(m)) tris.set(m, []); return tris.get(m); };
  const dup = (i, x, y, z, nx, ny, nz) => { P.push(x, y, z); N.push(nx, ny, nz); U.push(U[i * 2], U[i * 2 + 1]); for (let k = 0; k < 4; k++) { SI.push(SI[i * 4 + k]); SW.push(SW[i * 4 + k]); } return P.length / 3 - 1; };
  // --- legs ---
  if (cut) {
  const cutY = cut * K, axis = (y) => y > knee.y ? hip.z + (knee.z - hip.z) * (hip.y - y) / (hip.y - knee.y) : knee.z, slim = (y) => { const k = y / K; return k > 0.47 ? mix(0.88, 0.93, sat((k - 0.47) / 0.3)) : k > 0.30 ? mix(0.80, 0.88, (k - 0.30) / 0.17) : k > 0.12 ? mix(0.86, 0.80, (k - 0.12) / 0.18) : 0.88; };
  const keep = [], bare = [], leg = new Map(), hem = new Map(), src = T(PANTS);
  const legV = (i) => { if (!leg.has(i)) { const y = P[i * 3 + 1], cx = Math.sign(P[i * 3] || 1) * Math.abs(hip.x), cz = axis(y), s = slim(y); leg.set(i, dup(i, cx + (P[i * 3] - cx) * s, y, cz + (P[i * 3 + 2] - cz) * s, N[i * 3], N[i * 3 + 1], N[i * 3 + 2])); } return leg.get(i); };
  for (let i = 0; i < src.length; i += 3) {
    const t = [src[i], src[i + 1], src[i + 2]], ys = t.map((v) => P[v * 3 + 1]), lo = Math.min(...ys), hi = Math.max(...ys);
    if (hi <= cutY + 1e-4) bare.push(...t.map(legV)); else keep.push(...t);
    if (lo < cutY + 0.10 * K && hi > cutY) bare.push(...t.map(legV));      // the leg goes on up inside the cloth
    if (lo <= cutY + 0.05 * K) for (const v of t) if (P[v * 3 + 1] <= cutY + 0.05 * K) hem.set(v, 1);
  }
  for (const v of hem.keys()) { const y = P[v * 3 + 1], cx = Math.sign(P[v * 3] || 1) * Math.abs(hip.x), cz = axis(y); P[v * 3] = cx + (P[v * 3] - cx) * 1.055; P[v * 3 + 2] = cz + (P[v * 3 + 2] - cz) * 1.055; }   // a turned-up hem
  tris.set(PANTS, keep); T(SKIN).push(...bare); tris.set(SHOE, []); tris.set(SOLE, []);
  // The joint itself, so a pointed foot never parts from its shin.
  for (const s of [-1, 1]) {
    const an = B[s > 0 ? "R_ankle" : "L_ankle"], kn = B[s > 0 ? "R_knee" : "L_knee"], at = P.length / 3, out = T(SKIN); const g0 = new THREE.SphereGeometry(1, 12, 8), gp = g0.attributes.position;
    for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i); P.push(s * Math.abs(ank.x) + x * 0.0335 * K, ank.y + y * 0.050 * K, ank.z + (z * 0.041 - 0.004) * K); N.push(x, y, z); U.push(x * 0.1, y * 0.1); SI.push(an, kn, 0, 0); SW.push(0.5, 0.5, 0, 0); }
    for (const v of g0.index.array) out.push(at + v); g0.dispose();
  }
  // --- bare feet: heel, arch, ball, five toes ---
  for (const s of [-1, 1]) {
    const bi = B[s > 0 ? "R_ankle" : "L_ankle"], yaw = s * 0.10, cy = Math.cos(yaw), sy = Math.sin(yaw), ax = s * Math.abs(ank.x), out = T(SKIN), F = [];
    const V = (x, y, z, nx, ny, nz) => { P.push(ax + (x * cy + z * sy) * K, y * K, ank.z + (-x * sy + z * cy) * K); N.push(nx * cy + nz * sy, ny, -nx * sy + nz * cy); U.push(x * 4, z * 4); SI.push(bi, 0, 0, 0); SW.push(1, 0, 0, 0); return P.length / 3 - 1; };
    // [z, half width, height of the top, lift of the sole, sideways]
    const st = [[-0.066, 0.004, 0.034, 0.022, 0], [-0.060, 0.021, 0.052, 0.006, 0], [-0.042, 0.030, 0.074, 0.001, 0], [-0.012, 0.0325, 0.092, 0.002, 0], [0.020, 0.033, 0.088, 0.006, 0.001 * s], [0.055, 0.036, 0.070, 0.008, 0], [0.092, 0.042, 0.050, 0.004, -0.002 * s], [0.122, 0.0455, 0.036, 0.001, -0.002 * s], [0.146, 0.044, 0.027, 0.002, -0.001 * s], [0.158, 0.038, 0.020, 0.005, 0]], M = 16;
    st.forEach(([z, w, top, lift, sx], i) => { F[i] = []; const h = (top - lift) / 2; for (let j = 0; j <= M; j++) { const a = j / M * 6.2832, c = Math.cos(a), d = Math.sin(a), x = sx + w * Math.sign(c) * Math.pow(Math.abs(c), 0.86), y = lift + h + h * Math.sign(d) * Math.pow(Math.abs(d), d < 0 ? 0.55 : 1.05); F[i].push(V(x, y, z, c, d * w / Math.max(h, 0.008) * 0.9, i < 2 ? -0.9 : i > 7 ? 0.5 : 0.25)); } });
    for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < M; j++) { const p = F[i][j], q = F[i + 1][j], p1 = F[i][j + 1], q1 = F[i + 1][j + 1]; out.push(p, q, p1, p1, q, q1); }
    // toes, big one inboard
    [[-0.0300, 0.0122, 0.040, 0.150], [-0.0085, 0.0086, 0.037, 0.152], [0.0085, 0.0080, 0.031, 0.148], [0.0235, 0.0076, 0.026, 0.141], [0.0370, 0.0072, 0.020, 0.131]].forEach(([tx, r, L, tz]) => {
      const A = 8, R0 = []; for (let i = 0; i <= 5; i++) { const t = i / 5, rr = r * (t < 0.72 ? 1 - 0.10 * Math.sin(t * 4.2) : Math.sqrt(Math.max(0.03, 1 - Math.pow((t - 0.72) / 0.29, 2)))), y = r * 0.98 + 0.006 * (1 - t); R0[i] = []; for (let j = 0; j <= A; j++) { const a = j / A * 6.2832, c = Math.cos(a), d = Math.sin(a); R0[i].push(V(s * tx + rr * c, y + rr * 0.92 * d, tz + L * (t - 0.30), c, d, t > 0.8 ? 1.2 * (t - 0.6) * 2 : 0)); } }
      for (let i = 0; i < 5; i++) for (let j = 0; j < A; j++) { const p = R0[i][j], q = R0[i + 1][j]; out.push(p, q, R0[i][j + 1], R0[i][j + 1], q, R0[i + 1][j + 1]); }
    });
  }
  }
  // --- the vest: the shirt's own surface, stood off it in padded ribs ---
  let vestM = null;
  if (vest) {
    const y0 = chest.y - 0.20 * K, y1 = chest.y + 0.185 * K, V = new Map(), out = [], S = T(SHIRT), armW = (i) => { let w = 0; for (let k = 0; k < 4; k++) if ([B.L_shoulder, B.R_shoulder, B.L_elbow, B.R_elbow].includes(SI[i * 4 + k])) w += SW[i * 4 + k]; return w; };
    const vv = (i) => { if (!V.has(i)) { const y = P[i * 3 + 1], t = (y - y0) / (y1 - y0), a = armW(i), edge = Math.min(smooth(0, 0.05, t), 1 - smooth(0.94, 1, t)) * (1 - smooth(0.05, 0.25, a)), rib = 0.70 + 0.30 * Math.sqrt(Math.abs(Math.sin(t * Math.PI * 5))), o = 0.004 + 0.036 * edge * rib; V.set(i, dup(i, P[i * 3] + N[i * 3] * o, y + N[i * 3 + 1] * o, P[i * 3 + 2] + N[i * 3 + 2] * o, N[i * 3], N[i * 3 + 1] + 0.75 * Math.cos(t * Math.PI * 5) * Math.sign(Math.sin(t * Math.PI * 5)) * edge * 0.8, N[i * 3 + 2])); U[V.get(i) * 2] = t; U[V.get(i) * 2 + 1] = a; } return V.get(i); };   // (uv: where on the vest, for its cut edges)
    for (let i = 0; i < S.length; i += 3) { const t = [S[i], S[i + 1], S[i + 2]]; if (t.some((v) => P[v * 3 + 1] > y0 && P[v * 3 + 1] < y1 && armW(v) < 0.30)) out.push(...t.map(vv)); }
    vestM = new THREE.MeshStandardMaterial({ color: vestHex || 0xc9b48a, roughness: 0.86 });
    vestM.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest; varying vec2 vCut;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position; vCut = uv;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest; varying vec2 vCut;").replace("#include <color_fragment>", `#include <color_fragment>
if (vCut.x < 0. || vCut.x > 1. || vCut.y > .30) discard;
{ float y = vRest.y, f = vRest.z; float belt = smoothstep(.019, .016, abs(y - ${(chest.y - 0.115 * K).toFixed(3)})) + smoothstep(.019, .016, abs(y - ${(chest.y + 0.055 * K).toFixed(3)}));
  float seam = pow(abs(cos((y - ${y0.toFixed(3)}) / ${(y1 - y0).toFixed(3)} * 15.708)), 14.); diffuseColor.rgb *= 1. - .55 * seam;
  float zip = f > 0. ? smoothstep(.007, .005, abs(vRest.x)) : 0.; float grime = ${vestHex ? "1." : ".82 + .18 * sin(vRest.x * 61. + y * 23.) * sin(y * 47. - vRest.x * 19.)"};
  diffuseColor.rgb *= grime; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.030, .032, .036), clamp(belt + zip + smoothstep(.235, .255, vCut.y) + smoothstep(.965, .975, vCut.x) + smoothstep(.03, .02, vCut.x), 0., 1.)); }`);   // bound edges
    };
    vestM.customProgramCacheKey = () => (vestHex ? "vest2new" : "vest2"); if (sk.material[0]._privRig) vestM._wantRig = sk.material[0]._privRig;
    tris.set(6, out);
  }
  for (const a of tris.values()) for (let i = 0; i < a.length; i += 3) {   // every face looks the way its normals do
    const A = a[i] * 3, B0 = a[i + 1] * 3, C = a[i + 2] * 3, ux = P[B0] - P[A], uy = P[B0 + 1] - P[A + 1], uz = P[B0 + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2];
    if ((uy * vz - uz * vy) * (N[A] + N[B0] + N[C]) + (uz * vx - ux * vz) * (N[A + 1] + N[B0 + 1] + N[C + 1]) + (ux * vy - uy * vx) * (N[A + 2] + N[B0 + 2] + N[C + 2]) < 0) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
  }
  const ng = new THREE.BufferGeometry();
  ng.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); ng.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); ng.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); ng.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4)); ng.setAttribute("skinWeight", new THREE.Float32BufferAttribute(SW, 4));
  const all = []; for (const [m, a] of [...tris].sort((a, b) => a[0] - b[0])) { if (!a.length) continue; ng.addGroup(all.length, a.length, m); for (const v of a) all.push(v); }
  ng.setIndex(all); { const nn = ng.attributes.normal; for (let i = 0; i < nn.count; i++) { const l = Math.hypot(nn.getX(i), nn.getY(i), nn.getZ(i)) || 1; nn.setXYZ(i, nn.getX(i) / l, nn.getY(i) / l, nn.getZ(i) / l); } }
  g.dispose(); sk.geometry = ng; if (vestM) sk.material = [...sk.material, vestM];
  return sk;
}

function setupWater(scene, camera, level, levelIdx, ctx) {
  const V = ctx || {}, R = V.room || null, SET = R ? R.SET : null;
  const rung = Math.max(0, Math.min(4, levelIdx | 0)), low = sceneQuality() === "low", STILL = rung >= 3, MID = rung === 4, NIGHT = MID && !R, PIER = R ? R.PIER : JETTY, RAIL = R ? R.LADDER : LADDER;
  const calm = (() => { try { return localStorage.getItem("fobia.reducedMotion") === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } })();
  const still = calm ? 0.33 : 1;                                   // how much of the water's movement you are given
  const r = scene.userData.renderer, rnd = seeded(rung * 77 + 5);
  const SPAWN = (R ? R.SPAWN : [[-0.9, 2.9], [JETTY.x, 3.7], [-0.9, 1.9], [0.99, -7.46], [0.18, -45.27]])[rung];
  const BOAT_AT = [0.98, -46.25, Math.PI + 0.36];
  const lake = R ? R.build(scene, { rung, calm, seed: Math.floor(V.rng() * 997), sunny: !/^(overcast|rain)$/.test(V.weather.id) }) : buildLake(scene, { rung, focus: rung === 1 ? [JETTY.x, -7] : rung === 0 ? [-0.9, -0.6] : rung === 2 ? [-0.9, -3] : SPAWN, boat: NIGHT ? BOAT_AT : null });
  if (r) r.toneMappingExposure = SET ? SET.exposure : 1.15 * lake.H.exp * (low ? 1 : [1.10, 1.16, 1.40, 1.85, 1.80][rung]);
  lake.idle((SET ? SET.idle : [0, 0.004, 0.004, 0.016, 0.020])[rung] * still);

  // ---------- where your feet are ----------
  const floorAt = R ? R.floorAt(rung) : (x, z) => { const b = bed(x, z); return rung === 1 && Math.abs(x - JETTY.x) < 0.9 ? Math.max(b, mix(b, JETTY.deck, 1 - smooth(2.30, 3.05, z))) : b; };
  const EDGE = PIER.end + 0.16;                                   // toes over, heels on
  const solid = (x0, x1, z0, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 1.4, z1 - z0), new THREE.MeshBasicMaterial()); m.position.set((x0 + x1) / 2, (rung === 1 ? JETTY.deck : bed(x0, z0)) + 0.6, (z0 + z1) / 2); m.visible = false; m.userData.noPick = true; scene.add(m); };
  if (R) { /* the pool has its own */ }
  else if (rung === 1) { solid(POST.x - 0.05, POST.x + 0.05, POST.z - 0.05, POST.z + 0.05); solid(LADDER.x, LADDER.x + 0.29, LADDER.z0 - 0.03, LADDER.z1 + 0.03); }
  else if (rung !== 3 && !NIGHT) solid(JETTY.x - 0.84, JETTY.x + 0.9, -6.9, 3);

  // ---------- Mira, her lamp, and the boat ----------
  // At night the hull stands between you and the lamp and fills half the view:
  // a breath of sky on its planks, or it is a black hole in the picture.
  if (NIGHT) for (const m of [lake.M.paint, lake.M.wood]) { m.emissive.setRGB(0.018, 0.025, 0.034); m.emissiveMap = m.map; m.needsUpdate = true; }
  let mira = null, lampL = null, flame = null, motes = null; const LAMP = new THREE.Vector3(), LANT = new THREE.Vector3(NIGHT ? 0 : POST.hookX, NIGHT ? 0 : POST.hookY - 0.28, NIGHT ? 0 : POST.z);
  const LAMP_LOCAL = new THREE.Vector3(0.05, 0.23, -0.13), HOOK_LOCAL = new THREE.Vector3(0, 1.36, 1.52), GRIP = 0.395;
  if (NIGHT) {
    const S = new Soup(), I = IRON_DARK;                            // a storm lamp, and the crook the trial's lantern hangs from
    S.put(new THREE.CylinderGeometry(0.058, 0.068, 0.045, 14), I, 0.05, 0.252, -0.13); S.put(new THREE.CylinderGeometry(0.030, 0.052, 0.030, 14), I, 0.05, 0.400, -0.13); S.put(new THREE.CylinderGeometry(0.020, 0.028, 0.026, 12), I, 0.05, 0.426, -0.13);
    for (const s of [-1, 1]) S.tube([[0.05 + s * 0.058, 0.262, -0.13], [0.05 + s * 0.073, 0.32, -0.13], [0.05 + s * 0.066, 0.39, -0.13], [0.05 + s * 0.03, 0.418, -0.13]], 0.0036, 5, { tint: I });
    S.tube([[-0.018, 0.40, -0.13], [-0.010, 0.47, -0.125], [0.05, 0.51, -0.12], [0.11, 0.47, -0.125], [0.118, 0.40, -0.13]], 0.0022, 4, { tint: I });
    S.tube([[0, 0.45, 1.66], [0, 1.20, 1.66], [0, 1.42, 1.645], [0, 1.47, 1.60], [0, 1.44, 1.545], [0, 1.375, 1.52]], 0.0095, 7, { tint: IRON }); S.put(new THREE.TorusGeometry(0.012, 0.003, 5, 10), I, 0, 1.365, 1.52);
    const m = new THREE.Mesh(S.build(), lake.M.grime); m.userData.noCollide = m.userData.noPick = true; lake.boat.add(m);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.105, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa850, transparent: true, opacity: 0.30, depthWrite: false, side: THREE.DoubleSide })); glass.position.set(0.05, 0.33, -0.13); glass.renderOrder = 5; glass.userData.noCollide = glass.userData.noPick = true; lake.boat.add(glass);
    flame = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.0, 0.85) })); flame.scale.set(1, 1.9, 1); flame.position.set(0.05, 0.322, -0.13); flame.userData.noCollide = flame.userData.noPick = true; lake.boat.add(flame);
    lampL = new THREE.PointLight(0xffe4c8, 0.95, 9, 2); lampL._lowKept = true; lampL.position.set(0.05, 0.56, -0.13); lake.boat.add(lampL);
    try {
      const C = window.Character, S0 = window.Story, look = (S0 && S0.CAST && S0.CAST.mira && S0.CAST.mira.look) || { bodyType: "woman", skinTone: "olive", hairColor: "grey", hairStyle: "pony", topColor: "amber", topStyle: "jacket", eyeColor: "green", glasses: "round", facialHair: "none", headwear: "none" };
      mira = buildAvatarFigure({ bodyType: look.bodyType, skinHex: C ? C.skinHex(look) : "#c79a72", hairHex: C ? C.hairHex(look) : "#8d8a86", shirtHex: "#6b4a26", eyeHex: C ? C.eyeHex(look) : "#5c7a4a", hairStyle: look.hairStyle, glasses: look.glasses, facialHair: "none", headwear: look.headwear, topStyle: look.topStyle }, "idle");
      mira.traverse((x) => { if (x.isMesh) { x.userData.noCollide = x.userData.noPick = true; x.castShadow = false; if (x.geometry && x.geometry.type === "CircleGeometry") x.visible = false; for (const k of [].concat(x.material || [])) { if (k.color && !k._dim) { k._dim = true; k.color.multiplyScalar(0.8); if (k.envMapIntensity) k.envMapIntensity = 0; } } } });
      lake.boat.add(mira);
    } catch (e) { console.warn("water: mira", e); mira = null; }
    // What hangs in the water: a few pale specks, only when your face is in it.
    const N = low ? 130 : 260, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = rnd() * 6.283, d = 0.35 + rnd() * 1.9; p[i * 3] = SPAWN[0] + Math.cos(a) * d; p[i * 3 + 1] = -0.1 - rnd() * 2.3; p[i * 3 + 2] = SPAWN[1] - 0.4 + Math.sin(a) * d; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    motes = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uLT: lake.U.uLT, uLampP: lake.U.uLampP, uPx: { value: 500 } },
      vertexShader: "uniform float uLT, uPx; uniform vec4 uLampP[2]; varying float vA; void main() { vec3 p = position; float s = p.x * 13. + p.z * 7.; p.x += .05 * sin(uLT * .23 + s); p.y += .05 * sin(uLT * .17 + s * 1.7); p.z += .05 * sin(uLT * .19 + s * 2.3); float d = distance(p, uLampP[0].xyz); vec4 m = viewMatrix * vec4(p, 1.); vA = (.22 + 1.6 * exp(-d * .8)) * exp(m.z * .55) * smoothstep(.12, .35, -m.z); gl_Position = projectionMatrix * m; gl_PointSize = clamp(uPx * (.0022 + .0030 * fract(s)) / -m.z, 1., 7.); }",
      fragmentShader: "varying float vA; void main() { vec2 q = gl_PointCoord - .5; float a = smoothstep(.5, .1, length(q)); gl_FragColor = vec4(vec3(.62, .58, .42) * a * vA, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    motes.frustumCulled = false; motes.visible = false; motes.renderOrder = 6; motes.userData.noCollide = motes.userData.noPick = true; scene.add(motes);
  }

  // ---------- the coach ----------
  const W = window, T = (k, s) => W.t(k, s), COACH = [{ sizeMul: 0.40, tau: 11, hFloor: 0.30 }, { sizeMul: 0.52, tau: 12, hFloor: 0.32 }, { sizeMul: 0.64, tau: 14, hFloor: 0.34 }, { sizeMul: 0.76, tau: 16, hFloor: 0.36 }, { sizeMul: 0.88, tau: 18, hFloor: 0.38 }][rung];
  let depth = 0, atEnd = false, disposed = false, clock = 0, moved = 0, prevX = null, prevZ = null, lastDist = 9;
  const skill = [
    { id: "wTouch", icon: "✋", verb: "touch", when: () => depth > 0.035, text: T("dc.w.gTouch", "Crouch and put your hand in the water") },
    { id: "wLook", icon: "👀", verb: "look", need: 6, when: () => atEnd, text: T("dc.w.gLook", "Look straight down off the last plank") },
    { id: "wHands", icon: "✋", verb: "touch", need: 6, when: () => depth > 0.78, text: T("dc.w.gHands", "Lay your hands flat on the water") },
    { id: "wFloat", icon: "🌊", verb: "float", need: 8, when: () => true, text: T("dc.w.gFloat", "Let go of the ladder and lie back") },
    { id: "wUnder", icon: "🌊", verb: "under", need: 2, when: () => true, text: T("dc.w.gUnder", "Put your face in and look down, twice") },
  ][rung];
  const dare = [
    { id: "wStand", icon: "🦶", need: 10, text: T("dare.w.stand", "Stand in it with both feet for ten breaths, looking out") },
    { id: "wToes", icon: "🦶", text: T("dare.w.toes", "Stand with your toes over the edge") },
    { id: "wDeeper", icon: "🌊", text: T("dare.w.deeper", "One step deeper, to your ribs") },
    { id: "wDrift", icon: "🌊", verb: "float", when: () => true, text: T("dare.w.drift", "Drift a body's length from the ladder") },
    { id: "wDark", icon: R ? "🌊" : "🌙", verb: "float", need: 8, when: () => true, text: T("dare.w.dark", "Let go of the boat and lie back in the dark") },
  ][rung];
  const coach = makeCreatureCoach({
    dare, kit: W.creatureKit ? W.creatureKit("water") : creatureKit("water"), stage: document.getElementById("stage"),
    levelIdx: rung, intensity: rung >= 4 ? "apex" : rung >= 2 ? "alert" : "calm",
    dogName: T("coach.w.name", "the water"), title: T(`level.water.${rung}.title`, level.title),
    inZoneDist: [0.62, 1.05, 1.15, 1, 1][rung], nearD: 0.12, farSpan: [3.4, 7, 5, 2.6, 2.6][rung], ...COACH,
    minHold: level.minHold || 12, coarse: IS_COARSE_POINTER,
    holdText: rung === 1 ? { begin: () => T("dc.w.hBeginJetty", "Walk out to the last plank to begin, at your pace"), back: () => T("dc.w.hBackJetty", "Paused. Come back to the last plank to carry on") }
      : STILL ? { begin: () => T("dc.w.hBeginFloat", "You're in. Stay with it, at your pace"), back: () => T("dc.w.hBackFloat", "Paused. Stay with the water to carry on") } : null,
    expect: (() => { const e = W.__pendingExpect; return (e && e.phobia === "water" && e.level === levelIdx) ? e : null; })(),
    goals: [skill, { id: "read", icon: "👁", need: 2, text: T("dc.w.gRead2", "Name what you feel and hear for what it is") }, { id: "settle", icon: "〰", need: 2, text: T("dc.gCheck", "Stay, and rate your fear twice") }],
  });
  coach.setFoot(T(`dc.w.foot.${rung}`, ["ankle deep", "end of the jetty", "waist deep", "by the ladder", "by the boat"][rung]));
  W.__coach = coach;
  if (W.PhobiaFear && W.PhobiaFear.setDirect) W.PhobiaFear.setDirect(() => coach.target(), (st) => coach.pulse(st, "event", lastDist));
  const holdPolicy = coach.holdPolicy; W.__holdPolicy = holdPolicy;
  const sig = (id) => { if (disposed || document.hidden || !coach.engaged || document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return false; return coach.signal(id, { dist: lastDist }); };
  const snd = (name, pos, k = 1, o = {}) => { try { W.PhobiaAudio?.object?.(name, pos, k, o); } catch {} };
  const splash = (k, pos) => { try { W.PhobiaAudio?.splash?.(k, pos); } catch {} };
  const gaspS = (k) => { try { W.PhobiaAudio?.breathCatch?.(k); } catch {} };
  const say = (s, ms = 3200) => { try { W.PhobiaFX?.contextPrompt?.(s, ms, { reply: true }); } catch {} };
  const queue = []; const later = (s, f) => queue.push([clock + s, f]);

  // ---------- what you do ----------
  const tall = camera.aspect < 0.9;                                // a phone held upright sees a narrower slice: turn it to what your hand holds
  const S = { touch: false, touchT: 0, look: false, float: false, under: false, held: STILL, aim: null, aimT: 0 };
  let handSecs = 0, lookSecs = 0, floatSecs = 0, underSecs = 0, underN = 0, fk = 0, uk = 0, drift = 0, wet = false, wetSnd = null, floatSaid = 0, dareSecs = 0, floatYaw = 0, letGo = false, afloat = false, stir = 0.02, wasIn = false, touched = false, atToes = 0, sink = 0, sinkT = 0, eyeDrop = 0, lean = 0;
  const steer = (pitch, secs = 1.4) => { S.aim = pitch; S.aimT = secs; };
  function act(cmd) {
    if (disposed) return;
    if (cmd === "touch") {
      if (S.touch) { S.touch = false; return; }
      if (depth <= (rung === 0 ? 0.035 : 0.70)) { say(rung === 0 ? T("dc.w.walkIn", "Step in a little further first.") : T("dc.w.wadeIn", "Wade in a little deeper first.")); return; }
      S.touch = true; S.touchT = 0; touched = false; steer(rung === 0 ? -0.86 : -0.62);
    } else if (cmd === "look") {
      if (S.look) { S.look = false; steer(-0.25, 1.2); return; }
      if (!atEnd) { say(T("dc.w.toEnd", "Go out to the last plank first.")); return; }
      S.look = true; steer(-1.34, 1.8);
    } else if (cmd === "hold") {
      if (!STILL) return;
      S.float = S.under = false; if (!S.held) { S.held = true; snd(NIGHT ? "boat_slosh" : "hand_water", handAt, 0.8); lake.ring(handAt.x, handAt.z, 0.5); }
      coach.safety("hold"); coach.note("hold");
    }
  }
  function press(cmd, on) {
    if (disposed || !STILL || S[cmd] === on) return;
    if (cmd === "under" && !MID) return;
    if (cmd === "float") {
      if (on) { S.under = false; S.held = false; floatYaw = lastYaw; coach.note("float"); steer(0.30, 2.2); snd("hand_water", eyePos, 1); lake.ring(eyePos.x, eyePos.z - 0.3, 0.7); }
      else { steer(-0.10, 1.4); snd("hand_water", eyePos, 0.7); if (drift < 0.5) S.held = true; }
    }
    if (cmd === "under") { if (on) { S.float = false; S.held = true; underSecs = 0; steer(-1.02, 1.6); } else steer(-0.12, 1.3); }
    S[cmd] = on;
  }
  const letAll = () => { press("float", false); press("under", false); document.querySelectorAll('.scene-cmd-bar[data-scene="water"] .pressed').forEach((b) => b.classList.remove("pressed")); };
  const KEYS = { KeyE: rung === 1 ? "look" : MID ? "under" : rung === 3 ? null : "touch", KeyT: STILL ? "float" : null };
  const onKey = (e) => {
    const cmd = KEYS[e.code]; if (!cmd || e.repeat || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    if (cmd === "float" || cmd === "under") press(cmd, e.type === "keydown"); else if (e.type === "keydown") act(cmd);
  };
  addEventListener("keydown", onKey); addEventListener("keyup", onKey); addEventListener("blur", letAll); document.addEventListener("visibilitychange", letAll);
  const barEl = () => document.querySelector('.scene-cmd-bar[data-scene="water"]');
  function wireCmds() {
    const bar = barEl(); if (!bar || bar.dataset.wired === "1") return; bar.dataset.wired = "1";
    bar.querySelectorAll("[data-cmd]").forEach((b) => {
      const cmd = b.dataset.cmd;
      if (cmd === "float" || cmd === "under") {
        const up = () => { press(cmd, false); b.classList.remove("pressed"); };
        b.addEventListener("pointerdown", (e) => { e.stopPropagation(); press(cmd, true); b.classList.add("pressed"); }); for (const n of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(n, up);
      } else b.onclick = (e) => { e.stopPropagation(); act(cmd); };
    });
  }
  const timers = [setTimeout(wireCmds, 0), setTimeout(wireCmds, 400)];

  // ---------- what the lake does ----------
  const ORDER = [["gasp", "ring", "dark"], ["creak", "dark", "ring", "heavy"], ["weed", "gasp", "ring", "heavy"], ["swell", "dark", "chest", "swell", "heavy"], ["swell", "dark", "ring", "swell", "chest"]][rung];
  let nextAt = null, turn = 0, sway = 0, downT = 0, eyesAdapt = 0, weedT = -1, breathT = -1, swellSaid = true, lastYaw = 0, firstCold = false, darkAt = -99;
  const eyePos = new THREE.Vector3(SPAWN[0], 0, SPAWN[1]), handAt = new THREE.Vector3();
  function happen(id, px, pz, yaw) {
    if (id === "gasp") {
      lake.lap(rung === 0 ? 0.050 : 0.055); splash(0.32, { x: px, y: 0, z: pz - 0.4 });
      later(1.1, () => { gaspS(0.75); active?.controls?.kickShake?.(0.012 * still); coach.pulse(0.24, "cold", lastDist); coach.note("gasp"); sig("gasp"); });
    } else if (id === "ring") {
      const at = pickRing(px, pz, yaw); snd(R ? "drip" : "fish_rise", { x: at[0], y: 0, z: at[1] }, R ? 1.8 : 1.15); lake.ring(at[0], at[1], 1.25); later(0.28, () => lake.ring(at[0] + 0.03, at[1], 0.8));
      coach.pulse(0.20, "ring", lastDist); coach.note("ring"); later(1.2, () => sig("ring"));
    } else if (id === "dark") { coach.pulse(0.18, "dark", lastDist); coach.note("dark"); sig("dark"); darkAt = clock; downT = -6; }
    else if (id === "creak" && R) {                                // the channel round the edge swallows some air
      snd("boat_slosh", { x: px + 0.5, y: -0.1, z: 0.2 }, 1.25, { lowpass: 1100 }); later(0.55, () => snd("boat_slosh", { x: px + 0.7, y: -0.1, z: 0.2 }, 0.8, { lowpass: 700 })); lake.ring(px + 0.3, -0.35, 0.6);
      coach.pulse(0.26, "sound", lastDist); coach.note("creak"); later(0.9, () => sig("creak"));
    } else if (id === "creak") {
      sway = 1; snd("jetty", { x: JETTY.x - 0.5, y: 0.3, z: pz - 0.5 }, 1.15); for (const s of [-0.75, 0.75]) lake.ring(JETTY.x + s, -8.2, 0.5);
      coach.pulse(0.26, "sound", lastDist); coach.note("creak"); later(0.9, () => sig("creak"));
    } else if (id === "heavy") { sinkT = 3.4; if (rung === 1 && !R) snd("jetty", { x: JETTY.x, y: 0.3, z: pz }, 0.45); else if (rung !== 1) snd("hand_water", { x: px, y: -0.2, z: pz }, 0.5); coach.pulse(0.18, "body", lastDist); coach.note("heavy"); later(1.0, () => sig("heavy")); }
    else if (id === "weed") { weedT = 0; later(1.0, () => { snd("hand_water", { x: px - 0.1, y: -0.4, z: pz - 0.15 }, 0.55); try { W.PhobiaFX?.haptic?.([14, 40, 22]); } catch {} coach.pulse(0.34, "touch", lastDist); coach.note("weed"); sig("weed"); }); }
    else if (id === "chest") { breathT = 0; sinkT = 2.6; gaspS(0.42); coach.pulse(0.20, "body", lastDist); coach.note("chest"); later(1.2, () => sig("chest")); }
    else if (id === "swell") { if (lake.swell((MID ? 0.155 : 0.125) * still * (SET ? SET.swell : 1), px, pz)) { swellSaid = false; if (R) splash(0.6, { x: px - 2.5, y: 0, z: pz - 9 }); } }      // (at the pool, somebody has jumped in)
  }
  function pickRing(px, pz, yaw) {
    if (R) return R.ringAt(rung, px, pz, yaw);
    for (let k = 0; k < 14; k++) { const a = yaw + (Math.random() - 0.5) * 0.7, d = 2.3 + Math.random() * 3.2, x = px - Math.sin(a) * d, z = pz - Math.cos(a) * d; if (bed(x, z) < -0.35 && !(Math.abs(x - JETTY.x) < 0.95 && z > JETTY.end - 0.2) && !(NIGHT && Math.hypot(x - BOAT_AT[0], z - BOAT_AT[1]) < 1.7)) return [x, z]; }
    return NIGHT ? [px - 1.9, pz - 2.6] : [px - 1.3, Math.min(pz, 0) - 3.4];
  }
  const can = (id) => id !== "dark" ? (id !== "weed" || depth > 0.6) && (id !== "swell" || !lake.swelling) : downT > 1.1;

  // ---------- hands, and the body in the water ----------
  const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _x = new THREE.Vector3(), _mm = new THREE.Matrix4();
  const TONE = SET ? SET.tone : [0.86, 0.74, 0.66, 0.52, 0.48][rung]; let bodyYaw = null, dressed = false;
  function reach(hh, px, pz, yaw) {
    if (!hh || !hh.setReachTarget) return;
    if (STILL) hh.shoulderLift = 0.14;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), wl = lake.surf.position.y;
    if (S.touch && rung === 0) {
      const w = 0.03 * Math.sin(clock * 1.7) * smooth(0.6, 1.2, S.touchT); handAt.set(px + fx * 0.58 - fz * 0.20 + w, wl - 0.004, pz + fz * 0.58 + fx * 0.20);
      hh.setReachTarget(handAt, { hand: "right", grip: "flat", normal: _n.set(0, 1, 0), palm: true, fingers: _f.set(fx, -0.1, fz), maxReach: 0.92, curl: 0.12 });
    } else if (S.touch) {
      handAt.set(px + fx * 0.47, wl + 0.004, pz + fz * 0.47);
      hh.setReachTarget(handAt, { hand: "both", grip: "flat", normal: _n.set(0, 1, 0), palm: true, fingers: _f.set(fx, 0, fz), spread: (tall ? 0.125 : 0.17) + 0.02 * Math.sin(clock * 0.9), spreadAxis: _x.set(-fz, 0, fx), maxReach: 0.86, curl: 0.10 });
    } else if (STILL && S.held && fk < 0.4) {
      if (NIGHT) { const [gx, gy, gz] = BOAT.line(GRIP); lake.boat.updateMatrixWorld(); lake.boat.localToWorld(handAt.set(gx, gy, gz)); _n.set(px - handAt.x, 0.10, pz - handAt.z).normalize(); hh.setReachTarget(handAt, { hand: "right", grip: "wrap", normal: _n, palm: true, offset: 0.010, fingers: _f.set(-_n.x * 0.25, 0.95, -_n.z * 0.25).normalize(), maxReach: 0.72, curl: 1.15 }); }
      else if (MID) { handAt.set(R.ROPES[1] - 0.012, 0.035 + lake.heightAt(R.ROPES[1], pz - 0.36), pz - 0.36); hh.setReachTarget(handAt, { hand: "right", grip: "wrap", normal: _n.set(-0.42, 0.90, 0.10).normalize(), palm: true, offset: 0.034, fingers: _f.set(0.88, 0.22, -0.42).normalize(), maxReach: 0.74, curl: 0.95 }); }
      else { handAt.set(RAIL.x - 0.015, 0.13, RAIL.z0 + 0.012); hh.setReachTarget(handAt, { hand: "right", grip: "wrap", normal: _n.set(-0.80, 0.05, 0.60).normalize(), palm: true, offset: 0.004, fingers: _f.set(0.62, 0.05, -0.78).normalize(), maxReach: 0.80, curl: 1.05 }); }
    } else hh.clearReachTarget();
  }
  // Afloat, the engine's standing pose is only a starting point: the whole
  // figure hangs from the head, and lies back about it.
  function float(b) {
    if (bodyYaw == null) bodyYaw = b.group.rotation.y;
    const eng = b.group.rotation.y; bodyYaw = eng;
    const h = fk > 0.02 ? floatYaw + Math.PI : eng, F = _f.set(Math.sin(h), 0, Math.cos(h)), a = mix(0.07 + 0.36 * uk, 1.40, fk) + 0.03 * Math.sin(clock * 0.7) * still;
    const up = _u.set(0, 1, 0).multiplyScalar(Math.cos(a)).addScaledVector(F, -Math.sin(a)), nr = _n.copy(F).multiplyScalar(Math.cos(a)); nr.y += Math.sin(a);
    b.group.position.set(eyePos.x, camera.position.y, eyePos.z).addScaledVector(up, -b.opts.headY - 0.015).addScaledVector(nr, mix(-0.17 - 0.15 * uk, -0.215, fk));
    b.group.quaternion.setFromRotationMatrix(_mm.makeBasis(_x.crossVectors(up, nr), up, nr));
    if (b.shadow) b.shadow.visible = false; if (b._privRig) { b._privRig.uniforms.uPrivNear.value = 0.15; b._privRig.uniforms.uPrivTone.value = mix(TONE, NIGHT ? 1.7 : 1, uk); }
    for (const l of b.legs) {
      const p = clock * 1.25 + (l.side > 0 ? Math.PI : 0), s = Math.sin(p), c = Math.cos(p);
      l.hip.rotation.set(mix(-0.42 - 0.22 * uk + 0.30 * s, -0.09 + 0.055 * s, fk), 0, l.side * mix(0.11 + 0.03 * c, 0.09, fk)); l.knee.rotation.x = mix(0.62 + 0.34 * c, 0.13 + 0.07 * c, fk); l.foot.rotation.x = mix(0.48 + 0.14 * s, 0.42, fk);
    }
    for (const m of b.arms) {
      const p = clock * 1.5 + m.side; m.root.rotation.set(mix(-0.42 + 0.10 * Math.sin(p), 0.05, fk), 0, m.side * mix(0.62 + 0.10 * Math.cos(p), 1.05 + 0.07 * Math.sin(p * 0.7), fk)); m.elbow.rotation.x = -mix(0.62 + 0.14 * Math.sin(p), 0.22, fk);
    }
    if (b.spine) b.spine.rotation.x = mix(0.05, -0.03, fk) + 0.16 * uk; b.group.updateMatrixWorld(true);
  }
  function seatMira(t) {
    if (!mira) return; const rig = mira.userData.rig; try { mira.userData.animate(t); } catch {}
    const H = rig.dims.H || 1; mira.position.set(0, 0.325 - 0.878 * H, 0.86); mira.rotation.y = Math.PI; if (rig.group !== mira) rig.group.position.y = 0;
    for (const l of rig.legs) { l.hip.rotation.set(-1.66, 0, l.side * 0.13); l.knee.rotation.x = 0.86; l.foot.rotation.x = 0.55; }
    rig.pelvis.rotation.set(-0.04, 0, 0); rig.spine.rotation.set(0.20, 0, 0.02 * Math.sin(t * 0.4)); rig.chest.rotation.set(0.14 + 0.012 * Math.sin(t * 1.2), 0, 0);
    for (const m of rig.arms) { m.root.rotation.set(-0.74, 0, m.side * 0.10); m.elbow.rotation.x = -0.52; if (m.hand.userData.setCurl) m.hand.userData.setCurl(0.35, 0); }
    // She watches you, and now and then looks out over the water.
    const away = smooth(0.55, 0.8, Math.sin(t * 0.21 - 1.4)) * 0.9; rig.neck.rotation.set(0.10, -0.12 * (1 - away), 0); (rig.headBone || rig.head).rotation.set(0.20, mix(-0.55, 0.70, away), 0);
    // Her eyes on you down in the water, soft; lids at rest, not held open.
    const F = rig.face; if (F && F.setBlink) {
      if (F.setSoft) F.setSoft(0.8);
      if (F.setRelief) F.setRelief(0.15);
      F.setGaze(0, mix(0.16, 0, away), 0.01); F.setBlink(Math.sin(t * 1.3) > 0.985 ? 1 : 0.16);
    }
  }

  // ---------- each frame ----------
  function stepDare(d, px, pz, pitch) {
    if (rung === 0) { if (depth > 0.035 && pitch > -0.42 && !S.touch) { dareSecs += d; coach.dareCount(Math.min(10, Math.floor(dareSecs / 2.6))); } }
    else if (rung === 1) { atToes = pz < EDGE + 0.045 ? atToes + d : 0; if (atToes > 3) coach.dareDone(); }
    else if (rung === 2) { dareSecs = depth > 1.13 ? dareSecs + d : 0; if (dareSecs > 1.6) coach.dareDone(); }
    else if (rung === 3) { if (drift > 1.68) coach.dareDone(); }
    else if (fk > 0.75) { dareSecs += d; coach.dareCount(Math.min(8, Math.floor(dareSecs))); }
  }
  let ground = floorAt(...SPAWN), hS = 0, armed = false;
  const shore = R ? () => 0 : shoreZ, minZ = (x) => rung === 1 ? EDGE + (armed ? 0 : 0.20) : rung === 0 ? shore(x) - outAt(0.145) : shore(x) - outAt(armed ? 1.20 : 1.0);
  const bounds = STILL ? { minX: SPAWN[0], maxX: SPAWN[0], minZ: SPAWN[1], maxZ: SPAWN[1] } : rung === 1 ? { minX: PIER.x - (R ? PIER.half : 0.44), maxX: PIER.x + (R ? PIER.half : 0.44), minZ: EDGE + 0.20, maxZ: R ? 6.4 : 4.6 } : R ? { minX: -4.1, maxX: 4.5, minZ: minZ(SPAWN[0]), maxZ: 4.8 } : { minX: -4.6, maxX: 0.85, minZ: minZ(SPAWN[0]), maxZ: 4.8 };

  const result = {
    controls: Object.assign({ mode: "walkable", initialPos: [SPAWN[0], 0, SPAWN[1]], initialYaw: [-0.16, 0, -0.10, tall ? -0.62 : -0.34, tall ? (R ? -0.66 : -0.40) : -0.27][rung], initialPitch: [-0.16, -0.13, -0.17, -0.10, -0.08][rung], bounds, lookSpeed: STILL ? 0.003 : 0.0035 },
      STILL ? { speed: 0, neck: false, cameraModeLocked: "fp", pitchMin: -1.45, pitchMax: 1.35 } : { speed: 1.1, runSpeed: rung === 2 ? 1.3 : 1.85, preferredCameraMode: "fp" }),
    still: STILL, hands: { skinColor: 0xd4a07a, sleeveColor: 0x2d3a42 }, travelerTone: TONE, travelerEnv: SET ? SET.travelerEnv : undefined, environment: SET ? undefined : false, ssao: false, cameraFar: SET ? 90 : 420, corners: SET ? SET.corners : undefined,
    bloom: SET ? SET.bloom : { strength: NIGHT ? 0.42 : 0.22, threshold: 0.88 }, surface: "hard", vary: { daylight: 0 }, windExposure: 0.12,
    groundY: ground, eyeY: STILL ? 0.22 : ground + 1.62, conditions: R ? null : { hour: ["afternoon", "dusk", "dusk", "dusk", "night"][rung], weather: "overcast" },
    lantern: R ? { x: lake.HOOK[0], y: lake.HOOK[1], z: lake.HOOK[2], mount: "hook", ry: 0.6, scale: 0.9, maxI: SET.lanternMax } : NIGHT ? { x: 0, y: 1.3, z: -47.6, mount: "hook", ry: 0.5, scale: 0.82, maxI: 0.55 } : { x: POST.hookX, y: POST.hookY, z: POST.z, mount: "hook", ry: 0.35, scale: 1, maxI: [0.8, 0.8, 0.75, 0.6][rung] },
    // The engine reads this once the body, the hands and the lantern exist and
    // before any shader is compiled: the moment to dress for the water.
    get interact() {
      if (!dressed) { dressed = true; try { for (const f of figures(scene)) { const you = !!f.material[0]._privRig; if (you && rung === 1 && !R) continue; undress(f, R ? { cut: 0.585, vest: you && STILL, vestHex: SET.vest } : { cut: !you ? 0 : rung === 0 ? 0.40 : 0.585, vest: STILL }); const v = f.material[6]; if (v && v._wantRig) rigVest(v, v._wantRig); } lake.soak(scene); } catch (e) { console.warn("water: dress", e); } }
      return (controls, hands) => { if (active && active.hands) reach(hands, controls.position.x, controls.position.z, controls.yaw); return { gesture: "rest" }; };
    },
    afterPose(t, controls, d) { const b = active && active.body; if (b && STILL) float(b); },

    update(t, controls, dt) {
      const d = Math.min(0.1, dt || 0.016); clock += d; if (!controls) return;
      for (let i = queue.length - 1; i >= 0; i--) if (clock >= queue[i][0]) { const f = queue[i][1]; queue.splice(i, 1); f(); }
      const P = controls.position, b = active && active.body, hh = active && active.hands, tp = (controls.tpBlend || 0) > 0.5; let px = P.x, pz = P.z; const yaw = controls.yaw; lastYaw = yaw;
      // The view is eased to what you asked to do, and let go the moment you look for yourself.
      if (S.aim != null) { S.aimT -= d; if (S.aimT <= 0 || controls.dragging) S.aim = null; else { const p = controls.pitch + (S.aim - controls.pitch) * Math.min(1, d * 3.2); controls.pitch = p; if (controls._pitchT != null) controls._pitchT = p; } }
      const pitch = controls.pitch, looking = pitch < -0.55, engaged = coach.engaged;

      if (!STILL) {
        // ---- on your feet ----
        const f = floorAt(px, pz); ground += (f - ground) * Math.min(1, d * 11); P.y = ground + 1.62; controls.opts.bounds.minZ = minZ(px); depth = Math.max(0, lake.surf.position.y - f);
        if (b) { b.opts.groundY = ground; const on = !R && rung === 1 && pz < 2.75; b.opts.surface = depth > 0.02 ? "splash" : on ? "wood" : "hard"; if (b.shadow) b.shadow.visible = depth < 0.02; }
        const drag = smooth(0.10, 1.0, depth); controls.opts.speed = 1.1 * (1 - 0.74 * drag) * (sinkT > 0 && rung === 2 ? 0.6 : 1); controls.opts.runSpeed = (rung === 2 ? 1.3 : 1.85) * (1 - 0.70 * drag);
        const step = prevX == null ? 0 : Math.hypot(px - prevX, pz - prevZ); moved += step; stir += ((step / Math.max(d, 1e-3) > 0.05 && depth > 0.02 ? 0.20 : 0.018) - stir) * Math.min(1, d * 2.5);
        if (depth > 0.03) { S.walk = (S.walk || 0) + step; if (S.walk > 0.42) { S.walk = 0; lake.ring(px - Math.sin(yaw) * 0.12, pz - Math.cos(yaw) * 0.12, 0.42 + 0.4 * drag); if (depth > 0.55) snd("hand_water", { x: px, y: 0, z: pz }, 0.45); } if (!wasIn) { wasIn = true; splash(0.35, { x: px, y: 0, z: pz }); later(0.5, () => { gaspS(0.6); coach.pulse(0.2, "cold", lastDist); }); } }
        if (rung === 2 && depth > 0.80 && !firstCold) { firstCold = true; gaspS(1); controls.kickShake?.(0.018 * still); coach.pulse(0.32, "cold", lastDist); coach.note("gasp"); later(0.5, () => sig("gasp")); nextAt = clock + 7; }
        atEnd = rung === 1 && pz < PIER.end + 0.62; if (S.look && !atEnd) S.look = false;
        // Hands and knees.
        if (S.touch) {
          S.touchT += d; const on = hh && hh.cameraMode === "tp" ? S.touchT > 0.9 : (hh?.contactK || 0) > 0.45 || S.touchT > 1.6;
          if (on && !touched) { touched = true; snd("hand_water", handAt, 1.1); lake.ring(handAt.x, handAt.z, 0.8); if (rung === 0) { gaspS(0.35); later(0.5, () => coach.goalDone("wTouch")); } }
          if (on) { S.rip = (S.rip || 0) + d; if (S.rip > (rung === 0 ? 0.9 : 1.7)) { S.rip = 0; lake.ring(handAt.x, handAt.z, 0.42); if (rung === 0) snd("hand_water", handAt, 0.45); } if (rung === 2) { handSecs += d; coach.goalCount("wHands", Math.min(6, Math.floor(handSecs))); } }
          if (step > 0.02 && S.touchT > 0.7 || S.touchT > (rung === 0 ? 5.5 : 26)) { S.touch = false; if (rung === 0) steer(-0.2, 1.1); }
        }
        eyeDrop += ((S.touch && rung === 0 ? 0.66 : sinkT > 0 && rung === 1 ? 0.06 : 0) - eyeDrop) * Math.min(1, d * 3.4); controls.setEyeDrop(eyeDrop);
        lean += ((S.look ? 1 : 0) - lean) * Math.min(1, d * 2.6);
        if (b && b.setPosture) b.setPosture({ crouch: S.touch && rung === 0 ? 0.9 : 0, lean: S.look ? 0.35 : 0, hinge: S.look ? 0.55 : 0, armSpread: rung === 2 && !S.touch ? 0.55 * smooth(0.55, 0.95, depth) : 0 });
        if (!tp && lean > 0.01) { camera.position.x -= Math.sin(yaw) * 0.20 * lean; camera.position.z -= Math.cos(yaw) * 0.20 * lean; camera.position.y -= 0.05 * lean; }
        if (tp && camera.position.y < 0.16 && rung !== 1) camera.position.y = 0.16;
        if (rung === 1 && atEnd && pitch < -1.0 && !tp || rung === 1 && S.look && tp) { lookSecs += d; coach.goalCount("wLook", Math.min(6, Math.floor(lookSecs))); }
        lastDist = rung === 0 ? Math.max(0, pz - shore(px) + outAt(0.06)) : rung === 1 ? Math.max(0, pz - EDGE - 0.20) : Math.max(0, pz - shore(px) + outAt(0.95)); lake.you(px, pz, depth > 0.02 ? stir : 0, tp ? 1.62 + ground : 0);
        eyePos.set(px, P.y, pz);
      } else {
        // ---- afloat ----
        if (!afloat) { afloat = true; coach.note("afloat"); }
        if (S.under && underSecs > 9.5) { letAll(); say(T("dc.w.breathe", "Come up and breathe. Go again when you like.")); }
        fk += ((S.float ? 1 : 0) - fk) * Math.min(1, d * (S.float ? 1.15 : 1.5)); uk += ((S.under ? 1 : 0) - uk) * Math.min(1, d * 2.6);
        const far = coach.dareOpen && rung === 3 ? 1.95 : MID ? 0.55 : 0.42; drift += ((S.held ? 0 : S.float ? far : drift) - drift) * Math.min(1, d * (S.held ? 0.9 : 0.24)); if (drift < 0.004) drift = 0;
        const bx = SPAWN[0] - drift * 0.86, bz = SPAWN[1] + drift * (MID ? 0.35 : -0.50), h = lake.heightAt(bx, bz); hS += (h - hS) * Math.min(1, d * 4.5);
        sink += ((sinkT > 0 ? 1 : 0) - sink) * Math.min(1, d * 1.6); if (breathT >= 0) { breathT += d; if (breathT > 4) breathT = -1; }
        const breath = 0.010 * Math.sin(clock * (breathT >= 0 ? 3.1 : 1.45)), y = hS + mix(mix(0.205, 0.165, fk), -0.27, smooth(0.05, 0.95, uk)) + breath * (1 - uk) - 0.075 * sink * (1 - uk) * (1 - fk);
        px = bx; pz = bz; bounds.minX = bounds.maxX = bx; bounds.minZ = bounds.maxZ = bz; P.set(bx, y, bz); camera.position.copy(P); eyePos.copy(P);
        camera.rotation.z += (0.012 * Math.sin(clock * 0.53) + 0.10 * (lake.heightAt(bx + 0.4, bz) - lake.heightAt(bx - 0.4, bz))) * still * (1 - 0.6 * fk);
        if (b && bodyYaw != null) b.group.rotation.set(0, bodyYaw, 0);
        lake.you(px, pz, S.float || uk > 0.2 ? 0.03 : 0.055, 0); depth = 9;
        if (S.float && fk > 0.72) { floatSecs += d; if (rung === 3) coach.goalCount("wFloat", Math.min(8, Math.floor(floatSecs))); if (floatSecs - floatSaid >= 5) { floatSaid += 5; try { W.PhobiaExperiments?.signal?.("water.float"); } catch {} } }
        if (S.under) underSecs += d;
        if (fk > 0.3 || uk > 0.3) { const L = W.PhobiaFX && W.PhobiaFX.lane; if (L && L.kind === "intro") L.claim("callout", 600); }   // you have let go: the line that says you may is done
        if (!S.held && !S.float && drift > 0.5) W.TrialHud?.want?.("spot", "hold"); else if (letGo) W.TrialHud?.want?.("spot", null); letGo = !S.held && !S.float && drift > 0.5;
        lastDist = S.held ? 0.55 : 0.25; if (uk > 0.5) lastDist = 0.12;
      }
      if (sinkT > 0) sinkT -= d;
      if (sway > 0) { sway = Math.max(0, sway - d * 0.42); if (!tp) { camera.rotation.z += 0.016 * sway * sway * Math.sin(clock * 5.2) * still; camera.position.y -= 0.018 * sway * sway * Math.abs(Math.sin(clock * 2.6)) * still; } }

      // ---- the water itself ----
      const under = lake.update(d, camera.position, STILL ? hS : 0);
      if (under !== wet) {
        wet = under; lake.ring(px, pz, 0.9);
        if (under) { splash(0.45, eyePos); try { wetSnd = W.PhobiaAudio?.startUnderwater?.() || null; } catch {} coach.pulse(0.30, "under", 0.1); }
        else { try { wetSnd?.stop?.(); } catch {} wetSnd = null; splash(0.4, eyePos); gaspS(0.8); if (underSecs > 1.4) { underN++; coach.note("under"); coach.goalCount("wUnder", Math.min(2, underN)); try { W.PhobiaExperiments?.signal?.("water.under"); } catch {} } }
      }
      if (motes) { motes.visible = under; if (r) { r.getDrawingBufferSize(_buf); motes.material.uniforms.uPx.value = _buf.y / (2 * Math.tan(camera.fov * Math.PI / 360)); } }
      // Your eyes get used to the dark below, if you keep looking into it.
      eyesAdapt += ((looking && atEnd || under ? 1 : 0) - eyesAdapt) * Math.min(1, d * (looking || under ? 0.35 : 1.2)); if (!R) { const k = 1 - (NIGHT ? 0.62 : 0.46) * eyesAdapt; lake.U.uAbs.value.set(1.62 * k, 1.50 * k, 2.05 * k); }
      const hold = W.__rungHoldComplete ? 1 : sat(W.__holdProgress || 0);
      if (NIGHT) {
        const c = BOAT_AT, h0 = lake.heightAt(c[0], c[1]), hx = lake.heightAt(c[0] + 0.5, c[1]) - lake.heightAt(c[0] - 0.5, c[1]), hz = lake.heightAt(c[0], c[1] - 1.4) - lake.heightAt(c[0], c[1] + 1.4);
        lake.boat.position.y += (h0 - lake.boat.position.y) * Math.min(1, d * 3); lake.boat.rotation.set(Math.atan(hz / 2.8) * 0.8, c[2], Math.atan(-hx) * 0.7 + 0.010 * Math.sin(clock * 0.9) * still - 0.012 * (S.held ? 1 : 0), "YXZ"); lake.boat.updateMatrixWorld(true);
        lake.boat.localToWorld(LAMP.copy(LAMP_LOCAL)); LAMP.y += 0.10; const fl = 1 + (calm || steadyLight() ? 0.3 : 1) * (0.05 * Math.sin(t * 3.7) + 0.03 * Math.sin(t * 8.1 + 1)); lampL.intensity = 0.95 * fl; lake.lamp(0, LAMP.x, LAMP.y, LAMP.z, 0.85 * fl); flame.scale.y = 1.9 * fl; seatMira(t);
        const L = scene.getObjectByName("trial-lantern"); if (L) { if (L.parent !== lake.boat) { lake.boat.add(L); L.position.copy(HOOK_LOCAL); } lake.boat.localToWorld(LANT.copy(HOOK_LOCAL)); LANT.y -= 0.26; }
      }
      lake.lamp(1, LANT.x, LANT.y, LANT.z, hold > 0.03 ? hold * (NIGHT ? 0.5 : 0.8) : 0);
      // The strand that finds your leg.
      if (weedT >= 0 && lake.strand) { weedT += d; const k = weedT / 3.0; if (k > 1) { weedT = -1; lake.strand(null); } else { const q = smooth(0, 1, k); lake.strand(px - Math.sin(yaw) * mix(0.36, -0.10, q) + Math.cos(yaw) * mix(-0.34, 0.26, q), pz - Math.cos(yaw) * mix(0.36, -0.10, q) - Math.sin(yaw) * mix(-0.34, 0.26, q), depth, Math.sin(k * Math.PI)); } }

      // ---- the coach, and what happens next ----
      if (coach.dareOpen) { armed = true; stepDare(d, px, pz, pitch); }
      const ahead = STILL ? 1 : Math.cos(yaw) > 0.2 ? 1 : 0.4;
      coach.update(d, { dist: lastDist, gaze: looking ? 1 : ahead, dogToward: 0, px: STILL ? null : px, pz: STILL ? null : pz, dogX: STILL ? null : px, dogZ: STILL ? null : Math.min(pz, 0) - 3, onScreen: true, dogGazing: false, trust: null, exposureBlocked: false });
      prevX = px; prevZ = pz;
      const seesDark = rung === 0 ? depth > 0.02 && Math.cos(yaw) > 0.5 && pitch > -0.75 && pitch < 0.12 : rung === 1 ? atEnd && pitch < -0.6 : (pitch < -0.42 || under) && !S.float; downT = seesDark ? downT + d : Math.min(downT, 0) + (downT < 0 ? d : 0);
      if (engaged && nextAt == null) nextAt = clock + 4.5;
      if (!swellSaid && lake.swellGap() < 1.0) { swellSaid = true; coach.note("swell"); coach.pulse(MID ? 0.46 : 0.40, "swell", lastDist); snd(R ? "hand_water" : "boat_slosh", NIGHT ? LAMP : R ? { x: px + 0.4, y: 0, z: pz - 0.5 } : { x: LADDER.x, y: 0, z: LADDER.z0 }, 0.9); later(0.9, () => sig("swell")); }
      // The dark is there whenever you look into it: it does not wait its turn.
      if (engaged && nextAt != null && rung && downT > 2 && clock - darkAt > 26 && !coach.readOpen && coach.goalOpen("read")) { happen("dark", px, pz, yaw); nextAt = Math.max(nextAt, clock + 6); }
      if (engaged && nextAt != null && clock > nextAt && !coach.readOpen && uk < 0.3) {
        const open = !W.__rungHoldComplete || coach.goalOpen("read"); let id = null;
        for (let k = 0; k < ORDER.length; k++) { const c = ORDER[(turn + k) % ORDER.length]; if (can(c)) { id = c; turn = turn + k + 1; break; } }
        if (open && id) { happen(id, px, pz, yaw); nextAt = clock + (id === "swell" ? 12 : 8) + Math.random() * 4; } else { if (!open) { if (STILL) lake.swell(0.05 * still * (SET ? SET.swell : 1), px, pz); else if (Math.random() < 0.5) { const at = pickRing(px, pz, yaw); lake.ring(at[0], at[1], 0.8); snd(R ? "drip" : "fish_rise", { x: at[0], y: 0, z: at[1] }, R ? 1.2 : 0.6); } nextAt = clock + 14 + Math.random() * 8; } else nextAt = clock + 1; }
      }
    },

    dispose() {
      disposed = true; timers.forEach(clearTimeout); queue.length = 0;
      removeEventListener("keydown", onKey); removeEventListener("keyup", onKey); removeEventListener("blur", letAll); document.removeEventListener("visibilitychange", letAll);
      try { wetSnd?.stop?.(); } catch {} try { active?.hands?.clearReachTarget?.(); } catch {}
      try { const ev = coach.evidence(); ev.notes.moved = +moved.toFixed(1); W.__lastTrialEvidence = Object.assign(ev, { phobia: "water", level: levelIdx, ts: Date.now() }); } catch {}
      try { coach.dispose(); } catch {} try { W.PhobiaFear?.setDirect?.(null); } catch {}
      if (W.__holdPolicy === holdPolicy) W.__holdPolicy = null; if (W.__coach === coach) W.__coach = null;
      const bar = barEl(); if (bar) bar.dataset.wired = "";
      lake.dispose();
    },
  };
  return result;
}
const _buf = new THREE.Vector2();
// The vest is added after the engine lit the body, so it is handed the same
// private rig: the near clip, the tone, the traveler's own lamps.
function rigVest(m, rig) {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
  m._privRig = rig;
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r); Object.assign(sh.uniforms, rig.uniforms);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uPrivNear, uPrivTone;").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (uPrivNear > 0.0 && dot(vViewPosition, vViewPosition) < uPrivNear * uPrivNear) discard;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= uPrivTone;");
  };
  m.customProgramCacheKey = function () { return key.call(this) + "|vestrig"; }; m.needsUpdate = true;
}

export { setupWater };
