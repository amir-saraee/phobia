// How a hand holds things. Given a shape in front of the palm, the fingers
// close on it joint by joint until they touch, and the thumb looks for the
// place where it meets them: a rail ends up INSIDE the hand, a palm laid on a
// wall lies on it, and nobody's fingers go through a jar.
//
// Everything here is arithmetic in hand units (.120 from wrist to fingertip,
// fingers along -y, palm toward -z, thumb on +x), worked out once for each
// shape and remembered; buildHand puts the answer on its joints.

import * as THREE from "three";

// (The skin is shaped over the same joints: scripts/people/hand.mjs has these
// two tables too.) `at` is where the knuckle's joint lies, `r` the finger's
// half-width; `rest` its share of the relaxed curl (a hanging hand cups toward
// the little finger); `splay` the fan of an open hand, away from the middle.
const FINGER_SPEC = [
  { name: "index",  at: [0.0176, -0.0572, 0.0008],  len: [0.0266, 0.0158, 0.0145], r: 0.0066, splay: 0.045,  rest: 0.86 },
  { name: "middle", at: [0.0060, -0.0588, 0.0020],  len: [0.0288, 0.0174, 0.0150], r: 0.0068, splay: 0.005,  rest: 1.00 },
  { name: "ring",   at: [-0.0056, -0.0560, 0.0012], len: [0.0268, 0.0164, 0.0148], r: 0.0064, splay: -0.035, rest: 1.12 },
  { name: "pinky",  at: [-0.0164, -0.0512, -0.0010], len: [0.0208, 0.0120, 0.0126], r: 0.0056, splay: -0.085, rest: 1.24 },
];
const THUMB_SPEC = { at: [0.0122, -0.0085, -0.0055], len: [0.0280, 0.0205, 0.0172], r: 0.0070 };
// Where the palm meets what it holds.
const PALM = { y: -0.0470, z: -0.0112 };
// A palm laid on something flat rests on its heel, the ball of the thumb and
// the fingers, with the hollow just clear, so the hand lies a few degrees off
// the surface; the rounder the thing, the less.
const LAID = 0.0014, laidTilt = (r) => Math.max(0, 0.155 - (r ? 0.0135 / r : 0));

// How the thumb can lie: which way its first bone points, which way it bends,
// and the bend of its two outer joints.
const THUMB_LIES = {
  rest: { dir: [0.42, -0.80, -0.42], pad: [-0.80, -0.05, -0.60], bend: [0.22, 0.20] },      // beside the first finger, a little in front
  flat: { dir: [0.66, -0.75, 0.00], pad: [-0.22, 0.00, -0.97], bend: [0.06, 0.05] },       // out of the way of a palm on a surface
  fist: { dir: [0.354, -0.637, -0.681], pad: [-0.909, -0.064, -0.41], bend: [0.80, 0.82] }, // folded over the fingers
  over: { dir: [0.45, -0.42, -0.79], pad: [-0.25, -0.85, 0.45], bend: [0.30, 0.30] },       // round a bar, to meet them
};
const _lie = {};
for (const name in THUMB_LIES) {
  const L = THUMB_LIES[name], y = new THREE.Vector3(...L.dir).normalize().negate(), z = new THREE.Vector3(...L.pad).negate();
  z.addScaledVector(y, -z.dot(y)).normalize();
  _lie[name] = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
}
// The same turn on the other hand.
const mirrorQ = (q, side) => (side < 0 ? q.set(q.x, -q.y, -q.z, q.w) : q);
const thumbLie = (name, side, out) => mirrorQ(out.copy(_lie[name]), side);

// ---- the bones, without a scene ----
const _p = new Float64Array(12);     // the four ends of a finger's (or the thumb's) three bones
function finger(f, splay, a, b, c, out = _p) {
  const sz = Math.sin(splay), cz = Math.cos(splay); let x = f.at[0], y = f.at[1], z = f.at[2], t = 0;
  out[0] = x; out[1] = y; out[2] = z;
  for (let j = 0; j < 3; j++) { t += j === 0 ? a : j === 1 ? b : c; const k = Math.cos(t) * f.len[j]; x += sz * k; y -= cz * k; z -= Math.sin(t) * f.len[j]; out[j * 3 + 3] = x; out[j * 3 + 4] = y; out[j * 3 + 5] = z; }
  return out;
}
const _v = new THREE.Vector3();
function thumb(q, m, i, out) {
  let x = THUMB_SPEC.at[0], y = THUMB_SPEC.at[1], z = THUMB_SPEC.at[2], t = 0;
  out[0] = x; out[1] = y; out[2] = z;
  for (let j = 0; j < 3; j++) { t += j === 1 ? m : j === 2 ? i : 0; _v.set(0, -Math.cos(t), -Math.sin(t)).applyQuaternion(q); const l = THUMB_SPEC.len[j]; x += _v.x * l; y += _v.y * l; z += _v.z * l; out[j * 3 + 3] = x; out[j * 3 + 4] = y; out[j * 3 + 5] = z; }
  return out;
}
// Distance from a point to the bone p[a]…p[a+1].
function toBone(x, y, z, p, a) {
  const o = a * 3, dx = p[o + 3] - p[o], dy = p[o + 4] - p[o + 1], dz = p[o + 5] - p[o + 2], t = Math.max(0, Math.min(1, ((x - p[o]) * dx + (y - p[o + 1]) * dy + (z - p[o + 2]) * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(x - p[o] - dx * t, y - p[o + 1] - dy * t, z - p[o + 2] - dz * t);
}

// ---- shapes ----
// How far a point is from the surface (inside is negative).
const SHAPES = {
  // A bar across the palm, `r` thick: a rail, a handle, and, with a large `r`,
  // the side of a jar.
  bar: ({ r, tilt = 0 }) => { const cy = PALM.y - Math.min(0.004, r * 0.12), cz = PALM.z - r, s = Math.sin(tilt), c = Math.cos(tilt); return (x, y, z) => Math.hypot((y - cy) * c - x * s, z - cz) - r; },
  // Something flat, or a back so broad it is nearly flat (`r` its radius).
  flat: ({ r }) => {
    const a = laidTilt(r), s = Math.sin(a), c = Math.cos(a), z0 = PALM.z - LAID;
    return (x, y, z) => { const u = y - PALM.y, w = z - z0, d = u * s + w * c; return r ? Math.hypot(u * c - w * s, d + r) - r : d; };
  },
  ball: ({ r }) => (x, y, z) => Math.hypot(x - 0.002, y - (PALM.y - 0.004), z - (PALM.z - r)) - r,
};

// The pad side of a finger, from its bone to its skin; a fingertip gives a little.
const THICK = [1.12, 1.02, 0.84], GIVE = 0.0007, AT = [[0.45, 0.75, 1], [0.35, 0.7, 1], [0.45, 0.72, 0.93]];
const LIMIT = [1.52, 1.82, 1.22], SPEED = [0.020, 0.024, 0.015];

function solve(kind, opts) {
  const dist = SHAPES[kind](opts), fan = kind === "flat" ? 2.2 : kind === "ball" ? 1.5 : 0.35, f = [], splay = [], bones = [];
  for (const F of FINGER_SPEC) {
    const sp = F.splay * fan;
    // Does any bone from the j-th outward go into the thing (or into the palm)?
    const hits = (a, b, c, from) => {
      const p = finger(F, sp, a, b, c);
      for (let j = from; j < 3; j++) for (const u of AT[j]) {
        const o = j * 3, x = p[o] + (p[o + 3] - p[o]) * u, y = p[o + 1] + (p[o + 4] - p[o + 1]) * u, z = p[o + 2] + (p[o + 5] - p[o + 2]) * u, t = THICK[j] * F.r - GIVE;
        if (dist(x, y, z) < t) return true;
        if (j > 0 && y > -0.0500 && z > PALM.z - t) return true;
      }
      return false;
    };
    const A = [-0.02, 0.06, 0.03];
    while (hits(...A, 0) && A[0] > -0.45) A[0] -= 0.02;         // (a hand opens wider for something big)
    for (let n = 0, moved = true; moved && n < 160; n++) {
      moved = false;
      for (let j = 0; j < 3; j++) {
        const was = A[j]; A[j] = Math.min(LIMIT[j], was + SPEED[j]);
        if (A[j] === was) continue;
        if (hits(...A, j)) A[j] = was; else moved = true;
      }
      if (kind === "flat" && n > 24) break;
    }
    f.push(A); splay.push(sp); bones.push(Float64Array.from(finger(F, sp, ...A)));
  }
  return { f, splay, ...thumbFor(dist, bones, kind, opts.r) };
}
// The thumb tries every way it can lie, and keeps the one that lies on the
// thing, or on the fingers, without going through either.
function thumbFor(dist, bones, kind, r) {
  const best = { cost: 1e9 }, q = new THREE.Quaternion(), p = new Float64Array(12), tT = THUMB_SPEC.r * 0.94, tM = THUMB_SPEC.r * 1.12;
  const look = (way, b, m, i) => {
    q.copy(_lie[way[0]]).slerp(_lie[way[1]], b); thumb(q, m, i, p);
    let cost = (m + i) * 0.0004, tip = 1e9, mid = 1e9;
    for (let j = 1; j < 3; j++) for (const u of j === 1 ? [0.3, 0.75] : [0.15, 0.5, 0.86]) {
      const o = j * 3, x = p[o] + (p[o + 3] - p[o]) * u, y = p[o + 1] + (p[o + 4] - p[o + 1]) * u, z = p[o + 2] + (p[o + 5] - p[o + 2]) * u, t = (j === 1 ? tM : tT);
      let d = dist(x, y, z) - t + GIVE;
      if (d < 0) { cost += -d * 25; if (cost > best.cost) return; }
      for (const B of bones) for (let k = 0; k < 3; k++) { const e = toBone(x, y, z, B, k) - t - 0.0062; if (e < 0) { cost += -e * 25; if (cost > best.cost) return; } d = Math.min(d, Math.max(0, e)); }
      if (j === 2 && u > 0.8) tip = Math.max(0, d); else if (j === 1 && u > 0.5) mid = Math.max(0, d);
    }
    cost += tip + mid * 0.35;
    if (kind === "bar" && r < 0.02) cost += Math.max(0, p[10] + 0.030) * 0.25;       // (it goes round the bar, not along it)
    if (cost < best.cost) Object.assign(best, { cost, way, b, m, i, q: q.clone() });
  };
  const ways = kind === "flat" ? [["rest", "flat"]] : [["rest", "over"], ["rest", "fist"], ["rest", "flat"], ["flat", "over"]];
  for (const way of ways) for (let b = 0; b <= 1.001; b += 0.125) for (let m = 0; m <= 1.0; m += 0.125) for (let i = 0; i <= 1.25; i += 0.156) look(way, b, m, i);
  for (let s = 0.06; s > 0.008; s *= 0.5) for (const [x, y, z] of [[s, 0, 0], [-s, 0, 0], [0, s, 0], [0, -s, 0], [0, 0, s], [0, 0, -s]]) look(best.way, Math.max(0, Math.min(1.1, best.b + x)), Math.max(-0.1, Math.min(1.05, best.m + y)), Math.max(-0.1, Math.min(1.3, best.i + z)));
  return { q: best.q, bend: [best.m, best.i], miss: best.cost };
}
// The pose for a shape: { f: four fingers' three angles, splay, q, bend }.
const _known = new Map();
function gripFor(kind, opts = {}) {
  const r = opts.r ? Math.round(opts.r * 2500) / 2500 : 0, key = kind + "|" + r + "|" + (opts.tilt || 0);
  let g = _known.get(key);
  if (!g) { g = solve(kind, { ...opts, r }); _known.set(key, g); }
  return g;
}

// Finger and thumb meeting on something thin, pad to pad, 3 mm apart (solved
// from the same bones), with the other three folded behind; and one finger
// pointing. `at` is the spot between the pads.
const POSES = {
  pinch: { f: [[0.869, 1.023, 0.487], [0.98, 1.12, 0.52], [1.08, 1.18, 0.56], [1.12, 1.16, 0.58]], splay: [0.013, 0.004, -0.012, -0.03], q: new THREE.Quaternion(0.178, 0.4024, 0.1956, 0.8764).normalize(), bend: [0.02, 0.03], at: [0.0188, -0.0592, -0.0378] },
  point: { f: [[0.34, 0.42, 0.22], [1.05, 1.35, 0.62], [1.18, 1.42, 0.66], [1.24, 1.42, 0.68]], splay: [0.02, 0.004, -0.012, -0.03], q: _lie.rest.clone().slerp(_lie.fist, 0.38), bend: [0.62, 0.60] },
};

// Where the middle of a held thing lies (for "flat": where the surface meets
// the palm), in the hand's own units.
function holdAt(kind, r, side, out) {
  if (kind === "bar") return out.set(0, PALM.y - Math.min(0.004, r * 0.12), PALM.z - r);
  if (kind === "ball") return out.set(side * 0.002, PALM.y - 0.004, PALM.z - r);
  return out.set(0, PALM.y, PALM.z - LAID);
}

// How a hand should lie to take hold of what it was asked to (a reach, see
// Hands.setReachTarget), for the body's arms and the camera's pair alike.
//   axis    a bar, a jar: the way it runs. `at` is then its middle, and the
//           hand finds its own way onto it — over a rail, round the side of a
//           jar with the thumb up — in line with the forearm that brings it
//   normal  the way out of the surface, if the side matters
//   fingers which way they point
// Fills out.q (the hand's attitude in the world), out.at (the thing's middle,
// or the spot on the surface), out.kind and out.r.
const _a = new THREE.Vector3(), _f = new THREE.Vector3(), _n = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _m = new THREE.Matrix4();
const across = (v, n) => v.addScaledVector(n, -v.dot(n)).lengthSq() > 1e-6;
function aimHand(reach, world, side, shoulder, out) {
  const kind = reach.grip === "wrap" ? "bar" : reach.grip === "ball" ? "ball" : "flat", r = reach.radius || (kind === "flat" ? 0 : reach.offset || 0.02);
  // The forearm comes from an elbow that hangs under the shoulder.
  _f.copy(world).sub(shoulder); _f.y += 0.26;
  let middle = reach.offset > 0 && kind !== "flat";
  if (reach.axis) {
    _a.copy(reach.axis).normalize(); middle = !reach.normal || middle;
    if (!across(_f, _a)) _f.set(0, 0, -1);
    _f.normalize();
    if (reach.normal) { _n.copy(reach.normal); across(_n, _a); _n.normalize(); _x.crossVectors(_a, _n); if (_x.dot(_f) < 0) _x.negate(); _f.copy(_x); }
    else if (Math.abs(_a.y) > 0.7) _n.set(-_f.z * side, 0, _f.x * side).normalize();
    else { _n.crossVectors(_a, _f); if (_n.y < 0) _n.negate(); }
  } else {
    _n.copy(reach.normal || _up).normalize();
    if (reach.fingers) _f.copy(reach.fingers);
    if (!across(_f, _n)) { _f.set(Math.abs(_n.y) < 0.9 ? 0 : 1, Math.abs(_n.y) < 0.9 ? 1 : 0, 0); across(_f, _n); }
    _f.normalize();
  }
  _y.copy(_f).negate(); _x.crossVectors(_y, _n);
  out.q.setFromRotationMatrix(_m.makeBasis(_x, _y, _n));
  if (kind === "flat") out.q.multiply(_lay.setFromAxisAngle(_x.set(1, 0, 0), laidTilt(r / 1.5)));
  out.kind = kind; out.r = r; out.n.copy(_n);
  out.at.copy(world);
  if (kind === "flat") out.at.addScaledVector(_n, reach.offset || 0); else if (!middle) out.at.addScaledVector(_n, -r);
  return out;
}
const _up = new THREE.Vector3(0, 1, 0), _lay = new THREE.Quaternion();
const newAim = () => ({ q: new THREE.Quaternion(), at: new THREE.Vector3(), n: new THREE.Vector3(), kind: "flat", r: 0 });

// Reaching has a start as well as an end: a hand speeds up and slows down.
// `s` is { x, v }, eased toward `to`; w is how quick.
function ease(s, to, w, dt) {
  const e = Math.exp(-w * dt), d = s.x - to, t = (s.v + w * d) * dt;
  s.v = (s.v - w * t) * e; s.x = to + (d + t) * e;
  if (Math.abs(s.x - to) < 1e-4 && Math.abs(s.v) < 1e-3) { s.x = to; s.v = 0; }
  return s.x;
}

export { FINGER_SPEC, THUMB_SPEC, THUMB_LIES, PALM, thumbLie, mirrorQ, gripFor, finger, thumb, POSES, holdAt, aimHand, newAim, ease };
