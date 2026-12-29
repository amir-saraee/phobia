// Whoever is walking with you (walk.js): somebody from the valley who stops,
// goes, is afraid, looks at things and reaches for them, a frame at a time.
//
//   Friend    the figure. `LOOK` names what they can look at: { name: [x, y, z] }.
//   framer    turns your view, gently, to them and what they are looking at.

import * as THREE from "three";
import { FLOOR, mix, clamp01 } from "./room-kit.js";
import { bringFigure } from "./avatar.js";
import { walkInPlace } from "./human-rig.js";

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _d = new THREE.Vector3(), _h = new THREE.Vector3(), _q = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0), X = new THREE.Vector3(1, 0, 0);

class Friend {
  // o: { home: {x, z, yaw}, LOOK, env: how much of the room's light is on them }
  constructor(parent, look, { home, LOOK, env = 0.3 }) {
    this.LOOK = LOOK; this.grip = {}; this.gk = { 1: 0, "-1": 0 }; this.lean = 0; this.leanTo = 0;
    Object.assign(this, { x: home.x, z: home.z, yaw: home.yaw ?? Math.PI, v: 0, r: 0.2, w: 0, phase: 0, fear: 0.3, fearTo: 0.3, glad: 0, reach: 0, reachTo: 0, look: null, hx: 0, hy: 0, talking: false, rig: null });
    bringFigure(look, "idle", (fig) => {
      if (!parent.parent) return;
      this.fig = fig; const rig = this.rig = fig.userData.rig;
      fig.traverse((o) => { o.userData.noCollide = o.userData.noPick = true; if (o.isMesh) { o.frustumCulled = false; for (const m of [].concat(o.material)) if (m.envMapIntensity != null) m.envMapIntensity *= env; } });
      this.joints = []; rig.group.traverse((o) => { if (!o.isMesh || o.isBone) this.joints.push({ o, q: new THREE.Quaternion(), p: new THREE.Vector3() }); });
      parent.add(fig);
    });
  }
  // Toward (x, z) at up to `v` m/s. True once he is there.
  step(dt, x, z, v, near = 0.07) {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), go = d > near;
    this.v += ((go ? Math.min(v, 0.12 + d * 1.6) : 0) - this.v) * Math.min(1, dt * 5);
    if (go) { this.yaw += wrap(Math.atan2(dx, dz) - this.yaw) * Math.min(1, dt * 6); const s = Math.min(d, this.v * dt); this.x += dx / d * s; this.z += dz / d * s; }
    return !go;
  }
  face(dt, x, z, k = 3) { this.yaw += wrap(Math.atan2(x - this.x, z - this.z) - this.yaw) * Math.min(1, dt * k); }
  draw(t, dt, eye) {
    if (!this.rig) return; const rig = this.rig, ease = (a, b, k) => a + (b - a) * Math.min(1, dt * k);
    this.fear = ease(this.fear, this.fearTo, 1.4); this.glad = Math.max(0, this.glad - dt * 0.10); this.reach = ease(this.reach, this.reachTo, 4);
    for (const a of rig.arms) if (a.wrist) { a.wrist.rotation.x = 0; a.wrist.rotation.y = 0; }
    this.fig.position.set(this.x, FLOOR, this.z); this.fig.rotation.y = this.yaw; this.fig.userData.animate(t);
    // Standing and walking are two ways of placing the same bones: between
    // them, a bit of each.
    this.w = ease(this.w, this.v > 0.06 ? 1 : 0, 7);
    if (this.w > 0.01) {
      for (const j of this.joints) { j.q.copy(j.o.quaternion); j.p.copy(j.o.position); }
      const per = walkInPlace(rig, this.phase, clamp01(this.v / 1.15)); this.phase += this.v / Math.max(0.05, per) * dt;
      const w = this.w * this.w * (3 - 2 * this.w); if (w < 0.995) for (const j of this.joints) { j.o.quaternion.slerpQuaternions(j.q, j.o.quaternion, w); j.o.position.lerpVectors(j.p, j.o.position, w); }
    }
    // Afraid: shoulders in, both hands up to the chest. Reaching: one arm out.
    const f = this.fear * this.fear * (1 - this.w * 0.6), shiver = Math.sin(t * 23) * 0.006 * Math.max(0, this.fear - 0.6);
    for (const a of rig.arms) {
      const up = a.side > 0 ? this.reach : 0, q = f * (1 - up);
      a.root.rotation.x = mix(mix(a.root.rotation.x, -0.42, q), -1.18, up) + shiver; a.root.rotation.z = mix(a.root.rotation.z, a.side * -0.06, q); a.elbow.rotation.x = mix(mix(a.elbow.rotation.x, -1.75, q), -0.28, up);
    }
    this.lean = ease(this.lean, this.leanTo, 3);
    rig.spine.rotation.x += f * 0.10 + this.lean * 0.5; rig.chest.rotation.x += f * 0.06 + this.lean * 0.5;
    this.hold(dt);
    // His head goes to whatever has his attention.
    const to = this.look === "you" || (!this.look && this.talking) ? eye : this.look ? this.LOOK[this.look] : null; let yaw = 0, pitch = 0;
    if (to) { const dx = to[0] - this.x, dz = to[2] - this.z; yaw = Math.max(-1.15, Math.min(1.15, wrap(Math.atan2(dx, dz) - this.yaw))); pitch = Math.max(-0.45, Math.min(0.4, Math.atan2(FLOOR + rig.dims.H * 0.9 - to[1], Math.hypot(dx, dz)))); }
    this.hx = ease(this.hx, yaw, 4); this.hy = ease(this.hy, pitch, 4); rig.neck.rotation.set(this.hy * 0.45, this.hx * 0.45, 0); rig.head.rotation.set(this.hy * 0.55, this.hx * 0.55, 0);
    const F = rig.face; if (F) { F.setGaze(0, 0); F.setFear(this.fear * 0.8); if (F.setRelief) F.setRelief(clamp01(this.glad)); if (F.setSmile) F.setSmile(clamp01(this.glad * 0.8)); if (F.setTalk) F.setTalk(this.talking && this.said > 0 ? 0.3 + 0.3 * Math.sin(t * 13) * Math.sin(t * 5.1) : 0); }
    this.said = Math.max(0, (this.said || 0) - dt);
  }
  // A hand on something: `grip[1]` (their left) and `grip[-1]` (their right) are
  // points in the world, or nothing. Shoulder and elbow are solved for it.
  hold(dt) {
    const rig = this.rig; let ready = false;
    for (const a of rig.arms) {
      const s = a.side > 0 ? 1 : -1, to = this.grip[s]; this.gk[s] += ((to ? 1 : 0) - this.gk[s]) * Math.min(1, dt * 5);
      if (to) (a.last = a.last || new THREE.Vector3()).copy(to); if (this.gk[s] < 0.01 || !a.last) continue;
      if (!ready) { this.fig.updateMatrixWorld(true); ready = true; }
      const l1 = a.elbow.position.length(), l2 = (a.wrist ? a.wrist.position.length() : 0.24) + 0.075;
      a.root.parent.worldToLocal(_d.copy(a.last)).sub(a.root.position); const c = Math.max(0.12, Math.min(l1 + l2 - 0.004, _d.length()));
      const bend = -(Math.PI - Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - c * c) / (2 * l1 * l2)))));
      _h.copy(DOWN).multiplyScalar(l2).applyAxisAngle(X, bend); _h.y -= l1; _q.setFromUnitVectors(_h.normalize(), _d.normalize());
      const w = this.gk[s] * this.gk[s] * (3 - 2 * this.gk[s]); a.root.quaternion.slerp(_q, w); a.elbow.rotation.x = mix(a.elbow.rotation.x, bend, w); a.elbow.rotation.z *= 1 - w;
    }
  }
  // Which hand is nearer to (x, z): 1 or -1.
  near(x, z) { return Math.cos(this.yaw) * (x - this.x) - Math.sin(this.yaw) * (z - this.z) > 0 ? 1 : -1; }
}

// When they speak you look at them: left of the middle on a wide screen, high up
// on a phone, where the words leave room. Eased, and any hand on the view stops it.
function framer(who, ctl) {
  let turn = null, free = false, focus = false, pull = 1;
  return {
    get turning() { return !!turn; }, get free() { return free; }, set free(v) { free = v; }, set focus(v) { focus = v; }, set pull(v) { pull = v; },   // (pull: how much of the thing they look at to take in)
    to(yaw, pitch) { turn = { yaw, pitch, t: 0 }; free = false; },
    at(talk = true) {
      const c = ctl(); if (!c || !c._lookTo) return; const p = c.position, d = Math.hypot(who.x - p.x, who.z - p.z); if (d < 0.35) return;
      const wide = window.innerWidth > window.innerHeight, bear = (x, z) => Math.atan2(-(x - p.x), -(z - p.z)), it = who.look && who.LOOK[who.look]; let yaw = bear(who.x, who.z);
      // (them, and what they are looking at, if both fit)
      if (it) { const off = wrap(bear(it[0], it[2]) - yaw), most = wide ? 0.5 : focus ? 9 : 0.22, k = off * (focus && !wide ? 0.85 : 0.5); if (Math.abs(off) < 1.6) yaw += Math.max(-most, Math.min(most, k)) * pull; }
      if (wide && talk) yaw -= 0.26; const down = Math.atan2(p.y - (FLOOR + (talk ? 1.12 : 0.95)), Math.max(d, 0.9));
      turn = { yaw: c.yaw + wrap(yaw - c.yaw), pitch: -Math.min(0.75, wide || !talk ? down * 0.75 : it && focus ? 0.24 : down + 0.24), t: 0 };
    },
    tick(dt) {
      const c = ctl(); if (!turn || !c) return;
      turn.t += dt; if (c.dragging) free = true; if (free || turn.t > 1.6 || c.vr) { turn = null; return; }
      const k = Math.min(1, dt * 3.2); c._lookTo(c.yaw + (turn.yaw - c.yaw) * k, c.pitch + (turn.pitch - c.pitch) * k);
    },
  };
}

export { Friend, framer, wrap };
