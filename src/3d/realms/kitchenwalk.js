// Leyla's kitchen, twenty-five to four: a spider on the worktop, and Leyla, who
// means to carry it out to the garden herself. What is said, and what the one
// button does, is src/app/walk-leyla.js on the page walk.js; the room is the
// everyday kitchen (kitchen.js) and the spider is the trials' own.
//
// Nothing here jumps. The spider walks twice, slowly, both times in plain
// sight and away from you, and once more in the garden.

import * as THREE from "three";
import { FLOOR, mix, clamp01, isLow, box } from "../room-kit.js";
import { Friend, framer, wrap } from "../companion.js";
import { ROOM, SET, build, moodFor } from "../kitchen.js";
import { Spider } from "./spiders.js";
import { coatFor, SPIDER_COATS } from "../creature-kit.js";
import { warmHead } from "../human-head.js";

const W = () => window.Walk;
const TOP = -0.10, SPAN = 0.072, GH = 0.112, GR = 0.049;      // the worktop; the spider; the glass
const A = [0.10, -3.12], B = [0.33, -3.19], GLASS = [-0.10, -3.12], POT = [1.585, -0.545, -4.27];
const HOME = { x: 0.62, z: 2.65 }, CHAIR = [-1.03, -0.155, 0.93];
const STOPS = [{ x: -0.68, z: 1.18, page: "chair" }, { x: 0.38, z: -1.55, page: "moved" }];
const TO_DOOR = [[0.80, -2.30], [1.22, -2.36]], OUT = [[1.86, -2.75], [2.0, -3.4], [1.93, -3.93]], BACK = [[2.0, -3.35], [1.9, -2.75]];
const smooth = (k) => k * k * (3 - 2 * k);

function makeGlass() {
  const mat = (lo, hi, k) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xcfe0dc, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.08, envMapIntensity: 0.5 });
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `float gE = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), ${k.toFixed(1)}); diffuseColor.a = mix(${lo.toFixed(3)}, ${hi.toFixed(3)}, gE);\n#include <opaque_fragment>`); };
    m.customProgramCacheKey = () => "tumbler" + lo + hi + k; return m;
  };
  // Upside down: the open end is y = 0.
  const P = (a) => a.map(([r, y]) => new THREE.Vector2(r * GR, y * GH)), g = new THREE.Group(), n = isLow() ? 24 : 40;
  g.add(new THREE.Mesh(new THREE.LatheGeometry(P([[0.94, 0.005], [0.97, 0], [1, 0.006], [1, 0.03], [0.90, 0.96], [0.86, 1], [0, 1]]), n), mat(0.05, 0.62, 2.2)));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(P([[0.94, 0.005], [0.85, 0.84], [0.80, 0.89], [0, 0.90]]), n), mat(0.03, 0.36, 2.0)));
  g.traverse((o) => { o.renderOrder = 5; }); return g;
}

function setupKitchenWalk(scene, camera) {
  const api = W(), ease = api.ease(), r = scene.userData && scene.userData.renderer; if (r) r.toneMappingExposure = 0.86;
  const mood = moodFor({ hour: { id: "afternoon" }, weather: { id: "clear" }, rng: () => 0.3 }, 0); scene.background = new THREE.Color(mood.bg); scene.fog = null;
  const room = build({ mood, rung: 0, camera, home: null, stand: { kind: "keg", x: -2.1, z: 4.75 }, cover: null, seed: 5 }), G = room.group, life = room.life; scene.add(G); life.hide = true;
  camera.fov = 55; camera.updateProjectionMatrix();
  // The sun through the side window lies along the worktop.
  { const w = new THREE.Vector3(ROOM.x0, 0.53, 1.2), to = new THREE.Vector3(0.16, TOP, -3.12), dir = to.clone().sub(w).normalize(); room.spot.position.copy(w).addScaledVector(dir, -10); room.spot.target.position.copy(to); }

  const quiet = (o) => o.traverse((m) => { m.userData.noCollide = m.userData.noPick = true; });
  const spider = new Spider("house", SPAN, coatFor("spider", SPIDER_COATS)), sp = spider.group; sp.position.set(A[0], TOP, A[1]); sp.rotation.y = 2.2; quiet(sp); G.add(sp); spider.settle();
  const glass = makeGlass(), card = new THREE.Group(); quiet(glass); G.add(glass, card);
  { // a postcard, picture down
    const c = new THREE.Mesh(box(0.152, 0.0016, 0.108, 0.0006), new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.8, envMapIntensity: 0.4 })), line = (w, x, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.0022), new THREE.MeshStandardMaterial({ color: k, roughness: 0.9 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.0011, z); card.add(m); };
    c.castShadow = c.receiveShadow = true; card.add(c); for (let i = 0; i < 4; i++) line(0.052, 0.038, -0.012 + i * 0.014, 0x8a8578); for (let i = 0; i < 5; i++) line(0.054 - (i === 4 ? 0.02 : 0), -0.038, -0.03 + i * 0.014, 0x5f7f9c); quiet(card);
  }
  card.position.set(GLASS[0], TOP + 0.001, GLASS[1]); card.rotation.y = 0.12;
  // Standing the right way up, on the card, since Tuesday.
  const UP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI), OVER = new THREE.Quaternion();
  glass.quaternion.copy(UP); glass.position.set(GLASS[0], TOP + 0.002 + GH, GLASS[1]);

  const LOOK = { spider: [A[0], TOP, A[1]], garden: [POT[0], POT[1], POT[2]] };
  const her = new Friend(G, api.look(), { home: HOME, LOOK, env: 0.22 });
  const sfx = (n, p, k) => { try { window.PhobiaAudio.object(n, p, k); } catch {} }, put = (v) => ({ x: v.x, y: v.y, z: v.z });

  // mode: "stand", "with" you, "sent" for the glass, "card" (yours to do),
  // "carry" to the door, "door" (yours too), "free" out on the step.
  let seeing = 0, mode = "stand", stop = 0, job = null, ctl = null, side = 1, wait = 0, hush = 0, run = 0, last = null, watch = 0, way = [], T = 0, path = null, cardK = 0, touch = null, fov = 0, zoom = 0, look = null, held = false, down = false, riding = false, after = null, stuck = 0;
  const rel = new THREE.Vector3(), relQ = new THREE.Quaternion(), hand = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), tmp = new THREE.Vector3(), eye = new THREE.Vector3(), leftAt = new THREE.Vector3();
  const L0 = api.text.stay(); const view = framer(her, () => ctl), say = (k, every = 7) => { if (hush > 0) return; hush = every; her.said = 1.4; api.say(api.text[k]()); };
  const walkSpider = (x, z, v = 0.075) => { path = { x, z, v }; };
  // Where she holds things: out in front of her, at her waist.
  const front = (v, d = 0.40, y = 0.97, s = 0) => v.set(her.x + Math.sin(her.yaw) * d + Math.cos(her.yaw) * s, FLOOR + y, her.z + Math.cos(her.yaw) * d - Math.sin(her.yaw) * s);
  const lookAtIt = () => { const p = ctl.position, dx = LOOK.spider[0] - p.x, dz = LOOK.spider[2] - p.z; return { yaw: ctl.yaw + wrap(Math.atan2(-dx, -dz) - ctl.yaw), pitch: Math.atan2(LOOK.spider[1] - p.y, Math.hypot(dx, dz)) }; };

  const scn = {
    go() { mode = "with"; her.look = null; her.grip = {}; her.fearTo = 0.25 * ease; api.goal(api.text.walk()); if (ctl) { const p = ctl.position, S = STOPS[stop]; view.to(ctl.yaw + wrap(Math.atan2(-(mix(S.x, 0.2, 0.6) - p.x), -(S.z - 1.4 - p.z)) - ctl.yaw), -0.14); } },
    fear(k) { her.fearTo = k * ease; }, calm(k) { her.fearTo = mix(her.fearTo, 0.35 * ease, k * 0.05); }, glad(k) { her.glad = k; }, look(n) { her.look = n; view.pull = stop === 1 ? 0.3 : 1; },
    talking(on) { her.talking = on; if (on) { her.said = 2.4; view.at(); } },
    // Your eyes on it, and hers on you; then, half way through, on it as well.
    turnTo() { if (ctl) { const l = lookAtIt(); view.to(l.yaw, l.pitch); } },
    gaze(k, on) { look = { k, on }; if (on) her.fearTo = mix(0.6, 0.28, k) * ease; her.look = k > 0.55 ? "spider" : "you"; api.goal(api.text.gaze()); },
    shuffle() { walkSpider(A[0] - 0.045, A[1] + 0.02, 0.05); her.fearTo = 0.85 * ease; }, wash() { spider.feel(3.2); },
    send(name, page) { mode = "sent"; job = { name, page, t: 0 }; view.free = false; her.look = "spider"; },
    card(page) { mode = "card"; after = page; cardK = 0; api.goal(api.text.come()); if (ctl) { const p = ctl.position; view.to(ctl.yaw + wrap(Math.atan2(-(-0.45 - p.x), -(-3.1 - p.z)) - ctl.yaw), -0.35); } },
    carry() { mode = "carry"; way = TO_DOOR.slice(); T = 0; her.look = null; api.goal(api.text.toDoor()); view.free = false; },
    free() { mode = "free"; way = OUT.slice(); T = 0; stuck = 0; her.look = null; view.free = false; api.goal(api.text.keep()); },
    qa: { ctl: () => ctl, her, spider: sp, room, mode: () => mode, stop: () => stop, stopAt(n) { stop = n; }, held: () => riding, goto(x, z, yaw) { ctl.position.x = x; ctl.position.z = z; if (yaw != null) ctl._lookTo(yaw, 0); } },
  };
  // Along a list of points; true at the end of it.
  const along = (dt, v) => { if (!way.length) return true; if (her.step(dt, way[0][0], way[0][1], v, way.length > 1 ? 0.14 : 0.05)) way.shift(); return !way.length; };
  const still = (dt) => { her.v *= 1 - Math.min(1, dt * 6); };
  api.ready(scn);

  // ---- her jobs at the worktop ----
  function sent(dt) {
    const J = job, first = J.name === "glass", at = first ? [GLASS[0] + 0.03, -2.67] : [B[0] - 0.06, -2.67];
    if (!J.t) { if (her.step(dt, at[0], at[1], 0.55)) J.t = 1e-3; else { if (held) front(hand, 0.36, 1.0, -0.1); return; } }
    J.t += dt; still(dt); her.face(dt, first ? GLASS[0] : B[0], -3.4, 5);
    if (first) {
      her.leanTo = J.t < 1.7 ? 0.24 : 0; her.grip[-1] = hand; if (J.t < 1.2) hand.set(GLASS[0] + 0.02, TOP + GH * 0.62, GLASS[1] + GR + 0.012);
      else { if (!held) { held = true; from.copy(glass.position); sfx("ceramic", put(glass.position), 0.35); } const k = smooth(clamp01((J.t - 1.2) / 1.5)); front(to, 0.36, 1.0, -0.1); hand.lerpVectors(tmp.set(GLASS[0] + 0.02, TOP + GH * 0.62, GLASS[1] + GR + 0.012), to, k); }
      if (J.t > 3) done();
    } else {
      // Over it, then down, no faster than she can bear; her hand isn't steady.
      const k = clamp01((J.t - 0.3) / 1.5), d = smooth(clamp01((J.t - 1.9) / 2.8)), sh = 0.0022 * Math.sin(J.t * 31) * (1 - d) + 0.0014 * Math.sin(J.t * 47); front(from, 0.36, 1.0, -0.1);
      to.set(B[0] + sh, TOP + 0.002 + mix(0.24, 0, d) + GH * 0.8, B[1] + GR * 0.9); hand.lerpVectors(from, to, smooth(k)); her.leanTo = 0.26 * smooth(k);
      if (d >= 1 && !down) { down = true; spider.still = true; glass.position.set(B[0], TOP + 0.002, B[1]); sfx("ceramic", put(glass.position), 0.3); }
      if (J.t > 5.3) done();
    }
    function done() { mode = "stand"; job = null; api.page(J.page); }
  }
  // ---- glass, card and spider, once they are one thing ----
  function lift() { riding = true; spider.ride = true; rel.copy(sp.position).sub(glass.position); relQ.copy(sp.quaternion); from.copy(glass.position); T = 0; sfx("wrapper", put(card.position), 0.3); }
  function kit(p) {
    glass.position.copy(p); glass.quaternion.copy(OVER); card.position.copy(p).y -= 0.001; card.rotation.y = mix(card.rotation.y, 0, 0.05); sp.position.copy(p).add(rel); sp.quaternion.copy(relQ);
    // her right hand round the glass, her left flat under the card
    const c = Math.cos(her.yaw), s = Math.sin(her.yaw); hand.set(p.x - c * (GR + 0.008), p.y + GH * 0.5, p.z + s * (GR + 0.008)); leftAt.set(p.x + c * 0.045, p.y - 0.022, p.z - s * 0.045); her.grip[-1] = hand; her.grip[1] = leftAt;
  }

  return {
    controls: { mode: "walkable", initialPos: [-0.15, FLOOR + 1.62, 4.25], initialYaw: 0, initialPitch: -0.10, bounds: { minX: ROOM.x0 + 0.4, maxX: ROOM.x1 - 0.4, minZ: ROOM.z0 + 0.30, maxZ: ROOM.z1 - 0.4 }, speed: 1.3, runSpeed: 2.6, pointerLock: true, tpDistance: 1.6, tpShoulder: 0.48, tpHeight: 0.1, tpContain: { minX: ROOM.x0 + 0.3, maxX: ROOM.x1 - 0.3, minZ: ROOM.z0 + 0.3, maxZ: ROOM.z1 - 0.3, maxY: SET.maxY, after: 2.5 } },
    groundY: FLOOR, surface: "hard", hands: true, travelerTone: SET.travelerTone, travelerEnv: SET.travelerEnv, cameraFar: 30, bloom: SET.bloom,
    collisionObjects: room.blockers, contactOff: () => true, conditions: { hour: "afternoon", weather: "clear" },
    // Your part of it: a hand on the card, and on the door.
    interact(c, hands) { if (touch) hands.setReachTarget(touch, { grip: "ball", radius: 0.02, maxReach: 1.05 }); else hands.clearReachTarget(); return { gesture: "rest", hint: "" }; },
    onClick() {},
    update(t, controls, dt) {
      if (!controls) return; ctl = controls; const you = controls.position, d = Math.hypot(you.x - her.x, you.z - her.z); hush -= dt; look = null; touch = null;
      if (last) run += (Math.min(6, Math.hypot(you.x - last[0], you.z - last[1]) / Math.max(dt, 1e-3)) - run) * Math.min(1, dt * 4); last = [you.x, you.z];
      room.tick(t, dt, you, false, false);

      // ---- are you looking at it? ----
      const A0 = api.asking; if (A0 && A0.gaze) {
        const l = lookAtIt(), miss = Math.hypot(wrap(l.yaw - controls.yaw) * Math.cos(l.pitch), l.pitch - controls.pitch), on = miss < 0.17;
        api.tick(dt, on);
        // (what you look at steadily comes nearer; and your eyes settle on it)
        if (on && !controls.dragging && !controls.vr && !view.turning && controls._lookTo) { const k = Math.min(1, dt * 1.6); controls._lookTo(controls.yaw + wrap(l.yaw - controls.yaw) * k, controls.pitch + (l.pitch - controls.pitch) * k); }
      } else api.tick(dt);
      const want = look && look.on && !controls.vr && controls.cameraMode !== "tp" ? clamp01(look.k * 2.2) : (seeing -= dt) > 0 && !controls.vr && !controls.dragging && controls.cameraMode !== "tp" ? 0.62 : 0; if (want > 0 && zoom < 0.01) fov = camera.fov;
      if (want > 0 || zoom > 0.002) { zoom += (want - zoom) * Math.min(1, dt * (want ? 1.6 : 3.5)); if (zoom < 0.003 && !want) zoom = 0; camera.fov = mix(fov, Math.min(fov, 9), smooth(clamp01(zoom))); camera.updateProjectionMatrix(); }
      view.tick(dt); if ((mode === "sent" || mode === "carry" || mode === "free") && !view.free && !view.turning && (watch -= dt) < 0) { watch = 0.25; view.at(false); }

      // ---- Leyla ----
      if (mode === "with") {
        const S = STOPS[stop]; if (S.page === "moved") S.x = you.x < 0.3 ? 0.66 : -0.42; const close = clamp01((her.z - S.z) / 0.9); if (you.x > her.x + 0.15) side = -1; else if (you.x < her.x - 0.15) side = 1;
        if (wait > 0) { wait -= dt; still(dt); her.look = "you"; }
        else if (run > 2.2 && d < 3) { wait = 1.6; run = 0; say("slow"); }
        else if (d > 3) { still(dt); her.look = "you"; api.goal(api.text.behind()); say("wait", 9); }
        else {
          her.look = null; api.goal(api.text.walk()); const z = Math.max(S.z, Math.min(HOME.z, you.z - 1.25)), x = mix(S.x, side * 0.42, smooth(close));
          if (Math.abs(z - her.z) > 0.12 || her.v > 0.2 || z <= S.z + 0.01) her.step(dt, x, z, 1.35); else { still(dt); her.face(dt, her.x, her.z - 1); }
          if (Math.hypot(her.x - S.x, her.z - S.z) < 0.14) {
            stop++; mode = "stand"; her.look = "spider"; const p = S.page;
            if (p === "chair") { her.grip[her.near(CHAIR[0], CHAIR[2])] = tmp.set(...CHAIR).clone(); her.fearTo = 0.55 * ease; setTimeout(() => api.scene === scn && api.page(p), 500); }
            // It has been in view all along; it goes now, slowly, the other way.
            else { her.fearTo = 0.8 * ease; walkSpider(B[0], B[1]); scn.turnTo(); seeing = 2.6; setTimeout(() => api.scene === scn && api.page(p), 2700); }
          }
        }
      } else if (mode === "sent") sent(dt);
      else if (mode === "card") {
        still(dt); her.face(dt, B[0], -3.4, 5); const near = Math.hypot(you.x - GLASS[0], you.z - GLASS[1]) < 1.02;
        if (near && !api.asking) { api.goal(api.text.cardBtn()); const l = lookAtIt(); view.to(l.yaw, Math.max(-0.75, l.pitch)); api.ask({ label: api.text.cardBtn(), secs: 3, during: (k) => { cardK = k; }, done: () => { cardK = 1; lift(); mode = "up"; api.goal(L0); } }); }
        else if (!near) { if (api.asking) api.ask(null); api.goal(api.text.come()); }
        if (!(api.asking && cardK > 0 && cardK < 1)) cardK = Math.max(0, cardK - dt * 0.8);
        const k = smooth(cardK); card.position.set(mix(GLASS[0], B[0], k), TOP + 0.001, mix(GLASS[1], B[1], k)); card.rotation.y = 0.12 * (1 - k); if (near) touch = tmp.set(card.position.x - 0.05, TOP + 0.012, card.position.z + 0.045);
        glass.position.y = TOP + 0.002 + 0.0015 * Math.sin(k * Math.PI);
      } else if (mode === "up") {
        T += dt; still(dt); const k = smooth(clamp01(T / 1.6)); front(to, 0.40, 0.95); her.leanTo = 0.2 * (1 - k); kit(tmp.lerpVectors(from, to, k)); if (T > 2.1) { mode = "stand"; api.page(after); }
      } else if (mode === "carry") {
        if (d > 2.3) { still(dt); her.look = "you"; say("wait", 9); } else { her.look = null; if (along(dt, 0.7)) { mode = "door"; api.goal(api.text.door()); view.at(false); } }
        kit(front(tmp, 0.40, 0.95));
      } else if (mode === "door") {
        still(dt); her.look = "you"; her.face(dt, life.atDoor.x, life.atDoor.z, 3); kit(front(tmp, 0.40, 0.95)); const g = Math.hypot(you.x - life.atDoor.x, you.z - life.atDoor.z);
        if (!life.doorWant) { if (g < 1.35 && !api.asking) api.ask({ label: api.text.doorBtn(), done: () => { life.openDoor(); } }); else if (g >= 1.35 && api.asking) api.ask(null); }
        else { if (life.doorK < 0.25) touch = tmp.set(1.75, 0.0, ROOM.z0 - 0.05); if (life.doorK > 0.95) { mode = "stand"; api.page("step"); } }
      } else if (mode === "free") free(dt, you);
      else { still(dt); if (her.talking && her.look === "you") her.face(dt, mix(her.x, you.x, 0.8), you.z, stop === 1 && !riding ? 0.7 : 1.6); if (riding) kit(front(tmp, 0.40, 0.95)); else if (held && !down) { front(hand, 0.36, 1.0, -0.1); hand.x += 0.0035 * Math.sin(t * 37); hand.y += 0.003 * Math.sin(t * 43); } }

      // The glass is in her hand from when she picks it up until it is down over it.
      if (held && !down && !riding) { const up = job && job.name === "glass" ? smooth(clamp01((job.t - 1.6) / 1.1)) : 1; glass.quaternion.slerpQuaternions(UP, OVER, up); const y = job && job.name === "lower" ? GH * 0.8 : GH * 0.5, z = job && job.name === "lower" ? GR * 0.9 : GR + 0.012; glass.position.set(hand.x, hand.y + mix(GH * 0.38, -y, up), hand.z - z); }

      // ---- the spider ----
      if (path && !riding) {
        const dx = path.x - sp.position.x, dz = path.z - sp.position.z, r = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), off = wrap(yaw - sp.rotation.y);
        if (r < 0.004) path = null; else { sp.rotation.y += Math.sign(off) * Math.min(Math.abs(off), dt * 3.5); const s = Math.min(r, path.v * dt) * clamp01(1.2 - Math.abs(off)); sp.position.x += dx / r * s; sp.position.z += dz / r * s; }
      }
      LOOK.spider[0] = sp.position.x; LOOK.spider[1] = sp.position.y + 0.012; LOOK.spider[2] = sp.position.z; spider.update(t, Math.min(dt, 0.05));
      { const px = SPAN / Math.max(0.2, sp.position.distanceTo(eye.set(you.x, you.y, you.z))) * window.innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360)); spider.lod(px); }
      const b = room.blob; b.rotation.x = -Math.PI / 2; b.position.set(sp.position.x, TOP + 0.0012, sp.position.z); b.scale.setScalar(SPAN * 0.8); b.material.opacity = riding || down && sp.position.y < TOP - 0.05 ? 0 : 0.5;
      controls.setObstacles([her]); her.draw(t, dt, [you.x, you.y, you.z]);
    },
    dispose() { api.ready(null); spider.dispose(); glass.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); card.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); room.dispose(); },
  };

  // ---- out on the step: into the flowers with it ----
  function free(dt, you) {
    if (way.length) {
      // (somebody in the doorway: she waits to be let past, but not for ever)
      const n = way[0], inWay = Math.hypot(you.x - n[0], you.z - n[1]) < 0.5 && Math.hypot(you.x - her.x, you.z - her.z) < 1.1; if (inWay && stuck < 4) { stuck += dt; still(dt); her.look = "you"; say("excuse", 6); } else { her.look = null; along(dt, 0.65); }
      if (riding) kit(front(tmp, 0.40, 0.95)); if (!way.length && !riding) { mode = "stand"; api.page("gone"); } return;
    }
    T += dt; still(dt); her.look = "garden"; her.face(dt, POT[0], POT[2], 4); const k = smooth(clamp01((T - 0.4) / 1.8)); her.leanTo = 0.62 * k * (1 - smooth(clamp01((T - 7.2) / 1)));
    if (riding) { front(from, 0.40, 0.95); kit(tmp.lerpVectors(from, to.set(...POT), k)); if (T > 2.6) { riding = false; spider.ride = false; sp.rotation.set(0, Math.PI + 0.4, 0); sp.position.set(POT[0], POT[1] + 0.004, POT[2]); spider.settle(); from.copy(glass.position); } return; }
    // The glass goes up and back; the card stays under it a moment, then it walks off.
    const u = smooth(clamp01((T - 2.9) / 1.3)); front(to, 0.30, 1.0, -0.12); glass.position.lerpVectors(from, to, u); hand.set(glass.position.x, glass.position.y + GH * 0.5, glass.position.z + GR + 0.008);
    const w = T - 4.4; if (w > 0 && sp.visible) { const s = 0.055 * dt; sp.position.x += Math.sin(sp.rotation.y) * s; sp.position.z += Math.cos(sp.rotation.y) * s; if (w > 1.7) sp.position.y -= dt * 0.05; if (w > 3.6) sp.visible = false; }
    if (T > 7.4) { const e = smooth(clamp01((T - 7.4) / 0.9)); front(tmp, 0.30, 0.98, 0.1); card.position.lerp(tmp, e * 0.3); leftAt.copy(card.position).y -= 0.02; }
    if (T > 8.6) { card.visible = glass.visible = false; her.grip = {}; way = BACK.slice(); stuck = 0; down = true; }
  }
}
setupKitchenWalk.warm = () => [() => warmHead(window.Walk.look())];

export { setupKitchenWalk };
