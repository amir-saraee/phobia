// The back plot: where a dog is kept, at the edge of a village. Worn grass and
// trampled dirt, a weathered fence with wire stapled to it, a doghouse with a
// dark mouth, bare trees, fog. One place, five hours: an overcast morning on
// the first rung, one bad lamp at night on the last. Everything is procedural
// and merged hard: the whole world is about ten draw calls.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sceneQuality, texAniso, IS_LOW_POWER } from "./renderer.js";
import { rng } from "./textures.js";

const FLOOR = -1;
// Fence line, and the gate in its far side. The gate stands a little right of
// centre: third person puts the traveler left of centre, and the lantern on
// its bracket has to stay clear of them.
const FENCE = { x: 3.6, z0: -6.2, z1: 9.0 };
const MOWN_Z = 6.9;       // behind this the weeds are left to grow: the edge of the play space
const GATE = { x0: -0.80, x1: 1.20, armY: 1.60, hookX: 0.74, hookY: 1.44 };

const sat = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const k = sat((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;
const rad = (d) => d * Math.PI / 180;

// ---------- moods ----------
// az is measured from straight ahead (-z), positive to the right. `light` is
// where the key comes from; `disc` is where the sun is drawn. The last mood
// has no sky to speak of: its key IS the yard lamp (`lampKey`), so the light
// has an edge and the far end of the yard lies outside it.
const MOODS = [
  { // overcast, late morning
    key: 0xf4f1e8, keyI: 1.70, light: [-36, 50], hemiSky: 0xd3dade, hemiGnd: 0x5e5546, hemiI: 2.90,
    top: 0x9aa3aa, mid: 0xb3b9bc, hz: 0xc6c9c6, gain: 0.80, glow: 0xf2ead8, glowI: 0.10, disc: [-36, 42], sun: 0,
    cloud: 0xc9cdce, cloudShade: 0x878f96, cloudAmt: 0.92, cover: 0.62, fog: 0xb4bab9, fogD: 0.019,
    hill: 0x5c6459, wet: 0.10, lampOn: 0, lampI: 0, mistO: 0.10, motes: null, tree: 1.0, grass: 1.0, rim: 0xe8ecec, rimK: 0.4 },
  { // flat grey afternoon, wind getting up
    key: 0xdfe3e6, keyI: 1.00, light: [-40, 44], hemiSky: 0xb9c3cb, hemiGnd: 0x4c463b, hemiI: 3.70,
    top: 0x717b85, mid: 0x8b949b, hz: 0xa6abac, gain: 0.64, glow: 0xe6dcc8, glowI: 0.06, disc: [-40, 30], sun: 0,
    cloud: 0xa8aeb3, cloudShade: 0x5b646e, cloudAmt: 0.96, cover: 0.80, fog: 0x949c9f, fogD: 0.027,
    hill: 0x4a5250, wet: 0.28, lampOn: 0, lampI: 0, mistO: 0.18, motes: null, tree: 0.86, grass: 0.90, rim: 0xccd6de, rimK: 0.4 },
  { // the sun gets under the cloud for ten minutes: long shadows
    key: 0xffbd7c, keyI: 5.6, light: [-43, 13.5], hemiSky: 0x9aa6b8, hemiGnd: 0x54493b, hemiI: 6.2,
    top: 0x4b5766, mid: 0x78828d, hz: 0xd8b384, gain: 0.60, glow: 0xffa860, glowI: 0.85, disc: [-43, 6.0], sun: 1,
    cloud: 0xb59c86, cloudShade: 0x444c5a, cloudAmt: 0.80, cover: 0.86, fog: 0x9c8f82, fogD: 0.027,
    hill: 0x3f4242, wet: 0.22, lampOn: 0, lampI: 0, mistO: 0.24, motes: "dust", moteC: 0xffcf98, tree: 0.80, grass: 0.95, rim: 0xffc890, rimK: 1.0 },
  { // dusk after rain
    key: 0x9fb1c8, keyI: 3.20, light: [-30, 38], hemiSky: 0x7f93ad, hemiGnd: 0x25241f, hemiI: 5.20,
    top: 0x222b38, mid: 0x3c4857, hz: 0x8c8c92, gain: 0.84, glow: 0xb98f78, glowI: 0.22, disc: [-28, -3], sun: 0,
    cloud: 0x59636f, cloudShade: 0x1b222c, cloudAmt: 0.90, cover: 0.86, fog: 0x4c5865, fogD: 0.044,
    hill: 0x262d33, wet: 1.0, lampOn: 0.75, lampI: 14.0, mistO: 0.46, motes: null, tree: 0.60, grass: 0.74, rim: 0xb4c6dc, rimK: 0.9 },
  { // night: one bad lamp
    key: 0xe4f0de, keyI: 92, light: [0, 40], lampKey: true, hemiSky: 0x3a4a62, hemiGnd: 0x15161a, hemiI: 5.4,
    top: 0x070a11, mid: 0x131b28, hz: 0x3a495a, gain: 1.6, glow: 0x3a4658, glowI: 0.14, disc: [-24, 20], sun: 0,
    cloud: 0x1d2735, cloudShade: 0x05070b, cloudAmt: 0.80, cover: 0.85, fog: 0x0c1219, fogD: 0.050,
    hill: 0x0a0e13, wet: 0.72, lampOn: 1, lampI: 0, mistO: 0.34, motes: "moths", moteC: 0xe8f0e0, tree: 0.42, grass: 0.72, rim: 0x9fb6d4, rimK: 1.1 },
];

const dirOf = ([az, el]) => new THREE.Vector3(
  Math.sin(rad(az)) * Math.cos(rad(el)), Math.sin(rad(el)), -Math.cos(rad(az)) * Math.cos(rad(el)));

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

// The ground: dead flat inside the fence, an uneven field outside it that
// falls away a little past the gate.
function terrain(x, z) {
  const ox = Math.max(0, Math.abs(x) - FENCE.x - 0.5);
  const oz = Math.max(0, FENCE.z0 - 0.6 - z, z - FENCE.z1 - 0.5);
  const r = Math.hypot(ox, oz);
  if (r === 0) return 0;
  return smooth(0, 6, r) * (vnoise(x * 0.16 + 40, z * 0.16 + 40) - 0.45) * 0.9
    - 1.3 * smooth(4, 40, -z - 7) + 0.9 * smooth(4, 24, Math.abs(x) - 4) + 1.0 * smooth(6, 28, z - 7);
}
// The line people walk: from the near end to the gate, worn to earth.
const pathX = (z) => 0.20 + 0.50 * Math.sin((z - FENCE.z0) * 0.56);

// ---------- textures (baked once per tier, shared by every mount) ----------
const _baked = new Map();
function bakedSet(name, make) {
  const key = name + "|" + sceneQuality();
  let t = _baked.get(key);
  if (!t) { t = make(); _baked.set(key, t); }
  const out = {};
  for (const k in t) out[k] = t[k] ? t[k].clone() : null;
  return out;
}
const baked = (name, make) => bakedSet(name, () => ({ t: make() })).t;
// The big tier paints on the graphics card (a third of the time for the same
// strokes) and reads each sheet back once; a phone's readback costs more than
// it saves, so there the canvas stays in memory.
function canvas(w, h) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  return [c, c.getContext("2d", { willReadFrequently: sceneQuality() === "low" || w < 300 })];
}
function finish(t, wrap) {
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = texAniso(); t.needsUpdate = true;
  return t;
}
// A cut-out texture whose transparent texels carry a plant colour, so mips
// don't ring every blade and twig with black.
function cutout(c, g, rgb) {
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 0; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), c.width, c.height, THREE.RGBAFormat);
  t.flipY = true; t.colorSpace = THREE.SRGBColorSpace;
  return finish(t, false);
}

// Tiling cloud noise: R fine-grained, G broad. Sky, mist and ground share it.
function bakeNoise() {
  const S = 128, data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 0, b = 0, k = 0.5, f = 4;
    for (let o = 0; o < 5; o++) { a += k * vnoise(x / S * f, y / S * f, f); if (o < 3) b += k * vnoise(x / S * f + 0.5, y / S * f + 0.5, f); k *= 0.5; f *= 2; }
    const i = (y * S + x) * 4;
    data[i] = a * 255; data[i + 1] = b / 0.875 * 255; data[i + 2] = 0; data[i + 3] = 255;
  }
  return finish(new THREE.DataTexture(data, S, S, THREE.RGBAFormat), true);
}

// Grey tiling noise on a canvas, for washing stains over painted surfaces.
const _wash = new Map();
function washTile(f, oct, lo, hi) {
  const key = [f, oct, lo, hi].join();
  if (_wash.has(key)) return _wash.get(key);
  const S = 128, [c, g] = canvas(S, S), img = g.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 0, k = 0.5, q = f, sum = 0;
    for (let o = 0; o < oct; o++) { a += k * vnoise(x / S * q + o * 7, y / S * q + o * 3, q); sum += k; k *= 0.55; q *= 2; }
    const v = smooth(lo, hi, a / sum) * 255, i = (y * S + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  _wash.set(key, c);
  return c;
}
// Lay a noise tile over a rectangle: `mode` as in canvas compositing. The
// scales are whole divisions of the surface, so a tiling surface still tiles.
function wash(g, tile, x, y, w, h, px, mode, alpha, py = px) {
  g.save(); g.globalCompositeOperation = mode; g.globalAlpha = alpha;
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.imageSmoothingEnabled = true;
  for (let X = x; X < x + w; X += px) for (let Y = y; Y < y + h; Y += py) g.drawImage(tile, X, Y, px, py);
  g.restore();
}
// Colour poured through a noise tile: patches of algae, rust, old paint.
function stain(g, tile, x, y, w, h, px, rgb, alpha, py = px) {
  const [c, q] = canvas(tile.width, tile.height), a = tile.getContext("2d").getImageData(0, 0, tile.width, tile.height), d = a.data;
  for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; }
  q.putImageData(a, 0, 0);
  wash(g, c, x, y, w, h, px, "source-over", alpha, py);
}
// Height picture → packed slopes, written into two channels of `n`:
// (-dh/dx, -dh/dy) in 8 bits around 128, on a sheet that wraps. The sums can
// only be so many whole numbers, so what each packs to is looked up.
function slopes(n, off, img, S, k, up = 1) {
  const d = new Uint32Array(img.data.buffer), h = new Uint8Array(S * S), T = new Uint8Array(2041);
  for (let v = -1020; v <= 1020; v++) { const q = v / 1020 * k; T[v + 1020] = (q / Math.sqrt(1 + q * q) * 0.5 + 0.5) * 255 + 0.5; }
  for (let i = 0; i < h.length; i++) h[i] = d[i];                     // the low byte: red
  for (let y = 0; y < S; y++) {
    const yu = ((y + S - 1) % S) * S, yd = ((y + 1) % S) * S, y0 = y * S;
    // Walk the row carrying the three columns: nothing is read twice.
    let a0 = h[yu + S - 1], a1 = h[y0 + S - 1], a2 = h[yd + S - 1], b0 = h[yu], b1 = h[y0], b2 = h[yd];
    for (let x = 0; x < S; x++) {
      const r = x < S - 1 ? x + 1 : 0, c0 = h[yu + r], c1 = h[y0 + r], c2 = h[yd + r], i = (y0 + x) * 4 + off;
      n[i] = T[2 * (a1 - c1) + a0 - c0 + a2 - c2 + 1020];
      n[i + 1] = T[up * (2 * (b0 - b2) + a0 - a2 + c0 - c2) + 1020];
      a0 = b0; a1 = b1; a2 = b2; b0 = c0; b1 = c1; b2 = c2;
    }
  }
}

// One atlas for everything built: weathered timber on the left half (tiles
// along v), then render/stone, end grain, rusted sheet, bark and the sign.
// Real surface colours: vertex colours only shift them.
function bakeProps() {
  const low = sceneQuality() === "low", S = low ? 512 : 1024, H = S / 2, q = S / 4, px = S / 1024, R = rng(71);
  const [c, g] = canvas(S, S), [hc, hg] = canvas(S, S);
  hg.fillStyle = "#808080"; hg.fillRect(0, 0, S, S);
  const clip = (x, y, w, h, fn) => { for (const k of [g, hg]) { k.save(); k.beginPath(); k.rect(x, y, w, h); k.clip(); } fn(); g.restore(); hg.restore(); };
  const soft = washTile(4, 4, 0.28, 0.72), fine = washTile(16, 3, 0.2, 0.8), blot = washTile(3, 4, 0.50, 0.68), spot = washTile(8, 3, 0.58, 0.72);

  // ---- timber left out for twenty winters ----
  clip(0, 0, H, S, () => {
    g.fillStyle = "#857d72"; g.fillRect(0, 0, H, S);
    for (let i = 0; i < 26; i++) { const x = R() * H, w = (14 + R() * 60) * px; g.fillStyle = R() < 0.55 ? `rgba(52,45,38,${0.06 + R() * 0.12})` : `rgba(186,182,172,${0.05 + R() * 0.12})`; g.fillRect(x, 0, w, S); }
    for (let i = 0; i < 620; i++) {
      const x = R() * H, dark = R() < 0.58, w = (0.5 + R() * 1.7) * px, amp = (0.6 + R() * 3.4) * px, ph = R() * 6.28;
      g.strokeStyle = dark ? `rgba(44,38,32,${0.10 + R() * 0.30})` : `rgba(196,192,182,${0.08 + R() * 0.24})`;
      hg.strokeStyle = dark ? `rgba(20,20,20,${0.10 + R() * 0.25})` : `rgba(220,220,220,${0.06 + R() * 0.18})`;
      for (const k of [g, hg]) {
        k.lineWidth = w; k.beginPath();
        // Whole periods over the height, so the grain meets itself when it tiles.
        for (let j = 0; j <= 20; j++) { const y = j / 20 * S, X = x + Math.sin(j / 20 * 6.2832 + ph) * amp + Math.sin(j / 20 * 18.85 + ph * 2) * amp * 0.35; j ? k.lineTo(X, y) : k.moveTo(X, y); }
        k.stroke();
      }
    }
    for (let i = 0; i < 64; i++) {            // drying cracks
      const x = R() * H, y = R() * S * 0.85, L = (40 + R() * 240) * px, bend = (R() - 0.5) * 8 * px, w = (0.7 + R() * 2.0) * px;
      g.strokeStyle = `rgba(20,16,13,${0.45 + R() * 0.4})`; hg.strokeStyle = "rgba(0,0,0,.9)";
      for (const k of [g, hg]) { k.lineWidth = w; k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + bend, y + L / 2, x + bend * 0.4, y + L); k.stroke(); }
    }
    for (let i = 0; i < 7; i++) {             // knots, dark and a little sunk
      const x = (0.08 + R() * 0.84) * H, y = (0.05 + R() * 0.9) * S, r0 = (6 + R() * 8) * px;
      for (const [k, a] of [[g, "36,28,22"], [hg, "30,30,30"]]) {
        const gr = k.createRadialGradient(x, y, 0, x, y, r0 * 1.8); gr.addColorStop(0, `rgba(${a},.85)`); gr.addColorStop(0.45, `rgba(${a},.55)`); gr.addColorStop(1, `rgba(${a},0)`);
        k.save(); k.translate(x, y); k.scale(0.7, 1.5); k.translate(-x, -y); k.fillStyle = gr; k.beginPath(); k.arc(x, y, r0 * 1.8, 0, 6.2832); k.fill(); k.restore();
      }
    }
    for (let i = 0; i < 10; i++) {            // nail heads, weeping rust
      const x = R() * H, y = R() * S * 0.8, L = (40 + R() * 130) * px, gr = g.createLinearGradient(0, y, 0, y + L);
      gr.addColorStop(0, "rgba(74,42,24,.55)"); gr.addColorStop(1, "rgba(74,42,24,0)"); g.fillStyle = gr; g.fillRect(x - 3 * px, y, 6 * px, L);
      g.fillStyle = "rgba(30,20,15,.9)"; g.beginPath(); g.arc(x, y, 3.2 * px, 0, 6.2832); g.fill();
    }
    // Weather runs with the grain: every wash is drawn out along the plank.
    wash(g, soft, 0, 0, H, S, H / 2, "multiply", 0.24, S); wash(g, fine, 0, 0, H, S, H / 4, "overlay", 0.24, S / 2);
    stain(g, blot, 0, 0, H, S, H / 2, [84, 92, 62], 0.24, S); stain(g, spot, 0, 0, H, S, H / 2, [48, 43, 38], 0.22, S);
  });
  // ---- render, brick dust, stone ----
  clip(H, 0, H, H, () => {
    g.fillStyle = "#8f8b84"; g.fillRect(H, 0, H, H);
    for (let i = 0; i < 3200; i++) { const v = R() < 0.55; g.fillStyle = `rgba(${v ? "44,42,40" : "198,194,186"},${0.08 + R() * 0.24})`; const s = (0.8 + R() * 2.4) * px, x = H + R() * H, y = R() * H; g.fillRect(x, y, s, s); hg.fillStyle = v ? "rgba(40,40,40,.35)" : "rgba(210,210,210,.30)"; hg.fillRect(x, y, s, s); }
    wash(g, soft, H, 0, H, H, H, "multiply", 0.26); wash(g, fine, H, 0, H, H, H / 2, "overlay", 0.24); wash(hg, fine, H, 0, H, H, H / 2, "overlay", 0.5);
    stain(g, blot, H, 0, H, H, H, [80, 82, 66], 0.26); stain(g, spot, H, 0, H, H, H / 2, [150, 148, 130], 0.16);
    for (let i = 0; i < 9; i++) {
      let x = H + R() * H, y = R() * H; g.strokeStyle = `rgba(28,26,25,${0.3 + R() * 0.35})`; hg.strokeStyle = "rgba(0,0,0,.7)";
      for (const k of [g, hg]) { k.lineWidth = (0.7 + R()) * px; k.beginPath(); k.moveTo(x, y); }
      for (let k = 0; k < 7; k++) { x += (R() - 0.5) * 60 * px; y += (R() - 0.25) * 40 * px; g.lineTo(x, y); hg.lineTo(x, y); } g.stroke(); hg.stroke();
    }
  });
  // ---- end grain, grey and checked ----
  clip(H, H, q, q, () => {
    const rx = H + q / 2, ry = H + q / 2;
    g.fillStyle = "#7b7063"; g.fillRect(H, H, q, q);
    for (let r = 4 * px; r < q * 0.74; r += (2.6 + R() * 3.6) * px) {
      g.strokeStyle = `rgba(48,38,29,${0.14 + R() * 0.26})`; g.lineWidth = (0.7 + R() * 1.3) * px; g.beginPath();
      for (let a = 0; a <= 40; a++) { const t = a / 40 * 6.2832, k = r * (1 + 0.05 * Math.sin(t * 3 + 1) + 0.025 * Math.sin(t * 7)), X = rx + 9 * px + Math.cos(t) * k, Y = ry + Math.sin(t) * k; a ? g.lineTo(X, Y) : g.moveTo(X, Y); }
      g.stroke();
    }
    for (let i = 0; i < 13; i++) { const t = R() * 6.2832, r1 = q * (0.16 + R() * 0.34); for (const k of [g, hg]) { k.strokeStyle = "rgba(18,14,11,.75)"; k.lineWidth = (0.8 + R() * 2.2) * px; k.beginPath(); k.moveTo(rx, ry); k.lineTo(rx + Math.cos(t) * r1, ry + Math.sin(t) * r1); k.stroke(); } }
    wash(g, soft, H, H, q, q, q, "multiply", 0.24); wash(g, fine, H, H, q, q, q, "overlay", 0.24);
  });
  // ---- sheet iron: old grey paint, most of it rust ----
  clip(H + q, H, q, q, () => {
    const x0 = H + q, y0 = H;
    g.fillStyle = "#6d6d66"; g.fillRect(x0, y0, q, q);
    stain(g, washTile(4, 4, 0.36, 0.56), x0, y0, q, q, q, [104, 70, 48], 0.86); stain(g, blot, x0, y0, q, q, q, [72, 46, 32], 0.55); stain(g, spot, x0, y0, q, q, q / 2, [124, 84, 54], 0.40);
    for (let i = 0; i < 46; i++) { const x = x0 + R() * q, y = y0 + R() * q * 0.7, L = (20 + R() * 110) * px, gr = g.createLinearGradient(0, y, 0, y + L); gr.addColorStop(0, `rgba(48,27,17,${0.2 + R() * 0.35})`); gr.addColorStop(1, "rgba(48,27,17,0)"); g.fillStyle = gr; g.fillRect(x, y, (1 + R() * 5) * px, L); }
    wash(g, fine, x0, y0, q, q, q, "overlay", 0.32); wash(hg, fine, x0, y0, q, q, q, "overlay", 0.5);
  });
  // ---- bark ----
  clip(H, H + q, q, q, () => {
    g.fillStyle = "#544a41"; g.fillRect(H, H + q, q, q);
    for (let i = 0; i < 150; i++) {
      const x = H + R() * q, dk = R() < 0.6; g.strokeStyle = dk ? `rgba(22,17,14,${0.3 + R() * 0.45})` : `rgba(128,118,104,${0.14 + R() * 0.26})`; hg.strokeStyle = dk ? "rgba(0,0,0,.55)" : "rgba(230,230,230,.35)";
      const w = (1 + R() * 4) * px, off = []; for (let k = 0; k < 7; k++) off.push((R() - 0.5) * 10 * px);
      for (const k of [g, hg]) { k.lineWidth = w; k.beginPath(); k.moveTo(x, H + q); for (let j = 1; j <= 6; j++) k.lineTo(x + off[j], H + q + j / 6 * q); k.stroke(); }
    }
    stain(g, blot, H, H + q, q, q, q, [74, 80, 56], 0.35);
  });
  // ---- a board somebody painted: mind the dog ----
  clip(H + q, H + q, q, q, () => {
    const x0 = H + q, y0 = H + q, u = q / 100, P = (x, y) => [x0 + x * u, y0 + y * u];
    g.fillStyle = "#b5b0a2"; g.fillRect(x0, y0, q, q);
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${R() < 0.5 ? "120,112,98" : "206,202,190"},${0.12 + R() * 0.25})`; g.lineWidth = (1 + R() * 3) * px; const y = y0 + R() * q; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + q, y + (R() - 0.5) * 6 * px); g.stroke(); }
    g.strokeStyle = "rgba(120,30,22,.88)"; g.lineWidth = 5.5 * u; g.lineJoin = "round"; g.beginPath();
    [[8, 10], [91, 7], [93, 92], [9, 90]].forEach(([x, y], i) => { const p = P(x, y); i ? g.lineTo(...p) : g.moveTo(...p); }); g.closePath(); g.stroke();
    // A dog's head in profile, jaws open, done with a wide brush.
    g.fillStyle = "rgba(24,21,20,.93)"; g.beginPath();
    [[80, 80], [78, 52], [71, 34], [66, 17], [57, 30], [47, 33], [38, 41], [20, 45], [17, 51], [21, 55], [36, 56], [44, 58], [37, 62], [23, 66], [25, 71], [40, 72], [49, 71], [54, 81]].forEach(([x, y], i) => { const p = P(x, y); i ? g.lineTo(...p) : g.moveTo(...p); });
    g.closePath(); g.fill();
    g.fillStyle = "#b5b0a2"; g.beginPath(); g.arc(...P(50, 43), 2.1 * u, 0, 6.2832); g.fill();
    for (const [x, y] of [[23, 56], [28, 56.5], [27, 65], [32, 64]]) { g.beginPath(); g.moveTo(...P(x - 1.6, y)); g.lineTo(...P(x + 1.6, y)); g.lineTo(...P(x, y + (y < 60 ? 5 : -5))); g.fill(); }
    for (let i = 0; i < 12; i++) { const x = 15 + R() * 70, y = 60 + R() * 24, L = 6 + R() * 16; g.strokeStyle = i % 3 ? "rgba(26,22,20,.6)" : "rgba(118,30,22,.6)"; g.lineWidth = (0.5 + R() * 0.9) * u; g.beginPath(); g.moveTo(...P(x, y)); g.lineTo(...P(x + 0.4, Math.min(97, y + L))); g.stroke(); }
    wash(g, soft, x0, y0, q, q, q, "multiply", 0.55); stain(g, spot, x0, y0, q, q, q, [72, 58, 42], 0.55); stain(g, blot, x0, y0, q, q, q / 2, [96, 92, 80], 0.45);
  });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; finish(map, true); map.wrapS = THREE.ClampToEdgeWrapping;
  if (low) return { map, normal: null };
  const n = new Uint8Array(S * S * 4).fill(255);
  // (Rows top-down like the canvas; flipY below keeps it in step with the map.)
  slopes(n, 0, hg.getImageData(0, 0, S, S), S, 2.4, -1);
  const normal = new THREE.DataTexture(n, S, S, THREE.RGBAFormat); normal.flipY = true; finish(normal, true); normal.wrapS = THREE.ClampToEdgeWrapping;
  return { map, normal };
}

// The ground, two tiling skins: trampled earth and worn turf. Each carries its
// own height in alpha, so where they meet the grass stands in the hollows of
// the dirt instead of cross-fading; their slopes share one texture.
const EARTH_M = 1.7, TURF_M = 1.45;      // metres a tile covers
function bakeGround() {
  const q = sceneQuality(), S = q === "low" ? 512 : 1024, k = S / 1024, R = rng(97);
  // Draw something at every place it shows on a tile that wraps.
  const wrapDraw = (x, y, r, fn) => { for (const ox of [0, S, -S]) for (const oy of [0, S, -S]) if (x + ox > -r && x + ox < S + r && y + oy > -r && y + oy < S + r) fn(x + ox, y + oy); };
  const soft = washTile(4, 4, 0.25, 0.75), fine = washTile(16, 3, 0.2, 0.8), clod = washTile(8, 4, 0.30, 0.70);
  // ---- earth ----
  const [ec, eg] = canvas(S, S), [ehc, ehg] = canvas(S, S);
  eg.fillStyle = "#5c4e3e"; eg.fillRect(0, 0, S, S); ehg.fillStyle = "#6e6e6e"; ehg.fillRect(0, 0, S, S);
  // Trodden mud is nearly one colour; the clods belong in the height, where the
  // light finds them. Painted in as tone they read as a tray of gravel.
  wash(eg, soft, 0, 0, S, S, S, "multiply", 0.26); wash(eg, clod, 0, 0, S, S, S / 2, "multiply", 0.13); wash(eg, fine, 0, 0, S, S, S / 8, "overlay", 0.10);
  wash(ehg, soft, 0, 0, S, S, S, "overlay", 0.40); wash(ehg, clod, 0, 0, S, S, S / 2, "overlay", 0.55); wash(ehg, fine, 0, 0, S, S, S / 8, "overlay", 0.42);
  // Where it ran, over and over: a pad and four toes, pressed in and smeared.
  for (let i = 0; i < 15; i++) {
    const X = R() * S, Y = R() * S, a = R() * 6.28, s = (15 + R() * 5) * k, al = 0.35 + R() * 0.45;
    wrapDraw(X, Y, 60 * k, (x, y) => { for (const [cx, col] of [[ehg, `rgba(0,0,0,${al})`], [eg, `rgba(38,30,22,${al * 0.55})`]]) {
      cx.save(); cx.translate(x, y); cx.rotate(a); cx.fillStyle = col;
      for (const [u, v, rx, ry] of [[0, 0.62, 1.0, 0.78], [-1.02, -0.42, 0.42, 0.62], [-0.38, -1.02, 0.42, 0.66], [0.38, -1.02, 0.42, 0.66], [1.02, -0.42, 0.42, 0.62]]) { cx.beginPath(); cx.ellipse(u * s, v * s, rx * s, ry * s, 0, 0, 6.2832); cx.fill(); }
      cx.restore();
    } });
  }
  const stones = Math.round(420);
  for (let i = 0; i < stones; i++) {
    const X = R() * S, Y = R() * S, r = (i < 14 ? 7 + R() * 9 : 1.4 + R() * 3.8) * k, a = R() * 3.14, e = 0.6 + R() * 0.35, v = 74 + R() * 50;
    wrapDraw(X, Y, r * 2, (x, y) => {
      eg.fillStyle = `rgba(24,19,14,.38)`; eg.beginPath(); eg.ellipse(x + r * 0.16, y + r * 0.22, r * 1.16, r * e * 1.16, a, 0, 6.2832); eg.fill();
      eg.fillStyle = `rgb(${v | 0},${(v * 0.95) | 0},${(v * 0.86) | 0})`; eg.beginPath(); eg.ellipse(x, y, r, r * e, a, 0, 6.2832); eg.fill();
      const gr = ehg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(235,235,235,.95)"); gr.addColorStop(0.7, "rgba(200,200,200,.9)"); gr.addColorStop(1, "rgba(120,120,120,0)");
      ehg.fillStyle = gr; ehg.beginPath(); ehg.arc(x, y, r, 0, 6.2832); ehg.fill();
    });
  }
  for (let i = 0; i < 210; i++) {              // straw, twigs, bits of leaf
    const X = R() * S, Y = R() * S, L = (10 + R() * 42) * k, a = R() * 6.28, b = (R() - 0.5) * 10 * k, w = (1 + R() * 1.8) * k, col = R() < 0.6 ? `rgba(148,130,92,${0.35 + R() * 0.45})` : `rgba(46,34,24,${0.4 + R() * 0.4})`;
    wrapDraw(X, Y, L, (x, y) => { for (const cx of [eg, ehg]) { cx.strokeStyle = cx === eg ? col : "rgba(190,190,190,.55)"; cx.lineWidth = w; cx.beginPath(); cx.moveTo(x, y); cx.quadraticCurveTo(x + Math.cos(a) * L / 2 - Math.sin(a) * b, y + Math.sin(a) * L / 2 + Math.cos(a) * b, x + Math.cos(a) * L, y + Math.sin(a) * L); cx.stroke(); } });
  }
  // ---- turf: short, tired, more straw than green ----
  const [tc, tg] = canvas(S, S), [thc, thg] = canvas(S, S);
  tg.fillStyle = "#4a4431"; tg.fillRect(0, 0, S, S); thg.fillStyle = "#3c3c3c"; thg.fillRect(0, 0, S, S);
  wash(tg, clod, 0, 0, S, S, S / 2, "multiply", 0.55);
  const BL = ["#6f7048", "#5c623c", "#7d7a50", "#908661", "#4c5432", "#a0946c", "#665c40"], dir = (x, y) => vnoise(x / S * 5, y / S * 5, 5) * 9 + 1.2;
  const blades = q === "low" ? 2800 : 7600;
  for (let i = 0; i < blades; i++) {
    const X = R() * S, Y = R() * S, L = (13 + R() * 30) * k, a = dir(X, Y) + (R() - 0.5) * 2.2, b = (R() - 0.5) * 12 * k, w = (1.2 + R() * 2.0) * k, t = i / blades;
    tg.strokeStyle = BL[Math.floor(R() * BL.length)]; tg.globalAlpha = 0.34 + 0.5 * t; const hv = Math.round(70 + 165 * t); thg.strokeStyle = `rgba(${hv},${hv},${hv},.8)`;
    wrapDraw(X, Y, L, (x, y) => { for (const cx of [tg, thg]) { cx.lineWidth = w; cx.beginPath(); cx.moveTo(x, y); cx.quadraticCurveTo(x + Math.cos(a) * L / 2 - Math.sin(a) * b, y + Math.sin(a) * L / 2 + Math.cos(a) * b, x + Math.cos(a) * L, y + Math.sin(a) * L); cx.stroke(); } });
  }
  tg.globalAlpha = 1;
  wash(tg, soft, 0, 0, S, S, S, "multiply", 0.42); stain(tg, washTile(5, 3, 0.52, 0.74), 0, 0, S, S, S, [128, 112, 76], 0.30);
  const eh = ehg.getImageData(0, 0, S, S), th = thg.getImageData(0, 0, S, S);
  const join = (cg, hs) => {                   // colour + height in one texture
    const a = cg.getImageData(0, 0, S, S).data, c = new Uint32Array(a.buffer), h = new Uint32Array(hs.data.buffer);
    for (let i = 0; i < c.length; i++) c[i] = (c[i] & 0xffffff) | (h[i] << 24);
    const t = new THREE.DataTexture(new Uint8Array(a.buffer), S, S, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace;
    return finish(t, true);
  };
  const out = { earth: join(eg, eh), turf: join(tg, th), slope: null };
  if (q !== "low") {
    const n = new Uint8Array(S * S * 4); slopes(n, 0, eh, S, 3.0); slopes(n, 2, th, S, 1.9);
    out.slope = finish(new THREE.DataTexture(n, S, S, THREE.RGBAFormat), true);
  }
  return out;
}

// Weed atlas, 4 x 2 tiles: worn tuft, long dead grass, seeding stalks, dock /
// green weeds, bramble, bare shrub, ivy. The end of the year: straw and brown.
function bakeWeeds() {
  const T = IS_LOW_POWER ? 128 : 256, k = T / 256, R = rng(19);
  const [c, g] = canvas(T * 4, T * 2);
  const tile = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * T, Math.floor(i / 4) * T, T, T); g.clip(); g.translate((i % 4) * T, Math.floor(i / 4) * T); g.scale(k, k); fn(); g.restore(); };
  const any = (a) => a[Math.floor(R() * a.length)];
  const LO = ["#2c2a1a", "#34301e", "#26281a"], DRY = ["#8f8460", "#a3966f", "#766c4c", "#b0a37c", "#84754f"], DULL = ["#6a6d42", "#5a6038", "#7b7b4e", "#8a8558"];
  const blade = (x, top, lean, w, lo, hi) => {
    const gr = g.createLinearGradient(0, 256, 0, top); gr.addColorStop(0, lo); gr.addColorStop(0.45, hi); gr.addColorStop(1, hi);
    g.fillStyle = gr; g.beginPath(); g.moveTo(x - w / 2, 258);
    g.quadraticCurveTo(x - w * 0.4 + lean * 0.22, 256 - (256 - top) * 0.6, x + lean, top);
    g.quadraticCurveTo(x + w * 0.5 + lean * 0.22, 256 - (256 - top) * 0.55, x + w / 2, 258); g.fill();
  };
  // A long blade that has given up: it goes up and folds over.
  const bent = (x, h, lean, w, lo, hi) => {
    const tx = x + lean, ty = 256 - h; g.lineCap = "round";
    for (const [col, lw] of [[lo, w * 1.5], [hi, w]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x, 258); g.quadraticCurveTo(x + lean * 0.15, ty - 10, tx, ty + 10); g.quadraticCurveTo(tx + lean * 0.4, ty + 24, tx + lean * 0.7, ty + 40 + R() * 40); g.stroke(); }
  };
  tile(0, () => { for (let i = 0; i < 52; i++) blade(12 + R() * 232, 60 + R() * 150, (R() - 0.5) * 90, 4 + R() * 5, any(LO), any(R() < 0.55 ? DULL : DRY)); });
  tile(1, () => { for (let i = 0; i < 40; i++) blade(50 + R() * 156, 30 + R() * 150, (R() - 0.5) * 130, 3.4 + R() * 4, any(LO), any(R() < 0.25 ? DULL : DRY)); for (let i = 0; i < 17; i++) bent(70 + R() * 116, 90 + R() * 130, (R() - 0.5) * 120, 2.4 + R() * 1.4, any(LO), any(DRY)); });
  tile(2, () => {
    for (let i = 0; i < 24; i++) blade(66 + R() * 124, 90 + R() * 120, (R() - 0.5) * 110, 3 + R() * 4, any(LO), any(DRY));
    for (let i = 0; i < 11; i++) {
      const x = 80 + R() * 96, top = 10 + R() * 70, lean = (R() - 0.5) * 90;
      g.strokeStyle = any(["#7a6c49", "#8c7d57"]); g.lineWidth = 2.3; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + lean * 0.2, 150, x + lean, top); g.stroke();
      for (let j = 0; j < 12; j++) { g.fillStyle = any(["#9c8c63", "#85744f", "#ac9d76"]); g.beginPath(); g.ellipse(x + lean * (1 - j * 0.03) + (j % 2 ? 4 : -4) + (R() - 0.5) * 3, top + j * 4.4, 1.8, 4.6, (j % 2 ? 0.6 : -0.6), 0, 6.2832); g.fill(); }
    }
  });
  tile(3, () => {                              // dock: dead stalks, rust-brown seed heads
    for (let i = 0; i < 7; i++) {
      const x0 = 108 + R() * 40, x = 40 + R() * 176, top = 12 + R() * 70; g.strokeStyle = "#4b3524"; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x0, 256); g.quadraticCurveTo(x0 + (x - x0) * 0.2, 130, x, top); g.stroke();
      for (let j = 0; j < 78; j++) { const t = R(), y = top + t * 96, X = x + (x0 - x) * 0.14 * t + (R() - 0.5) * (6 + 15 * Math.sin(Math.PI * Math.min(1, t + 0.12))); g.fillStyle = any(["#4f3a29", "#5e4833", "#3d2c20", "#6d573f"]); g.beginPath(); g.arc(X, y, 1.6 + R() * 2, 0, 6.2832); g.fill(); }
    }
    for (let i = 0; i < 16; i++) blade(60 + R() * 136, 150 + R() * 70, (R() - 0.5) * 110, 6 + R() * 8, any(LO), any(["#6a5a3c", "#4f5232", "#7c6b47"]));
  });
  tile(4, () => {                              // nettles and whatever is still green
    for (let i = 0; i < 9; i++) {
      const x0 = 96 + R() * 64, x = 26 + R() * 204, top = 30 + R() * 100; g.strokeStyle = "#4a4a2c"; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x0, 256); g.quadraticCurveTo(x0 + (x - x0) * 0.3, 160, x, top); g.stroke();
      for (let t = 0; t < 1; t += 0.13) { const y = top + t * (250 - top), X = x + (x0 - x) * t * t; for (const s of [-1, 1]) { g.fillStyle = any(["#4d5a32", "#5d6639", "#3c4828", "#6f6c42"]); g.save(); g.translate(X, y); g.rotate(s * (0.5 + R() * 0.6)); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 10, -8 - 6 * t, s * (20 + 9 * t), 2); g.quadraticCurveTo(s * 9, 9, 0, 0); g.fill(); g.restore(); } }
    }
  });
  tile(5, () => {                              // bramble: arching canes, few leaves
    for (let i = 0; i < 20; i++) {
      const x0 = 30 + R() * 196, L = (R() - 0.5) * 260, h = 90 + R() * 150; g.strokeStyle = any(["#4a2f2a", "#5b4035", "#3a2a22", "#6b5444"]); g.lineWidth = 1.6 + R() * 2; g.beginPath(); g.moveTo(x0, 256); g.bezierCurveTo(x0 + L * 0.1, 256 - h * 1.2, x0 + L * 0.6, 256 - h * 1.25, x0 + L, 256 - h * 0.3); g.stroke();
      for (let j = 0; j < 7; j++) { const t = 0.25 + R() * 0.7, m = 1 - t, X = m * m * m * x0 + 3 * m * m * t * (x0 + L * 0.1) + 3 * m * t * t * (x0 + L * 0.6) + t * t * t * (x0 + L), Y = 256 - (3 * m * m * t * h * 1.2 + 3 * m * t * t * h * 1.25 + t * t * t * h * 0.3); g.fillStyle = any(["#4b4a2c", "#5c3a2a", "#3e4428", "#6a4a34"]); g.beginPath(); g.ellipse(X, Y, 6 + R() * 4, 3.4 + R() * 2, R() * 3, 0, 6.2832); g.fill(); }
    }
  });
  tile(6, () => {                              // a shrub with its leaves off
    for (let i = 0; i < 6; i++) branches(g, R, 104 + i * 9, 258, -1.57 + (i - 2.5) * 0.25, 170 + R() * 70, 5, 1, { minW: 1.7, depth: 4, step: 21, ang: 0.62, keep: 0.42, up: 0.10, lit: 52 });
  });
  tile(7, () => {                              // ivy: dark, dense, still in leaf
    for (let i = 0; i < 520; i++) {
      const a = R() * 6.2832, rr = Math.pow(R(), 0.55), X = 128 + Math.cos(a) * rr * 114, Y = 132 + Math.sin(a) * rr * 116, lit = sat(1.0 - Y / 256 - rr * 0.08 + (R() - 0.5) * 0.4);
      g.fillStyle = ["#59603a", "#464e2e", "#353c25", "#262c1c", "#1b2016"][Math.min(4, Math.floor((1 - lit) * 5))];
      g.save(); g.translate(X, Y); g.rotate(R() * 6.2832); g.beginPath(); g.ellipse(0, 0, 8 + R() * 5, 5 + R() * 3, 0, 0, 6.2832); g.fill(); g.restore();
    }
  });
  return cutout(c, g, [84, 76, 50]);
}

// Bare branches the way they grow: a leader that wanders, side shoots all along
// it that get shorter toward its tip, and the same again on each of them.
function branches(g, R, x, y, a, L, w, d, o) {
  const n = Math.max(d < 3 ? 6 : 4, Math.round(L / o.step)), s = L / n; let side = R() < 0.5 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const t = i / n; a += (R() - 0.5) * (d ? 0.42 : 0.24) + (-1.57 - a) * o.up;
    const X = x + Math.cos(a) * s, Y = y + Math.sin(a) * s, v = o.lit + d * 9 + R() * 16;
    g.strokeStyle = `rgb(${v | 0},${(v * 0.92) | 0},${(v * 0.84) | 0})`; g.lineWidth = Math.max(o.minW, w * (1 - 0.82 * t)); g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke();
    x = X; y = Y;
    if (d >= o.depth || t < (d ? 0.10 : o.from || 0.1) || R() < 0.13) continue;
    side = -side; const l = L * (d ? 0.52 : o.keep) * (1.06 - t) * (0.55 + R() * 0.7); if (l < 8) continue;
    branches(g, R, x, y, a + side * o.ang * (0.65 + R() * 0.7), l, Math.max(0.6, w * (1 - 0.8 * t) * 0.52), d + 1, o);
  }
}

// Tree atlas: three bare crowns of different habit, and a ragged spruce.
function bakeTrees() {
  const q = sceneQuality(), T = q === "high" ? 512 : 256, k = T / 512, R = rng(7);
  const [c, g] = canvas(T * 4, T);
  g.save(); g.scale(k, k); g.lineCap = "round";
  const minW = q === "high" ? 1.1 : 2.0;
  const H = [
    { L: 430, w: 17, ang: 0.86, keep: 0.50, up: 0.07, step: 26, from: 0.26 },
    { L: 470, w: 12, ang: 0.52, keep: 0.38, up: 0.13, step: 24, from: 0.20 },
    { L: 360, w: 20, ang: 1.02, keep: 0.64, up: 0.03, step: 27, from: 0.24 },
  ];
  H.forEach((o, i) => { g.save(); g.beginPath(); g.rect(i * 512 + 2, 0, 508, 512); g.clip(); branches(g, R, i * 512 + 250, 516, -1.57 + (R() - 0.5) * 0.12, o.L, o.w, 0, { ...o, minW, depth: 4, lit: 40 }); g.restore(); });
  // The spruce: uneven, half its boughs gone low down.
  g.save(); g.beginPath(); g.rect(1538, 0, 508, 512); g.clip();
  const cx = 1792; g.fillStyle = "#2a231d"; g.fillRect(cx - 5, 40, 10, 480);
  const COL = ["#141d17", "#1b271d", "#233126", "#2f3d2d"];
  for (let y = 16; y < 470; y += 7 + R() * 9) {
    const t = (y - 16) / 454;
    for (const s of [-1, 1]) {
      const w = (8 + 158 * Math.pow(t, 0.85)) * (0.35 + 0.65 * R()) * (t > 0.72 && R() < 0.4 ? 0.25 : 1), dy = w * (0.22 + 0.2 * R()), n = Math.ceil(w / 4);
      for (let i = 0; i <= n; i++) { const u = i / n, X = cx + s * w * u, Y = y + dy * u + Math.sin(u * 3) * 4, L = (15 + 14 * t) * (1 - u * 0.55) * (0.6 + R() * 0.7); g.strokeStyle = COL[Math.min(3, Math.floor(u * 3 + R() * 1.4))]; g.lineWidth = 2.4; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + s * L * 0.5, Y + L * 0.8); g.moveTo(X, Y); g.lineTo(X + s * L * 0.8, Y - L * 0.1); g.stroke(); }
    }
  }
  g.restore(); g.restore();
  return cutout(c, g, [44, 39, 34]);
}

// Stapled stock wire: a 5 cm grid, rust where the galvanising has gone. Drawn
// as it averages out, so far panels go to a faint haze instead of a flicker.
function bakeWire() {
  const S = 256, R = rng(23), [c, g] = canvas(S, S);
  for (let i = 0; i < 8; i++) for (const v of [0, 1]) {
    const p = (i + 0.5) * 32; for (let j = 0; j < 8; j++) { g.strokeStyle = R() < 0.42 ? "#5d4434" : "#8b8a84"; g.lineWidth = 3 + R() * 0.8; g.beginPath(); const a = j * 32, b = a + 33, w = (R() - 0.5) * 1.5; v ? (g.moveTo(p, a), g.lineTo(p + w, b)) : (g.moveTo(a, p), g.lineTo(b, p + w)); g.stroke(); }
  }
  const t = cutout(c, g, [108, 98, 88]); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// What the ground is where: R earth, G how low it lies (that is where water
// stands), B what shades it. One picture of the whole plot, so nothing about
// the wear repeats — and the weeds are planted from the same picture.
const MASK = { x0: -6.4, z0: -10.4, w: 12.8, h: 21.6 };
function paintMask(spots) {
  const W = 384, H = 648, P = W / MASK.w, [c, g] = canvas(W, H), R = rng(151);
  const X = (x) => (x - MASK.x0) * P, Z = (z) => (z - MASK.z0) * P, S = spots.side;
  const blob = (x, z, r, rgb, a, sx = 1, sz = 1, ry = 0) => {
    g.save(); g.translate(X(x), Z(z)); g.rotate(-ry); g.scale(sx, sz);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * P); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.5, `rgba(${rgb},${a * 0.72})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * P, 0, 6.2832); g.fill(); g.restore();
  };
  const trail = (pts, w, rgb, a) => { for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (w * 0.32))); for (let j = 0; j < n; j++) { const t = j / n; blob(mix(ax, bx, t) + (R() - 0.5) * w * 0.45, mix(az, bz, t) + (R() - 0.5) * w * 0.45, w * (0.55 + R() * 0.45), rgb, a * (0.5 + R() * 0.5)); } } };
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "lighter";
  // Inside the fence no part of the grass is whole.
  g.fillStyle = "rgb(56,0,0)"; g.fillRect(X(-FENCE.x), Z(FENCE.z0), 2 * FENCE.x * P, (MOWN_Z - FENCE.z0) * P);
  for (let i = 0; i < 64; i++) blob((R() * 2 - 1) * 3.4, mix(FENCE.z0, MOWN_Z, R()), 0.25 + R() * 0.7, "255,0,0", 0.10 + R() * 0.32);
  // The run: along the rails, round the corners, past the house, back.
  const f = FENCE.x - 0.62; trail([[-f, 5.2], [-f, 1], [-f, -3], [-f + 0.3, -5.3], [0, -5.55], [f - 0.3, -5.3], [f, -3], [f, 1], [f, 5.2]], 0.46, "255,0,0", 0.46);
  trail([[-f, 5.2], [-1.6, 5.9], [1.4, 5.7], [f, 5.2]], 0.5, "255,0,0", 0.26);
  // The footpath, and the lane outside it.
  const path = []; for (let z = 9.4; z > -10.8; z -= 0.6) path.push([pathX(Math.max(z, FENCE.z0)), z]);
  trail(path, 0.42, "255,0,0", 0.44);
  for (const o of [-0.62, 0.62]) trail([[0.2 + o * 0.7, FENCE.z0 - 0.4], [0.2 + o, -8.4], [0.2 + o, -10.5]], 0.34, "255,60,0", 0.7);
  blob(0.2, FENCE.z0 + 0.1, 1.0, "255,40,0", 0.8);
  // The length of its chain, worn bare round the stake.
  blob(spots.stake.x, spots.stake.z, 1.75, "255,0,0", 0.62); blob(spots.stake.x, spots.stake.z, 1.1, "255,34,0", 0.5);
  blob(spots.house.x, spots.house.z + 0.8, 0.9, "255,50,0", 0.8);
  for (const s of [spots.bench, spots.planter, spots.stump, spots.screen, spots.pole]) blob(s.x, s.z, 0.95, "255,0,0", 0.42);
  // Low places. Water finds them after rain.
  for (const [x, z, r, sx, sz, ry] of [[-0.95, 0.55, 0.62, 1.5, 0.62, 0.3], [1.25, -0.75, 0.5, 1.3, 0.7, -0.5], [0.42, 2.55, 0.40, 0.75, 1.5, 0.2], [-1.7, -2.9, 0.6, 1.2, 0.8, 0.8], [S * 0.9, -4.7, 0.62, 1.5, 0.7, 0.1], [f * S * -0.96, 2.9, 0.5, 0.65, 1.7, 0], [f * S, -0.7, 0.45, 0.6, 1.6, 0], [0.55, -7.6, 0.9, 0.5, 1.8, 0], [-0.35, -8.9, 0.9, 0.5, 1.7, 0]]) { blob(x, z, r * 1.25, "110,170,0", 0.80, sx, sz, ry); for (let i = 0; i < 5; i++) blob(x + (R() - 0.5) * r * 1.5 * sx, z + (R() - 0.5) * r * 1.5 * sz, r * (0.3 + R() * 0.4), "0,150,0", 0.5, sx, sz, ry); }
  // Holes it has dug, all of them under the fence.
  for (const h of spots.holes) { blob(h.x, h.z, 0.55, "255,0,0", 1); for (let i = 0; i < 7; i++) blob(h.x + (R() - 0.5) * 0.30, h.z + (R() - 0.5) * 0.26, 0.12 + R() * 0.14, "0,0,190", 0.75, 1.1, 0.9, R() * 3); }
  // Contact shade under everything that stands.
  for (const [s, r, a] of [[spots.house, 1.05, 0.8], [spots.bench, 0.8, 0.5], [spots.planter, 0.5, 0.7], [spots.stump, 0.55, 0.6], [spots.pole, 0.34, 0.6]]) blob(s.x, s.z, r, "0,0,255", a);
  blob(spots.screen.x, spots.screen.z, 1.0, "0,0,255", 0.7, 1.05, 0.42, spots.screen.ry);
  for (const x of [-FENCE.x, FENCE.x]) for (let z = FENCE.z0; z < FENCE.z1; z += 0.3) blob(x, z, 0.36, "0,0,255", 0.20 + R() * 0.12);
  for (let x = -FENCE.x; x < FENCE.x; x += 0.3) if (x < GATE.x0 || x > GATE.x1) blob(x, FENCE.z0, 0.36, "0,0,255", 0.22 + R() * 0.12);
  g.globalCompositeOperation = "source-over";
  const d = g.getImageData(0, 0, W, H).data;
  const tex = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), W, H, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { tex, at: (x, z, ch = 0) => { const u = Math.round(X(x)), v = Math.round(Z(z)); return u < 0 || v < 0 || u >= W || v >= H ? 0 : d[(v * W + u) * 4 + ch] / 255; } };
}

// ---------- geometry helpers ----------
const flip = (v) => { const k = ((v % 2) + 2) % 2; return k > 1 ? 2 - k : k; };       // there and back: a region that can't wrap
const REGION = {
  stone: (u, v) => [0.51 + flip(u) * 0.48, 0.51 + flip(v) * 0.48],
  rings: (u, v) => [0.505 + sat(u) * 0.24, 0.255 + sat(v) * 0.24],
  rust: (u, v) => [0.76 + flip(u) * 0.23, 0.26 + flip(v) * 0.23],
  bark: (u, v) => [0.51 + flip(u) * 0.23, 0.01 + flip(v) * 0.23],
  sign: (u, v) => [0.752 + sat(u) * 0.246, 0.002 + sat(v) * 0.246],
};
// Shifts on the atlas's own colours, not colours: silver, brown, wet, fresh.
const WOOD = 0xf2ece4, WOOD_DARK = 0xb3a797, WOOD_GREY = 0xfbf9f5, CUT = 0xf6dcb6, IRON = 0xb8b2ac;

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
// grain on the cut faces. `region` skins it in rust or bark instead of timber.
const _d = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(), _ref = new THREE.Vector3();
let _beamN = 0;
function beam(a, b, w, h, o = {}) {
  const seg = o.seg || 3, rough = o.rough != null ? o.rough : 0.010, R = rng(900 + (_beamN++) * 13), sag = o.sag || 0;
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _d.length(); _d.divideScalar(L);
  _ref.set(0, 1, 0); if (Math.abs(_d.y) > 0.9) _ref.set(0, 0, 1);
  _s.crossVectors(_ref, _d).normalize(); _u.crossVectors(_d, _s);
  const c = Math.min(w, h) * 0.20, W = w / 2, H = h / 2;
  const sec = [[W, -H + c], [W, H - c], [W - c, H], [-W + c, H], [-W, H - c], [-W, -H + c], [-W + c, -H], [W - c, -H]];
  const pos = [], nor = [], uv = [], idx = [], v0 = R() * 4, u0 = R() * 0.12, reg = o.region ? REGION[o.region] : null;
  const ring = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, pts = [], drop = sag * 4 * t * (1 - t);
    const bx = (R() - 0.5) * rough * 2, by = (R() - 0.5) * rough * 2 - drop, k = 1 + (R() - 0.5) * rough * 5;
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
      if (reg) uv.push(...reg(j / 8 + u0 * 3, v0 + L * t * 1.4)); else uv.push(0.02 + u0 + j / 8 * 0.33, v0 + L * t * 0.62);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < 8; j++) { const p = i * 9 + j, q = p + 9; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  for (const [pts, s] of [[ring[0], -1], [ring[seg], 1]]) {
    const st = pos.length / 3, m = [0, 0, 0]; pts.forEach((q) => { m[0] += q[0] / 8; m[1] += q[1] / 8; m[2] += q[2] / 8; });
    const cap = reg ? (x, y) => reg(0.3 + x, 0.3 + y) : (x, y) => [0.625 + x, 0.375 + y];
    pos.push(...m); nor.push(_d.x * s, _d.y * s, _d.z * s); uv.push(...cap(0, 0));
    pts.forEach((q, j) => { const t = j / 8 * 6.2832; pos.push(...q); nor.push(_d.x * s, _d.y * s, _d.z * s); uv.push(...cap(Math.cos(t) * 0.07, Math.sin(t) * 0.07)); });
    for (let j = 0; j < 8; j++) { const p = st + 1 + j, q = st + 1 + (j + 1) % 8; s > 0 ? idx.push(st, p, q) : idx.push(st, q, p); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return paint(g, o.tint || WOOD, 0.20, R() * 50, o.gain || 1);
}
const iron = (a, b, w, h, o = {}) => beam(a, b, w, h, { seg: 1, rough: 0.002, region: "rust", tint: IRON, ...o });
function place(g, x, y, z, rx = 0, ry = 0, rz = 0) {
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
}
function box(w, h, d, x, y, z, tint, rx = 0, ry = 0, rz = 0, gain = 1, region = null) {
  const g = new THREE.BoxGeometry(w, h, d), o = Math.random() * 0.12, v = Math.random() * 3;
  mapUV(g, region ? REGION[region] : (a, b) => [0.03 + o + a * 0.3, v + b * 0.5]);
  place(g, x, y, z, rx, ry, rz);
  return paint(g, tint, 0.14, v * 9, gain);
}
// Corrugated iron, both faces: the waves run up the sheet, one corner has
// been kicked, and it never hangs quite flat.
function sheet(w, h, o = {}) {
  const waves = o.waves || Math.max(3, Math.round(w / 0.076)), nx = waves * (IS_LOW_POWER ? 2 : 4), ny = 3, A = 0.009, seed = o.seed || 1;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = j / ny, x = (u - 0.5) * w;
    const dent = 0.030 * (vnoise(u * 2.2 + seed, v * 2.2 + seed * 3) - 0.5) + (o.kick || 0) * Math.pow(sat(u * 1.6 - 0.6), 2) * Math.pow(1 - v, 2);
    pos.push(x, (v - 0.5) * h + (j === 0 ? 0.012 * Math.sin(u * 21 + seed) : 0), Math.cos(u * waves * 6.2832) * A + dent); uv.push(...REGION.rust(u * w * 1.3 + seed, v * h * 1.1 + seed * 0.7));
  }
  const n1 = nx + 1, N = pos.length / 3;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * n1 + i; idx.push(p, p + 1, p + n1, p + 1, p + n1 + 1, p + n1); }
  const front = new THREE.BufferGeometry(); front.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); front.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); front.setIndex(idx); front.computeVertexNormals();
  const back = front.clone(), ni = []; for (let i = 0; i < idx.length; i += 3) ni.push(idx[i], idx[i + 2], idx[i + 1]); back.setIndex(ni);
  const q = back.attributes.position; for (let i = 0; i < N; i++) q.setZ(i, q.getZ(i) - 0.003); back.computeVertexNormals();
  const g = mergeGeometries([front, back], false); front.dispose(); back.dispose();
  return paint(g, o.tint || IRON, 0.25, seed * 5, o.gain || 1);
}
function boulder(x, z, s, seed) {
  const g = new THREE.SphereGeometry(1, 11, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), k = 1 + 0.5 * (vnoise(X * 1.4 + seed, Z * 1.4 + Y * 1.9 + seed) - 0.5);
    p.setXYZ(i, X * k * s * 1.15, Y * k * s * 0.62, Z * k * s);
  }
  mapUV(g, REGION.stone); g.computeVertexNormals();
  g.translate(x, FLOOR + terrain(x, z) + s * 0.12, z);
  return paint(g, 0xb5b0a6, 0.25, seed);
}
// A tapered, crooked limb from a to b (bark), for the old tree.
function limb(a, b, r0, r1, sides, seg, R, bend) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _d.length(); _d.divideScalar(L);
  _ref.set(0, 1, 0); if (Math.abs(_d.y) > 0.9) _ref.set(1, 0, 0);
  _s.crossVectors(_ref, _d).normalize(); _u.crossVectors(_d, _s);
  const pos = [], nor = [], uv = [], idx = [], bx = (R() - 0.5) * bend, by = (R() - 0.5) * bend, sp = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, r = mix(r0, r1, Math.pow(t, 0.8)), o = Math.sin(t * Math.PI), kx = bx * o * L + (i && i < seg ? (R() - 0.5) * r0 * 0.7 : 0), ky = by * o * L;
    const c = [a[0] + _d.x * L * t + _s.x * kx + _u.x * ky, a[1] + _d.y * L * t + _s.y * kx + _u.y * ky, a[2] + _d.z * L * t + _s.z * kx + _u.z * ky]; sp.push(c);
    for (let j = 0; j <= sides; j++) { const q = j / sides * 6.2832, C = Math.cos(q), Q = Math.sin(q), rr = r * (1 + 0.14 * Math.sin(q * 3 + i)); const nx = _s.x * C + _u.x * Q, ny = _s.y * C + _u.y * Q, nz = _s.z * C + _u.z * Q; pos.push(c[0] + nx * rr, c[1] + ny * rr, c[2] + nz * rr); nor.push(nx, ny, nz); uv.push(...REGION.bark(j / sides * 2, L * t * 0.7)); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) { const p = i * (sides + 1) + j, q = p + sides + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return { g: paint(g, 0xd8d0c4, 0.2, r0 * 90), sp };
}

// ---------- the built things ----------
// Posts that have moved in the frost, rails that sag between them, one gone,
// two patched with whatever was lying about; stock wire stapled to the inside.
function buildFence(parts, wire, spots) {
  const R = rng(5), tone = () => [WOOD, WOOD_GREY, WOOD_DARK, 0xd8d2c8][Math.floor(R() * 4)];
  const post = (x, z, top) => {
    const y = FLOOR + terrain(x, z), lx = (R() - 0.5) * 0.13, lz = (R() - 0.5) * 0.13;
    parts.push(beam([x, y - 0.15, z], [x + lx, y + top, z + lz], 0.105 + R() * 0.025, 0.105 + R() * 0.02, { seg: 3, rough: 0.013, tint: tone() }));
  };
  let bay = 0;
  const run = (x0, z0, x1, z1, skipFirst, skipLast) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.0)), nx = (z1 - z0) / L, nz = -(x1 - x0) / L;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = mix(x0, x1, t), z = mix(z0, z1, t);
      if (!(i === 0 && skipFirst) && !(i === n && skipLast)) post(x, z, 1.06 + R() * 0.16);
      if (i === n) break;
      const X = mix(x0, x1, (i + 1) / n), Z = mix(z0, z1, (i + 1) / n); bay++;
      const inX = -Math.sign(x + X) * Math.abs(nx) , inZ = -Math.sign(z + Z - 2.8) * Math.abs(nz);
      [0.30, 0.61, 0.94].forEach((h, r) => {
        const j = () => (R() - 0.5) * 0.09, broken = bay % 7 === 3 && r === 1;
        if (broken) {                        // snapped, one end on the ground
          parts.push(beam([x, FLOOR + h, z], [mix(x, X, 0.72), FLOOR + 0.05, mix(z, Z, 0.72) ], 0.042, 0.09, { seg: 2, rough: 0.012, tint: WOOD_DARK })); return;
        }
        parts.push(beam([x, FLOOR + h + j(), z], [X, FLOOR + h + j(), Z], 0.036 + R() * 0.01, 0.080 + R() * 0.024, { seg: 4, rough: 0.012, sag: R() * 0.045, tint: tone() }));
      });
      // Wire on the inside of the rails, bellied where something leaned on it.
      const nu = 6, nv = 3, wx = X - x, wz = Z - z, wl = Math.hypot(wx, wz), base = wire.pos.length / 3, belly = R() * 0.10;
      for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
        const u = a / nu, v = b / nv, out = 0.045 + belly * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) + 0.012 * Math.sin(u * 9 + bay);
        wire.pos.push(x + wx * u + inX * out, FLOOR + 0.02 + v * (0.93 - 0.05 * Math.sin(u * Math.PI) * R()), z + wz * u + inZ * out); wire.uv.push((bay * wl + u * wl) / 0.4, v * 0.93 / 0.4); wire.nor.push(inX, 0.4, inZ);
      }
      for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const p = base + b * (nu + 1) + a; wire.idx.push(p, p + 1, p + nu + 1, p + 1, p + nu + 2, p + nu + 1); }
    }
  };
  const { x, z0, z1 } = FENCE;
  run(-x, z0, GATE.x0, z0, false, true);
  run(GATE.x1, z0, x, z0, true, false);
  run(x, z0, x, z1, true, false);
  run(x, z1, -x, z1, true, false);
  run(-x, z1, -x, z0, true, true);
  // Sheets wired over the worst of it.
  const patch = (px, pz, ry, w, h, y, seed, kick, rz) => parts.push(place(sheet(w, h, { seed, kick }), px, FLOOR + y, pz, 0, ry, rz));
  const S = spots.side;
  patch(S * (x - 0.10), -0.35, -S * Math.PI / 2, 1.50, 0.86, 0.45, 3, 0.10, 0.05);
  patch(-S * (x - 0.10), -4.1, S * Math.PI / 2, 1.10, 0.92, 0.47, 8, 0.14, -0.07);
  patch(-S * (x - 0.09), 3.6, S * Math.PI / 2, 1.7, 0.74, 0.40, 13, 0.0, 0.02);
  // The board somebody painted, wired to the rails beside the gate.
  const sg = new THREE.PlaneGeometry(0.50, 0.46), sb = new THREE.BoxGeometry(0.51, 0.47, 0.016); mapUV(sg, REGION.sign); mapUV(sb, (u, v) => [0.05 + u * 0.3, v * 0.3]);
  parts.push(paint(place(sb, -1.62, FLOOR + 0.80, z0 + 0.078, -0.05, 0, 0.07), WOOD, 0.1, 3), paint(place(sg, -1.62, FLOOR + 0.80, z0 + 0.088, -0.05, 0, 0.07), 0xffffff, 0.08, 2));
}

function buildGate(parts, wire) {
  const { x0, x1, armY, hookX } = GATE, z = FENCE.z0;
  // Two posts that were never a pair. The right one carries the lantern on an
  // iron bracket.
  parts.push(beam([x0, -1.2, z], [x0 - 0.07, 0.34, z + 0.03], 0.19, 0.18, { seg: 5, rough: 0.020, tint: WOOD_DARK }));
  parts.push(beam([x1, -1.2, z], [x1 + 0.05, armY + 0.22, z - 0.03], 0.17, 0.19, { seg: 7, rough: 0.020, tint: WOOD }));
  parts.push(iron([x1 + 0.10, armY, z], [hookX - 0.10, armY + 0.01, z], 0.022, 0.030));
  parts.push(iron([x1 + 0.03, armY - 0.36, z], [hookX + 0.10, armY - 0.01, z], 0.018, 0.022));
  parts.push(iron([hookX, armY, z], [hookX, armY - 0.15, z], 0.012, 0.012));
  parts.push(box(0.21, 0.035, 0.22, x1 + 0.02, armY - 0.36, z, IRON, 0, 0, 0, 1, "rust"), box(0.21, 0.035, 0.22, x1 + 0.03, armY, z, IRON, 0, 0, 0, 1, "rust"));
  // Two leaves of angle iron and stock wire, hung badly, sheet on the bottom of
  // one; a chain round the middle.
  const leaf = (a, b, drop, clad) => {
    const lo = -0.90, hi = 0.10, zz = z + 0.02, w = b - a, y = (x) => drop * (x - a) / w;
    for (const X of [a, b]) parts.push(iron([X, lo + y(X), zz], [X, hi + y(X), zz], 0.036, 0.036));
    for (const Y of [lo, hi]) parts.push(iron([a, Y + y(a), zz], [b, Y + y(b), zz], 0.036, 0.036));
    parts.push(iron([a, lo + y(a), zz + 0.01], [b, hi + y(b), zz + 0.01], 0.020, 0.026));
    const s = wire.pos.length / 3; [[a, lo], [b, lo], [a, hi], [b, hi]].forEach(([X, Y]) => { wire.pos.push(X, Y + y(X), zz + 0.028); wire.uv.push(X / 0.4, Y / 0.4); wire.nor.push(0, 0.4, 1); }); wire.idx.push(s, s + 1, s + 2, s + 1, s + 3, s + 2);
    if (clad) parts.push(place(sheet(w - 0.03, 0.52, { seed: 21, kick: 0.05 }), (a + b) / 2, lo + 0.27 + drop * 0.5, zz + 0.045, 0, 0, Math.atan2(drop, w)));
  };
  const m = (x0 + x1) / 2;
  leaf(x0 + 0.13, m - 0.03, -0.035, true); leaf(m + 0.04, x1 - 0.12, 0.03, false);
  parts.push(box(0.07, 0.085, 0.032, m + 0.005, -0.36, z + 0.075, 0x9a948c, 0.1, 0, 0.12, 1, "rust"));
}

// Boards, a sheet-iron roof held down with stones, and an opening you can't
// see into. The boards round it are scored where it has gone in and out.
function buildDoghouse(out, x, z, ry) {
  const parts = [], W = 1.14, D = 1.22, R = rng(33);
  const row = 0.150, base = 0.07, rows = 5, wallTop = base + rows * row, rise = 0.30;
  const tone = () => [WOOD, WOOD_GREY, WOOD_DARK, 0xcfc6ba][Math.floor(R() * 4)];
  for (const sx of [-0.40, 0.40]) parts.push(beam([sx, 0.035, -D / 2 - 0.05], [sx, 0.035, D / 2 + 0.08], 0.10, 0.08, { seg: 2, tint: WOOD_DARK }));
  // The way in: a hole sawn by eye and chewed since.
  const dw = 0.27, spring = base + 0.40, off = 0.05;
  const gap = (y) => y < spring ? dw : y < spring + dw * 0.75 ? Math.sqrt(1 - Math.pow((y - spring) / (dw * 0.75), 2)) * dw : 0;
  const plank = (x0, x1, y, zz, o = {}) => { if (x1 - x0 > 0.03) parts.push(beam([x0, y + (R() - 0.5) * 0.012, zz], [x1, y + (R() - 0.5) * 0.012, zz], 0.026, row * (0.90 + R() * 0.07), { seg: 3, rough: 0.006, tint: tone(), ...o })); };
  for (let i = 0; i < rows; i++) {
    const y = base + (i + 0.5) * row, g = gap(y - row * 0.12), e = () => (R() - 0.5) * 0.03;
    if (g) { plank(-W / 2, off - g + e(), y, D / 2); plank(off + g + e(), W / 2, y, D / 2); } else plank(-W / 2, W / 2, y, D / 2);
    plank(-W / 2, W / 2, y, -D / 2);
    for (const s of [-1, 1]) parts.push(beam([s * W / 2, y, -D / 2], [s * W / 2, y + (R() - 0.5) * 0.015, D / 2], 0.026, row * (0.90 + R() * 0.07), { seg: 2, rough: 0.006, tint: tone() }));
  }
  for (let i = 0; i < 2; i++) {
    const y = wallTop + (i + 0.5) * row, hw = (W / 2) * (1 - (y + row * 0.2 - wallTop) / rise);
    for (const s of [-1, 1]) plank(-hw, hw, y, s * D / 2);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(beam([sx * W / 2, 0.02, sz * D / 2], [sx * W / 2, wallTop + 0.03, sz * D / 2], 0.075, 0.075, { seg: 2, rough: 0.008, tint: WOOD_DARK }));
  // Inside: nothing comes back out of it.
  parts.push(box(W - 0.05, wallTop - base + 0.02, D - 0.10, 0, (wallTop + base) / 2, -0.03, 0x000000, 0, 0, 0, 0));
  // Scored wood: raked in fours beside and below the opening, down to the pale.
  for (const [cx, cy, a, L] of [[-0.33, 0.30, 0.30, 0.20], [-0.36, 0.44, 0.12, 0.15], [0.40, 0.26, -0.26, 0.22], [0.42, 0.42, -0.38, 0.13], [-0.30, 0.17, 0.5, 0.14], [0.37, 0.56, -0.1, 0.12]])
    for (let k = 0; k < 4; k++) { const l = L * (0.6 + R() * 0.5), X = cx + k * 0.019 + (R() - 0.5) * 0.006, Y = cy + (R() - 0.5) * 0.03; parts.push(box(0.0055, l, 0.003, X, Y, D / 2 + 0.0155, k % 2 ? CUT : 0xd9b98e, 0, 0, a + (R() - 0.5) * 0.1, 1.5)); }
  // Roof
  const slope = Math.atan2(rise, W / 2), LEN = (W / 2 + 0.16) / Math.cos(slope), ridgeY = wallTop + rise + 0.035;
  for (const s of [-1, 1]) {
    const g = sheet(D + 0.30, LEN, { seed: 30 + s, kick: s > 0 ? 0.05 : 0 });      // the waves run from ridge to eave
    const cs = Math.cos(slope), sn = Math.sin(slope);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -s), new THREE.Vector3(-s * cs, sn, 0), new THREE.Vector3(s * sn, cs, 0)));
    g.translate(s * Math.cos(slope) * LEN / 2, ridgeY - Math.sin(slope) * LEN / 2, 0); parts.push(g);
  }
  for (const [sx, sz, s] of [[0.20, 0.30, 0.085], [-0.24, -0.26, 0.095], [0.10, -0.42, 0.07]]) { const g = new THREE.SphereGeometry(s, 8, 6); g.scale(1.3, 0.6, 1); mapUV(g, REGION.stone); g.rotateY(sx * 20); g.translate(sx, ridgeY - Math.abs(sx) * Math.tan(slope) + s * 0.52, sz); parts.push(paint(g, 0xa8a49a, 0.25, sx * 30)); }
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, FLOOR, z);
  for (const g of parts) { g.applyMatrix4(m); out.push(g); }
}

function buildStump(parts, x, z) {
  const N = 18, rows = 5, H = 0.46, g = new THREE.CylinderGeometry(1, 1, 1, N, rows, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), t = p.getY(i) + 0.5;
    const root = Math.pow(1 - t, 2.4) * (0.10 + 0.16 * Math.pow(Math.max(0, Math.sin(a * 2.5 + 0.7) * Math.sin(a * 1.5)), 0.7));
    const r = 0.27 + root + 0.022 * Math.sin(a * 5 + 2) + 0.012 * Math.sin(a * 11);
    p.setXYZ(i, Math.cos(a) * r, t * (H + 0.03) - 0.03, Math.sin(a) * r);
  }
  g.computeVertexNormals(); mapUV(g, (u, v) => REGION.bark(u * 4, v)); paint(g, 0xe0d8cc, 0.25, 4); g.translate(x, FLOOR, z); parts.push(g);
  const top = new THREE.CircleGeometry(0.285, N); top.rotateX(-Math.PI / 2); mapUV(top, REGION.rings);
  const q = top.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, 0.014 * Math.sin(q.getX(i) * 14));
  top.translate(x, FLOOR + H, z); parts.push(paint(top, 0xe6ded2, 0.14, 8));
}

// The work bench: slatted top, shelf, four legs. Same height and footprint as
// the table the treat tin and the loose props sit on.
function buildBench(parts, x, z) {
  for (let i = 0; i < 5; i++) parts.push(beam([x - 0.47 - (i % 2) * 0.02, -0.198, z - 0.29 + i * 0.145], [x + 0.47 + (i % 3) * 0.015, -0.198, z - 0.29 + i * 0.145], 0.135, 0.052, { seg: 3, rough: 0.003, tint: [WOOD, WOOD_GREY, 0xcfc6ba][i % 3] }));
  for (const sx of [-0.38, 0.38]) {
    for (const sz of [-0.28, 0.28]) parts.push(beam([x + sx, -1.02, z + sz], [x + sx, -0.22, z + sz], 0.065, 0.065, { seg: 2, rough: 0.008, tint: WOOD_DARK }));
    parts.push(beam([x + sx, -0.262, z - 0.33], [x + sx, -0.262, z + 0.33], 0.045, 0.07, { seg: 1, tint: WOOD_DARK }));
  }
  for (let i = 0; i < 3; i++) parts.push(beam([x - 0.42, -0.74, z - 0.19 + i * 0.19], [x + 0.42, -0.74, z - 0.19 + i * 0.19], 0.16, 0.03, { seg: 2, rough: 0.004, tint: WOOD_DARK }));
  // Paint tins and a bucket nobody has moved in years
  for (const [ox, oz, r, h] of [[-0.22, 0.02, 0.085, 0.17], [0.04, -0.07, 0.070, 0.12], [0.25, 0.04, 0.095, 0.10]]) {
    const g = new THREE.CylinderGeometry(r, r * 0.96, h, 12); mapUV(g, REGION.rust); g.translate(x + ox, -0.725 + h / 2, z + oz); parts.push(paint(g, IRON, 0.2, ox * 9));
  }
}

// An oil drum on end, rain in it.
function buildDrum(parts, x, z) {
  const prof = [[0.285, 0], [0.292, 0.02], [0.286, 0.05], [0.286, 0.27], [0.298, 0.29], [0.286, 0.31], [0.284, 0.56], [0.297, 0.58], [0.285, 0.60], [0.286, 0.83], [0.295, 0.855], [0.280, 0.86], [0.272, 0.80], [0.270, 0.74]];
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 20), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 - 0.10 * Math.exp(-Math.pow((a - 1.1) / 0.5, 2) - Math.pow((y - 0.45) / 0.2, 2)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals(); mapUV(g, (u, v) => REGION.rust(u * 3, v * 1.6)); g.rotateY(x * 3); g.translate(x, FLOOR, z); parts.push(paint(g, IRON, 0.2, 7));
  const w = new THREE.CircleGeometry(0.272, 16); w.rotateX(-Math.PI / 2); mapUV(w, REGION.stone); w.translate(x, FLOOR + 0.75, z); parts.push(paint(w, 0x15130f, 0.1));
}

// Two pallets stood on edge with a sheet over half of them: a windbreak for
// the house. From the path you see what is behind it only through the gaps.
function buildScreen(out, sc) {
  const parts = [], R = rng(61);
  const pallet = (cx, cz, w, h, ry, lean) => {
    const pp = [], n = Math.round(h / 0.165);
    for (const sx of [-w / 2 + 0.045, 0, w / 2 - 0.045]) pp.push(beam([sx, 0, 0], [sx, h, 0], 0.075, 0.085, { seg: 2, rough: 0.005, tint: WOOD_DARK }));
    for (let i = 0; i < n; i++) {
      const y = 0.055 + i * (h - 0.10) / (n - 1);
      if (!(i === 3 && cx > 0)) pp.push(beam([-w / 2, y + (R() - 0.5) * 0.02, 0.054], [w / 2, y + (R() - 0.5) * 0.02, 0.054], 0.020, 0.088 + R() * 0.012, { seg: 2, rough: 0.005, tint: [WOOD, WOOD_GREY, 0xcfc6ba][i % 3] }));
      if (i % 3 === 0) pp.push(beam([-w / 2, y, -0.054], [w / 2, y, -0.054], 0.020, 0.092, { seg: 1, rough: 0.005, tint: WOOD_DARK }));
    }
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, ry, 0, "YXZ")).setPosition(cx, 0, cz);
    for (const g of pp) { g.applyMatrix4(m); parts.push(g); }
  };
  pallet(-0.40, 0, 0.80, 1.20, 0.05, -0.10); pallet(0.42, 0.03, 0.80, 1.14, -0.07, -0.13);
  parts.push(place(sheet(0.72, 1.02, { seed: 44, kick: 0.08 }), 0.50, 0.56, 0.02, -0.13, -0.07, 0.04));
  parts.push(beam([-0.86, -0.1, -0.10], [-0.84, 1.32, -0.16], 0.09, 0.09, { seg: 3, tint: WOOD }));
  // a tyre, half full of leaves
  const t = new THREE.TorusGeometry(0.235, 0.085, 9, 20); mapUV(t, (u, v) => REGION.stone(u * 3, v)); t.rotateX(-Math.PI / 2 + 0.30); t.scale(1, 0.9, 1); t.translate(-0.62, 0.10, 0.42); parts.push(paint(t, 0x26241f, 0.2));
  const m = new THREE.Matrix4().makeRotationY(sc.ry).setPosition(sc.x, FLOOR, sc.z);
  for (const g of parts) { g.applyMatrix4(m); out.push(g); }
}

// What was a blanket: trodden flat, muddy, one corner chewed away.
function buildBlanket(parts, x, z, ry) {
  const nx = 16, nz = 12, g = new THREE.PlaneGeometry(1.06, 0.80, nx, nz); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), A = new THREE.Color(0x6a5f52), B = new THREE.Color(0x3a3027), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Z = p.getZ(i), ex = Math.abs(X) / 0.53, ez = Math.abs(Z) / 0.40, edge = Math.max(ex, ez);
    const fold = 0.040 * Math.pow(vnoise(X * 5 + 3, Z * 5 + 9), 2) + 0.022 * Math.abs(Math.sin(X * 9 + Z * 7));
    p.setY(i, 0.006 + (1 - smooth(0.80, 1, edge)) * (0.012 + fold));
    const bite = X > 0.2 && Z > 0.1 ? 0.22 * smooth(0.5, 1, edge) * vnoise(X * 16, Z * 16) : 0;
    p.setX(i, X * (1 + 0.07 * Math.sin(Z * 13 + 1) - bite)); p.setZ(i, Z * (1 + 0.08 * Math.sin(X * 10) - bite));
    c.copy(A).lerp(B, smooth(0.3, 0.75, vnoise(X * 4 + 20, Z * 4))); const k = 0.7 + 0.5 * vnoise(X * 26, Z * 26); col.set([c.r * k * 1.9, c.g * k * 1.9, c.b * k * 1.9], i * 3);
  }
  g.computeVertexNormals(); mapUV(g, REGION.stone); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.rotateY(ry); g.translate(x, FLOOR, z); parts.push(g);
}

// What it has been at, lying where it left them.
function buildLitter(parts, spots) {
  const S = spots.side, R = rng(12);
  const bone = (x, z, ry, s) => {
    const L = [], a = new THREE.CapsuleGeometry(0.014 * s, 0.13 * s, 2, 7); a.rotateZ(Math.PI / 2); L.push(a);
    for (const e of [-1, 1]) for (const o of [-1, 1]) { const k = new THREE.SphereGeometry(0.021 * s, 7, 5); k.translate(e * 0.078 * s, 0.002, o * 0.014 * s); L.push(k); }
    for (const g of L) { mapUV(g, REGION.stone); parts.push(paint(place(g, x, FLOOR + 0.016 * s, z, 0, ry, 0.03), 0xf2e6cc, 0.2, x * 5, 1.35)); }
  };
  bone(S * 1.30, -2.05, 0.6, 1.25); bone(S * -0.9, -3.35, 2.1, 0.9); bone(S * 1.78, 1.2, 1.2, 1.0);
  // A stick with its middle stripped to the white
  parts.push(limb([S * 0.72 - 0.3, FLOOR + 0.02, 0.35], [S * 0.72 + 0.32, FLOOR + 0.024, 0.62], 0.017, 0.012, 6, 5, R, 0.12).g);
  parts.push(beam([S * 0.72 - 0.06, FLOOR + 0.022, 0.455], [S * 0.72 + 0.10, FLOOR + 0.024, 0.525], 0.030, 0.026, { seg: 2, rough: 0.004, tint: CUT, gain: 1.4 }));
  // A rubber ring with a piece out of it
  const r = new THREE.TorusGeometry(0.072, 0.021, 7, 14, 5.2); r.rotateX(-Math.PI / 2); mapUV(r, REGION.stone); r.translate(S * -0.55, FLOOR + 0.021, 1.55); parts.push(paint(r, 0x33201c, 0.2));
  // Bricks, a plank with nails in it, a bucket on its side
  for (const [x, z, ry, rz] of [[S * -3.05, -3.55, 0.4, 0], [S * -3.12, -3.30, 1.3, 0.1], [S * -2.98, -3.44, 0.9, -0.05], [S * 3.05, 2.5, 0.2, 0]]) parts.push(box(0.21, 0.065, 0.10, x, FLOOR + 0.033 + Math.abs(rz) * 0.4, z, 0xa8715a, 0, ry, rz, 1, "stone"));
  parts.push(beam([S * 3.15, FLOOR + 0.03, 3.1], [S * 2.72, FLOOR + 0.022, 4.55], 0.13, 0.028, { seg: 3, tint: WOOD_DARK }));
  const b = new THREE.CylinderGeometry(0.135, 0.10, 0.24, 14, 1, true); mapUV(b, (u, v) => REGION.rust(u * 2, v)); const b2 = b.clone(); { const ix = b2.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } b2.scale(0.97, 1, 0.97); b2.computeVertexNormals(); }
  for (const g of [b, b2]) parts.push(paint(place(g, S * -2.55, FLOOR + 0.125, 2.35, 1.48, 0.7, 0, 0), IRON, 0.2, 3));
  // Earth thrown out behind each hole
  for (const h of spots.holes) { const m = new THREE.SphereGeometry(0.30, 12, 5, 0, 6.2832, 0, 1.57), p = m.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.7 + 0.6 * vnoise(p.getX(i) * 9 + h.z, p.getZ(i) * 9); p.setXYZ(i, p.getX(i) * k * 0.9, p.getY(i) * k * 0.30, p.getZ(i) * k * 1.3); } m.computeVertexNormals(); mapUV(m, (u, v) => REGION.stone(u * 2, v)); m.translate(h.x - Math.sign(h.x) * 0.42, FLOOR - 0.012, h.z + 0.1); parts.push(paint(m, 0x7a6249, 0.35, h.z)); }
}

// The yard lamp: a pole that has started to go over, an enamel shade, cable
// looped along the fence to it.
function buildLampPole(parts, pole) {
  const { x, z, lean } = pole, top = 2.28, a = [x + lean, top, z];
  parts.push(beam([x, -1.2, z], a, 0.13, 0.13, { seg: 6, rough: 0.016, tint: WOOD_DARK }));
  parts.push(iron([a[0], top - 0.12, z], [pole.lx, pole.ly + 0.16, pole.lz], 0.026, 0.026, { seg: 2 }));
  parts.push(iron([a[0] - lean * 0.2, top - 0.55, z], [mix(a[0], pole.lx, 0.6), pole.ly + 0.12, mix(z, pole.lz, 0.6)], 0.014, 0.014));
  const sh = new THREE.LatheGeometry([[0.030, 0.15], [0.045, 0.10], [0.16, 0.035], [0.215, 0], [0.205, -0.004], [0.15, 0.026], [0.03, 0.06]].map(([r, y]) => new THREE.Vector2(r, y)), 18); mapUV(sh, (u, v) => REGION.rust(u * 2, v)); sh.translate(pole.lx, pole.ly, pole.lz); parts.push(paint(sh, IRON, 0.2, 2, 1.1));
  const pts = [[a[0], top - 0.1, z], [x * 1.02, 1.1, z + 1.7], [x * 1.01, 0.12, z + 3.4]]; for (let i = 0; i < 2; i++) parts.push(iron(pts[i], pts[i + 1], 0.012, 0.012, { seg: 5, sag: 0.35, tint: 0x3a3835 }));
}

// The old apple tree outside the rails. Bare, low, and between you and the
// light: its shadow falls into the yard.
function buildTree(parts, x, z, seed, tips) {
  const R = rng(seed), y = FLOOR + terrain(x, z), low = sceneQuality() === "low";
  const trunk = limb([x, y - 0.2, z], [x + 0.35, y + 1.55, z + 0.18], 0.24, 0.17, 9, 5, R, 0.16); parts.push(trunk.g);
  const go = (p, a, el, L, r, d) => {
    const q = [p[0] + Math.cos(a) * Math.cos(el) * L, p[1] + Math.sin(el) * L, p[2] + Math.sin(a) * Math.cos(el) * L], s = d === 0 ? 7 : d === 1 ? 5 : 3, k = limb(p, q, r, r * 0.5, s, d === 0 ? 4 : d === 1 ? 3 : 2, R, 0.34); parts.push(k.g);
    if (d >= (low ? 1 : 2)) { tips.push([...q, L]); return; }
    const n = d === 0 ? 4 : 3; for (let i = 0; i < n; i++) { const b = k.sp[Math.min(k.sp.length - 1, 1 + Math.floor((i + 1) / n * (k.sp.length - 1)))]; go(b, a + (i % 2 ? 1 : -1) * (0.5 + R() * 0.8), el * 0.5 + (R() - 0.25) * 0.8, L * (0.52 + R() * 0.2), r * 0.5, d + 1); }
  };
  const t = trunk.sp[trunk.sp.length - 1]; for (let i = 0; i < 5; i++) go(t, i * 1.31 + R() * 0.5, 0.35 + R() * 0.6, 1.35 + R() * 0.7, 0.10 + R() * 0.03, 0);
}

// Past the gate: a neighbour's gable, a sheet-iron lean-to, a barn, and the
// line of poles that goes with the lane. Mostly fog by the time you see them.
function buildVillage(parts) {
  const gable = (x, z, w, d, h, rise, ry, tint, roof) => {
    const L = [], y0 = -0.4;
    for (const s of [-1, 1]) { L.push(box(0.2, h, d, s * w / 2, y0 + h / 2, 0, tint, 0, 0, 0, 1, "stone")); L.push(box(w, h, 0.2, 0, y0 + h / 2, s * d / 2, tint, 0, 0, 0, 1, "stone"));
      const t = new THREE.BufferGeometry(); const Z = s * (d / 2 + 0.1), v = [[-w / 2 - 0.1, h, Z], [w / 2 + 0.1, h, Z], [0, h + rise, Z]]; if (s < 0) v.reverse(); t.setAttribute("position", new THREE.Float32BufferAttribute(v.flat(), 3)); t.setAttribute("uv", new THREE.Float32BufferAttribute([...REGION.stone(0, 0), ...REGION.stone(1, 0), ...REGION.stone(0.5, 0.6)], 2)); t.setIndex([0, 1, 2]); t.computeVertexNormals(); t.translate(0, y0, 0); L.push(paint(t, tint, 0.1));
      const sl = Math.atan2(rise, w / 2), len = Math.hypot(w / 2, rise) + 0.35; L.push(box(len, 0.09, d + 0.6, s * (Math.cos(sl) * len / 2 - 0.02), y0 + h + rise - Math.sin(sl) * len / 2 + 0.06, 0, roof, 0, 0, -s * sl, 1, "rust")); }
    L.push(box(0.5, 1.0, 0.5, w * 0.16, y0 + h + rise + 0.1, -d * 0.2, 0x8d8378, 0, 0, 0, 1, "stone"));
    for (const X of [-w * 0.24, w * 0.24]) L.push(box(0.62, 0.8, 0.05, X, y0 + h * 0.52, d / 2 + 0.10, 0x14161a, 0, 0, 0, 1, "stone"));
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, FLOOR + terrain(x, z), z); for (const g of L) { g.applyMatrix4(m); parts.push(g); }
  };
  gable(-10.5, -17.5, 7.2, 8.5, 3.0, 2.3, 0.42, 0xb8b2a6, 0x6e625a);
  gable(14.5, -27, 8, 12, 3.6, 2.8, -0.5, 0x9a948c, 0x5c524c);
  for (const [x, z, h] of [[2.9, -10.6, 5.6], [3.5, -20, 5.8], [4.3, -31, 5.6]]) { const y = FLOOR + terrain(x, z); parts.push(beam([x, y - 0.2, z], [x + 0.12, y + h, z], 0.17, 0.17, { seg: 4, rough: 0.012, tint: WOOD_DARK })); parts.push(beam([x - 0.6, y + h - 0.35, z], [x + 0.75, y + h - 0.32, z], 0.07, 0.08, { seg: 1, tint: WOOD_DARK })); }
  for (const o of [-0.5, 0.65]) { const P = [[2.9 + 0.1 + o, 4.2, -10.6], [3.6 + o, 4.25, -20], [4.4 + o, 3.75, -31]]; const Q = [P[0][0] - 1.4, 5.0, 6]; parts.push(iron(Q, P[0], 0.018, 0.018, { seg: 6, sag: 0.5, tint: 0x2a2927 })); for (let i = 0; i < 2; i++) parts.push(iron(P[i], P[i + 1], 0.024, 0.024, { seg: 5, sag: 0.35, tint: 0x2a2927 })); }
}

// The chain, slack, from the stake to where its clip lies open on the ground.
// There is nothing on the end of it.
function buildChain(spots, mat) {
  const S = spots.side, low = IS_LOW_POWER, st = spots.stake;
  const curve = new THREE.CatmullRomCurve3([[0, 0.10, 0], [-0.10 * S, 0.012, 0.10], [-0.55 * S, 0.010, 0.46], [-1.05 * S, 0.010, 0.28], [-1.28 * S, 0.010, 0.86], [-0.80 * S, 0.010, 1.36], [-1.12 * S, 0.010, 1.90], [-1.75 * S, 0.012, 1.86]].map(([x, y, z]) => new THREE.Vector3(st.x + x, FLOOR + y, st.z + z)));
  const link = new THREE.TorusGeometry(0.0165, 0.0046, low ? 4 : 5, low ? 6 : 9); link.scale(1.45, 0.95, 1); mapUV(link, REGION.rust); paint(link, 0xd8d2ca, 0.1);
  const n = Math.floor(curve.getLength() / 0.040), im = new THREE.InstancedMesh(link, mat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), T = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; curve.getTangentAt(t, T); q.setFromUnitVectors(X, T); r.setFromAxisAngle(X, (i % 2) * 1.3 + 0.75 + 0.3 * Math.sin(i * 2.4)); im.setMatrixAt(i, m.compose(curve.getPointAt(t), q.multiply(r), one)); }
  im.castShadow = false; im.receiveShadow = !low; im.frustumCulled = false; im.userData.ssaoSkip = true;
  return im;
}

// ---------- shaders ----------
const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 uTop, uMid, uHz, uGlow, uDisc, uCloud, uCloudShade;
uniform float uGain, uGlowI, uSun, uCloudAmt, uCover, uTime, uDim;
uniform sampler2D uNoise;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 d = normalize(vDir); float y = d.y;
  vec3 c = mix(uHz, uMid, smoothstep(-0.02, 0.26, y));
  c = mix(c, uTop, smoothstep(0.16, 0.72, y)) * uGain;
  float s = max(dot(d, uDisc), 0.0);
  c += uGlow * uGlowI * (0.20 * pow(s, 4.0) + 0.34 * pow(s, 22.0));
  float ang = acos(min(s, 1.0));
  c += uGlow * uSun * (1.5 * smoothstep(0.040, 0.024, ang) + 0.6 * exp(-ang * 14.0));
  // Cloud: a sheet seen from below. Two layers sliding over each other, long
  // across the wind, their undersides darker where they are thick.
  if (y > 0.01) {
    vec2 p = d.xz / (y + 0.13);
    float n = texture2D(uNoise, p * vec2(0.040, 0.075) + vec2(uTime * 0.0009, 0.0)).g * 0.52
      + texture2D(uNoise, p * vec2(0.085, 0.140) - vec2(uTime * 0.0014, 0.3)).r * 0.32
      + texture2D(uNoise, p * vec2(0.26, 0.40) + vec2(uTime * 0.0016, 0.6)).r * 0.16;
    float k = smoothstep(1.0 - uCloudAmt, 1.0 - uCloudAmt + 0.26, n) * smoothstep(0.01, 0.13, y);
    float lit = clamp(0.30 + 0.60 * pow(s, 3.0) + (0.56 - n) * 2.3, 0.0, 1.0);
    c = mix(c, mix(uCloudShade, uCloud, lit) * uGain * (1.0 + 0.7 * uSun * pow(s, 8.0)), k * uCover);
  }
  c *= uDim;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h21(gl_FragCoord.xy * 0.013) - 0.5) / 160.0;
}`;

// Low hills, only ever a shape in the haze.
const RANGE_FRAG = `
varying vec3 vN; varying vec3 vW;
uniform vec3 uLight, uKey, uAmb, uHill, uHaze, uGlow, uDisc;
uniform float uDim, uGlowI;
uniform sampler2D uNoise;
void main() {
  vec3 n = normalize(vN);
  float grain = texture2D(uNoise, vW.xz * 0.045).r - 0.5, woods = smoothstep(0.42, 0.56, texture2D(uNoise, vW.xz * 0.012 + 0.4).r);
  vec3 c = uHill * mix(1.15, 0.55, woods) * (uAmb * (0.62 + 0.38 * n.y) + uKey * max(dot(n, uLight), 0.0)) * (1.0 + grain * 0.4);
  vec3 dir = normalize(vW - cameraPosition);
  vec3 haze = uHaze + uGlow * uGlowI * 0.20 * pow(max(dot(dir, uDisc), 0.0), 4.0);
  float k = mix(0.72, 0.95, smoothstep(46.0, 100.0, length(vW.xz)));
  k = max(k, 1.0 - smoothstep(-3.0, 5.0, vW.y + grain * 3.0) * 0.4);
  gl_FragColor = vec4(mix(c, haze, k) * uDim, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const MIST_FRAG = `
varying vec2 vUv; varying float vSeed;
uniform vec3 uCol; uniform float uO, uTime, uDim; uniform sampler2D uNoise;
void main() {
  float n = texture2D(uNoise, vec2(vUv.x * 0.55 + vSeed + uTime * 0.0030, vUv.y * 0.22 + vSeed * 3.0)).r;
  float a = smoothstep(0.0, 0.30, vUv.x) * smoothstep(1.0, 0.70, vUv.x) * smoothstep(0.0, 0.30, vUv.y) * smoothstep(1.0, 0.34, vUv.y);
  gl_FragColor = vec4(uCol * uDim, a * uO * smoothstep(0.26, 0.66, n));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const MOTE_VERT = `
attribute float aSeed; varying float vA; uniform float uTime, uSize, uMoth, uScale;
void main() {
  vec3 p = position; float s = aSeed * 6.2832, t = uTime * mix(0.16, 1.9 + aSeed, uMoth);
  p += vec3(sin(t + s * 3.0) * 0.55 + sin(t * 2.3 + s) * 0.16, sin(t * 1.4 + s * 5.0) * 0.22, cos(t * 0.8 + s * 2.0) * 0.55) * mix(1.0, 0.42, uMoth);
  vA = mix(0.35 + 0.35 * sin(uTime * 0.7 + s), 0.75, uMoth);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uSize * uScale / max(0.3, -mv.z), 1.0, 14.0);
}`;
const MOTE_FRAG = `
varying float vA; uniform vec3 uCol;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0, a = exp(-r * r * 4.5) * smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(uCol, a * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const GROUND_HEAD = `#include <common>
varying vec3 vGW; varying vec3 vGN;
uniform sampler2D uEarth, uTurf, uSlope, uMask, uNoise; uniform vec4 uMR; uniform vec3 uTop, uMid, uHz, uTint;
uniform float uWet, uDim, uGain, uTime;
float gPud = 0.0, gWet = 0.0; vec2 gSl = vec2(0.0);`;
const GROUND_MAP = `
{
  vec2 w = vGW.xz;
  vec4 mk = texture2D(uMask, (w - uMR.xy) / uMR.zw);
  vec4 nz = texture2D(uNoise, w * 0.11); float n2 = texture2D(uNoise, w * 0.53 + 0.37).r;
  vec2 ue = w / ${EARTH_M.toFixed(2)}, ut = w / ${TURF_M.toFixed(2)};
  vec4 E = texture2D(uEarth, ue), T = texture2D(uTurf, ut);
#ifdef GROUND_FINE
  // A second look at each skin, turned and at another size, by patches: the
  // eye never gets two tiles in a row.
  float br = smoothstep(0.40, 0.60, nz.g); mat2 ro = mat2(0.79, -0.61, 0.61, 0.79);
  E = mix(E, texture2D(uEarth, ro * ue * 0.71 + 0.31), br); T = mix(T, texture2D(uTurf, ro * ut * 0.77 + 0.17), 1.0 - br);
#endif
  float k = clamp(mk.r + (n2 - 0.5) * 0.46 + (nz.r - 0.5) * 0.30, 0.0, 1.0);
  float f = smoothstep(-0.13, 0.13, k - 0.46 + (E.a - T.a) * 0.34);
  vec3 turf = T.rgb * uTint * mix(vec3(0.86, 0.84, 0.72), vec3(1.08, 1.10, 0.96), nz.g);
  vec3 c = mix(turf, E.rgb * (0.86 + 0.28 * nz.r), f) * (0.95 + 0.42 * nz.g);
  float low = mk.g + (n2 - 0.5) * 0.44 - E.a * 0.16 + (nz.r - 0.5) * 0.34;
  gWet = uWet * (0.35 + 0.65 * smoothstep(0.02, 0.42, low + 0.22 * f));
  gPud = smoothstep(0.42, 0.50, low) * smoothstep(0.45, 0.85, uWet);
  c *= 1.0 - 0.38 * gWet;
  c = mix(c, c * 0.42 + vec3(0.020, 0.016, 0.011), gPud);
  diffuseColor.rgb = c * (1.0 - 0.82 * mk.b);
#ifdef GROUND_FINE
  vec4 sE = texture2D(uSlope, ue) * 2.0 - 1.0, sT = texture2D(uSlope, ut) * 2.0 - 1.0;
  gSl = mix(sT.zw, sE.xy, f) * (1.0 - smoothstep(0.0, 0.3, gPud)) * mix(1.0, 0.55, br);
#endif
}`;
const GROUND_ROUGH = "float roughnessFactor = mix(mix(0.97, 0.58, gWet), 0.06, gPud * gPud * gPud);";
const GROUND_NORMAL = `
#ifdef GROUND_FINE
normal = normalize((viewMatrix * vec4(normalize(normalize(vGN) + vec3(gSl.x, 0.0, gSl.y)), 0.0)).xyz);
#endif`;
// Standing water shows the sky — or the black of the trees, low down.
const GROUND_WATER = `#include <emissivemap_fragment>
if (gPud > 0.01) {
  vec3 V = normalize(vGW - cameraPosition);
  vec2 rp = (texture2D(uNoise, vGW.xz * 0.9 + uTime * 0.012).rg - 0.5) * 0.05;
  vec3 Rf = normalize(vec3(V.x + rp.x, -V.y, V.z + rp.y)); float F = 0.02 + 0.98 * pow(1.0 - clamp(-V.y, 0.0, 1.0), 5.0);
  vec3 sk = mix(uHz, uMid, smoothstep(-0.02, 0.26, Rf.y)); sk = mix(sk, uTop, smoothstep(0.16, 0.72, Rf.y)) * uGain;
  float edge = 0.17 + 0.16 * (texture2D(uNoise, vec2(atan(Rf.x, -Rf.z) * 0.9, 0.3)).r - 0.5);
  totalEmissiveRadiance += sk * mix(0.12, 0.72, smoothstep(edge - 0.05, edge + 0.07, Rf.y)) * F * gPud * uDim;
}`;

// Foliage cards are lit by their own normals, whichever face you see.
const FRONT_NORMAL = THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", "");
// Thin blades and twigs average away in the small mips; give the alpha back
// by how small the mip is, so far plants thin out instead of vanishing.
const KEEP_ALPHA = (res) => `{ vec2 q = vMapUv * vec2(${res[0]}.0, ${res[1]}.0); vec2 qx = dFdx(q), qy = dFdy(q);
  diffuseColor.a *= 1.0 + 0.30 * max(0.0, 0.5 * log2(max(dot(qx, qx), dot(qy, qy)))); }
#include <alphatest_fragment>`;

// ---------- the yard ----------
// `spots`: { side, bench, planter, blanket, screen, stake, house: {x, z, ry} }
// — where this visit's movable things stand (the realm's mechanics own those
// positions).
function buildYard(scene, { rung = 0, spots, renderer = null, tint = 0, calm = false }) {
  const M = MOODS[Math.max(0, Math.min(4, rung))];
  const q = sceneQuality(), low = q === "low", high = q === "high", S = spots.side;
  const group = new THREE.Group(); group.name = "dog-yard";
  group.userData.noCollide = true; group.userData.noPick = true;
  scene.add(group);
  const owned = [];                              // textures only uniforms hold
  const keep = (t) => { if (t) owned.push(t); return t; };
  const col = (h) => new THREE.Color(h);
  const uDim = { value: 1 }, uTime = { value: 0 };
  const noise = keep(baked("noise", bakeNoise));
  const lightDir = dirOf([M.light[0] + tint * 5, M.light[1]]), discDir = dirOf(M.disc);
  const quiet = (m) => { m.castShadow = false; m.receiveShadow = false; m.userData.ssaoSkip = true; return m; };
  // The lamp stands on the bench's side, across from the house: what comes out
  // of the house comes out of the dark, into its light.
  const pole = { x: -S * 3.88, z: -0.55, lean: S * 0.16, lx: -S * 3.16, ly: 2.02, lz: -0.62 };
  spots = { ...spots, pole, holes: [{ x: S * 3.42, z: -1.45 }, { x: -S * 3.42, z: 0.35 }, { x: S * 3.40, z: 4.1 }] };

  // ---- light ----
  // The low tier has no grade or occlusion pass to hold the dark moods down.
  const dimK = low ? [0.90, 0.70, 0.45, 0.50, 0.55][rung] || 1 : 1;
  let key;
  if (M.lampKey) {
    key = new THREE.SpotLight(M.key, M.keyI * dimK, 18, rad(58), 0.9, 1.75);
    key.position.set(pole.lx, pole.ly - 0.05, pole.lz);
    key.target.position.set(S * 0.6, FLOOR, -0.5);
    key.shadow.camera.near = 0.35; key.shadow.camera.far = 15;
  } else {
    key = new THREE.DirectionalLight(M.key, M.keyI * dimK);
    key.position.copy(lightDir).multiplyScalar(16).add(new THREE.Vector3(0, FLOOR, -0.5));
    key.target.position.set(0, FLOOR, -0.5);
  }
  key.castShadow = true;
  key.shadow.mapSize.setScalar(high ? 2048 : low ? 512 : 1024);
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  if (!M.lampKey) fitShadow(key);
  const hemi = new THREE.HemisphereLight(M.hemiSky, M.hemiGnd, M.hemiI * dimK);
  scene.add(hemi);
  // At dusk the lamp is on but the sky still wins: a light without shadows.
  const lamp = new THREE.PointLight(0xe9f0dc, M.lampI * dimK, 11, 1.7);
  if (M.lampI > 0) { lamp.position.set(pole.lx, pole.ly - 0.10, pole.lz); scene.add(lamp); }
  scene.fog = new THREE.FogExp2(M.fog, M.fogD);
  scene.fog.color.multiplyScalar(M.gain);
  scene.background = scene.fog.color.clone();

  // ---- sky ----
  const skyU = {
    uTop: { value: col(M.top) }, uMid: { value: col(M.mid) }, uHz: { value: col(M.hz) }, uGlow: { value: col(M.glow) }, uDisc: { value: discDir },
    uCloud: { value: col(M.cloud) }, uCloudShade: { value: col(M.cloudShade) }, uCloudAmt: { value: M.cloudAmt + tint * 0.03 }, uCover: { value: M.cover },
    uGain: { value: M.gain }, uGlowI: { value: M.glowI }, uSun: { value: M.sun },
    uTime, uDim, uNoise: { value: noise },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    // Pinned to the far plane and centred on the eye: it can neither be walked
    // toward nor cross the hills.
    vertexShader: "varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: SKY_FRAG,
  });
  const sky = quiet(new THREE.Mesh(new THREE.SphereGeometry(20, 40, 24), skyMat));
  sky.frustumCulled = false; sky.renderOrder = 5;                   // after the solids: only the open sky is shaded
  group.add(sky);

  // ---- hills in the haze ----
  {
    const nA = low ? 90 : 150, nR = 8, pos = [], idx = [];
    for (let i = 0; i <= nA; i++) for (let j = 0; j <= nR; j++) {
      const a = (i % nA) / nA * 6.2832 - Math.PI, t = j / nR, r = 42 + 74 * t, X = Math.sin(a) * r, Z = -Math.cos(a) * r;
      const roll = vnoise(X * 0.028 + 9, Z * 0.028 + 4), fine = vnoise(X * 0.11, Z * 0.11);
      pos.push(X, -4.5 + 17 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (0.30 + 0.85 * roll) + fine * 1.6, Z);
    }
    for (let i = 0; i < nA; i++) for (let j = 0; j < nR; j++) { const p = i * (nR + 1) + j, s = p + nR + 1; idx.push(p, s, p + 1, s, s + 1, p + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    // One facing for the whole range: the light must come from outside it.
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: false,
      uniforms: {
        uLight: { value: lightDir }, uKey: { value: M.lampKey ? col(0) : col(M.key).multiplyScalar(M.keyI * 0.30) }, uAmb: { value: col(M.hemiSky).multiplyScalar(M.hemiI * 0.40) }, uHill: { value: col(M.hill) },
        uHaze: { value: scene.fog.color.clone() }, uGlow: { value: col(M.glow) }, uGlowI: { value: M.glowI }, uDisc: { value: discDir }, uDim, uNoise: { value: noise },
      },
      vertexShader: "varying vec3 vN; varying vec3 vW; void main() { vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: RANGE_FRAG,
    });
    const range = quiet(new THREE.Mesh(g, mat)); range.frustumCulled = false; range.renderOrder = 4;
    group.add(range);
  }

  // ---- everything built: one mesh, and the wire on it ----
  const parts = [], tips = [], wire = { pos: [], nor: [], uv: [], idx: [] };
  _beamN = 0;
  buildFence(parts, wire, spots); buildGate(parts, wire);
  const stump = { x: spots.stump.x, z: spots.stump.z };
  buildDoghouse(parts, spots.house.x, spots.house.z, spots.house.ry);
  buildScreen(parts, spots.screen);
  buildStump(parts, stump.x, stump.z);
  buildBench(parts, spots.bench.x, spots.bench.z);
  buildDrum(parts, spots.planter.x, spots.planter.z);
  buildBlanket(parts, spots.blanket.x, spots.blanket.z, spots.blanket.ry);
  buildLitter(parts, spots); buildLampPole(parts, pole);
  parts.push(iron([spots.stake.x, FLOOR - 0.1, spots.stake.z], [spots.stake.x + 0.03, FLOOR + 0.20, spots.stake.z + 0.02], 0.026, 0.026));
  buildTree(parts, -6.5, -4.6, 4, tips); buildTree(parts, 6.9, 3.4, 9, tips);
  buildVillage(parts);
  for (const [x, z, s, k] of [[-1.35, -6.85, 0.22, 1], [1.75, -6.7, 0.17, 5], [-4.35, -3.4, 0.30, 9], [4.4, 1.2, 0.26, 13], [-4.6, 3.9, 0.22, 17], [2.7, -8.6, 0.42, 25], [-3.6, -8.2, 0.36, 29]]) parts.push(boulder(x, z, s, k));
  const propGeo = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  // Weather: everything is darker, greener and splashed where it meets the ground.
  {
    const p = propGeo.attributes.position, c = propGeo.attributes.color, n = propGeo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 1; if (y < 0.012 || y > 0.55) continue;
      const w = vnoise(p.getX(i) * 6, p.getZ(i) * 6 + y * 3), k = 1 - smooth(0.0, 0.30 + 0.25 * w, y), up = Math.max(0, n.getY(i));
      c.setXYZ(i, c.getX(i) * (1 - 0.46 * k), c.getY(i) * (1 - 0.48 * k), c.getZ(i) * (1 - (0.60 - 0.1 * up) * k));
    }
  }
  const skin = bakedSet("props", bakeProps);
  const propMat = new THREE.MeshStandardMaterial({ map: skin.map, normalMap: skin.normal, vertexColors: true, color: new THREE.Color(1, 1, 1).multiplyScalar(1 - 0.24 * M.wet), roughness: 0.94, envMapIntensity: 0.40 });
  propMat.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = { value: M.wet };
    // Pale and dry is rough, dark and damp is not; rain darkens the lot.
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uWet;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(roughness - (0.10 + 0.42 * uWet) * (1.0 - smoothstep(0.04, 0.30, diffuseColor.g)), 0.30, 1.0);");
  };
  const props = new THREE.Mesh(propGeo, propMat);
  props.castShadow = true; props.receiveShadow = true; props.frustumCulled = false;
  group.add(props);
  const chain = buildChain(spots, propMat); group.add(chain);
  {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(wire.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(wire.nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(wire.uv, 2)); g.setIndex(wire.idx);
    const mesh = quiet(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: baked("wire", bakeWire), color: 0xbdb8b0, transparent: true, depthWrite: false, side: THREE.DoubleSide })));
    mesh.renderOrder = 6; mesh.frustumCulled = false; mesh.raycast = () => {}; group.add(mesh);
  }

  // ---- ground ----
  const mask = paintMask(spots); keep(mask.tex);
  {
    const N = low ? 44 : 64, pos = [], idx = [];
    const warp = (u) => 7.2 * u + 60 * u * u * u * u * u;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = warp(i / N * 2 - 1), z = warp(j / N * 2 - 1) - 0.4; pos.push(x, FLOOR + terrain(x, z), z); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * (N + 1) + i, s = p + N + 1; idx.push(p, s, p + 1, s, s + 1, p + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const maps = bakedSet("ground", bakeGround); keep(maps.earth); keep(maps.turf); keep(maps.slope);
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.34, defines: { STANDARD: "" } });
    if (!low) mat.defines.GROUND_FINE = "";
    const U = {
      uEarth: { value: maps.earth }, uTurf: { value: maps.turf }, uSlope: { value: maps.slope }, uMask: { value: mask.tex }, uNoise: { value: noise }, uMR: { value: new THREE.Vector4(MASK.x0, MASK.z0, MASK.w, MASK.h) },
      uTop: skyU.uTop, uMid: skyU.uMid, uHz: skyU.uHz, uGain: skyU.uGain, uTint: { value: new THREE.Color(1, 1, 1).multiplyScalar(M.grass) }, uWet: { value: M.wet }, uDim, uTime,
    };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGW; varying vec3 vGN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGW = position; vGN = normal;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", GROUND_HEAD).replace("#include <map_fragment>", GROUND_MAP)
        .replace("#include <roughnessmap_fragment>", GROUND_ROUGH).replace("#include <normal_fragment_maps>", GROUND_NORMAL).replace("#include <emissivemap_fragment>", GROUND_WATER)
        // Between mud and water the shine is broad enough to catch any lamp in
        // the yard: it drew a white line round every puddle.
        .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.specularColor *= 1.0 - 0.92 * smoothstep(0.0, 0.25, gPud) * (1.0 - smoothstep(0.90, 1.0, gPud));");
    };
    const ground = new THREE.Mesh(g, mat);
    ground.receiveShadow = true; ground.frustumCulled = false; ground.userData.ssaoSkip = false;
    group.add(ground);
  }
  // What a tap on the grass lands on: the ground itself is too many triangles
  // to raycast per click, and it is flat wherever anything can be thrown.
  const tap = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial());
  tap.rotation.x = -Math.PI / 2; tap.position.y = FLOOR; tap.visible = false; tap.userData.noCollide = true;
  scene.add(tap);

  // ---- grass and weeds ----
  const weedRes = IS_LOW_POWER ? 128 : 256;
  const meadowMat = new THREE[low ? "MeshLambertMaterial" : "MeshStandardMaterial"]({ color: new THREE.Color(1, 1, 1).multiplyScalar(M.grass * (1 - 0.25 * M.wet)), map: baked("weeds", bakeWeeds), alphaTest: 0.38, side: THREE.DoubleSide, ...(low ? {} : { roughness: 1, envMapIntensity: 0.30 }) });
  const windK = [0.8, 1.7, 0.9, 1.1, 0.7][rung] || 1;
  meadowMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aTile; uniform float uTime;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.94 + 0.03 + mod(aTile, 4.0)) * 0.25, (uv.y * 0.96 + 0.005 + (aTile < 4.0 ? 1.0 : 0.0)) * 0.5);")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vec2 gp = instanceMatrix[3].xz;
float sway = uv.y * uv.y * ${windK.toFixed(2)} * (sin(uTime * 1.25 + gp.x * 0.8 + gp.y * 0.6) * 0.055 + sin(uTime * 3.1 + gp.x * 2.3) * 0.018);
transformed.x += sway; transformed.z += sway * 0.6;`);
    // Lit like the turf it grows from, whichever face you see; dark at the root.
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL).replace("#include <alphatest_fragment>", KEEP_ALPHA([weedRes * 4, weedRes * 2]));
  };
  {
    const quad = (ry) => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); g.rotateY(ry); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; };
    const geo = mergeGeometries([quad(0.2), quad(0.2 + Math.PI / 2)], false);
    const L = [], R = rng(77), { x: fx, z0, z1 } = FENCE;
    const put = (x, z, tile, w, h, tone, y = null) => L.push([x, y != null ? y : FLOOR + terrain(x, z) - 0.01, z, tile, w, h, tone]);
    const near = (o, r) => (x, z) => Math.hypot(x - o.x, z - o.z) < r;
    const taken = [near(spots.blanket, 0.62), near(spots.house, 0.80), near(stump, 0.30), near(spots.planter, 0.33)];
    const clear = (x, z) => !taken.some((f) => f(x, z));
    const D = low ? 0.26 : high ? 1 : 0.6;
    // What is left of the lawn: a few centimetres, so paws and shoes stay in
    // view, and only where the earth hasn't won. (Too few to cover on the low
    // tier, where each one shows as a dark cross.)
    for (let i = 0, n = low ? 0 : 5200 * D; i < n; i++) {
      const x = (R() * 2 - 1) * (fx - 0.1), z = mix(z0 + 0.1, MOWN_Z + 0.2, R()), e = mask.at(x, z);
      if (e + (R() - 0.5) * 0.22 > 0.44 || mask.at(x, z, 2) > 0.45 || !clear(x, z)) continue;
      const s = 0.032 + R() * 0.045 * (1.2 - e); put(x, z, 0, 0.10 + R() * 0.10, s, 0.52 + R() * 0.42);
    }
    // Nothing cuts the strip at the foot of the fence: long, dead, leaning in
    // through the wire, with docks and nettles in it.
    const edge = (f) => { const w = 2 * fx, h = z1 - z0; let s = R() * 2 * (w + h); const o = f();
      if (s < w) return [-fx + s, z0 + o]; s -= w; if (s < h) return [fx - o, z0 + s]; s -= h; if (s < w) return [fx - s, z1 - o]; s -= w; return [-fx + o, z1 - s]; };
    for (let i = 0, n = 1150 * D; i < n; i++) {
      const [x, z] = edge(() => (R() - 0.72) * 0.72); if (Math.abs(x - 0.2) < 1.05 && z < -5.2 || !clear(x, z) || mask.at(x, z, 2) > 0.6) continue;
      const inside = Math.abs(x) < fx - 0.02 && z > z0 + 0.02 && z < z1, r = R(), t = r < 0.58 ? 1 : r < 0.78 ? 2 : r < 0.88 ? 3 : 4, s = (inside ? 0.13 + R() * 0.24 : 0.26 + R() * 0.44) * (t === 3 ? 1.35 : 1);
      put(x, z, t, s * (t === 3 ? 0.62 : 1.05), s, 0.68 + R() * 0.42);
    }
    // The near end of the plot has been let go.
    for (let i = 0, n = 700 * D; i < n; i++) {
      const x = (R() * 2 - 1) * fx, z = mix(MOWN_Z, z1, Math.pow(R(), 0.8)), r = R(), s = (0.18 + R() * 0.40) * (0.5 + 0.5 * smooth(MOWN_Z, MOWN_Z + 0.8, z));
      if (Math.abs(x - pathX(z)) < 0.42 && z < MOWN_Z + 1) continue;
      put(x, z, r < 0.62 ? 1 : r < 0.84 ? 2 : r < 0.93 ? 3 : 4, s * 1.1, s, 0.68 + R() * 0.40);
    }
    // The field outside, thinning with distance.
    for (let i = 0, n = 2300 * D; i < n; i++) {
      const a = R() * 6.2832, r = 0.3 + Math.pow(R(), 1.5) * 13, x = Math.cos(a) * (fx + r) * 1.05, z = 1.4 + Math.sin(a) * (7.7 + r);
      if (Math.abs(x) < fx + 0.25 && z > z0 - 0.25 && z < z1 + 0.25) continue;
      if (Math.abs(x - 0.2) < 1.05 && z < z0) continue;
      const v = R(), s = 0.30 + R() * 0.42 + r * 0.02; put(x, z, v < 0.66 ? 1 : v < 0.88 ? 2 : 3, s * 1.2, s, 0.62 + R() * 0.38);
    }
    // Bramble and bare scrub against the outside of the rails, ivy on a corner.
    for (const [x, z, s, t] of [[-4.35, -5.2, 1.15, 5], [-4.6, -3.6, 1.05, 6], [-4.5, -1.6, 0.95, 5], [-4.7, 0.7, 1.35, 6], [-4.4, 2.9, 0.9, 5], [-2.7, -7.0, 0.95, 5], [-3.6, -7.3, 1.45, 6], [3.1, -7.2, 0.95, 5], [4.5, -4.7, 1.25, 6], [4.6, -2.2, 0.9, 7], [4.7, -0.9, 1.05, 5], [4.5, 3.0, 1.2, 6], [4.7, 4.6, 1.0, 5], [-4.8, 5.4, 1.4, 6], [-4.5, 6.6, 0.9, 7], [-4.6, 8.0, 1.0, 5], [4.6, 7.4, 1.4, 6], [-2.4, 10.2, 1.0, 5], [0.9, 10.6, 1.5, 6], [3.2, 10.0, 1.1, 5]])
      for (let i = 0; i < (low ? 2 : 4); i++) put(x + (R() - 0.5) * 0.7 * s, z + (R() - 0.5) * 0.7 * s, i === 3 && t !== 7 ? 11 - t : t, s * (0.9 + R() * 0.4), s * (0.72 + R() * 0.34), 0.60 + R() * 0.34);
    // The old trees' twigs.
    for (const [x, y, z, l] of tips) if (!low || R() < 0.7) { const s = l * (1.5 + R() * 0.7); put(x + (R() - 0.5) * 0.2, z + (R() - 0.5) * 0.2, 6, s * 1.1, s, 0.30 + R() * 0.12, y - s * 0.12); }

    const im = new THREE.InstancedMesh(geo, meadowMat, L.length), tile = new Float32Array(L.length);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    L.forEach((g, i) => {
      const lie = g[3] ? 0.26 : 1.1;                 // the short stuff is trodden every way
      e.set((R() - 0.5) * lie, R() * 6.2832, (R() - 0.5) * lie); qt.setFromEuler(e);
      m.compose(p.set(g[0], g[1], g[2]), qt, s.set(g[4], g[5], g[4])); im.setMatrixAt(i, m);
      const w = R(); im.setColorAt(i, c.setRGB(g[6] * (0.98 + 0.12 * w), g[6], g[6] * (0.98 - 0.14 * w)));
      tile[i] = g[3];
    });
    geo.setAttribute("aTile", new THREE.InstancedBufferAttribute(tile, 1));
    quiet(im); im.receiveShadow = !low; im.frustumCulled = false;
    group.add(im);
  }

  // ---- trees: one card each, always turned to the eye ----
  {
    const treeRes = q === "high" ? 512 : 256, card = new THREE.PlaneGeometry(1, 1); card.translate(0, 0.5, 0);
    { const n = card.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.8, 0.6); }
    const mat = new THREE.MeshLambertMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(M.tree * 1.35), map: baked("trees", bakeTrees), alphaTest: 0.40, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aTile;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.98 + 0.01 + aTile) * 0.25, uv.y * 0.99);")
        .replace("#include <begin_vertex>", "vec2 tc = normalize(cameraPosition.xz - instanceMatrix[3].xz);\nvec3 transformed = vec3(position.x * tc.y, position.y, -position.x * tc.x);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", FRONT_NORMAL).replace("#include <alphatest_fragment>", KEEP_ALPHA([treeRes * 4, treeRes]));
    };
    const R = rng(41), T = [], want = low ? 110 : high ? 240 : 170;
    // A shelter belt on the left, a gap where the lane goes, more behind you.
    for (let tries = 0; T.length < want && tries < 6000; tries++) {
      const a = R() * 360 - 180, r = 8.8 + Math.pow(R(), 0.8) * 34, x = Math.sin(rad(a)) * r, z = -Math.cos(rad(a)) * r;
      if (Math.abs(x) < 7.0 && z < 14.5 && z > -11.5) continue;                       // clear of the camera
      if (Math.abs(x - 0.4 + z * 0.10) < 2.6 + r * 0.05 && z < 0) continue;           // the lane
      if (x > -16 && x < -6 && z > -23 && z < -12) continue;                          // the neighbour's
      if (a > -8 && a < 40 && r < 24 && R() < 0.75) continue;                         // open ground to the right of it
      if (T.some((o) => Math.hypot(o[0] - x, o[1] - z) < 1.3)) continue;
      const f = R() < 0.24 ? 3 : Math.floor(R() * 3); T.push([x, z, f === 3 ? 6 + R() * 5.5 : 5.5 + R() * 5.5, f]);
    }
    const im = new THREE.InstancedMesh(card, mat, T.length), m = new THREE.Matrix4(), c = new THREE.Color(), tile = new Float32Array(T.length);
    T.forEach(([x, z, h, f], i) => { const w = h * (f === 3 ? 0.80 : 0.95 + R() * 0.25) * (R() < 0.5 ? -1 : 1); m.makeScale(w, h, w).setPosition(x, FLOOR + terrain(x, z) - 0.12, z); im.setMatrixAt(i, m); const k = 0.75 + R() * 0.5; im.setColorAt(i, c.setRGB(k * 1.02, k, k * 0.97)); tile[i] = f; });
    card.setAttribute("aTile", new THREE.InstancedBufferAttribute(tile, 1));
    im.frustumCulled = false; quiet(im); im.raycast = () => {}; group.add(im);
  }

  // ---- mist along the trees ----
  {
    const g = new THREE.PlaneGeometry(1, 1), C = [[-8, -13, 20, 3.4], [6, -14, 22, 3.2], [0, -19, 34, 4.6], [-18, -10, 26, 4.4], [17, -12, 26, 4.2], [-11, 6, 22, 3.2], [12, 5, 22, 3.0], [0, 17, 30, 3.8], [3, -34, 60, 9]];
    const im = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      uniforms: { uCol: { value: scene.fog.color.clone().multiplyScalar(1.12) }, uO: { value: M.mistO * 2 }, uTime, uDim, uNoise: { value: noise } },
      vertexShader: "varying vec2 vUv; varying float vSeed; void main() { vUv = uv; vSeed = fract(instanceMatrix[3].x * 0.137); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
      fragmentShader: MIST_FRAG,
    }), C.length), m = new THREE.Matrix4();
    C.forEach(([x, z, w, h], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(x, FLOOR + terrain(x, z) + h * 0.40, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(-x, -z), 0)), new THREE.Vector3(w, h, 1))));
    im.frustumCulled = false; quiet(im); im.renderOrder = 7; im.raycast = () => {}; group.add(im);
  }

  // ---- the lamp itself, and one lit window a long way off ----
  let bulbMat = null, haloMat = null;
  if (M.lampOn) {
    const glowC = col(0xe9f2dc);
    bulbMat = new THREE.MeshBasicMaterial({ color: glowC.clone().multiplyScalar(5 * M.lampOn), fog: false });
    const bulb = quiet(new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 8), bulbMat)); bulb.position.set(pole.lx, pole.ly + 0.015, pole.lz); group.add(bulb);
    const [hc, hg] = canvas(64, 64), gr = hg.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,.85)"); gr.addColorStop(0.18, "rgba(255,255,255,.26)"); gr.addColorStop(0.5, "rgba(255,255,255,.07)"); gr.addColorStop(1, "rgba(255,255,255,0)"); hg.fillStyle = gr; hg.fillRect(0, 0, 64, 64);
    haloMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), color: 0xd6e6cf, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 * M.lampOn, fog: false });
    const halo = quiet(new THREE.Sprite(haloMat)); halo.position.copy(bulb.position); halo.scale.setScalar(rung === 4 ? 1.7 : 1.3); halo.renderOrder = 8; halo.raycast = () => {}; group.add(halo);
    const win = quiet(new THREE.Mesh(mergeGeometries([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => { const g = new THREE.PlaneGeometry(0.19, 0.25); g.translate(a * 0.115, b * 0.145, 0); return g; }), false), new THREE.MeshBasicMaterial({ color: col(0xffa54e).multiplyScalar(0.42) }))); win.position.set(-10.5 + Math.cos(0.42) * 1.73 + Math.sin(0.42) * 4.4, FLOOR + terrain(-10.5, -17.5) - 0.4 + 1.56, -17.5 - Math.sin(0.42) * 1.73 + Math.cos(0.42) * 4.4); win.rotation.y = 0.42; group.add(win);
  }

  // ---- dust in the low sun; moths at the lamp ----
  let moteU = null;
  if (M.motes) {
    const moth = M.motes === "moths" ? 1 : 0, nM = moth ? 9 : low ? 14 : 46, R = rng(3), pos = new Float32Array(nM * 3), seed = new Float32Array(nM);
    moteU = { uTime, uCol: { value: col(M.moteC).multiplyScalar(moth ? 1.0 : 0.7) }, uSize: { value: moth ? 0.030 : 0.016 }, uMoth: { value: moth }, uScale: { value: 700 } };
    for (let i = 0; i < nM; i++) {
      const a = R() * 6.2832, r = 0.8 + R() * 5;
      if (moth) { pos[i * 3] = pole.lx + (R() - 0.5) * 0.6; pos[i * 3 + 1] = pole.ly - 0.15 + (R() - 0.5) * 0.5; pos[i * 3 + 2] = pole.lz + (R() - 0.5) * 0.6; }
      else { pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = -0.8 + R() * 2.2; pos[i * 3 + 2] = -1.5 + Math.sin(a) * r; }
      seed[i] = R();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: moteU, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pts.frustumCulled = false; pts.renderOrder = 9; pts.userData.ssaoSkip = true; pts.raycast = () => {}; group.add(pts);
  }

  // ---- image-based light from this very sky ----
  // (Every tier: what the engine lends otherwise is a lit studio, and its
  // lamps shone white in the puddles and on the dog's nose.)
  let envTex = null;
  if (renderer) {
    try {
      const gen = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
      const sun = skyU.uSun.value; skyU.uSun.value = 0;                 // the key light already is the disc
      const dome = new THREE.Mesh(sky.geometry, skyMat), disc = new THREE.Mesh(new THREE.CircleGeometry(18, 24), new THREE.MeshBasicMaterial({ color: col(M.hemiGnd).multiplyScalar(0.55 * M.gain) }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = -1.4; es.add(dome, disc);
      envTex = gen.fromScene(es, 0.03, 0.1, 100).texture;
      skyU.uSun.value = sun;
      disc.geometry.dispose(); disc.material.dispose(); gen.dispose();
      scene.environment = envTex;
    } catch (e) { console.warn("[yard] environment:", e); }
  }

  // ---- solids ----
  // The merged mesh is one thing to the renderer; these stand in for it where
  // the player, the dog, the camera and the loose props need something to
  // bump into.
  const solidMat = new THREE.MeshBasicMaterial();
  const solid = (w, h, d, x, z, ry = 0, y = null) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), solidMat);
    m.position.set(x, y != null ? y : FLOOR + h / 2, z); m.rotation.y = ry; m.visible = false; m.userData.noPick = true;
    scene.add(m); return m;
  };
  solid(0.96, 0.058, 0.72, spots.bench.x, spots.bench.z, 0, -0.199);
  solid(0.90, 0.60, 0.62, spots.bench.x, spots.bench.z, 0, -0.70);
  const blockers = [solid(1.24, 1.12, 1.34, spots.house.x, spots.house.z, spots.house.ry), solid(1.72, 1.24, 0.34, spots.screen.x, spots.screen.z, spots.screen.ry)];
  solid(0.50, 0.46, 0.50, stump.x, stump.z);
  blockers.push(solid(0.56, 0.86, 0.56, spots.planter.x, spots.planter.z));

  const base = { keyI: key.intensity, keyC: key.color.clone(), hemiI: hemi.intensity, lampI: lamp.intensity, fog: scene.fog.color.clone() };
  const _cool = new THREE.Color(0xa9c4ee), _dark = new THREE.Color(0x0a1220);
  let fearK = 1, dipAt = 9, dipT = 9;
  const yard = {
    mood: M, group, key, hemi, lamp, stump, blockers, pole,
    // Fear leaches the day: less light, colder air. 0 = as lit, 1 = deepest.
    setFear(f) {
      fearK = 1 - 0.14 * f;
      key.color.copy(base.keyC).lerp(_cool, (M.lampKey ? 0.15 : 0.45) * f);
      hemi.intensity = base.hemiI * (1 - 0.10 * f);
      uDim.value = 1 - 0.16 * f;
      scene.fog.color.copy(base.fog).lerp(_dark, 0.18 * f);
      if (scene.background && scene.background.isColor) scene.background.copy(scene.fog.color);
    },
    update(t) {
      uTime.value = t;
      // The lamp is old: it hums along, and every so often its current sags
      // and comes back. Slow, never a flicker; steady for reduced motion.
      let k = 1;
      if (M.lampOn && !calm) {
        if (t > dipAt) { dipT = t; dipAt = t + 13 + 9 * vnoise(t, 3); }
        const s = t - dipT; k = 1 - 0.24 * smooth(0, 0.35, s) * (1 - smooth(0.75, 1.5, s)) + 0.012 * Math.sin(t * 2.1);
        lamp.intensity = base.lampI * k;
        bulbMat.color.setHex(0xe9f2dc).multiplyScalar(5 * M.lampOn * k * k); haloMat.opacity = 0.55 * M.lampOn * k;
      }
      key.intensity = base.keyI * fearK * (M.lampKey ? k : 1);
      if (renderer && moteU) moteU.uScale.value = renderer.domElement.height * 0.9;
    },
    dispose() {
      if (envTex) { if (scene.environment === envTex) scene.environment = null; envTex.dispose(); envTex = null; }
      owned.forEach((t) => t.dispose()); owned.length = 0;
    },
  };
  return yard;
}

// Everything outside a directional shadow frustum renders lit, so the box
// holds the plot and nothing more: the map's texels go where the dog walks.
// (Deep toward the light, though: the old tree outside the rails casts too.)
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
  sc.left = x0; sc.right = x1; sc.bottom = y0; sc.top = y1; sc.near = Math.max(0.05, n - 9); sc.far = f + 0.5;
  sc.updateProjectionMatrix();
  key.userData.shadowFit = [x1 - x0, y1 - y0, sc.far - sc.near];   // for QA
}

// (The second line is what the park, ./park.js, is made with too.)
// Everything painted here, a sheet at a time, for whoever wants it done before
// the first visit rather than all at once inside it (main.js).
const warmYard = () => [
  () => baked("noise", bakeNoise), () => bakedSet("props", bakeProps), () => bakedSet("ground", bakeGround),
  () => baked("weeds", bakeWeeds), () => baked("trees", bakeTrees), () => baked("wire", bakeWire),
];

export { buildYard, warmYard, FENCE, GATE,
  SKY_FRAG, FRONT_NORMAL, KEEP_ALPHA, baked, bakeNoise, canvas, cutout, finish, dirOf, fitShadow, vnoise };
