// The trial's lantern: a real lamp standing or hanging in every open realm. It
// kindles as the player stays and catches when the hold completes, so progress
// is something that happens in the room and not only in the dock's bar.
// A realm says where it goes (`lantern: { x, y, z, mount, ry, scale, maxI,
// kindleAt }` in its setup result); the engine builds it and feeds it the hold.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { IS_LOW_POWER } from "./renderer.js";
import { steadyLight } from "./live.js";

let _glowTex = null, _flameTex = null;
function canvasTex(w, h, paint) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  paint(c.getContext("2d"), w, h);
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  return tx;
}
function glowTexture() {
  return _glowTex || (_glowTex = canvasTex(64, 64, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, "rgba(255,214,150,1)"); r.addColorStop(0.25, "rgba(255,176,92,.5)");
    r.addColorStop(0.6, "rgba(255,140,60,.12)"); r.addColorStop(1, "rgba(255,120,40,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  }));
}
function flameTexture() {
  return _flameTex || (_flameTex = canvasTex(64, 128, (g, w, h) => {
    const drop = (sx, top, base, stops) => {
      const cx = w / 2, y0 = h * base, y1 = h * top, r = w * sx;
      const gr = g.createRadialGradient(cx, y0 - r * 0.7, 1, cx, y0 - (y0 - y1) * 0.35, (y0 - y1) * 0.72);
      stops.forEach(([k, c]) => gr.addColorStop(k, c));
      g.fillStyle = gr; g.beginPath(); g.moveTo(cx, y1);
      g.bezierCurveTo(cx + r * 0.5, y0 - (y0 - y1) * 0.55, cx + r, y0 - r * 1.3, cx, y0);
      g.bezierCurveTo(cx - r, y0 - r * 1.3, cx - r * 0.5, y0 - (y0 - y1) * 0.55, cx, y1); g.fill();
    };
    g.filter = "blur(2px)";
    drop(0.42, 0.06, 0.95, [[0, "rgba(255,226,150,1)"], [0.55, "rgba(255,158,58,.95)"], [1, "rgba(255,96,24,.25)"]]);
    drop(0.22, 0.38, 0.92, [[0, "rgba(255,255,240,1)"], [1, "rgba(255,232,170,.6)"]]);
  }));
}

function buildLantern(spec = {}) {
  const maxI = spec.maxI != null ? spec.maxI : 1;
  const atEnd = spec.kindleAt === "end";
  const root = new THREE.Group();
  root.name = "trial-lantern";
  root.position.set(spec.x || 0, spec.y != null ? spec.y : -1, spec.z || 0);
  root.rotation.y = spec.ry || 0;
  root.scale.setScalar(spec.scale || 1);
  // The body's own origin is its base; hung, it swings from the hook above.
  const body = new THREE.Group();
  const hung = spec.mount === "hook";
  if (hung) body.position.y = -0.46;
  root.add(body);

  // ---- frame: one merged mesh of dark iron ----
  const parts = [];
  const add = (geo, x, y, z) => { geo.translate(x, y, z); parts.push(geo.index ? geo.toNonIndexed() : geo); };
  add(new THREE.CylinderGeometry(0.082, 0.092, 0.022, 20), 0, 0.011, 0);
  add(new THREE.CylinderGeometry(0.066, 0.080, 0.018, 20), 0, 0.031, 0);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    add(new THREE.CylinderGeometry(0.0042, 0.0042, 0.19, 6), Math.cos(a) * 0.070, 0.133, Math.sin(a) * 0.070);
  }
  add(new THREE.TorusGeometry(0.071, 0.0036, 6, 24).rotateX(Math.PI / 2), 0, 0.128, 0);
  add(new THREE.CylinderGeometry(0.076, 0.080, 0.014, 20), 0, 0.234, 0);
  add(new THREE.CylinderGeometry(0.026, 0.078, 0.050, 20), 0, 0.266, 0);
  add(new THREE.CylinderGeometry(0.018, 0.024, 0.026, 14), 0, 0.303, 0);
  add(new THREE.SphereGeometry(0.014, 12, 8), 0, 0.320, 0);
  // Wick holder
  add(new THREE.CylinderGeometry(0.014, 0.020, 0.030, 12), 0, 0.054, 0);
  add(new THREE.CylinderGeometry(0.0024, 0.0024, 0.020, 6), 0, 0.076, 0);
  // Bail (the carrying handle), upright when hung and folded back when standing
  const bail = new THREE.TorusGeometry(0.072, 0.0032, 6, 26, Math.PI);
  if (hung) bail.scale(1, 1.75, 1).translate(0, 0.310, 0);
  else bail.scale(1, 1.05, 1).rotateX(-1.15).translate(0, 0.258, -0.006);
  parts.push(bail.toNonIndexed());
  if (hung) add(new THREE.TorusGeometry(0.014, 0.003, 6, 16), 0, 0.447, 0);
  const frame = new THREE.Mesh(mergeGeometries(parts, false),
    new THREE.MeshStandardMaterial({ color: 0x3a322b, metalness: 0.55, roughness: 0.52, envMapIntensity: 0.9 }));
  frame.castShadow = !IS_LOW_POWER;
  body.add(frame);
  parts.forEach((g) => g.dispose());

  // ---- glass ----
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffe9c8, transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0,
    emissive: 0xffa24a, emissiveIntensity: 0, depthWrite: false, side: THREE.DoubleSide,
  });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.062, 0.180, 24, 1, true), glassMat);
  glass.position.y = 0.134; glass.renderOrder = 2;
  body.add(glass);

  // ---- flame + halo ----
  const flameMat = new THREE.SpriteMaterial({ map: flameTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const flame = new THREE.Sprite(flameMat);
  flame.center.set(0.5, 0.06); flame.position.y = 0.080; flame.renderOrder = 3;
  body.add(flame);
  const haloMat = new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false });
  const halo = new THREE.Sprite(haloMat);
  halo.position.y = 0.125; halo.renderOrder = 4;
  body.add(halo);

  const light = new THREE.PointLight(0xffb066, 0, 7.5, 1.7);
  light.position.y = 0.135;
  light._lowKept = true;   // the low tier's two-accent sweep leaves this one be
  body.add(light);

  // ---- embers, let go when the flame catches ----
  const N = IS_LOW_POWER ? 14 : 30;
  const ePos = new Float32Array(N * 3), eV = [];
  for (let i = 0; i < N; i++) eV.push({ t: -1 });
  const eGeo = new THREE.BufferGeometry();
  const eAttr = new THREE.BufferAttribute(ePos, 3); eAttr.setUsage(THREE.DynamicDrawUsage);
  eGeo.setAttribute("position", eAttr);
  const eMat = new THREE.PointsMaterial({ size: 0.035, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, sizeAttenuation: true, fog: false });
  const embers = new THREE.Points(eGeo, eMat);
  embers.frustumCulled = false; embers.visible = false; embers.position.y = 0.30;
  body.add(embers);

  root.traverse((o) => { o.userData.noCollide = true; o.userData.noPick = true; });

  let shown = 0, flare = 0, wasDone = false, emberT = -1;
  // `level` 0..1 is the hold; `done` is the flame catching for good.
  function update(t, dt, level, done) {
    const d = Math.min(0.1, dt || 0.016);
    if (done && !wasDone) {
      try { window.PhobiaAudio?.object?.("lantern_lit", root.getWorldPosition(new THREE.Vector3())); } catch {}
      flare = 1; emberT = 0; embers.visible = true;
      for (const e of eV) {
        const a = Math.random() * 6.283, r = Math.random() * 0.03;
        Object.assign(e, { t: -Math.random() * 0.9, x: Math.cos(a) * r, z: Math.sin(a) * r, vx: Math.cos(a) * (0.05 + Math.random() * 0.12), vz: Math.sin(a) * (0.05 + Math.random() * 0.12), vy: 0.22 + Math.random() * 0.34, w: Math.random() * 6.283 });
      }
    }
    wasDone = !!done;
    const want = done ? 1 : atEnd ? 0 : 0.10 + 0.62 * Math.max(0, Math.min(1, level || 0));
    shown += (want - shown) * Math.min(1, d * (done ? 3.2 : 1.6));
    flare = Math.max(0, flare - d * 0.42);
    const flick = 1 + (steadyLight() ? 0.15 : 1) * (0.055 * Math.sin(t * 9.1) + 0.04 * Math.sin(t * 15.7 + 1.3) + 0.03 * Math.sin(t * 27.3 + 0.4));
    const on = shown > 0.012;
    flame.visible = halo.visible = on;
    const k = shown * flick * (1 + 0.55 * flare);
    flame.scale.set(0.030 + 0.030 * k, 0.040 + 0.092 * k, 1);
    flame.position.x = 0.003 * Math.sin(t * 3.3);
    flameMat.opacity = Math.min(1, 0.35 + shown);
    const h = 0.30 + 0.95 * k;
    halo.scale.set(h, h, 1);
    haloMat.opacity = Math.min(0.95, (0.10 + 0.62 * k) * Math.min(1, 0.5 + maxI * 0.5)) * (on ? 1 : 0);
    glassMat.emissiveIntensity = 0.55 * k;
    glassMat.opacity = 0.16 + 0.12 * k;
    light.intensity = on ? 2.6 * maxI * Math.pow(k, 1.25) : 0;
    if (hung) body.rotation.z = 0.022 * Math.sin(t * 0.9) + 0.012 * Math.sin(t * 1.7 + 0.6);
    if (emberT >= 0) {
      emberT += d;
      let alive = 0;
      for (let i = 0; i < N; i++) {
        const e = eV[i]; e.t += d;
        const a = e.t;
        if (a < 0) { ePos[i * 3 + 1] = -50; continue; }
        if (a < 3.6) alive++;
        ePos[i * 3] = e.x + e.vx * a + 0.03 * Math.sin(a * 2.2 + e.w);
        ePos[i * 3 + 1] = e.vy * a * (1 - a * 0.07);
        ePos[i * 3 + 2] = e.z + e.vz * a + 0.03 * Math.cos(a * 1.9 + e.w);
      }
      eAttr.needsUpdate = true;
      eMat.opacity = Math.max(0, 0.95 * (1 - emberT / 4.2));
      if (emberT > 4.4 || (!alive && emberT > 1)) { emberT = -1; embers.visible = false; }
    }
  }
  update(0, 0.016, 0, false);
  return { group: root, light, update };
}

export { buildLantern };
