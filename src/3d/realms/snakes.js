// The Dry Trail — snakes (ophidiophobia): SnakeController and the scene.

import * as THREE from "three";
import { CREATURE_MODELS, buildCreature } from "../assets.js";
import { IS_COARSE_POINTER, sceneQuality, texAniso } from "../renderer.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { angleGap } from "../human-rig.js";
import { sceneContext } from "../scene-context.js";
import { coatFor, SNAKE_COATS } from "../creature-kit.js";
import { makeCreatureCoach } from "../coach.js";
import { active } from "../live.js";

// ---------- The lying body: a path-following spine ----------
// Snake.glb's clips AND its bind pose are an upright cobra "S": tail flat on
// the ground, the forebody standing straight up, the head bent forward on top
// of it. No additive pitch lays that down (measured: every clip stands
// 0.6–1.1 m tall), so the body bones are POSED here instead. A centreline
// curve is built every frame and each bone's bind-pose stretch of the
// centreline is moved rigidly onto it:
//   - behind the rear base, the curve is the path the body actually
//     travelled (a follow-the-leader base point drags behind the snake's
//     position), with the lateral wave laid into the path — the body follows
//     its own track, so nothing skates, and a coil unwinds behind the head;
//   - at rest it eases into a loose S-coil (per-visit handedness and wind), or
//     starts the visit wound up in a tight one with its head on its own back;
//   - where the body crosses itself the headward stretch climbs over the
//     other, so coils lie on each other instead of through each other;
//   - in front of the base it can lift: the head carriage, a look, the cobra
//     rear, the strike's drawn-back S and the lunge.
// The pack's own skin is never drawn: eight bones bend a body in eight places,
// and its few hundred flat facets shimmered at any distance. The rig carries
// the pose (the face bone every look-at and the strike are measured from);
// what you see is SnakeSkin below, lofted along the same curve.
const _spSegs = [   // bone, headward joint, tailward joint — parents before children (the solve needs them)
  ["Mouth", "S", "F"], ["Chest", "N", "C"], ["Neck", "H", "N"], ["Head", "F", "H"],
  ["Tail", "T", "T1"], ["Tail1", "T1", "T2"], ["Tail2", "T2", "T3"], ["Tail3", "T3", "E"],
];
const _spJoints = ["S", "F", "H", "N", "C", "T", "T1", "T2", "T3", "E"];
const _spPar = { Neck: "Chest", Head: "Neck", Tail1: "Tail", Tail2: "Tail1", Tail3: "Tail2" };
const _spSS = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const _spWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _spV1 = new THREE.Vector3(), _spV2 = new THREE.Vector3(), _spV3 = new THREE.Vector3(), _spV4 = new THREE.Vector3();
const _spM1 = new THREE.Matrix4(), _spM2 = new THREE.Matrix4(), _spM3 = new THREE.Matrix4();
const _spV5 = new THREE.Vector3();
const SNAKE_SPINE_N = 72;   // centreline samples, snout → tail tip

class SnakeSpine {
  constructor(snake, model, { kind = "grass", girth = 1, coil = 0, wet = false } = {}) {
    this.snake = snake; this.model = model; this.ok = false;
    this.kind = kind; this.wet = wet;
    this.wide = (f) => _skWide(f) * _skGirth(girth, f); this.up = (f) => _skUp(f) * _skGirth(girth, f); this.down = (f) => _skDown(f) * _skGirth(girth, f);
    // Inputs, written by SnakeController every frame.
    this.state = "bask"; this.rear = 0; this.coil = 0; this.ext = 0; this.steer = 0;
    this.headYaw = 0; this.headPitch = 0; this.jawTilt = 0; this.breath = 0;
    this.groundLift = null;     // (x, z) → metres above the grass (the basking rock)
    this.groundY = -1;          // the clearing's grass
    // Resting shape, rolled once per visit: a loose S — the body looped one
    // way (curvature rising toward the tail), the neck and head lying back
    // the other. Loose on purpose: a tight coil is a dark knot at ten metres;
    // the S is a snake's own outline.
    this.hand = Math.random() < 0.5 ? 1 : -1;
    this.coilTurn = 3.3 + Math.random() * 1.4;
    this.headBend = -this.hand * (0.7 + Math.random() * 0.5);
    this.carry = 0.34;          // head carriage: the neck lifts a little into the head
    // Wound up tight (radians of tail turn): the curve opens tailward, so the
    // neck comes out of the middle and carries on round until the head lies
    // on its own coils. Once it has set off it rests loosely like any other.
    this.tight = coil > 0; this.loose = null;
    if (coil) { this.loose = [this.coilTurn, this.headBend]; this.coilTurn = coil; this.headBend = this.hand * (2.6 + Math.random() * 0.5); }
    // Proportions. The pack's snake is a chunky cartoon: the body ~11 % as
    // wide as it is long, the head (skull + face) a quarter of its length. A
    // grass snake is a long thin line with a small head, and that line is what
    // reads at ten metres. Each stretch of body is drawn out along the curve
    // and slimmed across it; the head is scaled down whole (uniform, so the
    // jaw and tongue under the face keep their shape).
    this.headScale = 0.74;
    this.prop = { Neck: [1.3, 0.72], Chest: [1.5, 0.64], Tail: [1.5, 0.64], Tail1: [1.5, 0.64], Tail2: [1.5, 0.64], Tail3: [1.5, 0.64] };   // [along, across]
    this.restW = 1; this.restF = 1; this.amp = 0; this.d = 0; this.wph = Math.random() * 6.283;
    this._B = null; this._angU = 0;
  }
  // Bind data in the snake's own frame (x its left, y up, z forward).
  capture() {
    this.ok = false;
    const snake = this.snake, model = this.model;
    const skins = []; model.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
    if (!skins.length) return false;
    const bones = skins[0].skeleton.bones, by = {};
    bones.forEach((b) => { by[b.name] = b; });
    if (_spSegs.some(([n]) => !by[n])) return false;
    const saved = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
    skins[0].skeleton.pose();
    snake.updateMatrixWorld(true);
    const gInv = new THREE.Matrix4().copy(snake.matrixWorld).invert();
    const bind = {}, J = {};
    for (const [n] of _spSegs) bind[n] = new THREE.Matrix4().multiplyMatrices(gInv, by[n].matrixWorld);
    const org = (n) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(gInv, by[n].matrixWorld));
    J.H = org("Head"); J.N = org("Neck"); J.C = org("Chest"); J.T = org("Tail");
    J.T1 = org("Tail1"); J.T2 = org("Tail2"); J.T3 = org("Tail3");
    // The bind skin, by dominant bone: the face's extent, the snout tip and
    // how far the tail reaches past its last bone.
    const v = new THREE.Vector3(), skin = {};
    let snout = null, snoutZ = -Infinity;
    for (const sk of skins) {
      const g = sk.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      const names = sk.skeleton.bones.map((b) => b.name);
      const mn = sk.material && sk.material.name;
      const body = mn === "DarkGreen" || mn === "LightGreen";
      for (let i = 0; i < pos.count; i++) {
        let wm = 0, im = 0;
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > wm) { wm = w; im = si.getComponent(i, k); } }
        const nm = names[im];
        sk.getVertexPosition(i, v); sk.localToWorld(v); v.applyMatrix4(gInv);
        if (nm === "Mouth" && v.z > snoutZ) { snoutZ = v.z; snout = { mesh: sk, i }; }
        if (body) (skin[nm] || (skin[nm] = [])).push(v.clone());
      }
    }
    bones.forEach((b, i) => { b.position.copy(saved[i][0]); b.quaternion.copy(saved[i][1]); b.scale.copy(saved[i][2]); });
    snake.updateMatrixWorld(true);
    const face = (skin.Mouth || []).concat(skin.LowerMouth || []);
    if (face.length < 8 || !snout || !skin.Tail3) return false;
    // The face is level in the bind pose, pointing +z: its axis runs through
    // the middle of the face skin, from the back of the face to the snout.
    const fb = new THREE.Box3().setFromPoints(face);
    const yc = (fb.min.y + fb.max.y) / 2, xc = (fb.min.x + fb.max.x) / 2;
    J.S = new THREE.Vector3(xc, yc, fb.max.z);
    J.F = new THREE.Vector3(xc, yc, fb.min.z);
    // Tail tip: as far as the Tail3 skin reaches past its bone.
    const td = _spV1.copy(J.T3).sub(J.T2).normalize();
    let tl = 0.01; for (const p of skin.Tail3) tl = Math.max(tl, _spV2.copy(p).sub(J.T3).dot(td));
    J.E = J.T3.clone().addScaledVector(td, tl);
    // Arc length of each joint from the snout, as DRAWN (stretched).
    const hsc = this.headScale, P = this.prop;
    const along = { S: hsc, F: hsc, H: P.Neck[0], N: P.Chest[0], C: P.Chest[0], T: P.Tail[0], T1: P.Tail1[0], T2: P.Tail2[0], T3: P.Tail3[0] };
    const sJ = {}; let acc = 0;
    _spJoints.forEach((k, i) => { if (i) { const pk = _spJoints[i - 1]; acc += J[k].distanceTo(J[pk]) * along[pk]; } sJ[k] = acc; });
    this.J = J; this.sJ = sJ; this.L = acc;
    const left = new THREE.Vector3(1, 0, 0);
    this.segs = _spSegs.map(([n, a, b]) => {
      const tt = J[a].clone().sub(J[b]).normalize();                     // headward
      const uu = new THREE.Vector3().crossVectors(tt, left).normalize();  // dorsal
      const ll = new THREE.Vector3().crossVectors(uu, tt);
      const A = J[a].clone().add(J[b]).multiplyScalar(0.5);
      // Drawn scale along (st) and across (sx) the curve; the head's is uniform.
      const head = n === "Mouth" || n === "Head";
      const st = head ? hsc : P[n][0], sx = head ? hsc : P[n][1];
      return { n, sa: sJ[a], sb: sJ[b], A, t: tt, l: ll, u: uu, MbT: new THREE.Matrix4().makeBasis(tt, ll, uu).transpose(), bind: bind[n],
        st, sx, depth: this.down((sJ[a] + sJ[b]) / 2 / acc) * acc, par: _spPar[n] || null, bone: by[n], W: new THREE.Matrix4() };
    });
    this.faceDepth = this.down(0.04) * acc;
    // The belly line: how far below the curve the drawn skin reaches, per sample.
    this.depthC = new Float32Array(SNAKE_SPINE_N + 1);
    this.wC = new Float32Array(SNAKE_SPINE_N + 1); this.upC = new Float32Array(SNAKE_SPINE_N + 1);
    for (let k = 0; k <= SNAKE_SPINE_N; k++) { const f = k / SNAKE_SPINE_N; this.depthC[k] = this.down(f) * acc; this.wC[k] = this.wide(f) * acc; this.upC[k] = this.up(f) * acc; }
    this.R = this.wide(0.36) * acc;         // half the body's width at its thickest
    this.snout = snout;
    // Sampling: the rear base sits a quarter-length behind the face; the
    // snake's position (what the scene measures distances from) is a point
    // dB ahead of it — about the back of the head when it lies straight.
    this.sF = sJ.F;
    this.N = SNAKE_SPINE_N; this.ds = this.L / this.N;
    this.iB = Math.max(4, Math.min(this.N - 8, Math.round((sJ.F + 0.24 * this.L) / this.ds)));
    this.sB = this.iB * this.ds;
    this.dB = Math.max(0.05, this.sB - (sJ.F + 0.05 * this.L));
    this.lam = 0.5 * this.L; this.kw = 2 * Math.PI / this.lam; this.thA = 0.62;   // lateral wave
    const n1 = this.N + 1;
    this.px = new Float32Array(n1); this.py = new Float32Array(n1); this.pz = new Float32Array(n1);
    this.phi = new Float32Array(n1); this.lift = new Float32Array(n1);
    this.gy = new Float32Array(n1); this.stk = new Float32Array(n1); this.crowd = new Float32Array(n1); this._need = new Float32Array(n1); this._stk0 = false;
    this.gInv = new THREE.Matrix4();
    this.M = Math.ceil((this.L - this.sB + 0.6 * this.L) / this.ds) + 6;
    this.hist = new Float32Array(this.M); this.k0 = 0; this.k1 = -1;
    this.ok = true;
    return true;
  }
  // Scale the model so the body (snout to tail tip, along the centreline) is
  // `len` metres long, then re-measure at that size.
  fitLength(len) {
    if (!this.capture()) return false;
    const f = len / this.L;
    if (Math.abs(f - 1) > 1e-3) {
      this.model.scale.multiplyScalar(f); this.model.position.multiplyScalar(f);
      this.snake.updateMatrixWorld(true);
      if (!this.capture()) return false;
    }
    // The spine writes these bones' matrices itself (stretched and slimmed
    // stretches aren't a position/rotation/scale); the clips keep the rest.
    for (const sg of this.segs) sg.bone.matrixAutoUpdate = false;
    this.model.traverse((o) => { if (o.isMesh) o.visible = false; });
    this.drawn = new SnakeSkin(this);
    return true;
  }
  _wave(u) { return this.thA * Math.cos(this.kw * u + this.wph); }
  _histAt(u) {
    if (this.k1 < this.k0) return this._angU;
    let k = u / this.ds;
    if (k >= this.k1) return this.hist[((this.k1 % this.M) + this.M) % this.M];
    if (k < this.k0) k = this.k0;
    const i0 = Math.floor(k), f = k - i0, M = this.M;
    const a0 = this.hist[((i0 % M) + M) % M], a1 = this.hist[(((i0 + 1) % M) + M) % M];
    return a0 + (a1 - a0) * f;
  }
  // Tail-side angle at arc s (relative to the base's direction).
  _relTail(s) {
    const tr = this._histAt(this.d - (s - this.sB)) - this._angU;
    const g = (s - this.sB) / (this.L - this.sB);
    const rest = -this.hand * this.coilTurn * (this.tight ? 1.25 * g - 0.25 * g * g : 0.6 * g + 0.4 * g * g);
    return tr + (rest - tr) * this.restW;
  }
  // Front angle at arc s ≤ sB: bends from the base's direction round to the
  // heading by the face, carrying the wave forward, the steering lead, the
  // resting head bend and the head's own look.
  _relFront(s, turn) {
    const g = _spSS(this.sB, this.sF, s);
    let r = (turn + this.steer + this.restF * this.headBend) * g;
    r += this.amp * this._wave(this.d + (this.sB - s)) * (1 - 0.55 * g);
    r += this.headYaw * _spSS(this.sF + 0.14 * this.L, this.sF, s);
    return r;
  }
  // A lift profile in front of the base: 0 at `base`, `up` along the column,
  // back to `head` across the last bend before the face.
  _lift(s, base, up, head) {
    const sF = this.sF, b = Math.min(0.06 * this.L, (base - sF) * 0.4);
    if (s >= base || s <= sF) return 0;
    if (s > base - b) return up * _spSS(base, base - b, s);
    if (s > sF + b) return up;
    return head + (up - head) * _spSS(sF, sF + b, s);
  }
  _psi(s) {
    if (s >= this.sB) return 0;
    const sF = this.sF, sB = this.sB, L = this.L;
    if (s <= sF) return this.headPitch + this.jawTilt + (this.ext * -0.28);   // the face
    const carry = this._lift(s, sF + 0.11 * L, this.carry * (this.tight ? 1 - 0.75 * this.restF : 1), 0);
    const r = this.rear;
    const rearP = this._lift(s, sF + (sB - sF) * (0.5 + 0.5 * r), 1.16 * r, 0);
    const coilP = this._lift(s, sB, 1.7, -0.15);
    const g = (sB - s) / (sB - sF);
    const extP = 0.42 * (1 - g) - 0.32 * g;
    let p = Math.max(carry, rearP + (coilP - rearP) * this.coil);
    p += (extP - p) * this.ext;
    p += this.headPitch * _spSS(sF + 0.12 * L, sF, s) + this.breath * 0.012;
    return p;
  }
  // Where the body crosses itself, how far each stretch must rise to lie on
  // the one below: worked from the tail up, so the head end is always on top
  // (that is how a snake winds itself), with ramps where it climbs on and off.
  _pile(dt) {
    const { N, ds, px, py, pz, wC, upC, depthC: D, stk: S, _need: Q, crowd: K } = this, SL = 0.55 * ds;
    let any = 0;
    for (let i = N; i >= 0; i--) {
      const wi = wC[i], di = D[i]; let need = 0, near = 9;
      for (let j = i + Math.max(4, Math.ceil(2.8 * (wi + wC[i]) / ds)); j <= N; j++) {
        const R = wi + wC[j], dx = px[i] - px[j], dz = pz[i] - pz[j], d = Math.sqrt(dx * dx + dz * dz);
        if (d > R * 1.35) { j += Math.floor((d - R * 1.35) / ds); continue; }
        if (d / R < near) near = d / R;
        if (d > R * 0.97) continue;
        const h = Q[j] + py[j] + D[j] + (upC[j] + di) * Math.sqrt(1 - d * d / (R * R)) * 0.94 - di;
        if (h > need) need = h;
      }
      K[i] = near;
      Q[i] = Math.max(0, need - py[i], i < N ? Q[i + 1] - SL : 0);
      if (Q[i] > 0) any = 1;
    }
    if (any) {
      for (let i = 1; i <= N; i++) Q[i] = Math.max(Q[i], Q[i - 1] - SL);
      for (let k = 0; k < 2; k++) { let a = Q[0]; for (let i = 1; i < N; i++) { const b = Q[i]; Q[i] = (a + 2 * b + Q[i + 1]) / 4; a = b; } }
    }
    const e = this._stk0 ? Math.min(1, dt * 7) : 1; this._stk0 = true;
    for (let i = 0; i <= N; i++) { S[i] += (Q[i] - S[i]) * e; K[i] = 1 - _spSS(0.95, 1.35, K[i]); }
    // (a coil shades the one it lies against, both ways)
    for (let i = N; i > 0; i--) if (K[i] < K[i - 1] * 0.7) K[i] = K[i - 1] * 0.7;
  }
  _bake() {
    // The body as it lies now becomes the track behind the base, so a coiled
    // snake that sets off unwinds along its own coil.
    const ds = this.ds, M = this.M;
    const kTop = Math.floor(this.d / ds), kLow = Math.floor((this.d - (this.L - this.sB) - 0.5 * this.L) / ds);
    for (let k = kLow; k <= kTop; k++) {
      const s = Math.min(this.L, this.sB + (this.d - k * ds));
      this.hist[((k % M) + M) % M] = this._angU + this._relTail(s);
    }
    this.k0 = kLow; this.k1 = kTop;
    this.restW = 0;
    if (this.loose) { this.coilTurn = this.loose[0]; this._bendNext = this.loose[1]; this.loose = null; this.tight = false; }
  }
  update(dt, t) {
    if (!this.ok) return;
    const sn = this.snake, N = this.N, ds = this.ds, iB = this.iB, sB = this.sB, L = this.L;
    const O = sn.position, h = sn.rotation.y;
    // ---- Base point: follows the snake's position at dB (follow-the-leader) ----
    if (!this._B) { this._B = { x: O.x - Math.sin(h) * this.dB, z: O.z - Math.cos(h) * this.dB }; this._angU = h; }
    const B = this._B, bx0 = B.x, bz0 = B.z;
    const vx = O.x - B.x, vz = O.z - B.z;
    let ang = Math.hypot(vx, vz) > 1e-5 ? Math.atan2(vx, vz) : this._angU;
    // Turned in place past what the forebody can bend: the tail swings round.
    const gap = _spWrap(h - ang), LIM = 1.9;
    this.bend = gap;                   // how far the forebody is already turned off the body behind it
    if (Math.abs(gap) > LIM) ang = h - Math.sign(gap) * LIM;
    B.x = O.x - Math.sin(ang) * this.dB; B.z = O.z - Math.cos(ang) * this.dB;
    this._angU += _spWrap(ang - this._angU);
    const angU = this._angU;
    const dd = (B.x - bx0) * Math.sin(ang) + (B.z - bz0) * Math.cos(ang);
    const moving = Math.abs(dd) > 0.02 * Math.max(dt, 1e-3);
    if (moving && this.restW > 0.001) this._bake();
    this.d += dd;
    this.amp = moving ? Math.min(1, this.amp + Math.abs(dd) / (0.3 * L)) : Math.max(0, this.amp - dt * 0.5);
    // Lay the travelled path (with its wave) into the track.
    const kNow = Math.floor(this.d / ds), M = this.M;
    while (this.k1 < kNow) {
      this.k1++;
      this.hist[((this.k1 % M) + M) % M] = angU + this.amp * this._wave(this.k1 * ds);
      if (this.k1 - this.k0 >= M - 1) this.k0 = this.k1 - M + 2;
    }
    if (!moving && this.state === "bask") this.restW = Math.min(1, this.restW + dt / 7);
    // The resting head curl is for basking; anything else (watching you,
    // rearing, the strike) straightens the head onto its heading.
    this.restF += ((moving || this.state !== "bask" ? 0 : this.restW) - this.restF) * Math.min(1, dt * 1.5);
    if (this._bendNext != null && this.restF < 0.02) { this.headBend = this._bendNext; this._bendNext = null; }
    // ---- The centreline (world XZ, plus height above its lying line) ----
    const turn = Math.max(-LIM, Math.min(LIM, _spWrap(h - angU)));
    const px = this.px, py = this.py, pz = this.pz, phi = this.phi;
    const off = this.amp * (this.thA / this.kw) * Math.sin(this.kw * this.d + this.wph);
    const pB = angU + this._relTail(sB);
    px[iB] = B.x + Math.cos(pB) * off; pz[iB] = B.z - Math.sin(pB) * off; py[iB] = 0; phi[iB] = pB;
    // Raised, the forebody is folded in an S from side to side: the slack it
    // would strike with. It swims a little, and is pulled straight by a strike.
    const fold = this.hand * (0.78 * this.rear + 0.55 * this.coil * (1 - this.rear)) * (1 - this.ext) * (1 + 0.10 * Math.sin(t * 0.8));
    for (let i = iB - 1; i >= 0; i--) {
      const sm = (i + 0.5) * ds, a = angU + this._relFront(sm, turn), p = this._psi(sm), c = Math.cos(p);
      let vx = Math.sin(a) * c, vz = Math.cos(a) * c, vy = Math.sin(p);
      if (fold && sm > this.sF) {
        const q = (sB - sm) / (sB - this.sF), l = fold * Math.cos(6.2832 * q + 0.12 * Math.sin(t * 0.6)) * _spSS(0, 0.16, q) * _spSS(1, 0.80, q), n = 1 / Math.sqrt(1 + l * l);
        vx = (vx + Math.cos(a) * l) * n; vz = (vz - Math.sin(a) * l) * n; vy *= n;
      }
      px[i] = px[i + 1] + vx * ds; pz[i] = pz[i + 1] + vz * ds; py[i] = py[i + 1] + vy * ds;
      phi[i] = angU + this._relFront(i * ds, turn);
    }
    for (let i = iB + 1; i <= N; i++) {
      const sm = (i - 0.5) * ds, a = angU + this._relTail(sm);
      px[i] = px[i - 1] - Math.sin(a) * ds; pz[i] = pz[i - 1] - Math.cos(a) * ds; py[i] = 0;
      phi[i] = angU + this._relTail(i * ds);
    }
    for (let i = 0; i <= N; i++) if (py[i] < 0) py[i] = 0;
    this._pile(dt);
    for (let i = 0; i <= N; i++) {
      this.gy[i] = this.groundLift ? this.groundLift(px[i], pz[i]) : 0;
      this.lift[i] = this.gy[i] + this.stk[i];
    }
    // ---- Pose the bones: each bind stretch moved rigidly onto the curve ----
    sn.updateMatrixWorld(true);
    const gInv = this.gInv.copy(sn.matrixWorld).invert();
    const at = (s, depth, out) => {
      const k = Math.max(0, Math.min(N - 1e-4, s / ds)), i0 = Math.floor(k), f = k - i0;
      out.set(px[i0] + (px[i0 + 1] - px[i0]) * f,
        this.groundY + py[i0] + (py[i0 + 1] - py[i0]) * f + depth + this.lift[i0] + (this.lift[i0 + 1] - this.lift[i0]) * f,
        pz[i0] + (pz[i0 + 1] - pz[i0]) * f);
      return out.applyMatrix4(gInv);
    };
    const segW = {};
    for (const sg of this.segs) {
      const Pa = at(sg.sa, sg.depth, _spV1), Pb = at(sg.sb, sg.depth, _spV2);
      const tt = _spV3.copy(Pa).sub(Pb).normalize();
      const k = Math.max(0, Math.min(N, Math.round((sg.sa + sg.sb) / 2 / ds))), pa = phi[k];
      const ll = _spV4.set(Math.cos(pa), 0, -Math.sin(pa)).transformDirection(gInv);
      const uu = _spV5.crossVectors(tt, ll).normalize();
      ll.crossVectors(uu, tt);
      // bind frame → curve frame, drawn out (st) along the curve and slimmed
      // (sx) across it about the stretch's midpoint.
      tt.multiplyScalar(sg.st); ll.multiplyScalar(sg.sx); uu.multiplyScalar(sg.sx);
      _spM1.makeBasis(tt, ll, uu).multiply(sg.MbT);
      const A2 = Pa.add(Pb).multiplyScalar(0.5);
      _spV3.copy(sg.A).applyMatrix4(_spM1);
      _spM1.setPosition(A2.sub(_spV3));
      sg.W.multiplyMatrices(_spM1, sg.bind);
      segW[sg.n] = sg.W;
      // Bone local = (parent's frame)⁻¹ · wanted frame, all in the snake's frame.
      const parW = sg.par ? segW[sg.par] : _spM2.multiplyMatrices(gInv, sg.bone.parent.matrixWorld);
      sg.bone.matrix.copy(parW).invert().multiply(sg.W);
      sg.bone.matrixWorldNeedsUpdate = true;
    }
    // The centreline in the snake's frame, with its frame at every sample, for
    // the drawn skin: the belly line (depthC) rests on the ground/rock.
    if (!this._cx) { this._cx = new Float32Array((N + 1) * 3); this._fT = new Float32Array((N + 1) * 3); this._fL = new Float32Array((N + 1) * 3); this._fU = new Float32Array((N + 1) * 3); }
    const cx = this._cx, fT = this._fT, fL = this._fL, fU = this._fU, dC = this.depthC;
    for (let i = 0; i <= N; i++) {
      _spV1.set(px[i], this.groundY + py[i] + dC[i] + this.lift[i], pz[i]).applyMatrix4(gInv);
      cx[i * 3] = _spV1.x; cx[i * 3 + 1] = _spV1.y; cx[i * 3 + 2] = _spV1.z;
    }
    for (let i = 0; i <= N; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(N, i + 1) * 3;
      const tt = _spV1.set(cx[a] - cx[b], cx[a + 1] - cx[b + 1], cx[a + 2] - cx[b + 2]).normalize();   // headward
      const ll = _spV2.set(Math.cos(phi[i]), 0, -Math.sin(phi[i])).transformDirection(gInv);
      const uu = _spV3.crossVectors(tt, ll).normalize();
      ll.crossVectors(uu, tt);
      fT[i * 3] = tt.x; fT[i * 3 + 1] = tt.y; fT[i * 3 + 2] = tt.z;
      fL[i * 3] = ll.x; fL[i * 3 + 1] = ll.y; fL[i * 3 + 2] = ll.z;
      fU[i * 3] = uu.x; fU[i * 3 + 1] = uu.y; fU[i * 3 + 2] = uu.z;
    }
    // The face's lateral axis (world), for the tongue's fork wave.
    const fk = Math.round((this.segs[0].sa + this.segs[0].sb) / 2 / ds), fa = phi[fk];
    (this.faceLat || (this.faceLat = new THREE.Vector3())).set(Math.cos(fa), 0, -Math.sin(fa));
    this.model.updateMatrixWorld(true);
  }
  // A point on the body (world), s as a fraction snout → tail, for colliders.
  bodyPoint(frac, out) {
    const k = Math.max(0, Math.min(this.N, Math.round(frac * this.N)));
    return out.set(this.px[k], this.groundY + this.py[k], this.pz[k]);
  }
}

// ---------- The drawn snake ----------
// Lofted along the spine: rings from snout to tail tip with a real head (flat,
// a brow over the eye, a jaw that opens, a forked tongue), one painted skin.
// The skin's u is the angle from the back round to the belly, the same on both
// sides, so there is no seam and the pattern mips away with distance instead
// of flickering; the scales themselves are drawn by the material, where they
// stay sharp at arm's length and fade out before they can shimmer.
const _skKeys = [0, 0.003, 0.010, 0.024, 0.044, 0.057, 0.074, 0.10, 0.20, 0.36, 0.58, 0.77, 0.90, 1];
const _skProf = (vals) => {
  const it = new THREE.CubicInterpolant(new Float32Array(_skKeys), new Float32Array(vals), 1, new Float32Array(1));
  return (f) => it.evaluate(Math.max(0, Math.min(1, f)))[0];
};
// Half-width, height above and depth below the centreline, as fractions of length.
const _skWide = _skProf([0.0004, 0.0056, 0.0092, 0.0128, 0.0182, 0.0176, 0.0124, 0.0118, 0.0150, 0.0190, 0.0184, 0.0126, 0.0072, 0.0006]);
const _skUp   = _skProf([0.0004, 0.0038, 0.0064, 0.0088, 0.0100, 0.0104, 0.0102, 0.0106, 0.0138, 0.0174, 0.0168, 0.0116, 0.0066, 0.0005]);
const _skDown = _skProf([0.0004, 0.0032, 0.0052, 0.0066, 0.0078, 0.0082, 0.0084, 0.0088, 0.0104, 0.0126, 0.0122, 0.0088, 0.0053, 0.0005]);
const _skGirth = (G, f) => 1 + (G - 1) * _spSS(0.085, 0.24, f);     // mass goes on the body, not the head
const SK_JAW = 0.049, SK_LIP = 0.0014;    // the jaw's hinge, and the lip line below the centreline
const SK_HEADV = 0.32;                    // share of the painted skin's length given to the first tenth of the snake
const _skV = (f) => 1 - (f < 0.1 ? f / 0.1 * SK_HEADV : SK_HEADV + (f - 0.1) / 0.9 * (1 - SK_HEADV));
const SK_U = 0.9;                         // u beyond this is the pink of the mouth
const SK_ROWS = 12, SK_COLS = 205;         // scales round half the body, and along it
// Three harmless snakes, each the size its rung needs. The later two are the
// ones people take for an adder and a rattlesnake: that is the lesson. (Told
// apart or not, the thing to do is the same, and it's all the trial asks for:
// watch it, hold still, give it room.)
//   grass — olive, small bars down the flanks, the yellow collar;
//   dice  — grey-brown with a black zigzag down the back;
//   bull  — straw with dark saddles, near black toward the head and tail, a
//           bar through the eye. Rises, hisses and strikes at the air.
const _skinTex = new Map();
function snakeSkinTexture(kind, coat) {
  const low = sceneQuality() === "low", key = kind + (coat ? coat.id : "") + low;
  if (_skinTex.has(key)) return _skinTex.get(key).clone();
  const W = low ? 128 : 256, H = low ? 512 : 1024;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), img = g.createImageData(W, H), D = img.data;
  const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const [back, flank] = (kind === "dice" ? [0x6d6650, 0x8d8468] : kind === "bull" ? [0x9a835a, 0xa8956c] : ({
    olive: [0x5f6445, 0x84856a], bronze: [0x6f5d40, 0x8f7c5a], slate: [0x5d645f, 0x7f857c], sand: [0x837351, 0x9f9270],
  }[coat && coat.id] || [0x5f6445, 0x84856a])).map(rgb);
  const belly = rgb(kind === "bull" ? 0xc4b48a : 0xbdb698), black = rgb(kind === "bull" ? 0x1f1812 : 0x17160f), brown = rgb(0x4a3421), yellow = rgb(0xc9a94c), pink = rgb(0xb0726c);
  const ss = _spSS, abs = Math.abs;
  const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const mix = (o, b, k) => { o[0] += (b[0] - o[0]) * k; o[1] += (b[1] - o[1]) * k; o[2] += (b[2] - o[2]) * k; };
  const o = [0, 0, 0], q = [0, 0, 0], ink = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    const v = y / H, f = v < SK_HEADV ? v / SK_HEADV * 0.1 : 0.1 + (v - SK_HEADV) / (1 - SK_HEADV) * 0.9;
    const body = ss(0.085, 0.12, f), fade = 1 - 0.4 * ss(0.7, 1, f);
    for (let x = 0; x < W; x++) {
      const u = x / W / SK_U, i = (y * W + x) * 4;
      if (u > 1.01) { D[i] = pink[0]; D[i + 1] = pink[1]; D[i + 2] = pink[2]; D[i + 3] = 255; continue; }
      o[0] = back[0]; o[1] = back[1]; o[2] = back[2];
      mix(o, flank, ss(0.15, 0.6, u));
      // Uneven, the way a skin is: flecks and slow drifts of tone.
      const m = 0.93 + 0.14 * hash(Math.floor(f * 300) * 3.1 + Math.floor(u * 18) * 7.7) + 0.10 * Math.sin(f * 41 + u * 5); o[0] *= m; o[1] *= m; o[2] *= m;
      if (kind === "grass") {
        const bar = f / 0.027, bi = Math.floor(bar), bf = bar - bi;
        if (f > 0.11) {
          const half = 0.08 + 0.07 * hash(bi);
          mix(o, black, 0.88 * fade * (1 - ss(half, half + 0.10, abs(bf - 0.5))) * ss(0.36 + 0.08 * hash(bi + 9), 0.46, u) * (1 - ss(0.70, 0.76, u)));
          const sf = f / 0.0135, si = Math.floor(sf), d = Math.hypot((sf - si - 0.5) * 1.1, (u - (si % 2 ? 0.13 : 0.24)) * 11);
          mix(o, black, 0.72 * fade * (1 - ss(0.22, 0.42, d)));
        }
      } else if (kind === "dice") {
        // The zigzag: bars either side of the back, half a step out of phase,
        // joined along the spine; dark rings with pale hearts below it.
        const p = f / 0.036, zi = Math.floor(p), zf = p - zi, w = 0.5 + 0.5 * Math.cos((zf - 0.5) * 6.283);
        const edge = 0.10 + 0.25 * w * (0.85 + 0.3 * hash(zi));
        mix(o, black, 0.90 * body * (1 - ss(edge - 0.03, edge + 0.02, u)));
        const r = f / 0.036 + 0.5, ri = Math.floor(r), d = Math.hypot((r - ri - 0.5) * 1.5, (u - 0.57) * 5.2) * (0.9 + 0.3 * hash(ri + 4));
        mix(o, black, 0.80 * body * (1 - ss(0.44, 0.56, d)) * (1 - ss(0.72, 0.77, u)));
        mix(o, flank, 0.85 * body * (1 - ss(0.16, 0.26, d)));
      } else {
        // Saddles: square-shouldered, closest and blackest at the two ends.
        const n = 40, p = f * n, si = Math.floor(p), sf = p - si, ends = Math.max(1 - ss(0.14, 0.34, f), ss(0.74, 0.9, f));
        ink[0] = brown[0]; ink[1] = brown[1]; ink[2] = brown[2]; mix(ink, black, 0.25 + 0.75 * ends);
        const wob = 0.03 * Math.sin(u * 30 + si * 5), half = (0.27 + 0.06 * hash(si) + 0.05 * ends) * (1 - 0.5 * ss(0.22, 0.42, u)) + wob;
        const hole = 0.20 * (1 - ends) * (1 - ss(0.0, 0.16, abs(sf - 0.5))) * (1 - ss(0.0, 0.2, u));
        mix(o, ink, (0.93 - hole) * body * (1 - ss(half - 0.02, half + 0.05, abs(sf - 0.5))) * (1 - ss(0.34, 0.42, u)));
        for (let k = 0; k < 2; k++) { const r = p + 0.5 * (1 - k), ri = Math.floor(r), d = Math.hypot((r - ri - 0.5) * (k ? 2.4 : 2.0), (u - (k ? 0.68 : 0.52)) * (k ? 9 : 7)) * (0.85 + 0.4 * hash(ri * 3 + k)); mix(o, ink, 0.85 * body * (1 - ss(0.42, 0.56, d))); }
        // Every scale of the pale ground is tipped with brown.
        const a = u * 9, ai = Math.floor(a), l = f * 150 + (ai % 2) * 0.5; mix(o, brown, 0.20 * body * ss(0.1, 0.5, l - Math.floor(l)) * (1 - ss(0.74, 0.78, u)));
      }
      // On the low tier the scales are part of the paint: rows along the
      // body, staggered, darker where they overlap.
      if (low && u < 0.74 && f > 0.055) { const a = u * 11, ai = Math.floor(a), l = f * 150 + (ai % 2) * 0.5, dx = abs(a - ai - 0.5), dy = abs(l - Math.floor(l) - 0.5), k = 1 - 0.30 * ss(0.34, 0.52, dx * 0.62 + dy * 0.62) + 0.10 * (1 - ss(0.0, 0.14, dx)); o[0] *= k; o[1] *= k; o[2] *= k; }
      // The belly: pale shields, checkered black.
      const bk = ss(0.74, 0.80, u);
      if (bk > 0) {
        const vi = Math.floor(f * 93), vf = f * 93 - vi;
        q[0] = belly[0]; q[1] = belly[1]; q[2] = belly[2];
        if (f > 0.12 && hash(vi * 1.7 + Math.floor(u * 9) * 3.1) < (kind === "bull" ? 0.28 : 0.45)) mix(q, black, 0.7);
        const e = 1 - 0.30 * ss(0.38, 0.5, abs(vf - 0.5)) * ss(0.055, 0.07, f); q[0] *= e; q[1] *= e; q[2] *= e;
        mix(o, q, bk);
      }
      if (kind === "grass") {
        // The collar that names it: yellow crescents, then black ones.
        const cen = 0.071 + 0.004 * Math.cos(u * 5);
        mix(o, yellow, 0.95 * (1 - ss(0.0075, 0.0095, abs(f - cen))) * ss(0.10, 0.2, u) * (1 - ss(0.80, 0.9, u)));
        mix(o, black, 0.94 * (1 - ss(0.0085, 0.012, abs(f - cen - 0.018))) * ss(0.03, 0.10, u) * (1 - ss(0.64, 0.74, u)));
      } else if (kind === "dice") {
        // Two dark chevrons on the nape, pointing at the head.
        for (const k of [0.058, 0.080]) mix(o, black, 0.88 * (1 - ss(0.0045, 0.0075, abs(f - k - u * 0.030))) * (1 - ss(0.40, 0.5, u)));
      }
      if (f < 0.062) {
        // Head: large plates above with fine dark seams, pale lip scales below.
        const top = 1 - ss(0.44, 0.5, u), seam = (k, w) => 1 - ss(w * 0.4, w, abs(k));
        let e = 0.88 + 0.10 * hash(Math.floor(f / 0.0125) + (u < 0.2 ? 0 : 5));
        const line = Math.max(seam(u - 0.215 - 0.05 * Math.sin(f * 160), 0.022) * ss(0.012, 0.02, f), seam(f - 0.0135 - u * 0.004, 0.0011), seam(f - 0.030 + u * 0.006, 0.0011), seam(u, 0.02) * ss(0.030, 0.034, f));
        e *= 1 - 0.45 * line * top; o[0] *= e; o[1] *= e; o[2] *= e;
        const lip = ss(0.47, 0.52, u) * (1 - ss(0.062, 0.066, f));
        q[0] = belly[0]; q[1] = belly[1]; q[2] = belly[2];
        mix(q, black, 0.8 * (1 - ss(0.0006, 0.0014, abs(((f + 0.002) % 0.0088) - 0.0044))) * (1 - ss(0.62, 0.7, u)));
        mix(o, q, lip * (kind === "bull" ? 0.85 : 1));
        if (kind !== "grass") {
          // The mask: a bar over the crown in front of the eyes and one from
          // the eye down to the corner of the jaw.
          mix(o, black, 0.80 * (1 - ss(0.0016, 0.0032, abs(f - 0.0165 - (0.4 - u) * 0.006))) * (1 - ss(0.42, 0.5, u)));
          mix(o, black, 0.88 * (1 - ss(0.028, 0.05, abs(u - 0.40 - (f - 0.0225) * 6.0))) * ss(0.020, 0.0245, f) * (1 - ss(0.050, 0.056, f)));
        }
      }
      D[i] = o[0]; D[i + 1] = o[1]; D[i + 2] = o[2]; D[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = texAniso() * 2;
  _skinTex.set(key, tx);
  return tx.clone();
}
// Round pupils: all three are snakes that hunt by day.
function snakeEyeTexture(kind) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), [out, iris, pr] = kind === "bull" ? ["#5a3a14", "#9a6a24", 14.5] : kind === "dice" ? ["#7a4a18", "#b87a2c", 15] : ["#8a6620", "#c29a3c", 16];
  for (const [r, col] of [[46, "#0c0a07"], [27, out], [23, iris], [pr, "#060505"]]) { g.fillStyle = col; g.beginPath(); g.arc(32, 32, r, 0, 6.29); g.fill(); }
  g.fillStyle = "rgba(20,12,4,.35)"; for (let k = 0; k < 26; k++) { const a = Math.random() * 6.29, r = pr + Math.random() * 9; g.beginPath(); g.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 1.3, 0, 6.29); g.fill(); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
}
// Keeled, overlapping scales, drawn from the skin's own coordinates: each one
// takes a single colour from the pattern (so the saddles have a scale's edge,
// as they do), lifts toward its tip, carries a ridge down its middle and is
// dark where the next one slides under it. Belly shields run straight across.
function scaleSkin(mat, low, wet) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = "attribute float aOcc;\nvarying float vOcc;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vOcc = aOcc;");
    sh.fragmentShader = "varying float vOcc;\n" + sh.fragmentShader;
    if (low) { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.rgb *= vOcc;"); return; }
    sh.fragmentShader = "float scFil = 0.0, scTone = 0.5; vec2 scG = vec2(0.0), scQ = vec2(0.0); float scBelly = 0.0;\n" + sh.fragmentShader
      .replace("#include <map_fragment>", `
      {
        float u = vMapUv.x / ${SK_U.toFixed(3)}, w = 1.0 - vMapUv.y, f = w < ${SK_HEADV} ? w / ${SK_HEADV} * 0.1 : 0.1 + (w - ${SK_HEADV}) / ${(1 - SK_HEADV).toFixed(3)} * 0.9;
        scQ = vec2(u * ${SK_ROWS.toFixed(1)}, f * ${SK_COLS.toFixed(1)});
        vec2 q = vec2(scQ.x + scQ.y, scQ.x - scQ.y), id = floor(q), fr = fract(q), px = fwidth(scQ);
        float neck = smoothstep(0.050, 0.064, f); scBelly = smoothstep(0.765, 0.79, u) * step(u, 1.0);
        scFil = (1.0 - smoothstep(0.28, 0.80, px.x + px.y)) * neck * step(u, 1.0);
        float x = fr.x + fr.y - 1.0, y = fr.x - fr.y, e = 1.0 - abs(x) - abs(y), keel = exp(-x * x * 34.0);
        vec2 c = vec2(abs(id.x + id.y + 1.0), id.x - id.y) * 0.5; float cf = c.y / ${SK_COLS.toFixed(1)}, cw = cf < 0.1 ? cf * 10.0 * ${SK_HEADV} : ${SK_HEADV} + (cf - 0.1) / 0.9 * ${(1 - SK_HEADV).toFixed(3)};
        vec2 cuv = vec2(c.x / ${SK_ROWS.toFixed(1)} * ${SK_U.toFixed(3)}, 1.0 - cw);
        vec4 plain = texture2D(map, vMapUv), one = textureGrad(map, cuv, dFdx(vMapUv), dFdy(vMapUv));
        float k = scFil * (1.0 - scBelly);
        diffuseColor *= mix(plain, one, k * 0.85);
        scTone = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
        float under = smoothstep(0.0, 0.34, e + 0.10 * y);
        diffuseColor.rgb *= mix(1.0, (0.40 + 0.60 * under) * (0.86 + 0.28 * scTone) * (1.0 + 0.16 * keel * smoothstep(-0.6, 0.4, y)) * 1.10, k);
        // Height falls to the scale beneath at the tip's edge; the gradient is
        // per scale, turned into a slope on the real surface further down.
        scG = vec2(-x * 1.1 - x * 34.0 * 0.075 * keel, 0.42) * 2.0 * k;
        float sb = f * 93.0, sf2 = fract(sb), bf = (1.0 - smoothstep(0.4, 1.2, fwidth(sb))) * neck * scBelly;
        diffuseColor.rgb *= 1.0 - 0.45 * bf * smoothstep(0.80, 0.98, sf2); scG.y += bf * (0.35 - 1.6 * smoothstep(0.80, 0.98, sf2));
        diffuseColor.rgb *= vOcc;
      }`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = roughness * mix(1.0, 0.86 + 0.30 * scTone, scFil) * mix(1.0, 0.8, scBelly);`)
      .replace("#include <normal_fragment_maps>", `
      if (scFil > 0.01) {
        vec3 P = -vViewPosition, dx = dFdx(P), dy = dFdy(P), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
        vec2 qx = dFdx(scQ), qy = dFdy(scQ);
        vec3 ga = r1 * qx.x + r2 * qy.x, gb = r1 * qx.y + r2 * qy.y;
        vec3 sg = (ga * scG.x + gb * scG.y) * sign(det) / max(abs(det), 1e-9) * 0.0009;
        sg *= min(1.0, 0.9 / max(length(sg), 1e-4));
        normal = normalize(normal - sg);
      }`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      { float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); vec3 film = 0.62 + 0.38 * cos(6.2832 * (nv * 1.3 + vec3(0.02, 0.36, 0.68)));
        reflectedLight.directSpecular *= mix(vec3(1.0), film * 1.35, 0.42); reflectedLight.indirectSpecular *= mix(vec3(1.0), film * 1.35, 0.30) * (0.35 + 0.65 * vOcc); }`);
  };
  mat.customProgramCacheKey = () => `snakeSkin${low}${wet ? 1 : 0}`;
}

class SnakeSkin {
  constructor(spine) {
    this.sp = spine;
    const TIER = sceneQuality(), low = TIER === "low", kind = spine.kind;
    const L = spine.L, SIDES = low ? 14 : TIER === "medium" ? 18 : 24, wide = spine.wide, upF = spine.up, dnF = spine.down;
    // Rings: close together over the head, then evenly down the body.
    const at = [], NH = low ? 16 : 24;
    for (let k = 0; k <= NH; k++) at.push(0.08 * Math.pow(k / NH, 1.6));
    const NB = low ? 56 : TIER === "medium" ? 84 : 116;
    for (let k = 1; k <= NB; k++) at.push(0.08 + 0.92 * k / NB);
    const ringAt = (f, th, jaw) => {      // offset across the body and its normal, at angle th from the back
      const w = wide(f) * L * (jaw ? 0.96 : 1), up = upF(f) * L, dn = dnF(f) * L;
      const s = Math.sin(th), c = Math.cos(th);
      let x = w * s, y = c >= 0 ? up * c : -dn * Math.pow(-c, 0.62);
      const h = 0.004, sl = ((wide(f + h) - wide(f - h)) * s * s + (upF(f + h) - upF(f - h)) * c * c) / (Math.min(1, f + h) - Math.max(0, f - h));
      let nl = s / w, nu = c / (c >= 0 ? up : dn); const n = Math.hypot(nl, nu) || 1; nl /= n; nu /= n;
      // The brow: a shelf over the eye, which is most of why a snake looks at
      // you the way it does; and a flat crown between the two.
      if (!jaw && f < 0.06) {
        const tb = Math.min(th, 6.28319 - th), b = Math.exp(-(((f - 0.0215) / 0.0068) ** 2)) * Math.exp(-(((tb - 0.92) / 0.26) ** 2));
        x += Math.sign(s) * b * 0.0021 * L; y += b * 0.0010 * L;
        const flat = _spSS(0.006, 0.016, f) * (1 - _spSS(0.046, 0.06, f)) * Math.max(0, 1 - tb / 0.75); y -= flat * up * 0.13;
      }
      // The mouth: above it the head is cut flat at the lip, below it the jaw is.
      const lip = -SK_LIP * L * Math.min(1, f / 0.006);
      if (jaw) { if (y > lip - 0.0004 * L) { y = lip - 0.0004 * L; nl *= 0.3; nu = 1; } }
      else if (f < SK_JAW + 0.012) {
        const k = _spSS(SK_JAW - 0.004, SK_JAW + 0.012, f), y2 = Math.max(y, lip);
        if (y2 > y) { nu = nu * k - (1 - k); nl *= 0.4 + 0.6 * k; }
        y = y2 + (y - y2) * k;
      }
      const m = Math.hypot(nl, nu, sl) || 1;
      return [x, y, nl / m, nu / m, sl / m];
    };
    const mk = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute("aOcc", new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); return g; };
    // (wound outward: it was the other way round, and what you saw of the snake
    // was the inside of its far wall, belly shields up)
    const skinIndex = (rings) => { const I = []; for (let k = 0; k < rings - 1; k++) for (let j = 0; j < SIDES; j++) { const a = k * SIDES + j, b = k * SIDES + (j + 1) % SIDES, c = a + SIDES, d = b + SIDES; I.push(a, b, c, b, d, c); } return I; };
    // ---- body and upper head: offsets now, placed along the curve every frame ----
    const nV = at.length * SIDES;
    this.n = nV; this.arc = new Float32Array(nV); this.off = new Float32Array(nV * 5); this.swell = new Float32Array(nV); this.hood = new Float32Array(nV);
    const geo = mk(nV), uv = geo.attributes.uv;
    at.forEach((f, k) => { for (let j = 0; j < SIDES; j++) {
      const i = k * SIDES + j, th = j / SIDES * Math.PI * 2;
      this.arc[i] = f * L; this.off.set(ringAt(f, th, false), i * 5);
      this.swell[i] = 0.055 * _spSS(0.12, 0.25, f) * (1 - _spSS(0.45, 0.62, f));
      this.hood[i] = _spSS(0.014, 0.040, f) * (1 - _spSS(0.085, 0.19, f));
      uv.setXY(i, (th <= Math.PI ? th : 2 * Math.PI - th) / Math.PI * SK_U, _skV(f));
    } });
    geo.setIndex(skinIndex(at.length));
    for (const k of ["position", "normal", "aOcc"]) geo.attributes[k].setUsage(THREE.DynamicDrawUsage);
    geo.boundingBox = new THREE.Box3(); geo.boundingSphere = new THREE.Sphere();
    const mat = new THREE.MeshStandardMaterial({ map: snakeSkinTexture(kind, coatFor("snake", SNAKE_COATS)), roughness: spine.wet ? 0.36 : 0.46, metalness: 0, envMapIntensity: 0.8 });
    scaleSkin(mat, low, spine.wet);
    const add = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; spine.snake.add(o); return o; };
    this.body = add(geo, mat); this.body.name = "snakeBody";
    // ---- rigid head parts, in the face's frame: x left, y up, z forward, origin at the jaw's hinge ----
    const zAt = (f) => (SK_JAW - f) * L;
    const lipY = -SK_LIP * L;
    const jr = [0.002, 0.005, 0.010, 0.018, 0.028, 0.038, 0.048, 0.056];
    const floor = (y, up, s) => {        // the pink inside of the mouth, above or below the gap
      const g = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2 * up); g.scale(wide(0.030) * L * 0.62 * s, 1, SK_JAW * L * 0.38); g.translate(0, y, SK_JAW * L * 0.44);
      const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.965, 0.5); g.setAttribute("aOcc", new THREE.BufferAttribute(new Float32Array(u.count).fill(0.7), 1)); return g;
    };
    const jg = mk(jr.length * SIDES);
    jr.forEach((f, k) => { for (let j = 0; j < SIDES; j++) {
      const i = k * SIDES + j, th = j / SIDES * Math.PI * 2, q = ringAt(f, th, true);
      jg.attributes.position.setXYZ(i, q[0], q[1], zAt(f)); jg.attributes.normal.setXYZ(i, q[2], q[3], q[4]);
      // (the seams between the lip scales stop at the lip: inside it is bare)
      const tb = (th <= Math.PI ? th : 2 * Math.PI - th) / Math.PI; jg.attributes.aOcc.setX(i, tb < 0.5 ? 0.42 : 1); jg.attributes.uv.setXY(i, (tb < 0.5 ? 0.56 + (0.5 - tb) * 0.9 : Math.max(0.56, tb)) * SK_U, _skV(f));
    } });
    jg.setIndex(skinIndex(jr.length));
    this.jaw = add(mergeGeometries([jg, floor(lipY - 0.0002 * L, 1, 1.12)]), mat);
    this._jawX = Array.from({ length: this.jaw.geometry.attributes.position.count }, (_, i) => this.jaw.geometry.attributes.position.getX(i)); this._jawHood = 0;
    this.palate = add(floor(lipY - 0.0003 * L, -1, 1.12), mat); this.palate.visible = false;
    const eyes = [-1, 1].map((sd) => {
      const r = 0.0041 * L, g = new THREE.SphereGeometry(r, 16, 12), p = g.attributes.position, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 - sd * p.getZ(i) / r * 0.5, 0.5 + p.getY(i) / r * 0.5);
      return g.translate(sd * wide(0.0225) * L * 0.76, upF(0.0225) * L * 0.36, zAt(0.0225));
    });
    this.eyes = add(mergeGeometries(eyes), new THREE.MeshStandardMaterial({ map: snakeEyeTexture(kind), roughness: 0.07, envMapIntensity: 1.3 }));
    // The tongue: a flat ribbon that splits, sliding out through the lip notch.
    const T = this.tongueLen = 0.046 * L, tw = 0.0011 * L, P = [], I = [];
    const strip = (pts) => pts.forEach(([x, z, w], k) => { P.push(x - w, 0, z, x + w, 0, z); if (k) { const b = P.length / 3; I.push(b - 4, b - 3, b - 2, b - 3, b - 1, b - 2); } });
    strip([[0, 0, tw * 1.2], [0, T * 0.62, tw]]);
    for (const sd of [-1, 1]) strip([[sd * tw * 0.4, T * 0.60, tw * 0.6], [sd * tw * 2.0, T * 0.82, tw * 0.45], [sd * tw * 3.8, T, tw * 0.12]]);
    const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); tg.setIndex(I); tg.computeVertexNormals();
    this.tongue = add(tg, new THREE.MeshStandardMaterial({ color: 0x2a0d10, roughness: 0.35, side: THREE.DoubleSide }));
    this.rigid = [this.jaw, this.palate, this.eyes, this.tongue];
    this.rigid.forEach((o) => { o.matrixAutoUpdate = false; });
    this.lipY = lipY; this.zSnout = zAt(0);
    this._H = new THREE.Matrix4(); this._R = new THREE.Matrix4();
    // ---- the dark under it ---- a strip on the ground along the belly line:
    // what makes it lie IN the place on every tier, sun or no sun.
    {
      const N = spine.N, A = 5, cg = new THREE.BufferGeometry(), I2 = [];
      cg.setAttribute("position", new THREE.BufferAttribute(new Float32Array((N + 1) * A * 3), 3).setUsage(THREE.DynamicDrawUsage));
      cg.setAttribute("color", new THREE.BufferAttribute(new Float32Array((N + 1) * A * 4), 4).setUsage(THREE.DynamicDrawUsage));
      for (let i = 0; i < N; i++) for (let j = 0; j < A - 1; j++) { const a = i * A + j, b = a + A; I2.push(a, a + 1, b, a + 1, b + 1, b); }
      cg.setIndex(I2);
      this.under = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: 0x000000, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
      Object.assign(this.under.userData, { noCollide: true, noPick: true, ssaoSkip: true }); this.under.frustumCulled = false; this.under.renderOrder = 1;
      spine.snake.add(this.under);
    }
  }
  // breath −1…1 · jaw 0 shut…1 gaping · tongue 0 in…1 out · wave: the fork's
  // flutter · hood 0…1: a threatened snake spreads its jaw and flattens its neck
  update(breath, jaw, tongue, wave, hood = 0) {
    const sp = this.sp, cx = sp._cx, fT = sp._fT, fL = sp._fL, fU = sp._fU, N = sp.N, ds = sp.ds;
    if (!cx) return;
    const at = this.body.geometry.attributes, pa = at.position, na = at.normal, oa = at.aOcc, P = pa.array, NR = na.array, OC = oa.array, O = this.off, G = sp.gy, base = sp.groundY - sp.snake.position.y;
    const lerp = (A, a, f) => A[a] + (A[a + 3] - A[a]) * f;
    // The skull is bone, one rigid piece: its frame at the jaw's hinge. (Laid
    // along the curve like the body, it bent when the head swung, and slid off
    // its own eyes and jaw.)
    const hk = SK_JAW * N, h0 = Math.floor(hk), ha = h0 * 3, b = 3;
    _spV1.set(fL[b], fL[b + 1], fL[b + 2]); _spV2.set(fU[b], fU[b + 1], fU[b + 2]); _spV3.set(fT[b], fT[b + 1], fT[b + 2]);
    const H = this._H.makeBasis(_spV1, _spV2, _spV3).setPosition(lerp(cx, ha, hk - h0), lerp(cx, ha + 1, hk - h0), lerp(cx, ha + 2, hk - h0)).elements, Ln = N * ds;
    for (let i = 0; i < this.n; i++) {
      const kk = Math.min(N - 1e-4, this.arc[i] / ds), i0 = Math.floor(kk), f = kk - i0, q = i * 5, hd = this.hood[i] * hood, sw = 1 + this.swell[i] * breath;
      const ox = O[q] * sw * (1 + 0.34 * hd), oy = O[q + 1] * (0.5 + 0.5 * sw) * (1 - 0.16 * hd), rig = 1 - _spSS(SK_JAW * 0.9, 0.075, this.arc[i] / Ln);
      for (let e = 0; e < 3; e++) {
        const a = i0 * 3 + e, l = lerp(fL, a, f), u = lerp(fU, a, f);
        P[i * 3 + e] = lerp(cx, a, f) + l * ox + u * oy;
        NR[i * 3 + e] = l * O[q + 2] + u * O[q + 3] + lerp(fT, a, f) * O[q + 4];
        if (rig > 0) {
          P[i * 3 + e] += (H[12 + e] + H[e] * ox + H[4 + e] * oy + H[8 + e] * (SK_JAW * Ln - this.arc[i]) - P[i * 3 + e]) * rig;
          NR[i * 3 + e] += (H[e] * O[q + 2] + H[4 + e] * O[q + 3] + H[8 + e] * O[q + 4] - NR[i * 3 + e]) * rig;
        }
      }
      // Near the ground, or tucked against another coil, no sky reaches it.
      const h = P[i * 3 + 1] - base - (G[i0] + (G[i0 + 1] - G[i0]) * f), cr = sp.crowd[i0];
      OC[i] = (1 - 0.62 * Math.exp(-Math.max(0, h) / (sp.R * 0.42))) * (1 - cr * 0.55 * Math.min(1, Math.max(0, 1 - NR[i * 3 + 1] * 1.5)));
    }
    pa.needsUpdate = na.needsUpdate = oa.needsUpdate = true;
    const g = this.body.geometry; g.boundingBox.setFromBufferAttribute(pa); g.boundingBox.getBoundingSphere(g.boundingSphere);
    this.eyes.matrix.copy(this._H); this.palate.matrix.copy(this._H);
    this.palate.visible = jaw > 0.03;
    this.jaw.matrix.copy(this._H).multiply(this._R.makeRotationX(jaw * 0.62));
    if (Math.abs(hood - this._jawHood) > 0.004) {      // spread, ring by ring, exactly as wide as the head above it
      const jp = this.jaw.geometry.attributes.position; this._jawHood = hood;
      for (let i = 0; i < jp.count; i++) jp.setX(i, this._jawX[i] * (1 + 0.34 * hood * _spSS(0.014, 0.040, SK_JAW - jp.getZ(i) / Ln)));
      jp.needsUpdate = true;
    }
    this.tongue.visible = tongue > 0.02;
    if (this.tongue.visible) this.tongue.matrix.copy(this._H).multiply(this._R.makeRotationX(0.16 - wave * 0.34).setPosition(0, this.lipY * 0.9, this.zSnout - this.tongueLen * (1 - tongue)));
    for (const o of this.rigid) o.matrixWorldNeedsUpdate = true;
    // The strip under the belly, in the snake's frame, on whatever it lies on.
    const ua = this.under.geometry.attributes, U = ua.position.array, C = ua.color.array, gl = sp.groundLift;
    for (let i = 0; i <= N; i++) {
      const w = sp.wC[i], lx = Math.cos(sp.phi[i]), lz = -Math.sin(sp.phi[i]), k = Math.exp(-(sp.py[i] + sp.stk[i]) / 0.045) * Math.min(1, w / 0.012);
      for (let j = 0; j < 5; j++) {
        const s = (j - 2) * w * 0.85, x = sp.px[i] + lx * s, z = sp.pz[i] + lz * s, q = i * 5 + j;
        _spV1.set(x, sp.groundY + (gl ? gl(x, z) : 0) + 0.004, z).applyMatrix4(sp.gInv);
        U[q * 3] = _spV1.x; U[q * 3 + 1] = _spV1.y; U[q * 3 + 2] = _spV1.z;
        C[q * 4 + 3] = k * (j === 2 ? 0.86 : j % 2 ? 0.62 : 0);
      }
    }
    ua.position.needsUpdate = ua.color.needsUpdate = true;
  }
}

// ---------- Procedural snake "alive" layer ----------
// Runs AFTER the mixer writes each clip pose (the scene owns locomotion + the
// behaviour brain; this owns the body, the tongue flick, the jaw and the
// rear). The body is the SnakeSpine above when it took the rig (lying,
// gliding, rearing, striking); otherwise the old additive deltas over the
// upright clip pose. Owns the SOLE mixer.update. Mirrors SpiderController's
// _poseYOff discipline.
class SnakeController {
  constructor(snake, scene, camera) {
    this.snake = snake; this.scene = scene; this.camera = camera;
    this.parts = snake.userData.parts;
    this.baseY = snake.position.y;
    this.height = (this.parts && this.parts.height) || 0.6;
    this.span = (this.parts && this.parts.span) || 0.6;
    this._slitherPhase = 0; this._breathPhase = 0;
    this.slitherAmt = 0.35; this._slitherAmtSm = 0; this._slitherSpeed = 0;
    this.rearTarget = 0; this._rear = 0;
    // Rear pitch per bone, radians at full rear, about the snake's x axis
    // (negative = up/back). The pack's Idle is ALREADY a fully upright cobra
    // S, so no chest/neck pitch can make it taller — both directions lower
    // the head (measured). What reads as "it lifts its head and holds your
    // eye" is the face drawing back and tilting up at you: at rung 4 this set
    // raises the snout 11 cm, draws it back 11 cm and tilts the face 19° up,
    // eyes level (the old −0.16/−0.30/+0.22 dropped the eyes 11 cm).
    this.rearK = { chest: 0, neck: -0.20, head: -0.15 };
    this.jawTarget = 0; this._jaw = 0;
    this._tongueT = -1; this._tongueNext = 1.5; this._tongueFast = false;
    this._tickEcho = null;    // the flick's second dry tick, fired from the update (no stray timer)
    this._poseYOff = 0; this._rig = null; this._needsGround = false;
    this.surfY = 0;   // scene-fed surface lift (riding up onto the basking rock)
    // Post-mixer head tracking (scene computes/smooths the yaw/pitch and hands
    // them over; applied HERE, inside the additive-layer safety net — the scene
    // used to += the neck/head bones directly, outside any protection).
    this.headYaw = 0; this.headPitch = 0;
    // The lying body (SnakeSpine). Scene-fed: the behaviour state, the
    // steering lead, the strike's S-coil and lunge extension, and the ground
    // under each stretch of body (the basking rock).
    this._spine = null;
    this.state = "bask"; this.steer = 0; this.strikeCoil = 0; this.strikeExt = 0; this._coil = 0;
    this.groundLift = null;
    this.jawRest = 0.4;       // radians the jaw closes from the pack's resting gape
    this.suspend = true;
    this._q1 = new THREE.Quaternion(); this._q2 = new THREE.Quaternion();
    this._v1 = new THREE.Vector3(); this._v2 = new THREE.Vector3(); this._s = new THREE.Vector3();
    this._m1 = new THREE.Matrix4();
    this._hp0 = new THREE.Vector3(); this._hq0 = new THREE.Quaternion();
    this._mp0 = new THREE.Vector3(); this._mq0 = new THREE.Quaternion();
  }
  setRear(r) { this.rearTarget = Math.max(0, Math.min(1, r)); }
  setJaw(j) { this.jawTarget = Math.max(0, Math.min(1, j)); }
  setSlither(a) { this.slitherAmt = Math.max(0, Math.min(1.4, a)); }
  requestTongueFlick(fast) { if (this._tongueT < 0) this._tongueNext = 0; this._tongueFast = !!fast; }
  // Lay the body down: size the model by its LENGTH (snout to tail tip along
  // the centreline) and hand the body bones to the spine. Falls back to the
  // clip pose if the rig isn't the one this was built for.
  initSpine(len, look) {
    try {
      const sp = new SnakeSpine(this.snake, this.parts.model, look);
      if (sp.fitLength(len)) { this._spine = sp; this.baseY = -1; this._needsGround = false; }
    } catch (e) { console.warn("[snakes] spine:", e); this._spine = null; }
    return this._spine;
  }
  // Rotate `bone` by `angle` about a WORLD axis, through its pivot.
  _rotWorld(bone, axis, angle) {
    if (!bone || !angle) return;
    bone.getWorldQuaternion(this._q1);
    this._v1.copy(axis).applyQuaternion(this._q1.invert()).normalize();
    this._q2.setFromAxisAngle(this._v1, angle);
    bone.quaternion.multiply(this._q2);
  }
  update(t, d) {
    const p = this.parts;
    if (!p || !p.mixer) return;
    // Zero-dt frames must skip entirely: the mixer may not re-write the clip
    // pose, but the additive layer would still stack — same ratchet the dog
    // scene shook from (see DogController.update).
    if (d != null && d < 0.0015) return;
    p.mixer.update(d);
    if (this.suspend) return;
    this._bodyLife(t, d);
  }
  // Rotate `bone` by `angle` about an axis in the SNAKE's own frame (x = its
  // left, y = up, z = forward), through the bone's pivot. Snake.glb's bones
  // are heavily pre-rotated, so a raw Euler channel means something different
  // on every bone: `.y` on Tail…Tail3 is the bone's own long axis (the slither
  // TWISTED the tail in place instead of bending it), and head tracking
  // through `.y` tilted the skull sideways about (−0.46, −0.28, −0.84) instead
  // of turning it. Same method as DogController._rotDog.
  _rotSnake(bone, ax, ay, az, angle) {
    if (!bone || !angle) return;
    const q = this._q1, qs = this._q2;
    bone.getWorldQuaternion(q);
    this.snake.getWorldQuaternion(qs);
    q.premultiply(qs.invert()).invert();          // snake frame → bone local
    this._v1.set(ax, ay, az).applyQuaternion(q).normalize();
    qs.setFromAxisAngle(this._v1, angle);
    bone.quaternion.multiply(qs);
  }
  _bodyLife(t, d) {
    const model = this.parts.model;
    if (!model) return;
    if (!this._rig) {
      const find = (n) => { let r = null; model.traverse(o => { if (!r && o.isBone && o.name === n) r = o; }); return r; };
      this._rig = {
        body: find("Body"), chest: find("Chest"), neck: find("Neck"), head: find("Head"),
        tail: [find("Tail"), find("Tail1"), find("Tail2"), find("Tail3")].filter(Boolean),
        mouth: find("Mouth"), lowerMouth: find("LowerMouth"),
        tongue: [find("Tongue1"), find("Tongue2"), find("Tongue3")].filter(Boolean),
      };
    }
    const rig = this._rig;
    // ---- Additive-layer safety net (see DogController._bodyLife) ----
    // three.js PropertyMixer skips re-writing bones on flat keyframe spans,
    // so "read pose, ADD delta" compounds on those frames. Restore the clean
    // pre-delta base when the mixer skipped a bone; re-capture when it wrote.
    if (!this._lifeBones) {
      const set = new Set();
      [rig.body, rig.chest, rig.neck, rig.head, ...rig.tail,
       rig.mouth, rig.lowerMouth, ...rig.tongue]
        .forEach(b => { if (b) set.add(b); });
      this._lifeBones = [...set].map(b => ({ b, base: { x: b.rotation.x, y: b.rotation.y, z: b.rotation.z }, fin: { x: NaN, y: NaN, z: NaN } }));
      // POSITIONS too, for the two bones this layer now moves (Mouth follows
      // the head; Tongue1 slides out of the lip notch) — same restore/capture.
      this._posNets = [rig.mouth, rig.tongue[0]].filter(Boolean)
        .map(b => ({ b, base: b.position.clone(), fin: new THREE.Vector3(NaN, NaN, NaN) }));
    }
    for (const r of this._lifeBones) {
      const rot = r.b.rotation;
      if (rot.x === r.fin.x && rot.y === r.fin.y && rot.z === r.fin.z) {
        rot.set(r.base.x, r.base.y, r.base.z);
      } else {
        r.base.x = rot.x; r.base.y = rot.y; r.base.z = rot.z;
      }
    }
    for (const r of this._posNets) {
      if (r.b.position.equals(r.fin)) r.b.position.copy(r.base); else r.base.copy(r.b.position);
    }
    const poseYPrev = this._poseYOff || 0;
    this._poseYOff = 0;

    // Smoothed drives, shared by the spine and the clip-pose fallback.
    this._rear += (this.rearTarget - this._rear) * Math.min(1, d * 4);
    this._breathPhase += d * (this._rear > 0.3 ? 2.4 : 1.5);
    const br = Math.sin(this._breathPhase);
    this._jaw += (this.jawTarget - this._jaw) * Math.min(1, d * (this.jawTarget > this._jaw ? 18 : 10));

    const spine = this._spine && this._spine.ok ? this._spine : null;
    if (spine) {
      // ---- The lying body ---- the spine poses Chest/Neck/Head/Tail* and
      // the face from one centreline: it carries the slither (the travelled
      // path's wave), the breath, the rear, the strike S and lunge, the head's
      // look and the face's tip-up as it gapes. Nothing below re-poses those.
      this._coil += (this.strikeCoil - this._coil) * Math.min(1, d * 12);
      spine.state = this.state; spine.rear = this._rear; spine.coil = this._coil; spine.ext = this.strikeExt;
      spine.steer = this.steer; spine.headYaw = this.headYaw; spine.headPitch = this.headPitch;
      spine.jawTilt = this._jaw * 0.10; spine.breath = br; spine.groundLift = this.groundLift;
      spine.update(d, t);
    } else {
      // Belly grounding self-calibration. It used to plant the lowest BONE
      // origin 2 cm above the ground, but bones run down the body's centreline
      // (Tail1 sits 0.13 model units above its own belly), so every rung's belly
      // was buried 0.6–5 cm — measured 3.2–5.3 cm into the basking rock at rung
      // 4. Measure the skin itself.
      if (this._needsGround) {
        this._needsGround = false;
        this.snake.updateMatrixWorld(true);
        let lowY = Infinity; const v = this._v2;
        model.traverse((o) => {
          if (!o.isSkinnedMesh) return;
          const n = o.geometry.attributes.position.count;
          for (let i = 0; i < n; i += 2) { o.getVertexPosition(i, v); o.localToWorld(v); if (v.y < lowY) lowY = v.y; }
        });
        // Belly on the clearing's ground (y = −1); the rock lift (surfY) rides
        // on top of baseY. The skin's offset below the root does not depend on
        // where the root is right now.
        if (isFinite(lowY)) this.baseY = -1 - (lowY - this.snake.position.y);
      }

      // Clip-pose world transforms of Head and Mouth, before any delta. The FACE
      // (eyes, snout, jaw, teeth: 2464 of 3258 vertices) is skinned to Mouth,
      // which is a child of ROOT, not of Head; Head carries 66 vertices at the
      // back of the skull. So every head/neck delta below moved the back of the
      // skull while the face stayed put — a 15 cm tear under a full rear, and a
      // hood-like bulge when tracking. Mouth is re-attached after the deltas.
      if (rig.head && rig.mouth) {
        rig.head.updateWorldMatrix(true, false);
        rig.mouth.updateWorldMatrix(false, false);
        rig.head.matrixWorld.decompose(this._hp0, this._hq0, this._s);
        rig.mouth.matrixWorld.decompose(this._mp0, this._mq0, this._s);
      }

      // ---- Body slither ---- a small travelling wave down Chest→Body→Tail,
      // as a lateral BEND (about the snake's up axis).
      // (The Walk clip carries the primary undulation; this adds life at rest.)
      this._slitherAmtSm += (this.slitherAmt - this._slitherAmtSm) * Math.min(1, d * 6);
      this._slitherPhase += d * (2.2 + this._slitherSpeed * 3.0);
      const SL = 0.055;
      const chain = [rig.chest, rig.body, ...rig.tail].filter(Boolean);
      for (let i = 0; i < chain.length; i++) {
        const amp = SL * (0.35 + i * 0.18);
        const ph = this._slitherPhase - i * 0.7;
        this._rotSnake(chain[i], 0, 1, 0, Math.sin(ph) * amp * this._slitherAmtSm);
      }
      this._rotSnake(rig.neck, 0, 1, 0, Math.sin(this._slitherPhase + 0.4) * SL * 0.5 * this._slitherAmtSm);

      // ---- Breath ---- a slow ripple down the forebody, so a settled bask is
      // never statue-still between tongue flicks (quicker when reared/agitated).
      this._rotSnake(rig.chest, 1, 0, 0, -br * 0.008);
      this._rotSnake(rig.body, 1, 0, 0, br * 0.005);

      // ---- Cobra rear ---- the face draws back and tilts up at you (rearK),
      // plus a slow hypnotic weave while held. No root lift any more: it raised
      // the WHOLE snake 10 % of its height, belly and tail off the ground.
      if (this._rear > 0.01) {
        const r = this._rear, K = this.rearK;
        this._rotSnake(rig.chest, 1, 0, 0, K.chest * r);
        this._rotSnake(rig.neck, 1, 0, 0, K.neck * r);
        this._rotSnake(rig.head, 1, 0, 0, K.head * r);
        this._rotSnake(rig.neck, 0, 0, 1, Math.sin(t * 1.3) * 0.05 * r);
      }

      // ---- Head tracking (scene-fed yaw+pitch, in the snake's frame) ----
      // + yaw turns toward +x (the scene's atan2 convention); + pitch looks UP,
      // which about the snake's x axis is a NEGATIVE angle.
      if (Math.abs(this.headYaw) > 0.001) {
        this._rotSnake(rig.neck, 0, 1, 0, this.headYaw * 0.5);
        this._rotSnake(rig.head, 0, 1, 0, this.headYaw * 0.5);
      }
      if (Math.abs(this.headPitch) > 0.001) {
        this._rotSnake(rig.neck, 1, 0, 0, -this.headPitch * 0.5);
        this._rotSnake(rig.head, 1, 0, 0, -this.headPitch * 0.5);
      }

      // ---- Re-attach the face to the head ----
      // Mouth keeps the clip's own motion (its rotation relative to Head varies
      // by up to 0.78 rad in Attack) plus whatever world-space delta the layer
      // above gave Head.
      if (rig.head && rig.mouth) {
        const hp1 = this._v1, hq1 = this._q1, qD = this._q2;
        rig.head.updateWorldMatrix(true, false);
        rig.head.matrixWorld.decompose(hp1, hq1, this._s);
        qD.copy(this._hq0).invert().premultiply(hq1);                    // hq1 · hq0⁻¹
        const np = this._v2.copy(this._mp0).sub(this._hp0).applyQuaternion(qD).add(hp1);
        const par = rig.mouth.parent;
        par.updateWorldMatrix(true, false);
        rig.mouth.position.copy(np).applyMatrix4(this._m1.copy(par.matrixWorld).invert());
        par.getWorldQuaternion(hq1);
        rig.mouth.quaternion.copy(hq1.invert()).multiply(qD.multiply(this._mq0));
      }
    }

    // ---- Jaw ---- open the LowerMouth (hinges on local x; bind ~-0.38); the
    // face tips UP a little as it gapes (it used to pitch the whole face down:
    // Mouth IS the face).
    // (The pack's rest pose gapes — fine on a rearing cartoon cobra, a dead
    // snake's look on one lying down. Lying, the mouth rests shut and opens
    // from there.)
    if (spine && rig.lowerMouth) rig.lowerMouth.rotation.x += this.jawRest * Math.max(0, 1 - this._jaw * 2.5);
    if (this._jaw > 0.01) {
      if (rig.lowerMouth) rig.lowerMouth.rotation.x -= this._jaw * 0.6;
      if (!spine) this._rotSnake(rig.mouth, 1, 0, 0, -this._jaw * 0.10);
    }

    // ---- Tongue flick ---- self-scheduling (d-driven, no timer).
    // A real flick slides the tongue OUT through the lip notch, mouth closed,
    // and waves the fork. The pack's rest pose already has the tongue 1.5–9 cm
    // past the snout, and the old flick swung Tongue1 up 86° — straight up
    // through the top of the snout, every flick. Now: retracted inside the
    // mouth at rest, slid out along its own axis for the flick, fork waving.
    const tg = rig.tongue;
    if (tg[0] && tg[2] && rig.mouth && !this._tongueAxis) {
      // Tongue axis (Tongue1 → Tongue3) in Mouth-local space, and how far back
      // it must sit for the tip to clear inside the snout: the rest overhang
      // plus a margin, as a fraction of the tongue's own length.
      rig.mouth.updateWorldMatrix(true, true);
      const a = new THREE.Vector3(), b = new THREE.Vector3();
      tg[0].getWorldPosition(a); tg[2].getWorldPosition(b);
      const len = a.distanceTo(b);
      const mq = new THREE.Quaternion(); rig.mouth.getWorldQuaternion(mq);
      const ws = new THREE.Vector3(); rig.mouth.getWorldScale(ws);
      this._tongueAxis = b.clone().sub(a).normalize().applyQuaternion(mq.invert());
      this._tongueRetract = (len * 0.95) / Math.max(1e-6, ws.x);     // Mouth-local units
    }
    const FLICK_DUR = 0.42;
    let ext = 0, fork = 0, u = 0;
    if (this._tongueT < 0) {
      this._tongueNext -= d;
      if (this._tongueNext <= 0) {
        this._tongueT = 0;
        // Faint dry tongue tick (a pair), only when close enough to hear.
        const A = window.PhobiaAudio;
        if (A && A.tongueFlick && this.camera) {
          const hp = new THREE.Vector3(); (rig.mouth || rig.head || this.snake).getWorldPosition(hp);
          if (hp.distanceTo(this.camera.position) < 4) {
            const inten = this._tongueFast ? 0.7 : 0.45;
            try { A.tongueFlick(hp, { intensity: inten }); } catch {}
            this._tickEcho = { t: 0.055, hp, inten: inten - 0.05 };
          }
        }
      }
    } else {
      this._tongueT += d;
      u = this._tongueT / FLICK_DUR;
      if (u < 0.3) ext = u / 0.3; else if (u < 0.75) ext = 1; else ext = Math.max(0, 1 - (u - 0.75) / 0.25);
      fork = (u > 0.25 && u < 0.8) ? Math.sin((u - 0.25) / 0.55 * Math.PI) : 0;
      if (u >= 1) {
        this._tongueT = -1;
        const rmin = this._tongueFast ? 0.5 : (this.tongueRest ? this.tongueRest[0] : 2.2);
        const rmax = this._tongueFast ? 1.0 : (this.tongueRest ? this.tongueRest[1] : 5.0);
        this._tongueNext = rmin + Math.random() * (rmax - rmin);
      }
    }
    if (this._tickEcho) {
      this._tickEcho.t -= d;
      if (this._tickEcho.t <= 0) {
        const e = this._tickEcho; this._tickEcho = null;
        try { window.PhobiaAudio && window.PhobiaAudio.tongueFlick && window.PhobiaAudio.tongueFlick(e.hp, { intensity: e.inten }); } catch {}
      }
    }
    if (this._tongueAxis) {
      // ext 0 → fully back inside, 1 → the pack's rest reach.
      tg[0].position.addScaledVector(this._tongueAxis, -this._tongueRetract * (1 - ext));
      if (fork > 0) {
        // Fork waves up and down, fast, about the snake's left-right axis.
        const w = Math.sin(u * 44) * fork;
        if (spine && spine.faceLat) { this._rotWorld(tg[1], spine.faceLat, w * 0.22); this._rotWorld(tg[2], spine.faceLat, w * 0.30); }
        else { this._rotSnake(tg[1], 1, 0, 0, w * 0.22); this._rotSnake(tg[2], 1, 0, 0, w * 0.30); }
      }
    }

    // ---- Single absolute y-write (belly plant + pose offset + surface lift) ----
    // (Under the spine the root stays on the grass: the rock lifts each
    // stretch of body it lies on, not the whole snake.)
    const yWant = spine ? this.baseY : this.baseY + poseYPrev + this.surfY;
    this.snake.position.y += (yWant - this.snake.position.y) * Math.min(1, d * 6);
    if (spine) {
      const hood = (this.hoodMax || 0) * Math.max(_spSS(0.35, 0.85, this._rear), this._coil);
      this._hood = (this._hood || 0) + (hood - (this._hood || 0)) * Math.min(1, d * 3.5);
      spine.drawn.update(br, this._jaw, ext, fork > 0 ? Math.sin(u * 44) * fork : 0, this._hood);
    }

    // ---- Additive-layer safety net (bookend) ----
    for (const r of this._lifeBones) {
      r.fin.x = r.b.rotation.x; r.fin.y = r.b.rotation.y; r.fin.z = r.b.rotation.z;
    }
    for (const r of this._posNets) r.fin.copy(r.b.position);
  }
}

// ---------- The dry trail's kit ----------
// Everything the place is dressed with is painted once per tier and shared by
// every visit (same contract as bakedOnce in textures.js: callers get clones,
// so a mount disposing its textures never touches the cached ones).
const _baked = new Map();
function baked(key, make) {
  key += "|" + sceneQuality();
  let t = _baked.get(key);
  if (!t) {
    t = make(); _baked.set(key, t);
    if (t.isTexture) { t.colorSpace = t.userData.data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = texAniso(); }
  }
  return t.clone();
}
const _canvas = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return c; };
const _rand = (a, b) => a + Math.random() * (b - a);
const _hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
// Cut-out foliage sits on a faint wash of its own colour: mip levels average
// the empty texels in, and over plain black every distant leaf went dark.
const _wash = (g, w, h, col) => { g.fillStyle = col; g.fillRect(0, 0, w, h); };

// One tileable noise field (0…1), read at different strides for the stains,
// the mottling and the grain of every surface here.
const _nz = new Map();
function noiseField(S) {
  if (_nz.has(S)) return _nz.get(S);
  const a = new Float32Array(S * S);
  const big = _nz.get(S * 2);           // half of one we already have is as good as new, and free
  if (big) { for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) a[i] = big[y * 4 * S + x * 2]; _nz.set(S, a); return a; }
  let amp = 1;
  for (let g = 4; g <= S / 4; g *= 2) {
    const G = new Float32Array(g * g); for (let i = 0; i < G.length; i++) G[i] = Math.random();
    const st = S / g, W = new Float32Array(st); for (let i = 0; i < st; i++) { const u = i / st; W[i] = u * u * (3 - 2 * u) * amp; }
    for (let y = 0; y < S; y++) {
      const gy = (y / st) | 0, fy = W[y % st] / amp, r0 = gy * g, r1 = ((gy + 1) % g) * g;
      for (let x = 0, k = y * S; x < S; x++, k++) {
        const gx = (x / st) | 0, h = gx + 1 === g ? 0 : gx + 1, fx = W[x - gx * st];
        const p = G[r0 + gx] * amp + (G[r0 + h] - G[r0 + gx]) * fx, q = G[r1 + gx] * amp + (G[r1 + h] - G[r1 + gx]) * fx;
        a[k] += p + (q - p) * fy;
      }
    }
    amp *= 0.55;
  }
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const k = 1 / (hi - lo); for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) * k;
  _nz.set(S, a); return a;
}
function normalFrom(h, S, k) {
  return _canvas(S, S, (g) => {
    const img = g.createImageData(S, S), D = img.data, m = S - 1;
    for (let y = 0, i = 0; y < S; y++) {
      const r = y * S, up = ((y - 1) & m) * S, dn = ((y + 1) & m) * S;
      for (let x = 0; x < S; x++, i += 4) {
        const nx = (h[r + ((x - 1) & m)] - h[r + ((x + 1) & m)]) * k, ny = (h[dn + x] - h[up + x]) * k, l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
        D[i] = 127.5 + nx * l; D[i + 1] = 127.5 + ny * l; D[i + 2] = 127.5 + l; D[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
}
// Bakes a surface from one function: height, and an albedo in sRGB bytes.
// `cell(x, y, at, out)` fills out = [height, r, g, b]; `at(stride, ox, oy)`
// reads the noise; `after(h, C)` may stamp things on top.
function bakeSurface(S, normalK, cell, after) {
  const N = noiseField(S), m = S - 1, h = new Float32Array(S * S), C = new Float32Array(S * S * 3), out = [0, 0, 0, 0];
  let px = 0, py = 0;
  const at = (j, ox, oy) => N[((py * j + oy) & m) * S + ((px * j + ox) & m)];
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
    px = x; py = y; cell(x, y, at, out, N, S);
    h[i] = out[0]; C[i * 3] = out[1]; C[i * 3 + 1] = out[2]; C[i * 3 + 2] = out[3];
  }
  if (after) after(h, C, S);
  const color = _canvas(S, S, (g) => { const img = g.createImageData(S, S), D = img.data; for (let i = 0; i < S * S; i++) { D[i * 4] = C[i * 3]; D[i * 4 + 1] = C[i * 3 + 1]; D[i * 4 + 2] = C[i * 3 + 2]; D[i * 4 + 3] = 255; } g.putImageData(img, 0, 0); });
  return { color, normal: normalK ? normalFrom(h, S, normalK) : null };
}
const _tile = (c, data) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (data) t.userData.data = true; return t; };
// { map, normal } from one bake; the low tier carries no normal map.
function surfaceMaps(key, S, normalK, cell, after) {
  const low = sceneQuality() === "low"; let art = null;
  const need = () => art || (art = bakeSurface(low ? S / 2 : S, low ? 0 : normalK, cell, after));
  return { map: baked(key, () => _tile(need().color)), normal: low ? null : baked(key + "N", () => _tile(need().normal, true)) };
}
const _ss = (a, b, x) => { const u = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return u * u * (3 - 2 * u); };

// Trodden earth in a dry year: crazed into plates where it was last mud, grit
// and straw trodden in. One tile is about 2.2 m.
function earthMaps() {
  // Crack distance (F2 − F1 of a jittered grid), wrapped with the tile.
  let E = null; const G = 128 * 2;
  const cells = () => {
    const n = 9, P = []; for (let i = 0; i < n * n; i++) P.push([Math.random(), Math.random()]);
    const N = noiseField(sceneQuality() === "low" ? 512 : 1024), S = Math.sqrt(N.length), q = S / G; E = new Float32Array(G * G);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const w = N[(y * q | 0) * S + (x * q | 0)], w2 = N[((y * q + 311 | 0) & (S - 1)) * S + ((x * q + 97 | 0) & (S - 1))];
      const u = x / G * n + (w - 0.5) * 1.1, v = y / G * n + (w2 - 0.5) * 1.1, cx = Math.floor(u), cy = Math.floor(v);
      let a = 9, b = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = P[((cy + j + n) % n) * n + ((cx + i + n) % n)], dx = cx + i + p[0] - u, dy = cy + j + p[1] - v, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      E[y * G + x] = b - a;
    }
  };
  return surfaceMaps("earth", 1024, 5.5, (x, y, at, o) => {
    if (!E) cells();
    const S = sceneQuality() === "low" ? 512 : 1024, gx = x / S * G, gy = y / S * G, x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0, x1 = (x0 + 1) % G, y1 = (y0 + 1) % G;
    const e = (E[y0 * G + x0] * (1 - fx) + E[y0 * G + x1] * fx) * (1 - fy) + (E[y1 * G + x0] * (1 - fx) + E[y1 * G + x1] * fx) * fy;
    const a = at(1, 0, 0), b = at(3, 200, 77), c = at(7, 31, 400), z = at(1, 260, 130), r = Math.random();
    const live = _ss(0.47, 0.64, z), crack = (1 - _ss(0.012, 0.035 + 0.07 * b, e)) * live * (0.55 + 0.45 * b), plate = _ss(0, 0.3, e) * live;
    o[0] = 0.4 + (a - 0.5) * 0.5 + (b - 0.5) * 0.22 + (c - 0.5) * 0.13 + r * 0.03 + plate * 0.09 - crack * 0.42;
    const k = (0.94 + (a - 0.5) * 0.5 + (b - 0.5) * 0.34 + (c - 0.5) * 0.26 + (r - 0.5) * 0.12 + plate * 0.07) * (1 - 0.62 * crack), s = _ss(0.45, 0.75, at(1, 90, 350));
    o[1] = (138 - 30 * s) * k; o[2] = (122 - 29 * s) * k; o[3] = (100 - 26 * s) * k;
  }, (h, C, S) => {
    const m = S - 1, K = S / 1024, put = (x, y, dh, r, g, b, w) => { const i = (y & m) * S + (x & m); h[i] += dh; C[i * 3] += (r - C[i * 3]) * w; C[i * 3 + 1] += (g - C[i * 3 + 1]) * w; C[i * 3 + 2] += (b - C[i * 3 + 2]) * w; };
    for (let n = 0; n < 420; n++) {                    // grit
      const x0 = _rand(0, S), y0 = _rand(0, S), R = (1.4 + 7 * Math.pow(Math.random(), 3)) * K + 0.6, t = _rand(0.55, 1.15), sq = _rand(0.6, 1), an = _rand(0, 3.14), ca = Math.cos(an), sa = Math.sin(an);
      for (let y = -Math.ceil(R); y <= R; y++) for (let x = -Math.ceil(R); x <= R; x++) { const u = (x * ca + y * sa) / R, v = (y * ca - x * sa) / R / sq, d = u * u + v * v; if (d < 1) put(x0 + x | 0, y0 + y | 0, Math.sqrt(1 - d) * 0.05 * (1 + R / K * 0.4), 134 * t, 126 * t, 112 * t, 0.85); }
    }
    for (let n = 0; n < 300; n++) {                    // straw and stalk ends
      let x = _rand(0, S), y = _rand(0, S), a = _rand(0, 6.283); const L = _rand(12, 74) * K, t = _rand(0.6, 1.1);
      for (let k = 0; k < L; k += 0.8) { x += Math.cos(a) * 0.8; y += Math.sin(a) * 0.8; a += _rand(-0.02, 0.02); put(x | 0, y | 0, 0.05, 186 * t, 166 * t, 122 * t, 0.8); if (K === 1) put(x + 1 | 0, y | 0, 0.03, 150 * t, 130 * t, 92 * t, 0.5); }
    }
  });
}
// What lies under the long grass: last year's, flattened, with dead leaves in it.
const thatchTexture = () => baked("thatch", () => {
  const S = sceneQuality() === "low" ? 256 : 512;
  return _tile(_canvas(S, S, (g) => {
    g.fillStyle = "#1d1810"; g.fillRect(0, 0, S, S); g.lineCap = "round";
    const wrap = (x, y, r, f) => { for (const ox of [0, x < r ? S : x > S - r ? -S : 0]) for (const oy of [0, y < r ? S : y > S - r ? -S : 0]) { g.save(); g.translate(ox, oy); f(); g.restore(); if (!oy) break; } };
    for (let i = 0; i < 2400; i++) {
      const u = i / 2400, x = _rand(0, S), y = _rand(0, S), a = _rand(0, 6.283), L = S * _rand(0.04, 0.2), b = _rand(-0.3, 0.3);
      g.strokeStyle = _hsl(_rand(34, 46), _rand(14, 30), 9 + 34 * u * _rand(0.5, 1)); g.lineWidth = S / 512 * _rand(0.9, 2.6);
      wrap(x, y, L, () => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + b) * L * 0.5, y + Math.sin(a + b) * L * 0.5, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); });
      if (i % 22 === 0) { g.fillStyle = _hsl(_rand(20, 34), _rand(18, 34), _rand(10, 24)); wrap(x, y, L, () => { g.beginPath(); g.ellipse(x, y, S * 0.02, S * 0.009, a, 0, 6.29); g.fill(); }); }
    }
  }));
});
// Field stone: stained, pitted, lichened. Fissures follow the noise's own
// level lines; nothing is drawn round an edge.
const stoneMaps = () => surfaceMaps("stone", 1024, 4.5, (x, y, at, o) => {
  const a = at(1, 0, 0), b = at(3, 140, 60), c = at(9, 11, 230), d = at(1, 330, 210), e = at(2, 77, 400), r = Math.random();
  const fis = _ss(0.955, 0.995, 1 - Math.abs(2 * d - 1)) * _ss(0.4, 0.6, b), pit = _ss(0.70, 0.80, c);
  const lich = _ss(0.60, 0.66, e + (c - 0.5) * 0.22), algae = _ss(0.60, 0.80, at(1, 200, 300)) * 0.8, rust = _ss(0.55, 0.85, at(1, 410, 40)) * 0.7;
  o[0] = 0.5 + (a - 0.5) * 0.7 + (b - 0.5) * 0.34 + (c - 0.5) * 0.16 + r * 0.03 - fis * 0.30 - pit * 0.10 + lich * 0.03;
  let k = 0.92 + (a - 0.5) * 0.45 + (b - 0.5) * 0.34 + (c - 0.5) * 0.30 + (r - 0.5) * 0.14; k *= (1 - 0.55 * fis) * (1 - 0.25 * pit) * (1 - 0.42 * algae);
  const lk = lich * 0.75, R = 122 + 8 * rust, Gc = 116 - 8 * rust, B = 104 - 22 * rust;
  o[1] = (R + (146 - R) * lk) * k; o[2] = (Gc + (147 - Gc) * lk) * k; o[3] = (B + (126 - B) * lk) * k;
});
const barkMaps = () => surfaceMaps("bark", 512, 3.2, (x, y, at, o, N, W) => {
  const a = at(4, 0, 0), m = W - 1;
  const r = Math.abs(2 * N[((y) & m) * W + ((x * 6) & m)] - 1), q = Math.abs(2 * N[((y * 2 + 91) & m) * W + ((x * 13 + 50) & m)] - 1);
  const ridge = _ss(0.02, 0.42, r) * 0.75 + _ss(0, 0.5, q) * 0.25, moss = _ss(0.6, 0.8, at(1, 60, 200)) * 0.4, k = (0.46 + 0.56 * ridge) * (0.72 + 0.56 * a) + _rand(-0.05, 0.05);
  o[0] = ridge; o[1] = (106 - 26 * moss) * k; o[2] = (97 - 8 * moss) * k; o[3] = (84 - 34 * moss) * k;
});

function leafShape(g, x, y, len, wid, rot, col, rib) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = col; g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(wid, -len * 0.25, wid * 0.8, -len * 0.75, 0, -len);
  g.bezierCurveTo(-wid * 0.8, -len * 0.75, -wid, -len * 0.25, 0, 0); g.fill();
  if (rib) { g.strokeStyle = rib; g.lineWidth = Math.max(0.6, wid * 0.14); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.9); g.stroke(); }
  g.restore();
}
// Sprigs, two side by side: dull summer-worn leaves, and thorn twigs with the
// last brown leaves on them.
const sprigTexture = () => baked("sprig", () => {
  const S = sceneQuality() === "low" ? 128 : 256;
  return new THREE.CanvasTexture(_canvas(S * 2, S, (g) => {
    _wash(g, S * 2, S, "rgba(52,52,36,0.07)");
    for (let c = 0; c < 2; c++) {
      g.save(); g.beginPath(); g.rect(c * S, 0, S, S); g.clip();
      const twig = (x, y, a, n, len) => {
        g.strokeStyle = c ? "#4d4336" : "#3c3324"; g.lineWidth = S * (c ? 0.010 : 0.008); g.beginPath(); g.moveTo(x, y);
        const pts = [];
        for (let k = 0; k < n; k++) { a += _rand(-0.30, 0.30); x += Math.cos(a) * len; y += Math.sin(a) * len; g.lineTo(x, y); pts.push([x, y, a]); }
        g.stroke();
        for (const [px, py, pa] of pts) for (const sd of [-1, 1]) {
          if (c) { g.lineWidth = S * 0.005; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(pa + sd * 1.1) * S * 0.035, py + Math.sin(pa + sd * 1.1) * S * 0.035); g.stroke(); }
          if (Math.random() < (c ? 0.68 : 0.06)) continue;
          const lit = 13 + 15 * (1 - py / S) + _rand(-4, 5), dry = c || Math.random() < 0.22;
          leafShape(g, px, py, S * _rand(0.05, 0.10), S * _rand(0.014, 0.026), pa + Math.PI / 2 + sd * _rand(0.5, 1.35), dry ? _hsl(_rand(28, 42), _rand(20, 34), lit + 6) : _hsl(_rand(58, 84), _rand(14, 26), lit), dry ? null : _hsl(66, 18, lit + 9, 0.6));
        }
        return pts;
      };
      const cx = c * S + S / 2;
      for (const a of c ? [-1.57, -2.3, -0.85, -2.8] : [-1.57, -2.1, -1.05, -2.6, -0.55, -2.95, -0.2]) { const p = twig(cx, S * 0.97, a, c ? 7 : 9, S * (c ? 0.115 : 0.09)); for (const k of [2, 4]) if (p[k]) twig(p[k][0], p[k][1], p[k][2] + (Math.random() < 0.5 ? -0.8 : 0.8), 4, S * 0.07); }
      g.restore();
    }
  }));
});
// Dead grass as it stands in August, four clumps side by side: seeding,
// thinned, broken over, and dry bracken.
const PLANTS = 4;
const plantTexture = () => baked("plants", () => {
  const q = sceneQuality(), S = q === "low" ? 160 : q === "medium" ? 256 : 384;
  return new THREE.CanvasTexture(_canvas(S * PLANTS, S, (g) => {
    _wash(g, S * PLANTS, S, "rgba(116,98,62,0.06)"); g.lineCap = "round";
    const px = (v) => Math.max(0.7, S * v);
    for (let c = 0; c < PLANTS; c++) {
      g.save(); g.beginPath(); g.rect(c * S, 0, S, S); g.clip();
      const X = c * S;
      if (c === 3) {
        for (let f = 0; f < 7; f++) {                  // bracken fronds, brown and folded
          let x = X + S * _rand(0.4, 0.6), y = S, a = -1.57 + _rand(-0.55, 0.55); const bend = (a + 1.57) * 0.10 + _rand(-0.02, 0.02), n = 24, L = S * _rand(0.028, 0.040), hue = _rand(22, 32);
          for (let k = 0; k < n; k++) {
            const x1 = x + Math.cos(a) * L, y1 = y + Math.sin(a) * L; g.strokeStyle = _hsl(hue, 24, 18 + k * 0.5); g.lineWidth = px(0.006); g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); x = x1; y = y1; a += bend;
            if (k > 5) for (const sd of [-1, 1]) { const w = S * 0.13 * Math.sin((k - 4) / (n - 3) * 2.6), b = a + sd * _rand(0.9, 1.25); for (let e = 0; e < 7; e++) { const u = e / 7; g.fillStyle = _hsl(hue + _rand(-4, 5), _rand(20, 34), _rand(13, 30)); g.beginPath(); g.ellipse(x + Math.cos(b) * w * u, y + Math.sin(b) * w * u + S * 0.02 * u * u, S * 0.013 * (1.1 - u), S * 0.005, b + sd * 0.7, 0, 6.29); g.fill(); } }
          }
        }
        g.restore(); continue;
      }
      const n = [120, 74, 96][c];
      for (let i = 0; i < n; i++) {
        const u = i / n, x0 = X + S * (0.5 + _rand(-0.40, 0.40)), edge = Math.abs(x0 - X - S * 0.5) / (S * 0.42), tip = S - S * (c === 2 ? _rand(0.15, 0.68) : 0.35 + 0.62 * (1 - Math.pow(Math.random(), 1.4))) * (1 - 0.62 * edge * edge), lean = S * _rand(-0.16, 0.16) * (c === 2 ? 2 : 1), hue = _rand(33, 46), sat = _rand(14, 32), L = (26 + 34 * u) * _rand(0.75, 1.1);
        const gr = g.createLinearGradient(0, S, 0, tip); gr.addColorStop(0, _hsl(hue - 4, sat, L * 0.24)); gr.addColorStop(0.45, _hsl(hue, sat, L * 0.66)); gr.addColorStop(1, _hsl(hue, sat, L));
        g.strokeStyle = gr; g.lineWidth = px(_rand(0.0035, 0.0085));
        const tx = x0 + lean, mx = x0 + lean * 0.15, my = S - (S - tip) * 0.62;
        g.beginPath(); g.moveTo(x0, S); g.quadraticCurveTo(mx, my, tx, tip);
        if (c === 2 && i % 3 === 0) { const s = lean > 0 ? 1 : -1; g.quadraticCurveTo(tx + s * S * 0.05, tip - S * 0.02, tx + s * S * _rand(0.08, 0.2), tip + S * _rand(0.05, 0.3)); }
        g.stroke();
        if (c < 2 && i % (c ? 3 : 2) === 0) for (let k = 0; k < 9; k++) {        // the seed head
          const v = k / 9; g.strokeStyle = _hsl(hue + 2, sat, L * _rand(0.9, 1.2)); g.lineWidth = px(0.0038); const hx = tx - lean * 0.30 * v, hy = tip + S * 0.15 * v, w = S * 0.017 * (0.4 + v);
          g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + (k % 2 ? w : -w), hy - S * 0.022); g.stroke();
        }
      }
      g.restore();
    }
  }));
});
// Scrub oak and thorn for the middle distance, three side by side.
const treeTexture = () => baked("trees", () => {
  const S = sceneQuality() === "low" ? 256 : 512;
  return new THREE.CanvasTexture(_canvas(S * 3, S, (g) => {
    _wash(g, S * 3, S, "rgba(48,48,36,0.05)");
    const crowns = [   // x, y, r in cell units, bottom first
      [[0.27, 0.56, 0.15], [0.74, 0.54, 0.15], [0.50, 0.50, 0.21], [0.22, 0.40, 0.14], [0.80, 0.40, 0.12], [0.40, 0.31, 0.18], [0.64, 0.28, 0.16], [0.50, 0.17, 0.13]],
      [[0.52, 0.72, 0.09], [0.42, 0.58, 0.12], [0.60, 0.50, 0.11], [0.46, 0.38, 0.13], [0.56, 0.25, 0.10], [0.49, 0.13, 0.07]],
      [[0.20, 0.66, 0.15], [0.82, 0.68, 0.13], [0.50, 0.62, 0.20], [0.33, 0.50, 0.16], [0.69, 0.51, 0.14], [0.53, 0.43, 0.13]],
    ];
    crowns.forEach((blobs, c) => {
      g.save(); g.beginPath(); g.rect(c * S, 0, S, S); g.clip();
      const X = (x) => (c + x) * S, hue = [68, 62, 74][c];
      g.strokeStyle = "#2e271d"; g.lineCap = "round";
      const limb = (x0, y0, x1, y1, w) => { g.lineWidth = w * S; g.beginPath(); g.moveTo(X(x0), y0 * S); g.quadraticCurveTo(X((x0 + x1) / 2), (y0 * 0.4 + y1 * 0.6) * S, X(x1), y1 * S); g.stroke(); };
      limb(0.5, 1.02, 0.52, 0.45, c === 1 ? 0.02 : 0.034);
      for (const [bx, by] of blobs) limb(0.5, 0.78, bx, by, 0.010);
      for (const [bx, by, br] of blobs) for (let k = 0; k < 900; k++) {
        // Ragged: leaves gather on sub-clumps and thin out past the edge.
        const u = k / 900, a = _rand(0, 6.283), rr = br * Math.pow(Math.random(), 0.62) * (1.02 + 0.20 * Math.sin(a * 5 + bx * 30) + 0.12 * Math.sin(a * 11 + by * 50) + 0.10 * Math.random()), dx = Math.cos(a) * rr, dy = Math.sin(a) * rr * 0.84;
        const lit = Math.max(0, Math.min(1, 0.5 - dy / br * 0.5 + 0.22 * Math.sin((bx + dx) * 62 + by * 9) * Math.sin((by + dy) * 71)));
        g.fillStyle = _hsl(hue + _rand(-10, 10), _rand(8, 18), 8 + 22 * lit * (0.35 + 0.65 * u) + _rand(-2, 3));
        const q = S * _rand(0.003, 0.0075); g.beginPath(); g.ellipse(X(bx + dx), (by + dy) * S, q, q * 0.55, _rand(0, 3), 0, 6.29); g.fill();
      }
      g.restore();
    });
  }));
});
// One dropped leaf: ovate, on its stalk. `dead`: last year's, brown and holed.
const fallenLeafTexture = (dead) => baked(dead ? "deadleaf" : "fallen", () => new THREE.CanvasTexture(_canvas(96, 128, (g) => {
  _wash(g, 96, 128, dead ? "rgba(110,86,58,0.06)" : "rgba(130,122,60,0.06)");
  g.strokeStyle = dead ? "#6a5338" : "#7a7038"; g.lineWidth = 4; g.lineCap = "round"; g.beginPath(); g.moveTo(48, 126); g.quadraticCurveTo(50, 112, 48, 100); g.stroke();
  const gr = g.createLinearGradient(10, 110, 80, 10), c = dead ? ["#7a6144", "#93775a", "#6d543c"] : ["#6c7436", "#94893c", "#b08a3a"]; gr.addColorStop(0, c[0]); gr.addColorStop(0.55, c[1]); gr.addColorStop(1, c[2]);
  g.fillStyle = gr; g.beginPath(); g.moveTo(48, 106); g.bezierCurveTo(96, 92, 92, 40, 48, 4); g.bezierCurveTo(4, 40, 0, 92, 48, 106); g.fill();
  g.strokeStyle = dead ? "rgba(168,140,106,.7)" : "rgba(214,202,140,.7)"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(48, 104); g.lineTo(48, 12); g.stroke();
  g.lineWidth = 1.2; for (let k = 0; k < 6; k++) for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(48, 92 - k * 13); g.quadraticCurveTo(48 + sd * 16, 84 - k * 13, 48 + sd * (30 - k * 2.5), 72 - k * 12); g.stroke(); }
  g.fillStyle = "rgba(60,38,20,.45)"; for (let k = 0; k < 12; k++) { g.beginPath(); g.arc(_rand(20, 76), _rand(20, 94), _rand(1, 4.4), 0, 6.29); g.fill(); }
})));
// A cast skin: every scale a pale window in a paler net.
const shedTexture = () => baked("shed", () => { const t = new THREE.CanvasTexture(_canvas(64, 64, (g) => {
  g.fillStyle = "rgba(196,184,152,0.30)"; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = "rgba(226,216,188,0.85)"; g.lineWidth = 2.6;
  for (let j = -1; j < 5; j++) for (let i = -1; i < 5; i++) { const x = i * 16 + (j % 2 ? 8 : 0), y = j * 16; g.beginPath(); g.moveTo(x, y - 14); g.quadraticCurveTo(x + 9, y, x, y + 14); g.quadraticCurveTo(x - 9, y, x, y - 14); g.stroke(); }
})); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; });
// ---------- The reserve's own paint ----------
// The same place on an ordinary sunny day (`ctx.place` "reserve") is dressed
// from these instead: every one has its own cache key, so a player can go from
// one look to the other within a session.
// Rolled gravel and sand, kept in good order. About 2.2 m to the tile.
const pathMaps = () => surfaceMaps("dayPath", 1024, 2.6, (x, y, at, o) => {
  const a = at(1, 0, 0), b = at(3, 200, 77), c = at(9, 31, 400), r = Math.random(), k = 0.95 + (a - 0.5) * 0.20 + (b - 0.5) * 0.20 + (c - 0.5) * 0.26 + (r - 0.5) * 0.14, s = _ss(0.45, 0.8, at(1, 90, 350));
  o[0] = 0.4 + (a - 0.5) * 0.3 + (b - 0.5) * 0.14 + (c - 0.5) * 0.14 + r * 0.04;
  o[1] = (190 - 14 * s) * k; o[2] = (168 - 14 * s) * k; o[3] = (130 - 14 * s) * k;
}, (h, C, S) => {
  const m = S - 1, K = S / 1024;
  for (let n = 0; n < 2600; n++) {                     // small stones, rolled in
    const x0 = _rand(0, S), y0 = _rand(0, S), R = (1.6 + 5 * Math.pow(Math.random(), 3)) * K + 0.6, t = _rand(0.72, 1.12), w = _rand(-10, 12), sq = _rand(0.6, 1), an = _rand(0, 3.14), ca = Math.cos(an), sa = Math.sin(an);
    for (let y = -Math.ceil(R); y <= R; y++) for (let x = -Math.ceil(R); x <= R; x++) { const u = (x * ca + y * sa) / R, v = (y * ca - x * sa) / R / sq, d = u * u + v * v; if (d >= 1) continue; const i = ((y0 + y | 0) & m) * S + ((x0 + x | 0) & m); h[i] += Math.sqrt(1 - d) * 0.05; C[i * 3] += ((186 + w) * t - C[i * 3]) * 0.7; C[i * 3 + 1] += (170 * t - C[i * 3 + 1]) * 0.7; C[i * 3 + 2] += ((146 - w) * t - C[i * 3 + 2]) * 0.7; }
  }
});
// Short turf from above, clover in it.
const turfTexture = () => baked("turf", () => {
  const S = sceneQuality() === "low" ? 256 : 512;
  return _tile(_canvas(S, S, (g) => {
    g.fillStyle = "#3c5222"; g.fillRect(0, 0, S, S); g.lineCap = "round";
    for (let i = 0; i < 5200; i++) {
      const u = i / 5200, x = _rand(0, S), y = _rand(0, S), a = _rand(0, 6.283), L = S * _rand(0.02, 0.07);
      g.strokeStyle = _hsl(_rand(74, 100), _rand(34, 50), 18 + 24 * u * _rand(0.6, 1)); g.lineWidth = S / 512 * _rand(0.9, 2.2);
      for (const ox of x < L ? [0, S] : x > S - L ? [0, -S] : [0]) for (const oy of y < L ? [0, S] : y > S - L ? [0, -S] : [0]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * L, y + oy + Math.sin(a) * L); g.stroke(); }
      if (i % 26 === 0) { g.fillStyle = _hsl(_rand(96, 116), 34, _rand(26, 36)); for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + Math.cos(a + k * 2.09) * S * 0.006, y + Math.sin(a + k * 2.09) * S * 0.006, S * 0.006, 0, 6.29); g.fill(); } }
    }
  }));
});
// Two sprays side by side: leaves in full health, and the same in flower.
const leafySprigTexture = () => baked("leafySprig", () => {
  const S = sceneQuality() === "low" ? 128 : 256;
  return new THREE.CanvasTexture(_canvas(S * 2, S, (g) => {
    _wash(g, S * 2, S, "rgba(70,102,40,0.05)");
    for (let c = 0; c < 2; c++) {
      const X = c * S + S / 2, Y = S / 2, n = 300;
      g.save(); g.beginPath(); g.rect(c * S, 0, S, S); g.clip();
      g.strokeStyle = "#5b4a34"; g.lineWidth = S * 0.007; for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + _rand(-0.3, 0.3); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * S * 0.34, Y + Math.sin(a) * S * 0.34); g.stroke(); }
      for (let i = 0; i < n; i++) {
        const u = i / n, a = _rand(0, 6.283), q = Math.pow(Math.random(), 0.6) * S * (0.36 + 0.08 * Math.sin(a * 5 + c)), len = S * _rand(0.050, 0.085);
        leafShape(g, X + Math.cos(a) * q, Y + Math.sin(a) * q, len, len * _rand(0.34, 0.46), a + 1.57 + _rand(-1, 1), _hsl(_rand(82, 104), _rand(36, 50), 20 + 20 * u + _rand(-3, 6)), u > 0.55 ? _hsl(78, 44, 56, 0.45) : null);
      }
      if (c) for (let i = 0; i < 46; i++) { const a = _rand(0, 6.283), q = Math.pow(Math.random(), 0.6) * S * 0.38, x = X + Math.cos(a) * q, y = Y + Math.sin(a) * q, s = S * _rand(0.014, 0.022); g.fillStyle = _hsl(40, 30, _rand(88, 97)); for (let p = 0; p < 5; p++) { const b = p / 5 * 6.283 + a; g.beginPath(); g.arc(x + Math.cos(b) * s * 0.8, y + Math.sin(b) * s * 0.8, s * 0.62, 0, 6.29); g.fill(); } g.fillStyle = "#d8b640"; g.beginPath(); g.arc(x, y, s * 0.4, 0, 6.29); g.fill(); }
      g.restore();
    }
  }));
});
// Early summer, four clumps side by side: grass coming into seed, grass still
// lush, wildflowers, and green bracken.
const meadowTexture = () => baked("meadow", () => {
  const q = sceneQuality(), S = q === "low" ? 160 : q === "medium" ? 256 : 384;
  return new THREE.CanvasTexture(_canvas(S * PLANTS, S, (g) => {
    _wash(g, S * PLANTS, S, "rgba(92,128,50,0.05)"); g.lineCap = "round";
    const px = (v) => Math.max(0.7, S * v);
    for (let c = 0; c < PLANTS; c++) {
      g.save(); g.beginPath(); g.rect(c * S, 0, S, S); g.clip();
      const X = c * S;
      if (c === 3) for (let f = 0; f < 9; f++) {
        let x = X + S * _rand(0.4, 0.6), y = S, a = -1.57 + (f - 4) * 0.17 + _rand(-0.08, 0.08); const bend = (a + 1.57) * 0.07, n = 24, L = S * _rand(0.028, 0.038), hue = _rand(84, 100);
        for (let k = 0; k < n; k++) {
          const x1 = x + Math.cos(a) * L, y1 = y + Math.sin(a) * L; g.strokeStyle = _hsl(hue - 8, 36, 30 + k * 0.5); g.lineWidth = px(0.006); g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); x = x1; y = y1; a += bend;
          if (k > 5) for (const sd of [-1, 1]) { const w = S * 0.13 * Math.sin((k - 4) / (n - 3) * 2.6), b = a + sd * 1.1; for (let e = 0; e < 8; e++) { const u = e / 8; g.fillStyle = _hsl(hue + _rand(-5, 5), _rand(36, 48), _rand(24, 40)); g.beginPath(); g.ellipse(x + Math.cos(b) * w * u, y + Math.sin(b) * w * u, S * 0.014 * (1.1 - u), S * 0.006, b + sd * 0.7, 0, 6.29); g.fill(); } }
        }
      } else {
        const n = [110, 120, 84][c];
        for (let i = 0; i < n; i++) {
          const u = i / n, x0 = X + S * (0.5 + _rand(-0.40, 0.40)), edge = Math.abs(x0 - X - S * 0.5) / (S * 0.42), tip = S - S * (c === 2 ? _rand(0.2, 0.6) : 0.35 + 0.60 * (1 - Math.pow(Math.random(), 1.4))) * (1 - 0.62 * edge * edge), lean = S * _rand(-0.16, 0.16), seed = c === 0 && i % 3 === 0, hue = _rand(76, 98), sat = _rand(34, 50), L = (28 + 22 * u) * _rand(0.8, 1.1);
          const gr = g.createLinearGradient(0, S, 0, tip); gr.addColorStop(0, _hsl(hue + 6, sat, L * 0.55)); gr.addColorStop(0.5, _hsl(hue, sat, L * 0.85)); gr.addColorStop(1, seed ? _hsl(54, 40, 60) : _hsl(hue - 6, sat, L * 1.08));
          g.strokeStyle = gr; g.lineWidth = px(_rand(0.004, 0.010)); const tx = x0 + lean;
          g.beginPath(); g.moveTo(x0, S); g.quadraticCurveTo(x0 + lean * 0.15, S - (S - tip) * 0.62, tx, tip); g.stroke();
          if (seed) for (let k = 0; k < 9; k++) { const v = k / 9, hx = tx - lean * 0.30 * v, hy = tip + S * 0.15 * v, w = S * 0.017 * (0.4 + v); g.strokeStyle = _hsl(50, 38, _rand(56, 68)); g.lineWidth = px(0.004); g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + (k % 2 ? w : -w), hy - S * 0.022); g.stroke(); }
        }
        if (c === 2) for (let i = 0; i < 17; i++) {              // oxeye daisies, buttercups, knapweed, cornflowers
          const x0 = X + S * _rand(0.16, 0.84), y = S * _rand(0.10, 0.52), x = x0 + S * _rand(-0.06, 0.06), k = i % 4, s = S * (k === 0 ? 0.030 : k === 1 ? 0.018 : 0.024);
          g.strokeStyle = _hsl(88, 36, 34); g.lineWidth = px(0.005); g.beginPath(); g.moveTo(x0, S); g.quadraticCurveTo(x0, (S + y) / 2, x, y); g.stroke();
          const n = [12, 5, 11, 9][k]; g.fillStyle = ["#fbfaf4", "#f4cf2e", "#b768b8", "#5f7fd8"][k];
          for (let p = 0; p < n; p++) { const a = p / n * 6.283; g.beginPath(); g.ellipse(x + Math.cos(a) * s * 0.66, y + Math.sin(a) * s * 0.46, s * 0.52, s * (k === 1 ? 0.40 : 0.20), a, 0, 6.29); g.fill(); }
          g.fillStyle = ["#eab52a", "#e0a81c", "#8a4490", "#3f4f9c"][k]; g.beginPath(); g.ellipse(x, y, s * 0.36, s * 0.28, 0, 0, 6.29); g.fill();
        }
      }
      g.restore();
    }
  }));
});
// Oak, birch and hawthorn in full leaf, for the middle distance.
const leafyTreeTexture = () => baked("leafyTrees", () => {
  const S = sceneQuality() === "low" ? 256 : 512;
  return new THREE.CanvasTexture(_canvas(S * 3, S, (g) => {
    _wash(g, S * 3, S, "rgba(74,106,48,0.05)");
    const crowns = [
      [[0.27, 0.58, 0.16], [0.74, 0.57, 0.16], [0.50, 0.54, 0.22], [0.20, 0.42, 0.14], [0.80, 0.42, 0.14], [0.40, 0.33, 0.19], [0.64, 0.30, 0.18], [0.50, 0.18, 0.14], [0.5, 0.4, 0.2]],
      [[0.50, 0.70, 0.13], [0.42, 0.58, 0.14], [0.60, 0.52, 0.14], [0.46, 0.38, 0.15], [0.56, 0.27, 0.12], [0.49, 0.15, 0.09], [0.52, 0.46, 0.15]],
      [[0.20, 0.68, 0.16], [0.82, 0.70, 0.15], [0.50, 0.64, 0.21], [0.33, 0.52, 0.17], [0.69, 0.53, 0.16], [0.53, 0.45, 0.14], [0.36, 0.80, 0.15], [0.66, 0.82, 0.15]],
    ];
    crowns.forEach((blobs, c) => {
      g.save(); g.beginPath(); g.rect(c * S, 0, S, S); g.clip();
      const X = (x) => (c + x) * S, hue = [94, 82, 100][c];
      g.strokeStyle = c === 1 ? "#b9b2a4" : "#6a5842"; g.lineCap = "round"; g.lineWidth = (c === 1 ? 0.024 : 0.042) * S; g.beginPath(); g.moveTo(X(0.5), S * 1.02); g.quadraticCurveTo(X(0.505), S * 0.75, X(0.52), S * 0.45); g.stroke();
      for (const [bx, by, br] of blobs) for (let k = 0; k < 1300; k++) {
        const u = k / 1300, a = _rand(0, 6.283), rr = br * Math.pow(Math.random(), 0.55) * (1 + 0.10 * Math.sin(a * 5 + bx * 30) + 0.07 * Math.sin(a * 11 + by * 50)), dx = Math.cos(a) * rr, dy = Math.sin(a) * rr * 0.86;
        const lit = clampK(0.50 - dy / br * 0.42 - dx / br * 0.10 + 0.09 * Math.sin((bx + dx) * 41 + dy * 23 + by * 9) + _rand(-0.10, 0.10));
        g.fillStyle = _hsl(hue + _rand(-8, 8), _rand(28, 40), 17 + 25 * lit * (0.45 + 0.55 * u) + _rand(-2, 3));
        const q = S * _rand(0.004, 0.0085); g.beginPath(); g.ellipse(X(bx + dx), (by + dy) * S, q, q * 0.6, _rand(0, 3), 0, 6.29); g.fill();
      }
      g.restore();
    });
  }));
});
// The board by the path: a map of the reserve and who lives in it. No words,
// so it needs no language.
const boardTexture = () => baked("board", () => new THREE.CanvasTexture(_canvas(256, 176, (g) => {
  const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  R("#f3eddb", 0, 0, 256, 176); R("#2f6b45", 0, 0, 256, 26);
  leafShape(g, 18, 22, 18, 7, 0.5, "#f3eddb", "#2f6b45"); for (let i = 0; i < 8; i++) R("#f3eddb", 40 + i * 17, 9, 13 - (i * 5 % 6), 8);
  R("#b9d59a", 10, 36, 142, 130); g.fillStyle = "#8fc0dd"; g.beginPath(); g.ellipse(112, 72, 27, 17, 0.4, 0, 6.29); g.fill();
  g.strokeStyle = "#c79a5c"; g.lineWidth = 6; g.lineCap = "round"; g.beginPath(); g.moveTo(24, 160); g.bezierCurveTo(50, 120, 20, 90, 66, 84); g.bezierCurveTo(110, 100, 90, 140, 142, 128); g.stroke();
  for (const [x, y, r] of [[36, 56, 11], [52, 48, 9], [132, 104, 10], [120, 150, 12], [98, 156, 9], [62, 128, 10], [140, 46, 8]]) { g.fillStyle = "#5f9150"; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); g.fillStyle = "#78aa62"; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.3, r * 0.62, 0, 6.29); g.fill(); }
  g.fillStyle = "#c8452f"; g.beginPath(); g.arc(40, 134, 5, 0, 6.29); g.fill();
  for (let i = 0; i < 3; i++) { R("#ffffff", 164, 36 + i * 45, 82, 39); for (let k = 0; k < 3; k++) R("#a9a494", 204, 44 + i * 45 + k * 9, 36 - k * 8, 3); }
  g.strokeStyle = "#6d7a3c"; g.lineWidth = 4; g.beginPath(); g.moveTo(170, 64); g.bezierCurveTo(178, 46, 184, 74, 190, 56); g.bezierCurveTo(192, 48, 197, 50, 198, 54); g.stroke();                  // a grass snake
  g.fillStyle = "#d9772f"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(183 + s * 7, 98, 8, 6, s * -0.6, 0, 6.29); g.fill(); g.beginPath(); g.ellipse(183 + s * 6, 107, 6, 4.4, s * 0.6, 0, 6.29); g.fill(); } R("#3b2c20", 182, 93, 2, 18);    // a butterfly
  g.fillStyle = "#f7f3e6"; for (let p = 0; p < 9; p++) { const a = p / 9 * 6.283; g.beginPath(); g.ellipse(183 + Math.cos(a) * 8, 145 + Math.sin(a) * 8, 6, 3, a, 0, 6.29); g.fill(); g.strokeStyle = "#c9c2ae"; g.lineWidth = 0.8; g.stroke(); } g.fillStyle = "#e8b32c"; g.beginPath(); g.arc(183, 145, 5, 0, 6.29); g.fill();
})));
const clampK = (v) => Math.max(0, Math.min(1, v));
const cloudTexture = () => baked("cloud", () => { const t = _tile(_canvas(256, 256, (g) => { const N = noiseField(sceneQuality() === "low" ? 512 : 1024), S = Math.sqrt(N.length), q = S / 256, img = g.createImageData(256, 256); for (let y = 0, i = 0; y < 256; y++) for (let x = 0; x < 256; x++, i += 4) { img.data[i] = img.data[i + 1] = img.data[i + 2] = N[y * q * S + x * q] * 255; img.data[i + 3] = 255; } g.putImageData(img, 0, 0); }), true); return t; });

const _up = new THREE.Vector3(0, 1, 0);
// What parts the grass: you, the snake's body, and whatever else is in there.
// One uniform array for every blade and card: x, z, radius, how hard.
const PUSH_N = 9;
// Cut-out plants: instanced, lit from above like the ground they stand on
// (three flips the normal of a back face, which lit half of every tuft from
// underneath, black), with the cut-off eased as the texture mips away so far
// tufts keep their body, a breeze that bends the tips, light that comes
// THROUGH them when the sun is behind, and one atlas column per instance.
function plantMaterial(map, { cols = 1, wind = null, sway = 0.07, cut = 0.42, ...rest } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: map ? cut : 0, side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.5, ...rest });
  const texel = map && map.image ? map.image.width : 256;
  m.onBeforeCompile = (sh) => {
    if (wind) Object.assign(sh.uniforms, wind);
    sh.vertexShader = (wind ? `uniform float uWind, uHush; uniform vec4 uPush[${PUSH_N}];\nvarying float vTip;\n` : "") + (cols > 1 ? "attribute float aCol;\n" : "") + sh.vertexShader
      .replace("#include <uv_vertex>", `#include <uv_vertex>\n${cols > 1 ? `vMapUv.x = (vMapUv.x + aCol) / ${cols.toFixed(1)};` : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>${wind ? `
        vTip = uv.y;
        float wph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.6, hk = uv.y * uv.y;
        float wb = (sin(uWind * 1.7 + wph) * 0.6 + sin(uWind * 2.9 + wph * 1.7) * 0.25) * (1.0 + 0.5 * sin(uWind * 0.43 + wph * 0.2)) * uHush;
        vec2 gp = (instanceMatrix * vec4(transformed, 1.0)).xz, ga = vec2(wb * ${sway.toFixed(3)}, wb * ${(sway * 0.6).toFixed(3)}) * hk; float gf = 0.0;
        for (int i = 0; i < ${PUSH_N}; i++) { vec4 q = uPush[i]; if (q.w <= 0.0) continue; vec2 d = gp - q.xy; float l = length(d), f = (1.0 - smoothstep(q.z * 0.30, q.z, l)) * q.w; ga += d / max(l, 0.03) * f * q.z * 0.75 * uv.y; if (i > 5) ga += vec2(sin(uWind * 19.0 + wph * 11.0), cos(uWind * 16.0 + wph * 7.0)) * f * 0.055 * hk; gf = max(gf, f); }   // (the last three are something passing through: the tips shiver)
        vec3 gw = vec3(ga.x, 0.0, ga.y);
        transformed.x += dot(gw, instanceMatrix[0].xyz) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
        transformed.z += dot(gw, instanceMatrix[2].xyz) / dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz);
        transformed.y *= 1.0 - 0.60 * gf * uv.y;` : ""}`);
    sh.fragmentShader = (wind ? "uniform vec3 uSunW, uBack; varying float vTip;\n" : "") + sh.fragmentShader
      .replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", ""));
    if (wind) sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      { float thru = max(dot(-normalize(vViewPosition), (viewMatrix * vec4(uSunW, 0.0)).xyz), 0.0); reflectedLight.directDiffuse += diffuseColor.rgb * uBack * thru * thru * thru * vTip; }`);
    if (map) sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      { vec2 px = vMapUv * ${texel.toFixed(1)}; vec2 dx = dFdx(px), dy = dFdy(px);
        diffuseColor.a *= 1.0 + 0.32 * max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))); }`);
  };
  m.customProgramCacheKey = () => `dryplant${cols}${wind ? sway : ""}${map ? texel : ""}`;
  return m;
}
function instances(geo, mat, n, place, { cols = 0 } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, n), o = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1), c: new THREE.Color(1, 1, 1), col: 0 };
  const M = new THREE.Matrix4(), colA = cols ? new Float32Array(n) : null;
  let k = 0;
  for (let tries = 0; k < n && tries < n * 6; tries++) {
    if (place(o, k) === false) continue;
    im.setMatrixAt(k, M.compose(o.p, o.q, o.s)); im.setColorAt(k, o.c); if (colA) colA[k] = o.col;
    k++;
  }
  im.count = k;
  if (colA) geo.setAttribute("aCol", new THREE.InstancedBufferAttribute(colA, 1));
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere();
  im.receiveShadow = true; im.castShadow = false;
  // Screen-space AO draws every mesh solid: cut-out cards would shade the sky
  // around each tree as a grey rectangle.
  im.userData.noCollide = im.userData.noPick = im.userData.ssaoSkip = true;
  return im;
}
// A card standing on the ground (or crossed pairs of them), normals up.
function cardGeometry(w, h, n = 1, base = 0) {
  const P = [], N = [], U = [], I = [];
  for (let q = 0; q < n; q++) {
    const a = q * Math.PI / n, ca = Math.cos(a), sa = Math.sin(a), b0 = P.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const lx = (u - 0.5) * w; P.push(lx * ca, base + v * h, lx * sa); N.push(0, 1, 0); U.push(u, v); }
    I.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); return g;
}
// A tussock of real blades, a metre tall before the instance scales it: thin,
// arching, some gone to seed, some snapped over. No alpha test for a phone's
// GPU to choke on, and nothing that turns to face you.
function bladeClump(n, segs, r, day = false) {
  const P = [], N = [], U = [], C = [], I = [];
  for (let i = 0; i < n; i++) {
    const a = _rand(0, 6.283), d = r * Math.sqrt(Math.random()), stem = Math.random() < 0.34, h = (stem ? _rand(0.72, 1.12) : _rand(0.30, 0.85)) * (1 - 0.25 * d / r), w = stem ? _rand(0.0024, 0.0034) : _rand(0.0034, 0.0056), yaw = _rand(0, 6.283);
    const lean = (stem ? _rand(0.04, 0.22) : _rand(0.14, 0.62)) * h, droop = stem ? 0.04 : _rand(0.08, 0.42), x = Math.cos(a) * d, z = Math.sin(a) * d, cx = Math.cos(yaw), sz = Math.sin(yaw), b0 = P.length / 3;
    const grey = Math.random() < 0.3, green = !stem && Math.random() < 0.10, tone = _rand(0.72, 1.12);
    const root = day ? [0.030, 0.062, 0.014] : [0.050, 0.040, 0.024], tip = day ? (stem ? [0.46, 0.44, 0.20] : grey ? [0.27, 0.38, 0.09] : [0.17, 0.32, 0.065]) : green ? [0.21, 0.22, 0.09] : grey ? [0.34, 0.31, 0.24] : [0.44, 0.355, 0.215];
    for (let k = 0; k <= segs; k++) {
      const u = k / segs, seed = stem ? 2.4 * _ss(0.72, 0.88, u) : 0, ww = w * (1 - u * u * (stem ? 0.3 : 0.80) + seed), off = lean * u * u, y = h * (u - droop * u * u * u);
      for (const sd of k === segs ? [0] : [-1, 1]) {
        P.push(x - sz * ww * sd + cx * off, y, z + cx * ww * sd + sz * off);
        N.push(cx * 0.35, 0.94, sz * 0.35); U.push(0.5, u);
        for (let e = 0; e < 3; e++) C.push((root[e] + (tip[e] - root[e]) * Math.pow(u, 1.15)) * tone);
      }
      if (k < segs - 1) { const b = b0 + k * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } else if (k === segs - 1) { const b = b0 + k * 2; I.push(b, b + 1, b + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I); return g;
}
const _rn = (x, y, z) => Math.sin(x * 2.1 + y * 1.3) * Math.cos(z * 1.9 - x * 0.7) * 0.5 + Math.sin(x * 4.3 - z * 3.1 + y * 2.2) * 0.25 + Math.cos(y * 5.7 + z * 4.9) * 0.125;
// Wood along a curve: a tapered tube with an uneven skin. `shade(u, a)` is
// the vertex tone (u along, a round it); the bark's grain runs with the limb.
function limb(pts, r0, r1, { sides = 7, segs = 8, rough = 0.1, shade = null, tone = 1, ends = false, inside = false } = {}) {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), fr = cv.computeFrenetFrames(segs, false), L = cv.getLength();
  const P = [], N = [], U = [], C = [], I = [], c = new THREE.Vector3(), n = new THREE.Vector3(), sd = Math.random() * 10, W = sides + 1;
  const ring = (u, fi, k) => {
    cv.getPointAt(Math.min(1, Math.max(0, u)), c); const r = (r0 + (r1 - r0) * u) * k;
    for (let j = 0; j <= sides; j++) {
      const a = (j % sides) / sides * 6.28319, rr = r * (1 + rough * 1.6 * _rn(Math.cos(a) * 1.2 + sd, u * L * 1.6 / Math.max(0.12, r0 * 5), Math.sin(a) * 1.2));
      n.copy(fr.normals[fi]).multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[fi], Math.sin(a));
      P.push(c.x + n.x * rr, c.y + n.y * rr, c.z + n.z * rr); const f = inside ? -1 : 1; N.push(n.x * f, n.y * f, n.z * f); U.push(j / sides * Math.max(1, Math.round(r0 * 13)), u * L * 1.5);
      const t = tone * (shade ? shade(u, a, c.y + n.y * rr) : 1); C.push(t, t * 0.98, t * 0.95);
    }
  };
  for (let i = 0; i <= segs; i++) ring(i / segs, i, 1);
  if (ends) { ring(1, segs, 0.02); }
  const rings = segs + 1 + (ends ? 1 : 0);
  for (let k = 0; k < rings - 1; k++) for (let j = 0; j < sides; j++) { const a = k * W + j, b = a + 1, d = a + W, e = d + 1; if (inside) I.push(a, d, b, b, d, e); else I.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I); return g;
}
// One field stone, blocky and worn, about ±1 in each direction: walls,
// tumbled stones and pebbles are all this, turned and scaled.
function chunkGeometry(detail, seed, boxy = 0.62, flatTop = 0) {
  const g = new THREE.IcosahedronGeometry(1, detail), pos = g.attributes.position, uv = new Float32Array(pos.count * 2), col = new Float32Array(pos.count * 3).fill(1), v = new THREE.Vector3();
  for (let j = 0; j < pos.count; j++) {
    v.fromBufferAttribute(pos, j); const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)), k = (1 + (0.86 / m - 1) * boxy) * (1 + 0.16 * _rn(v.x * 1.5 + seed, v.y * 1.5, v.z * 1.5 - seed) + 0.07 * _rn(v.x * 3.7, v.y * 3.7 + seed, v.z * 3.7));
    v.multiplyScalar(k); if (flatTop && v.y > flatTop) v.y = flatTop + (v.y - flatTop) * 0.06; pos.setXYZ(j, v.x, v.y, v.z);
  }
  // Icosahedra share no vertices: weld the normals by where the points are.
  g.computeVertexNormals();
  const nr = g.attributes.normal, sum = new Map(), key = (j) => `${Math.round(pos.getX(j) * 500)},${Math.round(pos.getY(j) * 500)},${Math.round(pos.getZ(j) * 500)}`;
  for (let j = 0; j < pos.count; j++) { const q = key(j), s = sum.get(q) || sum.set(q, new THREE.Vector3()).get(q); s.x += nr.getX(j); s.y += nr.getY(j); s.z += nr.getZ(j); }
  // Texture is boxed on by each facet's own direction, so it never smears.
  for (let j = 0; j < pos.count; j += 3) {
    const ax = Math.abs(nr.getX(j)), ay = Math.abs(nr.getY(j)), az = Math.abs(nr.getZ(j)), q = ay > ax && ay > az ? 0 : ax > az ? 1 : 2;
    for (let e = j; e < j + 3; e++) { uv[e * 2] = (q === 1 ? pos.getZ(e) : pos.getX(e)) * 0.13 + seed + q * 0.31; uv[e * 2 + 1] = (q === 0 ? pos.getZ(e) : pos.getY(e)) * 0.13 + q * 0.47; }
  }
  for (let j = 0; j < pos.count; j++) { const s = sum.get(key(j)).normalize(); nr.setXYZ(j, s.x, s.y, s.z); }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

// ---------- The dry trail ----------
// One stony footpath on an overgrown hillside, five hours of one day: open
// ground in a hazy morning, flat noon, a last low sun, dusk under the oaks,
// and the damp hollow when there is hardly any light left. The grass closes
// in, the banks rise and the path narrows with the rung. `half` is half the
// path's width, `grass` how tall it stands beside it, `bound` how far you and
// the snake can go sideways (the wall on the left, the bank on the right).
const TRAILS = [
  { hour: "morning", weather: "hazy", half: 1.20, wind: 0.70, grass: 0.46, bound: 2.7, bankH: 0.35, trees: 0, scrub: 7, damp: 0, litter: 0.4,
    rock: [0.98, 1.34, 0.36], logZ: 0.4, holeZ: null, skinZ: null, sticks: [2.3, -2.6, -5.0],
    sun: [156, 40], sunC: 0xffeccd, sunI: 2.1, hemi: [0xc3cdd4, 0x6a5e46, 0.62], fog: [0xbfbdb0, 9, 40], glow: [0xffe6b8, 0.0], back: 0.10,
    sky: { top: 0x8196ab, mid: 0xb4bfc3, hz: 0xcfcbbb, glow: 0xffeccc, glowI: 0.35, disc: 0, cloud: 0.34, gain: 0.86 } },
  { hour: "noon", weather: "clear", half: 1.00, wind: 0.60, grass: 0.56, bound: 2.4, bankH: 0.65, trees: 0, scrub: 8, damp: 0, litter: 0.6,
    rock: [0.88, 1.20, 0.27], logZ: 0.9, holeZ: -0.6, skinZ: 1.7, sticks: [2.7, -0.6, -4.2],
    sun: [205, 67], sunC: 0xfff6e6, sunI: 3.7, hemi: [0xb4c6d6, 0x7a6846, 0.46], fog: [0xcbc4ac, 14, 44], glow: [0xffe2b0, 0.0], back: 0.05,
    sky: { top: 0x587da4, mid: 0x9cb2c0, hz: 0xd2ccb8, glow: 0xfff4dc, glowI: 0.25, disc: 0, cloud: 0.12, gain: 0.95 } },
  { hour: "golden", weather: "clear", half: 0.82, wind: 0.50, grass: 0.72, bound: 2.1, bankH: 0.85, trees: 1, scrub: 9, damp: 0, litter: 0.8,
    rock: null, logZ: -1.6, holeZ: 0.6, skinZ: 2.0, sticks: [1.2, -2.2, -6.0],
    sun: [-8, 15], sunC: 0xffc496, sunI: 3.2, hemi: [0x8c98a8, 0x5a4a38, 0.80], fog: [0xab9076, 7, 32], glow: [0xffc684, 0.0], back: 0.30,
    sky: { top: 0x566678, mid: 0xaa9a8a, hz: 0xdcb890, glow: 0xffc084, glowI: 0.9, disc: 1, cloud: 0.30, gain: 0.78 } },
  { hour: "dusk", weather: "clear", half: 0.62, wind: 0.34, grass: 0.78, bound: 1.8, bankH: 1.15, trees: 7, scrub: 9, damp: 0.30, litter: 1.3,
    rock: [0.76, 1.14, 0.26], logZ: 2.1, holeZ: 0.9, skinZ: 2.3, sticks: [2.9, 0.3, -4.4],
    sun: [-20, 24], sunC: 0xd29a80, sunI: 1.7, hemi: [0x76839c, 0x3a3228, 0.80], fog: [0x54535a, 3.5, 22], glow: [0xc8bab4, 9], back: 0.30,
    sky: { top: 0x2b374c, mid: 0x6c6470, hz: 0xb08068, glow: 0xd88a60, glowI: 0.5, disc: 0, cloud: 0.42, gain: 0.70 } },
  { hour: "dusk", weather: "overcast", half: 0.68, wind: 0.26, grass: 0.66, bound: 1.8, bankH: 1.55, trees: 9, scrub: 8, damp: 0.95, litter: 1.6,
    rock: null, logZ: 2.0, holeZ: 0.5, skinZ: 1.7, sticks: [2.45, -3.0, -5.2],
    sun: [12, 52], sunC: 0x9fb2d0, sunI: 1.25, hemi: [0x66789a, 0x2c2a26, 1.30], fog: [0x252d38, 3.0, 15], glow: [0xb4c2d6, 15], back: 0.15,
    sky: { top: 0x121a28, mid: 0x26303f, hz: 0x465260, glow: 0x5a6a80, glowI: 0.2, disc: 0, cloud: 0.5, gain: 0.80 } },
];
// The reserve: the same path, the same five trials, on one fine day in early
// summer. The sun is behind you or to one side, so the snake is in good light.
const FAIR = { top: 0x2f70ba, mid: 0x7cb2e2, hz: 0xcfe3ef, glow: 0xfff2dc, glowI: 0.16, disc: 0, cloud: 0.50, gain: 1 };
const RESERVE = [
  { hour: "morning",   trees: 3, sun: [-126, 40], sunC: 0xffefd6, sunI: 3.5, hemi: [0xb9d6f2, 0x7d8b4c, 1.05], fog: [0xcddfe9, 22, 92], back: 0.10, sky: FAIR },
  { hour: "morning",   trees: 3, sun: [148, 52], sunC: 0xfff6e6, sunI: 3.7, hemi: [0xbcd8f2, 0x7f8d4c, 1.05], fog: [0xcddfea, 24, 98], back: 0.08, sky: { ...FAIR, cloud: 0.46 } },
  { hour: "noon",      trees: 4, sun: [-160, 62], sunC: 0xfffaf0, sunI: 3.7, hemi: [0xc0daf0, 0x82904e, 1.10], fog: [0xd0e1ea, 24, 98], back: 0.08, sky: { ...FAIR, cloud: 0.54 } },
  { hour: "afternoon", trees: 6, sun: [128, 47], sunC: 0xfff0d8, sunI: 3.7, hemi: [0xbad6f0, 0x7f8c4c, 1.30], fog: [0xcfdfe6, 22, 90], back: 0.12, sky: { ...FAIR, cloud: 0.48 } },
  { hour: "afternoon", trees: 7, sun: [-162, 40], sunC: 0xffe4be, sunI: 4.0, hemi: [0xb9d2ec, 0x868a4c, 1.40], fog: [0xdfe0d8, 24, 94], back: 0.16, sky: { ...FAIR, top: 0x3472b6, mid: 0x86b7e0, hz: 0xe6e5da, cloud: 0.52 } },
].map((d, i) => ({ ...TRAILS[i], day: true, weather: "clear", damp: 0, litter: 0.22, glow: [0xffffff, 0], ...d }));
const SKY_VERT = "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const SKY_FRAG = `
varying vec3 vD; uniform vec3 uTop, uMid, uHz, uGlow, uSunD, uFogC; uniform float uGlowI, uDisc, uCloud, uGain, uT, uDim; uniform sampler2D uN;
void main() {
  vec3 d = normalize(vD); float y = d.y, s = max(dot(d, uSunD), 0.0);
  vec3 c = mix(uHz, uMid, smoothstep(-0.02, 0.24, y)); c = mix(c, uTop, smoothstep(0.14, 0.80, y));
  c += uGlow * uGlowI * (0.30 * pow(s, 4.0) + 0.42 * pow(s, 22.0));
  if (y > 0.01) {
    vec2 p = d.xz / (y + 0.20);
    float n = texture2D(uN, p * vec2(0.050, 0.085) + vec2(uT * 0.0005, 0.0)).r * 0.68 + texture2D(uN, p * vec2(0.16, 0.24) - vec2(uT * 0.0007, 0.3)).r * 0.32;
    float k = smoothstep(0.78 - uCloud, 1.10 - uCloud, n) * smoothstep(0.01, 0.16, y);
    c = mix(c, mix(uHz * 0.80, uHz * 1.12 + uGlow * uGlowI * 0.35 * pow(s, 3.0), clamp(1.5 - n * 1.3, 0.0, 1.0)), k * 0.62);
  }
  c += uGlow * uDisc * (5.0 * smoothstep(0.99955, 0.99985, s) + 0.9 * pow(s, 260.0));
  c = mix(uFogC, c * uGain, smoothstep(-0.01, 0.13, y)) * uDim;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// The reserve's sky: fair-weather cloud, white on top and grey-blue beneath,
// and two lines of wooded hills a long way off.
const DAY_SKY_FRAG = `
varying vec3 vD; uniform vec3 uTop, uMid, uHz, uGlow, uSunD, uFogC; uniform float uGlowI, uDisc, uCloud, uGain, uT, uDim; uniform sampler2D uN;
void main() {
  vec3 d = normalize(vD); float y = d.y, s = max(dot(d, uSunD), 0.0);
  vec3 c = mix(uHz, uMid, smoothstep(0.0, 0.26, y)); c = mix(c, uTop, smoothstep(0.14, 0.78, y));
  c += uGlow * uGlowI * (0.30 * pow(s, 4.0) + 0.42 * pow(s, 22.0));
  if (y > 0.01) {
    vec2 p = d.xz / (y + 0.16) * 0.115 + vec2(uT * 0.0004, 0.0), q = normalize(uSunD.xz) * 0.022;
    float n = texture2D(uN, p).r * 0.62 + texture2D(uN, p * 2.9 + 0.31).r * 0.27 + texture2D(uN, p * 8.1 + 0.7).r * 0.11;
    float up = texture2D(uN, p + q).r * 0.62 + texture2D(uN, p * 2.9 + 0.31 + q * 2.0).r * 0.38, e = 1.0 - uCloud;
    float k = smoothstep(e, e + 0.17, n) * smoothstep(0.03, 0.18, y), lit = clamp(0.72 + (n - up) * 2.6 - (n - e) * 0.9, 0.0, 1.0);
    c = mix(c, mix(vec3(0.60, 0.68, 0.78), vec3(1.0, 0.99, 0.97), lit), k * 0.92);
  }
  c *= uGain;
  float az = atan(d.x, -d.z), h1 = 0.092 + 0.026 * sin(az * 3.0 + 1.0) + 0.013 * sin(az * 8.0) + 0.004 * sin(az * 37.0), h2 = 0.064 + 0.022 * sin(az * 4.0 + 3.6) + 0.010 * sin(az * 11.0 + 1.0) + 0.005 * sin(az * 61.0) * sin(az * 23.0);
  float wd = texture2D(uN, vec2(az * 1.9, y * 6.0)).r;
  c = mix(c, mix(vec3(0.27, 0.40, 0.44), uFogC, 0.52), smoothstep(h1 + 0.003, h1 - 0.003, y));
  c = mix(c, mix(vec3(0.12, 0.24, 0.10) * (0.6 + 0.9 * wd), uFogC, 0.34), smoothstep(h2 + 0.003, h2 - 0.003, y));
  gl_FragColor = vec4(c * uDim, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function buildTrail(scene, rung, snakeZ, renderer, place = null) {
  const DAY = place === "reserve", M = (DAY ? RESERVE : TRAILS)[rung], TIER = sceneQuality(), LOW = TIER === "low";
  const tier = (hi, md, lo) => (TIER === "high" ? hi : TIER === "medium" ? md : lo);
  const pieces = [], textures = [];
  const dress = (o) => { o.userData.noCollide = true; scene.add(o); pieces.push(o); return o; };
  const S0 = Math.random() < 0.5 ? -1 : 1;         // the side the rock lies on; the log takes the other
  const pathX = (z) => M.wind * Math.sin(-z * 0.28);
  const wallX = (z) => -(M.bound + 0.60) + 0.10 * Math.sin(z * 0.9 + 1);
  // Flat where anyone walks; a bank on the right, rough ground behind the
  // wall on the left, low hills beyond.
  const groundY = (x, z) => {
    const r = Math.hypot(x, z + 3), k = _ss(12, 32, r);
    let y = -1 + k * (1.3 + 1.1 * Math.sin(x * 0.17 + 0.8) * Math.cos(z * 0.13 + 0.4) + 0.6 * Math.sin(x * 0.07 - z * 0.11));
    const b = x - (M.bound + 0.18 + 0.14 * Math.sin(z * 0.7)), l = -(M.bound + 0.95) - x;
    if (b > 0) y += M.bankH * _ss(0, 2.2, b) * (0.86 + 0.14 * Math.sin(z * 0.5 + 1)) + 0.05 * _ss(0, 0.6, b) * Math.sin(x * 3.1 + z * 2.3);
    if (l > 0) y += M.bankH * 0.75 * _ss(0, 2.6, l);
    return y;
  };

  // ---- light and sky ----
  const col = (h) => new THREE.Color(h);
  const az = M.sun[0] * Math.PI / 180, el = M.sun[1] * Math.PI / 180, sunD = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  const sun = new THREE.DirectionalLight(M.sunC, M.sunI);
  sun.target.position.set(0, -1, -2.2); sun.position.copy(sun.target.position).addScaledVector(sunD, 17);
  // The low tier casts too — one 512 PCF map from this light only (the place
  // stays a receiver there): the animal's shadow on the ground is what puts it
  // in front of you, and the frame governor sheds it first if the phone can't
  // afford it.
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(TIER === "high" ? 2048 : LOW ? 512 : 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 40 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target); pieces.push(sun, sun.target);
  const hemi = new THREE.HemisphereLight(M.hemi[0], M.hemi[1], M.hemi[2]); scene.add(hemi); pieces.push(hemi);
  // The last light: what comes down through the gap in the leaves, onto the
  // snake's patch (only the two darkest rungs need it).
  const glow = new THREE.PointLight(M.glow[0], M.glow[1], 9, 1.9); glow.position.set(pathX(snakeZ) + (M.rock ? S0 * M.rock[0] * 0.8 : 0), 1.7, snakeZ + 0.7);
  if (M.glow[1]) { scene.add(glow); pieces.push(glow); }
  const fogBase = col(M.fog[0]);
  scene.fog = new THREE.Fog(fogBase.clone(), M.fog[1], M.fog[2]);
  scene.background = fogBase.clone();
  const K = M.sky, skyU = { uTop: { value: col(K.top) }, uMid: { value: col(K.mid) }, uHz: { value: col(K.hz) }, uGlow: { value: col(K.glow) }, uGlowI: { value: K.glowI }, uDisc: { value: K.disc }, uCloud: { value: K.cloud }, uGain: { value: K.gain }, uSunD: { value: sunD }, uFogC: { value: scene.fog.color }, uT: { value: 0 }, uDim: { value: 1 }, uN: { value: cloudTexture() } };
  textures.push(skyU.uN.value);
  const sky = dress(new THREE.Mesh(new THREE.SphereGeometry(38, 32, 20), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: DAY ? DAY_SKY_FRAG : SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false })));
  sky.renderOrder = -10; sky.frustumCulled = false; sky.userData.noPick = sky.userData.ssaoSkip = true;
  // Image-based light from this same sky, computed small on the CPU: a
  // texture the engine can bake again if the GPU context is lost.
  let env = null;
  if (renderer) try {
    const W = 128, H = 64, D = new Uint16Array(W * H * 4), h16 = THREE.DataUtils.toHalfFloat, c = new THREE.Color(), gnd = col(M.hemi[1]).multiplyScalar(0.55 * K.gain);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const v = ((y + 0.5) / H - 0.5) * Math.PI, u = ((x + 0.5) / W - 0.5) * 6.28319, dy = Math.sin(v), s = Math.max(0, Math.cos(v) * Math.cos(u) * sunD.x + dy * sunD.y + Math.cos(v) * Math.sin(u) * sunD.z);
      if (dy < 0) c.copy(gnd); else { c.copy(skyU.uHz.value).lerp(skyU.uMid.value, _ss(-0.02, 0.24, dy)).lerp(skyU.uTop.value, _ss(0.14, 0.8, dy)); const g = K.glowI * (0.3 * Math.pow(s, 4) + 0.42 * Math.pow(s, 22)); c.r += skyU.uGlow.value.r * g; c.g += skyU.uGlow.value.g * g; c.b += skyU.uGlow.value.b * g; c.multiplyScalar(K.gain); }
      D[i] = h16(c.r); D[i + 1] = h16(c.g); D[i + 2] = h16(c.b); D[i + 3] = h16(1);
    }
    const eq = new THREE.DataTexture(D, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
    eq.mapping = THREE.EquirectangularReflectionMapping; eq.magFilter = eq.minFilter = THREE.LinearFilter; eq.wrapS = THREE.RepeatWrapping; eq.needsUpdate = true;
    const gl = renderer.getContext();
    if (gl && !gl.isContextLost()) { const gen = new THREE.PMREMGenerator(renderer); env = gen.fromEquirectangular(eq).texture; scene.environment = env; gen.dispose(); }
    textures.push(eq);
  } catch (e) { console.warn("[snakes] sky light:", e); }

  // ---- stone ----
  const stone = stoneMaps(); textures.push(stone.map); if (stone.normal) textures.push(stone.normal);
  const stoneMat = new THREE.MeshStandardMaterial({ map: stone.map, normalMap: stone.normal, roughness: 0.93 - 0.35 * M.damp, envMapIntensity: 0.55, vertexColors: true });
  stoneMat.color.setScalar(DAY ? 1.35 : 1 - 0.38 * M.damp);
  if (stone.normal) stoneMat.normalScale.set(0.9, 0.9);
  const solid = [];                                  // circles you can't walk through
  const clear = [];                                  // circles nothing grows in
  const statics = [];                                // stone, one mesh
  // The basking rock: the worn back of an outcrop, half sunk. The mesh, the
  // snake's belly line (rockLiftAt) and where your feet stop all read the
  // same outline, so it is solid: you can't stand in the snake's own place.
  const RK = M.rock ? { x: pathX(snakeZ) + S0 * M.rock[0], z: snakeZ, r: M.rock[1], h: M.rock[2], a: _rand(0, 6), b: _rand(0, 6), c: _rand(0, 6) } : null;
  const rockEdge = (a) => RK.r * (1 + 0.09 * Math.sin(2 * a + RK.a) + 0.06 * Math.sin(3 * a + RK.b) + 0.025 * Math.sin(7 * a + RK.c));
  function rockLiftAt(x, z) {
    if (!RK) return 0;
    const dx = x - RK.x, dz = z - RK.z, r = Math.hypot(dx, dz);
    if (r > RK.r * 1.2) return 0;
    const u = r / rockEdge(Math.atan2(dz, dx));
    // (higher at the back: its face is turned to you, and so is what lies on it)
    if (u >= 1) return 0;
    const p = 1 - _ss(0.50, 1.0, u), k = dx * Math.cos(RK.a) + dz * Math.sin(RK.a) + 0.10 * Math.sin((dx * Math.sin(RK.a) - dz * Math.cos(RK.a)) * 5 + RK.b);
    // (a slab has come away on one side; the rest is worn in shallow swells)
    return RK.h * p * (1 - 0.42 * dz / RK.r) * (1 + 0.10 * Math.sin(dx * 2.7 + RK.a) * Math.cos(dz * 2.3 + RK.b)) * (1 - 0.42 * _ss(0.40, 0.52, k / RK.r)) + 0.022 * p * _rn(dx * 2.6 + RK.c, 0, dz * 2.6);
  }
  if (RK) {
    const NR = LOW ? 14 : 34, NA = LOW ? 44 : 110, P = [0, rockLiftAt(RK.x, RK.z), 0], I = [], ring = (i) => 1 + (i - 1) * NA;
    for (let i = 1; i <= NR; i++) for (let j = 0; j < NA; j++) {
      const a = j / NA * 6.28319, u = i / NR * 1.06, r = rockEdge(a) * u, x = Math.cos(a) * r, z = Math.sin(a) * r;
      P.push(x, u > 1 ? -0.05 : rockLiftAt(RK.x + x, RK.z + z) + 0.010 * _rn(x * 3.1, 0, z * 3.1) * _ss(1.0, 0.8, u) * _ss(0.42, 0.6, u) - 0.004, z);
    }
    for (let j = 0; j < NA; j++) I.push(0, 1 + (j + 1) % NA, 1 + j);
    for (let i = 1; i < NR; i++) for (let j = 0; j < NA; j++) { const a = ring(i) + j, b = ring(i) + (j + 1) % NA, c = a + NA, d = b + NA; I.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const n = P.length / 3, uv = new Float32Array(n * 2), c = new Float32Array(n * 3), ou = Math.random(), ov = Math.random(), arc = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      // Texture runs along the surface, not straight down through it: laid
      // flat, it smeared into streaks on the rock's sides.
      if (i) { const q = i <= NA ? 0 : i - NA; arc[i] = arc[q] + Math.hypot(P[i * 3] - P[q * 3], P[i * 3 + 1] - P[q * 3 + 1], P[i * 3 + 2] - P[q * 3 + 2]); }
      const y = P[i * 3 + 1], k = 0.30 + 0.70 * _ss(-0.01, RK.h * 0.5, y), r = Math.hypot(P[i * 3], P[i * 3 + 2]) || 1; uv[i * 2] = P[i * 3] / r * arc[i] / 1.8 + ou; uv[i * 2 + 1] = P[i * 3 + 2] / r * arc[i] / 1.8 + ov; c[i * 3] = k * 1.12; c[i * 3 + 1] = k * 1.08; c[i * 3 + 2] = k; }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    statics.push(g.translate(RK.x, -1, RK.z).toNonIndexed());
    solid.push({ x: RK.x, z: RK.z, r: RK.r - 0.28 });
  }
  // The lantern's stone, off the path, seen past the snake.
  const LAMP = { x: pathX(snakeZ - 1.5) - S0 * (M.half + 0.24), z: snakeZ - (rung === 4 ? 1.15 : 1.7) };
  const setStone = (x, z, w, h, d, sink, flat, shade = 1) => {
    const g = chunkGeometry(LOW ? 2 : 3, Math.random() * 9, 0.55, flat); g.scale(w, h, d); g.rotateY(_rand(0, 3)); g.translate(0, h * sink, 0);
    const p = g.attributes.position, c = g.attributes.color; let top = 0;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = (0.28 + 0.72 * _ss(-0.01, h * 0.7, y)) * shade; top = Math.max(top, y); c.setXYZ(i, k, k, k); }
    statics.push(g.translate(x, groundY(x, z), z)); return groundY(x, z) + top;
  };
  LAMP.y = setStone(LAMP.x, LAMP.z, 0.27, 0.30, 0.24, 0.35, 0.5) - 0.010;
  solid.push({ x: LAMP.x, z: LAMP.z, r: 0.22 });
  clear.push([LAMP.x, LAMP.z, 0.42], [LAMP.x + S0 * 0.12, LAMP.z + 0.45, 0.36], [LAMP.x + S0 * 0.22, LAMP.z + 0.9, 0.30]);   // and nothing stands between it and you

  // ---- wood ---- the hollow log, fallen branches, scrub, trunks and roots.
  const bark = barkMaps(); textures.push(bark.map); if (bark.normal) textures.push(bark.normal);
  const barkMat = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normal, roughness: 0.94 - 0.25 * M.damp, envMapIntensity: 0.5, vertexColors: true, side: THREE.DoubleSide });
  barkMat.color.setScalar(DAY ? 1.5 : 1 - 0.35 * M.damp);
  if (bark.normal) barkMat.normalScale.set(0.8, 0.8);
  const wood = [];
  // The log lies beside the path with its hollow end toward you.
  const LG = { r: 0.25, len: 2.2, x: pathX(M.logZ) - S0 * (M.half + 0.36), z: M.logZ, dx: -S0 * 0.33, dz: -0.944 };
  const logSeg = () => ({ ax: LG.x, az: LG.z, bx: LG.x + LG.dx * LG.len, bz: LG.z + LG.dz * LG.len });
  const segDist = (px, pz, sg) => {
    const vx = sg.bx - sg.ax, vz = sg.bz - sg.az, k = Math.max(0, Math.min(1, ((px - sg.ax) * vx + (pz - sg.az) * vz) / (vx * vx + vz * vz)));
    return Math.hypot(px - (sg.ax + vx * k), pz - (sg.az + vz * k));
  };
  {
    const y = -1 + LG.r * 0.72, at = (d, up = 0) => [LG.x + LG.dx * d, y + up, LG.z + LG.dz * d], sides = LOW ? 12 : 22, foot = (u, a, yy) => 0.35 + 0.65 * _ss(-1.02, -0.72, yy);
    const outer = limb([at(0), at(0.8, 0.012), at(1.5, -0.008), at(LG.len)], LG.r, LG.r * 0.84, { sides, segs: LOW ? 7 : 14, rough: 0.13, shade: foot, ends: true });
    const inner = limb([at(0), at(0.3, 0.01), at(0.7, 0.012), at(1.0)], LG.r * 0.74, LG.r * 0.55, { sides, segs: 5, rough: 0.16, inside: true, ends: true, shade: (u) => 0.34 * Math.pow(1 - u, 5) + 0.004 });
    // The broken rim: splintered back and forth, pale rotten wood between.
    const po = outer.attributes.position, pi = inner.attributes.position, W = sides + 1, P = [], N = [], U = [], C = [], I = [];
    const jag = Array.from({ length: sides }, () => _rand(-0.05, 0.10));
    for (let j = 0; j < W; j++) { const d = jag[j % sides], d2 = d * 0.6 + 0.025; po.setXYZ(j, po.getX(j) + LG.dx * d, po.getY(j), po.getZ(j) + LG.dz * d); pi.setXYZ(j, pi.getX(j) + LG.dx * d2, pi.getY(j), pi.getZ(j) + LG.dz * d2); }
    for (const [p, t] of [[po, 0.95], [pi, 0.30]]) for (let j = 0; j < W; j++) { P.push(p.getX(j), p.getY(j), p.getZ(j)); N.push(-LG.dx, 0, -LG.dz); U.push(j / sides * 3, t * 0.12); C.push(t * 1.25, t * 1.1, t * 0.88); }
    for (let j = 0; j < sides; j++) I.push(j, j + W, j + 1, j + 1, j + W, j + W + 1);   // facing out of the log, at you
    const rim = new THREE.BufferGeometry(); rim.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); rim.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); rim.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); rim.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); rim.setIndex(I);
    wood.push(outer, inner, rim);
    for (let k = 0; k < 6; k++) solid.push({ x: LG.x + LG.dx * LG.len * (k + 0.3) / 6, z: LG.z + LG.dz * LG.len * (k + 0.3) / 6, r: LG.r });
    clear.push([LG.x - LG.dx * 0.3, LG.z - LG.dz * 0.3, 0.34]);
  }
  // Fallen branches at the path's edge, weathered grey, as thick as a snake
  // and lying the way one lies. Honest: a second look finds the snapped end
  // and the side twig.
  M.sticks.slice(0, LOW ? 2 : 3).forEach((z, i) => {
    if (Math.abs(z - snakeZ) < 1.1 || (RK && Math.hypot(z - RK.z) < RK.r)) return;
    const sd = i % 2 ? S0 : -S0, x0 = pathX(z) + sd * (M.half - 0.10), yaw = _rand(-0.7, 0.7) + (i % 2 ? 0.4 : 1.3), L = _rand(0.95, 1.35), r = 0.017 + 0.004 * rung * 0.5, ph = _rand(0, 6), pts = [], cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let k = 0; k <= 8; k++) { const u = k / 8 - 0.5, w = 0.10 * Math.sin(u * 8.4 + ph) * (1 - 0.3 * u); pts.push([x0 + (u * L) * cy - w * sy, -1 + r * 0.85 + 0.008 * Math.sin(k * 2.1 + ph), z + (u * L) * sy + w * cy]); }
    wood.push(limb(pts, r, r * 0.45, { sides: LOW ? 6 : 9, segs: LOW ? 14 : 26, rough: 0.16, ends: true, shade: (u) => 0.72 + 0.34 * Math.sin(u * 46 + ph) * Math.sin(u * 17) }));
    const q = pts[5]; wood.push(limb([q, [q[0] + 0.07 * cy - 0.05 * sy, q[1] + 0.035, q[2] + 0.07 * sy + 0.05 * cy], [q[0] + 0.13 * cy - 0.12 * sy, q[1] + 0.05, q[2] + 0.13 * sy + 0.12 * cy]], r * 0.5, r * 0.18, { sides: 5, segs: 3, ends: true, tone: 0.8 }));
    for (let k = 0; k <= 8; k += 2) clear.push([pts[k][0], pts[k][2], 0.10]);
  });
  // Thorn scrub: bare arching stems, a few leaves. Things to look into.
  const cards = [];                                  // leaf sprigs: x, y, z, radii, size, column, tone
  const BUSHES = [];
  for (let i = 0, tries = 0; i < Math.round(M.scrub * (LOW ? 0.7 : 1)) && tries < 200; tries++) {
    const sd = i % 2 ? 1 : -1, z = 5.6 - (i + _rand(0.1, 0.9)) / M.scrub * 17, x = sd * (M.bound + (sd < 0 ? 1.25 : 0.95) + _rand(0, i < 5 ? 0.7 : 2.6)), g0 = groundY(x, z);
    if (BUSHES.some((b) => Math.hypot(b[0] - x, b[2] - z) < 1.1) || (M.holeZ != null && sd > 0 && Math.abs(z - M.holeZ) < 1.5)) continue;
    i++; BUSHES.push([x, 0, z]); const H = _rand(0.8, 1.35);
    for (let k = 0; k < (LOW ? 6 : 12); k++) {
      const a = _rand(0, 6.283), out = _rand(0.35, 0.95), h = H * _rand(0.7, 1.1), cx = Math.cos(a), sz = Math.sin(a), pts = [[x + cx * 0.05, g0 - 0.03, z + sz * 0.05], [x + cx * out * 0.25, g0 + h * 0.55, z + sz * out * 0.25], [x + cx * out * 0.65, g0 + h * 0.95, z + sz * out * 0.65], [x + cx * out * 1.05, g0 + h * _rand(0.7, 1.05), z + sz * out * 1.05]];
      wood.push(limb(pts, _rand(0.009, 0.016), 0.003, { sides: 3, segs: 5, rough: 0, tone: _rand(0.45, 0.85) }));
      for (let e = 0; e < (LOW ? 1 : 3); e++) { const b = pts[1 + e % 3], da = a + _rand(-1.6, 1.6), l = _rand(0.18, 0.42); wood.push(limb([b, [b[0] + Math.cos(da) * l * 0.5, b[1] + l * _rand(0.1, 0.5), b[2] + Math.sin(da) * l * 0.5], [b[0] + Math.cos(da) * l, b[1] + l * _rand(0.0, 0.7), b[2] + Math.sin(da) * l]], 0.005, 0.0018, { sides: 3, segs: 2, rough: 0, tone: _rand(0.4, 0.8) })); }
    }
    if (DAY) { const fl = Math.random() < 0.4; for (let k = 0; k < tier(30, 22, 12); k++) cards.push([x, g0 + H * 0.50, z, 0.66, H * 0.42, 0.66, _rand(0.46, 0.70), fl && Math.random() < 0.7 ? 1 : 0, _rand(0.85, 1.1)]); }
    else for (let k = 0; k < tier(18, 13, 8); k++) cards.push([x, g0 + H * 0.62, z, 0.62, H * 0.46, 0.62, _rand(0.30, 0.52), Math.random() < 0.62 ? 1 : 0, 0.9]);
  }
  const HZ = M.holeZ;
  // Trees over the path on the dark rungs, their roots across its edge.
  const trunks = [];
  // In the reserve they stand in full leaf, well apart, back from the path.
  for (let i = 0; DAY && i < M.trees; i++) {
    const sd = i % 2 ? S0 : -S0, close = rung > 2;
    // (Its shade must not fall where the snake lies: that stays in the sun.)
    let x, z; const shades = () => { const k = 4.4 / sunD.y; return Math.hypot((x - sunD.x * k - pathX(snakeZ)) * 0.8, z - sunD.z * k - snakeZ) < 3.0; };
    for (let n = 0; n < 12; n++) { z = (close ? 3.2 : 0.6) - (i + _rand(0.1, 0.9)) * (close ? 2.5 : 4.0) - n * 0.5; x = sd * (M.bound + (close ? _rand(1.0, 1.7) : _rand(2.4, 4.2)) + n * 0.15); if (!shades()) break; }
    if (shades() || trunks.some(([a, b]) => Math.hypot(a - x, b - z) < 1.6)) continue;
    const g0 = groundY(x, z), H = _rand(4.6, 6.2), r = _rand(0.14, 0.20), tx = x + _rand(-0.3, 0.3), tz = z + _rand(-0.3, 0.3), cy = g0 + H * 0.70, R = H * _rand(0.34, 0.42);
    trunks.push([x, z, r]); clear.push([x, z, r + 0.12]);
    wood.push(limb([[x, g0 - 0.25, z], [x + 0.03, g0 + 0.5, z], [(x + tx) / 2, g0 + H * 0.4, (z + tz) / 2], [tx, g0 + H * 0.78, tz]], r * 1.35, r * 0.36, { sides: LOW ? 8 : 12, segs: LOW ? 6 : 10, rough: 0.10, tone: 1.25 }));
    const nB = LOW ? 5 : 7;
    for (let b = 0; b < nB; b++) {
      const a = b * 2.4 + i, top = b === 0, out = top ? 0 : R * _rand(0.45, 0.66), bx = tx + Math.cos(a) * out, bz = tz + Math.sin(a) * out, by = top ? g0 + H * 0.90 : cy + R * _rand(-0.34, 0.30), br = R * _rand(0.46, 0.60);
      if (!top) wood.push(limb([[(x + tx) / 2, g0 + H * _rand(0.38, 0.52), (z + tz) / 2], [(tx + bx) / 2, by - 0.35, (tz + bz) / 2], [bx, by, bz]], r * 0.42, 0.02, { sides: LOW ? 4 : 6, segs: 4, rough: 0.08, tone: 1.1 }));
      for (let c = 0; c < tier(26, 18, 10); c++) cards.push([bx, by, bz, br, br * 0.72, br, _rand(0.85, 1.25) * (LOW ? 1.35 : 1), 0, _rand(0.80, 1.05) * (0.86 + 0.22 * _ss(cy - R * 0.5, cy + R * 0.5, by))]);
    }
  }
  for (let i = 0; !DAY && i < (LOW ? Math.min(6, M.trees) : M.trees); i++) {
    const dead = M.trees === 1, sd = dead ? -1 : i % 2 ? 1 : -1, z = dead ? snakeZ - 3.4 : 5.4 - (i + _rand(0.2, 0.8)) * (LOW ? 2.6 : 1.75), x = sd * (M.bound + (dead ? 2.2 : sd < 0 ? _rand(0.95, 1.5) : _rand(0.55, 1.2))), g0 = groundY(x, z), H = _rand(4.4, 5.8), r = _rand(0.13, 0.21), top = [x - sd * _rand(0.3, 0.9), g0 + H, z + _rand(-0.6, 0.6)];
    trunks.push([x, z, r]); clear.push([x, z, r + 0.12]);
    const bole = [[x + sd * 0.04, g0 - 0.25, z], [x, g0 + 0.5, z], [x - sd * _rand(0.05, 0.35), g0 + H * 0.5, z + _rand(-0.25, 0.25)], top];
    const boleAt = (h) => { let k = 0; while (k < 2 && h > bole[k + 1][1]) k++; const a = bole[k], b = bole[k + 1], u = Math.max(0, Math.min(1, (h - a[1]) / (b[1] - a[1]))); return [a[0] + (b[0] - a[0]) * u, h, a[2] + (b[2] - a[2]) * u]; };   // branches grow out of the trunk where it IS at their height
    wood.push(limb(bole, r * 1.25, r * 0.42, { sides: LOW ? 8 : 12, segs: LOW ? 7 : 12, rough: 0.12, shade: (u, a, y) => 0.45 + 0.55 * _ss(0, 0.7, y - g0) }));
    for (let k = 0; k < (dead ? 7 : 4); k++) {
      const h0 = g0 + H * _rand(0.45, 0.85), to = dead ? _rand(0, 6.283) : (sd > 0 ? Math.PI : 0) + _rand(-1.1, 1.1), l = _rand(1.0, 2.1), at = boleAt(h0 - 0.1), e = [at[0] + Math.cos(to) * l, h0 + _rand(0.2, 0.9) * (k === 0 ? -0.2 : 1), at[2] + Math.sin(to) * l], m = [at[0] + Math.cos(to) * l * 0.45, h0 + 0.25, at[2] + Math.sin(to) * l * 0.45];
      wood.push(limb([at, m, e], r * 0.34, 0.012, { sides: LOW ? 4 : 6, segs: 5, rough: 0.08, tone: 0.8 }));
      for (let b = 0; b < (LOW ? 1 : 3); b++) { const p = b ? e : m, a = to + _rand(-1.2, 1.2), q = _rand(0.4, 0.9); wood.push(limb([p, [p[0] + Math.cos(a) * q * 0.5, p[1] + _rand(-0.1, 0.2), p[2] + Math.sin(a) * q * 0.5], [p[0] + Math.cos(a) * q, p[1] + _rand(-0.35, 0.3), p[2] + Math.sin(a) * q]], 0.014, 0.004, { sides: 3, segs: 3, rough: 0, tone: 0.7 })); }
      if (!dead) for (let c = 0; c < tier(24, 15, 9); c++) cards.push([e[0], e[1] + 0.15, e[2], 1.05, 0.55, 1.05, _rand(0.7, 1.15), Math.random() < 0.15 ? 1 : 0, 0.75]);
    }
    if (!dead) for (let k = 0; k < (LOW ? 2 : 4); k++) {       // roots
      const a = (sd > 0 ? Math.PI : 0) + _rand(-1.25, 1.25), l = _rand(0.6, 1.25), pts = [];
      for (let e = 0; e <= 5; e++) { const u = e / 5, b = a + 0.35 * Math.sin(u * 5 + k * 2), px = x + Math.cos(b) * (0.06 + l * u), pz = z + Math.sin(b) * (0.06 + l * u); pts.push([px, groundY(px, pz) + 0.05 * (1 - u) - 0.012 + 0.016 * Math.sin(u * 9 + k), pz]); }
      wood.push(limb(pts, r * 0.42, 0.012, { sides: LOW ? 5 : 8, segs: LOW ? 6 : 12, rough: 0.12, ends: true, tone: 0.62 }));
    }
  }
  // The reserve has a cleft-rail fence where the old trail has its broken wall,
  // marker posts with a yellow band, a bench further on, and a board.
  let board = null;
  if (DAY) {
    const dye = (g, r, gg, b) => { const c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * r, c.getY(i) * gg, c.getZ(i) * b); return g; };
    const rail = (a, b, r, k = 1) => wood.push(dye(limb([a, [(a[0] + b[0]) / 2 + _rand(-0.012, 0.012), (a[1] + b[1]) / 2 + _rand(-0.015, 0.012), (a[2] + b[2]) / 2], b], r, r * 0.92, { sides: LOW ? 5 : 7, segs: LOW ? 2 : 4, rough: 0.14, ends: true }), 2.1 * k, 1.72 * k, 1.28 * k));
    const block = (w, h, d, m, k = [2.1, 1.75, 1.3]) => { const g = new THREE.BoxGeometry(w, h, d), n = g.attributes.position.count; g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); wood.push(dye(g, ...k).applyMatrix4(m)); };
    const at = (x, y, z, ry = 0, rx = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(ry)).multiply(new THREE.Matrix4().makeRotationX(rx));
    const bz = rung > 2 ? -0.9 : -1.6;                 // the board stands in a gap
    for (let i = 0; i < 12; i++) {
      const z = 6.6 - i * 1.9, z1 = z - 1.9, x = wallX(z), x1 = wallX(z1), y = groundY(x, z), y1 = groundY(x1, z1), k = _rand(0.88, 1.08);
      rail([x, y - 0.1, z], [x, y + 1.06, z], 0.055, k); if (i < 11 && !(z > bz - 0.7 && z1 < bz + 1.5)) for (const h of [0.46, 0.88]) rail([x + 0.03, y + h + _rand(-0.02, 0.02), z + 0.08], [x1 + 0.03, y1 + h + _rand(-0.02, 0.02), z1 - 0.08], 0.036, _rand(0.90, 1.12));
    }
    for (const z of [2.0, -2.6, -7.2, -11.8]) {
      const x = M.bound + 0.24; if (HZ != null && Math.abs(z - HZ) < 0.9) continue; const y = groundY(x, z);
      block(0.095, 1.0, 0.095, at(x, y + 0.36, z, 0.1)); block(0.100, 0.10, 0.100, at(x, y + 0.72, z, 0.1), [6.5, 4.6, 0.55]);
    }
    { const z = -12.6, x = pathX(z) + S0 * (M.half + 0.85), y = groundY(x, z), q = -S0 * 1.1; for (const o of [-0.17, 0, 0.17]) block(1.5, 0.045, 0.15, at(x, y + 0.45, z, q).multiply(at(0, 0, o))); for (const h of [0.66, 0.84]) block(1.5, 0.13, 0.04, at(x, y + h, z, q).multiply(at(0, 0, -0.27, 0, -0.18))); for (const e of [-0.6, 0.6]) { block(0.08, 0.95, 0.07, at(x, y + 0.45, z, q).multiply(at(e, 0, -0.24, 0, -0.10))); block(0.08, 0.45, 0.07, at(x, y + 0.21, z, q).multiply(at(e, 0, 0.18))); } }
    // (Outside where anyone can walk, turned to where you come in.)
    const bx = -(M.bound + 0.36), by = groundY(bx, bz), ry = Math.atan2(-bx, 4 - bz) * 0.8;
    for (const e of [-0.43, 0.43]) block(0.07, 1.42, 0.07, at(bx, by + 0.70, bz, ry).multiply(at(e, 0, 0)));
    block(0.86, 0.62, 0.035, at(bx, by + 1.08, bz, ry).multiply(at(0, 0, 0.02)), [1.5, 1.25, 0.95]); block(1.06, 0.05, 0.20, at(bx, by + 1.44, bz, ry).multiply(at(0, 0, 0.03, 0, 0.12)));
    board = new THREE.Mesh(new THREE.PlaneGeometry(0.80, 0.55), new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.55, envMapIntensity: 0.4 })); board.applyMatrix4(at(bx, by + 1.08, bz, ry).multiply(at(0, 0, 0.040))); board.receiveShadow = true; board.userData.noPick = true; dress(board);
    clear.push([bx, bz, 0.5], [bx + 0.35, bz + 0.45, 0.45]);
  }
  // Inside the wall: black, so every gap between the stones is a hole.
  for (let z = 6; !DAY && z > -11; z -= 1) wood.push((() => { const g = new THREE.BoxGeometry(0.16, 0.5, 1.02), n = g.attributes.position.count; g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.012), 3)); return g.translate(wallX(z - 0.5), -0.84 + 0.10 * Math.sin(z * 1.3), z - 0.5); })());
  const woodMesh = dress(new THREE.Mesh(mergeGeometries(wood), barkMat)); wood.forEach((g) => g.dispose());
  woodMesh.castShadow = !LOW; woodMesh.receiveShadow = true;

  // ---- the hole in the bank ---- a burrow's mouth, trodden bare in front.
  const HOLE = M.holeZ == null ? null : { x: M.bound + 0.62, z: M.holeZ };
  if (HOLE) {
    HOLE.y = groundY(HOLE.x, HOLE.z);
    const e = 0.12, n = new THREE.Vector3(groundY(HOLE.x - e, HOLE.z) - groundY(HOLE.x + e, HOLE.z), 2 * e, groundY(HOLE.x, HOLE.z - e) - groundY(HOLE.x, HOLE.z + e)).normalize().lerp(new THREE.Vector3(-1, 0.25, 0.25).normalize(), 0.45).normalize();
    const prof = [[0.31, -0.03, 0.62], [0.225, 0.020, 0.70], [0.165, 0.010, 0.46], [0.135, -0.04, 0.22], [0.125, -0.15, 0.05], [0.10, -0.34, 0.006], [0.005, -0.42, 0.002]], NA = LOW ? 16 : 30, P = [], C = [], U = [], I = [];
    prof.forEach(([r, y, t], i) => { for (let j = 0; j < NA; j++) { const a = j / NA * 6.28319, k = r * (1 + 0.14 * _rn(Math.cos(a) * 1.7 + 4, i * 0.4, Math.sin(a) * 1.7)); P.push(Math.cos(a) * k * 1.22, y + (i < 3 ? 0.02 * _rn(Math.cos(a) * 3, i, Math.sin(a) * 3) : 0), Math.sin(a) * k); C.push(t * 0.86, t * 0.72, t * 0.56); U.push(P[P.length - 3] * 0.6, P[P.length - 1] * 0.6 + y); } });
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < NA; j++) { const a = i * NA + j, b = i * NA + (j + 1) % NA; I.push(a, a + NA, b, b, a + NA, b + NA); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    if (g.attributes.normal.getY(NA) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const q = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = q; } g.computeVertexNormals(); }
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_up, n)); g.translate(HOLE.x, HOLE.y, HOLE.z); statics.push(g.toNonIndexed());
    clear.push([HOLE.x, HOLE.z, 0.56], [HOLE.x - 0.45, HOLE.z + 0.15, 0.46], [HOLE.x - 0.85, HOLE.z + 0.3, 0.36]);
  }
  // ---- the cast skin ---- caught on a stone by the path, before you have
  // seen anything alive. Paper-thin, every scale printed on it.
  const SKIN = M.skinZ == null ? null : { x: pathX(M.skinZ) + S0 * (M.half + 0.02), z: M.skinZ };
  if (SKIN) {
    const top = setStone(SKIN.x, SKIN.z, 0.17, 0.13, 0.13, 0.4, 0.55, 0.85);
    clear.push([SKIN.x, SKIN.z, 0.30], [SKIN.x - S0 * 0.25, SKIN.z + 0.12, 0.2]); solid.push({ x: SKIN.x, z: SKIN.z, r: 0.10 });
    const w = 0.013 + 0.003 * rung, cv = new THREE.CatmullRomCurve3([[-0.46, 0.012, 0.30], [-0.34, 0.012, 0.13], [-0.22, 0.02, 0.10], [-0.12, top + 1.004, 0.03], [0.0, top + 1.010, -0.02], [0.10, top + 1.002, 0.02], [0.17, 0.10, 0.06], [0.20, 0.02, 0.12], [0.30, 0.014, 0.22]].map(([a, y, b]) => new THREE.Vector3(SKIN.x - S0 * -a, -1 + y, SKIN.z + b)));
    const n = LOW ? 34 : 70, L = cv.getLength(), P = [], U = [], I = [], c = new THREE.Vector3(), t = new THREE.Vector3(), l = new THREE.Vector3(), A = 6;
    for (let i = 0; i <= n; i++) {
      const u = i / n; cv.getPointAt(u, c); cv.getTangentAt(u, t); l.crossVectors(_up, t).setY(0).normalize(); const r = w * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.12))) * (0.86 + 0.34 * Math.sin(i * 1.9) * Math.sin(i * 0.7) + 0.20 * Math.sin(i * 0.31 + 1));
      for (let j = 0; j <= A; j++) { const x = j / A * 2 - 1; P.push(c.x + l.x * r * x * 1.25, c.y + 0.004 + r * 0.62 * Math.sqrt(Math.max(0, 1 - x * x)) * (0.62 + 0.50 * Math.sin(i * 1.3 + j * 2.1) * Math.sin(i * 0.45)), c.z + l.z * r * x * 1.25); U.push(j / A * 3.0, u * L * 24); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const shed = dress(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: shedTexture(), color: 0x9a8f78, transparent: true, opacity: 0.80, roughness: 0.30, side: THREE.DoubleSide, envMapIntensity: 1.0, depthWrite: false })));
    shed.castShadow = false; shed.receiveShadow = true; shed.userData.noPick = shed.userData.ssaoSkip = true; shed.name = "shedSkin";
  }
  const stones = dress(new THREE.Mesh(mergeGeometries(statics.map((g) => (g.index ? g.toNonIndexed() : g))), stoneMat)); statics.forEach((g) => g.dispose());
  stones.castShadow = !LOW; stones.receiveShadow = true;

  // ---- the dry-stone wall, tumbled stones, grit ---- one instanced stone.
  {
    const list = [], put = (x, y, z, a, b, c, tilt, tone) => list.push([x, y, z, a, b, c, tilt, tone]);
    for (let z = 6.2; !DAY && z > -11; z -= LOW ? 0.44 : 0.30) {
      const h = (0.62 + 0.22 * Math.sin(z * 0.9) + 0.18 * Math.sin(z * 2.3 + 1)) * (Math.sin(z * 0.55 + 2) < -0.75 ? 0.45 : 1), big = LOW ? 1.35 : 1;
      for (let c = 0, y = 0; y < h; c++) { const sy = _rand(0.075, 0.125) * big; put(wallX(z) + _rand(-0.05, 0.05), -1 + y + sy * 0.8, z + (c % 2) * 0.15 + _rand(-0.05, 0.05), _rand(0.13, 0.20), sy, _rand(0.14, 0.215) * big, 0.10, _rand(0.78, 1.28) * (0.62 + 0.38 * _ss(0, 0.45, y))); y += sy * 1.62; }
      if (Math.random() < 0.34) put(wallX(z) + _rand(0.2, 0.5), -1 + 0.04, z, _rand(0.08, 0.16), _rand(0.05, 0.10), _rand(0.08, 0.16), 0.5, _rand(0.6, 1));
    }
    for (let i = 0; i < (DAY ? tier(30, 22, 10) : tier(46, 32, 14)); i++) {        // loose on the hillside and round the rock
      let x, z; if (RK && i % 3 === 0) { const a = _rand(0, 6.283), r = rockEdge(a) + _rand(0, 0.35); x = RK.x + Math.cos(a) * r; z = RK.z + Math.sin(a) * r; if (Math.abs(x - pathX(z)) < M.half * 0.6) continue; } else { z = _rand(-11, 6); x = pathX(z) + (Math.random() < 0.5 ? -1 : 1) * (M.half + _rand(-0.1, 1) * (i % 2 ? 1 : 4)); }
      const s = _rand(0.05, 0.17) * (RK && i % 3 === 0 ? 1.2 : 1); put(x, groundY(x, z) + s * 0.1, z, s * _rand(0.8, 1.4), s * _rand(0.45, 0.8), s * _rand(0.8, 1.4), 0.3, _rand(0.55, 1.05));
    }
    for (let i = 0; i < (DAY ? tier(240, 150, 50) : tier(380, 230, 70)); i++) {      // grit
      const z = _rand(-10, 5.6), e = Math.random(), x = pathX(z) + (Math.random() < 0.5 ? -1 : 1) * M.half * (i % 3 ? 0.55 + 0.55 * e : e * 0.9); if (rockLiftAt(x, z) > 0) continue;
      const s = 0.007 + 0.024 * Math.pow(Math.random(), 2.6); put(x, -1 + s * 0.12, z, s * _rand(0.9, 1.5), s * _rand(0.5, 0.8), s, 0.4, _rand(0.6, 1.15));
    }
    // Grit the size of a fingernail gets a simpler stone, and no shadow of its own.
    const e = new THREE.Euler(), heap = (some, detail, cast) => { if (!some.length) return; const im = instances(chunkGeometry(detail, 3.1), stoneMat, some.length, (o, k) => { const [x, y, z, a, b, c, tilt, tone] = some[k]; o.p.set(x, y, z); o.s.set(a, b, c); o.q.setFromEuler(e.set(_rand(-tilt, tilt), _rand(-0.35, 0.35) + (Math.random() < 0.5 ? 3.14 : 0) + (tilt > 0.2 ? _rand(0, 6) : 0), _rand(-tilt, tilt))); o.c.setRGB(tone * _rand(0.96, 1.06), tone, tone * _rand(0.90, 1.0)); });
    im.castShadow = cast; im.userData.ssaoSkip = !cast; im.frustumCulled = false; dress(im); };
    if (LOW) heap(list, 1, false); else { heap(list.filter((s) => s[3] > 0.055), 2, true); heap(list.filter((s) => s[3] <= 0.055), 1, false); }
  }

  // ---- leaves ---- (sprigs of the scrub and the canopy). Their normals point
  // out from the middle, so a crown takes the light as one thing instead of
  // as a hundred flat cards.
  if (cards.length) {
    const leafGeo = cardGeometry(1, 1, 1, -0.42), nrm = new THREE.Vector3(), q2 = new THREE.Quaternion(), v0 = new THREE.Vector3(), nA = new Float32Array(cards.length * 3);
    const sprigs = instances(leafGeo, plantMaterial(DAY ? leafySprigTexture() : sprigTexture(), { cols: 2, cut: 0.38, roughness: 0.8, envMapIntensity: DAY ? 1.15 : 0.5 }), cards.length, (o, i) => {
      const [x, y, z, rx, ry, rz, size, column, shade] = cards[i], v = _rand(-0.8, 1), th = _rand(0, 6.283), h = Math.sqrt(1 - v * v), d = Math.pow(Math.random(), 0.45);
      nrm.set(h * Math.cos(th), v, h * Math.sin(th)); o.p.set(x + nrm.x * rx * d, y + nrm.y * ry * d, z + nrm.z * rz * d); nA.set([nrm.x, nrm.y * 0.8 + 0.45, nrm.z], i * 3);
      o.q.setFromUnitVectors(_up, q2.identity() && nrm.multiplyScalar(0.8).add(v0.set(_rand(-0.6, 0.6), 0.45, _rand(-0.6, 0.6))).normalize()); o.q.multiply(q2.setFromAxisAngle(_up, _rand(0, 6.283)));
      const s = size * _rand(0.8, 1.25), t = (0.6 + 0.4 * _ss(-0.6, 0.6, v)) * shade * _rand(0.85, 1.15); o.s.set(s, s, s); o.c.setRGB(t * _rand(0.98, 1.14), t, t * _rand(0.8, 0.95)); o.col = column;
    }, { cols: 2 });
    leafGeo.setAttribute("aN", new THREE.InstancedBufferAttribute(nA, 3));
    const obc = sprigs.material.onBeforeCompile;
    sprigs.material.onBeforeCompile = (sh) => { obc(sh); sh.vertexShader = "attribute vec3 aN;\n" + sh.vertexShader.replace("#include <defaultnormal_vertex>", "vec3 transformedNormal = normalMatrix * normalize(aN);"); };
    sprigs.material.customProgramCacheKey = () => "drysprig";
    sprigs.castShadow = !LOW; dress(sprigs);
  }

  // ---- the ground ---- one mesh, fine where you stand and coarse far off:
  // crazed earth on the path, flattened straw beyond its ragged edge, damp
  // where the hollow holds water, and the shade under everything on it.
  {
    const NG = tier(112, 92, 60), g = new THREE.PlaneGeometry(2, 2, NG, NG), pos = g.attributes.position, uv = g.attributes.uv, warp = (u) => 42 * (0.24 * u + 0.76 * u * u * u);
    for (let i = 0; i < pos.count; i++) { const x = warp(pos.getX(i)), z = -3 - warp(pos.getY(i)); pos.setXYZ(i, x, groundY(x, z), z); uv.setXY(i, x / 2.2, -z / 2.2); }
    g.computeVertexNormals();
    const earth = DAY ? pathMaps() : earthMaps(), thatch = DAY ? turfTexture() : thatchTexture(), SH = 26, px = LOW ? 256 : 512;
    const shade = new THREE.CanvasTexture(_canvas(px, px, (c) => {
      c.fillStyle = "#000"; c.fillRect(0, 0, px, px); const k = px / SH;
      const blob = (x, z, r, a, hard = 0.3, ch = 0) => { const cx = (x + SH / 2) * k, cz = (z + 3 + SH / 2) * k, q = c.createRadialGradient(cx, cz, r * k * hard, cx, cz, r * k), rgb = ch ? "0,0,255" : "255,0,0"; q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = q; c.beginPath(); c.arc(cx, cz, r * k, 0, 6.29); c.fill(); };
      if (RK) blob(RK.x, RK.z, RK.r * 1.3, 0.8, 0.72);
      const sg = logSeg(); for (let i = 0; i <= 14; i++) blob(sg.ax + (sg.bx - sg.ax) * i / 14, sg.az + (sg.bz - sg.az) * i / 14, 0.50, 0.30, 0.2);
      for (let z = 6; z > -11; z -= 0.4) blob(wallX(z), z, DAY ? 0.3 : 0.55, DAY ? 0.10 : 0.45, 0.3);
      for (const [x, , z] of BUSHES) blob(x, z, 1.1, 0.6, 0.1);
      for (const [x, z, r] of trunks) blob(x, z, r + 0.6, 0.8, 0.3);
      blob(LAMP.x, LAMP.z, 0.48, 0.8, 0.45); if (SKIN) blob(SKIN.x, SKIN.z, 0.3, 0.7, 0.4);
      c.globalCompositeOperation = "lighter";       // blue: trodden bare
      if (RK) blob(RK.x, RK.z, RK.r + 0.45, 0.8, 0.6, 1);
      if (HOLE) { blob(HOLE.x, HOLE.z, 0.62, 0.9, 0.3, 1); blob(HOLE.x - 0.5, HOLE.z + 0.15, 0.5, 0.8, 0.2, 1); blob(HOLE.x - 0.95, HOLE.z + 0.3, 0.42, 0.7, 0.2, 1); }
      blob(LG.x - LG.dx * 0.3, LG.z - LG.dz * 0.3, 0.45, 0.7, 0.2, 1);
    }));
    textures.push(earth.map, thatch, shade); if (earth.normal) textures.push(earth.normal);
    const mat = new THREE.MeshStandardMaterial({ map: earth.map, normalMap: earth.normal, roughness: 0.97, envMapIntensity: 0.55 });
    if (earth.normal) mat.normalScale.set(0.85, 0.85);
    const uH = { value: HOLE ? new THREE.Vector4(HOLE.x, HOLE.y, HOLE.z, 0.15) : new THREE.Vector4(0, -99, 0, 0) };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uThatch: { value: thatch }, uShade: { value: shade }, uPath: { value: new THREE.Vector3(M.half, M.wind, M.damp) }, uHole: uH });
      sh.vertexShader = "varying vec3 vWp;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = "varying vec3 vWp;\nuniform sampler2D uThatch, uShade; uniform vec3 uPath; uniform vec4 uHole; float gWet = 0.0;\n" + sh.fragmentShader
        .replace("#include <map_fragment>", `
        if (distance(vWp, uHole.xyz) < uHole.w) discard;
        vec3 eA = texture2D(map, vMapUv).rgb, eB = texture2D(map, vMapUv.yx * 0.37 + 0.21).rgb, eC = texture2D(map, vMapUv * 0.083 + 0.4).rgb;
        vec3 tA = texture2D(uThatch, vMapUv * 1.7).rgb, tB = texture2D(uThatch, vMapUv.yx * 0.61 + 0.3).rgb;
        ${DAY ? "eA *= 0.50; eB *= 0.50; eC *= 0.50; tA *= 0.62; tB *= 0.62;" : ""}
        vec4 shd = texture2D(uShade, vec2(vWp.x / ${SH.toFixed(1)} + 0.5, 0.5 - (vWp.z + 3.0) / ${SH.toFixed(1)}));
        float px = abs(vWp.x - uPath.y * sin(-vWp.z * 0.28)), rag = (eB.g - 0.19) * 1.5 + (eC.g - 0.19) * 2.0 + (tA.g - 0.05) * 1.2;
        float bareK = max(1.0 - smoothstep(uPath.x - 0.16, uPath.x + 0.30, px + rag), smoothstep(0.30, 0.75, shd.b - rag * 0.6));
        float litter = smoothstep(0.35, 1.0, px / uPath.x + rag * 0.8) * smoothstep(0.03, 0.10, tA.g) * 0.75;
        vec3 soil = mix(eA, eB, 0.34) * (0.55 + 2.4 * eC.g), turf = mix(tA, tB, 0.45) * 0.80 * (0.5 + 2.6 * eC.g);
        soil = mix(soil, tA * 1.15, litter);
        // Far off, the ground IS the grass: standing straw seen edge-on.
        turf = mix(turf, vec3(0.200, 0.158, 0.096) * (0.35 + 2.6 * eC.g + 1.2 * eB.g), smoothstep(5.0, 15.0, length(vWp.xz + vec2(0.0, 3.0))) * 0.9);
${DAY ? `
        soil *= 1.75; turf = mix(tA, tB, 0.45) * 1.55 * (0.62 + 2.0 * eC.g);
        turf = mix(turf, mix(vec3(0.150, 0.215, 0.055), vec3(0.225, 0.245, 0.080), smoothstep(0.16, 0.24, eC.g)) * (0.75 + 1.3 * eB.g), smoothstep(5.0, 15.0, length(vWp.xz + vec2(0.0, 3.0))) * 0.85);` : ""}
        gWet = uPath.z * smoothstep(0.30, 0.02, eA.g * 0.55 + eC.g * 0.75) * bareK;
        diffuseColor.rgb *= mix(turf, soil, bareK) * (1.0 - 0.80 * shd.r) * (1.0 - 0.45 * uPath.z) * (1.0 - 0.45 * gWet);`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor * (1.0 - 0.35 * uPath.z), 0.30, gWet);");
    };
    mat.customProgramCacheKey = () => (DAY ? "dayGround" : "dryGround");
    const floor = dress(new THREE.Mesh(g, mat)); floor.receiveShadow = true; floor.name = "trailGround";
  }

  // ---- what grows ----
  const push = Array.from({ length: PUSH_N }, () => new THREE.Vector4(0, 0, 0.4, 0));
  const windU = { uWind: { value: 0 }, uHush: { value: 1 }, uPush: { value: push }, uSunW: { value: sunD }, uBack: { value: col(M.sunC).multiplyScalar(M.sunI * M.back) } };
  const sg = logSeg();
  // Drifts of colour: bleached, greyed, and here and there still green at heart.
  let hueDay = null;
  const hue = (c, x, z, t) => { if (hueDay) return hueDay(c, x, z, t); const g = _ss(0.15, 0.6, _rn(x * 0.55 + 3, 0, z * 0.55)), w = _ss(0.1, 0.6, _rn(x * 0.4 - 7, 2, z * 0.4 + 5)); t *= (1 - 0.35 * M.damp) * (1 - 0.18 * g); c.setRGB(t * _rand(0.96, 1.04) * (1 - 0.20 * g - 0.04 * w), t * (1 - 0.02 * g), t * _rand(0.9, 1.04) * (1 - 0.06 * g + 0.22 * w)); };
  if (DAY) hueDay = (c, x, z, t) => { const g = _ss(0.1, 0.6, _rn(x * 0.55 + 3, 0, z * 0.55)), w = _ss(0.1, 0.6, _rn(x * 0.4 - 7, 2, z * 0.4 + 5)); c.setRGB(t * _rand(0.92, 1.08) * (1 + 0.26 * g - 0.12 * w), t * (1 + 0.04 * g), t * _rand(0.9, 1.06) * (1 - 0.12 * g + 0.16 * w)); };
  const free = (x, z) => rockLiftAt(x, z) <= 0.002 && segDist(x, z, sg) > LG.r + 0.02 && Math.abs(x - wallX(z)) > (DAY ? 0.07 : 0.24) && !clear.some(([a, b, r]) => (x - a) * (x - a) + (z - b) * (z - b) < r * r);
  {
    // Two lots of the same grass: the path's own edge, which bends fully and
    // throws a shadow, and the grass behind it, where nobody could tell.
    const bladeM = plantMaterial(null, { wind: windU, sway: 0.06, vertexColors: true });
    const tufts = (n, blades, segs, edge) => instances(bladeClump(blades, segs, 0.20, DAY), bladeM, n, (o, k) => {
      let x, z, e, h = 1;
      if (edge && RK && k < tier(110, 70, 36)) { const a = _rand(0, 6.283), r = rockEdge(a) + _rand(0.0, 0.28); x = RK.x + Math.cos(a) * r; z = RK.z + Math.sin(a) * r; e = Math.abs(x - pathX(z)) - M.half; if (e < -M.half * 0.45) return false; h = 0.42; }
      else { z = 5.9 - 15 * Math.pow(Math.random(), 1.15); const sd = Math.random() < 0.5 ? -1 : 1; e = !edge ? _rand(0.3, 2.2) : k % 24 === 0 ? -_rand(0.1, 0.5) * M.half : 0.95 * Math.pow(Math.random(), 1.3); x = pathX(z) + sd * (M.half + e); h = e < 0 ? 0.22 : 0.40 + 0.60 * _ss(0, 0.45, e); }
      if (!free(x, z)) return false;
      o.p.set(x, groundY(x, z) - 0.01, z); o.q.setFromAxisAngle(_up, _rand(0, 6.283));
      const s = _rand(0.8, 1.3); o.s.set(s, M.grass * h * _rand(0.75, 1.25), s);
      hue(o.c, x, z, _rand(0.78, 1.14) * (e < 0 ? 0.7 : 1));
    });
    const edgeT = tufts(tier(1040, 640, 300), tier(26, 22, 15), LOW ? 2 : 3, true), backT = tufts(tier(640, 400, 180), tier(26, 22, 15), 2, false);
    edgeT.castShadow = TIER === "high";
    for (const t of [edgeT, backT]) { t.frustumCulled = false; dress(t); }
    const plants = instances(cardGeometry(0.78, 1, 2), plantMaterial(DAY ? meadowTexture() : plantTexture(), { cols: PLANTS, wind: windU, sway: 0.08, cut: 0.36 }), tier(2300, 1500, 760), (o, k) => {
      let x, z; const near = k % 5 < 3, sd = Math.random() < 0.5 ? -1 : 1;
      if (near) { z = _rand(-12, 7.5); x = pathX(z) + sd * (M.half + 0.34 + 3.6 * Math.pow(Math.random(), 1.5)); }
      else { const r = 6 + 17 * Math.pow(Math.random(), 1.2), a = _rand(0, 6.283); x = Math.cos(a) * r; z = -3 + Math.sin(a) * r; if (Math.abs(x - pathX(z)) < M.half + 0.45) return false; }
      if (!free(x, z)) return false;
      const d = Math.hypot(x, z), s = _rand(0.75, 1.2), w = s * (1 + 0.025 * d); o.col = Math.random() < (rung > 2 ? 0.30 : 0.05) ? 3 : Math.floor(Math.random() * 3);
      o.p.set(x, groundY(x, z) - 0.02, z); o.q.setFromAxisAngle(_up, _rand(0, 3.14)); o.s.set(w * 0.85, M.grass * 1.18 * s * (near ? _rand(0.8, 1.15) : 1.1), w * 0.85);
      hue(o.c, x, z, _rand(0.78, 1.12));
      if (DAY && o.col === 2 && k % 3) o.col = k % 2;         // (flowers here and there, not a border)
    }, { cols: PLANTS });
    plants.frustumCulled = false; dress(plants);
    // Leaf litter, drifted to the path's edges and under the trees.
    const lg = new THREE.PlaneGeometry(0.75, 1, 2, 2).rotateX(-Math.PI / 2); { const p = lg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 0.55 * p.getX(i) * p.getX(i) + 0.30 * p.getZ(i) * p.getZ(i)); lg.computeVertexNormals(); }
    const e3 = new THREE.Euler(), leaves = instances(lg, new THREE.MeshStandardMaterial({ map: fallenLeafTexture(!DAY), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.86 - 0.3 * M.damp, envMapIntensity: 0.4 }), Math.round(tier(560, 340, 100) * M.litter), (o, k) => {
      const z = _rand(-9.5, 5.8), sd = Math.random() < 0.5 ? -1 : 1, x = pathX(z) + sd * M.half * (k % 4 ? 1.12 - 0.62 * Math.pow(Math.random(), 1.8) : Math.random()); if (segDist(x, z, sg) < LG.r) return false;
      const s = _rand(0.028, 0.062); o.p.set(x, groundY(x, z) + rockLiftAt(x, z) + 0.003 + 0.006 * Math.random(), z); o.q.setFromEuler(e3.set(_rand(-0.35, 0.35), _rand(0, 6.283), _rand(-0.35, 0.35))); o.s.set(s, s, s);
      const t = _rand(0.45, 1.05) * (1 - 0.4 * M.damp); o.c.setRGB(t * _rand(1, 1.15), t, t * _rand(0.8, 1));
    });
    leaves.frustumCulled = false; dress(leaves);
    // Scrub oak on the rises; on the dark rungs they stand close.
    const close = rung > 2 && !DAY, trees = instances(cardGeometry(1, 1, 1, -0.03), plantMaterial(DAY ? leafyTreeTexture() : treeTexture(), { cols: 3, cut: 0.42, roughness: 1, envMapIntensity: 0.25 }), tier(120, 100, 66), (o, k) => {
      const copse = k % 11, a = close ? _rand(0, 6.283) : copse * 0.5712 + 0.24 + _rand(-0.2, 0.2), r = close ? _rand(9, 20) : k % 5 === 0 ? _rand(15, 22) : _rand(23, 35), x = Math.cos(a) * r, z = -3 + Math.sin(a) * r;
      if (Math.abs(x - pathX(z)) < (close ? 1.7 : 3)) return false;
      const pick = Math.random(); o.col = close ? Math.floor(pick * 3) : pick < 0.56 ? 2 : pick < 0.9 ? 0 : 1; const h = close ? _rand(4.5, 7) : o.col === 2 ? DAY ? _rand(2.2, 4) : _rand(1.6, 3.4) : DAY ? _rand(4, 7) : _rand(2.4, 5); o.p.set(x, groundY(x, z) - 0.1, z); o.q.setFromAxisAngle(_up, Math.atan2(-x, -3 - z) + _rand(-0.25, 0.25)); o.s.set(h * (Math.random() < 0.5 ? 1 : -0.94), o.col === 2 ? h * 0.8 : h, h);
      const t = DAY ? _rand(0.95, 1.3) : _rand(1.05, 1.6); o.c.setRGB(t * (DAY ? _rand(0.95, 1.15) : 1.04), t, t * 0.9);
    }, { cols: 3 });
    trees.receiveShadow = false; trees.frustumCulled = false; dress(trees);
  }
  // Dust and chaff in the light; on the dark rungs, midges.
  const nM = tier(80, 46, 22), mp = new Float32Array(nM * 3), ms = [];
  const mote = (i, any) => { mp[i * 3] = _rand(-2.2, 2.2); mp[i * 3 + 1] = -1 + (any ? _rand(0.1, 2.4) : 2.4); mp[i * 3 + 2] = _rand(snakeZ - 2.5, 4.5); };
  for (let i = 0; i < nM; i++) { mote(i, true); ms.push([_rand(0, 6.28), _rand(0.6, 1.4)]); }
  const mg = new THREE.BufferGeometry(), ma = new THREE.BufferAttribute(mp, 3); ma.setUsage(THREE.DynamicDrawUsage); mg.setAttribute("position", ma);
  const moteTex = baked("mote", () => new THREE.CanvasTexture(_canvas(32, 32, (g) => { const q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, "rgba(255,244,220,1)"); q.addColorStop(1, "rgba(255,244,220,0)"); g.fillStyle = q; g.fillRect(0, 0, 32, 32); })));
  const motes = dress(new THREE.Points(mg, new THREE.PointsMaterial({ size: 0.013, map: moteTex, color: M.sunC, transparent: true, opacity: DAY ? 0.22 : [0.35, 0.30, 0.75, 0.30, 0.16][rung], blending: THREE.AdditiveBlending, depthWrite: false })));
  motes.frustumCulled = false; motes.userData.ssaoSkip = motes.userData.noPick = true;

  // ---- butterflies ---- over the flowers by day: four, in one mesh.
  let flutter = null;
  if (DAY) {
    const n = 4, P = new Float32Array(n * 18), C = new Float32Array(n * 18), g = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(P, 3); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute("position", a);
    const who = Array.from({ length: n }, (_, i) => { const sd = i % 2 ? 1 : -1, z = _rand(-5, 1.6); return { x: pathX(z) + sd * (M.half + _rand(0.5, 1.1)), z, p: _rand(0, 6), s: _rand(0.028, 0.040) }; });
    who.forEach((b, i) => { const c = col([0xf4d23c, 0xf6f2e6, 0xe0782c, 0x7fa4e6][i]); for (let k = 0; k < 6; k++) C.set([c.r, c.g, c.b], i * 18 + k * 3); }); g.setAttribute("color", new THREE.BufferAttribute(C, 3));
    const m = dress(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))); m.frustumCulled = false; m.userData.noPick = m.userData.ssaoSkip = true;
    flutter = (t) => {
      who.forEach((b, i) => {
        const u = t * 0.33 + b.p, x = b.x + 0.55 * Math.sin(u * 1.3) + 0.12 * Math.sin(t * 2.3 + b.p), z = b.z + 0.7 * Math.cos(u) + 0.10 * Math.cos(t * 2.9 + b.p), y = -1 + M.grass + 0.34 + 0.22 * Math.sin(u * 2.1) + 0.05 * Math.sin(t * 5 + b.p), yaw = u * 1.4 + Math.sin(t * 0.9 + b.p), f = 0.35 + 0.95 * Math.abs(Math.sin(t * 13 + b.p * 3)), cx = Math.cos(yaw), sz = Math.sin(yaw), q = i * 18;
        for (let w = 0; w < 2; w++) { const sd = w ? 1 : -1, o = q + w * 9, lx = Math.cos(f) * b.s * sd, ly = Math.sin(f) * b.s; [[0, 0, b.s * 0.55], [lx, ly, b.s * 0.95], [lx * 0.8, ly * 0.8, -b.s * 0.9]].forEach(([a0, b0, c0], k) => { P[o + k * 3] = x + a0 * cx + c0 * sz; P[o + k * 3 + 1] = y + b0; P[o + k * 3 + 2] = z - a0 * sz + c0 * cx; }); }
      });
      a.needsUpdate = true;
    };
  }

  // ---- something in the grass ---- a line of it parts and closes, with the
  // rustle that goes with it, and stops. A mouse, a lizard, another snake:
  // you never see, exactly as you never do.
  const runner = { on: false, t: 0, x: 0, z: 0, hx: 0, hz: 0, v: 0, dur: 0, amp: 0, sound: null };
  const base = { sunI: sun.intensity, sunC: sun.color.clone(), hemiI: hemi.intensity, glowI: glow.intensity };
  const cool = new THREE.Color(0xb9c6d2), dark = new THREE.Color(0x0c1016);
  return {
    M, S0, pathX, groundY, rockLiftAt, RK, LAMP, solid, logSeg, segDist, logR: LG.r, glow, runner,
    startRunner(px, pz) {
      if (runner.on) return;
      const sd = Math.random() < 0.5 ? -1 : 1, z = pz - _rand(1.3, 2.4);
      Object.assign(runner, { on: true, t: 0, x: pathX(z) + sd * (M.half + _rand(0.34, 0.48)), z, hx: sd * _rand(0.02, 0.20), hz: -1, v: _rand(1.0, 1.5), dur: _rand(1.5, 2.6) });
    },
    // P: you. body(i) → {x, z, r, k}: five stretches of the snake.
    update(t, dt, P, body, hush) {
      windU.uWind.value = t; windU.uHush.value += (hush - windU.uHush.value) * Math.min(1, dt * 1.4);
      skyU.uT.value = t;
      if (P) { sky.position.set(P.x, 0.6, P.z); push[0].set(P.x, P.z, 0.62, 1); }
      for (let i = 0; i < 5; i++) { const b = body(i); if (b) push[1 + i].set(b.x, b.z, b.r, b.k); }
      if (runner.on) {
        runner.t += dt; const go = runner.t < runner.dur;
        if (go) { const w = 0.5 * Math.sin(runner.t * 7); runner.x += (runner.hx + w * 0.35) * runner.v * dt; runner.z += runner.hz * runner.v * dt; }
        runner.amp += ((go ? 1 : 0) - runner.amp) * Math.min(1, dt * (go ? 9 : 2.2));
        for (let i = 0; i < 3; i++) { const q = push[6 + i], k = Math.min(1, dt * [14, 5, 2.3][i]); if (runner.t <= dt * 1.5) q.set(runner.x, runner.z, 0.3, 0); q.x += (runner.x - q.x) * k; q.y += (runner.z - q.y) * k; q.z = 0.66 - i * 0.09; q.w = runner.amp * (1 - i * 0.16); }
        if (!go && runner.amp < 0.02) { runner.on = false; for (let i = 0; i < 3; i++) push[6 + i].w = 0; }
      }
      for (let i = 0; i < nM; i++) { const [ph, k] = ms[i]; mp[i * 3] += (Math.sin(t * k + ph) * 0.10 + 0.03) * dt; mp[i * 3 + 1] += (-0.03 + 0.05 * Math.sin(t * 0.7 * k + ph * 2)) * dt; mp[i * 3 + 2] += Math.cos(t * 0.8 * k + ph) * 0.09 * dt; if (mp[i * 3 + 1] < -0.95 || Math.abs(mp[i * 3]) > 3) mote(i); }
      ma.needsUpdate = true;
      if (flutter) flutter(t);
    },
    // Fear takes the warmth and a little of the light, never adds any.
    setFear(g) {
      if (DAY) g *= 0.3;
      sun.intensity = base.sunI * (1 - g * 0.20); sun.color.copy(base.sunC).lerp(cool, g * 0.28 * (rung > 2 ? 0.4 : 1));
      hemi.intensity = base.hemiI * (1 - g * (rung > 2 ? 0.10 : 0.30)); glow.intensity = base.glowI * (1 - g * 0.10);
      skyU.uDim.value = 1 - g * 0.16; scene.fog.color.copy(fogBase).multiplyScalar(1 - g * 0.14).lerp(dark, g * 0.06); scene.background.copy(scene.fog.color);
    },
    dispose() {
      if (env) { if (scene.environment === env) scene.environment = null; env.dispose(); env = null; }
      for (const m of pieces) {
        scene.remove(m); if (m.geometry) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); if (m.isLight && m.dispose) m.dispose();
        if (m.material) { for (const k in m.material) { const v = m.material[k]; if (v && v.isTexture) v.dispose(); } m.material.dispose(); }
      }
      for (const x of textures) x.dispose();
    },
  };
}

// ---------- Snakes ----------
// Snake temperaments. strikeDist / strikeApproach / strikeCooldown / watchDist /
// rearDist / wanderSpeed / fearMul / inZoneDist are ALL absent on purpose — the
// strike is the rung's threat and is approach-speed gated; nothing here may
// touch it.
const SNAKE_TEMPERAMENTS = [
  { id: "basking",  label: "sluggish", baskMul: 1.24, tongueMul: 1.18, roamMul: 0.80, hissMul: 1.20, crossMul: 0.80 },
  { id: "watchful", label: "watchful", baskMul: 0.92, tongueMul: 0.86, roamMul: 1.00, hissMul: 0.88, crossMul: 1.00 },
  { id: "roaming",  label: "restless", baskMul: 0.82, tongueMul: 0.96, roamMul: 1.22, hissMul: 1.00, crossMul: 1.18 },
  { id: "settled",  label: "settled",  baskMul: 1.14, tongueMul: 1.08, roamMul: 0.88, hissMul: 1.10, crossMul: 0.90 },
];

// Threat beacon target — ONE module-scope object, mutated in place each frame
// (window.PhobiaThreat points here while the snake is telegraphing/lunging so
// the avatar's gaze fixates the head; nulled when it stands down).
const _snakeThreatPos = { x: 0, y: 0, z: 0 };

function setupSnakes(scene, camera, level, levelIdx, ctx) {
  const size = level.size;
  const intensity = level.intensity || (size >= 0.9 ? "apex" : size >= 0.55 ? "alert" : "calm");
  const baseB = level.behavior || {};
  const V = ctx || sceneContext("snakes", levelIdx, false);
  const temper = V.pick(SNAKE_TEMPERAMENTS);
  const B = (() => {
    const b = Object.assign({}, baseB);
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    if (Array.isArray(b.baskDur)) b.baskDur = b.baskDur.map(x => x * temper.baskMul);
    if (Array.isArray(b.tongueEvery)) b.tongueEvery = b.tongueEvery.map(x => x * temper.tongueMul);
    if (b.homeRadius != null) b.homeRadius = clamp(b.homeRadius * temper.roamMul, 0.4, 2.8);
    if (b.warnHissEvery != null) b.warnHissEvery = clamp(b.warnHissEvery * temper.hissMul, 4, 14);
    if (b.crossChance != null) b.crossChance = clamp(b.crossChance * temper.crossMul, 0.15, 0.75);
    return b;
  })();
  const rung = Math.max(0, Math.min(4, levelIdx || 0));
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  // Teardown registries.
  const sceneTimers = [];
  const liveAudio = [];
  // Honest per-intensity credit thresholds so full credit is reachable on the
  // gentle rungs (proximity·fearMul caps the fear ceiling low there).
  if (window.PhobiaFear) {
    window.PhobiaFear._duration = 0;
    if (window.PhobiaFear.setCreditThresholds) {
      if (intensity === "calm") window.PhobiaFear.setCreditThresholds(20, 7);
      else if (intensity === "alert") window.PhobiaFear.setCreditThresholds(27, 10);
      // apex keeps the 30/10 defaults
    }
  }

  let _fearGrade = 0;
  const distance = 9 - size * 8;
  // The place: one trail, its hour and how close it closes in set by the rung.
  const trail = buildTrail(scene, rung, -distance, scene.userData.renderer, V.place);
  const DAY = V.place === "reserve";       // (the everyday look: src/app/places.js)
  const { groundY, rockLiftAt, logSeg, segDist, pathX, LAMP } = trail, TR = trail.M, LOG_R = trail.logR;
  const REDUCED = (() => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches || localStorage.getItem("fobia.reducedMotion") === "1"; } catch { return false; } })();

  // (The breeze, insects and birds come from the realm's palette —
  // PhobiaAudio.startEnvironment — by the hour and weather this rung reports.)

  // The snake: a rigged GLTF (Quaternius "Easy Enemies", CC0) carries the
  // pose, SnakeSkin draws it. Which one, how long (snout to tail tip along
  // the centreline), how heavy, and how tightly it is wound when you arrive.
  // The pack's bind pose is ~1.9× longer than it is tall; the spine measures
  // the real centreline in onReady and corrects the scale exactly.
  const LOOK = [
    { kind: "grass", len: 1.28, girth: 1.34, coil: 0,    hood: 0 },
    { kind: "grass", len: 1.42, girth: 1.40, coil: 0,    hood: 0 },
    { kind: "dice",  len: 1.52, girth: 1.42, coil: 0,    hood: 0.7 },
    { kind: "bull",  len: 1.85, girth: 1.44, coil: 8.8,  hood: 1 },
    { kind: "bull",  len: 2.15, girth: 1.55, coil: 10.6, hood: 1 },
  ][rung];
  const SNAKE_LEN = LOOK.len;
  const snake = buildCreature(CREATURE_MODELS.snake, {
    targetSize: SNAKE_LEN / 1.9,
    axis: "y",
    coat: coatFor("snake", SNAKE_COATS),
  });
  // Where it lies: on the rock when there is one, right on the path on the
  // last rung, and on the third half in the grass, from where it comes across.
  {
    const z = -distance + V.range(-0.2, 0.2), sd = V.range(0, 1) < 0.5 ? -1 : 1;
    if (trail.RK) snake.position.set(trail.RK.x + V.range(-0.12, 0.12), -1, trail.RK.z + V.range(0.0, 0.2));
    else if (rung === 4) snake.position.set(pathX(-distance), -1, -distance);
    else snake.position.set(pathX(z) + sd * (TR.half + 0.30), -1, z);
  }
  let moodChipOff = null;   // the mood is named in the coach card's footer
  // Head anchor near the raised head.
  const headAnchor = new THREE.Group();
  snake.add(headAnchor);
  snake.userData.onReady = () => {
    try {
      const pp = snake.userData.parts;
      pp.play("Idle");
      headAnchor.position.set(0, pp.height * 0.78, pp.span * 0.18);
      // "Head" for every look-at, strike clamp and threat
      // beacon means the FACE — the Mouth bone. The pack's "Head" bone carries
      // only the back of the skull (66 of 3258 vertices), 21 cm below the eyes
      // at rung 4, so all of those aimed behind and under the face.
      pp.headBone = pp.model.getObjectByName("Mouth") || pp.model.getObjectByName("Head") || null;
      pp.neckBone = pp.model.getObjectByName("Neck") || null;
      // Wake the procedural controller + calibrate belly grounding.
      if (snakeCtl.ctrl) {
        snakeCtl.ctrl.suspend = false;
        snakeCtl.ctrl._needsGround = true;
        snakeCtl.ctrl.tongueRest = B.tongueEvery || [2.2, 5.0];
        // Lay it down: the spine re-scales the model to SNAKE_LEN and takes
        // the body bones (the clip pose stays as the fallback).
        const spn = snakeCtl.ctrl.initSpine(SNAKE_LEN, { kind: LOOK.kind, girth: LOOK.girth, coil: LOOK.coil, wet: TR.damp > 0.5 });
        snakeCtl.ctrl.hoodMax = LOOK.hood;
        if (spn) {
          snakeCtl.ctrl.groundLift = rockLiftAt;
          pp.span = spn.L; pp.height = 2 * spn.faceDepth; pp.footOffset = 0;
        }
        snakeCtl.ctrl.height = pp.height || 0.6;
        snakeCtl.ctrl.span = pp.span || 0.6;
      }
    } catch {}
  };
  scene.add(snake);

  camera.fov = 55;
  camera.updateProjectionMatrix();
  const snakePitch = Math.atan2(-(1.0 + 0.95), distance);

  let snakesControls = null;
  let stillness = 0;       // 0..1, builds while user holds the "Hold still" button
  const baseSnakeZ = snake.position.z;
  const snakeHomeX = snake.position.x;
  let stillHeld = false;

  // ---- Snake locomotion controller ----
  // The old scene parked the snake at one spot playing its idle clip — it read
  // as a statue. Real snakes are mostly still, but they MOVE: a slow patrol of
  // their patch, the occasional crossing of open ground, a reared watch when
  // something big approaches, retreat from a calm observer. The rig's Walk clip
  // carries the lateral undulation; this controller supplies the root motion
  // (turn-rate-limited so a direction change reads as a body curve, never a
  // pivot) and picks the behaviour state:
  //   bask      — coiled, tongue flicking (Idle clip), the resting default
  //   wander    — slow slither toward a chosen point; on higher rungs it will
  //               deliberately cross the path a couple of metres AHEAD of the
  //               player — movement, not threat, is the exposure
  //   watch     — reared, body angled toward a player who came close; the
  //               Neck/Head bones gently track the player post-mixer
  //   retreat   — slithers away from a still, calm observer (stillness
  //               mechanic) — the disconfirmation: calm makes it leave
  //   defensive — top rungs only: a player who RUSHES the snake gets a hiss +
  //               strike-feint that stops short, then retreat. Teaches the
  //               real-world rule: slow movement reads as safety.
  // The fastest it may turn right now (radians a second, `want` at most). The
  // forebody can only fold so far off the body behind it; past that the whole
  // tail used to be swung round stiff, like a stick. So a tight turn is a
  // tight CURVE: no faster than the body can be drawn round after the head.
  function snakeTurn(want, dh, held) {
    const sp = snakeCtl.ctrl && snakeCtl.ctrl._spine, b = sp && sp.ok ? sp.bend || 0 : 0;
    if (!b || Math.sign(b) !== Math.sign(dh) || Math.abs(b) < 1.15) return want;
    const k = (Math.abs(b) - 1.15) / 0.6, slow = Math.max(held, snakeCtl.speed / (1.2 * sp.dB));
    return Math.min(want, want + (slow - want) * Math.min(1, k));
  }
  const snakeCtl = {
    state: "bask",
    stateT: 0,
    baskDur: 3.0 + Math.random() * 4.0,
    // facing, radians (+Z forward like the spider). It lies at an angle to
    // the path, so you first see it side-on, the S of its body — not end-on.
    heading: (V.range(0, 1) < 0.5 ? -1 : 1) * (LOOK.coil ? V.range(0.4, 1.0) : V.range(0.7, 1.7)),
    speed: 0,                    // current ground speed (m/s)
    target: null,                // wander/retreat destination {x, z}
    crossing: false,             // current wander leg crosses the path
    headYaw: 0,                  // smoothed head-tracking offset (radians)
    headPitch: 0,                // smoothed head-tracking pitch (+ = look up)
    scanTarget: 0,               // idle head-scan bearing while basking
    scanNext: 4 + Math.random() * 6,
    defenseCooldown: 0,
    defensiveSpoken: false,
    lastWarnHiss: -99,
    // Strike sub-state machine (Package B drives the head lunge + jaw); the
    // scene owns the phase so the narrator + celebration gate can read it.
    strikePhase: "none",  // none | telegraph | lunge | recoil
    strikeT: 0,
    striking: false,
    _lungeFrom: null,     // coil root position — the recoil snaps back here
    jawTarget: 0,
    strikeFired: false,
    ctrl: null,           // the SnakeController (Package B)
  };
  snakeCtl.ctrl = new SnakeController(snake, scene, camera);
  snake.userData.ctrl = snakeCtl.ctrl;   // observability for scene-verification hooks
  // QA handle: the brain + a state setter, for harnesses that measure a pose per state.
  snake.userData.qa = { ctl: snakeCtl, enter: (s) => snakeEnter(s, snakesControls) };
  const SNAKE_BOUNDS = { minX: -(TR.bound + 0.1), maxX: TR.bound + 0.1, minZ: -9.3, maxZ: 1.2 };   // the wall and the bank stop it as they stop you
  // ---- Creature readout (trust-hud pattern; see the spider's) ----
  // The five states + the strike phases were all machine and no window: a
  // rear-up read as "attack incoming" when it is a WARNING that passes, and
  // the approach-speed gate — the scene's whole lesson — was invisible.
  // Retired: the coach (below) asks the player to read the snake instead.
  let snHudEl = null, snHudPhrase = "", snHudDwell = 0;
  function snakePhrase() {
    const sp = snakeCtl.strikePhase;
    if (sp === "telegraph") return t("sn.telegraph", "Drawn back — the warning is loud now. Step back slowly.");
    if (sp === "lunge")     return t("sn.lunge", "It struck at the air, to say \"too close\". It stops there.");
    if (sp === "recoil")    return t("sn.recoil", "Recoiling — the warning is spent. It settles if you let it.");
    switch (snakeCtl.state) {
      case "watch":     return t("sn.watch", "It noticed you. Watching is a snake's whole first language.");
      case "defensive": return t("sn.defensive", "Risen — a warning, not an attack. Your pace is the message: slow, or one step back.");
      case "retreat":   return t("sn.retreat", "Leaving. Given a choice, a snake chooses away.");
      case "wander":    return t("sn.wander", "Traveling its own path. You're terrain, not target.");
      default:          return t("sn.bask", "At ease — tongue reading the air. The flicker is smell, not threat.");
    }
  }
  const SNAKE_REF_SPEED = 0.5;   // m/s at Walk clip timeScale 1 — tuned by eye
  // Strike geometry. The snout tip (the face's most forward vertex, tracked
  // live through the Attack clip) stops STRIKE_STOP short of your body centre
  // along the strike line — ~25 cm clear of the body; the root may run at
  // most STRIKE_ROOT_RUN (a strike covers a fraction of the body length).
  const STRIKE_STOP = 0.55;
  const STRIKE_ROOT_RUN = 0.35;
  let _snoutIdx = null;
  // Runs AFTER the controller has posed this frame, through the lunge AND the
  // recoil (the Attack clip keeps reaching forward past the 0.30 s lunge).
  // Measured before the pose update it lagged a frame of root travel and clip
  // extension, and the snout still reached 0.41 m from you.
  function strikeSnoutStop(controls) {
    const ph = snakeCtl.strikePhase;
    if (!controls || !snakeCtl._lungeDir || (ph !== "lunge" && ph !== "recoil")) return;
    const ld = snakeCtl._lungeDir;
    snake.updateMatrixWorld(true);
    snoutTip(_snkV1);
    const along = (controls.position.x - _snkV1.x) * ld.x + (controls.position.z - _snkV1.z) * ld.z;
    snakeCtl._snoutAlong = along;
    if (along < STRIKE_STOP) {
      const back = STRIKE_STOP - along;
      snake.position.x -= ld.x * back; snake.position.z -= ld.z * back;
    }
  }
  function snoutTip(out) {
    const pp = snake.userData.parts;
    if (_snoutIdx === null && snakeCtl.ctrl && snakeCtl.ctrl._spine && snakeCtl.ctrl._spine.snout) {
      // The spine picked it in the bind pose, where the face points straight
      // down +z (lying curled, "most forward" can land on a cheek).
      _snoutIdx = snakeCtl.ctrl._spine.snout;
    }
    if (_snoutIdx === null) {
      _snoutIdx = false;
      // Most forward (snake-frame +z) vertex skinned to the face bone.
      const v = new THREE.Vector3(); let best = -Infinity;
      snake.updateMatrixWorld(true);
      pp.model.traverse((o) => {
        if (!o.isSkinnedMesh) return;
        const mi = o.skeleton.bones.findIndex((b) => b.name === "Mouth");
        if (mi < 0) return;
        const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
        for (let i = 0; i < si.count; i++) {
          let wm = 0, im = -1;
          for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > wm) { wm = w; im = si.getComponent(i, k); } }
          if (im !== mi) continue;
          o.getVertexPosition(i, v); o.localToWorld(v); snake.worldToLocal(v);
          if (v.z > best) { best = v.z; _snoutIdx = { mesh: o, i }; }
        }
      });
    }
    if (_snoutIdx) { _snoutIdx.mesh.getVertexPosition(_snoutIdx.i, out); _snoutIdx.mesh.localToWorld(out); }
    else if (pp && pp.headBone) pp.headBone.getWorldPosition(out);
    return out;
  }
  let slitherSound = null;       // lazy spatial rustle handle
  const _push = Array.from({ length: 5 }, () => ({ x: 0, z: 0, r: 0, k: 0 }));
  const RUN_GAP = [[60, 90], [60, 90], [26, 44], [20, 36], [16, 30]][rung];
  let runNext = _rand(3, 6), runSound = null;
  const SN_COLL_AT = [0.1, 0.3, 0.5, 0.7, 0.88, 0.985];   // (the last one keeps you off the tip of its tail)
  const SN_COLL = SN_COLL_AT.map((f) => ({ x: 0, z: 0, r: f < 0.2 ? 0.16 : f > 0.9 ? 0.06 : 0.10 + 0.0186 * LOOK.girth * LOOK.len }));
  // Everything you can't walk through: the snake, the rock it basks on, the
  // log, the lantern's stone. (The rock used to be flat scenery: you could
  // stand on it, ankle-deep, in the snake's own place.)
  const SOLID = [...SN_COLL, ...trail.solid];
  let prevPlayerDist = null, approachSpeed = 0;  // radial m/s toward the snake
  let prevPlayerPos = null;                      // last player XZ (own-velocity approach calc)
  let arousalFloor = 0, engageDur = 0;           // honest-credit state
  let completionBeatDone = false;
  let retreatPraised = false, holdPraised = false;
  const _snkV1 = new THREE.Vector3();
  const _snkHead = new THREE.Vector3();

  // The hold-completion fanfare must never fire mid-strike (apex rung).
  window.__holdCelebrationGate = () =>
    intensity !== "apex" || (snakeCtl.strikePhase === "none" && snakeCtl.state !== "defensive");

  // ---- The coach: check-ins, this trial's card, reading the snake ----
  // Same learning loop as the dog and spider realms (makeCreatureCoach).
  const snRung = Math.max(0, Math.min(4, levelIdx || 0));
  const SN_COACH = [
    { sizeMul: 0.46, tau: 11, hFloor: 0.30 },
    { sizeMul: 0.56, tau: 12, hFloor: 0.32 },
    { sizeMul: 0.68, tau: 14, hFloor: 0.34 },
    { sizeMul: 0.80, tau: 16, hFloor: 0.36 },
    { sizeMul: 0.90, tau: 18, hFloor: 0.38 },
  ][snRung];
  const snZone = B.inZoneDist ?? 3.2;
  const snZoneTxt = snZone.toFixed(1).replace(/\.0$/, "");
  // The stars are what you would do about a real snake on a real path: look at
  // it, hold still, give it a step of room, keep your distance. (They used to
  // ask for a hand held out to a snake that had reared or hissed, and for
  // coming in close: the one thing nobody should carry home from here.) Never
  // a retreat either: a step of room, and you're still there. ROOM is the
  // nearest any of them pays at; the trial itself counts from further out.
  const ROOM = 1.9;
  const snSkill = [
    { id: "flicks3",    icon: "👅", need: 3, text: window.t("dc.sn.gFlicks", "From the path, spot 3 tongue flicks") },
    { id: "stillSlide", icon: "🧘", verb: "still", text: window.t("dc.sn.gStillSlide2", "Hold still while it slides — 3 s") },
    { id: "stillCross", icon: "🧘", verb: "still", text: window.t("dc.sn.gStillCross", "Hold still on the path while it crosses") },
    { id: "giveRoom",   icon: "↔", verb: "back-step", when: () => snReared > 0, text: window.t("dc.sn.gRoom", "When it rears, take one slow step back, and stay") },
    { id: "keepRoom",   icon: "🐢", text: window.t("dc.sn.gKeepRoom", "Stay two metres back, slow and steady, for 8 s") },
  ][snRung];
  // Offered once the hold is met: one step further, never the rung's own star.
  const snDare = [
    { id: "oneStep",  icon: "👣", text: window.t("dare.sn.oneStep", "Take one slow step closer, then stand there 5 s") },
    { id: "letLeave", icon: "🧘", verb: "still", text: window.t("dare.sn.letLeave", "Hold still and let it slide away on its own") },
    { id: "eyesOn",   icon: "👁", text: window.t("dare.sn.eyesOn", "Keep your eyes on it for 10 seconds") },
    { id: "letLeave", icon: "🧘", verb: "still", text: window.t("dare.sn.letLeave4", "It warned you. Hold still and let it leave first") },
    { id: "eyesOn",   icon: "👁", text: window.t("dare.sn.eyesOn5", "Ten more seconds, two metres back, eyes on it") },
  ][snRung];
  const snCoach = makeCreatureCoach({
    dare: snDare,
    kit: creatureKit("snakes"),
    stage: document.getElementById("stage"),
    levelIdx, intensity, dogName: window.t("coach.sn.name", "the snake"), title: LOOK.kind === "dice" ? window.t("creature.snakeDice", "Dice snake") : LOOK.kind === "bull" ? window.t("creature.snakeBull", "Bull snake") : window.t("creature.snake", "Grass snake"),
    inZoneDist: snZone, sizeMul: SN_COACH.sizeMul, tau: SN_COACH.tau, hFloor: SN_COACH.hFloor,
    minHold: level.minHold || 12,
    coarse: IS_COARSE_POINTER,
    expect: (() => { const e = window.__pendingExpect; return (e && e.phobia === "snakes" && e.level === levelIdx) ? e : null; })(),
    goals: [
      snSkill,
      { id: "read", icon: "👁", need: snRung < 2 ? 2 : 3, text: window.t("dc.sn.gRead", "Read the snake's body language") },
      { id: "settle", icon: "〰", need: 2, text: window.t("dc.gCheck", "Stay, and rate your fear twice") },
    ],
  });
  snCoach.setFoot(window.t("mood." + (temper.label || temper.id), "seems " + (temper.label || temper.id) + " today"));
  window.__coach = snCoach;
  let snLastDist = 99;
  if (window.PhobiaFear && window.PhobiaFear.setDirect) {
    window.PhobiaFear.setDirect(() => snCoach.target(), (s) => snCoach.pulse(s, "event", snLastDist));
  }
  window.__holdPolicy = snCoach.holdPolicy;
  let snOnScreen = false, snHidden = false;   // hidden: in the deep grass, where there is nothing to read
  function snSignal(id) {
    if (document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return false;
    return snCoach.signal(id, { onScreen: snOnScreen && !snHidden, dist: snLastDist });
  }
  function snPulse(strength, kind) { snCoach.pulse(strength, kind, snLastDist); }
  let snToward = 0, snPrevSX = null, snPrevSZ = 0, snPlayerSpeed = 0, snPrevPX = null, snPrevPZ = 0;
  let snReared = 0, snRoomFrom = 0, snRoomT = 0;   // rung 4: it reared a moment ago; how far off you were; how long you've stayed since the step
  let snRushed = false, snBackedOff = 0;   // rung 5: a rush voids "slowly" until you back off
  let snStillMoveT = 0, snCrossT = 0, snSlowT = 0, snDareT = 0, snFlicks = 0, snFlickPrev = -1, snDareFrom = null, snCrossNear = false, snTonguePrev = -1, snBaskT = 0, snGlideT = 0;
  const _snV = new THREE.Vector3();

  function snakeClampToBounds(p) {
    p.x = Math.max(SNAKE_BOUNDS.minX, Math.min(SNAKE_BOUNDS.maxX, p.x));
    p.z = Math.max(SNAKE_BOUNDS.minZ, Math.min(SNAKE_BOUNDS.maxZ, p.z));
    return p;
  }
  // The snake has to go AROUND the set pieces: wander and crossing targets
  // used to be picked with no test, so it slid straight through the log.
  function snakePathClear(x0, z0, x1, z1) {
    const sg = logSeg();
    for (let k = 1; k <= 10; k++) {
      const x = x0 + (x1 - x0) * k / 10, z = z0 + (z1 - z0) * k / 10;
      if (segDist(x, z, sg) < LOG_R + 0.28 || Math.hypot(x - LAMP.x, z - LAMP.z) < 0.62) return false;
    }
    return true;
  }
  function snakePickWanderTarget(controls) {
    if (snakeCtl._leafGo) { const g = snakeCtl._leafGo; snakeCtl._leafGo = null; snakeCtl.crossing = false; return g; }
    for (let tries = 0; tries < 10; tries++) {
      const t = snakePickWanderTarget1(controls);
      if (snakePathClear(snake.position.x, snake.position.z, t.x, t.z)) return t;
    }
    snakeCtl.crossing = false;
    return snakeClampToBounds({ x: snakeHomeX, z: baseSnakeZ });
  }
  function snakePickWanderTarget1(controls) {
    // Higher rungs sometimes cross the open path 2–4 m ahead of the player —
    // the classic "it moved!" beat — otherwise roam near home turf.
    const forced = !!snakeCtl._forceCross; snakeCtl._forceCross = false;
    if (B.cross && controls && (forced || Math.random() < (B.crossChance ?? 0.45))) {
      const aheadZ = Math.max(SNAKE_BOUNDS.minZ + 0.4,
        Math.min(1.0, controls.position.z - (2.2 + Math.random() * 2.0)));
      const side = snake.position.x >= pathX(snake.position.z) ? -1 : 1;
      snakeCtl.crossing = true;
      return snakeClampToBounds({ x: pathX(aheadZ) + side * (TR.half + 0.30 + Math.random() * 0.6), z: aheadZ });
    }
    snakeCtl.crossing = false;
    // Within the rung's home patch (homeRadius — "shifts in its patch" on
    // rung 2, and each temperament's roamMul): it was a fixed 5 × 4 m box.
    let t;
    if (B.homeRadius != null) {
      // Somewhere worth going: a spot it is already lying on ended the slide
      // before it began, and rung 2's star asks you to be still through one.
      for (let k = 0, far = -1; k < 14 && far < 1.2; k++) {
        const a = Math.random() * Math.PI * 2, r = B.homeRadius * Math.sqrt(0.35 + 0.65 * Math.random());
        const q = snakeClampToBounds({ x: snakeHomeX + Math.cos(a) * r, z: baseSnakeZ + Math.sin(a) * r }), d = Math.hypot(q.x - snake.position.x, q.z - snake.position.z);
        if (d > far) { far = d; t = q; }
      }
    } else {
      t = snakeClampToBounds({ x: (Math.random() - 0.5) * 5.0, z: baseSnakeZ + (Math.random() - 0.5) * 4.0 });
    }
    // Never pick a destination on top of the player.
    if (controls) {
      const dx = t.x - controls.position.x, dz = t.z - controls.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.8) { t.z = Math.max(SNAKE_BOUNDS.minZ, controls.position.z - 2.5); }
    }
    return t;
  }
  function snakeEnter(state, controls) {
    if (state !== "wander") snakeCtl._leafErrand = false;
    snakeCtl.state = state;
    snakeCtl.stateT = 0;
    const sp = snake.userData.parts;
    const hasRig = sp && sp.mixer && sp.play;
    if (state === "bask") {
      { const bd = B.baskDur || (size >= 0.6 ? [2.0, 6.0] : [3.5, 9.5]); snakeCtl.baskDur = bd[0] + Math.random() * (bd[1] - bd[0]); }
      snakeCtl.target = null;
      snakeCtl.scanTarget = 0; snakeCtl.scanNext = 3 + Math.random() * 5;   // idle head-scan cadence (stateT-relative)
      snBaskT = 0;
      if (hasRig) sp.play("Idle", 0.5);
    } else if (state === "wander") {
      snakeCtl.target = snakePickWanderTarget(controls);
      if (hasRig) sp.play("Walk", 0.4);
      // The sudden onset of motion is itself a (small) startle when close.
      snCrossNear = false; snCrossT = 0;
      if (snakeCtl.crossing && controls) {
        const d = Math.hypot(snake.position.x - controls.position.x, snake.position.z - controls.position.z);
        if (d < 6) snPulse(0.24, "cross");
        snSignal("glide");
      }
    } else if (state === "watch") {
      snakeCtl.target = null; snakeCtl._met = true;
      if (hasRig) sp.play("Idle", 0.35);
      // Noticing you: a real rear-up (rungs 4–5, within rearDist) is the
      // defensive display that habituates; further out it's a look; on the
      // gentle rungs it's the fast, facing tongue flicks — curiosity.
      const pd = controls ? Math.hypot(snake.position.x - controls.position.x, snake.position.z - controls.position.z) : 99;
      if (B.rear && pd < (B.rearDist ?? 2.6)) { snPulse(0.3, "rear"); snCoach.note("rear"); snSignal("rear"); }
      else if (B.rear) snSignal("lookUp");
      else snSignal("sniff");
    } else if (state === "retreat") {
      let tgt;
      if (controls) {
        const dx = snake.position.x - controls.position.x;
        const dz = snake.position.z - controls.position.z;
        const d = Math.hypot(dx, dz) || 1;
        // Straight away from you, or the nearest bearing to it that doesn't
        // run through the log, the lantern's stone or a dead end.
        let best = -1;
        for (const a of [0, 0.45, -0.45, 0.9, -0.9]) {
          const c = Math.cos(a), s = Math.sin(a), q = snakeClampToBounds({ x: snake.position.x + (dx * c - dz * s) / d * 2.6, z: snake.position.z + (dz * c + dx * s) / d * 2.6 });
          const go = Math.hypot(q.x - snake.position.x, q.z - snake.position.z) * (1 - 0.15 * Math.abs(a)) * (snakePathClear(snake.position.x, snake.position.z, q.x, q.z) ? 1 : 0.3);
          if (go > best) { best = go; tgt = q; }
        }
      } else {
        tgt = snakeClampToBounds({ x: snake.position.x, z: snake.position.z - 2.5 });
      }
      // Cornered: the clamped flee target is basically where we already stand —
      // nowhere left to go. Settle into bask with a short cooldown instead of
      // flip-flopping retreat<->bask every frame (Walk/Idle crossfade thrash).
      if (Math.hypot(tgt.x - snake.position.x, tgt.z - snake.position.z) < 0.5) {
        snakeCtl._retreatCooldown = 2.5;
        return snakeEnter("bask", controls);
      }
      snakeCtl.target = tgt;
      if (hasRig) sp.play("Walk", 0.3);
      snCoach.note("leave");
      snSignal("leave");
    } else if (state === "defensive") {
      // Strike TELEGRAPH onset — reared, jaw parting, a warning hiss. The Attack
      // clip is reserved for the actual lunge (fired in the 'lunge' phase); this
      // is the window the player can still back away from.
      snakeCtl.target = null;
      snakeCtl.strikePhase = "telegraph"; snakeCtl.strikeT = 0; snakeCtl.striking = true; snakeCtl.jawTarget = 0.3;
      if (hasRig) sp.play("Idle", 0.15);
      const hp = new THREE.Vector3();
      headAnchor.getWorldPosition(hp);
      if (window.PhobiaAudio) { if (window.PhobiaAudio.snakeHiss) window.PhobiaAudio.snakeHiss(hp, { intensity: 1.0 }); else if (window.PhobiaAudio.hissOnce) window.PhobiaAudio.hissOnce(hp, 1.0); }
      if (snakeCtl.ctrl) snakeCtl.ctrl.requestTongueFlick(true);
      snPulse(0.42, "telegraph");
      snSignal("sCoil");
      if (!snakeCtl.defensiveSpoken && window.PhobiaVoice) {
        snakeCtl.defensiveSpoken = true;
        window.PhobiaVoice.speak(window.t("sc.n.warning", "It's warning you. Ease back, slow down — slow movement reads as safety."));
      }
      snakeCtl.defenseCooldown = B.strikeCooldown ?? 14;
    }
  }
  // Per-frame brain + root motion.
  function snakeUpdate(t, dtN, controls) {
    const sp = snake.userData.parts;
    const hasRig = sp && sp.mixer && sp.play;
    snakeCtl.stateT += dtN;
    snakeCtl.defenseCooldown = Math.max(0, snakeCtl.defenseCooldown - dtN);
    // The warn-hiss parts the jaw (jawTarget→0.4) while watching; clear it once
    // the snake is no longer alert or striking, so a snake that settled back to
    // basking/wandering doesn't sit with its mouth stuck open (breaks the "it
    // settled, it's calm now" evidence). 'watch' keeps the parted jaw; the strike
    // phases own it while striking.
    if (snakeCtl.strikePhase === "none" && snakeCtl.state !== "watch") snakeCtl.jawTarget = 0;

    // Player kinematics — RADIAL approach speed (m/s closing on the snake),
    // not raw walk speed: max walk speed is only 1.2 m/s here, so "rushing"
    // means closing nearly flat-out, while cautious step-pause-step approaches
    // average well under the threshold.
    let playerDist = Infinity;
    if (controls) {
      playerDist = Math.hypot(controls.position.x - snake.position.x, controls.position.z - snake.position.z);
      // approachSpeed = the PLAYER's own velocity projected toward the snake.
      // The old distance-derivative also counted the snake's motion, so a
      // crossing/retreating snake faked a "rush" (or masked a real one) even
      // when the player stood still — contradicting "slow reads as safe".
      if (prevPlayerPos && dtN > 0) {
        let tsx = snake.position.x - controls.position.x, tsz = snake.position.z - controls.position.z;
        const tsl = Math.hypot(tsx, tsz) || 1;
        const pvx = (controls.position.x - prevPlayerPos.x) / dtN;
        const pvz = (controls.position.z - prevPlayerPos.z) / dtN;
        const inst = (pvx * tsx + pvz * tsz) / tsl;   // + = player moving toward the snake
        approachSpeed += (inst - approachSpeed) * Math.min(1, dtN * 6);
      }
      if (!prevPlayerPos) prevPlayerPos = { x: 0, z: 0 };
      prevPlayerPos.x = controls.position.x; prevPlayerPos.z = controls.position.z;
      prevPlayerDist = playerDist;
    }

    // --- Strike trigger (APEX rung only): RUSHING into its space ---
    // Rushing provokes the coil-and-strike display; staying calm defuses it
    // (the stillness→retreat inversion below). This is the ophidiophobia lesson.
    if (B.strike && snakeCtl.state !== "defensive" && snakeCtl.defenseCooldown <= 0
        && !completionBeatDone
        && controls && playerDist < (B.strikeDist ?? 1.45) && approachSpeed > (B.strikeApproach ?? 0.9)) {
      // No instant snap, no glide. A retreating snake (0.85 m/s, facing away)
      // used to flip 180° in one frame and then coast ~0.23 m TOWARD you on
      // the Idle pose through the warning — shrinking the very room you had
      // to cancel it in. It stops dead, and turns to you during the telegraph.
      snakeCtl.speed = 0;
      snakeEnter("defensive", controls);
    }

    // --- State transitions (per-rung distances) ---
    if (snakeCtl._retreatCooldown > 0) snakeCtl._retreatCooldown -= dtN;   // post-corner settle window
    if (snakeCtl._ignoreT > 0) snakeCtl._ignoreT -= dtN;                   // lost interest: only a close pass re-alerts it
    const watchAt = snakeCtl._ignoreT > 0 ? 1.6 : (B.watchDist ?? 3.2);
    if (snakeCtl.state === "bask") {
      // (Same hysteresis as the wander below: having turned away from you,
      // it doesn't re-watch you for standing where you already stood.)
      const baskAlertAt = snakeCtl._ignoreT > 0 ? Math.min(watchAt, (snakeCtl._ignoreFrom ?? 99) - 0.4) : watchAt;
      if (controls && playerDist < baskAlertAt) snakeEnter("watch", controls);
      else if (stillness > (B.retreatStill ?? 0.3) && controls && playerDist < 5 && !(snakeCtl._retreatCooldown > 0)) snakeEnter("retreat", controls);
      else if (rung === 2 && !snakeCtl._cameOut && controls && (playerDist < 6.6 || snakeCtl.stateT > 14)) {
        // It is lying in the grass at the path's edge when you arrive. What
        // you see of it first is it coming out, across the path, ahead of you.
        snakeCtl._cameOut = true; snakeCtl._forceCross = true; snakeEnter("wander", controls);
      } else if (!B.still && snakeCtl.stateT > snakeCtl.baskDur && (rung < 2 || snakeCtl._met || (rung === 2 ? snakeCtl._cameOut : snakeCtl.stateT > 25))) snakeEnter("wander", controls);   // (wound up on its rock or on the path, it stays so until you have met it)
    } else if (snakeCtl.state === "wander") {
      let reAlertAt = snakeCtl.crossing ? 1.6 : Math.min(watchAt, B.watchDist ?? 2.6);
      // Lost interest: a close pass re-alerts it — "close" meaning closer than
      // you stood when it turned away. With you at 1.3 m it re-watched you the
      // very frame it set off (the 1.6 m line was already crossed), so it
      // never slid at all and rung 2's "hold still while it slides — close
      // by" could not be earned near it. Stopped at your feet a while into
      // its errand (heading your way), it does look up at you.
      if (snakeCtl._ignoreT > 0) reAlertAt = Math.min(reAlertAt, (snakeCtl._ignoreFrom ?? 99) - 0.4);
      const blockedAtFeet = snakeCtl.stateT > 3.5 && (snakeCtl._blockedT || 0) > 1.0;
      if (!snakeCtl._leafErrand && controls && (playerDist < reAlertAt || blockedAtFeet)) snakeEnter("watch", controls);
      else if (snakeCtl.target) {
        const d = Math.hypot(snakeCtl.target.x - snake.position.x, snakeCtl.target.z - snake.position.z);
        if (d < 0.35 || snakeCtl.stateT > 18) {
          // Arrived at the leaf: taste it, twice, then bask beside it.
          if (snakeCtl._leafErrand && snakeCtl.ctrl) {
            snakeCtl.ctrl.requestTongueFlick(true);
            sceneTimers.push(setTimeout(() => { try { snakeCtl.ctrl.requestTongueFlick(true); } catch {} }, 800));
            snCoach.note("leafTaste");
          }
          snakeCtl._leafErrand = false;
          snakeEnter("bask", controls);
        }
      }
    } else if (snakeCtl.state === "watch") {
      if (stillness > (B.retreatStill ?? 0.3) && !(snakeCtl._retreatCooldown > 0)) snakeEnter("retreat", controls);
      else if (!controls || playerDist > (B.watchDist != null ? B.watchDist + 1 : 4.2)) snakeEnter("bask", controls);
      else if (snakeCtl.strikePhase === "none" && snakeCtl.stateT > (snakeCtl._watchFor || (snakeCtl._watchFor = 7 + Math.random() * 5))) {
        // It doesn't watch you forever. Having decided you're not a problem,
        // it goes about its day — across the path on the crossing rungs —
        // and only a close pass catches its attention again for a while.
        snakeCtl._watchFor = 0;
        snakeCtl._ignoreT = 6 + Math.random() * 4;
        snakeCtl._ignoreFrom = playerDist;
        if (B.wander) { snakeCtl._forceCross = !!B.cross; snakeEnter("wander", controls); }
        else snakeEnter("bask", controls);
      }
    } else if (snakeCtl.state === "retreat") {
      const d = snakeCtl.target
        ? Math.hypot(snakeCtl.target.x - snake.position.x, snakeCtl.target.z - snake.position.z)
        : 0;
      // You are standing in its way out (walk on round it and you are): it
      // looks for another, instead of waiting there with nowhere to go.
      if ((snakeCtl._blockedT || 0) > 0.8) { snakeCtl._blockedT = 0; snakeEnter("retreat", controls); }
      else if (d < 0.35 || snakeCtl.stateT > 8) snakeEnter("bask", controls);
    } else if (snakeCtl.state === "defensive") {
      // --- The strike: telegraph → lunge → recoil (Package B moves the head) ---
      const TELE_DUR = 0.55, LUNGE_DUR = 0.30;
      snakeCtl.strikeT += dtN;
      if (snakeCtl.strikePhase === "telegraph") {
        snakeCtl.striking = true; snakeCtl.jawTarget = 0.3;
        // Draw round to face you — fast (a snake can whip its forebody round),
        // but through the warning, not in a frame.
        if (controls) {
          let dh = Math.atan2(controls.position.x - snake.position.x, controls.position.z - snake.position.z) - snakeCtl.heading;
          dh = Math.atan2(Math.sin(dh), Math.cos(dh));
          const r = snakeTurn(6, dh, 1.6) * dtN;
          snakeCtl.heading += Math.max(-r, Math.min(r, dh));
        }
        // RETREAT CANCELS — the disconfirming window (mirror the spider coil-cancel).
        if (playerDist > 1.9 || approachSpeed < -0.2) {
          snakeCtl.strikePhase = "recoil"; snakeCtl.strikeT = 0; snakeCtl.jawTarget = 0;
          snakeCtl._lungeFrom = null;   // no lunge happened — nothing to snap back from
          if (!retreatPraised && window.PhobiaVoice) { retreatPraised = true; window.PhobiaVoice.speak(window.t("sc.n.backedOff", "You backed off, and it stood down. Slow reads as safe.")); }
        } else if (snakeCtl.strikeT > TELE_DUR) {
          snakeCtl.strikePhase = "lunge"; snakeCtl.strikeT = 0; snakeCtl.jawTarget = 1.0; snakeCtl.strikeFired = false;
          snakeCtl._lungeFrom = { x: snake.position.x, z: snake.position.z };
          snakeCtl._lungeDir = { x: Math.sin(snakeCtl.heading), z: Math.cos(snakeCtl.heading) };
          snakeCtl._lungeTravel = 0;
          const sp2 = snake.userData.parts; if (sp2 && sp2.play) sp2.play("Attack", 0.05, { once: true, timeScale: 1.3 });
          headAnchor.getWorldPosition(_snkV1);
          if (window.PhobiaAudio) { if (window.PhobiaAudio.snakeStrike) window.PhobiaAudio.snakeStrike(_snkV1); else if (window.PhobiaAudio.hissOnce) window.PhobiaAudio.hissOnce(_snkV1, 1.0); }
          snPulse(0.7, "strike");
          snCoach.note("strike");
          // The strike hits the BODY too: whole-body flinch + the caught
          // breath. kickShake below is FP-only; this reaches third person.
          try {
            if (window.PhobiaFX && window.PhobiaFX.bodyStartle) window.PhobiaFX.bodyStartle(0.85);
            if (window.PhobiaAudio && window.PhobiaAudio.breathCatch) window.PhobiaAudio.breathCatch(0.85);
          } catch {}
          arousalFloor = Math.max(arousalFloor, 0.8);
        }
      } else if (snakeCtl.strikePhase === "lunge") {
        // A strike is ballistic: along the heading it was aimed on at release
        // (it used to chase your LIVE position while the body kept the old
        // heading — a sideways skid if you stepped aside), with a short root
        // run, and the SNOUT stops STRIKE_STOP short of you. The old clamp was
        // a 3D 0.7 m lens floor on the Head bone — the back of the skull, which
        // never came within 0.78 m of the eye on any rung — so it never fired,
        // and the root's 0.96 m run carried the snout past where you stood,
        // shoving you back, under the line "Nothing reached you".
        const ld = snakeCtl._lungeDir || { x: Math.sin(snakeCtl.heading), z: Math.cos(snakeCtl.heading) };
        const room = Math.max(0, STRIKE_ROOT_RUN - (snakeCtl._lungeTravel || 0));
        const step = Math.min(room, 3.2 * dtN);
        snake.position.x += ld.x * step; snake.position.z += ld.z * step;
        snakeCtl._lungeTravel = (snakeCtl._lungeTravel || 0) + step;
        const sp3 = snake.userData.parts;
        if (controls && sp3 && sp3.headBone) {
          sp3.headBone.getWorldPosition(_snkHead);
          // (the snout stop itself runs after the pose update — strikeSnoutStop)
          if (!snakeCtl.strikeFired) {
            snakeCtl.strikeFired = true;
            if (controls.kickShake) controls.kickShake(0.06);
            if (controls.snapLookAt) controls.snapLookAt(_snkHead.x, _snkHead.y, _snkHead.z, 0.7);
          }
        }
        if (snakeCtl.strikeT > LUNGE_DUR) { snakeCtl.strikePhase = "recoil"; snakeCtl.strikeT = 0; snakeCtl.jawTarget = 0; snakeCtl.strikeFired = false;
          if (!holdPraised && window.PhobiaVoice) { holdPraised = true; window.PhobiaVoice.speak(window.t("sc.n.struck", "It struck, and stopped short. Snakes in here always do. A real one might not, so give it room."), { audible: true, praise: true }); }
        }
      } else { // recoil
        snakeCtl.striking = false; snakeCtl.jawTarget = 0;
        // The snap-back: a strike recoils to the coil FASTER than it extended
        // (pull the root home at ~d*9 vs the 3.2 m/s advance) — without it the
        // snake froze at full extension and the strike read as a shove.
        if (snakeCtl._lungeFrom) {
          const kk = Math.min(1, dtN * 9);
          snake.position.x += (snakeCtl._lungeFrom.x - snake.position.x) * kk;
          snake.position.z += (snakeCtl._lungeFrom.z - snake.position.z) * kk;
        }
        // Gate on the PHASE timer (reset to 0 on recoil entry), not stateT —
        // stateT already ≈0.85 (telegraph+lunge) here, so the old `stateT>0.72`
        // fired on the first recoil frame and the pull-back pose was skipped.
        if (snakeCtl.strikeT > 0.35) { snakeCtl.strikePhase = "none"; snakeCtl._lungeFrom = null; snakeEnter("retreat", controls); }
      }
    }

    // --- Warning hiss when looming over it (throttled, per-rung) ---
    if ((snakeCtl.state === "watch") && (B.warnHissDist != null) && controls && playerDist < B.warnHissDist
        && (t - snakeCtl.lastWarnHiss) > (B.warnHissEvery ?? 9)) {
      snakeCtl.lastWarnHiss = t;
      headAnchor.getWorldPosition(_snkV1);
      if (window.PhobiaAudio) { if (window.PhobiaAudio.snakeHiss) window.PhobiaAudio.snakeHiss(_snkV1, { intensity: 0.55 }); else if (window.PhobiaAudio.hissOnce) window.PhobiaAudio.hissOnce(_snkV1, 0.55); }
      snakeCtl.jawTarget = Math.max(snakeCtl.jawTarget, 0.14);   // a grass snake hisses nearly closed-mouthed
      snPulse(0.22, "hiss");
    }

    // --- Steering + root motion ---
    const moving = snakeCtl.state === "wander" || snakeCtl.state === "retreat";
    let desiredSpeed = 0;
    if (moving && snakeCtl.target) {
      const dx = snakeCtl.target.x - snake.position.x;
      const dz = snakeCtl.target.z - snake.position.z;
      const dist = Math.hypot(dx, dz);
      let desiredHeading = Math.atan2(dx, dz);
      // Serpentine weave on top of the base heading — the path itself curves.
      desiredHeading += Math.sin(t * 2.4) * 0.18;
      let dh = desiredHeading - snakeCtl.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const turnRate = snakeCtl.state === "retreat" ? 2.6 : 1.6;
      // (leaving with you right over it, it comes round briskly all the same)
      const r = snakeTurn(turnRate, dh, snakeCtl.state === "retreat" && playerDist < 1.4 ? 1.3 : 0.25) * dtN;
      snakeCtl.heading += Math.max(-r, Math.min(r, dh));
      snakeCtl._steerWant = Math.max(-0.6, Math.min(0.6, dh));   // the head leads the turn
      desiredSpeed = (snakeCtl.state === "retreat" ? 0.85 : (B.wanderSpeed ?? (0.45 + size * 0.25)));
      desiredSpeed *= Math.min(1, dist / 0.8);            // ease in on arrival
      desiredSpeed *= Math.max(0.25, 1 - Math.abs(dh) / Math.PI); // slow in tight turns
      // Never slither into the camera: full stop just outside personal space
      // — while it's heading your way. It used to stop whatever the heading,
      // so a snake retreating (or wandering off) from within 1.1 m froze on
      // the spot with its Walk clip running: it could never leave you.
      let blocked = false;
      if (controls && playerDist < 1.1) {
        const towardP = (Math.sin(snakeCtl.heading) * (controls.position.x - snake.position.x)
          + Math.cos(snakeCtl.heading) * (controls.position.z - snake.position.z)) / (playerDist || 1);
        // (on its way out it may slip off past your feet, sideways)
        if (towardP > (snakeCtl.state === "retreat" ? 0.3 : 0)) { desiredSpeed = 0; blocked = true; }
      }
      // How long it has stood blocked at your feet (the wander branch reads it).
      snakeCtl._blockedT = blocked ? (snakeCtl._blockedT || 0) + dtN : 0;
    } else if (snakeCtl.state === "watch" && controls) {
      // Rotate the reared body toward the player — slowly; menace is patient.
      const desired = Math.atan2(controls.position.x - snake.position.x, controls.position.z - snake.position.z);
      let dh = desired - snakeCtl.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const r = snakeTurn(0.9, dh, 0.12) * dtN;
      snakeCtl.heading += Math.max(-r, Math.min(r, dh));
    } else if (snakeCtl.state === "bask" && leaf) {
      // A landing leaf draws a lazy orientation — alive, attentive, harmless.
      const desired = Math.atan2(leaf.position.x - snake.position.x, leaf.position.z - snake.position.z);
      let dh = desired - snakeCtl.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      snakeCtl.heading += Math.max(-0.5 * dtN, Math.min(0.5 * dtN, dh));
    }
    snakeCtl.speed += (desiredSpeed - snakeCtl.speed) * Math.min(1, dtN * 3);
    if (snakeCtl.speed > 0.005) {
      snake.position.x += Math.sin(snakeCtl.heading) * snakeCtl.speed * dtN;
      snake.position.z += Math.cos(snakeCtl.heading) * snakeCtl.speed * dtN;
      snakeClampToBounds(snake.position);
    }
    snake.rotation.y = snakeCtl.heading;

    // Walk clip rate follows actual ground speed so the body's undulation and
    // the root motion agree — no ice-skating.
    if (hasRig && moving && sp.current) {
      sp.current.timeScale = Math.max(0.55, Math.min(2.2, (snakeCtl.speed || 0.001) / SNAKE_REF_SPEED));
    }

    // --- Head anchor follows the actual head bone (what every look-at aims at) ---
    if (sp && sp.headBone) {
      sp.headBone.getWorldPosition(_snkV1);
      headAnchor.position.copy(snake.worldToLocal(_snkV1));
    }

    // --- Procedural "alive" layer (owns the SOLE mixer.update) ---
    // Set per-frame flags from the behaviour state, then advance the controller
    // (which does mixer.update then applies body slither / tongue / jaw / rear).
    const st = snakeCtl.state;
    const slAmp = (st === "wander" || st === "retreat" || st === "defensive" || snakeCtl.striking) ? 1.0 : 0.35;
    snakeCtl.ctrl.setSlither(slAmp * Math.min(1, 0.5 + size * 0.6));
    snakeCtl.ctrl._slitherSpeed = Math.min(1, snakeCtl.speed / SNAKE_REF_SPEED);
    let rearAmt = (st === "watch" || st === "defensive" || snakeCtl.striking) ? (0.6 + 0.4 * size) : 0;
    // Watching from out past rearDist is a low, alert posture; it lifts fully
    // only when you come within rearDist (the key was never read, so rungs 4–5
    // reared at watchDist, 3.4 / 3.6 m, instead of 2.6 / 3.0 m).
    if (st === "watch" && B.rearDist != null && playerDist > B.rearDist) rearAmt *= 0.35;
    // Strike recoil visibly RE-COILS: the rear collapses 0.9→0.4 across the
    // beat, so the forebody gathers back before the retreat slither.
    if (snakeCtl.strikePhase === "recoil") rearAmt = 0.9 - 0.5 * Math.min(1, snakeCtl.strikeT / 0.35);
    snakeCtl.ctrl.setRear(B.rear === false ? 0 : rearAmt);
    // (Without the spine the whole snake rides up onto the rock by its root.)
    snakeCtl.ctrl.surfY = rockLiftAt(snake.position.x, snake.position.z);
    snakeCtl.ctrl.setJaw(snakeCtl.jawTarget || 0);
    snakeCtl.ctrl._tongueFast = st === "watch" || snakeCtl.striking;
    // The body's shape for the spine: the state (basking eases it into a
    // coil), the head leading a turn, and the strike — drawn back into the S
    // through the telegraph, unrolling at you through the lunge, gathering
    // back through the recoil.
    snakeCtl.ctrl.state = st;
    snakeCtl._steer = (snakeCtl._steer || 0) + ((moving ? snakeCtl._steerWant || 0 : 0) - (snakeCtl._steer || 0)) * Math.min(1, dtN * 4);
    snakeCtl.ctrl.steer = snakeCtl._steer;
    {
      const ph = snakeCtl.strikePhase, k = snakeCtl.strikeT;
      let coil = 0, ext = 0;
      if (ph === "telegraph") coil = 1;
      else if (ph === "lunge") { const u = Math.min(1, k / 0.22); coil = 1; ext = 1 - (1 - u) * (1 - u); }
      else if (ph === "recoil" && snakeCtl._lungeFrom) { coil = 1; ext = Math.max(0, 1 - k / 0.22); }
      else if (ph === "recoil") coil = Math.max(0, 1 - k / 0.35);
      snakeCtl.ctrl.strikeCoil = coil; snakeCtl.ctrl.strikeExt = ext;
    }
    if (hasRig) snakeCtl.ctrl.update(t, dtN);
    // Pick the snout-tip vertex in the IDLE pose, before any strike: picked on
    // the first lunge frame, the Attack clip had already pitched the head and
    // "most forward" landed on a vertex 8–12 cm behind the real tip.
    if (_snoutIdx === null && hasRig && snakeCtl.strikePhase === "none" && snake.userData.ready) { snake.updateMatrixWorld(true); snoutTip(_snkV1); }
    strikeSnoutStop(controls);
    // Observability for scene-verification hooks (mirrors spiderDebug).
    snake.userData.snakeDebug = {
      state: snakeCtl.state, strikePhase: snakeCtl.strikePhase, snoutAlong: snakeCtl._snoutAlong,
      snoutIdx: _snoutIdx ? _snoutIdx.i : null,
      speed: +snakeCtl.speed.toFixed(2), playerDist: +(playerDist || 0).toFixed(2),
      approachSpeed: +(approachSpeed || 0).toFixed(2), crossing: !!snakeCtl.crossing,
    };
    // Creature readout — strike phrases may override the dwell (a telegraph
    // must never wait 0.9 s behind "it noticed you").
    snHudDwell -= dtN;
    if (snHudEl) {
      const ph = snakePhrase();
      const urgent = snakeCtl.strikePhase !== "none";
      if (ph !== snHudPhrase && (snHudDwell <= 0 || urgent)) {
        snHudPhrase = ph; snHudDwell = 0.9;
        const m = snHudEl.querySelector(".trust-mood");
        if (m) m.textContent = ph;
      }
    }

    // --- Head tracking while watching (composes on the rear pitch) ---
    // The smoothed yaw+pitch are handed to the controller, which applies them
    // INSIDE its additive-layer safety net — the direct bone += here compounded
    // on flat keyframe spans exactly like the dog's old vibration bug.
    const trackWeight = (snakeCtl.state === "watch" || snakeCtl.state === "defensive") ? 1 : 0;
    if (hasRig && trackWeight > 0 && controls && sp.neckBone) {
      const worldYaw = Math.atan2(controls.position.x - snake.position.x, controls.position.z - snake.position.z);
      let rel = worldYaw - snake.rotation.y;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const clamped = Math.max(-0.55, Math.min(0.55, rel)) * trackWeight;
      snakeCtl.headYaw += (clamped - snakeCtl.headYaw) * Math.min(1, dtN * 4);
      // Pitch too: the reared head meets the player's FACE — up when loomed
      // over at close range, level when they back off (yaw-only tracking left
      // it staring at shins).
      let headY = snake.position.y + 0.3;
      if (sp.headBone) { sp.headBone.getWorldPosition(_snkV1); headY = _snkV1.y; }
      const relPitch = Math.max(-0.5, Math.min(0.6, Math.atan2(controls.position.y - headY, Math.max(0.3, playerDist))));
      snakeCtl.headPitch += (relPitch * trackWeight - snakeCtl.headPitch) * Math.min(1, dtN * 4);
      snakeCtl.ctrl.headYaw = snakeCtl.headYaw;
      snakeCtl.ctrl.headPitch = snakeCtl.headPitch;
    } else if (hasRig) {
      // Idle scan — a basking snake periodically sweeps its head to a new
      // bearing and tongue-tastes the air, so the distant snake reads alive
      // long before the watch-distance tracking kicks in.
      if (snakeCtl.state === "bask" && snakeCtl.stateT > snakeCtl.scanNext) {
        snakeCtl.scanTarget = (Math.random() - 0.5) * 0.9;
        snakeCtl.scanNext = snakeCtl.stateT + 5 + Math.random() * 7;
        snakeCtl.ctrl.requestTongueFlick(false);   // look, then taste
      }
      const scanTo = snakeCtl.state === "bask" ? snakeCtl.scanTarget : 0;
      snakeCtl.headYaw += (scanTo - snakeCtl.headYaw) * Math.min(1, dtN * 1.2);
      snakeCtl.headPitch += (0 - snakeCtl.headPitch) * Math.min(1, dtN * 2);
      snakeCtl.ctrl.headYaw = snakeCtl.headYaw;
      snakeCtl.ctrl.headPitch = snakeCtl.headPitch;
    }

    // --- Threat beacon (avatar gaze fixation) ---
    // Live only through the telegraph + lunge; recoil is the stand-down. ONE
    // module-scope object mutated in place — no per-frame allocation.
    const reared = snakeCtl.state === "watch" && B.rear && playerDist < (B.rearDist ?? 2.6);
    if ((snakeCtl.state === "defensive" && snakeCtl.strikePhase !== "recoil") || reared) {
      headAnchor.getWorldPosition(_snkV1);
      _snakeThreatPos.x = _snkV1.x; _snakeThreatPos.y = _snkV1.y; _snakeThreatPos.z = _snkV1.z;
      window.PhobiaThreat = _snakeThreatPos;
    } else if (window.PhobiaThreat === _snakeThreatPos) {
      window.PhobiaThreat = null;
    }

    // --- Slither rustle tracks the moving body ---
    const _slFn = window.PhobiaAudio && (window.PhobiaAudio.startSnakeSlither || window.PhobiaAudio.startSlither);
    if (_slFn) {
      if (!slitherSound && snakeCtl.speed > 0.05) { slitherSound = _slFn(); liveAudio.push(slitherSound); }
      if (slitherSound) {
        slitherSound.set(
          { x: snake.position.x, y: snake.position.y + 0.1, z: snake.position.z },
          Math.min(1, snakeCtl.speed / 0.9)
        );
      }
    }
  }

  function wireSnakesCmds() {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="snakes"]');
    if (!bar || bar.dataset.wired === "1") return;
    bar.dataset.wired = "1";
    const stillBtn = bar.querySelector('[data-cmd="still"]');
    if (stillBtn) {
      // A quick tap latches the pose for a few seconds — both verbs are
      // press-and-hold, and a tap used to do nothing at all, with nothing on
      // the button to say why.
      let downAt = 0, latch = 0;
      const press = (e) => { e.stopPropagation(); clearTimeout(latch); downAt = performance.now(); stillHeld = true; stillBtn.classList.add("pressed"); };
      const off = () => { stillHeld = false; stillBtn.classList.remove("pressed"); };
      const release = () => { if (!stillHeld) return; clearTimeout(latch); if (performance.now() - downAt < 400) latch = setTimeout(off, 4000); else off(); };
      stillBtn.addEventListener("pointerdown", press);
      stillBtn.addEventListener("pointerup", release);
      stillBtn.addEventListener("pointerleave", release);
      stillBtn.addEventListener("pointercancel", release);
    }
    const backBtn = bar.querySelector('[data-cmd="back-step"]');
    if (backBtn) backBtn.onclick = (e) => {
      e.stopPropagation();
      const c = snakesControls; if (!c) return;
      // A step AWAY from the snake (it went +1 m along world z, which on the
      // apex rung could be sideways or even toward a snake that had wandered
      // to your side), and the approach-speed tracker forgets the jump — the
      // 1 m teleport read as a rush and could set off the strike.
      const ax = c.position.x - snake.position.x, az = c.position.z - snake.position.z;
      const al = Math.hypot(ax, az) || 1;
      const b = c.opts.bounds || {};
      c.position.x = Math.max((b.minX ?? -Infinity) + 0.2, Math.min((b.maxX ?? Infinity) - 0.2, c.position.x + ax / al));
      c.position.z = Math.max((b.minZ ?? -Infinity) + 0.2, Math.min((b.maxZ ?? Infinity) - 0.2, c.position.z + az / al));
      prevPlayerPos = null; approachSpeed = 0;
      if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.n.back", "Stepped back. Notice your feet again."));
    };
    const leafBtn = bar.querySelector('[data-cmd="leaf"]');
    if (leafBtn) leafBtn.onclick = (e) => {
      e.stopPropagation();
      dropLeaf();
      if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.n.leaf", "A leaf. The snake watches. Movement, not threat."));
    };
  }
  // A dropped leaf: tossed underhand toward the snake (or ahead of you if it
  // is out of view), it rocks down through the air and lies where it lands.
  // `leaf` is the one the snake still cares about; the last few stay on the
  // ground, so nothing vanishes while you look at it.
  const LEAF_TOSS = 0.45;
  let leaf = null, leafGeo = null, leafMat = null; const leaves = [];
  const _lfA = new THREE.Vector3(), _lfE = new THREE.Euler();
  function dropLeaf() {
    const c = snakesControls;
    if (!c || (leaf && !leaf.userData.settled)) return;
    if (!leafGeo) {
      // 13 cm with its stalk, cupped along the midrib and curling at the tip.
      leafGeo = new THREE.PlaneGeometry(0.094, 0.126, 4, 6).rotateX(-Math.PI / 2);
      const pos = leafGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) / 0.047, z = pos.getZ(i) / 0.063; pos.setY(i, 0.013 * x * x + 0.012 * Math.max(0, -z) ** 2 + 0.003 * Math.sin(x * 3 + z * 2)); }
      leafGeo.computeVertexNormals();
      leafMat = new THREE.MeshStandardMaterial({ map: fallenLeafTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.35 });
    }
    if (leaves.length > 3) scene.remove(leaves.shift());
    const p = c.position, sx = snake.position.x - p.x, sz = snake.position.z - p.z, d = Math.hypot(sx, sz) || 1;
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), seen = (sx * fx + sz * fz) / d > 0.6;
    const far = seen ? Math.max(0.7, Math.min(2.8, d - 0.7)) : 2.2, ux = seen ? sx / d : fx, uz = seen ? sz / d : fz;
    const tx = p.x + ux * far + _rand(-0.12, 0.12), tz = p.z + uz * far + _rand(-0.12, 0.12);
    leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.userData = { noCollide: true, noPick: true, ssaoSkip: true, settled: false, t: -LEAF_TOSS, from: null, to: new THREE.Vector3(tx, groundY(tx, tz) + rockLiftAt(tx, tz) + 0.006, tz), side: [-uz, ux], spin: _rand(-1.6, 1.6), yaw: _rand(0, 6.283) };
    leaf.castShadow = true; leaf.visible = false;
    leaves.push(leaf); scene.add(leaf);
    const hh = active && active.hands;
    if (hh && hh.playToss && c.cameraMode !== "tp") hh.playToss(LEAF_TOSS * 1.6);
  }
  function updateLeaf(dt, camera) {
    const u = leaf.userData; u.t += dt;
    if (u.settled) { if (u.t > u.fall + 7) leaf = null; return false; }
    if (u.t < 0) return false;
    if (!u.from) {
      // It leaves the hand that tossed it (an arm's reach ahead without one).
      const tp = snakesControls.cameraMode === "tp", rig = tp ? active.body : active.hands;
      if (rig && rig.palmPoint) rig.palmPoint(_lfA);
      if (!rig || !rig.palmPoint || _lfA.distanceTo(snakesControls.position) > 1.4) camera.localToWorld(_lfA.set(0.16, -0.22, -0.55));
      u.from = _lfA.clone(); u.fall = 1.25 + 0.42 * _lfA.distanceTo(u.to); leaf.visible = true;
    }
    const k = Math.min(1, u.t / u.fall), h = 1 - Math.pow(1 - k, 1.7);
    // Out on the toss, then down in a widening zigzag that dies on landing.
    const sway = Math.sin(u.t * 4.6), amp = 0.13 * _spSS(0.08, 0.4, k) * (1 - _spSS(0.82, 1, k));
    leaf.position.set(u.from.x + (u.to.x - u.from.x) * h + u.side[0] * sway * amp, 0, u.from.z + (u.to.z - u.from.z) * h + u.side[1] * sway * amp);
    leaf.position.y = u.from.y + (u.to.y - u.from.y) * (k * k * 0.45 + k * 0.55) + 0.16 * Math.sin(Math.PI * Math.min(1, k * 2.4)) * (1 - k) + 0.05 * Math.abs(sway) * amp / 0.13;
    const roll = Math.cos(u.t * 4.6) * 0.75 * (1 - _spSS(0.86, 1, k));
    leaf.quaternion.setFromEuler(_lfE.set(roll * 0.4 + 0.06, u.yaw + u.spin * u.t, roll + 0.05, "YXZ"));
    if (k < 1) return false;
    u.settled = true;
    return true;
  }
  sceneTimers.push(setTimeout(wireSnakesCmds, 0));

  return {
    controls: {
      mode: "walkable",
      // Spawn back along the path so the snake is something to walk TOWARD,
      // not stand on top of. The path narrows visually toward the snake so
      // the eye reads "this is the way forward" without needing markers.
      initialPos: [pathX(rung === 4 ? 3.2 : 4), 0.62, rung === 4 ? 3.2 : 4.0],
      initialYaw: 0,
      initialPitch: snakePitch * 0.4,
      // The player may follow as far as the snake may go (less a metre): on
      // the close rungs the limit was the snake's SPAWN distance, so a snake
      // that retreated left you at an invisible wall with the hold paused
      // and no way back within range. The snake's own guard keeps the gap.
      bounds: { minX: -TR.bound, maxX: TR.bound, minZ: Math.min(-distance + 1.0, SNAKE_BOUNDS.minZ + 3.0), maxZ: 5 },
      runSpeed: 2.05,
      speed: 1.2,
      lookSpeed: 0.0035,
      // Snake phobia is intimate — first-person locked. Fear-gait +
      // look-smoothing still apply; fear-gait's approach-slow reinforces the
      // scene's whole lesson: don't rush the snake.
      cameraModeLocked: "fp",
      lookSmoothing: 10,
      fearGait: true,
    },
    // The shared first-person hands (they toss the leaf).
    hands: { skinColor: 0xd4a07a, sleeveColor: 0x2c9d96 },
    travelerTone: DAY ? 1 : [0.95, 0.95, 0.80, 0.70, 0.62][levelIdx] || 0.8,
    travelerEnv: DAY ? 0.7 : undefined,
    bloom: DAY ? { strength: 0.10, threshold: 0.98 } : { strength: 0.24, threshold: 0.95 },
    fearGradePass: true,
    cameraFar: 45,
    messageQueue: true,
    surface: "grass",   // outdoor path with grass + dirt
    groundY: -1,        // feet + eye line anchored to the path
    conditions: { hour: TR.hour, weather: TR.weather },   // this rung's own hour, for the record and the sounds
    vary: { daylight: 0 },
    lantern: { x: LAMP.x, y: LAMP.y, z: LAMP.z, mount: "ground", ry: 0.5, scale: 1.1, maxI: DAY ? 0.5 : rung > 2 ? 1.6 : 1.1 },
    update(t, controls, dt) {
      if (controls) snakesControls = controls;
      // Small no-overlap collider around the snake: you can't walk through it.
      if (controls && controls.setObstacles) {
        const spn = snakeCtl.ctrl && snakeCtl.ctrl._spine;
        if (spn && spn.ok && spn._B) {
          // Lying, it's a body 1.2–1.5 m long: one small circle per stretch.
          for (let i = 0; i < SN_COLL.length; i++) {
            spn.bodyPoint(SN_COLL_AT[i], _snkV1);
            SN_COLL[i].x = _snkV1.x; SN_COLL[i].z = _snkV1.z;
          }
          controls.setObstacles(SOLID);
        } else controls.setObstacles([{ x: snake.position.x, z: snake.position.z, r: 0.35 }, ...trail.solid]);
      }
      const dtN = dt || 0.016;
      // ---- Feed the fear model (honest, non-inverted gaze) ----
      if (controls && window.PhobiaFear) {
        const SP = snake.position, CP = controls.position;
        const dxs = CP.x - SP.x, dzs = CP.z - SP.z;   // camera-minus-target: yaw==dirTo when FACING it (matches dog convention)
        const distS = Math.hypot(dxs, dzs);
        const closeness = clamp01(1 - (distS - 1.2) / 5.0);
        window.PhobiaFear.setInput("proximity", closeness * (B.fearMul ?? 0.80));
        // Gaze: facing the snake yields high gaze. The snake is LOW, so the
        // needed pitch is downward — but yaw-facing is required, so turning
        // away collapses gaze even while pitched down (the spider gaze fix).
        const dirTo = Math.atan2(dxs, dzs);
        const yawDelta = angleGap(controls.yaw, dirTo);
        const yawAlign = Math.max(0, 1 - yawDelta / 1.0);
        const needPitch = Math.atan2(SP.y - CP.y, Math.max(0.2, distS));
        const pitchAlign = Math.max(0, 1 - Math.abs(controls.pitch - needPitch) / 0.7);
        const gazeAlign = yawAlign * (0.5 + 0.5 * pitchAlign);
        window.PhobiaFear.setInput("gaze", gazeAlign * (B.fearMul ?? 0.80) * 0.85);
        // Duration: sustained engagement + a post-strike arousal floor.
        const engaged = distS < (B.inZoneDist ?? 3.2) || snakeCtl.state === "watch" || (intensity === "apex" && yawAlign > 0.35);
        engageDur = Math.max(0, Math.min(24, engageDur + (engaged ? dtN : -dtN * 0.35)));
        arousalFloor = Math.max(0, arousalFloor - dtN / 12);
        window.PhobiaFear._duration = engageDur;
        window.PhobiaFear.setInput("duration", Math.max(engageDur / 24, arousalFloor));
        const isAway = distS > (B.inZoneDist ?? 3.2) + 1.5;
        window.PhobiaFear.bumpAvoidance(dtN, isAway && engageDur > 2);
        if (window.PhobiaNarrator) {
          window.PhobiaNarrator.tick("snakes", {
            minGap: 30,
            threat: intensity === "apex" && (snakeCtl.state === "defensive" || snakeCtl.strikePhase === "telegraph" || snakeCtl.strikePhase === "lunge"),
          });
        }
        // ---- The coach, every frame ----
        {
          snLastDist = distS;
          const dxp = -dxs, dzp = -dzs;   // snake → player is dxs/dzs; keep the dog sign convention below
          if (snPrevSX != null && dtN > 0) {
            const vx = (SP.x - snPrevSX) / dtN, vz = (SP.z - snPrevSZ) / dtN;
            const tw = (vx * dxs + vz * dzs) / (distS || 1);        // + = the snake closing on you
            snToward += ((isFinite(tw) && Math.abs(tw) < 12 ? tw : 0) - snToward) * Math.min(1, dtN * 6);
          }
          snPrevSX = SP.x; snPrevSZ = SP.z;
          if (snPrevPX != null && dtN > 0) {
            const pv = Math.hypot(CP.x - snPrevPX, CP.z - snPrevPZ) / dtN;
            snPlayerSpeed += ((isFinite(pv) && pv < 12 ? pv : 0) - snPlayerSpeed) * Math.min(1, dtN * 6);
          }
          snPrevPX = CP.x; snPrevPZ = CP.z;
          headAnchor.getWorldPosition(_snV);
          camera.updateMatrixWorld();
          _snV.project(camera);
          snOnScreen = _snV.z < 1 && Math.abs(_snV.x) < 0.92 && Math.abs(_snV.y) < 0.92;
          snHidden = TR.grass > 0.5 && distS > 2.2 && snakeCtl.speed < 0.1 && Math.abs(SP.x - pathX(SP.z)) > TR.half + 0.45 && rockLiftAt(SP.x, SP.z) < 0.05;
          const facing = (Math.sin(snakeCtl.heading) * dxs + Math.cos(snakeCtl.heading) * dzs) / (distS || 1) > 0.8;
          // (One lying hidden in the grass isn't pointed out.)
          if (controls) controls.eyesOn = snHidden ? null : SP;
          snCoach.update(dtN, {
            dist: distS, gaze: gazeAlign, dogToward: snToward,
            px: CP.x, pz: CP.z, dogX: SP.x, dogZ: SP.z,
            onScreen: snOnScreen, dogGazing: facing && snakeCtl.state === "watch", trust: null,
          });
          void dxp; void dzp;
          const inZone = snCoach.engaged;
          const st = snakeCtl.state;
          // A crossing that passes close is "it came at me" — and it went on by.
          if (snakeCtl.crossing && st === "wander" && distS < 2.2 && !snCrossNear) { snCrossNear = true; snCoach.note("run"); }
          // Readable moments that aren't state changes.
          if (st === "bask") {
            snBaskT += dtN;
            if (snBaskT > 5 && Math.random() < dtN * 0.2 && snSignal("bask")) snBaskT = 0;
            const tt = snakeCtl.ctrl ? snakeCtl.ctrl._tongueT : -1;
            if (tt != null && tt >= 0 && snTonguePrev < 0 && Math.random() < 0.3) snSignal("flick");
            snTonguePrev = tt == null ? -1 : tt;
          } else snTonguePrev = -1;
          if (st === "wander" && !snakeCtl.crossing) { snGlideT += dtN; if (snGlideT > 2.5 && Math.random() < dtN * 0.3 && snSignal("glide")) snGlideT = 0; }
          // Rung goals.
          if (snRung === 0) {
            const tt = snakeCtl.ctrl ? snakeCtl.ctrl._tongueT : -1;
            if (tt >= 0 && snFlickPrev < 0 && inZone && snOnScreen && !snHidden) snCoach.goalCount("flicks3", ++snFlicks);
            snFlickPrev = tt == null ? -1 : tt;
          }
          const holdingStill = stillHeld && !(controls && controls.moving);
          if (snRung === 1) { if (holdingStill && st === "wander" && inZone) snStillMoveT += dtN; if (snStillMoveT > 3) snCoach.goalDone("stillSlide"); }
          if (snRung === 2) { if (holdingStill && snakeCtl.crossing && st === "wander" && inZone) snCrossT += dtN; if (snCrossT > 2) snCoach.goalDone("stillCross"); }
          if (snRung === 3) {
            // It is up, and you are inside the room it wants: how near you got
            // is where the step back is measured from. Half a metre more, at a
            // walk (the button is one step), and two seconds of staying.
            const near = (B.rearDist ?? 2.6) + 0.3;
            if (st === "watch" && distS < near) { if (!(snReared > 0) || distS < snRoomFrom) { snRoomFrom = distS; snRoomT = 0; } snReared = 10; }
            else snReared = Math.max(0, snReared - dtN);
            if (snReared > 0 && inZone && distS > snRoomFrom + 0.5 && snPlayerSpeed < 1.4) snRoomT += dtN;
            if (snRoomT > 2) snCoach.goalDone("giveRoom");
          }
          if (snRung === 4) {
            // Room and no hurry is the star: in the trial, not on top of it,
            // not closing in fast (a rush stops the clock; a strike display
            // resets it).
            // A rush voids it for this approach: the strike it set off only
            // reset the clock, so standing still afterwards, right where the
            // rush ended, still earned "slowly". It counts again once you've
            // backed off (your own steps, not the snake leaving) and come in
            // slowly. A rush is the strike's own trigger: inside its range,
            // closing faster than it tolerates (also during its cooldown).
            if (snakeCtl.state === "defensive"
                || (distS < (B.strikeDist ?? 1.45) && approachSpeed > (B.strikeApproach ?? 0.9))) { snRushed = true; snBackedOff = 0; }
            else if (snRushed) { snBackedOff += Math.max(0, -approachSpeed) * dtN; if (snBackedOff > 0.8) snRushed = false; }
            if (snRushed) snSlowT = 0;
            else if (inZone && distS >= ROOM && approachSpeed < 0.3) snSlowT += dtN;
            if (snSlowT > 8) snCoach.goalDone("keepRoom");
          }
        }

        // Diegetic completion beat: once the hold is earned, the snake settles
        // for good (no more strikes) — the disconfirming evidence, staged.
        if (window.__rungHoldComplete && !completionBeatDone) {
          completionBeatDone = true;
          snakeCtl.defenseCooldown = Infinity;
          // If the hold completes mid-strike, the strike branch that clears these
          // stops running the moment we leave "defensive" — reset them here or the
          // snake settles with its mouth locked open / striking flag stuck true.
          snakeCtl.strikePhase = "none"; snakeCtl.striking = false; snakeCtl.jawTarget = 0;
          if (snakeCtl.state !== "retreat") snakeEnter(intensity === "apex" && distS < 3 ? "retreat" : "bask", controls);
        }
        if (snCoach.dareOpen) {
          const standing = !(controls && controls.moving);
          if (snDareFrom == null) snDareFrom = distS;
          if (snDare.id === "oneStep") { snDareT = standing && distS >= ROOM && distS <= Math.max(ROOM + 0.5, snDareFrom - 0.6) ? snDareT + dtN : 0; if (snDareT > 5) snCoach.dareDone(); }
          // It goes when you're this still; cornered, it settles where it is.
          if (snDare.id === "letLeave") { snDareT = stillHeld && standing ? snDareT + dtN : 0; if ((snDareT > 0.8 && snakeCtl.state === "retreat") || snDareT > 8) snCoach.dareDone(); }
          if (snDare.id === "eyesOn") { snDareT = snOnScreen && gazeAlign > 0.6 && distS >= ROOM && distS < 5.5 ? snDareT + dtN : Math.max(0, snDareT - dtN); if (snDareT > 10) snCoach.dareDone(); }
        }
      }
      // ---- Fear grades the daylight (subtly) ----
      {
        const fear01 = (window.PhobiaFear && window.PhobiaFear.get) ? clamp01(window.PhobiaFear.get() / 100) : 0;
        const target = fear01 * (window.__rungHoldComplete ? 0.35 : 1);
        _fearGrade += (target - _fearGrade) * Math.min(1, dtN * 2.5);
        const g = _fearGrade;
        trail.setFear(g);
      }
      // The leaf lands: something new to taste (the bask state also turns the
      // whole body toward it, lazily).
      if (leaf && updateLeaf(dtN, camera)) {
        const leafD = Math.hypot(leaf.position.x - snake.position.x, leaf.position.z - snake.position.z);
        const goes = window.__rungHoldComplete && leafD < 4.5 && leafD > 0.5
          && Math.hypot(leaf.position.x - controls.position.x, leaf.position.z - controls.position.z) > 0.9
          && (snakeCtl.state === "bask" || snakeCtl.state === "wander" || snakeCtl.state === "watch");
        if (snakeCtl.ctrl && leafD < 3) {
          snakeCtl.ctrl.requestTongueFlick(true);
          // ...and the tasting is a moment to read: the leaf is a way to
          // ask the snake a question, not just to watch it.
          sceneTimers.push(setTimeout(() => { try { snakeCtl.ctrl.requestTongueFlick(true); snSignal("flick"); } catch {} }, 900));
        }
        // After the hold, a leaf near it is something to go and taste: it
        // slides over at its own pace (never at you — it stops at the leaf),
        // and you get to watch a snake be curious.
        if (goes) {
          const ux = snake.position.x - leaf.position.x, uz = snake.position.z - leaf.position.z, ul = Math.hypot(ux, uz) || 1;
          snakeCtl._leafGo = snakeClampToBounds({ x: leaf.position.x + ux / ul * 0.32, z: leaf.position.z + uz / ul * 0.32 });
          snakeCtl._leafErrand = true;
          snakeEnter("wander", controls);
        }
      }
      // Stillness mechanic: when user holds "still" + isn't moving, the snake
      // gradually slithers AWAY (it's more afraid of you when you're calm).
      // Only a snake at rest reads it: one sliding past is busy going
      // somewhere, so holding still while it passes (a skill star) doesn't
      // also send it off the moment it stops.
      const moving = controls && controls.moving;
      if (stillHeld && !moving && snakeCtl.state !== "wander") {
        stillness = Math.min(1, stillness + dtN * 0.4);
      } else {
        stillness = Math.max(0, stillness - dtN * 0.5);
      }

      // Drive the locomotion controller — behaviour states, root motion,
      // clip-rate sync, head tracking, slither rustle. The stillness retreat
      // lives inside it.
      snakeUpdate(t, dtN, controls);
      // The grass bends round the snake, round you, and along whatever else is
      // moving in it; and the breeze seems to drop while the snake looks at you.
      const spn = snakeCtl.ctrl && snakeCtl.ctrl._spine;
      trail.update(t, dtN, controls && controls.position, (i) => {
        if (!spn || !spn.ok || !spn._B) return null;
        const k = Math.round([0.05, 0.24, 0.46, 0.68, 0.90][i] * spn.N), q = _push[i]; q.x = spn.px[k]; q.z = spn.pz[k]; q.r = 0.13 + spn.R * 1.6; q.k = Math.exp(-spn.py[k] / 0.2); return q;
      }, snakeCtl.state === "watch" || snakeCtl.state === "defensive" ? 0.25 : 1);
      // Something else goes through the grass: later rungs, more often. Never
      // while the snake has your attention, and it always runs AWAY from you.
      if (rung > 1 && controls && !REDUCED && !DAY) {
        const quiet = snakeCtl.state !== "watch" && snakeCtl.state !== "defensive" && !window.__rungHoldComplete;
        if (quiet) runNext -= dtN;
        if (runNext <= 0) { runNext = _rand(...RUN_GAP); trail.startRunner(controls.position.x, controls.position.z); }
        const R = trail.runner;
        if (R.on && !runSound && window.PhobiaAudio && window.PhobiaAudio.startSnakeSlither) { runSound = window.PhobiaAudio.startSnakeSlither(); liveAudio.push(runSound); }
        if (runSound) runSound.set({ x: R.x, y: -0.9, z: R.z }, R.on ? R.amp * 0.8 : 0);
      }
    },
    dispose() {
      try { sceneTimers.forEach(id => { clearTimeout(id); clearInterval(id); }); } catch {}
      try { if (moodChipOff) moodChipOff(); } catch {}
      try { liveAudio.forEach(h => h && h.stop && h.stop()); } catch {}
      try { window.__holdCelebrationGate = null; window.__rungHoldComplete = false; } catch {}
      try { if (window.PhobiaThreat === _snakeThreatPos) window.PhobiaThreat = null; } catch {}
      try { const bar = document.querySelector('.scene-cmd-bar[data-scene="snakes"]'); if (bar) bar.dataset.wired = ""; } catch {}
      try { snake.userData.disposed = true; if (snake.userData.parts && snake.userData.parts.mixer) snake.userData.parts.mixer.stopAllAction(); } catch {}
      try { if (snHudEl) { snHudEl.remove(); snHudEl = null; } } catch {}
      try { window.__lastTrialEvidence = Object.assign(snCoach.evidence(), { phobia: "snakes", level: levelIdx, ts: Date.now() }); } catch {}
      try { snCoach.dispose(); } catch {}
      try { if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(null); } catch {}
      try { if (window.__holdPolicy === snCoach.holdPolicy) window.__holdPolicy = null; } catch {}
      try { if (window.__coach === snCoach) window.__coach = null; } catch {}
      // Stop the moving slither rustle (it's a looping source, not a one-shot).
      try { if (slitherSound) { slitherSound.stop(); slitherSound = null; } } catch {}
      try { leaves.forEach((l) => scene.remove(l)); if (leafGeo) { leafGeo.dispose(); leafMat.map.dispose(); leafMat.dispose(); } } catch {}
      try { trail.dispose(); } catch {}
      try { if (active && active.hands && active.hands.clearReachTarget) active.hands.clearReachTarget(); } catch {}
    },
  };
}

// The one-time work of a first visit, in pieces (main.js does it ahead).
setupSnakes.warm = (rung, room, me, place) => [
  () => noiseField(sceneQuality() === "low" ? 512 : 1024), cloudTexture, stoneMaps, barkMaps,
  ...(place === "reserve" ? [pathMaps, leafyTreeTexture, meadowTexture, turfTexture, leafySprigTexture, boardTexture] : [earthMaps, treeTexture, plantTexture, thatchTexture, sprigTexture]),
  () => snakeSkinTexture(["grass", "grass", "dice", "bull", "bull"][rung], coatFor("snake", SNAKE_COATS)),   // (as LOOK has it)
];

export { setupSnakes };
