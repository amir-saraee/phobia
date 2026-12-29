// The skinned human rig: hands and fingers, stature landmarks,
// buildHumanRig() — plus contact shadows, private light rigs and the soft
// sunbeam.

import * as THREE from "three";
import { surfaceDetail, skinDetail, wornCloth, BODY_TYPES_3D, pbrMat, WRIST_REST_FOLD, _sstep, _GAIT, _curve, _solePitch, _toePitch, _soleLow, _rockZ, _armSwing, _legReach, _legIK } from "./human-base.js";
import { FINGER_SPEC, THUMB_SPEC, THUMB_LIES, PALM, POSES, thumbLie, mirrorQ, gripFor } from "./grip.js";
import { HEAD_LIFT, buildHead, attachHead, loadHead, headHere } from "./human-head.js";
import { BALL, BONE_AT, loadBody, bodyHere, loadHands, handHere, bodyShade } from "./human-body.js";

// ---- hands --------------------------------------------------------------
// Four fingers and a thumb, each with three real phalanges on nested pivots.
// `setCurl()` is what makes contact read as contact: the fingers actually
// close around a rail or splay flat on a dog's back instead of the hand
// staying a frozen mitt that happens to be near the object.
//
// Where the joints are matters more than anything the skin does. A knuckle's
// joint lies well above the crease the finger is seen to start at: from there
// to the fingertip is a good half of a hand (the hand was built with its joints
// AT the creases, and nothing it held ever looked held: the fingers were a fifth
// too short to go round it). The four of them lie on an arc. And the thumb has
// three bones, not two: it is the first one, down at the wrist, that swings the
// thumb across the palm to meet the fingers.
//
// `rest` is each finger's share of the relaxed curl: a hanging hand cups toward
// the little finger and the index stays the straightest. `splay` is the fan of
// an open hand, away from the middle finger; the `spread` argument to setCurl
// opens it further into a palm laid flat.
//
// CHIRALITY: buildHand(+1) is an anatomical RIGHT hand — palm −Z, fingers −Y,
// thumb +X (hold your right hand up palm-away, fingers down: the thumb is on
// the right). The first-person Hands put it on the camera's right, which is
// correct. The in-scene rig faces +Z, so its +X arm is the character's LEFT
// and takes buildHand(−1) — see the hands block in buildHumanRig. With the
// wrong hand on an arm no wrist yaw can be right: palm to the thigh puts the
// thumb backward, thumb forward turns the palm outward — which is what
// shipped for months, and why the hands read as paddles from every angle.
// The tables, and how a hand closes on a thing, are in grip.js.
// Resting angles of the three finger joints at curl 0 — the pose a hand falls
// into under nothing but its own tendons: about 18° / 30° / 11°. setCurl's
// k = 0 is exactly this; keep the two in step through this one table.
const REST_CURL = [0.32, 0.52, 0.20];
const _lieA = new THREE.Quaternion(), _lieB = new THREE.Quaternion();

// One skin over sixteen joints (assets/models/people/hand.glb, shaped by
// scripts/people): the joints are made here, because everything that poses a
// hand asks for them by name, and the skin is hung on them.
function buildHand(side, skinM, sleeveM, opts = {}) {
  const hand = new THREE.Group();
  hand.scale.setScalar(opts.scale || 1);
  const joints = [hand];
  const fingers = [];
  for (const spec of FINGER_SPEC) {
    const root = new THREE.Group();
    root.position.set(side * spec.at[0], spec.at[1], spec.at[2]);
    hand.add(root);
    const seg = [];
    let parent = root;
    for (let s = 0; s < 3; s++) {
      const pivot = new THREE.Group();
      if (s > 0) pivot.position.y = -spec.len[s - 1];
      parent.add(pivot);
      seg.push(pivot); joints.push(pivot);
      parent = pivot;
    }
    fingers.push({ spec, seg, root });
  }
  const thumbRoot = new THREE.Group();
  thumbRoot.position.set(side * THUMB_SPEC.at[0], THUMB_SPEC.at[1], THUMB_SPEC.at[2]);
  hand.add(thumbRoot);
  const thumbSeg = [new THREE.Group(), new THREE.Group()];
  thumbRoot.add(thumbSeg[0]); thumbSeg[0].add(thumbSeg[1]);
  thumbSeg[0].position.y = -THUMB_SPEC.len[0]; thumbSeg[1].position.y = -THUMB_SPEC.len[1];
  joints.push(thumbRoot, ...thumbSeg);

  // The hand can be asked for before its file is here (a headset switched on
  // in the first second): the joints work at once and the skin follows.
  const skin = new THREE.SkinnedMesh(new THREE.BufferGeometry(), skinM);
  skin.name = "hand";
  skin.castShadow = true; skin.receiveShadow = true;
  skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.055, 0), 0.13);
  const dress = (h) => { skin.geometry = h.geo; skin.bind(new THREE.Skeleton(joints, h.inv.map((m) => m.clone())), new THREE.Matrix4()); skin.visible = true; };
  const here = handHere(side);
  if (here) dress(here); else { skin.visible = false; loadHands().then((all) => dress(all[side > 0 ? 1 : -1])).catch(() => {}); }
  hand.add(skin);
  hand.userData.skin = skin;

  // Optional forearm stub, running back up +Y, for a hand with no body behind
  // it (a headset's, the one on the scanner's call ball). An arm is an oval at
  // the wrist and rounder toward the elbow; closed at the far end. (`forearm`: how
  // long, in metres.)
  if (opts.forearm) {
    const fa = new THREE.Mesh(forearmGeometry((opts.forearm > 0 && opts.forearm !== true ? opts.forearm : 0.300) / hand.scale.x), opts.forearmMat || sleeveM || skinM);
    fa.position.y = 0.004;
    hand.add(fa);
  }
  // Optional cuff — hides the wrist seam for long-sleeved outfits.
  if (opts.cuff && sleeveM) {
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.0225, 0.0205, 0.024, 18), sleeveM);
    cuff.scale.set(1, 1, 0.84);
    cuff.position.y = 0.016;
    hand.add(cuff);
  }

  // curl 0 = the hand at rest, 1 = a closed fist; spread pushes the fingers
  // apart and straightens them (a flat palm laid on a surface); thumb folds the
  // thumb over them (as far as the fingers are curled, unless told otherwise).
  hand.userData.setCurl = function (curl, spread = 0, thumb = null) {
    const k = Math.max(0, Math.min(1.35, curl)), sp = Math.max(0, Math.min(1, spread));
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i], rest = f.spec.rest * (1 - sp * 0.92);
      // Ring and little finger lead a natural closing.
      const lead = 1 + (i >= 2 ? 0.06 : 0) - (i === 0 ? 0.05 : 0), kk = Math.min(1.12, k);
      f.seg[0].rotation.x = REST_CURL[0] * rest + kk * 1.16 * lead;
      f.seg[1].rotation.x = REST_CURL[1] * rest + kk * 1.20 * lead;
      f.seg[2].rotation.x = REST_CURL[2] * rest + kk * 0.98 * lead;
      f.root.rotation.z = side * f.spec.splay * (1 + sp * 1.9) * (1 - 0.7 * Math.min(1, k));
    }
    const tk = Math.max(0, Math.min(1, thumb == null ? k : thumb)), R = THUMB_LIES.rest.bend, F = THUMB_LIES.flat.bend, C = THUMB_LIES.fist.bend;
    thumbLie("rest", side, thumbRoot.quaternion).slerp(thumbLie("flat", side, _lieA), sp * (1 - tk)).slerp(thumbLie("fist", side, _lieA), tk);
    for (let i = 0; i < 2; i++) { const b = R[i] + (F[i] - R[i]) * sp; thumbSeg[i].rotation.x = b + (C[i] - b) * tk; }
  };
  hand.userData.setCurl(0);
  // …and k 0…1 of the way from there into a hold on a real thing, touching it:
  //   setGrip("bar",  { r: metres })   round a rail, a handle, a jar
  //   setGrip("flat", { r })           the palm laid on it (r: how round it is)
  //   setGrip("ball", { r })
  // `close` 0…1: a hand on its way opens wider than the thing, then closes.
  // The thing touches the palm at hand.userData.palm.
  hand.userData.setGrip = function (kind, opts, k = 1, close = 1) {
    const r = opts && (opts.r || opts.radius) || 0;
    return pose(gripFor(kind, { r: r / hand.scale.x }), k, close);
  };
  // "pinch" or "point" (POSES in grip.js), the same way.
  hand.userData.setPose = (name, k = 1) => pose(POSES[name], k, 1);
  function pose(G, k, close) {
    const open = 1 - close;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) { const seg = fingers[i].seg[j], want = G.f[i][j] - open * (j === 0 ? 0.30 : 0.34) * Math.min(1, 0.35 + G.f[i][j]); seg.rotation.x += (want - seg.rotation.x) * k; }
      const z = fingers[i].root.rotation; z.z += (side * G.splay[i] - z.z) * k;
    }
    mirrorQ(_lieA.copy(G.q), side);
    if (open > 0) _lieA.slerp(thumbLie("flat", side, _lieB), open * 0.45);
    thumbRoot.quaternion.slerp(_lieA, k);
    for (let i = 0; i < 2; i++) thumbSeg[i].rotation.x += (G.bend[i] * (1 - open * 0.6) - thumbSeg[i].rotation.x) * k;
    return G;
  }
  hand.userData.palm = new THREE.Vector3(0, PALM.y, PALM.z);
  hand.userData.fingers = fingers;
  hand.userData.thumb = thumbSeg;
  hand.userData.thumbRoot = thumbRoot;
  hand.userData.side = side;
  return hand;
}

// Bare forearm along +Y from the wrist: slim and flat where it leaves the
// hand, a soft belly of muscle toward the elbow, closed at the end.
// (`wrist` and `elbow` scale the two ends for whoever draws the arm at a size of its own.)
const _FOREARM = [[-0.007, 0.0, 0.0], [-0.005, 0.0100, 0.0080], [0.000, 0.0162, 0.0126], [0.012, 0.0166, 0.0130], [0.030, 0.0178, 0.0142], [0.060, 0.0204, 0.0170],
  [0.100, 0.0240, 0.0212], [0.150, 0.0274, 0.0250], [0.200, 0.0290, 0.0268], [0.245, 0.0286, 0.0266], [0.285, 0.0262, 0.0246], [0.297, 0.0170, 0.0160], [0.300, 0.0, 0.0]];
function forearmGeometry(length = 0.300, { closed = true, sides = 20, wrist = 1, elbow = 1 } = {}) {
  const rows = closed ? _FOREARM : _FOREARM.filter((r) => r[0] < 0.25), top = rows[rows.length - 1][0], k = length / top;
  const pos = [], uv = [], idx = [];
  rows.forEach(([y, a0, b0], j) => { const f = wrist + (elbow - wrist) * Math.min(1, Math.max(0, y) / 0.15), a = a0 * f, b = b0 * f; for (let i = 0; i <= sides; i++) { const t = (i / sides) * Math.PI * 2; pos.push(Math.sin(t) * a, y * k, Math.cos(t) * b); uv.push(i / sides * 2, y / 0.12); if (j && i) { const p = j * (sides + 1) + i, q = p - sides - 1; idx.push(q - 1, q, p - 1, q, p, p - 1); } } });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // one smooth skin across the join in the ring
  const N = g.attributes.normal; for (let j = 0; j < rows.length; j++) { const a = j * (sides + 1), b = a + sides; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}

// ---- the rig ------------------------------------------------------------
// Builds the whole character: skeleton, the clothed body on it, sculpted
// head, articulated hands.
//
// `dims` carries the landmark heights the rest of the app already agrees on
// (headY is the EYE height and a scene contract — never silently change it).
// ---- landmark heights ---------------------------------------------------
// Where the joints sit on a standing figure, as fractions of stature, from
// ordinary anthropometry. The eye is the fixed point (headY = 1.55 is a scene
// contract), which puts this figure at 1.657 m, and everything else follows.
//
// These replace a set that had drifted badly: the shoulders sat at 0.750 of
// stature against a real 0.818, so eleven centimetres of bare neck stood
// between the collar and the jaw and the character read as a giraffe. The hips
// and knees were each ~6 cm low with it, which shortened the legs and pushed
// the torso down.
const _STATURE = 1.55 / 0.935;                 // eye height ÷ its canon fraction
const ANKLE_Y     = +(0.039 * _STATURE).toFixed(4);   // 0.065
const KNEE_Y      = +(0.285 * _STATURE).toFixed(4);   // 0.472
const HIP_Y       = +(0.530 * _STATURE).toFixed(4);   // 0.878
const WAIST_Y     = +(0.615 * _STATURE).toFixed(4);   // 1.019
const NECK_Y      = +(0.848 * _STATURE).toFixed(4);   // 1.406
// The shoulder BONE lands 2 cm under chestTopY (see armY), so aim that at the
// acromion rather than this.
const CHEST_TOP_Y = +(0.818 * _STATURE + 0.02).toFixed(4);   // 1.376
const UPPER_ARM   = +(0.188 * _STATURE).toFixed(4);   // 0.312 — acromion→elbow
const FOREARM     = +(0.145 * _STATURE).toFixed(4);   // 0.241 — elbow→wrist
const THIGH_FRAC  = (HIP_Y - KNEE_Y) / (HIP_Y - ANKLE_Y);   // ≈ 0.50
// The outer shoulder landmark is 1.16 times the torso half-width.
// The arm pivot sits inboard, centred on the sleeve.
const SHOULDER_HALF = +((0.115 * _STATURE) / 1.16).toFixed(4);   // 0.164
// Hand length is 0.108 x stature (wrist crease to middle fingertip). The hand
// mesh is authored at 0.120 m, so it needs scaling up to reach a real 0.179.
// (scripts/people/hand.mjs has the same number: the forearms end in this wrist.)
const HAND_SCALE = 1.5;

// What a person is made of comes from files: the head they were born with and
// the clothes they stand in. Fetched before the figure is built.
const loadPerson = (bodyType, topStyle, low, legs) => Promise.all([loadHead(bodyType, low), loadBody(bodyType, topStyle, low, legs)]);
const personHere = (bodyType, topStyle, low, legs) => !!(headHere(bodyType, low) && bodyHere(bodyType, topStyle, low, legs));

function buildHumanRig(o = {}) {
  const bt = BODY_TYPES_3D[o.bodyType] || BODY_TYPES_3D.man;
  const L = {
    headY: o.headY ?? 1.55, neckY: o.neckY ?? NECK_Y, chestTopY: o.chestTopY ?? CHEST_TOP_Y,
    waistY: o.waistY ?? WAIST_Y, hipY: o.hipY ?? HIP_Y, kneeY: o.kneeY ?? KNEE_Y,
    ankleY: o.ankleY ?? ANKLE_Y, width: o.width ?? 0.18,
  };
  const H = L.headY / 1.55;                    // overall height factor
  const HW = bt.hip;                           // hip width factor
  const LW = bt.limb;                          // limb thickness factor

  // ---------- bones ----------
  const bones = [];
  const B = {};
  function bone(name, parent, x, y, z) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) parent.add(b); 
    B[name] = b;
    b.userData.index = bones.length;
    bones.push(b);
    return b;
  }
  const shoulderX = L.width * 1.16;
  // The joint runs through the centre of the sleeve, inside the deltoid.
  const armAxis = 0.86;
  const armY      = L.chestTopY - 0.02 * H;
  const chestY    = L.waistY + (L.chestTopY - L.waistY) * 0.50;
  // Arm segments from anthropometry too. With the shoulder raised to where it
  // belongs, the old 0.268/0.252 left the fingertips 9 cm high — they had been
  // compensating for the low shoulder rather than being right themselves.
  const upperLen  = UPPER_ARM * H, foreLen = FOREARM * H;
  const legLen    = L.hipY - L.ankleY;
  const thighLen  = legLen * THIGH_FRAC, shinLen = legLen * (1 - THIGH_FRAC);
  const pelvis = bone("pelvis", null, 0, L.hipY, 0);
  const spine  = bone("spine",  pelvis, 0, L.waistY - L.hipY, 0);
  const chest  = bone("chest",  spine,  0, chestY - L.waistY, 0);
  const breath = bone("breath", chest,  0, 0, 0);            // scale-only: rib expansion
  const neck   = bone("neck",   chest,  0, L.neckY - chestY, 0);
  const headB  = bone("head",   neck,   0, (L.headY - 0.06 * H) - L.neckY, 0);
  const armBones = [], legBones = [];
  for (const sx of [-1, 1]) {
    const tag = sx > 0 ? "R" : "L";
    const sh = bone(tag + "_shoulder", chest, sx * shoulderX * armAxis, armY - chestY, 0);
    const el = bone(tag + "_elbow", sh, 0, -upperLen, 0);
    const wr = bone(tag + "_wrist", el, 0, -foreLen, 0);
    armBones.push({ sh, el, wr, side: sx });
    const hp = bone(tag + "_hip", pelvis, sx * 0.10 * HW, 0, 0);
    const kn = bone(tag + "_knee", hp, 0, -thighLen, 0);
    const an = bone(tag + "_ankle", kn, 0, -shinLen, 0);
    legBones.push({ hp, kn, an, side: sx });
  }
  // The ball of the foot, last so that every number above stays what it was.
  // Without it a shoe is a plank: the heel cannot rise while the toes stay
  // down, and a walk without that is a shuffle.
  const footH = { drop: L.ankleY, heelZ: BALL.heel * H, ballZ: BALL.z * H, toeZ: BALL.toe * H, ballY: BALL.y * H, spring: BALL.spring * H };
  for (const g of legBones) {
    const st = Math.sin(g.side * BALL.out), ct = Math.cos(g.side * BALL.out);
    g.toe = bone((g.side > 0 ? "R" : "L") + "_toe", g.an, footH.ballZ * st, footH.ballY - footH.drop, footH.ballZ * ct);
  }

  // A forearm turns over along its whole length: see turnForearms in
  // human-body.js. These two follow the hand by themselves, whoever poses it.
  for (const g of armBones) for (const [name, part] of [["_fore", 0.5], ["_cuff", 1]]) {
    const b = bone((g.side > 0 ? "R" : "L") + name, g.el, 0, 0, 0), q = g.wr.quaternion;
    b.updateMatrix = function () { let a = 2 * Math.atan2(q.y, q.w); if (a > Math.PI) a -= Math.PI * 2; else if (a < -Math.PI) a += Math.PI * 2; a *= part * 0.5; this.quaternion.set(0, Math.sin(a), 0, Math.cos(a)); THREE.Bone.prototype.updateMatrix.call(this); };
  }

  // ---------- clothes, shoes, skin ----------
  // Shaped ahead of time and shared by everyone who wears them (human-body.js).
  const made = bodyHere(o.bodyType, o.topStyle, !!o.lowDetail);
  const skinCol = new THREE.Color(o.skinColor ?? 0xd4a07a);
  const shirtCol = wornCloth(new THREE.Color(o.shirtColor ?? 0x2c9d96));
  const pantsCol = wornCloth(new THREE.Color(o.pantsColor ?? 0x2c3a52));
  const shoeCol = new THREE.Color(o.shoeColor ?? 0xe9e5de);
  const mSkin = pbrMat(o.lowDetail, {
    color: skinCol, roughness: 0.64, metalness: 0,
    sheen: 0.20, sheenRoughness: 0.85,
    sheenColor: skinCol.clone().lerp(new THREE.Color(0xff6a5a), 0.5),
    envMapIntensity: 0.45,
  });
  // Cloth reads as cloth when it has a little fuzz (sheen) and no metal.
  const mShirt = pbrMat(o.lowDetail, {
    color: shirtCol, roughness: 0.92, metalness: 0,
    sheen: 0.28, sheenRoughness: 0.9, sheenColor: shirtCol.clone().lerp(new THREE.Color(0xffffff), 0.22),
    envMapIntensity: 0.35,
  });
  const mPants = pbrMat(o.lowDetail, {
    color: pantsCol, roughness: 0.95, metalness: 0,
    // Sheen 0.4 with a 25%-white sheen colour put a broad warm specular wash
    // across the pelvis front under any warm key — on navy trousers it read
    // as a patch of bare skin at the crotch. Trouser cloth barely sheens.
    sheen: 0.22, sheenRoughness: 0.95, sheenColor: pantsCol.clone().lerp(new THREE.Color(0xffffff), 0.10),
    envMapIntensity: 0.3,
  });
  // Canvas sneakers (the reference turnaround), not patent leather: the old
  // glossy near-black read as a pair of clogs at every distance.
  const mShoe = pbrMat(o.lowDetail, {
    color: shoeCol.clone().lerp(new THREE.Color(0x8a7d6c), 0.42),   // walked in, not boxed
    roughness: 0.78, metalness: 0, sheen: 0.25, sheenRoughness: 0.9,
    sheenColor: shoeCol.clone().lerp(new THREE.Color(0xffffff), 0.3), envMapIntensity: 0.45,
  });
  const mSole = new THREE.MeshStandardMaterial({
    color: shoeCol.clone().lerp(new THREE.Color(0x8c8378), 0.35), roughness: 0.85, metalness: 0,
  });
  const mDark = new THREE.MeshStandardMaterial({ color: shirtCol.clone().multiplyScalar(0.82), roughness: 0.95 });
  if (!o.lowDetail) {
    mSkin.bumpMap = surfaceDetail("skin", 5); mSkin.bumpScale = 0.00012;
    mSkin.addEventListener("dispose", () => mSkin.bumpMap.dispose());
    for (const material of [mShirt, mPants, mShoe]) {
      material.bumpMap = surfaceDetail("cloth", 12); material.bumpScale = 0.00028;
      material.addEventListener("dispose", () => material.bumpMap.dispose());
    }
    skinDetail(mSkin, { warm: 0.06, pore: 0.0002 });
  }
  const mats = [mSkin, mShirt, mPants, mShoe, mDark, mSole];
  for (const m of mats) bodyShade(m, { skin: m === mSkin, seam: o.lowDetail ? 0 : m === mShirt ? 0.30 : m === mPants ? 0.42 : 0 });

  const none = () => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([], 3)); return g; };
  const mesh = new THREE.SkinnedMesh(made ? made.body : none(), mats);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;                 // bones move well outside the bind bbox
  mesh.userData.worn = { bodyType: o.bodyType, topStyle: o.topStyle, low: !!o.lowDetail };   // (for whoever changes these clothes: realms/water.js)
  const group = new THREE.Group();
  group.add(mesh);
  mesh.add(pelvis);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);
  if (!made) {
    // Whoever builds a figure fetches its clothes first (loadPerson). This is for the one that forgot.
    console.warn("[rig] clothes came late:", o.bodyType, o.topStyle);
    loadBody(o.bodyType, o.topStyle, !!o.lowDetail).then((m) => { mesh.geometry = m.body; }).catch(() => {});
  }

  // ---------- head ----------
  // It comes with its own neck and, if it is long, its hair: both bend with the
  // body, and have to disappear with the head in first person.
  const size = bt.head * H, head = buildHead({
    skinColor: skinCol, hairColor: o.hairColor ?? 0x4a2c18, shirtColor: shirtCol,
    eyeColor: o.eyeColor ?? 0x3a2410, hairStyle: o.hairStyle, glasses: o.glasses,
    facialHair: o.facialHair, headwear: o.headwear, bodyType: o.bodyType, topStyle: o.topStyle,
    lowDetail: o.lowDetail, size, height: H, bones: BONE_AT, backAt: made && made.backAt, topAt: made && made.topAt,
  });
  head.scale.setScalar(size);
  headB.add(head);
  // Whoever turns this head turns the Group, or the bone under it, or both: so
  // for the skeleton the head is the Group.
  group.updateMatrixWorld(true);
  skeleton.bones[BONE_AT.head] = head;
  skeleton.boneInverses[BONE_AT.head].copy(head.matrixWorld).invert();
  attachHead(head, group, skeleton, new THREE.Matrix4().makeTranslation(0, HEAD_LIFT, 0).premultiply(head.matrixWorld));

  // ---------- hands ----------
  const arms = [];
  for (let i = 0; i < armBones.length; i++) {
    const a = armBones[i];
    // The character faces +Z, so the arm on +X is their anatomical LEFT and
    // takes the LEFT hand: buildHand(−side). It shipped as buildHand(side) —
    // a right hand on the left arm and vice versa — and with mirrored hands
    // no wrist yaw is right: +side·1.15 put the palm to the thigh with the
    // thumb pointing BACK, −side·1.15 (the value this had) pointed the thumb
    // forward with the palm facing OUT. Measured 2026-11-07: palm normal
    // (+0.92, 0, −0.38) on the +X hand, i.e. away from the body. Every
    // "paddle hands" note in the history was this.
    const hand = buildHand(-a.side, mSkin, mShirt, { scale: H * LW * HAND_SCALE });
    hand.position.set(0, -0.008 * H, 0);
    // A relaxed arm hangs in mid-pronation: palm toward the thigh, slightly
    // back, thumb forward, knuckles out. With the correct hand on each arm
    // that is +side·1.15: palm → (−0.91·side, 0, −0.41), thumb → forward.
    // Body's contact palm-roll reads the hand's quaternion, so it follows.
    hand.rotation.y = a.side * 1.15;
    a.wr.add(hand);
    arms.push({ root: a.sh, elbow: a.el, wrist: a.wr, hand, side: a.side });
  }
  // Sole landmarks in ANKLE-LOCAL space. The shoe is skinned rigid to the ankle
  // bone, so these points travel with it exactly — which is what lets the gait
  // engine roll the foot heel-to-toe and the ground clamp measure real contact
  // instead of guessing from the ankle joint (BALL, in human-body.js, has the
  // numbers: the skin is divided at the same place).
  // (The sole lies on the ground when the figure stands at rest; its toe
  // springs up a little, as a real one does.)
  const soleDrop = L.ankleY;
  const legs = legBones.map((g) => {
    const st = Math.sin(g.side * BALL.out), ct = Math.cos(g.side * BALL.out);
    const pt = (z, up = 0) => new THREE.Vector3(z * H * st, -soleDrop + up * H, z * H * ct);
    // (ballPt and toePt belong to the toe bone, which bends: in its own space)
    return {
      hip: g.hp, knee: g.kn, foot: g.an, ankle: g.an, toe: g.toe, side: g.side,
      heelPt: pt(BALL.heel), ballPt: pt(BALL.z).sub(g.toe.position), toePt: pt(BALL.toe, BALL.spring).sub(g.toe.position),
    };
  });

  return {
    group, mesh, skeleton, bones, materials: { mSkin, mShirt, mPants, mShoe, mDark },
    // Bones by name. The retargeter looks joints up this way rather than
    // through arms/legs, because it maps from an external skeleton's names.
    B,
    pelvis, spine, chest, breath, neck, headBone: headB, head,
    face: head.userData.face, hairFlutter: head.userData.hairFlutter, hairCurtain: head.userData.hairCurtain,
    arms, legs, bt,
    dims: {
      upperLen, foreLen, thighLen, shinLen, H, shoulderX: shoulderX * armAxis, armY, chestY, L,
      foot: Object.assign(footH, { soleDrop }),
    },
  };
}

// ---------- a leg, from the hip to a foot that is where it is ----------
// Sets hip, knee, ankle and toes so that the ankle comes to (dx, dy, dz) from
// the hip joint, with the sole at heading `yaw`, pitched `pitch` toe-down and
// the toes bent up by `bend`. All of it in a level frame; `lift` is the inverse
// of the pelvis's rotation in that frame, so a pelvis that tips, lists and
// turns takes nothing off the sole. `kneel` 0…1 folds the leg down onto its
// knee instead, facing `kneelYaw`, sitting back towards the heel by `sit` (rad).
const _plE = new THREE.Euler(), _plQ = new THREE.Quaternion(), _plF = new THREE.Quaternion(), _plK = new THREE.Quaternion(), _plS = { hip: 0, knee: 0, abduct: 0 };
function placeLeg(leg, lift, dx, dy, dz, yaw, pitch, bend, thigh, shin, kneel = 0, kneelYaw = 0, sit = 0) {
  const sn = Math.sin(yaw), cs = Math.cos(yaw), sol = _legIK(dx * cs - dz * sn, dx * sn + dz * cs, dy, thigh, shin, _plS);
  let knee = sol.knee;
  _plQ.setFromEuler(_plE.set(sol.hip, yaw, sol.abduct, "YXZ"));
  _plF.setFromEuler(_plE.set(pitch, yaw, 0, "YXZ"));
  if (kneel > 0.001) {
    // Thigh upright, shin along the floor behind, the shoe on its laces.
    _plQ.slerp(_plK.setFromEuler(_plE.set(0.04 - sit, kneelYaw, leg.side * 0.03, "YXZ")), kneel);
    knee += (Math.PI / 2 - 0.02 + sit - knee) * kneel;
    _plF.slerp(_plK.setFromEuler(_plE.set(2.95, kneelYaw, 0, "YXZ")), kneel);
  }
  leg.hip.quaternion.copy(lift).multiply(_plQ);
  leg.knee.rotation.set(knee, 0, 0);
  _plQ.multiply(leg.knee.quaternion);
  leg.foot.quaternion.copy(_plQ).invert().multiply(_plF);
  leg.toe.rotation.set(-bend, 0, 0);
}

// ---------- a walk on the spot ----------
// The stride of _GAIT for a figure that stays where it is while the ground
// goes by under it: the creator's turntable. (The traveler in a trial walks for
// real, and Body.update plants each foot in the world.) `phase` is the walk's
// phase, `k` 0…1 how long the steps are. Returns how far the ground has to move
// per radian of phase.
const _wpT = [{}, {}], _wpV = new THREE.Vector3(), _wpQ = new THREE.Quaternion();
function walkInPlace(rig, phase, k = 1) {
  const d = rig.dims, ft = d.foot, A = d.thighLen, B = d.shinLen, leg = A + B, G = _GAIT, S = G.stance, pace = 0.45 + 0.55 * k;
  const step = G.step * leg * pace, half = S * step, shift = G.shift * half, sway = rig.bt.sway;
  const pitchAt = (s) => _solePitch(s) * pace, bendAt = (p) => (p > 0 ? p - _toePitch(p) : 0);
  const list = Math.sin(phase - 0.9) * 0.070 * sway, turn = -Math.sin(phase - 0.35) * 0.075 * k, hipHalf = Math.abs(rig.legs[0].hip.position.x), over = -Math.cos(phase) * 0.017 * (leg / 0.78);
  const capOver = (l, T, L) => { const f = T.z + Math.sin(turn) * hipHalf * l.side, b = T.x - over - hipHalf * l.side; return T.y + Math.sqrt(Math.max(0, L * L - f * f - b * b)) - Math.sin(list) * hipHalf * l.side; };
  const lower = (a, b) => { const x = Math.abs(a - b); return Math.min(a, b) - (x < 0.012 ? (0.012 - x) * (0.012 - x) / 0.048 : 0); };
  let hipH = Infinity, next = null, nextK = 0;
  rig.legs.forEach((l, i) => {
    const T = _wpT[i], land = half - shift, x = l.side * 0.046 * (leg / 0.78);
    let s = ((phase + (l.side > 0 ? 0 : Math.PI) - Math.PI / 2) / (Math.PI * 2)) % 1; if (s < 0) s += 1;
    T.x = x; T.pitch = pitchAt(s);
    if (s < S) {
      T.bend = bendAt(T.pitch); T.z = land - 2 * half * s / S + _rockZ(ft, T.pitch, T.bend); T.y = _soleLow(ft, T.pitch, T.bend);
      hipH = lower(hipH, capOver(l, T, _legReach(_curve(G.kneeKeys, s), A, B)));
    } else {
      const u = (s - S) / (1 - S), p1 = pitchAt(S - 1e-6), b1 = bendAt(p1), p0 = pitchAt(0), from = land - 2 * half + _rockZ(ft, p1, b1), to = land + _rockZ(ft, p0, 0);
      T.bend = b1 * (1 - _sstep(0, 0.30, u));
      T.z = from + (to - from) * _curve(G.swing, u); T.y = _soleLow(ft, T.pitch, T.bend) + _curve(G.clear, u) * leg * pace;
      next = { l, T: { x, z: to, y: _soleLow(ft, p0, 0) } }; nextK = _sstep(0.30, 1, u);
    }
  });
  if (next) hipH += (lower(hipH, capOver(next.l, next.T, _legReach(_curve(G.kneeKeys, 0), A, B))) - hipH) * nextK;
  rig.pelvis.rotation.set(0.03, turn, list);
  rig.pelvis.position.x = over;
  rig.group.position.y = hipH - rig.pelvis.position.y;
  _wpQ.copy(rig.pelvis.quaternion).invert();
  rig.legs.forEach((l, i) => {
    const T = _wpT[i];
    _wpV.copy(l.hip.position).applyQuaternion(rig.pelvis.quaternion);
    placeLeg(l, _wpQ, T.x - over - _wpV.x, T.y - hipH - _wpV.y, T.z - _wpV.z, l.side * 0.02, T.pitch, T.bend, A, B);
  });
  const rib = Math.sin(phase - 0.22) * 0.095 * k - turn;
  rig.spine.rotation.set(0.020, rib * 0.55, -list * 0.62);
  rig.chest.rotation.set(0.015, rib * 0.45, -list * 0.80);
  rig.arms.forEach((a) => {
    const w = _armSwing(phase + (a.side > 0 ? 0 : Math.PI), Math.pow(pace, 1.5));
    a.root.rotation.set(w.swing, -a.side * w.turn, a.side * (0.10 + (rig.bt.armOut || 0) - w.inward));
    a.elbow.rotation.set(-w.elbow, 0, a.side * (rig.bt.carry || 0));
    if (a.wrist) a.wrist.rotation.set(w.wrist, a.side * w.roll, -a.side * WRIST_REST_FOLD * 0.6);
  });
  return step / Math.PI;
}

// ---------- Contact shadow disc ----------
// The grounding patch under a standing figure. This used to be a flat black
// circle at uniform opacity, which is the one thing a real contact shadow
// never is: it had a crisp rim, so it read as a decal stuck to the floor
// rather than as darkness gathering under a body — and it sat there at full
// strength even in rooms where the key light was already casting a true
// shadow, laying an ellipse over the real one.
//
// A radial falloff fixes both. Darkest directly beneath the figure where the
// floor is most occluded, gone by the rim, with the drop biased toward the
// centre (the stops are not linear) because ambient occlusion falls off fast
// — a linear fade reads as fog, not contact. One canvas, cached for the life
// of the page, shared by every figure that needs one.
//
// The ramp runs WHITE→BLACK and is fully opaque: three.js reads an alphaMap
// from the texture's GREEN channel, not from its alpha, so the intuitive
// "black fading to transparent" gradient yields green=0 everywhere, i.e. a
// disc that is uniformly invisible. White is opaque here, black is clear.
// Absolute angle between two headings, in [0, π]. FPControls never wraps its
// yaw, and JS `%` keeps the sign of the dividend, so the old inline
// `(a − b + 3π) % 2π − π` went negative after ~1.5 net turns to the right —
// every "is the player looking at it" test then read "no" for the rest of
// the visit (the dog's stare response and the gaze fear input went dead).
function angleGap(a, b) {
  const TAU = Math.PI * 2;
  let d = (a - b) % TAU;
  if (d < 0) d += TAU;
  return Math.abs(d > Math.PI ? d - TAU : d);
}

let _contactShadowTex = null;
function getContactShadowTex() {
  if (_contactShadowTex) return _contactShadowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.00, "#ffffff");
  grad.addColorStop(0.35, "#b8b8b8");
  grad.addColorStop(0.62, "#4d4d4d");
  grad.addColorStop(0.84, "#121212");
  grad.addColorStop(1.00, "#000000");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  _contactShadowTex = new THREE.CanvasTexture(c);
  return _contactShadowTex;
}
// ---------- Private light rigs ----------
// The traveler carries a three-point portrait rig in third person (and the
// first-person hands a faint fill) so they never go to silhouette in a dim
// room. Those were scene PointLights, and three.js forward rendering runs
// every point light for every lit pixel on screen — range only fades the
// result, it doesn't skip the work — so three lamps that could not reach
// past the character's shoulders were shaded across the entire room. Worse,
// toggling first/third person changed the scene's light count, which
// recompiles every lit material in the scene: a visible hitch on the camera
// toggle (programs measured 47 → 88).
//
// A private rig is the same lights with the same maths (the material's own
// RE_Direct BRDF and three's distance falloff), injected into ONLY the
// materials that should see them. Scene light counts never change, and the
// rest of the room pays nothing.
const PRIVATE_RIG_N = 3;
function makePrivateRig() {
  return {
    uniforms: {
      uPrivPosW: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
      uPrivCol: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
      uPrivDist: { value: [1, 1, 1] },
      // Pixels nearer to the lens than this are not drawn (first person: the
      // eye must never see the inside of its own collar). 0 = off.
      uPrivNear: { value: 0 },
      // First person: sky light reaching the player's own chest and shoulders,
      // which their head and shoulders mostly block (1 = open sky). It eases
      // back to open by the feet.
      uPrivSky: { value: 1 },
      // How pale the traveler's skin and clothes are beside this place's own
      // surfaces (1 = as painted). See travelerTone in engine.js.
      uPrivTone: { value: 1 },
    },
    // Slot i ← world position, colour × intensity, cutoff distance.
    set(i, pos, color, intensity, dist) {
      this.uniforms.uPrivPosW.value[i].copy(pos);
      this.uniforms.uPrivCol.value[i].copy(color).multiplyScalar(Math.max(0, intensity));
      this.uniforms.uPrivDist.value[i] = dist;
    },
    off(i) { this.uniforms.uPrivCol.value[i].setRGB(0, 0, 0); },
  };
}
function applyPrivateRig(root, rig) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      if (!m || m._privRig || m.isShaderMaterial) continue;
      m._privRig = rig;
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = function (shader, renderer) {
        if (prev) prev.call(this, shader, renderer);
        if (shader.fragmentShader.indexOf("#include <lights_fragment_begin>") < 0) return;
        Object.assign(shader.uniforms, rig.uniforms);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>
uniform vec3 uPrivPosW[${PRIVATE_RIG_N}];
uniform vec3 uPrivCol[${PRIVATE_RIG_N}];
uniform float uPrivDist[${PRIVATE_RIG_N}];
uniform float uPrivNear;
uniform float uPrivSky;
uniform float uPrivTone;`)
          .replace("#include <color_fragment>", `#include <color_fragment>
diffuseColor.rgb *= uPrivTone;`)
          .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
if (uPrivNear > 0.0 && dot(vViewPosition, vViewPosition) < uPrivNear * uPrivNear) discard;`)
          .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>
#if defined( RE_Direct )
for (int pi = 0; pi < ${PRIVATE_RIG_N}; pi++) {
  if (uPrivCol[pi].r + uPrivCol[pi].g + uPrivCol[pi].b <= 0.0) continue;
  vec3 plv = (viewMatrix * vec4(uPrivPosW[pi], 1.0)).xyz - geometryPosition;
  float pld = length(plv);
  IncidentLight privL;
  privL.direction = plv / max(pld, 1e-4);
  privL.color = uPrivCol[pi] * getDistanceAttenuation(pld, uPrivDist[pi], 2.0);
  privL.visible = true;
  RE_Direct( privL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#endif`)
          .replace("#include <aomap_fragment>", `#include <aomap_fragment>
if (uPrivSky < 1.0) {
  float psk = mix(uPrivSky, 1.0, smoothstep(0.35, 1.7, length(vViewPosition)));
  reflectedLight.indirectDiffuse *= psk;
  reflectedLight.indirectSpecular *= psk;
}`);
      };
      const prevKey = m.customProgramCacheKey;
      m.customProgramCacheKey = function () {
        return (prevKey ? prevKey.call(this) : "") + "|privRigN" + PRIVATE_RIG_N;
      };
      m.needsUpdate = true;
    }
  });
}

// Builds the disc itself. `r` is the world radius, `strength` the peak opacity
// at the centre.
function makeContactShadow(r, strength) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(r, 28),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      alphaMap: getContactShadowTex(),
      transparent: true, opacity: strength,
      depthWrite: false,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0.005, 0);
  // renderOrder must be POSITIVE. It was -1, which sorted the disc ahead of
  // the room's opaque geometry: with depthWrite off it left no depth behind
  // it, so the floor then drew straight over the top and the contact shadow
  // was never visible in any scene. Drawing after the opaque pass is what a
  // ground decal wants — it still writes no depth, so it never occludes the
  // feet standing on it.
  m.renderOrder = 1;
  m.userData.noCollide = true;
  return m;
}

// ---------- Soft window sunbeam ----------
// A shaft of light has no surface. A flat-shaded open cone draws its
// silhouette as a hard line across the room — a grey glass sheet hanging in
// the air. This shader fakes the volume instead: brightness follows how
// squarely you look through the cone (edge-on → zero, so there is no edge), is
// strongest at the window and thins toward the floor, and carries a slow
// drifting unevenness like air with dust in it.
//
// Shared by the dog room and the arrival/traveler room (ShellScenes), which
// renders straight to the canvas instead of through a composer — hence the
// tone-mapping and colour-space chunks: into the dog room's linear render
// target they compile to nothing, straight to the canvas they keep the beam
// on the same ACES curve as the MeshBasicMaterial it replaces.
// `origin` is the window centre, `dir` the key light's travel direction,
// `len` the distance to the floor along it, `opts.wallZ` the z of the
// window wall (room interior on +z); set `.userData.uTime.value` per frame
// to animate the drift (optional — it reads fine frozen).
function makeSoftSunbeam(origin, dir, len, opts = {}) {
  const uTime = { value: 0 };
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(opts.rTop ?? 0.55, opts.rBottom ?? 0.95, len, opts.segments ?? 24, 1, true),
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(opts.color ?? 0xffe0b4) },
        uOpacity: { value: opts.opacity ?? 0.05 },
        uTime,
        // Window wall as (normal, constant): signed distance = n·p + w.
        // Default is "no wall" (distance 1 everywhere).
        uPlane: { value: opts.wallZ != null
          ? new THREE.Vector4(0, 0, 1, -opts.wallZ)
          : new THREE.Vector4(0, 0, 0, 1) },
      },
      vertexShader: `
        varying vec3 vN; varying vec3 vV; varying float vT; varying vec3 vW;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          vT = uv.y;
          vW = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity; uniform float uTime; uniform vec4 uPlane;
        varying vec3 vN; varying vec3 vV; varying float vT; varying vec3 vW;
        void main() {
          float facing = abs(dot(normalize(vN), normalize(vV)));
          float core = facing * facing * facing;
          // Both ends of the open cone must fade, or the tube's rim reads.
          // The window end is tilted against the wall: part of its rim sits
          // ~0.2 m behind the wall, where the depth test cut it along the
          // glass as a pale arc, and part up to ~0.5 m in front, where the
          // tube simply stopped. So: a fade over the last 12 % of the length,
          // and a fade to zero at the wall plane.
          float along = smoothstep(0.0, 0.35, vT) * (0.45 + 0.55 * vT)
                      * (1.0 - smoothstep(0.88, 1.0, vT));
          float wall = smoothstep(0.0, 0.3, dot(uPlane.xyz, vW) + uPlane.w);
          float drift = 0.82 + 0.18 * sin(vW.x * 3.1 + vW.z * 2.3 + uTime * 0.35)
                              * sin(vW.y * 4.7 - uTime * 0.22);
          gl_FragColor = vec4(uColor * (uOpacity * 2.6 * core * along * wall * drift), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  // Kept out of screen-space AO: the SSAO normal pass draws every mesh as
  // solid, and it outlined the beam with dark halos.
  beam.userData.ssaoSkip = true;
  beam.userData.noCollide = true;
  beam.userData.noPick = true;
  beam.userData.uTime = uTime;
  beam.position.copy(origin).addScaledVector(dir, len / 2);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate());
  return beam;
}

export { loadPerson, personHere, buildHand, forearmGeometry, ANKLE_Y, KNEE_Y, HIP_Y, WAIST_Y, NECK_Y, CHEST_TOP_Y, SHOULDER_HALF, buildHumanRig, placeLeg, walkInPlace, angleGap, makePrivateRig, applyPrivateRig, makeContactShadow, makeSoftSunbeam };
