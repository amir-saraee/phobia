// The Sunlit Clearing — snakes (ophidiophobia): SnakeController and the scene.

import * as THREE from "three";
import { CREATURE_MODELS, buildCreature } from "../assets.js";
import { IS_COARSE_POINTER, IS_LOW_POWER, sceneQuality, texAniso, loadMeadowHDR } from "../renderer.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { angleGap } from "../human-rig.js";
import { sceneContext } from "../scene-context.js";
import { makeEarthMaps, makeGrassMaps, heightCanvasToNormal } from "../textures.js";
import { makeScaleNormal, coatFor, SNAKE_COATS } from "../creature-kit.js";
import { _coachSize } from "../dog-controller.js";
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
//   - at rest it eases into a loose S-coil (per-visit handedness and wind);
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
  constructor(snake, model) {
    this.snake = snake; this.model = model; this.ok = false;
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
        st, sx, depth: _skDown((sJ[a] + sJ[b]) / 2 / acc) * acc, par: _spPar[n] || null, bone: by[n], W: new THREE.Matrix4() };
    });
    this.faceDepth = _skDown(0.04) * acc;
    // The belly line: how far below the curve the drawn skin reaches, per sample.
    this.depthC = new Float32Array(SNAKE_SPINE_N + 1);
    for (let k = 0; k <= SNAKE_SPINE_N; k++) this.depthC[k] = _skDown(k / SNAKE_SPINE_N) * acc;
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
    const rest = -this.hand * this.coilTurn * (0.6 * g + 0.4 * g * g);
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
    const carry = this._lift(s, sF + 0.11 * L, this.carry, 0);
    const r = this.rear;
    const rearP = this._lift(s, sF + (sB - sF) * (0.5 + 0.5 * r), 1.28 * r, 0);
    const coilP = this._lift(s, sB, 1.7, -0.15);
    const g = (sB - s) / (sB - sF);
    const extP = 0.42 * (1 - g) - 0.32 * g;
    let p = Math.max(carry, rearP + (coilP - rearP) * this.coil);
    p += (extP - p) * this.ext;
    p += this.headPitch * _spSS(sF + 0.12 * L, sF, s) + this.breath * 0.012;
    return p;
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
    // ---- The centreline (world XZ, plus height above its lying line) ----
    const turn = Math.max(-LIM, Math.min(LIM, _spWrap(h - angU)));
    const px = this.px, py = this.py, pz = this.pz, phi = this.phi;
    const off = this.amp * (this.thA / this.kw) * Math.sin(this.kw * this.d + this.wph);
    const pB = angU + this._relTail(sB);
    px[iB] = B.x + Math.cos(pB) * off; pz[iB] = B.z - Math.sin(pB) * off; py[iB] = 0; phi[iB] = pB;
    for (let i = iB - 1; i >= 0; i--) {
      const sm = (i + 0.5) * ds, a = angU + this._relFront(sm, turn), p = this._psi(sm), c = Math.cos(p);
      px[i] = px[i + 1] + Math.sin(a) * c * ds; pz[i] = pz[i + 1] + Math.cos(a) * c * ds; py[i] = py[i + 1] + Math.sin(p) * ds;
      phi[i] = angU + this._relFront(i * ds, turn);
    }
    for (let i = iB + 1; i <= N; i++) {
      const sm = (i - 0.5) * ds, a = angU + this._relTail(sm);
      px[i] = px[i - 1] - Math.sin(a) * ds; pz[i] = pz[i - 1] - Math.cos(a) * ds; py[i] = 0;
      phi[i] = angU + this._relTail(i * ds);
    }
    for (let i = 0; i <= N; i++) {
      if (py[i] < 0) py[i] = 0;
      this.lift[i] = this.groundLift ? this.groundLift(px[i], pz[i]) : 0;
    }
    // ---- Pose the bones: each bind stretch moved rigidly onto the curve ----
    sn.updateMatrixWorld(true);
    const gInv = _spM3.copy(sn.matrixWorld).invert();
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
// A grass snake lofted along the spine: rings from snout to tail tip with a
// real head (flat, a jaw that opens, round gold-ringed eyes, a forked tongue),
// one painted skin. The skin's u is the angle from the back round to the
// belly, the same on both sides, so there is no seam and the scales, bars and
// yellow collar mip away with distance instead of flickering.
const _skKeys = [0, 0.003, 0.010, 0.024, 0.044, 0.057, 0.074, 0.10, 0.20, 0.36, 0.58, 0.77, 0.90, 1];
const _skProf = (vals) => {
  const it = new THREE.CubicInterpolant(new Float32Array(_skKeys), new Float32Array(vals), 1, new Float32Array(1));
  return (f) => it.evaluate(Math.max(0, Math.min(1, f)))[0];
};
// Half-width, height above and depth below the centreline, as fractions of length.
const _skWide = _skProf([0.0004, 0.0052, 0.0088, 0.0118, 0.0162, 0.0164, 0.0124, 0.0118, 0.0148, 0.0186, 0.0180, 0.0122, 0.0070, 0.0006]);
const _skUp   = _skProf([0.0004, 0.0036, 0.0062, 0.0086, 0.0100, 0.0104, 0.0102, 0.0106, 0.0136, 0.0170, 0.0164, 0.0112, 0.0064, 0.0005]);
const _skDown = _skProf([0.0004, 0.0032, 0.0052, 0.0066, 0.0078, 0.0082, 0.0084, 0.0090, 0.0112, 0.0138, 0.0134, 0.0094, 0.0055, 0.0005]);
const SK_JAW = 0.049, SK_LIP = 0.0014;    // the jaw's hinge, and the lip line below the centreline
const SK_HEADV = 0.32;                    // share of the painted skin's length given to the first tenth of the snake
const _skV = (f) => 1 - (f < 0.1 ? f / 0.1 * SK_HEADV : SK_HEADV + (f - 0.1) / 0.9 * (1 - SK_HEADV));
const SK_U = 0.9;                         // u beyond this is the pink of the mouth
const _skinTex = new Map();
function snakeSkinTexture(coat) {
  const low = sceneQuality() === "low", key = (coat ? coat.id : "") + low;
  if (_skinTex.has(key)) return _skinTex.get(key).clone();
  const W = low ? 128 : 256, H = low ? 512 : 1024;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), img = g.createImageData(W, H), D = img.data;
  const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const [back, flank] = ({
    olive: [0x7f8854, 0xa3a873], bronze: [0x94784a, 0xb59a68], slate: [0x7c867f, 0xa0a89d], sand: [0xa89666, 0xc6b687],
  }[coat && coat.id] || [0x7f8854, 0xa3a873]).map(rgb);
  const belly = rgb(0xd9d2b4), black = rgb(0x17160f), yellow = rgb(0xe3c253), pink = rgb(0xc98a84);
  const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const mix = (o, b, k) => { o[0] += (b[0] - o[0]) * k; o[1] += (b[1] - o[1]) * k; o[2] += (b[2] - o[2]) * k; };
  const o = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    const v = y / H, f = v < SK_HEADV ? v / SK_HEADV * 0.1 : 0.1 + (v - SK_HEADV) / (1 - SK_HEADV) * 0.9;
    for (let x = 0; x < W; x++) {
      const u = x / W / SK_U, i = (y * W + x) * 4;
      if (u > 1.01) { D[i] = pink[0]; D[i + 1] = pink[1]; D[i + 2] = pink[2]; D[i + 3] = 255; continue; }
      o[0] = back[0]; o[1] = back[1]; o[2] = back[2];
      mix(o, flank, ss(0.15, 0.6, u));
      // Bars down the flanks and two rows of small spots along the back.
      const bar = f / 0.027, bi = Math.floor(bar), bf = bar - bi;
      if (f > 0.11) {
        const fade = 1 - 0.5 * ss(0.7, 1, f);
        const half = 0.07 + 0.06 * hash(bi);
        mix(o, black, 0.88 * fade * (1 - ss(half, half + 0.10, Math.abs(bf - 0.5))) * ss(0.36 + 0.08 * hash(bi + 9), 0.46, u) * (1 - ss(0.70, 0.76, u)));
        const sf = f / 0.0135, si = Math.floor(sf), d = Math.hypot((sf - si - 0.5) * 1.1, (u - (si % 2 ? 0.13 : 0.24)) * 11);
        mix(o, black, 0.72 * fade * (1 - ss(0.22, 0.42, d)));
      }
      // Scales: rows along the body, staggered, darker where they overlap.
      const a = u * 11, ai = Math.floor(a), l = f * 150 + (ai % 2) * 0.5, li = Math.floor(l);
      const dx = Math.abs(a - ai - 0.5), dy = Math.abs(l - li - 0.5);
      if (u < 0.74) { const k = 1 - 0.26 * ss(0.34, 0.52, dx * 0.62 + dy * 0.62) + 0.10 * (1 - ss(0.0, 0.14, dx)); o[0] *= k; o[1] *= k; o[2] *= k; }
      // The belly: cream shields, checkered black.
      const bk = ss(0.72, 0.77, u);
      if (bk > 0) {
        const vi = Math.floor(f * 105), vf = f * 105 - vi;
        const q = [belly[0], belly[1], belly[2]];
        if (f > 0.12 && hash(vi * 1.7 + Math.floor(u * 9) * 3.1) < 0.45) mix(q, black, 0.7);
        const e = 1 - 0.22 * ss(0.38, 0.5, Math.abs(vf - 0.5)); q[0] *= e; q[1] *= e; q[2] *= e;
        mix(o, q, bk);
      }
      // The collar that names it: yellow crescents, then black ones.
      const cen = 0.071 + 0.004 * Math.cos(u * 5);
      mix(o, yellow, 0.95 * (1 - ss(0.0075, 0.0095, Math.abs(f - cen))) * ss(0.10, 0.2, u) * (1 - ss(0.80, 0.9, u)));
      mix(o, black, 0.94 * (1 - ss(0.0085, 0.012, Math.abs(f - cen - 0.018))) * ss(0.03, 0.10, u) * (1 - ss(0.64, 0.74, u)));
      if (f < 0.062) {
        // Head: plain plates above, pale lip scales with dark sutures below.
        const top = 1 - ss(0.44, 0.5, u);
        const e = 0.86 - 0.10 * (1 - ss(0.0, 0.05, Math.abs(u - 0.2))) * top; o[0] *= e; o[1] *= e; o[2] *= e;
        const lip = ss(0.47, 0.52, u) * (1 - ss(0.062, 0.066, f));
        const q = [belly[0], belly[1], belly[2]];
        mix(q, black, 0.8 * (1 - ss(0.0006, 0.0014, Math.abs(((f + 0.002) % 0.0088) - 0.0044))) * (1 - ss(0.62, 0.7, u)));
        mix(o, q, lip);
      }
      D[i] = o[0]; D[i + 1] = o[1]; D[i + 2] = o[2]; D[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = texAniso() * 2;
  _skinTex.set(key, tx);
  return tx.clone();
}
function snakeEyeTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d");
  for (const [r, col] of [[46, "#0c0a07"], [27, "#b98a2c"], [24, "#e0b545"], [16.5, "#090806"]]) { g.fillStyle = col; g.beginPath(); g.arc(32, 32, r, 0, 6.29); g.fill(); }
  g.fillStyle = "rgba(255,255,250,.92)"; g.beginPath(); g.ellipse(25, 20, 4.4, 3.2, -0.5, 0, 6.29); g.fill();
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
}

class SnakeSkin {
  constructor(spine) {
    this.sp = spine;
    const L = spine.L, SIDES = sceneQuality() === "low" ? 12 : 16;
    // Rings: close together over the head, then evenly down the body.
    const at = [];
    for (let k = 0; k < 17; k++) at.push(0.08 * Math.pow(k / 16, 1.6));
    const NB = sceneQuality() === "low" ? 52 : 72;
    for (let k = 1; k <= NB; k++) at.push(0.08 + 0.92 * k / NB);
    const ringAt = (f, th, jaw) => {      // offset across the body and its normal, at angle th from the back
      const w = _skWide(f) * L * (jaw ? 0.96 : 1), up = _skUp(f) * L, dn = _skDown(f) * L;
      const s = Math.sin(th), c = Math.cos(th);
      let y = c >= 0 ? up * c : -dn * Math.pow(-c, 0.72);
      const h = 0.004, sl = ((_skWide(f + h) - _skWide(f - h)) * s * s + (_skUp(f + h) - _skUp(f - h)) * c * c) / (Math.min(1, f + h) - Math.max(0, f - h));
      let nl = s / w, nu = c / (c >= 0 ? up : dn); const n = Math.hypot(nl, nu) || 1; nl /= n; nu /= n;
      // The mouth: above it the head is cut flat at the lip, below it the jaw is.
      const lip = -SK_LIP * L * Math.min(1, f / 0.006);
      if (jaw) { if (y > lip - 0.0004 * L) { y = lip - 0.0004 * L; nl *= 0.3; nu = 1; } }
      else if (f < SK_JAW + 0.012) {
        const k = _spSS(SK_JAW - 0.004, SK_JAW + 0.012, f), y2 = Math.max(y, lip);
        if (y2 > y) { nu = nu * k - (1 - k); nl *= 0.4 + 0.6 * k; }
        y = y2 + (y - y2) * k;
      }
      const m = Math.hypot(nl, nu, sl) || 1;
      return [w * s, y, nl / m, nu / m, sl / m];
    };
    const mk = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g; };
    const skinIndex = (rings) => { const I = []; for (let k = 0; k < rings - 1; k++) for (let j = 0; j < SIDES; j++) { const a = k * SIDES + j, b = k * SIDES + (j + 1) % SIDES, c = a + SIDES, d = b + SIDES; I.push(a, c, b, b, c, d); } return I; };
    // ---- body and upper head: offsets now, placed along the curve every frame ----
    const nV = at.length * SIDES;
    this.n = nV; this.arc = new Float32Array(nV); this.off = new Float32Array(nV * 5); this.swell = new Float32Array(nV);
    const geo = mk(nV), uv = geo.attributes.uv;
    at.forEach((f, k) => { for (let j = 0; j < SIDES; j++) {
      const i = k * SIDES + j, th = j / SIDES * Math.PI * 2;
      this.arc[i] = f * L; this.off.set(ringAt(f, th, false), i * 5);
      this.swell[i] = 0.035 * _spSS(0.12, 0.25, f) * (1 - _spSS(0.45, 0.6, f));
      uv.setXY(i, (th <= Math.PI ? th : 2 * Math.PI - th) / Math.PI * SK_U, _skV(f));
    } });
    geo.setIndex(skinIndex(at.length));
    for (const k of ["position", "normal"]) geo.attributes[k].setUsage(THREE.DynamicDrawUsage);
    geo.boundingBox = new THREE.Box3(); geo.boundingSphere = new THREE.Sphere();
    const low = sceneQuality() === "low";
    const mat = new THREE.MeshStandardMaterial({ map: snakeSkinTexture(coatFor("snake", SNAKE_COATS)), roughness: 0.52, metalness: 0, envMapIntensity: 0.45 });
    if (!low) { mat.normalMap = makeScaleNormal().clone(); mat.normalMap.repeat.set(0.7, 9); mat.normalScale.set(0.4, 0.4); }
    const add = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; spine.snake.add(o); return o; };
    this.body = add(geo, mat); this.body.name = "snakeBody";
    // ---- rigid head parts, in the face's frame: x left, y up, z forward, origin at the jaw's hinge ----
    const zAt = (f) => (SK_JAW - f) * L;
    const lipY = -SK_LIP * L;
    const jr = [0.002, 0.005, 0.010, 0.018, 0.028, 0.038, 0.048, 0.056];
    const floor = (y, up, s) => {        // the pink inside of the mouth, above or below the gap
      const g = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2 * up); g.scale(_skWide(0.030) * L * 0.62 * s, 1, SK_JAW * L * 0.38); g.translate(0, y, SK_JAW * L * 0.44);
      const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.965, 0.5); return g;
    };
    const jg = mk(jr.length * SIDES);
    jr.forEach((f, k) => { for (let j = 0; j < SIDES; j++) {
      const i = k * SIDES + j, th = j / SIDES * Math.PI * 2, q = ringAt(f, th, true);
      jg.attributes.position.setXYZ(i, q[0], q[1], zAt(f)); jg.attributes.normal.setXYZ(i, q[2], q[3], q[4]);
      jg.attributes.uv.setXY(i, Math.max(0.56, (th <= Math.PI ? th : 2 * Math.PI - th) / Math.PI) * SK_U, _skV(f));
    } });
    jg.setIndex(skinIndex(jr.length));
    this.jaw = add(mergeGeometries([jg, floor(lipY - 0.0008 * L, 1, 0.94)]), mat);
    this.palate = add(floor(lipY + 0.0006 * L, -1, 1), mat); this.palate.visible = false;
    const eyes = [-1, 1].map((sd) => {
      const r = 0.0044 * L, g = new THREE.SphereGeometry(r, 16, 12), p = g.attributes.position, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 - sd * p.getZ(i) / r * 0.5, 0.5 + p.getY(i) / r * 0.5);
      return g.translate(sd * _skWide(0.0225) * L * 0.74, _skUp(0.0225) * L * 0.40, zAt(0.0225));
    });
    this.eyes = add(mergeGeometries(eyes), new THREE.MeshStandardMaterial({ map: snakeEyeTexture(), roughness: 0.12, envMapIntensity: 0.7 }));
    // The tongue: a flat ribbon that splits, sliding out through the lip notch.
    const T = this.tongueLen = 0.046 * L, tw = 0.0011 * L, P = [], I = [];
    const strip = (pts) => pts.forEach(([x, z, w], k) => { P.push(x - w, 0, z, x + w, 0, z); if (k) { const b = P.length / 3; I.push(b - 4, b - 3, b - 2, b - 3, b - 1, b - 2); } });
    strip([[0, 0, tw * 1.2], [0, T * 0.62, tw]]);
    for (const sd of [-1, 1]) strip([[sd * tw * 0.4, T * 0.60, tw * 0.6], [sd * tw * 2.0, T * 0.82, tw * 0.45], [sd * tw * 3.8, T, tw * 0.12]]);
    const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); tg.setIndex(I); tg.computeVertexNormals();
    this.tongue = add(tg, new THREE.MeshStandardMaterial({ color: 0x3a1216, roughness: 0.4, side: THREE.DoubleSide }));
    this.rigid = [this.jaw, this.palate, this.eyes, this.tongue];
    this.rigid.forEach((o) => { o.matrixAutoUpdate = false; });
    this.lipY = lipY; this.zSnout = zAt(0);
    this._H = new THREE.Matrix4(); this._R = new THREE.Matrix4();
  }
  // breath −1…1 · jaw 0 shut…1 gaping · tongue 0 in…1 out · wave: the fork's flutter
  update(breath, jaw, tongue, wave) {
    const sp = this.sp, cx = sp._cx, fT = sp._fT, fL = sp._fL, fU = sp._fU, N = sp.N, ds = sp.ds;
    if (!cx) return;
    const pa = this.body.geometry.attributes.position, na = this.body.geometry.attributes.normal, P = pa.array, NR = na.array, O = this.off;
    const lerp = (A, a, f) => A[a] + (A[a + 3] - A[a]) * f;
    for (let i = 0; i < this.n; i++) {
      const kk = Math.min(N - 1e-4, this.arc[i] / ds), i0 = Math.floor(kk), f = kk - i0, q = i * 5, sw = 1 + this.swell[i] * breath;
      for (let e = 0; e < 3; e++) {
        const a = i0 * 3 + e, l = lerp(fL, a, f), u = lerp(fU, a, f);
        P[i * 3 + e] = lerp(cx, a, f) + l * O[q] * sw + u * O[q + 1];
        NR[i * 3 + e] = l * O[q + 2] + u * O[q + 3] + lerp(fT, a, f) * O[q + 4];
      }
    }
    pa.needsUpdate = na.needsUpdate = true;
    const g = this.body.geometry; g.boundingBox.setFromBufferAttribute(pa); g.boundingBox.getBoundingSphere(g.boundingSphere);
    // The face is one straight stretch of the curve: its frame at the hinge.
    const kk = SK_JAW * N, i0 = Math.floor(kk), a = i0 * 3, b = 3;
    _spV1.set(fL[b], fL[b + 1], fL[b + 2]); _spV2.set(fU[b], fU[b + 1], fU[b + 2]); _spV3.set(fT[b], fT[b + 1], fT[b + 2]);
    this._H.makeBasis(_spV1, _spV2, _spV3).setPosition(lerp(cx, a, kk - i0), lerp(cx, a + 1, kk - i0), lerp(cx, a + 2, kk - i0));
    this.eyes.matrix.copy(this._H); this.palate.matrix.copy(this._H);
    this.palate.visible = jaw > 0.03;
    this.jaw.matrix.copy(this._H).multiply(this._R.makeRotationX(jaw * 0.62));
    this.tongue.visible = tongue > 0.02;
    if (this.tongue.visible) this.tongue.matrix.copy(this._H).multiply(this._R.makeRotationX(0.16 - wave * 0.34).setPosition(0, this.lipY * 0.9, this.zSnout - this.tongueLen * (1 - tongue)));
    for (const o of this.rigid) o.matrixWorldNeedsUpdate = true;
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
  initSpine(len) {
    try {
      const sp = new SnakeSpine(this.snake, this.parts.model);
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
    if (spine) spine.drawn.update(br, this._jaw, ext, fork > 0 ? Math.sin(u * 44) * fork : 0);

    // ---- Additive-layer safety net (bookend) ----
    for (const r of this._lifeBones) {
      r.fin.x = r.b.rotation.x; r.fin.y = r.b.rotation.y; r.fin.z = r.b.rotation.z;
    }
    for (const r of this._posNets) r.fin.copy(r.b.position);
  }
}

// ---------- The meadow's kit ----------
// Everything the clearing is dressed with is painted once per tier and shared
// by every visit (same contract as bakedOnce in textures.js: callers get
// clones, so a mount disposing its textures never touches the cached ones).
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
// Cut-out foliage sits on a faint wash of its own green: mip levels average
// the empty texels in, and over plain black every distant leaf went dark.
const _wash = (g, w, h, col) => { g.fillStyle = col; g.fillRect(0, 0, w, h); };
function leafShape(g, x, y, len, wid, rot, col, rib) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = col; g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(wid, -len * 0.25, wid * 0.8, -len * 0.75, 0, -len);
  g.bezierCurveTo(-wid * 0.8, -len * 0.75, -wid, -len * 0.25, 0, 0); g.fill();
  if (rib) { g.strokeStyle = rib; g.lineWidth = Math.max(0.6, wid * 0.14); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.9); g.stroke(); }
  g.restore();
}
// Leafy sprigs, two side by side: plain, and in white blossom.
const sprigTexture = () => baked("sprig", () => {
  const S = sceneQuality() === "low" ? 128 : 256;
  return new THREE.CanvasTexture(_canvas(S * 2, S, (g) => {
    _wash(g, S * 2, S, "rgba(62,84,38,0.08)");
    for (let c = 0; c < 2; c++) {
      g.save(); g.beginPath(); g.rect(c * S, 0, S, S); g.clip();
      const twig = (x, y, a, n, len) => {
        g.strokeStyle = "#4a3c26"; g.lineWidth = S * 0.012; g.beginPath(); g.moveTo(x, y);
        const pts = [];
        for (let k = 0; k < n; k++) { a += _rand(-0.22, 0.22); x += Math.cos(a) * len; y += Math.sin(a) * len; g.lineTo(x, y); pts.push([x, y, a]); }
        g.stroke();
        pts.forEach(([px, py, pa], k) => { for (const sd of [-1, 1]) {
          const lit = 24 + 20 * (1 - py / S) + _rand(-5, 6);
          leafShape(g, px, py, S * _rand(0.105, 0.15), S * _rand(0.036, 0.05), pa + Math.PI / 2 + sd * _rand(0.6, 1.25), _hsl(_rand(80, 104), _rand(32, 46), lit), _hsl(84, 34, lit + 12, 0.7));
        } if (k === n - 1) leafShape(g, px, py, S * 0.13, S * 0.045, pa + Math.PI / 2, _hsl(88, 42, 44), "rgba(190,205,130,.6)"); });
        return pts;
      };
      const cx = c * S + S / 2, tips = [];
      for (const a of [-1.57, -2.2, -0.95, -2.75, -0.4]) tips.push(...twig(cx, S * 0.97, a, 6, S * 0.125));
      for (const a of [-1.9, -1.25]) tips.push(...twig(cx, S * 0.6, a, 4, S * 0.105));
      if (c) for (const [x, y] of tips) { if (Math.random() > 0.42) continue;
        for (let k = 0; k < 5; k++) { const a = k * 1.2566 + x; g.fillStyle = k % 2 ? "#f7f1ea" : "#ece2dc"; g.beginPath(); g.arc(x + Math.cos(a) * S * 0.019, y + Math.sin(a) * S * 0.019, S * 0.017, 0, 6.29); g.fill(); }
        g.fillStyle = "#d7b84e"; g.beginPath(); g.arc(x, y, S * 0.010, 0, 6.29); g.fill(); }
      g.restore();
    }
  }));
});
// Meadow plants, four side by side: seeding grass, daisies, buttercups, poppies.
const PLANTS = 4;
const plantTexture = () => baked("plants", () => {
  const S = sceneQuality() === "low" ? 128 : 256;
  return new THREE.CanvasTexture(_canvas(S * PLANTS, S, (g) => {
    _wash(g, S * PLANTS, S, "rgba(96,108,52,0.08)");
    for (let c = 0; c < PLANTS; c++) {
      g.save(); g.beginPath(); g.rect(c * S, 0, S, S); g.clip();
      const blades = c ? 20 : 30;
      for (let i = 0; i < blades; i++) {
        const x0 = c * S + _rand(0.2, 0.8) * S, tip = S * (c ? _rand(0.45, 0.8) : _rand(0.12, 0.6)), lean = _rand(-0.2, 0.2) * S, w = S * _rand(0.012, 0.024), dry = Math.random() < (c ? 0.15 : 0.4);
        const gr = g.createLinearGradient(0, S, 0, tip);
        gr.addColorStop(0, dry ? "#5e5630" : "#3b4a20"); gr.addColorStop(0.6, dry ? "#9a8b50" : "#6b8036"); gr.addColorStop(1, dry ? "#cdbd85" : "#a3b264");
        g.fillStyle = gr; g.beginPath(); g.moveTo(x0 - w, S); g.quadraticCurveTo(x0 + lean * 0.3 - w, (S + tip) / 2, x0 + lean, tip); g.quadraticCurveTo(x0 + lean * 0.3 + w, (S + tip) / 2, x0 + w, S); g.fill();
        if (!c && dry) for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? "#d8c892" : "#b9a468"; g.beginPath(); g.ellipse(x0 + lean * (1 - k * 0.03) + (k % 2 ? 1 : -1) * S * 0.011, tip + k * S * 0.021, S * 0.009, S * 0.019, k % 2 ? 0.5 : -0.5, 0, 6.29); g.fill(); }
      }
      if (c) for (let i = 0; i < 6; i++) {
        const x = c * S + S * (0.17 + 0.132 * i + _rand(-0.03, 0.03)), y = S * _rand(0.10, 0.46), r = S * [0, 0.050, 0.040, 0.062][c];
        g.strokeStyle = "#5d7233"; g.lineWidth = S * 0.011; g.beginPath(); g.moveTo(c * S + S * 0.5 + (x - c * S - S * 0.5) * 0.5, S); g.quadraticCurveTo(x, (S + y) / 2, x, y); g.stroke();
        if (c === 1) { for (let k = 0; k < 11; k++) { g.save(); g.translate(x, y); g.scale(1, 0.72); g.rotate(k * 0.571); g.fillStyle = k % 2 ? "#fbf9f2" : "#e8e6de"; g.beginPath(); g.ellipse(0, -r * 0.66, r * 0.17, r * 0.42, 0, 0, 6.29); g.fill(); g.restore(); } g.fillStyle = "#e9b52c"; g.beginPath(); g.ellipse(x, y, r * 0.32, r * 0.24, 0, 0, 6.29); g.fill(); }
        else { const [a, b, m] = c === 2 ? ["#f3cf34", "#dcaa1c", "#b98a16"] : ["#d5412c", "#b32c20", "#2a1512"];
          for (let k = 0; k < 5; k++) { const t = k * 1.2566 + i; g.fillStyle = k % 2 ? a : b; g.beginPath(); g.ellipse(x + Math.cos(t) * r * 0.45, y + Math.sin(t) * r * 0.32, r * 0.52, r * 0.42, t, 0, 6.29); g.fill(); }
          g.fillStyle = m; g.beginPath(); g.ellipse(x, y, r * 0.22, r * 0.17, 0, 0, 6.29); g.fill(); }
      }
      g.restore();
    }
  }));
});
// Trees for the middle distance and the horizon, three side by side, lit from
// the upper right like everything else here.
const treeTexture = () => baked("trees", () => {
  const S = sceneQuality() === "low" ? 256 : 512;
  return new THREE.CanvasTexture(_canvas(S * 3, S, (g) => {
    _wash(g, S * 3, S, "rgba(58,74,42,0.06)");
    const crowns = [   // x, y, r in cell units, bottom first
      [[0.30, 0.55, 0.17], [0.70, 0.55, 0.17], [0.50, 0.52, 0.22], [0.24, 0.40, 0.16], [0.77, 0.40, 0.15], [0.42, 0.32, 0.19], [0.62, 0.30, 0.18], [0.51, 0.18, 0.15]],
      [[0.50, 0.70, 0.12], [0.44, 0.57, 0.13], [0.57, 0.52, 0.13], [0.48, 0.40, 0.13], [0.54, 0.28, 0.11], [0.50, 0.16, 0.09]],
      [[0.22, 0.62, 0.15], [0.80, 0.62, 0.14], [0.50, 0.60, 0.20], [0.35, 0.49, 0.17], [0.66, 0.48, 0.17], [0.50, 0.40, 0.15]],
    ];
    crowns.forEach((blobs, c) => {
      g.save(); g.beginPath(); g.rect(c * S, 0, S, S); g.clip();
      const X = (x) => (c + x) * S, hue = [88, 78, 96][c];
      g.strokeStyle = "#4b3d2b"; g.lineCap = "round";
      const limb = (x0, y0, x1, y1, w) => { g.lineWidth = w * S; g.beginPath(); g.moveTo(X(x0), y0 * S); g.quadraticCurveTo(X((x0 + x1) / 2), (y0 * 0.4 + y1 * 0.6) * S, X(x1), y1 * S); g.stroke(); };
      limb(0.5, 1.02, 0.5, 0.45, c === 1 ? 0.026 : 0.046);
      if (c !== 1) { limb(0.5, 0.80, 0.30, 0.52, 0.022); limb(0.5, 0.78, 0.72, 0.52, 0.022); }
      for (const [bx, by, br] of blobs) for (let k = 0; k < 210; k++) {
        const u = k / 210, a = _rand(0, 6.283), rr = br * Math.sqrt(Math.random()) * 1.04;
        const dx = Math.cos(a) * rr, dy = Math.sin(a) * rr * 0.86;
        const lit = 0.5 + (dx * 0.55 - dy) / br * 0.42 + (0.55 - by) * 0.18;        // sunlit top right, shaded underside
        const L = (u < 0.35 ? 12 : 17) + 23 * Math.max(0, Math.min(1, lit)) * (0.45 + 0.55 * u) + _rand(-2, 3);
        g.fillStyle = _hsl(hue + _rand(-7, 8), 26 + 10 * lit, L);
        g.beginPath(); g.ellipse(X(bx + dx), (by + dy) * S, S * _rand(0.010, 0.021), S * _rand(0.007, 0.013), a, 0, 6.29); g.fill();
      }
      g.restore();
    });
  }));
});
const barkTexture = () => baked("bark", () => new THREE.CanvasTexture(_canvas(128, 256, (g) => {
  g.fillStyle = "#57452f"; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 46; i++) {
    const x0 = Math.random() * 128;
    g.strokeStyle = Math.random() < 0.6 ? "rgba(34,25,16,0.8)" : "rgba(128,106,78,0.55)";
    g.lineWidth = 1.5 + Math.random() * 4; g.beginPath(); g.moveTo(x0, 0);
    for (let y = 0; y <= 256; y += 16) g.lineTo(x0 + Math.sin(y * 0.05 + i) * 3 + _rand(-1, 1), y);
    g.stroke();
  }
  for (let i = 0; i < 380; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "20,14,9" : "146,130,100"},${_rand(0.15, 0.4)})`; g.fillRect(Math.random() * 128, Math.random() * 256, _rand(1, 3), _rand(1, 4)); }
})));
const ringsTexture = () => baked("rings", () => new THREE.CanvasTexture(_canvas(128, 128, (g) => {
  g.fillStyle = "#8a6f4b"; g.fillRect(0, 0, 128, 128);
  for (let r = 4; r < 64; r += _rand(3, 6)) { g.strokeStyle = `rgba(66,46,26,${_rand(0.35, 0.65)})`; g.lineWidth = _rand(1, 2); g.beginPath(); g.arc(64 + _rand(-1, 1), 64 + _rand(-1, 1), r, 0, 6.29); g.stroke(); }
  g.strokeStyle = "rgba(50,34,20,.8)"; g.lineWidth = 1.4; for (const a of [0.4, 2.1, 4.4]) { g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); g.stroke(); }
  g.strokeStyle = "#3a2b1c"; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 61, 0, 6.29); g.stroke();
})));
// Weathered stone seen from above: warm grey, stained, cracked, bloomed with
// lichen. The slab and every loose rock are cut from it.
const stoneMaps = () => {
  const S = sceneQuality() === "low" ? 512 : 1024, cracks = [];
  const paint = () => {
    const h = _canvas(512, 512, (g) => { g.fillStyle = "#808080"; g.fillRect(0, 0, 512, 512); });
    const hg = h.getContext("2d", { willReadFrequently: true });
    const c = _canvas(S, S, (g) => {
      const K = S / 1024, dab = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, "0)")); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
      g.fillStyle = "#9a8f7c"; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 90; i++) dab(_rand(0, S), _rand(0, S), _rand(40, 190) * K, ["rgba(120,108,88,.34)", "rgba(178,166,142,.30)", "rgba(104,98,88,.28)", "rgba(168,140,104,.22)"][i % 4]);
      // Grain.
      for (let i = 0; i < 15000 * K; i++) { const v = Math.random() < 0.5; g.fillStyle = v ? `rgba(48,42,34,${_rand(0.10, 0.34)})` : `rgba(226,216,194,${_rand(0.10, 0.36)})`; const q = _rand(1, 3) * K; g.fillRect(_rand(0, S), _rand(0, S), q, q); }
      for (let i = 0; i < 1500; i++) { const v = Math.random() < 0.6 ? _rand(96, 120) : _rand(136, 158); hg.fillStyle = `rgb(${v},${v},${v})`; hg.beginPath(); hg.arc(_rand(0, 512), _rand(0, 512), _rand(0.6, 2.2), 0, 6.29); hg.fill(); }
      // Cracks: a few long ones wandering in from the rim, with side branches.
      const crack = (x, y, a, n, w) => {
        const pts = [[x, y]];
        for (let k = 0; k < n * 2; k++) { a += _rand(-0.5, 0.5) + (k % 2 ? 0.16 : -0.16); const d = _rand(6, 18) * K; x += Math.cos(a) * d; y += Math.sin(a) * d; pts.push([x, y]); if (w > 1.6 && Math.random() < 0.07) crack(x, y, a + (Math.random() < 0.5 ? 0.9 : -0.9), n * 0.35 | 0, w * 0.55); }
        cracks.push([pts, w]);
      };
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + _rand(-0.3, 0.3), r = S * _rand(0.40, 0.47); crack(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, a + Math.PI + _rand(-0.6, 0.6), _rand(9, 20) | 0, _rand(1.5, 2.9)); }
      const run = (ctx, k, col, dw, off) => { ctx.strokeStyle = col; ctx.lineCap = "round"; for (const [pts, w] of cracks) pts.forEach(([x, y], i) => { if (!i) return; const [px, py] = pts[i - 1]; ctx.lineWidth = Math.max(0.6, (w * K * k + dw) * (1.15 - i / pts.length)); ctx.beginPath(); ctx.moveTo((px + off) * k, (py + off) * k); ctx.lineTo((x + off) * k, (y + off) * k); ctx.stroke(); }); };
      run(g, 1, "rgba(70,58,44,.10)", 9 * K, 0); run(g, 1, "rgba(214,202,178,.34)", 1.2 * K, 1.8 * K); run(g, 1, "rgba(52,43,33,.78)", 0, 0);
      run(hg, 512 / S, "#4a4a4a", 1.4, 0); run(hg, 512 / S, "#161616", 0, 0);
      // Lichen: pale sage and ochre rosettes, each a ring of small lobes.
      for (let i = 0; i < 46; i++) {
        const x = _rand(0, S), y = _rand(0, S), r = _rand(9, 42) * K, ochre = Math.random() < 0.24;
        for (let k = 0; k < r / K * 7; k++) { const a = _rand(0, 6.283), q = r * Math.sqrt(Math.random()) * (0.78 + 0.22 * Math.sin(a * 3 + i)); g.fillStyle = ochre ? _hsl(_rand(36, 44), _rand(26, 40), _rand(44, 56), 0.34) : _hsl(_rand(78, 110), _rand(8, 16), _rand(56, 70), 0.34); g.beginPath(); g.arc(x + Math.cos(a) * q, y + Math.sin(a) * q, _rand(1.0, 3.2) * K, 0, 6.29); g.fill(); }
        hg.fillStyle = "rgba(158,158,158,.5)"; hg.beginPath(); hg.arc(x / S * 512, y / S * 512, r / S * 512, 0, 6.29); hg.fill();
      }
    });
    return { c, h };
  };
  const art = {};
  const need = () => { if (!art.c) Object.assign(art, paint()); return art; };
  return {
    map: baked("stone", () => { const t = new THREE.CanvasTexture(need().c); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t; }),
    normal: sceneQuality() === "low" ? null : baked("stoneN", () => { const t = new THREE.CanvasTexture(heightCanvasToNormal(need().h, 1.7)); t.userData.data = true; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t; }),
  };
};
// One dropped leaf: a small ovate leaf on its stalk, green turning yellow.
const fallenLeafTexture = () => baked("fallen", () => new THREE.CanvasTexture(_canvas(96, 128, (g) => {
  _wash(g, 96, 128, "rgba(140,140,60,0.06)");
  g.strokeStyle = "#7d7a3a"; g.lineWidth = 4; g.lineCap = "round"; g.beginPath(); g.moveTo(48, 126); g.quadraticCurveTo(50, 112, 48, 100); g.stroke();
  const gr = g.createLinearGradient(10, 110, 80, 10); gr.addColorStop(0, "#6f8a34"); gr.addColorStop(0.55, "#a3a63c"); gr.addColorStop(1, "#cfa83a");
  g.fillStyle = gr; g.beginPath(); g.moveTo(48, 106); g.bezierCurveTo(96, 92, 92, 40, 48, 4); g.bezierCurveTo(4, 40, 0, 92, 48, 106); g.fill();
  g.strokeStyle = "rgba(236,226,150,.8)"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(48, 104); g.lineTo(48, 12); g.stroke();
  g.lineWidth = 1.2; for (let k = 0; k < 6; k++) for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(48, 92 - k * 13); g.quadraticCurveTo(48 + sd * 16, 84 - k * 13, 48 + sd * (30 - k * 2.5), 72 - k * 12); g.stroke(); }
  g.fillStyle = "rgba(110,70,30,.35)"; for (let k = 0; k < 9; k++) { g.beginPath(); g.arc(_rand(24, 72), _rand(26, 90), _rand(1, 3.4), 0, 6.29); g.fill(); }
})));

const _up = new THREE.Vector3(0, 1, 0);
// Cut-out plants: instanced, lit from above like the turf (three flips the
// normal of a back face, which lit half of every tuft from underneath, black),
// with the cut-off eased as the texture mips away so far tufts keep their
// body, a breeze that bends the tips, and one column of an atlas per instance.
function plantMaterial(map, { cols = 1, wind = null, sway = 0.07, cut = 0.42, ...rest } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: map ? cut : 0, side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.3, ...rest });
  const texel = map && map.image ? map.image.width : 256;
  m.onBeforeCompile = (sh) => {
    if (wind) sh.uniforms.uWind = wind;
    sh.vertexShader = (wind ? "uniform float uWind;\n" : "") + (cols > 1 ? "attribute float aCol;\n" : "") + sh.vertexShader
      .replace("#include <uv_vertex>", `#include <uv_vertex>\n${cols > 1 ? `vMapUv.x = (vMapUv.x + aCol) / ${cols.toFixed(1)};` : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>${wind ? `
        float wph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.6;
        float wb = (sin(uWind * 1.7 + wph) * 0.6 + sin(uWind * 2.9 + wph * 1.7) * 0.25) * (1.0 + 0.5 * sin(uWind * 0.43));
        transformed.x += wb * ${sway.toFixed(3)} * uv.y * uv.y;
        transformed.z += wb * ${(sway * 0.6).toFixed(3)} * uv.y * uv.y;` : ""}`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", ""));
    if (map) sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      { vec2 px = vMapUv * ${texel.toFixed(1)}; vec2 dx = dFdx(px), dy = dFdy(px);
        diffuseColor.a *= 1.0 + 0.32 * max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))); }`);
  };
  m.customProgramCacheKey = () => `plant${cols}${wind ? sway : ""}${map ? texel : ""}`;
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
// A clump of real grass blades: tapered, bent, dark at the root. Crisp on any
// screen, and no alpha test for a phone's GPU to choke on.
function bladeClump(n, segs, r) {
  const P = [], N = [], U = [], C = [], I = [];
  for (let i = 0; i < n; i++) {
    const a = _rand(0, 6.283), d = r * Math.sqrt(Math.random()), h = _rand(0.13, 0.36) * (1 - 0.35 * d / r), w = _rand(0.006, 0.0115), yaw = _rand(0, 6.283), lean = _rand(0.12, 0.62) * h;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, cx = Math.cos(yaw), sz = Math.sin(yaw), b0 = P.length / 3, dry = Math.random() < 0.24, tone = _rand(0.85, 1.12);
    for (let k = 0; k <= segs; k++) {
      const u = k / segs, ww = w * (1 - u * u * 0.9), off = lean * u * u, y = h * (u - 0.12 * u * u);
      const root = dry ? [0.20, 0.17, 0.07] : [0.085, 0.125, 0.030], tip = dry ? [0.62, 0.52, 0.26] : [0.36, 0.47, 0.13];
      for (const sd of k === segs ? [0] : [-1, 1]) {
        P.push(x - sz * ww * sd + cx * off, y, z + cx * ww * sd + sz * off);
        N.push(-cx * 0.35 * sd * 0.3 + cx * 0.2, 1, sz * 0.2); U.push(0.5, u * 0.7);
        for (let e = 0; e < 3; e++) C.push((root[e] + (tip[e] - root[e]) * Math.pow(u, 0.8)) * tone);
      }
      if (k < segs - 1) { const b = b0 + k * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } else if (k === segs - 1) { const b = b0 + k * 2; I.push(b, b + 1, b + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I); return g;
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
  // Teardown registries + shell tracking (extends the existing dispose).
  const sceneTimers = [];
  const liveAudio = [];
  const shellPieces = [];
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

  // ---- Warm sun-dappled clearing (per-rung MOOD; no fog — a real place) ----
  const MOODS = [
    { bg: 0x9fb4c8, sunC: 0xfff2d2, sunI: 2.2, sunPos: [7, 13, 5], hemiSky: 0xbfe0ff, hemiGnd: 0x5a5230, hemiI: 0.85, glowC: 0xffe6b8, glowI: 0.55, skyTop: "#7fb4e8", skyHz: "#f3e6c4", beamO: 0.030, treeC: "rgba(58,74,48,0.9)" },
    { bg: 0x98adc2, sunC: 0xffedc8, sunI: 2.1, sunPos: [7, 12, 5], hemiSky: 0xb6d8fb, hemiGnd: 0x574f2e, hemiI: 0.80, glowC: 0xffe2b0, glowI: 0.55, skyTop: "#79aee2", skyHz: "#f1e0bc", beamO: 0.034, treeC: "rgba(56,70,46,0.9)" },
    { bg: 0x93a6bb, sunC: 0xffe4b6, sunI: 2.2, sunPos: [8, 10, 6], hemiSky: 0xacd0f4, hemiGnd: 0x524b2c, hemiI: 0.72, glowC: 0xffd9a4, glowI: 0.60, skyTop: "#6fa4d8", skyHz: "#f0dbb0", beamO: 0.040, treeC: "rgba(52,66,44,0.9)" },
    { bg: 0x8e9fb2, sunC: 0xffd9a2, sunI: 2.4, sunPos: [9, 8, 6], hemiSky: 0xa4c6ea, hemiGnd: 0x4c4629, hemiI: 0.62, glowC: 0xffce94, glowI: 0.65, skyTop: "#679cce", skyHz: "#eecfa2", beamO: 0.050, treeC: "rgba(48,60,40,0.92)" },
    { bg: 0x8899ab, sunC: 0xffcf90, sunI: 2.6, sunPos: [10, 6.5, 6.5], hemiSky: 0x9cbee2, hemiGnd: 0x453f26, hemiI: 0.54, glowC: 0xffc684, glowI: 0.72, skyTop: "#5f93c6", skyHz: "#ecc596", beamO: 0.062, treeC: "rgba(44,56,38,0.94)" },
  ];
  const mood = MOODS[rung];
  scene.background = new THREE.Color(mood.bg);
  const _snV0 = new THREE.Vector3();
  const _coolSun = new THREE.Color(0xcdd6dc);
  const _chargeBg = new THREE.Color(0x6f7a86);
  let _fearGrade = 0;

  const sun = new THREE.DirectionalLight(mood.sunC, mood.sunI);
  sun.position.set(...mood.sunPos);
  sun.target.position.set(0, -1, -6);
  // The low tier casts too — one 512 PCF map from this light only (the shell
  // stays a receiver there): the animal's shadow on the floor is what puts it
  // in the room with you, and the frame governor sheds it first if the phone
  // can't afford it.
  sun.castShadow = true;
  if (sun.castShadow) {
    const mapRes = sceneQuality() === "high" ? 2048 : IS_LOW_POWER ? 512 : 1024;
    sun.shadow.mapSize.set(mapRes, mapRes);
    sun.shadow.camera.left = -9; sun.shadow.camera.right = 9; sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -9;
    sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 34; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  }
  scene.add(sun); scene.add(sun.target); shellPieces.push(sun, sun.target);
  const hemi = new THREE.HemisphereLight(mood.hemiSky, mood.hemiGnd, mood.hemiI);
  scene.add(hemi); shellPieces.push(hemi);
  const groundGlow = new THREE.PointLight(mood.glowC, mood.glowI, 12, 2);
  scene.add(groundGlow); shellPieces.push(groundGlow);
  const lightBase = { sunI: sun.intensity, sunC: sun.color.getHex(), hemiI: hemi.intensity, glowI: groundGlow.intensity };

  // ---- The meadow ----
  // An open, rocky grassland at golden hour, the kind of place a grass snake
  // really basks: the photographic sky the dog room ships for its window
  // (Poly Haven "meadow", CC0) as a dome, low hills and copses fogging into
  // it, and a footpath up to a slab of warm bedrock.
  const TIER = sceneQuality(), LOW = TIER === "low";
  const tier = (hi, md, lo) => (TIER === "high" ? hi : TIER === "medium" ? md : lo);
  const dress = (o) => { o.userData.noCollide = true; scene.add(o); shellPieces.push(o); return o; };
  const _snakeZ = -(9 - size * 8);
  // World x of the path's centre line at depth z.
  const pathX = (z) => 0.7 * Math.sin(-z * 0.28);
  // The clearing is flat where anyone walks and swells into low hills beyond.
  const groundY = (x, z) => {
    const r = Math.hypot(x, z + 3), k = _spSS(11, 32, r);
    return -1 + k * (1.5 + 1.15 * Math.sin(x * 0.17 + 0.8) * Math.cos(z * 0.13 + 0.4) + 0.7 * Math.sin(x * 0.07 - z * 0.11));
  };

  // Sky dome + horizon haze. Until the HDR lands, the flat background colour
  // and a neutral haze stand in (and remain the low-tier look if it fails).
  const fogBase = new THREE.Color(0xb9bdb2);
  scene.fog = new THREE.Fog(fogBase.clone(), 12, 44);
  let skyDome = null, skyEnv = null;
  const SKY_GAIN = 0.62, SKY_YAW = -1.34;   // HDR sun turned to sit behind-right, with the scene's key light
  loadMeadowHDR().then((hdr) => {
    if (!hdr || snake.userData.disposed) return;
    try {
      const mat = new THREE.MeshBasicMaterial({ map: hdr, side: THREE.BackSide, fog: false, depthWrite: false });
      mat.color.setScalar(SKY_GAIN);
      skyDome = new THREE.Mesh(new THREE.SphereGeometry(36, 48, 24), mat);
      skyDome.rotation.y = SKY_YAW;
      skyDome.renderOrder = -10; skyDome.frustumCulled = false;
      skyDome.userData.noCollide = true; skyDome.userData.noPick = true;
      scene.add(skyDome);
      // The fog must BE the horizon, or the ground's far edge draws a seam:
      // average the HDR's distant land right at and just below its horizon
      // (the band above is sky, and fogging the turf toward it drew a white
      // strip along the edge of the world).
      const img = hdr.image, W = img.width, H = img.height, data = img.data;
      const half = hdr.type === THREE.HalfFloatType;
      const rd = (v) => half ? THREE.DataUtils.fromHalfFloat(v) : v;
      const ch = data.length / (W * H);
      let r = 0, g = 0, b2 = 0, n = 0;
      for (let row = Math.floor(H * 0.506); row < Math.floor(H * 0.522); row++) {
        for (let x = 0; x < W; x += 4) { const i = (row * W + x) * ch; r += rd(data[i]); g += rd(data[i + 1]); b2 += rd(data[i + 2]); n++; }
      }
      if (n) { fogBase.setRGB(r / n * SKY_GAIN, g / n * SKY_GAIN, b2 / n * SKY_GAIN); scene.fog.color.copy(fogBase); }
      // Image-based light from the same sky (not on the low tier).
      const rr = scene.userData && scene.userData.renderer;
      if (rr && sceneQuality() !== "low") {
        const gl = rr.getContext();
        if (gl && !gl.isContextLost()) {
          const gen = new THREE.PMREMGenerator(rr);
          skyEnv = gen.fromEquirectangular(hdr).texture;
          scene.environment = skyEnv;
          gen.dispose();
        }
      }
    } catch (e) { console.warn("[snakes] sky:", e); }
  });

  // Pollen drifting in the low sun over the rock.
  const _rayTop = new THREE.Vector3(2.0, 8.0, -4.0);
  const _sdir = new THREE.Vector3(0, -1, -6).sub(new THREE.Vector3(...mood.sunPos)).normalize();
  const _rayLen = (_rayTop.y - (-1)) / Math.max(0.05, -_sdir.y);
  const _rayFloor = _rayTop.clone().addScaledVector(_sdir, _rayLen);
  groundGlow.position.copy(_rayFloor).add(new THREE.Vector3(0, 0.8, 0));
  let dustPoints = null, dustPos = null, dustAttr = null; const dustData = [];
  const dustCount = tier(90, 50, 24);
  dustPos = new Float32Array(dustCount * 3);
  const spawnMote = (i) => { const s = Math.random() * _rayLen; const p = _rayTop.clone().addScaledVector(_sdir, s); dustPos[i * 3] = p.x + (Math.random() - 0.5) * 1.6; dustPos[i * 3 + 1] = p.y + (Math.random() - 0.5) * 0.6; dustPos[i * 3 + 2] = p.z + (Math.random() - 0.5) * 1.6; };
  for (let i = 0; i < dustCount; i++) { spawnMote(i); dustData.push({ vx: (Math.random() - 0.5) * 0.03, vy: -0.02 - Math.random() * 0.03, vz: (Math.random() - 0.5) * 0.03, phaseX: Math.random() * 6.28, phaseY: Math.random() * 6.28 }); }
  const dustGeo = new THREE.BufferGeometry(); dustAttr = new THREE.BufferAttribute(dustPos, 3); dustAttr.setUsage(THREE.DynamicDrawUsage); dustGeo.setAttribute("position", dustAttr);
  const moteTex = baked("mote", () => new THREE.CanvasTexture(_canvas(32, 32, (g) => { const q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, "rgba(255,244,214,1)"); q.addColorStop(1, "rgba(255,244,214,0)"); g.fillStyle = q; g.fillRect(0, 0, 32, 32); })));
  dustPoints = dress(new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.02, map: moteTex, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true })));

  // ---- Stone ----
  const stone = stoneMaps();
  const stoneMat = new THREE.MeshStandardMaterial({ map: stone.map, normalMap: stone.normal, color: 0xfff6e6, roughness: 0.92, envMapIntensity: 0.3, vertexColors: true });
  if (stone.normal) stoneMat.normalScale.set(0.9, 0.9);
  const rnoise = (x, y, z) => Math.sin(x * 2.1 + y * 1.3) * Math.cos(z * 1.9 - x * 0.7) * 0.5
    + Math.sin(x * 4.3 - z * 3.1 + y * 2.2) * 0.25 + Math.cos(y * 5.7 + z * 4.9) * 0.125;
  // Seen-from-above UVs, and the damp dark foot every stone has in the grass.
  const stoneSkin = (geo, sc, ou, ov, foot) => {
    const pos = geo.attributes.position, uv = new Float32Array(pos.count * 2), col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = 0.42 + 0.58 * _spSS(-0.01, foot, y);
      uv[i * 2] = x * sc + ou + y * sc * 0.6; uv[i * 2 + 1] = z * sc + ov + y * sc * 0.6;
      col[i * 3] = k; col[i * 3 + 1] = k * (0.98 + 0.02 * k); col[i * 3 + 2] = k * (0.92 + 0.08 * k);
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return geo;
  };
  // Basking rock (the snake's home): a broken plate of bedrock with a low,
  // worn lip. Its outline is a ragged polygon; the snake's belly grounding
  // (rockLiftAt) reads the same profile under the same outline.
  const slabN = 9, slabA = [], slabR = [];
  for (let k = 0; k < slabN; k++) { slabA.push((k + _rand(-0.28, 0.28)) / slabN * Math.PI * 2); slabR.push(_rand(0.95, 1.13)); }
  const slabEdge = (a) => {              // the polygon's radius at angle a, chord between corners
    a = ((a % 6.28319) + 6.28319 + 0.2) % 6.28319 - 0.2;
    let i = slabN - 1; for (let k = 0; k < slabN; k++) if (slabA[k] > a) { i = (k + slabN - 1) % slabN; break; }
    const j = (i + 1) % slabN, a0 = slabA[i], a1 = slabA[j] + (j <= i ? 6.28319 : 0), aa = a < a0 - 1e-6 ? a + 6.28319 : a;
    const r0 = slabR[i], r1 = slabR[j], D2 = r0 * Math.sin(aa - a0) + r1 * Math.sin(a1 - aa);
    return r0 * r1 * Math.sin(a1 - a0) / Math.max(1e-4, D2);
  };
  const slabK = (a, r) => 1 + Math.min(1, Math.max(0, (r - 0.8) / 0.75)) * (slabEdge(a) * (1 + 0.022 * Math.sin(a * 13) + 0.014 * Math.sin(a * 29 + 1)) - 1);
  // Listed rim → centre: LatheGeometry faces outward along the profile's
  // direction of travel, so centre → rim built an upside-down (culled) slab.
  const rockProf = [[1.63, -0.05], [1.612, 0.02], [1.585, 0.062], [1.54, 0.090], [1.46, 0.106], [1.32, 0.116], [1.1, 0.124], [0.85, 0.128], [0.45, 0.130], [0, 0.130]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const rockGeo = new THREE.LatheGeometry(rockProf, LOW ? 64 : 112);
  {
    const pos = rockGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(x, z);
      if (r < 1e-4) continue;
      const k = slabK(Math.atan2(z, x), r);
      pos.setXYZ(i, x * k, y + (0.003 + 0.010 * _spSS(1.2, 1.6, r)) * rnoise(x * 2.4, 0, z * 2.4), z * k);
    }
    rockGeo.computeVertexNormals();
    // The lathe's first and last columns are the same place: one normal.
    const nr = rockGeo.attributes.normal, H = rockProf.length, last = pos.count - H;
    for (let j = 0; j < H; j++) { const v = new THREE.Vector3().fromBufferAttribute(nr, j).add(new THREE.Vector3().fromBufferAttribute(nr, last + j)).normalize(); nr.setXYZ(j, v.x, v.y, v.z); nr.setXYZ(last + j, v.x, v.y, v.z); }
    stoneSkin(rockGeo, 1 / 3.7, 0.5, 0.5, 0.10);
  }
  const rock = dress(new THREE.Mesh(rockGeo, stoneMat));
  rock.position.set(0, -1.0, _snakeZ); rock.rotation.y = Math.random() * Math.PI * 2;
  rock.receiveShadow = true; rock.castShadow = !LOW;
  // The slab's top above the grass at a world point. The lying snake drapes
  // over the rim a stretch at a time (the root-level lift raised all of it,
  // so the half hanging off the slab floated).
  const _rockProfR = rockProf.map((p) => p.x).reverse(), _rockProfY = rockProf.map((p) => p.y).reverse();
  function rockLiftAt(x, z) {
    const dx = x - rock.position.x, dz = z - rock.position.z;
    const r = Math.hypot(dx, dz);
    if (r > 2.0) return 0;
    const c = Math.cos(rock.rotation.y), s = Math.sin(rock.rotation.y);
    const a = Math.atan2(dx * s + dz * c, dx * c - dz * s);       // rock-local angle
    let r0 = r;
    for (let k = 0; k < 3; k++) r0 = r / slabK(a, r0);
    if (r0 >= _rockProfR[_rockProfR.length - 1]) return 0;
    let i = 1; while (i < _rockProfR.length - 1 && _rockProfR[i] < r0) i++;
    const f = (r0 - _rockProfR[i - 1]) / (_rockProfR[i] - _rockProfR[i - 1]);
    return Math.max(0, _rockProfY[i - 1] + (_rockProfY[i] - _rockProfY[i - 1]) * f + 0.004);
  }

  // Fallen log: bark along its length, sawn rings on the ends, an uneven girth.
  const logGeo = new THREE.CylinderGeometry(0.35, 0.4, 4.5, 24, 10);
  { const pos = logGeo.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const r = Math.hypot(x, z); if (r < 0.05 || Math.abs(Math.abs(y) - 2.25) < 1e-3 && r < 0.34) continue; const k = 1 + 0.05 * Math.sin(y * 2.3 + Math.atan2(z, x) * 2) + 0.03 * Math.sin(y * 5.1); pos.setX(i, x * k); pos.setZ(i, z * k); } logGeo.computeVertexNormals(); }
  const barkTex = barkTexture(); barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping; barkTex.repeat.set(3, 2);
  const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: 0xffffff, roughness: 0.95, envMapIntensity: 0.25 });
  const logEndMat = new THREE.MeshStandardMaterial({ map: ringsTexture(), color: 0xffffff, roughness: 0.9, envMapIntensity: 0.2 });
  const log = dress(new THREE.Mesh(logGeo, [barkMat, logEndMat, logEndMat]));
  log.rotation.z = Math.PI / 2; log.rotation.y = 0.4; log.position.set(-3.2, -0.7, -3.5); log.castShadow = true; log.receiveShadow = true;
  // Its axis runs (−0.921, 0, 0.389) after the two rotations; 4.5 m long.
  // The rock moves with the rung (_snakeZ) and the log did not: on rung 3 the
  // log's end was buried in the slab and about 28 % of spawns coiled the snake
  // INSIDE it. Slide it along −x until it clears the rock's base.
  const LOG_AX = { x: -0.921, z: 0.389 }, LOG_HALF = 2.25, LOG_R = 0.4;
  const logSeg = () => ({ ax: log.position.x - LOG_AX.x * LOG_HALF, az: log.position.z - LOG_AX.z * LOG_HALF,
                          bx: log.position.x + LOG_AX.x * LOG_HALF, bz: log.position.z + LOG_AX.z * LOG_HALF });
  const segDist = (px, pz, sg) => {
    const vx = sg.bx - sg.ax, vz = sg.bz - sg.az;
    const k = Math.max(0, Math.min(1, ((px - sg.ax) * vx + (pz - sg.az) * vz) / (vx * vx + vz * vz)));
    return Math.hypot(px - (sg.ax + vx * k), pz - (sg.az + vz * k));
  };
  { const need = 1.7 + LOG_R + 0.25, have = segDist(0, _snakeZ, logSeg()); if (have < need) log.position.x -= (need - have) / 0.92; }

  // The lantern's stone: flat-topped, just behind the slab and off the path,
  // where you can see it past the snake from the spawn point and up close.
  const LAMP = { x: 1.35, z: _snakeZ - 1.95 };
  // Bushes the snake has to go round come first; the rest frame the clearing.
  const BUSHES = [[4.3, -0.7, -5], [-4.7, -0.6, -7], [4.1, -0.65, -1]];
  const HEDGE = [[-6.4, 1.2, 1.15], [6.9, 2.6, 1.1], [-5.6, 5.4, 1.0], [5.2, 6.6, 1.2], [7.4, -8.4, 1.25], [-8.2, -10.5, 1.3], [8.8, -2.6, 1.0], [-9.4, -3.6, 1.2], [2.9, _snakeZ - 6.2, 0.95], [-3.4, _snakeZ - 7.6, 1.1]]
    .filter(([x, z]) => Math.abs(x - pathX(z)) > 2 && segDist(x, z, logSeg()) > 1.4 && BUSHES.every(([bx, , bz]) => Math.hypot(x - bx, z - bz) > 1.8)).slice(0, LOW ? 6 : 10);
  const OAK = { x: -8.2, z: _snakeZ - 5.4 };

  // Where set dressing may NOT go: the path, the basking rock, the log, the
  // lantern's stone, the spawn point.
  const freeSpot = (x, z, pad = 0) => Math.abs(x - pathX(z)) > 1.5 + pad
    && Math.hypot(x, z - _snakeZ) > 1.9 + pad
    && segDist(x, z, logSeg()) > 0.6 + pad
    && Math.hypot(x - LAMP.x, z - LAMP.z) > 0.55 + pad
    && Math.hypot(x, z - 4) > 1.0 + pad;
  // Turf comes right up to the stone and spills over the path's edge.
  const turf = (x, z) => Math.abs(x - pathX(z)) > 0.98 + 0.34 * Math.random()
    && !(rockLiftAt(x, z) > 0) && segDist(x, z, logSeg()) > 0.36 && Math.hypot(x - LAMP.x, z - LAMP.z) > 0.34;

  // Loose rocks half sunk in the turf, the lantern's stone, and broken plates
  // leaning on the slab: one mesh.
  {
    const geos = [], ico = (seed, amp) => {
      const g2 = new THREE.IcosahedronGeometry(1, LOW ? 2 : 3), pos = g2.attributes.position;
      for (let j = 0; j < pos.count; j++) { const vx = pos.getX(j), vy = pos.getY(j), vz = pos.getZ(j); const k = 1 + amp * rnoise(vx * 1.3 + seed, vy * 1.3, vz * 1.3 - seed) + amp * 0.35 * rnoise(vx * 3.1, vy * 3.1 + seed, vz * 3.1); pos.setXYZ(j, vx * k, vy * k, vz * k); }
      return g2;
    };
    const rockAt = (x, z, w, h, d, ry, sink, flat) => {
      const g2 = ico(Math.random() * 10, 0.22), pos = g2.attributes.position;
      if (flat) for (let j = 0; j < pos.count; j++) if (pos.getY(j) > flat) pos.setY(j, flat + (pos.getY(j) - flat) * 0.05);
      g2.scale(w, h, d); g2.rotateY(ry); g2.translate(0, h * sink, 0);
      // Icosahedra share no vertices: weld the normals by where the points are.
      g2.computeVertexNormals();
      const nr = g2.attributes.normal, sum = new Map(), key = (j) => `${Math.round(pos.getX(j) * 2e3)},${Math.round(pos.getY(j) * 2e3)},${Math.round(pos.getZ(j) * 2e3)}`;
      for (let j = 0; j < pos.count; j++) { const q = key(j), v = sum.get(q) || sum.set(q, new THREE.Vector3()).get(q); v.x += nr.getX(j); v.y += nr.getY(j); v.z += nr.getZ(j); }
      for (let j = 0; j < pos.count; j++) { const v = sum.get(key(j)).normalize(); nr.setXYZ(j, v.x, v.y, v.z); }
      stoneSkin(g2, 0.42, Math.random(), Math.random(), h * 0.5);
      g2.translate(x, groundY(x, z), z); geos.push(g2);
    };
    const nR = LOW ? 6 : 12;
    for (let i = 0, tries = 0; i < nR && tries < 300; tries++) {
      const ang = Math.random() * Math.PI * 2, rad = 4 + Math.random() * 12, x = Math.cos(ang) * rad, z = _snakeZ + 2 + Math.sin(ang) * rad;
      if (!freeSpot(x, z, 0.8) || BUSHES.some(([bx, , bz]) => Math.hypot(x - bx, z - bz) < 1.3)) continue;
      const w = 0.22 + Math.random() * 0.66;
      rockAt(x, z, w * _rand(0.8, 1.3), w * _rand(0.4, 0.7), w * _rand(0.8, 1.3), _rand(0, 3), 0.25); i++;
    }
    for (let i = 0; i < (LOW ? 3 : 6); i++) {
      const a = (i + 0.5 + _rand(-0.3, 0.3)) * Math.PI * 2 / (LOW ? 3 : 6), r = _rand(1.72, 2.0), x = Math.cos(a) * r, z = _snakeZ + Math.sin(a) * r;
      if (Math.abs(x - pathX(z)) < 0.8) continue;
      rockAt(x, z, _rand(0.14, 0.30), _rand(0.05, 0.09), _rand(0.12, 0.24), _rand(0, 3), 0.35);
    }
    const rocks = dress(new THREE.Mesh(mergeGeometries(geos), stoneMat));
    geos.length = 0;
    rockAt(LAMP.x, LAMP.z, 0.40, 0.46, 0.34, 0.5, 0.35, 0.42);
    const plinth = new THREE.Mesh(geos[0], stoneMat); scene.add(plinth); shellPieces.push(plinth);   // solid: the one stone on your way
    for (const o of [rocks, plinth]) { o.castShadow = !LOW; o.receiveShadow = true; }
    plinth.geometry.computeBoundingBox(); LAMP.y = plinth.geometry.boundingBox.max.y - 0.012;
  }

  // ---- Bushes and the oak ---- leafy sprigs over a dark heart. Their
  // normals point out from the middle, so the whole crown takes the light as
  // one round thing instead of as a hundred flat cards.
  {
    const heart = [], cards = [];
    const crown = (x, y, z, rx, ry, rz, n, size, blossom, shade = 1) => {
      const h = new THREE.IcosahedronGeometry(1, 2), pos = h.attributes.position;
      for (let j = 0; j < pos.count; j++) { const k = 1 + 0.18 * rnoise(pos.getX(j) * 2 + x, pos.getY(j) * 2, pos.getZ(j) * 2 + z); pos.setXYZ(j, pos.getX(j) * k * rx * 0.60, pos.getY(j) * k * ry * 0.60, pos.getZ(j) * k * rz * 0.60); }
      h.computeVertexNormals(); h.deleteAttribute("uv"); h.translate(x, y, z); heart.push(h);
      for (let k = 0; k < n; k++) cards.push([x, y, z, rx, ry, rz, size, blossom, shade]);
    };
    const per = tier(100, 70, 44);
    BUSHES.forEach(([bx, by, bz], i) => { for (let k = 0; k < 3; k++) crown(bx + (k - 1) * _rand(0.28, 0.42), -1 + _rand(0.42, 0.58), bz + _rand(-0.28, 0.28), _rand(0.50, 0.66), _rand(0.46, 0.62), _rand(0.50, 0.64), per / 1.6 | 0, 0.46, i === 0 ? 0.55 : 0); });
    HEDGE.forEach(([bx, bz, k0], i) => { for (let k = 0; k < 2; k++) crown(bx + (k ? 0.5 : -0.35) * k0, groundY(bx, bz) + 0.6 * k0 * _rand(0.8, 1.1), bz + _rand(-0.3, 0.3), 0.85 * k0, 0.75 * k0, 0.8 * k0, per / 1.5 | 0, 0.62, i % 3 === 1 ? 0.6 : 0); });
    // The oak: trunk and limbs, crowns at their ends.
    const ty = groundY(OAK.x, OAK.z), tube = (pts, r0, r1) => {
      const g2 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 8, 1, LOW ? 7 : 10), pos = g2.attributes.position, ring = (LOW ? 7 : 10) + 1;
      const cv = g2.parameters.path, q = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) { const u = Math.floor(i / ring) / 8, r = r0 + (r1 - r0) * u + 0.22 * r0 * Math.max(0, 0.25 - u) * 4; cv.getPointAt(u, q); pos.setXYZ(i, q.x + (pos.getX(i) - q.x) * r, q.y + (pos.getY(i) - q.y) * r, q.z + (pos.getZ(i) - q.z) * r); }
      g2.computeVertexNormals(); return g2;
    };
    const limbs = [tube([[0, -0.2, 0], [0.12, 1.2, 0.05], [-0.05, 2.5, 0], [0.1, 3.7, 0.1]], 0.36, 0.2),
      tube([[0.02, 1.9, 0], [0.9, 2.8, 0.4], [2.0, 3.3, 0.7]], 0.17, 0.07), tube([[-0.02, 2.2, 0], [-1.0, 3.0, 0.2], [-1.9, 3.6, -0.3]], 0.16, 0.07), tube([[0, 2.5, 0], [0.3, 3.2, -0.9], [0.5, 3.8, -1.6]], 0.13, 0.06)];
    const trunk = dress(new THREE.Mesh(mergeGeometries(limbs).translate(OAK.x, ty, OAK.z), barkMat));
    trunk.castShadow = !LOW; trunk.receiveShadow = true;
    for (const [x, y, z, r] of [[0.1, 4.6, 0, 1.45], [1.9, 3.7, 0.6, 1.15], [-1.9, 4.0, -0.3, 1.2], [0.6, 4.1, -1.6, 1.15], [-0.4, 3.9, 1.3, 1.15], [1.1, 5.0, -0.5, 1.0], [-1.0, 5.1, 0.4, 1.05], [2.6, 3.2, 0.9, 0.7]])
      crown(OAK.x + x, ty + y, OAK.z + z, r, r * 0.8, r, tier(74, 46, 24), 1.05, 0, 0.92);
    const hearts = dress(new THREE.Mesh(mergeGeometries(heart), new THREE.MeshStandardMaterial({ color: 0x35471f, roughness: 1, envMapIntensity: 0.25 })));
    hearts.castShadow = !LOW; hearts.receiveShadow = false;
    const leafGeo = cardGeometry(1, 1, 1, -0.42), nrm = new THREE.Vector3(), q2 = new THREE.Quaternion(), nA = new Float32Array(cards.length * 3);
    const sprigs = instances(leafGeo, plantMaterial(sprigTexture(), { cols: 2, cut: 0.4, roughness: 0.82 }), cards.length, (o, i) => {
      const [x, y, z, rx, ry, rz, size, blossom, shade] = cards[i];
      const v = 1 - 1.72 * Math.pow(Math.random(), 1.12), th = _rand(0, 6.283), h = Math.sqrt(1 - v * v); nrm.set(h * Math.cos(th), v, h * Math.sin(th));
      const d = _rand(0.74, 0.98);
      o.p.set(x + nrm.x * rx * d, y + nrm.y * ry * d, z + nrm.z * rz * d);
      nA.set([nrm.x, nrm.y * 0.8 + 0.45, nrm.z], i * 3);
      // The sprig grows outward and up, its face turned part-way to the sun.
      o.q.setFromUnitVectors(_up, q2.identity() && nrm.multiplyScalar(0.8).add(_snV0.set(_rand(-0.4, 0.4), 0.55, _rand(-0.4, 0.4))).normalize());
      o.q.multiply(q2.setFromAxisAngle(_up, _rand(0, 6.283)));
      const sc = size * _rand(0.8, 1.25); o.s.set(sc, sc, sc);
      const low = (0.66 + 0.34 * _spSS(-0.6, 0.6, v)) * shade * _rand(0.9, 1.1);
      o.c.setRGB(low * _rand(0.95, 1.12), low, low * _rand(0.82, 0.98)); o.col = Math.random() < blossom ? 1 : 0;
    }, { cols: 2 });
    // Outward normals, per card (the instance's own turn must not touch them).
    leafGeo.setAttribute("aN", new THREE.InstancedBufferAttribute(nA, 3));
    const obc = sprigs.material.onBeforeCompile;
    sprigs.material.onBeforeCompile = (sh) => { obc(sh); sh.vertexShader = "attribute vec3 aN;\n" + sh.vertexShader.replace("#include <defaultnormal_vertex>", "vec3 transformedNormal = normalMatrix * normalize(aN);"); };
    sprigs.material.customProgramCacheKey = () => "sprig";
    sprigs.castShadow = !LOW; dress(sprigs);
  }

  // ---- The ground ---- one mesh: turf, and a worn earth path whose edge is
  // eaten into by the grass (both textures decide where one gives way to the
  // other), with the damp shade that sits under everything standing on it.
  {
    const FLOOR_W = 84, NG = LOW ? 48 : 72;
    const grassMaps = makeGrassMaps(), earthMaps = makeEarthMaps();
    for (const m of [grassMaps, earthMaps]) for (const k in m) if (m[k]) m[k].repeat.set(FLOOR_W / 3.4, FLOOR_W / 3.4);
    const floorGeo = new THREE.PlaneGeometry(FLOOR_W, FLOOR_W, NG, NG).rotateX(-Math.PI / 2);
    { const pos = floorGeo.attributes.position; for (let i = 0; i < pos.count; i++) pos.setY(i, groundY(pos.getX(i), pos.getZ(i))); floorGeo.computeVertexNormals(); }
    // Contact shade, painted from above over the 26 m that matter.
    const SH = 26, C0 = { x: 0, z: -3 }, px = LOW ? 256 : 512;
    const shade = new THREE.CanvasTexture(_canvas(px, px, (g) => {
      g.fillStyle = "#000"; g.fillRect(0, 0, px, px);
      const k = px / SH, blob = (x, z, r, a, hard = 0.4) => { const cx = (x - C0.x + SH / 2) * k, cz = (z - C0.z + SH / 2) * k, q = g.createRadialGradient(cx, cz, r * k * hard, cx, cz, r * k); q.addColorStop(0, `rgba(255,0,0,${a})`); q.addColorStop(1, "rgba(255,0,0,0)"); g.fillStyle = q; g.beginPath(); g.arc(cx, cz, r * k, 0, 6.29); g.fill(); };
      blob(0, _snakeZ, 2.15, 0.85, 0.66);
      const sg = logSeg(); for (let i = 0; i <= 16; i++) blob(sg.ax + (sg.bx - sg.ax) * i / 16, sg.az + (sg.bz - sg.az) * i / 16, 0.72, 0.34, 0.2);
      for (const [x, , z] of BUSHES) blob(x, z, 1.35, 0.8, 0.3);
      for (const [x, z, r] of HEDGE) blob(x, z, 1.7 * r, 0.8, 0.3);
      blob(LAMP.x, LAMP.z, 0.62, 0.8, 0.45); blob(OAK.x, OAK.z, 4.2, 0.5, 0.1);
      // Trodden, darker earth where feet stop at the rock (blue channel: bare).
      g.globalCompositeOperation = "lighter";
      const bare = (x, z, r, a) => { const cx = (x - C0.x + SH / 2) * k, cz = (z - C0.z + SH / 2) * k, q = g.createRadialGradient(cx, cz, 0, cx, cz, r * k); q.addColorStop(0, `rgba(0,0,255,${a})`); q.addColorStop(1, "rgba(0,0,255,0)"); g.fillStyle = q; g.fillRect(cx - r * k, cz - r * k, r * 2 * k, r * 2 * k); };
      bare(0, _snakeZ, 2.5, 0.75); bare(LAMP.x, LAMP.z, 0.9, 0.5);
    }));
    const mat = new THREE.MeshStandardMaterial({ map: grassMaps.albedo, normalMap: LOW ? null : earthMaps.normal, roughness: 0.96, envMapIntensity: 0.3 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uEarth = { value: earthMaps.albedo }; sh.uniforms.uShade = { value: shade };
      sh.vertexShader = "varying vec3 vWp;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = "varying vec3 vWp;\nuniform sampler2D uEarth;\nuniform sampler2D uShade;\n" + sh.fragmentShader
        .replace("#include <map_fragment>", `
        vec3 gA = texture2D(map, vMapUv).rgb, gB = texture2D(map, vMapUv.yx * 0.23 + 0.37).rgb, eA = texture2D(uEarth, vMapUv * 1.9).rgb, eB = texture2D(uEarth, vMapUv.yx * 0.31).rgb, eC = texture2D(uEarth, vMapUv * 6.3 + 0.21).rgb;
        vec4 shd = texture2D(uShade, vec2((vWp.x - ${C0.x.toFixed(1)}) / ${SH.toFixed(1)} + 0.5, 0.5 - (vWp.z - ${C0.z.toFixed(1)}) / ${SH.toFixed(1)}));
        float px = vWp.x - 0.7 * sin(-vWp.z * 0.28), macro = sin(vWp.x * 0.42 + 1.3) * cos(vWp.z * 0.35 - 0.4) * 0.5 + sin(vWp.x * 0.13 - vWp.z * 0.17) * 0.5;
        float ragged = (gB.g - 0.165) * 2.6 + (gA.g - 0.165) * 1.1 + 0.10 * sin(vWp.z * 2.3) + 0.07 * sin(vWp.z * 5.1 + 1.0);
        float bareK = max(1.0 - smoothstep(0.86, 1.36, abs(px) + ragged * 0.9), smoothstep(0.24, 0.62, shd.b - ragged * 0.5));
        vec3 turf = mix(gA, gB, 0.42) * mix(vec3(0.90, 0.74, 0.66), vec3(1.42, 0.92, 0.92), smoothstep(-0.7, 0.8, macro));
        vec3 soil = mix(eA, eB, 0.4) * vec3(1.10, 1.10, 1.08) * (0.92 + 0.16 * smoothstep(0.5, 0.0, abs(px))) * (0.62 + 0.38 * eC.g / 0.16);
        diffuseColor.rgb *= mix(turf, soil, bareK) * (1.0 - 0.62 * shd.r);`);
    };
    mat.customProgramCacheKey = () => "snakeGround";
    if (mat.normalMap) mat.normalScale.set(0.28, 0.28);
    const floor = dress(new THREE.Mesh(floorGeo, mat)); floor.receiveShadow = true;
    shellPieces.push({ material: { map: earthMaps.albedo, shade, rough: earthMaps.roughness, gr: grassMaps.roughness, gn: grassMaps.normal } });
  }

  // ---- What grows ----
  const grassWind = { value: 0 };
  {
    // Blades: thick near the path and the rock, where you stand and look down.
    const near = instances(bladeClump(LOW ? 20 : 30, LOW ? 2 : 3, 0.27), plantMaterial(null, { wind: grassWind, sway: 0.05, vertexColors: true }), tier(1500, 900, 520), (o, k) => {
      let x, z;
      if (k < tier(190, 130, 80)) { const a = _rand(0, 6.283), r = _rand(1.5, 2.3); x = Math.cos(a) * r; z = _snakeZ + Math.sin(a) * r; }               // round the slab
      else if (k % 3 === 0) { z = _rand(_snakeZ - 7, 5.5); x = pathX(z) + (Math.random() < 0.5 ? -1 : 1) * _rand(0.98, 1.7); }                         // the path's edge
      else { const r = 7.5 * Math.sqrt(Math.random()); const a = _rand(0, 6.283); x = Math.cos(a) * r * 1.15; z = (_snakeZ + 3) / 2 - 0.5 + Math.sin(a) * r * 1.1; }
      if (!turf(x, z)) return false;
      o.p.set(x, groundY(x, z) - 0.01, z); o.q.setFromAxisAngle(_up, _rand(0, 6.283));
      const s = _rand(0.75, 1.3); o.s.set(s, s * _rand(0.75, 1.25), s);
      const t = _rand(0.9, 1.15); o.c.setRGB(t * _rand(0.95, 1.18), t, t * _rand(0.8, 1));
    });
    dress(near);
    // Taller seeding grass and flowers, thinning into the distance.
    const far = tier(1500, 850, 420), blooms = tier(230, 150, 80);
    const plants = instances(cardGeometry(0.62, 0.62, 2), plantMaterial(plantTexture(), { cols: PLANTS, wind: grassWind }), far + blooms, (o, k) => {
      const bloom = k < blooms;
      let x, z;
      if (bloom) { const patch = k % 9, a = patch * 2.399 + 0.6, r = 2.6 + (patch % 4) * 1.5; x = Math.cos(a) * r + _rand(-0.8, 0.8); z = _snakeZ * 0.5 + 0.6 + Math.sin(a) * r * 1.3 + _rand(-0.8, 0.8); o.col = 1 + patch % 3; }
      else { const r = 2.0 + Math.pow(Math.random(), 1.2) * 22, a = _rand(0, 6.283); x = Math.cos(a) * r; z = _snakeZ * 0.5 + Math.sin(a) * r; o.col = 0; }
      if (!turf(x, z) || (bloom && !freeSpot(x, z, -0.1))) return false;
      const d = Math.hypot(x, z), s = (bloom ? _rand(0.55, 0.85) : _rand(0.6, 1.15)) * (1 + 0.02 * d);
      o.p.set(x, groundY(x, z) - 0.02, z); o.q.setFromAxisAngle(_up, _rand(0, 3.14)); o.s.set(s, s, s);
      const t = _rand(0.92, 1.15); o.c.setRGB(t, t, t * 0.96);
    }, { cols: PLANTS });
    dress(plants);
    // Pebbles kicked to the sides of the path and gathered at the slab's foot.
    const peb = new THREE.IcosahedronGeometry(1, 1); { const pos = peb.attributes.position, nr = peb.attributes.normal; for (let j = 0; j < pos.count; j++) nr.setXYZ(j, pos.getX(j), pos.getY(j), pos.getZ(j)); }
    const pebbles = instances(peb, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, envMapIntensity: 0.3 }), tier(260, 170, 90), (o, k) => {
      let x, z;
      if (k % 3 === 0) { const a = _rand(0, 6.283), r = _rand(1.5, 2.05); x = Math.cos(a) * r; z = _snakeZ + Math.sin(a) * r; if (rockLiftAt(x, z) > 0) return false; }
      else { z = _rand(_snakeZ - 6, 5); x = pathX(z) + (Math.random() < 0.5 ? -1 : 1) * _rand(0.35, 1.15); if (Math.hypot(x, z - _snakeZ) < 1.75) return false; }
      const s = 0.010 + 0.026 * Math.pow(Math.random(), 2.4);
      o.p.set(x, -1 + s * 0.2, z); o.q.setFromAxisAngle(_up, _rand(0, 6.283)); o.s.set(s * _rand(0.9, 1.5), s * _rand(0.5, 0.8), s);
      const t = _rand(0.10, 0.26); o.c.setRGB(t * 1.08, t, t * 0.84);
    });
    dress(pebbles);
    // Trees on the rises: copses with sky between them, open where the path goes.
    const trees = instances(cardGeometry(1, 1, 1, -0.03), plantMaterial(treeTexture(), { cols: 3, cut: 0.45, roughness: 1, envMapIntensity: 0.15 }), tier(130, 110, 80), (o, k) => {
      const copse = k % 11, near2 = k % 5 === 0, a = copse * 0.5712 + 0.24 + _rand(-0.17, 0.17), r = near2 ? _rand(17, 24) : _rand(26, 36);
      const x = Math.cos(a) * r, z = -3 + Math.sin(a) * r;
      if (Math.abs(x - pathX(z)) < (near2 ? 4 : 1.6) || Math.hypot(x - OAK.x, z - OAK.z) < 5) return false;
      const h = (near2 ? _rand(4.2, 6.6) : _rand(3.6, 6.2)); o.col = Math.random() < 0.18 ? 1 : Math.random() < 0.5 ? 0 : 2;
      o.p.set(x, groundY(x, z) - 0.1, z); o.q.setFromAxisAngle(_up, Math.atan2(-x, -3 - z)); o.s.set(h * (Math.random() < 0.5 ? 1 : 0.92), o.col === 2 ? h * 0.8 : h, h);
      const t = _rand(1.25, 1.65); o.c.setRGB(t * _rand(0.98, 1.12), t, t * 0.86);
    }, { cols: 3 });
    trees.receiveShadow = false; trees.frustumCulled = false; dress(trees);
  }

  // (The clearing's breeze, insects and birds come from the realm's palette —
  // PhobiaAudio.startEnvironment — by this visit's hour and weather.)

  // Snake — real rigged GLTF (Quaternius "Easy Enemies", CC0), replacing the
  // old procedural tube. It lies along the path; the model animates a constant
  // slither in idle. `size` drives both distance and the snake length.
  const distance = 9 - size * 8;
  // Sized by BODY LENGTH, snout to tail tip along the centreline: a grass
  // snake of 1.32 m on the first rung to 1.60 m on the last. (It used to be
  // sized by its reared height, 0.61–1.05 m — the clips' upright cobra.) The
  // pack's bind pose is ~1.9× longer than it is tall; the spine measures the
  // real centreline in onReady and corrects the scale exactly.
  const SNAKE_LEN = 1.25 + size * 0.35;
  const snake = buildCreature(CREATURE_MODELS.snake, {
    targetSize: SNAKE_LEN / 1.9,
    axis: "y",
    coat: coatFor("snake", SNAKE_COATS),
  });
  // Lying somewhere else on the path each visit. Radial distance is the rung's.
  snake.position.set(V.range(-1.1, 1.1), -1, -distance + V.range(-0.35, 0.35));
  if (segDist(snake.position.x, snake.position.z, logSeg()) < LOG_R + 0.5) snake.position.x = Math.abs(snake.position.x);
  let moodChipOff = null;   // the mood is named in the coach card's footer
  // Head anchor near the raised head, for the hand-extend proximity check.
  const headAnchor = new THREE.Group();
  snake.add(headAnchor);
  snake.userData.onReady = () => {
    try {
      const pp = snake.userData.parts;
      pp.play("Idle");
      headAnchor.position.set(0, pp.height * 0.78, pp.span * 0.18);
      // "Head" for every look-at, hand-sniff anchor, strike clamp and threat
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
        const spn = snakeCtl.ctrl.initSpine(SNAKE_LEN);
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
  const snakeCtl = {
    state: "bask",
    stateT: 0,
    baskDur: 3.0 + Math.random() * 4.0,
    // facing, radians (+Z forward like the spider). It lies at an angle to
    // the path, so you first see it side-on, the S of its body — not end-on.
    heading: (V.range(0, 1) < 0.5 ? -1 : 1) * V.range(0.7, 1.7),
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
    sniffing: false,
    ctrl: null,           // the SnakeController (Package B)
  };
  snakeCtl.ctrl = new SnakeController(snake, scene, camera);
  snake.userData.ctrl = snakeCtl.ctrl;   // observability for scene-verification hooks
  // QA handle: the brain + a state setter, for harnesses that measure a pose per state.
  snake.userData.qa = { ctl: snakeCtl, enter: (s) => snakeEnter(s, snakesControls) };
  const SNAKE_BOUNDS = { minX: -3.4, maxX: 3.4, minZ: -9.3, maxZ: 1.2 };
  // ---- Creature readout (trust-hud pattern; see the spider's) ----
  // The five states + the strike phases were all machine and no window: a
  // rear-up read as "attack incoming" when it is a WARNING that passes, and
  // the approach-speed gate — the scene's whole lesson — was invisible.
  // Retired: the coach (below) asks the player to read the snake instead.
  let snHudEl = null, snHudPhrase = "", snHudDwell = 0;
  function snakePhrase() {
    const sp = snakeCtl.strikePhase;
    if (sp === "telegraph") return t("sn.telegraph", "Drawn back — the warning is loud now. Step back slowly.");
    if (sp === "lunge")     return t("sn.lunge", "A strike at the air — range display, and it ends here.");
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
  const SN_COLL_AT = [0.1, 0.3, 0.5, 0.7, 0.88];
  const SN_COLL = SN_COLL_AT.map((f) => ({ x: 0, z: 0, r: f < 0.2 ? 0.16 : 0.13 }));
  let prevPlayerDist = null, approachSpeed = 0;  // radial m/s toward the snake
  let prevPlayerPos = null;                      // last player XZ (own-velocity approach calc)
  let arousalFloor = 0, engageDur = 0;           // honest-credit state
  let completionBeatDone = false;
  let retreatPraised = false, holdPraised = false;
  const _snkV1 = new THREE.Vector3();
  const _snkHead = new THREE.Vector3();
  const _snkPalm = new THREE.Vector3();
  const _snkHead2 = new THREE.Vector3();

  // The hold-completion fanfare must never fire mid-strike (apex rung).
  window.__holdCelebrationGate = () =>
    intensity !== "apex" || (snakeCtl.strikePhase === "none" && snakeCtl.state !== "defensive");

  // ---- The coach: the alarm, this trial's card, reading the snake ----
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
  // The skill star is something to do with this rung's snake, on the
  // hotbar: walk in and drop a leaf for it to taste, hold still while it
  // slides or crosses your path, hold out your hand while it rears and
  // watches. Never a retreat: "still" here means staying, not freezing away.
  const snSkill = [
    { id: "leafNear",   icon: "🍃", verb: "leaf",   text: window.t("dc.sn.gLeaf", "Walk in and drop a leaf near it — watch it taste the air") },
    { id: "stillSlide", icon: "🧘", verb: "still",  text: window.t("dc.sn.gStillSlide", "Hold still while it slides — 3 s, close by") },
    { id: "stillCross", icon: "🧘", verb: "still",  text: window.t("dc.sn.gStillCross", "Hold still on the path while it crosses") },
    { id: "handWatch",  icon: "✋", verb: "extend", text: window.t("dc.sn.gHand", "Hold your hand out while it rears and watches you") },
    { id: "slowHeld",   icon: "🐢", text: window.t("dc.sn.gSlow", "Stay close — slowly, so it settles") },
  ][snRung];
  // Offered once the hold is met: one step further, never the rung's own star.
  const snDare = [
    { id: "flicks3",   icon: "👅", need: 3, text: window.t("dare.sn.flicks", "Move in close and spot 3 tongue flicks") },
    { id: "leafTaste", icon: "🍃", verb: "leaf",   text: window.t("dare.sn.leaf", "Drop a leaf and let it come to taste it") },
    { id: "handSmell", icon: "✋", verb: "extend", text: window.t("dare.sn.hand", "Hold out a hand and let it smell you") },
    { id: "stillNear", icon: "🧘", verb: "still",  text: window.t("dare.sn.still", "Go close, hold still and see what it does") },
    { id: "handSmell", icon: "✋", verb: "extend", text: window.t("dare.sn.hand5", "Offer the snake that hissed an open hand") },
  ][snRung];
  const leafTasted = () => { if (snDare.id === "leafTaste") snCoach.dareDone?.(); };
  const snCoach = makeCreatureCoach({
    dare: snDare,
    kit: creatureKit("snakes"),
    stage: document.getElementById("stage"),
    levelIdx, intensity, dogName: window.t("coach.sn.name", "the snake"), title: window.t("creature.snake", "Grass snake"),
    inZoneDist: snZone, sizeMul: SN_COACH.sizeMul, tau: SN_COACH.tau, hFloor: SN_COACH.hFloor,
    minHold: level.minHold || 12,
    coarse: IS_COARSE_POINTER,
    expect: (() => { const e = window.__pendingExpect; return (e && e.phobia === "snakes" && e.level === levelIdx) ? e : null; })(),
    goals: [
      snSkill,
      { id: "read", icon: "👁", need: snRung < 2 ? 2 : 3, text: window.t("dc.sn.gRead", "Read the snake's body language") },
      { id: "settle", icon: "〰", required: true, text: window.t("dc.gSettle", "Stay until your alarm settles") },
    ],
  });
  snCoach.setFoot(window.t("mood." + (temper.label || temper.id), "seems " + (temper.label || temper.id) + " today"));
  window.__coach = snCoach;
  let snLastDist = 99;
  if (window.PhobiaFear && window.PhobiaFear.setDirect) {
    window.PhobiaFear.setDirect(() => snCoach.target(), (s) => snCoach.pulse(s, "event", snLastDist));
  }
  window.__holdPolicy = snCoach.holdPolicy;
  let snOnScreen = false;
  function snSignal(id) {
    if (document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return false;
    return snCoach.signal(id, { onScreen: snOnScreen, dist: snLastDist });
  }
  function snPulse(strength, kind) { snCoach.pulse(strength, kind, snLastDist); }
  let snToward = 0, snPrevSX = null, snPrevSZ = 0, snPlayerSpeed = 0, snPrevPX = null, snPrevPZ = 0;
  let snRushed = false, snBackedOff = 0;   // rung 5: a rush voids "slowly" until you back off
  let snStillMoveT = 0, snCrossT = 0, snRearT = 0, snSlowT = 0, snDareT = 0, snDareN = 0, snDareTongue = -1, snCrossNear = false, snTonguePrev = -1, snBaskT = 0, snGlideT = 0;
  const _snV = new THREE.Vector3();

  function snakeClampToBounds(p) {
    p.x = Math.max(SNAKE_BOUNDS.minX, Math.min(SNAKE_BOUNDS.maxX, p.x));
    p.z = Math.max(SNAKE_BOUNDS.minZ, Math.min(SNAKE_BOUNDS.maxZ, p.z));
    return p;
  }
  // Set pieces are noCollide for the player's sake, but the snake has to go
  // AROUND them: wander and crossing targets used to be picked with no test,
  // so it slid straight through the log and could stop inside the bush.
  function snakePathClear(x0, z0, x1, z1) {
    const sg = logSeg();
    for (let k = 1; k <= 10; k++) {
      const x = x0 + (x1 - x0) * k / 10, z = z0 + (z1 - z0) * k / 10;
      if (segDist(x, z, sg) < LOG_R + 0.3) return false;
      for (const [bx, , bz] of BUSHES) if (Math.hypot(x - bx, z - bz) < 1.0) return false;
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
      const side = snake.position.x >= 0 ? -1 : 1;
      snakeCtl.crossing = true;
      return snakeClampToBounds({ x: side * (2.0 + Math.random() * 1.2), z: aheadZ });
    }
    snakeCtl.crossing = false;
    // Within the rung's home patch (homeRadius — "shifts in its patch" on
    // rung 2, and each temperament's roamMul): it was a fixed 5 × 4 m box.
    let t;
    if (B.homeRadius != null) {
      const a = Math.random() * Math.PI * 2, r = B.homeRadius * Math.sqrt(Math.random());
      t = snakeClampToBounds({ x: snakeHomeX + Math.cos(a) * r, z: baseSnakeZ + Math.sin(a) * r });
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
      snakeCtl.target = null;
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
        tgt = snakeClampToBounds({
          x: snake.position.x + (dx / d) * 2.6,
          z: snake.position.z + (dz / d) * 2.6,
        });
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
  // Per-frame brain + root motion. `sniffing` comes from the extend-hand
  // mechanic below — while the snake is investigating the hand it is engaged,
  // so it neither retreats nor wanders off.
  function snakeUpdate(t, dtN, controls, sniffing) {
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
      else if (!B.still && snakeCtl.stateT > snakeCtl.baskDur) snakeEnter("wander", controls);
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
            snCoach.note("leafTaste"); leafTasted();
          }
          snakeCtl._leafErrand = false;
          snakeEnter("bask", controls);
        }
      }
    } else if (snakeCtl.state === "watch") {
      if (sniffing) {
        // Engaged with the offered hand — hold position, stay reared.
      } else if (stillness > (B.retreatStill ?? 0.3) && !(snakeCtl._retreatCooldown > 0)) snakeEnter("retreat", controls);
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
      if (d < 0.35 || snakeCtl.stateT > 8) snakeEnter("bask", controls);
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
          snakeCtl.heading += Math.max(-6 * dtN, Math.min(6 * dtN, dh));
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
          if (!holdPraised && window.PhobiaVoice) { holdPraised = true; window.PhobiaVoice.speak(window.t("sc.n.struck", "It struck, and stopped. Nothing reached you. That is the fear, not the danger."), { audible: true, praise: true }); }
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
        && !sniffing && (t - snakeCtl.lastWarnHiss) > (B.warnHissEvery ?? 9)) {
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
      snakeCtl.heading += Math.max(-turnRate * dtN, Math.min(turnRate * dtN, dh));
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
        if (towardP > 0) { desiredSpeed = 0; blocked = true; }
      }
      // How long it has stood blocked at your feet (the wander branch reads it).
      snakeCtl._blockedT = blocked ? (snakeCtl._blockedT || 0) + dtN : 0;
    } else if (snakeCtl.state === "watch" && controls) {
      // Rotate the reared body toward the player — slowly; menace is patient.
      const desired = Math.atan2(controls.position.x - snake.position.x, controls.position.z - snake.position.z);
      let dh = desired - snakeCtl.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      snakeCtl.heading += Math.max(-0.9 * dtN, Math.min(0.9 * dtN, dh));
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

    // --- Head anchor follows the actual head bone (the hand-sniff target) ---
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
    let rearAmt = (st === "watch" || st === "defensive" || snakeCtl.striking) ? (0.6 + 0.4 * size) : (sniffing ? 0.5 : 0);
    // Watching from out past rearDist is a low, alert posture; it lifts fully
    // only when you come within rearDist (the key was never read, so rungs 4–5
    // reared at watchDist, 3.4 / 3.6 m, instead of 2.6 / 3.0 m).
    if (st === "watch" && B.rearDist != null && playerDist > B.rearDist && !sniffing) rearAmt *= 0.35;
    // Strike recoil visibly RE-COILS: the rear collapses 0.9→0.4 across the
    // beat, so the forebody gathers back before the retreat slither.
    if (snakeCtl.strikePhase === "recoil") rearAmt = 0.9 - 0.5 * Math.min(1, snakeCtl.strikeT / 0.35);
    snakeCtl.ctrl.setRear(B.rear === false ? Math.min(rearAmt, sniffing ? 0.5 : 0) : rearAmt);
    // The basking rock stands 9 cm proud of the grass — ride the belly up onto
    // the slab near its centre and ease back off while wandering (fed into the
    // controller's single absolute y-write, never a second y path).
    { const rockD = Math.hypot(snake.position.x - rock.position.x, snake.position.z - rock.position.z);
      // The slab's top is 0.10 m above the grass (y −0.99 + 0.18/2), flat
      // out to r 1.4 and meeting the grass at ~1.5. The lift was 0.09 and full
      // only inside r 1.1, so a coiled snake near the rim sat 3–5 cm INTO the
      // stone (measured). The root is one point on a coil ~1 m across, so the
      // ramp still eases over the rim rather than stepping at it.
      snakeCtl.ctrl.surfY = rockD < 1.55 ? 0.10 * clamp01((1.55 - rockD) / 0.35) : 0; }
    snakeCtl.ctrl.setJaw(snakeCtl.jawTarget || 0);
    snakeCtl.ctrl._tongueFast = sniffing || st === "watch" || snakeCtl.striking;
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
      palmDist: snakeCtl._palmDist != null ? +snakeCtl._palmDist.toFixed(2) : null,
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

  // ----- Extend hand (real human action with a calm snake) -----
  // The user can press-and-hold to slowly extend a hand toward the snake.
  // While the hand is close to the snake's head, the snake's tongue flicks
  // faster (sniffing — this is real snake behaviour) and after a few seconds
  // a "calm meeting" trust meter fills. Releasing the button retracts the
  // hand. The user has full agency.
  let extendHeld = false;
  let extension = 0;         // 0 = retracted near camera, 1 = fully extended
  let extensionTarget = 0;
  let sniffT = 0;            // builds while the hand is near the snake's head
  let sniffMet = false;      // becomes true once sniffT reaches threshold
  let _lastSniffFlick = 0;   // throttles the sniff tongue-flick request
  // The hand is the shared first-person Hands rig (`hands` below), driven by
  // setReachTarget toward the snake — the same arm that pets the dog. This
  // scene used to pin its own hand to the camera and slide it straight down
  // the view axis: seen exactly end-on it was a pale egg at screen centre,
  // and at rest a fist on the bottom edge. The rig brings an arm in from the
  // lower right with the back of the hand up, stops at a real arm's length,
  // and is out of frame when the button isn't held.
  const _snkReachL = new THREE.Vector3();
  const _snkReachW = new THREE.Vector3();
  const _snkUp = new THREE.Vector3(0, 1, 0);
  const _snkFingers = new THREE.Vector3(0, 0, -1);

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
    const extendBtn = bar.querySelector('[data-cmd="extend"]');
    if (extendBtn) {
      const press = (e) => {
        e.stopPropagation();
        clearTimeout(latch); downAt = performance.now();
        extendHeld = true;
        extensionTarget = 1;
        extendBtn.classList.add("pressed");
      };
      let downAt = 0, latch = 0;
      const off = () => {
        extendHeld = false;
        extensionTarget = 0;
        extendBtn.classList.remove("pressed");
      };
      const release = () => { if (!extendHeld) return; clearTimeout(latch); if (performance.now() - downAt < 400) latch = setTimeout(off, 4000); else off(); };
      extendBtn.addEventListener("pointerdown", press);
      extendBtn.addEventListener("pointerup", release);
      extendBtn.addEventListener("pointerleave", release);
      extendBtn.addEventListener("pointercancel", release);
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
      initialPos: [0, 0.62, 4.0],
      initialYaw: 0,
      initialPitch: snakePitch * 0.4,
      // The player may follow as far as the snake may go (less a metre): on
      // the close rungs the limit was the snake's SPAWN distance, so a snake
      // that retreated left you at an invisible wall with the hold paused
      // and no way back within range. The snake's own guard keeps the gap.
      bounds: { minX: -3, maxX: 3, minZ: Math.min(-distance + 1.0, SNAKE_BOUNDS.minZ + 3.0), maxZ: 5 },
      runSpeed: 2.05,
      speed: 1.2,
      lookSpeed: 0.0035,
      // Snake phobia is intimate — first-person locked (the hand-extend gesture
      // + DOM command bar rule out pointer lock / third-person). Fear-gait +
      // look-smoothing still apply; fear-gait's approach-slow reinforces the
      // scene's whole lesson: don't rush the snake.
      cameraModeLocked: "fp",
      lookSmoothing: 10,
      fearGait: true,
    },
    // The shared first-person hands: the "extend hand" verb drives the right
    // one with setReachTarget (see the extend-hand block in update).
    hands: { skinColor: 0xd4a07a, sleeveColor: 0x2c9d96 },
    bloom: { strength: 0.24, threshold: 0.95 },
    fearGradePass: true,
    cameraFar: 45,
    messageQueue: true,
    surface: "grass",   // outdoor path with grass + dirt
    groundY: -1,        // feet + eye line anchored to the path
    lantern: { x: LAMP.x, y: LAMP.y, z: LAMP.z, mount: "ground", ry: 0.5, scale: 1.1, maxI: 1.1 },
    update(t, controls, dt) {
      if (controls) snakesControls = controls;
      // Small no-overlap collider around the coiled snake — you can still get
      // close enough to extend a hand, just can't walk through it.
      if (controls && controls.setObstacles) {
        const spn = snakeCtl.ctrl && snakeCtl.ctrl._spine;
        if (spn && spn.ok && spn._B) {
          // Lying, it's a body 1.2–1.5 m long: one small circle per stretch.
          for (let i = 0; i < SN_COLL.length; i++) {
            spn.bodyPoint(SN_COLL_AT[i], _snkV1);
            SN_COLL[i].x = _snkV1.x; SN_COLL[i].z = _snkV1.z;
          }
          controls.setObstacles(SN_COLL);
        } else controls.setObstacles([{ x: snake.position.x, z: snake.position.z, r: 0.35 }]);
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
        const engaged = distS < (B.inZoneDist ?? 3.2) || snakeCtl.sniffing || snakeCtl.state === "watch" || (intensity === "apex" && yawAlign > 0.35);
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
          // The renderer's CSS size, not the canvas's clientWidth: reading
          // layout here forced a synchronous reflow every frame.
          if (active && active.renderer) active.renderer.getSize(_coachSize); else _coachSize.set(0, 0);
          const sw = _coachSize.x, shh = _coachSize.y;
          const ax = _snV.z < 1 ? (_snV.x + 1) / 2 * sw : null;
          const ay = _snV.z < 1 ? (1 - _snV.y) / 2 * shh - 30 : null;
          const facing = (Math.sin(snakeCtl.heading) * dxs + Math.cos(snakeCtl.heading) * dzs) / (distS || 1) > 0.8;
          snCoach.update(dtN, {
            dist: distS, gaze: gazeAlign, dogToward: snToward,
            px: CP.x, pz: CP.z, dogX: SP.x, dogZ: SP.z,
            onScreen: snOnScreen, dogGazing: facing && snakeCtl.state === "watch", trust: null,
            anchorX: ax, anchorY: ay, stageW: sw, stageH: shh,
            // Its whole body on screen (not just the head), for the read card to avoid.
            anchorBox: snCoach.screenBox(snake, camera, sw, shh),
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
          // (Rung 1's leaf star lands where the leaf does.)
          const holdingStill = stillHeld && !(controls && controls.moving);
          if (snRung === 1) { if (holdingStill && st === "wander" && inZone) snStillMoveT += dtN; if (snStillMoveT > 3) snCoach.goalDone("stillSlide"); }
          if (snRung === 2) { if (holdingStill && snakeCtl.crossing && st === "wander" && inZone) snCrossT += dtN; if (snCrossT > 2) snCoach.goalDone("stillCross"); }
          if (snRung === 3) { if (extendHeld && extension > 0.5 && st === "watch" && distS < (B.rearDist ?? 2.6) + 0.3) snRearT += dtN; if (snRearT > 3) snCoach.goalDone("handWatch"); }
          if (snRung === 4) {
            // "Slowly" is the star: close AND not closing in fast (a rush
            // stops the clock; a strike display resets it).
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
            else if (distS < (B.strikeDist ?? 1.45) + 0.8 && approachSpeed < 0.3) snSlowT += dtN;
            if (snSlowT > 8) snCoach.goalDone("slowHeld");
          }
        }

        // Diegetic completion beat: once the hold is earned, the snake settles
        // for good (no more strikes) — the disconfirming evidence, staged.
        if (window.__rungHoldComplete && !completionBeatDone) {
          if (snCoach.everSettled) snCoach.goalDone("settle");
          completionBeatDone = true;
          sniffT = 0; sniffMet = false;      // the dare's hand is a fresh one
          snakeCtl.defenseCooldown = Infinity;
          // If the hold completes mid-strike, the strike branch that clears these
          // stops running the moment we leave "defensive" — reset them here or the
          // snake settles with its mouth locked open / striking flag stuck true.
          snakeCtl.strikePhase = "none"; snakeCtl.striking = false; snakeCtl.jawTarget = 0;
          if (snakeCtl.state !== "retreat") snakeEnter(intensity === "apex" && distS < 3 ? "retreat" : "bask", controls);
          if (window.PhobiaFX && window.PhobiaFX.contextPrompt) window.PhobiaFX.contextPrompt(window.t("sc.n.settled", "It settled. You held your ground and it stood down."), 4500);
        }
        if (snCoach.dareOpen) {
          const tt = snakeCtl.ctrl ? snakeCtl.ctrl._tongueT : -1;
          if (snDare.id === "flicks3" && tt >= 0 && snDareTongue < 0 && distS < 2.6 && snOnScreen) snCoach.dareCount(++snDareN);
          snDareTongue = tt;
          // Begun up close; it may well slip away from someone this still.
          if (snDare.id === "stillNear") { snDareT = stillHeld && !(controls && controls.moving) && (snDareT > 0 || distS < 1.9) ? snDareT + dtN : 0; if (snDareT > 5) snCoach.dareDone(); }
        }
      }
      // ---- Fear grade the daylight (subtle — it stays a sunny clearing) ----
      {
        const fear01 = (window.PhobiaFear && window.PhobiaFear.get) ? clamp01(window.PhobiaFear.get() / 100) : 0;
        const target = fear01 * (window.__rungHoldComplete ? 0.35 : 1);
        _fearGrade += (target - _fearGrade) * Math.min(1, dtN * 2.5);
        const g = _fearGrade;
        sun.intensity = lightBase.sunI * (1 - g * 0.18);
        sun.color.setHex(lightBase.sunC).lerp(_coolSun, g * 0.30);
        hemi.intensity = lightBase.hemiI * (1 - g * 0.35);
        groundGlow.intensity = lightBase.glowI * (1 - g * 0.30);
        if (skyDome) skyDome.material.color.setScalar(SKY_GAIN * (1 - g * 0.22));
        if (scene.fog) scene.fog.color.copy(fogBase).lerp(_chargeBg, g * 0.25);
        scene.background.setHex(mood.bg).lerp(_chargeBg, g * 0.35);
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
          sceneTimers.push(setTimeout(() => { try { snakeCtl.ctrl.requestTongueFlick(true); snSignal("flick"); if (!goes) leafTasted(); } catch {} }, 900));
          // Rung 1's star: you walked in close enough to give it something to read.
          if (snRung === 0 && snCoach.engaged) snCoach.goalDone("leafNear");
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

      // ---- Extend hand mechanic ----
      // Slowly ease extension toward the target (slow on the way out — the
      // snake is sensitive to fast movement; quicker on the way back).
      const extKEase = extensionTarget > extension ? 2.5 : 5.0;
      extension += (extensionTarget - extension) * Math.min(1, dtN * extKEase);
      // The hand goes out toward the snake's head from the right shoulder:
      // 0.30 m as it comes up, 0.55 m (a comfortable reach) at full
      // extension. The aim is held inside the lower-right of the view, so
      // you always see your own hand go out, wherever you're looking.
      headAnchor.getWorldPosition(_snkHead2);
      const hh = active && active.hands;
      if (hh && hh.setReachTarget && hh.right) {
        if (extendHeld || extension > 0.04) {
          camera.updateWorldMatrix(true, false);
          const L = _snkReachL.copy(_snkHead2);
          camera.worldToLocal(L);
          // Direction from the shoulder (camera-local), kept forward.
          L.x -= 0.17; L.y += 0.22; L.z += 0.02;
          if (L.z > -0.2) L.z = -0.2;
          L.normalize();
          const reach = 0.30 + 0.25 * extension;
          L.multiplyScalar(reach);
          L.x += 0.17; L.y -= 0.22; L.z -= 0.02;
          const halfH = Math.abs(L.z) * Math.tan((camera.fov * Math.PI / 180) / 2);
          const halfW = halfH * (camera.aspect || 1);
          L.x = Math.max(Math.min(0.02, halfW * 0.2), Math.min(Math.min(0.20, halfW * 0.62), L.x));
          L.y = Math.max(-halfH * 0.70, Math.min(-halfH * 0.18, L.y));
          _snkReachW.copy(L);
          camera.localToWorld(_snkReachW);
          // Back of the hand toward you, fingers loosely open and a little
          // raised: offered to be smelled. (Laid dead flat along the reach it
          // was seen edge-on — a hook, not a hand.) Held in the air: it never
          // counts as touching anything.
          _snkFingers.set(-0.42, 0.38, -0.82).normalize().transformDirection(camera.matrixWorld);
          _snkUp.set(-0.10, 0.80, 0.55).normalize().transformDirection(camera.matrixWorld);
          hh.setReachTarget(_snkReachW, { hand: "right", grip: "flat", normal: _snkUp, fingers: _snkFingers, maxReach: 0.72, curl: 0, palm: true, contact: false });
          (controls?.cameraMode === "tp" && active.body ? active.body : hh).palmPoint(_snkPalm);
        } else {
          if (hh._reach) hh.clearReachTarget();
          (controls?.cameraMode === "tp" && active.body ? active.body : hh).palmPoint(_snkPalm);
        }
      } else {
        // Third person / no rig: an arm's length ahead of the eye.
        _snkPalm.set(0.1, -0.2, -0.3 - extension * 0.35);
        camera.localToWorld(_snkPalm);
      }
      // A lying snake's head is a long reach below an outstretched palm (a
      // hand held out while looking down gains little ground): scent drifts
      // down to it, so the vertical gap counts for a third, and it tastes
      // the hand from a little further than the old 0.9 m it had reared to.
      const headWorldDist = Math.hypot(_snkPalm.x - _snkHead2.x, (_snkPalm.y - _snkHead2.y) * 0.35, _snkPalm.z - _snkHead2.z);
      // Sniff trust builds when the palm is near the snake's head AND the
      // user is holding the extend button (active gesture, not by accident).
      // Decays slowly otherwise.
      const sniffing = extendHeld && extension > 0.6 && headWorldDist < 1.45 && !moving;
      snakeCtl._palmDist = headWorldDist;
      snakeCtl.sniffing = sniffing;   // published for the fear feed + tongue cadence
      if (sniffing) {
        sniffT = Math.min(1, sniffT + dtN * 0.30);
        // The snake visibly tongue-tastes the offered hand — the "it's
        // investigating, not attacking" beat that fills trust.
        if (snakeCtl.ctrl && t - _lastSniffFlick > 0.6) { _lastSniffFlick = t; snakeCtl.ctrl.requestTongueFlick(true); }
        if (sniffT >= 0.999 && !sniffMet) {
          sniffMet = true;
          if (snDare.id === "handSmell") snCoach.dareDone?.();
          if (window.PhobiaVoice) {
            window.PhobiaVoice.speak(window.t("sc.n.hand", "It met your hand. You stayed still. The fear is teachable."));
          }
        }
      } else {
        sniffT = Math.max(0, sniffT - dtN * 0.10);
      }

      // Drive the locomotion controller — behaviour states, root motion,
      // clip-rate sync, head tracking, slither rustle. The stillness retreat
      // and the "engaged while sniffing" rule both live inside it now.
      snakeUpdate(t, dtN, controls, sniffing);
      // Meadow life: grass blades sway on individual wind phases, a little
      // harder in the gusts (cheap — rotation only, no shader work).
      grassWind.value = t;
      // The sky is at infinity: the dome travels with your eye.
      if (skyDome && controls) skyDome.position.set(controls.position.x, controls.position.y, controls.position.z);
      // Drifting pollen.
      if (dustPoints && dustAttr) {
        for (let i = 0; i < dustData.length; i++) {
          const dd = dustData[i];
          dustPos[i * 3] += dd.vx * dtN + Math.sin(t + dd.phaseX) * 0.06 * dtN;   // was per-frame
          dustPos[i * 3 + 1] += dd.vy * dtN;
          dustPos[i * 3 + 2] += dd.vz * dtN + Math.cos(t + dd.phaseY) * 0.06 * dtN;
          if (dustPos[i * 3 + 1] < -0.95) spawnMote(i);
        }
        dustAttr.needsUpdate = true;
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
      // The sky dome shares the cached HDR (never dispose that); its PMREM is
      // this renderer's own.
      try { if (skyDome) { scene.remove(skyDome); skyDome.geometry.dispose(); skyDome.material.dispose(); skyDome = null; } } catch {}
      try { if (skyEnv) { if (scene.environment === skyEnv) scene.environment = null; skyEnv.dispose(); skyEnv = null; } } catch {}
      try { window.__lastTrialEvidence = Object.assign(snCoach.evidence(), { phobia: "snakes", level: levelIdx, ts: Date.now() }); } catch {}
      try { snCoach.dispose(); } catch {}
      try { if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(null); } catch {}
      try { if (window.__holdPolicy === snCoach.holdPolicy) window.__holdPolicy = null; } catch {}
      try { if (window.__coach === snCoach) window.__coach = null; } catch {}
      // Stop the moving slither rustle (it's a looping source, not a one-shot).
      try { if (slitherSound) { slitherSound.stop(); slitherSound = null; } } catch {}
      try { leaves.forEach((l) => scene.remove(l)); if (leafGeo) { leafGeo.dispose(); leafMat.map.dispose(); leafMat.dispose(); } } catch {}
      // Free the set-dressing (generated textures + materials).
      try {
        shellPieces.forEach(m => {
          scene.remove(m);
          if (m.geometry) m.geometry.dispose();
          if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => {
            if (!x) return;
            // Also dispose the material's generated CanvasTextures — some set-dressing
            // maps are uncached, so a fresh set leaks every mount, and the global
            // disposeObject walk can't reach them once removed from the graph here.
            for (const k in x) { const v = x[k]; if (v && v.isTexture) v.dispose(); }
            x.dispose && x.dispose();
          });
        });
      } catch {}
      try { if (active && active.hands && active.hands.clearReachTarget) active.hands.clearReachTarget(); } catch {}
    },
  };
}

export { setupSnakes };
