// The Old Cellar — spiders (arachnophobia): the animal and the scene.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { IS_COARSE_POINTER, sceneQuality, texAniso } from "../renderer.js";
import { angleGap } from "../human-rig.js";
import { sceneContext } from "../scene-context.js";
import { buildCellar, warmCellar, CELLAR_ROOM, CELLAR_PIER } from "../cellar.js";
import { coatFor, _hexMix, SPIDER_COATS } from "../creature-kit.js";
import { rng, heightCanvasToNormal } from "../textures.js";
import { makeCreatureCoach } from "../coach.js";
import { active } from "../live.js";

// Live threat handoff: while a creature is loaded (spider coil/pounce, snake
// defensive display) its scene publishes the head position here each frame so
// the FP layers can read it; null outside a threat window. One shared object —
// the scenes never run concurrently.
const _threatPos = { x: 0, y: 0, z: 0 };

// ---------- The animal ----------
// Built, not loaded: the old model was a low-poly prop whose feet skated. Three
// real spiders, by proportion and marking — a long-legged house spider for the
// first trials, a wolf spider for the big fast one, a flat crab-legged huntsman
// for the wall. Lengths are in leg spans, so a kind is the same animal at any
// size; head is +z, back is +y, and the surface it stands on is y = 0.
const SPIDER_KINDS = {
  house: {
    car: [0.078, 0.046, 0.104], abd: [0.086, 0.078, 0.138], hip: 0.066, r: 0.0088, legs: [1.08, 1.0, 0.88, 1.12], F: 0.176, T: 0.172, M: 0.222,
    feet: [[0.25, 0.45], [0.42, 0.20], [0.39, -0.13], [0.28, -0.47]], tilt: 0.25, light: 0.256, hair: 0.020, bands: 0.30, eyes: "house",
  },
  wolf: {
    car: [0.118, 0.076, 0.150], abd: [0.122, 0.106, 0.178], hip: 0.082, r: 0.0142, legs: [1.02, 0.98, 0.92, 1.16], F: 0.182, T: 0.172, M: 0.210,
    feet: [[0.27, 0.43], [0.42, 0.19], [0.41, -0.12], [0.31, -0.46]], tilt: 0.30, light: 0.262, hair: 0.026, bands: 0.42, eyes: "wolf",
  },
  huntsman: {
    car: [0.122, 0.050, 0.118], abd: [0.114, 0.070, 0.158], hip: 0.046, r: 0.0138, legs: [1.06, 1.12, 0.96, 0.98], F: 0.186, T: 0.186, M: 0.214,
    feet: [[0.30, 0.42], [0.47, 0.18], [0.44, -0.11], [0.33, -0.41]], tilt: 1.02, light: 0.244, hair: 0.022, bands: 0.55, eyes: "hunts",
  },
};
const SPIDER_KIND_AT = ["house", "house", "house", "wolf", "huntsman"];

const _spSkins = new Map();
// One sheet per kind and coat: abdomen, carapace, a leg from hip to claw, and
// plain hide for the rest. Every hair is painted lying the way it grows.
function spiderSkin(kindId, coat) {
  const low = sceneQuality() === "low", key = kindId + coat.id + low;
  if (!_spSkins.has(key)) {
    const S = low ? 512 : 1024, H = S / 2, N = low ? 256 : 512, K = SPIDER_KINDS[kindId], r = rng(kindId.length * 97 + coat.id.length);
    const mk = (w) => { const c = document.createElement("canvas"); c.width = c.height = w; return c; };
    const cc = mk(S), a = cc.getContext("2d"), hc = mk(N), h = hc.getContext("2d", { willReadFrequently: true }); h.scale(N / S, N / S);
    const L0 = K.light * (0.55 + coat.lMul * 0.55), css = (l, al = 1, s = 0.75) => `hsla(${coat.h * 360},${Math.min(60, coat.s * 100 * s)}%,${Math.max(1.5, l * 100)}%,${al})`;
    a.fillStyle = css(L0); a.fillRect(0, 0, S, S); h.fillStyle = "#808080"; h.fillRect(0, 0, S, S);
    const blot = (x, y, rx, ry, l, al, rot = 0) => { a.save(); a.translate(x, y); a.rotate(rot); a.scale(rx, ry); const g = a.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, css(l, al)); g.addColorStop(0.55, css(l, al * 0.7)); g.addColorStop(1, css(l, 0)); a.fillStyle = g; a.fillRect(-1, -1, 2, 2); a.restore(); };
    const clip = (x, y, w, q, fn) => { for (const c of [a, h]) { c.save(); c.beginPath(); c.rect(x, y, w, q); c.clip(); } fn(); a.restore(); h.restore(); };
    const hairs = (n, at, lens, shade) => { for (let i = 0; i < n; i++) { const [x, y, dx, dy] = at(), l = lens * (0.5 + r()), v = L0 * (0.45 + r() * 1.5) * shade(x, y); a.strokeStyle = css(v, 0.35 + r() * 0.5); a.lineWidth = S / 1024 * (0.7 + r()); a.beginPath(); a.moveTo(x, y); a.lineTo(x + dx * l, y + dy * l); a.stroke(); h.strokeStyle = r() < 0.6 ? "rgba(225,225,225,.5)" : "rgba(30,30,30,.45)"; h.lineWidth = S / 1024 * 1.5; h.beginPath(); h.moveTo(x, y); h.lineTo(x + dx * l, y + dy * l); h.stroke(); } };
    const m = H / 2;
    // Abdomen: across = round the body (the back's midline in the middle), down = toward the spinnerets.
    clip(0, 0, H, H, () => {
      blot(0, m, H * 0.3, H * 0.9, L0 * 1.25, 0.5); blot(H, m, H * 0.3, H * 0.9, L0 * 1.25, 0.5);
      blot(m, m, H * 0.30, H * 0.62, L0 * 0.62, 0.9);
      for (let i = 0; i < 60; i++) blot(r() * H, r() * H, H * (0.01 + r() * 0.05), H * (0.01 + r() * 0.05), L0 * (0.4 + r() * 1.7), 0.35);
      if (kindId === "huntsman") {
        for (let i = 0; i < 26; i++) { const s = r() < 0.5 ? -1 : 1; blot(m + s * H * (0.03 + r() * 0.17), H * (0.12 + r() * 0.75), H * 0.018, H * 0.014, L0 * 0.25, 0.9); }
        for (const s of [-1, 1]) { blot(m + s * H * 0.07, H * 0.76, H * 0.09, H * 0.022, L0 * 0.2, 0.95, s * 0.5); blot(m + s * H * 0.05, H * 0.71, H * 0.07, H * 0.016, L0 * 2.2, 0.6, s * 0.5); }
      } else {
        const pale = L0 * (kindId === "wolf" ? 2.0 : 2.4);
        blot(m, H * 0.2, H * 0.028, H * 0.16, kindId === "wolf" ? L0 * 0.25 : pale, 0.85);
        for (const s of [-1, 1]) { blot(m + s * H * 0.05, H * 0.2, H * 0.016, H * 0.17, kindId === "wolf" ? pale : L0 * 0.3, 0.8, s * -0.12); for (let i = 0; i < 6; i++) { const y = H * (0.36 + i * 0.092), w = H * (0.085 - i * 0.009); blot(m + s * w * 0.75, y + w * 0.45, w, H * 0.013, pale, 0.85, s * 0.62); blot(m + s * w * 1.0, y + w * 0.05, w * 0.8, H * 0.02, L0 * 0.22, 0.8, s * 0.55); } }
      }
      hairs(low ? 900 : 2400, () => { const x = r() * H, y = r() * H; return [x, y, (x - m) / H * 0.5 + (r() - 0.5) * 0.35, 1]; }, S * 0.016, () => 1);
    });
    // Carapace: head at the top of the sheet.
    clip(H, 0, H, H, () => {
      const cx = H + m, hub = H * 0.56;
      if (kindId !== "huntsman") { for (const s of [-1, 1]) blot(cx + s * H * 0.12, H * 0.5, H * 0.075, H * 0.48, L0 * 0.42, 0.9); blot(cx, H * 0.5, H * 0.045, H * 0.5, L0 * (kindId === "wolf" ? 2.3 : 1.8), 0.7); }
      else { blot(cx, H * 0.4, H * 0.2, H * 0.4, L0 * 0.75, 0.6); blot(cx, H * 0.03, H * 0.3, H * 0.035, L0 * 2.6, 0.8); }
      for (let i = 0; i < 14; i++) { const an = (i / 14) * 6.28 + 0.2, l = H * (0.15 + r() * 0.12); for (const [c, st, w] of [[a, css(L0 * 0.25, 0.5), 3], [h, "rgba(20,20,20,.5)", 5]]) { c.strokeStyle = st; c.lineWidth = S / 1024 * w; c.beginPath(); c.moveTo(cx + Math.sin(an) * H * 0.02, hub + Math.cos(an) * H * 0.03); c.lineTo(cx + Math.sin(an) * l * 0.8, hub + Math.cos(an) * l); c.stroke(); } }
      h.fillStyle = "rgba(0,0,0,.8)"; h.fillRect(cx - H * 0.006, hub - H * 0.04, H * 0.012, H * 0.08); blot(cx, hub, H * 0.012, H * 0.05, L0 * 0.12, 1);
      hairs(low ? 380 : 1000, () => { const x = H + r() * H, y = r() * H, dx = x - cx, dy = y - hub, l = Math.hypot(dx, dy) || 1; return [x, y, dx / l, dy / l * 0.6 + 0.4]; }, S * 0.009, () => 1);
    });
    // Leg: along = hip to claw, down = round it (its upper side in the middle).
    clip(0, H, S * 0.75, H, () => {
      const W = S * 0.75;
      for (const [u, w, l] of [[0.02, 0.05, 0.6], [0.165, 0.045, 0.45], [0.32, 0.035, 0.3], [0.405, 0.02, 0.35], [0.52, 0.045, 0.45], [0.62, 0.025, 0.3], [0.755, 0.05, 0.5], [0.875, 0.02, 0.4], [0.965, 0.07, 0.3]]) blot(u * W, H * 1.5, w * W, H * 0.8, L0 * l, 0.55 + K.bands * 0.7);
      for (const u of [0.09, 0.245, 0.46, 0.575, 0.69, 0.82]) blot(u * W, H * 1.5, 0.035 * W, H * 0.7, L0 * 1.9, K.bands);
      hairs(low ? 900 : 2200, () => [r() * W, H + r() * H, 1, (r() - 0.5) * 0.5], S * 0.015, () => 1);
    });
    clip(S * 0.75, H, S * 0.25, H, () => { for (let i = 0; i < 20; i++) blot(S * (0.75 + r() * 0.25), H + r() * H, S * 0.05, S * 0.05, L0 * (0.4 + r()), 0.4); hairs(low ? 300 : 800, () => [S * (0.75 + r() * 0.25), H + r() * H, (r() - 0.5) * 0.5, 1], S * 0.014, () => 0.9); });
    const map = new THREE.CanvasTexture(cc), normalMap = new THREE.CanvasTexture(heightCanvasToNormal(hc, 2.4));
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = normalMap.anisotropy = texAniso();
    _spSkins.set(key, { map, normalMap, light: L0 });
  }
  const t = _spSkins.get(key);
  return { map: t.map.clone(), normalMap: t.normalMap.clone(), light: t.light };
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3(), _v6 = new THREE.Vector3();
const _m1 = new THREE.Matrix4(), _q1 = new THREE.Quaternion(), _e1 = new THREE.Euler();
const lerp = (a, b, k) => a + (b - a) * k, sat = (x) => Math.max(0, Math.min(1, x)), ease = (x) => { const k = sat(x); return k * k * (3 - 2 * k); };

// A spider: one skinned hide on a skeleton that is posed directly, a coat of
// bristles that is only drawn when it is close enough to see, and eyes. The
// legs are solved from the feet: a claw that is down stays exactly where it was
// put while the body goes over it, and is only lifted to take the next step.
class Spider {
  constructor(kindId, span, coat) {
    const K = this.K = SPIDER_KINDS[kindId], low = sceneQuality() === "low", r = rng(40 + kindId.length);
    this.span = span; this.height = (K.hip + K.abd[1] * 0.5 + 0.02) * span; this.baseY = -1;
    this.group = new THREE.Group();
    const model = this.model = new THREE.Group(); model.scale.setScalar(span); this.group.add(model);
    this.bones = []; const bone = () => { const b = new THREE.Bone(); model.add(b); this.bones.push(b); return this.bones.length - 1; };
    const skin = spiderSkin(kindId, coat), hide = [], hard = [], fuzz = { p: [], n: [], c: [], b: [] };
    const RA = [0, 0, 0.5, 0.5], RC = [0.5, 0, 0.5, 0.5], RL = [0, 0.5, 0.75, 0.5], RP = [0.75, 0.5, 0.25, 0.5];

    // ---- one closed skin from a function of (round, along) ----
    const P = new THREE.Vector3(), DU = new THREE.Vector3(), DV = new THREE.Vector3(), NN = new THREE.Vector3(), Z = new THREE.Vector3();
    const normalAt = (fn, u, v, sgn, out) => {
      const e = 0.004; fn(u + e, v, DU); fn(u - e, v, Z); DU.sub(Z);
      fn(u, Math.min(1, v + e), DV); fn(u, Math.max(0, v - e), Z); DV.sub(Z);
      out.crossVectors(DU, DV).multiplyScalar(sgn); const l = out.length(); return l > 1e-12 ? out.divideScalar(l) : null;
    };
    const skinOf = (bi, nu, nv, fn, reg, o = {}) => {
      const W = nu + 1, n = W * (nv + 1), p = new Float32Array(n * 3), q = new Float32Array(n * 3), t = new Float32Array(n * 2), I = [];
      fn(0.5, 0.5, P); fn(0, 0.5, Z); const mid = P.clone().add(Z).multiplyScalar(0.5); fn(0.5, 0.5, P);
      const sgn = normalAt(fn, 0.5, 0.5, 1, NN) && NN.dot(P.sub(mid)) < 0 ? -1 : 1;
      for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
        const u = i / nu, v = o.vs ? o.vs(j / nv) : j / nv; fn(u, v, P); P.toArray(p, k * 3);
        if (!normalAt(fn, u, Math.max(0.012, Math.min(0.988, v)), sgn, NN)) NN.set(0, 0, v < 0.5 ? 1 : -1);
        NN.toArray(q, k * 3);
        const s = o.u0 != null ? lerp(o.u0, o.u1, v) : null;
        t[k * 2] = reg[0] + reg[2] * (s != null ? s : lerp(0.01, 0.99, u)); t[k * 2 + 1] = 1 - (reg[1] + reg[3] * (s != null ? lerp(0.01, 0.99, u) : lerp(0.01, 0.99, v)));
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (sgn > 0) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(q, 3)); g.setAttribute("uv", new THREE.BufferAttribute(t, 2)); g.setIndex(I);
      hide.push([g, bi]);
      // Bristles: single thin triangles leaning the way the hair lies.
      const count = Math.round((o.hair || 0) * (low ? 0.34 : 1));
      for (let i = 0; i < count; i++) {
        const u = r(), v = o.hv0 != null ? lerp(o.hv0, 1, r()) : 0.03 + r() * 0.94; fn(u, v, P); if (!normalAt(fn, u, v, sgn, NN)) continue;
        const L = K.hair * (o.long || 1) * (r() < 0.12 ? 1.7 : 0.45 + r() * 0.7), w = (low ? 0.0013 : 0.00095) * (0.7 + r() * 0.7), lean = o.lean || 1;
        Z.set((r() - 0.5) * 0.5, (r() - 0.5) * 0.5, (o.dir || 1) * lean).add(NN).normalize();
        DU.crossVectors(Z, NN); if (DU.lengthSq() < 1e-9) DU.set(1, 0, 0); DU.normalize().multiplyScalar(w);
        P.addScaledVector(NN, -0.001);
        fuzz.p.push(P.x - DU.x, P.y - DU.y, P.z - DU.z, P.x + DU.x, P.y + DU.y, P.z + DU.z, P.x + Z.x * L, P.y + Z.y * L, P.z + Z.z * L);
        const c = Math.pow(skin.light, 2.0) * (0.35 + r() * r() * 3.2) * 0.9; for (let e = 0; e < 3; e++) { fuzz.n.push(NN.x, NN.y, NN.z); fuzz.c.push(c * 1.12, c * 0.94, c * 0.72); fuzz.b.push(bi); }
      }
    };
    const nub = (bi, x, y, z, rx, ry, rz, col, seg = 8) => { const g = new THREE.SphereGeometry(1, seg, Math.max(5, seg - 2)); g.scale(rx, ry, rz); g.translate(x, y, z); hard.push([g, bi, col]); };

    // ---- body ----
    const [cw, ch, cl] = K.car, [aw, ah, al] = K.abd;
    const B0 = this.iTrunk = bone(), B1 = this.iAbd = bone();
    const prof = (v, pts) => { let i = 1; while (i < pts.length - 1 && pts[i][0] < v) i++; const [a0, b0] = pts[i - 1], [a1, b1] = pts[i]; return lerp(b0, b1, ease((v - a0) / (a1 - a0))); };
    const wide = [[0, 0.0], [0.05, 0.42], [0.22, 0.60], [0.36, 0.70], [0.62, 1.0], [0.86, 0.74], [0.97, 0.36], [1, 0]], tall = [[0, 0.0], [0.05, 0.62], [0.22, 0.98], [0.36, 0.92], [0.56, 0.98], [0.86, 0.60], [1, 0]];
    const dome = (w, h, l, W, T, z0, flat, yc) => (u, v, out) => { const th = (u - 0.5) * 6.2832, c = Math.cos(th), a = prof(v, W), b = prof(v, T); return out.set(Math.sin(th) * w / 2 * a, (c > 0 ? c : c * flat) * h * 0.62 * b + (yc ? yc(v) : 0), z0 - v * l); };
    skinOf(B0, low ? 12 : 18, low ? 12 : 18, dome(cw, ch, cl, wide, tall, cl * 0.5, 0.55), RC, { hair: 420, dir: -1, long: 0.55 });
    const fat = [[0, 0.0], [0.05, 0.34], [0.22, 0.78], [0.52, 1.0], [0.78, 0.82], [0.94, 0.38], [1, 0]];
    skinOf(B1, low ? 14 : 22, low ? 12 : 20, dome(aw, ah, al, fat, fat, 0, 0.8, (v) => 0.010 * Math.sin(v * 3.14)), RA, { hair: 1250, dir: -1, long: 0.9 });
    for (const [x, y, s] of [[-0.007, 0, 1], [0.007, 0, 1], [-0.004, 0.006, 0.8], [0.004, 0.006, 0.8]]) skinOf(B1, 6, 3, (u, v, out) => { const an = u * 6.2832, q = 0.0042 * s * Math.sqrt(1 - v * 0.96); return out.set(x + Math.cos(an) * q, y + Math.sin(an) * q - 0.002, -al * 0.965 - v * 0.018 * s); }, RP);
    // Eyes: eight, each kind's own arrangement, wet black.
    const ez = cl * 0.5, ey = ch * 0.62, EY = {
      house: [[0.0065, 0.30, -0.004, 0.0034], [0.0165, 0.34, -0.008, 0.0036], [0.0075, 0.66, -0.009, 0.0034], [0.0195, 0.62, -0.014, 0.0036]],
      wolf: [[0.005, 0.18, -0.002, 0.0030], [0.013, 0.20, -0.004, 0.0028], [0.0125, 0.58, -0.006, 0.0082], [0.0235, 0.92, -0.026, 0.0066]],
      hunts: [[0.0065, 0.36, -0.003, 0.0044], [0.0185, 0.34, -0.007, 0.0054], [0.0095, 0.82, -0.011, 0.0032], [0.0250, 0.74, -0.014, 0.0046]],
    }[K.eyes];
    for (const [x, y, z, s] of EY) for (const sd of [-1, 1]) nub(B0, sd * x, ey * y, ez + z, s, s, s, 0x040303, low ? 7 : 10);
    // Jaws: two stout blocks with the fangs folded under them.
    this.iJaw = [-1, 1].map((sd) => {
      const b = bone(), jl = ch * 0.95, jr = cw * 0.135;
      skinOf(b, 8, 6, (u, v, out) => { const an = u * 6.2832, q = jr * prof(v, [[0, 0.6], [0.3, 1.08], [0.75, 0.86], [1, 0.12]]); return out.set(Math.cos(an) * q, -v * jl, Math.sin(an) * q + jr * 0.35 * Math.sin(v * 3)); }, RP, { hair: 60, long: 0.5, lean: 0.1 });
      const f = new THREE.CylinderGeometry(jr * 0.05, jr * 0.30, jl * 0.55, 6, 3), p = f.attributes.position; for (let i = 0; i < p.count; i++) { const k = (p.getY(i) / (jl * 0.55) + 0.5); p.setX(i, p.getX(i) - sd * k * k * jr * 1.2); }
      f.rotateZ(Math.PI); f.translate(sd * jr * 0.15, -jl * 1.08, jr * 0.35); f.computeVertexNormals(); hard.push([f, b, 0x160604]);
      return { b, x: sd * cw * 0.13, y: -ch * 0.02, z: cl * 0.44, sd };
    });
    // Feelers either side of them.
    const rod = (len, pts, bow) => (u, v, out) => { const an = (u - 0.5) * 6.2832, q = prof(v, pts); return out.set(Math.sin(an) * q * 0.92, Math.cos(an) * q + bow(v), v * len); };
    this.palps = [-1, 1].map((sd) => {
      const R = K.r * 0.74, l0 = cl * 0.50, l1 = cl * 0.62;
      const b0 = bone(); skinOf(b0, 6, 6, rod(l0, [[0, R * 0.8], [0.4, R * 1.1], [0.85, R], [1, R * 0.7]], () => 0), RL, { u0: 0.02, u1: 0.3, hair: 40, long: 0.7 });
      const b1 = bone(); skinOf(b1, 6, 8, rod(l1, [[0, R * 0.8], [0.3, R], [0.5, R * 0.75], [0.8, R * 1.05], [1, 0]], (v) => -0.004 * v), RL, { u0: 0.5, u1: 1, hair: 60, long: 0.8 });
      return { b0, b1, l0, sd, ph: r() * 6, on: r() * 2 };
    });

    // ---- legs ----
    this.legs = [];
    for (let row = 0; row < 4; row++) for (const sd of [-1, 1]) {
      const k = K.legs[row], F = K.F * k, T = K.T * k, M = K.M * k, R = K.r * (row === 2 ? 0.94 : 1), nu = low ? 6 : 8;
      const bF = bone(), bT = bone(), bM = bone();
      const hip = new THREE.Vector3(sd * cw * [0.33, 0.42, 0.42, 0.33][row], -ch * 0.10, cl * [0.27, 0.10, -0.09, -0.26][row]);
      skinOf(bF, nu, low ? 7 : 9, rod(F, [[0, R * 0.95], [0.12, R * 1.25], [0.45, R * 1.22], [0.88, R * 1.0], [0.97, R * 0.86], [1, R * 0.5]], (v) => F * 0.055 * Math.sin(v * 3.14)), RL, { u0: 0, u1: 0.33, hair: 120 });
      // Kneecap and shin on one bone: the kneecap is the short bulge at the top.
      skinOf(bT, nu, low ? 8 : 11, rod(T, [[0, R * 0.62], [0.06, R * 0.98], [0.2, R * 0.96], [0.26, R * 0.74], [0.36, R * 0.92], [0.7, R * 0.84], [0.95, R * 0.72], [1, R * 0.4]], (v) => T * 0.05 * Math.sin(Math.min(1, v * 1.6) * 3.14)), RL, { u0: 0.33, u1: 0.62, hair: 120, long: 1.05 });
      skinOf(bM, nu, low ? 8 : 11, rod(M, [[0, R * 0.55], [0.05, R * 0.70], [0.5, R * 0.58], [0.64, R * 0.5], [0.67, R * 0.42], [0.72, R * 0.52], [0.93, R * 0.44], [1, 0]], (v) => -M * 0.075 * Math.sin(Math.pow(v, 1.4) * 3.14)), RL, { u0: 0.62, u1: 1, hair: 110, long: 0.75 });
      // Hip joint: a short thick root out from under the body.
      skinOf(B0, 6, 3, (u, v, out) => { const an = u * 6.2832, q = R * lerp(1.35, 1.15, v); return out.set(hip.x * lerp(0.45, 1.06, v) + Math.cos(an) * q * 0.4, hip.y + Math.sin(an) * q, hip.z * lerp(0.7, 1.02, v) + Math.cos(an) * q); }, RP);
      const rest = new THREE.Vector3(sd * K.feet[row][0], 0, K.feet[row][1]);
      this.legs.push({ row, sd, bF, bT, bM, F, T, M, hip, rest, plant: new THREE.Vector3(), foot: rest.clone(), from: new THREE.Vector3(), t: 1, dur: 0.1, act: 0, actDur: 0, actKind: "", down: false, ph: r() * 6 });
    }

    // ---- meshes ----
    const n = this.bones.length, skel = this.skeleton = new THREE.Skeleton(this.bones, Array.from({ length: n }, () => new THREE.Matrix4()));
    const bind = (g, mat) => { const m = new THREE.SkinnedMesh(g, mat); m.bind(skel, new THREE.Matrix4()); m.frustumCulled = false; model.add(m); return m; };
    const rig = (g, bi) => { const c = g.attributes.position.count, si = new Uint16Array(c * 4), sw = new Float32Array(c * 4); for (let i = 0; i < c; i++) { si[i * 4] = bi; sw[i * 4] = 1; } g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); return g; };
    const merged = (list) => { const g = mergeGeometries(list); list.forEach((q) => q.dispose()); return g; };
    this.hide = bind(merged(hide.map(([g, b]) => rig(g, b))), new THREE.MeshStandardMaterial({ map: skin.map, normalMap: skin.normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.6, envMapIntensity: 0.28 }));
    this.hide.castShadow = this.hide.receiveShadow = true;
    const col = new THREE.Color();
    this.hard = bind(merged(hard.map(([g, b, c]) => { col.set(c); const q = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < q.length; i += 3) col.toArray(q, i); g.setAttribute("color", new THREE.BufferAttribute(q, 3)); return rig(g, b); })), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.09, envMapIntensity: 1.0 }));
    {
      const g = new THREE.BufferGeometry(), c = fuzz.b.length, si = new Uint16Array(c * 4), sw = new Float32Array(c * 4); fuzz.b.forEach((b, i) => { si[i * 4] = b; sw[i * 4] = 1; });
      g.setAttribute("position", new THREE.Float32BufferAttribute(fuzz.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(fuzz.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(fuzz.c, 3));
      g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
      this.fuzz = bind(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, envMapIntensity: 0.3 })); this.fuzz.userData.ssaoSkip = true;
    }
    // A finger is wider than a spider: the thing you tap is a little bigger.
    const pick = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.055, span * 0.46), 10, 6), new THREE.MeshBasicMaterial()); pick.visible = false; pick.position.y = this.height * 0.5; this.group.add(pick);

    this.alert = 0; this.coil = 0; this._al = 0; this._co = 0; this._rear = 0; this.rearK = 0; this._calm = 0;
    this.calm = false; this.suspend = false; this.air = false; this.still = false;
    this._vel = new THREE.Vector3(); this._prev = null; this._prevF = new THREE.Vector3(); this._yawRate = 0; this._pitch = 0; this._dy = 0; this._phase = 0;
    this._feelAt = 2 + Math.random() * 3; this._flickAt = 1.5 + Math.random() * 3; this._flickT = 0; this._drum = 0; this._drumAt = 1; this.steps = 0;
  }
  setAlert(a) { this.alert = sat(a); }
  setCoil(c) { this.coil = sat(c); }
  pounceRear(a = 1) { this.rearK = Math.max(this.rearK, a); }
  // One front leg up, testing the air.
  feel(sec = 2.2) { const L = this.legs[Math.random() < 0.5 ? 0 : 1]; if (!L.act && !this.air) { L.act = 0.0001; L.actDur = sec; L.actKind = "feel"; } }
  // One leg shaken out and put back.
  flick() { const L = this.legs[2 + Math.floor(Math.random() * 6)]; if (!L.act && !this.air) { L.act = 0.0001; L.actDur = 0.34; L.actKind = "flick"; this._flickT = 0.34; } }

  update(t, d) {
    if (this.suspend || d < 0.0004) return;
    const g = this.group, K = this.K, S = this.span; g.updateWorldMatrix(true, false);
    const inv = _m1.copy(g.matrixWorld).invert(), shrunk = g.scale.x < 0.995;
    // ---- how the body is moving, in its own frame and in spans ----
    const fwd = _v1.set(0, 0, 1).transformDirection(g.matrixWorld);
    if (!this._prev) { this._prev = g.position.clone(); this._prevF.copy(fwd); this.settle(); }
    _v2.copy(g.position).sub(this._prev).divideScalar(d); if (_v2.lengthSq() > 64) _v2.set(0, 0, 0); if (this.ride) _v2.set(0, 0, 0);
    _q1.copy(g.quaternion).invert(); _v2.applyQuaternion(_q1).divideScalar(S);
    const ax = _v2.z - this._vel.z; this._vel.lerp(_v2, Math.min(1, d * 26));
    _v3.copy(this._prevF).applyQuaternion(_q1); const yr = -Math.atan2(_v3.x, _v3.z) / d; this._yawRate = lerp(this._yawRate, Math.abs(yr) < 40 ? yr : 0, Math.min(1, d * 20));
    this._prev.copy(g.position); this._prevF.copy(fwd);
    const vx = this._vel.x, vz = this._vel.z, w = this._yawRate, sp = Math.hypot(vx, vz), pace = sp + Math.abs(w) * 0.42;

    // ---- moods ----
    this._al = lerp(this._al, this.calm ? 0 : this.alert, Math.min(1, d * 7)); this._co = lerp(this._co, this.calm ? 0 : this.coil, Math.min(1, d * 9)); this._calm = lerp(this._calm, this.calm ? 1 : 0, Math.min(1, d * 2));
    this.rearK = Math.max(0, this.rearK - d * 2.4); this._rear = lerp(this._rear, this.rearK, Math.min(1, d * 16));
    const quiet = !this.calm && !this.air && pace < 0.25 && this._co < 0.2;
    this._feelAt -= d; if (quiet && !this.still && this._feelAt < 0) { this.feel(1.4 + Math.random() * 1.8); this._feelAt = 2.5 + Math.random() * 5; }
    this._flickAt -= d; if (quiet && !this.still && this._flickAt < 0) { this.flick(); this._flickAt = 3 + Math.random() * 5; }
    this._flickT = Math.max(0, this._flickT - d);

    // ---- body ----
    this._phase += d * Math.min(14, 2.5 + sp * 2.6) * 6.2832 * (sp > 0.2 ? 0.5 : 0);
    const walk = Math.min(1, sp / 2), breath = Math.sin(t * 2.3), T = this.bones[this.iTrunk];
    this._pitch = lerp(this._pitch, Math.max(-0.16, Math.min(0.16, -ax * 0.035)), Math.min(1, d * 10));
    const dy = this._al * 0.040 - this._co * K.hip * 0.42 - this._calm * K.hip * 0.18 + walk * 0.004 * Math.sin(this._phase * 2) + breath * 0.0007 - (this.under || 0) * K.hip * 0.35;
    this._dy = lerp(this._dy, dy, Math.min(1, d * 18));
    T.position.set(walk * 0.004 * Math.sin(this._phase), K.hip + this._dy, -this._co * 0.03);
    T.quaternion.setFromEuler(_e1.set(this._pitch - this._rear * 0.62 - this._al * 0.10 + this._co * 0.08, Math.sin(this._phase) * 0.025 * walk, Math.cos(this._phase) * 0.02 * walk));
    T.updateMatrix();
    const A = this.bones[this.iAbd]; A.position.set(0, K.car[1] * 0.04, -K.car[2] * 0.44).applyMatrix4(T.matrix);
    A.quaternion.copy(T.quaternion).multiply(_q1.setFromEuler(_e1.set(0.10 + this._rear * 0.35 - this._co * 0.12, Math.max(-0.3, Math.min(0.3, -w * 0.035)), 0)));
    A.scale.setScalar(1 + breath * 0.007);

    // ---- feet ----
    const wide = 1 - this._co * 0.22 - this._al * 0.10 - this._calm * 0.10, lead = Math.min(0.09, 0.17 / Math.max(0.001, pace));
    const reach = 0.055 + 0.13 * sat(pace / 2.2), swing = Math.max(0.042, 0.17 - pace * 0.034);
    for (const L of this.legs) {
      const want = _v4.set(L.rest.x * wide, 0, L.rest.z * wide); want.x += (vx + w * L.rest.z) * lead; want.z += (vz - w * L.rest.x) * lead;
      if (this.ride) { /* on the card: it goes where the card goes */ }
      else if (this.air || shrunk) {
        // Off the ground: front legs thrown forward, the rest trailing.
        if (this.air) want.set(L.rest.x * (L.row < 2 ? 0.8 : 0.9), (L.row < 2 ? 0.17 : -0.02) + 0.02 * Math.sin(t * 20 + L.ph), L.rest.z * (L.row < 2 ? 1.05 : 1.12)); else want.set(L.rest.x, 0, L.rest.z);
        L.foot.lerp(want, Math.min(1, d * 20)); L.down = false; L.act = 0;
      } else {
        if (!L.down && L.t >= 1) { L.from.copy(L.foot); L.t = 0; L.dur = 0.05 + Math.random() * 0.03; }   // just landed
        const at = _v5.copy(L.plant).applyMatrix4(inv).divideScalar(S); at.y = 0;
        if (L.t < 1) {
          L.t += d / L.dur; const k = Math.min(1, L.t), e = ease(k);
          L.foot.lerpVectors(L.from, want, e); L.foot.y = lerp(L.from.y, 0, k) + Math.sin(k * Math.PI) * (0.030 + 0.030 * walk);
          if (L.t >= 1) { L.foot.y = 0; L.plant.copy(L.foot).multiplyScalar(S).applyMatrix4(g.matrixWorld); L.down = true; this.steps++; }
        } else if (L.act > 0) {
          L.act += d; const k = L.act / L.actDur, env = ease(Math.min(k / 0.25, (1 - k) / 0.25, 1));
          if (L.actKind === "feel") want.set(L.rest.x * 0.92 + Math.sin(t * 2.7 + L.ph) * 0.05, 0.13 + Math.sin(t * 3.9 + L.ph) * 0.045, L.rest.z + 0.05 + Math.sin(t * 2.1) * 0.035);
          else want.set(at.x * 0.93, 0.075 + Math.sin(t * 46) * 0.012, at.z * 0.93);
          L.foot.lerpVectors(at, want, env);
          if (k >= 1 || pace > 0.6) { L.act = 0; L.from.copy(L.foot); L.t = 0; L.dur = 0.09; }
        } else {
          L.foot.copy(at);
          const err = Math.hypot(at.x - want.x, at.z - want.z);
          if (err > reach) {
            const i = this.legs.indexOf(L), busy = (j) => j >= 0 && j < 8 && this.legs[j].t < 1;
            if ((!busy(i - 2) && !busy(i + 2) && !busy(i ^ 1)) || err > 0.36) { L.from.copy(at); L.t = 0; L.dur = swing * (0.9 + Math.random() * 0.2); }
          }
        }
      }
      this.solve(L, T);
    }

    // ---- jaws and feelers ----
    const open = this._rear * 0.5 + this._al * 0.12 + 0.03 * Math.max(0, Math.sin(t * 1.3)) * (1 - this._calm);
    for (const j of this.iJaw) { const b = this.bones[j.b]; b.position.set(j.x, j.y, j.z).applyMatrix4(T.matrix); b.quaternion.copy(T.quaternion).multiply(_q1.setFromEuler(_e1.set(-0.28 - open * 0.9, 0, j.sd * (0.05 + open * 0.35)))); }
    this._drumAt -= d; if (this._drumAt < 0) { this._drum = this._drum ? 0 : 1; this._drumAt = this._drum ? 0.6 + Math.random() * 1.3 : 0.8 + Math.random() * 2.6; }
    for (const p of this.palps) {
      p.on = lerp(p.on, this._drum * (1 - this._calm * 0.8) * (1 - this._co), Math.min(1, d * 6));
      const s = Math.sin(t * 13 + p.ph) * p.on, b0 = this.bones[p.b0], b1 = this.bones[p.b1];
      b0.position.set(p.sd * K.car[0] * 0.25, -K.car[1] * 0.16, K.car[2] * 0.42).applyMatrix4(T.matrix);
      b0.quaternion.copy(T.quaternion).multiply(_q1.setFromEuler(_e1.set(-0.34 + s * 0.12 - this._rear * 0.6, p.sd * 0.46, 0, "YXZ")));
      _v5.set(0, 0, p.l0).applyQuaternion(b0.quaternion); b1.position.copy(b0.position).add(_v5);
      b1.quaternion.copy(b0.quaternion).multiply(_q1.setFromEuler(_e1.set(0.98 - s * 0.26 - p.on * 0.12, -p.sd * 0.5, 0, "YXZ")));
    }
  }
  // Hip to claw through two knees, bulging up (and, for a crab-legged spider,
  // mostly sideways, so it lies as flat as the wall it is on).
  solve(L, T) {
    const H = _v1.copy(L.hip).applyMatrix4(T.matrix), c = _v2.copy(L.foot).sub(H), sum = L.F + L.T + L.M;
    let D = c.length(); c.divideScalar(D || 1); D = Math.min(D, sum * 0.985);
    const b = _v3.set(L.sd * Math.sin(this.K.tilt), Math.cos(this.K.tilt), 0); b.addScaledVector(c, -b.dot(c)).normalize();
    const be = 1.55 * Math.sqrt(Math.max(0.004, 1 - D / sum)), ax = D - L.M * Math.cos(be), ay = L.M * Math.sin(be);
    const dA = Math.max(Math.abs(L.F - L.T) + 1e-4, Math.min(L.F + L.T - 1e-5, Math.hypot(ax, ay)));
    const a1 = Math.atan2(ay, ax) + Math.acos(Math.max(-1, Math.min(1, (L.F * L.F + dA * dA - L.T * L.T) / (2 * L.F * dA))));
    const kx = Math.cos(a1) * L.F, ky = Math.sin(a1) * L.F, a2 = Math.atan2(ay - ky, ax - kx), qx = kx + Math.cos(a2) * L.T, qy = ky + Math.sin(a2) * L.T, a3 = Math.atan2(-qy, D - qx);
    this.lay(L.bF, H, c, b, 0, 0, a1); this.lay(L.bT, H, c, b, kx, ky, a2); this.lay(L.bM, H, c, b, qx, qy, a3);
  }
  lay(i, H, c, b, x, y, a) {
    const o = this.bones[i], z = _v4.copy(c).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)), up = _v5.copy(c).multiplyScalar(-Math.sin(a)).addScaledVector(b, Math.cos(a));
    o.position.copy(H).addScaledVector(c, x).addScaledVector(b, y);
    o.quaternion.setFromRotationMatrix(_m2.makeBasis(_v6.crossVectors(up, z), up, z));
  }
  // Every foot down where it belongs, now (mount, or put somewhere new).
  settle() { this.group.updateWorldMatrix(true, false); for (const L of this.legs) { L.foot.copy(L.rest); L.t = 1; L.act = 0; L.down = true; L.plant.copy(L.rest).multiplyScalar(this.span).applyMatrix4(this.group.matrixWorld); } }
  dispose() { this.group.traverse((o) => { if (o.isSkinnedMesh || o.isMesh) { o.geometry.dispose(); for (const k of ["map", "normalMap"]) if (o.material[k]) o.material[k].dispose(); o.material.dispose(); } }); this.skeleton.dispose(); if (this.group.parent) this.group.parent.remove(this.group); }
  // How many pixels it covers decides whether the bristles are worth drawing.
  lod(px) { this.fuzz.visible = px > 90; }
}
const _m2 = new THREE.Matrix4();

// Wall pose for a spider on a face whose outward normal is world +z: local up
// (+y, its back) → +z, local forward (+z, head) → +y, local +x → −x.
const SPIDER_WALL_Q = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)));
// ---------- Spiders ----------
// Spider temperaments. Bounded the same way the dog's are, and the same fields
// are off limits: guardDist, inZoneDist, fearMul, approachBias, skitterSpeed and
// every pounce parameter ARE the rung's threat level.
const SPIDER_TEMPERAMENTS = [
  { id: "settled",  startMul: 1.25, cadenceMul: 1.22, roamMul: 0.75, settleMul: 0.86 },
  { id: "restless", startMul: 0.85, cadenceMul: 0.86, roamMul: 1.22, settleMul: 1.06 },
  { id: "wary",     startMul: 1.10, cadenceMul: 1.05, roamMul: 0.88, settleMul: 0.94 },
  { id: "busy",     startMul: 0.92, cadenceMul: 0.94, roamMul: 1.10, settleMul: 1.00 },
];

function setupSpiders(scene, camera, level, levelIdx, ctx) {
  const size = level.size;
  const intensity = level.intensity || "calm";
  const baseB = level.behavior || {};
  const V = ctx || sceneContext("spiders", levelIdx, false);
  const temper = V.pick(SPIDER_TEMPERAMENTS);
  const B = (() => {
    const b = Object.assign({}, baseB);
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    if (b.firstSkitterAt != null) b.firstSkitterAt = clamp(b.firstSkitterAt * temper.startMul, 1.5, 14);
    if (Array.isArray(b.skitterEvery)) b.skitterEvery = b.skitterEvery.map(x => x * temper.cadenceMul);
    if (b.homeRadius != null) b.homeRadius = clamp(b.homeRadius * temper.roamMul, 0.35, 3.4);
    if (b.settleAfter != null) b.settleAfter = clamp(b.settleAfter / temper.settleMul, 25, 70);
    return b;
  })();
  const rung = Math.max(0, Math.min(4, levelIdx || 0));
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const sceneTimers = [];

  // ---- Per-rung cellar MOOD ----
  // The first visit has daylight: a low sun through the filthy window, falling
  // right where the spider sits. After that it is the bulb, tireder each time,
  // hung past the spider so it is lit from behind and the side: its legs catch
  // the edge of the light and its shadow comes toward you. The dark is in the
  // corners; what you came to look at can always be seen.
  const MOODS = [
    { bg: 0x0d0c0a, fog: 0.035, fromWindow: true, bulbC: 0xffb870, bulbE: 0.9, spotI: 3.5, pointI: 1.36, fillC: 0xb4bfc6, groundC: 0x8f8170, fillI: 1.2, day: 0xf1e4cb, dayI: 1.0, sky: ["#cfc6ac", "#efe7d2"], paneI: 1.5 },
    { bg: 0x0b0a09, fog: 0.05, bulbC: 0xffca94, bulbE: 2.4, spotI: 10.03, pointI: 1.05, fillC: 0x93a1ab, groundC: 0x8c7d6a, fillI: 0.78, day: 0xb9c2c6, dayI: 0.55, sky: ["#8d9594", "#b9bdb6"], paneI: 0.8 },
    { bg: 0x0a0908, fog: 0.06, bulbC: 0xffc58c, bulbE: 2.2, spotI: 10.62, pointI: 0.99, fillC: 0x8093a3, groundC: 0x877867, fillI: 0.68, day: 0x8ea0b4, dayI: 0.34, sky: ["#5b6878", "#8c8a86"], paneI: 0.5 },
    { bg: 0x080807, fog: 0.07, bulbC: 0xffbe82, bulbE: 2.0, spotI: 11.21, pointI: 0.93, fillC: 0x70859a, groundC: 0x806f5f, fillI: 0.58, day: 0x6f86a8, dayI: 0.2, sky: ["#2b3546", "#4b5566"], paneI: 0.3 },
    { bg: 0x070707, fog: 0.08, bulbC: 0xffb97c, bulbE: 1.9, spotI: 8.26, pointI: 0.84, fillC: 0x667b92, groundC: 0x786a5d, fillI: 0.5, day: 0x5f78a0, dayI: 0.16, sky: ["#1b2433", "#333e50"], paneI: 0.2 },
  ];
  // In the kitchen (V.room: ../kitchen.js) it is day on every trial, and the
  // room says how. Everything after this is the same spider and the same rules.
  const R = V.room || null;
  const baseMood = MOODS[rung];
  // Between visits it's the bulb that changes: a swapped or dustier one. Kept
  // narrow, so the rung's own ramp still reads through it.
  const bulbK = V.range(0.93, 1.07);
  const mood = R ? R.moodFor(V, rung) : Object.assign({}, baseMood, {
    bulbC: _hexMix(baseMood.bulbC, V.rng() < 0.5 ? 0xffd8a4 : 0xffba78, V.range(0.1, 0.4)),
    spotI: baseMood.spotI * bulbK, pointI: baseMood.pointI * bulbK,
    fillI: baseMood.fillI * V.range(0.94, 1.08),
    dayI: baseMood.dayI * V.range(0.86, 1.12),
  });
  scene.background = new THREE.Color(mood.bg);
  // Not weather: the dust that hangs in still air. It takes the far wall.
  scene.fog = new THREE.FogExp2(mood.bg, mood.fog);
  const _coolKey = new THREE.Color(0x8fa4bd);
  let _fearGrade = 0;

  // Reset the shared engagement accumulator + set honest per-rung credit
  // thresholds so full credit is reachable on the gentle rungs (proximity
  // alone caps low). setScene resets these to 30/10 for every scene.
  if (window.PhobiaFear) {
    window.PhobiaFear._duration = 0;
    if (window.PhobiaFear.setCreditThresholds) {
      if (intensity === "calm") window.PhobiaFear.setCreditThresholds(18, 6);
      else if (intensity === "alert") window.PhobiaFear.setCreditThresholds(26, 9);
      // apex keeps 30/10 defaults
    }
  }

  // (The cellar's bed, its drips and pipes and the ring of its stone come from
  // the realm's palette — PhobiaAudio.startEnvironment — with the trial's audio.)

  // The spider, at a REAL spider's size: a house spider, a bigger one, one
  // bigger still, a wolf spider, and a hand-wide huntsman on the wall at eye
  // level (8–26 cm across the legs). Exposure to a monster doesn't carry over to
  // the animal in your bathroom. Hold Z (or hold 🔍) to look closer.
  const SP_SPAN = [0.08, 0.12, 0.16, 0.21, 0.26][rung];
  const SP_Z = [-2.2, -1.2, -0.6, -0.1, 0][rung];            // floor rungs: where it sits (you start at z 4)
  const spiderSpan = SP_SPAN;                                // leg span, m
  const spiderCtrl = new Spider(SPIDER_KIND_AT[rung], spiderSpan, coatFor("spider", SPIDER_COATS));
  const spider = spiderCtrl.group;
  const onWall = !!B.onWall;
  const PIER = R ? R.PIER : CELLAR_PIER, ROOM = R ? R.ROOM : CELLAR_ROOM, SET = R ? R.SET : null;
  if (onWall) {
    // Flat on the pier's front face at eye level: belly to the limewash, back
    // to the viewer, head up. The arch bricks stand 3 mm proud of that face.
    spider.position.set(PIER.x, -1 + (B.wallEyeY ?? 0.5) + 1.0, PIER.z + 0.003);
    spider.quaternion.copy(SPIDER_WALL_Q);
  } else {
    // Somewhere else on the floor each visit. Radial distance still belongs to
    // the rung; only the lateral placement and a small depth jitter move. The
    // first trial's spot is under the wide arch, so it keeps left of the pier.
    spider.position.set(V.range(-1.0, rung === 0 ? 0.2 : 1.0), -1, SP_Z + V.range(-0.3, 0.3));
  }
  const homeAnchor = { x: spider.position.x, z: spider.position.z };

  // ---- The room ----
  // The lantern stands just past the spider's home, a little to the left of
  // the line you walk in on: in frame at the hold, never in front of it. (On
  // the right, a phone's coach card covers it.)
  const stand = onWall
    ? { kind: "keg", x: PIER.x - 0.27, z: PIER.z + 0.24 }
    : { kind: "crate", x: homeAnchor.x - (rung === 0 ? 0.58 + (homeAnchor.x + 1.475) * 0.3 : 0.4), z: homeAnchor.z - Math.max(0.78, Math.min(1.05, (B.homeRadius ?? 0.3) + 0.42)), ry: V.range(-0.35, 0.35) };
  // The bulb hangs behind the spider and to its side, so the light rakes the
  // stone toward you; at the pier it comes across the wall from the left.
  const lampAt = onWall
    ? { x: -0.55, y: 1.0, z: -1.95, tx: PIER.x, ty: 0.4, tz: PIER.z }
    : { x: homeAnchor.x + 1.0, y: 1.0, z: homeAnchor.z - 0.8, tx: homeAnchor.x - 0.05, ty: -1, tz: homeAnchor.z + 0.15 };
  // From the third trial on there is something for it to run under.
  const cover = rung === 2 || rung === 3
    ? { x: homeAnchor.x + 0.62, z: homeAnchor.z - 0.10 + V.range(-0.08, 0.08), ry: V.range(-0.35, 0.35) } : null;
  const cellar = (R ? R.build : buildCellar)({ mood, rung, camera, lamp: lampAt, home: onWall ? null : homeAnchor, stand, cover, beam: rung === 0 ? { x: homeAnchor.x + 0.42, z: homeAnchor.z + 0.42 } : null, seed: V.seed });
  scene.add(cellar.group);
  // Less of everything that scurries, dips or swings.
  const calmMotion = (() => { try { return localStorage.getItem("fobia.reducedMotion") === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } })();
  cellar.onBrush = (x, y, z) => {
    const A = window.PhobiaAudio;
    if (A && A.webPluck) try { A.webPluck({ x, y, z }, { intensity: 0.3 }); } catch {}
    if (window.PhobiaFX && window.PhobiaFX.haptic) try { window.PhobiaFX.haptic(12); } catch {}
  };
  const lightBase = { spotI: mood.spotI, pointI: mood.pointI, bulbC: new THREE.Color(mood.bulbC), keyC: new THREE.Color(mood.fromWindow ? mood.day : mood.bulbC), fillI: mood.fillI };
  let lampTuned = false;
  // Its feet stay out of the crates: push a point clear of every solid thing
  // that reaches the floor.
  function keepClear(p, r) {
    for (const b of cellar.solids) {
      if (p.x < b.x0 - r || p.x > b.x1 + r || p.z < b.z0 - r || p.z > b.z1 + r) continue;
      const l = p.x - (b.x0 - r), rt = b.x1 + r - p.x, f = p.z - (b.z0 - r), n = b.z1 + r - p.z, m = Math.min(l, rt, f, n);
      if (m === n) p.z = b.z1 + r; else if (m === l) p.x = b.x0 - r; else if (m === rt) p.x = b.x1 + r; else p.z = b.z0 - r;
    }
  }
  // The mood this visit rolled is named in the coach card's footer (below).
  let moodChipOff = null;
  let spZoomHeld = false;
  spider.userData.ctrl = spiderCtrl;   // observability for scene-verification hooks
  spider.userData.parts = { model: spiderCtrl.model, height: spiderCtrl.height, span: spiderSpan };
  spider.userData.ready = true;
  scene.add(spider);

  // Camera framing (eye = groundY+1.62; mount overrides initialPos.y).
  camera.fov = 55;
  camera.updateProjectionMatrix();
  const spiderPitch = onWall
    ? 0
    : Math.atan2(-1.3, 4.0 - SP_Z);
  // On the wall rung you stay on the spider's side of the pier: through the
  // side arch you could stand behind the masonry, never see it, and still
  // count as "with the spider".
  // (The kitchen is all yours: there are things to do past the spider.)
  const LIFE = cellar.life || null, DOOR_Z = ROOM.z0 + 0.30;
  const minZ = onWall ? PIER.z + 0.3 : LIFE ? DOOR_Z : SP_Z - 0.2;

  // ---- Skitter state (the arachnophobic apex) ----
  // Instead of a timid 0.5 m crawl-and-retreat, the spider darts TOWARD you in
  // erratic stop-start bursts — fast, with a sideways jag and a dead-still
  // freeze between — and can come right up to your feet. Your agency: contain
  // it under the jar, or simply back away (the scene is walkable). Speed and
  // frequency scale with the rung's `size`.
  let skitterState = "lurking";       // lurking | skittering | pausing
  let skitterT = 0;
  let nextSkitter = 2.5 + Math.random() * 2.5;
  let skitterDur = 0.3;
  let skitterDir = { x: 0, z: 1 };
  let skitterTargetYaw = 0;           // heading goal — turned toward, never snapped
  let skitterSpeedMul = 1;            // 1 = full dart, ~0.3 = idle micro-shuffle
  let microShuffleAt = 1.5 + Math.random() * 2.0;
  let dartClock = 0;                  // time since the last full dart (shuffles don't reset it)
  let pauseDur = 0.6;                 // this pause's length, rolled at entry
  let wallSpin = 0;                   // wall rung: heading spin about the wall normal
  let recoilTgt = null;               // where this recoil is heading (fixed at entry)
  let wallDetach = 0;                 // wall rung: 0 flat on the face, 1 turned to the player mid-leap
  let turnTo = null, turnWait = 1;    // at rest it turns in one go, then sits again
  let hideAt = 13 + Math.random() * 6, hideDur = 2;   // third and fourth trials: when it next runs under the board
  let leaving = false;                // on its way out from under it
  const inCover = () => skitterState === "toCover" || skitterState === "hidden" || leaving;
  // The way out from under the board, `r` clear of it — null when it is clear.
  // It only ever goes under to hide: left to stop there it was a spider you
  // couldn't see, and the glass came down through the planks to cover it.
  const boardC = cover ? Math.cos(cover.ry) : 1, boardS = cover ? Math.sin(cover.ry) : 0, BOARD_CLEAR = 0.17;
  function boardPush(p, r) {
    if (!cover) return null;
    const dx = p.x - cover.x, dz = p.z - cover.z, lx = dx * boardC - dz * boardS, lz = dx * boardS + dz * boardC;
    const a = lx + 0.34 + r, b = 0.44 + r - lx, f = lz + 0.35 + r, n = 0.13 + r - lz, m = Math.min(a, b, f, n);
    if (m <= 0) return null;
    const ox = m === a ? -m : m === b ? m : 0, oz = ox ? 0 : m === n ? m : -m;
    return { x: ox * boardC + oz * boardS, z: -ox * boardS + oz * boardC };
  }
  // Which side it comes out: the one nearest home, unless you're standing there.
  function boardExit(px, pz) {
    let best = null, bs = Infinity;
    for (const [lx, lz] of [[-0.56, 0.02], [0.05, 0.35], [0.66, -0.05]]) {
      const x = cover.x + lx * boardC + lz * boardS, z = cover.z - lx * boardS + lz * boardC;
      const q = Math.hypot(x - homeAnchor.x, z - homeAnchor.z) + (Math.hypot(x - px, z - pz) < GUARD + 0.15 ? 3 : 0);
      if (q < bs) { bs = q; best = { x, z }; }
    }
    return best;
  }
  let hopX = 0, hopY = 0, hopZ = 0, coilLandY = 0, stillUntil = 0, dipAt = 9 + Math.random() * 8;
  // The safety line a leaping spider leaves behind it: it's what brings the
  // big one back to the wall.
  let dragline = null;
  if (onWall) {
    dragline = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x8f8574, transparent: true, opacity: 0.55 }));
    dragline.frustumCulled = false; dragline.visible = false; dragline.userData.noPick = dragline.userData.noCollide = true;
    scene.add(dragline);
  }
  const _spWallQ = new THREE.Quaternion(), _spFaceQ = new THREE.Quaternion();
  const _spWallAxis = new THREE.Vector3(0, 0, 1), _spYAxis = new THREE.Vector3(0, 1, 0);
  let spPrevPlayer = null, spApproachSpeed = 0, startleCd = 0;  // player's radial rush (m/s)
  let spiderControls = null;
  let scriptedGesture = null;   // overrides the default "rest" gesture briefly
  let scriptedGestureUntil = 0;
  // ---- Pounce machine (coil→pounce→recoil), rungs with B.pounce only ----
  let pounceState = "idle";     // idle | coiling | pouncing | recoiling
  let pounceT = 0;
  let elapsed = 0;              // scene clock
  let nextPounceAt = B.firstPounceAt ?? Infinity;
  let spHoldDoneAt = null;   // when the hold completed (rung 4's open jump star keeps it lively a while)
  let spPouncesAfterHold = 0;
  let coilStartDist = 0, thisCoil = 0.9, pounceFired = false, recoilTicked = false;
  // Where the spider crouched (the jump's "stay put" is measured from it).
  let coilSX = 0, coilSZ = 0;
  // Grounding (Esc) is the player's panic stop: no coil, pounce or dart
  // while it runs, nor for a short grace after (it used to wind up and
  // jump at someone doing the breathing exercise). Coils also never start
  // in the first seconds after the cellar mounts.
  let spCalmUntil = 0;
  const SP_GROUND_GRACE = 3.0, SP_COIL_EARLIEST = 6.0;
  let heldCycles = 0, retreatPraised = false, holdPraised = false;
  let completionBeatDone = false;
  let arousalFloor = 0, engageDur = 0;
  // ---- Creature readout (the dog's trust-hud pattern) ----
  // The coil-pounce machine was fully built and fully invisible: the player
  // had no way to know a dart was relocation, a crouch was their own approach
  // speed, or a hop was already over. Reading the animal is the transferable
  // skill — the readout teaches it in plain language.
  // The old one-line readout card is retired: the coach (below) asks the
  // player to read the spider instead of telling them, which is the skill.
  let spHudEl = null, spHudPhrase = "", spHudDwell = 0;
  function spiderPhrase() {
    // The readout used to keep describing a spider that had been carried out
    // ("Still. Spiders spend most of their lives…") for the rest of the rung.
    if (spiderReleased) return t("sp.gone", "Gone — carried outside. The room is just a room again.");
    if (jarPhase === "held" || jarPhase === "carrying" || (jarPhase === "lifting" && jar && !jar.userData.staleMiss)) return t("sp.jarred", "Under the glass. Contained, and calm.");
    if (pounceState === "coiling")   return t("sp.coiling", "It crouched — it's winding up. Hold still, or give it a step.");
    if (pounceState === "pouncing")  return t("sp.pouncing", "A hop — startle, not attack. It's already over.");
    if (pounceState === "recoiling") return t("sp.recoiling", "Retreating. It wants distance more than you do.");
    if (skitterState === "skittering") return t("sp.skitter", "Moving — relocating, not approaching. Darting is how small things stay alive.");
    if (skitterState === "pausing")  return t("sp.pausing", "Paused mid-run. It re-reads the room between bursts.");
    return t("sp.still", "Still. Spiders spend most of their lives exactly like this.");
  }
  const GUARD = B.guardDist ?? 0.35;
  // How close a jump may land (XZ from your eye on the floor rungs, 3D on the
  // wall): short of your shoes, and short of your face.
  const LENS_FLOOR = onWall ? 0.5 : 0.42;
  // Clearances sized to the animal (half its leg span is 0.45–0.85 m here):
  // the player collider, how close a dart may end, and how near a wall the
  // body may go, so the legs don't pass through feet, walls or the jar.
  const spHalfSpan = spiderSpan / 2;
  const spObstR = Math.max(0.26, spiderSpan * 0.3);   // your feet never land on it
  const spWallGap = Math.max(0.12, spHalfSpan * 0.85);
  // Jar big enough to hold what it catches: the 0.40 m rim was narrower than
  // every rung's half-span, so legs poked through the glass while "contained".
  // (A drinking glass, now the spider is spider-sized.)
  const jarScale = Math.max(0.16, (spHalfSpan + 0.035) / 0.42);

  // ----- Glass jar (humane catch) -----
  // The user can lower a real glass jar over the spider. The spider stays
  // calm inside it (no panic-fighting) until YOU lift the glass again — the
  // second press of 🫙 (or a click on the glass). Lifting it, and staying
  // there with the spider free again, is the skill; the glass alone is a
  // shield. Carrying it outside is offered only once the trial is held: a
  // spider removed before then would be the trial ending on an escape.
  // Clicking the floor near the spider also lowers the jar there.
  let jarMode = false;
  let jar = null;
  // Set once the spider has been jarred and carried outside. It is parked at
  // y = −50, but its x/z stayed live in the obstacle list, the fear inputs,
  // the hints and the jar button — an invisible 0.6 m collider at the room's
  // origin and a fear trace still tracking "the spider" after it had gone.
  let spiderReleased = false;
  let jarPhase = "idle"; // idle | falling | held | lifting | carrying | freeing (the last two: the kitchen, out to the garden)
  let jarLifeT = 0;
  // Glass down over it: the spider is contained, and that is a shield, not
  // the exposure. The hold, the settle and "finished" all used to run on with
  // it under the glass (a 0.4 m nudge kept you "in zone"), so a player could
  // complete every rung, the wall included, without ever facing it free.
  const spContained = () => jarPhase === "held" && !!jar && !jar.userData.staleMiss;
  // Under the glass it doesn't count as facing it, but the glass's second step
  // (look closer, lift, carry out) is still to do: its button stays up.
  const glassWhen = () => spContained() || spCoach.engaged;
  let spHeldFear = 0;   // the scene's intensity when the glass came down — held there until it lifts
  // Release (carry outside) only after the hold — and on the glass rung only
  // once its own star is in (until then the second press just lifts it).
  // And not before the dare has been offered: carried out in the seconds
  // between the hold and the offer, the spider was gone and the coach then
  // asked for exactly that. A dare that needs it here keeps it until it's done.
  const canRelease = () => {
    if (!window.__rungHoldComplete || spCoach.goalOpen("glassLift")) return false;
    const st = spCoach.dareState;
    return st === "none" || st === "done" || (st === "open" && spDare.id === "carryOut");
  };
  function liftJar() {
    if (!jar || jarPhase !== "held") return false;
    jar.userData.release = canRelease();
    jarPhase = "lifting"; jarLifeT = 0;
    if (jar.userData.release) {
      if (LIFE) { if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sk.carry", "You've got it. Walk it to the garden door.")); }
      else {
        if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.s.released", "Released outside. You did that calmly."));
        spCoach.note("release");
      }
      if (window.PhobiaFear) window.PhobiaFear.pulseEvent(0.15);
    }
    return true;
  }
  function syncJarLabel() {
    const lb = document.querySelector('.scene-cmd-bar[data-scene="spiders"] [data-cmd="jar"] .cmd-label');
    if (!lb) return;
    const want = jarPhase === "carrying" ? window.t("sk.toDoor", "To the garden door")
      : jarPhase === "held" && jar && !jar.userData.staleMiss
      ? (canRelease() ? window.t("cmd.sp.jarOut", "Carry it out") : window.t("cmd.sp.jarLift", "Lift the glass"))
      : window.t("cmd.sp.jar2", "Lower the glass");
    if (lb.textContent !== want) lb.textContent = want;
  }
  const JAR_Y = Math.max(0.2, Math.min(0.5, jarScale * 1.1));   // 17–42 cm tall
  let jarBend = 0, jarBent = false;
  const _jarPalm = new THREE.Vector3(), _jarMid = new THREE.Vector3();
  const JAR_ARM = 1.12;   // near enough to hold it (bending down to it)
  function buildJar() {
    const g = new THREE.Group();
    // Glass is what it does at its edges: almost nothing where you look
    // straight through it, brighter where the wall turns away from you. (The
    // rims used to be solid white rings, like a drawing of a glass.)
    const glassMat = (lo, hi, k) => {
      const m = new THREE.MeshStandardMaterial({ color: 0x8fa39c, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.09, envMapIntensity: 0.22 });
      m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `float gE = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), ${k.toFixed(1)}); diffuseColor.a = mix(${lo.toFixed(3)}, ${hi.toFixed(3)}, gE); diffuseColor.a = max(diffuseColor.a, min(0.5, dot(reflectedLight.directSpecular, vec3(0.25)))); outgoingLight = min(outgoingLight, vec3(0.85));
#include <opaque_fragment>`); };
      m.customProgramCacheKey = () => "glass" + lo + hi + k;
      return m;
    };
    // A tumbler: heavy base (up here, it's upside down), thin lip, a bubble-thin
    // wall with a second skin inside it.
    const P = (a) => a.map(([r, y]) => new THREE.Vector2(r, y));
    g.add(new THREE.Mesh(new THREE.LatheGeometry(P([[0.400, 0.004], [0.408, 0], [0.416, 0.004], [0.418, 0.02], [0.450, 0.80], [0.444, 0.84], [0.42, 0.85], [0, 0.85]]), 48), glassMat(0.03, 0.42, 2.6)));
    g.add(new THREE.Mesh(new THREE.LatheGeometry(P([[0.400, 0.004], [0.426, 0.70], [0.40, 0.755], [0, 0.765]]), 48), glassMat(0.02, 0.26, 2.2)));
    // The card you slide under it to carry it out.
    const card = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.008, 1.0), new THREE.MeshStandardMaterial({ color: 0x6d6450, roughness: 0.95, envMapIntensity: 0.15 }));
    card.position.y = 0.002; card.visible = false; card.castShadow = true; g.userData.card = card; g.add(card);
    // Wider, not longer: the spider is flat, so only the rim has to grow. A
    // uniform scale made the apex rung's jar 1.9 m long, its glass end 0.7 m
    // from your eye — the whole view washed out through it.
    // ...and no taller than a glass: the height stayed at 0.85 m, so a 3 cm
    // house spider got a waist-high pillar and the wall rung a tube reaching
    // 0.85 m out of the wall toward your face.
    g.scale.set(jarScale, JAR_Y, jarScale);
    g.traverse((o) => { o.renderOrder = 5; });   // after the floor's own decals, or they paint over it
    return g;
  }
  // Where the jar starts and rests. Floor rungs: open end down, lowered from
  // just under the ceiling (it used to start at y = 4, 2.4 m above the 1.6 m
  // ceiling, and lift out through it too). Wall rung: laid on its side, open
  // end toward the pillar, pressed flat against the face over the spider — an
  // upright jar there stood half inside the masonry and covered only the top
  // half of the spider.
  const JAR_H = 0.85 * JAR_Y;
  const jarGrip = new THREE.Vector3();
  const jarNormal = new THREE.Vector3();
  function jarRest() {
    if (onWall) return { x: spider.position.x, y: spider.position.y, z: PIER.z + 0.004 };
    return { x: spider.position.x, y: -0.992, z: spider.position.z };
  }
  function placeJar(rest, k) {   // k: 0 = start (away), 1 = seated
    const e = 1 - Math.pow(1 - k, 2);
    if (onWall) {
      jar.rotation.set(Math.PI / 2, 0, 0);    // local +y (open → closed) → world +z
      jar.position.set(rest.x, rest.y, rest.z + (1 - e) * 1.2);
    } else {
      const yStart = Math.min(ROOM.ceilY - JAR_H - 0.03, rest.y + 0.60);
      jar.rotation.set(0, 0, 0);
      jar.position.set(rest.x, yStart + (rest.y - yStart) * e, rest.z);
    }
  }
  function dropJarAt(x, z) {
    if (jarPhase !== "idle") return false;
    // Nothing to put a glass over while it's under the board.
    if (inCover()) {
      if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.s.moved", "It moved — try again when it settles."));
      jarMode = false; return false;
    }
    if (skitterState === "skittering") { skitterState = "lurking"; skitterT = 0; }
    // A catch mid-pounce MISSES (the spider has left its spot) — timing the
    // jar between pounces is the skill, parallel to the dog's coil-cancel.
    const staleMiss = pounceState === "pouncing";
    if (!jar) { jar = buildJar(); scene.add(jar); }
    jar.userData.staleMiss = staleMiss;
    // On the wall rung the spider is at eye level (y≈0.5), so the jar must come
    // to REST at the spider's height and press it against the wall — dropping to
    // the floor "caught" a spider a metre and a half above the empty glass.
    const rest = jarRest();
    if (!onWall) { rest.x = x; rest.z = z; }
    jar.userData.rest = rest;
    placeJar(rest, 0);
    { const me = active && active.controls && active.controls.position; jar.userData.inHand = !!me && Math.hypot(jar.position.x - me.x, jar.position.z - me.z) < JAR_ARM; }
    jarPhase = "falling";
    jarLifeT = 0;
    // The intensity as the glass comes down (before its own startle): held there
    // while the spider is contained.
    spHeldFear = spCoach.alarm;
    // The spider sees it coming: up on its back legs before the glass lands.
    if (spider.position.y > -10) {
      spiderCtrl.pounceRear(0.7);
      const A = window.PhobiaAudio;
      if (A && A.chitinTik) try { A.chitinTik({ x: spider.position.x, y: spider.position.y, z: spider.position.z }, { intensity: 0.6 }); } catch {}
      if (window.PhobiaFear) window.PhobiaFear.pulseEvent(0.25);
    }
    return true;
  }
  // Carried out: the card goes under, and glass, card and spider come up
  // together and away past your side. (It used to shrink to nothing.)
  const carry = { jp: new THREE.Vector3(), jq: new THREE.Quaternion(), rp: new THREE.Vector3(), rq: new THREE.Quaternion(), to: new THREE.Vector3() };
  function beginCarry() {
    carry.jp.copy(jar.position); carry.jq.copy(jar.quaternion);
    const inv = carry.jq.clone().invert();
    carry.rp.copy(spider.position).sub(jar.position).applyQuaternion(inv); carry.rq.copy(inv).multiply(spider.quaternion);
    jar.userData.card.visible = true; spiderCtrl.ride = true;
  }
  function carryStep(k) {
    const c = spiderControls, up = clamp01((k - 0.24) / 0.76), e = up * up * (3 - 2 * up);
    jar.userData.card.position.x = -1.25 * (1 - Math.min(1, k / 0.24));
    // In the kitchen you hold it out in front of you, low, and walk with it.
    if (c && LIFE) { const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw); carry.to.set(c.position.x + cy * 0.10 - sy * 0.60, c.position.y - 0.26 - JAR_H, c.position.z - sy * 0.10 - cy * 0.60); }
    else if (c) { const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw); carry.to.set(c.position.x + cy * 0.34 + sy * 0.30, -0.42, c.position.z - sy * 0.34 + cy * 0.30); } else carry.to.copy(carry.jp).setY(0.2);
    jar.position.lerpVectors(carry.jp, carry.to, e); jar.position.y += Math.sin(e * Math.PI) * 0.12;
    jar.quaternion.copy(carry.jq).slerp(_spWallQ.identity(), e);
    spider.position.copy(carry.rp).applyQuaternion(jar.quaternion).add(jar.position);
    spider.quaternion.copy(jar.quaternion).multiply(carry.rq);
  }

  // ----- The kitchen's own things to do (kitchen-life.js) -----
  // One button for all of them: the day's job, what spiders leave about, and
  // the garden door with a glass in your hands.
  let doOffer = null, noteT = 0, hintAt = 9, hinted = false, freeT = 0;
  const caption = (s) => { if (window.PhobiaVoice) window.PhobiaVoice.speak(s); };
  const doorGap = (P) => Math.hypot(P.x - LIFE.atDoor.x, P.z - LIFE.atDoor.z);
  function noteDown(id) { const N = window.SpiderNotes; if (N && N.add(id)) { caption(N.line(id)); if (window.PhobiaFX && window.PhobiaFX.haptic) try { window.PhobiaFX.haptic(12); } catch {} } }
  function pressDo() {
    const c = spiderControls; if (!LIFE || !c || !doOffer) return;
    if (jarPhase === "carrying") {
      if (doorGap(c.position) < 1.25) { LIFE.openDoor(); jarPhase = "freeing"; freeT = 0; carry.jp.copy(jar.position); }
      else { const y = Math.atan2(-(LIFE.atDoor.x - c.position.x), -(LIFE.atDoor.z - c.position.z)); if (c._lookTo) c._lookTo(c.yaw + Math.atan2(Math.sin(y - c.yaw), Math.cos(y - c.yaw)), -0.1); }
      setDo(null); return;
    }
    const r = LIFE.press(); setDo(null); if (!r) return;
    if (r.note) { const N = window.SpiderNotes; if (N) { N.add(r.note); caption(N.line(r.note)); } }
    if (r.job) { if (window.SpiderNotes) window.SpiderNotes.jobDone(rung); sayJob(); }
  }
  const JOB_DONE = [["sk.j0", "Breakfast's ready. You made it with a spider in the room."], ["sk.j1", "First batch in, and one for you. The spider had none."], ["sk.j2", "All hung up. You bent down right beside it, twice."], ["sk.j3", "They'll do well there. So will you."], ["sk.j4", "The room's ready. One guest came early."]];
  function sayJob() { sceneTimers.push(setTimeout(() => caption(window.t(...JOB_DONE[rung])), 900)); }
  function setDo(label) {
    if (label === doOffer) return; doOffer = label;
    const b = document.querySelector('.scene-cmd-bar[data-scene="spiders"] [data-cmd="do"]'); if (!b) return;
    b.hidden = !label; if (label) b.querySelector(".cmd-label").textContent = label;
    if (window.TrialHud) window.TrialHud.want("spot", label ? "do" : null, { first: true });
  }
  const doKey = (e) => { if (e.code !== "KeyE" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return; if (doOffer && !(window.TrialHud && window.TrialHud.open)) { e.preventDefault(); pressDo(); } };
  if (LIFE) window.addEventListener("keydown", doKey);
  function lifeStep(d, controls) {
    const P = controls.position;
    LIFE.hide = spZoomHeld || jarPhase !== "idle";
    if (jarPhase === "carrying") {
      controls.opts.bounds.minZ = DOOR_Z; const g = doorGap(P); if (g < 2.4) LIFE.openDoor();
      setDo(g < 1.25 && LIFE.doorK > 0.8 ? window.t("sk.letGo", "Let it go") : g < 1.25 ? null : window.t("sk.toDoor", "To the garden door"));
    } else {
      const busy = spZoomHeld || (jarPhase !== "idle" && jarPhase !== "held") || pounceState !== "idle" || (window.TrialHud && window.TrialHud.asked);
      setDo(LIFE.offer(P, controls.yaw, busy));
    }
    // Looking closer at the spider itself fills its own page.
    if (spZoomHeld && spOnScreen && !spiderReleased && Math.hypot(P.x - spider.position.x, P.z - spider.position.z) < 1.7) { noteT += d; if (noteT > 2.4 && noteT < 99) { noteT = 99; noteDown(window.SpiderNotes ? window.SpiderNotes.OF_RUNG[rung] : ""); } }
    // Said once, and only if you haven't found it yourself.
    if (!hinted && elapsed > hintAt && jarPhase === "idle" && pounceState === "idle" && !spZoomHeld) { hinted = true; if (!LIFE.step) caption(window.t("sk.hint" + rung, ["There's breakfast to make, if you like. Follow the small light.", "There's a tray to bake, if you like. Follow the small light.", "There's washing to hang, if you like. Follow the small light.", "The seedlings want water, if you like. Follow the small light.", "There's a birthday to get ready, if you like. Follow the small light."][rung])); }
  }
  // Down on the step, the glass away, and off it goes into the garden.
  const _free = new THREE.Vector3();
  function freeStep(d) {
    freeT += d; const y0 = -0.99, k = clamp01(freeT / 1.2), e = k * k * (3 - 2 * k); _free.set(LIFE.atDoor.x - 0.06, y0, LIFE.atDoor.z - 0.62);
    if (freeT < 1.5) {
      jar.position.lerpVectors(carry.jp, _free, e); jar.quaternion.slerp(_spWallQ.identity(), Math.min(1, d * 6));
      spider.position.copy(carry.rp).applyQuaternion(jar.quaternion).add(jar.position); spider.quaternion.copy(jar.quaternion).multiply(carry.rq); return;
    }
    if (spiderCtrl.ride) { spiderCtrl.ride = false; jar.userData.card.visible = false; spider.quaternion.identity(); spider.rotation.set(0, Math.PI - 0.5, 0); spider.position.y = spiderCtrl.baseY; try { spiderCtrl.settle(); } catch {} }
    const u = clamp01((freeT - 1.5) / 0.7); jar.position.set(_free.x, y0 + u * u * 0.55, _free.z + u * u * 0.5);
    if (u >= 1) jar.visible = false;
    if (freeT > 2.4) { const s = Math.min(0.55, (freeT - 2.4) * 0.9) * (Math.sin(freeT * 3.1) > -0.5 ? 1 : 0); spider.position.x += Math.sin(spider.rotation.y) * s * d; spider.position.z += Math.cos(spider.rotation.y) * s * d; }
    if (freeT > 6.2) {
      scene.remove(jar); jar.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); jar = null; jarPhase = "idle";
      spider.position.set(0, -50, 0); spiderReleased = true; spider.visible = false; spCoach.note("release");
      caption(window.t("sk.freed", "Off it goes, into the flowers. You carried it there yourself."));
      if (spCoach.dareOpen) spCoach.dareDone?.();
    }
  }

  // ----- Click-on-spider / click-on-floor (mouse / touch) -----
  // When in "jar mode" (the user clicked the Glass jar button) the next
  // click drops the jar. Otherwise click on the spider gently nudges it
  // away (the original brush behaviour, kept as a fallback).
  const spRaycaster = new THREE.Raycaster();
  const spMouse = new THREE.Vector2();
  let spCanvasDom = null;
  function spPickWorld(clientX, clientY, dom) {
    const rect = dom.getBoundingClientRect();
    spMouse.x = ((clientX - rect.left) / rect.width)  * 2 - 1;
    spMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    spRaycaster.setFromCamera(spMouse, camera);
    // The dust motes are a THREE.Points cloud between you and the spider on
    // most rungs, and the default Points threshold is a whole metre: the first
    // hit was a mote, so a click on the spider read as a click on the floor
    // (and in jar mode dropped the glass at the mote — "It moved"). The
    // third-person avatar (noPick) stood in the way on rungs 1–3 too. Same
    // filter as the dog scene: meshes only, noPick honoured up the chain.
    spRaycaster.params.Points = { threshold: 0.001 };
    const pickable = (o) => { for (let q = o; q; q = q.parent) if (q.userData && q.userData.noPick) return false; return true; };
    return spRaycaster.intersectObject(scene, true).find(h => h.object.isMesh && !h.object.isSprite && pickable(h.object)) || null;
  }
  let spDownX = 0, spDownY = 0, spDownT = 0, spDownPid = -1;
  function onSpDown(e) {
    spDownX = e.clientX; spDownY = e.clientY;
    spDownT = performance.now(); spDownPid = e.pointerId;
  }
  function onSpUp(e) {
    if (e.pointerId !== spDownPid) return;
    // Under pointer lock the click aims at the crosshair (canvas centre).
    const locked = !!(spiderControls && spiderControls.isPointerLocked && spiderControls.isPointerLocked());
    if (spiderControls && spiderControls.wasJustLocked && spiderControls.wasJustLocked()) return;
    const dx = e.clientX - spDownX, dy = e.clientY - spDownY;
    // A fingertip wobbles 8–15 px and a nervous tap is slow — the dog scene's
    // touch forgiveness, so the phone build can actually catch the spider.
    const touch = e.pointerType === "touch" || IS_COARSE_POINTER;
    if (!locked && (Math.hypot(dx, dy) > (touch ? 16 : 6) || performance.now() - spDownT > (touch ? 600 : 350))) return;
    const rect = spCanvasDom.getBoundingClientRect();
    const px = locked ? rect.left + rect.width / 2 : e.clientX;
    const py = locked ? rect.top + rect.height / 2 : e.clientY;
    const hit = spPickWorld(px, py, spCanvasDom);
    if (!hit) return;
    // Drop the jar over wherever the user clicked (preferring the spider)
    let p = hit.object, hitSpider = false, hitJar = false;
    while (p) { if (p === spider) { hitSpider = true; break; } if (p === jar) { hitJar = true; break; } p = p.parent; }
    // The glass is down: a click on it (or the spider under it) lifts it.
    if (jarPhase === "held" && (hitJar || hitSpider)) { liftJar(); return; }
    if (jarMode || hitSpider) {
      const tx = hitSpider ? spider.position.x : hit.point.x;
      const tz = hitSpider ? spider.position.z : hit.point.z;
      if (dropJarAt(tx, tz) && window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.s.jarDown", "Glass down. It's contained. Slow breath."));
      jarMode = false;
    }
  }
  function bindSpiderClicks() {
    if (spCanvasDom) return;
    spCanvasDom = document.querySelector("#stage canvas");
    if (!spCanvasDom) return;
    spCanvasDom.addEventListener("pointerdown", onSpDown);
    spCanvasDom.addEventListener("pointerup", onSpUp);
  }
  sceneTimers.push(setTimeout(bindSpiderClicks, 60));

  function wireSpiderCmds() {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="spiders"]');
    const fb = bar && bar.querySelector('[data-cmd="focus"]');
    if (fb && !fb.dataset.holdWired) {
      fb.dataset.holdWired = "1";
      let holdT = 0;
      fb.addEventListener("pointerdown", () => { holdT = setTimeout(() => { spZoomHeld = true; }, 220); sceneTimers.push(holdT); });
      const up = () => { clearTimeout(holdT); setTimeout(() => { spZoomHeld = false; }, 0); };
      fb.addEventListener("pointerup", up); fb.addEventListener("pointerleave", up); fb.addEventListener("pointercancel", up);
    }
    if (!bar || bar.dataset.wired === "1") return;
    bar.dataset.wired = "1";
    bar.querySelectorAll("[data-cmd]").forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const c = spiderControls; if (!c && btn.dataset.cmd !== "jar") return;
        switch (btn.dataset.cmd) {
          case "closer":
          case "back": {
            // A step along the line to the spider (it used to move along
            // world −z, which from beside the wall spider walked you away
            // while the voice said "closer"). Never inside its guard ring,
            // and the step is not a rush: the approach-speed tracker is moved
            // with you so a button press can't fire a startle dart.
            const toward = btn.dataset.cmd === "closer";
            const dx = spider.position.x - c.position.x, dz = spider.position.z - c.position.z;
            const dist = Math.hypot(dx, dz) || 0.0001;
            const minD = (B.guardDist ?? 0.4) + 0.35;
            const step = toward ? Math.min(1.0, Math.max(0, dist - minD)) : -1.0;
            const bd = c.opts.bounds;
            c.position.x = Math.max(bd.minX + 0.2, Math.min(bd.maxX - 0.2, c.position.x + (dx / dist) * step));
            c.position.z = Math.max(bd.minZ + 0.2, Math.min(bd.maxZ - 0.2, c.position.z + (dz / dist) * step));
            if (spPrevPlayer) { spPrevPlayer.x = c.position.x; spPrevPlayer.z = c.position.z; }
            if (window.PhobiaVoice) window.PhobiaVoice.speak(toward
              ? window.t("sc.s.closer", "Closer. It is still. You are still.")
              : window.t("sc.s.back", "Stepped back. Notice the relief. Then notice it pass."));
            break;
          }
          case "focus": {
            spZoomHeld = false;
            const dx = spider.position.x - c.position.x;
            const dz = spider.position.z - c.position.z;
            const dy = spider.position.y - c.position.y;
            // Face the spider: camera forward is (-sin yaw,-cos yaw), so the yaw
            // that looks AT a target is atan2(cam-target) = atan2(-dx,-dz).
            // atan2(dx,dz) aimed 180 deg the wrong way (turned AWAY from it).
            // Yaw is unbounded, so aim at the NEAREST equivalent of the target
            // (the raw difference could spin the long way round), and steer
            // through _lookTo: with lookSmoothing on, a bare c.yaw write was
            // pulled straight back to the old target by the filter.
            const fromY = c.yaw, fromP = c.pitch;
            const targetYaw = fromY + Math.atan2(Math.sin(Math.atan2(-dx, -dz) - fromY), Math.cos(Math.atan2(-dx, -dz) - fromY));
            const targetPitch = Math.atan2(dy, Math.hypot(dx, dz));
            const look = (y, pt) => { if (c._lookTo) c._lookTo(y, pt); else { c.yaw = y; c.pitch = pt; } };
            let k = 0;
            const id = setInterval(() => {
              k += 0.05;
              if (k >= 1) { look(targetYaw, targetPitch); clearInterval(id); return; }
              const e2 = k * k * (3 - 2 * k);
              look(fromY + (targetYaw - fromY) * e2, fromP + (targetPitch - fromP) * e2);
            }, 16);
            sceneTimers.push(id);
            if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.s.look", "Look at it. Really look. The fear will rise. Then settle."));
            break;
          }
          case "do": pressDo(); break;
          case "jar":
            // Glass down: this press lifts it (or, once the trial is held,
            // carries the spider outside).
            if (jarPhase === "held") { liftJar(); return; }
            if (jarPhase === "carrying") { pressDo(); return; }
            // Arms the next click to lower the jar (or drops it on the spider directly)
            if (jarPhase !== "idle" || spiderReleased) return;
            jarMode = true;
            // If they clicked the button while reasonably close, just drop directly
            if (c) {
              const dx = spider.position.x - c.position.x;
              const dz = spider.position.z - c.position.z;
              if (Math.hypot(dx, dz) < 4) {
                const down = dropJarAt(spider.position.x, spider.position.z);
                jarMode = false;
                if (down && window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.s.jarDown", "Glass down. It's contained. Slow breath."));
              } else if (window.PhobiaVoice) {
                window.PhobiaVoice.speak(IS_COARSE_POINTER ? window.t("sc.s.tapJar", "Tap the spider to lower the glass.") : window.t("sc.s.clickJar", "Click the spider to lower the glass."));
              }
            }
            break;
        }
      };
    });
  }
  sceneTimers.push(setTimeout(wireSpiderCmds, 0));

  // The hold-completion fanfare must never fire mid-coil / mid-pounce.
  window.__holdCelebrationGate = () =>
    !B.pounce || pounceState === "idle" || pounceState === "recoiling";

  // ---- The coach: check-ins, this trial's card, reading the spider ----
  // Same learning loop as the dog realm (makeCreatureCoach): you stay close,
  // say how scared you are, and the trial ends on time and on your own numbers.
  const SP_COACH = [
    { sizeMul: 0.50, tau: 11, hFloor: 0.30 },
    { sizeMul: 0.58, tau: 12, hFloor: 0.32 },
    { sizeMul: 0.70, tau: 14, hFloor: 0.34 },
    { sizeMul: 0.80, tau: 16, hFloor: 0.36 },
    { sizeMul: 0.90, tau: 18, hFloor: 0.38 },
  ][rung];
  const spZone = B.inZoneDist ?? 3.0;
  const spZoneTxt = spZone.toFixed(1).replace(/\.0$/, "");
  const spName = window.t("coach.sp.name", "the spider");
  // The skill star is something to do with this rung's spider, on the
  // hotbar: look closer at it, glass it and LIFT the glass again, watch it
  // up close while it runs, step back in after it jumps. Every one is
  // attention or approach — the glass only counts once it's lifted.
  const spSkill = [
    { id: "lookClose",  icon: "🔍", verb: "focus", text: window.tf("dc.sp.gLook", "Walk within {m} m, then look closer for 3 s", { m: spZoneTxt }) },
    { id: "glassLift",  icon: "🫙", verb: "jar", when: glassWhen, need: 2, text: window.t("dc.sp.gGlass", "Lower the glass over it, then lift it") },
    { id: "watchMove",  icon: "🔍", verb: "focus", text: window.t("dc.sp.gWatch", "Look closer and watch it while it runs") },
    { id: "jumpCloser", icon: "→", text: window.t("dc.sp.gJumpCloser", "When it jumps, stay — then step closer again") },
    { id: "pounceHeld", icon: "»", text: window.t("dc.sp.gWall", "Stay put when it jumps off the wall") },
  ][rung];
  // One step further than the trial asked, once it's held. Never the thing
  // the rung's own star already was.
  const carryOut = { id: "carryOut", icon: "🫙", verb: "jar", when: glassWhen, need: 1, text: window.t("dare.sp.out", "Carry it outside under the glass") };
  const spDare = [
    carryOut,
    { id: "armsLength", icon: "🔍", verb: "focus", need: 1, text: window.t("dare.sp.arm", "Look closer from arm's length for 5\u00a0s") },
    { id: "oneStep", icon: "→", verb: "closer", need: 1, text: window.t("dare.sp.step", "Stand one step from it for 8\u00a0s") },
    { id: "underGlass", icon: "🫙", verb: "jar", when: glassWhen, need: 1, text: window.t("dare.sp.glass", "Glass it, then look closer for 5\u00a0s") },
    Object.assign({}, carryOut, { text: window.t("dare.sp.outWall", "Carry the big one outside under the glass") }),
  ][rung];
  const spCoach = makeCreatureCoach({
    kit: creatureKit("spiders"),
    stage: document.getElementById("stage"),
    levelIdx, intensity, dogName: spName, title: window.t("creature.spider", "House spider"),
    inZoneDist: spZone, sizeMul: SP_COACH.sizeMul, tau: SP_COACH.tau, hFloor: SP_COACH.hFloor,
    nearD: 0.3, farSpan: 2.7,
    minHold: level.minHold || 12,
    coarse: IS_COARSE_POINTER,
    expect: (() => { const e = window.__pendingExpect; return (e && e.phobia === "spiders" && e.level === levelIdx) ? e : null; })(),
    goals: [
      spSkill,
      { id: "read", icon: "👁", need: rung < 2 ? 2 : 3, text: window.t("dc.sp.gRead", "Read the spider's body language") },
      { id: "settle", icon: "〰", need: 2, text: window.t("dc.gCheck", "Stay, and rate your fear twice") },
    ],
    dare: spDare,
  });
  spCoach.setFoot(window.t("mood." + temper.id, "seems " + temper.id + " today"));
  // "Hold Z to look closer" is taught only on the rungs whose star IS looking
  // closer (1 and 3), once you're near enough for it to mean something, and
  // retired when that star is in. It was queued at mount on every rung —
  // spending one of the trial's few lessons, and landing late on rungs where
  // the goal was the glass or a jump.
  const spZoomRung = rung === 0 || rung === 2;
  let spZoomTaught = false, spZoomRetired = false;
  function spZoomLesson(distP) {
    if (!spZoomRung || spZoomRetired) return;
    if (!spCoach.goalOpen(spSkill.id)) {
      spZoomRetired = true;
      // (retire is the coach's own "a tip about a moment that has passed";
      // a no-op until the coach exposes it.)
      if (spZoomTaught && typeof spCoach.retire === "function") { try { spCoach.retire("zoom"); } catch {} }
      return;
    }
    if (spZoomTaught || spZoomHeld || !spOnScreen || jarPhase !== "idle" || distP > spZone + 0.5) return;
    spZoomTaught = true;
    spCoach.teach("zoom", IS_COARSE_POINTER
      ? window.t("dc.sp.tZoomM", "It's a real spider: small. <b>Hold the button</b> to lean in and look closer.")
      : window.t("dc.sp.tZoom", "It's a real spider: small. <b>Hold Z</b> to lean in and look closer."), 7000);
  }
  // Look closer: a held lean-in — the field of view narrows onto it. Tap 🔍
  // still turns you to face it.
  let spBaseFov = null, spFovMode = null;
  // A hold that began in third person: the shot goes through the traveler's
  // eyes for as long as it's held (see the update loop), then comes back out.
  let spZoomFromTp = false, spZoomTpSynced = false, spBendT = 0;
  const spZoomKey = (e) => {
    if (e.code !== "KeyZ" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    spZoomHeld = e.type === "keydown";
    document.querySelector('.scene-cmd-bar[data-scene="spiders"] [data-cmd="focus"]')?.classList.toggle("pressed", spZoomHeld);
  };
  window.addEventListener("keydown", spZoomKey);
  window.addEventListener("keyup", spZoomKey);
  window.__coach = spCoach;
  let spLastDist = 99;
  if (window.PhobiaFear && window.PhobiaFear.setDirect) {
    // Under the glass the scene's intensity is held where it was, not let
    // fall: a shield isn't the same as staying. Spikes (the glass's own
    // startle) still pass and fade on top — the coach, reading it as out of
    // the zone, carries only those while it's covered.
    window.PhobiaFear.setDirect(() => (spContained() ? Math.min(100, spHeldFear + spCoach.target()) : spCoach.target()), (s) => spCoach.pulse(s, "event", spLastDist));
  }
  // Carried outside under the jar: the spider is gone, and so is the thing to
  // stay near — the trial finishes on time in the cellar, without a check-in.
  // Glass down (not carried out): paused — no credit, no finish, and the
  // label says what carries it on.
  const spPolicy = {
    engaged: () => spiderReleased || (!spContained() && spCoach.holdPolicy.engaged()),
    ready: (sec, mh) => spiderReleased || (!spContained() && spCoach.holdPolicy.ready(sec, mh)),
    label: (sec, mh, eng, ready) => spiderReleased
      ? (sec < mh ? { label: window.tf("dc.sp.hGone", "{s} / {n}s — it's outside now. Stay a moment in the cellar.", { s: sec, n: mh }), pill: `${sec}/${mh}s` } : null)
      : spContained()
        ? { label: window.t("dc.sp.hGlass", "Paused — the glass is down. Lift it to carry on."), pill: window.t("dc.pPaused", "paused") }
        : spCoach.holdPolicy.label(sec, mh, eng, ready),
    progress: (sec, mh) => spiderReleased ? Math.min(1, sec / mh) : spCoach.holdPolicy.progress(sec, mh),
  };
  window.__holdPolicy = spPolicy;
  // Body language the player can read (never over the tour or countdown).
  function spSignal(id) {
    if (document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return false;
    return spCoach.signal(id, { onScreen: spOnScreen, dist: spLastDist });
  }
  function spPulse(strength, kind, dist) { spCoach.pulse(strength, kind, dist); }
  let spOnScreen = false, spStillT = 0, spAlertPrev = 0, spFlickPrev = 0, spDartToward = 0;
  let spToward = 0, spPrevSX = null, spPrevSZ = 0, spMovedT = 0, spPlayerSpeed = 0, spPrevPX = null, spPrevPZ = 0;
  let spLookT = 0, spJump = null, spDareT = 0, spDareAge = 0;
  const spSubj = { x: 0, z: 0 };
  const _spV = new THREE.Vector3();

  return {
    controls: {
      mode: "walkable",
      // Spawn near the doorway, well back from the spider. Approach is the
      // exposure. Gentle rungs open in third-person (watch your body cross
      // the cellar); the close/apex rungs lock first-person for the intimate,
      // in-your-space framing arachnophobia lives in.
      initialPos: [0, 0.62, 4.0],
      initialYaw: 0,
      initialPitch: spiderPitch * 0.4,
      bounds: { minX: ROOM.x0 + 0.4, maxX: ROOM.x1 - 0.4, minZ: minZ, maxZ: ROOM.z1 - 0.4 },
      runSpeed: 2.2,
      speed: 1.4,
      lookSpeed: 0.0035,
      // First person on every rung now the spider is its real size: from
      // behind your own back it would be a speck.
      preferredCameraMode: "fp",
      cameraModeLocked: rung === 4 ? "fp" : undefined,
      tpShoulder: 0.48, tpDistance: 2.1, tpHeight: 0.10,
      // Embodiment opt-ins (mirror dogs): captured-mouse look, smoothing, and
      // fear-modulated gait (approach slows/trembles at high fear, retreat never).
      pointerLock: true,
      lookSmoothing: 10,
      fearGait: true,
      // Third person stays inside the cellar and UNDER its joists. The front
      // wall is see-through from outside (the opening shot), so nothing held
      // the boom in the room, and whatever lifted it — a wall behind you, the
      // spider at your feet — had no ceiling: two steps in, the camera was up
      // among the joists with a beam across the traveler's head.
      // Joists hang to ceilY − 0.21; the lens keeps a hand's width below.
      tpContain: {
        minX: ROOM.x0 + 0.3, maxX: ROOM.x1 - 0.3,
        minZ: ROOM.z0 + 0.3, maxZ: ROOM.z1 - 0.3,
        maxY: SET ? SET.maxY : ROOM.ceilY - 0.21 - 0.22, after: 2.5,
      },
    },
    collisionObjects: cellar.blockers,
    contactOff: () => jarPhase === "idle",   // (a hand on a mug isn't a hand near the spider)
    qa: { life: LIFE, spider },   // (for the checks: nothing in the game reads this)
    lantern: { x: stand.x, y: cellar.standTop, z: stand.z, mount: "ground", ry: 0.5, scale: 1, maxI: onWall ? 0.26 : SET ? SET.lanternMax : 0.55 },
    bloom: SET ? SET.bloom : { strength: 0.16, threshold: 0.97 },   // only the bulb and the window bloom
    fearGradePass: true,
    cameraFar: 30,
    hands: { skinColor: 0xc99a72, sleeveColor: 0x2b2e38 },
    // soot-black flagstones: the room is exposed for those
    travelerTone: SET ? SET.travelerTone : 0.80, travelerEnv: SET ? SET.travelerEnv : 0.15,
    conditions: R ? { hour: mood.hour, weather: mood.weather } : null,
    messageQueue: true,
    surface: "hard",   // flagstones
    groundY: -1,       // feet + eye line anchored to the floor
    interact(controls, hands) {
      if (jar && (jarPhase === "falling" || jarPhase === "lifting" || jarPhase === "carrying" || (jarPhase === "freeing" && freeT < 2.1) || (jarPhase === "held" && jarLifeT < 0.45))) {
        // Round the side of the glass, half way up, where it hides nothing.
        jar.localToWorld(jarGrip.set(0, onWall ? 0.55 : 0.46, 0));
        if (Math.hypot(jarGrip.x - controls.position.x, jarGrip.z - controls.position.z) < JAR_ARM) {
          if (!onWall) jarBend = Math.min(0.52, Math.max(0, controls.position.y - jarGrip.y - 0.62));
          hands.setReachTarget(jarGrip, { grip: "wrap", radius: 0.436 * jarScale, axis: jarNormal.set(0, 1, 0).transformDirection(jar.matrixWorld), maxReach: 1.02 });
        } else { hands.clearReachTarget(); jarBend = 0; }
      } else if (LIFE && LIFE.reach) {
        const p = LIFE.reach.p; jarBend = Math.min(0.62, Math.max(0, controls.position.y - p.y - 0.62));
        hands.setReachTarget(p, { grip: "ball", radius: 0.03, maxReach: 1.02 });
      } else { hands.clearReachTarget(); jarBend = 0; }
      // (in first person too, you get down to it)
      if (controls && controls.setEyeDrop && (jarBend > 0 || jarBent)) { controls.setEyeDrop(jarBend); jarBent = jarBend > 0; }
      if (scriptedGesture && performance.now() < scriptedGestureUntil) {
        return { gesture: scriptedGesture, hint: "" };
      }
      if (jarPhase === "held" && jar && !jar.userData.staleMiss) {
        const out = canRelease();
        return { gesture: "rest", hint: IS_COARSE_POINTER
          ? (out ? window.t("sc.s.hintOutT", "under the glass · carry it outside when you're ready") : window.t("sc.s.hintLiftT", "under the glass · lift it when you're ready"))
          : (out ? window.t("sc.s.hintOut", "under the glass · click it to carry it outside") : window.t("sc.s.hintLift", "under the glass · click it to lift it when you're ready")) };
      }
      if (jarPhase !== "idle") return { gesture: "rest", hint: "" };
      if (spiderReleased) return { gesture: "rest", hint: "" };
      if (controls) {
        const dx = spider.position.x - controls.position.x;
        const dz = spider.position.z - controls.position.z;
        const dist = Math.hypot(dx, dz);
        // Only when a tap can really do it: the spider in view, and near
        // enough to land one on something this size.
        if (!spOnScreen || dist > (jarMode ? 4 : 2.2)) return { gesture: "rest", hint: "" };
        // During a dart / close pass, prefer a calming ground-oriented hint
        // over a raw tooltip so the UX doesn't read as a game prompt mid-spike.
        if (pounceState !== "idle" || (skitterState === "skittering" && dist < 1.6)) {
          return { gesture: "rest", hint: window.t("sc.s.hintFast", "it's fast — you can step back, or put the glass over it") };
        }
        // …and when the glass is the thing to do: this rung's star or dare, or
        // the free time after both. During a hold it was a nudge to leave it.
        const glassTime = spCoach.goalOpen("glassLift")
          || (window.__rungHoldComplete && !spZoomHeld && (!spCoach.dareOpen || spDare.verb === "jar"));
        if (!jarMode && !glassTime) return { gesture: "rest", hint: "" };
        return {
          gesture: "rest",
          hint: IS_COARSE_POINTER
            ? (jarMode ? window.t("sc.s.hintJarT", "tap the spider to lower the glass") : window.t("sc.s.hintCatchT", "tap the spider to catch it under the glass"))
            : (jarMode ? window.t("sc.s.hintJar", "click the spider to lower the glass") : window.t("sc.s.hintCatch", "click the spider to catch it under the glass")),
        };
      }
      return { gesture: "rest" };
    },
    // Generic click — pickWorld already handles the rich behaviour. No-op
    // here so we don't double-trigger the jar drop.
    onClick(controls) {},
    update(t, controls, dt) {
      if (controls) spiderControls = controls;
      const d = dt || 0.016;
      elapsed += d;
      const A = window.PhobiaAudio;
      const loose = jarPhase === "idle" && spider.position.y > -10;
      // No-overlap collider (shrunk during a pounce so retreat stays possible).
      // Sized to the animal: 0.3 m was smaller than even the rung-1 spider's
      // body, so darts ended with its legs through your feet.
      if (controls && controls.setObstacles && jarPhase === "idle" && !spiderReleased) {
        controls.setObstacles([{ x: spider.position.x, z: spider.position.z, r: pounceState === "pouncing" ? 0.15 : spObstR }]);
      } else if (controls && controls.setObstacles) {
        controls.setObstacles(null);
      }

      // ---- Feed the fear model (honest, non-inverted gaze) ----
      if (controls && window.PhobiaFear && spiderReleased) {
        // Gone: nothing left to be near or to look at. The duration term
        // decays on its own (engaged → false).
        window.PhobiaFear.setInput("proximity", 0);
        window.PhobiaFear.setInput("gaze", 0);
        engageDur = Math.max(0, engageDur - d * 0.35);
        window.PhobiaFear.setInput("duration", Math.max(engageDur / 24, arousalFloor));
      } else if (controls && window.PhobiaFear) {
        const SP = spider.position, CP = controls.position;
        const dxs = CP.x - SP.x, dzs = CP.z - SP.z;   // camera-minus-target: yaw==dirTo when FACING it (matches dog convention)
        const distS = Math.hypot(dxs, dzs);
        const closeness = clamp01(1 - (distS - 1.0) / 4.0);
        window.PhobiaFear.setInput("proximity", closeness * (B.fearMul ?? 0.6));
        // Gaze: facing the spider yields high gaze (yaw + look-elevation).
        const dirTo = Math.atan2(dxs, dzs);
        const yawDelta = angleGap(controls.yaw, dirTo);
        const yawAlign = Math.max(0, 1 - yawDelta / 1.0);
        const needPitch = Math.atan2(SP.y - CP.y, Math.max(0.2, Math.hypot(dxs, dzs)));
        const pitchAlign = Math.max(0, 1 - Math.abs(controls.pitch - needPitch) / 0.7);
        const gazeAlign = yawAlign * (0.5 + 0.5 * pitchAlign);
        window.PhobiaFear.setInput("gaze", gazeAlign * (B.fearMul ?? 0.6) * 0.8);
        // Duration: sustained engagement + a post-pounce arousal floor.
        const engaged = distS < (B.inZoneDist ?? 3.0) || jarPhase !== "idle" || (intensity === "apex" && yawAlign > 0.35);
        engageDur = Math.max(0, Math.min(24, engageDur + (engaged ? d : -d * 0.35)));
        arousalFloor = Math.max(0, arousalFloor - d / 12);
        window.PhobiaFear._duration = engageDur;
        window.PhobiaFear.setInput("duration", Math.max(engageDur / 24, arousalFloor));
        const isAway = distS > (B.inZoneDist ?? 3.0) + 1.5;
        window.PhobiaFear.bumpAvoidance(d, isAway && engageDur > 2);
        if (window.PhobiaNarrator && jarPhase !== "carrying" && jarPhase !== "freeing") {
          window.PhobiaNarrator.tick("spiders", {
            minGap: 30,
            threat: intensity === "apex" || pounceState === "coiling" || pounceState === "pouncing",
          });
        }
      }

      // ---- Fear-grade the room: a breath cooler and dimmer, never dark ----
      const fear01 = (window.PhobiaFear && window.PhobiaFear.get) ? clamp01(window.PhobiaFear.get() / 100) : 0;
      {
        const target = fear01 * (window.__rungHoldComplete ? 0.35 : 1);
        _fearGrade += (target - _fearGrade) * Math.min(1, d * 2.5);
        const g = _fearGrade * (SET ? SET.grade : 1);
        // A tired bulb: every so often it sinks, slowly, and comes back. (It
        // used to shimmer six times a second.)
        if (elapsed > dipAt + 1.6) dipAt = elapsed + (rung > 2 ? 7 : 11) + Math.random() * 12;
        const dt1 = elapsed - dipAt, dip = calmMotion || dt1 < 0 ? 0 : clamp01(dt1 / 0.5) * clamp01((1.6 - dt1) / 0.8) * [0, 0.12, 0.18, 0.28, 0.34][rung];
        const k = 1 - g * 0.18, glow = 1 - dip;
        cellar.spot.color.copy(lightBase.keyC).lerp(_coolKey, g * 0.22);
        cellar.point.color.copy(lightBase.bulbC).lerp(_coolKey, g * 0.22);
        cellar.spot.intensity = lightBase.spotI * k * (cellar.sunny ? 1 : glow);
        cellar.point.intensity = lightBase.pointI * k * glow;
        cellar.hemi.intensity = lightBase.fillI * (1 - g * 0.12);
        cellar.bulbMat.emissiveIntensity = mood.bulbE * glow;
        if (!calmMotion) cellar.lamp.rotation.set(Math.cos(t * 0.55) * 0.02, 0, Math.sin(t * 0.7) * 0.025);
        if (!lampTuned) {
          // The engine biases every soft shadow 4 cm along the normal at
          // mount — more than this spider is tall, so it cast none.
          lampTuned = true;
          // (The phone's coarse map needs a little more, or it hatches the wall.)
          const rough = sceneQuality() === "low";
          cellar.spot.shadow.normalBias = rough ? 0.009 : 0.003; cellar.spot.shadow.radius = 1.8;
          if (rough) cellar.spot.shadow.bias = -0.0005;
        }
      }
      // Contact shade: softer and wider the higher it is off the stone.
      {
        const gap = Math.max(0, onWall ? spider.position.z - homeAnchor.z : spider.position.y - spiderCtrl.baseY);
        if (onWall) cellar.blob.position.set(spider.position.x + 0.012, spider.position.y - 0.012, PIER.z + 0.0035);
        else cellar.blob.position.set(spider.position.x, -0.998, spider.position.z);
        cellar.blob.scale.setScalar(spiderSpan * 0.72 + gap * 0.6 + 0.001);
        cellar.blob.material.opacity = spider.position.y > -10 && !spiderCtrl.ride && jarPhase !== "freeing" ? 0.62 * Math.max(0, 1 - gap / 0.35) : 0;
      }
      cellar.tick(t, d, controls ? controls.position : null, calmMotion, !controls || (controls.tpBlend || 0) < 0.2);

      if (LIFE && controls && !document.querySelector("#stage.pre-start")) lifeStep(d, controls);
      if (jarPhase === "carrying") carryStep(1); else if (jarPhase === "freeing") freeStep(d);

      // ---- Glass jar physics ----
      if (jar && jarPhase === "falling") {
        // Within arm's length it goes down in your hand: the hand gets to it
        // first, and it moves no faster than you can bend.
        let pace = 1;
        if (jar.userData.inHand && (jar.userData.wait = (jar.userData.wait || 0) + d) < 1.0) {
          const rig = controls && controls.cameraMode === "tp" ? active?.body : active?.hands;
          const gap = rig && rig.palmPoint ? rig.palmPoint(_jarPalm).distanceTo(jar.localToWorld(_jarMid.set(0, onWall ? 0.55 : 0.46, 0))) - 0.436 * jarScale : 0;
          pace = 0.10 + 0.60 * Math.max(0, Math.min(1, (0.16 - gap) / 0.10));
        }
        jarLifeT += d * pace;
        const k = Math.min(1, jarLifeT / 0.5);
        placeJar(jar.userData.rest, k);
        if (k >= 1) {
          jarPhase = "held"; jarLifeT = 0;
          // A catch that landed while the spider fled MISSES — flag it so the
          // lift path knows not to remove the spider (it wasn't caught). Uses a
          // full 3D distance so the glass actually encloses the spider (the wall
          // rung sits it off the floor).
          const rest = jar.userData.rest;
          const off = onWall ? Math.hypot(rest.x - spider.position.x, rest.y - spider.position.y)
                             : Math.hypot(rest.x - spider.position.x, rest.z - spider.position.z);
          if (jar.userData.staleMiss || off > 0.6 * jarScale) {
            jar.userData.staleMiss = true;
            jarPhase = "lifting"; jarLifeT = 0;
            if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.s.moved", "It moved — try again when it settles."));
          } else {
            if (!onWall) { spider.position.x = rest.x; spider.position.z = rest.z; }
            pounceState = "idle";
            // Step one of the glass rung's star: it's under the glass.
            if (spCoach.engaged) spCoach.goalCount("glassLift", 1);
          }
        }
      } else if (jar && jarPhase === "held") {
        // It stays under the glass until you lift it. (A catch used to lift
        // itself after 2 s and carry the spider out — and that removal
        // completed the trial: an escape, credited as a hold.) A glass left
        // down a long while is lifted for you, with no star for it.
        jarLifeT += d;
        if (jarLifeT > 25 && !canRelease()) { jar.userData.autoLift = true; liftJar(); }
      } else if (jar && jarPhase === "lifting") {
        jarLifeT += d;
        const release = !jar.userData.staleMiss && jar.userData.release;
        const k = Math.min(1, jarLifeT / (release ? 1.7 : 0.6));
        if (release) { if (!spiderCtrl.ride) beginCarry(); carryStep(k); }
        else placeJar(jar.userData.rest, 1 - k);
        if (k >= 1 && release && LIFE) { jarPhase = "carrying"; }
        else if (k >= 1) {
          scene.remove(jar);
          jar.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
          const missed = jar.userData.staleMiss, auto = jar.userData.autoLift;
          jar = null; jarPhase = "idle";
          if (release) {   // released — gone for the rung
            spider.position.set(0, -50, 0); spiderReleased = true; spider.visible = false;
            if (spCoach.dareOpen) spCoach.dareDone?.();
          }
          else {
            if (!missed) {
              // Uncovered: it's right there again, a fresh (smaller) wave.
              spPulse(0.22, "uncover", spLastDist);
              if (!auto && spCoach.engaged) spCoach.goalCount("glassLift", 2);
            }
          }
        }
      }

      {
        const dxp = controls ? controls.position.x - spider.position.x : 0;
        const dzp = controls ? controls.position.z - spider.position.z : 0;
        const distP = Math.hypot(dxp, dzp) || 0.0001;

        // Player's OWN radial approach speed (the snake's calc): a rush and a
        // careful creep must not read the same to the flagship creature.
        if (controls && d > 0) {
          if (spPrevPlayer) {
            const pvx = (controls.position.x - spPrevPlayer.x) / d;
            const pvz = (controls.position.z - spPrevPlayer.z) / d;
            const inst = (pvx * -dxp + pvz * -dzp) / distP;   // + = closing on the spider
            spApproachSpeed += (inst - spApproachSpeed) * Math.min(1, d * 6);
          } else spPrevPlayer = { x: 0, z: 0 };
          spPrevPlayer.x = controls.position.x; spPrevPlayer.z = controls.position.z;
        }

        // ---- Grounding: everything that comes at you waits ----
        const grounding = !!(window.PhobiaFear && window.PhobiaFear.isGrounding && window.PhobiaFear.isGrounding());
        if (grounding) {
          spCalmUntil = elapsed + SP_GROUND_GRACE;
          // A crouch already under way stands down (no jump), and the next
          // one is pushed past the grace.
          if (pounceState === "coiling") { pounceState = "idle"; pounceT = 0; spiderCtrl.setCoil(0); }
          if (B.pounce) nextPounceAt = Math.max(nextPounceAt, elapsed + SP_GROUND_GRACE + 2 + Math.random() * 2);
          // A dart in flight stops where it is; the next waits a full gap.
          if (skitterState === "skittering") { skitterState = leaving ? "hidden" : "lurking"; leaving = false; skitterT = 0; dartClock = 0; }
          hideAt = Math.max(hideAt, elapsed + 10);
        }
        const spCalm = elapsed < spCalmUntil;

        // ---- Startle: a rush triggers an immediate BACKWARD escape dart ----
        // (a spider's fastest recorded locomotion is the backward escape). It
        // keeps facing you while it shoots away — accurate, and more relieving
        // than a turn-and-run.
        startleCd = Math.max(0, startleCd - d);
        if (B.skitter && loose && controls && pounceState === "idle" && !inCover() && startleCd <= 0 && !spCalm
            && elapsed > (B.firstSkitterAt ?? 0) && spApproachSpeed > 0.7 && distP < 1.8) {
          startleCd = 2.2 + Math.random() * 1.5;
          skitterState = "skittering"; skitterT = 0;
          skitterDur = 0.30 + Math.random() * 0.12; skitterSpeedMul = 1.7;
          let vx = -dxp / distP + (Math.random() - 0.5) * 0.5, vz = -dzp / distP;
          const m = Math.hypot(vx, vz) || 1;
          skitterDir = { x: vx / m, z: vz / m };
          skitterTargetYaw = Math.atan2(dxp, dzp);   // face the player; retreat backward
          if (A && A.skitterTicks) try { A.skitterTicks({ x: spider.position.x, y: spider.position.y + 0.1, z: spider.position.z }, { duration: skitterDur, intensity: 0.7, legRate: 55 }); } catch {}
          spPulse(0.3, "startle", distP);
          spDartToward = -1;
          spSignal("dart");
        }

        // ---- Ambient skitter machine (data-driven, suppressed during a pounce) ----
        if (B.skitter && loose && controls && pounceState === "idle" && elapsed > (B.firstSkitterAt ?? 0) && !spCalm) {
          skitterT += d;
          const esc = B.escalate ? clamp01((elapsed - (B.firstSkitterAt ?? 0)) / (B.settleAfter ?? 45)) : 0;
          const baseSpd = (B.skitterSpeed ?? 1.2) * (1 + 0.4 * esc);
          const evr = B.skitterEvery ?? [2.5, 4.5];
          if (skitterState !== "skittering") dartClock += d;
          if (skitterState === "lurking" && cover && elapsed > hideAt && distP < 4.5 && !spZoomHeld
              && !window.__rungHoldComplete && !(B.pounce && nextPounceAt - elapsed < 7)) {
            // Into the dark under the board. For a couple of seconds you know
            // where it went and can't see it.
            skitterState = "toCover"; skitterT = 0; dartClock = 0;
            hideAt = elapsed + 18 + Math.random() * 10; hideDur = 1.7 + Math.random() * 1.6;
            spDartToward = 0;
            if (A && A.bristleRustle) try { A.bristleRustle({ x: spider.position.x, y: spider.position.y + 0.1, z: spider.position.z }, { intensity: 0.6 }); } catch {}
            if (A && A.skitterTicks) try { A.skitterTicks({ x: spider.position.x, y: spider.position.y + 0.1, z: spider.position.z }, { duration: 0.5, intensity: 0.7, legRate: 44 }); } catch {}
          } else if (skitterState === "toCover") {
            const cx = cover.x + 0.07 - spider.position.x, cz = cover.z - spider.position.z, cl = Math.hypot(cx, cz), go = Math.max(0.85, baseSpd) * d;
            skitterTargetYaw = Math.atan2(cx, cz);
            if (cl <= go + 0.004 || skitterT > 2.5) { skitterState = "hidden"; skitterT = 0; }
            else { spider.position.x += cx / cl * go; spider.position.z += cz / cl * go; }
          } else if (skitterState === "hidden") {
            if (skitterT > hideDur) {
              // …and out again, all the way.
              const to = boardExit(controls.position.x, controls.position.z), hx = to.x - spider.position.x, hz = to.z - spider.position.z, m = Math.hypot(hx, hz) || 1;
              leaving = true;
              skitterDir = { x: hx / m, z: hz / m }; skitterTargetYaw = Math.atan2(hx, hz);
              skitterState = "skittering"; skitterT = 0; skitterSpeedMul = 1; dartClock = 0;
              skitterDur = m / baseSpd + 0.05;
              spDartToward = (skitterDir.x * dxp + skitterDir.z * dzp) / distP;
              if (distP < 4) spPulse(0.18 + 0.16 * clamp01(1 - distP / 3), "dart", distP);
              if (A && A.skitterTicks) try { A.skitterTicks({ x: spider.position.x, y: spider.position.y + 0.1, z: spider.position.z }, { duration: skitterDur, intensity: 0.6, legRate: 40 }); } catch {}
            }
          } else if (skitterState === "lurking") {
            // Darts run on their own clock. The shuffle used to reset the one
            // shared timer, so a dart only ever fired when the shuffle delay
            // happened to exceed 0.8 × the dart gap: with you further than
            // 3.5 m, rung 2 never darted and rung 3 almost never did.
            if (skitterT > microShuffleAt && dartClock < nextSkitter * 0.8) {
              skitterState = "skittering"; skitterT = 0;
              skitterDur = 0.10 + Math.random() * 0.10; skitterSpeedMul = 0.3;
              const ang = Math.random() * Math.PI * 2;
              skitterDir = { x: Math.sin(ang), z: Math.cos(ang) };
              skitterTargetYaw = ang;
              microShuffleAt = 1.5 + Math.random() * 2.5;
              spDartToward = 0;
              if (Math.random() < 0.3) spSignal("wander");
              if (A && A.skitterTicks) try { A.skitterTicks({ x: spider.position.x, y: spider.position.y + 0.1, z: spider.position.z }, { duration: 0.10, intensity: 0.22, legRate: 26 }); } catch {}
            } else if (dartClock > nextSkitter) {
              skitterState = "skittering"; skitterT = 0; dartClock = 0;
              skitterDur = 0.22 + Math.random() * 0.4; skitterSpeedMul = 1;
              // Heading = approachBias·(toward player) + jag·(sideways) + wander.
              const bias = B.approachBias ?? 0;
              const jag = (Math.random() - 0.5) * 2 * (B.jagAmt ?? 1.0);
              const wander = Math.random() * Math.PI * 2;
              let vx = bias * (dxp / distP) + jag + (1 - bias) * Math.sin(wander) * 0.5;
              let vz = bias * (dzp / distP) + (1 - bias) * Math.cos(wander) * 0.5;
              // Saltatory coupling: a short pause continues the previous
              // displacement; only a long pause is a reorientation bout (turn
              // angle grows with pause length — the measured statistic).
              // skitterT was just reset; the pause length is nextSkitter.
              const keepK = Math.max(0, 1 - nextSkitter / 2.5) * 0.65;
              vx = vx * (1 - keepK) + skitterDir.x * keepK;
              vz = vz * (1 - keepK) + skitterDir.z * keepK;
              // Non-pounce rungs stop short of the player (guardDist). Pounce
              // rungs hold off just outside the pounce's own minimum range: once
              // the darts actually fired on cadence, the approach bias walked the
              // spider inside GUARD·1.2 and parked it there, where the pounce can
              // never trigger (0 pounces in 80 s at rung 4, measured).
              const keep = B.pounce ? GUARD * 1.2 + 0.3 : (B.guardDist ?? 1.2) + 0.4;
              if (distP < keep) { vx -= (dxp / distP) * 0.8; vz -= (dzp / distP) * 0.8; }
              const m = Math.hypot(vx, vz) || 1;
              skitterDir = { x: vx / m, z: vz / m };
              skitterTargetYaw = Math.atan2(skitterDir.x, skitterDir.z);
              // A dash your way is the trigger that habituates (each one hits
              // softer); a dash away is the evidence it's going somewhere else.
              spDartToward = (skitterDir.x * dxp + skitterDir.z * dzp) / distP;
              if (spDartToward > 0.35 && distP < 6) {
                spPulse(0.16 + 0.3 * clamp01(1 - distP / 3.2), "dart", distP);
                spSignal("dart");
              } else if (spDartToward < -0.3) spSignal("turnAway");
              else if (Math.random() < 0.5) spSignal("dart");
              if (A && A.bristleRustle) try { A.bristleRustle({ x: spider.position.x, y: spider.position.y + 0.1, z: spider.position.z }, { intensity: 0.5 + size * 0.4 }); } catch {}
              if (A && A.skitterTicks) try { A.skitterTicks({ x: spider.position.x, y: spider.position.y + 0.1, z: spider.position.z }, { duration: skitterDur, intensity: 0.5 + size * 0.5, legRate: 34 + Math.min(26, baseSpd * 12) }); } catch {}
            }
          } else if (skitterState === "skittering") {
            const speed = baseSpd * skitterSpeedMul;
            if (onWall) {
              // Climb within a wall patch: move along x + up/down y, not z.
              spider.position.x += skitterDir.x * speed * d;
              spider.position.y += (skitterDir.z) * speed * d * 0.5;
              spider.position.x = Math.max(homeAnchor.x - (B.homeRadius ?? 0.5), Math.min(homeAnchor.x + (B.homeRadius ?? 0.5), spider.position.x));
              // Keep the whole animal on the face: −0.4…1.0 let a 1.7 m spider's
              // legs through the floor and the 1.6 m ceiling.
              spider.position.y = Math.max(-1 + spHalfSpan * 0.9, Math.min(ROOM.ceilY - spHalfSpan * 0.9, spider.position.y));
            } else if (leaving || distP > Math.max(spObstR + 0.32, B.pounce ? GUARD * 1.2 + 0.05 : 0)
                       || skitterDir.x * dxp + skitterDir.z * dzp < 0) {   // a dart AWAY is always allowed
              spider.position.x += skitterDir.x * speed * d;
              spider.position.z += skitterDir.z * speed * d;
              // Keep home-zone rungs near their spot.
              if (B.homeRadius != null && !leaving) {
                const hdx = spider.position.x - homeAnchor.x, hdz = spider.position.z - homeAnchor.z;
                const hr = Math.hypot(hdx, hdz);
                // (Only what it just ran outward is taken back: it can come home
                // from under the board without being pulled there.)
                const out = hr > B.homeRadius ? skitterDir.x * hdx + skitterDir.z * hdz : 0;
                if (out > 0 && hr > B.homeRadius + 0.05) { spider.position.x -= skitterDir.x * speed * d; spider.position.z -= skitterDir.z * speed * d; }
                else if (out > 0) { spider.position.x = homeAnchor.x + hdx / hr * B.homeRadius; spider.position.z = homeAnchor.z + hdz / hr * B.homeRadius; }
              }
            }
            if (skitterT > skitterDur) {
              skitterState = "pausing"; skitterT = 0; leaving = false;
              // Rolled ONCE: re-rolling `0.3 + rand·0.7` every frame made the
              // pause a race against a fresh die each tick (median 0.43 s at
              // 60 Hz, shorter at 120 Hz) instead of uniform 0.3–1.0 s.
              pauseDur = 0.3 + Math.random() * 0.7;
              // Evidence, not a second spike: a dash that came your way and
              // ended close is "it ran at me" — and it stopped.
              if (skitterSpeedMul >= 1 && spDartToward > 0.35 && distP < 2.2) {
                spCoach.note("run");
                if (rung === 2 && spCoach.engaged) spCoach.goalDone("dashHeld");
              }
            }
          } else {   // pausing
            if (skitterT > pauseDur) {
              skitterState = "lurking"; skitterT = 0;
              microShuffleAt = 1.2 + Math.random() * 2.2;
              nextSkitter = (distP > 3.5 ? evr[1] : evr[0]) + Math.random() * (evr[1] - evr[0]);
            }
          }
        }

        // ---- Orientation: the way it's running, or round to face you ----
        if (loose && !onWall) {
          if (skitterState === "skittering" || skitterState === "toCover") {
            let dy = skitterTargetYaw - spider.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            spider.rotation.y += dy * Math.min(1, d * 14); turnTo = null; turnWait = 0.7 + Math.random() * 1.5;
          } else if (controls && skitterState !== "hidden" && distP < (rung === 0 ? 2 : 4.5)) {
            const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), faceYaw = Math.atan2(dxp, dzp), gap = wrap(faceYaw - spider.rotation.y);
            if (pounceState !== "idle") { spider.rotation.y += gap * Math.min(1, d * 9); turnTo = null; }
            else {
              // Not a turret: it sits as it is, then comes round in one go.
              turnWait -= d;
              if (turnTo == null && turnWait < 0 && Math.abs(gap) > 0.45) turnTo = faceYaw + (Math.random() - 0.5) * 0.3;
              if (turnTo != null) {
                const g = wrap(turnTo - spider.rotation.y); spider.rotation.y += Math.sign(g) * Math.min(Math.abs(g), d * 6.5);
                if (Math.abs(g) < 0.03) { turnTo = null; turnWait = 1.4 + Math.random() * 3; }
              }
            }
          }
          spider.position.x = Math.max(ROOM.x0 + spWallGap, Math.min(ROOM.x1 - spWallGap, spider.position.x));
          spider.position.z = Math.max(ROOM.z0 + spWallGap, Math.min(2.5, spider.position.z));
          keepClear(spider.position, spWallGap);
          const out = inCover() ? null : boardPush(spider.position, BOARD_CLEAR);
          if (out) { spider.position.x += out.x; spider.position.z += out.z; }
          // Never round the back of the lantern, where you couldn't see it.
          if (!inCover()) spider.position.z = Math.max(stand.z + 0.24 + spHalfSpan * 0.5, spider.position.z);
        } else if (loose && onWall) {
          // Heading spin about the wall normal (world +z). Spin 0 is the
          // head-up watching pose; while climbing, the head (−sin s, cos s in
          // the face plane) swings toward the travel direction — the climb
          // moves x by dir.x and y by dir.z·0.5 — and eases back after.
          const spinTarget = (skitterState === "skittering" && pounceState === "idle")
            ? Math.atan2(-skitterDir.x, skitterDir.z * 0.5)
            : 0;
          let dsp = spinTarget - wallSpin; dsp = Math.atan2(Math.sin(dsp), Math.cos(dsp));
          wallSpin += dsp * Math.min(1, d * (skitterState === "skittering" ? 10 : 3));
          // Mid-leap it turns off the face to come at you head-first, and lies
          // back down flat on the way home.
          const detachT = pounceState === "pouncing" ? 1 : 0;
          wallDetach += (detachT - wallDetach) * Math.min(1, d * (detachT ? 14 : 11));
          _spWallQ.setFromAxisAngle(_spWallAxis, wallSpin).multiply(SPIDER_WALL_Q);
          if (wallDetach > 0.001) {
            _spFaceQ.setFromAxisAngle(_spYAxis, Math.atan2(dxp, dzp));
            _spWallQ.slerp(_spFaceQ, wallDetach);
          }
          spider.quaternion.copy(_spWallQ);
        }

        // ---- Alert posture from proximity ----
        spiderCtrl.setAlert(clamp01((1.35 - distP) / 0.9) * (pounceState === "idle" ? 1 : 0));

        // ---- Pounce machine (coil → pounce → recoil), pounce rungs only ----
        if (B.pounce && loose && controls && spider.userData.ready) {
          if (pounceState === "idle") {
            spiderCtrl.setCoil(0);
            if (elapsed > nextPounceAt && !spCalm && !inCover() && elapsed > SP_COIL_EARLIEST
                // (Right up against the wall in front of it you stand 0.56 m
                // away; the floor's 0.60 meant it never jumped at the bravest.)
                && distP < (B.inZoneDist ?? 3.4) && distP > GUARD * (onWall ? 1.05 : 1.2)) {
              pounceState = "coiling"; pounceT = 0; coilStartDist = distP; pounceFired = false;
              coilSX = spider.position.x; coilSZ = spider.position.z;
              // A coil can land mid-dart; the skitter machine is frozen while it
              // runs, so a dart left "skittering" kept the Walk loop cycling in
              // place, chased its old heading through the coil (and fought the
              // pounce's own turn), and resumed on the Idle clip after the recoil.
              if (skitterState === "skittering") { skitterState = "lurking"; skitterT = 0; }
              const cd = B.coilDur ?? [0.7, 1.1];
              thisCoil = cd[0] + Math.random() * (cd[1] - cd[0]);
              spPulse(0.26, "coil", distP);
              // The warning, said in the scene (the old readout line for it,
              // "It crouched…", was never on screen: spHudEl is unassigned).
              // A crouch question is a warning of its own; otherwise a short
              // line — urgent, and dropped if it can't show before the jump.
              // Either way the crouch is held long enough to read it and
              // still choose: stay, or give it a step (that cancels it).
              const crouchRead = spSignal("crouch");
              let warned = crouchRead;
              if (!crouchRead && window.PhobiaFX && window.PhobiaFX.contextPrompt) {
                if (spCoach.endReadResult) spCoach.endReadResult();   // a read's answer card gives way to the warning
                warned = window.PhobiaFX.contextPrompt(window.t("sp.coiling", "It crouched — it's winding up. Hold still, or give it a step."), 2600, { urgent: true, ttl: 1000 }) !== false;
              }
              if (warned) thisCoil = Math.max(thisCoil, 1.7);
              if (A && A.webPluck) try { A.webPluck({ x: spider.position.x, y: spider.position.y, z: spider.position.z }, { intensity: 0.4 }); } catch {}
            }
          } else if (pounceState === "coiling") {
            pounceT += d; spiderCtrl.setCoil(1);
            // RETREAT CANCELS — real, learnable agency.
            if (distP > coilStartDist + 0.5 || distP > (B.inZoneDist ?? 3.4) + 0.6) {
              pounceState = "recoiling"; pounceT = 0; spiderCtrl.setCoil(0);
              if (!completionBeatDone) nextPounceAt = elapsed + 4 + Math.random() * 3;
              if (!retreatPraised && window.PhobiaVoice) { retreatPraised = true; window.PhobiaVoice.speak(window.t("sc.s.backedDown", "It backed down when you did. You control this distance.")); }
            } else if (pounceT > thisCoil) {
              pounceState = "pouncing"; pounceT = 0; spiderCtrl.setCoil(0);
              hopX = spider.position.x; hopY = spider.position.y; hopZ = spider.position.z;
              arousalFloor = Math.max(arousalFloor, 0.5);
            }
          } else if (pounceState === "pouncing") {
            pounceT += d;
            const aim = Math.max(LENS_FLOOR, GUARD) + (onWall ? 0 : 0.14);
            const tx = controls.position.x - (dxp / distP) * aim;
            const tz = controls.position.z - (dzp / distP) * aim;
            const step = 5.5 * d;
            spider.position.x += (tx - spider.position.x) * Math.min(1, step / (Math.hypot(tx - spider.position.x, tz - spider.position.z) || 1));
            spider.position.z += (tz - spider.position.z) * Math.min(1, step / (Math.hypot(tx - spider.position.x, tz - spider.position.z) || 1));
            let landed = false;
            if (onWall) {
              // Off the wall at the height of your eyes, and already falling.
              const k = Math.min(1, pounceT / 0.35);
              spider.position.y = hopY + Math.sin(k * Math.PI) * 0.15 - k * k * 0.26;
            } else {
              const gone = Math.hypot(spider.position.x - hopX, spider.position.z - hopZ), left = Math.hypot(tx - spider.position.x, tz - spider.position.z), k = gone / (gone + left + 1e-4);
              spider.position.y = spiderCtrl.baseY + Math.sin(k * Math.PI) * Math.min(0.15, 0.05 + 0.12 * (gone + left));
              landed = left < 0.015;
            }
            // Full-3D lens clamp so the front never crosses the near plane.
            const d3 = Math.hypot(spider.position.x - controls.position.x, spider.position.y - controls.position.y, spider.position.z - controls.position.z);
            if (d3 < LENS_FLOOR) {
              const s = LENS_FLOOR / d3;
              spider.position.x = controls.position.x + (spider.position.x - controls.position.x) * s;
              spider.position.z = controls.position.z + (spider.position.z - controls.position.z) * s;
            }
            let dy = Math.atan2(dxp, dzp) - spider.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            if (!onWall) spider.rotation.y += dy * Math.min(1, d * 12);
            if (!pounceFired) {
              pounceFired = true;
              if (spHoldDoneAt != null) spPouncesAfterHold++;
              const closeness = clamp01((2.0 - distP) / 2.0);
              spiderCtrl.pounceRear(1);
              spPulse(0.62 + 0.2 * closeness, "pounce", distP);
              spCoach.note("jump");
              if (controls.kickShake) controls.kickShake(0.05 + 0.04 * closeness);
              // Whole-body flinch + caught breath — the TP twin of kickShake.
              try {
                if (window.PhobiaFX && window.PhobiaFX.bodyStartle) window.PhobiaFX.bodyStartle(0.6 + 0.3 * closeness);
                if (window.PhobiaAudio && window.PhobiaAudio.breathCatch) window.PhobiaAudio.breathCatch(0.55 + 0.35 * closeness);
              } catch {}
              if (controls.snapLookAt) controls.snapLookAt(spider.position.x, spider.position.y + 0.05, spider.position.z, 0.6);
              if (A && A.chitinTik) try { A.chitinTik({ x: spider.position.x, y: spider.position.y, z: spider.position.z }, { intensity: 0.9 }); } catch {}
              arousalFloor = 1.0;
              if (!holdPraised && window.PhobiaVoice) { holdPraised = true; window.PhobiaVoice.speak(window.t("sc.s.rushed", "It rushed you, and you stayed. Nothing happened. That is the fear letting go.")); }
            }
            if (pounceT > 0.35 || (onWall ? distP <= aim + 0.2 && pounceT > 0.14 : landed)) {
              pounceState = "recoiling"; pounceT = 0;
              if (!onWall) spider.position.y = spiderCtrl.baseY;
              hopX = spider.position.x; hopZ = spider.position.z; const y = spider.position.y; recoilTgt = null; coilLandY = Math.max(0.15, hopY - 0.30); hopY = y;
            }
          } else if (pounceState === "recoiling") {
            pounceT += d;
            // Target fixed at recoil entry. homeZ used to be "1.2 m back from
            // where the spider is NOW", a point that moved with it, so z kept
            // retreating at ~3.6 m/s for the whole 0.9 s whatever the distance;
            // nor did it respect the home radius. Floor: back out to the edge
            // of its zone along the line from you, inside its home and the room.
            if (!recoilTgt) {
              if (onWall) recoilTgt = { x: homeAnchor.x, y: -1 + (B.wallEyeY ?? 0.5) + 1.0, z: homeAnchor.z };
              else {
                let hx = controls.position.x - (dxp / distP) * (B.inZoneDist ?? 3.4);
                let hz = controls.position.z - (dzp / distP) * (B.inZoneDist ?? 3.4);
                if (B.homeRadius != null) {
                  const ox = hx - homeAnchor.x, oz = hz - homeAnchor.z, or = Math.hypot(ox, oz);
                  if (or > B.homeRadius) { hx = homeAnchor.x + ox / or * B.homeRadius; hz = homeAnchor.z + oz / or * B.homeRadius; }
                }
                hx = Math.max(ROOM.x0 + spWallGap, Math.min(ROOM.x1 - spWallGap, hx));
                hz = Math.max(ROOM.z0 + spWallGap, stand.z + 0.24 + spHalfSpan * 0.5, Math.min(2.5, hz));
                const off = boardPush({ x: hx, z: hz }, BOARD_CLEAR);
                recoilTgt = { x: hx + (off ? off.x : 0), y: spider.position.y, z: hz + (off ? off.z : 0) };
              }
            }
            if (onWall && pounceFired && pounceT < 0.34) {
              // The line catches it and swings it back onto the wall, below
              // where it left; it climbs home from there.
              const k = pounceT / 0.34, e = k * k * (3 - 2 * k);
              spider.position.set(hopX + (coilSX - hopX) * e, hopY + (coilLandY - hopY) * k - Math.sin(k * Math.PI) * 0.07, hopZ + (homeAnchor.z - hopZ) * e);
            } else {
              // It lands, it stops at your feet, and then it runs for it.
              const wait = !onWall && pounceFired && pounceT < 0.2;
              const rx = recoilTgt.x - spider.position.x, ry = onWall ? recoilTgt.y - spider.position.y : 0, rz = recoilTgt.z - spider.position.z, rl = Math.hypot(rx, ry, rz) || 1;
              const s = wait ? 0 : Math.min(rl, Math.min(rl * 6, onWall ? 1.0 : 1.7) * d);
              spider.position.x += rx / rl * s; spider.position.y += ry / rl * s; spider.position.z += rz / rl * s;
              if (onWall && pounceT < 0.38) spider.position.z = homeAnchor.z;
            }
            if (pounceT > 0.9) {
              if (Math.hypot(spider.position.x - controls.position.x, spider.position.z - controls.position.z) < 1.8) heldCycles++;
              // Held it = it really jumped, and you didn't back off from where
              // it crouched. A recoil also ends a coil your retreat cancelled
              // (no jump at all), and that used to award "stay put" — the
              // star for staying, paid for stepping back.
              const backedOff = Math.hypot(controls.position.x - coilSX, controls.position.z - coilSZ) > coilStartDist + 0.4;
              const heldThrough = pounceFired && !backedOff;
              // Still in the zone after it jumped and went back: you held it.
              if (heldThrough && spCoach.engaged) spCoach.goalDone("pounceHeld");
              // Rung 4's star: now step back in (the 🡒 button lights for it).
              if (rung === 3 && heldThrough && spCoach.goalOpen("jumpCloser")) {
                // The step asked for is 35 cm — or the room there is: after a
                // jump you held through, it recoils only ~1 m off, and 🡒 stops
                // at its guard (guard + 0.35 m), a 0.3 m step. (Recoils from a
                // retreat-cancelled coil, which used to set this up too, left
                // plenty of room — the star was only earnable by backing off.)
                const room = distP - ((B.guardDist ?? 0.4) + 0.35);
                spJump = { px: controls.position.x, pz: controls.position.z, until: elapsed + 10,
                  need: Math.max(0.15, Math.min(0.35, room - 0.04)) };
                spCoach.setVerb("jumpCloser", "closer");
              }
              // Back ON the face, not hovering the last few percent of an ease.
              if (onWall) spider.position.set(recoilTgt.x, recoilTgt.y, recoilTgt.z);
              recoilTgt = null;
              pounceState = "idle"; pounceT = 0;
              const pev = B.pounceEvery ?? [10, 16];
              // Never after the completion beat: the beat is accepted during a
              // recoil, and this line used to overwrite its Infinity 0.9 s later
              // — "It settled. You outlasted it." then another pounce.
              if (!completionBeatDone) nextPounceAt = elapsed + (pev[0] + Math.random() * (pev[1] - pev[0])) * (1 + Math.min(0.6, heldCycles * 0.15));
            }
          }
        }

        // ---- Threat beacon (FP gaze fixation, "hold still while it moves") ----
        // Live while it moves or winds up — the moments the experiments and
        // the narrator's startle/settle beats are about.
        if (loose && !spiderReleased && (skitterState === "skittering" || pounceState === "coiling" || pounceState === "pouncing")) {
          _threatPos.x = spider.position.x; _threatPos.y = spider.position.y + (spiderCtrl.height || 0.05) * 0.5; _threatPos.z = spider.position.z;
          window.PhobiaThreat = _threatPos;
        } else if (window.PhobiaThreat === _threatPos) {
          window.PhobiaThreat = null;
        }

        // ---- Look closer (held) ----
        if (controls) {
          if (spBaseFov == null || controls.cameraMode !== spFovMode) { spBaseFov = camera.fov; spFovMode = controls.cameraMode; }
          // In third person the narrowed lens used to push in on the back of
          // your own head — the look target there is the avatar's chest, so
          // the spider left the frame as the view tightened. Looking closer
          // is something the EYES do: the avatar bends toward it and the shot
          // moves in through their eyes for the hold, then pulls back out to
          // where it was. (Not remembered as a view choice; the View button
          // still means what it says.)
          if (spZoomHeld && !spZoomFromTp && controls.cameraMode === "tp" && !controls._cameraModeLocked) {
            spZoomFromTp = true; spZoomTpSynced = false;
            // The camera starts in; the body stays whole (head on, leaning)
            // until the lens is nearly at its eyes — see the sync just below.
            controls.cameraMode = "fp"; spFovMode = "fp";
          }
          if (spZoomFromTp) {
            if (spZoomHeld && !spZoomTpSynced && controls.cameraMode === "fp" && controls.tpBlend < 0.3) {
              spZoomTpSynced = true;
              // Head off, hands on: the camera is the head now. (The mode
              // change also resets the lens to that view's default — put it
              // back, the hold is easing it.)
              const f0 = camera.fov;
              controls.setCameraMode("fp", false);
              if (camera.fov !== f0) { camera.fov = f0; camera.updateProjectionMatrix(); }
            }
            if (!spZoomHeld) {
              // Back out — unless the player changed the view themselves meanwhile.
              if (controls.cameraMode === "fp") {
                const f0 = camera.fov;
                controls.setCameraMode("tp", false);
                if (camera.fov !== f0) { camera.fov = f0; camera.updateProjectionMatrix(); }
              }
              spZoomFromTp = false; spFovMode = controls.cameraMode;
            }
          }
          if (spZoomFromTp && spZoomHeld && controls.cameraMode === "fp") {
            // A quick move in (≈0.3 s): the ordinary view change takes most of
            // a second, and that long a push through your own back is the
            // shot this replaced.
            controls.tpBlend -= controls.tpBlend * Math.min(1, d * 6);
          }
          if (active && active.body && active.body.setPosture) {
            // Bend to look: a fold at the hips and soft knees. Seen as the
            // shot goes in, and again as it pulls back out to find the
            // traveler still bent over, straightening up.
            if (spZoomFromTp && spZoomHeld) spBendT = 0.4;
            else spBendT = Math.max(0, spBendT - d);
            const bend = spBendT > 0 ? 1 : 0;
            active.body.setPosture({ hinge: 0.6 * bend, crouch: 0.22 * bend });
          }
          // The lens narrows only once the shot is through the eyes.
          const eyeK = clamp01((0.3 - (controls.tpBlend || 0)) / 0.3);
          // It narrows to the animal, not to a fixed lens: at 26° a house
          // spider two metres off was still a speck, and there was nothing to
          // look closer at. (Under the glass the whole glass stays in frame.)
          const frame = spContained() ? 0.86 * jarScale * 1.9 : SP_SPAN * 4.2;
          const lens = Math.max(11, Math.min(26, 2 * Math.atan(frame / 2 / Math.hypot(distP, spider.position.y - controls.position.y)) * 57.3));
          const wantFov = spZoomHeld ? spBaseFov + (Math.min(spBaseFov, lens) - spBaseFov) * eyeK : spBaseFov;
          if (Math.abs(camera.fov - wantFov) > 0.05) { camera.fov += (wantFov - camera.fov) * Math.min(1, d * 7); camera.updateProjectionMatrix(); }
          // (No crouch: the body doesn't crouch with the eye here, so a lowered
          // camera ended up inside your own chest when looking down.)
          // Looking closer means looking AT it: if it's already near the
          // middle of the view, ease the gaze onto it (through a narrow lens a
          // 10 cm spider otherwise slides straight out of frame).
          if (spZoomHeld && !spiderReleased && controls._lookTo) {
            // From the eye, not the boom, when the hold began behind your back
            // — and from the lens itself once it is through: the few
            // centimetres between them put the spider off the bottom of a
            // narrow frame.
            camera.getWorldPosition(_spV);
            if (spZoomFromTp) _spV.lerp(controls.position, 1 - eyeK * eyeK);
            const ex = spider.position.x - _spV.x, ez = spider.position.z - _spV.z;
            const ey = spider.position.y + (spiderCtrl.height || 0.05) * 0.4 - _spV.y;
            const wantYaw = Math.atan2(-ex, -ez), wantPitch = Math.atan2(ey, Math.hypot(ex, ez));
            const dyaw = Math.atan2(Math.sin(wantYaw - controls.yaw), Math.cos(wantYaw - controls.yaw)), dp = wantPitch - controls.pitch;
            // (From third person you were framing yourself, not it: the gaze
            // is brought round from further off.)
            // (First person too: after a normal walk-in the spider sits ~0.5
            // rad below a level gaze, so the first hold zoomed on bare floor
            // and earned nothing. The first moments of a hold reach wider.)
            const gate = spZoomFromTp ? 1.3 : 0.95;
            // (Standing over it, it's 60° below a level gaze: down needs more
            // reach than sideways, or the hold zooms in on the far wall.)
            if (Math.abs(dyaw) < gate && Math.abs(dp) < 1.25) {
              const k = Math.min(1, d * (3.2 + 2.4 * eyeK));   // the narrower the lens, the less it can lag
              controls._lookTo(controls.yaw + dyaw * k, controls.pitch + dp * k);
            }
          }
        }

        // ---- The coach, every frame ----
        {
          // Under the glass it's contained — a shield, not the exposure: the
          // coach reads it as out of the zone (no settle, no habituation, no
          // engagement) until the glass is lifted. The +0.4 m nudge this used
          // to add kept you "in zone", so the hold ran on behind the glass.
          // Out past the zone's own escape window (+0.8), so a player standing
          // still while it's contained can never read as backing off.
          spLastDist = spiderReleased ? 99 : spContained() ? Math.max(distP, spZone + 2) : distP;
          // The spider's own speed toward you (m/s), and yours.
          if (spPrevSX != null && d > 0) {
            const vx = (spider.position.x - spPrevSX) / d, vz = (spider.position.z - spPrevSZ) / d;
            const tw = (vx * dxp + vz * dzp) / distP;
            spToward += ((isFinite(tw) && Math.abs(tw) < 12 ? tw : 0) - spToward) * Math.min(1, d * 6);
            const moved = Math.hypot(vx, vz) > 0.08;
            spMovedT = moved ? 0.6 : Math.max(0, spMovedT - d);
          }
          spPrevSX = spider.position.x; spPrevSZ = spider.position.z;
          if (controls && d > 0) {
            if (spPrevPX != null) {
              const pv = Math.hypot(controls.position.x - spPrevPX, controls.position.z - spPrevPZ) / d;
              spPlayerSpeed += ((isFinite(pv) && pv < 12 ? pv : 0) - spPlayerSpeed) * Math.min(1, d * 6);
            }
            spPrevPX = controls.position.x; spPrevPZ = controls.position.z;
          }
          // On screen + where its body sits on screen (for the read prompt).
          const sh = spiderCtrl.height || 0.3;
          camera.updateMatrixWorld();
          _spV.set(spider.position.x, spider.position.y + sh * 0.5, spider.position.z).project(camera);
          spOnScreen = !spiderReleased && skitterState !== "hidden" && _spV.z < 1 && Math.abs(_spV.x) < 0.92 && Math.abs(_spV.y) < 0.92;
          _spV.set(spider.position.x, spider.position.y + sh * 1.3, spider.position.z).project(camera);
          // Your gaze on it (yaw toward, pitch toward, like the fear block).
          const dirTo = Math.atan2(-dxp, -dzp);
          const yawGap = Math.abs(Math.atan2(Math.sin(controls.yaw - dirTo), Math.cos(controls.yaw - dirTo)));
          const gazeK = clamp01(1 - yawGap / 1.0);
          const facing = !onWall && (Math.sin(spider.rotation.y) * dxp + Math.cos(spider.rotation.y) * dzp) / distP > 0.8;
          if (!onWall) { spSubj.x = spider.position.x; spSubj.z = spider.position.z; spSubj.y = spider.position.y; controls.tpSubject = spiderReleased ? null : spSubj; }
          controls.eyesOn = spiderReleased || skitterState === "hidden" ? null : spider.position;
          spCoach.update(d, {
            dist: spLastDist, gaze: gazeK, dogToward: spToward,
            px: controls.position.x, pz: controls.position.z, dogX: spider.position.x, dogZ: spider.position.z,
            onScreen: spOnScreen, dogGazing: facing, trust: null,
          });
          // Rung goals: looking closer (held 🔍 / Z, the spider in view, you
          // within reach of it) — on rung 3 only while it's actually moving.
          const lookingClose = spZoomHeld && spOnScreen && !spiderReleased && jarPhase === "idle" && distP < spZone + 0.3;
          if (rung === 0 && lookingClose) { spLookT += d; if (spLookT > 3) spCoach.goalDone("lookClose"); }
          if (rung === 2 && lookingClose && spMovedT > 0) { spLookT += d; if (spLookT > 2) spCoach.goalDone("watchMove"); }
          // The dare, once the hold is done (carrying it out is counted
          // where the glass lifts).
          // It's counted from when it has been asked, not from the hold: a
          // player already standing that close would be done before reading it.
          if (spCoach.dareOpen) spDareAge += d;
          // Two steps: the glass, then the look — the button is the one still to do.
          if (rung === 3) spCoach.setVerb("underGlass", spContained() ? "focus" : "jar");
          if (spCoach.dareOpen && spDareAge > 4 && !spiderReleased && spDare.id !== "carryOut") {
            const on = spDare.id === "armsLength" ? spZoomHeld && spOnScreen && jarPhase === "idle" && distP < 0.95
              : spDare.id === "oneStep" ? jarPhase === "idle" && distP < (B.guardDist ?? 0.4) + 0.35 + 0.08
              : spZoomHeld && spOnScreen && spContained() && distP < spZone + 0.3;
            if (on) spDareT += d;
            if (spDareT > (spDare.id === "oneStep" ? 8 : 5)) spCoach.dareDone?.();
          }
          spZoomLesson(distP);
          // After a jump: step back in. Measured from YOUR feet — toward where
          // the spider is now, from where you stood when it landed.
          if (rung === 3 && spJump) {
            if (elapsed > spJump.until) { spJump = null; spCoach.setVerb("jumpCloser", null); }
            else {
              const jx = spider.position.x - spJump.px, jz = spider.position.z - spJump.pz, jl = Math.hypot(jx, jz) || 1;
              const stepIn = ((controls.position.x - spJump.px) * jx + (controls.position.z - spJump.pz) * jz) / jl;
              // (…or any real step that brings you all the way back in to its
              // guard — it may have darted your way since the recoil.)
              const backIn = stepIn > 0.1 && distP < (B.guardDist ?? 0.4) + 0.35 + 0.08;
              if ((stepIn > spJump.need || backIn) && distP < spZone + 0.2) { spJump = null; spCoach.goalDone("jumpCloser"); }
            }
          }
          syncJarLabel();
          // Readable moments that aren't events: stillness, feelers, a leg
          // flick, the stilt-stand as you come close.
          if (loose && !spiderReleased && pounceState === "idle") {
            if (skitterState === "lurking") spStillT += d; else spStillT = 0;
            if (spStillT > 4 && Math.random() < d * 0.25) {
              // Ask about what it is really doing: it holds dead still for the
              // one, and lifts a front leg for the other.
              const id = Math.random() < 0.55 ? "still" : "feel";
              if (spSignal(id)) { spStillT = 0; if (id === "still") stillUntil = elapsed + 5; else spiderCtrl.feel(3.2); }
            }
            const fl = spiderCtrl._flickT || 0;
            if (fl > 0 && spFlickPrev <= 0 && Math.random() < 0.35) spSignal("flick");
            spFlickPrev = fl;
            const alertV = clamp01((1.35 - distP) / 0.9);
            if (alertV > 0.7 && spAlertPrev <= 0.7) spSignal("stilt");
            spAlertPrev = alertV;
          }
        }

        // ---- Diegetic completion beat ----
        if (window.__rungHoldComplete && !completionBeatDone) {
          if (spHoldDoneAt == null) spHoldDoneAt = elapsed;
          // Rung 4's star is a jump you stay through and then step toward. The
          // hold often completed between the first jump and the next one, and
          // this beat ended the jumps — one missed step and the star could not
          // be earned at all. While it's open, the spider gets one more go
          // (soon, and within 35 s) before it settles.
          // One more jump, not a string of them: once it has jumped since the
          // hold, the open star waits only for that jump's step-closer window.
          // (The wall's star, staying put for one, is owed the same.)
          const jumpStarOpen = B.pounce && ((rung === 3 && spCoach.goalOpen("jumpCloser")) || (rung === 4 && spCoach.goalOpen("pounceHeld"))) && elapsed - spHoldDoneAt < 35
            && (spPouncesAfterHold === 0 || !!spJump || pounceState !== "idle");
          const calmNow = elapsed < spCalmUntil || !!(window.PhobiaFear && window.PhobiaFear.isGrounding && window.PhobiaFear.isGrounding());
          if (jumpStarOpen && spPouncesAfterHold === 0 && !calmNow && !spJump && pounceState === "idle" && nextPounceAt > elapsed + 9) nextPounceAt = elapsed + 6 + Math.random() * 3;
          if (!B.pounce) { completionBeatDone = true; }
          else if (!jumpStarOpen && (pounceState === "idle" || pounceState === "recoiling")) {
            completionBeatDone = true;
            nextPounceAt = Infinity;
          }
        }

        // ---- The body: everything above only said where it is ----
        spiderCtrl.suspend = spider.position.y < -10;
        spiderCtrl.calm = jarPhase === "held" || jarPhase === "carrying" || (jarPhase === "lifting" && jar && !jar.userData.staleMiss);
        spiderCtrl.air = loose && (pounceState === "pouncing" || (onWall && pounceState === "recoiling" && pounceFired && pounceT < 0.34));
        spiderCtrl.under = inCover() ? 1 : 0;
        spiderCtrl.still = elapsed < stillUntil || skitterState === "hidden";
        {
          const H = spCanvasDom ? spCanvasDom.height : 800, eye = camera.getWorldPosition(_spV).distanceTo(spider.position);
          spiderCtrl.lod(spiderSpan / Math.max(0.1, eye) * H / (2 * Math.tan(camera.fov * Math.PI / 360)));
        }
        spiderCtrl.update(t, d);
        if (dragline) {
          dragline.visible = spiderCtrl.air;
          if (spiderCtrl.air) { const q = dragline.geometry.attributes.position; q.setXYZ(0, coilSX, coilLandY + 0.31, PIER.z + 0.004); q.setXYZ(1, spider.position.x, spider.position.y, spider.position.z - 0.02); q.needsUpdate = true; }
        }
        // Observability for scene-verification hooks (nothing in-app reads this).
        spider.userData.spiderDebug = { pounceState, skitterState, elapsed: +elapsed.toFixed(1), nextPounceAt: isFinite(nextPounceAt) ? +nextPounceAt.toFixed(1) : "Inf", distP: +distP.toFixed(2),
          skitterT: +skitterT.toFixed(2), nextSkitter: +nextSkitter.toFixed(2), microShuffleAt: +microShuffleAt.toFixed(2) };
        // Creature readout — min dwell 0.9 s so a two-frame pause never flickers the line.
        spHudDwell -= d;
        if (spHudEl) {
          const ph = spiderPhrase();
          if (ph !== spHudPhrase && spHudDwell <= 0) {
            spHudPhrase = ph; spHudDwell = 0.9;
            const m = spHudEl.querySelector(".trust-mood");
            if (m) m.textContent = ph;
          }
        }
      }
    },
    dispose() {
      try { sceneTimers.forEach(id => { clearTimeout(id); clearInterval(id); }); } catch {}
      try { if (moodChipOff) moodChipOff(); } catch {}
      try { if (spCanvasDom) { spCanvasDom.removeEventListener("pointerdown", onSpDown); spCanvasDom.removeEventListener("pointerup", onSpUp); } } catch {}
      try { spiderCtrl.dispose(); } catch {}
      try { if (dragline) { scene.remove(dragline); dragline.geometry.dispose(); dragline.material.dispose(); } } catch {}
      try { scene.fog = null; } catch {}
      try { if (spHudEl) { spHudEl.remove(); spHudEl = null; } } catch {}
      // The trial's evidence outlives the scene: the rate and complete screens
      // compare it with the player's own prediction.
      try { window.__lastTrialEvidence = Object.assign(spCoach.evidence(), { phobia: "spiders", level: levelIdx, ts: Date.now() }); } catch {}
      try { spCoach.dispose(); } catch {}
      try { if (window.PhobiaThreat === _threatPos) window.PhobiaThreat = null; } catch {}
      try { window.removeEventListener("keydown", spZoomKey); window.removeEventListener("keyup", spZoomKey); window.removeEventListener("keydown", doKey); } catch {}
      try { if (spiderControls) { spiderControls.eyesOn = null; if (spiderControls.tpSubject === spSubj) spiderControls.tpSubject = null; } } catch {}
      try { if (spZoomFromTp && spiderControls && spiderControls.cameraMode === "fp") spiderControls.setCameraMode("tp", true); } catch {}
      try { if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(null); } catch {}
      try { if (window.__holdPolicy === spPolicy) window.__holdPolicy = null; } catch {}
      try { if (window.__coach === spCoach) window.__coach = null; } catch {}
      try { window.__holdCelebrationGate = null; window.__rungHoldComplete = false; } catch {}
      try { cellar.dispose(); } catch {}
      try { if (jar) { scene.remove(jar); jar.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); jar = null; } } catch {}
      try { const bar = document.querySelector('.scene-cmd-bar[data-scene="spiders"]'); if (bar) bar.dataset.wired = ""; } catch {}
    },
  };
}

// The one-time work of a first visit, in pieces (main.js does it ahead).
setupSpiders.warm = (rung, room) => [() => spiderSkin(SPIDER_KIND_AT[rung], coatFor("spider", SPIDER_COATS)), ...(room ? room.warm(rung) : warmCellar(rung))];

export { setupSpiders, Spider };
