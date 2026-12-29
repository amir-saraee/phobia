// Player input: the touch joystick and FPControls — first / third-person
// camera, walking, look, pointer lock.

import * as THREE from "three";
import { IS_COARSE_POINTER } from "./renderer.js";
import { _hsat } from "./human-base.js";

// ---------- Touch joystick for mobile movement ----------
// Feeds FPControls an ANALOG move axis (magnitude-scaled), and tracks only its
// own pointer id so a second finger can drag to LOOK at the same time — the
// graded creep-forward the whole approach design depends on, with simultaneous
// steering. (Was binary 8-way via boolean keys, full-speed-or-frozen, and it
// hijacked any finger's move.)
// The stick comes to the thumb: a finger that lands anywhere on the lower left
// of the stage and moves becomes the stick, right where it landed. One that
// only taps there is still a tap on the world — it never walks, and the canvas
// gets its events as before.
const FEET = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.3 3C6.5 3 5.2 4.8 5.2 7.3C5.2 9.3 5.9 10.7 6.1 12.2L10.5 11.7C10.7 10.4 11.2 9.1 11.2 7.4C11.2 4.9 10 3 8.3 3ZM6.2 13.7L10.3 13.3C10.5 15.1 9.8 16.4 8.5 16.5C7.1 16.7 6.2 15.5 6.2 13.7ZM15.7 7.2C14 7.2 12.8 9.1 12.8 11.6C12.8 13.3 13.3 14.6 13.5 15.9L17.9 16.4C18.1 14.9 18.8 13.5 18.8 11.5C18.8 9 17.5 7.2 15.7 7.2ZM13.7 17.5L17.8 17.9C17.8 19.7 16.9 20.9 15.5 20.7C14.2 20.6 13.5 19.3 13.7 17.5Z"/></svg>';
class TouchJoystick {
  constructor(container, controls) {
    this.controls = controls;
    this.container = container;
    this.dom = document.createElement("div");
    this.dom.className = "joystick";
    this.dom.innerHTML = '<svg class="joystick-ways" viewBox="0 0 100 100" aria-hidden="true"><path d="M42 14l8-7 8 7M42 86l8 7 8-7M14 42l-7 8 7 8M86 42l7 8-7 8"/></svg><div class="joystick-thumb">' + FEET + "</div>";
    container.appendChild(this.dom);
    this.thumb = this.dom.querySelector(".joystick-thumb");
    this.active = false;
    this.pid = -1;
    this.center = { x: 0, y: 0 };
    this.off = { x: 0, y: 0 };      // how far the ring has moved from its resting place
    this.wait = null;               // a finger in the walking area that hasn't moved yet
    this.maxRadius = 46;
    this._down = this._down.bind(this);
    this._land = this._land.bind(this);
    this._move = this._move.bind(this);
    this._up = this._up.bind(this);
    this._reset = this._reset.bind(this);
    this.dom.addEventListener("pointerdown", this._down, { passive: false });
    container.addEventListener("pointerdown", this._land, true);   // before the canvas starts a look-drag with it
    window.addEventListener("pointermove", this._move, { passive: false });
    window.addEventListener("pointerup",   this._up);
    window.addEventListener("pointercancel", this._up);
    this.dom.addEventListener("lostpointercapture", this._up);
    window.addEventListener("blur", this._reset);
    document.addEventListener("visibilitychange", this._reset);
  }
  _start(e, x, y) {
    this.active = true;
    this.pid = e.pointerId;
    this.center.x = x; this.center.y = y;
    // Once used, it no longer needs to announce itself (.used / .on, styles.css).
    this.dom.classList.add("used", "on");
    this.dom.classList.remove("teach");
    try { localStorage.setItem("fobia.stickUsed", "1"); } catch {}
  }
  _down(e) {
    e.preventDefault(); e.stopPropagation();
    if (this.active || this.wait || e.button !== 0) return;
    const r = this.dom.getBoundingClientRect();
    this._start(e, r.left + r.width / 2, r.top + r.height / 2);
    try { this.dom.setPointerCapture(e.pointerId); } catch {}
    this._move(e);
  }
  // Where a left thumb rests: the lower left of the stage, wider when the
  // phone is on its side.
  inZone(x, y) {
    const r = this.container.getBoundingClientRect(), wide = r.width > r.height;
    return x - r.left < r.width * (wide ? 0.36 : 0.46) && y - r.top > r.height * (wide ? 0.34 : 0.60);
  }
  _land(e) {
    if (this.active || this.wait || e.button !== 0 || e.pointerType === "mouse" || e.target !== this.controls.dom) return;
    if (!this.controls.enabled || !this.inZone(e.clientX, e.clientY)) return;
    const cs = getComputedStyle(this.dom);
    if (cs.visibility === "hidden" || cs.pointerEvents === "none") return;   // put away (a question, a panel, a rest)
    this.wait = { id: e.pointerId, x: e.clientX, y: e.clientY };
    this.controls._walkPid = e.pointerId;
  }
  // The ring under the thumb, kept whole on the stage.
  _place(x, y) {
    const s = this.container.getBoundingClientRect(), r = this.dom.getBoundingClientRect(), h = r.width / 2 + 4;
    const rx = r.left + r.width / 2 - this.off.x, ry = r.top + r.height / 2 - this.off.y;
    this.off.x = Math.max(s.left + h, Math.min(s.right - h, x)) - rx;
    this.off.y = Math.max(s.top + h, Math.min(s.bottom - h, y)) - ry;
    this.dom.style.transform = `translate(${this.off.x}px, ${this.off.y}px)`;
  }
  _move(e) {
    const w = this.wait;
    if (w && e.pointerId === w.id) {
      if (Math.hypot(e.clientX - w.x, e.clientY - w.y) < 9) return;
      this.wait = null;
      this._start(e, w.x, w.y);
      this._place(w.x, w.y);
    }
    if (!this.active || e.pointerId !== this.pid) return;   // ignore other fingers
    e.stopPropagation();
    const R = this.maxRadius;
    let dx = e.clientX - this.center.x;
    let dy = e.clientY - this.center.y;
    let m = Math.hypot(dx, dy);
    // A thumb that slides well past the rim brings the ring along, so turning
    // back answers at once instead of after the whole way home.
    if (m > R * 1.7) {
      const k = 1 - R * 1.7 / m;
      this.center.x += dx * k; this.center.y += dy * k;
      this._place(this.center.x, this.center.y);
      dx = e.clientX - this.center.x; dy = e.clientY - this.center.y; m = Math.hypot(dx, dy);
    }
    if (m > R) {
      dx = dx / m * R;
      dy = dy / m * R;
    }
    this.thumb.style.transform = `translate(${dx}px, ${dy}px)`;
    // Analog: x = right(+), y = down(+). FPControls applies the dead zone and
    // scales walk speed by magnitude.
    this.controls.setMoveAxis(dx / R, dy / R);
  }
  _up(e) {
    if (this.wait && e.pointerId === this.wait.id) { this.wait = null; if (!this.active) this.controls._walkPid = null; return; }
    if (!this.active || e.pointerId !== this.pid) return;
    this._reset();
  }
  _reset() {
    const pid = this.pid;
    this.active = false;
    this.wait = null;
    this.pid = -1;
    this.controls._walkPid = null;
    this.dom.classList.remove("on");
    if (pid !== -1 && this.dom.hasPointerCapture(pid)) this.dom.releasePointerCapture(pid);
    this.off.x = this.off.y = 0;
    this.dom.style.transform = "";
    this.thumb.style.transform = "";
    this.controls.setMoveAxis(0, 0);
  }
  dispose() {
    this.dom.removeEventListener("pointerdown", this._down);
    this.container.removeEventListener("pointerdown", this._land, true);
    window.removeEventListener("pointermove", this._move);
    window.removeEventListener("pointerup",   this._up);
    window.removeEventListener("pointercancel", this._up);
    this.dom.removeEventListener("lostpointercapture", this._up);
    window.removeEventListener("blur", this._reset);
    document.removeEventListener("visibilitychange", this._reset);
    this._reset();
    if (this.dom.parentNode) this.dom.parentNode.removeChild(this.dom);
  }
}

// ---------- First-person controls ----------
// Drag/touch to look. WASD or arrow keys to move (when mode === "walkable").
// Each scene supplies an initial camera position, look direction, and movement
// bounds — controls own the camera position and rotation thereafter.
class FPControls {
  constructor(camera, dom, opts = {}) {
    this.camera = camera;
    this.dom = dom;
    this.opts = Object.assign({
      mode: "lookOnly",     // "lookOnly" | "walkable"
      initialPos: [0, 0, 0],
      initialYaw: 0,
      initialPitch: 0,
      bounds: null,         // { minX, maxX, minZ, maxZ } in walkable mode
      speed: 2.5,           // units per second
      lookSpeed: 0.0045,    // radians per pixel
      // Smoothed look ON by default (10 Hz cutoff ≈ 1.5 frames of lag —
      // imperceptible latency that kills raw-delta stair-stepping). Scenes
      // may still pass their own value, or 0 to opt out.
      lookSmoothing: 10,
      pitchMin: -Math.PI / 2 + 0.15,
      pitchMax:  Math.PI / 2 - 0.15,
      yawMin: -Infinity,
      yawMax:  Infinity,
    }, opts);

    this.position = new THREE.Vector3().fromArray(this.opts.initialPos);
    this.yaw = this.opts.initialYaw;
    this.pitch = this.opts.initialPitch;
    this.keys = Object.create(null);
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.enabled = true;

    // Camera mode — "fp" (first-person, default) puts the camera at the
    // player's eye level. "tp" (third-person) pulls it back so the user can
    // see their own character. The body follows controls.position regardless.
    // Persisted in localStorage so the user keeps their preference.
    let savedMode = "fp";
    try { savedMode = localStorage.getItem("fobia.cameraMode") || "fp"; } catch {}
    this.cameraMode = savedMode === "tp" ? "tp" : "fp";
    this.tpDistance = 2.5;     // length of the camera's arm behind the shoulder, m
    this.tpHeight = 0.10;      // pivot above the eye line, m
    this.tpShoulder = 0.48;    // sideways to the shoulder, m (right is +)
    this.eyesOn = null;        // {x, y, z} a scene wants kept in the picture while you walk up to it
    this.tpSubject = null;     // {x, z[, y]} a scene wants kept in the TP shot (two-shot framing)
    // Solid obstacles the player can't walk through (props, the dog). Each is
    // {x, z, r}; scenes set them via setObstacles(). The player has its own
    // body radius so it stops a little short rather than overlapping.
    this.obstacles = null;
    this.bodyRadius = 0.30;
    this.tpBlend = this.cameraMode === "tp" ? 1 : 0;
    // Smoothed camera position for damped follow — populated lazily on the
    // first TP-mode update so the initial position snaps without lag.
    this._tpPivot = null;

    // ---- Pointer Lock (opt-in, desktop only; see enablePointerLock) ----
    // _plArmed gates the actual capture: enablePointerLock() only wires the
    // listeners, but a plain canvas click NEVER grabs the cursor unless the
    // user explicitly opted in (the "Mouse look" button → requestLockNow()).
    // This is what fixes the "I moved the mouse and got trapped in the game"
    // complaint — look works via drag by default, capture is a deliberate act.
    this._plOn = false;
    this._plArmed = false;
    this._plLocked = false;
    this._lockChangeAt = 0;
    // ---- Smoothed look (opt-in via opts.lookSmoothing = Hz cutoff) ----
    this._yawT = null;
    this._pitchT = null;
    // ---- Fear-modulated gait (opt-in via opts.fearGait) ----
    this._fearGaitOn = !!this.opts.fearGait;
    this._getFear = typeof this.opts.fearGait === "function"
      ? this.opts.fearGait
      : () => (window.PhobiaFear ? window.PhobiaFear.get() : 0);
    this._fearRampSm = 0;
    this._hesT = null;        // countdown to the next hesitation catch
    this._hesHold = 0;        // active catch remaining
    this._trmT = 0;           // tremble phase
    this._speedNorm = 0;      // normalized velocity, smoothed (bob/step gain)

    this._onDown = this._onDown.bind(this);
    this._onMove = this._onMove.bind(this);
    this._onUp   = this._onUp.bind(this);
    this._onKey  = this._onKey.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onPlChange = this._onPlChange.bind(this);
    this._onPlError = this._onPlError.bind(this);
    // Clear all held keys when the window loses focus / is hidden — otherwise a
    // keyup lands on another window while W is down and the avatar keeps walking
    // forward (into the phobia trigger) on its own until you tap the key again.
    this._onBlur = () => { this.keys = Object.create(null); this._moveAxis = null; this._onUp(); };

    dom.style.touchAction = "none";
    dom.style.cursor = "grab";
    dom.addEventListener("pointerdown", this._onDown);
    window.addEventListener("pointermove", this._onMove);
    window.addEventListener("pointerup", this._onUp);
    window.addEventListener("pointercancel", this._onUp);
    dom.addEventListener("lostpointercapture", this._onUp);
    window.addEventListener("keydown", this._onKey);
    window.addEventListener("keyup",   this._onKeyUp);
    window.addEventListener("blur", this._onBlur);
    document.addEventListener("visibilitychange", this._onBlur);
  }

  // Opt into Pointer Lock: click the canvas to capture the mouse (true FPS
  // look), Esc releases it (browser-level; the page never sees that Esc —
  // grounding stays on the SECOND Esc). Denied/cooldown requests silently
  // fall back to drag-look.
  enablePointerLock() {
    if (this._plOn || IS_COARSE_POINTER || !this.dom.requestPointerLock) return;
    this._plOn = true;
    document.addEventListener("pointerlockchange", this._onPlChange);
    document.addEventListener("pointerlockerror", this._onPlError);
  }
  // Is pointer lock even usable in this scene/device? Drives the opt-in button.
  canLock() { return this._plOn && !IS_COARSE_POINTER; }
  // Explicit user opt-in: arm capture AND request the lock right now. Called by
  // the "Mouse look" button, never by a bare canvas click.
  requestLockNow() {
    if (!this._plOn || this._plLocked || IS_COARSE_POINTER) return;
    this._plArmed = true;
    // If the request is REJECTED (e.g. Chrome's ~1.25 s post-Esc cooldown),
    // disarm — otherwise _plArmed stays true and the next plain canvas click
    // silently captures the cursor, reviving the "a click trapped my mouse" bug.
    try {
      const p = this.dom.requestPointerLock();
      if (p && p.catch) p.catch(() => { this._plArmed = false; });
    } catch { this._plArmed = false; }
  }
  _onPlChange() {
    const locked = document.pointerLockElement === this.dom;
    this._plLocked = locked;
    this._lockChangeAt = performance.now();
    if (locked) {
      this.dragging = false;
      this.dom.style.cursor = "none";
    } else {
      // Disarm on release (browser Esc, or programmatic) so the next canvas
      // click resumes plain drag-look instead of silently re-capturing the
      // cursor — the user re-enters mouse-look only via the explicit button.
      this._plArmed = false;
      this.dom.style.cursor = "grab";
    }
    try { this.dom.dispatchEvent(new CustomEvent("fp-pointerlock", { detail: { locked } })); } catch {}
  }
  _onPlError() { this._plLocked = false; this._plArmed = false; }
  isPointerLocked() { return !!this._plLocked; }
  // True briefly after a lock/unlock transition — click handlers use this to
  // swallow the click that acquired the lock.
  wasJustLocked() { return this._plLocked && (performance.now() - this._lockChangeAt) < 450; }
  // Route a look target through the clamps. With lookSmoothing the update
  // loop eases toward the target; without it, write yaw/pitch directly —
  // otherwise a scene enabling pointerLock alone would capture the cursor
  // and then never consume the targets (frozen camera).
  _lookTo(y, p) {
    if (p < this.opts.pitchMin) p = this.opts.pitchMin;
    if (p > this.opts.pitchMax) p = this.opts.pitchMax;
    if (y < this.opts.yawMin) y = this.opts.yawMin;
    if (y > this.opts.yawMax) y = this.opts.yawMax;
    this._yawT = y;
    this._pitchT = p;
    if (!(this.opts.lookSmoothing > 0)) {
      this.yaw = y;
      this.pitch = p;
    }
  }
  // ---- Eyes on it ----
  // Something small on the floor leaves the bottom of the picture as you walk
  // up to it, and someone who only walks (one thumb on the stick, one finger on
  // W) was left facing a wall over the thing they came for. A scene that sets
  // `eyesOn` = {x, y, z} has the gaze go with it: only as far as keeps it in the
  // picture, only on the way, never standing still (to look away is the player's
  // choice), and any hand on the view wins.
  _keepInView(dt) {
    const it = this.eyesOn, y0 = this._yawT ?? this.yaw, p0 = this._pitchT ?? this.pitch;
    const own = this.dragging || Math.abs(y0 - (this._eyY ?? y0)) > 1e-4 || Math.abs(p0 - (this._eyP ?? p0)) > 1e-4;
    this._eyRest = own ? 1.2 : Math.max(0, (this._eyRest || 0) - dt);
    this._eyWalk = (this._walkAmt || 0) > 0.3 ? 0.7 : Math.max(0, (this._eyWalk || 0) - dt);
    if (it && !this._eyRest && this._eyWalk > 0 && !this.vr && (this.tpBlend || 0) < 0.3) {
      const P = this.position, ex = it.x - P.x, ez = it.z - P.z, flat = Math.hypot(ex, ez);
      const w = Math.atan2(-ex, -ez) - y0, dy = Math.atan2(Math.sin(w), Math.cos(w));
      if (Math.abs(dy) < 0.9 && flat < 9) {
        const dp = Math.atan2(it.y - P.y, Math.max(0.3, flat)) - p0;
        const hv = this.camera.fov * Math.PI / 360, hh = Math.atan(Math.tan(hv) * (this.camera.aspect || 1));
        // (The bottom third of the picture is words and buttons.)
        const up = Math.max(0, dp - hv * 0.5) + Math.min(0, dp + hv * 0.22);
        const across = Math.sign(dy) * Math.max(0, Math.abs(dy) - hh * 0.42);
        const k = 1 - Math.exp(-dt * 2.4);
        if (up || across) this._lookTo(y0 + across * k, p0 + up * k);
      }
    }
    this._eyY = this._yawT ?? this.yaw; this._eyP = this._pitchT ?? this.pitch;
  }
  // Gyroscope look — relative orientation deltas, routed through the same
  // clamps and smoothing as drag so both inputs compose instead of fighting.
  gyroLook(dYaw, dPitch) {
    if (!this.enabled) return;
    this._lookTo(
      (this._yawT ?? this.yaw) + dYaw,
      (this._pitchT ?? this.pitch) + dPitch
    );
  }

  _onDown(e) {
    if (!this.enabled || this.dragging || e.button !== 0 || e.pointerId === this._walkPid) return;
    // Pointer-lock opt-in: a mouse click captures the pointer. A denied or
    // cooldown-blocked request rejects — swallow it and fall through to the
    // regular drag setup so look never dies.
    if (this._plOn && this._plArmed && !this._plLocked && e.pointerType === "mouse") {
      try {
        const p = this.dom.requestPointerLock();
        if (p && p.catch) p.catch(() => {});
      } catch {}
    }
    this.dragging = true;
    this._lookPid = e.pointerId;          // isolate look to this finger
    this.lastX = e.clientX; this.lastY = e.clientY;
    if (!this._plLocked) this.dom.style.cursor = "grabbing";
    try { this.dom.setPointerCapture(e.pointerId); } catch {}
  }
  _onMove(e) {
    // Pointer-locked look: relative movement deltas, clamped to swallow the
    // browser's lock-entry spikes, always routed through the smoothed path.
    if (this._plLocked) {
      if (!this.enabled) return;
      const mx = Math.max(-60, Math.min(60, e.movementX || 0));
      const my = Math.max(-60, Math.min(60, e.movementY || 0));
      this._lookTo(
        (this._yawT ?? this.yaw) - mx * this.opts.lookSpeed,
        (this._pitchT ?? this.pitch) - my * this.opts.lookSpeed
      );
      return;
    }
    // Ignore other pointers (e.g. the joystick finger) so look + move don't
    // fight on touch.
    if (!this.dragging || (this._lookPid != null && e.pointerId !== this._lookPid)) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX; this.lastY = e.clientY;
    // A thumb has a short way to travel: at the mouse's rate, turning round
    // took more than two full swipes across a phone. Zoomed in, the same
    // swipe crosses the same share of the picture.
    const touch = e.pointerType === "touch";
    const zoom = Math.min(1, Math.tan(this.camera.fov * Math.PI / 360) / 0.52);
    const kx = this.opts.lookSpeed * zoom * (touch ? 1.6 : 1), ky = this.opts.lookSpeed * zoom * (touch ? 1.25 : 1);
    if (this.opts.lookSmoothing > 0) {
      // Smoothed drag-look: write targets; update() filters toward them.
      this._lookTo((this._yawT ?? this.yaw) - dx * kx, (this._pitchT ?? this.pitch) - dy * ky);
      return;
    }
    this.yaw -= dx * kx;
    this.pitch -= dy * ky;
    if (this.pitch < this.opts.pitchMin) this.pitch = this.opts.pitchMin;
    if (this.pitch > this.opts.pitchMax) this.pitch = this.opts.pitchMax;
    if (this.yaw   < this.opts.yawMin) this.yaw = this.opts.yawMin;
    if (this.yaw   > this.opts.yawMax) this.yaw = this.opts.yawMax;
  }
  _onUp(e) {
    if (e && this._lookPid != null && e.pointerId !== this._lookPid) return;
    const pid = this._lookPid;
    this.dragging = false; this._lookPid = null;
    if (pid != null && this.dom.hasPointerCapture(pid)) this.dom.releasePointerCapture(pid);
    if (!this._plLocked) this.dom.style.cursor = "grab";
  }
  _onKey(e) {
    // Only capture our movement keys so we don't break form input elsewhere.
    // Shift is tracked (creep modifier) but never preventDefault-ed.
    // Cmd+R, Ctrl+W, Alt+← are the browser's: R used to turn the view and
    // stop the reload. While Cmd is down a Mac never says the other key came
    // up again, so whatever was held is let go.
    if (e.metaKey) this.keys = Object.create(null);
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","ShiftLeft","ShiftRight"].includes(e.code)) {
      this.keys[e.code] = true;
      // Don't scroll the page when arrow keys are used in the stage
      if (e.code.startsWith("Arrow")) e.preventDefault();
    }
    if (e.code === "KeyX" && this.opts.runSpeed) {
      this.keys.KeyX = true;
    }
    // Looking without a mouse: Q / R turn, Page Up / Page Down tilt. Turning
    // and looking down used to need a mouse or a finger, which put the
    // heights "look straight down" star out of reach from a keyboard.
    if (["KeyQ", "KeyR", "PageUp", "PageDown"].includes(e.code)) {
      const tag = e.target && e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      this.keys[e.code] = true;
      e.preventDefault();
    }
  }
  _onKeyUp(e) { this.keys[e.code] = false; }

  // Analog movement axis from a virtual joystick (or gamepad). x = right(+),
  // y = down(+) in screen space; magnitude 0..1 scales the walk speed so a slow
  // creep is possible. Pass (0,0) or null to release.
  setMoveAxis(x, y) {
    if (x == null || (x === 0 && y === 0)) { this._moveAxis = null; return; }
    this._moveAxis = { x, y };
  }

  // True when the user is pushing forward — via W/↑ OR the analog joystick.
  // Scenes (e.g. heights' lean-over-the-rail cue) must use this rather than
  // reading this.keys directly, since the joystick now feeds an analog axis,
  // not the key flags.
  isMovingForward() {
    if (this.keys && (this.keys.KeyW || this.keys.ArrowUp)) return true;
    // Same 0.08 dead zone as actual movement: an analog creep forward IS
    // moving forward — a frightened user inching toward the rail must still
    // trigger the scenes' approach cues.
    return !!(this._moveAxis && this._moveAxis.y < -0.08);
  }

  // True when the user is pushing in ANY direction (keys or joystick past the
  // dead zone). Scenes use this to yield scripted auto-walks to manual input —
  // the player's own hands always outrank an animation.
  hasMoveInput() {
    if (this.keys && (this.keys.KeyW || this.keys.ArrowUp ||
                      this.keys.KeyS || this.keys.ArrowDown ||
                      this.keys.KeyA || this.keys.ArrowLeft ||
                      this.keys.KeyD || this.keys.ArrowRight)) return true;
    return !!(this._moveAxis && Math.hypot(this._moveAxis.x, this._moveAxis.y) > 0.08);
  }

  isMovingBackward() {
    if (this.keys && (this.keys.KeyS || this.keys.ArrowDown)) return true;
    return !!(this._moveAxis && this._moveAxis.y > 0.25);
  }

  update(dt) {
    if (!this.enabled) return;
    if (this.keys && (this.keys.KeyQ || this.keys.KeyR || this.keys.PageUp || this.keys.PageDown)) {
      const turn = (this.keys.KeyQ ? 1 : 0) - (this.keys.KeyR ? 1 : 0);
      const tilt = (this.keys.PageUp ? 1 : 0) - (this.keys.PageDown ? 1 : 0);
      this._lookTo((this._yawT ?? this.yaw) + turn * 1.8 * dt, (this._pitchT ?? this.pitch) + tilt * 1.2 * dt);
    }
    this._keepInView(dt);
    // Smoothed look: filter yaw/pitch toward the input targets. At the
    // 10 Hz cutoff the lag is ~1.5 frames — imperceptible latency that kills
    // the per-pixel stair-stepping of raw mouse deltas.
    // (In a headset the head looks where it looks: vr.js sets yaw and pitch.)
    if (this.opts.lookSmoothing > 0 && this._yawT != null && !this.vr) {
      const a = 1 - Math.exp(-2 * Math.PI * this.opts.lookSmoothing * dt);
      this.yaw += (this._yawT - this.yaw) * a;
      this.pitch += (this._pitchT - this.pitch) * a;
    }
    // Apply rotation
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    // Roll: lean into turns + a faint footfall sway, computed at the end of
    // the previous frame's update (one frame of latency is invisible at 60 Hz;
    // the TP branch overwrites rotation entirely via lookAt, so this only
    // ever shows in first person).
    this.camera.rotation.z = this._camRoll || 0;

    // Remember where we were so we can advance the walk cycle by actual
    // distance travelled (grounded stride, no foot-skating) and detect motion
    // even when collision blocks a key press.
    const _prevX = this.position.x, _prevZ = this.position.z;

    // Walking. In "walkable" mode the user moves freely within `bounds`. In
    // "lookOnly" mode WASD/arrows still allow a small lean (±0.6 m around
    // the starting position) so users on a keyboard can shift weight without
    // the scene allowing full traversal.
    // Input direction in world space (unit length) — assembled from key flags.
    let ix = 0, iz = 0;
    let moveMag = 1;     // analog push magnitude (1 for keyboard / full stick)
    const movable = this.opts.mode === "walkable" || this.opts.mode === "lookOnly";
    const wantsKey = this.keys.KeyW || this.keys.ArrowUp ||
                     this.keys.KeyS || this.keys.ArrowDown ||
                     this.keys.KeyA || this.keys.ArrowLeft ||
                     this.keys.KeyD || this.keys.ArrowRight;
    if (wantsKey && movable) {
      const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
      if (this.keys.KeyW || this.keys.ArrowUp)    { ix += -sinY; iz += -cosY; }
      if (this.keys.KeyS || this.keys.ArrowDown)  { ix +=  sinY; iz +=  cosY; }
      if (this.keys.KeyD || this.keys.ArrowRight) { ix +=  cosY; iz += -sinY; }
      if (this.keys.KeyA || this.keys.ArrowLeft)  { ix += -cosY; iz +=  sinY; }
      const len = Math.hypot(ix, iz);
      if (len > 0) { ix /= len; iz /= len; }
      // Keyboard creep — the desktop twin of the analog joystick's
      // magnitude-scaled inch-forward (graded self-dosed approach).
      moveMag = (this.keys.ShiftLeft || this.keys.ShiftRight) ? 0.45 : 1;
    }
    // Analog joystick axis (mobile). Takes precedence when pushed past the dead
    // zone and scales speed by how FAR the stick is pushed — so a frightened
    // user can creep forward a few centimetres instead of only full-speed-or-
    // frozen. _moveAxis is {x: right+, y: down+} in screen space.
    const ma = this._moveAxis;
    if (ma && movable) {
      const mag = Math.min(1, Math.hypot(ma.x, ma.y));
      if (mag > 0.08) {
        const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
        const fwd = -ma.y / mag, side = ma.x / mag;   // unit local (fwd+, right+)
        ix = -fwd * sinY + side * cosY;
        iz = -fwd * cosY - side * sinY;
        moveMag = mag;
      }
    }
    // ---- Acceleration: a body with mass, not a hovering camera ----
    // Real walking: ~0.35 s to reach pace, ~0.22 s to stop, and a REVERSE
    // takes longer still (you plant and push the other way). Instant
    // start/stop and instant 180s were the biggest "video-game glide" tells.
    // Strafe is also a touch slower than forward — humans don't side-step
    // at full walk speed.
    const isLean = this.opts.mode === "lookOnly";
    const runSpeed = this.opts.mode === "walkable" && this.opts.speed > 0 ? (this.opts.runSpeed || 0) : 0;
    const walkSpeed = isLean ? 0.85 : Math.min(this.opts.speed, this._walkCap ?? Infinity);
    const forwardInput = -(ix * Math.sin(this.yaw) + iz * Math.cos(this.yaw));
    const runRequested = runSpeed > walkSpeed && this.keys.KeyX
      && moveMag === 1 && forwardInput > 0.65;
    let maxSpeed = (runRequested ? runSpeed : walkSpeed) * moveMag;
    // ---- Fear-modulated gait (opt-in) ----
    // Fear slows the APPROACH, never the retreat: walking toward the fear at
    // fear ≥ 80 runs at 0.55×; backing away or strafing is always full speed
    // (flight must always be available). At high fear, brief hesitation
    // catches interrupt the forward walk — the legs are the most honest
    // fear channel the body has.
    if (this._fearGaitOn && movable) {
      const fwdInput = forwardInput;
      const fear = this._getFear();
      const fearRamp = Math.max(0, Math.min(1, (fear - 30) / 50));
      this._fearRampSm += (fearRamp - this._fearRampSm) * Math.min(1, dt * 3);
      const fwdShare = Math.max(0, Math.min(1, (fwdInput - 0.15) / 0.5));
      let fearMul = 1 - 0.45 * fearRamp * fwdShare;
      if (fear > 70 && fwdInput > 0.25) {
        if (this._hesT == null) this._hesT = 1.2 + Math.random() * 1.6;
        this._hesT -= dt;
        if (this._hesT <= 0) {
          this._hesHold = 0.28 + Math.random() * 0.12;
          this._hesT = 1.8 + Math.random() * 1.4;
        }
      } else {
        this._hesT = null;
      }
      if (this._hesHold > 0) {
        this._hesHold -= dt;
        // The catch only ever grips the APPROACH. If the user reverses into
        // a retreat mid-hold (the classic panic move during a lunge), speed
        // must return instantly — flight is always available, full stop.
        if (fwdInput > 0.1) fearMul *= 0.15;
      }
      maxSpeed *= fearMul;
    }
    if (!this._vel) this._vel = { x: 0, z: 0 };
    const hasInput = ix !== 0 || iz !== 0;
    // Strafe penalty: committed sideways travel is ~72% of forward pace.
    if (hasInput) {
      const sY = Math.sin(this.yaw), cY = Math.cos(this.yaw);
      const fwdShare = Math.abs(-(ix * sY + iz * cY));
      const sideShare = Math.abs(ix * cY - iz * sY);
      const total = fwdShare + sideShare || 1;
      maxSpeed *= 0.72 + 0.28 * (fwdShare / total);
      // Turning while moving: a hard mouse-look mid-stride costs a little
      // pace — you don't hold full walk speed through a 90° spin.
      const yawRate = dt > 0 ? Math.abs(this.yaw - (this._prevYawMove ?? this.yaw)) / dt : 0;
      this._prevYawMove = this.yaw;
      if (yawRate > 1.2) maxSpeed *= Math.max(0.72, 1 - (yawRate - 1.2) * 0.08);
    }
    // Direction agreement + first-step impulse.
    // From standstill, a brief "push into the step" spikes accel so the first
    // stride commits; reversing brakes hard first; continuing is smoother.
    let velRate;
    const vLen0 = Math.hypot(this._vel.x, this._vel.z);
    if (!hasInput) {
      // Two-phase stop: hard initial brake, then soft settle (no ice-slide).
      velRate = vLen0 > 0.55 ? 18 : 12;
    } else {
      let dot = 1;
      if (vLen0 > 0.08) {
        dot = (this._vel.x * ix + this._vel.z * iz) / vLen0;
      }
      if (dot < -0.1) velRate = 3.6;                  // reverse: plant & push
      else if (dot < 0.4) velRate = 5.5;              // sharp cut
      else if (vLen0 < 0.12) velRate = 11.0;          // first-step impulse
      else velRate = 7.2;                             // cruise
    }
    // Exponential response is frame-rate independent.
    const velAlpha = 1 - Math.exp(-velRate * dt);
    this._vel.x += (ix * maxSpeed - this._vel.x) * velAlpha;
    this._vel.z += (iz * maxSpeed - this._vel.z) * velAlpha;
    if (!hasInput && Math.hypot(this._vel.x, this._vel.z) < 0.012) {
      this._vel.x = 0; this._vel.z = 0;
    }
    if (this._vel.x !== 0 || this._vel.z !== 0) {
      this.position.x += this._vel.x * dt;
      this.position.z += this._vel.z * dt;
      if (isLean) {
        // Keep within ±0.6 m of the original spawn so the user doesn't
        // wander out of the scripted scene's intended viewpoint.
        if (this._origin == null) this._origin = new THREE.Vector3().fromArray(this.opts.initialPos);
        const dx = this.position.x - this._origin.x;
        const dz = this.position.z - this._origin.z;
        const r = Math.hypot(dx, dz);
        const RMAX = 0.6;
        if (r > RMAX) {
          this.position.x = this._origin.x + dx / r * RMAX;
          this.position.z = this._origin.z + dz / r * RMAX;
        }
      } else {
        const b = this.opts.bounds;
        if (b) {
          this.position.x = Math.max(b.minX, Math.min(b.maxX, this.position.x));
          this.position.z = Math.max(b.minZ, Math.min(b.maxZ, this.position.z));
        }
      }
    }

    // ---- Collision vs static scene solids (auto-collected at mount) ----
    // Every piece of furniture / prop becomes an XZ box; resolution pushes
    // the player capsule out along the SHALLOWEST axis, which makes walls
    // and furniture naturally slide you along their faces instead of
    // stopping you dead or letting you wade through the geometry.
    if (this._staticColliders && this._staticColliders.length) {
      const r = this.bodyRadius;
      for (const c of this._staticColliders) {
        const nx = Math.max(c.minX, Math.min(c.maxX, this.position.x));
        const nz = Math.max(c.minZ, Math.min(c.maxZ, this.position.z));
        const dx = this.position.x - nx, dz = this.position.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          // Outside the box face: push out along the contact normal.
          const d = Math.sqrt(d2);
          this.position.x = nx + (dx / d) * r;
          this.position.z = nz + (dz / d) * r;
        } else {
          // Centre is inside the box: exit through the nearest face.
          const exL = this.position.x - (c.minX - r);
          const exR = (c.maxX + r) - this.position.x;
          const ezB = this.position.z - (c.minZ - r);
          const ezF = (c.maxZ + r) - this.position.z;
          const m = Math.min(exL, exR, ezB, ezF);
          if (m === exL) this.position.x = c.minX - r;
          else if (m === exR) this.position.x = c.maxX + r;
          else if (m === ezB) this.position.z = c.minZ - r;
          else this.position.z = c.maxZ + r;
        }
      }
    }
    // ---- Collision: push the player out of solid obstacles (props, the dog)
    // so you can't walk through them. Resolved every frame (also handles a
    // moving obstacle bumping a stationary player). Then re-clamp to bounds.
    if (this.obstacles && this.obstacles.length) {
      for (const o of this.obstacles) {
        const dx = this.position.x - o.x, dz = this.position.z - o.z;
        const d = Math.hypot(dx, dz);
        const min = o.r + this.bodyRadius;
        if (d < min && d > 1e-4) {
          this.position.x = o.x + (dx / d) * min;
          this.position.z = o.z + (dz / d) * min;
        } else if (d <= 1e-4) {
          // Exact overlap has no contact normal. Dynamic actors can provide
          // their facing as an escape direction; other obstacles fall back to
          // the player's facing, so neither body remains clipped in the other.
          const fx = Number.isFinite(o.pushX) ? o.pushX : -Math.sin(this.yaw);
          const fz = Number.isFinite(o.pushZ) ? o.pushZ : -Math.cos(this.yaw);
          const fl = Math.hypot(fx, fz) || 1;
          this.position.x = o.x + (fx / fl) * min;
          this.position.z = o.z + (fz / fl) * min;
        }
      }
    }
    if (this._staticColliders || this.obstacles) {
      const b = this.opts.bounds;
      if (b && !isLean) {
        this.position.x = Math.max(b.minX, Math.min(b.maxX, this.position.x));
        // _leanBypass lets a scripted "lean over the edge" slide the body past
        // bounds.minZ (heights). Without it the bounds re-clamp cancelled the
        // forward motion every frame, so the peer-over never happened.
        if (!this._leanBypass) this.position.z = Math.max(b.minZ, Math.min(b.maxZ, this.position.z));
      }
    }

    // Walk cycle advances by DISTANCE moved (not time), so the legs swing in
    // lockstep with the ground and the feet don't slide. ~0.62 m per half-step.
    const _mdx = this.position.x - _prevX, _mdz = this.position.z - _prevZ;
    const _movedDist = Math.hypot(_mdx, _mdz);
    const intendedSpeed = Math.hypot(this._vel.x, this._vel.z);
    const travel = intendedSpeed > 0
      ? Math.max(0, (_mdx * this._vel.x + _mdz * this._vel.z) / intendedSpeed)
      : 0;
    // Keep the tangential speed when sliding along a wall. Ignore a
    // displacement mostly caused by a moving obstacle pushing the player.
    const actualSpeed = dt > 0 && travel > _movedDist * 0.1
      ? Math.min(_movedDist / dt, intendedSpeed)
      : 0;
    if (intendedSpeed > 0.08 && actualSpeed < 0.025) {
      // A blocked step has no momentum to carry into the next direction.
      this._vel.x = 0;
      this._vel.z = 0;
    }
    const movingNow = actualSpeed > 0.025;
    const speedNorm = Math.min(1, actualSpeed / (walkSpeed || 1));
    this._speedNorm += (speedNorm - this._speedNorm) * (1 - Math.exp(-dt * 9));
    const run = runSpeed > walkSpeed && forwardInput > 0.4
      ? _hsat((actualSpeed - walkSpeed) / (runSpeed - walkSpeed))
      : 0;
    this._runBlend = (this._runBlend || 0) + (run - (this._runBlend || 0)) * (1 - Math.exp(-dt * 9));
    this._walkAmt ??= 0;
    this._walkPhase ??= 0;
    const amount = _hsat(actualSpeed / 0.32);
    this._walkAmt += (amount - this._walkAmt) * (1 - Math.exp(-dt * (movingNow ? 8 : 6)));
    // Travel direction in BODY-LOCAL space: fwd ∈ [-1,1] (+ = the way you
    // face), side ∈ [-1,1] (+ = your right). The gait engine reads this to
    // step backward when you back up and scissor sideways when you strafe —
    // reusing one forward cycle for every direction is how moonwalks happen.
    if (this._moveFwd == null) { this._moveFwd = 1; this._moveSide = 0; }
    if (movingNow && _movedDist > 1e-4) {
      // Fear shortens the stride by a further 25% at fear ≥ 80: visibly
      // quicker, smaller steps at the same ground speed.
      // Step length and cadence BOTH grow with speed, as roughly √v — the
      // oldest relationship in gait analysis. A step length that ignores pace
      // makes a brisk walk read as a scurry (this was 141 steps/min, a march)
      // and a creep as slow motion. `_strideBase` is the step at 1 m/s and
      // belongs to the LEGS, not to a constant: a short character taking the
      // same strides as a tall one over-reaches on every step. setStrideBase()
      // feeds the real leg length in once the body exists.
      // √v stride growth holds up to the old comfort speed; above it the
      // stride flattens hard (0.12·Δv) and the remaining pace comes out of
      // cadence. Without this, raising the walk cap re-created the trudge the
      // cap existed to prevent: reach at heel strike grows with stride, and
      // the hips must drop to meet it — long strides ARE the 8 cm heave.
      const _v = Math.max(0.12, actualSpeed);
      const _vc = (this._walkCap || 1.3) * 0.8;
      const paceK = Math.sqrt(Math.min(_v, _vc)) + 0.12 * Math.max(0, _v - _vc);
      const sb = this._strideBase || 0.56;
      // Nobody strides out sideways or backwards the way they do forwards —
      // both are shorter, quicker steps. Keeping one step length for every
      // direction is also what forced the pelvis into a squat on a side-step:
      // a foot planted 36 cm out to the side has to come from somewhere, and
      // with an honest leg it comes out of hip height.
      const af = Math.abs(this._moveFwd || 0), as = Math.abs(this._moveSide || 0);
      const backShare = Math.max(0, -(this._moveFwd || 0));
      const sideDom = _hsat((as - af) / 0.25) * as;
      const dirK = (1 - 0.22 * backShare) * (1 - 0.38 * sideDom);
      let stride = (this._fearGaitOn ? sb * (1 - 0.25 * this._fearRampSm) : sb) * paceK * dirK;
      // A run is the other way about: its beat hardly changes with speed (about
      // 160 steps a minute at a jog, 190 flat out) and the steps grow. With the
      // walk's law the valley's run was a 260-a-minute scurry and a jog a lope.
      if (this._runBlend > 0.001) { const leg = Math.sqrt(sb / 0.593); stride += (_v / (2.45 / leg + 0.14 * _v) - stride) * this._runBlend; }
      this._strideLen = stride;
      this._walkPhase += (actualSpeed * dt / stride) * Math.PI;   // distance-driven stride
      const inv = 1 / _movedDist;
      const wx = _mdx * inv, wz = _mdz * inv;
      const sY = Math.sin(this.yaw), cY = Math.cos(this.yaw);
      const fwd = -(wx * sY + wz * cY);          // camera forward = (-sinY, -cosY)
      const side = wx * cY - wz * sY;            // camera right   = ( cosY, -sinY)
      this._moveFwd  += (fwd  - this._moveFwd ) * Math.min(1, dt * 12);
      this._moveSide += (side - this._moveSide) * Math.min(1, dt * 12);
    }
    // Turn-in-place shuffle: spinning on the spot is foot WORK — feed a small
    // alternating step so the body doesn't pirouette on frozen legs.
    // Threshold lowered so a normal look-turn still gets footwork.
    const yawDeltaAbs = Math.abs(this.yaw - (this._prevYawShuf ?? this.yaw));
    this._prevYawShuf = this.yaw;
    const yawRate = dt > 0 ? yawDeltaAbs / dt : 0;
    const turningInPlace = !movingNow && yawRate > 0.55;
    if (this._shuffleAmt == null) this._shuffleAmt = 0;
    this._shuffleAmt += ((turningInPlace ? 1 : 0) - this._shuffleAmt) * Math.min(1, dt * 7);
    if (this._shuffleAmt > 0.02 && !movingNow) {
      this._walkPhase += yawDeltaAbs * (1.8 + Math.min(1.2, yawRate * 0.35));
    } else if (!movingNow && this._walkAmt > 0.03) {
      // Settle step: ease the stride to the nearest feet-together pose
      // instead of freezing mid-swing when the player stops.
      const rest = Math.round(this._walkPhase / Math.PI) * Math.PI;
      this._walkPhase += (rest - this._walkPhase) * Math.min(1, dt * 7);
    }
    this.moving = movingNow;

    // ---- Camera placement ----
    // Open-world third-person camera with damped follow + over-the-shoulder
    // offset. Behaviour mirrors modern 3rd-person games:
    //   - Camera sits behind the character at a fixed distance, slightly
    //     above the head, biased to one side (over-the-shoulder framing).
    //   - Looking up tilts the camera up around the character.
    //   - Looking down lowers the camera + pulls it back further so the
    //     ground-and-character composition stays in frame.
    //   - Position is SMOOTHED with damping so quick yaw changes don't whip
    //     the camera around — it lags slightly, like a real cameraman tracking.
    //   - Walk-bob is faded out in TP (camera bob is jarring when following
    //     a separate character).
    const targetBlend = this.cameraMode === "tp" ? 1 : 0;
    this.tpBlend += (targetBlend - this.tpBlend) * Math.min(1, dt * 4.0);
    // ---- First-person body-feel ----
    // The camera IS the user's head: it should dip into each footfall, ride
    // their breath, and lean into turns. Everything here scales down with
    // the reduce-motion accessibility setting (re-read once a second, not
    // every frame).
    if (this._rmAt == null || (this._rmAt -= dt) <= 0) {
      this._rmAt = 1;
      // Honour BOTH the in-app toggle AND the OS-level "reduce motion" setting,
      // so a user who never opened our accessibility panel still gets the
      // gentler camera (the vestibular-safety case).
      try {
        const appFlag = localStorage.getItem("fobia.reducedMotion") === "1";
        const osFlag = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
        this._reduceMotion = appFlag || osFlag;
      } catch { this._reduceMotion = false; }
    }
    const mScale = this._reduceMotion ? 0.3 : 1;
    const fpBobScale = (1 - this.tpBlend) * mScale;   // fades to 0 in TP
    // ---- Vertical bob ----
    // First person is the DEFAULT view, so this — not the legs — is what most
    // players actually experience as "walking". It used to be a hand-drawn
    // |sin(ph)|^6 spike: a 2.8 cm drop delivered inside ~13% of a step and
    // gone again, which lands as a jolt at every footfall. Real heads do not
    // do that. They ride the pelvis, damped by the spine, on a smooth curve.
    //
    // We already compute that curve honestly for the character's own head, so
    // ride it. FP and TP then cannot disagree, and every gait fix (pace, step
    // length, trunk compliance) reaches first person for free.
    const ph = this._walkPhase || 0;
    const sideBias = 1 + 0.05 * Math.sin(ph);
    const snBob = 0.25 + 0.75 * this._speedNorm;
    let bobYRaw;
    const headBob = this._bobSource ? this._bobSource() : null;
    if (headBob != null) {
      bobYRaw = headBob * 0.85 * fpBobScale * sideBias;
    } else {
      // Fallback when no body is mounted: a smooth two-per-stride sine, lowest
      // at footfall — the same shape, just without the real thing to copy.
      bobYRaw = -Math.cos(2 * ph) * 0.011 * this._walkAmt * fpBobScale * snBob * sideBias;
    }
    // Two-pole smoothing — the neck. One pole still passed the corner where the
    // pelvis hands over from one stance leg to the other, and at double support
    // the two legs alternate as the constraining one, which chatters. A second
    // pole rounds both off while leaving the ~1.8 Hz fundamental intact.
    const bobA = Math.min(1, dt * 30);
    this._bobYSm = (this._bobYSm || 0) + (bobYRaw - (this._bobYSm || 0)) * bobA;
    this._bobYSm2 = (this._bobYSm2 || 0) + (this._bobYSm - (this._bobYSm2 || 0)) * bobA;
    const bobY = this._bobYSm2;
    // A trace of neck compliance: the chin dips very slightly as weight lands.
    // Small and smooth — the old spike-driven version read as a flinch.
    const bobPitchRaw = -Math.max(0, -Math.cos(2 * ph)) * 0.004
      * this._walkAmt * fpBobScale * snBob;
    this._bobPitch = (this._bobPitch || 0)
      + (bobPitchRaw - (this._bobPitch || 0)) * Math.min(1, dt * 22);
    // Breathing — always present, faster and deeper as fear rises.
    const fearK = (window.PhobiaFear ? window.PhobiaFear.get() : 0) / 100;
    this._breathT = (this._breathT || 0) + dt * (1.5 + fearK * 2.4);
    const breathY = Math.sin(this._breathT) * (0.0038 + fearK * 0.005)
      * (1 - this._walkAmt * 0.65) * fpBobScale;
    // Lateral sway on camera-local right: weight rolls out over whichever foot
    // is planted, so it peaks at mid-stance (ph ≈ π/2 + 0.31·2π) and completes
    // one cycle per STRIDE. `ph * 0.5` gave it a four-step period — a slow drift
    // that never lined up with a footfall.
    const swayAmt = Math.sin(ph - 1.95) * 0.018 * this._walkAmt * fpBobScale
      * (0.35 + 0.65 * this._speedNorm);
    const rSinY = Math.sin(this.yaw), rCosY = Math.cos(this.yaw);
    // Crouch eye-drop: a scene (e.g. greeting a low dog) can ask the head to
    // dip so the player bends toward what they're reaching for. Only the FP eye
    // lowers — this.position.y (TP framing / collision origin) is untouched —
    // and it fades out in TP where the body's own crouch pose reads instead.
    this._eyeDrop = (this._eyeDrop || 0)
      + (((this._eyeDropTarget || 0)) - (this._eyeDrop || 0)) * Math.min(1, dt * 6);
    // ---- The neck ----
    // `position` is the axis of the traveler's body, and the first-person eye
    // used to sit exactly on it: a camera on a pole through the crown. Eyes
    // ride out in front of that axis on a neck that bends. Tip the head down
    // and they swing forward and dip — which is why looking at the ground
    // shows a person the front of their shirt and their own two feet, not the
    // inside of their collar — and nearby things slide against far ones the
    // way they do when a real head turns. (Seated / lying scenes frame their
    // own eye and keep the bare point.)
    let neckF = 0, neckY = 0;
    if (!isLean && this.opts.neck !== false) {
      const dn = Math.max(0, -Math.sin(this.pitch)), up = Math.max(0, Math.sin(this.pitch));
      neckF = 0.085 + 0.135 * dn * dn - 0.05 * up;
      neckY = -0.055 * dn * dn - 0.015 * up;
    }
    this._neckF = neckF;
    const fpX = this.position.x + rCosY * swayAmt - rSinY * neckF;
    const fpY = this.position.y + bobY + breathY + neckY - this._eyeDrop * (1 - this.tpBlend);
    const fpZ = this.position.z - rSinY * swayAmt - rCosY * neckF;
    // Roll target for next frame: yaw-velocity lean + strafe lean + footfall.
    const yawVel = dt > 0 ? (this.yaw - (this._prevYawRoll ?? this.yaw)) / dt : 0;
    this._prevYawRoll = this.yaw;
    const strafe = ((this.keys.KeyD || this.keys.ArrowRight) ? 1 : 0)
                 - ((this.keys.KeyA || this.keys.ArrowLeft) ? 1 : 0);
    const rollTarget = Math.max(-0.07, Math.min(0.07,
      -yawVel * 0.018
      - strafe * 0.028 * this._walkAmt
      + Math.sin((this._walkPhase || 0) - 1.95) * 0.010 * this._walkAmt
    )) * fpBobScale;
    this._camRoll = (this._camRoll || 0) + (rollTarget - this._camRoll) * Math.min(1, dt * 8);

    // First-person dip into heel strike, on top of the look pitch.
    if (this.tpBlend < 0.5 && (this._bobPitch || 0) !== 0) {
      this.camera.rotation.x += this._bobPitch * (1 - this.tpBlend);
    }
    if (this.tpBlend > 0.001) this._placeShoulderCamera(dt, fpX, fpY, fpZ, mScale);
    else {
      this.camera.position.set(fpX, fpY, fpZ);
      this._tpPivot = null;                 // re-entering third person starts fresh
    }
    // Event-driven startle (camera flinch + gaze flick), applied last so the
    // per-frame rotation write above doesn't clobber it. FP only.
    this._applyStartle(dt);
  }
  // ---- Third person: over the shoulder ----
  // The camera looks where the traveler looks, from just behind their right
  // shoulder: they stand in the left of the frame, near enough to be a person
  // rather than a figure in the distance, and the middle of the picture is
  // left open for the thing they came to face. (It used to orbit four metres
  // back and aim at the middle of their spine — so the thing ahead of them was
  // small, and usually hidden behind them.)
  //
  // Everything is worked out along one arm: pivot at the neck → sideways to
  // the shoulder → back along the view. Walls shorten the arm, never bend it,
  // so the view direction always is the look direction and never wanders.
  _placeShoulderCamera(dt, fpX, fpY, fpZ, mScale) {
    const P = this.position, cam = this.camera;
    const ease = (rate) => 1 - Math.exp(-dt * rate);
    const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);   // forward = (−sinY, −cosY), right = (cosY, −sinY)
    this._bodyDrop = (this._bodyDrop || 0)
      + ((this._bodyDropTarget || 0) - (this._bodyDrop || 0)) * Math.min(1, dt * 3);

    // Pivot: a hair behind the traveler, so starting and stopping has weight.
    const py = P.y + this.tpHeight - this._bodyDrop * 0.75;
    const pv = this._tpPivot || (this._tpPivot = new THREE.Vector3(P.x, py, P.z));
    const kxz = ease(13);
    pv.x += (P.x - pv.x) * kxz; pv.z += (P.z - pv.z) * kxz; pv.y += (py - pv.y) * ease(7);

    const asp = cam.aspect || 1, tall = asp < 1;
    const tanH = Math.tan((cam.fov || 50) * Math.PI / 360);
    // The opening shot starts wide and high and settles in behind them.
    const intro = this._tpIntro || 0;
    if (intro > 0) this._tpIntro = Math.max(0, intro - dt / 1.7);
    const iq = intro * intro * (3 - 2 * intro);
    let D = this.tpDistance * (tall ? 1.35 : 1) * (1 + 0.7 * iq) + 0.16 * (this._walkAmt || 0);

    // ---- Keeping the subject in the picture ----
    // A creature in front of the traveler is hidden by them from any camera
    // behind them. A scene that sets `tpSubject` = {x, z[, y]} gets a two-shot:
    // the shoulder swings wide enough to see past them for the whole walk up to
    // it, and close to, the arm shortens a little and the view turns part-way
    // toward it.
    let S = this.tpShoulder, needS = 0, near = 0, wide = false;
    const sj = this.tpSubject;
    if (sj) {
      const ox = sj.x - P.x, oz = sj.z - P.z;
      const lz = -(ox * sinY + oz * cosY), lx = ox * cosY - oz * sinY;
      const dd = Math.hypot(lx, lz);
      wide = lz > 0.6 && dd < 12;
      if (wide || (lz > -0.35 && dd < 3.4 && Math.abs(lx) < 2.4)) {
        near = 1 - THREE.MathUtils.smoothstep(dd, 1.0, 3.4);
        // Stand on the side the subject leans to, wide enough that the line to
        // it clears the body (similar triangles). It has to be plainly on the
        // other side before the camera crosses over.
        if (this._tpSide == null) this._tpSide = 1;
        if (lx * this._tpSide < -0.28) this._tpSide = -this._tpSide;
        const k = D / (D + Math.max(0.45, lz));
        const clearS = Math.max(this.tpShoulder, Math.min(1.45, (0.46 - lx * this._tpSide * k) / (1 - k)));
        needS = (clearS * this._tpSide - this.tpShoulder) * (wide ? 1 : near);
      } else this._tpSide = 1;
    }
    this._tpSubjS = (this._tpSubjS || 0) + (needS - (this._tpSubjS || 0)) * ease(2.2);
    this._tpNear = (this._tpNear || 0) + (near - (this._tpNear || 0)) * ease(2.6);
    S += this._tpSubjS;
    D *= 1 - 0.10 * this._tpNear;
    // A phone held upright is under a metre wide at the traveler's distance:
    // the shoulder is held to what keeps them on the screen. Swung wide for a
    // subject, the view turns back a little, so that the two share the frame.
    let lean = 0;
    if (tall) {
      const hw = tanH * asp * D, mx = Math.max(0.1, hw * (wide ? 0.82 : 0.42));
      S = Math.max(-mx, Math.min(mx, S));
      if (wide) lean = Math.sign(S) * Math.atan(Math.max(0, Math.abs(S) / hw - 0.52) * tanH * asp);
    }

    // ---- Direction ----
    const view = Math.max(-1.35, Math.min(1.2, this.pitch * 0.96 - 0.085));
    // The arm follows the look up and down, but stops short of the ground.
    const arm = Math.max(-1.12, Math.min(0.30, view)) - 0.16 * iq;
    const ca = Math.cos(arm), sa = Math.sin(arm);
    const bx = sinY * ca, by = -sa, bz = cosY * ca;               // back along the arm
    const rx = cosY, rz = -sinY;

    // ---- What is in the way ----
    const hasGeo = this._collisionScene && this._collisionScene.length > 0;
    const tc = this.opts.tpContain;
    let inK = 0;
    if (tc) {
      // Rooms whose front wall can be seen through from outside hold the
      // opening shot until the first step or the first real turn of the head.
      this._tpContainT = (this._tpContainT || 0) + dt;
      if (this._tpContainYaw0 == null) this._tpContainYaw0 = this.yaw;
      let turned = false;
      if (tc.untilTurn != null) {
        const dy = this.yaw - this._tpContainYaw0;
        turned = Math.abs(Math.atan2(Math.sin(dy), Math.cos(dy))) > tc.untilTurn;
      }
      if (!this._tpContainOn && (this._tpContainT > (tc.after || 0) || (this._walkAmt || 0) > 0.25 || turned)) this._tpContainOn = true;
      inK = this._tpContainW = Math.min(1, (this._tpContainW || 0) + (this._tpContainOn ? dt * 1.2 : 0));
    }
    // How far a point can travel along a direction before it leaves the box.
    const roomFor = (x, y, z, dx, dy, dz) => {
      let t = 99;
      if (dx > 1e-4) t = Math.min(t, (tc.maxX - x) / dx); else if (dx < -1e-4) t = Math.min(t, (tc.minX - x) / dx);
      if (dz > 1e-4) t = Math.min(t, (tc.maxZ - z) / dz); else if (dz < -1e-4) t = Math.min(t, (tc.minZ - z) / dz);
      if (tc.maxY != null && dy > 1e-4) t = Math.min(t, (tc.maxY - y) / dy);
      return Math.max(0, t);
    };
    // Sideways first: a wall beside you brings the camera in behind your head.
    const sgn = S < 0 ? -1 : 1;
    let sAbs = Math.abs(S);
    if (hasGeo) sAbs = Math.min(sAbs, Math.max(0, this._tpCast(pv.x, pv.y, pv.z, rx * sgn, 0, rz * sgn, sAbs + 0.2) - 0.2));
    if (inK > 0) sAbs += (Math.min(sAbs, roomFor(pv.x, pv.y, pv.z, rx * sgn, 0, rz * sgn)) - sAbs) * inK;
    const sx = pv.x + rx * sgn * sAbs, sy = pv.y, sz = pv.z + rz * sgn * sAbs;
    // Then back along the arm: five feelers, so a post or a beam is met by the
    // edge of the lens before it is met by the middle.
    let free = D;
    if (hasGeo) {
      const pad = 0.2;
      for (let i = 0; i < 5; i++) {
        const u = i === 1 ? -0.17 : i === 2 ? 0.17 : 0, v = i === 3 ? -0.13 : i === 4 ? 0.15 : 0;
        free = Math.min(free, this._tpCast(sx + rx * u, sy + v, sz + rz * u, bx, by, bz, D + pad) - pad);
      }
    }
    if (inK > 0) free += (Math.min(free, roomFor(sx, sy, sz, bx, by, bz)) - free) * inK;
    // Never into the floor.
    if (by < -1e-3) free = Math.min(free, (P.y - 1.32 - sy) / by);
    free = Math.max(0.16, free);
    // In at once, out gently: stepping past a post must not pump the camera.
    if (this._tpArm == null || free < this._tpArm || this._tpPivotFresh !== pv) this._tpArm = free;
    else this._tpArm += (free - this._tpArm) * ease(2.6);
    this._tpPivotFresh = pv;
    const d = this._tpArm;

    const bob = Math.sin(2 * (this._walkPhase || 0)) * 0.006 * (this._walkAmt || 0) * mScale;
    const tx = sx + bx * d, ty = sy + by * d + bob, tz = sz + bz * d;

    // ---- Turning toward the subject ----
    let yOff = 0, pOff = 0;
    if (sj && this._tpNear > 0.01) {
      const dx = sj.x - tx, dz = sj.z - tz, dy = (sj.y != null ? sj.y : P.y - 1.25) - ty;
      const a = Math.atan2(-dx, -dz) - this.yaw;
      const da = Math.atan2(Math.sin(a), Math.cos(a));
      const el = Math.atan2(dy, Math.hypot(dx, dz));
      // Only what it takes: a subject already well inside the frame is left be.
      const hv = Math.atan(tanH), hh = Math.atan(tanH * asp);
      const spare = (v, lim) => Math.sign(v) * Math.max(0, Math.abs(v) - lim);
      yOff = Math.max(-0.55, Math.min(0.55, spare(da, hh * 0.38))) * this._tpNear;
      pOff = Math.max(-0.5, Math.min(0.25, spare(el - view, hv * 0.16))) * this._tpNear;
    }
    yOff += lean;
    this._tpYOff = (this._tpYOff || 0) + (yOff - (this._tpYOff || 0)) * ease(3);
    this._tpPOff = (this._tpPOff || 0) + (pOff - (this._tpPOff || 0)) * ease(3);

    const e = this._tpEuler || (this._tpEuler = new THREE.Euler(0, 0, 0, "YXZ"));
    const q = this._tpQuat || (this._tpQuat = new THREE.Quaternion());
    q.setFromEuler(e.set(view + this._tpPOff, this.yaw + this._tpYOff, 0, "YXZ"));
    const b = this.tpBlend;
    cam.position.set(fpX + (tx - fpX) * b, fpY + (ty - fpY) * b, fpZ + (tz - fpZ) * b);
    // Finish turning before the lens crosses into the first-person body.
    cam.quaternion.slerp(q, THREE.MathUtils.smoothstep(b, 0.12, 0.62));
    cam.rotation.order = "YXZ";
  }
  // Distance to the first wall along a ray, or `far` when the way is clear.
  _tpCast(x, y, z, dx, dy, dz, far) {
    const r = this._tpRay || (this._tpRay = new THREE.Raycaster());
    r.ray.origin.set(x, y, z); r.ray.direction.set(dx, dy, dz); r.near = 0; r.far = far;
    const hits = this._tpHits || (this._tpHits = []);
    hits.length = 0;
    try { r.intersectObjects(this._collisionScene, true, hits); } catch { return far; }
    let d = far;
    for (const h of hits) if (h.distance < d) d = h.distance;
    return d;
  }
  // Expose walk state so the Body's gait engine can mirror the real motion:
  // phase/amount drive the stride, fwd/side give the travel direction in
  // body-local space (backpedal, strafe, diagonals), shuffle reports
  // turn-in-place stepping.
  // Called 3–4 times a frame (engine, body, hands), and every caller reads
  // the fields on the spot — so one object, refilled, not a literal per call.
  getWalkState() {
    const w = this._wsOut || (this._wsOut = {});
    w.phase = this._walkPhase || 0;
    // Shuffle weight raised: a look-turn is real alternating footwork.
    w.amount = Math.max(this._walkAmt || 0, (this._shuffleAmt || 0) * 0.72);
    w.travel = this._walkAmt || 0;      // …and the part of it that goes somewhere
    w.fwd = this._moveFwd == null ? 1 : this._moveFwd;
    w.side = this._moveSide || 0;
    w.shuffle = this._shuffleAmt || 0;
    w.speedNorm = this._speedNorm == null ? 1 : this._speedNorm;
    w.run = this._runBlend || 0;
    w.stride = this._strideLen == null ? 0.62 : this._strideLen;
    return w;
  }
  // Scene-driven crouch eye-drop in metres (0..0.7). The FP camera dips toward
  // what the player is reaching for (e.g. a low dog) without moving the logical
  // eye used by TP framing and collision.
  setEyeDrop(m) { this._eyeDropTarget = Math.max(0, Math.min(0.7, m || 0)); }
  // How far the visible body's head has sunk below standing (a crouch, a
  // kneel). The third-person boom follows it down so a kneeling traveler
  // stays in the shot instead of dropping out under a camera still framed
  // for someone standing.
  setBodyDrop(m) { this._bodyDropTarget = Math.max(0, Math.min(0.9, m || 0)); }

  // Where the FP camera gets its vertical bob: a function returning the
  // character's head deviation from its own running mean, in metres. Without
  // one the camera falls back to a synthetic curve.
  setBobSource(fn) { this._bobSource = typeof fn === "function" ? fn : null; }

  // Metres of ground covered per step at 1 m/s. The body sizes its leg swing to
  // whatever this says, so the two can never disagree.
  setStrideBase(m) {
    if (!(m > 0.05)) return;
    this._strideBase = m;
    // …and legs of a given length have a speed they can walk at CALMLY. Step
    // length grows with √v, the reach at heel strike grows with it, and the
    // hips have to drop to meet it — so pace buys vertical heave at a brutal
    // rate. At Froude 0.19 this rig heaved 8 cm a step and read as trudging.
    //
    // 0.14 fixed the trudge and created a different failure: ~1.05 m/s on a
    // 0.78 m leg as the game's TOP speed. Every room crossing felt like
    // wading — the single loudest "movement feels bad" complaint. 0.22 puts
    // the cap at ~1.32 m/s (a purposeful walk); the stride-growth flattening
    // in the phase engine keeps heel-strike reach — and with it the heave —
    // near the unhurried-walk arc, so the extra pace comes out of CADENCE
    // rather than vault height. Scenes can still ask for anything SLOWER
    // (wading, a fear creep) — this only stops them outrunning the legs.
    this._walkCap = Math.sqrt(0.22 * 9.81 * (m / 0.76));
  }

  // ---- Event-driven camera startle (FP only) ----
  // kickShake(a): a sharp, fast-decaying jitter on the camera angles — the head
  // flinch when something lunges. snapLookAt(x,y,z,k): a brief, decaying
  // involuntary look toward a world point (the snarling head), then control
  // returns to the user. Both are additive deltas applied at the END of update
  // so the per-frame yaw/pitch write doesn't clobber them, and both fade to zero
  // in third-person (tpBlend) so other scenes / TP are unaffected. Purely
  // additive — any scene that never calls them pays nothing.
  kickShake(a = 0.05) {
    if (this._reduceMotion == null) {
      try { this._reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
      catch { this._reduceMotion = false; }
    }
    this._shakeAmt = Math.max(this._shakeAmt || 0, a);
  }
  snapLookAt(x, y, z, k = 0.5) {
    // Reduce motion: no involuntary flick at all. The camera turning on its
    // own (the spider's pounce, the snake's strike) is exactly the vestibular
    // jolt that setting asks us to spare — the event itself still plays, and
    // the player turns to it themselves. Read fresh here: update() only
    // refreshes the flag once a second.
    let rm = false;
    try {
      rm = localStorage.getItem("fobia.reducedMotion") === "1"
        || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {}
    this._reduceMotion = rm;
    if (rm) { this._snapLookT = 0; return; }
    this._snapLook = { x, y, z, k }; this._snapLookT = 0.6;
  }
  _applyStartle(dt) {
    const fpw = 1 - (this.tpBlend || 0);
    if (fpw <= 0.5) { this._shakeAmt = 0; this._snapLookT = 0; return; }
    // Decaying look-bias toward a target (e.g. the lunging dog's head) —
    // none under reduce motion, even if the setting changed mid-flick.
    if (this._snapLookT > 0 && this._snapLook && this._reduceMotion) this._snapLookT = 0;
    if (this._snapLookT > 0 && this._snapLook) {
      const lb = this._snapLook;
      const dx = lb.x - this.camera.position.x, dz = lb.z - this.camera.position.z;
      const dh = Math.hypot(dx, dz) || 0.0001;
      // Camera forward is (−sin yaw, −cos yaw): facing (dx,dz) needs
      // yaw = atan2(−dx, −dz). The old atan2(dx, −dz) sign-flipped the x
      // component, so the involuntary flick aimed at the MIRROR side of
      // whatever lunged whenever it was off-centre.
      const wantYaw = Math.atan2(-dx, -dz);
      const wantPitch = Math.atan2(lb.y - this.position.y, dh);  // +up, −down (matches scene pitch)
      let dyaw = wantYaw - this.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const g = (this._snapLookT / 0.6) * lb.k * fpw;
      this.camera.rotation.y += dyaw * g;
      this.camera.rotation.x += (wantPitch - this.pitch) * g;
      this._snapLookT -= dt;
    }
    // Fast-decaying jitter
    if ((this._shakeAmt || 0) > 0.0008) {
      const s = this._shakeAmt * (this._reduceMotion ? 0.3 : 1) * fpw;
      this.camera.rotation.x += (Math.random() - 0.5) * s;
      this.camera.rotation.y += (Math.random() - 0.5) * s;
      this.camera.rotation.z += (Math.random() - 0.5) * s * 0.6;
      this._shakeAmt *= Math.pow(0.0025, dt);    // ≈ to 0 over ~0.3 s
    } else {
      this._shakeAmt = 0;
    }
    // ---- Fear tremble (opt-in fearGait; FP only) ----
    // A fine two-octave sine wobble, dominant ~2 Hz, fading in from fear 40
    // to full at 80. Max 0.006 rad — felt more than seen.
    if (this._fearGaitOn) {
      const f = this._getFear();
      const tk = Math.max(0, Math.min(1, (f - 40) / 40));
      if (tk > 0.01) {
        this._trmT += dt;
        const amp = 0.006 * tk * (this._reduceMotion ? 0.3 : 1) * fpw;
        const nx = (Math.sin(this._trmT * 12.6) + 0.5 * Math.sin(this._trmT * 7.3 + 1.9)) / 1.5;
        const nz = (Math.sin(this._trmT * 11.1 + 0.8) + 0.5 * Math.sin(this._trmT * 6.2 + 2.6)) / 1.5;
        this.camera.rotation.x += nx * amp;
        this.camera.rotation.z += nz * amp * 0.6;
      }
    }
  }

  // Where a foot may stand: the last step up to a rail or a wall is a short
  // one. (`p` is the ankle; the shoe goes on in front of it.)
  footClear(p) {
    const b = this.opts.mode !== "lookOnly" && this.opts.bounds, q = this.position, m = 0.03;
    if (b) {
      if (q.x > b.minX - 0.4 && q.x < b.maxX + 0.4) p.x = Math.max(b.minX - m, Math.min(b.maxX + m, p.x));
      if (q.z > b.minZ - 0.4 && q.z < b.maxZ + 0.4) p.z = Math.max(b.minZ - m, Math.min(b.maxZ + m, p.z));
    }
    // Beside a dog that has come up close, not under it: off to the side the
    // foot is on already.
    if (this.obstacles) for (const o of this.obstacles) {
      const r = o.r * 0.72, dx = p.x - o.x, dz = p.z - o.z;
      if (dx * dx + dz * dz >= r * r) continue;
      let ux = q.x - o.x, uz = q.z - o.z; const l = Math.hypot(ux, uz); if (l < r) continue;
      ux /= l; uz /= l;
      const along = dx * ux + dz * uz, side = dx * uz - dz * ux, want = Math.sqrt(Math.max(0, r * r - along * along)) * (side < 0 ? -1 : 1);
      if (Math.abs(want - side) < 0.16) { p.x += (want - side) * uz; p.z -= (want - side) * ux; } else { p.x = o.x + ux * r + side * uz; p.z = o.z + uz * r - side * ux; }
    }
    if (this._staticColliders) {
      const r = Math.min(0.15, this.bodyRadius * 0.6);
      for (const c of this._staticColliders) {
        if (p.x <= c.minX - r || p.x >= c.maxX + r || p.z <= c.minZ - r || p.z >= c.maxZ + r) continue;
        // …back out on the side the body is on
        const dx = q.x < c.minX ? c.minX - r - p.x : q.x > c.maxX ? c.maxX + r - p.x : null, dz = q.z < c.minZ ? c.minZ - r - p.z : q.z > c.maxZ ? c.maxZ + r - p.z : null;
        if (dx != null && (dz == null || Math.abs(dx) <= Math.abs(dz))) p.x += dx; else if (dz != null) p.z += dz;
      }
    }
    return p;
  }

  // Static XZ box colliders {minX,maxX,minZ,maxZ} auto-collected from the
  // scene's solid meshes at mount. Separate from the dynamic circle
  // obstacles (creatures) which scenes refresh per frame.
  setStaticColliders(list) {
    this._staticColliders = Array.isArray(list) && list.length ? list : null;
  }

  // Toggle / set camera mode. Persists in localStorage so a user who likes
  // third-person view keeps it across sessions.
  // Optional `instant` flag bypasses the FP↔TP crossfade — used when a scene
  // forces the camera mode at mount so the cinematic intro starts at the
  // right blend value (otherwise the first few frames reset the pivot
  // and the cinematic dolly-in is lost).
  setCameraMode(mode, instant = false, remember = false) {
    if (mode !== "fp" && mode !== "tp") mode = "fp";
    this.cameraMode = mode;
    if (instant) {
      this.tpBlend = mode === "tp" ? 1 : 0;
    }
    // Only a choice the player made is their preference. A scene that locks
    // or prefers a view (the MRI is first-person) used to overwrite it, so
    // the next dog visit opened in the wrong view.
    if (remember) { try { localStorage.setItem("fobia.cameraMode", mode); } catch {} }
    try { if (this.onCameraModeChange) this.onCameraModeChange(this.cameraMode); } catch {}
  }
  // Set the list of meshes the TP camera should collide against. Scenes
  // populate this with their walls / building structures / large props so
  // the camera doesn't clip through them. Pass an array of THREE.Object3D.
  setCollisionScene(objects) {
    this._collisionScene = Array.isArray(objects) ? objects : null;
  }
  // Solid circle obstacles {x,z,r} the player can't walk through (props + the
  // dog). Scenes refresh this each frame so moving obstacles work too.
  setObstacles(list) {
    this.obstacles = Array.isArray(list) ? list : null;
  }
  toggleCameraMode() {
    this.setCameraMode(this.cameraMode === "tp" ? "fp" : "tp", false, true);
    return this.cameraMode;
  }

  dispose() {
    this.enabled = false;
    if (this._plLocked) { try { document.exitPointerLock(); } catch {} }
    if (this._plOn) {
      document.removeEventListener("pointerlockchange", this._onPlChange);
      document.removeEventListener("pointerlockerror", this._onPlError);
    }
    this.dom.removeEventListener("pointerdown", this._onDown);
    window.removeEventListener("pointermove", this._onMove);
    window.removeEventListener("pointerup", this._onUp);
    window.removeEventListener("pointercancel", this._onUp);
    this.dom.removeEventListener("lostpointercapture", this._onUp);
    this._onUp();
    window.removeEventListener("keydown", this._onKey);
    window.removeEventListener("keyup",   this._onKeyUp);
    window.removeEventListener("blur", this._onBlur);
    document.removeEventListener("visibilitychange", this._onBlur);
    this.dom.style.cursor = "";
  }
}

export { TouchJoystick, FPControls };
