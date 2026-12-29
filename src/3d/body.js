// Body — the player's own skinned figure in a scene: foot-rocker gait, reach,
// posture, face, first / third-person views.

import * as THREE from "three";
import { QUALITY, IS_LOW_POWER, disposeObject } from "./renderer.js";
import { active } from "./live.js";
import { _hsat, _sstep, _wob, _GAIT, _curve, _solePitch, _toePitch, _soleLow, _rockZ, _armSwing, _swingWay, _legReach, WRIST_REST_FOLD, BODY_TYPES_3D } from "./human-base.js";
import { aimHand, newAim, holdAt, ease } from "./grip.js";
import { ANKLE_Y, KNEE_Y, HIP_Y, WAIST_Y, NECK_Y, CHEST_TOP_Y, SHOULDER_HALF, buildHumanRig, placeLeg, makePrivateRig, applyPrivateRig, makeContactShadow } from "./human-rig.js";

// ---------- First-person body (world-anchored) ----------
// A full visible body added to the SCENE (not the camera). Each frame the body
// follows the camera's xz position + yaw, but NOT its pitch. The result: when
// you look down you actually see your own chest + hips + legs + feet, instead
// of a body that rotates out of view with your head.
//
// The mesh is the skinned humanoid built by buildHumanRig(): one continuous
// surface over a real bone chain. Everything below drives BONES.
//
// Joint sign conventions (bones hang along local −Y, character faces +Z):
//   shoulder / hip  .rotation.x < 0  → limb swings FORWARD
//   elbow           .rotation.x < 0  → flexion (hand toward the shoulder)
//   knee            .rotation.x > 0  → flexion (heel toward the seat)
// The old rig flexed elbows backwards; `_elbowFlex()` keeps the sign in one
// place so it can't drift again.
const _bV1 = new THREE.Vector3(), _bV2 = new THREE.Vector3(), _bV3 = new THREE.Vector3();
const _bV4 = new THREE.Vector3(), _bV5 = new THREE.Vector3(), _bV6 = new THREE.Vector3();
const _bM1 = new THREE.Matrix4(), _bQ1 = new THREE.Quaternion(), _bQ2 = new THREE.Quaternion();
const _rsHead = new THREE.Vector3(), _rsP = new THREE.Vector3();   // _rigStrength scratch
const _bV7 = new THREE.Vector3(), _bV8 = new THREE.Vector3(), _bUP = new THREE.Vector3(0, 1, 0);
// (_placeHand's own)
const [_phW, _phV, _phU, _phP, _phR, _phX, _phY, _phZ, _phA, _phB] = Array.from({ length: 10 }, () => new THREE.Vector3());
const [_phQw, _phQ, _phE, _phS, _phT] = Array.from({ length: 5 }, () => new THREE.Quaternion());

const _palmZ = new THREE.Vector3(), _wristQ = new THREE.Quaternion();
const _thE = new THREE.Euler(), _thQ = new THREE.Quaternion();
// The toss, in fifths of the way to the release and a little past it:
// [t, shoulder pitch (− = forward), elbow flex, how much of the arm it has,
//  turn of the shoulders, bend of the back, weight (− back foot, + front)].
const _TOSS = [
  [0.00, 0.05, 0.28, 0, 0, 0, 0],
  [0.26, 0.38, 0.40, 1, 0.55, 0.05, -0.7],
  [0.60, 0.80, 0.34, 1, 1, 0.13, -1],
  [1.00, -0.82, 0.16, 1, -0.55, 0.06, 0.9],
  [1.30, -1.18, 0.42, 1, -0.95, -0.03, 1],
  [2.25, -0.10, 0.34, 0, 0, 0, 0],
];
class Body {
  constructor(scene, camera, opts = {}) {
    this.scene = scene;
    this.camera = camera;
    this.opts = Object.assign({
      skinColor:  0xd4a07a,
      pantsColor: 0x2c3a52,
      shoeColor:  0xe9e5de,
      shirtColor: 0x2c9d96,
      hairColor:  0x4a2c18,
      hairStyle:  "short",   // "short" | "long" | "buzz" | "pony" | "curly" | "bald"
      eyeColor:   0x3a2410,
      glasses:    "none",    // "none" | "round" | "square"
      facialHair: "none",    // "none" | "stubble" | "beard" | "moustache"
      headwear:   "none",    // "none" | "beanie" | "cap"
      topStyle:   "tee",     // "tee" | "hoodie" | "jacket"
      // Body part offsets in body-local space (foot at y=0, eye at y≈1.55).
      // Anthropometric landmarks — see the constants above buildHumanRig for
      // where the numbers come from. Overriding one of these moves the BONE and
      // the surface together (the mesh stations are remapped through them).
      headY:      1.55,    // camera height = eye line — a scene contract
      neckY:      NECK_Y,
      chestTopY:  CHEST_TOP_Y,
      waistY:     WAIST_Y,
      hipY:       HIP_Y,
      kneeY:      KNEE_Y,
      ankleY:     ANKLE_Y,
      width:      SHOULDER_HALF,   // half torso width (acromion)
      // Wind exposure — used for hair flutter. Caller can crank this
      // up in heights / driving / flying for visible motion that sells
      // "I'm somewhere with a real breeze".
      windExposure: 0.0,
    }, opts);
    // ---- Body type: proportions + gait personality ----
    const BT = BODY_TYPES_3D;
    this.bt = BT[this.opts.bodyType] || BT.man;
    for (const k of ["headY", "neckY", "chestTopY", "waistY", "hipY", "kneeY", "ankleY"]) {
      this.opts[k] *= this.bt.h;
    }
    this.opts.width *= this.bt.shoulder;
    // Camera mode: "fp" hides the head + face (camera IS the head). "tp"
    // pulls the camera back so the user sees their visible character.
    this.cameraMode = "fp";
    // ---------- Posture state ----------
    // The scene drives these every frame to make the character respond to
    // its environment: leaning forward over a railing, crouching to pet a
    // dog, holding arms out for balance in water. Each value is 0..1; the
    // body smoothly lerps toward the targets in update() so transitions
    // are natural, not snappy.
    this.posture = {
      lean: 0,             // forward chest tilt (0 upright → 1 fully leaning)
      crouch: 0,           // knee bend + body drop (0 standing → 1 squat)
      armSpread: 0,        // arms out to the sides for balance
      reach: 0,            // both hands forward, like grabbing a railing
      reachHeight: 0.5,    // 0 hip → 1 chest height for the reach gesture
      hinge: 0,            // fold forward at the HIPS (peering over a rail, bending to look)
    };
    this._postureSm = { lean: 0, crouch: 0, armSpread: 0, reach: 0, reachHeight: 0.5, hinge: 0 };
    this.group = new THREE.Group();
    // Scene click-pickers must see THROUGH the avatar: in third person the
    // body stands dead centre and its meshes swallowed clicks meant for the
    // world (dogs' pickWorld honours noPick up the parent chain).
    this.group.userData.noPick = true;
    // …and it is not furniture: the physics layer's static sweep (which now
    // runs when the traveler nears the props, not at mount) would otherwise
    // freeze the avatar's bounding box into the world as an invisible block
    // right where they stand.
    this.group.userData.noCollide = true;
    this._build();
    scene.add(this.group);
    // ---- Character portrait rig (third-person only) ----
    // In a dim scene the avatar collapses into a dark silhouette and reads as a
    // faceless blob, so it carries its own short-range lights. But ONE lamp
    // parked on the camera axis is worse than none: light coming from where you
    // are looking casts no shadow you can see, so the nose, the brow and the
    // lip all go flat and a carefully sculpted head renders as a painted mask.
    // That is a three-point rig's whole job — key off-axis for form, a weak
    // opposite fill so the shadow side keeps detail, and a rim to lift the head
    // off the background. Short distance + decay confine all three to the body.
    // Held CLOSE (≈45 cm) with a hard 1.15 m cutoff instead of far and bright.
    // Same illumination on the face, but the floor and the walls are outside
    // the range entirely — a wider lamp was washing a white pool across the
    // room around the player's feet.
    //
    // The three lamps are a PRIVATE rig (makePrivateRig): they light the
    // traveler's own materials and nothing else. The PointLight objects below
    // are kept only as position/colour holders — they are never added to the
    // scene, so they cost the room nothing and never change its light count.
    this.keyLight = new THREE.PointLight(0xfff1dc, 0, 1.15, 2.0);
    this.faceFill = new THREE.PointLight(0xcfe0f2, 0, 1.05, 2.0);
    this.rimLight = new THREE.PointLight(0xffe3c4, 0, 1.00, 2.0);
    this.fillLight = this.keyLight;                 // back-compat alias
    for (const L of [this.keyLight, this.faceFill, this.rimLight]) L.visible = false;
    this._rigOn = false;
    this._privRig = makePrivateRig();
    try { applyPrivateRig(this.group, this._privRig); } catch (e) { console.warn("[body] private rig:", e); }
    // ---- relief beat ----
    // Any scene can announce "the tension just broke" with one event; the face
    // decides for itself whether that is believable yet (see the fear block in
    // update — it only shows while arousal is actually falling).
    this._reliefPulse = 0;
    this._onRelief = () => { this._reliefPulse = 1; };
    try { window.addEventListener("mira-relief", this._onRelief); } catch {}
    // Threat fixation. Scenes publish window.PhobiaThreat = {x,y,z} while a
    // creature is actively threatening; setGazeTarget() is the direct call for
    // anything that would rather push than publish.
    this._threatTarget = new THREE.Vector3();
    this._threatAt = -1e9;
    // Calm watch target (e.g. looking at a friendly dog's head). Separate from
    // threat so low-fear mutual gaze still works.
    this._watchTarget = new THREE.Vector3();
    this._watchAt = -1e9;
  }

  // A world point the eyes should monitor while frightened. Pass null to clear.
  setGazeTarget(v) {
    if (!v) { this._threatAt = -1e9; return; }
    this._threatTarget.set(v.x, v.y, v.z);
    this._threatAt = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
  }

  // Calm attention: look at a friendly creature / object without requiring
  // elevated fear. Used for mutual dog gaze. Pass null to clear.
  setWatchTarget(v) {
    if (!v) { this._watchAt = -1e9; return; }
    this._watchTarget.set(v.x, v.y, v.z);
    this._watchAt = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
  }

  _build() {
    const o = this.opts;
    this.rig = buildHumanRig({
      bodyType: o.bodyType,
      skinColor: o.skinColor, shirtColor: o.shirtColor, pantsColor: o.pantsColor,
      shoeColor: o.shoeColor, hairColor: o.hairColor, eyeColor: o.eyeColor,
      hairStyle: o.hairStyle, glasses: o.glasses, facialHair: o.facialHair,
      headwear: o.headwear, topStyle: o.topStyle,
      headY: o.headY, neckY: o.neckY, chestTopY: o.chestTopY, waistY: o.waistY,
      hipY: o.hipY, kneeY: o.kneeY, ankleY: o.ankleY, width: o.width,
      lowDetail: (typeof QUALITY !== "undefined" && QUALITY === "low"),
    });
    this.group.add(this.rig.group);

    // Public handles. These names are the contract the gait / gesture / reach
    // code below (and one throw-animation call site) is written against.
    this.arms = this.rig.arms;               // [{root, elbow, wrist, hand, side}]
    this.legs = this.rig.legs;               // [{hip, knee, foot, side}]
    this.chest = this.rig.chest;             // bone
    this.hips = this.rig.pelvis;             // bone
    this.spine = this.rig.spine;
    this.neck = this.rig.neck;
    this.head = this.rig.head;               // Group riding the head BONE
    this.face = this.rig.face;
    this.hairFlutter = this.rig.hairFlutter;
    this._thighLen = this.rig.dims.thighLen;
    this._shinLen = this.rig.dims.shinLen;
    this._upperLen = this.rig.dims.upperLen;
    this._foreLen = this.rig.dims.foreLen;
    this._foot = this.rig.dims.foot;         // sole landmarks (see buildHumanRig)
    // Rest lengths of the torso chain — the gait shortens them a little to
    // absorb the pelvis bob before it reaches the head.
    this._spineY0 = this.spine.position.y;
    this._chestY0 = this.chest.position.y;
    this._neckY0  = this.neck.position.y;
    for (const a of this.arms) { a.at0 = a.root.position.clone(); a.lag = { a: 0, v: 0 }; a.reach = { x: 0, v: 0 }; a.rest = { x: 0, v: 0 }; }
    this._legT = [{}, {}];                   // per-leg gait targets, reused
    this._hips0 = this.hips.position.clone();
    this._reachAssist = { crouch: 0, lean: 0 };
    this.head.visible = false;               // FP default — camera is the head
    if (this.head.userData.neckPart) this.head.userData.neckPart.visible = false;
    if (this.rig.hairCurtain) this.rig.hairCurtain.visible = false;

    // In first person the head is not drawn, and neither was its shadow: the
    // low sun laid a headless figure across the ground in front of the player.
    // A stand-in that writes no colour and no depth still casts.
    {
      const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      m._privRig = true;                      // nothing to light
      const g = new THREE.SphereGeometry(1, 12, 9);
      const sh = new THREE.Group();
      const skull = new THREE.Mesh(g, m); skull.scale.set(0.082, 0.122, 0.100); skull.position.y = 0.075;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 8), m); neck.position.y = -0.05;
      sh.add(skull, neck);
      if (this.rig.hairCurtain) {
        const hair = new THREE.Mesh(g, m); hair.scale.set(0.105, 0.24, 0.07); hair.position.set(0, -0.02, -0.06); sh.add(hair);
      }
      sh.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.userData.ssaoSkip = q.userData.noPick = q.userData.noCollide = q.userData.fpShadow = true; } });
      this.head.parent.add(sh);
      sh.position.copy(this.head.position);
      this.fpHeadShadow = sh;
    }

    // Soft contact shadow under the feet. Now that it actually renders (see
    // makeContactShadow) it sits ON TOP of whatever real shadow the scene's
    // key light casts, so it is tuned as contact occlusion — the darkening
    // where body meets floor that a shadow map alone never resolves — rather
    // than as a stand-in shadow. Hence a small radius and a modest peak: the
    // old 0.35 flat black was sized to be the only grounding cue there was.
    // On the low tier, where shadow maps are off entirely, it still is.
    const shadow = makeContactShadow(0.34, IS_LOW_POWER ? 0.42 : 0.26);
    this.group.add(shadow);
    this.shadow = shadow;

    // Wind / blink phase trackers
    this._windPhase = 0;
    this._blinkTimer = 1 + Math.random() * 4;
    this._blinkStrength = 0;
    this._blinkPhase = 0;
    // Per-hand contact state (finger curl smoothing)
    this._handK = [0, 1].map(() => ({ curl: 0, spread: 0, hold: 0, close: 0, aim: null }));
  }

  // Flexion helper — one place owns the elbow's sign so it can never invert.
  _elbowFlex(arm, amount) { arm.elbow.rotation.x = -Math.max(0, amount); }

  // Toggle camera mode — TP reveals the head so the user can SEE their
  // character; FP hides it so the camera isn't inside a skull.
  setCameraMode(mode) {
    this.cameraMode = mode;
    if (this.head) this.head.visible = (mode === "tp");
    // The neck rides its own bone (not the skinned torso) precisely so it can
    // vanish with the head — otherwise looking down in first person shows the
    // underside of your own throat.
    const np = this.head && this.head.userData.neckPart;
    if (np) np.visible = (mode === "tp");
    // Long hair is its own skinned mesh on the body, not under the head.
    if (this.rig && this.rig.hairCurtain) this.rig.hairCurtain.visible = (mode === "tp");
    const tp = (mode === "tp");
    if (this.fpHeadShadow) this.fpHeadShadow.visible = !tp;
    if (tp && this.arms) for (const a of this.arms) a.root.scale.setScalar(1);
    if (this.keyLight) {
      // Third person only (in first person there is no face to light).
      this._rigOn = tp;
      if (!tp) {
        this.keyLight.intensity = this.faceFill.intensity = this.rimLight.intensity = 0;
        if (this._privRig) { this._privRig.off(0); this._privRig.off(1); this._privRig.off(2); }
      }
    }
  }

  // How brightly lit is the scene the avatar is standing in? Sampled at 2 Hz —
  // scenes swap their lighting on a day/night context change, so this can't be
  // measured once at mount.
  //
  // The rig TOPS UP what the room does not give the face, so it has to know
  // roughly how much that is. The old estimate read only ambient/hemisphere
  // intensities and floored at 0.42, and under physically-correct lights a
  // 0.85 cd key 30 cm from the skin is ~9 W/m² — more than a sunlit room. So
  // the face washed to a featureless pale glow in five of the six realms
  // (measured 2026-11-07: with the rig OFF the dog room, cellar, meadow and
  // tunnel all lit the face well; only the dark room needed it). This is a
  // crude irradiance budget at the head: ambient and hemisphere as they are,
  // a directional sun at ~half (one side of a face, unknown shadow), the
  // environment map as a steady diffuse term, point/spot lights by inverse
  // square from their world position, all scaled by the tone-mapping
  // exposure. Whatever is missing from a comfortably-lit face (~2.1 in these
  // units) the rig supplies, and never more than ~55% of its old full power.
  _rigStrength(t) {
    if (this._rigK == null || t - (this._rigT || -9) > 0.5) {
      this._rigT = t;
      const own = [this.keyLight, this.faceFill, this.rimLight];
      const g = this.group.position;
      _rsHead.set(g.x, g.y + this.opts.headY - 0.05, g.z);
      let E = 0;
      this.scene.traverse((o) => {
        if (!o.isLight || !o.visible || own.indexOf(o) >= 0) return;
        const I = o.intensity || 0;
        if (I <= 0) return;
        if (o.isAmbientLight) E += I;
        else if (o.isHemisphereLight) E += I * 0.55;
        else if (o.isDirectionalLight) E += I * 0.45;
        else if (o.isPointLight || o.isSpotLight) {
          o.getWorldPosition(_rsP);
          const d2 = Math.max(0.3, _rsP.distanceToSquared(_rsHead));
          if (o.distance > 0 && d2 > o.distance * o.distance) return;
          E += Math.min(3, I / d2) * (o.isSpotLight ? 0.25 : 0.45);
        }
      });
      if (this.scene.environment) E += 0.55;
      const r = active && active.renderer;
      if (r && r.toneMappingExposure) E *= r.toneMappingExposure;
      this._rigK = Math.max(0, Math.min(1, (2.1 - E) / 2.1)) * 0.55;
    }
    return this._rigK;
  }

  // ---------- arms ----------
  // Lay a hand on something: `aim` (grip.js) says how it lies there and where,
  // `k` how far along it is from whatever the arm was doing. The elbow is free
  // to swing round the line from shoulder to wrist, and is put where the wrist
  // is least bent and the arm hangs most easily, which is where people put it.
  _placeHand(arm, aim, k, dt) {
    const hand = arm.hand, hs = hand.scale.x, up = arm.root.parent;
    up.updateWorldMatrix(true, false);
    const Qw = _phQw.copy(hand.quaternion).invert().premultiply(aim.q);                 // the wrist, in the world
    const W = _phW.copy(aim.at).sub(holdAt(aim.kind, aim.r / hs, -arm.side, _phV).multiplyScalar(hs).applyQuaternion(aim.q)).sub(_phV.copy(hand.position).applyQuaternion(Qw));
    up.worldToLocal(W); Qw.premultiply(up.getWorldQuaternion(_phQ).invert());
    const A = this._upperLen, B = this._foreLen, S = arm.root.position, v = _phU.subVectors(W, S), far = v.length();
    if (far < 1e-4) return;
    arm.short = Math.max(0, far - (A + B - 0.010)); arm.far = far / (A + B);
    const d = Math.max(Math.abs(A - B) + 0.06, Math.min(A + B - 0.010, far)); v.multiplyScalar(1 / far);
    const flex = Math.PI - Math.acos(Math.max(-1, Math.min(1, (A * A + B * B - d * d) / (2 * A * B)))), corr = Math.acos(Math.max(-1, Math.min(1, (A * A + d * d - B * B) / (2 * A * d))));
    // Left to itself an elbow hangs down, back and a little out.
    // (Down is down: with the back bent over, that is no longer along it, and
    // the elbow stays beside the ribs instead of standing up like a wing.)
    const dn = _phP.set(0, -1, 0).applyQuaternion(_phQ), upr = Math.max(0, Math.min(1, -dn.y)), fold = 1 - upr;
    const p0 = dn.set(arm.side * (0.30 + 0.90 * fold), dn.y * (0.80 - 0.62 * fold), 0.18 * dn.z * fold - 0.52 * upr);
    p0.addScaledVector(v, -p0.dot(v));
    if (p0.lengthSq() < 1e-6) p0.set(arm.side, 0, 0).addScaledVector(v, -arm.side * v.x);
    p0.normalize(); const p1 = _phR.crossVectors(v, p0).multiplyScalar(arm.side), sc = Math.sin(corr), cc = Math.cos(corr);
    _phE.setFromAxisAngle(_phX.set(1, 0, 0), -flex);
    // (Something the elbow has to stay clear of, from `a` to `b` in the world.)
    const shy = aim.clear && aim.clear.r > 0 ? aim.clear : null;
    if (shy) { up.worldToLocal(_phA.copy(shy.a)).sub(S); up.worldToLocal(_phB.copy(shy.b)).sub(S).sub(_phA); }
    const near = (x, y, z) => {
      const h = Math.max(0, Math.min(1, ((x - _phA.x) * _phB.x + (y - _phA.y) * _phB.y + (z - _phA.z) * _phB.z) / _phB.lengthSq()));
      return Math.max(0, shy.r - Math.hypot(x - _phA.x - _phB.x * h, y - _phA.y - _phB.y * h, z - _phA.z - _phB.z * h));
    };
    const pose = (phi) => {
      const c = Math.cos(phi), s = Math.sin(phi); _phZ.set(p0.x * c + p1.x * s, p0.y * c + p1.y * s, p0.z * c + p1.z * s);
      _phY.copy(v).multiplyScalar(-cc).addScaledVector(_phZ, -sc);                       // (up the arm, from the elbow)
      const ex = -_phY.x * A, ey = ex * arm.side, ez = -_phY.z * A, eh = -_phY.y * A;
      const hit = shy ? near(ex, eh, ez) + 0.7 * near((ex + v.x * d) / 2, (eh + v.y * d) / 2, (ez + v.z * d) / 2) : 0;
      _phZ.multiplyScalar(-1); _phZ.addScaledVector(_phY, -_phZ.dot(_phY)).normalize(); _phX.crossVectors(_phY, _phZ);
      _phS.setFromRotationMatrix(_bM1.makeBasis(_phX, _phY, _phZ));
      _phQ.copy(_phS).multiply(_phE).invert().multiply(Qw);                              // what is left for the wrist to do
      const turn = Math.abs(Math.atan2(Math.sin(2 * Math.atan2(_phQ.y, _phQ.w)), Math.cos(2 * Math.atan2(_phQ.y, _phQ.w)))), bend = Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (_phQ.x * _phQ.x + _phQ.z * _phQ.z))));
      const over = Math.max(0, turn - 1.0), into = ez > -0.10 ? Math.max(0, -0.045 - ey) : 0;
      return (bend * bend) / 0.65 + over * over * 5 + phi * phi * 0.42 + into * 30 + hit * 60;
    };
    let best = 0, low = 1e9;
    for (let phi = shy ? -1.39 : -0.55; phi < 1.6; phi += 0.14) { const c = pose(phi); if (c < low) { low = c; best = phi; } }
    if (k < 0.03 || arm.phi == null) arm.phi = best; else arm.phi += (best - arm.phi) * Math.min(1, dt * 7);
    pose(arm.phi);
    // A wrist bends so far and no further.
    { const y = 2 * Math.atan2(_phQ.y, _phQ.w); _phE.setFromAxisAngle(_phX.set(0, 1, 0), y); const bent = _phT.copy(_phQ).multiply(_phE.invert()); if (bent.w < 0) bent.set(-bent.x, -bent.y, -bent.z, -bent.w); const a = 2 * Math.acos(Math.min(1, bent.w)); if (a > 1.55) { bent.slerp(_phE.identity(), 1 - 1.55 / a); _phQ.setFromAxisAngle(_phX.set(0, 1, 0), y).premultiply(bent); } }
    // The elbow folds first and the shoulder follows: a hand leaving the side
    // comes up before it goes out, and clears the edge of the table.
    arm.root.quaternion.slerp(_phS, Math.pow(k, 1.35));
    const el = arm.elbow.rotation, ke = 1 - Math.pow(1 - k, 1.7); el.set(el.x + (-flex - 0.35 * Math.sin(Math.PI * k) - el.x) * ke, 0, el.z * (1 - k));
    arm.wrist.quaternion.slerp(_phQ, k);
  }

  // How far the hand is from where it was told to be.
  _handGap(arm, aim) {
    arm.root.updateWorldMatrix(true, true);
    return arm.hand.localToWorld(holdAt(aim.kind, aim.r / arm.hand.scale.x, -arm.side, _phV)).distanceTo(aim.at);
  }

  // Each frame: anchor the body to the player position, then run the gait,
  // posture, reach, breath and blink layers.
  update(t, walkPhase = 0, walkAmt = 0, controls = null, hands = null) {
    // (Of the controls' "amount" only what goes somewhere is a walk: turning on
    // the spot is steps, and the feet take those when they need them.)
    if (controls && controls.getWalkState) walkAmt = controls.getWalkState().travel;
    const cam = this.camera;
    const height = this.opts.headY;
    let ax, ay, az;
    if (controls && controls.position) {
      ax = controls.position.x;
      ay = controls.position.y - height;
      az = controls.position.z;
    } else {
      ax = cam.position.x;
      ay = cam.position.y - height;
      az = cam.position.z;
    }
    // Feet pinned to the ACTUAL floor when the scene declares one — deriving
    // ground from "eye minus body height" floated or buried the feet in every
    // scene whose eye height wasn't exactly headY above its floor.
    if (this.opts.groundY != null) ay = this.opts.groundY;
    // Getting down to something a little too far off, you move in on it.
    if (this._stepIn > 0) { ax += this._stepInX * this._stepIn; az += this._stepInZ * this._stepIn; }
    this.group.position.set(ax, ay, az);
    if (this.keyLight && this._rigOn) {
      // A rig sized for a pitch-black cellar over-lights a sunlit room, so it
      // scales with how much soft light the scene already provides. Ambient and
      // hemisphere only: a scene's directional intensity says nothing about how
      // bright it LOOKS (dusk here runs a 3.0 sun through a dark palette and a
      // low exposure), while the sky/ambient term tracks the fill on a face.
      // First person has no face to light: at full strength the key sat 30 cm
      // over the shirt front and a downward look met a glowing chest in every
      // dim room. A trace stays, for the figure a mirror shows.
      const hx = ax, hy = ay + this.opts.headY - 0.05, hz = az;
      const ldx = cam.position.x - hx, ldz = cam.position.z - hz;
      const ldl = Math.hypot(ldx, ldz) || 1;
      const ux = ldx / ldl, uz = ldz / ldl;           // head → camera, on the ground plane
      // Nor has a back: seen from behind (the usual third-person view) the same
      // key only made the shirt glow against a dark yard.
      const yaw = controls ? controls.yaw || 0 : 0;
      const face = Math.max(0, Math.min(1, (-Math.sin(yaw) * ux - Math.cos(yaw) * uz + 0.35) / 0.75));
      const rk = this._rigStrength(t) * (this.cameraMode === "tp" ? 0.22 + 0.78 * face : 0.14);
      // Tuned against the untextured (tint-only) face: the photo bake it was
      // first set for averaged well under white, and at these values the bare
      // skin blew out to a featureless glow that bloom then haloed.
      this.keyLight.intensity  = 0.85 * rk;
      this.faceFill.intensity  = 0.26 * rk;
      this.rimLight.intensity  = 0.50 * rk;
      const px = -uz, pz = ux;                        // and its left-hand perpendicular
      // Key: 40° off the viewing axis and above the brow. Off-axis is the whole
      // point — this is the only source that puts a shadow under the nose and
      // the lower lip, which is how a viewer reads a face as three-dimensional.
      this.keyLight.position.set(hx + (ux * 0.28 + px * 0.24), hy + 0.24, hz + (uz * 0.28 + pz * 0.24));
      // Fill: opposite side, weak and cool, just enough that the shadow half
      // keeps its detail instead of clipping to black.
      this.faceFill.position.set(hx + (ux * 0.34 - px * 0.30), hy + 0.05, hz + (uz * 0.34 - pz * 0.30));
      // Rim: behind and above, to peel the head and shoulders off the room.
      this.rimLight.position.set(hx - ux * 0.36 - px * 0.14, hy + 0.30, hz - uz * 0.36 - pz * 0.14);
      // Full-strength values, before the ambient scaling in _rigStrength():
      // roughly 4:1 key-to-fill, where a face stops looking either flat or
      // half-missing.
      if (this._privRig) {
        this._privRig.set(0, this.keyLight.position, this.keyLight.color, this.keyLight.intensity, this.keyLight.distance);
        this._privRig.set(1, this.faceFill.position, this.faceFill.color, this.faceFill.intensity, this.faceFill.distance);
        this._privRig.set(2, this.rimLight.position, this.rimLight.color, this.rimLight.intensity, this.rimLight.distance);
      }
    }
    const dtB = Math.min(0.05, Math.max(0.001, t - (this._lastBodyT || t)));

    // Third person: fade the body out when the boom is pulled right up against
    // it. First person: the body stays. It used to vanish on any steep look
    // down, because the eye sat on the body's own axis and stared into the
    // collar; the eye now rides a neck (see FPControls), so what a downward
    // look shows is what a person sees — shirt front, legs, their own shoes on
    // the edge. The one thing cut away is whatever comes closer to the lens
    // than a hand's width (a crouch sinks the eye toward the chest): the
    // near-clip in the private rig's shader takes care of that per pixel.
    {
      const fdx = cam.position.x - ax;
      const fdy = cam.position.y - (ay + this.opts.headY * 0.8);
      const fdz = cam.position.z - az;
      const dCam = Math.hypot(fdx, fdy, fdz);
      const tpView = this.cameraMode === "tp";
      const fadeTarget = tpView ? Math.max(0, Math.min(1, (dCam - 0.35) / 0.35)) : 1;
      if (this._privRig) {
        this._privRig.uniforms.uPrivNear.value = tpView ? 0 : 0.235;
        this._privRig.uniforms.uPrivSky.value = tpView ? 1 : 0.42;
      }
      if (this._fadeK == null) this._fadeK = 1;
      this._fadeK += (fadeTarget - this._fadeK) * Math.min(1, dtB * 15);
      const k = this._fadeK;
      if (k < 0.995 || this._fadeApplied) {
        if (!this._fadeMats) {
          this._fadeMats = [];
          const seen = new Set();
          this.group.traverse(ob => {
            if (!ob.isMesh || !ob.material || ob.userData.fpShadow) return;
            const mats = Array.isArray(ob.material) ? ob.material : [ob.material];
            for (const m of mats) {
              if (seen.has(m)) continue;
              seen.add(m);
              this._fadeMats.push({ m, t: m.transparent, o: m.opacity });
            }
          });
        }
        for (const e of this._fadeMats) {
          if (k >= 0.995) { e.m.transparent = e.t; e.m.opacity = e.o; }
          else { e.m.transparent = true; e.m.opacity = e.o * Math.max(0, k); }
        }
        this._fadeApplied = k < 0.995;
        this.group.visible = k > 0.03;
      }
    }

    // ---------- facing ----------
    // The mesh faces LOCAL +Z while the camera looks toward −Z, hence the π.
    let aimYaw = 0, aimPitch = 0;
    if (controls && typeof controls.yaw === "number") {
      // Third-person travel facing: a person walking left TURNS left and
      // strides forward — only a camera-locked FP torso crab-walks.
      let offTarget = 0;
      if (this.cameraMode === "tp" && controls.getWalkState) {
        const wsT = controls.getWalkState();
        // A live touch OWNS the facing: while the hand is on something (petting
        // the dog, gripping the rail), adjust steps must stay squared to it —
        // stepping sideways around a dog you're touching is a SIDE-STEP, not a
        // spin-away-and-walk. Only a committed stride (amount > 0.75) breaks
        // the square-up; the reach lifecycle drops the hand soon after anyway.
        // Gate on the ANALOG pace (speedNorm), not the binary walk amount —
        // amount saturates to 1 on any input, so it can't tell an adjust
        // step from a committed stride.
        const reachLock = hands && hands._reach && hands._reachStrength > 0.3
          && hands._reachWorld && (wsT.speedNorm == null || wsT.speedNorm < 0.7);
        if (reachLock) {
          const rdx = hands._reachWorld.x - this.group.position.x;
          const rdz = hands._reachWorld.z - this.group.position.z;
          if (rdx * rdx + rdz * rdz > 0.04) {
            let aR = (this._camYawSm != null ? this._camYawSm : controls.yaw) + Math.PI - Math.atan2(rdx, rdz);
            while (aR > Math.PI) aR -= Math.PI * 2;
            while (aR < -Math.PI) aR += Math.PI * 2;
            offTarget = Math.max(-2.4, Math.min(2.4, aR));
          }
        } else if (this._throwAct?.target && wsT.travel < 0.3) {
          const target = this._throwAct.target;
          const heading = Math.atan2(target.x - this.group.position.x, target.z - this.group.position.z);
          const turn = controls.yaw + Math.PI - heading;
          offTarget = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.9, 0.9);
        } else if (wsT.travel > 0.2 && Math.hypot(wsT.fwd, wsT.side) > 0.2) {
          let aT = Math.atan2(wsT.side, wsT.fwd);
          // Past 90° the traveler is going BACKWARDS. Facing is flipped so
          // they keep their eyes forward rather than turning their back — in
          // this game that is the whole point: you retreat from the dog while
          // still watching it, and spinning round to jog away would break the
          // exposure. (The legs then run the stride backwards too: see `backw`.)
          if (Math.abs(aT) > Math.PI / 2 + 0.05) aT = Math.atan2(-wsT.side, -wsT.fwd);
          offTarget = aT;
        }
      }
      if (this._travelOff == null) this._travelOff = 0;
      let dOff = offTarget - this._travelOff;
      while (dOff > Math.PI) dOff -= Math.PI * 2;
      while (dOff < -Math.PI) dOff += Math.PI * 2;
      // Snappier facing into a committed stride; softer for adjust steps.
      const faceRate = walkAmt > 0.45 ? 10 : 6.5;
      this._travelOff += dOff * Math.min(1, dtB * faceRate);
      if (this._camYawSm == null) this._camYawSm = controls.yaw;
      if (this.cameraMode === "tp") {
        let dYawC = controls.yaw - this._camYawSm;
        while (dYawC > Math.PI) dYawC -= Math.PI * 2;
        while (dYawC < -Math.PI) dYawC += Math.PI * 2;
        // Body yaw lags camera more when idle (look around), catches up
        // quickly once walking so the torso isn't crab-walking.
        this._camYawSm += dYawC * Math.min(1, dtB * (walkAmt > 0.3 ? 13 : 4.8));
      } else {
        // First person: a glance turns the head, not the shoes. The body holds
        // its heading until the neck runs out (~40°), then steps round after
        // it; walking squares it to the view at once.
        let dYawC = controls.yaw - this._camYawSm;
        while (dYawC > Math.PI) { dYawC -= Math.PI * 2; this._camYawSm += Math.PI * 2; }
        while (dYawC < -Math.PI) { dYawC += Math.PI * 2; this._camYawSm -= Math.PI * 2; }
        const NECK = 0.7;
        if (walkAmt > 0.25) this._fpTurn = 0.02;
        else if (Math.abs(dYawC) > NECK) this._fpTurn = 0.10;
        if (this._fpTurn) {
          this._camYawSm += dYawC * Math.min(1, dtB * (walkAmt > 0.25 ? 12 : 6));
          if (Math.abs(controls.yaw - this._camYawSm) < this._fpTurn) this._fpTurn = 0;
        }
        // Never further round than a neck can go, however fast the look.
        const over = Math.abs(controls.yaw - this._camYawSm) - 1.15;
        if (over > 0) this._camYawSm += Math.sign(controls.yaw - this._camYawSm) * over;
      }
      this.group.rotation.y = this._camYawSm + Math.PI - this._travelOff;
      // Head leads, body follows.
      if (this.cameraMode === "tp") {
        aimYaw = (controls.yaw - this._camYawSm) + this._travelOff;
        while (aimYaw > Math.PI) aimYaw -= Math.PI * 2;
        while (aimYaw < -Math.PI) aimYaw += Math.PI * 2;
        aimYaw = Math.max(-0.85, Math.min(0.85, aimYaw));
        aimPitch = Math.max(-0.50, Math.min(0.55, -(controls.pitch || 0) * 0.50));
      }
      if (this._headAimYaw == null) { this._headAimYaw = 0; this._headAimPitch = 0; }
      this._headAimYaw += (aimYaw - this._headAimYaw) * Math.min(1, dtB * 10);
      this._headAimPitch += (aimPitch - this._headAimPitch) * Math.min(1, dtB * 10);
    }

    const idleFactor = 1 - (walkAmt || 0);
    // ---- fear on the face ----
    // PhobiaFear is the same 0..100 signal the narration, audio and grade all
    // read; the character has no business being the only thing in the scene
    // that doesn't react to it.
    {
      let fearRaw = 0;
      try {
        if (window.PhobiaFear && window.PhobiaFear.get) fearRaw = window.PhobiaFear.get() / 100;
      } catch {}
      if (this._fearSm == null) this._fearSm = 0;
      const clamped = Math.max(0, Math.min(1, fearRaw));
      // Fast onset, slow decay. A symmetric lerp put the face ~0.6 s behind a
      // lunge and then let it relax exactly as fast as it startled, which is
      // the one thing real expressions never do.
      const rate = clamped > this._fearSm ? 6.0 : 0.9;
      const prevFear = this._fearSm;
      this._fearSm += (clamped - this._fearSm) * Math.min(1, dtB * rate);
      this._fearFalling = this._fearSm < prevFear - 1e-4;
      if (this.face && this.face.setFear) this.face.setFear(this._fearSm);
      // ---- relief pulse ----
      // Scenes dispatch 'mira-relief' on a completion / calm beat. It only
      // reads as relief while arousal is on the way DOWN, so the pulse is
      // gated on a falling fear signal rather than fired blind.
      if (this._reliefPulse == null) this._reliefPulse = 0;
      if (this._reliefPulse > 0) this._reliefPulse = Math.max(0, this._reliefPulse - dtB / 3.0);
      if (this.face && this.face.setRelief) {
        const gate = (this._fearFalling || this._fearSm < 0.12) ? 1 : 0.25;
        this.face.setRelief(this._reliefPulse * gate * (1 - this._fearSm * 0.6));
      }
      // ---- contact on the face ----
      // Reaching at full stretch is work, and it shows: brow knit and a squint.
      // Landing the hand on a living thing you were afraid of is the beat this
      // whole scene exists for — the face used to stay perfectly blank through
      // it, which is exactly what makes contact read as two props overlapping
      // rather than one person touching another. The smile only comes once
      // arousal has actually come down; a grin on a terrified face is worse
      // than no expression at all.
      if (this.face.setEffort) this.face.setEffort(this._contactStrain || 0);
      if (this.face.setSmile) {
        const settled = Math.max(0, 1 - this._fearSm * 1.6);
        this.face.setSmile((this._contactLanded || 0) * settled * 0.7);
      }
      // Soft/fond eyes once contact has actually landed and arousal has
      // settled: the warm look of touching something living. Builds a touch
      // slower than the smile so the face arrives at fondness, not a snap.
      if (this.face.setSoft) {
        const settled = Math.max(0, 1 - this._fearSm * 1.4);
        const wantSoft = (this._contactLanded || 0) * settled * 0.85;
        this._softSm = (this._softSm || 0)
          + (wantSoft - (this._softSm || 0)) * Math.min(1, dtB * 1.8);
        this.face.setSoft(this._softSm);
      }
      // ---- talking (viseme random-walk) ----
      // window.PhobiaTalk is the same 0/1 hold-to-speak signal the speaking
      // rung already tracks. Real speech is a walk through mouth SHAPES, not
      // a jaw pumping at one amplitude: open "AA", stretched "EE", rounded
      // "OO", and the closed-consonant beat between them. Each viseme lives
      // 90–160 ms and never repeats back-to-back — the rhythm of real speech.
      if (this.face && this.face.setTalkShape) {
        let talkRaw = 0;
        try { talkRaw = Math.max(0, Math.min(1, +window.PhobiaTalk || 0)); } catch {}
        if (talkRaw > 0.02) {
          if (this._talkNextAt == null || t > this._talkNextAt) {
            // Weighted viseme pick (no immediate repeat): AA leads, EE and OO
            // share the middles, M rests between bursts.
            const VISEMES = [
              { open: 0.62, wide: 0.05, round: 0.0,  w: 0.38 },   // AA
              { open: 0.30, wide: 0.85, round: 0.0,  w: 0.24 },   // EE
              { open: 0.38, wide: 0.0,  round: 0.9,  w: 0.20 },   // OO
              { open: 0.06, wide: 0.15, round: 0.10, w: 0.18 },   // M/beat
            ];
            let pick = this._talkVis != null ? this._talkVis : 0, guard = 0;
            if (Math.random() < 0.72) {
              const r = Math.random();
              let acc = 0;
              for (let i = 0; i < VISEMES.length; i++) {
                acc += VISEMES[i].w;
                if (r <= acc) { pick = i; break; }
              }
              while (pick === this._talkVis && guard++ < 4) pick = Math.floor(Math.random() * VISEMES.length);
            }
            this._talkVis = pick;
            const v = VISEMES[pick];
            // Per-phoneme jitter so no two "AA"s land at the same aperture.
            this._talkOpen  = (v.open  * (0.8 + Math.random() * 0.4)) * talkRaw;
            this._talkWideT = v.wide   * (0.75 + Math.random() * 0.35) * talkRaw;
            this._talkRoundT = v.round * (0.75 + Math.random() * 0.35) * talkRaw;
            this._talkNextAt = t + 0.09 + Math.random() * 0.07;
          }
        } else {
          this._talkOpen = 0; this._talkWideT = 0; this._talkRoundT = 0;
          this._talkNextAt = null; this._talkVis = null;
        }
        // Ease between phonemes so the jaw travels instead of teleporting;
        // the shape muscles follow a touch slower than the jaw (real lips lag
        // the mandible by a fraction of a syllable).
        this._talkSm = (this._talkSm || 0)
          + ((this._talkOpen || 0) - (this._talkSm || 0)) * Math.min(1, dtB * 22);
        this._talkWideSm = (this._talkWideSm || 0)
          + ((this._talkWideT || 0) - (this._talkWideSm || 0)) * Math.min(1, dtB * 13);
        this._talkRoundSm = (this._talkRoundSm || 0)
          + ((this._talkRoundT || 0) - (this._talkRoundSm || 0)) * Math.min(1, dtB * 13);
        this.face.setTalkShape(this._talkSm, this._talkWideSm, this._talkRoundSm);
      }
      // ---- micro-expressions (idle liveliness) ----
      // A calm, idle face is never perfectly blank: every few seconds a small
      // asymmetric beat — a left half-smile with a one-brow lift — plays out
      // over ~1 s. Gated on low fear: a startled face raises both brows and
      // never smirks. Relief beats (arousal on the way down) borrow the same
      // channel at full weight, so the "I actually did it" smile arrives
      // lopsided and earned instead of masked on.
      if (this.face && this.face.setHalfSmile) {
        const calm = (this._fearSm || 0) < 0.22 && idleFactor > 0.55;
        const relieved = this._reliefPulse > 0.25;
        if (this._microNextAt == null) this._microNextAt = t + 5 + Math.random() * 7;
        if (relieved && !this._reliefMicroFired) {
          this._reliefMicroFired = true;
          this._microT = 1;                       // fire immediately, stronger
          this._microAmp = 1;
        } else if (!relieved) {
          this._reliefMicroFired = false;
        }
        if (calm && t > this._microNextAt) {
          this._microNextAt = t + 7 + Math.random() * 9;
          this._microT = 1;
          this._microAmp = 0.45 + Math.random() * 0.3;
        }
        let halfSmile = 0, browFlash = 0;
        if (this._microT > 0) {
          this._microT = Math.max(0, this._microT - dtB / 1.05);
          const env = Math.sin((1 - this._microT) * Math.PI);   // 0→1→0
          const amp = this._microAmp || 0.5;
          halfSmile = env * amp;
          browFlash = env * 0.75 * amp;
        }
        this._halfSmileSm = (this._halfSmileSm || 0)
          + (halfSmile - (this._halfSmileSm || 0)) * Math.min(1, dtB * 10);
        this.face.setHalfSmile(this._halfSmileSm);
        if (this.face.setBrowFlash) this.face.setBrowFlash(browFlash);
      }
    }
    const fearK = this._fearSm || 0;
    // Breathing quickens and shallows with arousal — the oldest tell there is.
    const breathRate = 1.4 + fearK * 1.5;
    this._breathPh = (this._breathPh || 0) + dtB * breathRate;
    const breathPhase = Math.sin(this._breathPh);
    // Visible rib expansion. The `breath` bone has no children, so scaling it
    // inflates the ribcage WITHOUT dragging the neck, head or arms with it.
    if (this.rig.breath) {
      const strength = (0.6 + idleFactor * 0.4) * (1 - fearK * 0.35);
      this.rig.breath.scale.set(
        1 + breathPhase * 0.020 * strength,
        1 + breathPhase * 0.014 * strength,
        1 + breathPhase * 0.026 * strength
      );
    }

    // ---------- Gait engine ----------
    // A real human stride: the leg swings forward with the KNEE flexing to
    // clear the ground (peak flex at mid-swing), lands almost straight, then
    // stays near-straight through stance while the body vaults over it.
    let gaitFwd = 1, gaitSide = 0, strideK = 1, speedNorm = 1, run = 0;
    if (controls && controls.getWalkState) {
      const ws = controls.getWalkState();
      run = ws.run || 0;
      gaitFwd = ws.fwd;
      gaitSide = ws.side;
      speedNorm = ws.speedNorm == null ? 1 : ws.speedNorm;
      strideK = 0.55 + 0.45 * speedNorm;
      // Metres per step, straight from the phase engine — the gait sizes its
      // leg swing to this so the planted foot matches the ground.
      if (ws.stride) this._strideLen = ws.stride;
      const off = this._travelOff || 0;
      if (Math.abs(off) > 0.001) {
        const c = Math.cos(off), s = Math.sin(off);
        gaitFwd = ws.fwd * c + ws.side * s;
        gaitSide = -ws.fwd * s + ws.side * c;
      }
    }
    // `ws.side` is positive toward the CAMERA's right. The leg solve works in
    // the body's own frame, and the body is built facing +Z with the half-turn
    // folded into group.rotation.y — so its local +x (the axis `alongS`,
    // `_plantSd` and `_hipStepS` are all measured on) points to the camera's
    // LEFT. Fed in unflipped, every side-step was planned mirrored: the foot
    // was put down BEHIND the travel and then dragged further behind as the
    // body moved on — 60 cm out by lift-off, leg locked straight at the reach
    // clamp, pelvis 17 cm down and released in one frame (measured in FP strafe:
    // hips 0.59 m, 13 cm single-frame jump). Forward/back never showed it, and
    // a third-person strafe mostly hides it by turning to face the travel, so
    // it surfaced as "a squat while the facing catches up" and on reach-locked
    // side-steps.
    gaitSide = -gaitSide;
    const fwdShare = Math.abs(gaitFwd);
    const sideShare = Math.abs(gaitSide);
    // How much does LATERAL travel dominate? 0 on a forward walk or a 45°
    // diagonal, 1 on a committed strafe. Below it the legs run the ordinary
    // sagittal cycle; at full strafe the pattern switches to a real side-step
    // (the old code stretched the forward cycle sideways — the classic
    // "gliding crab" tell).
    const latDom = _hsat((sideShare - fwdShare) / 0.25) * sideShare;
    // Body-local travel this frame: how far forward and how far sideways the
    // character actually moved along its own axes.
    let teleported = false;
    {
      const yawB = this.group.rotation.y;      // already includes the +Z facing flip
      const fx = Math.sin(yawB), fz = Math.cos(yawB);
      if (this._prevPos == null) this._prevPos = { x: ax, z: az };
      const dx = ax - this._prevPos.x, dz = az - this._prevPos.z;
      // A jump this big is not walking — it is a respawn, a scene teleport or a
      // frame hitch: both feet are simply put down under the new place.
      teleported = (dx * dx + dz * dz) > 0.25;
      this._stepFwd  = teleported ? 0 : dx * fx + dz * fz;
      this._stepSide = teleported ? 0 : dx * Math.cos(yawB) - dz * Math.sin(yawB);
      this._prevPos.x = ax; this._prevPos.z = az;
      if (teleported) this._hipHPrev = null;
    }

    const ps = this._postureSm;
    // ---- feet first ----
    // A foot is not a point at the ankle. It lands on the heel, rolls flat,
    // then rises over the ball and the toe, and while it stands it does not
    // move: not when the hips turn over it, not when the body turns, not when
    // the traveler is nudged along a wall. So a standing foot is a place and a
    // heading in the WORLD (`leg.at`), a moving one travels from where it left
    // to where it will stand next, the hips take the height those feet allow,
    // and the legs are solved last of all, when everything above them has
    // settled (see "the legs" below). Nothing can slide, because nothing that
    // stands is ever posed.
    //
    // Two ways of moving the feet share that: the stride, on the walk's own
    // phase, and single steps, for standing — closing up after a stop, turning
    // on the spot, getting the feet back under a body that has been pushed.
    const legLen = (this.opts.hipY - this.opts.ankleY);
    const strideLen = this._strideLen || legLen * 0.795 * strideK;
    const G = _GAIT, ft = this._foot, A = this._thighLen, Bl = this._shinLen;
    run *= _sstep(0.4, 0.9, gaitFwd);
    // (At a run a foot is down for as long as it takes the ground to pass under
    // the reach of a leg, whatever the length of the step: the rest is flight.)
    const STANCE = G.stance + (Math.min(0.42, 0.50 * legLen / Math.max(0.3, strideLen)) - G.stance) * run;
    const pace = Math.min(1.15, strideLen / (G.step * legLen));
    // Half the fore-aft sweep of a standing foot. NOT half a stride: the body
    // covers two steps per cycle, so during one foot's 62% it travels 1.24 of
    // them, and the foot has to give back exactly that.
    const half = Math.min(legLen * 0.85, STANCE * strideLen) * walkAmt;
    // Backwards is the same stride run in reverse (which is what people do):
    // the toe reaches down behind, the foot rolls flat, the heel leaves last.
    // Sideways nothing rolls: a side-step lands and leaves flat.
    const backw = gaitFwd < -0.05, sagittal = walkAmt * Math.min(1, fwdShare * 1.3);
    const rollK = sagittal * (0.45 + 0.55 * Math.min(1, pace)) * (backw ? 0.8 : 1);
    const shift = (G.shift + 0.10 * run) * half * Math.min(1, fwdShare * 1.3);
    // A phase of the real stride as a phase of the tables.
    const table = (s) => {
      const p = s < STANCE ? s * G.stance / STANCE : G.stance + (s - STANCE) * (1 - G.stance) / (1 - STANCE);
      return !backw ? p : p <= G.stance ? G.stance - p : 1 + G.stance - p;
    };
    const pitchAt = (s) => { const p = _solePitch(table(s)) * rollK; return p > 0 ? p * (1 - 0.22 * run) : p; };
    const bendAt = (pitch) => (pitch > 0 ? pitch - _toePitch(pitch) : 0);
    // Hips sit ~20 cm apart but the feet of a walk come down ~10 cm apart: hung
    // straight from the hips they make a waddle. Standing they stay wider.
    const hipHalf = Math.abs(this.legs[0].hip.position.x);
    const footInset = Math.max(0, hipHalf - 0.046 * (legLen / 0.78)) * walkAmt;

    const legT = this._legT;
    const yawB = this.group.rotation.y;              // includes the +Z facing flip
    const sinY = Math.sin(yawB), cosY = Math.cos(yawB);
    const toF = (x, z) => (x - ax) * sinY + (z - az) * cosY, toS = (x, z) => (x - ax) * cosY - (z - az) * sinY;
    const place = (o, f, s) => { o.x = ax + f * sinY + s * cosY; o.z = az + f * cosY - s * sinY; return controls && controls.footClear ? controls.footClear(o) : o; };
    {
      if (this._yawWas == null || teleported) this._yawWas = yawB;
      const turn = Math.atan2(Math.sin(yawB - this._yawWas), Math.cos(yawB - this._yawWas));
      this._yawWas = yawB;
      const k = Math.min(1, dtB * 14), v = 1 / Math.max(dtB, 0.004);
      this._turnRate = (this._turnRate || 0) + (turn * v - (this._turnRate || 0)) * k;
      this._goF = (this._goF || 0) + (this._stepFwd * v - (this._goF || 0)) * k;
      this._goS = (this._goS || 0) + (this._stepSide * v - (this._goS || 0)) * k;
    }
    // ---- momentum ----
    // A body does not change its pace all at once. Setting off, it tips into the
    // first step and the arms are left behind; pulling up, it leans back on its
    // heels and the arms swing on, and settle. Turning takes the arms round
    // late. (`_surge`: how fast the pace is changing, as a trunk and two
    // hanging arms feel it.)
    {
      const v = 1 / Math.max(dtB, 0.004), lim = (x, m) => Math.max(-m, Math.min(m, x));
      const acc = teleported || this._goWas == null ? 0 : lim((this._goF - this._goWas) * v, 9), spin = teleported || this._turnWas == null ? 0 : lim((this._turnRate - this._turnWas) * v, 25);
      this._goWas = this._goF; this._turnWas = this._turnRate;
      const S = this._surge || (this._surge = { x: 0, v: 0 }), want = lim(acc * 0.017, 0.12);
      S.v += ((want - S.x) * 110 - S.v * 13) * dtB; S.x += S.v * dtB;
      for (const a of this.arms) {
        const L = a.lag;
        L.v += (acc * 1.15 - spin * a.side * 0.16 - L.a * 46 - L.v * 4.6) * dtB; L.a = lim(L.a + L.v * dtB, 0.42);
      }
    }
    // ---- the lie of the ground ----
    // The scene says how high the ground is under the traveler; how that changed
    // over the last steps is its slope, and a foot out in front stands where the
    // slope is by then. (Level ground, which is nearly everywhere: nothing.)
    {
      const S = this._slope || (this._slope = { x: 0, z: 0 }), d = Math.hypot(this._stepFwd, this._stepSide), rise = this._groundWas == null || teleported ? 0 : ay - this._groundWas;
      this._groundWas = ay;
      if (teleported) S.x = S.z = 0;
      else if (d > 0.002) {
        const g = Math.max(-0.35, Math.min(0.35, rise / d)), ux = (this._stepFwd * sinY + this._stepSide * cosY) / d, uz = (this._stepFwd * cosY - this._stepSide * sinY) / d, e = (g - (S.x * ux + S.z * uz)) * Math.min(1, d * 7);
        S.x += ux * e; S.z += uz * e;
        if (Math.abs(S.x) + Math.abs(S.z) < 1e-4) S.x = S.z = 0;
      }
    }
    const slope = this._slope, riseAt = (x, z) => slope.x * (x - ax) + slope.z * (z - az);
    const turnRate = this._turnRate, going = Math.hypot(this._goF, this._goS);
    // Where a foot stands when nobody is going anywhere: under its hip, one a
    // hand's width of nothing ahead of the other, toes a little out. Kneeling,
    // the front foot goes out before the body.
    const homeF = (leg) => (this._kneelStep && leg.side !== this._kneelSide ? 0.385 * (legLen / 0.78) : leg.side * 0.013 * (legLen / 0.78));
    // (With an animal close in front, that foot goes out beside it, the knee
    // turned out after it: nobody kneels on the dog.)
    this._crowded = false;
    if (controls && controls.obstacles) for (const o of controls.obstacles) {
      const f = toF(o.x, o.z), s = toS(o.x, o.z);
      if (f > 0 && f - o.r < 0.50 && Math.abs(s) < o.r + 0.10) this._crowded = true;
    }
    this._kneelOut = (this._kneelOut || 0) + ((this._crowded ? 0.15 : 0.03) - (this._kneelOut || 0)) * Math.min(1, dtB * 6);
    const out = (leg) => (this._kneelStep && leg.side !== this._kneelSide ? this._kneelOut : 0);
    const homeS = (leg) => leg.side * (hipHalf - 0.012 * (legLen / 0.78) + out(leg));
    const homeYaw = (leg) => leg.side * ((leg.side > 0 ? 0.07 : 0.02) + out(leg) * 2.2);
    if (teleported || !this._footed) {
      this._footed = true; this._striding = false;
      for (const leg of this.legs) {
        leg.at = place(leg.at || {}, homeF(leg), homeS(leg)); leg.at.yaw = yawB + homeYaw(leg);
        leg.down = true; leg.step = null; leg.pitch = 0; leg.bend = 0;
        leg.wx = leg.at.x; leg.wy = ay + ft.soleDrop; leg.wz = leg.at.z; leg.wyaw = leg.at.yaw;
      }
    }

    // ---- walking, or standing? ----
    // A walk ends before the body is quite still: once it is clearly dying the
    // last step is the closing one, back foot up beside the front.
    this._goTop = Math.max(going, (this._goTop || 0) * Math.exp(-dtB * 1.5));
    const dying = walkAmt < (this._amtWas || 0) - 1e-4 && going < 0.62 * this._goTop;
    this._amtWas = walkAmt;
    const striding = walkAmt > 0.1 && going > (this._striding ? 0.05 : 0.09) && !dying;
    if (striding && !this._striding) {
      // The first step belongs to the foot that is already in the air, or else
      // to the one that is further behind: put the phase where that foot swings.
      let first = this.legs.find((l) => !l.down);
      if (!first) {
        const behind = (l) => -(toF(l.at.x, l.at.z) * gaitFwd + (toS(l.at.x, l.at.z) - l.side * hipHalf) * gaitSide) + 0.05 * l.side * gaitSide;
        first = behind(this.legs[0]) > behind(this.legs[1]) ? this.legs[0] : this.legs[1];
      }
      const want = (STANCE + 0.21 * (1 - STANCE)) * Math.PI * 2 + Math.PI / 2 - (first.side > 0 ? 0 : Math.PI);
      this._phaseLead = want - walkPhase;
      this._phPrev = null;
      this._stepBucketReset = true;
      for (const leg of this.legs) if (leg.down && Math.abs(leg.pitch) > 0.02) leg._mix = { k: 1, pitch: leg.pitch };
    }
    if (!striding) this._phPrev = null;
    this._striding = striding;
    // ---- hurry step ----
    // A stance that did not begin where a stride puts it (a reversal, a turn in
    // mid-step) would end far out of reach. Nobody holds such a foot down and
    // sinks; they take the next step sooner. So run the phase ahead until the
    // foot leaves from an ordinary place. The lead goes into `walkPhase`
    // itself: legs, arms and the sound of the step stay on one clock.
    if (striding) {
      const dMag = Math.hypot(gaitFwd, gaitSide), halfN = Math.min(legLen * 0.85, STANCE * strideLen);
      if (dMag > 0.3 && halfN > 0.06) {
        let behind = 0;
        for (let i = 0; i < this.legs.length; i++) {
          const leg = this.legs[i], T = legT[i];
          if (!leg.down || T.s == null || T.s > STANCE) continue;
          const pos = -(toF(leg.at.x, leg.at.z) * gaitFwd + (toS(leg.at.x, leg.at.z) - leg.side * (hipHalf - footInset)) * gaitSide) / dMag;
          const la = leg._latAmp == null ? 0.55 : leg._latAmp;
          const startK = (gaitFwd * gaitFwd * (1 - G.shift * Math.sign(gaitFwd)) + gaitSide * gaitSide * la) / (dMag * dMag);
          const margin = 0.07 + 0.05 * (gaitSide * gaitSide) / (dMag * dMag);
          const over = pos + 2 * halfN * (1 - T.s / STANCE) - ((2 - startK) * halfN + margin);
          if (over > 0) behind = Math.max(behind, Math.min(0.3, over / (2 * halfN) * STANCE));
        }
        this._phaseLead += behind * Math.PI * 2 * Math.min(1, dtB * 8);
      }
      // A stride only runs forwards.
      let ph = walkPhase + this._phaseLead;
      if (this._phPrev != null && ph < this._phPrev) { this._phaseLead += this._phPrev - ph; ph = this._phPrev; }
      this._phPrev = ph;
      walkPhase = ph;
    } else walkPhase += this._phaseLead || 0;

    // ---- where each foot is ----
    for (let i = 0; i < this.legs.length; i++) {
      const leg = this.legs[i], T = legT[i], hipS = leg.side * hipHalf;
      let pitch = 0, bend = 0;
      if (striding) {
        let s = ((walkPhase + (leg.side > 0 ? 0 : Math.PI) - Math.PI / 2) / (Math.PI * 2)) % 1;
        if (s < 0) s += 1;
        // Side-steps: the leg on the side of travel leads (steps out, lands
        // early); the other follows and passes in front of it.
        const leadLeg = (leg.side > 0) === (gaitSide > 0);
        if (s >= STANCE || leg._latAmp == null) leg._latAmp = 0.55 + latDom * (leadLeg ? 0.25 : 0.45);
        // No two steps are the same length: ~3% from one to the next, and a
        // standing 1–2% between left and right (everyone has a stronger leg).
        if (leg._stepVar == null) { leg._stepVar = 1; leg._liftVar = 1; }
        const halfL = half * leg._stepVar * (leg.side > 0 ? 1.014 : 0.986);
        const landF = halfL * gaitFwd - shift + latDom * (leadLeg ? -0.03 : 0.08), landS = halfL * gaitSide * leg._latAmp - leg.side * footInset;
        T.s = s; T.swingT = 0;
        if (s < STANCE) {
          pitch = pitchAt(s); bend = bendAt(pitch);
          if (!leg.down) {
            // Footfall. (A little of the stance may already be gone.)
            const gone = 2 * halfL * s / STANCE;
            place(leg.at, landF - gone * gaitFwd, hipS + landS - gone * gaitSide * leg._latAmp);
            leg.at.yaw = yawB + leg.side * 0.02 + Math.max(-0.35, Math.min(0.35, turnRate * 0.16));
            leg.down = true; leg.step = null; leg._mix = null;
          }
          // Coming out of a standstill the sole is still flat while the tables
          // may already have the heel up: ease from the one to the other.
          if (leg._mix) { leg._mix.k = Math.max(0, leg._mix.k - dtB / 0.16); pitch += (leg._mix.pitch - pitch) * leg._mix.k; bend = bendAt(pitch); if (!leg._mix.k) leg._mix = null; }
        } else {
          const u = (s - STANCE) / (1 - STANCE), way = (x) => _swingWay(x, Math.min(1.1, (1 - STANCE) / STANCE), backw, (0.35 + 0.75 * run) * sagittal);
          if (leg.down || !leg.from || leg.step) {
            // It leaves the ground from wherever it really is.
            const f = leg.from || (leg.from = {});
            leg._stepVar = 1 + (Math.random() - 0.5) * 0.075;
            leg._liftVar = 1 + (Math.random() - 0.5) * 0.22;
            f.u = Math.min(0.85, u); f.w = way(f.u);
            f.f = toF(leg.wx, leg.wz); f.s = toS(leg.wx, leg.wz) - hipS; f.yaw = leg.wyaw;
            f.bend = leg.bend || 0; f.dPitch = (leg.pitch || 0) - pitchAt(s);
            f.dh = Math.max(0, leg.wy - ay - _soleLow(ft, leg.pitch || 0, f.bend));
            leg.down = false; leg.step = null; leg._mix = null;
          }
          const f = leg.from, v = Math.max(0, (u - f.u) / (1 - f.u)), w = (way(u) - f.w) / Math.max(1e-3, 1 - f.w), early = 1 - _sstep(0, 0.35, v);
          const pLand = pitchAt(0), bLand = bendAt(pLand);
          pitch = pitchAt(s) + f.dPitch * early;
          bend = f.bend * (1 - _sstep(0, 0.30, v)) + bLand * _sstep(0.7, 1, v);
          const toZ = landF + _rockZ(ft, pLand, bLand);
          const clear = _curve(G.clear, backw ? 1 - u : u) * legLen * walkAmt * (0.55 + 0.45 * Math.min(1, pace)) * leg._liftVar * (f.u > 0.05 ? _sstep(0, 0.3, v) : 1)
            + run * (0.10 + 0.07 * Math.min(1.4, strideLen / legLen)) * legLen * Math.sin(Math.PI * Math.pow(u, 0.85));
          const fN = f.f + (toZ - f.f) * w, sN = f.s + (landS - f.s) * w, land = yawB + leg.side * 0.02 + Math.max(-0.35, Math.min(0.35, turnRate * 0.16));
          place(T, fN, hipS + sN);
          T.y = ay + _soleLow(ft, pitch, bend) + clear + f.dh * early;
          T.yaw = f.yaw + Math.atan2(Math.sin(land - f.yaw), Math.cos(land - f.yaw)) * _sstep(0, 0.85, v);
          T.swingT = u; T.landF = toZ; T.landS = landS; T.landY = _soleLow(ft, pLand, bLand);
        }
      } else {
        T.s = null; T.swingT = 0;
        leg._mix = null; leg.from = null;
        if (!leg.down && !leg.step) {
          // Stopped in mid-stride: finish the step, down to where it belongs.
          const far = Math.hypot(toF(leg.wx, leg.wz) - homeF(leg), toS(leg.wx, leg.wz) - homeS(leg));
          leg.step = { t: 0, dur: 0.15 + Math.min(0.15, far * 0.45), x: leg.wx, z: leg.wz, yaw: leg.wyaw, pitch: leg.pitch || 0, bend: leg.bend || 0,
            dh: Math.max(0, leg.wy - ay - _soleLow(ft, leg.pitch || 0, leg.bend || 0)), up: 0.012, far };
        }
        // What a stride left under this foot (a raised heel) settles.
        pitch = leg.down ? (leg.pitch || 0) * Math.exp(-dtB * 11) : 0;
        if (Math.abs(pitch) < 1e-3) pitch = 0;
        if (leg.down && ps.crouch + (this._reachAssist ? this._reachAssist.crouch : 0) > 0.4) {
          // Nobody squats that deep on flat feet: the heels come up.
          pitch = Math.max(pitch, 0.34 * _sstep(0.5, 1, Math.max(ps.crouch, this._reachAssist ? this._reachAssist.crouch : 0)) * (1 - (this._kneelK || 0)));
        }
        bend = bendAt(pitch);
      }
      T.pitch = pitch; T.bend = bend; T.stepU = 0;
    }
    // ---- single steps ----
    if (!striding) {
      const posed = !this._kneelStep && (ps.lean > 0.2 || ps.crouch > 0.25 || (ps.hinge || 0) > 0.25 || this._reachAssist.crouch > 0.25 || (this._kneelK || 0) > 0.05);
      const still = going < 0.03 && Math.abs(turnRate) < 0.12;
      this._stillT = still ? (this._stillT || 0) + dtB : 0;
      if (!this.legs.some((l) => l.step)) {
        // Which foot is worse off? A heading error counts for more turned in
        // than turned out: that is what a hip has less of.
        let worst = null, most = 1;
        const fine = this._stillT > 0.3;
        for (const leg of this.legs) {
          if (this._kneelStep && leg.side === this._kneelSide) continue;
          const offF = toF(leg.at.x, leg.at.z) - homeF(leg), offS = toS(leg.at.x, leg.at.z) - homeS(leg), off = Math.hypot(offF, offS);
          const tw = Math.atan2(Math.sin(leg.at.yaw - yawB - homeYaw(leg)), Math.cos(leg.at.yaw - yawB - homeYaw(leg)));
          // (One foot a little ahead of the other is how people stand; feet
          // too close or too wide is not.)
          const need = Math.max(posed ? off / (ps.lean > 0.2 && ps.crouch < 0.25 ? 0.15 : 0.24) : Math.hypot(offF / (fine && !leg.pitch ? 0.10 : 0.13), offS / (fine ? 0.05 : 0.09)), Math.abs(tw) * (tw * leg.side < 0 ? 1.25 : 1) / (posed ? 1.1 : fine ? 0.22 : 0.42));
          if (need > most) { most = need; worst = leg; worst._far = off; worst._tw = Math.abs(tw); }
        }
        if (worst) {
          const hurry = Math.min(0.14, Math.abs(turnRate) * 0.04 + going * 0.15 + (worst.pitch ? 0.08 : 0));
          worst.step = { t: 0, dur: 0.40 - hurry + Math.min(0.08, worst._far * 0.2), x: worst.wx != null ? worst.wx : worst.at.x, z: worst.wz != null ? worst.wz : worst.at.z,
            yaw: worst.at.yaw, pitch: worst.pitch || 0, bend: worst.bend || 0, dh: 0, up: 0.030 + Math.min(0.022, worst._far * 0.08 + worst._tw * 0.02), far: worst._far + worst._tw * 0.2 };
          worst.down = false;
        }
      }
      for (let i = 0; i < this.legs.length; i++) {
        const leg = this.legs[i], T = legT[i], st = leg.step;
        if (!st) continue;
        st.t += dtB;
        const u = Math.min(1, st.t / st.dur), left = Math.max(0, st.dur - st.t), e = _sstep(0, 1, u), lift = Math.sin(Math.PI * Math.min(1, u * 1.06));
        const goF = homeF(leg) + Math.max(-0.12, Math.min(0.12, this._goF * left)), goS = homeS(leg) + Math.max(-0.12, Math.min(0.12, this._goS * left));
        const yaw = yawB + homeYaw(leg) + Math.max(-0.55, Math.min(0.55, turnRate * (left + 0.10)));
        place(T, goF, goS);
        const x1 = T.x, z1 = T.z;
        T.stepU = u; T.landF = toF(x1, z1); T.landS = toS(x1, z1) - leg.side * hipHalf;
        if (u >= 1) {
          leg.at.x = x1; leg.at.z = z1; leg.at.yaw = yaw; leg.down = true; leg.step = null; leg.pitch = 0;
          T.pitch = 0; T.bend = 0;
          if (st.far > 0.10 && window.PhobiaAudio?.footstep) {
            try { window.PhobiaAudio.footstep(0.16 + Math.min(0.16, st.far * 0.4), this.opts.surface, { side: leg.side, speed: 0.3, at: { x: x1, y: ay, z: z1 } }); } catch {}
          }
          continue;
        }
        const away = 1 - _sstep(0, 0.4, u);
        T.pitch = st.pitch * away + 0.20 * Math.sin(Math.PI * Math.min(1, u * 1.5)) * (u < 0.667 ? 1 : 0) * Math.min(1, st.up / 0.03) - 0.05 * _sstep(0.6, 0.85, u) * (1 - _sstep(0.85, 1, u));
        T.bend = st.bend * away;
        T.x = st.x + (x1 - st.x) * e; T.z = st.z + (z1 - st.z) * e;
        T.yaw = st.yaw + Math.atan2(Math.sin(yaw - st.yaw), Math.cos(yaw - st.yaw)) * e;
        T.y = ay + _soleLow(ft, T.pitch, T.bend) + st.up * lift * (legLen / 0.78) + st.dh * away;
      }
    }
    // ---- feet that stand ----
    for (let i = 0; i < this.legs.length; i++) {
      const leg = this.legs[i], T = legT[i];
      T.planted = leg.down;
      if (leg.down) {
        const at = leg.at;
        // A foot can only be left behind so far, in heading or in distance:
        // past that it turns on its ball, or is drawn along.
        let tw = Math.atan2(Math.sin(at.yaw - yawB), Math.cos(at.yaw - yawB));
        const inw = tw * leg.side < 0 ? 0.62 : 0.95;
        if (Math.abs(tw) > inw) { tw = Math.sign(tw) * inw; at.yaw = yawB + tw; }
        const rock = _rockZ(ft, T.pitch, T.bend), dx = Math.sin(at.yaw), dz = Math.cos(at.yaw);
        const f = toF(at.x, at.z) + rock * Math.cos(tw), s = toS(at.x, at.z) - leg.side * hipHalf + rock * Math.sin(tw), far = Math.hypot(f, s), most = (A + Bl) * 0.90;
        if (far > most) { const k = 1 - most / far; at.x -= (f * sinY + s * cosY) * k; at.z -= (f * cosY - s * sinY) * k; }
        T.x = at.x + dx * rock; T.z = at.z + dz * rock; T.y = ay + _soleLow(ft, T.pitch, T.bend); T.yaw = at.yaw;
      }
      T.f = toF(T.x, T.z); T.sd = toS(T.x, T.z) - leg.side * hipHalf;
      leg.wx = T.x; leg.wy = T.y; T.y += riseAt(T.x, T.z); T.tilt = -Math.atan(slope.x * Math.sin(T.yaw) + slope.z * Math.cos(T.yaw)); leg.wz = T.z; leg.wyaw = T.yaw; leg.pitch = T.pitch; leg.bend = T.bend;
      T.ankleH = T.y - ay;
    }

    // ---- how high the pelvis rides ----
    // Not a hand-drawn bob: the highest the hips can sit while every standing
    // foot is still reached with the bend a knee carries at that moment. The
    // rise and fall of a walk is a CONSEQUENCE of the legs, and taking it from
    // them is what keeps both feet down while both are on the ground.
    const hipStand = legLen + ft.soleDrop, sinkMax = 0.135 * (legLen / 0.78);
    // How high the pelvis can sit over an ankle at (f, sd, h) with that leg
    // `L` long. The hip joints ride on a pelvis that lists, turns and sways.
    const list = Math.sin(this.hips.rotation.z) * hipHalf, fore = -Math.sin(this.hips.rotation.y) * hipHalf, over = this._swayX || 0;
    const capOver = (leg, L, f, sd, h) => { const a = f - fore * leg.side, b = sd - over; return h + Math.sqrt(Math.max(0, L * L - a * a - b * b)) - list * leg.side; };
    // The lower of two, eased where they change over, or the pelvis has a
    // corner there.
    const lower = (a, b) => { const soft = 0.012, d = Math.abs(a - b); return Math.min(a, b) - (d < soft ? (soft - d) * (soft - d) / (4 * soft) : 0); };
    let hipH = Infinity;
    if (striding) {
      for (let i = 0; i < 2; i++) {
        const T = legT[i];
        if (!T.planted) continue;
        hipH = lower(hipH, capOver(this.legs[i], _legReach(_curve(G.kneeKeys, table(T.s)) + run * 0.20 * Math.sin(Math.PI * Math.min(1, T.s / STANCE)), A, Bl), T.f, T.sd, T.ankleH));
      }
      const flying = !Number.isFinite(hipH);
      if (flying) hipH = this._hipWalk == null ? hipStand : this._hipWalk;
      // Before a foot lands the body is already on its way down to it.
      for (let i = 0; i < 2; i++) {
        const T = legT[i];
        if (T.planted) continue;
        const next = lower(hipH, capOver(this.legs[i], _legReach(_curve(G.kneeKeys, table(0)), A, Bl), T.landF, T.landS, T.landY + (slope.x * sinY + slope.z * cosY) * T.landF));
        hipH += (next - hipH) * _sstep(0.30, 1, T.swingT);
      }
      // Walking never sinks the hips into a squat; a foot that cannot be
      // reached simply lifts early, as it would.
      hipH = Math.max(hipH, hipStand - sinkMax);
      hipH = hipStand + (hipH - hipStand) * walkAmt;
      this._hipWalk = hipH;
      // A run bounces: lowest over the standing foot, highest between two of
      // them. The legs give with it; hung from their reach, as in a walk, the
      // body fell nine centimetres in one frame at every landing.
      if (run > 0.001) {
        const q = (legT[0].s % 0.5) * 2, big = Math.min(1.3, strideLen / legLen);
        hipH += (hipStand - (0.034 + 0.024 * big + (0.012 + 0.016 * big) * Math.cos(Math.PI * 2 * (q - STANCE))) * (legLen / 0.78) - hipH) * _sstep(0, 0.7, run);
      }
    } else { hipH = hipStand; this._hipWalk = null; }
    // Whatever the pace, a foot that stands is reached. (Not under a scene's
    // own lean: that moves the hips on purpose.)
    for (let i = 0; i < 2; i++) {
      const T = legT[i];
      if (!T.planted) continue;
      const cap = capOver(this.legs[i], (A + Bl) * 0.9985, T.f, T.sd, T.ankleH);
      if (cap < hipH && run < 0.3) hipH = Math.max(cap, hipStand - sinkMax);
    }
    // A step out from standing: the hips come down with the foot, not after it.
    if (!striding) for (let i = 0; i < 2; i++) {
      const T = legT[i];
      if (T.planted || !T.stepU) continue;
      const cap = Math.max(capOver(this.legs[i], (A + Bl) * 0.9985, T.landF, T.landS, ft.soleDrop), hipStand - sinkMax);
      if (cap < hipH) hipH += (cap - hipH) * _sstep(0.15, 1, T.stepU);
    }
    // The pelvis rises no faster than a walk ever asks; sinking is free, since
    // a foot is only ever out of reach when the pelvis is too HIGH.
    if (this._hipHPrev != null && hipH > this._hipHPrev) hipH = Math.min(hipH, this._hipHPrev + Math.min(0.95 * dtB, striding ? 1 : (hipH - this._hipHPrev) * (1 - Math.exp(-dtB * 11))));
    this._hipHPrev = hipH;

    // ---- trunk compliance ----
    // A real spine absorbs most of the pelvis's rise and fall. On a rigid chain
    // the head follows the pelvis one to one, and that leaves a correct walk
    // still reading as a doll bouncing on springs.
    if (this._hipMean == null) this._hipMean = hipH;
    this._hipMean += (hipH - this._hipMean) * Math.min(1, dtB * 1.0);
    const bobDev = Math.max(-0.05, Math.min(0.05, hipH - this._hipMean)) * 0.28 * walkAmt;
    this.spine.position.y = this._spineY0 - bobDev * 0.42;
    this.chest.position.y = this._chestY0 - bobDev * 0.38;
    this.neck.position.y  = this._neckY0  - bobDev * 0.32;

    // ---- weight ----
    // Over the standing foot: the pelvis moves across to it and lists a little
    // toward the leg that is in the air. Standing, the weight wanders slowly
    // from one leg to the other, and the eased knee is the other one's.
    // The upper body has the walk's phase too, but not its jumps: setting off or
    // turning about puts the feet on another beat at once, and arms cannot.
    {
      if (this._upPh == null) this._upPh = this._upWas = walkPhase;
      const d = walkPhase - this._upWas, off = walkPhase - this._upPh - d; this._upWas = walkPhase;
      this._upPh += Math.abs(d) < 0.5 ? d : 0;
      const e = Math.atan2(Math.sin(walkPhase - this._upPh), Math.cos(walkPhase - this._upPh));
      this._upPh += walkAmt < 0.05 && Math.abs(off) > 1e-6 ? e : e * Math.min(1, dtB * 7);
    }
    const upPhase = this._upPh;
    const listing = Math.sin(upPhase - 0.9) * walkAmt * this.bt.sway;
    // Nobody stands on both legs alike: the weight is on one hip, and every few
    // seconds it goes over to the other.
    if (striding) { this._shiftT = 0.9; this._shiftTo = 0; }
    else if ((this._shiftT = (this._shiftT == null ? 0.9 : this._shiftT) - dtB * (1 + fearK)) <= 0) {
      this._shiftSide = -(this._shiftSide || (Math.random() < 0.5 ? 1 : -1));
      this._shiftTo = this._shiftSide * (0.62 + Math.random() * 0.38);
      this._shiftT = 5 + Math.random() * 7;
    }
    {
      const up = this.legs.find((l) => l.step), H = legLen / 0.78, busy = Math.min(1, ps.crouch * 2 + (hands && hands._reach ? 0.7 : 0) + (this._throwAct ? 1 : 0));
      const want = striding ? -Math.cos(walkPhase) * 0.019 * walkAmt * (1 - 0.5 * run) : up ? -up.side * 0.026 : ((this._shiftTo || 0) * 0.052 + _wob(t * 0.8, 3.1) * 0.004) * (1 - busy);
      const S = this._swayS || (this._swayS = { x: 0, v: 0 }), w = this._swayW = (this._swayW || 3) + ((striding ? 14 : up ? 13 : 3.0) - (this._swayW || 3)) * Math.min(1, dtB * 10);
      this._swayX = ease(S, want * H, w, dtB);
    }
    const swayX = this._swayX, rollIdle = swayX / (0.052 * legLen / 0.78) * idleFactor;
    const weightRoll = Math.sin(upPhase) * walkAmt * this.bt.sway + rollIdle * 0.5;

    // ---------- Posture (smoothed lerp toward the scene's targets) ----------
    const pt = this.posture;
    const lerpRate = Math.min(1, dtB * 4.5);
    ps.lean       += (pt.lean       - ps.lean      ) * lerpRate;
    ps.crouch     += (pt.crouch     - ps.crouch    ) * lerpRate;
    ps.armSpread  += (pt.armSpread  - ps.armSpread ) * lerpRate;
    ps.reach      += (pt.reach      - ps.reach     ) * lerpRate;
    ps.reachHeight += (pt.reachHeight - ps.reachHeight) * lerpRate;
    ps.hinge = (ps.hinge || 0) + ((pt.hinge || 0) - (ps.hinge || 0)) * lerpRate;

    // ---------- World-anchored contact ----------
    // Resolved BEFORE the spine and legs, because touching something is a
    // whole-body act: the arm alone can't reach a dog's back, so the knees and
    // the spine have to take part. Solving it after the crouch (as the old
    // code did) is why a "pet" was an arm waving 25 cm short of the animal.
    // (A thing let go of is still where the hand comes FROM: the arm and the
    // back leave it as they came to it, and are not simply at rest again.)
    let contact = null;
    if (this.cameraMode === "tp" && hands && (hands._reach || hands._reachWas)
        && hands._reachStrength > 0.004 && hands._reachWorld) {
      const r = hands._reach || hands._reachWas;
      contact = {
        live: !!hands._reach && !hands._reachAway,
        k: hands._reachStrength,
        side: r.hand === "left" ? 1 : (r.hand === "both" ? 0 : -1),
        world: hands._reachWorld,
        normal: r.normal || null,
        spreadAxis: r.spreadAxis || r.axis,
        surface: r.contact,
        r,
        // Two hands on a bar: each takes its own place along it (the lateral
        // half-gap the first-person hands already honour).
        spread: r.hand === "both" ? (r.spread || 0) : 0,
      };
      // How far short is the arm? Measure shoulder → target and let the body
      // make up the difference by bending, exactly like a person would.
      const armLen = (this._upperLen + this._foreLen) * 0.94;
      const shY = this.group.position.y + this.opts.chestTopY - 0.02;
      const dxz = Math.hypot(contact.world.x - this.group.position.x,
                             contact.world.z - this.group.position.z);
      const need = Math.hypot(dxz, shY - contact.world.y);
      const over = need - armLen;
      // The knees bend for what is low down; for a thing on a table, or higher,
      // people fold at the hips and leave their knees alone.
      const low = 1 - _sstep(0.42, 0.86, contact.world.y - this.group.position.y), lowness = _hsat((shY - contact.world.y) / 0.75);
      contact.autoCrouch = _hsat(over / 0.40) * lowness * low * contact.k;
      contact.autoLean   = _hsat(over / 0.42) * (0.94 + 0.16 * (1 - lowness)) * contact.k;
      // …and whatever the arm was still short by last frame, the back makes up.
      let short = 0; for (const arm of this.arms) if (contact.side === 0 || contact.side === arm.side) short = Math.max(short, arm.short || 0);
      this._leanMore = Math.max(0, Math.min(0.75, (this._leanMore || 0) + (contact.k > 0.4 ? (short > 0.002 ? Math.min(0.06, short) * 26 : over < 0 ? -0.9 : -0.10) : -1.2) * dtB));
      contact.autoLean = Math.min(1.5, contact.autoLean + this._leanMore * contact.k);
      // The floor itself is a long way down: fold right over the knee for it.
      if (low > 0.3 && contact.k > 0.4 && short > 0.004 && this._leanMore > 0.4) this._foldMore = Math.min(1, (this._foldMore || 0) + Math.min(0.08, short) * 30 * dtB);
      if (dxz > 0.05 && !(this._stepIn > 0)) { this._stepInX = (contact.world.x - this.group.position.x) / dxz; this._stepInZ = (contact.world.z - this.group.position.z) / dxz; }
      if (contact.side && low > 0.2 && contact.k > 0.4 && short > 0.01 && this._leanMore > 0.45 && !this._crowded) this._stepIn = Math.min(0.30, (this._stepIn || 0) + Math.min(0.9, short * 9) * dtB);
      // A wall can simply be walked up to, until it is a bent arm away.
      if (contact.side && !this._crowded && low < 0.2 && contact.k > 0.2 && r.grip === "flat" && r.normal && Math.abs(r.normal.y) < 0.35) {
        const want = Math.max(0, Math.min(0.30, dxz + (this._stepIn || 0) - 0.50));
        if (want > 0.05 && want > (this._stepIn || 0)) this._stepIn = Math.min(want, (this._stepIn || 0) + 0.65 * dtB);
      }
      // How hard is this reach, and has it actually LANDED? Both feed the face
      // below: reaching out to your limit is visible work, and the moment a
      // frightened hand lands on a warm animal is the emotional beat this whole
      // scene exists for. Touching something used to leave the face blank.
      //
      // "Landed" is measured, from where the palm really was last frame, after
      // the whole body has had its say.
      contact.strain = _hsat(over / 0.30) * contact.k;
      const gap = this._contactGap == null ? 9 : this._contactGap, landed = _hsat((0.10 - gap) / 0.07);
      contact.landed = contact.surface ? landed * contact.k : 0;
    }
    if (!(contact && contact.k > 0.4)) this._foldMore = Math.max(0, (this._foldMore || 0) - 1.8 * dtB);
    if (!contact && this._stepIn > 0) this._stepIn = Math.max(0, this._stepIn - 0.6 * dtB);
    if (!contact) { this._contactGap = null; this._leanMore = Math.max(0, (this._leanMore || 0) - 1.2 * dtB); }
    this._contactStrain = (this._contactStrain || 0)
      + ((contact ? contact.strain : 0) - (this._contactStrain || 0)) * Math.min(1, dtB * 4);
    this._contactLanded = (this._contactLanded || 0)
      + ((contact ? contact.landed : 0) - (this._contactLanded || 0)) * Math.min(1, dtB * 2.2);
    if (this._reachAssist == null) this._reachAssist = { crouch: 0, lean: 0 };
    const assistRate = Math.min(1, dtB * 5);
    this._reachAssist.crouch += ((contact ? contact.autoCrouch : 0) - this._reachAssist.crouch) * assistRate;
    this._reachAssist.lean   += ((contact ? contact.autoLean   : 0) - this._reachAssist.lean  ) * assistRate;
    const assistCrouch = this._reachAssist.crouch;
    const assistLean   = this._reachAssist.lean;

    // ---------- Spine ----------
    // With a real chain the lean is spread across pelvis→spine→chest, which is
    // how a back actually bends; a single hinge at the chest reads as a doll
    // folding at the sternum.
    // Walking is a controlled fall forward, and the faster you go the further
    // you lean into it. A fixed lean read as strolling at every pace.
    const walkLean = walkAmt * (0.030 + 0.055 * speedNorm + 0.15 * run);
    const postureLean = (this.cameraMode === "tp" ? ps.lean : 0) * 0.42;
    // Seen from inside, the walk's forward lean only pushes the chest up into
    // the frame, and a head tipped down to look at the feet takes the chest
    // back out of the way (that is how anyone sees past their own shirt).
    let fpBack = 0;
    if (this.cameraMode !== "tp" && controls) {
      const dn = Math.max(0, Math.sin(-(controls.pitch || 0)));
      fpBack = 0.13 * dn * dn;
    }
    const totalLean = (this.cameraMode === "tp" ? walkLean : walkLean * 0.25) + postureLean - fpBack;
    // Hip hinge for reach assist — applied to the spine chain below so it
    // carries the shoulders forward rather than just tilting the chest.
    // A scene can ask for the same fold directly (`posture.hinge`): leaning
    // out over a railing, bending to look at something on the floor. Third
    // person only, like the posture lean — in first person the camera is the
    // head and the scene moves it itself.
    const sceneHinge = this.cameraMode === "tp" ? (ps.hinge || 0) : 0;
    const hinge = Math.min(1.1, assistLean * 0.62 + sceneHinge * 0.62);
    // Walk-start commitment: rising walkAmt tips the torso into the first
    // step — real walking begins with a fall forward, not an upright glide.
    // And it ends with the back held up over the heels until the feet are under it.
    this._startLeanSm = walkAmt * 0.040 + this._surge.x;
    // ---- the toss, as far as the whole body has a part in it ----
    // The weight goes back and the shoulders turn away; then it all comes
    // through. (The arm itself is posed last: see "the toss" below.)
    let toss = null;
    if (this._throwAct) {
      const A = this._throwAct, K = _TOSS, end = K.length - 1;
      A.t += dtB;
      const tt = A.t / A.release;
      if (tt >= K[end][0]) this._throwAct = null;
      else {
        let i = 1; while (i < end && tt > K[i][0]) i++;
        // (a smooth line through the keys: a swing does not stop at each)
        const a0 = K[i - 1], a1 = K[i], h = a1[0] - a0[0], f = (tt - a0[0]) / h, p = K[i - 2], n = K[i + 1], amp = A.soft ? 0.72 : 1;
        toss = [tt];
        for (let j = 1; j < a0.length; j++) {
          const m0 = p ? (a1[j] - p[j]) / (a1[0] - p[0]) * h : 0, m1 = n ? (n[j] - a0[j]) / (n[0] - a0[0]) * h : 0, d = a1[j] - a0[j];
          const v = j === 3 ? a0[j] + d * f * f * (3 - 2 * f) : a0[j] + f * (m0 + f * (3 * d - 2 * m0 - m1 + f * (m0 + m1 - 2 * d)));
          toss.push(j === 1 || j > 3 ? v * amp : v);
        }
        toss.side = A.side;
      }
    }
    // Hip counter-twist: the pelvis leads each stride while the thorax
    // counter-rotates above it — the hallmark of a real walk cycle. In a bone
    // CHAIN the chest inherits the pelvis, so its local yaw must overshoot to
    // land the shoulders on the opposite side.
    if (this._hipTwist === undefined) this._hipTwist = 0;
    // Pelvis leads the stride while the thorax counter-rotates — in ANY travel
    // direction. Side-steps and pivots get the same counter-twist (scaled a
    // touch softer), which the old fwd-only gate froze out.
    const hipTwistTarget = Math.sin(upPhase) * walkAmt
      * Math.max(fwdShare, sideShare * 0.8);
    this._hipTwist += (hipTwistTarget - this._hipTwist) * Math.min(1, dtB * 15);
    // Pelvic lead trimmed to clinical range: ±0.085 rad ≈ ±4.9° at full
    // stride (gait-lab norm ±4–5°; the old 0.105 measured ±5.6° on the live
    // rig and, combined with the chest overshoot below, read as a swagger
    // from the third-person back view).
    const pelvisYaw = -this._hipTwist * (0.085 + 0.045 * run);
    // The shoulders go the other way, about as far, and a moment later. (They
    // used to turn by half of that, and seen from behind the back was a board
    // carried along by two legs.)
    const ribYaw = Math.sin(upPhase - 0.22) * walkAmt * Math.max(fwdShare, sideShare * 0.5) * Math.min(1.1, 0.35 + 0.65 * pace) * (0.100 + 0.110 * run);
    const gaitRoll = listing;
    const commitLean = (this._startLeanSm || 0) * (this.cameraMode === "tp" ? 1 : 0.25);
    // ---- bank into the turn ----
    // Walk a curve and you lean into it; the faster and tighter the turn, the
    // more. Without it a turning character stays bolt upright and pivots like a
    // turret, which is the single most obvious thing missing from a walk that
    // is otherwise correct step for step.
    {
      const yawNow = this._camYawSm || 0;
      if (this._bankPrevYaw == null) this._bankPrevYaw = yawNow;
      let dY = yawNow - this._bankPrevYaw;
      while (dY > Math.PI) dY -= Math.PI * 2;
      while (dY < -Math.PI) dY += Math.PI * 2;
      this._bankPrevYaw = yawNow;
      const yawRate = dtB > 1e-5 ? dY / dtB : 0;
      // NEGATED: a positive rotation.z raises the character's LEFT side, which
      // tips the body to its right. Turning left has to lean left, so the sign
      // flips. (Measured: the unflipped version threw the head 28 mm to the
      // OUTSIDE of the turn — a motorcycle leaning the wrong way.)
      const want = Math.max(-0.13, Math.min(0.13, -yawRate * speedNorm * walkAmt * 0.085));
      this._bankSm = (this._bankSm || 0) + (want - (this._bankSm || 0)) * Math.min(1, dtB * 3.5);
    }
    const bank = this._bankSm || 0;
    // ---- micro-motion ----
    // Small, slow, uncorrelated-looking drift on the trunk and neck. Amplitudes
    // are deliberately below the threshold of "I can see that moving" — the
    // point is that the silhouette is never twice the same.
    const wobT = t * (0.8 + 0.5 * walkAmt);
    const wobA = 0.010 + 0.006 * walkAmt;
    const wobSpineX = _wob(wobT, 1.7) * wobA * 0.5;
    const wobSpineZ = _wob(wobT, 4.1) * wobA;
    const wobChestY = _wob(wobT, 7.3) * wobA * 0.9;
    const wobNeckX = _wob(wobT, 11.9) * wobA * 0.7;
    const tw = toss ? toss.side * toss[4] * toss[3] : 0, tb = toss ? toss[5] * toss[3] : 0;
    this.hips.rotation.set(hinge * 0.45 + commitLean * 0.35 + tb * 0.5, pelvisYaw + tw * 0.08, gaitRoll * 0.070 + rollIdle * 0.078 + bank * 0.30);
    // (Where the shoulders are to be, less what the pelvis has turned already:
    // the lower back takes a little over half of it.)
    const twist = ribYaw - pelvisYaw;
    this.spine.rotation.set(totalLean * 0.35 + hinge * 0.35 + commitLean * 0.40 + wobSpineX + tb * 0.4, twist * 0.55 + tw * 0.12,
      -gaitRoll * 0.044 - rollIdle * 0.050 + bank * 0.42 + wobSpineZ);
    // The shoulder over the standing leg drops as that hip comes up.
    this.chest.rotation.set(totalLean * 0.65 + hinge * 0.20 + commitLean * 0.55 + tb * 0.4, twist * 0.45 + wobChestY + tw * 0.22,
      -gaitRoll * 0.056 - rollIdle * 0.048 + bank * 0.28);

    // Crouch — bent KNEES, not a shrunken torso: the hips drop by what a leg
    // folded that far has lost (see "the legs"), and the feet stay where they are.
    const crouchAmt = Math.max(ps.crouch, assistCrouch);
    if (crouchAmt > 0.01) {
      const c = crouchAmt;
      // Squatting tips the torso forward — sitting bolt upright in a deep
      // crouch is a pose no balanced human holds.
      this.spine.rotation.x += c * 0.24;
      this.chest.rotation.x += c * 0.26;
    }
    // ---- One-knee kneel ----
    // Greeting a dog from a full squat — heels up, both knees jutting — read
    // as a sumo crouch. A person who gets down to a dog kneels: the knee on
    // the reaching side goes to the floor, the other foot plants forward and
    // the free hand rests on that knee (the thigh brace below finds it). Only
    // for a deep, still, live contact; the squat still covers everything else.
    {
      const kneelWant = (contact && walkAmt < 0.15) ? _sstep(0.30, 0.70, crouchAmt) : 0;
      if (this._kneelK == null) this._kneelK = 0;
      this._kneelK += (kneelWant - this._kneelK) * Math.min(1, dtB * (kneelWant > this._kneelK ? 3.2 : 4.5));
      const kk = this._kneelK;
      if (kk < 0.02) this._kneelSide = contact && contact.side ? contact.side : 1;
      this._kneeling = kk > 0.3 ? this._kneelSide : 0;
      // The other foot steps out in front first; coming up it is drawn back.
      this._kneelStep = kneelWant > 0.15 && this._kneelK < 0.999 || kk > 0.55;
      if (kk > 0.001) {
        const e = kk * kk * (3 - 2 * kk);
        // Kneeling, the back is upright under the head, not folded over it.
        this.spine.rotation.x -= e * crouchAmt * 0.14;
        this.chest.rotation.x -= e * crouchAmt * 0.12;
      }
      const fold = _sstep(0, 1, this._foldMore || 0);
      this.hips.rotation.x += fold * 0.36; this.spine.rotation.x += fold * 0.18;
      this._sit = fold * kk * 0.62;
    }

    // ---------- the legs ----------
    // Everything above them is where it will be this frame: now put the pelvis
    // at the height the feet allow and reach for each foot. Solved in the world,
    // so a pelvis that tips, lists and turns takes nothing off a standing sole.
    const floorY = this._floorY = ay;
    {
      // Crouched, the hips drop by exactly what bent legs lose, and go back a
      // little, as they must to stay over the feet.
      const c = crouchAmt, kk = this._kneelK || 0, e = kk * kk * (3 - 2 * kk);
      const squat = (A + Bl) - (A * Math.cos(1.10 * c) + Bl * Math.cos(1.05 * c)), soft = 0.0022 * idleFactor * (1 - c);
      let hipY = hipH - squat - soft * (legLen / 0.78) - (toss ? Math.abs(toss[6]) * toss[3] * 0.022 * (1 - walkAmt) : 0);
      hipY += (A * Math.cos(this._sit || 0) + 0.050 * (legLen / 0.78) - hipY) * e;      // on one knee: a thigh, and the knee under it
      this.hips.position.set(this._hips0.x + swayX * (1 - e), this._hips0.y, this._hips0.z - (0.085 * c * (1 - e) + 0.05 * hinge * (1 - c) - (toss ? toss[6] * toss[3] * 0.045 : 0)) * (legLen / 0.78));
      this.group.position.y = floorY + hipY - this._hips0.y;
      this.hips.updateWorldMatrix(true, false);
      let over = 0;
      for (let i = 0; i < this.legs.length; i++) {
        const leg = this.legs[i], T = legT[i];
        if (!T.planted || (e > 0.02 && leg.side === this._kneelSide)) continue;
        _bV1.copy(leg.hip.position).applyMatrix4(this.hips.matrixWorld);
        const L = (A + Bl) * 0.9992, dx = T.x - _bV1.x, dz = T.z - _bV1.z;
        over = Math.max(over, _bV1.y - T.y - Math.sqrt(Math.max(0, L * L - dx * dx - dz * dz)));
      }
      over = Math.min(0.2, over);
      // (Breaking into a run a foot can land a little out of reach. It touches
      // down a moment late; the body does not fall to meet it.)
      if (striding && run > 0.02) over = Math.max(Math.min(over, (this._overWas || 0) + dtB), (this._overWas || 0) - dtB * 0.8);
      this._overWas = over;
      if (over > 1e-5) { this.group.position.y -= over; this.hips.updateWorldMatrix(true, false); }
      this.hips.matrixWorld.decompose(_bV2, _bQ1, _bV3);
      _bQ1.invert();
      for (let i = 0; i < this.legs.length; i++) {
        const leg = this.legs[i], T = legT[i];
        _bV1.copy(leg.hip.position).applyMatrix4(this.hips.matrixWorld);
        // A runner's trailing leg leaves the ground a little bent, and never
        // snaps straight behind them.
        let give = 1;
        if (!T.planted && run > 0) {
          const d = Math.hypot(T.x - _bV1.x, T.y - _bV1.y, T.z - _bV1.z) / (A + Bl);
          if (d > 0.945) give = 1 + ((0.945 + 0.03 * (1 - Math.exp((0.945 - d) / 0.03))) / d - 1) * run;
        }
        placeLeg(leg, _bQ1, (T.x - _bV1.x) * give, (T.y - _bV1.y) * give, (T.z - _bV1.z) * give, T.yaw, T.pitch + T.tilt, T.bend, A, Bl, leg.side === this._kneelSide ? e : 0, yawB, this._sit || 0);
      }
      this.group.updateMatrixWorld(true);
      // (The group's origin sinks as the legs fold: the contact shadow stays.)
      if (this.shadow) { this.shadow.position.y = 0.005 - (this.group.position.y - floorY); }
      // Publish the head's own vertical travel, relative to its running mean.
      // This IS the walk's bob — the pelvis's rise and fall after the spine has
      // absorbed most of it — and the FP camera rides it (setBobSource) so the
      // view and the body can never tell different stories.
      if (this.head) {
        this.head.getWorldPosition(_bV1);
        const headY = _bV1.y;
        // Head height over the floor while standing, learned live, so the TP
        // camera can follow a crouch or kneel down (FPControls.setBodyDrop).
        const overFloor = headY - floorY;
        if (crouchAmt < 0.05 && !this._kneeling) {
          this._headStandY = this._headStandY == null ? overFloor
            : this._headStandY + (overFloor - this._headStandY) * Math.min(1, dtB * 2);
        }
        if (controls && controls.setBodyDrop) {
          controls.setBodyDrop(this.cameraMode === "tp" && this._headStandY != null
            ? this._headStandY - overFloor : 0);
        }
        if (this._headMeanY == null) this._headMeanY = headY;
        this._headMeanY += (headY - this._headMeanY) * Math.min(1, dtB * 1.2);
        this._headBobY = Math.max(-0.06, Math.min(0.06, headY - this._headMeanY));
      }
    }

    // ---------- Head + gaze ----------
    this._nextHeadTurnAt = this._nextHeadTurnAt || (t + 4 + Math.random() * 6);
    this._headTurnAmount = this._headTurnAmount || 0;
    this._headTurnTarget = this._headTurnTarget || 0;
    if (idleFactor > 0.7 && fearK < 0.55 && t > this._nextHeadTurnAt) {
      this._headTurnTarget = (Math.random() - 0.5) * 0.6;
      this._nextHeadTurnAt = t + 5 + Math.random() * 7;
      // Sim time, not wall time. A setTimeout kept firing through pause and a
      // throttled tab, so a glance could snap back the instant the tab woke —
      // a twitch instead of a look. Anxious people also hold glances shorter.
      this._headTurnUntil = t + 1.5 * (1 - fearK * 0.45);
    }
    if (this._headTurnUntil != null && t > this._headTurnUntil) {
      this._headTurnTarget = 0;
      this._headTurnUntil = null;
    }
    this._headTurnAmount += (this._headTurnTarget - this._headTurnAmount) * Math.min(1, dtB * 2.4);
    // Tip the head toward whatever we're watching / touching. Eyes alone
    // track a low dog while the skull stays level — the classic doll stare.
    // Reach wins over calm watch; both fade with committed walking.
    {
      let tipPitch = 0, tipYaw = 0;
      const tipSrc = (hands && hands._reach && hands._reachStrength > 0.2 && hands._reachWorld)
        ? hands._reachWorld
        : ((typeof performance !== "undefined" ? performance.now() : Date.now()) * 0.001 - (this._watchAt || -1e9) < 0.5
            ? this._watchTarget : null);
      if (tipSrc && this.head && idleFactor > 0.25) {
        this.head.updateMatrixWorld(true);
        _bV1.copy(tipSrc);
        this.head.worldToLocal(_bV1);
        const dd = Math.max(0.2, _bV1.length());
        tipYaw = Math.max(-0.55, Math.min(0.55, Math.atan2(_bV1.x, Math.max(0.08, _bV1.z))));
        tipPitch = Math.max(-0.55, Math.min(0.35, -Math.asin(Math.max(-1, Math.min(1, _bV1.y / dd)))));
        tipPitch *= idleFactor;
        tipYaw *= idleFactor;
      }
      this._tipPitchSm = (this._tipPitchSm || 0)
        + (tipPitch - (this._tipPitchSm || 0)) * Math.min(1, dtB * 5);
      this._tipYawSm = (this._tipYawSm || 0)
        + (tipYaw - (this._tipYawSm || 0)) * Math.min(1, dtB * 5);
    }
    if (this.head) {
      const aimY = this._headAimYaw || 0;
      const wanderK = Math.max(0, 1 - Math.abs(aimY) * 3);
      // The neck carries part of the turn — a head that swivels alone on a
      // rigid neck is the classic owl tell.
      const yawTotal = this._headTurnAmount * wanderK + aimY + (this._tipYawSm || 0) * 0.55;
      // …and past a glance the shoulders come round with it.
      const share = 0.24 * _sstep(0.10, 0.60, Math.abs(yawTotal)) * (this.cameraMode === "tp" ? 1 : 0);
      this.chest.rotation.y += yawTotal * share * 0.65; this.spine.rotation.y += yawTotal * share * 0.35;
      // What the trunk turns and tips with each step, the neck gives back.
      const back = -(ribYaw + tw * 0.42) * 0.92, level = -(this.hips.rotation.z + this.spine.rotation.z + this.chest.rotation.z - bank) * 0.85;
      this.neck.rotation.y = yawTotal * (0.35 - share * 0.35) + back * 0.4;
      this.neck.rotation.z = level * 0.4;
      this.neck.rotation.x = totalLean * -0.25 - hinge * 0.30 + (this._tipPitchSm || 0) * 0.35 + wobNeckX;
      this.head.rotation.y = yawTotal * (0.65 - share * 0.65) + back * 0.6;
      this.head.rotation.x = totalLean * 0.30 - hinge * 0.55 + (this._headAimPitch || 0)
        + (this._tipPitchSm || 0) * 0.65
        + Math.sin(t * 0.7) * 0.02
        + (Math.abs(Math.sin(upPhase)) - 0.6) * 0.035 * walkAmt;
      // Eyes stay level through a turn: the head gives back most of the bank.
      this.head.rotation.z = Math.sin(t * 0.53) * 0.012 + level * 0.6 - bank * 0.62;
      // Fine tremor at high arousal — small enough to feel rather than see.
      if (fearK > 0.25) {
        const tr = (fearK - 0.25) * 0.0075;
        this.head.rotation.y += Math.sin(t * 23.0) * tr;
        this.head.rotation.x += Math.sin(t * 19.7 + 1.3) * tr * 0.7;
      }
    }
    // ---- Whole-body startle jerk (event-driven, additive) ----
    // The camera flinch (kickShake) is FP-only, so in third person a close
    // bark used to leave the avatar statuesque while the fear meter jumped —
    // the one moment the body should visibly answer. Fast attack (~80 ms),
    // ~0.55 s release: shoulders/chest recoil, chin tucks, a tiny lateral
    // jolt — the "jumped out of their skin" silhouette, scaled by amp.
    if ((this._startleT || 0) > 0.001) {
      this._startleT = Math.max(0, this._startleT - dtB / 0.55);
      const sT = this._startleT;
      const atk = Math.min(1, (1 - sT) * 7);           // sharp rise
      const env = atk * sT * sT * (this._startleAmp || 0.5);
      if (this.spine) this.spine.rotation.x -= env * 0.10;   // recoil rearward
      if (this.chest) this.chest.rotation.x -= env * 0.12;
      if (this.head) {
        this.head.rotation.x -= env * 0.30;                  // chin tuck
        this.head.rotation.z += env * 0.06 * (this._startleDir || 1);
      }
      // The flinch-jitter of the first tenth-second, felt through the neck.
      if (sT > 0.72) {
        const j = (sT - 0.72) * 0.10 * (this._startleAmp || 0.5);
        this.head.rotation.y += Math.sin(t * 47.0) * j;
        this.head.rotation.x += Math.sin(t * 41.3 + 0.7) * j;
      }
    }
    // Eyes lead the head: the pupils flick toward whatever the character is
    // reaching for / walking toward slightly before the head follows.
    if (this.face && this.face.setGaze) {
      // ---- what the eyes WANT: reach > threat > idle ----
      // window.PhobiaThreat is the live creature position a scene publishes
      // while something is actively threatening. A stale point (nothing set it
      // this half-second) means calm — otherwise the avatar keeps staring at
      // where the dog used to be long after it wandered off.
      const nowW = (typeof performance !== "undefined" ? performance.now() : Date.now()) * 0.001;
      try {
        const th = window.PhobiaThreat;
        if (th && Number.isFinite(th.x)) {
          this._threatTarget.set(th.x, th.y, th.z);
          this._threatAt = nowW;
        }
      } catch {}
      const threatLive = (nowW - this._threatAt) < 0.5 && fearK > 0.2;
      const watchLive = (nowW - this._watchAt) < 0.5;
      let pt = null;
      if (hands && hands._reach && hands._reachStrength > 0.15 && hands._reachWorld) {
        pt = hands._reachWorld;
        this._nextGlanceAt = null;
      } else if (threatLive) {
        pt = this._threatTarget;
      } else if (watchLive) {
        pt = this._watchTarget;
      } else {
        this._nextGlanceAt = null;
      }
      // Monitoring, not a doll stare: a 1–2 s glance away every 4–6 s.
      // Threat gets more frequent breaks; calm watch glances away less often
      // (you're paying soft attention to a friendly animal).
      let glX = 0, glY = 0;
      if (pt === this._threatTarget || pt === this._watchTarget) {
        const gap = pt === this._threatTarget ? (4 + Math.random() * 2) : (6 + Math.random() * 4);
        if (this._nextGlanceAt == null) this._nextGlanceAt = t + gap;
        if (t > this._nextGlanceAt) {
          this._glanceUntil = t + 1 + Math.random();
          this._nextGlanceAt = this._glanceUntil + gap;
          this._glanceX = (Math.random() < 0.5 ? -1 : 1) * (0.20 + Math.random() * 0.14);
          this._glanceY = (Math.random() - 0.6) * 0.18;
        }
        if (this._glanceUntil != null && t < this._glanceUntil) {
          glX = this._glanceX || 0; glY = this._glanceY || 0;
        }
      }
      let wantX, wantY, wantV = 0;
      if (pt) {
        this._gazeTarget = this._gazeTarget || new THREE.Vector3();
        this._gzL = this._gzL || new THREE.Vector3();
        this._gazeTarget.copy(pt);
        this.head.updateMatrixWorld();
        const g = this._gzL.copy(this._gazeTarget);
        this.head.worldToLocal(g);
        const dd = Math.max(0.15, g.length());
        wantX = Math.max(-0.42, Math.min(0.42, Math.atan2(g.x, Math.max(0.05, g.z))));
        wantY = Math.max(-0.30, Math.min(0.30, -Math.asin(Math.max(-1, Math.min(1, g.y / dd)))));
        wantV = Math.min(0.12, 0.032 / dd);      // converge on a near target
      } else {
        wantX = Math.max(-0.35, Math.min(0.35,
          (this._headAimYaw || 0) * 0.45 + Math.sin(t * 0.31) * 0.05));
        wantY = Math.max(-0.22, Math.min(0.22, -(this._headAimPitch || 0) * 0.35));
      }
      wantX = Math.max(-0.42, Math.min(0.42, wantX + glX));
      wantY = Math.max(-0.30, Math.min(0.30, wantY + glY));
      // ---- saccades ----
      // Real eyes STEP between held fixations; feeding a continuously moving
      // value straight to setGaze is what makes procedural eyes glide like a
      // camera gimbal. Commit a point, hold it for a fixation, then jump.
      if (this._gazeCX == null) { this._gazeCX = wantX; this._gazeCY = wantY; this._gazeDwell = 0; }
      this._gazeDwell -= dtB;
      const gErr = Math.hypot(wantX - this._gazeCX, wantY - this._gazeCY);
      if (this._gazeDwell <= 0 || gErr > 0.05) {
        // Blink-saccade coupling: a large committed jump usually hides behind
        // a blink, and it is the cheapest realism win available here.
        if (gErr > 0.25 && this._blinkPhase <= 0 && Math.random() < 0.6) this._blinkPhase = 1;
        this._gazeCX = wantX; this._gazeCY = wantY;
        this._gazeDwell = 0.22 + Math.random() * 0.45;      // ~3 shifts/s
      }
      // Fixational micro-movement: without it the eyes read as glass beads.
      if (this._msNext == null || t > this._msNext) {
        const ma = Math.random() * Math.PI * 2;
        const mm = 0.005 + Math.random() * 0.005;
        this._msX = Math.cos(ma) * mm; this._msY = Math.sin(ma) * mm * 0.6;
        this._msNext = t + 0.5 + Math.random() * 0.5;
      }
      const sac = Math.min(1, dtB * 32);                    // ~30 ms — a step
      if (this._gazeSX == null) { this._gazeSX = this._gazeCX; this._gazeSY = this._gazeCY; this._gazeSV = wantV; }
      this._gazeSX += (this._gazeCX - this._gazeSX) * sac;
      this._gazeSY += (this._gazeCY - this._gazeSY) * sac;
      this._gazeSV += (wantV - this._gazeSV) * Math.min(1, dtB * 8);
      this.face.setGaze(
        this._gazeSX + (this._msX || 0),
        this._gazeSY + (this._msY || 0),
        this._gazeSV
      );
    }

    // ---------- Footsteps + dust ----------
    // Fire earlier in the walk ramp (0.22) so a cautious creep still plants
    // audible steps; pass side + speed so L/R and creep/stomp sound different.
    if (walkAmt > 0.22) {
      // Fire on the real footfall. A foot reaches initial contact when its
      // phase s hits 0, which is walkPhase = π/2 + kπ — NOT at kπ, where this
      // used to trigger. Half a step out, the step you heard landed while the
      // feet were passing each other in mid-air.
      const stepBucket = Math.floor((walkPhase - Math.PI / 2) / Math.PI);
      if (this._stepBucketReset) { this._stepBucketReset = false; this._lastStepBucket = stepBucket; }
      if (stepBucket !== this._lastStepBucket) {
        if (this._lastStepBucket != null && window.PhobiaAudio?.footstep) {
          // Even buckets are the side>0 leg's contact (its phase offset is 0).
          const side = (((stepBucket % 2) + 2) % 2) === 0 ? 1 : -1;
          const stepVol = walkAmt * (0.22 + 0.78 * Math.pow(speedNorm, 1.25));
          try {
            window.PhobiaAudio.footstep(stepVol, this.opts.surface, {
              side,
              speed: speedNorm,
              // where that foot is: the sound comes from there
              at: { x: this.group.position.x + Math.cos(this.group.rotation.y) * side * 0.11, y: this.group.position.y, z: this.group.position.z - Math.sin(this.group.rotation.y) * side * 0.11 },
            });
          } catch {}
          this._spawnFootDust(side, walkAmt * (0.3 + 0.7 * speedNorm));
        }
        this._lastStepBucket = stepBucket;
      }
    }
    if (this._dustPuffs && this._dustPuffs.length > 0) {
      const dustDt = dtB;
      for (const puff of this._dustPuffs) {
        if (puff.life <= 0) continue;
        puff.life -= dustDt;
        if (puff.life <= 0) { puff.mesh.visible = false; continue; }
        const ageK = 1 - puff.life / puff.maxLife;
        const pos = puff.mesh.geometry.attributes.position;
        for (let i = 0; i < puff.n; i++) {
          pos.array[i * 3]     += puff.velocities[i * 3]     * dustDt;
          pos.array[i * 3 + 1] += puff.velocities[i * 3 + 1] * dustDt;
          pos.array[i * 3 + 2] += puff.velocities[i * 3 + 2] * dustDt;
          puff.velocities[i * 3 + 1] -= 0.4 * dustDt;
        }
        pos.needsUpdate = true;
        puff.mesh.material.opacity = (1 - ageK) * 0.55;
        puff.mesh.material.size = puff.baseSize + ageK * 0.04;
      }
    }
    this._lastBodyT = t;

    // ---------- Arms ----------
    const gesture = hands && hands.gestureType ? hands.gestureType : "rest";
    const gestureStrength = hands?.gestureStrength || 0;
    const pulse = hands?.actionPulse || 0;
    // Gesture targets, per side, as {shoulder pitch, elbow FLEXION (≥0)}.
    let rS = 0, rE = 0, lS = 0, lE = 0;
    if (gesture === "pet") {
      rS = -1.0; rE = 0.75 + pulse * 0.30;
    } else if (gesture === "grab") {
      rS = -0.65; rE = 0.70; lS = -0.65; lE = 0.70;
    } else if (gesture === "paddle") {
      rS = -0.55; rE = 0.60; lS = -0.55; lE = 0.60;
    } else if (gesture === "touch") {
      rS = -0.75; rE = 0.55 + pulse * 0.40;
    } else if (gesture === "brush") {
      rS = -0.45 - 0.30 * pulse; rE = 0.55 + pulse * 0.30;
    }
    const reachStrength = this.cameraMode === "tp" ? ps.reach : 0;
    const spreadStrength = ps.armSpread;
    const reachShoulder = -1.2 + (1 - ps.reachHeight) * 0.35;
    const reachElbow    = 0.45 + reachStrength * 0.20;

    // ---- torso engagement toward the contact point ----
    // The spine turns and tips toward whatever is being touched, so the reach
    // reads as intention rather than an arm operating on its own.
    if (contact) {
      this.chest.updateMatrixWorld();
      const local = _bV1.copy(contact.world);
      this.chest.worldToLocal(local);
      const twist = Math.max(-0.5, Math.min(0.5, Math.atan2(local.x, Math.max(0.1, local.z)) * 0.45));
      this.chest.rotation.y += twist * contact.k;
      this.spine.rotation.y += twist * 0.5 * contact.k;
    }

    // Breaking into a run the arms fold up over a step, and come down over one.
    const runArms = ease(this._runArms || (this._runArms = { x: 0, v: 0 }), run * walkAmt, 9, dtB);
    const armWalk = this._armWalk = (this._armWalk || 0) + (walkAmt * Math.pow(Math.min(1.1, pace), 1.5) - (this._armWalk || 0)) * Math.min(1, dtB * 12);
    // An arm with nothing to do hangs plumb, however far its shoulder leans.
    const plumb = Math.max(0, this.hips.rotation.x + this.spine.rotation.x + this.chest.rotation.x - 0.10) * 0.88;
    for (let i = 0; i < this.arms.length; i++) {
      const arm = this.arms[i];
      const side = arm.side;
      // Right arm swings with the LEFT leg, which is how humans walk. The
      // offset has to MATCH this side's leg phase, not oppose it: a positive
      // shoulder rotation swings the arm BACK, so sharing the leg's phase puts
      // the arm behind while that leg is in front. The old inverted offset gave
      // same-side arm and leg — the unmistakable tin-soldier walk.
      const armPhase = upPhase + (side > 0 ? 0 : Math.PI);
      // Arms do not swing to a metronome either — a slow drift on amplitude,
      // different per side, keeps the two from mirroring each other exactly.
      // A creep barely moves them; the swing comes with the length of the step.
      const armVar = 1 + _wob(t * 0.6, side > 0 ? 2.9 : 6.2) * 0.13;
      const sw = _armSwing(armPhase, armWalk * armVar * (side > 0 ? 0.95 : 1.03), runArms);
      const swing = sw.swing;
      const shoulderTarget = side > 0 ? rS : lS;
      const elbowTarget    = side > 0 ? rE : lE;
      const gestureWeight = this.cameraMode === "tp" ? gestureStrength : 0;
      // The arm that ISN'T touching anything shouldn't mirror the reach — a
      // one-handed pet with both arms thrust forward reads as a zombie. It
      // keeps a light brace instead.
      const idleArm = contact && contact.side !== 0 && contact.side !== side;
      const reachW = reachStrength * (idleArm ? 0.30 : 1);
      const reachWeight   = (1 - gestureWeight) * reachW;
      const swingWeight   = (1 - gestureWeight) * (1 - reachW);
      const idle = 1 - walkAmt;
      const idleSway = Math.sin(t * 0.9 + side * 1.7) * 0.020 * idle;
      // Two arms at rest are not a pair of anything: one hangs a little further
      // forward, a little more bent. And what the body does, they do late.
      const hang = idle * (side > 0 ? -0.045 : 0.015), late = arm.lag.a;
      // Off-hand brace on the thigh while crouching to pet: the free hand
      // rests near the knee instead of hovering. Classic "greeting a dog"
      // silhouette in third person.
      const thighBrace = ease(arm.rest, idleArm && crouchAmt > 0.25
        ? Math.min(1, (crouchAmt - 0.25) / 0.35) * contact.k
        : 0, 13, dtB);
      const rotX =
          shoulderTarget * gestureWeight
        + reachShoulder  * reachWeight
        + (swing + hang + late + idleSway * 0.6 - plumb * (1 - thighBrace)) * swingWeight
        + thighBrace * 0.55;                     // upper arm drops toward thigh
      const spreadZ = side * (0.95 * spreadStrength + (idleArm ? 0.18 * contact.k : 0)
        - thighBrace * 0.35);
      const naturalZ = side * (0.10 + (this.bt.armOut || 0) - sw.inward) + idleSway;
      const passiveBend = sw.elbow + fearK * 0.22 + idleSway * 0.5 + idle * (side > 0 ? 0.11 : 0.03) + Math.max(0, -late) * 0.7;
      const elbX =
          elbowTarget   * gestureWeight
        + reachElbow    * reachWeight
        + passiveBend   * swingWeight
        + thighBrace * 0.85;                     // elbow folds so hand finds thigh
      arm.root.rotation.set(rotX, -side * sw.turn * swingWeight, spreadZ + naturalZ * (1 - spreadStrength));
      this._elbowFlex(arm, elbX);
      // Carrying angle (see BODY_TYPES_3D) — only while the arm hangs or
      // swings; gestures, reaches and the thigh brace own the whole arm.
      const restK = swingWeight * (1 - thighBrace);
      arm.elbow.rotation.z = side * (this.bt.carry || 0) * restK;
      arm.wrist.rotation.set(thighBrace * 0.35 + (sw.wrist - late * 0.25) * restK, side * sw.roll * restK, side * (thighBrace * 0.20 - WRIST_REST_FOLD * (1 - 0.45 * walkAmt) * restK));
      // The shoulder is not a hinge screwed to the ribs: it goes forward and back
      // with the arm, up with a breath, and out after a hand at full stretch.
      {
        const p = arm.root.position.copy(arm.at0), H = this.opts.headY / 1.55;
        p.z -= Math.max(-0.45, Math.min(0.45, rotX)) * 0.040 * H * swingWeight; p.y += (breathPhase * 0.0022 * (1 + fearK) + fearK * 0.008) * H;
        const far = arm.out = (arm.out || 0) + ((contact && contact.live && (contact.side === 0 || contact.side === side) ? _sstep(0.80, 1.0, arm.far || 0) : 0) - (arm.out || 0)) * Math.min(1, dtB * 5);
        p.z += 0.030 * far * H; p.y += 0.008 * far * H;
      }
      // …and then PUT the hand there: flat on the thigh above the knee, whatever
      // the torso does. Down on one knee it is the raised one.
      if (thighBrace > 0.02) {
        let leg = this.legs.find((q) => q.side === side); if (this._kneeling) leg = this.legs.find((q) => q.side !== this._kneelSide) || leg;
        const K = leg.knee.getWorldPosition(_bV5), Hp = leg.hip.getWorldPosition(_bV6), aim = arm.brace || (arm.brace = newAim());
        _bV4.subVectors(K, Hp).normalize();
        const deep = _sstep(0, 1, this._foldMore || 0);
        // (Bent right down, the shoulder is over the knee and the hand is on the outside of it.)
        const n = _bV7.set(0, 1, 0).addScaledVector(_bV8.setFromMatrixColumn(this.group.matrixWorld, 0), side * (0.30 + 2.2 * deep)); n.addScaledVector(_bV4, -n.dot(_bV4)).normalize();
        this._braceR || (this._braceR = { grip: "flat", radius: 0.085 }); this._braceR.normal = n; this._braceR.fingers = _bV4.addScaledVector(_bV8, -side * 0.35);
        const at = _bV5.lerp(Hp, 0.24 * (1 - deep)); if (deep > 0) at.lerp(leg.ankle.getWorldPosition(_bV8), 0.34 * deep);
        aimHand(this._braceR, at.addScaledVector(n, (0.074 - 0.012 * deep) * this.bt.h), -side, arm.root.getWorldPosition(_bV8), aim);
        const shy = aim.clear || (aim.clear = { a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0 });
        leg.knee.getWorldPosition(shy.a); shy.b.copy(Hp); shy.r = 0.115 * this.bt.h;
        this._placeHand(arm, aim, Math.min(1, thighBrace), dtB);
      }

      // Contact overrides the layered pose for the reaching arm(s).
      const hk = this._handK[i];
      let wantCurl = 0, wantSpread = 0, holdK = 0, close = 0;
      const mine = contact && (contact.side === 0 || contact.side === side), k = ease(arm.reach, mine ? contact.k : 0, 15, dtB);
      if (mine) arm.r = contact.r;
      if (contact && !mine && k > 0.01 && arm.aim) {
        // (It was this hand's a moment ago; now the other one has it.)
        this._placeHand(arm, arm.aim, k, dtB); holdK = k; wantCurl = 0.05;
      } else if (mine) {
        const r = contact.r, aim = arm.aim || (arm.aim = newAim()), at = _bV7.copy(contact.world);
        // Both hands on one bar: each takes its own place along it.
        if (contact.spread) {
          _bV8.setFromMatrixColumn(this.group.matrixWorld, 0).normalize();
          if (contact.spreadAxis) { _bV4.copy(contact.spreadAxis).normalize(); if (_bV4.dot(_bV8) < 0) _bV4.negate(); _bV8.copy(_bV4); }
          at.addScaledVector(_bV8, side * contact.spread);
        }
        aimHand(r, at, -side, arm.root.getWorldPosition(_bV8), aim);
        // Fur and flesh give under a hand, a little more and less as it strokes.
        if (r.soft) aim.at.addScaledVector(aim.n, -r.soft * (contact.landed || 0) * (0.75 + 0.25 * Math.sin(t * 3.1)));
        // Letting go, it comes up off the thing before it comes home.
        if (!contact.live) aim.at.addScaledVector(aim.n, 0.09 * _sstep(1, 0.4, k));
        this._placeHand(arm, aim, k, dtB);
        // Measured from the pose itself, reaches at full stretch included.
        const gapNow = this._handGap(arm, aim);
        this._contactGap = this._contactGap == null ? gapNow : this._contactGap + (gapNow - this._contactGap) * Math.min(1, dtB * 8);
        // The hand comes open and closes as it arrives.
        holdK = _sstep(0.10, 0.75, k) * (r.contact || aim.kind !== "flat" ? 1 : 0.7); close = !contact.live ? 0 : r.contact ? 1 - _sstep(0.008, 0.070, gapNow) : k;
        wantCurl = 0.05; wantSpread = aim.kind === "flat" ? 0.4 : 0;
      } else if (gestureWeight > 0.3 && side > 0) {
        wantCurl = gesture === "grab" ? 0.7 : 0.18;
      } else {
        // A hand doing nothing is NOT a flat plane with the fingers splayed —
        // that is the pose of someone signalling "stop", and it is what made
        // the character's hands read as claws hanging off the wrists. At rest
        // the fingers fall into a soft curl under their own tendon tension,
        // it tightens toward a half fist under fear, and it tightens further
        // at the front of each arm swing.
        // k = 0 IS the resting curl now (see setCurl), so neutral asks for
        // almost nothing and fear does the tightening it always did. The old
        // 0.26 baseline predates that and would now read as a permanent
        // half-fist. Spread is nearly off at rest too: relaxed fingers touch.
        wantCurl = sw.curl + fearK * 0.34 + (side > 0 ? 0.03 : 0);
        wantSpread = 0;
      }
      if (!contact || holdK === 0) arm.short = 0;
      if (holdK === 0 && thighBrace > 0.02) { holdK = thighBrace; close = 0.85; }
      hk.curl += (wantCurl - hk.curl) * Math.min(1, dtB * 8);
      hk.spread += (wantSpread - hk.spread) * Math.min(1, dtB * 8);
      hk.hold += (holdK - hk.hold) * Math.min(1, dtB * (holdK > hk.hold ? 14 : 6));
      hk.close += (close - hk.close) * Math.min(1, dtB * 11);
      const hu = arm.hand.userData;
      hu.setCurl(hk.curl, hk.spread);
      if (hk.hold > 0.01) { const aim = contact && (contact.side === 0 || contact.side === side) ? arm.aim : thighBrace > 0.02 ? arm.brace : hk.aim; if (aim) { hk.aim = aim; hu.setGrip(aim.kind, aim, hk.hold, hk.close); } }
    }

    // ---------- Wind flutter (hair) ----------
    const wind = Math.max(0, this.opts.windExposure || 0);
    this._windPhase += (wind > 0 ? (0.06 + wind * 0.10) * dtB * 60 : 0);
    if (this.hairFlutter) {
      // Long hair / a pony tail sway with the head's motion even indoors —
      // perfectly rigid hair is one of the loudest "this is a doll" cues.
      const phase = this._windPhase * 0.9;
      const swayX = Math.sin(t * 1.7) * 0.02 + walkAmt * Math.sin(walkPhase * 2) * 0.05;
      this.hairFlutter.rotation.x = swayX + Math.sin(phase * 1.6) * 0.15 * wind;
      this.hairFlutter.rotation.z = Math.sin(t * 1.3) * 0.015 - weightRoll * 0.05
        + Math.sin(phase + 0.6) * 0.12 * wind;
    }

    // ---------- Blinking ----------
    // ~12 blinks/minute, each a fast close and a slower open — lids that snap
    // symmetrically read as a shutter, not an eye.
    if (this.face && this.face.setBlink) {
      // Anticipatory anxiety and acute threat pull in OPPOSITE directions:
      // rising unease blinks faster, but at the moment of real danger people
      // freeze and STOP blinking (the wide-eyed stare). A monotonic speed-up
      // put a nervous flutter on the most terrified face in the game and
      // fought the widened lids setWide was drawing.
      const frozen = fearK > 0.7;
      this._blinkTimer -= dtB;
      if (this._blinkTimer < 0 && this._blinkPhase <= 0) {
        this._blinkPhase = 1;
        const calm = 2.5 + Math.random() * 4;
        this._blinkTimer = frozen
          ? calm * 1.6                                   // long stares
          : calm * (1 - Math.min(0.5, fearK) * 0.55);    // anxious flutter
      }
      if (this._blinkPhase > 0) {
        // Between long stares the blinks that DO happen are quick half-blinks.
        this._blinkPhase -= dtB / (frozen ? 0.11 : 0.16);
        const p = 1 - Math.max(0, this._blinkPhase);
        // p: 0→1 across the blink; close fast (first 35%), open slower.
        const k = p < 0.35 ? p / 0.35 : Math.max(0, 1 - (p - 0.35) / 0.65);
        this.face.setBlink(k * k * (3 - 2 * k) * (frozen ? 0.7 : 1));
        if (this._blinkPhase <= 0) this.face.setBlink(0);
      }
    }

    // ---- One-shot arm action: the toss ----
    if (toss && toss[3] > 0.001) {
      const w = toss[3], arm = this.arms.find((q) => q.side === toss.side), off = this.arms.find((q) => q.side !== toss.side);
      _thQ.setFromEuler(_thE.set(toss[1], 0, arm.side * 0.09));
      arm.root.quaternion.slerp(_thQ, w);
      arm.elbow.rotation.x += (-toss[2] - arm.elbow.rotation.x) * w;
      // Underhand: the palm looks ahead at the bottom of the swing, up at the end.
      const u = arm.wrist.rotation; u.set(u.x + (-0.22 * _sstep(0.95, 1.2, toss[0]) - u.x) * w, u.y + (arm.side * 1.75 - u.y) * w, u.z * (1 - w));
      const hu = arm.hand && arm.hand.userData;
      if (hu && hu.setCurl) hu.setCurl(0.12 + 0.66 * (1 - _sstep(0.90, 1.02, toss[0])) * w, 0);
      // The other arm goes against it, for balance.
      if (off && !(contact && contact.k > 0.3)) { off.root.rotation.x -= 0.26 * toss[4] * w; off.elbow.rotation.x -= 0.22 * w; off.root.rotation.z += off.side * 0.10 * w; }
    }

    // ---- One-shot arm gestures: calling the dog over, "easy now" ----
    // Speaking to the dog used to leave the avatar standing with both arms at
    // its sides while the words came out. Same layer as the toss, but small:
    // about a second, one arm, eased in and out so it hands back to whatever
    // the arm was doing (idle sway or the walk swing).
    if (this._gestAct) {
      const A = this._gestAct;
      A.t += dtB;
      const dur = A.kind === "easy" ? 1.25 : 1.1;
      // The arm is spoken for: a toss, a live touch on this side, a kneel.
      const busy = !!this._throwAct || !!this._kneeling
        || (contact && (contact.side === 0 || contact.side === A.side));
      if (A.t >= dur || busy || this.cameraMode !== "tp") this._gestAct = null;
      else {
        const u01 = A.t / dur;
        // In over the first fifth, out over the last third.
        let w = Math.min(_sstep(0, 0.26, u01), 1 - _sstep(0.62, 1, u01));
        // A walking arm keeps most of its swing: the gesture rides on top.
        w *= 1 - 0.45 * Math.min(1, walkAmt || 0);
        const arm = this.arms.find((q) => q.side === A.side);
        if (arm && w > 0.001) {
          let pitch, flex, yawIn = 0, curl = 0.15, spread = 0, bend = 0;
          if (A.kind === "easy") {
            // Palm-down "easy": forearm out in front at waist height, the open
            // hand pressing down twice, slowly.
            const press = Math.sin(u01 * Math.PI * 2 * 1.5) * 0.5 + 0.5;
            pitch = -0.50 + 0.12 * press;
            flex = 0.95 - 0.22 * press;
            yawIn = 0.04;
            curl = 0.02; spread = 0.35;
          } else {
            // Call: a bend toward the dog and two pats on the thigh.
            pitch = -0.22; flex = 0.42; curl = 0.08; spread = 0.12; bend = 0.30;
          }
          _thE.set(pitch, 0, A.side * (0.10 - yawIn));
          _thQ.setFromEuler(_thE);
          arm.root.quaternion.slerp(_thQ, w);
          arm.elbow.rotation.x += (-flex - arm.elbow.rotation.x) * w;
          if (A.kind === "easy" && arm.wrist) {
            // Turn the forearm over so the palm faces the floor.
            _thE.set(0, -A.side * 1.2, 0);
            _thQ.setFromEuler(_thE);
            arm.wrist.quaternion.slerp(_thQ, w);
            // (The shoulders settle with the hand.)
            this.chest.rotation.x += 0.030 * w; this.chest.rotation.y -= A.side * 0.05 * w;
          }
          if (bend && walkAmt < 0.3) {
            const bw = w * (1 - (walkAmt || 0) / 0.3);
            if (this.spine) this.spine.rotation.x += bend * 0.5 * bw;
            if (this.chest) this.chest.rotation.x += bend * 0.5 * bw;
            for (const q of this.arms) if (q !== arm) q.root.rotation.x -= bend * 0.9 * bw;      // (the other one hangs plumb)
          }
          if (A.kind !== "easy") {
            // The hand goes to the front of the thigh, comes off it and lands again.
            const leg = this.legs.find((q) => q.side === A.side), aim = arm.brace || (arm.brace = newAim());
            const off = 0.5 + 0.5 * Math.cos(Math.max(0, u01 - 0.22) / 0.21 * Math.PI * 2), away = u01 > 0.22 && u01 < 0.64 ? 1 - Math.pow(off, 0.7) : 0;
            this.group.updateMatrixWorld(true);
            const K = leg.knee.getWorldPosition(_bV5), Hp = leg.hip.getWorldPosition(_bV6), X = _bV8.setFromMatrixColumn(this.group.matrixWorld, 0), Z = _bV7.setFromMatrixColumn(this.group.matrixWorld, 2);
            const n = Z.multiplyScalar(0.95).addScaledVector(X, A.side * 0.42).normalize(), R = this._patR || (this._patR = { grip: "flat", radius: 0.085, normal: new THREE.Vector3(), fingers: new THREE.Vector3() });
            R.normal.copy(n); R.fingers.subVectors(K, Hp).normalize().addScaledVector(X, -A.side * 0.7);
            aim.clear = null;
            aimHand(R, K.lerp(Hp, 0.50).addScaledVector(n, (0.086 + 0.15 * away) * this.bt.h), -A.side, arm.root.getWorldPosition(_bV8), aim);
            this._placeHand(arm, aim, w, dtB);
          }
          const hu = arm.hand && arm.hand.userData;
          if (hu && hu.setCurl) hu.setCurl(curl, spread);
        }
      }
    }
    // ---- First person: one pair of arms ----
    // The hands that act (a reach, a match, a torch) are the camera's own pair;
    // the body's arms are the ones that hang and swing at the edge of the view.
    // Whichever side the camera pair is showing, the body's arm folds away.
    if (this.cameraMode !== "tp") {
      for (const arm of this.arms) {
        const h = hands && hands.group && hands.group.visible ? (arm.side > 0 ? hands.left : hands.right) : null;
        const s = h && h.visible && h.userData._showK > 0.03 ? 0.0001 : 1;
        if (arm.root.scale.x !== s) arm.root.scale.setScalar(s);
      }
    }
  }

  // Spawn a small dust puff at the planted foot. Surface determines the
  // particle colour so each step matches the floor it lands on.
  _spawnFootDust(side, walkAmt) {
    if (!this.scene) return;
    if (walkAmt < 0.5) return;
    const leg = this.legs && this.legs.find(l => l.side === side);
    if (!leg) return;
    const wp = this._dustWp || (this._dustWp = new THREE.Vector3());
    leg.foot.getWorldPosition(wp);
    const surface = this.opts.surface || "hard";
    // Only loose ground kicks anything up. A puff off a wooden or concrete
    // floor at every step was noise, not grounding.
    if (surface === "hard" || surface === "wood" || surface === "glass") return;
    let colour, baseSize, isWater = false;
    switch (surface) {
      case "wood":   colour = 0x8a6a3e; baseSize = 0.022; break;
      case "soft":   colour = 0xb7a78a; baseSize = 0.020; break;
      case "grass":  colour = 0x6a8a4a; baseSize = 0.025; break;
      case "splash": colour = 0xaccfe6; baseSize = 0.035; isWater = true; break;
      case "hard":
      default:       colour = 0xb0b4b8; baseSize = 0.022; break;
    }
    const N = isWater ? 8 : 6;
    // A small POOL of puffs, reused. Each step used to build a fresh
    // geometry + material and dispose them 0.8 s later — and once the last
    // material of a kind is disposed three.js drops its shader, so the first
    // step after any pause recompiled it (measured +1.5–3.4 ms on that frame,
    // i.e. a hitch on every "start walking").
    if (!this._dustPuffs) this._dustPuffs = [];
    let puff = this._dustPuffs.find((p) => p.life <= 0);
    if (!puff && this._dustPuffs.length < 6) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
      const mesh = new THREE.Points(geo, new THREE.PointsMaterial({
        size: 0.022, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true,
      }));
      mesh.frustumCulled = false;
      mesh.userData.noPick = true;
      mesh.userData.noCollide = true;
      this.scene.add(mesh);
      puff = { mesh, velocities: new Float32Array(8 * 3), life: 0, maxLife: 0.8, baseSize: 0.022, n: 0 };
      this._dustPuffs.push(puff);
    }
    if (!puff) {   // all six in flight: recycle the oldest
      puff = this._dustPuffs.reduce((a, b) => (a.life < b.life ? a : b));
    }
    const positions = puff.mesh.geometry.attributes.position.array;
    const velocities = puff.velocities;
    for (let i = 0; i < N; i++) {
      positions[i * 3]     = wp.x + (Math.random() - 0.5) * 0.05;
      positions[i * 3 + 1] = wp.y - 0.03 + Math.random() * 0.01;
      positions[i * 3 + 2] = wp.z + (Math.random() - 0.5) * 0.05;
      const a = Math.random() * Math.PI * 2;
      const speed = 0.3 + Math.random() * 0.4;
      velocities[i * 3]     = Math.cos(a) * speed;
      velocities[i * 3 + 1] = (isWater ? 0.5 : 0.2) + Math.random() * 0.2;
      velocities[i * 3 + 2] = Math.sin(a) * speed;
    }
    const geo = puff.mesh.geometry;
    geo.setDrawRange(0, N);
    geo.attributes.position.needsUpdate = true;
    puff.mesh.material.color.setHex(colour);
    puff.mesh.material.size = baseSize;
    puff.mesh.material.opacity = 0.55;
    puff.mesh.visible = true;
    puff.n = N;
    puff.baseSize = baseSize;
    puff.life = puff.maxLife = 0.8;
  }

  // The head's vertical deviation from its own running mean, in metres — the
  // honest bob of this walk. The FP camera rides it (FPControls.setBobSource).
  headBobY() { return this._headBobY || 0; }

  palmPoint(out, radius = 0, side = -1) {
    const hand = this.arms.find(arm => arm.side === side).hand;
    out.copy(hand.userData.palm); out.z -= radius / hand.scale.z;
    return hand.localToWorld(out);
  }

  // Step length for these legs AT 1 m/s; the phase engine scales it by √speed.
  // At the walk's top speed this comes to 0.8 leg lengths, about 125 steps a
  // minute: the step the gait tables were fitted for (_GAIT.step).
  strideBase() { return (this.opts.hipY - this.opts.ankleY) * 0.76; }

  setWindExposure(amount) {
    this.opts.windExposure = Math.max(0, Math.min(1.4, amount || 0));
  }
  // How high something is for this person standing: 0 the floor, 1 the shoulder.
  heightFor(y) { return this._floorY == null ? 0 : (y - this._floorY) / this.opts.chestTopY; }
  // Set posture targets — the body smoothly lerps toward these in update().
  // Pass any subset of { lean, crouch, armSpread, reach, reachHeight }.
  setPosture(opts) {
    if (!opts) return;
    const p = this.posture;
    if (opts.lean       != null) p.lean       = Math.max(0, Math.min(1, opts.lean));
    if (opts.crouch     != null) p.crouch     = Math.max(0, Math.min(1, opts.crouch));
    if (opts.armSpread  != null) p.armSpread  = Math.max(0, Math.min(1, opts.armSpread));
    if (opts.reach      != null) p.reach      = Math.max(0, Math.min(1, opts.reach));
    if (opts.reachHeight != null) p.reachHeight = Math.max(0, Math.min(1, opts.reachHeight));
    if (opts.hinge      != null) p.hinge      = Math.max(0, Math.min(1, opts.hinge));
  }

  // One-arm underhand toss (ball, treat). Runs as the last layer of update()
  // so it wins over the idle, walk clip and reach poses for its ~1.3 s.
  // `release` is when the item should leave the hand, in seconds.
  playThrow(opts = {}) {
    this._throwAct = { t: 0, side: opts.side || -1, release: opts.release || 0.62,
      soft: !!opts.soft, target: opts.target };
    this._gestAct = null;
  }

  // A short spoken-to-the-dog gesture (≈1 s, one arm, blends back by itself):
  //   "call" — a bend toward it and two pats on the thigh;
  //   "easy" — an open palm pressed down, the calm "settle" sign.
  // Third person only (first person has no avatar arm to move), and it never
  // interrupts a toss, a kneel or a hand that is touching something.
  playGesture(kind, opts = {}) {
    if (this.cameraMode !== "tp" || this._throwAct) return false;
    const k = kind === "easy" ? "easy" : "call";
    // Asked again mid-gesture (key mashing): let the one in flight finish.
    if (this._gestAct && this._gestAct.kind === k && this._gestAct.t < 0.7) return true;
    this._gestAct = { t: 0, kind: k, side: opts.side || 1 };
    return true;
  }

  // Event-driven whole-body flinch (the TP twin of the camera's kickShake):
  // a sharp bark, a lunge, a clang — the avatar's shoulders jump, chin tucks,
  // then it releases over ~0.55 s. amp 0..1. Retriggers only harder, never
  // softer, so overlapping events don't visibly reset a big jerk to a small
  // one. The face rides along: a brief arousal bump widens the eyes through
  // the ordinary fear channel.
  startle(amp = 0.5) {
    const a = Math.max(0, Math.min(1, amp));
    if (a <= (this._startleT || 0) * (this._startleAmp || 0)) return;
    // The jolt reaches the palm too — amp-scaled, and only when this startle
    // actually takes (the guard above already filtered weaker repeats).
    try { if (window.PhobiaFX && window.PhobiaFX.haptic) window.PhobiaFX.haptic(Math.round(16 + a * 52)); } catch {}
    this._startleT = 1;
    this._startleAmp = a;
    this._startleDir = Math.random() < 0.5 ? -1 : 1;
    this._fearSm = Math.min(1, (this._fearSm || 0) + a * 0.22);
  }

  dispose() {
    if (this._onRelief) {
      try { window.removeEventListener("mira-relief", this._onRelief); } catch {}
      this._onRelief = null;
    }
    if (this._dustPuffs) {
      this._dustPuffs.forEach(puff => {
        if (puff.mesh && puff.mesh.parent) puff.mesh.parent.remove(puff.mesh);
        if (puff.mesh && puff.mesh.geometry) puff.mesh.geometry.dispose();
        if (puff.mesh && puff.mesh.material) puff.mesh.material.dispose();
      });
      this._dustPuffs = null;
    }
    for (const L of [this.keyLight, this.faceFill, this.rimLight]) {
      if (L && L.parent) L.parent.remove(L);
    }
    if (this.group.parent) this.group.parent.remove(this.group);
    // (Their pictures too: some are kept for the next traveler, and one still
    // known to this renderer keeps the whole finished trial in memory.)
    disposeObject(this.group);
  }
}

export { Body };
