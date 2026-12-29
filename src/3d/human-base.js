// Groundwork for the human figure (the avatar and the in-scene Body): easing
// helpers, the gait table, leg IK, skinned-geometry sweeps, body-type
// proportions.

import * as THREE from "three";

// =============================================================================
// ---------- Humanoid: skeleton, skinned body, sculpted face ----------
// =============================================================================
// One character builder, used by BOTH the in-scene third-person body and the
// character-creator / title-screen preview — so the person you design is
// literally the person you play.
//
// Why this exists: the avatar used to be a pile of separate primitives (a
// sphere skull with sphere eyes glued on, capsule arms pivoting inside sphere
// shoulders, box feet). Every joint showed a seam, every rotation opened a gap,
// and the face read as a mannequin. Here the body is ONE continuous
// SkinnedMesh over a real bone hierarchy — shoulders, elbows, hips and knees
// deform instead of separating — and the head is a genuinely sculpted surface
// (brow ridge, eye sockets, nose bridge, lips, jaw, chin) rather than parts
// stuck to a ball.
//
// Bone local frames are chosen to match the OLD group hierarchy exactly
// (limbs hang along local -Y, +Z is forward), so all the tuned gait / posture /
// reach maths keeps working against `arms[].root/elbow` and `legs[].hip/knee/foot`.

// ---- small maths helpers -----------------------------------------------
const _hsat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
// smoothstep that also works with a > b (descending edges)
function _sstep(a, b, x) {
  const t = _hsat((x - a) / (b - a || 1e-6));
  return t * t * (3 - 2 * t);
}
// Anisotropic gaussian falloff — the workhorse for face sculpting.
function _falloff(dx, dy, dz, rx, ry, rz) {
  const a = dx / rx, b = dy / ry, c = dz / rz;
  const d2 = a * a + b * b + c * c;
  return d2 > 9 ? 0 : Math.exp(-d2);
}

// Correlated micro-motion. A real body is never still and never exactly
// repeats: there is always a slow sway being corrected. Three incommensurate
// sines give a smooth signal that never returns to the same phase, which is
// what separates "alive" from "looping".
function _wob(t, seed) {
  return (Math.sin(t * 0.73 + seed) * 0.55
        + Math.sin(t * 1.19 + seed * 2.3) * 0.30
        + Math.sin(t * 2.11 + seed * 4.7) * 0.15);
}

// ---- gait shaping -------------------------------------------------------
// One stride of one leg. Phase s ∈ [0,1): s = 0 as the heel touches, the foot
// stands until `stance`, then swings through to the next contact.
//
// The tables were fitted, not drawn: a model of this leg was run through the
// stride and the numbers moved until thigh, knee and sole followed the curves
// gait laboratories publish for an ordinary walk (within about 3° on average).
// Two things matter more than the rest, and both used to be missing. The foot
// lands CLOSER to the body than it leaves it (`shift`), so the leg behind
// really trails and both knees straighten; and the heel is well off the ground
// before the other foot arrives, rolling over the ball of the foot. With a
// stride centred under the hips and a sole that stayed flat, the back knee had
// to stay bent at 40° where a person's is at 15° — a permanent shuffle.
const _D = Math.PI / 180;
const _GAIT = {
  stance: 0.62,      // share of the stride a foot is on the ground
  heelOff: 0.30,     // the heel starts to lift
  shift: 0.228,      // how far behind centre the stance lies, in half-sweeps
  step: 0.80,        // the step the tables were made for, in leg lengths
  ballBend: 0.42,    // how far the ball of the foot bends before the toe tips
  // World pitch of the sole (+ = toe down).
  pitch: [[0, -20 * _D], [0.05, -3.2 * _D], [0.10, 0], [0.30, 0], [0.40, 6 * _D], [0.50, 23.2 * _D], [0.56, 39.9 * _D], [0.62, 66 * _D],
    [0.68, 57 * _D], [0.75, 35 * _D], [0.82, 9.5 * _D], [0.90, -10 * _D], [1, -20 * _D]],
  // How straight a standing knee would like to be: this sets the hip's height.
  kneeKeys: [[0, 2 * _D], [0.06, 9.8 * _D], [0.14, 17 * _D], [0.30, 7.5 * _D], [0.40, 4.1 * _D], [0.50, 9.4 * _D], [0.62, 2 * _D]],
  // The swing: share of the way from lift-off to landing, seen from the hip,
  // and how far the lowest point of the sole clears the floor (in leg lengths).
  swing: [[0, 0], [0.2, 0.14], [0.4, 0.336], [0.6, 0.683], [0.8, 0.97], [1, 1]],
  clear: [[0, 0], [0.2, 0.068], [0.4, 0.056], [0.6, 0.035], [0.8, 0.016], [1, 0]],
};
// A smooth curve through [[x, y], …] that never overshoots a key.
function _curve(K, u) {
  const n = K.length - 1;
  if (u <= K[0][0]) return K[0][1];
  if (u >= K[n][0]) return K[n][1];
  let i = 1;
  while (u > K[i][0]) i++;
  const x0 = K[i - 1][0], y0 = K[i - 1][1], h = K[i][0] - x0, y1 = K[i][1], d = (y1 - y0) / h, t = (u - x0) / h;
  const hold = (m) => (d * m <= 0 ? 0 : Math.sign(d) * Math.min(Math.abs(m), 3 * Math.abs(d)));
  const m0 = hold(i > 1 ? (y1 - K[i - 2][1]) / (K[i][0] - K[i - 2][0]) : d) * h;
  const m1 = hold(i < n ? (K[i + 1][1] - y0) / (K[i + 1][0] - x0) : d) * h;
  return y0 + t * (m0 + t * (3 * (y1 - y0) - 2 * m0 - m1 + t * (m0 + m1 - 2 * (y1 - y0))));
}
// World pitch of the sole across the stride (+ = toe down).
function _solePitch(s) { return _curve(_GAIT.pitch, s); }
// Pitch of the toes under a sole at `pitch`: flat until the ball of the foot
// has bent as far as it goes, then they tip with it.
function _toePitch(pitch, bend = _GAIT.ballBend) {
  const x = pitch - bend, w = 0.12;
  return x < -w ? 0 : x > w ? x : (x + w) * (x + w) / (4 * w);
}
// How high the ankle is over the lowest point of its foot. `bend` is how far
// the toes are turned up against the sole. (`ft` is the rig's `dims.foot`.)
function _soleLow(ft, pitch, bend) {
  const c = Math.cos(pitch), n = Math.sin(pitch), tau = pitch - bend, ct = Math.cos(tau), nt = Math.sin(tau);
  const joint = (ft.drop - ft.ballY) * c + ft.ballZ * n;
  return Math.max(ft.drop * c + ft.heelZ * n, joint + ft.ballY * ct, joint + (ft.ballY - ft.spring) * ct + (ft.toeZ - ft.ballZ) * nt);
}
// How far the ankle of a STANDING foot has moved forward from where it is when
// the foot lies flat: back over the heel, or forward over the ball and the toe.
function _rockZ(ft, pitch, bend) {
  const c = Math.cos(pitch), n = Math.sin(pitch);
  if (pitch <= 0) return ft.heelZ * (1 - c) + ft.drop * n;
  const tl = ft.toeZ - ft.ballZ, up = ft.ballY - ft.spring, tau = pitch - bend, on = Math.atan2(ft.spring, tl);
  const tip = (q) => tl * Math.cos(q) - up * Math.sin(q);
  return ft.ballZ + (tau > on ? tip(on) - tip(tau) : 0) - ft.ballZ * c + (ft.drop - ft.ballY) * n;
}

// ---- arms ---------------------------------------------------------------
// An arm on a walk is a pendulum with a soft elbow: about 30° at the shoulder,
// further back than forward; the elbow closing as the hand comes through and
// opening behind, a moment later than the shoulder. The hand goes past the
// thigh and out ahead of it, thumb first with its palm toward the body (`roll`
// turns it there: hanging, the palm faces a little back, and carried forward
// like that it showed its knuckles and crossed the front of the hips).
// `ph` is the phase of the leg on the same side (they go opposite ways),
// `k` how much of a full walk this is, `run` 0…1.
const _armOut = { swing: 0, elbow: 0, turn: 0, wrist: 0, inward: 0, roll: 0, curl: 0 };
function _armSwing(ph, k, run = 0, out = _armOut) {
  const s = Math.sin(ph), late = Math.sin(ph - 0.45), fore = Math.max(0, -s);
  out.swing = 0.035 + k * (-0.02 + 0.275 * s) + run * (0.13 + 0.25 * s);
  out.elbow = 0.17 + k * (0.19 - 0.20 * late) + run * (1.18 - 0.12 * late);
  out.turn = 0.10 - k * 0.04 + run * 0.20;       // forearm turned in, toward the middle
  out.wrist = k * 0.12 * Math.sin(ph - 1.0) * (1 - 0.6 * run);   // the hand trails the forearm
  out.inward = k * 0.012 * fore + run * 0.03;    // …and comes in a touch in front
  out.roll = 0.10 + k * (0.24 + 0.16 * fore) + run * 0.10;
  out.curl = 0.07 + k * (0.09 + 0.06 * fore) + run * 0.66;       // a loose fist at a run
  return out;
}
// The way of a swinging foot from lift-off to landing, seen from the hip. It
// goes a little past where it will land and comes back to it at the speed the
// ground goes by (`back`, in lengths of the swing): that is how a heel is set
// down. Arriving at its most forward point instead, it stopped dead against the
// ground, and the knee over it jerked at every step.
// (`trail`: how much of that speed it still has as it leaves the ground.)
function _swingWay(u, back, rev = false, trail = 0) {
  const o = u / 0.24, w = (rev ? 1 - _curve(_GAIT.swing, 1 - u) : _curve(_GAIT.swing, u)) - (o < 1 ? trail * 0.24 * o * (1 - o) * (1 - o) : 0), x = (1 - u) / 0.28;
  return x < 1 ? w + back * 0.28 * x * (1 - x) * (1 - x) : w;
}
// Hip→ankle distance for a two-segment leg at a given knee flexion.
function _legReach(k, a, b) { return Math.hypot(a + b * Math.cos(k), b * Math.sin(k)); }
// Two-link leg IK. Target is relative to the hip joint: tx to the body's right,
// tz forward, ty below (negative). Writes hip pitch (negative swings the thigh
// forward, matching the rig), hip abduction and knee flexion (≥ 0) into `out`.
// The lateral reach has to be part of the SAME solve as the knee: solving the
// sagittal plane and abducting afterwards shortens the leg by cos(abduction),
// which on a committed side-step is 30° of hidden shortening — enough to drag
// the pelvis a quarter of a metre toward the floor.
function _legIK(tx, tz, ty, a, b, out) {
  const L = Math.min(Math.hypot(tx, tz, ty), (a + b) * 0.9995);
  let c = (L * L - a * a - b * b) / (2 * a * b);
  c = c < -1 ? -1 : c > 1 ? 1 : c;
  out.knee = Math.acos(c);
  // Sideways first: the leg leans out as a whole, by its length down to the
  // ankle seen from the front, and what is left of it swings fore and aft.
  const down = a + b * c;
  out.abduct = Math.asin(Math.max(-0.85, Math.min(0.85, down > 1e-6 ? tx / down : 0)));
  out.hip = -(Math.atan2(tz, -ty) + Math.atan2(b * Math.sin(out.knee), down * Math.cos(out.abduct)));
  return out;
}

// ---- skinned geometry accumulator --------------------------------------
// Collects vertices (position / uv / skinIndex / skinWeight) and triangles
// grouped by material slot, then bakes one indexed BufferGeometry with the
// material groups laid out contiguously.
class SkinGeom {
  constructor() {
    this.pos = []; this.uv = []; this.si = []; this.sw = [];
    this.tris = new Map();          // materialIndex -> flat index array
  }
  // w: array of [boneIndex, weight]; normalised here so callers can be sloppy.
  vert(x, y, z, u, v, w) {
    this.pos.push(x, y, z);
    this.uv.push(u, v);
    let tot = 0;
    for (let i = 0; i < w.length; i++) tot += w[i][1];
    if (tot <= 0) tot = 1;
    const si = [0, 0, 0, 0], sw = [0, 0, 0, 0];
    for (let i = 0; i < 4 && i < w.length; i++) { si[i] = w[i][0]; sw[i] = w[i][1] / tot; }
    this.si.push(si[0], si[1], si[2], si[3]);
    this.sw.push(sw[0], sw[1], sw[2], sw[3]);
    return (this.pos.length / 3) - 1;
  }
  tri(a, b, c, m) {
    let arr = this.tris.get(m);
    if (!arr) { arr = []; this.tris.set(m, arr); }
    arr.push(a, b, c);
  }
  quad(a, b, c, d, m) { this.tri(a, b, c, m); this.tri(a, c, d, m); }
  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.sw, 4));
    const slots = [...this.tris.keys()].sort((a, b) => a - b);
    let total = 0;
    for (const m of slots) total += this.tris.get(m).length;
    const idx = new Uint32Array(total);
    let at = 0;
    for (const m of slots) {
      const arr = this.tris.get(m);
      g.addGroup(at, arr.length, m);
      for (let i = 0; i < arr.length; i++) idx[at + i] = arr[i];
      at += arr.length;
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    return g;
  }
}

// ---- limb sweep ---------------------------------------------------------
// Sweeps a (possibly elliptical, possibly squared-off) cross-section along a
// polyline of stations. ALL paths are authored top → bottom so the tangent is
// ~(0,-1,0) and the generated winding stays consistent.
//
// station: { p:[x,y,z], rx, rz, w:[[bone,weight],…], mat, sq?, cap? }
//   sq   — superellipse exponent (<1 squares the section off; torso uses it)
//   cap  — "start" / "end" closes that end with a rounded pole
// Interpolate the cross sections before meshing. Monotone cubic radii round
// the silhouette without overshooting cuffs, kneecaps or the shirt hem.
function roundedStations(source) {
  const result = [];
  const length = (a, b) => Math.hypot(...a.p.map((v, k) => v - b.p[k]));
  const weights = (a, b, t) => {
    const values = new Map();
    for (const [list, gain] of [[a, 1 - t], [b, t]]) for (const [bone, w] of list)
      values.set(bone, (values.get(bone) || 0) + w * gain);
    return [...values].sort((a, b) => b[1] - a[1]).slice(0, 4);
  };
  for (let i = 0; i < source.length - 1; i++) {
    const a = source[i], b = source[i + 1];
    result.push(a);
    if (a.mat !== b.mat) continue; // keep material boundaries and hems sharp
    const prev = source[Math.max(0, i - 1)], next = source[Math.min(source.length - 1, i + 2)];
    const span = Math.max(1e-6, length(a, b));
    const curve = (key, t) => {
      const d = (b[key] - a[key]) / span;
      const slope = (v) => d * v <= 0 ? 0 : Math.sign(d) * Math.min(Math.abs(v), 2 * Math.abs(d));
      const m0 = slope((b[key] - prev[key]) / Math.max(1e-6, length(prev, a) + span)) * span;
      const m1 = slope((next[key] - a[key]) / Math.max(1e-6, span + length(b, next))) * span;
      return (2*t*t*t - 3*t*t + 1)*a[key] + (t*t*t - 2*t*t + t)*m0
        + (-2*t*t*t + 3*t*t)*b[key] + (t*t*t - t*t)*m1;
    };
    for (const t of [1 / 3, 2 / 3]) {
      result.push({
        p: a.p.map((v, k) => v + (b.p[k] - v) * t),
        rx: curve("rx", t), rz: curve("rz", t), mat: a.mat,
        sq: (a.sq || 1) * (1-t) + (b.sq || 1) * t,
        w: weights(a.w, b.w, t),
        wAt: a.wAt || b.wAt ? ang => weights(a.wAt ? a.wAt(ang) : a.w, b.wAt ? b.wAt(ang) : b.w, t) : null,
        rmod: ang => (a.rmod ? a.rmod(ang) : 1) * (1-t) + (b.rmod ? b.rmod(ang) : 1) * t,
        ymod: ang => (a.ymod ? a.ymod(ang) : 0) * (1-t) + (b.ymod ? b.ymod(ang) : 0) * t,
      });
    }
  }
  result.push(source[source.length - 1]);
  return result;
}

function _sweep(sg, stations, radial) {
  stations = roundedStations(stations);
  const N = radial;
  const rings = [];
  const T = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), R = new THREE.Vector3();
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const a = stations[Math.max(0, i - 1)].p, b = stations[Math.min(stations.length - 1, i + 1)].p;
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (T.lengthSq() < 1e-10) T.set(0, -1, 0);
    T.normalize();
    R.set(0, 0, 1);
    if (Math.abs(T.z) > 0.9) R.set(1, 0, 0);
    X.crossVectors(R, T).normalize();
    Z.crossVectors(T, X).normalize();
    const ring = [];
    const sq = s.sq || 1;
    for (let k = 0; k < N; k++) {
      const ang = (k / N) * Math.PI * 2;
      let cx = Math.cos(ang), cz = Math.sin(ang);
      if (sq !== 1) {
        cx = Math.sign(cx) * Math.pow(Math.abs(cx), sq);
        cz = Math.sign(cz) * Math.pow(Math.abs(cz), sq);
      }
      // A station may modulate its radius per angle (`rmod`) and vary its bone
      // weights per vertex (`wAt`). Both exist so the SHOULDER can carry its
      // deltoids as part of the torso surface: a ring that can only be an
      // ellipse cannot grow two lateral lobes, and a ring with one weight set
      // cannot send its left lobe to the left arm and its right to the right.
      const rm = s.rmod ? s.rmod(ang) : 1;
      const ox = (X.x * s.rx * cx + Z.x * s.rz * cz) * rm;
      const oy = (X.y * s.rx * cx + Z.y * s.rz * cz) * rm;
      const oz = (X.z * s.rx * cx + Z.z * s.rz * cz) * rm;
      const wv = s.wAt ? s.wAt(ang) : s.w;
      // `ymod` tilts a ring — the crew neck dips at the front, sits high behind.
      const ym = s.ymod ? s.ymod(ang) : 0;
      ring.push(sg.vert(s.p[0] + ox, s.p[1] + oy + ym, s.p[2] + oz, k / N, i / (stations.length - 1), wv));
    }
    rings.push(ring);
  }
  for (let i = 0; i < stations.length - 1; i++) {
    const m = stations[i].mat;
    for (let k = 0; k < N; k++) {
      const k2 = (k + 1) % N;
      sg.quad(rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k], m);
    }
  }
  // Rounded end caps: a single pole vertex pushed along the tangent.
  const capEnd = (si, dir) => {
    const s = stations[si];
    const rr = (s.rx + s.rz) * 0.5;
    const a = stations[Math.max(0, si - 1)].p, b = stations[Math.min(stations.length - 1, si + 1)].p;
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (T.lengthSq() < 1e-10) T.set(0, -1, 0);
    T.normalize().multiplyScalar(dir * rr * (s.capH != null ? s.capH : 0.85));
    // The pole sits over the ring's actual centroid, which a tilted (ymod)
    // ring moves off the station point.
    let mx = 0, my = 0, mz = 0;
    for (const vi of rings[si]) { mx += sg.pos[vi * 3]; my += sg.pos[vi * 3 + 1]; mz += sg.pos[vi * 3 + 2]; }
    const nr = rings[si].length || 1;
    const pole = sg.vert(mx / nr + T.x, my / nr + T.y, mz / nr + T.z, 0.5, dir > 0 ? 1 : 0, s.w);
    const ring = rings[si];
    // Winding checked numerically (face normal · outward > 0 for every cap
    // triangle). It used to be the other way round at BOTH ends, so every cap
    // was back-face culled: the collar was an open hole into the torso (the
    // first-person "looking down inside my shirt" view) and the ring of shared
    // vertices averaged in inward normals, which is the black band that sat
    // around the neck in every third-person shot.
    for (let k = 0; k < N; k++) {
      const k2 = (k + 1) % N;
      if (dir > 0) sg.tri(ring[k], ring[k2], pole, s.mat);
      else sg.tri(ring[k], pole, ring[k2], s.mat);
    }
  };
  if (stations[0].cap) capEnd(0, -1);
  if (stations[stations.length - 1].cap) capEnd(stations.length - 1, 1);
  return rings;
}

// ---- body-type proportion table ----------------------------------------
// Height, shoulder width, hip width, head ratio, gait sway personality, plus
// the softer/rounder shaping that separates the presets at silhouette range.
// armOut / carry: how a hanging arm clears the hips. armOut is extra shoulder
// abduction (rad) on top of the shared rest spread; carry is the elbow's
// carrying angle (forearm angled away from the body, larger in women — as in
// life). With hip:shoulder ratios up to 1.4, arms hung straight down through
// the trousers: the forearm vanished into the pelvis and the hand stuck out
// beside the thigh. Measured so the forearm clears the widest hip by ~3 cm.
// WRIST_REST_FOLD tips the hanging hand back in toward the thigh — with the
// carry and no fold, the hands flared out like a shrug.
const WRIST_REST_FOLD = 0.30;
const BODY_TYPES_3D = {
  man:   { h: 1.00, shoulder: 1.00, hip: 1.00, head: 1.00, sway: 1.0, chestZ: 1.00, waist: 1.00, limb: 1.00, seat: 1.00, armOut: -0.015, carry: 0.02 },
  // Tuned against assets/refs/protagonist-turnaround.png: narrower shoulders,
  // slightly longer limb read, fuller hips/seat, softer chest depth.
  woman: { h: 0.96, shoulder: 0.84, hip: 1.08, head: 0.97, sway: 1.20, chestZ: 1.04, waist: 0.91, limb: 0.94, seat: 1.06, armOut: 0.045, carry: 0.03 },
  boy:   { h: 0.80, shoulder: 0.80, hip: 0.96, head: 1.16, sway: 0.9,  chestZ: 0.94, waist: 0.96, limb: 0.90, seat: 0.96, armOut: 0.015, carry: 0.025 },
  girl:  { h: 0.78, shoulder: 0.76, hip: 1.02, head: 1.18, sway: 1.15, chestZ: 0.96, waist: 0.90, limb: 0.88, seat: 1.02, armOut: 0.040, carry: 0.03 },
};

// The figure's skin, cloth, hair and eyes are MeshPhysicalMaterial for the
// sheen (cloth fuzz, skin warmth) and clearcoat (wet eyes). Both are extra
// BRDF lobes evaluated per pixel for every light — on a low-tier GPU the
// avatar alone cost more than the room around it. `lowDetail` builds the
// plain Standard material from the same parameters, minus those lobes.
const _PHYS_ONLY = ["sheen", "sheenRoughness", "sheenColor", "clearcoat", "clearcoatRoughness",
  "transmission", "thickness", "ior", "iridescence", "specularIntensity", "specularColor"];
function pbrMat(lowDetail, params) {
  if (!lowDetail) return new THREE.MeshPhysicalMaterial(params);
  const p = Object.assign({}, params);
  for (const k of _PHYS_ONLY) delete p[k];
  return new THREE.MeshStandardMaterial(p);
}

// Neutral, tileable microstructure: colour stays with the creator's palette.
// Each material owns its texture so disposing a preview cannot affect a scene.
function surfaceDetail(kind, repeat = 1) {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  let seed = 173;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 4294967296;
    const value = kind === "cloth"
      ? 128 + 27 * Math.sin(x * Math.PI / 2) * Math.cos(y * Math.PI / 2) + noise * 8
      : 150 + noise * 35 - (noise < 0.12 ? 42 : 0);
    const i = (y * size + x) * 4;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value; pixels[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}

// Folds. The shirt and trousers are smooth swept tubes, which is what they
// looked like: at arm's length — and in first person the shirt front is at
// arm's length — a T-shirt was a painted balloon. Soft creases are worked out
// in the garment's own rest pose, so they stay sewn to the cloth as it bends:
// long drapes running down it, bunching where it gathers at the hem and the
// knees. They bend the light and darken a little in the valleys; the outline
// is untouched. (Rides on the bump-map path, which already has the maths.)
const _NOISE_GLSL = `
float cfHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cfNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(cfHash(i), cfHash(i + vec3(1,0,0)), f.x), mix(cfHash(i + vec3(0,1,0)), cfHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(cfHash(i + vec3(0,0,1)), cfHash(i + vec3(1,0,1)), f.x), mix(cfHash(i + vec3(0,1,1)), cfHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;
const _FOLD_GLSL = `${_NOISE_GLSL}
float cfFold(vec3 p) {
  vec3 q = p + 0.045 * (vec3(cfNoise(p * 7.0), cfNoise(p * 7.0 + 19.0), cfNoise(p * 7.0 + 41.0)) - 0.5);
  float a = 1.0 - abs(2.0 * cfNoise(q * FOLD_A) - 1.0);
  float b = 1.0 - abs(2.0 * cfNoise(q * FOLD_B + 3.7) - 1.0);
  return a * a * 0.65 + b * b * 0.35;
}`;
function clothFolds(material, { along = [27, 6.5, 27], across = [10, 30, 10], depth = 0.010, shade = 0.15 } = {}) {
  const v = (a) => `vec3(${a.map((n) => n.toFixed(2)).join(", ")})`;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    if (prev) prev.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCloth;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCloth = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vCloth;\n#define FOLD_A ${v(along)}\n#define FOLD_B ${v(across)}\n${_FOLD_GLSL}`)
      .replace("#include <map_fragment>", `#include <map_fragment>\nfloat cfH = cfFold(vCloth);\ndiffuseColor.rgb *= 1.0 - ${shade.toFixed(3)} * (1.0 - smoothstep(0.25, 0.86, cfH));`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
#ifdef USE_BUMPMAP
{ vec2 cfD = vec2(dFdx(cfH), dFdy(cfH)) * ${depth.toFixed(5)};
  normal = perturbNormalArb(-vViewPosition, normal, cfD, faceDirection); }
#endif`);
  };
  const prevKey = material.customProgramCacheKey;
  const tag = "|fold" + [along, across, depth, shade].join();
  material.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + tag; };
}

// Skin is never one colour. Blood shows through it in patches, it dries in
// places and shines in others, and up close it has a grain. Without that the
// hands in front of your face are two wax casts of hands.
// The wardrobe swatches are picked to look good as buttons. As cloth they are
// far more saturated than anything that has been through a wash, and beside
// photographed grass and rust the traveler looked pasted in. Same hue, less dye.
function wornCloth(color) {
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl, THREE.SRGBColorSpace);      // as the eye sees it, not in linear light
  return color.setHSL(hsl.h, hsl.s * 0.72, hsl.l * 0.94, THREE.SRGBColorSpace);
}

function skinDetail(material, { warm = 0.10, pore = 0.00035 } = {}) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    if (prev) prev.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSkinP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSkinP = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vSkinP;\n${_NOISE_GLSL}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
float skA = cfNoise(vSkinP * 58.0) * 0.6 + cfNoise(vSkinP * 145.0) * 0.4;
float skB = cfNoise(vSkinP * 780.0);
diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 0.80, 0.76), clamp((skA - 0.34) * 2.2, 0.0, 1.0) * ${(warm * 4).toFixed(3)}) * (0.98 + 0.04 * skB);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (skA - 0.5) * 0.30, 0.3, 1.0);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{ vec3 skX = dFdx(-vViewPosition), skY = dFdy(-vViewPosition);
  vec3 skR1 = cross(skY, normal), skR2 = cross(normal, skX);
  float skDet = dot(skX, skR1) * faceDirection;
  // Fades out with distance: past half a metre pores are smaller than a pixel.
  float skK = ${pore.toFixed(6)} * (1.0 - smoothstep(0.35, 0.9, length(vViewPosition)));
  normal = normalize(abs(skDet) * normal - sign(skDet) * (dFdx(skB) * skR1 + dFdy(skB) * skR2) * skK); }`);
  };
  const prevKey = material.customProgramCacheKey;
  material.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + "|skin" + warm + "," + pore; };
}

// ---------- one draw per material, joints kept ----------
// A hand is fifteen capsules, a face is two of everything: 66 draw calls for a
// person, most of them a centimetre long. This welds the meshes under `root`
// that share a material into one SkinnedMesh whose "bones" are the original
// meshes themselves — so every pivot, blink and pupil keeps moving exactly as
// the code that poses it expects, and the figure costs a third of the draws.
// The originals stay in the tree as joints, off every layer: not drawn, not
// raycast, their children untouched.
function weldParts(root) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const sets = new Map();
  root.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || Array.isArray(m.material) || m.userData.noWeld) return;
    if (m.geometry.morphAttributes && Object.keys(m.geometry.morphAttributes).length) return;
    for (let p = m; p && p !== root; p = p.parent) if (!p.visible) return;   // something toggles it on its own
    const k = m.material.uuid + "|" + m.renderOrder;
    if (!sets.has(k)) sets.set(k, []);
    sets.get(k).push(m);
  });
  for (const parts of sets.values()) {
    if (parts.length < 2) continue;
    const pos = [], nor = [], uv = [], col = [], si = [], sw = [], idx = [], inv = [];
    const withCol = parts.every((m) => m.geometry.attributes.color);
    if (parts[0].material.vertexColors && !withCol) continue;
    let base = 0, cast = false, recv = false;
    const rel = new THREE.Matrix4(), S = new THREE.Matrix4(), box = new THREE.Box3(), v = new THREE.Vector3();
    parts.forEach((m, bi) => {
      // The scale goes into the vertices, so squashed parts keep true normals.
      S.makeScale(m.scale.x, m.scale.y, m.scale.z);
      const g = m.geometry.clone().applyMatrix4(S);
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, n = P.count;
      inv.push(new THREE.Matrix4().copy(S).invert());
      rel.multiplyMatrices(toRoot, m.matrixWorld);
      const flip = rel.determinant() < 0;
      rel.multiply(inv[bi]);
      for (let i = 0; i < n; i++) {
        pos.push(P.getX(i), P.getY(i), P.getZ(i));
        nor.push(N.getX(i), N.getY(i), N.getZ(i));
        uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
        if (withCol) col.push(C.getX(i), C.getY(i), C.getZ(i));
        si.push(bi, 0, 0, 0); sw.push(1, 0, 0, 0);
        box.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(rel));
      }
      const I = g.index, c = I ? I.count : n;
      for (let i = 0; i < c; i += 3) {
        const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, d = I ? I.getX(i + 2) : i + 2;
        idx.push(base + a, base + (flip ? d : b), base + (flip ? b : d));
      }
      base += n; cast = cast || m.castShadow; recv = recv || m.receiveShadow;
      g.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    if (withCol) geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    geo.setIndex(idx);
    const w = new THREE.SkinnedMesh(geo, parts[0].material);
    w.name = "welded"; w.castShadow = cast; w.receiveShadow = recv; w.renderOrder = parts[0].renderOrder;
    w.bind(new THREE.Skeleton(parts, inv), new THREE.Matrix4());
    // Joints move within the hand or the face, never out of it: one roomy
    // sphere, rather than one measured in whatever pose drew first.
    w.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); w.boundingSphere.radius *= 1.4;
    w.boundingBox = box;
    for (const m of parts) m.layers.mask = 0;
    root.add(w);
  }
  return root;
}

export { surfaceDetail, clothFolds, skinDetail, wornCloth, weldParts, _hsat, _sstep, _falloff, _wob, _GAIT, _curve, _solePitch, _toePitch, _soleLow, _rockZ, _armSwing, _swingWay, _legReach, _legIK, SkinGeom, _sweep, WRIST_REST_FOLD, BODY_TYPES_3D, pbrMat, _NOISE_GLSL };
