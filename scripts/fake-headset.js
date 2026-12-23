// A pretend headset for tests: puts a small WebXR device on the page before
// the game loads, so the VR side of a trial can be entered, looked around in,
// walked and pressed without one. Injected by scripts/smoke.cjs (headset).
//
// Set window.__XRKIND first: "quest" (two controllers with sticks) or
// "cardboard" (a phone in a viewer: no controllers, a press is a tap). Then
// move window.__XR.head / .hands / .axes (metres, radians, −1…1) and press
// with __XR.select("right" | "left" | "gaze", true, then false).
//
// Both eyes are drawn side by side in the page's own canvas. As on a real
// one, the page behind it stops painting while the session runs.
(() => {
  const K = window.__XR = {
    kind: window.__XRKIND || "quest", session: null,
    head: { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 },
    hands: { left: { x: -0.22, y: 1.05, z: -0.35, yaw: 0, pitch: 0 }, right: { x: 0.22, y: 1.05, z: -0.35, yaw: 0, pitch: 0 } },
    axes: { left: [0, 0, 0, 0], right: [0, 0, 0, 0] },
    errors: [], outside: [],      // thrown inside a frame; requests to other sites
  };

  // ---- column-major 4×4 poses ----
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const inverse = (m) => {
    const o = new Float32Array(16);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[c * 4 + r] = m[r * 4 + c];
    for (let r = 0; r < 3; r++) o[12 + r] = -(o[r] * m[12] + o[4 + r] * m[13] + o[8 + r] * m[14]);
    o[15] = 1;
    return o;
  };
  const matrix = (p, { x, y, z, w }) => new Float32Array([
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    p.x || 0, p.y || 0, p.z || 0, 1]);
  const turn = (m) => {        // the rotation in it, as a quaternion
    const t = [m[0] + m[5] + m[10], m[0] - m[5] - m[10], m[5] - m[0] - m[10], m[10] - m[0] - m[5]], i = t.indexOf(Math.max(...t)), s = 2 * Math.sqrt(1 + t[i]);
    const a = (m[6] - m[9]) / s, b = (m[8] - m[2]) / s, c = (m[1] - m[4]) / s, d = (m[1] + m[4]) / s, e = (m[2] + m[8]) / s, f = (m[6] + m[9]) / s;
    return [{ x: a, y: b, z: c, w: s / 4 }, { x: s / 4, y: d, z: e, w: a }, { x: d, y: s / 4, z: f, w: b }, { x: e, y: f, z: s / 4, w: c }][i];
  };
  class Rigid {
    constructor(p = {}, q = {}) { this.set(matrix(p, { x: q.x || 0, y: q.y || 0, z: q.z || 0, w: q.w == null ? 1 : q.w })); }
    set(m) { this.matrix = m; this.position = { x: m[12], y: m[13], z: m[14], w: 1 }; this.orientation = turn(m); return this; }
    get inverse() { return new Rigid().set(inverse(this.matrix)); }
  }
  const pose = (o) => {        // yaw, then pitch
    const cy = Math.cos(o.yaw / 2), sy = Math.sin(o.yaw / 2), cp = Math.cos(o.pitch / 2), sp = Math.sin(o.pitch / 2);
    return matrix(o, { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp });
  };
  class Space extends EventTarget {
    constructor(off, floor) { super(); this.off = off; this.floor = floor; }
    getOffsetReferenceSpace(t) { return new Space(mul(this.off, t.matrix), this.floor); }
    of(m) { const n = new Float32Array(m); n[13] -= this.floor; return new Rigid().set(mul(inverse(this.off), n)); }
  }

  // ---- the device ----
  const lens = () => {
    const { depthNear: n, depthFar: f } = K.session.renderState, t = Math.tan(48 * Math.PI / 180), P = new Float32Array(16);
    P[0] = P[5] = 1 / t; P[10] = -(f + n) / (f - n); P[11] = -1; P[14] = -2 * f * n / (f - n);
    return P;
  };
  class Frame {
    constructor(session) { this.session = session; }
    getViewerPose(space) {
      const h = pose(K.head), eye = (side, dx) => ({ eye: side, projectionMatrix: lens(), transform: space.of(mul(h, new Rigid({ x: dx }).matrix)) });
      return { transform: space.of(h), emulatedPosition: K.kind === "cardboard", views: [eye("left", -0.032), eye("right", 0.032)] };
    }
    getPose(what, space) { return { transform: space.of(pose(what.gaze ? K.head : K.hands[what.hand])), emulatedPosition: false }; }
  }
  const controller = (hand) => ({
    handedness: hand, targetRayMode: "tracked-pointer", targetRaySpace: { hand }, gripSpace: { hand }, hand: null, profiles: ["generic-trigger-squeeze-thumbstick"],
    gamepad: { get axes() { return K.axes[hand]; }, buttons: Array.from({ length: 6 }, () => ({ pressed: false, value: 0 })), hapticActuators: [{ pulse: async () => true }] },
  });
  const paint = window.requestAnimationFrame.bind(window);
  let waiting = [];
  window.requestAnimationFrame = (cb) => { if (K.session) { waiting.push(cb); return -1; } return paint(cb); };
  class Session extends EventTarget {
    constructor() {
      super();
      this.renderState = { baseLayer: null, depthNear: 0.1, depthFar: 1000 };
      this.visibilityState = "visible"; this.environmentBlendMode = "opaque"; this.interactionMode = "world-space";
      this.enabledFeatures = ["viewer", "local", "local-floor"]; this.supportedFrameRates = null;
      this.inputSources = K.kind === "quest" ? [controller("left"), controller("right")] : [];
      this.calls = new Map(); this.n = 0; this.over = false;
      setTimeout(() => this.emit("inputsourceschange", { added: this.inputSources, removed: [], session: this }), 30);
      const step = (t) => {
        if (this.over) return;
        const run = [...this.calls.values()], frame = new Frame(this);
        this.calls.clear();
        for (const cb of run) { try { cb(t, frame); } catch (e) { K.errors.push(String((e && e.stack) || e).slice(0, 300)); } }
        paint(step);
      };
      paint(step);
    }
    emit(type, props) { this.dispatchEvent(Object.assign(new Event(type), props)); }
    updateRenderState(o) { Object.assign(this.renderState, o); }
    async requestReferenceSpace(type) { return new Space(new Rigid().matrix, type === "local" || type === "viewer" ? K.head.y : 0); }
    requestAnimationFrame(cb) { this.calls.set(++this.n, cb); return this.n; }
    cancelAnimationFrame(id) { this.calls.delete(id); }
    async end() {
      if (this.over) return;
      this.over = true; K.session = null;
      const w = waiting; waiting = []; w.forEach((cb) => paint(cb));
      await 0;
      this.emit("end", { session: this });
    }
  }
  class Layer {
    constructor() { this.framebuffer = null; this.framebufferWidth = 1280; this.framebufferHeight = 720; this.antialias = false; this.ignoreDepthValues = false; this.fixedFoveation = 0; }
    getViewport(v) { return { x: v.eye === "left" ? 0 : 640, y: 0, width: 640, height: 720 }; }
    static getNativeFramebufferScaleFactor() { return 1; }
  }
  K.select = (hand, down) => {
    const s = K.session;
    if (!s) return;
    const change = (added, removed) => s.emit("inputsourceschange", { added, removed, session: s });
    let src = s.inputSources.find((i) => i.handedness === hand);
    if (hand === "gaze") {     // a viewer's button exists only while it's pressed
      if (down) { K.tap = src = { handedness: "none", targetRayMode: "gaze", targetRaySpace: { gaze: 1 }, gripSpace: null, gamepad: null, hand: null, profiles: [] }; s.inputSources = [src]; change([src], []); }
      else src = K.tap;
    }
    if (!down) s.emit("select", { inputSource: src, frame: new Frame(s) });
    s.emit(down ? "selectstart" : "selectend", { inputSource: src, frame: new Frame(s) });
    if (hand === "gaze" && !down) { s.inputSources = []; change([], [src]); }
  };
  Object.assign(window, { XRRigidTransform: Rigid, XRWebGLLayer: Layer, XRSession: Session, XRFrame: Frame, XRWebGLBinding: undefined });
  try { WebGL2RenderingContext.prototype.makeXRCompatible = async () => {}; } catch {}
  const xr = new EventTarget();
  xr.isSessionSupported = async (mode) => mode === "immersive-vr";
  xr.requestSession = async () => (K.session = new Session());
  Object.defineProperty(navigator, "xr", { value: xr, configurable: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.name.startsWith(location.origin) && !/^(blob|data):/.test(e.name)) K.outside.push(e.name); }).observe({ type: "resource", buffered: true });
})();
