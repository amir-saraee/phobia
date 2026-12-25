// A trial in a headset, or on a phone in a cardboard viewer. Loaded only on a
// device that can show it (see "VR" in engine.js).
//
// Who owns what:
//   the headset      where your head is and which way it faces, always. The
//                    game never moves or shakes your view: no bob, no lean, no
//                    kick — that is what makes people sick.
//   FPControls       where your BODY is. The stick feeds the same setMoveAxis
//                    a phone's does, so walls, floors, footsteps, creatures,
//                    holds and stars all work as they do on a screen.
//   this file        the join: every frame the headset's own space is shifted
//                    and turned (an offset reference space) so your head sits
//                    over that body. The camera and the hands are therefore in
//                    plain world coordinates, and every realm reads them as it
//                    always has.
//
// Two kinds of device, told apart by what they send:
//   a stick          left walks, right turns in steps; the trigger presses
//   no stick         (a cardboard viewer, a pinch) a short press presses what
//                    you look at, holding it walks the way you look

import * as THREE from "three";
import { buildHand } from "./human-rig.js";
import { createBoard } from "./vr-board.js";

const EYE = 1.62;             // every walkable realm's eye line above its floor
const TURN = Math.PI / 6;     // one step of the right stick
const HOLD_MS = 320;          // a press longer than this is walking, not pressing
const LEAN = 0.30;            // how far your head may lean off your body before it steps
const Y = new THREE.Vector3(0, 1, 0);

async function canVR() {
  try { return !!navigator.xr && await navigator.xr.isSessionSupported("immersive-vr"); } catch { return false; }
}
// A phone reports VR because it can be put in a viewer; everything else that
// reports it has a headset attached, or is one.
const isViewer = () => /Android|iPhone/i.test(navigator.userAgent) && !/OculusBrowser|Quest|Pico|Wolvic|VIVE/i.test(navigator.userAgent);

// ctx: { renderer, scene, camera, controls, hands, container, still, reach, onStart, onEnd, onPause }
function createVR(ctx) {
  const { renderer, scene, camera, controls, container } = ctx;
  const xr = renderer.xr, wrap = container.closest(".stage-wrap") || container;
  let session = null, base = null, floor = true, starting = false, dead = false, paused = false;
  let kit = null;                    // boards, hands, dot: made on the way in, gone on the way out
  let saved = null;
  // Your head in the room you're really in; how that room lies on the world.
  const hp = new THREE.Vector3(), hq = new THREE.Quaternion(), prev = new THREE.Vector3();
  const now = { yaw: 0, d: new THREE.Vector3() }, next = { yaw: 0, d: new THREE.Vector3() };
  const lean = new THREE.Vector3(), eye = new THREE.Vector3(), eyeQ = new THREE.Quaternion();
  const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), f = new THREE.Vector3(), u = new THREE.Vector3();
  const anchor = new THREE.Vector3(); let boardYaw = 0, turning = false, cardK = 0;
  let pointed = false;               // a hand is aimed at the board
  let fresh = true, refY = EYE, tunnel = 0, dark = 1, frames = 0, readT = 0, helpT = 0, flick = false, hasStick = false, moved = 0;
  const held = new Map();            // inputSource → { t0, button, walking }

  // ---------------- the way in and out ----------------
  async function enter() {
    if (session || starting || dead) return false;
    starting = true;
    // (Before three takes the camera over: it writes the headset's lens into it.)
    saved = { mode: controls.cameraMode, near: camera.near, far: camera.far, fov: camera.fov };
    let s = null;
    try {
      s = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
      if (dead) { s.end().catch(() => {}); return false; }
      // Not every viewer knows where the floor is; those start at your eyes.
      floor = true;
      try { await s.requestReferenceSpace("local-floor"); } catch { floor = false; }
      xr.setReferenceSpaceType(floor ? "local-floor" : "local");
      s.addEventListener("end", onEnd, { once: true });
      s.addEventListener("selectstart", onDown);
      s.addEventListener("selectend", onUp);
      s.addEventListener("inputsourceschange", sources);
      s.addEventListener("visibilitychange", onSeen);
      session = s;
      await xr.setSession(s);
      if (session !== s) return false;         // closed again before it opened
      base = xr.getReferenceSpace();
      begin();
      if (base && base.addEventListener) base.addEventListener("reset", () => { fresh = true; });   // the player re-centred their view
      try { xr.setFoveation(1); } catch {}
      sources();
      return true;
    } catch (e) {
      console.warn("VR:", e);
      if (session) { try { session.end(); } catch {} }
      return false;
    } finally { starting = false; }
  }
  const exit = () => { if (session) { try { session.end().catch(() => {}); } catch {} } };

  function begin() {
    controls.setCameraMode("fp", true);
    controls.setMoveAxis(0, 0);
    controls.vr = api;
    fresh = true; frames = 0; dark = 1; tunnel = 0; lean.set(0, 0, 0); moved = 0; helpT = 0; readT = 0; cardK = 0;
    held.clear();
    build();
    // Where your head will be isn't known before the first frame. Start from
    // about there, not from the middle of the world: that frame is the slow
    // one (it readies everything in view), and black.
    next.yaw = controls.yaw; next.d.copy(controls.position); if (floor) next.d.y -= EYE;
    shift();
    if (ctx.onStart) ctx.onStart();
  }
  function onEnd() {
    if (!session) return;
    letGo();
    session = null; base = null;
    if (paused) { paused = false; if (ctx.onPause) ctx.onPause(false); }
    clear();
    controls.vr = null;
    controls.setMoveAxis(0, 0);
    if (dead) return;
    controls._yawT = controls._pitchT = null;
    controls.pitch = Math.max(controls.opts.pitchMin, Math.min(controls.opts.pitchMax, controls.pitch));
    controls.yaw = Math.max(controls.opts.yawMin, Math.min(controls.opts.yawMax, controls.yaw));
    camera.near = saved.near; camera.far = saved.far; camera.fov = saved.fov; camera.zoom = 1; camera.scale.set(1, 1, 1);
    controls.setCameraMode(saved.mode, true);
    // (three puts its own size back in its "sessionend"; the page may have
    // turned or resized meanwhile.)
    setTimeout(() => { if (!dead && ctx.onEnd) ctx.onEnd(); }, 0);
  }
  // The headset's own menu is up, or it's off your head: the room waits.
  function onSeen() {
    const p = !!session && session.visibilityState !== "visible";
    if (p === paused) return;
    paused = p;
    if (p) letGo();
    if (ctx.onPause) ctx.onPause(p);
  }
  function sources() {
    if (!session) return;
    hasStick = [...session.inputSources].some(stick);
    // One that has gone away mid-press can't let go by itself.
    for (const s of [...held.keys()]) if (![...session.inputSources].includes(s)) release(s, false);
    if (kit) for (const h of kit.hands) if (![...session.inputSources].some((s) => s.handedness === h.side)) h.root.visible = false;
    help();
  }
  const stick = (s) => !!(s && s.gamepad && s.gamepad.axes && s.gamepad.axes.length >= 2 && s.targetRayMode === "tracked-pointer" && !s.hand);

  // ---------------- things you see in there ----------------
  function build() {
    const T = window.t, root = new THREE.Group();
    root.userData.noCollide = root.userData.noPick = true;
    const ui = createBoard(wrap);
    root.add(ui.board, ui.line);
    const flat = (color, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, ...o });
    const off = (m, order) => { m.renderOrder = order; m.frustumCulled = false; m.raycast = () => {}; m.userData.noCollide = m.userData.noPick = true; root.add(m); return m; };
    // Where you point (or look).
    const dot = off(new THREE.Mesh(new THREE.RingGeometry(0.0, 0.0065, 20), flat(0xffffff, { opacity: 0.95 })), 9996);
    const ring = off(new THREE.Mesh(new THREE.RingGeometry(0.0085, 0.0115, 28), flat(0x0b0e1a, { opacity: 0.6 })), 9995);
    // The edges of the view close in a little while the stick carries you:
    // it is the sideways rush at the rim that turns a stomach.
    const shade = off(new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { k: { value: 0 }, all: { value: 1 } },
      vertexShader: "varying float a; void main(){ a = normalize(position).z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying float a; uniform float k, all; void main(){ float rim = 1.0 - smoothstep(0.52, 0.90, -a); gl_FragColor = vec4(0.0, 0.0, 0.0, max(all, rim * k)); }",
    })), 9980);
    // Your own hands, where yours are: the same skin, sleeve and light as the
    // pair the game reaches out with.
    const own = ctx.hands, skin = (own && own.skin) || new THREE.MeshStandardMaterial({ color: 0xd4a07a, roughness: 0.62 }), arm = (own && own._forearmMat) || skin;
    const hands = ["left", "right"].map((side) => {
      const sgn = side === "left" ? -1 : 1, hand = buildHand(sgn, skin, arm, { scale: 1.45, forearm: 0.27, forearmMat: arm, cuff: arm !== skin }), hold = new THREE.Group(), h = new THREE.Group();
      hold.quaternion.setFromAxisAngle(v.set(0, 1, 1).normalize(), Math.PI);   // fingers ahead, palm down (as in hands.js)
      hold.add(hand); hold.position.set(0, 0.035, 0.069);   // the middle of the controller is the middle of the grip
      const roll = new THREE.Group(); roll.rotation.z = sgn * -0.95; roll.add(hold); h.add(roll);
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0022, 1, 6, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.34, depthWrite: false, fog: false, toneMapped: false }));
      ray.position.z = -0.06; ray.scale.z = 0.7; h.add(ray);
      h.traverse((o) => { o.userData.noCollide = o.userData.noPick = true; if (o.isMesh) { o.raycast = () => {}; o.castShadow = false; o.frustumCulled = false; } });
      h.visible = false; root.add(h);
      return { side, root: h, hand, ray, grip: 0 };
    });
    scene.add(root);
    kit = { root, ui, dot, ring, shade, hands, shared: own ? [skin, arm] : [], T };
    help();
  }
  function clear() {
    if (!kit) return;
    kit.ui.dispose();
    kit.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && !kit.shared.includes(o.material)) o.material.dispose(); });
    if (kit.root.parent) kit.root.parent.remove(kit.root);
    kit = null;
  }
  // How it works in here, once, until you've done it.
  function help() {
    if (!kit || helpT < 0) return;
    const T = kit.T;
    const how = ctx.still
      ? (hasStick ? T("vr.how.still", "Look around freely. Point at a button and pull the trigger.") : T("vr.how.stillGaze", "Look around freely. Look at a button and press."))
      : (hasStick ? T("vr.how.stick", "The left stick walks, the right one turns you. Point at a button and pull the trigger.") : T("vr.how.gaze", "Hold the button to walk where you look. A short press picks what the dot is on."));
    kit.ui.say(`${how} ${T("vr.how.down", "Look down to step out or rest.")}`);
  }

  // ---------------- every frame, before the body moves ----------------
  function before(dt) {
    if (!session || !base) return false;
    const frame = xr.getFrame && xr.getFrame(), pose = frame && frame.getViewerPose(base);
    if (!pose) return false;
    const P = pose.transform.position, O = pose.transform.orientation;
    hp.set(P.x, P.y, P.z); hq.set(O.x, O.y, O.z, O.w);
    // Which way you face, on the level: the way your eyes point, or the crown
    // of your head when they point at your feet.
    f.set(0, 0, -1).applyQuaternion(hq); u.set(0, 1, 0).applyQuaternion(hq);
    const headYaw = Math.atan2(-(f.x - f.y * u.x), -(f.z - f.y * u.z));
    if (fresh) {
      fresh = false;
      next.yaw = controls.yaw - headYaw;
      // Standing on a floor the headset knows, you are as tall in there as
      // out here. Sitting, lying back, afloat, or with no floor to go by,
      // your eyes start at the scene's own eye line.
      refY = !ctx.still && floor && hp.y > 1.35 && hp.y < 2.1 ? EYE : hp.y;
      prev.copy(hp); lean.set(0, 0, 0);
      anchor.set(hp.x, hp.y, hp.z); boardYaw = headYaw;
    }
    // Your own steps and leans.
    v.set(hp.x - prev.x, 0, hp.z - prev.z).applyAxisAngle(Y, next.yaw);
    prev.copy(hp);
    if (v.lengthSq() < 0.25) lean.add(v);
    const max = ctx.reach || LEAN, L = lean.length();
    if (L > max) {
      v.copy(lean).multiplyScalar(1 - max / L);
      lean.sub(v);
      if (!ctx.still) {
        controls.position.x += v.x; controls.position.z += v.z;
        const b = controls.opts.bounds;
        if (b && !controls._leanBypass) { controls.position.x = Math.max(b.minX, Math.min(b.maxX, controls.position.x)); controls.position.z = Math.max(b.minZ, Math.min(b.maxZ, controls.position.z)); }
      }
    }
    // The sticks.
    let ax = 0, ay = 0, tx = 0;
    for (const s of session.inputSources) {
      if (!stick(s)) continue;
      const a = s.gamepad.axes, x = a.length >= 4 ? a[2] : a[0], y = a.length >= 4 ? a[3] : a[1];
      if (s.handedness === "right") tx = x; else { ax = x; ay = y; }
    }
    if (Math.abs(tx) > 0.7 && !flick) { flick = true; next.yaw -= Math.sign(tx) * TURN; }   // (about your head: see the offset below)
    else if (Math.abs(tx) < 0.3) flick = false;
    // No stick: a press that lasts walks you the way you look.
    const t = performance.now();
    for (const h of held.values()) if (!h.button && !h.stick && t - h.t0 > HOLD_MS) { h.walking = true; ay = -1; }
    const m = Math.hypot(ax, ay);
    if (ctx.still || m < 0.15 || paused) controls.setMoveAxis(0, 0);
    else controls.setMoveAxis(ax / Math.max(1, m), ay / Math.max(1, m));
    controls.yaw = next.yaw + headYaw;
    controls.pitch = Math.asin(Math.max(-1, Math.min(1, f.y)));
    controls._yawT = controls._pitchT = null;
    controls.tpBlend = 0;
    api._x0 = controls.position.x; api._z0 = controls.position.z;
    return true;
  }

  // ---------------- …once it has… ----------------
  // The camera, where your eyes really are. This frame is drawn from the pose
  // three has already read, through the offset set at the end of the last one.
  function look() {
    eye.copy(hp).applyAxisAngle(Y, now.yaw).add(now.d);
    eyeQ.setFromAxisAngle(Y, now.yaw).multiply(hq);
    camera.position.copy(eye); camera.quaternion.copy(eyeQ); camera.updateMatrixWorld(true);
  }
  // ---------------- …and just before the picture is drawn ----------------
  function commit(dt) {
    if (!session || !base || !kit) return;
    frames++;
    look();
    const gone = Math.hypot(controls.position.x - api._x0, controls.position.z - api._z0);
    moved += gone;
    if (helpT >= 0 && (helpT += dt) > (moved > 1 ? 9 : 16)) { helpT = -1; kit.ui.say(null); }
    const pace = dt > 0 ? gone / dt : 0;
    tunnel += ((pace > 0.15 ? 0.82 : 0) - tunnel) * Math.min(1, dt * (pace > 0.15 ? 6 : 3));
    if (frames > 3) dark = Math.max(0, dark - dt / 0.7);
    kit.shade.position.copy(eye); kit.shade.quaternion.copy(eyeQ);
    kit.shade.material.uniforms.k.value = tunnel; kit.shade.material.uniforms.all.value = dark;
    kit.shade.visible = tunnel > 0.01 || dark > 0.002;

    if ((readT -= dt) <= 0) { readT = 0.12; calmPage(); try { kit.ui.refresh(0.12); } catch (e) { console.warn("VR board:", e); } }
    placeBoards(dt);
    placeHands();

    // The offset the next frame is seen through.
    next.d.copy(controls.position).add(lean);
    next.d.y = controls.position.y - refY;
    v.copy(hp).applyAxisAngle(Y, next.yaw);
    next.d.x -= v.x; next.d.z -= v.z;
    shift();
  }
  function shift() {
    now.yaw = next.yaw; now.d.copy(next.d);
    v.copy(next.d).negate().applyAxisAngle(Y, -next.yaw); q.setFromAxisAngle(Y, -next.yaw);
    xr.setReferenceSpace(base.getOffsetReferenceSpace(new XRRigidTransform({ x: v.x, y: v.y, z: v.z }, { x: q.x, y: q.y, z: q.z, w: q.w })));
  }
  // Cards that only exist on the page must not hold the room behind them.
  function calmPage() {
    const tour = document.querySelector(".tour-overlay:not(.dismiss)");
    if (tour) { const b = tour.querySelector("#tourSkip, #tourNext"); if (b) b.click(); else tour.remove(); }
  }

  // The boards live in the room you're really in, so they come along when the
  // stick moves you, and follow a turn of your head only once it's a real one.
  function placeBoards(dt) {
    const ui = kit.ui;
    f.set(0, 0, -1).applyQuaternion(hq); u.set(0, 1, 0).applyQuaternion(hq);
    const headYaw = Math.atan2(-(f.x - f.y * u.x), -(f.z - f.y * u.z));
    let dy = Math.atan2(Math.sin(headYaw - boardYaw), Math.cos(headYaw - boardYaw));
    if (Math.abs(dy) > (ui.card ? 0.5 : 0.62) && f.y > -0.5) turning = true;     // (not while you're looking down at it)
    if (turning) { boardYaw += dy * Math.min(1, dt * 5); if (Math.abs(dy) < 0.05) turning = false; }
    anchor.lerp(hp, Math.min(1, dt * 4));
    cardK += ((ui.card ? 1 : 0) - cardK) * Math.min(1, dt * 7);
    const set = (mesh, far, down, size) => {
      v.set(0, -down, -far).applyAxisAngle(Y, boardYaw).add(anchor);
      w.copy(anchor).sub(v);
      const yaw = Math.atan2(w.x, w.z), tilt = -Math.atan2(w.y, Math.hypot(w.x, w.z));
      mesh.position.copy(v).applyAxisAngle(Y, now.yaw).add(now.d);
      mesh.rotation.set(tilt, yaw + now.yaw, 0, "YXZ");
      const h = 0.93 * (mesh === ui.board ? 1 : 0.95 / 0.93), k = mesh.material.map.image.height / W1;
      mesh.scale.set(h * size, h * size * k, 1);
    };
    const mix = (a, b) => a + (b - a) * cardK;
    set(ui.board, mix(0.80, 1.25), mix(0.66, 0.20), mix(0.66, 1.02));
    set(ui.line, 1.55, 0.46, 1.15);
    // At rest the belt is a shade; look down at it, or point at it, and it's
    // solid. A card is solid always.
    v.copy(ui.board.position).sub(eye).normalize(); w.set(0, 0, -1).applyQuaternion(eyeQ);
    const near = ui.card || pointed || v.dot(w) > 0.90 ? 1 : 0.42;
    ui.board.material.opacity += (near - ui.board.material.opacity) * Math.min(1, dt * 8);
    ui.board.updateMatrixWorld(true); ui.line.updateMatrixWorld(true);
  }
  const W1 = 1024;

  // Where a source points, in the world, this frame.
  const rayO = new THREE.Vector3(), rayD = new THREE.Vector3(), rayQ = new THREE.Quaternion();
  function aim(src, frame) {
    let ok = false;
    try {
      const p = src && frame && frame.getPose(src.targetRaySpace, xr.getReferenceSpace());
      if (p) { const a = p.transform.position, b = p.transform.orientation; rayO.set(a.x, a.y, a.z); rayQ.set(b.x, b.y, b.z, b.w); ok = true; }
    } catch {}
    if (!ok) { rayO.copy(eye); rayQ.copy(eyeQ); }
    rayD.set(0, 0, -1).applyQuaternion(rayQ);
    return ok;
  }
  // The board's button under that ray: { i, u, v, far } or null.
  const inv = new THREE.Matrix4();
  function onBoard() {
    const b = kit.ui.board;
    if (!b.visible) return null;
    inv.copy(b.matrixWorld).invert();
    // (A scaled plane: its own space, with the direction left un-normalised.)
    v.copy(rayO).applyMatrix4(inv);
    w.copy(rayO).add(rayD).applyMatrix4(inv).sub(v);
    if (Math.abs(w.z) < 1e-6) return null;
    const k = -v.z / w.z;
    if (k <= 0) return null;
    const px = v.x + w.x * k, py = v.y + w.y * k;
    if (Math.abs(px) > 0.5 || Math.abs(py) > 0.5) return null;
    return { i: kit.ui.at(px + 0.5, 0.5 - py), far: k };
  }
  function placeHands() {
    const frame = xr.getFrame && xr.getFrame(), ref = xr.getReferenceSpace();
    let hot = -1, hit = null, by = null;
    const at = (h) => { if (h && (!hit || h.i >= 0)) { hit = { far: h.far, p: new THREE.Vector3().copy(rayD).multiplyScalar(h.far).add(rayO) }; hot = h.i; } };
    let pointing = false;
    for (const s of session.inputSources) {
      const own = kit.hands.find((h) => h.side === s.handedness);
      if (s.targetRayMode !== "tracked-pointer") continue;
      pointing = true;
      if (!aim(s, frame)) { if (own) own.root.visible = false; continue; }
      const h = onBoard();
      if (h && h.i >= 0) by = s;
      at(h);
      if (!own) continue;
      own.root.position.copy(rayO); own.root.quaternion.copy(rayQ);
      try { const g = s.gripSpace && frame.getPose(s.gripSpace, ref); if (g) { const p = g.transform.position; own.root.position.set(p.x, p.y, p.z); } } catch {}
      // (While the game's own hand reaches out to touch something, one hand is enough.)
      own.root.visible = !(ctx.hands && ctx.hands._reachStrength > 0.05 && s.handedness === "right");
      const g = held.has(s) ? 1 : 0; own.grip += (g - own.grip) * 0.3;
      // Closed round the controller, with the first finger lying along the ray
      // and bending when you pull the trigger.
      const U = own.hand.userData; U.setCurl(0); U.setGrip("bar", { r: 0.019 });
      const F = U.fingers[0].seg, c = own.grip; F[0].rotation.x = 0.10 + 0.32 * c; F[1].rotation.x = 0.12 + 0.62 * c; F[2].rotation.x = 0.08 + 0.34 * c;
      own.ray.visible = own.root.visible; own.ray.scale.z = h ? Math.max(0.05, h.far - 0.06) : 0.7;
    }
    // Nothing in your hands: you point with your eyes.
    if (!pointing) {
      rayO.copy(eye); rayQ.copy(eyeQ); rayD.set(0, 0, -1).applyQuaternion(rayQ);
      const h = onBoard(); at(h);
      if (!hit) hit = { far: 1.4, p: new THREE.Vector3().copy(rayD).multiplyScalar(1.4).add(rayO) };
    }
    if ([...held.values()].every((h) => !h.button) && kit.ui.hover(hot)) buzz(by, 0.15, 12);
    pointed = !!hit && pointing;
    const show = !!hit;
    kit.dot.visible = kit.ring.visible = show;
    if (show) for (const m of [kit.dot, kit.ring]) { m.position.copy(hit.p); m.quaternion.copy(eyeQ); const d = m.position.distanceTo(eye); m.scale.setScalar(Math.max(0.5, d) * (hot >= 0 ? 1.7 : 1)); }
  }

  // ---------------- pressing ----------------
  const send = (el, type) => { try { el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 91, pointerType: "mouse", button: 0 })); } catch {} };
  function onDown(e) {
    if (!kit || paused || frames < 4) return;
    const src = e.inputSource, h = { t0: performance.now(), button: null, stick: stick(src), walking: false };
    aim(src, e.frame);
    h.dir = rayD.clone();
    const b = onBoard();
    held.set(src, h);
    if (b) {
      if (b.i < 0) { h.button = { none: true }; return; }     // between two buttons: not the world behind them
      const btn = kit.ui.buttons[b.i];
      if (!btn || !btn.el || !btn.el.isConnected) { h.button = { none: true }; return; }
      h.button = { el: btn.el, text: btn.text, i: b.i, hold: !!(btn.el.dataset && btn.el.dataset.press) };
      kit.ui.press(b.i); buzz(src, 0.4, 22);
      send(btn.el, "pointerdown");
      return;
    }
    if (h.stick) touch(e.frame, src);        // (without a stick, a short press; see release)
  }
  function onUp(e) { release(e.inputSource, true, e.frame); }
  function release(src, ok, frame) {
    const h = held.get(src);
    if (!h) return;
    held.delete(src);
    if (h.button) {
      if (h.button.none) return;
      if (kit) kit.ui.press(-1);
      const el = h.button.el;
      send(el, "pointerup");
      if (!ok || !el.isConnected) return;
      // Held things follow your hand, not your aim: you hold "look closer"
      // while looking at the spider. A plain button can be let off by aiming
      // well away first; the jolt of the press itself doesn't count.
      if (!h.button.hold) { aim(src, frame); if (rayD.angleTo(h.dir) > 0.16) return; }
      el.click();
      readT = 0;
      return;
    }
    if (ok && !h.stick && !h.walking) { aim(src, frame); touch(); }
  }
  function letGo() { for (const s of [...held.keys()]) release(s, false); }

  // A press on the world. The realms listen for a pointer on the picture and
  // look along the camera through it, so the thing you point at is found
  // first and the picture is pressed exactly where your eyes see it.
  const caster = new THREE.Raycaster();
  function touch() {
    let far = 2.5;
    try {
      caster.set(rayO, rayD); caster.near = 0.05; caster.far = 60; caster.camera = camera;
      const hits = caster.intersectObjects(scene.children, true);
      const hit = hits.find((x) => { for (let o = x.object; o; o = o.parent) if (!o.visible) return false; return !x.object.isSprite && !(x.object.material && x.object.material.transparent && x.object.material.opacity < 0.1 && !x.object.userData.hit); });
      if (hit) far = hit.distance;
    } catch {}
    v.copy(rayD).multiplyScalar(far).add(rayO);
    w.copy(v).applyMatrix4(camera.matrixWorldInverse);
    if (w.z > -0.02) return;                 // behind you
    v.project(camera);
    const el = renderer.domElement, r = el.getBoundingClientRect();
    const at = { bubbles: true, cancelable: true, pointerId: 92, pointerType: "mouse", isPrimary: true, button: 0, clientX: r.left + (v.x + 1) / 2 * r.width, clientY: r.top + (1 - v.y) / 2 * r.height };
    try { el.dispatchEvent(new PointerEvent("pointerdown", { ...at, buttons: 1 })); el.dispatchEvent(new PointerEvent("pointerup", at)); } catch {}
  }
  function buzz(src, k, ms) {
    try { const a = src && src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators[0]; if (a && a.pulse) a.pulse(k, ms); } catch {}
  }

  function dispose() {
    dead = true;
    exit();
    clear();
    controls.vr = null;
  }

  const api = {
    enter, exit, before, look, commit, dispose,
    get on() { return !!session; },
    get paused() { return paused; },
    get sticks() { return hasStick; },
    get kit() { return kit; },
    // What the trial would tap on a phone's motor, both hands feel.
    pulse(pattern) { if (!session) return; const ms = Array.isArray(pattern) ? pattern[0] : pattern; for (const s of session.inputSources) buzz(s, 0.35, Math.min(80, ms || 20)); },
  };
  return api;
}

export { canVR, isViewer, createVR };
