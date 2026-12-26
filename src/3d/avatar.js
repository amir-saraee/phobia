// buildAvatarFigure() — the figure in the creator and the shell vignettes.

import * as THREE from "three";
import { resolveQuality } from "./renderer.js";
import { WRIST_REST_FOLD, BODY_TYPES_3D } from "./human-base.js";
import { ANKLE_Y, KNEE_Y, HIP_Y, WAIST_Y, NECK_Y, CHEST_TOP_Y, SHOULDER_HALF, buildHumanRig, placeLeg, walkInPlace, loadPerson as fetchPerson, makeContactShadow, personHere } from "./human-rig.js";

// What a figure is made of: the shape of its head, the clothes it stands in.
const lowTier = () => resolveQuality(false) === "low";
const loadPerson = (c) => fetchPerson(c && c.bodyType, c && c.topStyle, lowTier());
// A figure joins its scene as soon as that has come: at once, as a rule.
function bringFigure(c, mode, put) {
  const go = () => { let f = null; try { f = buildAvatarFigure(c, mode); } catch (e) { console.warn("[figure]", e); } if (f) put(f); };
  if (personHere(c && c.bodyType, c && c.topStyle, lowTier())) go(); else loadPerson(c).then(go).catch((e) => console.warn("[figure]", e));
}

function buildAvatarFigure(c, mode = "walk") {
  const group = new THREE.Group();
  const bt = BODY_TYPES_3D[c && c.bodyType] || BODY_TYPES_3D.man;
  // Same landmark contract as the in-scene Body: scale the skeleton's height
  // landmarks by the body type, then let the rig derive everything else.
  const L = { headY: 1.55, neckY: NECK_Y, chestTopY: CHEST_TOP_Y, waistY: WAIST_Y, hipY: HIP_Y, kneeY: KNEE_Y, ankleY: ANKLE_Y };
  for (const k of Object.keys(L)) L[k] *= bt.h;
  const rig = buildHumanRig({
    bodyType: c && c.bodyType,
    skinColor:  (c && c.skinHex)  || "#e8b794",
    hairColor:  (c && c.hairHex)  || "#4a2c18",
    shirtColor: (c && c.shirtHex) || "#2c9d96",
    eyeColor:   (c && c.eyeHex)   || "#3a2410",
    hairStyle:  c && c.hairStyle,
    glasses:    c && c.glasses,
    facialHair: c && c.facialHair,
    headwear:   c && c.headwear,
    topStyle:   c && c.topStyle,
    width: SHOULDER_HALF * bt.shoulder,
    headY: L.headY, neckY: L.neckY, chestTopY: L.chestTopY, waistY: L.waistY,
    hipY: L.hipY, kneeY: L.kneeY, ankleY: L.ankleY,
    // Same budget as the trial's body on a low-tier device (Standard
    // materials, coarser tessellation) — the menus' figure is no cheaper.
    lowDetail: resolveQuality(false) === "low",
  });
  group.add(rig.group);
  group.userData.rig = rig;

  // Soft contact shadow so the figure stands on something.
  group.add(makeContactShadow(0.46, 0.5));

  // Breath, blink, a slow scan of the room; standing, the weight settling from
  // one leg to the other; walking, the same stride the scenes use.
  let blinkAt = 1.5, blinkP = 0, last = 0;
  const walkPhase0 = Math.random() * Math.PI * 2;
  // Idle state: which leg carries the weight, re-settled every several
  // seconds the way a person actually stands.
  let idleSide = Math.random() < 0.5 ? -1 : 1;
  let idleSwapAt = 5 + Math.random() * 4;
  let idleW = idleSide;
  const lift = new THREE.Quaternion(), hipAt = new THREE.Vector3(), restY = rig.pelvis.position.y;

  group.userData.animate = function (t) {
    const dt = Math.min(0.05, Math.max(0.001, t - last)); last = t;
    const br = Math.sin(t * 1.35);
    if (rig.breath) rig.breath.scale.set(1 + br * 0.020, 1 + br * 0.014, 1 + br * 0.026);

    let shift = 0;      // sideways, for the hair below
    if (mode === "idle") {
      // ---- standing: contrapposto, breath, and nothing else ----
      // Weight settles onto one leg; the pelvis moves over it and tips, the
      // spine counter-curves back, the other knee eases. Every few seconds it
      // settles to the other side. The feet stay where they are.
      if (t > idleSwapAt) { idleSide = -idleSide; idleSwapAt = t + 6 + Math.random() * 4; }
      idleW += (idleSide - idleW) * Math.min(1, dt * 0.8);
      const w = idleW, d = rig.dims, H = d.H, A = d.thighLen, B = d.shinLen, over = w * 0.022 * H;
      const sway = Math.sin(t * 0.5) * 0.010 + Math.sin(t * 0.23) * 0.007;
      shift = w * 0.028;
      rig.pelvis.rotation.set(0.015, w * 0.045, w * 0.050);
      rig.spine.rotation.set(0.030, -w * 0.028, -w * 0.030);
      rig.chest.rotation.set(0.020, -w * 0.020, -w * 0.022);
      rig.pelvis.position.x = over;
      lift.copy(rig.pelvis.quaternion).invert();
      // As high as the straighter leg lets it.
      let hipY = restY;
      const hipHalf = Math.abs(rig.legs[0].hip.position.x), foot = (l) => ({ x: l.side * (hipHalf + 0.004 * H), z: l.side * 0.016 * H, yaw: l.side * (l.side > 0 ? 0.10 : 0.04) });
      for (const l of rig.legs) {
        const f = foot(l); hipAt.copy(l.hip.position).applyQuaternion(rig.pelvis.quaternion);
        const L = (A + B) * 0.9995, dx = f.x - over - hipAt.x, dz = f.z - hipAt.z;
        hipY = Math.min(hipY, d.foot.soleDrop + Math.sqrt(L * L - dx * dx - dz * dz) - hipAt.y);
      }
      rig.group.position.y = hipY - restY;
      for (const l of rig.legs) {
        const f = foot(l); hipAt.copy(l.hip.position).applyQuaternion(rig.pelvis.quaternion);
        placeLeg(l, lift, f.x - over - hipAt.x, d.foot.soleDrop - hipY - hipAt.y, f.z - hipAt.z, f.yaw, 0, 0, A, B);
      }
      // Arms hang. Elbows carry their resting bend, hands their resting curl,
      // and the two sides drift slightly out of phase so they never mirror.
      rig.arms.forEach((a) => {
        a.root.rotation.set(
          0.045 + sway * (a.side > 0 ? 1.0 : -0.7),
          -a.side * 0.10,
          a.side * (0.082 + (bt.armOut || 0)) + br * 0.006 - w * 0.02
        );
        a.elbow.rotation.x = -(0.16 + Math.max(0, sway) * 0.25);
        a.elbow.rotation.z = a.side * (bt.carry || 0);
        if (a.wrist) a.wrist.rotation.z = -a.side * WRIST_REST_FOLD;
        if (a.hand.userData.setCurl) a.hand.userData.setCurl(0.12 + br * 0.015, 0);
      });
    } else {
      // ---- walking on the spot ----
      const phase = walkPhase0 + t * 5.4;
      group.userData.ground = walkInPlace(rig, phase, 0.85) * 5.4;      // m/s, for whatever goes by underneath
      shift = Math.sin(phase) * 0.030;
      rig.arms.forEach((a) => { if (a.hand.userData.setCurl) a.hand.userData.setCurl(0.12 + Math.max(0, Math.sin(phase + (a.side > 0 ? 0 : Math.PI))) * 0.05, 0.03); });
    }
    // Head + eyes scan slowly; eyes lead, head follows. Shared by both modes.
    const look = Math.sin(t * 0.33) * 0.18 + Math.sin(t * 0.11) * 0.08;
    rig.neck.rotation.set(0.02, look * 0.30, Math.sin(t * 0.27) * 0.02);
    rig.head.rotation.set(Math.sin(t * 0.24) * 0.03, look * 0.55, Math.sin(t * 0.31) * 0.02);
    if (rig.face) rig.face.setGaze(look * 0.45 + Math.sin(t * 0.9) * 0.04, Math.sin(t * 0.5) * 0.04);
    if (rig.hairFlutter) {
      rig.hairFlutter.rotation.x = Math.sin(t * 1.4) * 0.03;
      rig.hairFlutter.rotation.z = Math.sin(t * 1.05) * 0.025 - shift * 0.08;
    }
    // Blink: fast close, slower open.
    blinkAt -= dt;
    if (blinkAt < 0 && blinkP <= 0) { blinkP = 1; blinkAt = 2.5 + Math.random() * 3.5; }
    if (blinkP > 0 && rig.face) {
      blinkP -= dt / 0.16;
      const p = 1 - Math.max(0, blinkP);
      const k = p < 0.35 ? p / 0.35 : Math.max(0, 1 - (p - 0.35) / 0.65);
      rig.face.setBlink(k * k * (3 - 2 * k));
      if (blinkP <= 0) rig.face.setBlink(0);
    }
  };
  return group;
}

// Warm the head caches for the looks a creator is about to offer. A body-type
// tap that needs a head shape not built yet pays for a cold SDF sculpt — ~0.6 s
// with the CPU throttled 4×, well over a second on the phones this ships to —
// synchronously, on the tap. Each hair style costs a shell (~0.2 s). So once
// the first figure is up and the page has settled, build the other shapes and
// styles one per idle slot and throw the figures away: buildHeadShell keeps
// the baked geometry in its cache, and the next tap only has to copy it.
// Anything tapped before its turn simply builds on the tap, as before.
// Returns a function that cancels whatever is still queued.
function warmFigureCaches(character, alive) {
  const queue = [];
  const seen = new Set();
  const key = (c) => c.bodyType + "|" + c.hairStyle;
  seen.add(key(character));
  const push = (c) => { if (!seen.has(key(c))) { seen.add(key(c)); queue.push(c); } };
  for (const bt of ["woman", "man", "girl", "boy"]) push(Object.assign({}, character, { bodyType: bt }));
  for (const hs of ["short", "long", "curly", "pony", "buzz", "bald"]) push(Object.assign({}, character, { hairStyle: hs }));
  for (const top of ["tee", "hoodie", "jacket"]) if (top !== character.topStyle) queue.push(Object.assign({}, character, { topStyle: top }));
  const ric = window.requestIdleCallback ? (fn) => window.requestIdleCallback(fn, { timeout: 4000 }) : (fn) => setTimeout(fn, 250);
  const cic = window.cancelIdleCallback || clearTimeout;
  const dispose = (f) => f.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
  });
  let id = 0, done = false;
  const step = () => {
    id = 0;
    if (done || !alive() || !queue.length) return;
    if (document.hidden) { id = ric(step); return; }
    const next = queue.shift();
    loadPerson(next).then(() => {
      if (done || !alive()) return;
      try { dispose(buildAvatarFigure(next, "idle")); } catch {}
      if (queue.length) id = ric(step);
    }).catch(() => {});
  };
  const timer = setTimeout(() => { if (!done && alive()) id = ric(step); }, 1800);
  return () => { done = true; clearTimeout(timer); if (id) { try { cic(id); } catch {} id = 0; } };
}

export { buildAvatarFigure, bringFigure, loadPerson, warmFigureCaches };
