// The park: the everyday place for the dog trials (src/app/places.js). A dog
// lawn inside a low iron railing, in a town park, by day on every trial: big
// trees, benches, a gravel path past the gate, and the dog's owner standing by
// with the lead in their hand. It stands in for the yard (./yard.js) and is as
// big as the yard, so the trials keep their distances; nothing else about it
// is meant to frighten anyone.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FENCE, GATE, SKY_FRAG, FRONT_NORMAL, KEEP_ALPHA, baked, bakeNoise, canvas, cutout, finish, dirOf, fitShadow, vnoise } from "./yard.js";
import { FLOOR, clamp01, mix, smooth, isLow, nz, noise as kitNoise, rng, bakedOnce, surface, makeWood, at, box, lathe, cyl, rod, bar, Room } from "./room-kit.js";
import { sceneQuality } from "./renderer.js";
import { buildAvatarFigure } from "./avatar.js";
import { warmHead } from "./human-head.js";

const col = (h) => new THREE.Color(h);

// ---------- Hours ----------
// `light` and `disc` as in the yard: degrees from straight ahead, right is
// positive, and height. The sun is behind you or to one side of you, so the
// dog is always seen in good light.
const DAY = { top: 0x2f6fb4, mid: 0x78aede, hz: 0xcfe2ec, gain: 1.0, cloud: 0xffffff, cloudShade: 0xc3d2de, cover: 0.92, glow: 0xfff2d8, glowI: 0.10, sun: 0, rim: 0xfff4e0, rimK: 0.35 };
const HOURS = [
  { ...DAY, key: 0xffedcf, keyI: 4.4, light: [-112, 44], hemiSky: 0xb7d2ec, hemiGnd: 0x7d8a50, hemiI: 2.5, cloudAmt: 0.54, haze: 0.0075 },                    // morning
  { ...DAY, key: 0xfff5e2, keyI: 4.8, light: [-128, 50], hemiSky: 0xbcd6ee, hemiGnd: 0x80904f, hemiI: 2.6, cloudAmt: 0.55, haze: 0.0055 },                    // late morning
  { ...DAY, key: 0xfff8ea, keyI: 4.7, light: [140, 56], hemiSky: 0xc4d9ec, hemiGnd: 0x82904f, hemiI: 2.8, cloudAmt: 0.62, haze: 0.0055 },                     // noon, some cloud
  { ...DAY, key: 0xfff0d6, keyI: 4.6, light: [128, 46], hemiSky: 0xb9d2ea, hemiGnd: 0x7f8b4e, hemiI: 2.6, cloudAmt: 0.55, haze: 0.0065 },                     // afternoon
  { ...DAY, key: 0xffdcae, keyI: 4.4, light: [154, 37], hemiSky: 0xb3c8e2, hemiGnd: 0x84874c, hemiI: 2.6, top: 0x3a72ae, mid: 0x8fb8da, hz: 0xf1e2c6, cloudShade: 0xd9cfc4, cloudAmt: 0.55, haze: 0.0075, rimK: 0.5 },  // late afternoon
];
const CONDITIONS = [{ hour: "morning", weather: "clear" }, { hour: "morning", weather: "clear" }, { hour: "noon", weather: "clear" }, { hour: "afternoon", weather: "clear" }, { hour: "afternoon", weather: "clear" }];

// How the realm treats the player here (see dogs.js).
const SET = { grade: 0.3, travelerTone: 1, bloom: { strength: 0.10, threshold: 0.98 }, lanternMax: 0.5, bird: { color: 0x6a5647, scale: 1.0, y: -0.235 }, props: { mug: 0xf1ece0, block: 0x3c7f8f, ball: 0xd6e04a } };

// The lie of the land: flat as far as the path, then lawns that rise a little.
const land = (x, z) => {
  const r = Math.max(0, Math.hypot(Math.max(0, Math.abs(x) - 9), Math.max(0, -z - 12, z - 11)));
  return r ? smooth(0, 16, r) * ((vnoise(x * 0.045 + 7, z * 0.045 + 3) - 0.35) * 2.6 + r * 0.012) : 0;
};
// The gravel: a path along the far side of the railing, and one from the gate
// away across the lawns. (Said twice, here and in the ground's shader.)
const pathZ = (x) => -8.15 - 0.9 * Math.sin(x * 0.085 + 0.4);
const laneX = (z) => 0.2 + 7.5 * smooth(-9, -40, z) * Math.sin((z + 9) * 0.065);

// ---------- Textures ----------
// Mown grass from above: thousands of short strokes. 1.5 m to the tile.
const LAWN_M = 1.5;
function bakeLawn() {
  const S = isLow() ? 512 : 1024, k = S / 1024, [c, g] = canvas(S, S), R = rng(31);
  g.fillStyle = "#566a35"; g.fillRect(0, 0, S, S);
  const tone = ["#48592d", "#515f32", "#596c37", "#61753c", "#687b41", "#6f8247", "#75824c"];
  g.lineCap = "round";
  for (let i = 0, n = isLow() ? 12000 : 34000; i < n; i++) {
    const x = R() * S, y = R() * S, a = R() * 6.2832, l = (8 + R() * 15) * k, up = i / n;
    g.strokeStyle = tone[Math.min(6, Math.floor(R() * 3.2 + up * 3.4))]; g.globalAlpha = 0.45 + R() * 0.35; g.lineWidth = (1.1 + R() * 1.5) * k;
    for (const ox of x < 32 * k ? [0, S] : x > S - 32 * k ? [0, -S] : [0]) for (const oy of y < 32 * k ? [0, S] : y > S - 32 * k ? [0, -S] : [0]) {
      g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
    }
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return finish(t, true);
}
const makeGravel = bakedOnce((low) => surface(low ? 256 : 512, 0.9, (u, v, o) => {
  const a = nz(3, u * 3, v * 3), b = nz(3, u * 1 + 0.4, v * 1 + 0.2), c = nz(2, u, v), l = 0.66 + (a - 0.5) * 0.46 + (b - 0.5) * 0.30 + (c - 0.5) * 0.12;
  o[0] = l * 1.04; o[1] = l * 0.94; o[2] = l * 0.77; o[3] = a * 0.004; o[4] = 0.95;
}));
// Two leaves of one page: a spray of leaves, and a spray of blossom that takes
// whatever colour its card has.
function bakeLeaves() {
  const T = isLow() ? 128 : 256, k = T / 256, R = rng(12), [c, g] = canvas(T * 2, T);
  const leaf = (x, y, a, l, w, fill, rib) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = fill; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.1, -w, l, 0); g.quadraticCurveTo(-l * 0.1, w, -l, 0); g.fill();
    if (rib) { g.strokeStyle = "rgba(255,255,220,.20)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-l * 0.8, 0); g.lineTo(l * 0.8, 0); g.stroke(); } g.restore();
  };
  g.save(); g.scale(k, k);
  for (let i = 0; i < 620; i++) {
    const a = R() * 6.2832, q = Math.pow(R(), 0.60) * 119, l = i / 620, x = 128 + Math.cos(a) * q, y = 128 + Math.sin(a) * q;
    leaf(x, y, a + (R() - 0.5) * 2.4, 6 + R() * 4.6, 4.2 + R() * 3, `hsl(${78 + R() * 22},${26 + R() * 14}%,${20 + l * 22 + R() * 9}%)`, l > 0.6);
  }
  for (let i = 0; i < 84; i++) {
    const a = R() * 6.2832, q = Math.pow(R(), 0.6) * 112, x = 384 + Math.cos(a) * q, y = 128 + Math.sin(a) * q, s = 7 + R() * 5;
    for (let p = 0; p < 6; p++) { const b = p / 6 * 6.2832 + R(); g.fillStyle = `hsl(0,0%,${82 + R() * 18}%)`; g.beginPath(); g.ellipse(x + Math.cos(b) * s * 0.7, y + Math.sin(b) * s * 0.7, s * 0.62, s * 0.42, b, 0, 7); g.fill(); }
    g.fillStyle = "#c79a30"; g.beginPath(); g.arc(x, y, s * 0.34, 0, 7); g.fill();
  }
  g.restore();
  return cutout(c, g, [62, 88, 36]);
}
// The lawn's own blades, and daisies.
function bakeBlades() {
  const T = isLow() ? 64 : 128, k = T / 128, R = rng(8), [c, g] = canvas(T * 2, T); g.save(); g.scale(k, k);
  const blade = (x, top, lean, w, h) => { const q = g.createLinearGradient(0, 128, 0, top); q.addColorStop(0, `hsl(${h},32%,33%)`); q.addColorStop(1, `hsl(${h - 6},31%,47%)`); g.fillStyle = q; g.beginPath(); g.moveTo(x - w, 129); g.quadraticCurveTo(x + lean * 0.2, (128 + top) / 2, x + lean, top); g.quadraticCurveTo(x + lean * 0.3 + w, (128 + top) / 2, x + w, 129); g.fill(); };
  for (let i = 0; i < 44; i++) blade(6 + R() * 116, 22 + R() * 74, (R() - 0.5) * 46, 2.2 + R() * 1.8, 82 + R() * 18);
  for (let i = 0; i < 9; i++) blade(146 + R() * 92, 60 + R() * 50, (R() - 0.5) * 40, 2, 86 + R() * 14);
  for (let i = 0; i < 4; i++) {
    const x = 150 + i * 26 + R() * 10, y = 22 + R() * 34; g.strokeStyle = "#5c7a35"; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 4, 128); g.lineTo(x, y); g.stroke();
    g.fillStyle = "#f7f6f0"; for (let p = 0; p < 11; p++) { const a = p / 11 * 6.2832; g.beginPath(); g.ellipse(x + Math.cos(a) * 7.5, y + Math.sin(a) * 4.6, 5, 2.4, a, 0, 7); g.fill(); }
    g.fillStyle = "#e6b52f"; g.beginPath(); g.ellipse(x, y, 4.2, 3, 0, 0, 7); g.fill();
  }
  g.restore();
  return cutout(c, g, [84, 116, 48]);
}
// Trees in leaf, seen from a way off: four to a page.
function bakeFarTrees() {
  const T = sceneQuality() === "high" ? 384 : 192, k = T / 256, R = rng(58), [c, g] = canvas(T * 4, T);
  for (let n = 0; n < 4; n++) {
    g.save(); g.beginPath(); g.rect(n * T, 0, T, T); g.clip(); g.translate(n * T, 0); g.scale(k, k);
    g.strokeStyle = "#4e4234"; g.lineCap = "round"; g.lineWidth = 13; g.beginPath(); g.moveTo(128, 258); g.lineTo(127, 150); g.stroke();
    for (const s of [-1, 1]) { g.lineWidth = 6; g.beginPath(); g.moveTo(128, 200); g.lineTo(128 + s * 40, 130); g.stroke(); }
    const tall = n === 1, hue = [92, 84, 100, 88][n], B = [];
    for (let i = 0; i < 15; i++) { const a = R() * 6.2832, q = Math.sqrt(R()); B.push([128 + Math.cos(a) * q * (tall ? 42 : 74), (tall ? 104 : 112) + Math.sin(a) * q * (tall ? 74 : 56), 26 + R() * 18]); }
    B.sort((a, b) => b[1] - a[1]);
    for (const [x, y, r] of B) for (let i = 0; i < 330; i++) {
      const a = R() * 6.2832, q = Math.sqrt(R()) * r, X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q, lit = clamp01(0.52 - (Y - y) / r * 0.40 - (X - x) / r * 0.12 + (118 - y) / 260 + (R() - 0.5) * 0.3);
      g.fillStyle = `hsl(${hue - 4 + (R() - 0.5) * 16},${25 + R() * 9}%,${15 + lit * 29}%)`; g.beginPath(); g.ellipse(X, Y, 2.2 + R() * 2.4, 1.5 + R() * 1.5, R() * 3, 0, 7); g.fill();
    }
    g.restore();
  }
  return cutout(c, g, [52, 76, 34]);
}
// All round, past the last trees: more trees, and the roofs of the town.
function bakeTown() {
  const W = isLow() ? 1024 : 2048, H = W / 16, k = H / 128, R = rng(90), [c, g] = canvas(W, H), w = W / k;
  g.save(); g.scale(k, k);
  for (let x = 0; x < w;) {
    const b = 34 + R() * 60, h = 34 + R() * 34; if (R() < 0.55) { x += b * 1.6; continue; }
    const l = 74 + R() * 9; g.fillStyle = `hsl(${34 + R() * 16},${16 + R() * 14}%,${l}%)`; g.fillRect(x, 118 - h, b, h);
    g.fillStyle = `hsl(${14 + R() * 12},${20 + R() * 12}%,${60 + R() * 6}%)`; g.beginPath(); g.moveTo(x - 3, 118 - h); g.lineTo(x + 7, 109 - h); g.lineTo(x + b - 7, 109 - h); g.lineTo(x + b + 3, 118 - h); g.fill();
    g.fillStyle = `hsl(208,16%,${l - 17}%)`; for (let i = 6; i < b - 6; i += 9) for (let j = 6; j < h - 4; j += 11) g.fillRect(x + i, 118 - h + j, 4, 6);
    x += b + 4 + R() * 90;
  }
  for (const [y, s, l0, n] of [[96, 15, 60, 260], [106, 17, 52, 300]]) for (let i = 0; i < n; i++) {
    const x = R() * w, r = s * (0.55 + R() * 0.7), Y = y + (R() - 0.4) * 8;
    for (const ox of [0, x < 30 ? w : -w]) for (let j = 0; j < 26; j++) { const a = R() * 6.2832, q = Math.sqrt(R()) * r, X = x + ox + Math.cos(a) * q, Z = Y + Math.sin(a) * q * 0.8; g.fillStyle = `hsl(${104 + R() * 24},${20 + R() * 7}%,${l0 - 6 - (Z - Y) / r * 8 + R() * 5}%)`; g.beginPath(); g.arc(X, Z, 1.6 + R() * 2.4, 0, 7); g.fill(); }
  }
  g.fillStyle = "hsl(104,24%,48%)"; g.fillRect(0, 113, w, 15);
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return finish(t, false);
}

const GROUND_HEAD = `#include <common>
varying vec3 vGW; uniform sampler2D uLawn, uGravel, uNoise;`;
const GROUND_MAP = `
{
  vec2 w = vGW.xz;
  vec4 n = texture2D(uNoise, w * 0.09); float n2 = texture2D(uNoise, w * 0.55 + 0.3).r;
  vec3 T = texture2D(uLawn, w / ${LAWN_M.toFixed(2)}).rgb;
#ifdef GROUND_FINE
  mat2 ro = mat2(0.79, -0.61, 0.61, 0.79);
  T = mix(T, texture2D(uLawn, ro * w / ${LAWN_M.toFixed(2)} * 0.63 + 0.31).rgb, smoothstep(0.38, 0.62, n.g));
#endif
  // Mown in stripes, dry here and there, trodden thin on the way to the gate.
  T *= vec3(0.98, 1.0, 0.94); T *= 1.0 + 0.055 * smoothstep(-0.25, 0.25, sin(w.x * 2.3 + w.y * 0.25)) + (n.g - 0.5) * 0.36;
  T = mix(T, T * vec3(1.22, 1.08, 0.80), smoothstep(0.50, 0.80, n.r) * 0.55);
  float d = w.x - (0.20 + 0.50 * sin((w.y + 6.2) * 0.56)), worn = exp(-d * d / 0.16) * smoothstep(7.5, 4.0, w.y) * step(-8.0, w.y) * smoothstep(0.30, 0.66, n2 * 0.7 + n.r * 0.4);
  T = mix(T, vec3(0.19, 0.145, 0.080) * (0.72 + 0.56 * n2), worn * 0.38);
  // gravel
  float z0 = -8.15 - 0.9 * sin(w.x * 0.085 + 0.4), a = 1.05 - abs(w.y - z0);
  float k = clamp((-w.y - 9.0) / 31.0, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k);
  float x0 = 0.2 + 7.5 * k * sin((w.y + 9.0) * 0.065), b = w.y < -6.3 ? 0.92 - abs(w.x - x0) : -1.0;
  float g = max(a, b) + (n2 - 0.5) * 0.16, path = smoothstep(-0.03, 0.05, g);
  vec3 G = texture2D(uGravel, w / 0.9).rgb * (0.80 + 0.34 * n.g) * vec3(0.80, 0.76, 0.68);
  T *= 1.0 - 0.30 * smoothstep(-0.14, -0.01, g) * (1.0 - path);
  diffuseColor.rgb = mix(T, G, path);
}`;

// ---------- Leaves ----------
// Every leaf in the park near enough to see is on a card in one mesh. A crown
// is a heap of rounded boughs; each card is lit as part of the whole crown, so
// it has a sunny side and a shady one the way a tree has.
class Leaves {
  constructor(low) { this.low = low; this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  card(x, y, z, nx, ny, nz2, size, r, tile, c, k) {
    const f = new THREE.Vector3(nx, ny, nz2).add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.5)).normalize();
    const u = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(f).normalize().multiplyScalar(size / 2), v = u.clone().cross(f).normalize().multiplyScalar(size / 2), b = this.p.length / 3;
    for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.p.push(x + u.x * a + v.x * d, y + u.y * a + v.y * d, z + u.z * a + v.z * d); this.n.push(nx, ny, nz2);
      this.uv.push((tile + 0.02 + (a + 1) * 0.48) / 2, 0.02 + (d + 1) * 0.48); this.c.push(c.r * k, c.g * k, c.b * k);
    }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  crown(cx, cy, cz, R, H, { seed = 1, n = 260, size = 1.25, hue = 0xffffff, boughs = 9, flower = null, flowers = 0 }) {
    const r = rng(seed), C = col(hue), B = [[0, 0, 0, 0.62]], q = this.low ? 0.42 : 1, s0 = this.low ? size * 1.45 : size, F = flower && col(flower), N = new THREE.Vector3();
    for (let i = 0; i < boughs; i++) { const a = i / boughs * 6.2832 + r() * 0.7, e = r() * 2 - 0.75, k = Math.sqrt(Math.max(0.1, 1 - e * e * 0.6)); B.push([Math.cos(a) * 0.56 * k, e * 0.52, Math.sin(a) * 0.56 * k, 0.34 + r() * 0.14]); }
    for (let i = 0; i < n * q; i++) {
      const b = B[i % B.length], a = r() * 6.2832, y = r() * 2 - 1, k = Math.sqrt(1 - y * y), inner = r() < 0.28 ? 0.62 : 0.86 + r() * 0.2;
      const x = b[0] + Math.cos(a) * k * b[3] * inner, yy = b[1] + y * b[3] * inner, z = b[2] + Math.sin(a) * k * b[3] * inner;
      N.set(x * 0.8 + Math.cos(a) * k * 0.35, yy * 0.8 + y * 0.35 + 0.18, z * 0.8 + Math.sin(a) * k * 0.35).normalize();
      const depth = clamp01(Math.hypot(x, yy, z)), bloom = F && inner > 0.8 && r() < flowers;
      this.card(cx + x * R, cy + yy * H, cz + z * R, N.x, N.y, N.z, s0 * (0.75 + r() * 0.5) * (bloom ? 0.6 : 1), r, bloom ? 1 : 0, bloom ? F : C, (bloom ? 1 : mix(0.42, 1.12, depth * depth) * (0.80 + 0.26 * clamp01(yy * 0.7 + 0.5))) * (0.88 + r() * 0.24));
    }
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return new THREE.Mesh(g, mat);
  }
}
// A trunk or a bough: rings along a bend, `rad(t)` thick, rough as bark is.
function limb(pts, rad, { sides = 11, seg = 9, seed = 1, rough = 0.10 } = {}) {
  if (isLow()) { sides = Math.max(6, sides - 4); seg = Math.max(3, seg - 4); }
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), F = cv.computeFrenetFrames(seg), P = [], C = [], I = [], v = new THREE.Vector3();
  for (let j = 0; j <= seg; j++) {
    const t = j / seg, c = cv.getPointAt(t), R = rad(t);
    for (let i = 0; i <= sides; i++) {
      const a = (i % sides) / sides * 6.2832, e = nz(2, a / 6.2832, t * 0.5 + seed * 0.37) - 0.5;
      v.copy(F.normals[j]).multiplyScalar(Math.cos(a)).addScaledVector(F.binormals[j], Math.sin(a)).multiplyScalar(R * (1 + e * rough * 2)); P.push(c.x + v.x, c.y + v.y, c.z + v.z);
      const k = 0.82 + e * 0.75; C.push(k, k, k);
    }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < sides; i++) { const p = j * (sides + 1) + i, q = p + sides + 1; I.push(p, p + 1, q, q, p + 1, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

// ---------- The furniture ----------
const IRON = 0x24382f, SLAT = 0xa9774a, SLAT2 = 0x9b6b41;
// Facing +z before it is turned: cast ends, seven slats.
function bench(K, x, z, ry, L = 1.5) {
  const M = at(x, FLOOR, z, 0, ry), add = (kind, g, c, m, o) => { g.applyMatrix4(m); return K.add(kind, g, c, M, o); };
  for (const [y, d, tilt] of [[0.440, 0.17, 0], [0.440, 0.055, 0], [0.436, -0.06, 0.03], [0.428, -0.17, 0.06]]) add("wood", box(L, 0.030, 0.095, 0.006), d > 0.1 ? SLAT : SLAT2, at(0, y, d, tilt), { wood: true, vary: 0.10 });
  for (const [y, d] of [[0.565, -0.265], [0.685, -0.292], [0.805, -0.319]]) add("wood", box(L, 0.088, 0.026, 0.006), SLAT, at(0, y, d, -0.22), { wood: true, vary: 0.10 });
  for (const s of [-1, 1]) {
    const X = s * (L / 2 - 0.16);
    add("iron", rod([[X, 0.0, 0.24], [X, 0.16, 0.19], [X, 0.405, 0.20], [X, 0.415, 0], [X, 0.40, -0.20], [X, 0.60, -0.30], [X, 0.86, -0.355]], 0.017, 26, 7), IRON, at(0, 0, 0));
    add("iron", rod([[X, 0.40, -0.18], [X, 0.18, -0.24], [X, 0.0, -0.34]], 0.017, 10, 7), IRON, at(0, 0, 0));
    add("iron", rod([[X, 0.42, 0.19], [X, 0.60, 0.21], [X, 0.655, 0.10], [X, 0.645, -0.28]], 0.013, 16, 7), IRON, at(0, 0, 0));
    for (const d of [0.24, -0.34]) add("iron", cyl(0.030, 0.012, 10), IRON, at(X, 0, d));
  }
}
function lampPost(K, x, z, arm = 0) {
  K.add("iron", lathe([[0, 0], [0.115, 0], [0.115, 0.10], [0.085, 0.14], [0.078, 0.55], [0.090, 0.60], [0.052, 0.68], [0.043, 1.6], [0.036, 2.95], [0.055, 2.99], [0.036, 3.03], [0.10, 3.10], [0.11, 3.13]], 14), IRON, at(x, FLOOR, z));
  K.add("glass", lathe([[0.075, 0], [0.135, 0.30], [0.135, 0.31]], 8), 0xf4f1e2, at(x, FLOOR + 3.13, z), { glow: 0.6 });
  K.add("iron", lathe([[0.165, 0], [0.150, 0.03], [0.06, 0.15], [0.022, 0.19], [0.030, 0.22], [0, 0.26]], 10), IRON, at(x, FLOOR + 3.44, z));
  // a bar across it, once for a ladder; now things get hung from it
  if (arm) {
    K.add("iron", bar([x, GATE.armY, z], [x + arm, GATE.armY, z], 0.013), IRON); K.add("iron", new THREE.SphereGeometry(0.022, 10, 7), IRON, at(x + arm, GATE.armY, z));
    K.add("iron", rod([[x, GATE.armY - 0.26, z], [x + arm * 0.30, GATE.armY - 0.16, z], [x + arm * 0.58, GATE.armY, z]], 0.008, 12, 6), IRON);
  }
}
// Hoops, iron, knee high and a bit: one length of it, repeated all the way round.
function railingGeometry(W) {
  const g = [], low = isLow(), n = low ? 4 : 5, s = W / n;
  for (let i = 0; i < n; i++) {
    const x0 = s * i + s * 0.22, x1 = s * i + s * 0.78, r = (x1 - x0) / 2, top = 0.72 - r, pts = [[x0, 0.02], [x0, top]];
    for (let a = 1, k = low ? 3 : 5; a < k; a++) pts.push([x0 + r - r * Math.cos(a / k * Math.PI), top + r * Math.sin(a / k * Math.PI)]);
    pts.push([x1, top], [x1, 0.02]);
    for (let k = 0; k + 1 < pts.length; k++) {
      const A = new THREE.Vector3(...pts[k], 0), D = new THREE.Vector3(...pts[k + 1], 0).sub(A), b = new THREE.CylinderGeometry(0.0075, 0.0075, D.length(), low ? 3 : 5, 1, true);
      b.applyMatrix4(new THREE.Matrix4().compose(A.addScaledVector(D, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()), new THREE.Vector3(1, 1, 1))); g.push(b);
    }
  }
  for (const y of [0.14, 0.52]) { const b = new THREE.BoxGeometry(W, 0.030, 0.010); b.translate(W / 2, y, 0); g.push(b); }
  const post = new THREE.BoxGeometry(0.034, 0.86, 0.034); post.translate(0, 0.40, 0); g.push(post);
  const m = mergeGeometries(g, false); g.forEach((x) => x.dispose()); return m;
}

// ---------- The owner ----------
// Somebody ordinary, in no hurry, with the lead in their hand. They watch the
// dog, and look up at you now and then. Asked and answered before you came in:
// they are happy for you to say hello.
function buildOwner(scene, x, z, face) {
  const fig = buildAvatarFigure({ bodyType: "man", skinHex: "#b98a68", hairHex: "#4a3a2c", shirtHex: "#8a4a3c", eyeHex: "#3a2a1c", hairStyle: "short", topStyle: "jacket", glasses: "none", facialHair: "beard", headwear: "none" }, "idle");
  const rig = fig.userData.rig;
  if (rig.materials.mPants) rig.materials.mPants.color.set(0x3c4a63); if (rig.materials.mShoe) rig.materials.mShoe.color.set(0x6a4a34);
  fig.position.set(x, FLOOR, z); fig.rotation.y = face;
  for (const o of fig.children) if (o !== rig.group) o.visible = false;     // the sun draws a better shadow than the figure's own disc
  // the lead, doubled up in the hand
  const right = rig.arms.find((a) => a.side < 0) || rig.arms[0];
  const lead = new THREE.Mesh(mergeGeometries([
    rod([[0, -0.07, 0.012], [0.020, -0.24, 0.045], [0.006, -0.46, 0.020], [-0.018, -0.25, -0.020], [0, -0.07, 0.004]], 0.0058, 30, 6),
    rod([[0.004, -0.07, 0.010], [-0.030, -0.20, 0.040], [-0.012, -0.345, 0.010], [0.020, -0.21, -0.016], [0.004, -0.07, 0.004]], 0.0058, 26, 6),
  ], false), new THREE.MeshStandardMaterial({ color: 0xb8322c, roughness: 0.7 }));
  lead.castShadow = true; if (right.wrist) right.wrist.add(lead);
  fig.traverse((o) => { o.userData.noCollide = o.userData.noPick = true; if (o.isMesh && isLow() && !o.isSkinnedMesh) o.castShadow = false; });
  scene.add(fig);
  const v = new THREE.Vector3(); let yaw = 0, pitch = 0, last = 0;
  return {
    fig, rig,
    update(t, dog, you) {
      const d = Math.min(0.1, Math.max(0, t - last)); last = t;
      fig.userData.animate(t);
      if (right.hand && right.hand.userData.setCurl) right.hand.userData.setCurl(0.62, 0.2);
      right.elbow.rotation.x = -0.42;
      const at2 = you && (t % 17) > 12.5 ? you : dog; if (!at2) return;
      v.set(at2.x - x, 0, at2.z - z); const far = Math.hypot(v.x, v.z), low = at2 === dog ? 1.15 : 0.05;
      let wy = Math.atan2(v.x, v.z) - face; wy = Math.atan2(Math.sin(wy), Math.cos(wy));
      const e = Math.min(1, d * 2.2); yaw += (Math.max(-1.15, Math.min(1.15, wy)) - yaw) * e; pitch += (Math.min(0.55, Math.atan2(low, far)) - pitch) * e;
      rig.neck.rotation.set(pitch * 0.45, yaw * 0.42, 0); rig.head.rotation.set(pitch * 0.55, yaw * 0.48, 0); rig.chest.rotation.y += yaw * 0.10;
      if (rig.face) rig.face.setGaze(0, pitch * 0.2);
    },
  };
}

// ---------- The park ----------
// Same call as buildYard: `spots` is where this visit's things stand.
function build(scene, { rung = 0, spots, renderer = null, tint = 0, calm = false }) {
  const M = HOURS[Math.max(0, Math.min(4, rung))], q = sceneQuality(), low = q === "low", high = q === "high", S = spots.side;
  const group = new THREE.Group(); group.name = "park"; group.userData.noCollide = group.userData.noPick = true; scene.add(group);
  const owned = [], keep = (t) => { if (t) owned.push(t); return t; };
  const uTime = { value: 0 }, uDim = { value: 1 }, noise = keep(baked("noise", bakeNoise));
  const quiet = (m, shadow = false) => { m.castShadow = shadow; m.receiveShadow = false; m.userData.ssaoSkip = true; m.userData.noCollide = m.userData.noPick = true; m.frustumCulled = false; m.raycast = () => {}; return m; };

  // ---- light: one sun ----
  const lightDir = dirOf([M.light[0] * S + tint * 6, M.light[1]]);
  const key = new THREE.DirectionalLight(M.key, M.keyI);
  key.position.copy(lightDir).multiplyScalar(16).add(new THREE.Vector3(0, FLOOR, -0.5)); key.target.position.set(0, FLOOR, -0.5);
  key.castShadow = true; key.shadow.mapSize.setScalar(high ? 2048 : low ? 512 : 1024); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
  scene.add(key, key.target); fitShadow(key);
  const hemi = new THREE.HemisphereLight(M.hemiSky, M.hemiGnd, M.hemiI); scene.add(hemi);
  scene.fog = new THREE.FogExp2(col(M.hz).multiplyScalar(M.gain * 0.92), M.haze);
  scene.background = scene.fog.color.clone();

  // ---- sky and town ----
  const skyU = {
    uTop: { value: col(M.top) }, uMid: { value: col(M.mid) }, uHz: { value: col(M.hz) }, uGlow: { value: col(M.glow) }, uDisc: { value: lightDir },
    uCloud: { value: col(M.cloud) }, uCloudShade: { value: col(M.cloudShade) }, uCloudAmt: { value: M.cloudAmt + tint * 0.03 }, uCover: { value: M.cover },
    uGain: { value: M.gain }, uGlowI: { value: M.glowI }, uSun: { value: M.sun }, uTime, uDim, uNoise: { value: noise },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false, fragmentShader: SKY_FRAG,
    vertexShader: "varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }",
  });
  const sky = quiet(new THREE.Mesh(new THREE.SphereGeometry(20, 40, 24), skyMat)); sky.renderOrder = 5; group.add(sky);
  {
    const g = new THREE.CylinderGeometry(96, 96, 14, 48, 1, true), t = baked("park-town", bakeTown); t.repeat.set(3, 1); t.wrapS = THREE.RepeatWrapping;
    const ring = quiet(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, color: col(M.hz).lerp(col(0xffffff), 0.6).multiplyScalar(0.92) })));
    ring.position.y = FLOOR + 6.2; ring.renderOrder = 6; group.add(ring);
  }

  // ---- ground ----
  {
    const N = low ? 40 : 60, pos = [], idx = [], warp = (u) => 9 * u + 88 * u * u * u * u * u;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = warp(i / N * 2 - 1), z = warp(j / N * 2 - 1) - 3; pos.push(x, FLOOR + land(x, z), z); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * (N + 1) + i, s = p + N + 1; idx.push(p, s, p + 1, s, s + 1, p + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const gravel = makeGravel(); if (gravel.normal) gravel.normal.dispose();
    const U = { uLawn: { value: keep(baked("park-lawn", bakeLawn)) }, uGravel: { value: keep(gravel.map) }, uNoise: { value: noise } };
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.25 }); mat.defines = { STANDARD: "" }; if (!low) mat.defines.GROUND_FINE = "";
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGW = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", GROUND_HEAD).replace("#include <map_fragment>", GROUND_MAP);
    };
    const ground = new THREE.Mesh(g, mat); ground.receiveShadow = true; ground.frustumCulled = false; ground.userData.noCollide = ground.userData.noPick = true; group.add(ground);
  }
  // What a tap on the grass lands on (as in the yard).
  const tap = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial());
  tap.rotation.x = -Math.PI / 2; tap.position.y = FLOOR; tap.visible = false; tap.userData.noCollide = true; scene.add(tap);

  // ---- everything built ----
  const up = col(M.hemiSky).multiplyScalar(M.hemiI), dn = col(M.hemiGnd).multiplyScalar(M.hemiI * 0.8);
  const K = new Room({ name: "park-things", shell: null, fill: { up: up.toArray(), down: dn.toArray() }, seed: 5 });
  group.add(K.group);
  const tbl = spots.bench, bin = spots.planter, seat = spots.stump, tree = spots.house;
  // a picnic table, its bench seats in one piece with it
  K.shade(tbl.x - 0.46, tbl.x + 0.46, FLOOR + 0.76, FLOOR + 0.83, tbl.z - 0.34, tbl.z + 0.34);
  for (let i = 0; i < 5; i++) K.add("wood", box(0.98, 0.036, 0.132, 0.006), i % 2 ? SLAT : SLAT2, at(tbl.x, -0.188, tbl.z + (i - 2) * 0.140), { wood: true, vary: 0.08, fine: true });
  for (const s of [-1, 1]) {
    K.add("wood", box(0.044, 0.070, 0.66, 0.006), SLAT2, at(tbl.x + s * 0.36, -0.242, tbl.z), { wood: true });
    for (const e of [-1, 1]) K.add("wood", box(0.044, 0.80, 0.075, 0.006), SLAT2, at(tbl.x + s * 0.36, FLOOR + 0.385, tbl.z + e * 0.225, e * 0.17), { wood: true, fine: true });
  }
  K.add("wood", box(0.70, 0.075, 0.040, 0.006), SLAT2, at(tbl.x, FLOOR + 0.42, tbl.z), { wood: true });
  // a litter bin: slats round a liner, and a lid
  {
    const n = low ? 10 : 18, g = [];
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832; K.add("wood", box(0.066 * 18 / n, 0.62, 0.018, 0.005), SLAT, at(bin.x + Math.sin(a) * 0.222, FLOOR + 0.40, bin.z + Math.cos(a) * 0.222, 0, a), { wood: true, vary: 0.10 }); }
    K.add("iron", cyl(0.200, 0.68, 16), 0x1c2a24, at(bin.x, FLOOR + 0.06, bin.z)); K.add("iron", cyl(0.06, 0.08, 10), IRON, at(bin.x, FLOOR, bin.z));
    for (const y of [0.16, 0.62]) K.add("iron", new THREE.TorusGeometry(0.234, 0.007, 5, low ? 14 : 28), IRON, at(bin.x, FLOOR + y, bin.z, Math.PI / 2));
    K.add("iron", lathe([[0.235, 0.735], [0.250, 0.75], [0.245, 0.775], [0.15, 0.825], [0.10, 0.835]], 20), IRON, at(bin.x, FLOOR, bin.z)); K.add("iron", lathe([[0.10, 0.835], [0.09, 0.80], [0, 0.79]], 14), 0x0e1512, at(bin.x, FLOOR, bin.z));
  }
  // a round of trunk to sit on
  K.add("bark", limb([[seat.x, FLOOR - 0.04, seat.z], [seat.x + 0.01, FLOOR + 0.20, seat.z], [seat.x, FLOOR + 0.42, seat.z]], (t) => mix(0.265, 0.235, t), { sides: 18, seg: 4, seed: 3, rough: 0.07 }), 0x7a634b);
  { const g = new THREE.CircleGeometry(0.234, 26), P = g.attributes.position, c = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const k = i ? 0.86 : 1.06; c.set([k, k, k], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); K.add("wood", g, 0xc49a68, at(seat.x, FLOOR + 0.421, seat.z, -Math.PI / 2), { wood: true }); }
  for (const r of [0.07, 0.13, 0.185]) K.add("bark", new THREE.TorusGeometry(r, 0.0022, 4, 26), 0x8d6841, at(seat.x, FLOOR + 0.421, seat.z, Math.PI / 2));
  // benches, lamps
  const bz = spots.screen.z + 0.55, bx = S * 3.12;
  bench(K, bx, bz, -S * Math.PI / 2);
  bench(K, -4.3, pathZ(-4.3) - 1.45, 0, 1.7); bench(K, 5.6, pathZ(5.6) - 1.45, 0, 1.7); if (!low) bench(K, -9.8, pathZ(-9.8) - 1.45, 0.06, 1.7);
  lampPost(K, GATE.x1, FENCE.z0, GATE.hookX - GATE.x1 - 0.06); lampPost(K, -6.6, pathZ(-6.6) - 1.35); lampPost(K, 9.4, pathZ(9.4) - 1.35); if (!low) lampPost(K, laneX(-22) - 1.5, -22);
  // the hook the lantern hangs from
  K.add("iron", rod([[GATE.hookX, GATE.armY, FENCE.z0], [GATE.hookX, GATE.armY - 0.08, FENCE.z0], [GATE.hookX + 0.012, GATE.hookY + 0.03, FENCE.z0]], 0.005, 8, 5), IRON);
  // gateposts
  for (const x of [GATE.x0, GATE.x1 - 0.13]) { K.add("iron", box(0.065, 0.98, 0.065, 0.006), IRON, at(x, FLOOR + 0.47, FENCE.z0)); K.add("iron", new THREE.SphereGeometry(0.044, 12, 8), IRON, at(x, FLOOR + 0.99, FENCE.z0)); }
  // a kiosk across the lawns, with its awning out
  {
    const x = -13.5, z = -25, y = FLOOR + land(x, z), M2 = at(x, y, z, 0, 0.42), put = (kind, g, c, m, o) => { g.applyMatrix4(m); K.add(kind, g, c, M2, o); };
    put("plain", box(3.4, 1.05, 2.2, 0.02), 0x4f7f78, at(0, 0.52, 0)); put("plain", box(3.4, 0.55, 2.2, 0.02), 0xf0e8d6, at(0, 2.35, 0)); put("plain", box(3.4, 1.1, 1.2, 0.02), 0x6d6258, at(0, 1.55, -0.5));
    for (const s of [-1, 1]) put("plain", box(0.12, 1.1, 2.2, 0.01), 0xf0e8d6, at(s * 1.64, 1.55, 0)); put("plain", box(3.6, 0.10, 2.5, 0.02), 0x3f5f5a, at(0, 2.66, 0)); put("wood", box(3.4, 0.05, 0.42, 0.01), SLAT, at(0, 1.08, 1.2));
    for (let i = 0; i < 9; i++) put("plain", box(0.39, 0.03, 1.25, 0.008), i % 2 ? 0xf6f0e4 : 0xc85a48, at((i - 4) * 0.39, 2.22, 1.62, 0.36));
    for (const [px, pz, c] of [[-3.6, 2.6, 0xf0e2c0], [3.9, 3.2, 0xd8705a]]) { put("iron", cyl(0.025, 2.3, 7), 0xd8d8d2, at(px, 0, pz)); put("plain", lathe([[1.25, 1.95], [0.02, 2.42]], 8), c, at(px, 0, pz)); put("plain", cyl(0.42, 0.03, 14), 0xe9e6dc, at(px, 0.70, pz)); for (const s of [-1, 1]) put("plain", box(0.36, 0.42, 0.36, 0.03), 0x7d9a94, at(px + s * 0.72, 0.21, pz + 0.1)); }
  }

  // ---- trees ----
  const L = new Leaves(low), GREEN = [0xffffff, 0xe9f4c8, 0xd6eec0, 0xfaf3c0, 0xe2f0d2];
  const bigTree = (x, z, h, R, seed, n = 300, hue = 0) => {
    const y = FLOOR + land(x, z), r = rng(seed), top = y + h * 0.62, r0 = 0.20 + h * 0.018, lx = (r() - 0.5) * 0.5, lz = (r() - 0.5) * 0.5;
    K.add("bark", limb([[x, y - 0.15, z], [x + lx * 0.2, y + h * 0.12, z + lz * 0.2], [x + lx * 0.6, y + h * 0.36, z + lz * 0.6], [x + lx, top, z + lz]], (t) => r0 * (1 + 0.75 * Math.pow(1 - t, 9)) * mix(1, 0.45, t), { sides: 14, seg: 12, seed, rough: 0.12 }), 0x7d6b58);
    for (let i = 0; i < (low ? 3 : 5); i++) { const a = i * 2.4 + r(), y0 = y + h * (0.30 + 0.05 * i), e = R * (0.55 + r() * 0.2); K.add("bark", limb([[x + lx * 0.5, y0, z + lz * 0.5], [x + Math.cos(a) * e * 0.45, y0 + h * 0.13, z + Math.sin(a) * e * 0.45], [x + Math.cos(a) * e, y0 + h * 0.24, z + Math.sin(a) * e]], (t) => r0 * mix(0.46, 0.13, t), { sides: 8, seg: 6, seed: seed + i, rough: 0.08 }), 0x7d6b58, null, { fine: false }); }
    L.crown(x + lx, y + h * 0.68, z + lz, R, h * 0.36, { seed, n, size: R * 0.46, hue: GREEN[hue] });
  };
  bigTree(tree.x + S * 0.35, tree.z, 8.6, 3.3, 21, 340, 1);
  bigTree(-S * 9.8, -5.4, 9.4, 3.7, 33, 340, 0); bigTree(S * 9.4, -11.0, 10.5, 4.2, 45, 340, 2); bigTree(-S * 10.2, 5.4, 8.6, 3.4, 57, 280, 3); bigTree(S * 10.4, 1.8, 9.4, 3.8, 69, 300, 0); bigTree(-S * 5.0, -15.0, 9.6, 3.8, 81, 300, 4);
  // Shrubs and flowers in the bed outside the railing.
  {
    const r = rng(17), PETAL = [0xf2c4d6, 0xffffff, 0xe99aa8, 0xf6d96b, 0xb9a2e0];
    for (const s of [-1, 1]) for (let i = 0; i < (low ? 7 : 11); i++) {
      const z = -5.8 + i * (low ? 2.1 : 1.32) + (r() - 0.5) * 0.4, k = r(), h = 0.46 + k * 0.42; if (z > 9.4) continue;
      L.crown(s * (5.35 + r() * 0.5), FLOOR + h * 0.55, z, 0.62 + r() * 0.28, h, { seed: 100 + i * 7 + (s > 0 ? 50 : 0), n: 46, size: 0.44, boughs: 5, hue: GREEN[Math.floor(r() * 5)], flower: PETAL[Math.floor(r() * 5)], flowers: r() < 0.6 ? 0.42 : 0.12 });
    }
    // low bedding plants along its front edge
    for (const s of [-1, 1]) for (let i = 0; i < (low ? 14 : 34); i++) { const z = -5.9 + i * 14.6 / (low ? 14 : 34), h = 0.15 + r() * 0.1; L.crown(s * (4.52 + r() * 0.16), FLOOR + h * 0.6, z, 0.22 + r() * 0.08, h, { seed: 400 + i * 3 + s, n: 14, size: 0.22, boughs: 3, hue: GREEN[i % 5], flower: PETAL[(i >> 2) % 5], flowers: 0.62 }); }
  }
  const leafRes = low ? 128 : 256;
  const leafMat = new THREE.MeshLambertMaterial({ map: baked("park-leaves", bakeLeaves), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, color: 0xffffff });
  leafMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
{ float h = clamp((position.y + 1.0) * 0.25, 0.0, 1.0); transformed.xz += h * ${calm ? "0.0" : "0.045"} * vec2(sin(uTime * 1.1 + position.x * 0.7 + position.z * 0.4) + 0.5 * sin(uTime * 2.7 + position.y * 2.1), cos(uTime * 0.9 + position.x * 0.5)); }`);
    // Leaves let the sun through: a card turned from it is not a black one.
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL).replace("#include <alphatest_fragment>", KEEP_ALPHA([leafRes * 2, leafRes]))
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\nreflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.05, 0.55) * directionalLights[0].color * 0.055;\n#endif");
  };
  const leaves = quiet(L.mesh(leafMat), true); leaves.name = "park-leaves"; group.add(leaves);

  // ---- trees a way off: a card each, turned to the eye ----
  {
    const res = high ? 384 : 192, card = new THREE.PlaneGeometry(1, 1); card.translate(0, 0.5, 0);
    { const n = card.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.86, 0.5); }
    const mat = new THREE.MeshLambertMaterial({ map: baked("park-trees", bakeFarTrees), alphaTest: 0.40, side: THREE.DoubleSide, color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aTile;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.98 + 0.01 + aTile) * 0.25, uv.y * 0.99);")
        .replace("#include <begin_vertex>", "vec2 tc = normalize(cameraPosition.xz - instanceMatrix[3].xz);\nvec3 transformed = vec3(position.x * tc.y, position.y, -position.x * tc.x);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL).replace("#include <alphatest_fragment>", KEEP_ALPHA([res * 4, res]));
    };
    const R = rng(23), T = [], want = low ? 46 : 84;
    for (let tries = 0; T.length < want && tries < 4000; tries++) {
      const a = R() * 6.2832, r = 19 + Math.pow(R(), 0.7) * 58, x = Math.sin(a) * r, z = -Math.cos(a) * r;
      if (z < 0 && (Math.abs(x - laneX(z)) < 3.4 || Math.abs(z - pathZ(x)) < 3.2)) continue;
      if (Math.hypot(x + 13.5, z + 25) < 7 || (x < -4 && x > -20 && z > -25 && z < -9)) continue;                    // the kiosk, and the way you see it
      if (r < 40 && a > 5.9 || r < 40 && a < 0.55) { if (R() < 0.7) continue; }                                       // open lawn ahead
      if (T.some((o) => Math.hypot(o[0] - x, o[1] - z) < 4.2)) continue;
      T.push([x, z, 8 + R() * 5, Math.floor(R() * 4)]);
    }
    const im = new THREE.InstancedMesh(card, mat, T.length), m = new THREE.Matrix4(), c = new THREE.Color(), tile = new Float32Array(T.length);
    T.forEach(([x, z, h, f], i) => { const w = h * (f === 1 ? 0.86 : 1.05) * (R() < 0.5 ? -1 : 1); m.makeScale(w, h, w).setPosition(x, FLOOR + land(x, z) - 0.12, z); im.setMatrixAt(i, m); const k = 1.0 + R() * 0.4; im.setColorAt(i, c.setRGB(k * (0.96 + R() * 0.14), k, k * 0.92)); tile[i] = f; });
    card.setAttribute("aTile", new THREE.InstancedBufferAttribute(tile, 1)); group.add(quiet(im));
  }

  // ---- the railing ----
  {
    const W = 1.2, g = railingGeometry(W), mat = new THREE.MeshStandardMaterial({ color: IRON, roughness: 0.42, metalness: 0.2, envMapIntensity: 0.6 }), T = [];
    const run = (x0, z0, x1, z1, n) => { const l = Math.hypot(x1 - x0, z1 - z0) / n, a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < n; i++) T.push([mix(x0, x1, i / n), mix(z0, z1, i / n), a, l / W]); };
    run(-FENCE.x, FENCE.z0, GATE.x0, FENCE.z0, 2); run(GATE.x0, FENCE.z0, GATE.x1 - 0.13, FENCE.z0, 2); run(GATE.x1, FENCE.z0, FENCE.x, FENCE.z0, 2);
    for (const s of [-1, 1]) run(s * FENCE.x, FENCE.z1, s * FENCE.x, FENCE.z0, 13); run(FENCE.x, FENCE.z1, -FENCE.x, FENCE.z1, 6);
    const im = new THREE.InstancedMesh(g, mat, T.length), m = new THREE.Matrix4();
    T.forEach(([x, z, a, k], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(x, FLOOR, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(k, 1, 1))));
    quiet(im, !low); im.receiveShadow = true; group.add(im);
  }

  // ---- blades and daisies ----
  if (!low) {
    const quad = (ry) => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); g.rotateY(ry); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; };
    const geo = mergeGeometries([quad(0.2), quad(0.2 + Math.PI / 2)], false), R = rng(77), n = high ? 11000 : 5000, P = [], fx = FENCE.x;
    for (let i = 0; i < n; i++) {
      const edge = i < n * 0.16, side = R() < 0.72, s = R() < 0.5 ? -1 : 1;
      const x = edge && side ? s * (fx + (R() - 0.5) * 0.14) : (R() * 2 - 1) * fx, z = edge && !side ? FENCE.z0 + (R() - 0.5) * 0.14 : mix(FENCE.z0, 7.4, R());
      if ([[tbl, 0.05], [bin, 0.24], [seat, 0.27], [{ x: tree.x + S * 0.35, z: tree.z }, 0.45]].some(([o, r]) => Math.hypot(x - o.x, z - o.z) < r)) continue;
      const d = x - (0.20 + 0.50 * Math.sin((z + 6.2) * 0.56)); if (!edge && Math.exp(-d * d / 0.12) > 0.35 + R() * 0.6) continue;
      const daisy = !edge && vnoise(x * 0.9 + 3, z * 0.9) > 0.56 && R() < 0.16, h = daisy ? 0.060 + R() * 0.02 : edge ? 0.07 + R() * 0.09 : 0.026 + R() * 0.030;
      P.push([x, z, daisy ? 1 : 0, daisy ? 0.075 : edge ? 0.12 : 0.055 + R() * 0.045, h, 0.80 + R() * 0.28]);
    }
    const mat = new THREE.MeshLambertMaterial({ map: baked("park-blades", bakeBlades), alphaTest: 0.40, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aTile;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.94 + 0.03 + aTile) * 0.5, uv.y * 0.97);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL).replace("#include <alphatest_fragment>", KEEP_ALPHA([256, 128]));
    };
    const im = new THREE.InstancedMesh(geo, mat, P.length), tile = new Float32Array(P.length), m = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    P.forEach((b, i) => { const lie = b[2] ? 0.2 : 0.5; qt.setFromEuler(e.set((R() - 0.5) * lie, R() * 6.2832, (R() - 0.5) * lie)); im.setMatrixAt(i, m.compose(new THREE.Vector3(b[0], FLOOR - 0.004, b[1]), qt, new THREE.Vector3(b[3], b[4], b[3]))); im.setColorAt(i, c.setRGB(b[5] * 1.0, b[5] * 0.96, b[5] * 0.92)); tile[i] = b[2]; });
    geo.setAttribute("aTile", new THREE.InstancedBufferAttribute(tile, 1)); quiet(im); im.receiveShadow = true; group.add(im);
  }

  // ---- light from this very sky ----
  let envTex = null;
  if (renderer) {
    try {
      const gen = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), dome = new THREE.Mesh(sky.geometry, skyMat), disc = new THREE.Mesh(new THREE.CircleGeometry(18, 24), new THREE.MeshBasicMaterial({ color: 0x5c7236 }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = -1.4; es.add(dome, disc);
      envTex = gen.fromScene(es, 0.03, 0.1, 100).texture; disc.geometry.dispose(); disc.material.dispose(); gen.dispose();
      scene.environment = envTex;
    } catch (e) { console.warn("[park] environment:", e); }
  }

  // ---- what you can bump into ----
  const own = { x: spots.blanket.x, z: spots.blanket.z };
  K.solid(tbl.x - 0.48, tbl.x + 0.48, tbl.z - 0.36, tbl.z + 0.36, -0.17, { y0: -0.228, tall: false, shade: false });
  K.solid(tbl.x - 0.45, tbl.x + 0.45, tbl.z - 0.31, tbl.z + 0.31, -0.40, { tall: false, shade: false });
  K.solid(seat.x - 0.25, seat.x + 0.25, seat.z - 0.25, seat.z + 0.25, FLOOR + 0.42, { tall: false, shade: false });
  K.solid(bx - 0.32, bx + 0.32, bz - 0.78, bz + 0.78, FLOOR + 0.80, { shade: false, tall: false });
  K.solid(bin.x - 0.26, bin.x + 0.26, bin.z - 0.26, bin.z + 0.26, FLOOR + 0.84, { wall: true, tall: false, shade: false });
  const tx = tree.x + S * 0.35; K.solid(tx - 0.42, tx + 0.42, tree.z - 0.42, tree.z + 0.42, FLOOR + 2.4, { wall: true, shade: false });
  K.solid(own.x - 0.26, own.x + 0.26, own.z - 0.24, own.z + 0.24, FLOOR + 1.8, { wall: true, shade: false });
  const meshes = K.finish({
    wood: { material: K.mat({ map: makeWood().map, roughness: 0.8 }, { gloss: 0.25 }), cast: true },
    iron: { material: K.mat({ roughness: 0.42, metalness: 0.15 }, { gloss: 0.7 }), cast: true },
    plain: { material: K.mat({ roughness: 0.75 }, { gloss: 0.2 }), cast: false },
    glass: { material: K.mat({ roughness: 0.3 }, { gloss: 0.6 }), cast: false },
    bark: { material: K.mat({ roughness: 0.95 }, { gloss: 0.1, detail: 0.9 }), cast: true },
  });
  for (const k in meshes) { meshes[k].userData.noPick = true; meshes[k].frustumCulled = false; }
  const blockers = K.colliders();

  // ---- the owner ----
  const owner = buildOwner(scene, own.x, own.z, Math.atan2(0.4 - own.x, 2.6 - own.z));

  const base = { keyI: key.intensity, hemiI: hemi.intensity };
  return {
    mood: M, group, key, hemi, lamp: null, stump: seat, blockers, owner,
    conditions: CONDITIONS[Math.max(0, Math.min(4, rung))],
    // For the dog: circles to walk round.
    obstacles: [{ x: bin.x, z: bin.z, r: 0.42 }, { x: tbl.x, z: tbl.z, r: 0.55 }, { x: tx, z: tree.z, r: 0.62 }, { x: seat.x, z: seat.z, r: 0.34 }, { x: own.x, z: own.z, r: 0.36 },
      { x: bx + S * 0.05, z: bz - 0.45, r: 0.40 }, { x: bx + S * 0.05, z: bz + 0.45, r: 0.40 }],
    // A cloud goes over, and that is all.
    setFear(f) { key.intensity = base.keyI * (1 - 0.10 * f); hemi.intensity = base.hemiI * (1 - 0.04 * f); },
    update(t, dog, you) { uTime.value = t; owner.update(t, dog, you); },
    dispose() {
      if (envTex) { if (scene.environment === envTex) scene.environment = null; envTex.dispose(); envTex = null; }
      owned.forEach((t) => t.dispose()); owned.length = 0;
    },
  };
}

// Everything painted here, a sheet at a time, for whoever wants it done before
// the first visit rather than all at once inside it (main.js).
const warm = () => [
  () => baked("noise", bakeNoise), kitNoise, makeGravel, makeWood, () => baked("park-town", bakeTown), () => baked("park-lawn", bakeLawn),
  () => baked("park-leaves", bakeLeaves), () => baked("park-trees", bakeFarTrees), ...(isLow() ? [] : [() => baked("park-blades", bakeBlades)]),
  () => warmHead({ bodyType: "man", hairStyle: "short", facialHair: "beard" }),   // (the owner's)
];

// (The rest is what the valley, ./valley-land.js, is made with too.)
export { build, SET, warm, Leaves, limb, bench, bakeLawn, makeGravel, bakeLeaves, bakeBlades, bakeFarTrees, IRON, SLAT, SLAT2 };
