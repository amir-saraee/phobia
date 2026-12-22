// The House at Night — the dark (nyctophobia).

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { IS_COARSE_POINTER, IS_LOW_POWER, sceneQuality, texAniso } from "../renderer.js";
import { sceneContext } from "../scene-context.js";
import { makePlankMaps, makePlasterMaps, makeRugMaps } from "../textures.js";
import { _coachSize } from "../dog-controller.js";
import { makeCreatureCoach } from "../coach.js";
import { active } from "../live.js";

// ---------- What a ten-year-old puts on his walls ----------
// One painted sheet for everything with a picture on it (one material, one
// draw call): baked once per tier and language, handed out as clones.
const ART = {   // u0, v0 (from the top), u1, v1 on the sheet
  poster: [0, 0, 0.375, 0.5], sea: [0.375, 0, 0.6875, 0.25], drawing: [0.6875, 0, 1, 0.25],
  quilt: [0.375, 0.25, 1, 0.75], chart: [0, 0.5, 0.09375, 1], globe: [0.09375, 0.5, 0.375, 0.640625],
  photo1: [0.09375, 0.65, 0.1875, 0.82], photo2: [0.1875, 0.65, 0.28125, 0.82], photo3: [0.28125, 0.65, 0.375, 0.82],
  page: [0.375, 0.75, 0.625, 1], sign: [0.625, 0.75, 1, 0.875], weave: [0.10, 0.84, 0.37, 0.99], kite: [0.64, 0.885, 0.76, 0.995],
};
const _artSheets = new Map();
function nightArt() {
  const fa = document.documentElement.lang === "fa", key = sceneQuality() + fa;
  if (!_artSheets.has(key)) {
    const S = sceneQuality() === "low" ? 512 : 1024, c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d"), rnd = (a, b) => a + Math.random() * (b - a);
    const cell = (k, paint) => { const [a, b, u, v] = ART[k]; g.save(); g.beginPath(); g.rect(a * S, b * S, (u - a) * S, (v - b) * S); g.clip(); g.translate(a * S, b * S); paint((u - a) * S, (v - b) * S); g.restore(); };
    const fill = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const disc = (col, x, y, r) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); };
    cell("poster", (w, h) => {            // the solar system
      fill("#14224a", 0, 0, w, h); for (let i = 0; i < 160; i++) disc(`rgba(255,250,230,${rnd(0.3, 1)})`, rnd(0, w), rnd(0, h), rnd(0.4, 1.4) * S / 1024);
      disc("#f6c453", w * 0.5, h * 1.02, w * 0.42); disc("#fbe08a", w * 0.5, h * 1.02, w * 0.36);
      [[0.24, 0.66, 0.030, "#b9a58e"], [0.70, 0.62, 0.045, "#e3b778"], [0.40, 0.52, 0.050, "#5fa7d8"], [0.76, 0.44, 0.036, "#cf6a43"], [0.30, 0.32, 0.125, "#d9ab80"], [0.72, 0.21, 0.085, "#e8d199"], [0.22, 0.12, 0.055, "#93cfd6"]].forEach(([x, y, r, col], i) => {
        g.strokeStyle = "rgba(255,255,255,.16)"; g.lineWidth = S / 512; g.beginPath(); g.arc(w * 0.5, h * 1.02, h * (1.02 - y), 3.3, 6.12); g.stroke();
        disc(col, x * w, y * h, r * w); if (i === 4) { g.save(); g.beginPath(); g.arc(x * w, y * h, r * w, 0, 6.29); g.clip(); for (let k = -3; k < 4; k++) fill(k % 2 ? "rgba(150,90,60,.5)" : "rgba(255,235,205,.35)", 0, y * h + k * r * w * 0.28, w, r * w * 0.13); g.restore(); }
        if (i === 5) { g.strokeStyle = "#cdb27c"; g.lineWidth = r * w * 0.22; g.beginPath(); g.ellipse(x * w, y * h, r * w * 1.75, r * w * 0.42, -0.35, 0, 6.29); g.stroke(); }
        g.fillStyle = "rgba(0,0,10,.28)"; g.beginPath(); g.arc(x * w, y * h, r * w, 3.4, 6.0); g.fill(); });
      g.strokeStyle = "#efe7d2"; g.lineWidth = w * 0.035; g.strokeRect(0, 0, w, h);
    });
    cell("sea", (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#f3c89a"); q.addColorStop(0.55, "#f5e3c3"); g.fillStyle = q; g.fillRect(0, 0, w, h); disc("#fff3d6", w * 0.7, h * 0.36, h * 0.10); fill("#3f7f95", 0, h * 0.58, w, h); for (let i = 0; i < 26; i++) fill("rgba(255,255,255,.25)", rnd(0, w), rnd(h * 0.6, h), rnd(w * 0.03, w * 0.12), h * 0.008); g.fillStyle = "#7c3f2c"; g.beginPath(); g.moveTo(w * 0.24, h * 0.62); g.lineTo(w * 0.56, h * 0.62); g.lineTo(w * 0.50, h * 0.72); g.lineTo(w * 0.30, h * 0.72); g.fill(); g.fillStyle = "#fbf4e4"; g.beginPath(); g.moveTo(w * 0.40, h * 0.16); g.lineTo(w * 0.40, h * 0.59); g.lineTo(w * 0.58, h * 0.59); g.fill(); g.fillStyle = "#e4694b"; g.beginPath(); g.moveTo(w * 0.385, h * 0.22); g.lineTo(w * 0.385, h * 0.59); g.lineTo(w * 0.26, h * 0.59); g.fill(); });
    cell("drawing", (w, h) => {           // crayon: a house, a sun, a dog, two people
      fill("#f6f2e6", 0, 0, w, h); g.lineCap = "round"; const cr = (col, lw, pts) => { g.strokeStyle = col; g.lineWidth = lw * w; g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x * w, y * h)); g.stroke(); };
      disc("#f7c52e", w * 0.84, h * 0.2, h * 0.11); for (let i = 0; i < 9; i++) { const a = i * 0.7; cr("#f7c52e", 0.012, [[0.84 + Math.cos(a) * 0.12, 0.2 + Math.sin(a) * 0.15], [0.84 + Math.cos(a) * 0.17, 0.2 + Math.sin(a) * 0.22]]); }
      for (let i = 0; i < 24; i++) cr("#58a14c", 0.014, [[i / 23, 0.98], [i / 23 + 0.012, 0.84 + rnd(-0.03, 0.02)]]);
      cr("#c0402f", 0.02, [[0.10, 0.84], [0.10, 0.5], [0.27, 0.28], [0.44, 0.5], [0.44, 0.84], [0.10, 0.84]]); cr("#c0402f", 0.02, [[0.10, 0.5], [0.44, 0.5]]); fill("#f2b13a", w * 0.21, h * 0.58, w * 0.10, h * 0.12); cr("#2f5fa8", 0.012, [[0.21, 0.58], [0.31, 0.58], [0.31, 0.70], [0.21, 0.70], [0.21, 0.58]]);
      for (const [x, t, col] of [[0.56, 0.46, "#2f5fa8"], [0.68, 0.58, "#8a4aa0"]]) { disc("#e6b58c", x * w, t * h, h * 0.05); cr(col, 0.02, [[x, t + 0.06], [x, 0.74]]); cr(col, 0.014, [[x - 0.05, t + 0.16], [x, t + 0.09], [x + 0.05, t + 0.16]]); cr(col, 0.014, [[x - 0.035, 0.86], [x, 0.74], [x + 0.035, 0.86]]); }
      cr("#7a4a28", 0.03, [[0.80, 0.76], [0.90, 0.76]]); cr("#7a4a28", 0.012, [[0.80, 0.86], [0.80, 0.76]]); cr("#7a4a28", 0.012, [[0.90, 0.86], [0.90, 0.76], [0.95, 0.66]]);
    });
    cell("quilt", (w, h) => { const cols = ["#3f6c8f", "#d9a441", "#b5523c", "#e8dcc0", "#5d8a5f", "#7b6a9e", "#e2b9a0"], n = 8, m = 6, a = w / n, b = h / m;
      for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { const col = cols[(x * 3 + y * 5 + (x * y) % 3) % 7]; fill(col, x * a, y * b, a + 1, b + 1); if ((x + y) % 2) { g.fillStyle = cols[(x + y * 2 + 3) % 7]; g.beginPath(); g.moveTo((x + 0.5) * a, y * b + b * 0.14); g.lineTo((x + 0.86) * a, (y + 0.5) * b); g.lineTo((x + 0.5) * a, y * b + b * 0.86); g.lineTo((x + 0.14) * a, (y + 0.5) * b); g.fill(); } else for (let k = 0; k < 9; k++) disc("rgba(255,255,255,.35)", (x + 0.2 + (k % 3) * 0.3) * a, (y + 0.2 + (k / 3 | 0) * 0.3) * b, a * 0.035); g.strokeStyle = "rgba(30,20,20,.35)"; g.lineWidth = S / 340; g.strokeRect(x * a, y * b, a, b); g.setLineDash([S / 170, S / 200]); g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = S / 900; g.strokeRect(x * a + a * 0.06, y * b + b * 0.06, a * 0.88, b * 0.88); g.setLineDash([]); } });
    cell("chart", (w, h) => { fill("#f1e3bd", 0, 0, w, h); fill("#7bb0c9", 0, 0, w, h * 0.06); for (let i = 0; i < 40; i++) fill("#6a4c35", 0, h * (0.08 + i * 0.023), w * (i % 5 ? 0.18 : 0.36), S / 700); for (const [y, col] of [[0.80, "#c0402f"], [0.66, "#c0402f"], [0.54, "#c0402f"], [0.44, "#c0402f"]]) { fill(col, w * 0.2, h * y, w * 0.7, S / 400); disc(col, w * 0.78, h * y, w * 0.05); } });
    cell("globe", (w, h) => { fill("#4d86b5", 0, 0, w, h); g.fillStyle = "#8cab62"; for (const [x, y, a, b, t] of [[0.18, 0.36, 0.09, 0.18, 0.4], [0.27, 0.68, 0.05, 0.17, 0.2], [0.52, 0.30, 0.07, 0.12, 0], [0.55, 0.60, 0.07, 0.19, -0.2], [0.72, 0.34, 0.15, 0.17, 0.2], [0.85, 0.72, 0.06, 0.08, 0]]) { g.beginPath(); g.ellipse(x * w, y * h, a * w, b * h, t, 0, 6.29); g.fill(); } fill("#eef2f2", 0, 0, w, h * 0.07); fill("#eef2f2", 0, h * 0.93, w, h); });
    [["photo1", "#8fc1df", "#5f8f56"], ["photo2", "#f0c48c", "#9b6b4a"], ["photo3", "#c3d8e6", "#6f86a0"]].forEach(([k, sky, land], i) => cell(k, (w, h) => { fill("#fbf8f0", 0, 0, w, h); fill(sky, w * 0.12, h * 0.1, w * 0.76, h * 0.8); g.save(); g.beginPath(); g.rect(w * 0.12, h * 0.1, w * 0.76, h * 0.8); g.clip(); g.fillStyle = land; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.62); g.lineTo(w * 0.34, h * (0.40 + i * 0.06)); g.lineTo(w * 0.60, h * 0.60); g.lineTo(w * 0.82, h * 0.46); g.lineTo(w, h * 0.62); g.lineTo(w, h); g.fill(); g.restore(); }));
    cell("page", (w, h) => { fill("#f7f4ea", 0, 0, w, h); for (let i = 1; i < 14; i++) fill("rgba(90,130,190,.5)", 0, h * i / 14, w, S / 900); fill("rgba(200,80,80,.6)", w * 0.14, 0, S / 700, h); g.strokeStyle = "#39406a"; g.lineWidth = S / 640; for (let i = 1; i < 10; i++) { g.beginPath(); for (let x = 0.18; x < 0.4 + 0.5 * ((i * 7) % 5) / 5; x += 0.012) g.lineTo(x * w, h * (i + 0.8) / 14 + Math.sin(x * 90 + i) * h * 0.012); g.stroke(); } });
    cell("sign", (w, h) => { fill("#c89a5c", 0, 0, w, h); for (let i = 0; i < 12; i++) fill("rgba(90,55,25,.22)", 0, rnd(0, h), w, S / 600); g.fillStyle = "#fbf3df"; g.font = `700 ${h * 0.62}px ${fa ? "Vazirmatn, Tahoma" : "Trebuchet MS"}, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(fa ? "نیما" : "NIMA", w * 0.5, h * 0.54); disc("#f3c34a", w * 0.10, h * 0.5, h * 0.12); disc("#f3c34a", w * 0.90, h * 0.5, h * 0.12); });
    cell("weave", (w, h) => { fill("#b9b9b9", 0, 0, w, h); for (let y = 0; y < h; y += 3) fill(`rgba(0,0,0,${rnd(0.03, 0.12)})`, 0, y, w, 1); for (let x = 0; x < w; x += 3) fill(`rgba(255,255,255,${rnd(0.03, 0.12)})`, x, 0, 1, h); });
    cell("kite", (w, h) => { fill("#d6452f", 0, 0, w / 2, h / 2); fill("#f2b632", w / 2, 0, w, h / 2); fill("#3f8fb5", 0, h / 2, w / 2, h); fill("#58a05a", w / 2, h / 2, w, h); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = texAniso(); _artSheets.set(key, t);
  }
  return _artSheets.get(key).clone();
}

// ---------- The dark: "The House at Night" ----------
// Nima's bedroom (and, on rung 4, the landing outside it) at night. Nothing
// hides in it: the old scene grew red-eyed "lurkers" that crept at you until
// you shone a light on them — the fear's own story, played straight. Here
// every scary moment is something the house or your own eyes really do (a
// creak, a branch on the glass, the fridge, a coat that looks like a person,
// two standby lights), and the coach asks you to name it. The flashlight and
// the match still work, and they're what they are in real life: relief that
// teaches nothing (a safety behaviour) — the coach says so.
function setupDark(scene, camera, level, levelIdx, ctx) {
  const dim = level.dimness != null ? level.dimness : 0.5;
  const rung = Math.max(0, Math.min(4, levelIdx || 0));
  const V = ctx || sceneContext("dark", levelIdx, false);
  const hall = rung === 3;
  const pieces = [];
  const add = (o) => { scene.add(o); pieces.push(o); return o; };
  const r = scene.userData && scene.userData.renderer;
  if (r) r.toneMappingExposure = 1.15;
  scene.background = new THREE.Color(0x010204);
  scene.fog = null;

  // ---- Kit ----
  // The furniture is built out of many small parts and drawn as one mesh per
  // material: colour lives in the vertices. Collision is separate (solid()).
  const LOW = sceneQuality() === "low";
  const plank = makePlankMaps(), plaster = makePlasterMaps(), rugMaps = makeRugMaps(), artTex = nightArt();
  // In the dark the eye sees shapes, not colours: uNight drains them, and any
  // light in the room (a match, the lantern) gives them back.
  const uNight = { value: 0 };
  const matte = (o) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 0.1, ...o });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = uNight;
      sh.fragmentShader = "uniform float uNight;\n" + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.24, 0.62, 0.14))), uNight);`);
    };
    m.customProgramCacheKey = () => "night";
    return m;
  };
  const floorMat = matte({ map: plank.albedo, normalMap: plank.normal, roughnessMap: plank.roughness, color: 0xb89a7a, roughness: 1 });
  const wallMat = matte({ map: plaster.albedo, normalMap: plaster.normal, vertexColors: true });
  const M = {
    plain: matte({ vertexColors: true, roughness: 0.62 }),
    cloth: matte({ vertexColors: true, map: artTex, roughness: 0.97 }),
    art: matte({ vertexColors: true, map: artTex, roughness: 0.8, side: THREE.DoubleSide }),
    wall: wallMat,
  };
  const bins = new Map(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _col = new THREE.Color();
  let frame = null;                       // the group the next parts belong to
  const at = (x, y, z, ry = 0) => { frame = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); };
  const room0 = () => { frame = null; };
  const put = (mat, geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (geo !== g) geo.dispose();
    for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k);
    g.applyMatrix4(_m4.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
    if (frame) g.applyMatrix4(frame);
    if (mat === "cloth") { const u = g.attributes.uv, [a, b, c, d2] = ART.weave; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); }
    _col.set(hex); const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = _col.r; col[i * 3 + 1] = _col.g; col[i * 3 + 2] = _col.b; }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (!bins.has(mat)) bins.set(mat, []);
    bins.get(mat).push(g);
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r0, r1, h, n = 14, open = false) => new THREE.CylinderGeometry(r0, r1, h, LOW ? Math.min(n, 10) : n, 1, open);
  const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, LOW ? 10 : 18, LOW ? 8 : 12).scale(sx, sy, sz);
  // A picture from the sheet on a w×h plane.
  const pic = (k, w, h, seg = 1) => { const g = new THREE.PlaneGeometry(w, h, seg, seg), u = g.attributes.uv, [a, b, c, d2] = ART[k]; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); return g; };
  // Rounded box: a subdivided box whose corners are pulled onto a radius.
  const rbox = (w, h, d, rad, seg = 4) => {
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
    const p = g.attributes.position, v = new THREE.Vector3(), inner = new THREE.Vector3();
    const hx = w / 2 - rad, hy = h / 2 - rad, hz = d / 2 - rad, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      inner.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
      v.sub(inner); if (v.lengthSq() > 1e-9) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(rad); }
      p.setXYZ(i, inner.x + v.x, inner.y + v.y, inner.z + v.z);
    }
    return g;
  };
  const solid = (w, h, d, x, y, z, ry = 0) => { const m = add(new THREE.Mesh(box(w, h, d), wallMat)); m.position.set(x, y, z); m.rotation.y = ry; m.visible = false; m.userData.noPick = true; };
  const mesh = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast && !IS_LOW_POWER; m.receiveShadow = true; m.userData.noCollide = true; return m; };
  const WOOD = 0xa87a4c, WOOD_D = 0x7d5836, WHITE = 0xe9e4d8, BRASS = 0xb89a5e;

  // ---- Shell ----
  // Bedroom: x −2.2…2.2, z −2.8…2.6, floor y −1, ceiling y 1.6. The landing
  // (rung 4): x −0.8…0.8, z −6.2…2.0.
  const R = hall ? { x0: -0.8, x1: 0.8, z0: -6.2, z1: 2.0, top: 1.5 } : { x0: -2.2, x1: 2.2, z0: -2.8, z1: 2.6, top: 1.6 };
  const W = R.x1 - R.x0, D = R.z1 - R.z0, H = R.top + 1, CX = (R.x0 + R.x1) / 2, CZ = (R.z0 + R.z1) / 2;
  const PAINT = hall ? 0xcfc6b4 : 0x9db6cc, LOWER = hall ? 0xe4ddcc : 0xe6e2d8;
  [plank.albedo, plank.normal, plank.roughness].forEach((t) => t && t.repeat.set(W / 1.4, D / 1.4));
  [plaster.albedo, plaster.normal].forEach((t) => t && t.repeat.set(1.6, 0.9));
  const floor = add(mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), floorMat, CX, -1, CZ, false));
  void floor;
  put("wall", new THREE.PlaneGeometry(W, D), 0xdcdde0, CX, R.top, CZ, Math.PI / 2);
  const wallBox = (w, h, x, y, z, ry = 0) => put("wall", box(w, h, 0.1), PAINT, x, y, z, 0, ry);
  // Window opening in the far wall (bedroom), or a small one at the end of
  // the landing. Built around the hole so the moonlight really comes through.
  const WIN = hall ? { cx: 0, cy: 0.55, hw: 0.35, hh: 0.45 } : { cx: 0.55, cy: 0.5, hw: 0.62, hh: 0.66 };
  {
    const z = R.z0, cy = (R.top - 1) / 2;
    const l = WIN.cx - WIN.hw - R.x0, rr = R.x1 - (WIN.cx + WIN.hw);
    wallBox(l, H, R.x0 + l / 2, cy, z);
    wallBox(rr, H, R.x1 - rr / 2, cy, z);
    const below = (WIN.cy - WIN.hh) + 1, above = R.top - (WIN.cy + WIN.hh);
    wallBox(WIN.hw * 2, below, WIN.cx, -1 + below / 2, z);
    wallBox(WIN.hw * 2, above, WIN.cx, R.top - above / 2, z);
  }
  // Near wall with the door you came in by (behind you at spawn).
  const DOOR = { cx: hall ? 0 : 0.2, hw: 0.45, top: 1.05 };
  {
    const z = R.z1, cy = (R.top - 1) / 2;
    const l = DOOR.cx - DOOR.hw - R.x0, rr = R.x1 - (DOOR.cx + DOOR.hw);
    if (l > 0.02) wallBox(l, H, R.x0 + l / 2, cy, z);
    if (rr > 0.02) wallBox(rr, H, R.x1 - rr / 2, cy, z);
    wallBox(DOOR.hw * 2, R.top - DOOR.top, DOOR.cx, DOOR.top + (R.top - DOOR.top) / 2, z);
    // the dark beyond the door (a short, unlit corridor)
    add(mesh(box(DOOR.hw * 2 + 0.2, 2.1, 1.2), new THREE.MeshStandardMaterial({ color: 0x12141a, roughness: 1, side: THREE.BackSide }), DOOR.cx, 0.05, z + 0.62, false));
    for (const sd of [-1, 1]) put("plain", box(0.07, 2.12, 0.13), WHITE, DOOR.cx + sd * (DOOR.hw + 0.03), 0.06, z);
    put("plain", box(DOOR.hw * 2 + 0.13, 0.07, 0.13), WHITE, DOOR.cx, DOOR.top + 0.03, z);
    // door leaf, ajar into the corridor
    at(DOOR.cx - DOOR.hw, -1, z + 0.02, -1.1); put("plain", box(DOOR.hw * 2 - 0.02, 2.03, 0.04), WHITE, DOOR.hw - 0.01, 1.015, 0); put("plain", ball(0.024), BRASS, DOOR.hw * 2 - 0.09, 1.0, -0.05); room0();
  }
  wallBox(D, H, R.x0 - 0.05, (R.top - 1) / 2, CZ, Math.PI / 2);
  wallBox(D, H, R.x1 + 0.05, (R.top - 1) / 2, CZ, Math.PI / 2);
  // White boarding to a rail at chair height, skirting, a cornice.
  {
    const RAIL = hall ? 0.02 : -0.12, zF = R.z0 + 0.052;
    for (const [w, x, z, ry] of [[W, CX, zF, 0], [D, R.x0 + 0.002, CZ, Math.PI / 2], [D, R.x1 - 0.002, CZ, -Math.PI / 2]]) {
      const n = Math.round(w / (hall ? 0.4 : 0.16)), off = (d2) => [x + Math.sin(ry) * d2, z + Math.cos(ry) * d2];
      const slab = (h, y, d2, hex) => { const [ox, oz] = off(d2 / 2); put("plain", box(w, h, d2), hex, ox, y, oz, 0, ry); };
      slab(RAIL + 1, (RAIL - 1) / 2, 0.012, LOWER); slab(0.045, RAIL + 0.02, 0.034, WHITE); slab(0.11, -0.945, 0.024, WHITE); slab(0.05, R.top - 0.025, 0.035, WHITE);
      for (let i = 1; i < n; i++) { const u = (i / n - 0.5) * w, [ox, oz] = off(0.014); put("plain", box(hall ? 0.03 : 0.006, RAIL + 0.9, 0.006), hall ? WHITE : 0xc4beb0, ox + Math.cos(ry) * u, (RAIL - 0.9) / 2, oz - Math.sin(ry) * u, 0, ry); }
    }
  }
  for (const [w, h, x, y] of [[0.06, WIN.hh * 2 + 0.06, WIN.cx - WIN.hw - 0.03, WIN.cy], [0.06, WIN.hh * 2 + 0.06, WIN.cx + WIN.hw + 0.03, WIN.cy],
    [WIN.hw * 2 + 0.12, 0.06, WIN.cx, WIN.cy + WIN.hh + 0.03]]) put("plain", box(w, h, 0.14), WHITE, x, y, R.z0 + 0.02);
  put("plain", box(WIN.hw * 2 + 0.24, 0.04, 0.24), WHITE, WIN.cx, WIN.cy - WIN.hh - 0.02, R.z0 + 0.07);
  put("plain", box(0.035, WIN.hh * 2, 0.05), WHITE, WIN.cx, WIN.cy, R.z0); put("plain", box(WIN.hw * 2, 0.035, 0.05), WHITE, WIN.cx, WIN.cy, R.z0);
  // A plant on the sill, black against the night.
  { const px = WIN.cx + WIN.hw * 0.62, py = WIN.cy - WIN.hh; put("plain", cyl(0.05, 0.036, 0.08), 0xb5653f, px, py + 0.04, R.z0 + 0.11); for (let i = 0; i < 9; i++) { const a = i * 0.698, l = 0.10 + (i % 3) * 0.035; put("plain", new THREE.ConeGeometry(0.014, l, 5).translate(0, l / 2, 0).scale(1, 1, 0.35), 0x4f7a45, px, py + 0.075, R.z0 + 0.11, 0.55 * Math.cos(a), a, 0.55 * Math.sin(a)); } }
  // The night outside: sky, moon, a branch, the roofs across the street, and
  // the neighbours' cat, who is out there every night.
  let outside = null;
  const moonlit = rung === 0 || rung === 2;
  // "Total dark" is a moonless, overcast night with the neighbours asleep: a
  // crescent and three lit windows made it the best-lit night of the five.
  const moonless = rung === 4;
  {
    const glass = add(mesh(new THREE.PlaneGeometry(WIN.hw * 2, WIN.hh * 2), new THREE.MeshStandardMaterial({ color: 0x0c1220, roughness: 0.08, transparent: true, opacity: 0.22 }), WIN.cx, WIN.cy, R.z0 - 0.01, false));
    glass.receiveShadow = false; glass.userData.noPick = true;
    const S = LOW ? 256 : 512, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d"); g.scale(S / 256, S / 256);
    const sky = g.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, "#1a2746"); sky.addColorStop(0.75, hall ? "#4a4a55" : "#3a4c72");
    g.fillStyle = sky; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < (moonless ? 14 : 60); i++) { g.fillStyle = `rgba(226,234,255,${(0.25 + Math.random() * 0.6) * (moonless ? 0.5 : 1)})`; const q = 0.5 + Math.random(); g.fillRect(Math.random() * 256, Math.random() * 170, q, q); }
    if (!hall && !moonless) { const m = g.createRadialGradient(92, 74, 4, 92, 74, 46); m.addColorStop(0, "rgba(214,226,255,.55)"); m.addColorStop(1, "rgba(214,226,255,0)"); g.fillStyle = m; g.fillRect(40, 20, 110, 110); g.fillStyle = "#eef2ff"; g.beginPath(); g.arc(92, 74, 11, 0.6, 4.9); g.quadraticCurveTo(82, 74, 92 + 11 * Math.cos(0.6), 74 + 11 * Math.sin(0.6)); g.fill(); }
    g.fillStyle = "#0b101c"; g.beginPath(); g.moveTo(0, 196); g.lineTo(58, 172); g.lineTo(116, 196); g.lineTo(116, 188); g.lineTo(256, 188); g.lineTo(256, 256); g.lineTo(0, 256); g.fill(); g.fillRect(136, 170, 12, 20);
    if (!moonless) for (const [x, y] of [[26, 212], [172, 208], [196, 208]]) { g.fillStyle = "#c99a52"; g.fillRect(x, y, 9, 12); g.fillStyle = "#0b101c"; g.fillRect(x + 4, y, 1, 12); }
    // the cat
    g.beginPath(); g.ellipse(222, 181, 8, 8.5, 0, 0, 6.29); g.ellipse(214, 171, 5, 4.6, 0, 0, 6.29); g.fill(); g.beginPath(); g.moveTo(209.5, 169); g.lineTo(210, 162); g.lineTo(214, 167); g.lineTo(218, 162); g.lineTo(218.5, 169); g.fill(); g.strokeStyle = "#0b101c"; g.lineWidth = 2.4; g.lineCap = "round"; g.beginPath(); g.moveTo(229, 186); g.quadraticCurveTo(244, 188, 242, 174); g.stroke();
    // the branch that taps the glass
    g.strokeStyle = "#080b12";
    const branch = (x, y, a, len, w) => { if (w < 0.6) return; const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); branch(x2, y2, a - 0.4 - Math.random() * 0.3, len * 0.72, w * 0.66); branch(x2, y2, a + 0.3 + Math.random() * 0.3, len * 0.68, w * 0.62); };
    branch(256, 60, Math.PI + 0.12, 46, 6);
    const outTex = new THREE.CanvasTexture(c); outTex.colorSpace = THREE.SRGBColorSpace;
    outside = add(new THREE.Mesh(new THREE.PlaneGeometry(WIN.hw * 2 + 0.9, WIN.hh * 2 + 0.8), new THREE.MeshBasicMaterial({ map: outTex, fog: false })));
    outside.position.set(WIN.cx, WIN.cy, R.z0 - 0.55); outside.userData.noCollide = true;
  }
  // Curtains: pleated fabric either side (drawn across on rung 1).
  const curtains = [];
  {
    const closed = rung === 1, curtainMat = matte({ color: hall ? 0xb9ab8e : 0xd8b46a, roughness: 0.97, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const cw = closed ? WIN.hw + 0.12 : hall ? 0.2 : 0.34, ch = WIN.hh * 2 + 0.55;
      const geo = new THREE.PlaneGeometry(cw, ch, 36, 4), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) / cw * Math.PI * (closed ? 13 : 9)) * 0.03 * (0.75 - 0.35 * p.getY(i) / ch));
      geo.computeVertexNormals();
      const m = add(mesh(geo, curtainMat, WIN.cx + side * (closed ? cw / 2 : WIN.hw + (hall ? 0 : 0.05)), WIN.cy + 0.1, R.z0 + 0.22));
      m.userData.baseX = m.position.x; m.userData.side = side; m.userData.w = cw;
      curtains.push(m);
    }
    put("plain", cyl(0.012, 0.012, WIN.hw * 2 + (hall ? 0.3 : 0.9), 8), WOOD_D, WIN.cx, WIN.cy + WIN.hh + 0.38, R.z0 + 0.22, 0, 0, Math.PI / 2);
  }

  // ---- Furniture ----
  let lampLight = null, lampShade = null;
  const COAT = hall ? { x: 0.74, z: -2.6, ry: -Math.PI / 2 } : { x: 2.14, z: 0.8, ry: -Math.PI / 2 };
  const LEDS = hall ? { x: 0.62, z: -5.95 } : { x: 1.98, z: -2.62 };
  const LAMP = hall ? { x: 0.60, y: -0.185, z: -4.98 } : { x: -0.33, y: -0.48, z: -2.46 };     // where the trial's lantern stands
  const BOOKS = [0xb5523c, 0x3f6c8f, 0xd9a441, 0x5d8a5f, 0x7b6a9e, 0xe2d3b4, 0x2f4a6a];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const books = (x0, x1, y, z, hMax) => { for (let x = x0; x < x1 - 0.03;) { const w = 0.022 + Math.random() * 0.026, h = hMax * (0.7 + Math.random() * 0.3), lean = Math.random() < 0.12 ? 0.16 : 0; put("plain", box(w, h, 0.16), pick(BOOKS), x + w / 2 + lean * h / 2, y + h / 2, z, 0, 0, -lean); x += w + 0.003 + lean * h; } };
  if (!hall) {
    // Bed along the left wall, head at the far wall: a slatted head and foot,
    // a patchwork quilt thrown over it, a bear on the pillow.
    at(-1.45, -1, -1.72);
    put("plain", rbox(1.42, 0.16, 2.02, 0.02, 2), WOOD, 0, 0.30, 0);
    for (const [z, h] of [[-1.03, 1.02], [1.03, 0.66]]) {
      for (const x of [-0.69, 0.69]) { put("plain", cyl(0.032, 0.036, h, 12), WOOD, x, h / 2, z); put("plain", ball(0.042), WOOD, x, h + 0.02, z); }
      put("plain", box(1.36, 0.06, 0.035), WOOD, 0, h - 0.07, z); put("plain", box(1.36, 0.05, 0.035), WOOD, 0, 0.42, z);
      for (let i = 0; i < 9; i++) put("plain", box(0.05, h - 0.5, 0.018), WOOD_D, -0.56 + i * 0.14, (h + 0.36) / 2, z);
    }
    put("cloth", rbox(1.32, 0.2, 1.96, 0.07), 0xf1ede2, 0, 0.47, 0);
    {   // the quilt: a soft sheet that lies over the mattress and hangs down its side
      const g = pic("quilt", 1.62, 1.42, LOW ? 14 : 26).rotateX(-Math.PI / 2), q = g.attributes.position;
      for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), over = Math.max(0, x - 0.66); q.setXYZ(i, Math.min(x, 0.66 + over * 0.14) - 0.02, 0.605 - over * 1.35 + 0.022 * Math.sin(x * 5.1 + 0.6) * Math.cos(z * 4.3) + 0.012 * Math.sin(z * 11 + x * 3) + (over > 0 ? 0.02 * Math.sin(z * 14) : 0), z + 0.24 + 0.03 * Math.sin(x * 4)); }
      g.computeVertexNormals(); put("art", g, 0xffffff);
      put("cloth", rbox(1.36, 0.055, 0.2, 0.025), 0xf4efe2, 0, 0.615, -0.50, 0.05, 0, 0.01);     // the sheet folded back over it
    }
    put("cloth", rbox(0.62, 0.15, 0.40, 0.07, 6), 0xf6f1e6, -0.30, 0.65, -0.76, -0.22, 0.05);
    put("cloth", rbox(0.60, 0.15, 0.40, 0.07, 6), 0xa9c4d8, 0.34, 0.65, -0.77, -0.25, -0.08);
    {   // the bear
      const F = 0x9a6b3f, F2 = 0xd3ab77, b = (r, x, y, z, hex = F, ...sc) => put("cloth", ball(r, ...sc), hex, 0.10 + x, 0.68 + y, -0.56 + z);
      b(0.10, 0, 0.10, 0, F, 1, 1.12, 0.9); b(0.062, 0, 0.09, 0.055, F2, 1, 1.1, 0.7); b(0.082, 0, 0.255, 0.01); b(0.036, 0, 0.235, 0.075, F2, 1.1, 0.85, 1);
      for (const sd of [-1, 1]) { b(0.030, sd * 0.062, 0.32, 0); b(0.036, sd * 0.112, 0.12, 0.05, F, 1, 1, 1.9); b(0.042, sd * 0.075, 0.02, 0.10, F, 1, 1, 1.8); put("plain", ball(0.009), 0x15100c, 0.10 + sd * 0.030, 0.955, -0.475); }
      put("plain", ball(0.012, 1.3, 0.9, 1), 0x15100c, 0.10, 0.925, -0.448);
    }
    solid(1.46, 0.75, 2.1, -1.45, -0.62, -1.72);
    // Nightstand: the lamp, the lantern's place, tomorrow's book.
    at(-0.46, -1, -2.54);
    put("plain", rbox(0.48, 0.5, 0.42, 0.015, 2), WOOD_D, 0, 0.25, 0); put("plain", box(0.52, 0.022, 0.45), WOOD, 0, 0.509, 0);
    for (const y of [0.36, 0.16]) { put("plain", box(0.40, 0.15, 0.016), WOOD, 0, y, 0.214); put("plain", ball(0.014), BRASS, 0, y, 0.232); }
    put("plain", ball(0.062, 1, 1.15, 1), 0x4f8199, -0.115, 0.592, 0.0); put("plain", cyl(0.045, 0.052, 0.014), 0x4f8199, -0.115, 0.527, 0); put("plain", cyl(0.008, 0.008, 0.10, 8), BRASS, -0.115, 0.70, 0);
    solid(0.48, 0.52, 0.42, -0.46, -0.74, -2.54);
    lampShade = add(mesh(cyl(0.085, 0.135, 0.17, 24, true), new THREE.MeshStandardMaterial({ color: 0xf0e2c4, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffc98a, emissiveIntensity: 0 }), -0.575, -0.205, -2.54, false));
    lampLight = add(new THREE.PointLight(0xffc48a, 0, 7, 2));
    lampLight.position.set(-0.575, -0.16, -2.54);
    // Only rung 1 switches the lamp on. A shadow-casting point light renders
    // its cube map — six passes over the room — every frame whether it is lit
    // or not, so the dark rungs don't pay for a lamp that stays off.
    lampLight.castShadow = !IS_LOW_POWER && rung === 0; lampLight.shadow.mapSize.set(512, 512); lampLight.shadow.bias = -0.002;
    // Wardrobe on the right wall, a ball and a box of old toys on top of it.
    at(1.88, -1, -0.55, -Math.PI / 2);
    put("plain", box(1.24, 1.96, 0.56), WOOD_D, 0, 1.0, 0); put("plain", box(1.32, 0.05, 0.62), WOOD, 0, 2.0, 0); put("plain", box(1.28, 0.08, 0.60), WOOD, 0, 0.04, 0);
    for (const x of [-0.305, 0.305]) {
      put("plain", box(0.58, 1.82, 0.026), WOOD, x, 1.04, 0.29);
      for (const [y, h] of [[1.48, 0.72], [0.60, 0.78]]) { put("plain", box(0.44, h, 0.012), WOOD_D, x, y, 0.304); put("plain", box(0.38, h - 0.06, 0.014), 0xb98a5a, x, y, 0.308); }
      put("plain", ball(0.018), BRASS, x > 0 ? 0.05 : -0.05, 1.05, 0.32);
    }
    for (const [x, y, hex] of [[-0.42, 1.36, 0xd6452f], [-0.24, 1.24, 0xf2c14e], [-0.36, 1.10, 0x5fa7d8]]) put("plain", cyl(0.034, 0.034, 0.003, 12), hex, x, y, 0.317, Math.PI / 2);   // stickers
    put("plain", box(0.44, 0.24, 0.34), 0xc9ab7c, 0.30, 2.145, 0.05, 0, 0.12); put("cloth", ball(0.115), 0xe7e3d6, -0.28, 2.14, 0.08);
    solid(0.6, 2.0, 1.28, 1.88, 0, -0.55);
    // Desk in the far right corner: homework, a globe, pencils, a lamp of its own.
    at(1.55, -1, -2.45);
    put("plain", box(1.16, 0.035, 0.58), WOOD, 0, 0.745, 0); put("plain", box(1.04, 0.09, 0.02), WOOD_D, 0, 0.68, 0.24);
    for (const [x, z] of [[-0.53, -0.24], [0.53, -0.24], [-0.53, 0.24], [0.53, 0.24]]) put("plain", box(0.045, 0.73, 0.045), WOOD_D, x, 0.365, z);
    put("art", pic("page", 0.21, 0.29).rotateX(-Math.PI / 2), 0xffffff, -0.20, 0.7645, 0.08, 0, 0.18); put("art", pic("page", 0.21, 0.29).rotateX(-Math.PI / 2), 0xf0ead8, -0.02, 0.7655, 0.10, 0, -0.06);
    put("plain", cyl(0.004, 0.004, 0.17, 6), 0xf2c14e, -0.10, 0.772, 0.14, 0, 0.9, Math.PI / 2);
    put("plain", cyl(0.036, 0.032, 0.10), 0x3f8fb5, 0.16, 0.81, -0.13); for (let i = 0; i < 5; i++) put("plain", cyl(0.004, 0.004, 0.15, 6), [0xd6452f, 0xf2c14e, 0x58a05a, 0x7b6a9e, 0x2f4a6a][i], 0.16 + Math.cos(i * 1.3) * 0.016, 0.87, -0.13 + Math.sin(i * 1.3) * 0.016, Math.cos(i * 1.3) * 0.16, 0, Math.sin(i * 1.3) * 0.16);
    { const gl = ball(0.105), u = gl.attributes.uv, [a, b, c, d2] = ART.globe; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); put("art", gl, 0xffffff, -0.42, 0.93, -0.12, 0, 0, 0.4); }
    put("plain", cyl(0.05, 0.065, 0.018), BRASS, -0.42, 0.772, -0.12); put("plain", new THREE.TorusGeometry(0.12, 0.005, 6, 20, Math.PI * 1.05), BRASS, -0.42, 0.93, -0.12, 0, 0, -1.2);
    books(0.27, 0.52, 0.763, -0.16, 0.24);
    solid(1.16, 0.76, 0.58, 1.55, -0.62, -2.45);
    // The chair, a jumper over its back; the school bag dropped beside it.
    at(1.35, -1, -1.85, 0.35);
    put("plain", rbox(0.44, 0.04, 0.42, 0.015, 2), WOOD, 0, 0.46, 0);
    for (const [x, z] of [[-0.19, -0.18], [0.19, -0.18]]) put("plain", cyl(0.018, 0.016, 0.46, 8), WOOD_D, x, 0.23, z);
    for (const x of [-0.19, 0.19]) put("plain", cyl(0.018, 0.018, 0.96, 8), WOOD_D, x, 0.48, 0.19);
    for (const y of [0.62, 0.76, 0.90]) put("plain", box(0.40, 0.06, 0.018), WOOD, 0, y, 0.19);
    put("cloth", rbox(0.48, 0.40, 0.09, 0.04, 6), 0x5d8a5f, 0, 0.80, 0.20); for (const sd of [-1, 1]) put("cloth", rbox(0.09, 0.42, 0.08, 0.035), 0x54805a, sd * 0.25, 0.66, 0.22, 0.05, 0, sd * 0.10);
    solid(0.42, 0.95, 0.42, 1.35, -0.52, -1.85);
    at(0.80, -1, -2.50, 0.2); put("cloth", rbox(0.32, 0.40, 0.17, 0.06, 6), 0xb5523c, 0, 0.20, 0, -0.10); put("cloth", rbox(0.24, 0.17, 0.07, 0.03), 0x8f3f2f, 0, 0.13, 0.10, -0.10); put("cloth", new THREE.TorusGeometry(0.045, 0.010, 6, 14, Math.PI), 0x6b2f24, 0, 0.395, -0.02);
    // Open shelves by the door: books, a robot, a boat, a trophy.
    at(-2.02, -1, 1.25, Math.PI / 2);
    for (const x of [-0.45, 0.45]) put("plain", box(0.025, 1.5, 0.28), WOOD, x, 0.75, 0);
    put("plain", box(0.9, 1.5, 0.012), WOOD_D, 0, 0.75, -0.13);
    for (let i = 0; i < 5; i++) put("plain", box(0.9, 0.024, 0.28), WOOD, 0, 0.03 + i * 0.365, 0);
    books(-0.42, 0.42, 0.045, 0.03, 0.30); books(-0.42, 0.06, 0.41, 0.03, 0.27); books(-0.10, 0.42, 0.775, 0.03, 0.27); books(-0.42, -0.12, 1.14, 0.03, 0.26);
    { const rb = (g, hex, x, y, z = 0.05) => put("plain", g, hex, 0.26 + x, 0.41 + y, z); rb(box(0.10, 0.11, 0.07), 0x9fb2bd, 0, 0.115); rb(box(0.075, 0.06, 0.06), 0xb9c8d0, 0, 0.21); for (const sd of [-1, 1]) { rb(box(0.026, 0.06, 0.04), 0x6d7f8a, sd * 0.026, 0.03); rb(box(0.022, 0.085, 0.03), 0x6d7f8a, sd * 0.066, 0.11); rb(ball(0.010), 0xf2c14e, sd * 0.017, 0.215, 0.085); } rb(cyl(0.003, 0.003, 0.05, 6), 0xd6452f, 0, 0.265); }
    put("plain", new THREE.ConeGeometry(0.07, 0.24, 4).rotateY(0.785).scale(1, 1, 0.12), 0xf6efe0, -0.28, 0.98, 0.04); put("plain", rbox(0.20, 0.05, 0.07, 0.02), 0xb5523c, -0.28, 0.825, 0.04);
    put("plain", cyl(0.05, 0.022, 0.10), 0xd9b04a, 0.18, 1.27, 0.03); put("plain", cyl(0.012, 0.035, 0.06), 0xd9b04a, 0.18, 1.18, 0.03);
    put("cloth", ball(0.10, 1, 1, 1), 0xe07b3a, 0.10, 1.605, 0.02);
    solid(0.3, 1.5, 0.92, -2.02, -0.25, 1.25);
    room0();
    // On the floor: the rug, a half-built tower, the football, two slippers.
    const rug = add(mesh(new THREE.PlaneGeometry(1.9, 1.3).rotateX(-Math.PI / 2), matte({ map: rugMaps.albedo, normalMap: rugMaps.normal, color: 0xc4a69a, roughness: 0.98 }), 0.1, -0.992, -0.35, false));
    void rug;
    const cube = (x, y, z, ry, hex) => put("plain", rbox(0.075, 0.075, 0.075, 0.008, 2), hex, x, -0.99 + 0.0375 + y * 0.075, z, 0, ry);
    [[0.80, 0, -0.62, 0.2, 0xd6452f], [0.88, 0, -0.60, -0.1, 0x3f8fb5], [0.84, 1, -0.61, 0.5, 0xf2c14e], [0.845, 2, -0.61, 0.1, 0x58a05a], [0.84, 3, -0.612, -0.3, 0xd6452f], [0.68, 0, -0.44, 0.7, 0xf2c14e], [0.98, 0, -0.42, 1.0, 0x58a05a]].forEach((q) => cube(...q));
    put("plain", ball(0.105), 0xe9e6dc, 1.38, -0.892, 0.42); for (const [a, e2] of [[0.3, 0.5], [1.6, 0.9], [2.6, 0.1], [-0.7, -0.1], [0.9, -0.5]]) { const n2 = new THREE.Vector3(Math.cos(a) * Math.cos(e2) * -1, Math.sin(e2), Math.sin(a) * Math.cos(e2)); put("plain", ball(0.036, 1, 1, 1), 0x23262c, 1.38 + n2.x * 0.0745, -0.892 + n2.y * 0.0745, 0.42 + n2.z * 0.0745); }
    for (const [x, ry] of [[-0.55, 0.15], [-0.41, -0.05]]) { put("cloth", rbox(0.095, 0.028, 0.245, 0.013, 6), 0x3f6c8f, x, -0.984, -0.95, 0, ry); put("cloth", rbox(0.10, 0.055, 0.12, 0.027, 6), 0x3f6c8f, x - Math.sin(ry) * 0.055, -0.965, -1.005, 0, ry); }
    [[0, 0.03, 0.1, 0x3f6c8f], [0.01, 0.065, -0.1, 0xd9a441], [-0.005, 0.095, 0.3, 0xb5523c]].forEach(([dx, y, ry, hex]) => { put("plain", box(0.20, 0.028, 0.27), hex, -0.30 + dx, -1 + y - 0.012, -1.92, 0, ry); });
    // On the walls.
    put("art", pic("poster", 0.66, 0.88), 0xffffff, -1.52, 0.72, R.z0 + 0.056);
    put("plain", box(0.60, 0.49, 0.025), WOOD_D, -2.183, 0.55, -0.2, 0, Math.PI / 2); put("art", pic("sea", 0.52, 0.41), 0xffffff, -2.168, 0.55, -0.2, 0, Math.PI / 2);
    put("art", pic("drawing", 0.36, 0.28), 0xffffff, -2.194, 0.74, 0.42, 0, Math.PI / 2, 0.05); put("art", pic("drawing", 0.30, 0.23).scale(-1, 1, 1), 0xf4e6d0, -2.194, 0.42, 0.50, 0, Math.PI / 2, -0.07);
    put("art", pic("chart", 0.17, 1.25), 0xffffff, 2.194, 0.42, 1.72, 0, -Math.PI / 2);
    { // a kite over the desk, its tail looping down
      const k = pic("kite", 0.44, 0.44).rotateZ(Math.PI / 4).scale(0.82, 1.1, 1); put("art", k, 0xffffff, 1.74, 0.86, R.z0 + 0.06, 0, 0, 0.12);
      for (let i = 0; i < 9; i++) put("plain", new THREE.PlaneGeometry(0.05, 0.026), [0xd6452f, 0xf2c14e, 0x3f8fb5][i % 3], 1.70 - 0.03 * i + 0.05 * Math.sin(i * 1.1), 0.47 - i * 0.045, R.z0 + 0.06, 0, 0, 0.5 + Math.sin(i * 2) * 0.6);
    }
    for (let i = 0; i < 17; i++) { const u = i / 16, x = -2.1 + u * 4.2, y = 1.46 - 0.10 * Math.sin((u * 2 % 1) * Math.PI); const tr = new THREE.BufferGeometry(); tr.setAttribute("position", new THREE.Float32BufferAttribute([-0.07, 0, 0, 0, -0.15, 0, 0.07, 0, 0], 3)); tr.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); tr.setAttribute("uv", new THREE.Float32BufferAttribute([0.7, 0.9, 0.7, 0.9, 0.7, 0.9], 2)); put("plain", tr, [0xd6452f, 0xf2c14e, 0x3f8fb5, 0x58a05a, 0xe9e4d8][i % 5], x, y, R.z0 + 0.075); }
    // A paper planet mobile turning over the desk.
    put("plain", cyl(0.0015, 0.0015, 0.42, 4), 0x2a2a30, 1.02, 1.39, -1.35); put("plain", cyl(0.004, 0.004, 0.62, 6), WOOD, 1.02, 1.18, -1.35, 0, 0.5, Math.PI / 2 + 0.06);
    [[-0.28, 0.20, 0.050, 0xe3b778], [-0.10, 0.34, 0.036, 0x5fa7d8], [0.08, 0.24, 0.070, 0xd98a5a], [0.29, 0.30, 0.042, 0xe8d199]].forEach(([u, l, q, hex]) => { const x = 1.02 + Math.cos(0.5) * u, z = -1.35 - Math.sin(0.5) * u; put("plain", cyl(0.0012, 0.0012, l, 4), 0x2a2a30, x, 1.18 - l / 2, z); put("plain", ball(q), hex, x, 1.18 - l - q, z); });
    put("cloth", new THREE.SphereGeometry(0.15, 28, 14).scale(1, 0.42, 1), 0xf2ecdc, 0, R.top - 0.03, -0.5);      // the ceiling light, off
  } else {
    // The landing: panelled doors (the first is Nima's), a runner, a
    // radiator, a hall table with the lantern's place, photographs, shoes.
    for (const [x, z, sd, mine] of [[-0.8, -1.0, 1, 1], [0.8, -3.9, -1, 0], [-0.8, -4.8, 1, 0]]) {
      at(x + sd * 0.004, -1, z, sd * Math.PI / 2);
      put("plain", box(0.84, 2.02, 0.045), 0xf0ebdf, 0, 1.01, 0.012);
      for (const [px2, py, pw, ph] of [[-0.19, 1.55, 0.28, 0.66], [0.19, 1.55, 0.28, 0.66], [-0.19, 0.62, 0.28, 0.82], [0.19, 0.62, 0.28, 0.82]]) { put("plain", box(pw, ph, 0.008), 0xcfc8b8, px2, py, 0.036); put("plain", box(pw - 0.06, ph - 0.06, 0.012), 0xf0ebdf, px2, py, 0.038); }
      for (const q of [-0.455, 0.455]) put("plain", box(0.08, 2.1, 0.06), WHITE, q, 1.05, 0.012); put("plain", box(0.99, 0.08, 0.06), WHITE, 0, 2.1, 0.012);
      put("plain", ball(0.026), BRASS, 0.34, 1.0, 0.075); put("plain", cyl(0.010, 0.010, 0.04, 8), BRASS, 0.34, 1.0, 0.05, Math.PI / 2);
      if (mine) { put("plain", box(0.44, 0.16, 0.014), WOOD_D, 0, 1.72, 0.048); put("art", pic("sign", 0.42, 0.14), 0xffffff, 0, 1.72, 0.057); }
    }
    add(mesh(new THREE.PlaneGeometry(0.86, 6.8).rotateX(-Math.PI / 2), matte({ map: rugMaps.albedo, normalMap: rugMaps.normal, color: 0xb9867a, roughness: 0.98 }), 0, -0.992, -2.2, false));
    rugMaps.albedo.wrapS = rugMaps.albedo.wrapT = THREE.RepeatWrapping; rugMaps.albedo.repeat.set(1, 6);
    if (rugMaps.normal) { rugMaps.normal.wrapS = rugMaps.normal.wrapT = THREE.RepeatWrapping; rugMaps.normal.repeat.set(1, 6); }
    for (let i = 0; i < 11; i++) put("plain", rbox(0.075, 0.52, 0.062, 0.018, 2), 0xe9e7e0, -0.735, -0.56, -3.2 + i * 0.08);
    put("plain", box(0.16, 0.025, 1.0), WOOD, -0.72, -0.26, -2.8); put("plain", cyl(0.012, 0.012, 0.16, 8), BRASS, -0.735, -0.92, -3.28);
    put("cloth", rbox(0.07, 0.10, 0.20, 0.03), 0xb5523c, -0.72, -0.20, -2.95, 0, 0.3); put("cloth", rbox(0.07, 0.10, 0.20, 0.03), 0xb5523c, -0.70, -0.20, -2.70, 0, -0.2);    // gloves drying
    put("plain", rbox(0.36, 0.03, 0.74, 0.01, 2), WOOD, 0.61, -0.2, -5.2); put("plain", box(0.32, 0.10, 0.68), WOOD_D, 0.62, -0.26, -5.2);
    for (const [x, z] of [[0.47, -5.52], [0.47, -4.88], [0.76, -5.52], [0.76, -4.88]]) put("plain", cyl(0.018, 0.012, 0.7, 8), WOOD_D, x, -0.65, z);
    put("plain", cyl(0.075, 0.04, 0.045), 0x4f8199, 0.60, -0.16, -5.42); put("plain", new THREE.TorusGeometry(0.02, 0.003, 5, 12), BRASS, 0.61, -0.142, -5.40, 1.2);
    for (const [k, z, y] of [["photo1", -1.95, 0.62], ["photo2", -2.35, 0.50], ["photo3", -3.35, 0.62]]) { put("plain", box(0.25, 0.32, 0.018), WOOD_D, -0.789, y, z, 0, Math.PI / 2); put("art", pic(k, 0.21, 0.28), 0xffffff, -0.777, y, z, 0, Math.PI / 2); }
    put("art", pic("drawing", 0.36, 0.28), 0xffffff, 0.796, 0.55, -0.6, 0, -Math.PI / 2, 0.04);
    for (const [x, z, ry, hex] of [[0.62, -1.75, 1.4, 0x3f6c8f], [0.62, -1.88, 1.6, 0x3f6c8f], [0.60, -2.12, 1.5, 0x6b4a34], [0.61, -2.27, 1.65, 0x6b4a34]]) { put("cloth", rbox(0.085, 0.05, 0.24, 0.022, 4), hex, x, -0.965, z, 0, ry); put("cloth", rbox(0.085, 0.09, 0.11, 0.03, 4), hex, x + 0.065, -0.945, z, 0, ry); }
    { // Nima's scooter against the wall
      const T = 0xd6452f; put("plain", rbox(0.10, 0.022, 0.50, 0.01, 2), T, 0.66, -0.89, 0.05, 0, 0, -0.10); for (const z of [-0.24, 0.34]) put("plain", new THREE.TorusGeometry(0.052, 0.018, 8, 18), 0x26282c, 0.66, -0.93, z, 0, Math.PI / 2);
      put("plain", cyl(0.014, 0.014, 0.74, 10), 0xb9c2c8, 0.70, -0.55, -0.20, 0.12, 0, -0.10); put("plain", cyl(0.012, 0.012, 0.34, 10), 0x26282c, 0.735, -0.18, -0.155, 0, 0, Math.PI / 2 - 0.10);
    }
    put("cloth", ball(0.15, 1, 0.55, 1), 0xf2ecdc, 0, R.top - 0.05, -1.4);
  }
  // The coat on a hook — the tall "figure" the dark makes of it: an empty
  // hood, shoulders, two empty sleeves, the hem in folds.
  let coat = null;
  {
    const g = [], fold = (rTop, rBot, y0, y1) => { const q = new THREE.CylinderGeometry(rTop, rBot, y1 - y0, LOW ? 20 : 34, 6, true), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), dn = 0.5 - p.getY(i) / (y1 - y0), a = Math.atan2(z, x), k = 1 + 0.10 * dn * Math.sin(a * 7) + 0.05 * dn * Math.sin(a * 11 + 1); p.setX(i, x * k); p.setZ(i, z * k * 0.55); } q.computeVertexNormals(); return q.translate(0, (y0 + y1) / 2, 0.10); };
    const CLOTH = 0x2b313c, DARK = 0x0d0f13, tint = (q, hex) => { const o = q.index ? q.toNonIndexed() : q, n = o.attributes.position.count, c = new Float32Array(n * 3); _col.set(hex); for (let i = 0; i < n; i++) c.set([_col.r, _col.g, _col.b], i * 3); o.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.push(o); };
    tint(fold(0.19, 0.29, 0.62, 1.70), CLOTH);
    tint(new THREE.SphereGeometry(0.20, 20, 10, 0, 6.2832, 0, 1.5708).scale(1.12, 0.62, 0.62).translate(0, 1.69, 0.10), CLOTH);
    // The hood hangs empty off the peg: a flattened bag, its opening dark.
    tint(new THREE.SphereGeometry(0.135, 18, 14).scale(1, 1.10, 0.62).rotateX(0.32).translate(0, 1.86, 0.07), CLOTH);
    tint(new THREE.SphereGeometry(0.098, 16, 10).scale(1, 1.18, 0.30).rotateX(0.32).translate(0, 1.835, 0.138), DARK);
    tint(new THREE.TorusGeometry(0.10, 0.016, 8, 22).scale(1, 1.18, 1).rotateX(0.32).translate(0, 1.835, 0.140), 0x8d7a5e);
    for (const sd of [-1, 1]) {
      tint(new THREE.CylinderGeometry(0.066, 0.056, 0.74, 14, 5, true).rotateZ(sd * 0.13).translate(sd * 0.275, 1.36, 0.10), CLOTH);
      tint(new THREE.SphereGeometry(0.074, 12, 8).translate(sd * 0.225, 1.70, 0.10), CLOTH);
      tint(new THREE.CylinderGeometry(0.061, 0.061, 0.05, 14, 1, true).rotateZ(sd * 0.13).translate(sd * 0.318, 1.02, 0.10), 0x8d7a5e);
      tint(new THREE.BoxGeometry(0.13, 0.12, 0.016).rotateX(-0.06).translate(sd * 0.125, 1.02, 0.232), 0x363d4a);
    }
    tint(new THREE.BoxGeometry(0.055, 1.02, 0.012).rotateX(-0.045).translate(0, 1.16, 0.232), 0x3a4250);
    for (let i = 0; i < 5; i++) tint(new THREE.CylinderGeometry(0.013, 0.013, 0.010, 10).rotateX(Math.PI / 2).translate(0, 1.56 - i * 0.19, 0.222 + i * 0.0085), 0xc9b48a);
    coat = add(mesh(mergeGeometries(g), matte({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide }), COAT.x, -1, COAT.z));
    coat.rotation.y = COAT.ry; coat.name = "coat";
    at(COAT.x, -1, COAT.z, COAT.ry); put("plain", box(0.62, 0.09, 0.02), WOOD, 0, 2.02, hall ? -0.045 : -0.045); for (const x of [-0.22, 0, 0.22]) put("plain", cyl(0.010, 0.012, 0.07, 8), BRASS, x, 2.01, 0, Math.PI / 2 - 0.35);
    put("cloth", rbox(0.09, 0.62, 0.035, 0.016, 4), 0xd9a441, 0.25, 1.70, 0.02, 0, 0, 0.04); room0();      // a scarf on the next peg
  }
  // Two standby lights low in the corner — the "eyes".
  for (const dx of [-0.05, 0.05]) add(mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: 0x3aff7a }), LEDS.x + (hall ? 0 : dx), -0.94, LEDS.z + (hall ? dx : 0), false));
  put("plain", box(hall ? 0.06 : 0.2, 0.04, hall ? 0.2 : 0.06), 0x16181c, LEDS.x, -0.975, LEDS.z);
  // Everything put() so far, one mesh per material.
  for (const [k, geos] of bins) { const m = add(mesh(mergeGeometries(geos), M[k], 0, 0, 0, k !== "wall")); m.name = "kit-" + k; geos.forEach((q) => q.dispose()); }
  bins.clear();

  // Glow-in-the-dark stars on the ceiling (and a paper moon): nothing while a
  // lamp is on, and the first thing your eyes give you back.
  let starMat = null;
  if (!hall) {
    const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, q = i % 2 ? 0.45 : 1; sh[i ? "lineTo" : "moveTo"](Math.sin(a) * q, Math.cos(a) * q); }
    starMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const N = 58, st = new THREE.InstancedMesh(new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2), starMat, N), o = new THREE.Object3D();
    const taken = [];
    for (let i = 0, tries = 0; i < N && tries < 900; tries++) {
      const x = R.x0 + 0.25 + Math.random() * (W - 0.5), z = R.z0 + 0.25 + Math.random() * (D - 0.6);
      if (Math.hypot(x, z + 0.5) < 0.3 || Math.hypot(x + 1.1, z + 1.5) < 0.35 || taken.some(([a, b]) => Math.hypot(a - x, b - z) < 0.22)) continue;
      taken.push([x, z]); o.position.set(x, R.top - 0.008, z); o.rotation.y = Math.random() * 6; o.scale.setScalar(0.022 + 0.032 * Math.random() ** 2); o.updateMatrix(); st.setMatrixAt(i++, o.matrix); st.count = i;
    }
    st.frustumCulled = false; st.userData.noCollide = st.userData.noPick = st.userData.ssaoSkip = true; add(st);
    const cr = new THREE.Shape(); cr.absarc(0, 0, 0.16, 0.9, 5.4, false); cr.quadraticCurveTo(-0.075, 0.0, 0.16 * Math.cos(0.9), 0.16 * Math.sin(0.9));
    const mo = add(mesh(new THREE.ShapeGeometry(cr, 20).rotateX(Math.PI / 2), starMat, -1.1, R.top - 0.008, -1.5, false)); mo.userData.ssaoSkip = true;
  }

  // ---- Light ----
  // Rung 1: bedside lamp. 2: curtains drawn, a plug-in night-light. 3: lights
  // off, moonlight through the window. 4: the landing, a faint streetlight at
  // its end. 5: nothing but the sky behind the glass — and your own eyes.
  //
  // NIGHT is what the eye makes of each rung: [the moment you step in, after
  // ~14 s in the dark]. The floor is never black, on any screen: on a phone a
  // pixel under ~14/255 is off, and "name three things by the night-light"
  // used to be asked in front of one.
  const NIGHT = [[0.35, 0.85], [0.35, 0.95], [0.28, 0.95], [0.24, 0.85], [0.09, 0.27]][rung]
    .map((v) => v * (LOW ? 1 : sceneQuality() === "high" ? 1.6 : 1.3));     // the post chain's AO and vignette eat into it
  const DRAIN = [0.65, 0.25, 0.62, 0.62, 0.90][rung];
  const SKY = [[0.9, 0.9], [0.55, 0.9], [0.8, 1.0], [0.6, 0.9], [0.14, 0.36]][rung];
  let eyeAdapt = rung === 0 ? 0.6 : 0, colour = rung === 0 ? 1 : 0;
  const hemi = add(new THREE.HemisphereLight(0x8ea6d8, 0x363640, NIGHT[0]));
  if (lampLight && rung === 0) { lampLight.intensity = 2.6; lampShade.material.emissiveIntensity = 0.9; }
  if (rung === 1) {
    // Low on the left wall: it throws the furniture's shadows long across the room.
    const nightLight = add(new THREE.SpotLight(0xffb070, 7, 6.5, 1.2, 0.7, 1.5));
    nightLight.position.set(-2.12, -0.60, 0.30); nightLight.target.position.set(0.4, -0.35, -1.1); add(nightLight.target);
    nightLight.castShadow = !IS_LOW_POWER; nightLight.shadow.mapSize.set(1024, 1024); nightLight.shadow.bias = -0.002; nightLight.shadow.camera.near = 0.08; nightLight.shadow.radius = 5;
    const glow = add(new THREE.PointLight(0xffa860, 0.5, 2.2, 2)); glow.position.set(-2.02, -0.58, 0.30);
    add(mesh(new THREE.SphereGeometry(0.035, 14, 10, 0, 6.2832, 0, 1.5708).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffe2bd, emissive: 0xffb070, emissiveIntensity: 1.3 }), -2.185, -0.60, 0.30, false));
  }
  let moon = null;
  if (rung !== 1) {
    moon = new THREE.SpotLight(hall ? 0xe4c896 : 0xa9c0ee, [1.5, 0, 8, 3.2, 0.12][rung], 16, hall ? 0.3 : 0.42, 0.6, 0);
    // The beam falls across the floor toward the wardrobe side, where the
    // coat hangs — so on the moonlit rung the "figure" is a silhouette.
    moon.position.set(WIN.cx - (hall ? 0 : 1.6), WIN.cy + (hall ? 1.2 : 2.2), R.z0 - (hall ? 2.5 : 3.6));
    moon.target.position.set(WIN.cx + (hall ? 0 : 1.3), hall ? -1 : -0.4, R.z0 + (hall ? 1.6 : 3.3));
    moon.castShadow = !IS_LOW_POWER && rung !== 0; moon.shadow.mapSize.set(1024, 1024); moon.shadow.bias = -0.0015; moon.shadow.camera.near = 0.5; moon.shadow.camera.far = 16;
    outside.castShadow = false;
    add(moon); add(moon.target);
  }
  // The room as the eye has it right now.
  const seeRoom = (lit = 0, d = 0) => {
    colour += (lit - colour) * Math.min(1, d * 3);
    uNight.value = DRAIN * (1 - colour);
    const k = eyeAdapt * eyeAdapt * (3 - 2 * eyeAdapt);
    hemi.intensity = NIGHT[0] + (NIGHT[1] - NIGHT[0]) * k;
    outside.material.color.setScalar(SKY[0] + (SKY[1] - SKY[0]) * k);
    if (starMat) { starMat.color.setRGB(0.34, 0.95, 0.48).multiplyScalar(lampLight.intensity > 0.3 ? 0.08 : 0.10 + 0.26 * k); }
  };
  seeRoom();

  // ---- Flashlight + match (kept: they're real, and the coach names what they do) ----
  const flashlight = new THREE.SpotLight(0xfff3dc, 0, 9, 0.42, 0.5, 2);
  flashlight.position.set(0, -0.05, 0); flashlight.target.position.set(0, -0.15, -1);
  camera.add(flashlight); camera.add(flashlight.target);
  if (!scene.children.includes(camera)) scene.add(camera);
  let flashlightHeld = false, matchT = 0, strikeAnim = 0, disposed = false, torchPausedT = 0, torchToldAt = -99;
  // The match's light exists from the start, at 0 — like the flashlight. Adding
  // a light mid-scene changes the light count, and three then recompiles every
  // lit program on the next frame: a freeze at the very moment the player
  // reaches for the match.
  // The light sits just behind the eye line, not at the flame: 7 cm from the
  // stick (and from the fingers that now hold it) an inverse-square light
  // burned both to a white bar. From here the room is lit as before and the
  // hand takes a warm, readable light.
  const matchLight = new THREE.PointLight(0xffb060, 0, 4, 2);
  matchLight.position.set(0.10, 0.07, 0.14); camera.add(matchLight);
  // The match: a 46 mm splint with a burnt head and a small teardrop flame,
  // pinched between thumb and index of the first-person hand (Hands.setHold).
  // Unlit materials — it is its own light source, and a lit stick this close
  // to any lamp blows out.
  const matchGroup = new THREE.Group();
  const stickMat = new THREE.MeshBasicMaterial({ color: 0xa98a5c });
  const matchStick = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0013, 0.046, 6), stickMat);
  matchStick.position.y = 0.015; matchGroup.add(matchStick);
  const matchHead = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), new THREE.MeshBasicMaterial({ color: 0x2a120a }));
  matchHead.scale.y = 1.5; matchHead.position.y = 0.0385; matchGroup.add(matchHead);
  const flameTex = (() => {
    const c = document.createElement("canvas"); c.width = 64; c.height = 128;
    const g = c.getContext("2d");
    // Teardrop: round at the base, drawn out to a point.
    const tear = () => { g.beginPath(); g.moveTo(32, 6); g.bezierCurveTo(37, 40, 54, 66, 54, 92); g.bezierCurveTo(54, 122, 10, 122, 10, 92); g.bezierCurveTo(10, 66, 27, 40, 32, 6); g.closePath(); };
    const body = g.createRadialGradient(32, 94, 3, 32, 80, 74);
    body.addColorStop(0, "rgba(255,252,236,1)"); body.addColorStop(0.22, "rgba(255,236,160,1)");
    body.addColorStop(0.50, "rgba(255,178,70,0.95)"); body.addColorStop(0.80, "rgba(255,110,30,0.55)");
    body.addColorStop(1, "rgba(255,70,10,0)");
    g.shadowColor = "rgba(255,130,40,0.75)"; g.shadowBlur = 9;
    tear(); g.fillStyle = body; g.fill();
    g.shadowBlur = 0;
    // The cool, almost clear base where the gas hasn't caught yet.
    g.globalCompositeOperation = "source-atop";
    const base = g.createRadialGradient(32, 114, 1, 32, 114, 20);
    base.addColorStop(0, "rgba(70,110,230,0.9)"); base.addColorStop(1, "rgba(70,110,230,0)");
    g.fillStyle = base; g.fillRect(0, 88, 64, 40);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glowTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,190,100,0.55)"); r.addColorStop(0.4, "rgba(255,150,60,0.16)"); r.addColorStop(1, "rgba(255,120,40,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const flameMat = new THREE.SpriteMaterial({ map: flameTex, transparent: true, opacity: 0, depthWrite: false });
  const matchFlame = new THREE.Sprite(flameMat);
  matchFlame.center.set(0.5, 0.10); matchFlame.scale.set(0.013, 0.029, 1); matchFlame.position.y = 0.0375;
  matchGroup.add(matchFlame);
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const matchGlow = new THREE.Sprite(glowMat);
  matchGlow.scale.set(0.11, 0.11, 1); matchGlow.position.y = 0.05; matchGroup.add(matchGlow);
  matchGroup.rotation.set(-0.18, 0, -0.22);
  matchGroup.position.set(0.15, -0.10, -0.40); matchGroup.visible = false;
  matchGroup.traverse((o) => { o.userData.noCollide = true; o.userData.noPick = true; });
  camera.add(matchGroup);
  // The torch, gripped overhand in the same fist; the beam itself is the
  // SpotLight above. Rides the hand (copied from its pose each frame).
  const torch = new THREE.Group();
  {
    // A little self-light: in a dark room a black torch in a dim fist was
    // invisible, and the hand looked like it was holding nothing.
    const tm = new THREE.MeshStandardMaterial({ color: 0x3c4048, roughness: 0.5, metalness: 0.4, emissive: 0x15171b });
    const hm = new THREE.MeshStandardMaterial({ color: 0x8d929b, roughness: 0.4, metalness: 0.5, emissive: 0x2c2e33 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.095, 14), tm);
    body.rotation.z = Math.PI / 2; body.position.x = 0.0025; torch.add(body);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.0150, 0.0225, 0.040, 16), hm);
    head.rotation.z = Math.PI / 2; head.position.x = 0.070; torch.add(head);
    torch.userData.head = hm;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0195, 16), new THREE.MeshBasicMaterial({ color: 0xfff3dc }));
    lens.rotation.y = Math.PI / 2; lens.position.x = 0.0905; torch.add(lens);
    torch.userData.lens = lens;
  }
  torch.visible = false;
  torch.traverse((o) => { o.userData.noCollide = true; o.userData.noPick = true; });
  camera.add(torch);
  const _pinch = new THREE.Vector3(), _torchOff = new THREE.Vector3();
  const MATCH_HOLD = { pos: [0.174, -0.133, -0.372], rot: [0.41, -0.24, -0.80], grip: "pinch" };
  const TORCH_HOLD = { pos: [0.165, -0.150, -0.42], rot: [0.22, 1.20, 0.0], grip: "fist" };

  // ---- The coach ----
  const D_COACH = [
    { sizeMul: 0.40, tau: 11, hFloor: 0.30 },
    { sizeMul: 0.52, tau: 12, hFloor: 0.32 },
    { sizeMul: 0.64, tau: 14, hFloor: 0.34 },
    { sizeMul: 0.74, tau: 16, hFloor: 0.36 },
    { sizeMul: 0.84, tau: 18, hFloor: 0.38 },
  ][rung];
  // The "dark heart": the far end of the room / landing. Walking into it,
  // away from the door you came in by, is the approach.
  const HEART = hall ? { x: 0, z: -5.2 } : { x: 0.4, z: -1.7 };
  const dZone = 1.9;
  // The skill star is naming what's really there (🔍): look at a thing in
  // the dark and say what it is. Reading the shapes is this fear's version
  // of reading the dog — attention ON the dark, not away from it. With the
  // lamp on; then by the night-light alone; then the tall shape itself; then
  // at the far end of the landing. (The last rung is sound only.)
  const dSkill = [
    { id: "name3",      icon: "🔍", verb: "name", need: 3, text: window.t("dc.d.gName3", "Name three things you can see") },
    { id: "nameDark",   icon: "🔍", verb: "name", need: 3, text: window.t("dc.d.gNameDark", "Name three things by the night-light — no flashlight") },
    { id: "nameShape",  icon: "🧥", verb: "name", text: window.t("dc.d.gNameShape", "Look at the tall shape and name it") },
    { id: "nameHall",   icon: "🔍", verb: "name", text: window.t("dc.d.gNameHall", "Walk to the end of the landing and name what's there") },
    { id: "threeSounds",icon: "👂", need: 3, text: window.t("dc.d.gSounds", "Stay through three sounds, no light") },
  ][rung];
  // Offered once the hold is met: one step further, never the rung's own star.
  const dDare = [
    { id: "lampOff",  icon: "💡", text: window.t("dare.d.lamp", "Tap the lamp and switch it off yourself") },
    { id: "curtain",  icon: "🌙", text: window.t("dare.d.curtain", "Go to the window and look past the curtain") },
    { id: "touchCoat",icon: "✋", text: window.t("dare.d.coat", "Walk up to the tall shape and touch it") },
    { id: "turnBack", icon: "🔄", text: window.t("dare.d.turn", "Turn your back to the far end for 5 seconds") },
    { id: "matchOut", icon: "🔥", verb: "match", text: window.t("dare.d.match", "Light a match, let it die, stay 8 seconds") },
  ][rung];
  let dareT = 0, burned = false, lampOn = rung === 0, coatTouch = 0, curtainOpen = 0;
  const coach = makeCreatureCoach({
    dare: dDare,
    kit: creatureKit("dark"),
    stage: document.getElementById("stage"),
    levelIdx: rung, intensity: rung >= 4 ? "apex" : rung >= 2 ? "alert" : "calm",
    dogName: window.t("coach.d.name", "the dark"), title: window.t(`level.dark.${rung}.title`, level.title),
    inZoneDist: dZone, nearD: 0.4, farSpan: 3.6,
    sizeMul: D_COACH.sizeMul, tau: D_COACH.tau, hFloor: D_COACH.hFloor,
    minHold: level.minHold || 12, coarse: IS_COARSE_POINTER,
    expect: (() => { const e = window.__pendingExpect; return (e && e.phobia === "dark" && e.level === levelIdx) ? e : null; })(),
    goals: [
      dSkill,
      { id: "read", icon: "👁", need: 2, text: window.t("dc.d.gRead2", "Read each sound and shape for what it is") },
      { id: "settle", icon: "〰", required: true, text: window.t("dc.gSettle", "Stay until your alarm settles") },
    ],
  });
  coach.setFoot(window.t(`dc.d.foot.${rung}`, ["lamp on", "night-light only", "moonlight only", "streetlight only", "no light"][rung]));
  window.__coach = coach;
  let lastDist = 9;
  if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(() => coach.target(), (st) => coach.pulse(st, "event", lastDist));
  const holdPolicy = {
    ...coach.holdPolicy,
    engaged: () => !flashlightHeld && matchT <= 0.05 && coach.holdPolicy.engaged(),
    ready: (sec, minHold) => {
      const ready = coach.holdPolicy.ready(sec, minHold);
      return !flashlightHeld && matchT <= 0.05 && ready;
    },
    label: (sec, minHold, engaged, ready) => flashlightHeld || matchT > 0.05
      ? { label: window.t("sc.d.lightPaused", "Paused while the light is on"), pill: window.t("dc.pPaused", "paused") }
      : coach.holdPolicy.label(sec, minHold, engaged, ready),
  };
  window.__holdPolicy = holdPolicy;
  const sig = (id) => {
    if (disposed || document.hidden || document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return false;
    // A read is of the dark, met in the dark: none while the torch is held
    // or a match burns, or before you're in it. (With the light on the
    // whole trial — never engaged, the trial paused — the read star still
    // landed off the house's creaks.)
    if (flashlightHeld || matchT > 0.05 || !coach.engaged) return false;
    return coach.signal(id, { dist: lastDist });
  };
  // Night-time happenings, one at a time, each a real thing.
  const EVENTS = ["creak", "hum", "creak"];
  if (!hall) EVENTS.push("tap");
  if (rung === 0 || rung === 2) EVENTS.push("curtain");
  let nextEventAt = 6 + Math.random() * 3, clock = 0, soundsHeard = 0, soundsInDark = 0;
  let figureSeen = false, eyesSeen = false, shadowSaid = false, moved = 0, prevX = null, prevZ = null;
  const _dir = new THREE.Vector3(), _to = new THREE.Vector3();
  const lookingAt = (x, y, z, cos = 0.93) => {
    camera.getWorldDirection(_dir); camera.getWorldPosition(_to);
    _to.set(x - _to.x, y - _to.y, z - _to.z).normalize();
    return _dir.dot(_to) > cos;
  };
  // ---- Naming what's there (the 🔍 button) ----
  // The thing nearest the middle of your view (within ~25°, a few metres)
  // gets its name said back — the same room as in daylight — and counts.
  const NAMEABLE = (hall ? [
    { k: "door", x: -0.8, y: 0, z: -1.0 }, { k: "door", x: 0.8, y: 0, z: -3.9 }, { k: "door", x: -0.8, y: 0, z: -4.8 },
    { k: "runner", x: 0, y: -1, z: -2.2 }, { k: "radiator", x: -0.74, y: -0.55, z: -2.8 },
    { k: "table", x: 0.62, y: -0.2, z: -5.2, end: true }, { k: "window", x: WIN.cx, y: WIN.cy, z: R.z0, end: true },
    { k: "coat", x: COAT.x, y: 0.6, z: COAT.z }, { k: "leds", x: LEDS.x, y: -0.94, z: LEDS.z, end: true },
  ] : [
    { k: "bed", x: -1.45, y: -0.45, z: -1.72 }, { k: "lamp", x: -0.575, y: -0.25, z: -2.54 },
    { k: "wardrobe", x: 1.88, y: 0, z: -0.55 }, { k: "desk", x: 1.55, y: -0.25, z: -2.45 },
    { k: "chair", x: 1.35, y: -0.4, z: -1.85 }, { k: "shelf", x: -2.02, y: -0.25, z: 1.25 },
    { k: "picture", x: -2.17, y: 0.55, z: -0.2 }, { k: "window", x: WIN.cx, y: WIN.cy, z: R.z0 },
    { k: "coat", x: COAT.x, y: 0.6, z: COAT.z }, { k: "rug", x: 0.1, y: -1, z: -0.35 },
    { k: "leds", x: LEDS.x, y: -0.94, z: LEDS.z, minRung: 3 },
  ]).filter((n) => rung >= (n.minRung || 0));
  const NAME_LABEL = {
    door: ["dc.d.n.door", "a door"], runner: ["dc.d.n.runner", "the runner"], radiator: ["dc.d.n.radiator", "the radiator"],
    table: ["dc.d.n.table", "the hall table"], window: ["dc.d.n.window", "the window"], coat: ["dc.d.n.coat", "a coat on a hook"],
    leds: ["dc.d.n.leds", "two standby lights"], bed: ["dc.d.n.bed", "the bed"], lamp: ["dc.d.n.lamp", "the bedside lamp"],
    wardrobe: ["dc.d.n.wardrobe", "the wardrobe"], desk: ["dc.d.n.desk", "the desk"], chair: ["dc.d.n.chair", "the chair"],
    shelf: ["dc.d.n.shelf", "the bookshelf"], picture: ["dc.d.n.picture", "a picture"], rug: ["dc.d.n.rug", "the rug"],
  };
  const namedIdx = new Set();
  let namedDark = 0, nameFlashT = 0;
  function nameWhatYouSee() {
    camera.getWorldDirection(_dir);
    const cp = camera.getWorldPosition(new THREE.Vector3());
    let best = -1, bestDot = 0.9;
    NAMEABLE.forEach((n, i) => {
      _to.set(n.x - cp.x, n.y - cp.y, n.z - cp.z);
      const dist = _to.length();
      if (dist > 6 || dist < 0.2) return;
      const dot = _dir.dot(_to.normalize());
      if (dot > bestDot) { bestDot = dot; best = i; }
    });
    const btnLbl = document.querySelector('.scene-cmd-bar[data-scene="dark"] [data-cmd="name"] > span:last-child');
    const flash = (txt) => {
      if (!btnLbl) return;
      if (!btnLbl.dataset.base) btnLbl.dataset.base = btnLbl.textContent;
      btnLbl.textContent = txt; nameFlashT = 1.8;
    };
    if (best < 0) { flash(window.t("dc.d.lookFirst", "Look at something")); return; }
    const n = NAMEABLE[best];
    const L = NAME_LABEL[n.k];
    const label = window.t(L[0], L[1]);
    const cap = label.charAt(0).toUpperCase() + label.slice(1);
    flash("✓ " + cap);
    const line = n.k === "coat" ? window.t("dc.d.namedCoat", "A coat on a hook — that's the tall shape.")
      : n.k === "leds" ? window.t("dc.d.namedLeds", "Two standby lights — a charger, not eyes.")
      : window.tf("dc.d.named", "{thing} — the same as in daylight.", { thing: cap });
    // Said now or not at all (ttl 1 s): queued behind a lesson, "the lamp —
    // same as in daylight" used to arrive seconds later, over the window.
    // And naming counts once you're IN the dark: the star used to land from
    // the doorway, before the trial had begun.
    const inIt = !!coach.engaged;
    if (window.PhobiaFX && window.PhobiaFX.contextPrompt) {
      window.PhobiaFX.contextPrompt(inIt ? line : window.t("dc.d.nameInside", "That's it — now walk in, and name things from inside the dark."), 2600, { ttl: 1 });
    }
    if (!inIt) return;
    const fresh = !namedIdx.has(best);
    namedIdx.add(best);
    coach.note("named");
    const lit = flashlightHeld || matchT > 0.05;
    if (!fresh) return;
    if (rung === 0) coach.goalCount("name3", namedIdx.size);
    if (rung === 1 && !lit) coach.goalCount("nameDark", ++namedDark);
    if (rung === 2 && n.k === "coat") coach.goalDone("nameShape");
    if (rung === 3 && n.end && controlsPos.z < -4.2) coach.goalDone("nameHall");
  }
  const controlsPos = { x: 0, z: 0 };
  function fireEvent(kind) {
    const A = window.PhobiaAudio;
    if (kind === "creak") {
      const px = R.x0 + 0.4 + Math.random() * (W - 0.8), pz = R.z0 + 0.4 + Math.random() * (D - 0.8);
      try { A && A.floorCreak && A.floorCreak({ x: px, y: -1, z: pz }); } catch {}
      coach.pulse(0.22, "sound", lastDist); coach.note("creak"); sig("creak");
    } else if (kind === "tap") {
      try { A && A.windowTap && A.windowTap({ x: WIN.cx, y: WIN.cy, z: R.z0 }, 3); } catch {}
      coach.pulse(0.2, "sound", lastDist); coach.note("tap"); setTimeout(() => sig("tap"), 900);
    } else if (kind === "hum") {
      try { A && A.fridgeHum && A.fridgeHum(4.5, { x: 0, y: -4, z: 0 }); } catch {}
      coach.pulse(0.12, "sound", lastDist); coach.note("hum"); setTimeout(() => sig("hum"), 4600);
    } else if (kind === "curtain") {
      curtainSway = 1; coach.note("curtain"); sig("curtain");
    }
    if (kind !== "curtain") {
      soundsHeard++;
      if (coach.engaged && !flashlightHeld && matchT <= 0.05) { soundsInDark++; if (rung === 4) coach.goalCount("threeSounds", soundsInDark); }
    }
  }
  let curtainSway = 0;
  // ---- The dares ----
  const _hand = new THREE.Vector3(), _palmN = new THREE.Vector3(-1, 0.1, 0);
  function stepDare(d, px, pz, lightOn) {
    if (dDare.id === "lampOff") { dareT = lampOn ? 0 : dareT + d; if (dareT > 2) coach.dareDone(); }
    // At the window the curtains draw themselves aside for you.
    else if (dDare.id === "curtain") {
      if (Math.abs(px - WIN.cx) < 0.9 && pz < R.z0 + 1.35 && lookingAt(WIN.cx, WIN.cy, R.z0, 0.8)) curtainOpen = Math.max(curtainOpen, 0.01);
      if (curtainOpen > 0) dareT += d;
      if (dareT > 3) coach.dareDone();
    }
    else if (dDare.id === "touchCoat") {
      const near = Math.hypot(px - COAT.x, pz - COAT.z) < 1.05 && lookingAt(COAT.x, 0.35, COAT.z, 0.75), hh = active && active.hands;
      if (near) {
        dareT += d;
        if (hh && hh.setReachTarget) hh.setReachTarget(_hand.set(COAT.x - 0.17, 0.36, COAT.z + 0.10), { hand: "right", grip: "flat", normal: _palmN, palm: true, maxReach: 0.9 });
        if (dareT > 0.9) coatTouch = Math.max(coatTouch, 1);
        if (dareT > 1.8) { hh?.clearReachTarget?.(); coach.dareDone(); }
      } else if (dareT > 0) { dareT = 0; hh?.clearReachTarget?.(); }
    }
    else if (dDare.id === "turnBack") {
      camera.getWorldDirection(_dir);
      dareT = pz < HEART.z + 2.4 && _dir.z > 0.55 && !lightOn ? dareT + d : 0;
      if (dareT > 5) coach.dareDone();
    }
    else if (dDare.id === "matchOut") {
      if (matchT > 0.05) { burned = true; dareT = 0; } else if (burned) { dareT = flashlightHeld ? 0 : dareT + d; if (dareT > 8) coach.dareDone(); }
    }
  }
  function livelyCloth(d) {
    if (curtainOpen > 0) {
      curtainOpen = Math.min(1, curtainOpen + d * 0.7);
      const k = 1 - 0.55 * curtainOpen * curtainOpen * (3 - 2 * curtainOpen);
      for (const c of curtains) { c.scale.x = k; c.position.x = c.userData.baseX + c.userData.side * c.userData.w * (1 - k) / 2; }
    }
    if (coatTouch > 0) { coatTouch = Math.max(0, coatTouch - d * 0.35); coat.rotation.x = Math.sin(clock * 3.2) * 0.045 * coatTouch; }
  }

  // ---- Command bar ----
  function lightMatch() {
    matchT = 1; strikeAnim = 1;
    try { window.PhobiaAudio && window.PhobiaAudio.indicatorClick && window.PhobiaAudio.indicatorClick(); } catch {}
    coach.safety("match");
  }
  function wireDarkCmds() {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="dark"]');
    if (!bar || bar.dataset.wired === "1") return;
    bar.dataset.wired = "1";
    const fb = bar.querySelector('[data-cmd="flashlight"]');
    if (fb) {
      const press = (e) => { e.stopPropagation(); flashlightHeld = true; fb.classList.add("pressed"); coach.safety("light"); };
      const release = () => { flashlightHeld = false; fb.classList.remove("pressed"); };
      fb.addEventListener("pointerdown", press); fb.addEventListener("pointerup", release);
      fb.addEventListener("pointerleave", release); fb.addEventListener("pointercancel", release);
    }
    const nb = bar.querySelector('[data-cmd="name"]');
    if (nb) nb.onclick = (e) => { e.stopPropagation(); nameWhatYouSee(); };
    const mb = bar.querySelector('[data-cmd="match"]');
    if (mb) mb.onclick = (e) => { e.stopPropagation(); lightMatch(); };
  }
  const timers = [setTimeout(wireDarkCmds, 0)];
  // The bedside lamp is a real lamp: tap it (or press E beside it) and it goes
  // off, and on again. Only the first rung starts with it lit.
  const canvasEl = r ? r.domElement : null, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downX = 0, downY = 0, downId = -1;
  const lampHit = hall || rung !== 0 ? null : add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), new THREE.MeshBasicMaterial()));
  if (lampHit) { lampHit.position.set(-0.575, -0.30, -2.54); lampHit.visible = false; lampHit.userData.noCollide = lampHit.userData.noPick = true; }
  function switchLamp() {
    if (!lampHit || Math.hypot(controlsPos.x + 0.575, controlsPos.z + 2.54) > 3.2) return;
    lampOn = !lampOn;
    try { window.PhobiaAudio?.indicatorClick?.(); } catch {}
    if (!lampOn) eyeAdapt = 0; else coach.safety("light");
  }
  const onDown = (e) => { downX = e.clientX; downY = e.clientY; downId = e.pointerId; };
  const onUp = (e) => {
    if (e.pointerId !== downId || Math.hypot(e.clientX - downX, e.clientY - downY) > 8) return;
    const b = canvasEl.getBoundingClientRect();
    ray.setFromCamera(ndc.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera);
    if (ray.intersectObject(lampHit).length) switchLamp();
  };
  if (lampHit && canvasEl) { canvasEl.addEventListener("pointerdown", onDown); canvasEl.addEventListener("pointerup", onUp); }
  const onKey = (e) => {
    if (e.code === "KeyE" && e.type === "keydown" && !e.repeat && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { switchLamp(); return; }
    if (e.code !== "KeyF" || e.repeat || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    if (e.type === "keydown") { flashlightHeld = true; coach.safety("light"); } else flashlightHeld = false;
  };
  const releaseLight = () => {
    flashlightHeld = false;
    document.querySelector('.scene-cmd-bar[data-scene="dark"] [data-cmd="flashlight"]')?.classList.remove("pressed");
  };
  window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKey);
  window.addEventListener("blur", releaseLight);
  document.addEventListener("visibilitychange", releaseLight);

  const spawnZ = hall ? 1.4 : 1.95;
  return {
    controls: {
      mode: "walkable",
      initialPos: [0, 0, spawnZ], initialYaw: 0, initialPitch: -0.04,
      bounds: { minX: R.x0 + 0.35, maxX: R.x1 - 0.35, minZ: R.z0 + 0.35, maxZ: R.z1 - 0.35 },
      runSpeed: 1.85,
      speed: 1.1, lookSpeed: 0.0035,
      cameraModeLocked: "fp",
    },
    hands: { skinColor: 0xd4a07a, sleeveColor: 0x1a1c22 },
    bloom: { strength: 0.35, threshold: 0.9 },
    environment: false,
    surface: hall ? "soft" : "wood",
    groundY: -1,
    lantern: { x: LAMP.x, y: LAMP.y, z: LAMP.z, mount: "ground", ry: 0.4, scale: hall ? 0.95 : 0.85, maxI: 0.8, kindleAt: "end" },
    afterPose() {
      const hh = active?.hands;
      if (!hh || hh.cameraMode !== "fp") return;
      const wantTorch = flashlightHeld, wantMatch = !wantTorch && matchT > 0.05;
      const hk = hh._holdK || 0, held = hh._holdLast && hh._holdLast.src;
      // Match: at the pinch, once the fingers have closed on it.
      if (wantMatch && held === MATCH_HOLD) {
        hh.getPinchPoint(_pinch);
        matchGroup.position.copy(_pinch);
        matchGroup.visible = hk > 0.35;
      } else if (matchGroup.visible && !wantMatch) matchGroup.visible = false;
      // Torch: in the palm, along the knuckle line, lens out past the little finger.
      const showTorch = held === TORCH_HOLD && hk > 0.25 && (wantTorch || hk > 0.5);
      if (showTorch) {
        torch.quaternion.copy(hh.right.quaternion);
        torch.position.copy(_torchOff.set(0, -0.026, -0.036).applyQuaternion(hh.right.quaternion)).add(hh.right.position);
      }
      torch.visible = !!showTorch;
      // The beam leaves the lens, not the eye: from the eye it lit the
      // torch and the fist holding it to a white blob.
      if (showTorch) {
        flashlight.position.copy(_torchOff.set(0.094, 0, 0).applyQuaternion(torch.quaternion)).add(torch.position);
        flashlight.target.position.set(flashlight.position.x * 0.25, -0.20, -2.2);
      } else if (flashlight.intensity < 0.05) { flashlight.position.set(0, -0.05, 0); flashlight.target.position.set(0, -0.15, -1); }
      const on = Math.min(1, flashlight.intensity / 14);
      torch.userData.lens.material.color.setScalar(0.12 + 0.88 * on);
      torch.userData.head.emissive.setRGB(0.03 + 0.20 * on, 0.03 + 0.18 * on, 0.035 + 0.13 * on);
    },
    update(t, controls, dt) {
      const d = Math.min(0.1, dt || 0.016);
      clock += d;
      if (!controls) return;
      // Flashlight + match.
      flashlight.intensity += ((flashlightHeld ? 14 : 0) - flashlight.intensity) * Math.min(1, d * 9);
      if (matchT > 0 && matchLight) {
        matchT = Math.max(0, matchT - d * 0.2);
        const flick = 1 + Math.sin(t * 18) * 0.15 + (Math.random() - 0.5) * 0.1;
        matchLight.intensity = matchT * flick * 2.7;
        flameMat.opacity = Math.min(1, matchT * 2.2);
        glowMat.opacity = Math.min(1, matchT * 1.6) * (0.75 + 0.25 * flick);
        // The flame shrinks as the match burns down, and never holds still.
        const fs = 0.55 + 0.45 * Math.min(1, matchT * 1.6);
        matchFlame.scale.set(0.013 * fs * (1 + Math.sin(t * 23) * 0.06), 0.029 * fs * (0.92 + 0.14 * flick), 1);
        matchFlame.material.rotation = Math.sin(t * 7.3) * 0.07;
        strikeAnim = Math.max(0, strikeAnim - d * 4);
      } else if (matchLight) { matchLight.intensity = 0; flameMat.opacity = 0; glowMat.opacity = 0; matchGroup.visible = false; }
      // The hand that holds them. A lit match is pinched in the fingers; the
      // torch sits in the fist while its button is held (the torch wins).
      {
        const hh = active && active.hands;
        const fp = hh && hh.setHold && hh.cameraMode !== "tp";
        const wantTorch = flashlightHeld, wantMatch = !wantTorch && matchT > 0.05;
        if (fp) {
          if (wantTorch) hh.setHold(TORCH_HOLD);
          else if (wantMatch) { MATCH_HOLD.pos[0] = 0.174 + strikeAnim * 0.05; MATCH_HOLD.pos[1] = -0.133 - strikeAnim * 0.05; hh.setHold(MATCH_HOLD); }
          else if (hh._hold) hh.clearHold();
        } else {
          torch.visible = false;
          if (wantMatch) { matchGroup.position.set(0.15, -0.10, -0.40); matchGroup.visible = true; }
        }
      }
      const lightOn = flashlightHeld || matchT > 0.05;
      // Curtain stirs.
      if (curtainSway > 0) {
        curtainSway = Math.max(0, curtainSway - d * 0.35);
        for (const c of curtains) { c.rotation.x = Math.sin(clock * 2.1 + c.userData.side) * 0.06 * curtainSway; c.position.x = c.userData.baseX + Math.sin(clock * 1.7) * 0.02 * curtainSway; }
      }
      // The coach.
      const px = controls.position.x, pz = controls.position.z;
      if (coach.dareOpen) stepDare(d, px, pz, lightOn);
      if (curtainOpen > 0 || coatTouch > 0) livelyCloth(d);
      controlsPos.x = px; controlsPos.z = pz;
      if (nameFlashT > 0) {
        nameFlashT -= d;
        if (nameFlashT <= 0) { const lb = document.querySelector('.scene-cmd-bar[data-scene="dark"] [data-cmd="name"] > span:last-child'); if (lb && lb.dataset.base) lb.textContent = lb.dataset.base; }
      }
      // Eyes adapt, over about 14 s: the shapes come back first, then their
      // names. A light undoes it, as it does for real eyes.
      if (flashlightHeld || matchT > 0.05) eyeAdapt = Math.max(0, eyeAdapt - d * 0.5);
      else eyeAdapt = Math.min(1, eyeAdapt + d / 14);
      if (lampLight && rung === 0) {
        lampLight.intensity += ((lampOn ? 2.6 : 0) - lampLight.intensity) * Math.min(1, d * 14);
        lampShade.material.emissiveIntensity = lampLight.intensity * 0.35;
      }
      seeRoom(lightOn || (rung === 0 && lampOn) ? 1 : window.__rungHoldComplete ? 0.6 : 0, d);
      const dh = Math.hypot(px - HEART.x, pz - HEART.z);
      lastDist = dh + (flashlightHeld ? 2.2 : matchT > 0.05 ? 1.4 : 0);
      // Standing in the dark with the torch on pauses the trial — say so,
      // instead of leaving "walk into the dark to begin" up while they're in it.
      if (flashlightHeld && dh < dZone && !window.__rungHoldComplete) {
        torchPausedT += d;
        if (torchPausedT > 1.5 && clock - torchToldAt > 12) {
          torchToldAt = clock;
          try { window.PhobiaFX && window.PhobiaFX.contextPrompt && window.PhobiaFX.contextPrompt(
            window.t("sc.d.torchPause", "The light keeps the dark away, so the trial waits while it's on. Let it go when you're ready."), 4500); } catch {}
        }
      } else torchPausedT = 0;
      const facing = lookingAt(HEART.x, -0.2, HEART.z, 0.5) ? 1 : 0.3;
      // (Renderer size, not clientWidth — no forced reflow per frame.)
      if (active && active.renderer) active.renderer.getSize(_coachSize); else _coachSize.set(0, 0);
      const sw = _coachSize.x;
      coach.update(d, {
        dist: lastDist, gaze: facing, dogToward: 0,
        px, pz, dogX: HEART.x, dogZ: HEART.z,
        onScreen: true, dogGazing: false, trust: null,
        anchorX: sw / 2, anchorY: 0, stageW: sw, stageH: 0, exposureBlocked: lightOn,
      });
      const eng = coach.engaged;
      if (prevX != null) moved += Math.hypot(px - prevX, pz - prevZ);
      prevX = px; prevZ = pz;
      // Scheduled happenings — quiet once the trial is complete, unless its
      // read star is still open: then the house carries on a little, so the
      // star you stayed for is still there to earn.
      if (clock > nextEventAt && (!window.__rungHoldComplete || coach.goalOpen("read") || coach.goalOpen("threeSounds"))) {
        fireEvent(EVENTS[Math.floor(Math.random() * EVENTS.length)]);
        nextEventAt = clock + 10 + Math.random() * 8;
      }
      // Things you notice by looking.
      const coatY = 0.6;
      if (!figureSeen && rung >= 1 && clock > 5 && lookingAt(COAT.x, coatY, COAT.z) && Math.hypot(px - COAT.x, pz - COAT.z) < 5) {
        if (sig("figure")) { figureSeen = true; coach.note("figure"); coach.pulse(0.18, "shape", lastDist); }
      }
      if (!eyesSeen && rung >= 3 && clock > 5 && lookingAt(LEDS.x, -0.94, LEDS.z, 0.95)) {
        if (sig("eyes")) { eyesSeen = true; coach.note("eyes"); coach.pulse(0.16, "shape", lastDist); }
      }
      if (!shadowSaid && eng && coach.alarm > 32 && clock > 14 && Math.random() < d * 0.05) {
        if (sig("shadow")) { shadowSaid = true; coach.note("shadow"); }
      }
      // Rung goals.
      // (Rungs 1–4's stars land in nameWhatYouSee.)
      void soundsHeard;
      // Completion beat: the house goes quiet.
      if (window.__rungHoldComplete && coach.everSettled) coach.goalDone("settle");
    },
    dispose() {
      disposed = true;
      timers.forEach((id) => clearTimeout(id));
      window.removeEventListener("blur", releaseLight);
      document.removeEventListener("visibilitychange", releaseLight);
      try { window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); } catch {}
      if (lampHit && canvasEl) { canvasEl.removeEventListener("pointerdown", onDown); canvasEl.removeEventListener("pointerup", onUp); }
      try { active?.hands?.clearReachTarget?.(); } catch {}
      try {
        const ev = coach.evidence();
        ev.notes.moved = +moved.toFixed(1);
        if (hall) ev.notes.hall = 1;
        window.__lastTrialEvidence = Object.assign(ev, { phobia: "dark", level: levelIdx, ts: Date.now() });
      } catch {}
      try { coach.dispose(); } catch {}
      try { if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(null); } catch {}
      try { if (window.__holdPolicy === holdPolicy) window.__holdPolicy = null; } catch {}
      try { if (window.__coach === coach) window.__coach = null; } catch {}
      try { const bar = document.querySelector('.scene-cmd-bar[data-scene="dark"]'); if (bar) bar.dataset.wired = ""; } catch {}
      void disposed; void pieces;
    },
  };
}

export { setupDark };
