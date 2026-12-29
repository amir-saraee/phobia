// What goes on in the Kitchen (kitchen.js). Five trials, five ordinary days:
// breakfast, baking, the washing, potting up seedlings, a birthday. Each has
// its own things about the room, one small job to do in it, and one trace of
// spider life to find. The job takes you across the floor and past the spider:
// getting on with your morning while it's there is the point of it.
//
//   dress()  what stands still, baked into the room with everything else
//   Life     what moves: the garden door, curtains, steam, the cat, the job
//
// Nothing here is needed to finish a trial, and nothing here changes a rule.

import * as THREE from "three";
import { FLOOR, mix, clamp01, isLow, rng, canvas, tex, at, box, lathe, cyl, ball, rod, bar, makeSoft } from "./room-kit.js";

const DAYS = ["breakfast", "baking", "washing", "potting", "birthday"];
const AIRER = { x: 1.62, z: 3.05 };                 // the clothes airer (washing)
const T4 = 1.5708;

// The last spider sits at eye level on the pier; the last flag goes beside it.
const FLAG_HOOK = [0.80, 0.93];

// ---------- What stands still ----------
// H: the kitchen's own helpers and measurements.
function dress(rung, H) {
  const { K, add, T, TABLE, TOP, X1, Z0, C, oak, paint, mug, jar, pot, herb, r, low } = H, Y = TABLE.y + 0.001, tx = TABLE.x, tz = TABLE.z;
  const plate = (M, c = C.white, s = 1) => add("china", lathe([[0, 0], [0.07 * s, 0], [0.12 * s, 0.016], [0.123 * s, 0.019], [0.072 * s, 0.008], [0, 0.006]], 28), c, M);
  const biscuit = (M, c = 0xd39a52) => { const g = cyl(0.030, 0.009, 14, 0.003); add("crumb", g, c, M); };
  const parcel = (M, w, h, d, c, rib) => { paint(w, h, d, T(M, 0, h / 2, 0), c, 0.004); add("satin", box(w + 0.003, h + 0.003, 0.022, 0.001), rib, T(M, 0, h / 2, 0)); add("satin", box(0.022, h + 0.004, d + 0.003, 0.001), rib, T(M, 0, h / 2, 0)); for (const s of [-1, 1]) { const b = new THREE.TorusGeometry(0.026, 0.007, 6, 14); b.scale(1, 0.62, 1); add("satin", b, rib, T(M, s * 0.026, h + 0.014, 0, 0.5, 0, 0)); } };

  if (rung === 0) {
    // butter, jam, two eggs in their cups
    add("china", box(0.15, 0.014, 0.10, 0.005), C.white, at(tx + 0.22, Y + 0.007, tz + 0.02)); add("crumb", box(0.085, 0.034, 0.048, 0.006), 0xf0d988, at(tx + 0.22, Y + 0.030, tz + 0.02));
    for (const [a, b, c] of [[0.30, -0.12, 0x8f2f2a], [0.23, -0.17, 0xd08a2c]]) { add("gloss", cyl(0.030, 0.062, 16, 0.004), c, at(tx + a, Y, tz + b)); add("cloth", cyl(0.034, 0.012, 16, 0.003), 0xe8e0d0, at(tx + a, Y + 0.062, tz + b), { uv: 0.02 }); }
    for (const b of [0.60, 0.69]) { add("china", lathe([[0, 0], [0.022, 0], [0.012, 0.016], [0.024, 0.040], [0.022, 0.041], [0, 0.030]], 16), C.blue, at(tx + 0.20, Y, tz + b)); const e = ball(0.021, 14); e.scale(1, 1.28, 1); add("crumb", e, 0xe3b88d, at(tx + 0.20, Y + 0.050, tz + b)); }
  }
  if (rung === 1) {
    // flour on the board, a pin, cutters, eggs; the first batch cooling
    oak(0.44, 0.020, 0.58, at(tx + 0.12, Y + 0.010, tz + 0.22), 0xd9b684, 0.006);
    const dough = ball(0.055, 18); dough.scale(1.1, 0.62, 1); add("crumb", dough, 0xe6cf9c, at(tx - 0.02, Y + 0.044, tz + 0.02));
    add("wood", bar([-0.13, 0, 0], [0.13, 0, 0], 0.025, 14), C.oak, at(tx + 0.14, Y + 0.046, tz - 0.02, 0, 0.35), { wood: true }); for (const s of [-1, 1]) add("wood", bar([s * 0.13, 0, 0], [s * 0.19, 0, 0], 0.011, 10), 0xb98452, at(tx + 0.14, Y + 0.046, tz - 0.02, 0, 0.35), { wood: true });
    for (const [a, b, s] of [[0.30, 0.46, 0.034], [0.32, 0.36, 0.026]]) add("steel", new THREE.CylinderGeometry(s, s, 0.026, 20, 1, true), C.steel, at(tx + a, Y + 0.034, tz + b));
    // a paper bag of flour, its top rolled down, and a dusting round it
    paint(0.12, 0.19, 0.085, at(tx - 0.24, Y + 0.095, tz + 0.18, 0, 0.3), 0xe9dfc8, 0.010); paint(0.124, 0.032, 0.090, at(tx - 0.24, Y + 0.186, tz + 0.18, 0.12, 0.3), 0xdccfb2, 0.006); add("print2", box(0.074, 0.074, 0.001, 0.0004), 0xb5533f, at(tx - 0.24, Y + 0.090, tz + 0.18, 0, 0.3).multiply(at(0, 0, 0.0432)));
    for (let i = 0; i < 26; i++) add("wall", cyl(0.003 + r() * 0.009, 0.0007, 7), 0xffffff, at(tx - 0.12 + r() * 0.44, Y + 0.0012 + r() * 0.0004, tz - 0.20 + r() * 0.72));
    { const b = lathe([[0, 0], [0.05, 0], [0.056, 0.008], [0.095, 0.05], [0.122, 0.105], [0.117, 0.107], [0.09, 0.056], [0.05, 0.014], [0, 0.012]], 28); add("china", b, 0xe9dfca, at(tx - 0.18, Y, tz - 0.12)); }
    add("china", box(0.105, 0.018, 0.155, 0.006), 0xb9c4b4, at(tx + 0.26, Y + 0.009, tz - 0.34)); for (let i = 0; i < 5; i++) { const e = ball(0.021, 14); e.scale(1, 1.25, 1); add("crumb", e, i % 2 ? 0xe3b88d : 0xf1e2cc, at(tx + 0.235 + (i % 2) * 0.05, Y + 0.038, tz - 0.39 + (i >> 1) * 0.05)); }
    // the rack by the bread board
    const M = at(-2.26, TOP + 0.034, -1.60); for (let i = 0; i < 9; i++) add("steel", bar([-0.13, 0, 0], [0.13, 0, 0], 0.0018, 5), C.steel, T(M, 0, 0, -0.14 + i * 0.035)); for (const s of [-1, 1]) add("steel", bar([s * 0.13, 0, -0.14], [s * 0.13, 0, 0.14], 0.0026, 5), C.steel, M.clone());
    for (let i = 0; i < 9; i++) biscuit(T(M, -0.080 + (i % 3) * 0.08 + r() * 0.008, 0.003, -0.095 + Math.floor(i / 3) * 0.092), [0xd39a52, 0xc98c44, 0xdba860][i % 3]);
  }
  if (rung === 2) {
    // the airer: two frames of dowels leaning on each other
    const A = AIRER, h = 1.12, foot = 0.27;
    for (const s of [-1, 1]) for (const e of [-1, 1]) add("wood", bar([s * foot, 0, e * 0.40], [-s * 0.05, h, e * 0.40], 0.011, 8), C.pine, at(A.x, FLOOR, A.z), { wood: true });
    for (const s of [-1, 1]) for (const q of [0.24, 0.56, 0.86]) add("wood", bar([0, 0, -0.41], [0, 0, 0.41], 0.008, 8), C.pine, at(A.x + s * mix(foot, -0.05, q), FLOOR + h * q, A.z), { wood: true });
    K.solid(A.x - 0.28, A.x + 0.28, A.z - 0.42, A.z + 0.42, FLOOR + 0.9, { near: true, shade: false });
    // what is out already
    const hung = (s, q, z, w, l, c) => { const g = new THREE.PlaneGeometry(w, l, low ? 4 : 8, 6), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = 0.5 - P.getY(i) / l; P.setXYZ(i, u * (1 - v * 0.05), 0.008 - v * l, 0.010 + Math.sin(u * 34) * 0.006 * v + v * 0.012); } g.computeVertexNormals(); add("cloth", g, c, at(A.x + s * mix(foot, -0.05, q), FLOOR + h * q, A.z + z, 0, s * T4), { uv: 0.07, fine: true }); };
    hung(-1, 0.56, 0.16, 0.26, 0.40, 0xe9b6a4); hung(1, 0.86, -0.1, 0.44, 0.54, 0x9fb7c4); hung(1, 0.56, 0.2, 0.2, 0.3, 0xe5cf8f);
  }
  if (rung === 3) {
    // potting: the paper down, compost, trays, a stack of pots
    add("print2", box(0.60, 0.0016, 0.84, 0.0005), 0xe6e1d4, at(tx + 0.06, Y + 0.001, tz + 0.08, 0, 0.06)); add("print2", box(0.42, 0.0016, 0.56, 0.0005), 0xdcd6c7, at(tx + 0.10, Y + 0.003, tz + 0.22, 0, -0.24));
    for (let i = 0; i < 34; i++) add("clay", ball(0.003 + r() * 0.008, 5), 0x4a3526, at(tx - 0.16 + r() * 0.42, Y + 0.006, tz - 0.22 + r() * 0.6));
    for (let i = 0; i < 4; i++) pot(at(tx - 0.24, Y + i * 0.032, tz + 0.50, i ? 0.03 : 0, i), 0.82, i % 2 ? 0xc2805c : C.terracotta);
    pot(at(tx - 0.26, Y, tz - 0.36), 0.95); herb(at(tx - 0.26, Y, tz - 0.36), 22, 0.10, 0.05, 0.03, C.leaf2);
    add("steel", rod([[0, 0, 0], [0.09, 0.012, 0], [0.12, 0.006, 0]], 0.005, 12), C.steel, at(tx + 0.20, Y + 0.010, tz + 0.52, 0, 0.8)); add("steel", box(0.10, 0.004, 0.052, 0.002), C.steel, at(tx + 0.20, Y + 0.010, tz + 0.52, 0, 0.8).multiply(at(0.17, 0, 0))); add("wood", bar([-0.10, 0, 0], [0, 0, 0], 0.013, 10), 0xb5533f, at(tx + 0.20, Y + 0.014, tz + 0.52, 0, 0.8), { wood: true });
    // the bag it came out of, slumped by the table leg
    const g = box(0.34, 0.50, 0.20, 0.06), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i) + 0.25, k = 1 + 0.16 * Math.sin(y * 5.5) - y * 0.26; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k + y * y * 0.12); } g.computeVertexNormals();
    add("satin", g, 0x5f7a4c, at(-1.42, FLOOR + 0.25, 2.30, 0, 0.7)); add("print2", box(0.19, 0.13, 0.002, 0.0006), 0xf0ead8, at(-1.42, FLOOR + 0.27, 2.30, 0, 0.7).multiply(at(0, 0, 0.128)));
    K.solid(-1.60, -1.24, 2.14, 2.46, FLOOR + 0.42, { near: true, shade: false });
  }
  if (rung === 4) {
    // flags along the wall, to the shelves; balloons on a chair; parcels
    const cols = [0xc9564a, 0xe0b64a, 0x5f8fa8, 0x8db06f, 0xe7a7a0, 0xf4efe2];
    const run = (a, b, n, sag, ry) => { const P = (u) => [mix(a[0], b[0], u), mix(a[1], b[1], u) - Math.sin(u * Math.PI) * sag, mix(a[2], b[2], u)]; add("cloth", rod(Array.from({ length: 9 }, (_, i) => P(i / 8)), 0.0026, 26, 5), 0xf3ecdc, null, { uv: 0.05 }); for (let i = 0; i < n; i++) add("cloth", flag(), cols[i % 6], at(...P((i + 0.5) / n), 0, ry, 0), { uv: 0.06 }); };
    run([-2.52, 1.40, -3.22], [0.44, 1.36, -3.30], 13, 0.12, 0); run([X1 - 0.04, 1.36, -0.1], [X1 - 0.04, 1.36, 3.6], 15, 0.16, -T4);
    // The cake is Life's (its candles get lit); these are for it.
    for (let i = 0; i < 3; i++) plate(at(tx + 0.22, Y + i * 0.011, tz + 0.52), i % 2 ? 0xdfe6e6 : C.white, 0.86); for (const [a, b, c] of [[0.24, -0.50, C.coral], [0.13, -0.56, C.blue], [0.27, -0.62, C.mustard]]) add("satin", cyl(0.031, 0.082, 16, 0.003), c, at(tx + a, Y, tz + b));
    const B = X1 - 0.20, by = FLOOR + 0.468; parcel(at(B, by, 2.16, 0, 0.2), 0.22, 0.15, 0.26, 0x7fa3b4, 0xf3ecdc); parcel(at(B + 0.01, by + 0.153, 2.15, 0, -0.3), 0.15, 0.09, 0.17, 0xe0b64a, 0xc9564a); parcel(at(B, by, 2.42, 0, -0.15), 0.12, 0.20, 0.12, 0xc9766a, 0xf6efdf);
  }
}
const flag = () => { const s = new THREE.Shape(); s.moveTo(-0.078, 0); s.lineTo(0.078, 0); s.lineTo(0, -0.17); s.closePath(); return new THREE.ShapeGeometry(s); };

// ---------- What moves ----------
class Life {
  // o: { rung, mood, home, group, doorParts: [meshes], measures…, outMat }
  constructor(o) {
    Object.assign(this, o);
    this.low = isLow(); this.r = rng(77 + o.rung * 13 + (o.seed || 0) % 97); this.t = 0; this.day = DAYS[o.rung];
    this.things = {}; this.mats = []; this.step = 0; this.done = false; this.cur = null; this.reach = null; this.found = false; this.doorK = this.doorWant = o.rung === 3 ? 1 : 0;
    this.root = new THREE.Group(); o.group.add(this.root);
    this.garden(); this.curtains(); this.steamOn(); this.cat(); this.props(); this.trace(); this.job = this.steps();
    this.mark = this.sprite(0xffd98a, 0.09); this.mark.renderOrder = 6; this.mark.material.depthTest = false; this.mark.visible = false; this.root.add(this.mark);
    this.root.traverse((m) => { m.userData.noCollide = m.userData.noPick = true; });
    this.setDoor(this.doorK);
  }
  std(c, p = {}) { const m = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, envMapIntensity: 0.4 }, p)); this.mats.push(m); return m; }
  put(g, m, x = 0, y = 0, z = 0, to = this.root) { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = !this.low; q.receiveShadow = true; to.add(q); return q; }
  sprite(c, s, o = 1) { const m = new THREE.SpriteMaterial({ map: makeSoft(), color: c, transparent: true, opacity: o, depthWrite: false }); this.mats.push(m); const q = new THREE.Sprite(m); q.scale.setScalar(s); return q; }

  // ---- The garden door, and what's outside it ----
  garden() {
    const { DOOR, Z0 } = this, hx = DOOR.x1 - 0.06, hz = Z0 - 0.13, P = this.pivot = new THREE.Group();
    P.position.set(hx, 0, hz); this.group.add(P);
    for (const m of this.doorParts) { m.position.set(-hx, 0, -hz); P.add(m); }
    // Paving, then grass, up to the painted garden the windows look at.
    const S = this.low ? 256 : 512, c = canvas(S), x = c.getContext("2d"), r = rng(9), dull = this.mood.dull;
    x.fillStyle = dull ? "#7d9468" : "#86a85c"; x.fillRect(0, 0, S, S);
    for (let i = 0; i < (this.low ? 2200 : 7000); i++) { x.strokeStyle = `hsla(${84 + r() * 22},${dull ? 24 : 42}%,${30 + r() * 30}%,.55)`; const a = r() * S, b = r() * S; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (r() - 0.5) * 4, b - 2 - r() * 6); x.stroke(); }
    for (let i = 0; i < 26; i++) { x.fillStyle = ["#fff", "#f6e27a", "#f3c4d2"][i % 3]; x.fillRect(r() * S, r() * S * 0.66, 2, 2); }
    const slab = (a, b, w, h) => { const l = 70 + r() * 9; x.fillStyle = `hsl(36,10%,${l}%)`; x.fillRect(a * S, b * S, w * S, h * S); for (let i = 0; i < 90; i++) { x.fillStyle = `hsla(36,10%,${l - 14 + r() * 26}%,.25)`; x.fillRect((a + r() * w) * S, (b + r() * h) * S, 2 + r() * 5, 1 + r() * 3); } };
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) slab(0.24 + i * 0.18 + 0.004, 0.70 + j * 0.10 + 0.004, 0.172, 0.092);
    const map = tex(c, { repeat: false }), k = dull ? 1.05 : 1.4, ground = new THREE.MeshBasicMaterial({ map, fog: false }); ground.color.setScalar(k); this.mats.push(ground);
    const g = this.put(new THREE.PlaneGeometry(5.0, 3.2), ground, mix(DOOR.x0, DOOR.x1, 0.5), FLOOR - 0.012, Z0 - 0.20 - 1.6); g.rotation.x = -T4; g.castShadow = g.receiveShadow = false;
    // Pots either side of the step.
    const clay = new THREE.MeshBasicMaterial({ color: 0xc27a55, fog: false }), leaf = new THREE.MeshBasicMaterial({ color: 0x6f9a4c, fog: false, side: THREE.DoubleSide }), bloom = [0xe06a5a, 0xf6d96b, 0xffffff, 0xd98ab0].map((q) => new THREE.MeshBasicMaterial({ color: q, fog: false })); this.mats.push(clay, leaf, ...bloom);
    clay.color.multiplyScalar(k * 0.8); leaf.color.multiplyScalar(k * 0.85);
    const potG = lathe([[0, 0], [0.10, 0], [0.135, 0.22], [0.150, 0.22], [0.150, 0.26], [0, 0.25]], 18), blade = new THREE.PlaneGeometry(0.035, 0.22); blade.translate(0, 0.11, 0); const bud = ball(0.022, 8);
    const n = this.low ? 14 : 26, M = new THREE.Matrix4(), E = new THREE.Euler(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    for (const px of [DOOR.x0 - 0.06, DOOR.x1 + 0.10]) {
      const pz = Z0 - 0.72; this.put(potG, clay, px, FLOOR, pz).castShadow = false;
      const L = new THREE.InstancedMesh(blade, leaf, n); L.castShadow = false; for (let i = 0; i < n; i++) { const a = r() * 6.28, q = r() * 0.10; L.setMatrixAt(i, M.compose(V.set(px + Math.cos(a) * q, FLOOR + 0.24, pz + Math.sin(a) * q), Q.setFromEuler(E.set((r() - 0.5) * 0.9, a, (r() - 0.5) * 0.9)), one)); } L.frustumCulled = false; this.root.add(L);
      for (let i = 0; i < 9; i++) { const a = r() * 6.28, q = 0.03 + r() * 0.11; this.put(bud, bloom[(i + (px > 2 ? 2 : 0)) % 4], px + Math.cos(a) * q, FLOOR + 0.38 + r() * 0.12, pz + Math.sin(a) * q).castShadow = false; }
    }
    // Two butterflies that never come in.
    this.flies = this.low ? [] : [0xf6e8a0, 0xf4f6fb].map((q, i) => { const m = new THREE.MeshBasicMaterial({ color: q, side: THREE.DoubleSide, fog: false }); this.mats.push(m); const f = new THREE.Group(), w = [-1, 1].map((s) => { const e = new THREE.CircleGeometry(0.034, 9); e.scale(0.8, 1, 1); e.translate(s * 0.028, 0, 0); e.rotateX(-T4); const h = new THREE.Mesh(e, m); f.add(h); return h; }); this.root.add(f); return { f, w, p: i * 3.1 }; });
  }
  setDoor(k) { this.pivot.rotation.y = -1.72 * k * k * (3 - 2 * k); }
  openDoor() { if (this.doorWant) return; this.doorWant = 1; this.sfx("door_open", [this.DOOR.x0, 0, this.Z0], 0.8); }
  get atDoor() { return { x: mix(this.DOOR.x0, this.DOOR.x1, 0.5), z: this.Z0 }; }

  // ---- Curtains at the side window, in the draught ----
  curtains() {
    const { SIDE, X0 } = this, m = this.std(0xf7f0e0, { side: THREE.DoubleSide, roughness: 0.95, emissive: 0xfff0d4, emissiveIntensity: this.mood.dull ? 0.10 : 0.20 }), W = 0.34, L = SIDE.y1 + 0.14 - (SIDE.y0 - 0.10), top = SIDE.y1 + 0.14;
    this.cloths = [[SIDE.z0 - 0.02, 1], [SIDE.z1 + 0.02, -1]].map(([z, s]) => { const g = new THREE.PlaneGeometry(W, L, this.low ? 10 : 20, this.low ? 5 : 9), q = this.put(g, m, X0 + 0.075, top - L / 2, z); q.rotation.y = T4; q.receiveShadow = false; q.castShadow = false; return { g, s, z, base: g.attributes.position.array.slice(), L }; });
    this.sway(0, true); const rail = this.put(bar([X0 + 0.075, top + 0.01, SIDE.z0 - 0.26], [X0 + 0.075, top + 0.01, SIDE.z1 + 0.26], 0.008, 8), this.std(0xc2a265, { metalness: 0.7, roughness: 0.35 })); rail.castShadow = false;
  }
  sway(t, whole) {
    for (const { g, s, base, L } of this.cloths) {
      const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = base[i * 3], v = 0.5 - base[i * 3 + 1] / L, w = v * v; P.setXYZ(i, u * (1 - 0.18 * (1 - v)) + s * w * 0.02 * Math.sin(t * 0.7), base[i * 3 + 1], Math.sin(u * 62) * 0.020 + w * (0.040 * Math.sin(t * 0.9 + u * 5 + s) + 0.030)); }
      P.needsUpdate = true; if (whole || (this.frame & 3) === 0) g.computeVertexNormals();
    }
  }

  // ---- Steam: the kettle, or whatever is hot today ----
  steamOn() {
    const at0 = { breakfast: [-2.40, 0.10, -1.89], baking: [-2.26, TOPY + 0.05, -1.60], washing: [-1.70, -0.17, 1.48], potting: [-1.70, -0.17, 1.02], birthday: [-2.40, 0.10, -1.89] }[this.day], n = this.low ? 4 : 7;
    this.steamAt = at0; this.puffs = Array.from({ length: n }, (_, i) => { const s = this.sprite(0xffffff, 0.05, 0); this.root.add(s); return { s, k: i / n }; });
    if (this.day === "potting") this.steamAt = null;
  }

  // ---- The cat ----
  // Asleep all through it, whatever the spider does. One skin over a handful
  // of round shapes (a distance field, met by rays from outside), so the back
  // runs into the haunch and the haunch into the tail.
  cat() {
    const bench = [this.X1 - 0.20, FLOOR + 0.518, 1.66, -1.05], spot = { breakfast: bench, baking: bench, birthday: bench, washing: [AIRER.x - 0.62, FLOOR + 0.150, AIRER.z + 0.62, -1.1], potting: [2.34, FLOOR + 0.004, this.Z0 - 0.62, -0.5] }[this.day];
    const E = (p, c, q) => { const x = (p[0] - c[0]) / q[0], y = (p[1] - c[1]) / q[1], z = (p[2] - c[2]) / q[2], k = Math.sqrt(x * x + y * y + z * z); return (k - 1) * Math.min(q[0], q[1], q[2]); };
    const cap = (p, a, b, ra, rb) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], h = clamp01((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (u[0] * u[0] + u[1] * u[1] + u[2] * u[2])); return Math.hypot(v[0] - u[0] * h, v[1] - u[1] * h, v[2] - u[2] * h) - mix(ra, rb, h); };
    const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
    const HD = [-0.118, 0.066, 0.086], tail = [[0.175, 0.040, -0.045], [0.198, 0.026, 0.045], [0.140, 0.024, 0.128], [0.040, 0.023, 0.158], [-0.030, 0.022, 0.160]];
    const headD = (p) => smin(smin(E(p, HD, [0.054, 0.046, 0.050]), E(p, [HD[0] - 0.006, 0.050, HD[2] + 0.040], [0.027, 0.019, 0.023]), 0.018), Math.min(E(p, [HD[0] - 0.034, 0.053, HD[2] + 0.018], [0.024, 0.022, 0.022]), E(p, [HD[0] + 0.026, 0.053, HD[2] + 0.024], [0.024, 0.022, 0.022])), 0.02);
    const tailD = (p) => { let d = 9; for (let i = 0; i < 4; i++) d = Math.min(d, cap(p, tail[i], tail[i + 1], [0.026, 0.022, 0.020, 0.0185][i], [0.022, 0.020, 0.0185, 0.015][i])); return d; };
    const pawD = (p) => Math.min(cap(p, [-0.085, 0.018, 0.085], [-0.080, 0.016, 0.148], 0.022, 0.0175), cap(p, [-0.170, 0.018, 0.060], [-0.156, 0.016, 0.140], 0.020, 0.0170));
    const F = (p) => { let d = smin(E(p, [0.045, 0.058, -0.020], [0.150, 0.088, 0.112]), E(p, [-0.070, 0.056, 0.004], [0.085, 0.070, 0.080]), 0.05); d = smin(d, E(p, [0.108, 0.052, 0.040], [0.078, 0.066, 0.070]), 0.022); d = smin(d, headD(p), 0.014); d = smin(d, pawD(p), 0.008); return smin(d, tailD(p), 0.006); };
    const W = this.low ? 64 : 132, H = this.low ? 34 : 72, O = [0.0, 0.030, 0.030], pos = [], col = [], I = [], base = new THREE.Color(0xa8703c), dark = new THREE.Color(0x6b4022), pale = new THREE.Color(0xe9d2b2), q = new THREE.Color();
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      const a = i / W * 6.2832, e = mix(1.5708, -0.42, j / H), dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e); let t = 0.36; const p = [0, 0, 0];
      for (let k = 0; k < 44; k++) { p[0] = O[0] + dx * t; p[1] = O[1] + dy * t; p[2] = O[2] + dz * t; const d = F(p); if (d < 0.0004 || t < 0.01) break; t -= d * 0.85; }
      p[1] = Math.max(0, p[1]); pos.push(...p);
      // tabby: bands over the back, rings on the tail, lines up the brow
      const th = tailD(p) < 0.004, hd = headD(p) < 0.004, n = Math.sin(p[0] * 210 + p[2] * 170) * Math.sin(p[1] * 240 - p[0] * 90);
      let s = th ? Math.sin((Math.atan2(p[2], p[0]) * 0.20 + p[0] * 0.6) * 95) : hd ? (p[1] > HD[1] + 0.012 ? Math.sin((p[0] - HD[0]) * 250 + 1.57) : -1) : Math.sin((p[0] + Math.sin(p[2] * 24) * 0.008) * 175 + n * 0.4) * clamp01((p[1] - 0.045) * 26);
      q.copy(base).lerp(dark, clamp01(s * 1.5 - 0.15) * 0.62); let w = 0;
      if (hd) w = clamp01((0.062 - p[1]) * 60) * clamp01((p[2] - HD[2] - 0.022) * 50); if (pawD(p) < 0.003 && p[2] > 0.105) w = 1; if (th && p[0] < 0.012) w = 0.9; if (!th && !hd && p[1] < 0.03) w = Math.max(w, 0.45);
      q.lerp(pale, w); const g = 1 + n * 0.10; col.push(q.r * g, q.g * g, q.b * g);
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + W + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(I);
    // normals from the shape itself: smooth over the seam too
    { const N = [], h = 0.0025; for (let k = 0; k < pos.length; k += 3) { const p = [pos[k], pos[k + 1], pos[k + 2]], v = [0, 1, 2].map((a) => { const u = p.slice(), w = p.slice(); u[a] += h; w[a] -= h; return F(u) - F(w); }), l = Math.hypot(...v) || 1; N.push(v[0] / l, v[1] / l, v[2] / l); } g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); }
    const fur = this.std(0xffffff, { vertexColors: true, roughness: 0.97, envMapIntensity: 0.12, side: THREE.DoubleSide }), solid = this.std(0x99652f, { roughness: 0.97, envMapIntensity: 0.12 }), pink = this.std(0xb87468, { roughness: 0.75 }), ink = this.std(0x2e1c12, { roughness: 0.8 });
    const C = this.catG = new THREE.Group(); C.position.set(spot[0], spot[1], spot[2]); C.rotation.y = spot[3]; this.root.add(C); const B = this.catBody = new THREE.Group(); C.add(B); this.put(g, fur, 0, 0, 0, B);
    // ears, shut eyes, nose
    const Hd = new THREE.Group(); Hd.position.set(...HD); B.add(Hd);
    for (const s of [-1, 1]) {
      const e = new THREE.ConeGeometry(0.0205, 0.040, this.low ? 8 : 14); e.scale(1, 1, 0.42); const m = this.put(e, solid, s * 0.031, 0.050, -0.004, Hd); m.rotation.set(-0.10, s * 0.25, -s * 0.30); if (s > 0) this.ear = m;
      const i2 = new THREE.ConeGeometry(0.0125, 0.027, 10); i2.scale(1, 1, 0.3); this.put(i2, pink, 0, -0.005, 0.0062, m);
      this.put(rod([[-0.011, 0.0018, 0], [0, -0.0032, 0.003], [0.011, 0.0018, 0]], 0.0014, 10, 5), ink, s * 0.0215, 0.006, 0.0462, Hd).rotation.y = s * 0.40;
    }
    { const n = ball(0.0056, 10); n.scale(1.3, 0.8, 0.8); this.put(n, pink, -0.005, -0.008, 0.0615, Hd); }
    { const m = new THREE.MeshBasicMaterial({ map: makeSoft(), color: 0x1c1712, transparent: true, opacity: 0.5, depthWrite: false }); this.mats.push(m); const s = this.put(new THREE.PlaneGeometry(0.52, 0.44), m, 0.02, 0.003, 0.02, C); s.rotation.x = -T4; s.castShadow = s.receiveShadow = false; s.renderOrder = 1; }
    if (this.day === "washing") { // the basket it isn't supposed to be in
      const w = this.std(0xc39a62, { roughness: 0.85, side: THREE.DoubleSide }), bx = AIRER.x - 0.62, bz = AIRER.z + 0.62; for (let i = 0; i < 6; i++) { const t = new THREE.TorusGeometry(0.225 + i * 0.008, 0.017, 6, this.low ? 22 : 36); t.rotateX(T4); t.scale(1.15, 1, 0.92); this.put(t, i % 2 ? w : this.std(0xb48850, { roughness: 0.9 }), bx, FLOOR + 0.020 + i * 0.032, bz); }
      const l = this.std(0xdfe6ea, { roughness: 1 }); for (const [a, b, s, k] of [[0, 0, 0.20, 0xe4e9ec], [0.10, 0.05, 0.12, 0xe9c3b4], [-0.10, -0.06, 0.13, 0xbfd0d6]]) { const q = ball(s, 18); q.scale(1.1, 0.42, 0.95); this.put(q, k === 0xe4e9ec ? l : this.std(k, { roughness: 1 }), bx + a, FLOOR + 0.115, bz + b); }
      this.solidBox = { x0: bx - 0.28, x1: bx + 0.28, z0: bz - 0.24, z1: bz + 0.24 };
    }
  }

  // ---- Things the day's job moves about ----
  props() {
    const { TABLE, X0 } = this, Y = TABLE.y + 0.002, tx = TABLE.x, tz = TABLE.z, th = this.things, G = (x, y, z, ry = 0, on = true) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.visible = on; this.root.add(g); return g; };
    if (this.day === "breakfast") {
      const crust = this.std(0xb9793e, { roughness: 0.95 }), crumb = this.std(0xe7c48c, { roughness: 1 }), slice = (g, x, y, z) => { this.put(box(0.010, 0.088, 0.090, 0.004), crust, x, y, z, g); this.put(box(0.0112, 0.072, 0.074, 0.003), crumb, x, y, z, g); };
      th.toast = G(-2.43, TOPY + 0.115, -1.10, T4, false); slice(th.toast, -0.032, 0, 0); slice(th.toast, 0.032, 0, 0);
      th.milk = G(tx + 0.02, Y, tz + 0.62, 0.4, false); this.milk(th.milk);
      th.rack = G(tx + 0.05, Y, tz + 0.24, 0.3, false); this.put(box(0.17, 0.012, 0.13, 0.004), this.std(0xf4f2ea, { roughness: 0.3 }), 0, 0.006, 0, th.rack); for (let i = 0; i < 2; i++) { const g = new THREE.Group(); g.position.set(-0.025 + i * 0.045, 0.058, 0); g.rotation.z = 0.10; th.rack.add(g); slice(g, 0, 0, 0); }
    }
    if (this.day === "baking") {
      th.tray = G(tx + 0.13, Y + 0.022, tz + 0.23, 0, true); this.biscuits(th.tray, 0xf0dcae); th.oven = this.sprite(0xffb25e, 0.75, 0); th.oven.position.set(X0 + 0.66, -0.60, -1.75); this.root.add(th.oven);
    }
    if (this.day === "washing") {
      const h = this.home || { x: 0, z: -0.6 };
      const drop = (x, z, c, s) => { const g = G(x, FLOOR + 0.004, z, s * 2.1), q = new THREE.PlaneGeometry(0.36, 0.28, 26, 20), P = q.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = P.getY(i), e = 1 - Math.min(1, Math.hypot(u / 0.19, v / 0.15)); P.setZ(i, e * (0.030 + 0.030 * Math.sin(u * 38 + v * 14 + s) * Math.cos(v * 30 - u * 9 + s * 2)) + 0.002); P.setX(i, u * (0.82 + 0.12 * Math.sin(v * 22 + s))); } q.rotateX(-T4); q.computeVertexNormals(); this.put(q, this.std(c, { roughness: 1, side: THREE.DoubleSide }), 0, 0, 0, g); return g; };
      th.c1 = drop(h.x - 0.62, h.z + 0.62, 0x3f7268, 1); th.c2 = drop(h.x + 0.12, h.z + 0.74, 0xa8512f, 2);
      const hang = (z, w, l, c) => { const q = new THREE.PlaneGeometry(w, l, 8, 8), P = q.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = 0.5 - P.getY(i) / l; P.setXYZ(i, u, -v * l, 0.012 + Math.sin(u * 30) * 0.006 * v + v * 0.02); } q.computeVertexNormals(); const g = G(AIRER.x - mix(0.27, -0.05, 0.86), FLOOR + 1.12 * 0.86, AIRER.z + z, -T4, false); this.put(q, this.std(c, { roughness: 1, side: THREE.DoubleSide }), 0, 0, 0, g); return g; };
      th.h1 = hang(-0.20, 0.30, 0.40, 0x3f7268); th.h2 = hang(0.18, 0.28, 0.44, 0xa8512f);
    }
    if (this.day === "potting") {
      th.can = G(0.16, TOPY + 0.02, -3.14, 2.5); this.can(th.can);
      const soil = this.std(0x4a3526, { roughness: 1 }), tub = this.std(0x3f4643, { roughness: 0.6 });
      th.seed = G(tx + 0.16, Y + 0.004, tz + 0.06, 0.1); this.seedlings(th.seed, tub, soil);
      th.seedOut = G(mix(this.DOOR.x0, this.DOOR.x1, 0.5) - 0.24, FLOOR + 0.004, this.Z0 + 0.24, 0.2, false); this.seedlings(th.seedOut, tub, soil);
    }
    if (this.day === "birthday") {
      th.cake = G(tx + 0.04, Y, tz + 0.06); this.cake(th.cake);
      // The flags' loose end: from the shelves' corner, hanging down, until you pin it.
      const col = [0x5f8fa8, 0xe0b64a, 0xc9564a, 0x8db06f]; th.flags = col.map((c, i) => { const m = this.put(flag(), this.std(c, { side: THREE.DoubleSide, roughness: 1 })); return m; });
      th.line = this.put(new THREE.BufferGeometry(), this.std(0xf3ecdc, { roughness: 1 })); th.pinK = 0; this.flags(0);
      const rub = [0xd8594b, 0x5b95b5, 0xe7b944]; th.balloons = rub.map((c, i) => { const g = G(-1.22 + (i - 1) * 0.10, FLOOR + 0.82, 0.76 + (i % 2) * 0.10), b = ball(0.125, 22); b.scale(1, 1.18, 1); const y = 0.72 + i * 0.13; this.put(b, this.std(c, { roughness: 0.22, envMapIntensity: 0.9 }), (i - 1) * 0.13, y, 0.05 * i, g); this.put(rod([[0, 0, 0], [(i - 1) * 0.05, y * 0.5, 0.02], [(i - 1) * 0.13, y - 0.15, 0.05 * i]], 0.0014, 10, 4), this.std(0xe8e2d4), 0, 0, 0, g); return g; });
    }
  }
  milk(g) { this.put(lathe([[0, 0], [0.040, 0], [0.043, 0.006], [0.043, 0.115], [0.024, 0.165], [0.024, 0.195], [0, 0.196]], 18), this.std(0xf8f6ee, { roughness: 0.25 }), 0, 0, 0, g); this.put(cyl(0.026, 0.014, 14, 0.003), this.std(0x5f8fa8, { roughness: 0.4 }), 0, 0.195, 0, g); }
  biscuits(g, c) { this.put(box(0.26, 0.007, 0.34, 0.003), this.std(0x8d9295, { metalness: 0.7, roughness: 0.42 }), 0, 0.004, 0, g); const m = this.std(c, { roughness: 0.95 }), q = cyl(0.029, 0.009, 14, 0.003); for (let i = 0; i < 12; i++) this.put(q, m, -0.078 + (i % 3) * 0.078, 0.008, -0.12 + Math.floor(i / 3) * 0.08, g); g.userData.dough = m; }
  can(g) { const m = this.std(0x6f9a8c, { metalness: 0.3, roughness: 0.42, side: THREE.DoubleSide }); this.put(lathe([[0, 0], [0.070, 0], [0.074, 0.006], [0.066, 0.135], [0.060, 0.137], [0.050, 0.135]], 22), m, 0, 0, 0, g); this.put(rod([[0.060, 0.030, 0], [0.125, 0.085, 0], [0.175, 0.150, 0]], 0.010, 14, 8), m, 0, 0, 0, g); this.put(rod([[-0.062, 0.030, 0], [-0.118, 0.080, 0], [-0.085, 0.150, 0], [0, 0.185, 0], [0.050, 0.135, 0]], 0.0065, 18, 7), m, 0, 0, 0, g); const rose = this.put(cyl(0.021, 0.010, 12), m, 0.176, 0.150, 0, g); rose.rotation.z = -0.8; }
  seedlings(g, tub, soil) {
    this.put(box(0.24, 0.045, 0.36, 0.006), tub, 0, 0.022, 0, g); this.put(box(0.222, 0.010, 0.342, 0.002), soil, 0, 0.044, 0, g);
    const m = this.std(0x7fb255, { side: THREE.DoubleSide, roughness: 0.8 }), r = rng(5), leaf = new THREE.CircleGeometry(0.013, 8); leaf.scale(0.6, 1, 1); leaf.translate(0, 0.013, 0); leaf.rotateX(-1.0); g.userData.leaf = m; g.userData.up = new THREE.Group(); g.userData.up.position.y = 0.047; g.add(g.userData.up);
    const stem = cyl(0.0016, 0.045, 5); for (let i = 0; i < 12; i++) { const x = -0.075 + (i % 3) * 0.075, z = -0.13 + Math.floor(i / 3) * 0.087, k = 0.8 + r() * 0.5, q = new THREE.Group(); q.position.set(x, 0, z); q.scale.setScalar(k); q.rotation.y = r() * 6; g.userData.up.add(q); this.put(stem, m, 0, 0, 0, q); for (const a of [0, 3.14, 1.4, 4.6]) { const l = this.put(leaf, m, 0, a > 1 && a < 3 || a > 4 ? 0.033 : 0.045, 0, q); l.rotation.y = a; } }
    m.color.setHex(0xa9b15e); g.userData.up.scale.y = 0.72;
  }
  cake(g) {
    this.put(lathe([[0, 0.09], [0.14, 0.09], [0.146, 0.096], [0.146, 0.100], [0.03, 0.080], [0.022, 0.040], [0.060, 0.006], [0.062, 0], [0, 0]], 28), this.std(0xf4f2ea, { roughness: 0.25 }), 0, 0, 0, g);
    this.put(cyl(0.112, 0.085, 30, 0.010), this.std(0xf6dfd6, { roughness: 0.7 }), 0, 0.100, 0, g); const cream = this.std(0xfffaf0, { roughness: 0.75 }), berry = this.std(0xc23a38, { roughness: 0.35 }), dollop = ball(0.016, 10); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; this.put(dollop, cream, Math.cos(a) * 0.094, 0.190, Math.sin(a) * 0.094, g); if (i % 2) this.put(ball(0.010, 8), berry, Math.cos(a) * 0.094, 0.206, Math.sin(a) * 0.094, g); }
    this.flames = []; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 + 0.3, x = Math.cos(a) * 0.050, z = Math.sin(a) * 0.050; this.put(cyl(0.0045, 0.062, 8), this.std([0x5f8fa8, 0xe0b64a, 0x8db06f][i % 3]), x, 0.186, z, g); const f = this.sprite(0xffc060, 0.032, 0); f.position.set(x, 0.262, z); f.scale.set(0.022, 0.044, 1); g.add(f); this.flames.push(f); }
  }
  // k: 0 hanging loose, 1 pinned beside the spider.
  flags(k) {
    const e = k * k * (3 - 2 * k), x0 = this.PIER.x - this.PIER.w / 2 - 0.016, zf = this.PIER.z + 0.016, a = [0.44, 1.36, -3.28];
    // pinned: along the side of the pier, round its corner, across the front
    const pin = (u) => { const f = u < 0.5, v = f ? u * 2 : u * 2 - 1, s = Math.sin(v * Math.PI) * 0.035; return f ? [mix(a[0], x0, Math.min(1, v * 4)), mix(1.36, 1.10, v) - s, mix(-3.28, zf, v)] : [mix(x0, FLAG_HOOK[0], v), mix(1.10, FLAG_HOOK[1], v) - s, zf]; };
    const Q = (u) => { const p = pin(u), h = [mix(a[0], 0.462, u), 1.36 - u * 1.05, a[2] + u * 0.12]; return p.map((v, i) => mix(h[i], v, e)); };
    const l = this.things.line; l.geometry.dispose(); l.geometry = rod([0, 0.12, 0.25, 0.4, 0.5, 0.6, 0.75, 0.88, 1].map(Q), 0.0026, 26, 5);
    this.things.flags.forEach((m, i) => { const p = Q([0.16, 0.38, 0.62, 0.88][i]); m.position.set(...p); m.rotation.set(0, mix(-0.9, i < 2 ? -T4 : 0, e), mix(0.25, i < 2 ? 0.3 : -0.4, e) * 0.5); });
  }

  // ---- A trace of it, to find ----
  trace() {
    const g = this.traceG = new THREE.Group(), silk = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }); this.mats.push(silk); this.root.add(g);
    const lines = (pts) => { const m = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), silk); g.add(m); return m; };
    const web = (R, turns, spokes, half) => { const p = [], r = rng(12), end = half ? T4 : 6.2832, A = (i) => i / spokes * end + (r() - 0.5) * 0.05, an = Array.from({ length: spokes + 1 }, (_, i) => A(i)); an.forEach((a) => p.push([0, 0, 0], [Math.cos(a) * R, Math.sin(a) * R, 0])); for (let j = 1; j <= turns; j++) for (let i = 0; i < spokes; i++) { const q = R * j / turns * 0.96; p.push([Math.cos(an[i]) * q, Math.sin(an[i]) * q, 0], [Math.cos(an[i + 1]) * q * (half ? 0.985 : 1), Math.sin(an[i + 1]) * q, 0]); } return p; };
    const { SINK, SIDE, DOOR, Z0, X0, PIER } = this;
    if (this.rung === 0) { lines(web(0.21, 7, 6, true)); g.position.set(SINK.x0 + 0.07, SINK.y0 + 0.07, Z0 - 0.15); this.find = { id: "web", x: SINK.x0 + 0.20, y: SINK.y0 + 0.2, z: Z0 - 0.1, near: 1.45 }; }
    else if (this.rung === 1) { const p = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = 0.5 + i * 0.68, q = [s * Math.sin(a) * 0.022, 0.016, Math.cos(a) * 0.022], e = [s * Math.sin(a) * 0.044, 0.001, Math.cos(a) * 0.046]; p.push([0, 0.007, 0], q, q, e); } silk.color.set(0x9a7a52); silk.opacity = 0.95; lines(p); const b = ball(0.0095, 8); b.scale(0.8, 0.5, 1.3); this.put(b, this.std(0xc4a272, { transparent: true, opacity: 0.8 }), 0, 0.007, 0, g); g.position.set(1.80, FLOOR + 0.001, -0.22); g.scale.setScalar(1.5); this.find = { id: "skin", x: 1.80, y: FLOOR, z: -0.22, near: 1.15 }; }
    else if (this.rung === 2) { lines(web(0.16, 5, 5, true)); const b = ball(0.0075, 8); b.scale(0.8, 1.5, 0.8); this.put(b, this.std(0xe9e4d8), 0.075, 0.07, 0.002, g); g.position.set(X0 - 0.12, SIDE.y0 + 0.07, SIDE.z1 - 0.07); g.rotation.y = T4; this.find = { id: "fly", x: X0 + 0.1, y: SIDE.y0 + 0.14, z: SIDE.z1 - 0.12, near: 1.5 }; }
    else if (this.rung === 3) { lines(web(0.20, 9, 14, false)); const b = ball(0.0105, 10); b.scale(1, 1.2, 0.7); this.put(b, this.std(0x9b6b3a), 0, 0, 0.004, g); g.position.set(DOOR.x0 + 0.20, 0.66, Z0 - 0.30); this.find = { id: "orb", x: DOOR.x0 + 0.24, y: 0.62, z: Z0, near: 1.35 }; }
    else { lines([[0, 0, 0], [0.012, -0.45, 0.002]]); silk.opacity = 0.7; g.position.set(PIER.x + 0.20, 1.28, PIER.z + 0.004); this.find = { id: "line", x: PIER.x + 0.2, y: 0.95, z: PIER.z, near: 1.2 }; }
  }

  // ---- The job ----
  // at: where the hand goes. near: how close you must stand. take/drop: what
  // you're carrying from here on. run: what happens.
  steps() {
    const th = this.things, tx = this.TABLE.x, tz = this.TABLE.z, tab = [tx + 0.26, this.TABLE.y + 0.06, tz + 0.30], show = (k, v = true) => { th[k].visible = v; };
    const T = window.t, S = (id, en, at0, o) => ({ id, label: T("sk." + id, en), at: at0, near: 1.25, ...o });
    if (this.day === "breakfast") return [
      S("toast", "Put the toast on", [-2.36, 0.09, -1.10], { near: 1.2, snd: "switch", run: () => { this.toastT = 0; } }),
      S("milk", "Get the milk out", [1.90, -0.05, -0.40], { near: 1.15, snd: "cap_off", take: "milk", run: () => {} }),
      S("lay", "Put the milk on the table", tab, { drop: true, snd: "ceramic", run: () => show("milk") }),
      S("toast2", "Take the toast to the table", [-2.36, 0.09, -1.10], { near: 1.2, snd: "wrapper", take: "toast", run: () => show("toast", false) }),
      S("toast3", "Sit the toast down", tab, { drop: true, snd: "ceramic", run: () => show("rack") }),
    ];
    if (this.day === "baking") return [
      S("tray", "Pick up the tray", tab, { snd: "ceramic", take: "tray", run: () => show("tray", false) }),
      S("oven", "Slide it into the oven", [-2.0, -0.33, -1.75], { near: 1.2, drop: true, snd: "cabin_creak", run: () => { this.ovenT = 0; } }),
      S("rack", "Try a cool one", [-2.22, TOPY + 0.05, -1.60], { near: 1.2, snd: "wrapper", take: "biscuit", run: () => { this.eatT = 0; } }),
    ];
    if (this.day === "washing") { const h = this.home || { x: 0, z: -0.6 }, line = [AIRER.x - 0.22, FLOOR + 0.92, AIRER.z - 0.1]; return [
      S("cloth", "Pick up the tea towel", [h.x - 0.62, FLOOR + 0.03, h.z + 0.62], { near: 1.0, snd: "curtain", take: "c1", run: () => show("c1", false) }),
      S("hang", "Hang it up to dry", line, { drop: true, snd: "curtain", run: () => show("h1") }),
      S("cloth2", "Pick up the other one", [h.x + 0.12, FLOOR + 0.03, h.z + 0.74], { near: 0.95, snd: "curtain", take: "c2", run: () => show("c2", false) }),
      S("hang2", "Hang that one too", line, { drop: true, snd: "curtain", run: () => show("h2") }),
    ]; }
    if (this.day === "potting") return [
      S("can", "Pick up the watering can", [0.16, TOPY + 0.12, -3.14], { near: 1.25, snd: "metal", take: "can", run: () => show("can", false) }),
      S("water", "Water the seedlings", [tx + 0.24, this.TABLE.y + 0.10, tz + 0.06], { drop: true, snd: "hand_water", run: () => { this.growT = 0; } }),
      S("seed", "Pick the tray up", [tx + 0.24, this.TABLE.y + 0.05, tz + 0.06], { snd: "ceramic", take: "seed", run: () => show("seed", false) }),
      S("sun", "Put it down in the sun", [this.atDoor.x - 0.24, FLOOR + 0.06, this.Z0 + 0.26], { near: 1.05, drop: true, snd: "ceramic", run: () => { show("seedOut"); th.seedOut.userData.leaf.color.setHex(0x7fb255); th.seedOut.userData.up.scale.y = 1; } }),
    ];
    return [
      S("candles", "Light the candles", [tx + 0.14, this.TABLE.y + 0.26, tz + 0.06], { snd: "match", run: () => { this.lit = 0.001; } }),
      S("flag", "Pin the last flag up", [FLAG_HOOK[0], FLAG_HOOK[1], this.PIER.z + 0.03], { near: 0.98, snd: "wrapper", run: () => { this.pinT = 0; } }),
    ];
  }
  get stepNow() { return this.done ? null : this.job[this.step] || null; }
  sfx(name, p, k = 1) { const A = window.PhobiaAudio; if (!A || !A.object) return; try { A.object(name === "metal" ? "ceramic" : name, p ? { x: p[0], y: p[1], z: p[2] } : null, k); } catch {} }

  // What the button offers where you stand: the job's next step, or the trace.
  offer(P, yaw, busy) {
    this.cur = null; if (busy || this.wait > 0) return null;
    const seen = (x, z, near) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); if (d > near) return 0; const off = Math.abs(Math.atan2(Math.sin(yaw - Math.atan2(-dx, -dz)), Math.cos(yaw - Math.atan2(-dx, -dz)))); return off < 1.05 ? 2 - d / near - off * 0.4 : 0; };
    const s = this.stepNow, f = this.found ? null : this.find, a = s && !(s.id === "toast2" && !(this.toastT > 5)) ? seen(s.at[0], s.at[2], s.near) : 0, b = f ? seen(f.x, f.z, f.near) : 0;
    if (a || b) this.cur = a >= b ? s : f;
    return this.cur ? this.cur.label || window.t("sk.find", "What's this?") : null;
  }
  // → { note } a page for the notebook, { job } the job's finished, { step }.
  press() {
    const c = this.cur; if (!c) return null; this.cur = null; this.wait = 0.9;
    if (c === this.find) { this.found = true; this.reach = null; return { note: c.id }; }
    this.reach = { p: new THREE.Vector3(...c.at), t: 0.75 }; this.sfx(c.snd, c.at);
    this.pend = { t: 0.42, fn: () => { c.run(); if (c.take) this.take(c.take); if (c.drop) this.take(null); } };
    this.step++; if (this.step >= this.job.length) { this.done = true; return { job: true }; }
    return { step: this.step };
  }
  // In your right hand, low in the view: never over the spider.
  take(id) {
    if (this.hand) { this.hand.removeFromParent(); this.hand = null; }
    if (!id) return; const g = new THREE.Group(); this.hand = g;
    const src = { milk: () => this.milk(g), toast: () => { const a = this.things.rack.clone(); a.visible = true; a.position.set(0, 0, 0); g.add(a); }, tray: () => this.biscuits(g, 0xf0dcae), biscuit: () => this.put(cyl(0.030, 0.010, 16, 0.003), this.std(0xd39a52, { roughness: 0.95 }), 0, 0.05, 0, g), can: () => this.can(g), seed: () => { const a = this.things.seedOut.clone(); a.visible = true; a.position.set(0, 0, 0); a.scale.setScalar(0.8); g.add(a); this.things.seed.userData.leaf.color.setHex(0x7fb255); } };
    if (src[id]) src[id](); else { const a = this.things[id].clone(); a.visible = true; a.position.set(0, 0.03, 0); a.scale.setScalar(0.8); g.add(a); }
    g.traverse((o) => { o.castShadow = false; o.userData.noCollide = o.userData.noPick = true; });
    g.position.set(0.25, -0.40, -0.50); g.rotation.set(0.05, id === "tray" || id === "seed" ? 1.2 : -0.4, 0); this.camera && this.camera.add(g);
  }

  tick(t, d, P, calm, fp = true) {
    this.frame = (this.frame | 0) + 1; this.t += d; this.wait = Math.max(0, (this.wait || 0) - d); const th = this.things, Y = this.t;
    if (this.pend && (this.pend.t -= d) <= 0) { const f = this.pend.fn; this.pend = null; f(); }
    if (this.reach && (this.reach.t -= d) <= 0) this.reach = null;
    if (this.doorK !== this.doorWant) { this.doorK = clamp01(this.doorK + Math.sign(this.doorWant - this.doorK) * d * 0.9); this.setDoor(this.doorK); }
    if (!calm && (!this.low || (this.frame & 1))) this.sway(Y);
    for (const q of this.flies) { const a = Y * 0.35 + q.p; q.f.position.set(1.2 + Math.sin(a) * 1.5 + Math.sin(a * 2.7) * 0.3, 0.05 + Math.sin(a * 3.1) * 0.24 + Math.sin(a * 1.3) * 0.2, this.Z0 - 1.5 + Math.cos(a * 1.4) * 0.6); q.f.rotation.y = -a * 1.6; const w = calm ? 0.4 : 0.55 + 0.75 * Math.sin(Y * 17 + q.p); q.w[0].rotation.z = -w; q.w[1].rotation.z = w; }
    // breathing, and an ear that hears you
    { const b = Math.sin(Y * 1.45), near = P ? Math.hypot(P.x - this.catG.position.x, P.z - this.catG.position.z) : 9; this.catBody.scale.set(1 + b * 0.006, 1 + b * 0.022, 1 + b * 0.006); this.ear.rotation.x = calm ? 0 : Math.max(0, Math.sin(Y * 0.73 + 1)) ** 30 * 0.5 * (near < 2 ? 1 : 0.4) * Math.sin(Y * 22); }
    for (const p of this.puffs) { const A = this.steamAt || (this.ovenT > 2 ? this.steamAt : null); if (!A) { p.s.visible = false; continue; } p.k += d * 0.24; if (p.k > 1) p.k -= 1; const k = p.k; p.s.position.set(A[0] + Math.sin(k * 5 + Y * 0.6) * 0.022 * k * 2, A[1] + k * 0.28, A[2] + Math.cos(k * 4 + Y * 0.5) * 0.018 * k * 2); p.s.scale.setScalar(0.035 + k * 0.12); p.s.material.opacity = Math.sin(k * Math.PI) * 0.16; }
    if (this.toastT != null) { const was = this.toastT; this.toastT += d; if (was < 5 && this.toastT >= 5) { th.toast.visible = true; this.sfx("switch", [-2.4, 0.1, -1.1]); this.popT = 0; } if (this.popT != null && this.popT < 0.5) { this.popT += d; const k = clamp01(this.popT / 0.35); th.toast.position.y = TOPY + 0.115 + Math.sin(k * Math.PI) * 0.05; } }
    if (this.ovenT != null) { this.ovenT += d; th.oven.material.opacity = clamp01(this.ovenT) * 0.30; }
    if (this.eatT != null && this.hand) { this.eatT += d; if (this.eatT > 2.6) { this.take(null); this.eatT = null; } }
    if (this.growT != null && this.growT < 4) { this.growT += d; const k = clamp01(this.growT / 3.5), u = th.seed.userData; u.leaf.color.setHex(0xa9b15e).lerp(_leaf, k); u.up.scale.y = mix(0.72, 1, k * k * (3 - 2 * k)); }
    if (this.lit) { this.lit = Math.min(1, this.lit + d); this.flames.forEach((f, i) => { const k = clamp01(this.lit * 6 - i), w = calm ? 1 : 1 + 0.10 * Math.sin(Y * 11 + i * 2) + 0.06 * Math.sin(Y * 23 + i); f.material.opacity = k; f.scale.set(0.020 * k, 0.042 * k * w, 1); }); }
    if (this.pinT != null && this.pinT < 0.8) { this.pinT += d; this.flags(clamp01(this.pinT / 0.8)); }
    if (th.balloons && !calm) th.balloons.forEach((b, i) => { b.rotation.z = Math.sin(Y * 0.6 + i * 1.7) * 0.05; b.rotation.x = Math.cos(Y * 0.5 + i) * 0.04; });
    if (this.hand) { this.hand.visible = fp && !this.hide; this.hand.position.y = -0.40 + (calm ? 0 : Math.sin(Y * 1.6) * 0.003); }
    // The next thing to touch glows a little, from across the room.
    const s = this.stepNow, far = s && P ? Math.hypot(P.x - s.at[0], P.z - s.at[2]) : 0; this.mark.visible = !!s && !this.hide && !this.wait && !(s.id === "toast2" && !(this.toastT > 5));
    if (this.mark.visible) { this.mark.position.set(...s.at); this.mark.position.y += 0.10; const k = 0.055 + Math.min(0.09, far * 0.018); this.mark.scale.setScalar(k * (calm ? 1 : 1 + 0.14 * Math.sin(Y * 2.6))); this.mark.material.opacity = 0.85 * clamp01((far - 0.5) / 0.5); }
  }
  dispose() { if (this.hand) this.hand.removeFromParent(); }
}
const TOPY = -0.10, _leaf = new THREE.Color(0x7fb255);

export { DAYS, AIRER, dress, Life };
