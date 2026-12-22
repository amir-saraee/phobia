// The Old Cellar's room: lime-washed stone, two arches on a stone pier, joists,
// flagstones, a window well with a shaft of late light, and a lifetime of
// things put down there for the winter. Pure set: the spider, its lights'
// behaviour and every rule of the trial live in realms/spiders.js.
//
// Everything static is merged by material, so the whole room is about a dozen
// draws; soft contact shade is baked into vertex colours, which is what keeps
// it readable on the low tier (no SSAO, no bloom there).

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sceneQuality, texAniso, IS_LOW_POWER } from "./renderer.js";
import { rng } from "./textures.js";

const FLOOR = -1;
const ROOM = { x0: -3.2, x1: 3.2, z0: -5.0, z1: 5.5, ceilY: 1.6 };
// The pier the last trial's spider sits on. Its front face is dead flat and
// exactly at `z`: the claws are placed 4 mm off that plane.
const PIER = { x: 1.0, w: 1.0, z: -2.6, d: 0.5 };
const ARCHES = [
  { a0: -2.8, a1: 0.5, spring: 0.35, crown: 1.12 },
  { a0: 1.5, a1: 2.85, spring: 0.5, crown: 1.12 },
];
const WINDOW = { x0: -2.05, x1: -0.9, y0: 0.36, y1: 1.06, depth: 0.55 };
const STAIR = { a0: -1.95, a1: -0.8, spring: 0.75, crown: 1.12, run: 0.27, rise: 0.2, n: 6 };

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// ---------- Baked textures (once per graphics tier, cloned per mount) ----------
function bakedOnce(bake) {
  const cache = new Map();
  return () => {
    const key = sceneQuality();
    let tpl = cache.get(key);
    if (!tpl) { tpl = bake(key === "low"); cache.set(key, tpl); }
    if (tpl.isTexture) return tpl.clone();
    const out = {};
    for (const k in tpl) out[k] = tpl[k] ? tpl[k].clone() : null;
    return out;
  };
}
function canvas(w, h = w) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
function tex(c, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = texAniso();
  return t;
}
// Height canvas → tiling normal map, softened first: canvas `filter: blur()`
// doesn't exist in Safari, so the blur is done on the numbers.
// A one-pixel wrapped border spares every neighbour lookup its wrap-around.
function normalMap(hc, strength, blur) {
  const S = hc.width, W = S + 2, px = hc.getContext("2d").getImageData(0, 0, S, S).data;
  const a = new Float32Array(W * W), b = new Float32Array(W * W);
  const wrap = (f) => {
    for (let i = W; i < W * (S + 1); i += W) { f[i] = f[i + S]; f[i + S + 1] = f[i + 1]; }
    f.copyWithin(0, S * W, (S + 1) * W); f.copyWithin((S + 1) * W, W, 2 * W);
  };
  for (let y = 0, k = 0; y < S; y++) for (let i = (y + 1) * W + 1, e = i + S; i < e; i++, k += 4) a[i] = px[k] / 255;
  wrap(a);
  for (let n = 0; n < blur; n++) {
    for (let i = 1; i < W * W - 1; i++) b[i] = (a[i - 1] + 2 * a[i] + a[i + 1]) * 0.25;
    for (let i = W; i < W * (S + 1); i++) a[i] = (b[i - W] + 2 * b[i] + b[i + W]) * 0.25;
    wrap(a);
  }
  const nc = canvas(S), ctx = nc.getContext("2d"), img = ctx.createImageData(S, S), o = img.data;
  for (let y = 0, k = 0; y < S; y++) for (let i = (y + 1) * W + 1, e = i + S; i < e; i++, k += 4) {
    const nx = (a[i - 1] - a[i + 1]) * strength, ny = (a[i + W] - a[i - W]) * strength;
    const l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
    o[k] = nx * l + 127.5; o[k + 1] = ny * l + 127.5; o[k + 2] = l + 127.5; o[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(nc, false);
}
// Fine speckle, half light and half dark: two colours and a varying alpha,
// because parsing thousands of rgba() strings cost more than drawing them.
function flecks(ctx, S, r, n, light, dark, alpha, size) {
  for (const col of [light, dark]) {
    ctx.fillStyle = `rgb(${col})`;
    for (let i = 0; i < n / 2; i++) { const s = size(); ctx.globalAlpha = r() * alpha; ctx.fillRect(r() * S, r() * S, s, s); }
  }
  ctx.globalAlpha = 1;
}
// Courses of irregular stones filling a unit tile, wrapping left to right.
function courses(r, rowH, stoneW, jitterRow) {
  const rows = []; let y = 0;
  while (y < 0.97) { const h = rowH * (1 + (r() - 0.5) * jitterRow); rows.push(h); y += h; }
  const out = []; let yy = 0;
  for (const h0 of rows) {
    const h = h0 / y, ws = []; let x = 0;
    while (x < 0.95) { const w = stoneW * (0.6 + r() * 0.9); ws.push(w); x += w; }
    let xx = r() * 0.3;
    for (const w0 of ws) { const w = w0 / x; out.push({ x: xx, y: yy, w, h, s: r() }); xx += w; }
    yy += h;
  }
  return out;
}
// One stone as a rounded, slightly crooked blob; `pts` are kept so the colour
// and the height canvas draw the same stone.
function stonePath(st, r, inset, cut, wob) {
  const x0 = st.x + inset, x1 = st.x + st.w - inset, y0 = st.y + inset, y1 = st.y + st.h - inset;
  const c = Math.min(x1 - x0, y1 - y0) * cut, j = () => (r() - 0.5) * wob;
  return [[x0 + c, y0], [(x0 + x1) / 2, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [(x0 + x1) / 2, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]]
    .map(([x, y]) => [x + j(), y + j()]);
}
function fillStone(ctx, pts, S, style, hewn) {
  ctx.fillStyle = style;
  for (const ox of [0, -1]) {
    ctx.beginPath();
    const n = pts.length;
    if (hewn) pts.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"]((p[0] + ox) * S, p[1] * S));
    else for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], mx = (p[0] + q[0]) / 2 + ox, my = (p[1] + q[1]) / 2;
      if (i === 0) { const l = pts[n - 1]; ctx.moveTo(((l[0] + p[0]) / 2 + ox) * S, ((l[1] + p[1]) / 2) * S); }
      ctx.quadraticCurveTo((p[0] + ox) * S, p[1] * S, mx * S, my * S);
    }
    ctx.closePath(); ctx.fill();
  }
}
function blot(ctx, S, x, y, rad, rgb, a) {
  for (const ox of [-1, 0, 1]) for (const oy of [-1, 0, 1]) {
    const cx = (x + ox) * S, cy = (y + oy) * S, R = rad * S;
    if (cx < -R || cy < -R || cx > S + R || cy > S + R) continue;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  }
}

const STONE_T = 2.9;   // metres per tile
const makeStone = bakedOnce((low) => {
  const S = low ? 512 : 1024, H = low ? 256 : 512, r = rng(71);
  const ac = canvas(S), a = ac.getContext("2d"), hc = canvas(H), h = hc.getContext("2d", { willReadFrequently: true });
  // Rubble under many coats of lime: the wash runs over stones and joints
  // alike, so it's the relief that draws them, not dark mortar lines.
  a.fillStyle = "rgb(197,184,160)"; a.fillRect(0, 0, S, S);
  h.fillStyle = "rgb(84,84,84)"; h.fillRect(0, 0, H, H);
  for (const st of courses(r, 0.058, 0.088, 0.95)) {
    const pts = stonePath(st, r, 0.0022 + r() * 0.0025, 0.2 + r() * 0.12, 0.012);
    const v = (r() - 0.5) * 20, bare = r();
    const col = bare < 0.09 ? [170 + v, 150 + v, 122 + v] : bare < 0.15 ? [166 + v, 159 + v, 147 + v] : [217 + v * 0.7, 205 + v * 0.7, 182 + v * 0.7];
    fillStone(a, pts, S, `rgb(${col.map(Math.round).join(",")})`);
    const hv = Math.round(134 + r() * 100);
    fillStone(h, pts, H, `rgb(${hv},${hv},${hv})`);
  }
  // Where plaster still holds, the stones only show through as swellings.
  for (let i = 0; i < 15; i++) {
    const x = r(), y = r(), q = 0.07 + r() * 0.1;
    for (let k = 0; k < 5; k++) {
      const an = r() * 6.28, o = q * 0.7 * r(), bx = x + Math.cos(an) * o * 1.5, by = y + Math.sin(an) * o;
      blot(a, S, bx, by, q * 0.75, "224,213,191", 0.6); blot(h, H, bx, by, q * 0.7, "196,196,196", 0.58);
    }
  }
  for (let i = 0; i < 40; i++) blot(a, S, r(), r(), 0.03 + r() * 0.12, r() < 0.55 ? "138,112,78" : "238,230,212", 0.07 + r() * 0.13);
  flecks(a, S, r, low ? 2200 : 7000, "246,240,226", "104,84,58", 0.3, () => (0.4 + r() * 1.5) * S / 700);
  flecks(h, H, r, 2600, "235,235,235", "20,20,20", 0.14, () => 1 + r() * 2);
  return { map: tex(ac), normal: normalMap(hc, low ? 2.6 : 3.6, 1) };
});

const FLAG_T = 2.8;
const makeFlags = bakedOnce((low) => {
  const S = low ? 512 : 1024, H = low ? 256 : 512, r = rng(23);
  const ac = canvas(S), a = ac.getContext("2d"), hc = canvas(H), h = hc.getContext("2d", { willReadFrequently: true });
  a.fillStyle = "rgb(74,62,48)"; a.fillRect(0, 0, S, S);
  h.fillStyle = "rgb(60,60,60)"; h.fillRect(0, 0, H, H);
  for (const st of courses(r, 0.19, 0.25, 0.55)) {
    const pts = stonePath(st, r, 0.0026, 0.035, 0.008);
    const v = (st.s - 0.5) * 40, warm = r() * 10;
    fillStone(a, pts, S, `rgb(${Math.round(146 + v + warm)},${Math.round(133 + v)},${Math.round(113 + v - warm)})`, true);
    const hv = Math.round(176 + r() * 40);
    fillStone(h, pts, H, `rgb(${hv},${hv},${hv})`, true);
    // Worn pale in the middle, a little grime toward the joints.
    blot(a, S, (st.x + st.w / 2) % 1, st.y + st.h / 2, Math.min(st.w, st.h) * 0.62, "180,167,145", 0.36);
  }
  for (let i = 0; i < 26; i++) blot(a, S, r(), r(), 0.04 + r() * 0.12, r() < 0.6 ? "104,86,62" : "212,200,178", 0.08 + r() * 0.12);
  // Hairline cracks and chisel scratches.
  a.lineCap = "round";
  for (let i = 0; i < 16; i++) {
    let x = r() * S, y = r() * S, ang = r() * 6.28;
    a.strokeStyle = `rgba(74,60,44,${0.18 + r() * 0.25})`; a.lineWidth = S / 1024 * (0.8 + r());
    a.beginPath(); a.moveTo(x, y);
    for (let k = 0; k < 7; k++) { ang += (r() - 0.5) * 1.1; x += Math.cos(ang) * S * 0.018; y += Math.sin(ang) * S * 0.018; a.lineTo(x, y); }
    a.stroke();
  }
  flecks(a, S, r, low ? 2200 : 7000, "228,216,194", "78,64,46", 0.26, () => (0.4 + r() * 1.3) * S / 640);
  flecks(h, H, r, 2600, "235,235,235", "40,40,40", 0.24, () => 1 + r() * 1.6);
  return { map: tex(ac), normal: normalMap(hc, low ? 1.8 : 2.6, 1) };
});

// Pale, near-neutral grain along U: vertex colours turn it into oak, pine or
// smoke-black joists, so every piece of timber in the room is one draw.
const makeWood = bakedOnce((low) => {
  const S = low ? 256 : 512, r = rng(7);
  const ac = canvas(S), a = ac.getContext("2d"), hc = canvas(S / 2), h = hc.getContext("2d", { willReadFrequently: true });
  a.fillStyle = "rgb(214,204,190)"; a.fillRect(0, 0, S, S);
  h.fillStyle = "rgb(150,150,150)"; h.fillRect(0, 0, S / 2, S / 2);
  const line = (y, amp, ph, al, wd, dark) => {
    for (const [c, K, col] of [[a, S, dark ? `rgba(96,74,52,${al})` : `rgba(248,240,226,${al})`], [h, S / 2, dark ? `rgba(30,30,30,${al})` : `rgba(240,240,240,${al})`]]) {
      c.strokeStyle = col; c.lineWidth = wd * K / 512;
      c.beginPath();
      for (let i = 0; i <= 16; i++) { const x = i / 16, yy = y + Math.sin(x * 6.2832 + ph) * amp + Math.sin(x * 12.566 + ph * 2) * amp * 0.4; i ? c.lineTo(x * K, yy * K) : c.moveTo(0, yy * K); }
      c.stroke();
    }
  };
  for (let i = 0; i < 260; i++) line(r(), 0.002 + r() * 0.012, r() * 6.28, 0.06 + r() * 0.24, 0.6 + r() * 2, r() < 0.68);
  for (let i = 0; i < 6; i++) {
    const x = r(), y = r();
    for (let k = 4; k > 0; k--) { a.strokeStyle = `rgba(84,60,40,${0.2 + (4 - k) * 0.1})`; a.lineWidth = S / 400; a.beginPath(); a.ellipse(x * S, y * S, k * 0.011 * S, k * 0.006 * S, 0, 0, 7); a.stroke(); }
    blot(a, S, x, y, 0.02, "70,48,32", 0.8);
  }
  return { map: tex(ac), normal: normalMap(hc, 1.6, 1) };
});

// A coarse weave for sacks and rope; plain things sample one pale texel of it.
const makeWeave = bakedOnce(() => {
  const S = 128, c = canvas(S), a = c.getContext("2d"), r = rng(5);
  a.fillStyle = "rgb(232,226,214)"; a.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 4) for (let x = 0; x < S; x += 4) {
    const v = 190 + r() * 60 | 0;
    a.fillStyle = `rgb(${v},${v - 6},${v - 18})`;
    if (((x + y) >> 2) & 1) a.fillRect(x, y + 0.6, 4, 2.6); else a.fillRect(x + 0.6, y, 2.6, 4);
  }
  a.fillStyle = "rgb(236,232,224)"; a.fillRect(0, 0, 10, 10);
  return tex(c);
});

// Where the spider lives: a few paler flags let into the floor (or a fresh
// patch of whitewash on the pier), laid a hair above the surface.
const slabTex = {};
function makePatch(kind) {
  if (!slabTex[kind]) {
    const S = 512, c = canvas(S), a = c.getContext("2d", { willReadFrequently: true }), r = rng(kind === "slab" ? 88 : 41);
    if (kind === "slab") {
      // Four flags of a paler stone, laid with the same dark joints as the rest.
      a.fillStyle = "rgb(74,62,48)"; a.fillRect(0, 0, S, S);
      for (const [x, y, w, h, v] of [[0, 0, 0.62, 0.66, 0], [0, 0.66, 0.44, 0.34, -9], [0.62, 0, 0.38, 0.45, -13], [0.62, 0.45, 0.38, 0.55, -4], [0.44, 0.66, 0.18, 0.34, -16]]) {
        fillStone(a, stonePath({ x, y, w, h }, r, 0.0055, 0.032, 0.012), S, `rgb(${188 + v},${175 + v},${150 + v})`, true);
        blot(a, S, x + w / 2, y + h / 2, Math.min(w, h) * 0.55, "214,203,181", 0.4);
      }
      a.globalCompositeOperation = "source-atop";
      for (let i = 0; i < 30; i++) blot(a, S, r(), r(), 0.04 + r() * 0.1, r() < 0.55 ? "128,108,82" : "216,206,186", 0.08 + r() * 0.14);
      flecks(a, S, r, 9000, "240,232,216", "96,78,56", 0.37, () => 0.5 + r() * r() * 3);
      // The mason's chisel, still slanting across each flag.
      for (let i = 0; i < 420; i++) { const x = r() * S, y = r() * S, l = 4 + r() * 14; a.strokeStyle = r() < 0.5 ? "rgba(236,228,210,.28)" : "rgba(112,94,70,.26)"; a.lineWidth = 0.7 + r(); a.beginPath(); a.moveTo(x, y); a.lineTo(x + l, y - l * 0.45); a.stroke(); }
      a.strokeStyle = "rgba(92,74,54,.5)"; a.lineWidth = 1.4;
      a.beginPath(); a.moveTo(S * 0.61, S * 0.2); a.lineTo(S * 0.5, S * 0.24); a.lineTo(S * 0.44, S * 0.21); a.lineTo(S * 0.36, S * 0.25); a.stroke();
    } else {
      // Brushed on, thin at the ends, so the stone still shows through.
      for (let i = 0; i < 230; i++) {
        const y = 0.1 + r() * 0.8, half = 0.42 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 0.5) / 0.47, 4)));
        const v = 192 + r() * 24 | 0, x0 = 0.5 - half * (0.55 + r() * 0.45), x1 = 0.5 + half * (0.55 + r() * 0.45), dy = (r() - 0.5) * 0.05;
        const g = a.createLinearGradient(x0 * S, 0, x1 * S, 0), rgb = `${v},${v - 10},${v - 30}`, al = 0.10 + r() * 0.16;
        g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.25, `rgba(${rgb},${al})`); g.addColorStop(0.75, `rgba(${rgb},${al})`); g.addColorStop(1, `rgba(${rgb},0)`);
        a.strokeStyle = g; a.lineWidth = 8 + r() * 22;
        a.beginPath(); a.moveTo(x0 * S, y * S); a.quadraticCurveTo(S * 0.5, (y + dy) * S, x1 * S, (y + dy * 0.4) * S); a.stroke();
      }
    }
    // Its relief is its own picture, shrunk: joints sink, scratches catch light.
    const hc = canvas(256), h = hc.getContext("2d", { willReadFrequently: true });
    h.fillStyle = "rgb(190,190,190)"; h.fillRect(0, 0, 256, 256); h.drawImage(c, 0, 0, 256, 256);
    slabTex[kind] = { map: tex(c, true, false), normal: normalMap(hc, 1.5, 0) };
  }
  const t = slabTex[kind];
  return { map: t.map.clone(), normalMap: t.normal.clone() };
}

const makeWeb = bakedOnce(() => {
  const S = 256, c = canvas(S), a = c.getContext("2d"), r = rng(12), n = 8, ang = [], len = [];
  for (let i = 0; i < n; i++) { ang.push((i / (n - 1)) * Math.PI / 2); len.push(0.78 + r() * 0.2); }
  a.strokeStyle = "rgba(240,236,226,.75)"; a.lineWidth = 1.1;
  for (let i = 0; i < n; i++) { a.beginPath(); a.moveTo(0, 0); a.lineTo(Math.cos(ang[i]) * len[i] * S, Math.sin(ang[i]) * len[i] * S); a.stroke(); }
  a.lineWidth = 0.8;
  for (let k = 1; k <= 10; k++) for (let i = 1; i < n; i++) {
    if (r() < 0.16) continue;
    const q = (k / 10.6) * S, p = (j, m) => [Math.cos(ang[j]) * len[j] * q * m, Math.sin(ang[j]) * len[j] * q * m];
    const [x0, y0] = p(i - 1, 1), [x1, y1] = p(i, 1), am = (ang[i - 1] + ang[i]) / 2;
    a.strokeStyle = `rgba(240,236,226,${0.3 + r() * 0.4})`;
    a.beginPath(); a.moveTo(x0, y0); a.quadraticCurveTo(Math.cos(am) * q * 0.76, Math.sin(am) * q * 0.76, x1, y1); a.stroke();
  }
  // Old webs are half dust.
  const g = a.createRadialGradient(0, 0, 0, 0, 0, S * 0.8);
  g.addColorStop(0, "rgba(226,220,206,.5)"); g.addColorStop(0.5, "rgba(226,220,206,.12)"); g.addColorStop(1, "rgba(226,220,206,0)");
  a.fillStyle = g; a.fillRect(0, 0, S, S);
  return tex(c, true, false);
});

const makeSoft = bakedOnce(() => {
  const c = canvas(64), a = c.getContext("2d"), g = a.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.45)"); g.addColorStop(0.6, "rgba(255,255,255,.1)"); g.addColorStop(1, "rgba(255,255,255,0)");
  a.fillStyle = g; a.fillRect(0, 0, 64, 64);
  return tex(c, true, false);
});
// Shaft: bright at the window (v = 1), gone before the floor, soft both sides.
const makeShaft = bakedOnce(() => {
  const W = 64, H = 128, c = canvas(W, H), a = c.getContext("2d"), img = a.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const across = Math.pow(Math.sin((x + 0.5) / W * Math.PI), 1.4), along = 1 - y / (H - 1);
    const v = 255 * across * Math.pow(along, 0.9) * (y < 6 ? y / 6 : 1), i = (y * W + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  a.putImageData(img, 0, 0);
  return tex(c, true, false);
});
// What the pane throws on the flags: two lights by two, soft.
const makeSpill = bakedOnce(() => {
  const S = 128, c = canvas(S), a = c.getContext("2d");
  a.fillStyle = "#000"; a.fillRect(0, 0, S, S);
  for (const [x, y] of [[14, 12], [68, 12], [14, 68], [68, 68]]) {
    for (let k = 0; k < 9; k++) { a.fillStyle = "rgba(255,255,255,.14)"; const o = (k - 4) * 1.6; a.fillRect(x + o, y + o, 46 - o * 2, 48 - o * 2); }
  }
  const g = a.createRadialGradient(64, 64, 20, 64, 64, 66);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.92)");
  a.fillStyle = g; a.fillRect(0, 0, S, S);
  return tex(c, true, false);
});
// Outside, at grass level: a strip of evening sky and the garden's edge.
const paneTex = {};
function makePane(top, low) {
  const key = top + low;
  if (!paneTex[key]) {
    const W = 128, H = 80, c = canvas(W, H), a = c.getContext("2d"), r = rng(9);
    const g = a.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, low);
    a.fillStyle = g; a.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) {
      const x = r() * W, h = 8 + r() * 22, l = (r() - 0.5) * 12;
      a.strokeStyle = r() < 0.5 ? "rgba(74,92,44,.9)" : "rgba(48,62,34,.9)"; a.lineWidth = 0.8 + r() * 1.4;
      a.beginPath(); a.moveTo(x, H); a.quadraticCurveTo(x + l * 0.2, H - h * 0.6, x + l, H - h); a.stroke();
    }
    paneTex[key] = tex(c, true, false);
  }
  return paneTex[key].clone();
}

// ---------- Merged geometry ----------
const _c = new THREE.Color();
class Batch {
  constructor() { this.parts = []; }
  // `shade(x,y,z)` multiplies the colour per vertex (contact shade, painted light).
  add(geo, color, matrix, shade) {
    if (matrix) geo.applyMatrix4(matrix);
    const p = geo.attributes.position, n = p.count, col = new Float32Array(n * 3);
    const own = geo.attributes.color;
    _c.set(color);
    for (let i = 0; i < n; i++) {
      const s = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
      const sr = s.length ? s[0] : s, sg = s.length ? s[1] : s, sb = s.length ? s[2] : s;
      col[i * 3] = _c.r * sr * (own ? own.getX(i) : 1);
      col[i * 3 + 1] = _c.g * sg * (own ? own.getY(i) : 1);
      col[i * 3 + 2] = _c.b * sb * (own ? own.getZ(i) : 1);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.parts.push(geo);
  }
  mesh(material, { cast = false, receive = true } = {}) {
    if (!this.parts.length) return null;
    const g = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    const m = new THREE.Mesh(g, material);
    m.castShadow = cast; m.receiveShadow = receive;
    m.userData.noCollide = true;
    return m;
  }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, "YXZ")), typeof s === "number" ? _s.set(s, s, s) : _s.set(...s));
// Flat colour: every vertex samples the weave's one plain texel.
function plain(geo) { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.03, 0.97); return geo; }

// A curved or flat sheet: `fn(u, v, out)` writes the point, uv is in metres of
// texture, and the winding is fixed to face `face`.
function sheet(nu, nv, fn, face, uvOf) {
  const P = [], U = [], I = [], p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    fn(i / nu, j / nv, p); P.push(p.x, p.y, p.z);
    const [a, b] = uvOf(p); U.push(a, b);
  }
  const W = nu + 1, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  const k = Math.floor(nv / 2) * W + Math.floor(nu / 2);
  A.fromArray(P, k * 3); B.fromArray(P, (k + 1) * 3).sub(A); C.fromArray(P, (k + W) * 3).sub(A);
  const flip = B.cross(C).dot(face) < 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

// ---------- The room ----------
// opts: { mood, lamp {x,y,z}, home {x,z} | null (wall trial), stand {kind,x,z,ry}, seed }
function buildCellar(opts) {
  const { mood, home, stand } = opts;
  const low = sceneQuality() === "low";
  const r = rng(opts.seed || 1);
  const group = new THREE.Group();
  group.name = "old-cellar";
  const wood = new Batch(), iron = new Batch(), matte = new Batch(), gloss = new Batch(), brick = new Batch(), stone = new Batch(), floor = new Batch();
  // Things you can't walk through (and the spider won't): axis-aligned boxes.
  // They also drive the baked contact shade.
  const solids = [];
  const solid = (x0, x1, z0, z1, y1, o = {}) => solids.push({ x0, x1, y0: o.y0 ?? FLOOR, y1, z0, z1, ...o });
  const seg = (hi, lo) => (low ? lo : hi);

  // ---- timber ----
  // A board: grain runs down its longest side, each one sampling its own strip.
  const board = (w, h, d, m, color, vary = 0.16) => {
    const g = new THREE.BoxGeometry(w, h, d), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const dim = [w, h, d], L = dim.indexOf(Math.max(w, h, d)), ou = r(), ov = r();
    for (let i = 0; i < P.count; i++) {
      const p = [P.getX(i), P.getY(i), P.getZ(i)], n = Math.abs(N.getX(i)) > 0.5 ? 0 : Math.abs(N.getY(i)) > 0.5 ? 1 : 2;
      const t = [0, 1, 2].filter((k) => k !== n), along = t.includes(L) ? L : t[0], across = t[0] === along ? t[1] : t[0];
      U.setXY(i, p[along] / 1.1 + ou, p[across] / 0.7 + ov);
    }
    _c.set(color).multiplyScalar(1 + (r() - 0.5) * vary * 2);
    wood.add(g, "#" + _c.getHexString(), m);
  };
  const crate = (x, y, z, w, h, d, ry, color, { open = true } = {}) => {
    const M = at(x, y, z, 0, ry), T = (lx, ly, lz) => M.clone().multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    const t = 0.018, rows = 3, sh = h / rows;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) board(0.035, h, 0.035, T(sx * (w / 2 - 0.035), h / 2, sz * (d / 2 - 0.035)), color);
    for (let k = 0; k < rows; k++) {
      const yy = sh * (k + 0.5);
      for (const sz of [-1, 1]) board(w, sh * 0.8, t, T(0, yy, sz * (d / 2 - t / 2)), color, 0.24);
      for (const sx of [-1, 1]) board(t, sh * 0.8, d - t * 2, T(sx * (w / 2 - t / 2), yy, 0), color, 0.24);
    }
    if (open) board(w - 0.04, t, d - 0.04, T(0, 0.02, 0), color);
    else for (let k = 0; k < 4; k++) board(w, t, d / 4 - 0.008, T(0, h - t / 2, (k - 1.5) * d / 4), color, 0.24);
    return M;
  };
  // Staves with a shadowed seam each, four hoops, a sunk head.
  const barrel = (x, y, z, R, H, o = {}) => {
    const M = at(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), n = seg(18, 12), rows = seg(8, 5);
    const rad = (t) => R * (0.83 + 0.17 * Math.sin(Math.PI * t));
    for (let s = 0; s < n; s++) {
      const a0 = s / n * Math.PI * 2, a1 = (s + 1) / n * Math.PI * 2, ov = r(), tint = 0.86 + r() * 0.28;
      const P = [], U = [], C = [], I = [];
      for (let j = 0; j <= rows; j++) for (let i = 0; i < 3; i++) {
        const a = mix(a0, a1, [0, 0.5, 1][i]), rr = rad(j / rows), v = (i === 1 ? 1 : 0.5) * tint;
        P.push(Math.sin(a) * rr, j / rows * H, Math.cos(a) * rr); U.push(j / rows * H / 1.1, ov + i * 0.05); C.push(v, v, v);
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
      g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
      wood.add(g, o.color || 0xa9764a, M);
    }
    for (const t of [0.035, 0.24, 0.76, 0.965]) {
      const h = 0.045 * H / 0.85, g = new THREE.CylinderGeometry(rad(t + 0.026) + 0.006, rad(t - 0.026) + 0.006, h, seg(24, 14), 1, true);
      iron.add(g, 0x3e3a36, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, t * H, 0)));
    }
    for (const t of o.both ? [0, 1] : [1]) {
      const g = new THREE.CircleGeometry(rad(t) - 0.008, seg(24, 14));
      g.applyMatrix4(at(0, t ? H - 0.03 : 0.03, 0, t ? -Math.PI / 2 : Math.PI / 2));
      const P = g.attributes.position, U = g.attributes.uv;
      for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / 1.1, P.getZ(i) / 0.5);
      wood.add(g, 0x9a6c44, M);
    }
  };

  // ---- pottery, glass, sacks ----
  const lathe = (prof, n) => new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), n);
  const JAR = [[0, 0], [0.05, 0], [0.055, 0.012], [0.056, 0.09], [0.05, 0.108], [0.041, 0.116], [0.041, 0.13]];
  const LID = [[0.045, 0.126], [0.046, 0.146], [0.04, 0.15], [0, 0.151]];
  const FILL = [0x6a2a20, 0x5e6434, 0x8e5630, 0x9c7a42, 0x4a2434, 0xa89e80, 0x633029, 0x767246];
  const jar = (x, y, z, s = 1) => {
    const col = FILL[Math.floor(r() * FILL.length)], n = seg(12, 8), sy = s * (0.9 + r() * 0.35);
    // Contents to the shoulder, pale glass above.
    gloss.add(plain(lathe(JAR, n)), col, at(x, y, z, 0, r() * 6, 0, [s, sy, s]), (a, b) => (b - y > 0.1 * sy ? [1.6, 1.7, 1.7] : 0.9 + (b - y) * 3));
    const cloth = r() < 0.45;
    (cloth ? matte : iron).add(plain(lathe(LID, n)), cloth ? [0xb4483a, 0xd8cdb4, 0x4d6f86][Math.floor(r() * 3)] : 0xa89a78, at(x, y, z, 0, 0, 0, [s, sy, s]));
  };
  const BOTTLE = [[0, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.16], [0.03, 0.19], [0.014, 0.215], [0.013, 0.27], [0.016, 0.272], [0.016, 0.285], [0, 0.285]];
  const bottle = (x, y, z, s = 1) => gloss.add(plain(lathe(BOTTLE, seg(10, 7))), [0x2c4a2a, 0x4a3018, 0x35543a, 0x6c4a1c][Math.floor(r() * 4)], at(x, y, z, 0, 0, 0, s));
  // Glazed to the shoulder, the foot left as raw clay.
  const CLAY = new THREE.Color(0x9c6242);
  const pot = (x, y, z, s, color, shiny) => {
    const G = new THREE.Color(color), raw = [CLAY.r / G.r, CLAY.g / G.g, CLAY.b / G.b];
    const g = plain(lathe([[0, 0], [0.12, 0], [0.16, 0.05], [0.2, 0.13], [0.228, 0.22], [0.236, 0.31], [0.222, 0.41], [0.182, 0.5], [0.135, 0.56], [0.112, 0.6], [0.13, 0.64], [0.135, 0.66], [0.11, 0.66], [0.1, 0.6]], seg(30, 14)));
    (shiny ? gloss : matte).add(g, color, at(x, y, z, 0, r() * 6, 0, s), (a, b) => { const t = (b - y) / s, v = 0.72 + 0.4 * clamp01(t / 0.6); return shiny && t < 0.17 ? raw.map((k) => k * v) : v; });
  };
  const sack = (x, z, s, ry, fill, fillCol) => {
    const n = seg(18, 12), prof = [[0, 0], [0.17, 0.0], [0.225, 0.05], [0.235, 0.16], [0.21, 0.3], [0.185, 0.38], [0.2, 0.42], [0.215, 0.41], [0.2, 0.37]];
    const g = lathe(prof, n), P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), th = Math.atan2(px, pz);
      const k = 1 + 0.06 * Math.sin(th * 3 + py * 9) + 0.045 * Math.sin(th * 5 - py * 14) * clamp01(py / 0.1);
      P.setXYZ(i, px * k, py, pz * k); U.setXY(i, U.getX(i) * 9, U.getY(i) * 5);
    }
    g.computeVertexNormals();
    matte.add(g, 0xb89a68, at(x, FLOOR, z, 0, ry, 0, s), (a, b) => 0.62 + 0.5 * clamp01((b + 1) / (0.35 * s)));
    for (let i = 0; i < seg(14, 9); i++) {
      const a = i * 2.4, q = 0.145 * Math.sqrt((i + 0.4) / 14);
      fill(x + Math.cos(a) * q * s, FLOOR + (0.385 + 0.05 * (1 - q / 0.15) + r() * 0.012) * s, z + Math.sin(a) * q * s, s, fillCol);
    }
    solid(x - 0.23 * s, x + 0.23 * s, z - 0.23 * s, z + 0.23 * s, FLOOR + 0.45 * s);
  };
  const potato = (x, y, z, s) => matte.add(plain(new THREE.SphereGeometry(0.044 * s, seg(8, 6), seg(6, 5))), [0xb08a58, 0xa67c4c, 0xbd9a6a][Math.floor(r() * 3)], at(x, y, z, r() * 3, r() * 3, r() * 3, [1.25, 0.86, 1]));
  const ONION = [[0, -0.036], [0.022, -0.032], [0.038, -0.008], [0.036, 0.014], [0.018, 0.034], [0.006, 0.046], [0.004, 0.07], [0, 0.072]];
  const onion = (x, y, z, s, col) => gloss.add(plain(lathe(ONION, seg(8, 6))), col || [0xb9702e, 0xc98438, 0x8a3348, 0xa85f28][Math.floor(r() * 4)], at(x, y, z, (r() - 0.5) * 1.6, r() * 6, (r() - 0.5) * 1.6, s));
  // A plait of onions or garlic on a nail.
  const braid = (x, y, z, col) => {
    matte.add(new THREE.CylinderGeometry(0.008, 0.014, 0.62, 5), 0xa88a55, at(x, y - 0.28, z));
    for (let i = 0; i < seg(13, 8); i++) { const a = i * 2.1, k = i / seg(13, 8); onion(x + Math.cos(a) * 0.045, y - 0.12 - k * 0.44, z + Math.sin(a) * 0.04, 0.95, col); }
  };
  const straw = (x, y, z, w, d, n, h = 0.05) => {
    matte.add(plain(new THREE.SphereGeometry(1, 10, 6)), 0xa98a4a, at(x, y, z, 0, 0, 0, [w / 2, h, d / 2]));
    for (let i = 0; i < n; i++) matte.add(plain(new THREE.BoxGeometry(0.16 + r() * 0.12, 0.003, 0.005)), r() < 0.5 ? 0xd8b868 : 0xc0a050,
      at(x + (r() - 0.5) * w * 0.9, y + h * 0.7 + r() * 0.03, z + (r() - 0.5) * d * 0.9, 0, r() * 6.28, (r() - 0.5) * 0.9));
  };
  const coil = (x, y, z, rx, ry, R) => {
    for (let k = 0; k < 6; k++) {
      const g = new THREE.TorusGeometry(R * (0.92 + r() * 0.16), 0.0125, seg(6, 4), seg(26, 14)), U = g.attributes.uv;
      for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 14, U.getY(i) * 1.5);
      matte.add(g, 0xc4a672, at(x, y, z, rx, ry, 0).multiply(at((r() - 0.5) * 0.012, (r() - 0.5) * 0.016, (k - 2.5) * 0.017, (r() - 0.5) * 0.1, (r() - 0.5) * 0.1)));
    }
  };
  // Shelves: `alongZ` for the side wall, otherwise across the back wall.
  const shelves = (x, z, len, dep, ys, alongZ, load) => {
    const col = 0x8f673f, B = (w, h, d, a, y, b) => (alongZ ? board(d, h, w, at(x + b, y, z + a), col) : board(w, h, d, at(x + a, y, z + b), col));
    const top = ys[ys.length - 1] + 0.42;
    for (const a of [-len / 2 + 0.03, len / 2 - 0.03]) for (const b of [-dep / 2 + 0.025, dep / 2 - 0.025]) B(0.045, top - FLOOR, 0.045, a, (top + FLOOR) / 2, b);
    ys.forEach((y, k) => {
      for (const b of [-dep / 4, dep / 4]) B(len, 0.026, dep / 2 - 0.008, 0, y, b);
      load(k, y + 0.013, (a, b) => (alongZ ? [x + b, z + a] : [x + a, z + b]));
    });
  };

  // ================= What's down here =================
  // Through the wide arch, under the window: this year's barrels.
  barrel(-2.35, FLOOR, -4.45, 0.36, 0.92, { ry: r() * 6 });
  barrel(-1.52, FLOOR, -4.52, 0.34, 0.86, { ry: r() * 6 });
  solid(-2.71, -1.99, -4.81, -4.09, -0.08); solid(-1.86, -1.18, -4.86, -4.18, -0.14);
  pot(-2.42, -0.08, -4.42, 0.62, 0x9c5a34, false);
  // The preserves, between the window and the pier.
  shelves(-0.18, -4.78, 1.25, 0.32, [-0.72, -0.28, 0.14, 0.54], false, (k, y, P) => {
    if (k === 0) { for (let i = 0; i < 3; i++) { const [x, z] = P(-0.4 + i * 0.4, 0); pot(x, y, z, 0.5, [0x395a52, 0x9c5a34, 0x4a5a5c][i], i !== 1); } return; }
    const n = seg(9, 6);
    for (let i = 0; i < n; i++) { const [x, z] = P(-0.54 + i * (1.08 / (n - 1)) + (r() - 0.5) * 0.02, (r() - 0.5) * 0.12); k === 3 && i % 3 === 1 ? bottle(x, y, z, 0.95) : jar(x, y, z, 0.95 + r() * 0.2); }
  });
  solid(-0.82, 0.46, -4.96, -4.6, 1.0);
  // Behind the narrow arch: crates of who knows what.
  crate(2.45, FLOOR, -4.4, 0.6, 0.42, 0.5, 0.12, 0xb98a58, { open: false });
  crate(2.5, FLOOR + 0.42, -4.42, 0.5, 0.36, 0.44, -0.16, 0xa77a4c, { open: false });
  barrel(1.75, FLOOR, -4.5, 0.3, 0.78, { color: 0x94683f });
  solid(2.12, 2.8, -4.7, -4.1, -0.2); solid(1.45, 2.05, -4.8, -4.2, -0.22);

  // Left wall, this side of the arch: the long shelves.
  shelves(-2.98, -1.05, 2.3, 0.36, [-0.74, -0.3, 0.12, 0.54], true, (k, y, P) => {
    if (k === 0) {
      for (let i = 0; i < 4; i++) { const [x, z] = P(-0.85 + i * 0.5, 0); pot(x, y, z, 0.46 + r() * 0.12, [0x9c5a34, 0x395a52, 0xb07448, 0x8a4f30][i], i === 1); }
      return;
    }
    const n = seg(15, 9), gap = 1 + Math.floor(r() * (n - 3));
    for (let i = 0; i < n; i++) {
      if (i === gap) continue;
      const [x, z] = P(-1.05 + i * (2.1 / (n - 1)), (r() - 0.5) * 0.14);
      if (k === 3 ? i % 2 === 0 : i > n - 4) bottle(x, y, z, 1); else jar(x, y, z, 0.95 + r() * 0.25);
    }
  });
  solid(-3.2, -2.8, -2.2, 0.1, 1.0);
  // …then the crates of straw and the winter's onions, and a rope on its peg.
  crate(-2.72, FLOOR, 0.62, 0.66, 0.36, 0.52, 0.1, 0xb98a58);
  straw(-2.72, FLOOR + 0.3, 0.62, 0.56, 0.42, seg(46, 16), 0.06);
  for (let i = 0; i < 6; i++) potato(-2.9 + i * 0.075, FLOOR + 0.37, 0.56 + (i % 2) * 0.13, 1);
  solid(-3.06, -2.38, 0.34, 0.9, FLOOR + 0.4);
  sack(-2.55, 1.32, 1.05, 0.4, onion);
  sack(-2.9, 1.72, 0.95, 1.9, potato);
  board(0.05, 0.09, 1.2, at(-3.15, 0.86, 1.1), 0x6f4e33);
  for (const z of [0.72, 1.1, 1.5]) iron.add(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), 0x3c3a38, at(-3.09, 0.86, z, 0, 0, Math.PI / 2 - 0.3));
  coil(-3.07, 0.6, 0.72, 0, Math.PI / 2, 0.2);
  braid(-3.05, 0.87, 1.1, 0); braid(-3.05, 0.87, 1.5, 0xe6dcc4);

  // Right wall: the bench, with a stool pulled up and a clamp nobody oiled.
  for (let i = 0; i < 4; i++) board(0.145, 0.045, 1.75, at(2.62 + i * 0.15, -0.16, -0.1), 0xa87c50);
  for (const z of [-0.9, 0.7]) { for (const x of [2.62, 3.05]) board(0.075, 0.82, 0.075, at(x, -0.59, z), 0x8d6540); board(0.5, 0.06, 0.05, at(2.84, -0.78, z), 0x8d6540); }
  board(0.42, 0.03, 1.6, at(2.86, -0.72, -0.1), 0x8d6540);
  solid(2.53, 3.2, -1.0, 0.8, -0.12);
  iron.add(new THREE.BoxGeometry(0.1, 0.1, 0.16), 0x3b3d3e, at(2.64, -0.08, 0.5)); iron.add(new THREE.BoxGeometry(0.1, 0.13, 0.045), 0x3b3d3e, at(2.52, -0.06, 0.5));
  iron.add(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 6), 0x9a9488, at(2.44, -0.08, 0.5, 0, 0, Math.PI / 2)); iron.add(new THREE.CylinderGeometry(0.007, 0.007, 0.17, 5), 0x9a9488, at(2.37, -0.08, 0.5, Math.PI / 2));
  crate(2.86, -0.135, -0.62, 0.38, 0.2, 0.3, 0.2, 0xb08454); for (let i = 0; i < 4; i++) bottle(2.75 + (i % 2) * 0.17, -0.12, -0.68 + (i >> 1) * 0.13, 0.95);
  jar(2.95, -0.135, -0.2, 1.1); jar(3.04, -0.135, -0.07, 1); pot(2.86, -0.7, 0.35, 0.5, 0x9c5a34, false); pot(2.86, -0.7, -0.5, 0.42, 0x395a52, true);
  // Mallet, left where it was.
  board(0.13, 0.075, 0.075, at(2.72, -0.098, 0.1, 0, 0.5), 0xb8895a); board(0.024, 0.024, 0.24, at(2.79, -0.11, 0.22, 0, 0.5), 0xcaa06c);
  // A sieve and a horseshoe hung over the bench.
  matte.add(plain(new THREE.CylinderGeometry(0.19, 0.19, 0.07, seg(24, 14), 1, true)), 0xc09a62, at(3.14, 0.72, -0.62, 0, 0, Math.PI / 2)); matte.add(plain(new THREE.CircleGeometry(0.185, seg(24, 14))), 0xd8c9a2, at(3.15, 0.72, -0.62, 0, -Math.PI / 2));
  iron.add(new THREE.TorusGeometry(0.075, 0.013, 5, seg(16, 10), 4.7), 0x77716a, at(3.145, 0.72, 0.1, 0, -Math.PI / 2, -0.78));
  // Ladder-back chair.
  {
    const C = at(2.3, FLOOR, 1.35, 0, -2.2), K = (w, h, d, x, y, z, rx = 0) => board(w, h, d, C.clone().multiply(at(x, y, z, rx)), 0x9a6b40);
    for (const sx of [-0.18, 0.18]) { K(0.034, 0.44, 0.034, sx, 0.22, 0.17); K(0.034, 0.95, 0.034, sx, 0.475, -0.17); K(0.024, 0.024, 0.34, sx, 0.17, 0); }
    for (const y of [0.58, 0.73, 0.88]) K(0.36, 0.06, 0.016, 0, y, -0.17);
    K(0.36, 0.024, 0.024, 0, 0.2, 0.17);
    const g = new THREE.BoxGeometry(0.4, 0.035, 0.38), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 6, U.getY(i) * 6);
    matte.add(g, 0xcdb074, C.clone().multiply(at(0, 0.45, 0)));
    solid(2.05, 2.55, 1.1, 1.6, FLOOR + 0.9);
  }
  // Right front: split logs for the stove upstairs.
  {
    const z0 = 2.35, R = 0.075;
    for (let row = 0; row < 6; row++) for (let i = 0; i < 11 - (row > 3 ? row - 2 : 0); i++) {
      const rr = R * (0.8 + r() * 0.35), y = FLOOR + R + row * R * 1.72, z = z0 + i * R * 2.02 + (row & 1) * R, len = 0.42 + r() * 0.05, n = seg(9, 6);
      const M = at(2.96, y, z, r() * 6, 0, 0).multiply(at(0, 0, 0, 0, 0, Math.PI / 2));
      const g = new THREE.CylinderGeometry(rr, rr, len, n, 1, true), U = g.attributes.uv; for (let k = 0; k < U.count; k++) U.setXY(k, U.getY(k) * 0.4, U.getX(k) * 0.8 + r());
      wood.add(g, [0x6e5138, 0x7d6148, 0x5e4430][Math.floor(r() * 3)], M);
      const cap = new THREE.CircleGeometry(rr, n), C = [], cu = cap.attributes.uv;
      for (let k = 0; k <= n + 1; k++) { const v = k === 0 ? 0.86 : 1; C.push(v, v, v); cu.setXY(k, cu.getX(k) * 0.12, cu.getY(k) * 0.2 + i * 0.13); }
      cap.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      wood.add(cap, [0xe0bd8a, 0xd4ac76, 0xe8c998][Math.floor(r() * 3)], M.clone().multiply(at(0, len / 2, 0, -Math.PI / 2)));
    }
    solid(2.72, 3.2, 2.25, 4.1, FLOOR + 0.82);
  }
  // Left front: the great pickling jars, cloth tied over the necks.
  for (const [z, s, c, sh] of [[2.7, 1.25, 0x395a52, true], [3.35, 1.38, 0xa9643c, false], [4.05, 1.12, 0x4a5a5c, true]]) {
    const x = -2.82 + (z === 3.35 ? -0.02 : 0.03); pot(x, FLOOR, z, s, c, sh);
    matte.add(plain(lathe([[0.17, 0.6], [0.15, 0.635], [0.14, 0.672], [0.1, 0.69], [0, 0.695]], seg(16, 10))), [0xd8cdb4, 0xb4483a, 0xcabfa4][z === 2.7 ? 1 : z === 3.35 ? 0 : 2], at(x, FLOOR, z, 0, 0, 0, s));
    solid(x - 0.24 * s, x + 0.24 * s, z - 0.24 * s, z + 0.24 * s, FLOOR + 0.66 * s);
  }
  // A broom by the steps.
  matte.add(plain(new THREE.CylinderGeometry(0.013, 0.013, 1.25, 6)), 0xb8925c, at(-0.42, -0.2, 5.3, 0.16, 0, 0.07)); matte.add(plain(new THREE.CylinderGeometry(0.03, 0.13, 0.34, seg(12, 8))), 0xc9a35a, at(-0.38, FLOOR + 0.17, 5.16, 0.16, 0, 0.07, [1, 1, 0.5]));

  // Where the trial's lantern stands: an upturned crate by the spider's slab,
  // or a keg at the foot of the pier.
  let standTop = FLOOR;
  if (stand.kind === "keg") {
    barrel(stand.x, FLOOR, stand.z, 0.2, 0.92, { color: 0xa8764a }); standTop = FLOOR + 0.892;
    solid(stand.x - 0.2, stand.x + 0.2, stand.z - 0.2, stand.z + 0.2, standTop, { near: true });
  } else {
    crate(stand.x, FLOOR, stand.z, 0.42, 0.2, 0.32, stand.ry || 0, 0xb98a58, { open: false }); standTop = FLOOR + 0.2;
    // Under the engine's knee-high threshold for auto colliders: it gets its
    // box below, like everything else here.
    solid(stand.x - 0.24, stand.x + 0.24, stand.z - 0.2, stand.z + 0.2, standTop, { near: true });
  }

  // ---- structure ----
  solid(PIER.x - PIER.w / 2, PIER.x + PIER.w / 2, PIER.z - PIER.d, PIER.z, ROOM.ceilY, { wall: true });
  solid(ROOM.x0, ARCHES[0].a0, PIER.z - PIER.d, PIER.z, ROOM.ceilY, { wall: true });
  solid(ARCHES[1].a1, ROOM.x1, PIER.z - PIER.d, PIER.z, ROOM.ceilY, { wall: true });

  // Soft contact shade: how boxed-in a point of floor or wall is.
  const contact = (x, y, z, own) => {
    let f = 1;
    for (const b of solids) {
      if (b === own || (own && b.wall)) continue;
      const dx = Math.max(b.x0 - x, 0, x - b.x1), dy = Math.max(b.y0 - y, 0, y - b.y1), dz = Math.max(b.z0 - z, 0, z - b.z1);
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 0.3) f = Math.min(f, mix(0.42, 1, smooth(-0.06, 0.3, d)));
    }
    return f;
  };
  const wob = (a, b) => Math.sin(a * 1.7 + 0.4) * Math.cos(b * 2.3) * 0.5 + Math.sin(a * 4.1 + b * 3.3) * 0.3 + Math.sin(a * 7.3 - b * 5.9) * 0.2;
  const WX = (WINDOW.x0 + WINDOW.x1) / 2, WY = (WINDOW.y0 + WINDOW.y1) / 2;
  const cool = new THREE.Color(mood.day), glow = mood.dayI;
  // Daylight is painted on: the wall round the window and the sill are the
  // only places the evening reaches, and that costs no light.
  const daylight = (x, y, z) => {
    const d2 = (x - WX) ** 2 + (y - WY) ** 2 * 1.4 + (z - ROOM.z0) ** 2;
    return glow * 1.5 * Math.exp(-d2 / 0.55);
  };
  const wallShade = (own) => (x, y, z) => {
    const h = y - FLOOR, w = wob(x + z * 1.3, y);
    let v = mix(0.66, 1, smooth(0, 0.85, h + w * 0.22)) * mix(0.56, 1, smooth(0, 0.45, ROOM.ceilY - y)) * (0.95 + w * 0.09);
    if (z < ROOM.z1 + 0.01) v *= mix(0.58, 1, smooth(0, 0.5, Math.min(x - ROOM.x0 + (Math.abs(x - ROOM.x0) < 0.05 ? 9 : 0), ROOM.x1 - x + (Math.abs(x - ROOM.x1) < 0.05 ? 9 : 0))));
    v *= contact(x, y, z, own);
    const dl = daylight(x, y, z), damp = 1 - smooth(0, 0.7, h + w * 0.25);
    return [v * (1 - damp * 0.04) + dl * cool.r, v * (1 - damp * 0.02) + dl * cool.g, v * (1 - damp * 0.10) + dl * cool.b];
  };
  // Bulge: old walls aren't plumb. Fades out at every edge so sheets meet.
  const edge = (a, a0, a1) => smooth(0, 0.3, Math.min(a - a0, a1 - a));
  const LIME = 0xf4ead6;
  const side = (x, dir) => stone.add(sheet(seg(56, 26), seg(14, 8), (u, v, p) => {
    const z = mix(ROOM.z0, ROOM.z1, u), y = mix(FLOOR, ROOM.ceilY, v);
    p.set(x + dir * 0.05 * (0.5 + 0.5 * wob(z, y)) * edge(z, ROOM.z0, ROOM.z1) * edge(y, FLOOR - 0.3, ROOM.ceilY), y, z);
  }, new THREE.Vector3(dir, 0, 0), (p) => [p.z / STONE_T, p.y / STONE_T]), LIME, null, wallShade());
  side(ROOM.x0, 1); side(ROOM.x1, -1);
  // A flat piece of cross wall between two x's, from `lo(x)` to the ceiling.
  const piece = (z, dir, a0, a1, lo, hi, own) => {
    const nu = Math.max(1, Math.round((a1 - a0) / seg(0.14, 0.28)));
    stone.add(sheet(nu, seg(12, 7), (u, v, p) => { const x = mix(a0, a1, u); p.set(x, mix(lo(x), hi, v), z); },
      new THREE.Vector3(0, 0, dir), (p) => [p.x * dir / STONE_T + z * 0.37, p.y / STONE_T]), LIME, null, wallShade(own));
  };
  const flat = (y) => () => y;
  const archCurve = (A) => {
    const s = (A.a1 - A.a0) / 2, rise = A.crown - A.spring, R = (s * s + rise * rise) / (2 * rise), cx = (A.a0 + A.a1) / 2, cy = A.crown - R;
    return { R, cx, cy, th: Math.asin(s / R), y: (x) => cy + Math.sqrt(Math.max(0, R * R - (x - cx) ** 2)) };
  };
  // Jambs, soffit and a ring of brick for one opening through a wall.
  const opening = (A, zf, zb, dirs) => {
    const K = archCurve(A), zm = (zf + zb) / 2, dep = Math.abs(zf - zb);
    for (const [x, d] of [[A.a0, 1], [A.a1, -1]]) stone.add(sheet(seg(4, 2), seg(8, 5), (u, v, p) => p.set(x, mix(A.y0 ?? FLOOR, A.spring, v), mix(zf, zb, u)), new THREE.Vector3(d, 0, 0), (p) => [p.z / STONE_T + x, p.y / STONE_T]), LIME, null, wallShade(true));
    const n = Math.round(2 * K.th * K.R / 0.095);
    for (let i = 0; i < n; i++) {
      const t = mix(-K.th, K.th, (i + 0.5) / n), rr = K.R + 0.085, step = 2 * K.th / n * K.R;
      const w = r(), g = plain(new THREE.BoxGeometry(step - 0.0035, 0.19, dep + 0.006)), P = g.attributes.position;
      for (let k = 0; k < P.count; k++) P.setX(k, P.getX(k) * (K.R + 0.085 + P.getY(k)) / K.R);   // wedge-cut
      brick.add(g, w < 0.3 ? 0x9c6850 : w < 0.55 ? 0x8d5a46 : w < 0.78 ? 0xa67c62 : 0xc2ad92, at(K.cx + Math.sin(t) * rr, K.cy + Math.cos(t) * rr, zm, 0, 0, -t), (x, y) => (y < K.cy + Math.cos(t) * (rr - 0.05) ? 0.8 : 1));
    }
    // Mortar behind the bricks. (They stand 3 mm proud, no more: the last
    // trial's spider climbs across them with 4 mm under its claws.)
    stone.add(sheet(seg(20, 10), 1, (u, v, p) => { const t = mix(-K.th, K.th, u), R = K.R + 0.012; p.set(K.cx + Math.sin(t) * R, K.cy + Math.cos(t) * R, mix(zf, zb, v)); }, new THREE.Vector3(0, -1, 0), (p) => [p.x / STONE_T, p.z / STONE_T]), 0xbfae90, null, 0);
    return K;
  };
  // The cross wall: both faces.
  const [AL, AR] = ARCHES, zf = PIER.z, zb = PIER.z - PIER.d;
  const KL = opening(AL, zf, zb), KR = opening(AR, zf, zb);
  for (const [z, d] of [[zf, 1], [zb, -1]]) {
    piece(z, d, ROOM.x0, AL.a0, flat(FLOOR), ROOM.ceilY, true); piece(z, d, AL.a0, AL.a1, KL.y, ROOM.ceilY, true);
    piece(z, d, AL.a1, AR.a0, flat(FLOOR), ROOM.ceilY, true); piece(z, d, AR.a0, AR.a1, KR.y, ROOM.ceilY, true);
    piece(z, d, AR.a1, ROOM.x1, flat(FLOOR), ROOM.ceilY, true);
  }
  // Back wall, round the window, and the well behind it (a splayed sill).
  piece(ROOM.z0, 1, ROOM.x0, WINDOW.x0, flat(FLOOR), ROOM.ceilY); piece(ROOM.z0, 1, WINDOW.x1, ROOM.x1, flat(FLOOR), ROOM.ceilY);
  piece(ROOM.z0, 1, WINDOW.x0, WINDOW.x1, flat(FLOOR), WINDOW.y0); piece(ROOM.z0, 1, WINDOW.x0, WINDOW.x1, flat(WINDOW.y1), ROOM.ceilY);
  {
    const W = WINDOW, zo = ROOM.z0 - W.depth, i0 = W.x0 + 0.13, i1 = W.x1 - 0.13, j0 = W.y0 + 0.16, uv = (p) => [p.x / STONE_T, p.z / STONE_T], uvS = (p) => [p.z / STONE_T, p.y / STONE_T];
    const lit = (k) => (x, y, z) => { const d = k * glow * mix(0.55, 1, (ROOM.z0 - z) / W.depth); return [0.55 + d * cool.r, 0.55 + d * cool.g, 0.55 + d * cool.b]; };
    stone.add(sheet(4, 3, (u, v, p) => p.set(mix(mix(W.x0, i0, v), mix(W.x1, i1, v), u), mix(W.y0, j0, v), mix(ROOM.z0, zo, v)), new THREE.Vector3(0, 1, 0), uv), LIME, null, lit(2.6));
    stone.add(sheet(4, 3, (u, v, p) => p.set(mix(mix(W.x0, i0, v), mix(W.x1, i1, v), u), W.y1, mix(ROOM.z0, zo, v)), new THREE.Vector3(0, -1, 0), uv), LIME, null, lit(0.7));
    for (const [a, b, d] of [[W.x0, i0, 1], [W.x1, i1, -1]]) stone.add(sheet(3, 4, (u, v, p) => p.set(mix(a, b, u), mix(mix(W.y0, j0, u), W.y1, v), mix(ROOM.z0, zo, u)), new THREE.Vector3(d, 0, 0), uvS), LIME, null, lit(d > 0 ? 1.9 : 1.2));
    // Frame, one mullion, two iron bars.
    const cx = (i0 + i1) / 2, cy = (j0 + W.y1) / 2, w = i1 - i0, h = W.y1 - j0;
    for (const y of [j0 + 0.015, W.y1 - 0.02]) board(w, 0.045, 0.05, at(cx, y, zo + 0.05), 0x6d5138);
    for (const x of [i0 + 0.02, cx, i1 - 0.02]) board(0.035, h, 0.045, at(x, cy, zo + 0.05), 0x6d5138);
    board(w, 0.028, 0.04, at(cx, cy, zo + 0.05), 0x6d5138);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: makePane(mood.sky[0], mood.sky[1]) }));
    pane.material.color.setScalar(mood.paneI); pane.position.set(cx, cy, zo + 0.012); pane.userData.noCollide = true;
    group.add(pane);
  }
  // Front wall: inward faces only, so the third-person opening shot can look
  // through it from outside. The steps go up through an arch to the house.
  {
    const S = STAIR, z = ROOM.z1, K = opening(S, z, z + 0.35);
    piece(z, -1, ROOM.x0, S.a0, flat(FLOOR), ROOM.ceilY); piece(z, -1, S.a0, S.a1, K.y, ROOM.ceilY); piece(z, -1, S.a1, ROOM.x1, flat(FLOOR), ROOM.ceilY);
    const zEnd = z + 0.1 + S.n * S.run, yTop = FLOOR + S.n * S.rise, uv = (p) => [(p.x + p.z) / STONE_T, (p.y + p.z * 0.3) / STONE_T];
    // Warmer toward the top: the kitchen door doesn't quite meet its frame.
    const warm = (k) => (x, y, zz) => { const t = clamp01((zz - z) / (zEnd - z)), v = k * mix(0.66, 1.7, t * t); return [v * mix(1, 1.35, t), v * mix(1, 1.08, t), v * mix(1, 0.78, t)]; };
    for (const [x, d] of [[S.a0, 1], [S.a1, -1]]) stone.add(sheet(6, 6, (u, v, p) => p.set(x, mix(FLOOR, 2.1, v), mix(z, zEnd + 0.4, u)), new THREE.Vector3(d, 0, 0), uv), LIME, null, warm(0.95));
    for (let i = 0; i < S.n; i++) {
      const y = FLOOR + (i + 1) * S.rise, zs = z + 0.1 + i * S.run;
      stone.add(sheet(6, 1, (u, v, p) => p.set(mix(S.a0, S.a1, u), y - S.rise + v * S.rise, zs + 0.012 * Math.sin(u * 9 + i)), new THREE.Vector3(0, 0, -1), uv), 0xcfc0a4, null, warm(0.62));
      stone.add(sheet(6, 1, (u, v, p) => p.set(mix(S.a0, S.a1, u), y - 0.014 * Math.sin(u * Math.PI), zs + v * (S.run + (i === S.n - 1 ? 0.5 : 0.02))), new THREE.Vector3(0, 1, 0), uv), 0xdccdb0, null, warm(0.95));
    }
    const dz = zEnd + 0.24, dw = S.a1 - S.a0, cx = (S.a0 + S.a1) / 2;
    for (let i = 0; i < 5; i++) { const w = dw / 5; const g = new THREE.PlaneGeometry(w - 0.008, 1.9); const U = g.attributes.uv; for (let k = 0; k < 4; k++) U.setXY(k, U.getY(k) * 1.6, U.getX(k) * 0.2 + i * 0.21); wood.add(g, i % 2 ? 0x8a6040 : 0x966a46, at(S.a0 + (i + 0.5) * w, yTop + 0.975, dz, 0, Math.PI), (x, y) => { const k = mix(2.6, 1.3, clamp01((y - yTop) / 1.4)); return [k * 1.15, k, k * 0.8]; }); }
    for (const y of [0.35, 1.45]) { const g = new THREE.PlaneGeometry(dw * 0.94, 0.13); wood.add(g, 0x7a5538, at(cx, yTop + y, dz - 0.02, 0, Math.PI), () => 1.6); }
    iron.add(new THREE.TorusGeometry(0.05, 0.009, 6, 16), 0x3c3a38, at(cx - 0.34, yTop + 0.92, dz - 0.05));
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(dw, 0.03), new THREE.MeshBasicMaterial({ color: 0xffc27a })); crack.rotation.y = Math.PI; crack.position.set(cx, yTop + 0.016, dz - 0.004); crack.userData.noCollide = true;
    group.add(crack);
  }
  // Overhead: boards between rough joists.
  {
    const zc = (ROOM.z0 + ROOM.z1) / 2, len = ROOM.z1 - ROOM.z0, n = 11, w = (ROOM.x1 - ROOM.x0) / n;
    for (let i = 0; i < n; i++) board(w - 0.01, 0.04, len, at(ROOM.x0 + (i + 0.5) * w, ROOM.ceilY + 0.02, zc), 0x86725a, 0.22);
    for (let z = ROOM.z0 + 0.35; z < ROOM.z1 - 0.1; z += 0.7) {
      if (z > zb - 0.12 && z < zf + 0.12) continue;
      board(ROOM.x1 - ROOM.x0, 0.17, 0.13, at(0, ROOM.ceilY - 0.085, z, (r() - 0.5) * 0.1, (r() - 0.5) * 0.02, (r() - 0.5) * 0.008), 0x6b5644, 0.2);
    }
  }
  // Flagstones, one sheet: worn pale down the middle, grimed at the walls.
  floor.add(sheet(seg(44, 22), seg(72, 34), (u, v, p) => p.set(mix(ROOM.x0, ROOM.x1, u), FLOOR, mix(ROOM.z0, ROOM.z1 + 0.12, v)), new THREE.Vector3(0, 1, 0), (p) => [p.x / FLAG_T + 0.13, p.z / FLAG_T]),
    0xffffff, null, (x, y, z) => {
      const w = wob(x * 0.8, z * 0.7), e = Math.min(x - ROOM.x0, ROOM.x1 - x, z - ROOM.z0, ROOM.z1 - z + 0.4);
      const v = mix(0.5, 1, smooth(-0.05, 0.75, e + w * 0.12)) * contact(x, FLOOR, z) * (0.96 + w * 0.12) * mix(0.9, 1.06, smooth(1.9, 0.5, Math.abs(x)));
      const d = glow * 0.5 * Math.exp(-((x - WX - 0.2) ** 2 + (z + 4.1) ** 2) / 1.1);
      return [v + d * cool.r, v * 0.985 + d * cool.g, v * 0.95 + d * cool.b];
    });

  // ---- materials ----
  const S = makeStone(), F = makeFlags(), W = makeWood(), weave = makeWeave();
  const env = 0.26, mats = {
    stone: new THREE.MeshStandardMaterial({ map: S.map, normalMap: S.normal, normalScale: new THREE.Vector2(0.8, 0.8), vertexColors: true, roughness: 0.96, envMapIntensity: env }),
    floor: new THREE.MeshStandardMaterial({ map: F.map, normalMap: F.normal, normalScale: new THREE.Vector2(0.6, 0.6), vertexColors: true, roughness: 0.86, envMapIntensity: env }),
    wood: new THREE.MeshStandardMaterial({ map: W.map, normalMap: low ? null : W.normal, normalScale: new THREE.Vector2(0.5, 0.5), vertexColors: true, roughness: 0.84, envMapIntensity: env }),
    matte: new THREE.MeshStandardMaterial({ map: weave, vertexColors: true, roughness: 0.96, envMapIntensity: env }),
    iron: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45, envMapIntensity: 0.8 }),
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, envMapIntensity: 0.75 }),
  };
  const add = (b, m, o) => { const x = b.mesh(m, o); if (x) group.add(x); return x; };
  add(stone, mats.stone); add(brick, mats.matte); add(floor, mats.floor);
  add(wood, mats.wood, { cast: true }); add(matte, mats.matte, { cast: true }); add(iron, mats.iron, { cast: true }); add(gloss, mats.gloss, { cast: true });

  // The spider's own patch of pale ground.
  {
    const onWall = !home, m = new THREE.Mesh(new THREE.PlaneGeometry(onWall ? 0.94 : 1.3, onWall ? 1.5 : 1.1), new THREE.MeshStandardMaterial({
      ...makePatch(onWall ? "wash" : "slab"), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.9, envMapIntensity: env }));
    if (onWall) m.position.set(PIER.x, 0.42, PIER.z + 0.002);
    else { m.rotation.x = -Math.PI / 2; m.position.set(home.x, FLOOR + 0.002, home.z); }
    m.receiveShadow = true; m.userData.noCollide = true; m.renderOrder = 1;
    group.add(m);
  }
  // Cobwebs: in the corners nobody dusts.
  {
    const parts = [], web = (o, u, v, s) => {
      const g = new THREE.BufferGeometry(), O = new THREE.Vector3(...o), A = new THREE.Vector3(...u).multiplyScalar(s), B = new THREE.Vector3(...v).multiplyScalar(s);
      const p = [O, O.clone().add(A), O.clone().add(A).add(B), O.clone().add(B)];
      g.setAttribute("position", new THREE.Float32BufferAttribute(p.flatMap((q) => q.toArray()), 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
      parts.push(g);
    };
    const c = ROOM.ceilY - 0.02, j = ROOM.ceilY - 0.19;
    web([ROOM.x0 + 0.03, c, zf - 0.02], [0.75, -0.18, 0.55], [0.12, -0.85, 0.3], 0.72);
    web([ROOM.x1 - 0.03, c, zf - 0.02], [-0.75, -0.18, 0.5], [-0.12, -0.85, 0.3], 0.62);
    web([ROOM.x0 + 0.05, c, ROOM.z0 + 0.02], [0.8, -0.1, 0.3], [0.2, -0.8, 0.35], 0.8);
    web([WINDOW.x0 + 0.13, WINDOW.y1, ROOM.z0 - 0.42], [0.95, 0, 0], [0, -0.95, 0], 0.4);
    web([ROOM.x1 - 0.04, j, 0.97], [-0.1, -0.85, 0.2], [-0.8, 0.02, 0.06], 0.5);
    web([ROOM.x0 + 0.04, j, 1.62], [0.85, 0.02, 0.05], [0.1, -0.9, 0.12], 0.46);
    web([ROOM.x0 + 0.02, c, ROOM.z1 - 0.02], [0.85, -0.05, -0.35], [0.1, -0.85, -0.3], 0.7);
    web([-2.82, 0.51, -2.16], [0.02, -0.4, 0.02], [0.02, 0, 0.75], 0.42);
    const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ map: makeWeb(), color: 0xe9e4d8, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }));
    parts.forEach((g) => g.dispose());
    m.userData.noCollide = m.userData.noPick = true; group.add(m);
  }
  // The shaft of evening light, and where it lands.
  const addv = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false };
  const shaftMat = new THREE.MeshBasicMaterial({ map: makeShaft(), color: mood.day, opacity: 0.30 * mood.dayI, side: THREE.DoubleSide, ...addv });
  {
    const dir = new THREE.Vector3(0.52, -0.62, 0.62).normalize(), L = 2.7, parts = [];
    const quad = (o, w, wv) => {
      const g = new THREE.BufferGeometry(), a = o.clone().addScaledVector(wv, -w / 2), b = o.clone().addScaledVector(wv, w / 2), grow = 1.25;
      const c = o.clone().addScaledVector(dir, L).addScaledVector(wv, w / 2 * grow), d = o.clone().addScaledVector(dir, L).addScaledVector(wv, -w / 2 * grow);
      g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, d].flatMap((q) => q.toArray()), 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
      parts.push(g);
    };
    const c0 = new THREE.Vector3(WX, WY + 0.05, ROOM.z0 - 0.1), X = new THREE.Vector3(1, 0, 0), Yp = new THREE.Vector3(0, 1, 0.8).normalize();
    for (const k of [-0.2, 0, 0.2]) quad(c0.clone().addScaledVector(Yp, k), 0.78, X);
    for (const k of [-0.2, 0.18]) quad(c0.clone().addScaledVector(X, k), 0.6, Yp);
    const m = new THREE.Mesh(mergeGeometries(parts), shaftMat); parts.forEach((g) => g.dispose());
    m.userData.noCollide = m.userData.noPick = true; m.renderOrder = 3; group.add(m);
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.25), new THREE.MeshBasicMaterial({ map: makeSpill(), color: mood.day, opacity: 0.34 * mood.dayI, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...addv }));
    spill.rotation.set(-Math.PI / 2, 0, -0.62); spill.position.set(WX + 1.42, FLOOR + 0.004, ROOM.z0 + 1.72); spill.userData.noCollide = true; spill.renderOrder = 2;
    group.add(spill);
  }

  // ---- the hanging bulb ----
  const L = opts.lamp, lamp = new THREE.Group();
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x2a1c0c, emissive: mood.bulbC, emissiveIntensity: 3.2 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), bulbMat);
  const shadeGeo = lathe([[0.022, 0.1], [0.03, 0.075], [0.06, 0.06], [0.17, 0.0], [0.176, -0.006], [0.168, -0.004], [0.058, 0.05], [0.0, 0.055]], seg(28, 16));
  const shade = new THREE.Mesh(shadeGeo, new THREE.MeshStandardMaterial({ color: 0x3f6a5c, roughness: 0.42, metalness: 0.1, side: THREE.DoubleSide, envMapIntensity: 0.6, emissive: 0x2c1a08, emissiveIntensity: 0.5 }));
  const cordLen = ROOM.ceilY - 0.1 - L.y;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, cordLen, 5), new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.9 }));
  shade.position.y = 0.015; cord.position.y = 0.1 + cordLen / 2;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeSoft(), color: mood.bulbC, opacity: 0.6, ...addv }));
  halo.scale.setScalar(0.62); halo.position.y = -0.01;
  lamp.add(bulb, shade, cord, halo);
  lamp.traverse((o) => { o.userData.noCollide = o.userData.noPick = true; });
  lamp.position.set(L.x, L.y, L.z);
  group.add(lamp);

  // ---- lights: the bulb throws a cone (the one shadow) and fills the room ----
  const spot = new THREE.SpotLight(mood.bulbC, mood.spotI, 9, 1.0, 0.9, 2);
  spot.position.set(L.x, L.y - 0.02, L.z); spot.target.position.set(L.tx, L.ty, L.tz);
  spot.castShadow = true;
  {
    const q = sceneQuality(), sh = spot.shadow;
    sh.mapSize.setScalar(q === "high" ? 2048 : q === "medium" ? 1024 : 512);
    // The phone's 512 map covers the middle of the cone only: enough for the
    // spider, the crate and your own feet, at a texel small enough to show legs.
    sh.focus = q === "low" ? 0.6 : 0.85;
    sh.camera.near = 0.3; sh.camera.far = 6; sh.bias = -0.0006; sh.normalBias = 0.006;
  }
  const point = new THREE.PointLight(mood.bulbC, mood.pointI, 11, 1.6);
  point.position.set(L.x, L.y - 0.06, L.z);
  const hemi = new THREE.HemisphereLight(mood.fillC, mood.groundC, mood.fillI);
  // Follows the spider: a breath of extra light on whatever it stands on.
  const pool = new THREE.PointLight(0xfff0da, 0, 2.6, 2);
  group.add(spot, spot.target, point, hemi, pool);
  // Contact shade under the spider. The one real shadow has a texel wider than
  // its legs; this is what sets it ON the stone, and what makes it a dot you
  // can find from the steps.
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: makeSoft(), color: 0x000000, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  if (home) blob.rotation.x = -Math.PI / 2;
  blob.userData.noCollide = blob.userData.noPick = true; blob.renderOrder = 2;
  group.add(blob);

  // ---- dust, in the shaft and under the lamp ----
  const nDust = seg(sceneQuality() === "high" ? 90 : 60, 26), dPos = new Float32Array(nDust * 3), dVel = [];
  const spawn = (i) => {
    if (i % 2) { const t = Math.random(); dPos.set([WX + 0.51 * t * 2.7 + (Math.random() - 0.5) * 0.8, WY - 0.62 * t * 2.7 + (Math.random() - 0.5) * 0.4, ROOM.z0 + 0.61 * t * 2.7 + (Math.random() - 0.5) * 0.4], i * 3); }
    else { const a = Math.random() * 6.28, q = Math.random() * 1.1; dPos.set([L.x + Math.cos(a) * q, FLOOR + Math.random() * (L.y + 1), L.z + Math.sin(a) * q], i * 3); }
  };
  for (let i = 0; i < nDust; i++) { spawn(i); dVel.push([(Math.random() - 0.5) * 0.03, -0.012 - Math.random() * 0.022, (Math.random() - 0.5) * 0.03, Math.random() * 6.28]); }
  const dGeo = new THREE.BufferGeometry(), dAttr = new THREE.BufferAttribute(dPos, 3); dAttr.setUsage(THREE.DynamicDrawUsage);
  dGeo.setAttribute("position", dAttr);
  const dust = new THREE.Points(dGeo, new THREE.PointsMaterial({ size: 0.014, map: makeSoft(), color: 0xffe6c2, opacity: 0.5, sizeAttenuation: true, ...addv }));
  dust.frustumCulled = false; dust.userData.noCollide = dust.userData.noPick = true; dust.renderOrder = 4;
  group.add(dust);

  // ---- colliders ----
  // The set is a handful of merged meshes, and the engine sizes a collider
  // from each mesh's own box — so it gets plain hidden boxes instead.
  const hidden = new THREE.MeshBasicMaterial(), proxies = [];
  const proxy = (b, h) => {
    const y1 = Math.max(b.y1, h || -9), m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, y1 - b.y0, b.z1 - b.z0), hidden);
    m.position.set((b.x0 + b.x1) / 2, (b.y0 + y1) / 2, (b.z0 + b.z1) / 2);
    m.visible = false; m.userData.noPick = true;
    group.add(m); proxies.push(m);
    return m;
  };
  for (const b of solids) proxy(b, b.near ? FLOOR + 0.32 : 0);
  const T = 0.3, lid = { x0: ROOM.x0 - T, x1: ROOM.x1 + T, z0: ROOM.z0 - T, z1: ROOM.z1 };
  const walls = [
    proxy({ ...lid, x1: ROOM.x0, y0: FLOOR, y1: ROOM.ceilY }), proxy({ ...lid, x0: ROOM.x1, y0: FLOOR, y1: ROOM.ceilY }),
    proxy({ ...lid, z1: ROOM.z0, y0: FLOOR, y1: ROOM.ceilY }), proxy({ ...lid, y0: ROOM.ceilY, y1: ROOM.ceilY + T }),
  ];
  walls.forEach((m) => { m.userData.noCollide = true; });

  return {
    group, room: ROOM, pier: PIER, solids, standTop,
    // What a third-person camera may not pass: walls, ceiling, the cross wall.
    blockers: proxies.filter((m, i) => i >= solids.length || solids[i].wall),
    lamp, bulbMat, spot, point, hemi, pool, blob,
    tick(t, d) {
      for (let i = 0; i < nDust; i++) {
        const v = dVel[i];
        dPos[i * 3] += v[0] * d + Math.sin(t + v[3]) * 0.03 * d;
        dPos[i * 3 + 1] += v[1] * d;
        dPos[i * 3 + 2] += v[2] * d + Math.cos(t * 0.9 + v[3]) * 0.03 * d;
        if (dPos[i * 3 + 1] < FLOOR + 0.03) spawn(i);
      }
      dAttr.needsUpdate = true;
    },
    dispose() {
      if (group.parent) group.parent.remove(group);
      group.traverse((o) => {
        if (o.isLight && o.dispose) o.dispose();
        if (o.geometry) o.geometry.dispose();
        if (o.material) { for (const k in o.material) { const v = o.material[k]; if (v && v.isTexture) v.dispose(); } o.material.dispose(); }
      });
    },
  };
}

export { buildCellar, ROOM as CELLAR_ROOM, PIER as CELLAR_PIER };
