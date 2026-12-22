// The Meadow Yard: a fenced mountain-valley yard with a timber gate, a doghouse,
// stepping stones, pines and a misty range beyond. One place, five evenings —
// golden hour on the first rung, moonlight on the last. Everything is
// procedural and merged hard: the whole world is about nine draw calls.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sceneQuality, texAniso, IS_LOW_POWER } from "./renderer.js";
import { rng, makeGrassMaps } from "./textures.js";

const FLOOR = -1;
// Fence line, and the gate in its far side. The gate stands a little right of
// centre: third person puts the traveler left of centre, and the lantern on
// its beam has to stay clear of them.
const FENCE = { x: 3.6, z0: -6.2, z1: 9.0 };
const MOWN_Z = 6.9;       // behind this the grass is left long: the edge of the play space
const GATE = { x0: -0.80, x1: 1.20, beamY: 1.60, hookX: 0.74, hookY: 1.44 };

const sat = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const k = sat((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;
const rad = (d) => d * Math.PI / 180;

// ---------- moods ----------
// az is measured from straight ahead (-z), positive to the right. `light` is
// where the key comes from; `disc` is where the sun or moon is drawn. At night
// they differ on purpose: the moon hangs in view, but lights the dog from the
// side so its shape reads.
const MOODS = [
  { // golden hour
    key: 0xffdca8, keyI: 3.3, light: [-58, 31], hemiSky: 0xcfe0f4, hemiGnd: 0x8f8a52, hemiI: 1.25,
    top: 0x3f7fc4, mid: 0x9cc4e2, hz: 0xffe3b4, gain: 0.62, glow: 0xffc476, glowI: 0.75, disc: [-46, 13], sun: 1, moon: 0, stars: 0,
    cloud: 0xfff1dc, cloudShade: 0xc7a8a0, cloudAmt: 0.50, fog: 0xbfd0dc, fogD: 0.014,
    rock: 0x8f93a8, snow: 0xfff0dd, wood: 0x5f7350, mist: 0xffeccd, mistO: 0.34, motes: "pollen", moteC: 0xffe9b0, lampI: 0, rim: 0xfff1e0 },
  { // late gold
    key: 0xffbf7c, keyI: 3.2, light: [-60, 24], hemiSky: 0xbfcfec, hemiGnd: 0x877848, hemiI: 1.12,
    top: 0x33639f, mid: 0xa3bbd8, hz: 0xffcb8c, gain: 0.62, glow: 0xff9d4c, glowI: 0.95, disc: [-40, 6.5], sun: 1, moon: 0, stars: 0,
    cloud: 0xffd2a4, cloudShade: 0xa98198, cloudAmt: 0.54, fog: 0xc4b2b4, fogD: 0.016,
    rock: 0x857f9b, snow: 0xffd3b0, wood: 0x57604a, mist: 0xffd2a2, mistO: 0.38, motes: "pollen", moteC: 0xffd48a, lampI: 0.25, rim: 0xffe6c6 },
  { // dusk
    key: 0xffb088, keyI: 2.5, light: [-56, 26], hemiSky: 0xb4c2ea, hemiGnd: 0x747258, hemiI: 1.70,
    top: 0x2c4c8c, mid: 0x7c8cc0, hz: 0xffb27c, gain: 0.58, glow: 0xff8850, glowI: 0.55, disc: [-34, -1.5], sun: 1, moon: 0, stars: 0.25,
    cloud: 0xffb898, cloudShade: 0x7a74a4, cloudAmt: 0.52, fog: 0x8f8fb2, fogD: 0.019,
    rock: 0x6b6490, snow: 0xf0b4ac, wood: 0x454c4c, mist: 0xe4b4a4, mistO: 0.40, motes: "fly", moteC: 0xffd070, lampI: 0.9, rim: 0xffd9c4, rimK: 1.3, pine: 0.88 },
  { // blue hour
    key: 0xb4c8f6, keyI: 2.3, light: [-70, 36], hemiSky: 0x93aee6, hemiGnd: 0x55625a, hemiI: 2.0,
    top: 0x1c3c7c, mid: 0x4f7cc0, hz: 0xdcbab0, gain: 0.72, glow: 0xd08a78, glowI: 0.28, disc: [-34, -4], sun: 1, moon: 0, stars: 0.6,
    cloud: 0x8ea3cc, cloudShade: 0x39508a, cloudAmt: 0.52, fog: 0x6a86b4, fogD: 0.021,
    rock: 0x4c5f8c, snow: 0xa9b8da, wood: 0x2e3f48, mist: 0x93a9cf, mistO: 0.42, motes: "fly", moteC: 0xffdc78, lampI: 1.6, rim: 0xcfe0ff, rimK: 1.7, pine: 0.74, grass: 0.80 },
  { // moonlit night
    key: 0xbcd2ff, keyI: 2.5, light: [-74, 35], hemiSky: 0x7a9ee2, hemiGnd: 0x34443f, hemiI: 1.30,
    top: 0x071433, mid: 0x16366c, hz: 0x4a74ac, gain: 0.46, glow: 0x6c95d8, glowI: 0.22, disc: [-11, 17], sun: 0, moon: 1, stars: 1,
    cloud: 0x9fbbe6, cloudShade: 0x1c3768, cloudAmt: 0.50, fog: 0x2c5290, fogD: 0.022,
    rock: 0x35507f, snow: 0x9db9e8, wood: 0x182c3c, mist: 0x5f8bc8, mistO: 0.40, motes: "fly", moteC: 0xffdf80, lampI: 2.6, rim: 0xc6dcff, rimK: 2.6, pine: 0.58, grass: 0.66 },
];

const dirOf = ([az, el]) => new THREE.Vector3(
  Math.sin(rad(az)) * Math.cos(rad(el)), Math.sin(rad(el)), -Math.cos(rad(az)) * Math.cos(rad(el)));

// The range beyond the valley: [azimuth, distance, height, foot radius]. The
// tall one stands left of the gate, a gap opens right of it.
const PEAKS = [
  [-24, 100, 33, 40], [-41, 104, 24, 34], [-7, 110, 22, 32], [10, 106, 17, 28], [27, 112, 23, 34], [43, 100, 29, 38], [62, 106, 22, 34],
  [-66, 104, 25, 38], [-95, 106, 20, 36], [92, 104, 21, 38], [125, 106, 24, 40], [160, 104, 20, 38], [-160, 106, 23, 40], [-128, 104, 19, 36],
];

// ---------- noise ----------
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, wrap = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const w = wrap ? (a) => ((a % wrap) + wrap) % wrap : (a) => a;
  const a = hash2(w(xi), w(yi)), b = hash2(w(xi + 1), w(yi)), c = hash2(w(xi), w(yi + 1)), d = hash2(w(xi + 1), w(yi + 1));
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function ridged(x, y, oct) {
  let s = 0, a = 0.5, f = 1, prev = 1;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(2 * vnoise(x * f + i * 17.3, y * f - i * 9.1) - 1);
    s += n * n * a * prev; prev = n; a *= 0.5; f *= 2.07;
  }
  return s;
}

// The ground: dead flat inside the fence, rolling outside it, dropping into
// the valley past the gate and rising behind the pines.
function terrain(x, z) {
  const ox = Math.max(0, Math.abs(x) - FENCE.x - 0.5);
  const oz = Math.max(0, FENCE.z0 - 0.6 - z, z - FENCE.z1 - 0.5);
  const r = Math.hypot(ox, oz);
  if (r === 0) return 0;
  return smooth(0, 6, r) * (vnoise(x * 0.13 + 40, z * 0.13 + 40) - 0.45) * 1.1
    - 6.5 * smooth(3, 42, -z - 7)
    + 2.6 * smooth(4, 24, -x - 4) + 1.4 * smooth(5, 24, x - 4) + 2.2 * smooth(6, 28, z - 7);
}
const pathX = (z) => 0.20 + 0.50 * Math.sin((z - FENCE.z0) * 0.56);

// ---------- textures (baked once per tier, shared by every mount) ----------
const _baked = new Map();
function baked(name, make) {
  const key = name + "|" + sceneQuality();
  let t = _baked.get(key);
  if (!t) { t = make(); _baked.set(key, t); }
  return t.clone();
}
function canvas(w, h) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  return [c, c.getContext("2d", { willReadFrequently: true })];
}
// A cut-out texture whose transparent texels carry a plant colour, so mips
// don't ring every blade and needle with black.
function cutout(c, g, rgb) {
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 0; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), c.width, c.height, THREE.RGBAFormat);
  t.flipY = true; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = texAniso(); t.needsUpdate = true;
  return t;
}

// Tiling cloud noise: R fine-grained, G broad. Sky and valley mist share it.
function bakeNoise() {
  const S = 128, data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 0, b = 0, k = 0.5, f = 4;
    for (let o = 0; o < 5; o++) { a += k * vnoise(x / S * f, y / S * f, f); if (o < 3) b += k * vnoise(x / S * f + 0.5, y / S * f + 0.5, f); k *= 0.5; f *= 2; }
    const i = (y * S + x) * 4;
    data[i] = a * 255; data[i + 1] = b / 0.875 * 255; data[i + 2] = 0; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// One atlas for everything built or laid: timber grain on the left half
// (tiles along v), then stone, end-grain rings and bark. Greyish-neutral, so
// vertex colours carry the hue.
function bakeProps() {
  const S = sceneQuality() === "low" ? 512 : 1024, H = S / 2, R = rng(71);
  const [c, g] = canvas(S, S);
  // Timber grain
  g.fillStyle = "#b3aa9c"; g.fillRect(0, 0, H, S);
  const px = S / 1024;
  g.save(); g.beginPath(); g.rect(0, 0, H, S); g.clip();
  for (let i = 0; i < 260; i++) {
    const x = R() * H, dark = R() < 0.62, w = (0.7 + R() * 3.2) * px, amp = (1 + R() * 5) * px, ph = R() * 6.28;
    g.strokeStyle = dark ? `rgba(74,60,48,${0.08 + R() * 0.24})` : `rgba(226,216,200,${0.08 + R() * 0.22})`;
    g.lineWidth = w; g.beginPath();
    // Whole periods over the height, so the grain meets itself when it tiles.
    for (let k = 0; k <= 24; k++) { const y = k / 24 * S; const X = x + Math.sin(k / 24 * 6.2832 + ph) * amp + Math.sin(k / 24 * 18.85 + ph * 2) * amp * 0.35; k ? g.lineTo(X, y) : g.moveTo(X, y); }
    g.stroke();
  }
  for (let i = 0; i < 34; i++) {            // drying cracks
    const x = R() * H, y = R() * S * 0.8, L = (40 + R() * 150) * px;
    g.strokeStyle = `rgba(30,22,17,${0.45 + R() * 0.35})`; g.lineWidth = (0.8 + R() * 1.8) * px;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * 9 * px, y + L / 2, x + (R() - 0.5) * 5 * px, y + L); g.stroke();
  }
  for (let i = 0; i < 9; i++) {             // knots
    const x = (0.08 + R() * 0.84) * H, y = (0.05 + R() * 0.9) * S, r0 = (5 + R() * 7) * px;
    for (let k = 4; k > 0; k--) { g.strokeStyle = `rgba(52,38,28,${0.16 + 0.07 * (4 - k)})`; g.lineWidth = 1.6 * px; g.beginPath(); g.ellipse(x, y, r0 * k * 0.5, r0 * k * 0.95, 0, 0, 6.2832); g.stroke(); }
    g.fillStyle = "rgba(44,32,24,.62)"; g.beginPath(); g.ellipse(x, y, r0 * 0.5, r0 * 0.8, 0, 0, 6.2832); g.fill();
  }
  g.restore();
  // Stone
  g.save(); g.beginPath(); g.rect(H, 0, H, H); g.clip();
  g.fillStyle = "#a6a6a4"; g.fillRect(H, 0, H, H);
  for (let i = 0; i < 90; i++) {
    const x = H + R() * H, y = R() * H, r = (20 + R() * 60) * px, v = R() < 0.5 ? "70,72,74" : "205,204,196";
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${v},${0.10 + R() * 0.16})`); gr.addColorStop(1, `rgba(${v},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${R() < 0.5 ? "48,48,50" : "222,220,212"},${0.10 + R() * 0.28})`; const s = (0.8 + R() * 2.2) * px; g.fillRect(H + R() * H, R() * H, s, s); }
  for (let i = 0; i < 16; i++) {
    let x = H + R() * H, y = R() * H; g.strokeStyle = `rgba(44,44,46,${0.25 + R() * 0.3})`; g.lineWidth = (0.8 + R()) * px; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (R() - 0.5) * 46 * px; y += (R() - 0.3) * 34 * px; g.lineTo(x, y); } g.stroke();
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(110,124,72,${0.10 + R() * 0.18})`; g.beginPath(); g.arc(H + R() * H, R() * H, (3 + R() * 12) * px, 0, 6.2832); g.fill(); }
  g.restore();
  // End grain
  const q = S / 4, rx = H + q / 2, ry = H + q / 2;
  g.fillStyle = "#c0ab8b"; g.fillRect(H, H, q, q);
  for (let r = 4 * px; r < q * 0.72; r += (3.4 + R() * 4.6) * px) {
    g.strokeStyle = `rgba(84,58,36,${0.24 + R() * 0.34})`; g.lineWidth = (0.9 + R() * 1.7) * px; g.beginPath();
    for (let a = 0; a <= 40; a++) { const t = a / 40 * 6.2832, k = r * (1 + 0.035 * Math.sin(t * 3 + 1) + 0.02 * Math.sin(t * 7)); const X = rx + Math.cos(t) * k, Y = ry + Math.sin(t) * k; a ? g.lineTo(X, Y) : g.moveTo(X, Y); }
    g.stroke();
  }
  for (let i = 0; i < 9; i++) { const t = R() * 6.2832, r1 = q * (0.2 + R() * 0.3); g.strokeStyle = "rgba(48,32,22,.6)"; g.lineWidth = 1.5 * px; g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx + Math.cos(t) * r1, ry + Math.sin(t) * r1); g.stroke(); }
  // Bark
  g.save(); g.beginPath(); g.rect(H, H + q, H, q); g.clip();
  g.fillStyle = "#8d8072"; g.fillRect(H, H + q, H, q);
  for (let i = 0; i < 150; i++) {
    const x = H + R() * H; g.strokeStyle = R() < 0.6 ? `rgba(34,25,19,${0.35 + R() * 0.4})` : `rgba(178,164,144,${0.18 + R() * 0.3})`;
    g.lineWidth = (1.5 + R() * 5) * px; g.beginPath(); g.moveTo(x, H + q);
    for (let k = 1; k <= 6; k++) g.lineTo(x + (R() - 0.5) * 11 * px, H + q + k / 6 * q); g.stroke();
  }
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = texAniso();
  return t;
}

// Meadow atlas, 4 x 2 tiles: short tuft, meadow tuft, seeding grass, fern /
// daisies, yarrow, two leafy shrubs.
function bakeMeadow() {
  const T = IS_LOW_POWER ? 128 : 256, k = T / 256, R = rng(19);
  const [c, g] = canvas(T * 4, T * 2);
  const tile = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * T, Math.floor(i / 4) * T, T, T); g.clip(); g.translate((i % 4) * T, Math.floor(i / 4) * T); g.scale(k, k); fn(); g.restore(); };
  const blade = (x, top, lean, w, lo, hi) => {
    const gr = g.createLinearGradient(0, 256, 0, top); gr.addColorStop(0, lo); gr.addColorStop(1, hi);
    g.fillStyle = gr; g.beginPath(); g.moveTo(x - w / 2, 258);
    g.quadraticCurveTo(x - w * 0.4 + lean * 0.25, 256 - (256 - top) * 0.55, x + lean, top);
    g.quadraticCurveTo(x + w * 0.5 + lean * 0.25, 256 - (256 - top) * 0.5, x + w / 2, 258); g.fill();
  };
  const LO = ["#2f4a1b", "#38521f", "#2b4420"], HI = ["#8fb254", "#a4bd63", "#7da048", "#b7bf74"];
  const any = (a) => a[Math.floor(R() * a.length)];
  tile(0, () => { for (let i = 0; i < 46; i++) blade(14 + R() * 228, 40 + R() * 140, (R() - 0.5) * 70, 7 + R() * 7, any(LO), any(HI)); });
  tile(1, () => { for (let i = 0; i < 44; i++) blade(40 + R() * 176, 14 + R() * 130, (R() - 0.5) * 120, 5 + R() * 7, any(LO), any(HI)); });
  tile(2, () => {
    for (let i = 0; i < 30; i++) blade(60 + R() * 136, 60 + R() * 120, (R() - 0.5) * 120, 5 + R() * 5, any(LO), any(HI));
    for (let i = 0; i < 13; i++) {
      const x = 70 + R() * 116, top = 12 + R() * 60, lean = (R() - 0.5) * 80;
      g.strokeStyle = "#a89d62"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + lean * 0.2, 150, x + lean, top); g.stroke();
      for (let j = 0; j < 9; j++) { g.fillStyle = any(["#c9bb7e", "#b8a868", "#d8cb93"]); g.beginPath(); g.ellipse(x + lean * (1 - j * 0.035) + (j % 2 ? 4 : -4), top + j * 5, 2.4, 5, (j % 2 ? 0.5 : -0.5), 0, 6.2832); g.fill(); }
    }
  });
  tile(3, () => {
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.24 + (R() - 0.5) * 0.1, L = 170 + R() * 60;
      const ex = 128 + Math.cos(a) * L * 0.72, ey = 256 + Math.sin(a) * L, mx = 128 + Math.cos(a) * L * 0.2, my = 256 + Math.sin(a) * L * 0.72;
      for (let t = 0.12; t < 1; t += 0.05) {
        const X = (1 - t) * (1 - t) * 128 + 2 * t * (1 - t) * mx + t * t * ex, Y = (1 - t) * (1 - t) * 256 + 2 * t * (1 - t) * my + t * t * ey;
        const w = 30 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)); g.fillStyle = any(["#4d7a34", "#5f8d3e", "#3f6a2c"]);
        for (const s of [-1, 1]) { g.beginPath(); g.ellipse(X + s * w * 0.5 * Math.sin(-a), Y - s * w * 0.5 * Math.cos(a), w * 0.55, 4.2, a + s * 1.15, 0, 6.2832); g.fill(); }
      }
    }
  });
  const stalk = (x0, x, y) => { g.strokeStyle = "#5d7f38"; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x0, 256); g.quadraticCurveTo(x0, (y + 256) / 2, x, y); g.stroke(); };
  tile(4, () => {
    for (let i = 0; i < 26; i++) blade(30 + R() * 196, 120 + R() * 100, (R() - 0.5) * 80, 6 + R() * 5, any(LO), any(HI));
    for (let i = 0; i < 13; i++) {
      const x = 24 + R() * 208, y = 22 + R() * 110; stalk(128 + (x - 128) * 0.5, x, y);
      const r = 10 + R() * 5;
      for (let p = 0; p < 9; p++) { const a = p / 9 * 6.2832 + i; g.fillStyle = p % 2 ? "#ffffff" : "#eceef4"; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.5, r * 0.55, r * 0.26, a, 0, 6.2832); g.fill(); }
      g.fillStyle = "#f0c64a"; g.beginPath(); g.arc(x, y, r * 0.32, 0, 6.2832); g.fill();
    }
  });
  tile(5, () => {
    for (let i = 0; i < 20; i++) blade(40 + R() * 176, 130 + R() * 90, (R() - 0.5) * 80, 6 + R() * 5, any(LO), any(HI));
    for (let i = 0; i < 8; i++) {
      const x = 34 + R() * 188, y = 26 + R() * 80; stalk(128 + (x - 128) * 0.45, x, y + 10);
      for (let p = 0; p < 46; p++) { const a = R() * 6.2832, rr = Math.sqrt(R()) * 27; g.fillStyle = any(["#ffffff", "#f2f1ea", "#dfe3e6"]); g.beginPath(); g.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.42 + rr * 0.12, 2.6 + R() * 2.2, 0, 6.2832); g.fill(); }
    }
  });
  const shrub = (n, cols) => {
    for (let i = 0; i < 9; i++) { g.strokeStyle = "#4a3a28"; g.lineWidth = 4 - i * 0.2; g.beginPath(); g.moveTo(128, 256); g.quadraticCurveTo(128 + (i - 4) * 10, 170, 128 + (i - 4) * 24, 70 + Math.abs(i - 4) * 16); g.stroke(); }
    for (let i = 0; i < n; i++) {
      const a = R() * 6.2832, rr = Math.pow(R(), 0.6), X = 128 + Math.cos(a) * rr * 112, Y = 122 + Math.sin(a) * rr * 104;
      const lit = sat(1.05 - (Y / 256) - rr * 0.1 + (R() - 0.5) * 0.35);
      g.fillStyle = cols[Math.min(cols.length - 1, Math.floor((1 - lit) * cols.length))];
      g.save(); g.translate(X, Y); g.rotate(R() * 6.2832); g.beginPath(); g.ellipse(0, 0, 9 + R() * 5, 4.2 + R() * 2, 0, 0, 6.2832); g.fill(); g.restore();
    }
  };
  tile(6, () => shrub(430, ["#86a64e", "#67893b", "#4b702e", "#355523", "#233c19"]));
  tile(7, () => shrub(330, ["#8f9f55", "#6f8240", "#526832", "#3a4f25", "#27371b"]));
  return cutout(c, g, [86, 116, 52]);
}

// Pine atlas: a branch skirt (wrapped on the near trees' tiers) with a trunk
// strip on its left edge, then three whole-tree silhouettes for the forest.
function bakePines() {
  const T = IS_LOW_POWER ? 128 : sceneQuality() === "high" ? 512 : 256, k = T / 256, R = rng(7);
  const [c, g] = canvas(T * 4, T);
  g.save(); g.scale(k, k);
  const spray = (x0, y0, x1, y1, w, cols) => {     // a bough: a spine of short needles
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2.6), ang = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i <= n; i++) {
      const t = i / n, X = x0 + (x1 - x0) * t, Y = y0 + (y1 - y0) * t + Math.sin(t * 3) * 3, L = w * (1 - t * 0.62) * (0.7 + R() * 0.5);
      g.strokeStyle = cols[Math.min(cols.length - 1, Math.floor(t * cols.length + R() * 0.8))]; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(ang + 0.72) * L, Y + Math.sin(ang + 0.72) * L);
      g.moveTo(X, Y); g.lineTo(X + Math.cos(ang - 0.72) * L, Y + Math.sin(ang - 0.72) * L); g.stroke();
    }
  };
  const COL = ["#1c3324", "#24412b", "#2f5335", "#416b42", "#5b8652"];
  // skirt: 20..256, boughs falling from the top edge to a ragged hem
  g.save(); g.beginPath(); g.rect(20, 0, 236, 256); g.clip();
  g.fillStyle = "#1a2f22"; g.fillRect(20, 0, 236, 92);
  for (let row = 0; row < 5; row++) for (let i = 0; i < 12; i++) {
    const x = 20 + (i + (row % 2) * 0.5 + (R() - 0.5) * 0.4) * 20.5, y0 = 20 + row * 30, L = 70 + R() * 62 - row * 3;
    spray(x, y0, x + (R() - 0.5) * 30, Math.min(252, y0 + L), 19, COL);
  }
  g.restore();
  g.fillStyle = "#54412f"; g.fillRect(0, 0, 18, 256);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${R() < 0.6 ? "28,20,15" : "138,118,94"},.5)`; g.fillRect(R() * 16, R() * 256, 1.5 + R() * 2, 20 + R() * 50); }
  // whole trees
  for (let tr = 0; tr < 3; tr++) {
    const ox = 256 * (tr + 1), cx = ox + 128, wMax = 96 - tr * 14;
    g.save(); g.beginPath(); g.rect(ox + 1, 0, 254, 256); g.clip();
    g.fillStyle = "#31271e"; g.fillRect(cx - 4, 30, 8, 226);
    for (let y = 14; y < 236; y += 5 + R() * 6) {
      const t = (y - 14) / 222;
      for (const s of [-1, 1]) {
        const w = (5 + wMax * Math.pow(t, 0.9)) * (0.56 + 0.50 * R());
        spray(cx, y, cx + s * w, y + 6 + w * (0.26 + 0.16 * R()), 8 + 12 * t, COL.slice(0, 4));
        g.fillStyle = "#1a3022"; g.beginPath(); g.moveTo(cx, y - 7); g.lineTo(cx + s * w * 0.46, y + 13); g.lineTo(cx, y + 15); g.fill();
      }
    }
    g.restore();
  }
  g.restore();
  return cutout(c, g, [30, 52, 36]);
}

// ---------- geometry helpers ----------
const REGION = {
  stone: (u, v) => [0.52 + sat(u) * 0.46, 0.52 + sat(v) * 0.46],
  rings: (u, v) => [0.505 + sat(u) * 0.24, 0.255 + sat(v) * 0.24],
  bark: (u, v) => [0.51 + sat(u) * 0.48, 0.01 + sat(v) * 0.23],
};
const WOOD = 0xa58a6a, WOOD_DARK = 0x7d654b, WOOD_GREY = 0x9a9080, CUT = 0xc9ab80;

function paint(geo, tint, vary = 0.12, seed = 0, gain = 1) {
  const p = geo.attributes.position, n = p.count, col = new Float32Array(n * 3), c = new THREE.Color(tint).multiplyScalar(gain);
  for (let i = 0; i < n; i++) {
    const k = 1 + vary * (2 * vnoise(p.getX(i) * 3.1 + seed, p.getY(i) * 3.1 + p.getZ(i) * 2.3) - 1);
    col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}
function mapUV(geo, fn) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) { const r = fn(uv.getX(i), uv.getY(i)); uv.setXY(i, r[0], r[1]); } return geo; }

// A hewn beam from a to b: chamfered section, slightly wandering edges, end
// grain on the cut faces.
const _d = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(), _ref = new THREE.Vector3();
let _beamN = 0;
function beam(a, b, w, h, o = {}) {
  const seg = o.seg || 3, rough = o.rough != null ? o.rough : 0.010, R = rng(900 + (_beamN++) * 13);
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _d.length(); _d.divideScalar(L);
  _ref.set(0, 1, 0); if (Math.abs(_d.y) > 0.9) _ref.set(0, 0, 1);
  _s.crossVectors(_ref, _d).normalize(); _u.crossVectors(_d, _s);
  const c = Math.min(w, h) * 0.20, W = w / 2, H = h / 2;
  const sec = [[W, -H + c], [W, H - c], [W - c, H], [-W + c, H], [-W, H - c], [-W, -H + c], [-W + c, -H], [W - c, -H]];
  const pos = [], nor = [], uv = [], idx = [], v0 = R() * 4, u0 = R() * 0.12;
  const ring = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, pts = [];
    const bx = (R() - 0.5) * rough * 2, by = (R() - 0.5) * rough * 2, k = 1 + (R() - 0.5) * rough * 5;
    for (const [sx, sy] of sec) {
      const X = sx * k + bx + (R() - 0.5) * rough, Y = sy * k + by + (R() - 0.5) * rough;
      pts.push([a[0] + _d.x * L * t + _s.x * X + _u.x * Y, a[1] + _d.y * L * t + _s.y * X + _u.y * Y, a[2] + _d.z * L * t + _s.z * X + _u.z * Y]);
    }
    ring.push(pts);
    for (let j = 0; j <= 8; j++) {
      const q = pts[j % 8], [sx, sy] = sec[j % 8], [px, py] = sec[(j + 7) % 8], [nx, ny] = sec[(j + 1) % 8];
      // Average of the two faces that meet here: a soft, worn arris.
      let ex = (ny - py), ey = -(nx - px); const el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el;
      if (ex * sx + ey * sy < 0) { ex = -ex; ey = -ey; }
      pos.push(...q); nor.push(_s.x * ex + _u.x * ey, _s.y * ex + _u.y * ey, _s.z * ex + _u.z * ey);
      uv.push(0.02 + u0 + j / 8 * 0.33, v0 + L * t * 0.62);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < 8; j++) { const p = i * 9 + j, q = p + 9; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  for (const [pts, s] of [[ring[0], -1], [ring[seg], 1]]) {
    const st = pos.length / 3, m = [0, 0, 0]; pts.forEach((q) => { m[0] += q[0] / 8; m[1] += q[1] / 8; m[2] += q[2] / 8; });
    pos.push(...m); nor.push(_d.x * s, _d.y * s, _d.z * s); uv.push(0.625, 0.375);
    pts.forEach((q, j) => { const t = j / 8 * 6.2832; pos.push(...q); nor.push(_d.x * s, _d.y * s, _d.z * s); uv.push(0.625 + Math.cos(t) * 0.07, 0.375 + Math.sin(t) * 0.07); });
    for (let j = 0; j < 8; j++) { const p = st + 1 + j, q = st + 1 + (j + 1) % 8; s > 0 ? idx.push(st, p, q) : idx.push(st, q, p); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return paint(g, o.tint || WOOD, 0.16, R() * 50, 1.75);
}
function box(w, h, d, x, y, z, tint, rx = 0, ry = 0, rz = 0, gain = 1.5) {
  const g = new THREE.BoxGeometry(w, h, d); const o = Math.random() * 0.12, v = Math.random() * 3;
  mapUV(g, (a, b) => [0.03 + o + a * 0.3, v + b * 0.5]);
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  return paint(g, tint, 0.10, v * 9, gain);
}
function boulder(x, z, s, seed) {
  const g = new THREE.SphereGeometry(1, 12, 9), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), k = 1 + 0.42 * (vnoise(X * 1.4 + seed, Z * 1.4 + Y * 1.9 + seed) - 0.5);
    p.setXYZ(i, X * k * s * 1.15, Y * k * s * 0.72, Z * k * s);
  }
  mapUV(g, REGION.stone); g.computeVertexNormals();
  g.translate(x, FLOOR + terrain(x, z) + s * 0.24, z);
  return paint(g, 0x9a9c98, 0.22, seed);
}

// ---------- the built things ----------
function buildFence(parts) {
  const R = rng(5), post = (x, z, top) => {
    const y = FLOOR + terrain(x, z);
    parts.push(beam([x, y - 0.15, z], [x + (R() - 0.5) * 0.03, y + top, z + (R() - 0.5) * 0.03], 0.115, 0.115, { seg: 3, rough: 0.012, tint: R() < 0.5 ? WOOD : WOOD_GREY }));
  };
  const run = (x0, z0, x1, z1, skipFirst, skipLast) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.0));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = mix(x0, x1, t), z = mix(z0, z1, t);
      if (!(i === 0 && skipFirst) && !(i === n && skipLast)) post(x, z, 1.10 + R() * 0.08);
      if (i === n) break;
      const X = mix(x0, x1, (i + 1) / n), Z = mix(z0, z1, (i + 1) / n);
      for (const h of [0.30, 0.61, 0.92]) {
        const j = () => (R() - 0.5) * 0.045;
        parts.push(beam([x, FLOOR + h + j(), z], [X, FLOOR + h + j(), Z], 0.045, 0.095, { seg: 4, rough: 0.011, tint: R() < 0.55 ? WOOD : WOOD_DARK }));
      }
    }
  };
  const { x, z0, z1 } = FENCE;
  run(-x, z0, GATE.x0, z0, false, true);
  run(GATE.x1, z0, x, z0, true, false);
  run(x, z0, x, z1, true, false);
  run(x, z1, -x, z1, true, false);
  run(-x, z1, -x, z0, true, true);
}

function buildGate(parts) {
  const { x0, x1, beamY } = GATE, z = FENCE.z0;
  parts.push(beam([x0, -1.2, z], [x0 - 0.02, beamY - 0.09, z], 0.21, 0.21, { seg: 6, rough: 0.020, tint: WOOD }));
  parts.push(beam([x1, -1.2, z], [x1 + 0.01, beamY - 0.09, z], 0.21, 0.21, { seg: 6, rough: 0.020, tint: WOOD }));
  parts.push(beam([x0 - 0.62, beamY + 0.02, z], [x1 + 0.52, beamY - 0.02, z], 0.23, 0.21, { seg: 8, rough: 0.018, tint: WOOD }));
  parts.push(beam([x0 + 0.04, beamY - 0.62, z], [x0 + 0.52, beamY - 0.10, z], 0.09, 0.10, { seg: 2, tint: WOOD_DARK }));
  // The lantern's iron: a strap over the beam and an eye below it.
  parts.push(box(0.030, 0.25, 0.262, GATE.hookX, beamY, z, 0x2b2622));
  parts.push(box(0.014, 0.07, 0.014, GATE.hookX, beamY - 0.135, z, 0x2b2622));
  // Two low leaves, cross-braced
  const leaf = (a, b) => {
    const lo = -0.86, hi = 0.02, zz = z + 0.01;
    for (const X of [a, b]) parts.push(beam([X, lo - 0.05, zz], [X, hi + 0.09, zz], 0.10, 0.055, { seg: 2, rough: 0.008, tint: WOOD }));
    for (const Y of [lo + 0.06, hi - 0.02]) parts.push(beam([a, Y, zz + 0.045], [b, Y, zz + 0.045], 0.035, 0.095, { seg: 2, rough: 0.008, tint: WOOD }));
    parts.push(beam([a, lo + 0.09, zz + 0.035], [b, hi - 0.05, zz + 0.035], 0.03, 0.075, { seg: 2, rough: 0.008, tint: WOOD_DARK }));
    parts.push(beam([a, hi - 0.05, zz + 0.030], [b, lo + 0.09, zz + 0.030], 0.03, 0.075, { seg: 2, rough: 0.008, tint: WOOD_DARK }));
  };
  const m = (x0 + x1) / 2;
  leaf(x0 + 0.17, m - 0.07); leaf(m + 0.07, x1 - 0.17);
}

function buildDoghouse(out, x, z, ry) {
  const parts = [], W = 1.02, D = 1.10, R = rng(33);
  const row = 0.128, base = 0.07, rows = 5, wallTop = base + rows * row, rise = 0.40;
  const tone = () => [WOOD, 0xb0906a, 0x98805f, 0xa88f72][Math.floor(R() * 4)];
  for (const sx of [-0.34, 0.34]) parts.push(beam([sx, 0.035, -D / 2 - 0.04], [sx, 0.035, D / 2 + 0.06], 0.09, 0.07, { seg: 2, tint: WOOD_DARK }));
  // Doorway: straight to 0.36, then a round arch. Planks stop at its edge.
  const dw = 0.225, spring = base + 0.31;
  const gap = (y) => y < spring ? dw : y < spring + dw ? Math.sqrt(dw * dw - (y - spring) * (y - spring)) : 0;
  const plank = (x0, x1, y, zz) => { if (x1 - x0 > 0.03) parts.push(beam([x0, y, zz], [x1, y, zz], 0.032, row * 0.96, { seg: 2, rough: 0.005, tint: tone() })); };
  for (let i = 0; i < rows; i++) {
    const y = base + (i + 0.5) * row, g = gap(y - row * 0.1);
    if (g) { plank(-W / 2, -g, y, D / 2); plank(g, W / 2, y, D / 2); } else plank(-W / 2, W / 2, y, D / 2);
    plank(-W / 2, W / 2, y, -D / 2);
    for (const s of [-1, 1]) parts.push(beam([s * W / 2, y, -D / 2], [s * W / 2, y, D / 2], 0.032, row * 0.96, { seg: 2, rough: 0.005, tint: tone() }));
  }
  for (let i = 0; i < 3; i++) {
    const y = wallTop + (i + 0.5) * row, hw = (W / 2) * (1 - (y + row * 0.3 - wallTop) / rise);
    for (const s of [-1, 1]) plank(-hw, hw, y, s * D / 2);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(beam([sx * W / 2, 0.05, sz * D / 2], [sx * W / 2, wallTop + 0.02, sz * D / 2], 0.07, 0.07, { seg: 2, rough: 0.006, tint: WOOD_DARK }));
  // Inside: one near-black box is all a doorway needs.
  parts.push(box(W - 0.05, wallTop - base, D - 0.24, 0, (wallTop + base) / 2, -0.07, 0x0b0806, 0, 0, 0, 0.6));
  // Door trim
  const arch = [[-dw, base], [-dw, spring]]; for (let i = 1; i < 8; i++) { const a = Math.PI - i / 8 * Math.PI; arch.push([Math.cos(a) * dw, spring + Math.sin(a) * dw]); } arch.push([dw, spring], [dw, base]);
  for (let i = 0; i < arch.length - 1; i++) { const [ax, ay] = arch[i], [bx, by] = arch[i + 1], k = 1.09; parts.push(beam([ax * k, spring + (ay - spring) * k, D / 2 + 0.022], [bx * k, spring + (by - spring) * k, D / 2 + 0.022], 0.035, 0.055, { seg: 1, rough: 0.003, tint: CUT })); }
  parts.push(box(0.34, 0.095, 0.02, 0, wallTop + 0.065, D / 2 + 0.030, CUT, 0, 0, 0.02));
  // Roof: overlapping shingles, course by course
  const run = W / 2 + 0.15, slope = Math.atan2(rise, W / 2), LEN = run / Math.cos(slope), courses = 5, per = IS_LOW_POWER ? 5 : 8;
  const ridgeY = wallTop + rise + 0.03;
  for (const s of [-1, 1]) for (let i = 0; i < courses; i++) {
    const dn = (i + 0.5) / courses * LEN, cx = s * Math.cos(slope) * dn, cy = ridgeY - Math.sin(slope) * dn;
    for (let j = 0; j < per; j++) {
      const L = (D + 0.26) / per, zz = -(D + 0.26) / 2 + (j + 0.5) * L;
      parts.push(box(LEN / courses * 1.32, 0.020, L * 0.95, cx, cy + 0.012 + R() * 0.008, zz, [0x6e5f50, 0x7c6b58, 0x5f5347, 0x74685c][Math.floor(R() * 4)], 0, (R() - 0.5) * 0.03, -s * (slope - 0.06)));
    }
  }
  parts.push(beam([0, ridgeY + 0.045, -D / 2 - 0.15], [0, ridgeY + 0.045, D / 2 + 0.15], 0.10, 0.045, { seg: 3, tint: WOOD_DARK }));
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, FLOOR, z);
  for (const g of parts) { g.applyMatrix4(m); out.push(g); }
}

function buildStump(parts, x, z) {
  const N = 22, rows = 6, H = 0.46, g = new THREE.CylinderGeometry(1, 1, 1, N, rows, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), t = p.getY(i) + 0.5;
    const root = Math.pow(1 - t, 2.4) * (0.10 + 0.16 * Math.pow(Math.max(0, Math.sin(a * 2.5 + 0.7) * Math.sin(a * 1.5)), 0.7));
    const r = 0.27 + root + 0.022 * Math.sin(a * 5 + 2) + 0.012 * Math.sin(a * 11);
    p.setXYZ(i, Math.cos(a) * r, t * (H + 0.03) - 0.03, Math.sin(a) * r);
  }
  g.computeVertexNormals(); mapUV(g, (u, v) => REGION.bark((u * 2) % 1, v)); paint(g, 0x9c8468, 0.25, 4); g.translate(x, FLOOR, z); parts.push(g);
  const top = new THREE.CircleGeometry(0.285, N); top.rotateX(-Math.PI / 2); mapUV(top, REGION.rings);
  const q = top.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, 0.012 * Math.sin(q.getX(i) * 14));
  top.translate(x, FLOOR + H, z); parts.push(paint(top, 0xd2b489, 0.10, 8));
}

// Aram's potting bench: slatted top, shelf, four legs. Same height and
// footprint as the table the treat jar and the loose props sit on.
function buildBench(parts, x, z) {
  for (let i = 0; i < 5; i++) parts.push(beam([x - 0.47, -0.198, z - 0.29 + i * 0.145], [x + 0.47, -0.198, z - 0.29 + i * 0.145], 0.135, 0.052, { seg: 3, rough: 0.003, tint: i % 2 ? WOOD : 0xb29472 }));
  for (const sx of [-0.38, 0.38]) {
    for (const sz of [-0.28, 0.28]) parts.push(beam([x + sx, -1.02, z + sz], [x + sx, -0.22, z + sz], 0.065, 0.065, { seg: 2, rough: 0.006, tint: WOOD_DARK }));
    parts.push(beam([x + sx, -0.262, z - 0.33], [x + sx, -0.262, z + 0.33], 0.045, 0.07, { seg: 1, tint: WOOD_DARK }));
  }
  for (let i = 0; i < 3; i++) parts.push(beam([x - 0.42, -0.74, z - 0.19 + i * 0.19], [x + 0.42, -0.74, z - 0.19 + i * 0.19], 0.16, 0.03, { seg: 2, rough: 0.003, tint: WOOD_GREY }));
  // Two clay pots, stored upside down on the shelf
  for (const [ox, oz, s] of [[-0.18, 0.02, 1], [0.12, -0.06, 0.8]]) {
    const g = new THREE.CylinderGeometry(0.075 * s, 0.11 * s, 0.17 * s, 14); mapUV(g, REGION.stone); g.translate(x + ox, -0.725 + 0.085 * s, z + oz); parts.push(paint(g, 0xc07a54, 0.12, ox * 9));
  }
}

function buildPlanter(parts, x, z) {
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = i / N * 6.2832, r = 0.265;
    const g = box(0.128, 0.42, 0.028, 0, 0, 0, [WOOD, WOOD_GREY, WOOD_DARK][i % 3], 0.10, 0, 0);
    g.rotateY(-a + Math.PI / 2); g.translate(x + Math.cos(a) * r, -0.80, z + Math.sin(a) * r); parts.push(g);
  }
  for (const [y, r] of [[-0.90, 0.272], [-0.69, 0.296]]) { const g = new THREE.CylinderGeometry(r, r, 0.030, 20, 1, true); mapUV(g, REGION.stone); g.translate(x, y, z); parts.push(paint(g, 0x3b3630, 0.1)); }
  const soil = new THREE.CircleGeometry(0.27, 16); soil.rotateX(-Math.PI / 2); mapUV(soil, REGION.stone); soil.translate(x, -0.645, z); parts.push(paint(soil, 0x3a2a1e, 0.2));
}

// A folded wool blanket with a border stripe: the dog's spot in the sun.
function buildBlanket(parts, x, z, ry) {
  const nx = 18, nz = 14, g = new THREE.PlaneGeometry(1.06, 0.80, nx, nz); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), A = new THREE.Color(0x8d3b32), B = new THREE.Color(0xe2cfa9), C = new THREE.Color(0x38506a), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Z = p.getZ(i), ex = Math.abs(X) / 0.53, ez = Math.abs(Z) / 0.40, edge = Math.max(ex, ez);
    const fold = 0.020 * vnoise(X * 5 + 3, Z * 5 + 9) + 0.012 * Math.sin(X * 9 + Z * 4);
    p.setY(i, 0.012 + (1 - smooth(0.86, 1, edge)) * (0.020 + fold));
    p.setX(i, X * (1 + 0.03 * Math.sin(Z * 11))); p.setZ(i, Z * (1 + 0.03 * Math.sin(X * 8)));
    c.copy(ex > 0.62 && ex < 0.76 ? B : ex >= 0.76 && ex < 0.86 ? C : A);
    const k = 0.9 + 0.2 * vnoise(X * 30, Z * 30); col.set([c.r * k * 1.5, c.g * k * 1.5, c.b * k * 1.5], i * 3);
  }
  g.computeVertexNormals(); mapUV(g, REGION.stone); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.rotateY(ry); g.translate(x, FLOOR, z); parts.push(g);
}

// Stepping stones, laid flush: tops 4.5 mm proud, under the contact shadows.
function buildStones(parts) {
  const R = rng(12), list = [];
  let side = 1;
  for (let z = MOWN_Z + 0.6; z > FENCE.z0 - 4.6; z -= 0.60 + R() * 0.10) {
    if (z < FENCE.z0 + 0.25 && z > FENCE.z0 - 0.25) continue;       // the gate leaf swings here
    side = -side;
    const s = 0.235 + R() * 0.075, x = pathX(z) + side * 0.085 + (R() - 0.5) * 0.05, y = FLOOR + terrain(x, z), N = 12, ang = R() * 6.28;
    list.push({ x, z, r: s });
    const pos = [0, 0, 0], uv = [], idx = [], col = [], tone = 0.86 + R() * 0.30, cu = 0.3 + R() * 0.4, cv = 0.3 + R() * 0.4;
    uv.push(...REGION.stone(cu, cv)); col.push(tone, tone, tone * 0.97);
    for (const [k, drop, d] of [[0.88, 0, 1], [1, 0.004, 0.62], [1.12, 0.0046, 0.20]]) for (let i = 0; i < N; i++) {
      const a = i / N * 6.2832, r = s * k * (1 + 0.13 * Math.sin(a * 2 + ang) + 0.07 * Math.sin(a * 3 + ang * 2) + 0.05 * Math.sin(a * 5 + ang * 3));
      const X = Math.cos(a) * r * 1.18, Z = Math.sin(a) * r * 0.88;
      pos.push(X, -drop, Z); uv.push(...REGION.stone(cu + X * 0.8, cv + Z * 0.8)); col.push(tone * d, tone * d * (d < 0.5 ? 0.9 : 1), tone * d * (d < 0.5 ? 0.7 : 0.97));
    }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N; idx.push(0, 1 + j, 1 + i);
      for (let q = 0; q < 2; q++) { const a = 1 + q * N; idx.push(a + i, a + j, a + N + i, a + j, a + N + j, a + N + i); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    g.translate(x, y + 0.0046, z); parts.push(g);
  }
  return list;
}

// ---------- shaders ----------
const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 uTop, uMid, uHz, uGlow, uDisc, uCloud, uCloudShade;
uniform float uGain, uGlowI, uSun, uMoon, uStars, uCloudAmt, uTime, uDim;
uniform sampler2D uNoise;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float starField(vec3 d) {
  const float RN = 24.0;
  float el = asin(clamp(d.y, -1.0, 1.0)), row = floor(el * RN), n = floor(6.2832 * RN * cos((row + 0.5) / RN));
  float a = (atan(d.z, d.x) / 6.2832 + 0.5) * n; vec2 id = vec2(floor(a), row);
  float h = h21(id + 3.1); if (h < 0.80) return 0.0;
  vec2 f = vec2(fract(a), fract(el * RN)) - 0.5 - (vec2(h21(id + 9.7), h21(id + 5.3)) - 0.5) * 0.7;
  float mag = h21(id + 1.7), sz = 0.0011 + 0.0013 * mag * mag * mag;
  float tw = 0.82 + 0.18 * sin(uTime * (0.8 + 2.0 * h) + h * 40.0);
  return smoothstep(sz, sz * 0.25, length(f) / RN) * (0.22 + 0.78 * mag * mag) * tw;
}
void main() {
  vec3 d = normalize(vDir); float y = d.y;
  vec3 c = mix(uHz, uMid, smoothstep(-0.02, 0.26, y));
  c = mix(c, uTop, smoothstep(0.16, 0.72, y)) * uGain;
  float s = max(dot(d, uDisc), 0.0);
  c += uGlow * uGlowI * (0.32 * pow(s, 5.0) + 0.30 * pow(s, 26.0));
  c += vec3(0.85, 0.92, 1.0) * uStars * starField(d) * smoothstep(0.03, 0.22, y);
  float ang = acos(min(s, 1.0));
  c += uGlow * uSun * (1.6 * smoothstep(0.034, 0.028, ang) + 0.5 * exp(-ang * 16.0));
  if (uMoon > 0.0) {
    vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), uDisc)), my = cross(uDisc, mx);
    vec2 q = vec2(dot(d, mx), dot(d, my)) / 0.0235;
    float disc = ang < 0.05 ? smoothstep(1.0, 0.94, length(q)) : 0.0, sea = texture2D(uNoise, q * 0.16 + 0.31).g, fine = texture2D(uNoise, q * 0.42).r;
    vec3 face = vec3(0.86, 0.92, 1.0) * (0.95 - 0.47 * smoothstep(0.46, 0.66, sea) - 0.25 * (fine - 0.5)) * (1.0 - 0.18 * min(1.0, dot(q, q)));
    c = mix(c, face * 1.25, disc * uMoon);
    c += vec3(0.46, 0.62, 0.95) * uMoon * (0.30 * exp(-ang * 22.0) + 0.10 * exp(-ang * 5.0)) * (1.0 - disc);
  }
  // Clouds: a flat sheet seen from below, thinning toward the horizon haze.
  if (y > 0.015) {
    vec2 p = d.xz / (y + 0.16);
    float n = texture2D(uNoise, p * vec2(0.055, 0.095) + vec2(uTime * 0.00055, 0.0)).r * 0.72 + texture2D(uNoise, p * vec2(0.17, 0.26) - vec2(uTime * 0.0008, 0.3)).r * 0.28;
    float k = smoothstep(1.0 - uCloudAmt, 1.0 - uCloudAmt + 0.20, n) * smoothstep(0.015, 0.14, y) * (1.0 - 0.55 * smoothstep(0.45, 0.9, y));
    float lit = clamp(0.35 + 0.65 * pow(s, 3.0) + (0.62 - n) * 1.4, 0.0, 1.0);
    c = mix(c, mix(uCloudShade, uCloud, lit) * uGain * (1.0 + 0.5 * pow(s, 8.0)), k * 0.78);
  }
  c *= uDim;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h21(gl_FragCoord.xy * 0.013) - 0.5) / 200.0;
}`;

const RANGE_FRAG = `
varying vec3 vN; varying vec3 vW; varying float vFar;
uniform vec3 uLight, uKey, uAmb, uRock, uSnow, uWood, uHaze, uGlow, uDisc;
uniform float uDim, uGlowI;
uniform sampler2D uNoise;
void main() {
  vec3 n = normalize(vN);
  float grain = texture2D(uNoise, vW.xz * 0.035 + vW.y * 0.02).r - 0.5;
  float y = vW.y + 1.0;
  vec3 alb = mix(uWood, uRock, smoothstep(4.5, 9.5, y + grain * 7.0));
  alb = mix(alb, uSnow, smoothstep(12.0, 19.0, y + grain * 12.0) * smoothstep(0.34, 0.66, n.y));
  vec3 c = alb * (uAmb * (0.62 + 0.38 * n.y) + uKey * max(dot(n, uLight), 0.0)) * (1.0 + grain * 0.35);
  vec3 dir = normalize(vW - cameraPosition);
  vec3 haze = uHaze + uGlow * uGlowI * 0.30 * pow(max(dot(dir, uDisc), 0.0), 5.0);
  float k = mix(0.30, 0.50, vFar);
  k = max(k, 1.0 - smoothstep(-6.0, 7.0 + 4.0 * vFar, y + grain * 3.0) * 0.66);   // mist lies in the valley
  gl_FragColor = vec4(mix(c, haze, clamp(k, 0.0, 1.0)) * uDim, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const MIST_FRAG = `
varying vec2 vUv; varying float vSeed;
uniform vec3 uCol; uniform float uO, uTime, uDim; uniform sampler2D uNoise;
void main() {
  float n = texture2D(uNoise, vec2(vUv.x * 0.55 + vSeed + uTime * 0.0022, vUv.y * 0.22 + vSeed * 3.0)).r;
  float a = smoothstep(0.0, 0.30, vUv.x) * smoothstep(1.0, 0.70, vUv.x) * smoothstep(0.0, 0.38, vUv.y) * smoothstep(1.0, 0.34, vUv.y);
  gl_FragColor = vec4(uCol * uDim, a * uO * smoothstep(0.26, 0.66, n));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const MOTE_VERT = `
attribute float aSeed; varying float vA; uniform float uTime, uSize, uFly, uScale;
void main() {
  vec3 p = position; float s = aSeed * 6.2832, t = uTime * mix(0.16, 0.34, uFly);
  p += vec3(sin(t + s * 3.0) * 0.55 + sin(t * 2.3 + s) * 0.16, sin(t * 1.4 + s * 5.0) * 0.22, cos(t * 0.8 + s * 2.0) * 0.55);
  float blink = smoothstep(0.35, 0.95, sin(uTime * (0.55 + aSeed * 0.5) + s * 7.0));
  vA = mix(0.35 + 0.35 * sin(uTime * 0.7 + s), blink, uFly);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uSize * uScale / max(0.3, -mv.z), 1.0, 26.0);
}`;
const MOTE_FRAG = `
varying float vA; uniform vec3 uCol;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0, a = exp(-r * r * 4.5) * smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(uCol, a * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Foliage cards are lit by their own normals, whichever face you see.
const FRONT_NORMAL = THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", "");

// ---------- the yard ----------
// `spots`: { bench, planter, blanket, house: {x, z, ry} } — where this visit's
// movable things stand (the realm's mechanics own those positions).
function buildYard(scene, { rung = 0, spots, renderer = null, tint = 0 }) {
  const M = MOODS[Math.max(0, Math.min(4, rung))];
  const q = sceneQuality(), low = q === "low", high = q === "high";
  const group = new THREE.Group(); group.name = "meadow-yard";
  group.userData.noCollide = true; group.userData.noPick = true;
  scene.add(group);
  const col = (h) => new THREE.Color(h);
  const uDim = { value: 1 }, uTime = { value: 0 };
  const noise = baked("noise", bakeNoise);
  const lightDir = dirOf([M.light[0] + tint * 5, M.light[1]]), discDir = dirOf(M.disc);
  const quiet = (m) => { m.castShadow = false; m.receiveShadow = false; m.userData.ssaoSkip = true; return m; };

  // ---- light ----
  // The low tier has no grade or occlusion pass to hold the dark moods down.
  const dimK = low ? [0.90, 0.78, 0.62, 0.52, 0.42][rung] || 1 : 1;
  const key = new THREE.DirectionalLight(M.key, M.keyI * dimK);
  key.position.copy(lightDir).multiplyScalar(16).add(new THREE.Vector3(0, FLOOR, -0.5));
  key.target.position.set(0, FLOOR, -0.5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(high ? 2048 : low ? 512 : 1024);
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  fitShadow(key);
  const hemi = new THREE.HemisphereLight(M.hemiSky, M.hemiGnd, M.hemiI * dimK);
  scene.add(hemi);
  // The lantern's pilot glow on the gate timbers. The engine's own lamp takes
  // over from here as the player stays.
  const lamp = new THREE.PointLight(0xffa85c, M.lampI, 8, 1.6);
  lamp.position.set(GATE.hookX - 0.10, GATE.hookY - 0.40, FENCE.z0 + 0.45);
  scene.add(lamp);
  scene.fog = new THREE.FogExp2(M.fog, M.fogD);
  scene.fog.color.multiplyScalar(M.gain);
  scene.background = scene.fog.color.clone();

  // ---- sky ----
  const skyU = {
    uTop: { value: col(M.top) }, uMid: { value: col(M.mid) }, uHz: { value: col(M.hz) }, uGlow: { value: col(M.glow) }, uDisc: { value: discDir },
    uCloud: { value: col(M.cloud) }, uCloudShade: { value: col(M.cloudShade) }, uCloudAmt: { value: M.cloudAmt + tint * 0.05 },
    uGain: { value: M.gain }, uGlowI: { value: M.glowI }, uSun: { value: M.sun }, uMoon: { value: M.moon }, uStars: { value: M.stars },
    uTime, uDim, uNoise: { value: noise },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    // Pinned to the far plane and centred on the eye: it can neither be walked
    // toward nor cross the mountains.
    vertexShader: "varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: SKY_FRAG,
  });
  const sky = quiet(new THREE.Mesh(new THREE.SphereGeometry(20, 40, 24), skyMat));
  sky.frustumCulled = false; sky.renderOrder = 5;                   // after the solids: only the open sky is shaded
  group.add(sky);

  // ---- the range beyond the valley ----
  {
    const nA = low ? 150 : 260, nR = low ? 13 : 20, pos = [], far = [], idx = [];
    const bump = (a, c, w) => { let d = Math.abs(a - c) % 360; if (d > 180) d = 360 - d; return Math.exp(-(d * d) / (2 * w * w)); };
    for (let i = 0; i <= nA; i++) for (let j = 0; j <= nR; j++) {
      const deg = (i % nA) / nA * 360 - 180, a = rad(deg), t = j / nR, r = 44 + 78 * t;
      const X = Math.sin(a) * r, Z = -Math.cos(a) * r;
      const hills = Math.exp(-Math.pow((r - 58) / 8, 2)), rough = ridged(X * 0.045 + 3, Z * 0.045 + 5, low ? 4 : 5);
      let peak = 0;
      for (const [pa, pr, ph, pw] of PEAKS) {
        const px = Math.sin(rad(pa)) * pr, pz = -Math.cos(rad(pa)) * pr, e = 1 - Math.hypot(X - px, Z - pz) / pw;
        if (e > 0) peak = Math.max(peak, ph * Math.pow(e, 1.12) * (0.80 + 0.42 * rough));
      }
      const y = -8 + hills * (3.0 + 6.0 * ridged(X * 0.030 + 9, Z * 0.030, 3) + 3.0 * bump(deg, -50, 22) + 3.0 * bump(deg, 58, 22))
        + peak + smooth(72, 92, r) * (1 - smooth(112, 122, r)) * (5 + 6 * rough);
      pos.push(X, y, Z); far.push(smooth(68, 86, r));
    }
    for (let i = 0; i < nA; i++) for (let j = 0; j < nR; j++) { const p = i * (nR + 1) + j, s = p + nR + 1; idx.push(p, s, p + 1, s, s + 1, p + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aFar", new THREE.Float32BufferAttribute(far, 1));
    g.setIndex(idx); g.computeVertexNormals();
    // One facing for the whole range: the light must come from outside it.
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: false,
      uniforms: {
        uLight: { value: lightDir }, uKey: { value: col(M.key).multiplyScalar(M.keyI * 0.34) }, uAmb: { value: col(M.hemiSky).multiplyScalar(M.hemiI * 0.40) },
        uRock: { value: col(M.rock) }, uSnow: { value: col(M.snow) }, uWood: { value: col(M.wood) },
        uHaze: { value: col(M.hz).lerp(col(M.mid), 0.55).multiplyScalar(M.gain * 0.94) }, uGlow: { value: col(M.glow) }, uGlowI: { value: M.glowI }, uDisc: { value: discDir }, uDim, uNoise: { value: noise },
      },
      vertexShader: "attribute float aFar; varying vec3 vN; varying vec3 vW; varying float vFar; void main() { vN = normal; vFar = aFar; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: RANGE_FRAG,
    });
    const range = quiet(new THREE.Mesh(g, mat)); range.frustumCulled = false; range.renderOrder = 4;
    group.add(range);
  }

  // ---- timber, stone and cloth: one mesh ----
  const parts = [];
  buildFence(parts); buildGate(parts);
  const stones = buildStones(parts);
  const stump = { x: spots.stump.x, z: spots.stump.z };
  buildDoghouse(parts, spots.house.x, spots.house.z, spots.house.ry);
  buildStump(parts, stump.x, stump.z);
  buildBench(parts, spots.bench.x, spots.bench.z);
  buildPlanter(parts, spots.planter.x, spots.planter.z);
  buildBlanket(parts, spots.blanket.x, spots.blanket.z, spots.blanket.ry);
  for (const [x, z, s, k] of [[-1.45, -6.75, 0.30, 1], [1.95, -6.72, 0.24, 5], [-4.35, -3.4, 0.36, 9], [4.4, 1.2, 0.42, 13], [-4.6, 3.9, 0.30, 17], [4.25, -5.6, 0.28, 21], [2.7, -8.6, 0.55, 25], [-3.6, -8.2, 0.48, 29]]) parts.push(boulder(x, z, s, k));
  const propGeo = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  // Weather: everything is darker and mossier where it meets the ground.
  {
    const p = propGeo.attributes.position, c = propGeo.attributes.color, n = propGeo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 1; if (y < 0.012 || y > 0.45) continue;
      const k = 1 - smooth(0.0, 0.42, y), m = k * 0.5 * (0.6 + 0.4 * n.getY(i));
      c.setXYZ(i, c.getX(i) * (1 - 0.42 * k) * (1 - 0.25 * m), c.getY(i) * (1 - 0.36 * k), c.getZ(i) * (1 - 0.46 * k) * (1 - 0.3 * m));
    }
  }
  const propTex = baked("props", bakeProps);
  const props = new THREE.Mesh(propGeo, new THREE.MeshStandardMaterial({ map: propTex, bumpMap: low ? null : propTex, bumpScale: 1.6, vertexColors: true, roughness: 0.92, envMapIntensity: 0.35 }));
  props.castShadow = true; props.receiveShadow = true; props.frustumCulled = false;
  group.add(props);

  // ---- ground ----
  {
    const N = low ? 48 : 72, pos = [], uv = [], colr = [], idx = [];
    const warp = (u) => 7.2 * u + 60 * u * u * u * u * u;
    const shade = [[spots.house.x, spots.house.z, 0.95, 0.55], [stump.x, stump.z, 0.62, 0.55], [spots.planter.x, spots.planter.z, 0.52, 0.55], [spots.bench.x, spots.bench.z, 0.75, 0.32], [spots.blanket.x, spots.blanket.z, 0.72, 0.30], [GATE.x0, FENCE.z0, 0.4, 0.45], [GATE.x1, FENCE.z0, 0.4, 0.45]];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = warp(i / N * 2 - 1), z = warp(j / N * 2 - 1) - 0.4, h = terrain(x, z);
      pos.push(x, FLOOR + h, z); uv.push(x / 2.3, z / 2.3);
      const inside = Math.abs(x) < FENCE.x + 0.2 && z > FENCE.z0 - 0.2 && z < FENCE.z1 + 0.2;
      const big = vnoise(x * 0.42 + 11, z * 0.42 + 7), small = vnoise(x * 1.7, z * 1.7 + 30);
      let k = 1.18 + 0.34 * (big - 0.5) + 0.22 * (small - 0.5), r = 1.04 + 0.20 * (small - 0.5), b = 0.92;
      // Mown lanes: a faint nap up and down the yard.
      if (inside) k *= 1 + 0.05 * Math.sign(Math.sin(x * 4.2));
      else k *= 0.86;
      // Trodden earth along the path and by the gate.
      const w = smooth(0.55, 0.16, Math.abs(x - pathX(z))) * smooth(-9, -6, z) * (0.45 + 0.4 * small) + smooth(1.0, 0.3, Math.hypot(x - 0.2, (z - FENCE.z0 - 0.3) * 1.3)) * 0.4;
      let R = k * r, G = k, B = k * b;
      R = mix(R, 1.75, w * 0.62); G = mix(G, 1.02, w * 0.62); B = mix(B, 1.65, w * 0.62);
      for (const [sx, sz, sr, sk] of shade) { const s = 1 - sk * smooth(sr, sr * 0.35, Math.hypot(x - sx, z - sz)); R *= s; G *= s; B *= s; }
      colr.push(R, G, B);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * (N + 1) + i, s = p + N + 1; idx.push(p, s, p + 1, s, s + 1, p + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(colr, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const maps = makeGrassMaps();
    const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: maps.albedo, normalMap: low ? null : maps.normal, vertexColors: true, roughness: 0.96, envMapIntensity: 0.30 }));
    if (maps.roughness) maps.roughness.dispose();
    ground.receiveShadow = true; ground.frustumCulled = false; ground.userData.ssaoSkip = false;
    group.add(ground);
  }
  // What a tap on the grass lands on: the ground itself is too many triangles
  // to raycast per click, and it is flat wherever anything can be thrown.
  const tap = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial());
  tap.rotation.x = -Math.PI / 2; tap.position.y = FLOOR; tap.visible = false; tap.userData.noCollide = true;
  scene.add(tap);

  // ---- meadow ----
  const meadowMat = new THREE[low ? "MeshLambertMaterial" : "MeshStandardMaterial"]({ color: new THREE.Color(1, 1, 1).multiplyScalar(M.grass || 1), map: baked("meadow", bakeMeadow), alphaTest: 0.38, side: THREE.DoubleSide, ...(low ? {} : { roughness: 1, envMapIntensity: 0.30 }) });
  meadowMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aTile; uniform float uTime;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.94 + 0.03 + mod(aTile, 4.0)) * 0.25, (uv.y * 0.96 + 0.005 + (aTile < 4.0 ? 1.0 : 0.0)) * 0.5);")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vec2 gp = instanceMatrix[3].xz;
float sway = uv.y * uv.y * (sin(uTime * 1.25 + gp.x * 0.8 + gp.y * 0.6) * 0.055 + sin(uTime * 3.1 + gp.x * 2.3) * 0.018);
transformed.x += sway; transformed.z += sway * 0.6;`);
    // Lit like the turf it grows from, whichever face you see.
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL);
  };
  {
    const quad = (ry) => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); g.rotateY(ry); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; };
    const geo = mergeGeometries([quad(0.2), quad(0.2 + Math.PI / 2)], false);
    const L = [], R = rng(77);
    const put = (x, z, tile, w, h, tone, y = null) => L.push([x, y != null ? y : FLOOR + terrain(x, z) - 0.01, z, tile, w, h, tone]);
    const onStone = (x, z, pad) => stones.some((s) => Math.abs(x - s.x) < s.r * 1.2 + pad && Math.abs(z - s.z) < s.r + pad);
    const clear = (x, z) => Math.hypot(x - spots.blanket.x, z - spots.blanket.z) > 0.68 && Math.hypot(x - spots.house.x, z - spots.house.z) > 0.74 && Math.hypot(x - stump.x, z - stump.z) > 0.30 && Math.hypot(x - spots.planter.x, z - spots.planter.z) > 0.32;
    const D = low ? 0.26 : high ? 1 : 0.6;
    // Mown turf: a few centimetres, so paws and shoes stay in view. (Too few
    // to cover on the low tier, where each one shows as a dark cross.)
    for (let i = 0, n = low ? 0 : 3600 * D; i < n; i++) {
      const x = (R() * 2 - 1) * (FENCE.x - 0.1), z = mix(FENCE.z0 + 0.1, MOWN_Z + 0.2, R());
      if (onStone(x, z, -0.02) || !clear(x, z)) continue;
      put(x, z, 0, 0.17 + R() * 0.12, 0.036 + R() * 0.036, 0.92 + R() * 0.3);
    }
    // Unmown strip at the foot of the fence, both sides of the rails.
    const { x: fx, z0, z1 } = FENCE;
    const edge = (f) => { const P = 2 * (2 * fx + (z1 - z0)); let s = R() * P; const w = 2 * fx, h = z1 - z0, o = f();
      if (s < w) return [-fx + s, z0 + o]; s -= w; if (s < h) return [fx - o, z0 + s]; s -= h; if (s < w) return [fx - s, z1 - o]; s -= w; return [-fx + o, z1 - s]; };
    for (let i = 0, n = 900 * D; i < n; i++) {
      const [x, z] = edge(() => (R() - 0.62) * 0.75); if (Math.abs(x - 0.2) < 0.95 && z < -5.4 || !clear(x, z)) continue;
      const s = 0.18 + R() * 0.26; put(x, z, R() < 0.72 ? 1 : 2, s * 1.1, s, 0.78 + R() * 0.32);
    }
    // Long grass across the yard's near end.
    for (let i = 0, n = 620 * D; i < n; i++) {
      const x = (R() * 2 - 1) * fx, z = mix(MOWN_Z, z1, Math.pow(R(), 0.8)), s = (0.16 + R() * 0.24) * (0.5 + 0.5 * smooth(MOWN_Z, MOWN_Z + 0.8, z));
      if (Math.abs(x - pathX(z)) < 0.42 && z < MOWN_Z + 1) continue;
      put(x, z, R() < 0.75 ? 1 : 2, s * 1.2, s, 0.78 + R() * 0.32);
    }
    // The meadow outside, thinning with distance.
    for (let i = 0, n = 2300 * D; i < n; i++) {
      const a = R() * 6.2832, r = 0.4 + Math.pow(R(), 1.5) * 13;
      const x = Math.cos(a) * (fx + r) * 1.05, z = 1.4 + Math.sin(a) * (7.7 + r);
      if (Math.abs(x) < fx + 0.25 && z > z0 - 0.25 && z < z1 + 0.25) continue;
      if (Math.abs(x - pathX(z)) < 0.55 && z < z0) continue;
      const s = 0.26 + R() * 0.34 + r * 0.02; put(x, z, R() < 0.74 ? 1 : R() < 0.55 ? 2 : 3, s * 1.25, s, 0.66 + R() * 0.34);
    }
    // White flowers in drifts, thickest by the gate and the near corners.
    const drifts = [[-1.5, -5.85], [2.0, -5.9], [-3.25, -5.7], [3.2, -5.6], [-3.35, 1.9], [3.35, 0.3], [-3.3, 4.6], [3.25, 4.4], [-3.4, -2.4 + 3.2], [3.4, 2.4], [-1.9, -7.4], [2.6, -7.3], [-4.3, 0.2], [4.4, -2.4], [-4.5, 5.0], [4.6, 5.2], [-2.6, 7.3], [2.4, 7.4], [-1.2, 8.3], [1.3, 8.4], [3.3, 6.4]];
    for (const [cx, cz] of drifts) for (let i = 0, n = Math.round((low ? 7 : high ? 22 : 14)); i < n; i++) {
      const a = R() * 6.2832, r = Math.sqrt(R()) * 0.62, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.8;
      if (onStone(x, z, 0.08) || !clear(x, z) || Math.abs(x) < 2.9 && z > -5.3 && z < 6.9) continue;
      const s = 0.20 + R() * 0.16; put(x, z, R() < 0.6 ? 4 : 5, s * 1.05, s, 0.96 + R() * 0.2);
    }
    // The planter's flowers
    for (let i = 0; i < (low ? 7 : 12); i++) { const a = i * 2.4, r = 0.17 * Math.sqrt(i / 12); put(spots.planter.x + Math.cos(a) * r, spots.planter.z + Math.sin(a) * r, i % 3 ? 4 : 3, 0.30, 0.26 + R() * 0.10, 1.05, -0.66); }
    // Shrubs along the outside of the rails, leaving the gate and valley open.
    for (const [x, z, s] of [[-4.35, -5.2, 1.15], [-4.6, -4.1, 0.95], [-4.5, -1.6, 1.0], [-4.7, 0.7, 1.2], [-4.4, 2.9, 0.9], [-2.6, -7.0, 0.95], [-3.5, -7.3, 1.25], [3.1, -7.1, 0.85], [4.5, -4.7, 1.05], [4.7, -0.9, 1.15], [4.5, 3.0, 1.0], [4.7, 4.4, 1.2], [-4.8, 5.4, 1.2], [-4.6, 8.0, 1.0], [4.6, 7.4, 1.1], [-2.4, 10.2, 1.0], [0.9, 10.4, 0.9], [3.2, 10.0, 1.1]])
      for (let i = 0; i < (low ? 2 : 4); i++) put(x + (R() - 0.5) * 0.5 * s, z + (R() - 0.5) * 0.5 * s, 6 + (i + (x > 0 ? 1 : 0)) % 2, s * (0.9 + R() * 0.3), s * (0.72 + R() * 0.24), 0.74 + R() * 0.3);

    const im = new THREE.InstancedMesh(geo, meadowMat, L.length), tile = new Float32Array(L.length);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    L.forEach((g, i) => {
      e.set((R() - 0.5) * 0.18, R() * 6.2832, (R() - 0.5) * 0.18); qt.setFromEuler(e);
      m.compose(p.set(g[0], g[1], g[2]), qt, s.set(g[4], g[5], g[4])); im.setMatrixAt(i, m);
      const w = R(); im.setColorAt(i, c.setRGB(g[6] * (0.98 + 0.10 * w), g[6], g[6] * (0.98 - 0.10 * w)));
      tile[i] = g[3];
    });
    geo.setAttribute("aTile", new THREE.InstancedBufferAttribute(tile, 1));
    quiet(im); im.receiveShadow = !low; im.frustumCulled = false;
    group.add(im);
  }

  // ---- pines ----
  const pineTex = baked("pines", bakePines);
  const pineMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(M.pine || 1), map: pineTex, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true });
  {
    const R = rng(41), tiers = low ? 10 : 17, seg = low ? 8 : 12, pos = [], nor = [], uv = [], colr = [], idx = [];
    // Unit tree, 1 m tall: a stack of drooping skirts with ragged hems.
    const trunk = 6; for (let i = 0; i <= trunk; i++) { const a = i / trunk * 6.2832; for (const [y, r] of [[-0.06, 0.020], [0.9, 0.003]]) { pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nor.push(Math.cos(a), 0, Math.sin(a)); uv.push(0.002 + 0.012 * (i / trunk), y + 0.06); colr.push(1, 1, 1); } }
    for (let i = 0; i < trunk; i++) { const p = i * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    for (let t = 0; t < tiers; t++) {
      const k = t / (tiers - 1), top = 1.0 - 0.86 * Math.pow(k, 0.92), r1 = 0.018 + 0.205 * Math.pow(k, 0.82), drop = (0.080 + 0.070 * k) * (low ? 1.6 : 1), st = pos.length / 3, tw = R() * 6.28;
      for (let i = 0; i <= seg; i++) {
        const a = tw + (i % seg) / seg * 6.2832, j = 0.78 + 0.44 * hash2(t * 31 + (i % seg), 5), dj = 0.8 + 0.45 * hash2(t * 17 + (i % seg), 9), cx = Math.cos(a), cz = Math.sin(a);
        pos.push(cx * r1 * 0.10, top, cz * r1 * 0.10, cx * r1 * j, top - drop * dj, cz * r1 * j);
        // Lit as one soft cone, dark at the heart: a hard facet per skirt reads as folded paper.
        for (const yy of [1.0, 0.8]) { const l = Math.hypot(1, yy); nor.push(cx / l, yy / l, cz / l); }
        colr.push(0.34, 0.36, 0.42, 1.0, 1.0, 1.0);
        // there and back round the trunk, two segments a pass
        const w = Math.abs(((i / 2) % 2) - 1), U = (0.085 + 0.90 * w) * 0.25; uv.push(U, 1.0 - 0.02, U, 0.02);
      }
      for (let i = 0; i < seg; i++) { const p = st + i * 2; idx.push(p, p + 2, p + 1, p + 2, p + 3, p + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(idx);
    // Grouped to frame the valley: a stand on the left, a thinner one on the
    // right, and forest at the player's back.
    const T = [[-7.6, -8.6, 7.4], [-9.4, -10.6, 9.6], [-6.6, -12.4, 8.4], [-11.6, -8.2, 10.4], [-9.0, -14.8, 9.2], [-12.6, -12.6, 11], [-7.4, -5.0, 6.2], [7.6, -7.6, 6.0], [9.6, -9.4, 8.6], [11.8, -7.0, 9.8], [10.4, -13.2, 7.6], [7.5, -3.2, 5.6]];
    const want = low ? 44 : high ? 104 : 76;
    for (let tries = 0; T.length < want && tries < 4000; tries++) {
      const a = R() * 360 - 180, r = 8.6 + R() * 18, x = Math.sin(rad(a)) * r, z = -Math.cos(rad(a)) * r;
      if (a > -34 && a < 38) continue;                                   // the valley stays open
      if (Math.abs(x) < 7.3 && z < 13.6 && z > -11) continue;            // clear of the camera
      if (T.some((o) => Math.hypot(o[0] - x, o[1] - z) < 1.5)) continue;
      T.push([x, z, 5.6 + R() * 5.2]);
    }
    pineMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL); };
    const near = new THREE.InstancedMesh(g, pineMat, T.length), m = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    T.forEach(([x, z, h], i) => {
      e.set((R() - 0.5) * 0.05, R() * 6.28, (R() - 0.5) * 0.05); qt.setFromEuler(e); const w = h * (0.84 + R() * 0.3);
      near.setMatrixAt(i, m.compose(p.set(x, FLOOR + terrain(x, z) - 0.1, z), qt, s.set(w, h, w)));
      const k = 0.92 + R() * 0.38; near.setColorAt(i, c.setRGB(k * (0.92 + R() * 0.12), k, k * 1.02));
    });
    near.frustumCulled = false; quiet(near); group.add(near);

    // Forest on the slopes: one quad a tree, turned to the yard.
    const card = new THREE.PlaneGeometry(0.62, 1); card.translate(0, 0.5, 0); { const n = card.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.72, 0.69); }
    const F = low ? 320 : 760, tile = new Float32Array(F), forest = new THREE.InstancedMesh(card, pineMat.clone(), F); forest.material.vertexColors = false;
    for (let i = 0; i < F; i++) {
      const front = i < F * 0.5, a = front ? -52 + R() * 108 : R() * 360, r = front ? 24 + Math.pow(R(), 0.7) * 27 : 21 + R() * 24;
      const x = Math.sin(rad(a)) * r, z = -Math.cos(rad(a)) * r, h = 3.4 + R() * 3.4;
      e.set(0, Math.atan2(-x, -z), 0); qt.setFromEuler(e);
      forest.setMatrixAt(i, m.compose(p.set(x, FLOOR + terrain(x, z) - 0.3, z), qt, s.set(h * (0.8 + R() * 0.35), h, 1)));
      const k = 0.85 + R() * 0.45; forest.setColorAt(i, c.setRGB(k, k, k)); tile[i] = 1 + Math.floor(R() * 3);
    }
    card.setAttribute("aTile", new THREE.InstancedBufferAttribute(tile, 1));
    forest.material.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aTile;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.93 + 0.035 + aTile) * 0.25, uv.y * 0.97);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL);
    };
    forest.frustumCulled = false; quiet(forest); group.add(forest);
  }

  // ---- valley mist ----
  {
    const g = new THREE.PlaneGeometry(1, 1), C = [[-20, -30, 36, 6.5], [6, -35, 44, 7.5], [26, -30, 32, 6.5], [-4, -46, 62, 11], [30, -43, 48, 10], [-34, -39, 44, 9], [2, -24, 30, 4.2]];
    const im = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      uniforms: { uCol: { value: col(M.mist).multiplyScalar(M.gain) }, uO: { value: M.mistO * 2 }, uTime, uDim, uNoise: { value: noise } },
      vertexShader: "varying vec2 vUv; varying float vSeed; void main() { vUv = uv; vSeed = fract(instanceMatrix[3].x * 0.137); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
      fragmentShader: MIST_FRAG,
    }), C.length), m = new THREE.Matrix4();
    C.forEach(([x, z, w, h], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(x, FLOOR + terrain(x, z) + h * 0.44, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(-x, -z), 0)), new THREE.Vector3(w, h, 1))));
    im.frustumCulled = false; quiet(im); im.renderOrder = 6; group.add(im);
  }

  // ---- pollen by day, fireflies after sunset ----
  const fly = M.motes === "fly" ? 1 : 0, nM = low ? 16 : fly ? 34 : 60;
  const moteU = { uTime, uCol: { value: col(M.moteC).multiplyScalar(fly ? 1.6 : 0.8) }, uSize: { value: fly ? 0.055 : 0.020 }, uFly: { value: fly }, uScale: { value: 700 } };
  {
    const R = rng(3), pos = new Float32Array(nM * 3), seed = new Float32Array(nM);
    for (let i = 0; i < nM; i++) {
      const a = R() * 6.2832, r = fly ? 2.6 + R() * 5.5 : 0.8 + R() * 5;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = fly ? -0.75 + R() * 1.0 : -0.8 + R() * 2.2; pos[i * 3 + 2] = -1.5 + Math.sin(a) * r; seed[i] = R();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: moteU, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pts.frustumCulled = false; pts.renderOrder = 7; pts.userData.ssaoSkip = true; pts.raycast = () => {}; group.add(pts);
  }

  // ---- image-based light from this very sky ----
  let envTex = null;
  if (!low && renderer) {
    try {
      const gen = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
      const sun = skyU.uSun.value, moon = skyU.uMoon.value;
      skyU.uSun.value = skyU.uMoon.value = 0;                           // the key light already is the disc
      const dome = new THREE.Mesh(sky.geometry, skyMat), disc = new THREE.Mesh(new THREE.CircleGeometry(18, 24), new THREE.MeshBasicMaterial({ color: col(M.hemiGnd).multiplyScalar(0.55 * M.gain) }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = -1.4; es.add(dome, disc);
      envTex = gen.fromScene(es, 0.03, 0.1, 100).texture;
      skyU.uSun.value = sun; skyU.uMoon.value = moon;
      disc.geometry.dispose(); disc.material.dispose(); gen.dispose();
      scene.environment = envTex;
    } catch (e) { console.warn("[yard] environment:", e); }
  }

  // ---- solids ----
  // The merged mesh is one thing to the renderer; these stand in for it where
  // the player, the dog and the loose props need something to bump into.
  const solidMat = new THREE.MeshBasicMaterial();
  const solid = (w, h, d, x, z, ry = 0, y = null) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), solidMat);
    m.position.set(x, y != null ? y : FLOOR + h / 2, z); m.rotation.y = ry; m.visible = false; m.userData.noPick = true;
    scene.add(m); return m;
  };
  solid(0.96, 0.058, 0.72, spots.bench.x, spots.bench.z, 0, -0.199);
  solid(0.90, 0.60, 0.62, spots.bench.x, spots.bench.z, 0, -0.70);
  solid(1.10, 0.95, 1.16, spots.house.x, spots.house.z, spots.house.ry);
  solid(0.50, 0.46, 0.50, stump.x, stump.z);
  solid(0.54, 0.40, 0.54, spots.planter.x, spots.planter.z);

  const base = { keyI: key.intensity, keyC: key.color.clone(), hemiI: hemi.intensity, lampI: lamp.intensity, fog: scene.fog.color.clone() };
  const _cool = new THREE.Color(0xa9c4ee), _dark = new THREE.Color(0x0a1220);
  const yard = {
    mood: M, group, key, hemi, lamp, stump,
    // Fear leaches the evening: less sun, colder air. 0 = as lit, 1 = deepest.
    setFear(f) {
      key.intensity = base.keyI * (1 - 0.14 * f);
      key.color.copy(base.keyC).lerp(_cool, 0.45 * f);
      hemi.intensity = base.hemiI * (1 - 0.10 * f);
      uDim.value = 1 - 0.16 * f;
      scene.fog.color.copy(base.fog).lerp(_dark, 0.18 * f);
      if (scene.background && scene.background.isColor) scene.background.copy(scene.fog.color);
    },
    update(t) {
      uTime.value = t;
      lamp.intensity = base.lampI * (1 + 0.05 * Math.sin(t * 9.1) + 0.04 * Math.sin(t * 15.3));
      if (renderer) moteU.uScale.value = renderer.domElement.height * 0.9;
    },
    dispose() {
      if (envTex) { if (scene.environment === envTex) scene.environment = null; envTex.dispose(); envTex = null; }
    },
  };
  return yard;
}

// Everything outside a directional shadow frustum renders lit, so the box
// holds the mown yard and nothing more: the map's texels go where the dog walks.
function fitShadow(key) {
  const sc = key.shadow.camera, v = new THREE.Vector3(), pad = 0.35;
  key.updateMatrixWorld(); key.target.updateMatrixWorld();
  sc.position.setFromMatrixPosition(key.matrixWorld);
  sc.lookAt(new THREE.Vector3().setFromMatrixPosition(key.target.matrixWorld));
  sc.updateMatrixWorld();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, n = Infinity, f = -Infinity;
  for (const x of [-FENCE.x - pad, FENCE.x + pad]) for (const y of [-1.05, 0.9]) for (const z of [FENCE.z0 - pad, MOWN_Z + 0.4]) {
    v.set(x, y, z).applyMatrix4(sc.matrixWorldInverse);
    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); n = Math.min(n, -v.z); f = Math.max(f, -v.z);
  }
  sc.left = x0; sc.right = x1; sc.bottom = y0; sc.top = y1; sc.near = Math.max(0.05, n - 2.5); sc.far = f + 0.5;
  sc.updateProjectionMatrix();
  key.userData.shadowFit = [x1 - x0, y1 - y0, sc.far - sc.near];   // for QA
}

export { buildYard, FENCE, GATE };
