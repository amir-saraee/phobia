// The Narrow Passage — tight spaces (claustrophobia).

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { IS_COARSE_POINTER, IS_LOW_POWER, sceneQuality, texAniso } from "../renderer.js";
import { sceneContext } from "../scene-context.js";
import { makePlankMaps, makePlasterMaps, makeRugMaps } from "../textures.js";
import { _hexMix } from "../creature-kit.js";
import { makeCreatureCoach } from "../coach.js";
import { active } from "../live.js";

// ---------- Painted things ----------
// One sheet for everything with a picture on it, the town outside the windows
// and the scanner room's mural: each baked once per tier and language.
const ART = {   // u0, v0 (from the top), u1, v1 on the sheet
  notice: [0, 0, 0.5, 0.3125], white: [0.5, 0, 1, 0.3125],
  land: [0, 0.3125, 0.25, 0.5], fern: [0.25, 0.3125, 0.4375, 0.5625], sail: [0.4375, 0.3125, 0.625, 0.5625], screen: [0.625, 0.3125, 0.9375, 0.5],
  clock: [0, 0.5, 0.125, 0.625], exit: [0.625, 0.5, 0.8125, 0.59375], mr: [0.8125, 0.5, 0.90625, 0.59375], phone: [0.90625, 0.5, 1, 0.59375],
  load: [0, 0.63, 0.156, 0.84], floors: [0.25, 0.5625, 0.4375, 0.8125], cards: [0.4375, 0.5625, 0.625, 0.6875], month: [0.4375, 0.6875, 0.5625, 0.8125],
  card: [0.625, 0.625, 0.8125, 0.8125], fuse: [0.8125, 0.625, 1, 0.8125], tech: [0, 0.844, 0.25, 1], page: [0.25, 0.844, 0.375, 1], kid: [0.375, 0.844, 0.5625, 1],
};
const _sheets = new Map();
function painted(name, w, h, paint, extra = "") {
  const q = sceneQuality(), key = name + q + extra;
  if (!_sheets.has(key)) {
    const k = name === "art" ? (q === "high" ? 2 : 1) : q === "low" ? 0.5 : 1, c = document.createElement("canvas"); c.width = w * k; c.height = h * k;
    paint(c.getContext("2d"), w * k, h * k);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = texAniso(); _sheets.set(key, t);
  }
  return _sheets.get(key).clone();
}
const _rnd = (a, b) => a + Math.random() * (b - a);
function placeArt() {
  const fa = document.documentElement.lang === "fa";
  return painted("art", 1024, 1024, (g, S) => {
    const fill = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const disc = (col, x, y, r) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); };
    const poly = (col, pts) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.fill(); };
    const line = (col, lw, pts) => { g.strokeStyle = col; g.lineWidth = lw; g.lineCap = "round"; g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.stroke(); };
    const text = (s, x, y, px, col) => { g.fillStyle = col; g.font = `700 ${px}px ${fa ? "Vazirmatn, Tahoma" : "Trebuchet MS"}, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, x, y); };
    const num = (n) => (window.fnum ? window.fnum(n) : String(n));
    const cell = (k, paint) => { const [a, b, u, v] = ART[k], w = (u - a) * S, h = (v - b) * S; g.save(); g.beginPath(); g.rect(a * S, b * S, w, h); g.clip(); g.translate(a * S, b * S); paint(w, h); g.restore(); };
    const scribble = (x, y, w, n, gap, col) => { for (let i = 0; i < n; i++) fill(col, x, y + i * gap, w * _rnd(0.55, 1), Math.max(1, gap * 0.28)); };
    const pin = (x, y, col) => { disc("rgba(0,0,0,.25)", x + 1, y + 2, S / 190); disc(col, x, y, S / 200); };
    cell("notice", (w, h) => {                    // cork, and what people pin to it
      fill("#b98d5c", 0, 0, w, h); for (let i = 0; i < 2600; i++) fill(`rgba(${Math.random() < 0.5 ? "80,48,20" : "240,205,150"},${_rnd(0.05, 0.3)})`, _rnd(0, w), _rnd(0, h), 2, 2);
      const sheet = (x, y, a, b, rot, col, draw) => { g.save(); g.translate(x * w, y * h); g.rotate(rot); fill("rgba(40,20,5,.28)", 3, 4, a * w, b * h); fill(col, 0, 0, a * w, b * h); draw && draw(a * w, b * h); pin(a * w / 2, 5, ["#c8452f", "#2f6fa8", "#e0b030"][Math.floor(Math.random() * 3)]); g.restore(); };
      sheet(0.04, 0.10, 0.23, 0.56, -0.03, "#fbf6e8", (a, b) => { fill("#d9674a", a * 0.1, b * 0.1, a * 0.8, b * 0.16); scribble(a * 0.12, b * 0.36, a * 0.76, 8, b * 0.07, "#8a8578"); });
      sheet(0.31, 0.07, 0.30, 0.42, 0.02, "#eaf1f4", (a, b) => { fill("#8fbcd4", 0, b * 0.12, a, b * 0.5); poly("#5f8f6a", [[0, b * 0.62], [a * 0.35, b * 0.3], [a * 0.6, b * 0.62]]); poly("#7aa87c", [[a * 0.35, b * 0.62], [a * 0.72, b * 0.22], [a, b * 0.62]]); scribble(a * 0.12, b * 0.72, a * 0.76, 3, b * 0.09, "#6d7a84"); });
      sheet(0.65, 0.12, 0.14, 0.24, 0.05, "#ffe27a", (a, b) => scribble(a * 0.14, b * 0.3, a * 0.7, 4, b * 0.16, "#8a6d1c")); sheet(0.82, 0.08, 0.14, 0.24, -0.06, "#f7b4a0", (a, b) => scribble(a * 0.14, b * 0.3, a * 0.7, 3, b * 0.18, "#8a4030"));
      sheet(0.64, 0.46, 0.31, 0.44, -0.02, "#fdfbf4", (a, b) => { text("♪", a * 0.24, b * 0.48, b * 0.6, "#7b5a9e"); scribble(a * 0.46, b * 0.28, a * 0.44, 5, b * 0.13, "#9a93a4"); });
      sheet(0.33, 0.58, 0.26, 0.34, 0.03, "#dff0d8", (a, b) => { for (let i = 0; i < 4; i++) { line("#5b8a4c", 2, [[a * 0.12, b * (0.3 + i * 0.17)], [a * 0.17, b * (0.36 + i * 0.17)], [a * 0.25, b * (0.24 + i * 0.17)]]); fill("#8aa582", a * 0.34, b * (0.29 + i * 0.17), a * _rnd(0.3, 0.55), 2); } });
      sheet(0.05, 0.74, 0.21, 0.20, 0.02, "#cfe2f2", (a, b) => scribble(a * 0.1, b * 0.36, a * 0.8, 3, b * 0.2, "#55708a"));
    });
    cell("white", (w, h) => {                     // last meeting's plan: a village fair
      fill("#f7f8f5", 0, 0, w, h); for (let i = 0; i < 26; i++) fill("rgba(120,140,160,.05)", _rnd(0, w), _rnd(0, h), w * 0.12, h * 0.03);
      const B = "#2a5db0", R = "#c0392b", G = "#1e7a4a", k = S / 1024;
      [[0.06, 0.16, B], [0.27, 0.34, R], [0.48, 0.16, G], [0.69, 0.34, B]].forEach(([x, y, c], i) => { g.strokeStyle = c; g.lineWidth = 3.4 * k; g.strokeRect(x * w, y * h, w * 0.15, h * 0.19); scribble((x + 0.02) * w, (y + 0.06) * h, w * 0.10, 2, h * 0.055, c); if (i < 3) line("#444", 2.4 * k, [[(x + 0.155) * w, (y + 0.10) * h], [(x + 0.205) * w, (y + (i % 2 ? -0.09 : 0.27)) * h]]); });
      line(R, 3 * k, [[w * 0.10, h * 0.92], [w * 0.10, h * 0.62], [w * 0.10, h * 0.92], [w * 0.40, h * 0.92]]); line(B, 4 * k, [[w * 0.12, h * 0.86], [w * 0.19, h * 0.80], [w * 0.26, h * 0.82], [w * 0.36, h * 0.66]]);
      for (let i = 0; i < 4; i++) { g.strokeStyle = G; g.lineWidth = 2.4 * k; g.strokeRect(w * 0.50, h * (0.62 + i * 0.085), h * 0.045, h * 0.045); if (i < 3) line(G, 3 * k, [[w * 0.503, h * (0.64 + i * 0.085)], [w * 0.512, h * (0.66 + i * 0.085)], [w * 0.532, h * (0.605 + i * 0.085)]]); fill("#555", w * 0.55, h * (0.635 + i * 0.085), w * _rnd(0.12, 0.22), 3 * k); }
      disc("#f3c22e", w * 0.90, h * 0.72, h * 0.07); for (let i = 0; i < 8; i++) line("#f3c22e", 3 * k, [[w * 0.90 + Math.cos(i * 0.785) * h * 0.10, h * 0.72 + Math.sin(i * 0.785) * h * 0.10], [w * 0.90 + Math.cos(i * 0.785) * h * 0.14, h * 0.72 + Math.sin(i * 0.785) * h * 0.14]]);
    });
    cell("land", (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#f2c79a"); q.addColorStop(0.6, "#f8e6c6"); g.fillStyle = q; g.fillRect(0, 0, w, h); disc("#fff2d2", w * 0.70, h * 0.36, h * 0.11); [["#a9b7b4", 0.52, 0.07], ["#7f9d92", 0.62, 0.09], ["#567a6a", 0.75, 0.07], ["#3b5a4c", 0.88, 0.05]].forEach(([c, y, a], k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= 24; x++) g.lineTo(x / 24 * w, h * (y - a * Math.sin(x * 0.42 + k * 1.9) - a * 0.4 * Math.sin(x * 1.1 + k))); g.lineTo(w, h); g.fill(); }); });
    cell("fern", (w, h) => { fill("#f4efe2", 0, 0, w, h); for (const [x0, lean, c] of [[0.5, 0, "#4f7a55"], [0.36, -0.20, "#6f9a68"], [0.64, 0.20, "#3f6a4c"]]) { line(c, w * 0.014, [[w * 0.5, h * 0.94], [w * (x0 + lean * 0.4), h * 0.5], [w * (x0 + lean), h * 0.14]]); for (let i = 0; i < 11; i++) { const u = i / 11, x = w * (0.5 + (x0 - 0.5 + lean) * u), y = h * (0.82 - u * 0.66), l = w * 0.19 * (1 - u * 0.75); for (const s of [-1, 1]) { g.save(); g.translate(x, y); g.rotate(s * (0.95 - u * 0.3) - 1.57 + (s < 0 ? 0 : 0)); g.fillStyle = c; g.beginPath(); g.ellipse(l * 0.5, 0, l * 0.5, l * 0.15, 0, 0, 6.29); g.fill(); g.restore(); } } } });
    cell("sail", (w, h) => { fill("#efe6d4", 0, 0, w, h); disc("#dc7f4e", w * 0.60, h * 0.34, w * 0.20); for (let i = 0; i < 5; i++) { g.fillStyle = ["#2f5d73", "#3f7688", "#5d95a0", "#8ab7b8", "#c4d8d0"][4 - i]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= 20; x++) g.lineTo(x / 20 * w, h * (0.56 + i * 0.09 + 0.022 * Math.sin(x * 0.7 + i * 2))); g.lineTo(w, h); g.fill(); } poly("#fbf7ec", [[w * 0.34, h * 0.60], [w * 0.34, h * 0.36], [w * 0.50, h * 0.60]]); poly("#7a3f2c", [[w * 0.26, h * 0.62], [w * 0.52, h * 0.62], [w * 0.46, h * 0.66], [w * 0.31, h * 0.66]]); });
    cell("screen", (w, h) => { fill("#e9eef2", 0, 0, w, h); fill("#3a5a78", 0, 0, w, h * 0.1); for (let i = 0; i < 3; i++) disc(["#e86a5a", "#e8c25a", "#7ac27a"][i], w * (0.03 + i * 0.03), h * 0.05, h * 0.02); fill("#d5dee6", 0, h * 0.1, w * 0.2, h); scribble(w * 0.03, h * 0.2, w * 0.14, 7, h * 0.09, "#8a9aa8"); [0.30, 0.52, 0.42, 0.70, 0.60].forEach((v, i) => fill(["#5a9ac2", "#e0a050"][i % 2], w * (0.26 + i * 0.07), h * (0.62 - v * 0.45), w * 0.045, h * v * 0.45)); scribble(w * 0.66, h * 0.2, w * 0.28, 5, h * 0.09, "#9aa6b0"); scribble(w * 0.26, h * 0.72, w * 0.68, 3, h * 0.08, "#9aa6b0"); });
    cell("clock", (w) => { fill("#fbfaf6", 0, 0, w, w); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; line("#2a2a2a", w * (k % 3 ? 0.014 : 0.032), [[w / 2 + Math.sin(a) * w * 0.38, w / 2 - Math.cos(a) * w * 0.38], [w / 2 + Math.sin(a) * w * 0.44, w / 2 - Math.cos(a) * w * 0.44]]); } });
    cell("exit", (w, h) => { fill("#1c8a55", 0, 0, w, h); const W = "#f4fff8", x = w * 0.42, k = h; fill(W, w * 0.62, k * 0.16, w * 0.22, k * 0.68); fill("#1c8a55", w * 0.65, k * 0.24, w * 0.16, k * 0.60); disc(W, x + k * 0.10, k * 0.22, k * 0.09); line(W, k * 0.13, [[x + k * 0.05, k * 0.38], [x - k * 0.06, k * 0.60]]); line(W, k * 0.08, [[x + k * 0.05, k * 0.38], [x + k * 0.24, k * 0.50]]); line(W, k * 0.08, [[x + k * 0.02, k * 0.36], [x - k * 0.18, k * 0.46]]); line(W, k * 0.09, [[x - k * 0.06, k * 0.60], [x + k * 0.12, k * 0.72], [x + k * 0.10, k * 0.88]]); line(W, k * 0.09, [[x - k * 0.06, k * 0.60], [x - k * 0.16, k * 0.76], [x - k * 0.34, k * 0.78]]); });
    cell("mr", (w, h) => { fill("#f2c230", 0, 0, w, h); text("MR", w / 2, h * 0.53, h * 0.46, "#2a2415"); });
    cell("phone", (w, h) => { fill("#6f8f78", 0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.rotate(-0.7); g.strokeStyle = "#f6f2e4"; g.lineWidth = w * 0.13; g.lineCap = "round"; g.beginPath(); g.arc(0, h * 0.16, w * 0.30, 3.75, 5.67); g.stroke(); g.lineWidth = w * 0.19; g.beginPath(); g.moveTo(-w * 0.24, 0); g.lineTo(-w * 0.23, h * 0.05); g.moveTo(w * 0.24, 0); g.lineTo(w * 0.23, h * 0.05); g.stroke(); g.restore(); });
    cell("load", (w, h) => { fill("#d9d3c4", 0, 0, w, h); g.strokeStyle = "#6a6458"; g.lineWidth = w * 0.02; g.strokeRect(w * 0.05, h * 0.04, w * 0.9, h * 0.92); for (let i = 0; i < 4; i++) { const x = w * (0.2 + i * 0.2); disc("#4a463e", x, h * 0.17, w * 0.055); fill("#4a463e", x - w * 0.05, h * 0.23, w * 0.10, h * 0.13); } text(num(8) + " × ", w * 0.36, h * 0.50, h * 0.15, "#4a463e"); disc("#4a463e", w * 0.66, h * 0.455, w * 0.05); fill("#4a463e", w * 0.61, h * 0.50, w * 0.10, h * 0.06); text(num(630) + " kg", w * 0.5, h * 0.68, h * 0.11, "#4a463e"); scribble(w * 0.16, h * 0.80, w * 0.68, 3, h * 0.05, "#8a8478"); });
    cell("floors", (w, h) => { fill("#30443c", 0, 0, w, h); const ic = ["#e7b75a", "#8fc0d0", "#e08a62", "#a9c487"]; for (let i = 0; i < 4; i++) { const y = h * (0.86 - i * 0.24); text(num(i + 1), w * 0.18, y, h * 0.15, "#f6f0dc"); disc(ic[i], w * 0.40, y, h * 0.045); fill("rgba(246,240,220,.75)", w * 0.52, y - h * 0.03, w * [0.34, 0.26, 0.38, 0.30][i], h * 0.018); fill("rgba(246,240,220,.45)", w * 0.52, y + h * 0.015, w * [0.24, 0.32, 0.22, 0.28][i], h * 0.014); if (i) fill("rgba(246,240,220,.25)", w * 0.08, y + h * 0.12, w * 0.84, 1); } });
    cell("cards", (w, h) => { fill("#e9dfc8", 0, 0, w, h); [["#8fc1df", "#5f8f56"], ["#f3c38f", "#a5694a"], ["#cfdfe6", "#5f7f9a"]].forEach(([a, b], i) => { const x = w * (0.035 + i * 0.325); fill("#fffdf6", x, h * 0.07, w * 0.29, h * 0.86); fill(a, x + w * 0.02, h * 0.15, w * 0.25, h * 0.60); g.fillStyle = b; g.beginPath(); g.moveTo(x + w * 0.02, h * 0.75); g.lineTo(x + w * 0.02, h * 0.56); g.quadraticCurveTo(x + w * 0.10, h * 0.34, x + w * 0.17, h * 0.55); g.quadraticCurveTo(x + w * 0.22, h * 0.44, x + w * 0.27, h * 0.52); g.lineTo(x + w * 0.27, h * 0.75); g.fill(); }); });
    cell("month", (w, h) => { fill("#fbf8ef", 0, 0, w, h); fill("#c2543c", 0, 0, w, h * 0.2); for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) { fill("#d5cdbb", w * (0.07 + x * 0.127), h * (0.28 + y * 0.14), w * 0.10, h * 0.105); if (y * 7 + x < 17) line("#8a5a4a", 1.4 * S / 1024, [[w * (0.08 + x * 0.127), h * (0.29 + y * 0.14)], [w * (0.16 + x * 0.127), h * (0.375 + y * 0.14)]]); } });
    cell("card", (w, h) => { fill("#b98f5f", 0, 0, w, h); for (let i = 0; i < 700; i++) fill(`rgba(70,42,16,${_rnd(0, 0.14)})`, _rnd(0, w), _rnd(0, h), w * 0.03, 1); fill("rgba(222,200,156,.85)", 0, h * 0.44, w, h * 0.12); });
    cell("fuse", (w, h) => { fill("#dedbd0", 0, 0, w, h); fill("#c9c5b8", w * 0.08, h * 0.10, w * 0.84, h * 0.46); for (let i = 0; i < 6; i++) { fill("#3a3c40", w * (0.13 + i * 0.13), h * 0.18, w * 0.09, h * 0.30); fill(i === 4 ? "#d0573c" : "#e8e4da", w * (0.15 + i * 0.13), h * 0.22, w * 0.05, h * 0.11); } scribble(w * 0.12, h * 0.68, w * 0.76, 4, h * 0.07, "#7f7b70"); });
    cell("tech", (w, h) => {                      // the technician, at her window, a hand up
      const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#f0d9ae"); q.addColorStop(1, "#cfa878"); g.fillStyle = q; g.fillRect(0, 0, w, h); fill("#a97f56", 0, h * 0.12, w * 0.26, h * 0.5); for (let i = 0; i < 7; i++) fill(["#b5523c", "#4d7f98", "#d9a441", "#5d8a5f"][i % 4], w * (0.02 + i * 0.033), h * 0.18, w * 0.025, h * 0.16);
      disc("#6a4a34", w * 0.60, h * 0.36, h * 0.17); disc("#e2b490", w * 0.60, h * 0.40, h * 0.125); g.fillStyle = "#6a4a34"; g.beginPath(); g.arc(w * 0.60, h * 0.36, h * 0.14, 3.2, 6.2); g.fill(); disc("#3a2a20", w * 0.575, h * 0.40, h * 0.012); disc("#3a2a20", w * 0.625, h * 0.40, h * 0.012); g.strokeStyle = "#9a5a44"; g.lineWidth = h * 0.012; g.beginPath(); g.arc(w * 0.60, h * 0.43, h * 0.045, 0.4, 2.74); g.stroke();
      g.fillStyle = "#6fa9a4"; g.beginPath(); g.moveTo(w * 0.45, h); g.quadraticCurveTo(w * 0.46, h * 0.56, w * 0.60, h * 0.55); g.quadraticCurveTo(w * 0.74, h * 0.56, w * 0.75, h); g.fill(); line("#6fa9a4", h * 0.10, [[w * 0.72, h * 0.70], [w * 0.80, h * 0.52]]); line("#e2b490", h * 0.07, [[w * 0.80, h * 0.50], [w * 0.815, h * 0.36]]); disc("#e2b490", w * 0.818, h * 0.31, h * 0.055);
      fill("#26303a", w * 0.10, h * 0.66, w * 0.26, h * 0.22); fill("#8fc6e2", w * 0.115, h * 0.685, w * 0.23, h * 0.17); disc("rgba(255,255,255,.7)", w * 0.23, h * 0.77, h * 0.05); fill("#8a6240", 0, h * 0.90, w, h * 0.1);
    });
    cell("page", (w, h) => { fill("#fbf8ee", 0, 0, w, h); fill("#5b7f94", w * 0.12, h * 0.08, w * 0.5, h * 0.05); scribble(w * 0.12, h * 0.22, w * 0.76, 11, h * 0.062, "#8d8a80"); });
    cell("kid", (w, h) => { fill("#f7f2e4", 0, 0, w, h); disc("#f7c52e", w * 0.84, h * 0.2, h * 0.11); for (let i = 0; i < 22; i++) line("#58a14c", w * 0.016, [[i / 21 * w, h * 0.98], [(i / 21 + 0.012) * w, h * 0.84]]); line("#c0402f", w * 0.02, [[0.12 * w, 0.84 * h], [0.12 * w, 0.5 * h], [0.29 * w, 0.26 * h], [0.46 * w, 0.5 * h], [0.46 * w, 0.84 * h]]); for (const [x, y, c] of [[0.60, 0.5, "#2f5fa8"], [0.73, 0.62, "#8a4aa0"]]) { disc("#e6b58c", x * w, y * h, h * 0.055); line(c, w * 0.03, [[x * w, (y + 0.08) * h], [x * w, 0.76 * h]]); } });
  }, fa);
}
// The town below the building, on a clear afternoon.
const townView = () => painted("town", 1024, 512, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h * 0.7); sky.addColorStop(0, "#86b4dd"); sky.addColorStop(1, "#f2ead6"); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 7; i++) { const x = _rnd(0, w), y = _rnd(h * 0.06, h * 0.32), s = _rnd(0.6, 1.3) * h * 0.06; for (let k = 0; k < 7; k++) { const q = g.createRadialGradient(x + (k - 3) * s, y, 0, x + (k - 3) * s, y, s * 1.5); q.addColorStop(0, "rgba(255,253,246,.5)"); q.addColorStop(1, "rgba(255,253,246,0)"); g.fillStyle = q; g.fillRect(x + (k - 5) * s, y - s * 1.5, s * 4, s * 3); } }
  [["#b3c5cf", 0.52, 0.10], ["#94b0ae", 0.58, 0.07], ["#7c9f86", 0.66, 0.05]].forEach(([c, y, a], k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= 60; x++) g.lineTo(x / 60 * w, h * (y - a * Math.sin(x * 0.17 + k * 2.1) * 0.6 - a * 0.3 * Math.sin(x * 0.53 + k))); g.lineTo(w, h); g.fill(); });
  const house = (x, y, s) => { const a = s * _rnd(0.9, 1.4), b = s * _rnd(0.7, 1.05), wall = ["#efe3cc", "#e2cdb0", "#f3ece0", "#d8c3b0"][Math.floor(Math.random() * 4)]; g.fillStyle = wall; g.fillRect(x, y - b, a, b + s); g.fillStyle = "rgba(60,50,60,.14)"; g.fillRect(x + a * 0.68, y - b, a * 0.32, b + s); g.fillStyle = ["#b8694c", "#a85a44", "#c27c58", "#8f6a5c"][Math.floor(Math.random() * 4)]; g.beginPath(); g.moveTo(x - s * 0.08, y - b); g.lineTo(x + a * 0.2, y - b - s * 0.45); g.lineTo(x + a * 0.8, y - b - s * 0.45); g.lineTo(x + a + s * 0.08, y - b); g.fill(); g.fillStyle = "#6f8492"; for (let k = 0; k < 2; k++) g.fillRect(x + a * (0.18 + k * 0.38), y - b * 0.72, a * 0.16, b * 0.3); };
  const tree = (x, y, s) => { for (let k = 0; k < 5; k++) { g.fillStyle = ["#5f8a55", "#6f9a5e", "#4f7a4c"][k % 3]; g.beginPath(); g.arc(x + _rnd(-0.5, 0.5) * s, y - _rnd(0, 0.7) * s, s * _rnd(0.35, 0.6), 0, 6.29); g.fill(); } };
  for (let row = 0; row < 3; row++) { const y = h * (0.70 + row * 0.10), s = h * (0.055 + row * 0.03); for (let x = -s; x < w; x += s * _rnd(1.3, 2.3)) Math.random() < 0.68 ? house(x, y, s) : tree(x, y + s * 0.3, s); for (let i = 0; i < 9; i++) tree(_rnd(0, w), y + s * 0.8, s * 0.7); }
  g.fillStyle = "#5c8351"; g.fillRect(0, h * 0.95, w, h * 0.05);
});
// The scanner room's far wall: hills, balloons, paper birds.
const mural = () => painted("mural", 1024, 512, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#cfe3ea"); q.addColorStop(0.7, "#f7ead2"); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = "#fbf3dc"; g.beginPath(); g.arc(w * 0.30, h * 0.34, h * 0.13, 0, 6.29); g.fill();
  [["#b9d0cd", 0.60, 0.09], ["#93b8a8", 0.70, 0.08], ["#6f9c86", 0.82, 0.07], ["#567f6c", 0.93, 0.04]].forEach(([c, y, a], k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= 80; x++) g.lineTo(x / 80 * w, h * (y - a * Math.sin(x * 0.11 + k * 2.3) - a * 0.3 * Math.sin(x * 0.31 + k))); g.lineTo(w, h); g.fill(); });
  for (const [x, y, s, a, b] of [[0.17, 0.30, 0.085, "#d9694a", "#f3dcb0"], [0.62, 0.20, 0.06, "#4f8aa0", "#f3e6c8"], [0.46, 0.46, 0.04, "#e0a848", "#fbf0d8"]]) { const X = x * w, Y = y * h, R = s * h * 1.25; for (let k = 0; k < 6; k++) { g.save(); g.beginPath(); g.ellipse(X, Y, R, R * 1.12, 0, 0, 6.29); g.clip(); g.fillStyle = k % 2 ? a : b; g.fillRect(X - R + k * R / 3, Y - R * 1.2, R / 3 + 1, R * 2.4); g.restore(); } g.strokeStyle = "#7a5a40"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(X - R * 0.5, Y + R * 0.95); g.lineTo(X - R * 0.16, Y + R * 1.55); g.moveTo(X + R * 0.5, Y + R * 0.95); g.lineTo(X + R * 0.16, Y + R * 1.55); g.stroke(); g.fillStyle = "#9a6a42"; g.fillRect(X - R * 0.2, Y + R * 1.5, R * 0.4, R * 0.28); }
  g.fillStyle = "#fffdf6"; for (let i = 0; i < 9; i++) { const x = w * (0.32 + i * 0.045 + _rnd(-0.01, 0.01)), y = h * (0.26 - i * 0.016 + _rnd(-0.02, 0.02)), s = h * 0.022; g.beginPath(); g.moveTo(x - s, y - s * 0.5); g.quadraticCurveTo(x - s * 0.3, y - s * 0.6, x, y); g.quadraticCurveTo(x + s * 0.3, y - s * 0.6, x + s, y - s * 0.5); g.quadraticCurveTo(x + s * 0.3, y - s * 0.1, x, y + s * 0.35); g.quadraticCurveTo(x - s * 0.3, y - s * 0.1, x - s, y - s * 0.5); g.fill(); }
  for (let i = 0; i < 26; i++) { const x = _rnd(0, w), y = h * _rnd(0.84, 0.97), s = h * _rnd(0.02, 0.045); g.fillStyle = ["#4c7463", "#5f8d72"][i % 2]; g.beginPath(); g.moveTo(x, y - s * 2.4); g.lineTo(x + s * 0.7, y); g.lineTo(x - s * 0.7, y); g.fill(); }
});

// ---------- Enclosed ----------
function setupEnclosed(scene, camera, level, levelIdx, ctx) {
  // Five real places, one door each. Nothing here ever moves toward you: the
  // old scene squeezed its walls in and hid the door, which taught the very
  // thing claustrophobia already believes. Now the space keeps its size, the
  // way out is always visible and always works, and the coach counts opening
  // it as the relief-without-learning it is.
  //   0 a small meeting room · 1 an office phone booth · 2 a small lift
  //   3 a storage closet · 4 an MRI scanner (you lie on the table)
  const rung = Math.max(0, Math.min(4, levelIdx || 0));
  const V = ctx || sceneContext("enclosed", rung, false);
  const MRI = rung === 4, LIFT = rung === 2;
  const pieces = [];
  const add = (o) => { scene.add(o); pieces.push(o); return o; };
  const r = scene.userData && scene.userData.renderer;
  if (r) r.toneMappingExposure = 1.0;
  scene.background = new THREE.Color(0x0c0d10);
  scene.fog = null;

  // ---- Kit ----
  // Places are built out of many small parts and drawn as one mesh per
  // material: colour lives in the vertices. Collision is separate (solid()).
  const LOW = sceneQuality() === "low";
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _col = new THREE.Color();
  const mesh = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast && !IS_LOW_POWER; m.receiveShadow = true; return m; };
  const std = (hex, rough = 0.6, metal = 0, extra) => new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: rough, metalness: metal }, extra || {}));
  // One texture tile a metre on every face of a box.
  const metres = (g, w, h, d) => { const u = g.attributes.uv, n = u.count / 6; [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]].forEach(([a, b], f) => { for (let i = f * n; i < (f + 1) * n; i++) u.setXY(i, u.getX(i) * a, u.getY(i) * b); }); return g; };
  const rbox = (w, h, d, rad, seg = 3) => {
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
    const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), inner = new THREE.Vector3();
    const hx = w / 2 - rad, hy = h / 2 - rad, hz = d / 2 - rad;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      inner.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
      v.sub(inner); if (v.lengthSq() > 1e-9) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(rad); }
      p.setXYZ(i, inner.x + v.x, inner.y + v.y, inner.z + v.z);
    }
    return metres(g, w, h, d);
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const tbox = (w, h, d) => metres(box(w, h, d), w, h, d);
  const flat = (w, d) => { const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * w, u.getY(i) * d); return g; };
  const cyl = (r0, r1, h, n = 16, open = false) => new THREE.CylinderGeometry(r0, r1, h, LOW ? Math.min(n, 12) : n, 1, open);
  const ball = (q, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(q, LOW ? 10 : 18, LOW ? 8 : 12).scale(sx, sy, sz);
  const pic = (k, w, h) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv, [a, b, c, d2] = ART[k]; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); return g; };
  const canvasTex = (w, h, draw, rep) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = texAniso();
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  };
  const noiseTex = (base, amt, rep, streak) => canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = Math.random() < 0.5 ? 0 : 255;
      g.fillStyle = `rgba(${v},${v},${v},${Math.random() * amt})`;
      if (streak) g.fillRect(0, Math.random() * h, w, 1); else g.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    }
  }, rep);
  const weave = (base, rep) => canvasTex(64, 64, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < 64; i += 2) { g.fillStyle = `rgba(0,0,0,${_rnd(0.03, 0.14)})`; g.fillRect(0, i, w, 1); g.fillStyle = `rgba(255,255,255,${_rnd(0.03, 0.14)})`; g.fillRect(i, 0, 1, h); } for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},.05)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }, rep);
  const plaster = makePlasterMaps(); if (plaster.normal) plaster.normal.repeat.set(0.6, 0.6);
  // A pale grain, so the tint decides the wood (the shared one is dark walnut).
  const woodT = painted("wood", 256, 256, (g, w, h) => { g.fillStyle = "#f3efe8"; g.fillRect(0, 0, w, h); for (let i = 0; i < 110; i++) { const y = _rnd(0, h), a = _rnd(0.03, 0.16); g.strokeStyle = `rgba(110,64,24,${a})`; g.lineWidth = _rnd(0.6, 2.2); g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + 2.4 * Math.sin(x / w * 6.2832 + i)); g.stroke(); } });
  woodT.wrapS = woodT.wrapT = THREE.RepeatWrapping;
  const vc = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  // (No reflection map on the two rooms whose light goes off: there, metal is paint.)
  const shiny = rung !== 0 && rung !== 3;
  const M = {
    // Plaster relief without the tan albedo, so each wall's colour is its own.
    wall: vc({ map: noiseTex("#efefef", 0.045, [1, 1]), normalMap: plaster.normal, roughness: 0.93, envMapIntensity: 0.15 }),
    plain: vc({ roughness: 0.55, envMapIntensity: 0.4 }),
    wood: vc({ map: woodT, roughness: 0.55, envMapIntensity: 0.35 }),
    metal: vc({ roughness: 0.3, metalness: shiny ? 0.85 : 0.2, envMapIntensity: 1.1 }),
    cloth: vc({ map: weave("#e2e2e2", [9, 9]), roughness: 0.98, envMapIntensity: 0.1 }),
    art: vc({ map: placeArt(), roughness: 0.7, envMapIntensity: 0.2 }),
    leaf: vc({ roughness: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.3 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    ...(rung === 3 && { paper: vc({ map: canvasTex(128, 128, (g, w, h) => { g.fillStyle = "#f2f2f2"; g.fillRect(0, 0, w, h); g.fillStyle = "#dfdfdf"; for (let i = 0; i < 8; i++) g.fillRect(i * 16, 0, 7, h); for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 1, 1); } }, [1, 1]), roughness: 0.95, envMapIntensity: 0.1 }) }),
    shade: new THREE.MeshBasicMaterial({ color: 0x140e08, transparent: true, depthWrite: false, opacity: 0.55, alphaMap: canvasTex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, "#fff"); q.addColorStop(0.45, "#999"); q.addColorStop(1, "#000"); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }) }),
  };
  const bins = new Map();
  let frame = null, frameRy = 0;          // where the next parts stand
  const at = (x, y, z, ry = 0) => { frame = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); frameRy = ry; };
  const room0 = () => { frame = null; frameRy = 0; };
  const put = (mat, geo, hex = 0xffffff, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k);
    g.applyMatrix4(_m4.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
    if (frame) g.applyMatrix4(frame);
    _col.set(hex); const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = _col.r; col[i * 3 + 1] = _col.g; col[i * 3 + 2] = _col.b; }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (!bins.has(mat)) bins.set(mat, []);
    bins.get(mat).push(g);
  };
  const bake = (parent) => {
    for (const [k, list] of bins) {
      const m = new THREE.Mesh(mergeGeometries(list), M[k]);
      m.castShadow = !IS_LOW_POWER && !/glow|shade/.test(k); m.receiveShadow = !/glow|shade/.test(k);
      m.userData.noCollide = true; m.userData.ssaoSkip = k === "shade";
      if (parent) parent.add(m); else { m.userData.noPick = true; add(m); }
    }
    bins.clear();
  };
  // Parts that move together (a door leaf, the lift's panel): their own group.
  const group = (fn) => { const keep = new Map(bins), f0 = frame, r0 = frameRy; bins.clear(); room0(); fn(); const g = new THREE.Group(); bake(g); keep.forEach((v, k) => bins.set(k, v)); frame = f0; frameRy = r0; return g; };
  const solid = (w, h, d, x, y, z) => { const m = add(new THREE.Mesh(box(w, h, d), M.wall)); m.position.set(x, y, z); if (frame) { m.position.applyMatrix4(frame); m.rotation.y = frameRy; } m.visible = false; m.userData.noPick = true; };
  const shade = (w, d, x, z, y = 0.006) => put("shade", new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), 0, x, y, z);
  const noCol = (o) => { o.traverse((c) => { c.userData.noCollide = true; }); return o; };
  const lightPanel = (w, d, x, y, z, hex = 0xf4f6ff, e = 1.6) => {
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: hex, emissiveIntensity: e, roughness: 0.4 })));
    m.rotation.x = Math.PI / 2; m.position.set(x, y - 0.004, z); m.userData.noCollide = true; return m;
  };
  const warm = V.range(0, 1);                                  // lamp temperature drifts per visit
  const lampHex = _hexMix(0xfff3e2, 0xffe2b8, warm);
  const OAK = 0xc79a66, OAK_D = 0x8f6640, WHITE = 0xf3ede1, BRASS = rung === 2 ? 0xa9824a : 0xcfa75c, IRON = 0x3a3d40, TERRA = 0xc0714c, SAGE = 0x93ab9a, TEAL = 0x4f7f88, MUSTARD = 0xd7a548;

  // One wall, given by the middle of its room-side face: the slab with its
  // holes (doors, windows), a painted lower part, rail, skirting, cornice.
  const wall = (cx, cz, w, ry, top, o) => {
    at(cx, -1, cz, ry);
    const T = o.t || 0.1, slab = (x0, x1, y0, y1) => { if (x1 - x0 > 0.004 && y1 - y0 > 0.004) put(o.upMat || "wall", tbox(x1 - x0, y1 - y0, T), o.up, (x0 + x1) / 2, (y0 + y1) / 2, -T / 2); };
    let x = -w / 2, from = x; const runs = [];
    for (const q of (o.holes || []).slice().sort((a, b) => a.x - b.x)) {
      const a = q.x - q.w / 2, b = q.x + q.w / 2, y0 = q.y0 || 0;
      slab(x, a, 0, top); slab(a, b, 0, y0); slab(a, b, q.y1, top); x = b;
      if (y0 < 0.1) { runs.push([from, a]); from = b; }
    }
    slab(x, w / 2, 0, top); runs.push([from, w / 2]);
    for (const [a, b] of runs) {
      const l = b - a, m = (a + b) / 2; if (l < 0.02) continue;
      if (o.dado) put("wall", tbox(l, o.h, 0.012), o.dado, m, o.h / 2, 0.006);
      if (o.rail) { put(o.railMat || "wood", box(l, 0.045, 0.028), o.rail, m, o.h + 0.02, 0.014); }
      if (o.boards) for (let i = 0, n = Math.max(1, Math.round(l / o.boards)); i < n; i++) { const pw = l / n, px = a + pw * (i + 0.5); put("plain", box(pw - 0.10, 0.018, 0.012), o.dado, px, o.h - 0.10, 0.016); put("plain", box(pw - 0.10, 0.018, 0.012), o.dado, px, 0.20, 0.016); for (const s of [-1, 1]) put("plain", box(0.018, o.h - 0.29, 0.012), o.dado, px + s * (pw / 2 - 0.058), (o.h + 0.10) / 2, 0.016); }
      put(o.skirtMat || "plain", box(l, 0.10, 0.018), o.skirt || WHITE, m, 0.05, 0.009);
      if (!o.thin) solid(l, top, 0.1, m, top / 2, -0.05);
    }
    if (o.crown) put("plain", box(w, 0.05, 0.03), o.crown, 0, top - 0.025, 0.015);
    room0();
  };
  const frameOf = (k, w, h, hex, y, mat = 0.035) => { put("wood", box(w + mat * 2 + 0.03, h + mat * 2 + 0.03, 0.02), hex, 0, y, 0.010); put("plain", box(w + mat * 2, h + mat * 2, 0.006), 0xfaf6ec, 0, y, 0.020); put("art", pic(k, w, h), 0xffffff, 0, y, 0.0245); };
  const hang = (k, w, h, x, y, z, ry, hex = OAK) => { at(x, y, z, ry); frameOf(k, w, h, hex, 0); room0(); };
  // A leaf: a pointed oval that lifts and then bows over (base at the origin).
  const leaf = (len, wid, bow) => { const g = new THREE.PlaneGeometry(1, 1, 2, LOW ? 4 : 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getY(i) + 0.5, v = p.getX(i) * 2, ww = wid * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.055)), 0.75); p.setXYZ(i, v * ww / 2, len * u * (1 - bow * u * 0.35), len * bow * u * u * 0.62 + Math.abs(v) * ww * 0.13); } g.computeVertexNormals(); return g; };
  const plant = (x, y, z, s, kind = "rubber", pot = TERRA) => {
    at(x, y, z);
    put("plain", cyl(0.15 * s, 0.105 * s, 0.25 * s, 20), pot, 0, 0.125 * s, 0); put("plain", cyl(0.162 * s, 0.158 * s, 0.045 * s, 20), pot, 0, 0.245 * s, 0); put("plain", cyl(0.14 * s, 0.14 * s, 0.01, 16), 0x3c2c20, 0, 0.268 * s, 0);
    if (kind === "rubber") {
      const n = LOW ? 13 : 20, G = [0x4f7a4a, 0x3f6a42, 0x628c52];
      for (const [a, l] of [[0.3, 0.92], [2.5, 0.74], [4.4, 0.60]]) put("plain", cyl(0.008 * s, 0.013 * s, l * s, 6), 0x6a4c30, Math.sin(a) * 0.045 * s, (0.26 + l / 2) * s, Math.cos(a) * 0.045 * s, 0.10 * Math.cos(a), 0, -0.10 * Math.sin(a));
      for (let i = 0; i < n; i++) { const a = i * 2.39996, u = i / (n - 1), h = 0.42 + u * 0.74; put("leaf", leaf((0.34 - u * 0.10) * s, 0.155 * s, 0.9), G[i % 3], Math.sin(a) * 0.05 * s, h * s, Math.cos(a) * 0.05 * s, 1.02 - u * 0.62, a); }
    } else if (kind === "blade") {
      for (let i = 0; i < 12; i++) { const a = i * 2.39996, q = Math.sqrt(i / 12) * 0.085; put("leaf", leaf(_rnd(0.42, 0.78) * s, 0.075 * s, 0.10), i % 3 ? 0x5a8456 : 0x9aae62, Math.sin(a) * q * s, 0.26 * s, Math.cos(a) * q * s, 0.05 + q * 1.6, a); }
    } else {                               // trailing: a mop of small leaves
      for (let i = 0; i < 22; i++) { const a = i * 2.39996, u = i / 22; put("leaf", leaf(0.20 * s, 0.09 * s, 1.1), [0x6c9a5a, 0x86ad66, 0x578650][i % 3], Math.sin(a) * 0.08 * s, (0.27 + 0.09 * (1 - u)) * s, Math.cos(a) * 0.08 * s, 0.5 + u * 1.5, a); }
    }
    if (y <= -0.99) shade(0.62 * s, 0.62 * s, 0, 0);
    room0();
  };
  const BOOKS = [0xb5523c, 0x3f6c8f, 0xd9a441, 0x5d8a5f, 0x7b6a9e, 0xe2d3b4, 0x2f4a6a];
  const books = (x0, x1, y, z, hMax, d = 0.16) => { for (let x = x0; x < x1 - 0.03;) { const w = _rnd(0.022, 0.048), h = hMax * _rnd(0.7, 1), lean = Math.random() < 0.10 ? 0.16 : 0; put("plain", box(w, h, d), BOOKS[Math.floor(Math.random() * 7)], x + w / 2 + lean * h / 2, y + h / 2, z, 0, 0, -lean); x += w + 0.003 + lean * h; } };
  const mug = (x, y, z, hex) => { put("plain", cyl(0.036, 0.030, 0.085, 16), hex, x, y + 0.0425, z); put("plain", new THREE.TorusGeometry(0.022, 0.006, 6, 12), hex, x + 0.042, y + 0.045, z); put("plain", cyl(0.030, 0.030, 0.002, 14), 0x5a3a22, x, y + 0.080, z); };
  const hookArm = (x, y, z, ry, len = 0.09) => { at(x, y, z, ry); put("metal", cyl(0.022, 0.022, 0.012), BRASS, 0, 0.02, 0.006, Math.PI / 2); put("metal", cyl(0.006, 0.006, len, 8), BRASS, 0, 0.012, len / 2, Math.PI / 2); put("metal", ball(0.011), BRASS, 0, 0.018, len); room0(); };
  // A coat on its hook: soft folds, an empty collar.
  const coat = (x, y, z, ry, hex, len = 0.86) => { at(x, y, z, ry); const g = new THREE.CylinderGeometry(0.10, 0.20, len, LOW ? 18 : 34, 6, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = 0.5 - p.getY(i) / len, a = Math.atan2(p.getX(i), p.getZ(i)); const f = 1 + 0.10 * u * Math.sin(a * 7 + 1) + 0.05 * u * Math.sin(a * 13); p.setXYZ(i, p.getX(i) * f * 1.15, p.getY(i), p.getZ(i) * f * 0.55 + 0.10); } g.computeVertexNormals(); put("cloth", g, hex, 0, -len / 2, 0); put("cloth", ball(0.115, 1.15, 0.5, 0.62), hex, 0, -0.02, 0.10); for (const s of [-1, 1]) put("cloth", cyl(0.052, 0.045, 0.58, 12), hex, s * 0.195, -0.33, 0.12, 0, 0, s * 0.13); put("cloth", new THREE.TorusGeometry(0.07, 0.022, 8, 18).rotateX(1.3), hex, 0, 0.035, 0.11); room0(); };
  const bench = (x, z, ry, w, pad) => { at(x, -1, z, ry); put("wood", rbox(w, 0.05, 0.40, 0.012, 2), OAK, 0, 0.42, 0); for (const s of [-1, 1]) { put("wood", box(0.05, 0.40, 0.36), OAK_D, s * (w / 2 - 0.10), 0.20, 0); } put("cloth", rbox(w - 0.06, 0.07, 0.38, 0.03), pad, 0, 0.475, 0); shade(w + 0.3, 0.75, 0, 0); solid(w, 0.5, 0.4, 0, 0.25, 0); room0(); };
  const chair = (x, z, ry, hex) => {
    at(x, -1, z, ry);
    put("cloth", rbox(0.47, 0.08, 0.45, 0.035), hex, 0, 0.47, 0); put("cloth", rbox(0.45, 0.42, 0.06, 0.028), hex, 0, 0.80, 0.225, 0.10); put("metal", box(0.05, 0.30, 0.02), IRON, 0, 0.60, 0.235, 0.05);
    put("metal", cyl(0.024, 0.024, 0.34, 10), IRON, 0, 0.27, 0);
    for (let k = 0; k < 5; k++) { const a = k / 5 * 6.2832; put("plain", box(0.032, 0.026, 0.27), 0x2c2e31, Math.sin(a) * 0.14, 0.085, Math.cos(a) * 0.14, 0, a); put("plain", ball(0.026), 0x1c1d20, Math.sin(a) * 0.26, 0.026, Math.cos(a) * 0.26); }
    shade(0.8, 0.8, 0, 0); solid(0.44, 0.9, 0.46, 0, 0.45, 0.03); room0();
  };
  // A window in a wall's hole: frame, bars, sill, the town beyond it.
  let viewMat = null;
  const viewPane = (w, h, u0, v0, u1, v1) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u0 + (u1 - u0) * u.getX(i), v0 + (v1 - v0) * u.getY(i)); return add(new THREE.Mesh(g, viewMat || (viewMat = new THREE.MeshBasicMaterial({ map: townView(), color: 0xe4e2dc })))); };
  const windowIn = (cx, cz, ry, x, w, y0, y1, bars = 2) => { at(cx, -1, cz, ry); const h = y1 - y0, m = (y0 + y1) / 2; for (const s of [-1, 1]) put("wood", box(0.05, h + 0.05, 0.13), OAK, x + s * (w / 2 + 0.012), m, -0.045); put("wood", box(w + 0.075, 0.05, 0.13), OAK, x, y1 + 0.012, -0.045); for (let i = 1; i < bars; i++) put("wood", box(0.032, h, 0.04), OAK, x - w / 2 + i * w / bars, m, -0.07); put("wood", box(w, 0.028, 0.04), OAK, x, y0 + h * 0.70, -0.07); put("wood", box(w + 0.16, 0.035, 0.22), OAK, x, y0 - 0.014, 0.02); room0(); };

  // ---- Per-rung layout: an inside (the space) and an outside (the way out) ----
  // The dividing wall sits at z = 0; the space is at −z, the way out at +z.
  const L = [
    { in: { x0: -1.8, x1: 1.8, z0: -3.6 }, top: 1.6, out: { x0: -2.8, x1: 2.8, z1: 2.4 }, outTop: 1.6,
      door: { x0: 0.35, w: 0.9, h: 2.05, swing: 1 }, deep: { x: 0, z: -2.6 }, spawn: { x: 0.8, z: 1.7 } },
    { in: { x0: -0.55, x1: 0.55, z0: -1.1 }, top: 1.2, out: { x0: -4, x1: 4, z0: -3.2, z1: 4 }, outTop: 1.8,
      door: { x0: -0.4, w: 0.8, h: 2.0, swing: -1, glass: true }, deep: { x: 0, z: -0.75 }, spawn: { x: 0, z: 2.1 } },
    { in: { x0: -0.55, x1: 0.55, z0: -1.3 }, top: 1.2, out: { x0: -2, x1: 2, z1: 3 }, outTop: 1.7,
      door: { x0: -0.4, w: 0.8, h: 2.05, sliding: true }, deep: { x: 0, z: -0.9 }, spawn: { x: 0, z: 2.0 } },
    { in: { x0: -0.5, x1: 0.5, z0: -1.0 }, top: 1.1, out: { x0: -1.5, x1: 1.5, z1: 2.6 }, outTop: 1.5,
      door: { x0: -0.375, w: 0.75, h: 1.98, swing: -1 }, deep: { x: 0, z: -0.6 }, spawn: { x: 0, z: 1.9 } },
    null,
  ][rung];
  // Where the trial's lantern waits: on the meeting table, the booth's shelf,
  // a bracket in the lift, a hook in the closet, the scanner room's side table
  // (in that room's own turned frame: see seatLantern).
  const LANTERN = [
    { x: 0.52, y: -0.24, z: -1.78, mount: "ground", ry: 0.3, scale: 0.95, maxI: 0.9 },
    { x: 0.345, y: 0.272, z: -0.955, mount: "ground", ry: 0.2, scale: 0.62, maxI: 0.5 },
    { x: -0.36, y: 0.98, z: -1.12, mount: "hook", ry: 0.4, scale: 0.9, maxI: 0.55 },
    { x: -0.12, y: 0.66, z: -0.84, mount: "hook", ry: 0.2, scale: 0.85, maxI: 0.12, kindleAt: "end" },
    { x: 0.98, y: -0.03, z: -3.95, mount: "ground", ry: 0.3, scale: 1.25, maxI: 1.1 },
  ][rung];

  // Interior lights (switchable), exterior lights (always on).
  const inLights = [], inGlow = [];
  let lightOn = true, outL = null;
  let doorPivot = null, doorLeaves = [];
  let doorAmt = MRI ? 0 : 1, doorTarget = MRI ? 0 : 1;   // 1 = open. You come in through an open door.
  const doorBox = { minX: 1e6, maxX: 1e6 + 0.1, minZ: 1e6, maxZ: 1e6 + 0.1 };
  const clickables = [];     // { obj, act, reach }
  let cop = null, digitPaint = null, lobbyPaint = null, cordBead = null, callBall = null, gantryPaint = null, gapStrip = null, wallClock = null, hemiL = null;

  if (!MRI) {
    const I = L.in, O = L.out, D = L.door;
    const oz0 = O.z0 != null ? O.z0 : 0, ow = O.x1 - O.x0, od = O.z1 - oz0, ocz = (oz0 + O.z1) / 2;
    const oh = L.outTop + 1, ih = L.top + 1, iw = I.x1 - I.x0, id = -I.z0;
    const dx0 = D.x0, dx1 = D.x0 + D.w, dcx = (dx0 + dx1) / 2;
    const hole = { x: dcx, w: D.w, y0: 0, y1: D.h };
    // ---------------- Floors and ceilings ----------------
    const planks = (rep, hex) => { const pm = makePlankMaps(); [pm.albedo, pm.normal, pm.roughness].forEach((t) => t && t.repeat.set(rep, rep)); return new THREE.MeshStandardMaterial({ map: pm.albedo, normalMap: pm.normal, roughnessMap: pm.roughness, color: hex, envMapIntensity: 0.4 }); };
    const carpet = (a, b, hex) => new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2); for (let i = 0; i < 9000; i++) { const v = Math.random() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); } }, [1, 1]), color: hex, roughness: 0.98, envMapIntensity: 0.05 });
    const terrazzo = () => new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (g, w, h) => { g.fillStyle = "#c9c2b3"; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = ["#b9846a", "#8fa394", "#c9b48a", "#8d8a86", "#f6f2e8", "#6f7f86"][i % 6]; g.beginPath(); const x = Math.random() * w, y = Math.random() * h, s = _rnd(1.5, 6), a0 = Math.random() * 6; for (let k = 0; k < 5; k++) { const a = a0 + k * 1.257, q = s * _rnd(0.6, 1.2); g[k ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); } }, [0.8, 0.8]), roughness: 0.34, envMapIntensity: 0.55 });
    const outFloorMat = [() => carpet("#8d968f", "#949d96", 0xf2ece0), () => carpet("#8f9696", "#999f9e", 0xf0ece4), terrazzo, () => planks(0.55, 0xc9a67c)][rung]();
    const inFloorMat = [() => carpet("#5f7d84", "#648289", 0xf0f0f0), () => carpet("#7a7568", "#7f7a6d", 0xffffff),
      () => new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g, w, h) => { g.fillStyle = "#4a4d4e"; g.fillRect(0, 0, w, h); for (let y = 8; y < h; y += 16) for (let x = 8; x < w; x += 16) { g.fillStyle = "#5d6162"; g.beginPath(); g.arc(x + (y % 32 ? 8 : 0), y, 4, 0, Math.PI * 2); g.fill(); } }, [3.6, 3.6]), roughness: 0.7 }), () => planks(0.55, 0xb8946c)][rung]();
    add(mesh(flat(ow, od), outFloorMat, 0, -1, ocz, false)); add(mesh(flat(iw, id), inFloorMat, 0, -0.997, I.z0 / 2, false));
    put("wall", flat(ow, od), 0xf6f2ea, 0, L.outTop, ocz, Math.PI); put("wall", flat(iw, id), [0xf4efe6, 0xd9d2c2, 0xcfd0cc, 0xf1ebdd][rung], 0, L.top, I.z0 / 2, Math.PI);

    // ---------------- Lights ----------------
    // Outside is always on — the way out is a lit place. Only the light inside
    // (rung 2: the sun) casts shadows; the hall's own can't be let through the
    // walls into a room whose switch is off, so it fades as the door shuts on
    // you (nothing of the hall is in sight then).
    outL = add(new THREE.PointLight(0xffecd0, [5.2, 5, 3.6, 4.0][rung], 12, 2));
    outL.position.set(rung === 1 ? 1.2 : 0, L.outTop - (rung === 3 ? 0.34 : 0.22), rung === 1 ? 1.5 : O.z1 / 2);
    hemiL = add(new THREE.HemisphereLight(0xfdf6ea, 0xcdb698, [0.95, 1.05, 0.8, 0.8][rung] + (LOW ? 0.12 : 0)));
    const inL = add(new THREE.PointLight(lampHex, [5.4, 1.9, 1.15, 0.85][rung] * V.range(0.9, 1.1), [9, 3.5, 4, 4][rung], 2));
    inL.position.set(0, L.top - (rung === 3 ? 0.2 : 0.12), [-1.9, -0.42, I.z0 / 2, -0.5][rung]);
    inL.castShadow = !IS_LOW_POWER && rung !== 1; inL.shadow.mapSize.set(1024, 1024); inL.shadow.bias = -0.002; inL.shadow.camera.near = 0.05; inL.shadow.radius = 3;
    inLights.push(inL);

    // ---------------- Walls ----------------
    const OUTW = [
      { up: 0xf3eadb, dado: SAGE, h: 0.95, rail: OAK, skirt: 0xe9e2d3, crown: WHITE },
      { up: 0xf4eee2, skirt: 0xe9e2d3 },
      { up: 0xf3ecdf, h: 1.05, rail: BRASS, railMat: "metal", skirt: 0x8a8378 },
      { up: 0xe9d9b8, upMat: "paper", dado: WHITE, h: 0.98, rail: WHITE, railMat: "plain", skirt: WHITE, crown: WHITE, boards: 0.42 },
    ][rung];
    if (rung === 0) {
      wall(O.x0, O.z1 / 2, O.z1, Math.PI / 2, oh, { ...OUTW, holes: [{ x: 0, w: 1.5, y0: 1.02, y1: 2.2 }] });
      windowIn(O.x0, O.z1 / 2, Math.PI / 2, 0, 1.5, 1.02, 2.2, 3); const v = viewPane(3.4, 1.9, 0.08, 0.05, 0.62, 0.95); v.rotation.y = Math.PI / 2; v.position.set(O.x0 - 0.7, 0.62, 1.2); v.userData.noCollide = true;
      plant(O.x0 + 0.10, 0.045, 1.72, 0.42, "trail", 0xe9dcc4); plant(O.x0 + 0.10, 0.045, 0.72, 0.36, "blade", TEAL);
      wall(O.x1, O.z1 / 2, O.z1, -Math.PI / 2, oh, OUTW); wall(0, O.z1, ow, Math.PI, oh, OUTW);
    } else if (rung === 1) {
      const hs = [-2.1, 0.4, 2.9].map((z) => ({ x: 0.4 - z, w: 1.9, y0: 0.75, y1: 2.45 }));
      wall(O.x0, ocz, od, Math.PI / 2, oh, { ...OUTW, holes: hs });
      for (const q of hs) windowIn(O.x0, ocz, Math.PI / 2, q.x, q.w, q.y0, q.y1, 2);
      const v = viewPane(11, 4.4, 0, 0, 1, 1); v.rotation.y = Math.PI / 2; v.position.set(O.x0 - 1.3, 0.85, 0.4); v.userData.noCollide = true;
      wall(O.x1, ocz, od, -Math.PI / 2, oh, OUTW); wall(0, O.z1, ow, Math.PI, oh, OUTW); wall(0, O.z0, ow, 0, oh, { ...OUTW, up: 0x6f9184 });
      // Afternoon sun, in through the glass and across the carpet.
      const sun = add(new THREE.DirectionalLight(0xffdca6, 3.2)); sun.position.set(-8.4, 4.6, 3.2); sun.target.position.set(-1.6, -1, 0.4); add(sun.target);
      sun.castShadow = !IS_LOW_POWER; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
      Object.assign(sun.shadow.camera, { left: -5.2, right: 5.2, top: 3.4, bottom: -3.4, near: 1, far: 15 });
    } else if (rung === 2) {
      wall(O.x0, O.z1 / 2, O.z1, Math.PI / 2, oh, OUTW); wall(O.x1, O.z1 / 2, O.z1, -Math.PI / 2, oh, OUTW);
      wall(0, O.z1, ow, Math.PI, oh, { ...OUTW, holes: [{ x: -0.72, w: 1.5, y0: 1.08, y1: 2.3 }] }); windowIn(0, O.z1, Math.PI, -0.72, 1.5, 1.08, 2.3, 3);
    } else {
      wall(O.x0, O.z1 / 2, O.z1, Math.PI / 2, oh, OUTW); wall(O.x1, O.z1 / 2, O.z1, -Math.PI / 2, oh, OUTW); wall(0, O.z1, ow, Math.PI, oh, OUTW);
    }
    // The dividing wall, with the door opening; its frame is thin and never a
    // collider, so the gap stays walkable.
    if (rung !== 1) {
      wall(0, 0.05, ow, 0, oh, { ...OUTW, holes: [hole] });
      const [fm, fh] = [["wood", OAK], null, ["metal", BRASS], ["plain", WHITE]][rung], fw = rung === 2 ? 0.11 : 0.08;
      for (const zz of rung === 2 ? [0.062] : [0.062, -0.062]) { for (const s of [-1, 1]) put(fm, box(fw, D.h + fw, 0.03), fh, dcx + s * (D.w / 2 + fw / 2 - 0.006), -1 + (D.h + fw) / 2, zz); put(fm, box(D.w, fw, 0.03), fh, dcx, -1 + D.h + fw / 2, zz); }
      for (const s of [-1, 1]) put(fm, box(0.02, D.h, 0.10), fh, dcx + s * (D.w / 2 + 0.004), -1 + D.h / 2, 0); put(fm, box(D.w, 0.02, 0.10), fh, dcx, -1 + D.h + 0.006, 0);
    }
    // The rooms' own linings (faces 5 cm in from the layout's lines).
    if (rung === 0 || rung === 3) {
      const IN = rung === 0 ? { up: 0xf1e7d6, skirt: OAK, skirtMat: "wood", crown: WHITE } : { up: 0xf4ead4, skirt: WHITE };
      wall(0, I.z0 + 0.05, iw, 0, ih, rung === 0 ? { ...IN, up: 0x5d8a8e } : IN);
      wall(I.x0 + 0.05, I.z0 / 2, id, Math.PI / 2, ih, IN); wall(I.x1 - 0.05, I.z0 / 2, id, -Math.PI / 2, ih, IN);
      wall(0, -0.05, iw, Math.PI, ih, { ...IN, t: 0.004, thin: true, holes: [{ ...hole, x: -dcx }] });
    }

    // ---------------- The door ----------------
    if (D.sliding) {
      const steelTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = "#c9c4ba"; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { const v = Math.random() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.06})`; g.fillRect(Math.random() * w - 40, Math.random() * h, _rnd(40, 200), 1); } }, [1, 2]);
      const steel = new THREE.MeshStandardMaterial({ map: steelTex, color: 0xf2ece0, roughness: 0.42, metalness: 0.65, envMapIntensity: 0.9 });
      for (const side of [-1, 1]) {
        // At z = 0, inside the landing wall's thickness: open, they vanish into it.
        const lf = add(mesh(new THREE.BoxGeometry(D.w / 2, D.h, 0.03), steel, side * D.w / 4, -1 + D.h / 2, 0, false));
        lf.userData.noCollide = true; lf.userData.side = side; doorLeaves.push(lf);
      }
    } else {
      // A hinged leaf, pivoted at x0 so the full opening clears when it swings.
      const lw = D.w - 0.01, lh = D.h - (rung === 3 ? 0.02 : 0.01);
      doorPivot = group(() => {
        const X = lw / 2, Y = (rung === 3 ? 0.02 : 0.01) + lh / 2;
        if (D.glass) {
          for (const [w, h, x, y] of [[lw, 0.05, X, 0.025], [lw, 0.05, X, lh - 0.025], [0.045, lh, 0.0225, lh / 2], [0.045, lh, lw - 0.0225, lh / 2]]) put("metal", box(w, h, 0.032), IRON, x, y, 0);
          // a row of frosted dots at eye height, and a long oak pull
          for (let i = 0; i < 11; i++) for (const y of [1.44, 1.50]) put("plain", cyl(0.008, 0.008, 0.0108, 10), 0xc4d2cd, 0.10 + i * (lw - 0.2) / 10, y, 0, Math.PI / 2);
          for (const zz of [0.05, -0.05]) { put("wood", cyl(0.014, 0.014, 0.6, 12), OAK, lw - 0.10, 1.0, zz); for (const y of [0.76, 1.24]) put("metal", cyl(0.006, 0.006, 0.05, 6), IRON, lw - 0.10, y, zz / 2, Math.PI / 2); }
        } else {
          const [m, a, b] = rung === 0 ? ["wood", 0xc9955e, 0xb8834e] : ["plain", 0xf0e9da, 0xe4dccb];
          put(m, rung === 0 ? tbox(lw, lh, 0.036) : box(lw, lh, 0.036), a, X, Y, 0);
          for (const zz of [0.020, -0.020]) for (const [w, h, x, y] of rung === 0 ? [[lw - 0.24, 1.52, X, 1.16], [lw - 0.24, 0.18, X, 0.22]] : [[0.25, 0.72, 0.21, 1.48], [0.25, 0.72, lw - 0.21, 1.48], [0.25, 0.66, 0.21, 0.52], [0.25, 0.66, lw - 0.21, 0.52]]) { put(m, box(w, h, 0.012), b, x, y, zz); put(m, box(w - 0.045, h - 0.045, 0.016), a, x, y, zz); }
          for (const s of [1, -1]) {
            if (rung === 0) { put("metal", box(0.045, 0.17, 0.008), BRASS, lw - 0.07, 1.0, s * 0.024); put("metal", rbox(0.13, 0.02, 0.02, 0.008, 2), BRASS, lw - 0.12, 1.03, s * 0.058); put("metal", cyl(0.009, 0.009, 0.04, 8), BRASS, lw - 0.065, 1.03, s * 0.040, Math.PI / 2); }
            else { put("metal", cyl(0.026, 0.026, 0.008), BRASS, lw - 0.07, 0.98, s * 0.022, Math.PI / 2); put("metal", ball(0.029), BRASS, lw - 0.07, 0.98, s * 0.050); }
            // what hangs on it, at eye height, once it's shut: a map of the way out; a list and a tote
            if (s < 0 && rung === 0) { at(X, 1.62, -0.032, Math.PI); put("plain", box(0.30, 0.22, 0.004), 0xffffff, 0, 0, -0.002); put("art", pic("floors", 0.12, 0.17), 0xffffff, -0.07, 0, 0.002); put("art", pic("exit", 0.12, 0.06), 0xffffff, 0.07, 0.04, 0.002); room0(); }
            if (s < 0 && rung === 3) { at(X, 1.60, -0.030, Math.PI); put("art", pic("page", 0.17, 0.22), 0xffffff, 0, 0, 0.002, 0, 0, 0.03); put("plain", ball(0.010), 0xc8452f, 0, 0.10, 0.008); room0(); }
          }
        }
      });
      if (D.glass) { const gl = mesh(new THREE.BoxGeometry(lw - 0.04, lh - 0.06, 0.010), new THREE.MeshStandardMaterial({ color: 0xdfeceb, roughness: 0.04, transparent: true, opacity: 0.10, envMapIntensity: 0.35, depthWrite: false }), lw / 2, lh / 2, 0, false); gl.receiveShadow = false; doorPivot.add(gl); }
      doorPivot.position.set(dx0, -1, 0);
      noCol(doorPivot); add(doorPivot);
      doorLeaves.push(doorPivot);
      // Light under the door: from inside, the lit hall shows as a thin line.
      if (rung === 3 || rung === 0) {
        gapStrip = add(new THREE.Mesh(new THREE.PlaneGeometry(D.w - 0.04, rung === 3 ? 0.016 : 0.009), new THREE.MeshBasicMaterial({ color: 0xffe2b0, toneMapped: false, transparent: true })));
        gapStrip.position.set(dcx, -0.996 + (rung === 3 ? 0.008 : 0.0045), 0.03); gapStrip.rotation.y = Math.PI; gapStrip.userData.noCollide = true;
      }
    }

    // ---------------- Furnishing ----------------
    if (rung === 0) {
      // The corridor: what a building's people leave in one.
      at(-1.32, -1, 0.05); put("wood", box(1.34, 0.86, 0.03), OAK, 0, 1.62, 0.015); put("art", pic("notice", 1.28, 0.80), 0xffffff, 0, 1.62, 0.032); room0();
      at(-1.32, -1, 0.24); put("wood", rbox(1.2, 0.035, 0.32, 0.01, 2), OAK, 0, 0.80, 0); for (const x of [-0.54, 0.54]) for (const z of [-0.12, 0.12]) put("wood", cyl(0.017, 0.013, 0.79, 8), OAK_D, x, 0.395, z); put("wood", box(1.12, 0.02, 0.26), OAK_D, 0, 0.24, 0); books(-0.42, 0.02, 0.25, 0, 0.24); put("cloth", rbox(0.34, 0.17, 0.22, 0.04), 0xb98a54, 0.32, 0.335, 0);
      for (let i = 0; i < 3; i++) put("art", pic("page", 0.12, 0.16).rotateX(-Math.PI / 2), 0xffffff, 0.30 + i * 0.07, 0.819 + i * 0.002, 0.02 + i * 0.01, 0, 0.3 - i * 0.2); solid(1.2, 0.82, 0.32, 0, 0.41, 0); shade(1.6, 0.7, 0, 0.02); room0();
      plant(-1.72, -0.183, 0.24, 0.62, "blade", 0xe6d8c0);
      at(1.52, -1, 0.05); put("plain", box(0.20, 0.13, 0.012), 0x33524a, 0, 1.52, 0.006); put("glow", cyl(0.014, 0.014, 0.004, 12), 0x8be08f, 0.07, 1.52, 0.014, Math.PI / 2); put("plain", box(0.09, 0.012, 0.003), 0xf4efe0, -0.03, 1.54, 0.013); put("plain", box(0.07, 0.009, 0.003), 0xb9c8bc, -0.04, 1.51, 0.013); room0();
      hang("fern", 0.34, 0.46, 2.28, 0.62, 0.05, 0); plant(2.34, -1, 0.42, 0.98, "rubber", 0xe6d8c0); solid(0.3, 0.6, 0.3, 2.34, -0.7, 0.42);
      // the far end: double doors, the running man over them
      at(O.x1, -1, 1.2, -Math.PI / 2); put("wood", box(1.56, 2.14, 0.03), OAK_D, 0, 1.07, 0.012); for (const s of [-1, 1]) { put("wood", tbox(0.71, 2.03, 0.03), 0xc9955e, s * 0.365, 1.02, 0.028); put("plain", box(0.20, 0.62, 0.008), 0xbfd6dc, s * 0.40, 1.46, 0.046); put("metal", box(0.05, 0.28, 0.012), BRASS, s * 0.09, 1.04, 0.050); } put("plain", box(0.40, 0.21, 0.05), WHITE, 0, 2.33, 0.03); put("art", pic("exit", 0.36, 0.18), 0xffffff, 0, 2.33, 0.057); room0();
      // behind you: a bench, coats, two pictures
      bench(-1.35, O.z1 - 0.26, Math.PI, 1.5, TERRA); put("cloth", rbox(0.36, 0.36, 0.12, 0.055), MUSTARD, -0.86, -0.30, O.z1 - 0.16, 0.24, 0.1); hang("land", 0.62, 0.46, -1.78, 0.62, O.z1, Math.PI); hang("sail", 0.36, 0.48, -0.98, 0.62, O.z1, Math.PI);
      at(1.35, -1, O.z1, Math.PI); put("wood", box(1.3, 0.09, 0.022), OAK_D, 0, 1.72, 0.011); room0(); for (let i = 0; i < 5; i++) hookArm(0.85 + i * 0.25, 0.70, O.z1 - 0.02, Math.PI, 0.07);
      coat(1.10, 0.66, O.z1 - 0.03, Math.PI, 0x4a6a7c); coat(1.62, 0.66, O.z1 - 0.03, Math.PI, 0xb5653f, 0.72);
      for (const x of [-1.5, 1.5]) { put("plain", cyl(0.19, 0.19, 0.05, 28), WHITE, x, L.outTop - 0.025, 1.2); put("glow", cyl(0.17, 0.155, 0.045, 28), 0xffedcc, x, L.outTop - 0.065, 1.2); }

      // The meeting room.
      at(0, -1, -1.9); put("wood", rbox(1.8, 0.045, 0.9, 0.018, 3), 0xd3a670, 0, 0.7375, 0); for (const x of [-0.62, 0.62]) { put("metal", box(0.06, 0.70, 0.07), IRON, x, 0.36, 0); put("metal", box(0.07, 0.03, 0.66), IRON, x, 0.02, 0); } solid(1.8, 0.76, 0.9, 0, 0.38, 0); shade(2.3, 1.5, 0, 0);
      put("plain", cyl(0.052, 0.062, 0.17, 20), 0xe8e2d2, -0.12, 0.845, 0.02); put("plain", new THREE.TorusGeometry(0.045, 0.008, 6, 14), 0xe8e2d2, -0.19, 0.85, 0.02); mug(0.10, 0.76, 0.16, TEAL); mug(-0.36, 0.76, -0.20, TERRA); put("art", pic("page", 0.21, 0.29).rotateX(-Math.PI / 2), 0xffffff, -0.46, 0.762, 0.18, 0, 0.2); put("plain", box(0.012, 0.010, 0.14), 0xd7a548, -0.33, 0.766, 0.18, 0, -0.5); put("art", pic("page", 0.21, 0.29).rotateX(-Math.PI / 2), 0xffffff, 0.42, 0.762, -0.24, 0, 2.9); room0();
      chair(-0.45, -1.2, 0.08, MUSTARD); chair(0.40, -1.20, -0.14, TEAL); chair(-0.45, -2.6, Math.PI - 0.06, TERRA); chair(0.5, -2.6, Math.PI + 0.12, MUSTARD);
      at(0, -1, I.z0 + 0.05); put("metal", box(1.66, 1.06, 0.022), 0xc9c4ba, 0, 1.5, 0.011); put("art", pic("white", 1.6, 1.0), 0xffffff, 0, 1.5, 0.024); put("metal", box(1.5, 0.018, 0.06), 0xc9c4ba, 0, 0.98, 0.04); for (let i = 0; i < 3; i++) put("plain", cyl(0.008, 0.008, 0.11, 8), [0x2a5db0, 0xc0392b, 0x1e7a4a][i], 0.30 + i * 0.13, 0.996, 0.05, 0, 0, Math.PI / 2); room0();
      // sideboard, clock and pictures on the long walls
      at(I.x0 + 0.05 + 0.18, -1, -1.9, Math.PI / 2); put("wood", rbox(1.5, 0.70, 0.36, 0.012, 2), OAK, 0, 0.44, 0); put("wood", box(1.4, 0.09, 0.30), OAK_D, 0, 0.045, 0); for (const x of [-0.49, 0, 0.49]) { put("wood", box(0.46, 0.60, 0.010), 0xd8ad78, x, 0.44, 0.183); put("metal", ball(0.012), BRASS, x + 0.18, 0.50, 0.194); } solid(1.5, 0.8, 0.36, 0, 0.4, 0); books(-0.62, -0.10, 0.79, 0, 0.24); put("metal", cyl(0.055, 0.062, 0.24, 18), 0xd8d2c4, 0.16, 0.91, 0); put("plain", cyl(0.030, 0.030, 0.03), 0x2c2e31, 0.16, 1.045, 0); shade(1.9, 0.8, 0, 0.05); room0();
      plant(I.x0 + 0.23, -0.21, -2.42, 0.5, "trail", TERRA);
      hang("sail", 0.44, 0.59, I.x1 - 0.05, 0.60, -1.5, -Math.PI / 2); hang("land", 0.62, 0.46, I.x1 - 0.05, 0.62, -2.5, -Math.PI / 2); hang("fern", 0.24, 0.32, I.x0 + 0.05, 0.60, -0.62, Math.PI / 2);
      plant(1.42, -1, I.z0 + 0.36, 0.92, "rubber", 0xe6d8c0); solid(0.28, 0.6, 0.28, 1.42, -0.7, I.z0 + 0.36);
      // a wall clock with a live second hand
      const ck = group(() => { put("wood", cyl(0.175, 0.175, 0.035, 32), OAK_D, 0, 0, 0, Math.PI / 2); const f = new THREE.CircleGeometry(0.155, 32), u = f.attributes.uv, [a, b, c, d2] = ART.clock; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); put("art", f, 0xffffff, 0, 0, 0.0185); });
      const hand = (len, w, hex) => { const g2 = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.004), std(hex, 0.5)); g2.position.z = 0.023; m.position.y = len / 2 - 0.015; g2.add(m); ck.add(g2); return g2; };
      const hh = hand(0.085, 0.012, 0x222222), mh = hand(0.125, 0.008, 0x222222), sh = hand(0.13, 0.003, 0xc0392b), now = new Date();
      hh.rotation.z = -((now.getHours() % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2; mh.rotation.z = -now.getMinutes() / 60 * Math.PI * 2;
      ck.position.set(I.x0 + 0.068, 0.92, -1.6); ck.rotation.y = Math.PI / 2; ck.userData.sec = sh; wallClock = add(noCol(ck));
      for (const z of [-2.5, -1.0]) { put("plain", box(0.68, 0.02, 0.68), WHITE, 0, L.top - 0.008, z); inGlow.push(lightPanel(0.6, 0.6, 0, L.top - 0.018, z, lampHex, 1.5)); }
      put("plain", box(0.5, 0.012, 0.3), 0xe6e1d6, -1.15, L.top - 0.006, -0.8); for (let k = 0; k < 6; k++) put("plain", box(0.46, 0.012, 0.012), 0xa9a498, -1.15, L.top - 0.014, -0.92 + k * 0.045);
      const sw = add(mesh(box(0.08, 0.12, 0.012), std(0xf6f4ee, 0.4), dx1 + 0.22, 0.28, -0.060, false)); sw.userData.noCollide = true; put("plain", box(0.030, 0.052, 0.012), 0xffffff, dx1 + 0.22, 0.282, -0.068, 0.12);
      clickables.push({ obj: sw, act: "light", reach: 1.3 });
    } else if (rung === 1) {
      // The booth: an oak box with a felt inside.
      const H = L.top + 1.06;
      for (const s of [-1, 1]) { put("wood", tbox(0.035, H, id + 0.10), OAK_D, s * 0.6075, -1 + H / 2, I.z0 / 2 - 0.03); for (let i = 0; i < 17; i++) put("wood", box(0.018, H - 0.06, 0.042), OAK, s * 0.632, -1 + H / 2, 0.0 - i * 0.069); solid(0.05, H, id + 0.06, s * 0.60, -1 + H / 2, I.z0 / 2 - 0.03); }
      put("wood", tbox(iw + 0.18, H, 0.04), OAK, 0, -1 + H / 2, I.z0 - 0.07); solid(iw + 0.14, H, 0.06, 0, -1 + H / 2, I.z0 - 0.04); put("wood", rbox(iw + 0.26, 0.07, id + 0.20, 0.025, 3), OAK_D, 0, L.top + 0.085, I.z0 / 2 - 0.03);
      shade(1.9, 1.9, 0, -0.55 + 0, -0.996);
      put("plain", box(iw + 0.17, 0.17, 0.05), 0x3f5e52, 0, 0.95 + 0.17, 0.012); at(0, 1.12, 0.040); put("art", pic("phone", 0.13, 0.13), 0xffffff, -0.42, 0, 0); put("glow", cyl(0.018, 0.018, 0.004, 14), 0x8be08f, 0.46, 0, 0, Math.PI / 2); room0();
      for (const s of [-1, 1]) { put("metal", box(0.05, 2.04, 0.05), IRON, s * 0.592, 0.02, 0); put("metal", box(0.03, 2.0, 0.04), IRON, s * 0.413, 0, 0); solid(0.17, 2.0, 0.05, s * 0.50, 0, 0); }
      const side = new THREE.MeshStandardMaterial({ color: 0xdfeceb, roughness: 0.04, transparent: true, opacity: 0.10, envMapIntensity: 0.35, depthWrite: false });
      for (const s of [-1, 1]) add(mesh(box(0.14, 1.98, 0.010), side, s * 0.50, 0, 0, false)).userData.noCollide = true;
      // felt: ribbed to desk height, quilted panels above it, a seam at the eye
      const FELT = 0xa9bfa9, RIB = 0x7d9a85;
      for (const [w, x, z, ry] of [[iw - 0.1, 0, I.z0 + 0.05, 0], [id - 0.06, I.x0 + 0.05, I.z0 / 2, Math.PI / 2], [id - 0.06, I.x1 - 0.05, I.z0 / 2, -Math.PI / 2]]) {
        at(x, -1, z, ry); put("cloth", tbox(w, 2.2, 0.04), 0x6f8a77, 0, 1.1, -0.026);
        for (let i = 0, n = Math.round(w / 0.066); i < n; i++) put("cloth", rbox(0.050, 0.90, 0.026, 0.012, 2), RIB, (i + 0.5 - n / 2) * w / n, 0.46, 0);
        put("wood", box(w, 0.03, 0.03), OAK, 0, 0.93, 0.004);
        for (let i = 0; i < 2; i++) for (const [y, h] of [[1.265, 0.60], [1.875, 0.59]]) { put("cloth", rbox(w / 2 - 0.008, h, 0.034, 0.015, 3), FELT, (i - 0.5) * w / 2, y, 0); put("wood", cyl(0.011, 0.011, 0.006, 12), OAK_D, (i - 0.5) * w / 2, y, 0.019, Math.PI / 2); }
        room0();
      }
      put("wood", rbox(iw - 0.12, 0.035, 0.32, 0.012, 2), OAK, 0, -0.045, I.z0 + 0.21);
      put("wood", rbox(0.20, 0.022, 0.17, 0.008, 2), OAK, 0.345, 0.26, -0.955); put("metal", box(0.14, 0.05, 0.010), IRON, 0.345, 0.225, -1.026);
      at(-0.18, 0, I.z0 + 0.071); put("art", pic("cards", 0.40, 0.267), 0xffffff, 0, 0.60, 0.002, 0, 0, -0.02); for (const x of [-0.17, 0.17]) put("plain", ball(0.009), 0xc8452f, x, 0.71, 0.008); room0();
      plant(-0.40, -0.027, -0.97, 0.30, "trail", TERRA); at(0, -0.027, -0.90); put("art", pic("page", 0.13, 0.17).rotateX(-Math.PI / 2), 0xffffff, 0.02, 0.003, 0.0, 0, 0.25); put("plain", cyl(0.005, 0.005, 0.13, 6), MUSTARD, 0.13, 0.008, 0.02, Math.PI / 2, 0.4); put("plain", box(0.11, 0.010, 0.07), 0x2c2e31, 0.32, 0.005, -0.06); room0();
      hang("fern", 0.17, 0.23, I.x0 + 0.072, 0.58, -0.50, Math.PI / 2);
      hookArm(I.x1 - 0.072, 0.74, -0.45, -Math.PI / 2, 0.07); at(I.x1 - 0.115, 0.62, -0.45, -Math.PI / 2); put("plain", new THREE.TorusGeometry(0.085, 0.010, 8, 22, Math.PI), 0x3a3d40, 0, 0.035, 0); for (const s of [-1, 1]) put("cloth", cyl(0.036, 0.036, 0.030, 16), TERRA, s * 0.085, 0.015, 0, 0, 0, Math.PI / 2); room0();
      put("plain", cyl(0.10, 0.10, 0.008, 24), 0xbfb8a6, 0.28, L.top - 0.005, -0.85); for (let i = 0; i < 5; i++) put("plain", box(0.15, 0.004, 0.012), 0x8a8474, 0.28, L.top - 0.010, -0.90 + i * 0.025);
      put("metal", cyl(0.155, 0.155, 0.014, 28), BRASS, 0, L.top - 0.007, -0.42); { const p = lightPanel(0.26, 0.26, 0, L.top - 0.013, -0.42, lampHex, 1.25); p.geometry.dispose(); p.geometry = new THREE.CircleGeometry(0.135, 28); inGlow.push(p); }

      // The office around it.
      for (const [z, hex, i] of [[-2.2, MUSTARD, 0], [-0.4, TEAL, 1], [1.4, TERRA, 2], [3.0, SAGE, 3]]) {
        at(2.8, -1, z); put("wood", rbox(1.6, 0.035, 0.75, 0.01, 2), OAK, 0, 0.7275, 0); for (const x of [-0.74, 0.74]) for (const zz of [-0.32, 0.32]) put("plain", cyl(0.020, 0.015, 0.71, 8), WHITE, x, 0.355, zz); solid(1.6, 0.75, 0.75, 0, 0.37, 0); shade(2.1, 1.2, 0, 0.05);
        put("plain", rbox(0.60, 0.36, 0.028, 0.010, 2), 0x2c2e31, 0, 1.03, -0.20); put("art", pic("screen", 0.565, 0.32), 0xffffff, 0, 1.03, -0.185); put("metal", box(0.04, 0.16, 0.02), IRON, 0, 0.82, -0.215); put("metal", cyl(0.10, 0.10, 0.010), IRON, 0, 0.75, -0.215); put("plain", box(0.38, 0.014, 0.12), 0xe9e4d8, -0.02, 0.753, 0.10);
        mug(-0.42, 0.745, 0.08 + (i % 2) * 0.1, [TERRA, 0xe9e4d8, TEAL, MUSTARD][i]); put("art", pic("page", 0.15, 0.21).rotateX(-Math.PI / 2), 0xffffff, 0.44, 0.748, 0.08, 0, 0.2 - i * 0.25); if (i % 2) books(-0.72, -0.44, 0.745, -0.22, 0.22);
        room0(); chair(2.72 + (i % 2) * 0.16, z + 0.62, [0.25, -0.5, 0.1, -0.2][i], hex);
        if (!(i % 2)) plant(3.36, -0.255, z - 0.20, 0.42, "trail", 0xe6d8c0);
      }
      // shelves on the green wall; the notice board and clock on the right one
      at(-2.45, -1, O.z0 + 0.17); for (const x of [-0.92, 0, 0.92]) put("wood", box(0.03, 1.9, 0.30), OAK_D, x, 0.95, 0); for (const [y, i] of [[0.10, 0], [0.55, 1], [1.0, 2], [1.45, 3], [1.89, 4]]) { put("wood", box(1.86, 0.028, 0.31), OAK, 0, y, 0); if (i < 4) { books(-0.88, -0.88 + _rnd(0.35, 0.8), y + 0.014, -0.02, 0.32); if (i !== 2) books(0.04, 0.04 + _rnd(0.3, 0.7), y + 0.014, -0.02, 0.30); } } put("cloth", rbox(0.36, 0.22, 0.26, 0.03), 0xb98a54, 0.60, 0.24, 0); put("plain", ball(0.10, 1, 1.25, 1), TEAL, 0.35, 1.14, 0); solid(1.9, 1.9, 0.3, 0, 0.95, 0); shade(2.3, 0.7, 0, 0.1); room0();
      plant(-1.75, 0.90, O.z0 + 0.18, 0.55, "trail", TERRA); hang("land", 0.92, 0.69, 1.05, 0.62, O.z0, 0); hang("sail", 0.42, 0.56, 1.98, 0.62, O.z0, 0);
      at(O.x1, -1, 0.4, -Math.PI / 2); put("wood", box(1.66, 1.06, 0.03), OAK, 0, 1.62, 0.015); put("art", pic("notice", 1.6, 1.0), 0xffffff, 0, 1.62, 0.032); room0();
      hang("fern", 0.44, 0.60, O.x1, 0.62, 2.35, -Math.PI / 2); hang("sail", 0.44, 0.60, O.x1, 0.62, 3.05, -Math.PI / 2);
      // facing the booth door: a coffee corner, a big picture, two armchairs' worth of plants
      at(-0.6, -1, O.z1 - 0.26, Math.PI); put("wood", box(3.0, 0.84, 0.46), 0xe9e2d2, 0, 0.44, 0); put("wood", rbox(3.06, 0.04, 0.52, 0.012, 2), OAK, 0, 0.88, 0); for (let k = 0; k < 5; k++) { put("plain", box(0.57, 0.72, 0.012), 0xf3ede0, -1.2 + k * 0.6, 0.45, 0.234); put("metal", box(0.12, 0.012, 0.018), BRASS, -1.2 + k * 0.6, 0.76, 0.246); } solid(3.0, 0.9, 0.46, 0, 0.45, 0); shade(3.6, 1.0, 0, 0.1);
      put("plain", rbox(0.30, 0.36, 0.30, 0.03), 0x3a3d40, 1.15, 1.08, 0); put("metal", box(0.20, 0.02, 0.16), 0xd8d2c4, 1.15, 0.92, 0.10); put("glow", cyl(0.010, 0.010, 0.004, 10), 0xffb060, 1.23, 1.20, 0.152, Math.PI / 2); for (let i = 0; i < 4; i++) mug(0.86 - i * 0.12, 0.90, 0.05 * (i % 2), [TERRA, TEAL, MUSTARD, 0xe9e4d8][i]); put("plain", cyl(0.12, 0.08, 0.09, 20), 0xe9e4d8, 0.15, 0.945, 0); for (let i = 0; i < 5; i++) put("plain", ball(0.040), [0xd9653a, 0xd98f3a, 0x9ab04a][i % 3], 0.15 + Math.cos(i * 1.26) * 0.055, 0.99, Math.sin(i * 1.26) * 0.055); room0();
      hang("land", 1.32, 0.99, -0.75, 0.80, O.z1, Math.PI, OAK_D); plant(-1.85, -0.10, O.z1 - 0.26, 0.62, "blade", TERRA);
      plant(-3.45, -1, 3.35, 1.25, "rubber", 0xe6d8c0); plant(-3.5, -1, -0.85, 1.05, "blade", TERRA); plant(1.10, -1, -0.95, 1.05, "rubber", TEAL); for (const [x, z] of [[-3.45, 3.35], [-3.5, -0.85], [1.10, -0.95]]) solid(0.32, 0.6, 0.32, x, -0.7, z);
      for (const [x, z] of [[1.2, 1.5], [-1.6, 1.9], [2.8, -1.4]]) { put("plain", cyl(0.004, 0.004, 0.42, 5), 0x2c2e31, x, L.outTop - 0.21, z); put("plain", cyl(0.05, 0.20, 0.16, 26, true), MUSTARD, x, L.outTop - 0.49, z); put("glow", cyl(0.165, 0.165, 0.008, 24), 0xffedcc, x, L.outTop - 0.565, z); }
      outL.position.y = L.outTop - 0.66;
    } else if (rung === 2) {
      // The lobby. Its paint and its view change with the floor you ride to.
      const paint = new THREE.MeshStandardMaterial({ map: noiseTex("#efefef", 0.045, [1, 1]), normalMap: plaster.normal, roughness: 0.9, envMapIntensity: 0.15 }), dadoG = [];
      const dado = (x, z, ry, w, dx = 0) => { const g = tbox(w, 1.05, 0.012); g.translate(dx, 0.525, 0.006); g.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(x, -1, z)); dadoG.push(g); };
      dado(O.x0, 1.5, Math.PI / 2, 3); dado(O.x1, 1.5, -Math.PI / 2, 3); dado(0, 3, Math.PI, 4); dado(0, 0.05, 0, 1.52, -1.24); dado(0, 0.05, 0, 1.52, 1.24);
      const dm = add(new THREE.Mesh(mergeGeometries(dadoG), paint)); dm.receiveShadow = true; dm.userData.noCollide = true;
      const liftView = viewPane(3.2, 2.0, 0.2, 0, 0.75, 0.62); liftView.position.set(0.72, 0.72, O.z1 + 0.8); liftView.rotation.y = Math.PI; liftView.userData.noCollide = true;
      const signC = document.createElement("canvas"); signC.width = signC.height = 256; const signT = new THREE.CanvasTexture(signC); signT.colorSpace = THREE.SRGBColorSpace;
      const signM = new THREE.MeshStandardMaterial({ map: signT, transparent: true, roughness: 0.9 });
      const sign = (s, x, y, z, ry) => { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(s, s), signM)); m.position.set(x, y, z); m.rotation.y = ry; m.userData.noCollide = true; };
      sign(0.62, 1.22, 0.72, 0.056, 0);
      // The number again, big, on the wall facing the lift: what you see when the doors part.
      sign(1.0, -0.92, 0.62, O.z1 - 0.006, Math.PI);
      const FLOORS = [null, { wall: 0x9db39f, ink: "#5f7f6c", v: 0.02 }, { wall: 0x8fb0bd, ink: "#4c7688", v: 0.13 }, { wall: 0xd8a07c, ink: "#b4663f", v: 0.25 }, { wall: 0xdcb767, ink: "#a97a24", v: 0.37 }];
      lobbyPaint = (n) => {
        const g = signC.getContext("2d"), F = FLOORS[n]; g.clearRect(0, 0, 256, 256);
        g.fillStyle = F.ink; g.font = "800 230px Vazirmatn, 'Trebuchet MS', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(window.fnum ? window.fnum(n) : String(n), 128, 140);
        signT.needsUpdate = true; paint.color.setHex(F.wall);
        const u = liftView.geometry.attributes.uv; for (let i = 0; i < 4; i++) u.setY(i, F.v + (i < 2 ? 0.60 : 0)); u.needsUpdate = true;
      };
      hang("floors", 0.42, 0.56, -1.12, 0.62, 0.05, 0, BRASS); plant(-1.58, -1, 0.42, 0.98, "rubber", 0xe6d8c0); solid(0.3, 0.6, 0.3, -1.58, -0.7, 0.42); plant(1.62, -1, 0.40, 0.88, "blade", TERRA); solid(0.28, 0.6, 0.28, 1.62, -0.7, 0.40);
      hang("land", 0.72, 0.54, O.x0, 0.66, 1.5, Math.PI / 2); hang("fern", 0.40, 0.54, O.x1, 0.66, 1.15, -Math.PI / 2); hang("sail", 0.40, 0.54, O.x1, 0.66, 1.85, -Math.PI / 2);
      bench(0.72, O.z1 - 0.26, Math.PI, 1.4, TEAL); put("cloth", rbox(0.36, 0.34, 0.12, 0.055), MUSTARD, 1.22, -0.32, O.z1 - 0.16, 0.24, -0.1); plant(-1.55, -1, O.z1 - 0.42, 1.05, "rubber", TERRA); solid(0.3, 0.6, 0.3, -1.55, -0.7, O.z1 - 0.42);
      put("cloth", tbox(1.0, 0.014, 0.62), 0x5b6b66, 0, -0.992, 0.46); put("cloth", tbox(0.90, 0.016, 0.52), 0x7a8c84, 0, -0.991, 0.46);
      put("plain", cyl(0.30, 0.30, 0.03, 36), WHITE, 0, L.outTop - 0.014, 1.5); put("glow", ball(0.27, 1, 0.34, 1), 0xffedcc, 0, L.outTop - 0.03, 1.5);
      for (const z of [0.75, 2.25]) for (const s of [-1, 1]) { put("metal", box(0.02, 0.18, 0.09), BRASS, s * (O.x1 - 0.012), 0.92, z); put("glow", cyl(0.045, 0.06, 0.15, 16), 0xffe6bd, s * (O.x1 - 0.07), 0.94, z); }
      // call plate: two arrows, lit
      const callPlate = add(mesh(rbox(0.09, 0.19, 0.014, 0.005, 2), std(0xd9cdb4, 0.3, 0.7), 0.62, 0.27, 0.057, false)); callPlate.userData.noCollide = true;
      for (const s of [-1, 1]) { put("plain", cyl(0.024, 0.024, 0.010, 18), 0x2c2e31, 0.62, 0.27 + s * 0.042, 0.066, Math.PI / 2); put("glow", new THREE.CircleGeometry(0.012, 3).rotateZ(s * Math.PI / 2), 0xffc070, 0.62, 0.27 + s * 0.042, 0.0725); }
      clickables.push({ obj: callPlate, act: "open", reach: 1.6 });

      // The car: oak to the handrail, warm enamel above it, seams between.
      const ENAMEL = 0xe0d2b4, ch = ih - 1.06, X = I.x1 - 0.04, Z = I.z0 + 0.04;
      const carWall = (w, x, z, ry, n) => {
        at(x, -1, z, ry); put("plain", box(w, ih, 0.03), 0x2c2a28, 0, ih / 2, -0.018); solid(w, ih, 0.06, 0, ih / 2, -0.04);
        for (let i = 0; i < n; i++) { const pw = w / n - 0.007, px = (i + 0.5 - n / 2) * w / n; put("wood", tbox(pw, 0.80, 0.014), OAK, px, 0.545, 0); put("plain", rbox(pw, ch - 0.02, 0.016, 0.006, 2), ENAMEL, px, 0.965 + ch / 2, 0); }
        put("metal", box(w, 0.13, 0.018), 0xbdb8ad, 0, 0.065, 0.001);
        put("metal", cyl(0.019, 0.019, w - 0.14, 14), BRASS, 0, 0.93, 0.075, 0, 0, Math.PI / 2); for (const s of [-1, 1]) put("metal", cyl(0.010, 0.010, 0.07, 8), BRASS, s * (w / 2 - 0.12), 0.93, 0.040, Math.PI / 2);
        room0();
      };
      carWall(iw - 0.08, 0, Z, 0, 2); carWall(id - 0.10, -X, I.z0 / 2 - 0.02, Math.PI / 2, 2); carWall(id - 0.42, X, I.z0 / 2 - 0.18, -Math.PI / 2, 1);
      at(X, -1, -0.24, -Math.PI / 2); put("metal", box(0.32, ih, 0.03), 0xd2ccbf, 0, ih / 2, -0.012); solid(0.32, ih, 0.06, 0, ih / 2, -0.04); room0();
      for (const [x0, x1] of [[I.x0, dx0], [dx1, I.x1]]) { put("metal", box(x1 - x0, ih, 0.05), 0xd2ccbf, (x0 + x1) / 2, L.top - ih / 2, -0.05); solid(x1 - x0, ih, 0.05, (x0 + x1) / 2, L.top - ih / 2, -0.05); }
      put("metal", box(iw, ih - D.h, 0.05), 0xd2ccbf, 0, (L.top - 1 + D.h) / 2, -0.05);
      hang("sail", 0.30, 0.40, 0.10, 0.60, Z + 0.008, 0, BRASS); at(-X + 0.008, 0.66, -0.52, Math.PI / 2); put("art", pic("load", 0.15, 0.21), 0xffffff, 0, 0, 0.002); room0();
      at(-X + 0.008, 0.98, -0.52, Math.PI / 2); put("plain", box(0.26, 0.09, 0.008), 0xcfc8b8, 0, 0, 0); for (let i = 0; i < 5; i++) put("plain", box(0.22, 0.007, 0.006), 0x6a665c, 0, -0.03 + i * 0.015, 0.005); room0();
      put("metal", box(0.05, 0.05, 0.03), BRASS, LANTERN.x, 1.10, Z + 0.02); put("metal", cyl(0.007, 0.007, 0.17, 8), BRASS, LANTERN.x, 1.09, Z + 0.09, Math.PI / 2); put("metal", cyl(0.005, 0.005, 0.10, 6), BRASS, LANTERN.x, 1.035, LANTERN.z);
      // Car operating panel on the right side wall, near the front.
      const btnFace = (label) => { const tx = canvasTex(64, 64, (g) => { g.fillStyle = "#fbf5e6"; g.fillRect(0, 0, 64, 64); g.fillStyle = "#3a3630"; g.font = `bold ${label.length > 1 ? 24 : 38}px Vazirmatn, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, 32, 35); }); tx.center.set(0.5, 0.5); tx.rotation = Math.PI / 2; return tx; };
      const spots = [[1, -0.045, 0.12], [2, 0.045, 0.12], [3, -0.045, 0.20], [4, 0.045, 0.20]], ctl = [["◀▶", -0.045, 0.01, "open"], ["▶◀", 0.045, 0.01, "close"]];
      cop = group(() => { put("metal", rbox(0.22, 0.62, 0.016, 0.006, 2), 0xb9a67e, 0, 0, 0); put("plain", box(0.17, 0.095, 0.006), 0x1a1a1a, 0, 0.27, 0.007); for (const [, x, y] of [...spots, ...ctl.map((c) => [0, c[1], c[2]])]) put("metal", new THREE.TorusGeometry(0.0285, 0.0035, 8, 24), 0xf0e6cc, x, y, 0.013); for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) put("plain", cyl(0.0035, 0.0035, 0.002, 6), 0x3a3428, -0.036 + j * 0.012, -0.18 - i * 0.012, 0.009, Math.PI / 2); });
      cop.position.set(X - 0.012, 0.10, -0.24); cop.rotation.y = -Math.PI / 2; cop.userData.floorBtns = {};
      const mkBtn = (label, x, y, act) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 24), new THREE.MeshStandardMaterial({ map: btnFace(label), roughness: 0.4, emissive: 0xffa040, emissiveIntensity: 0 })); b.rotation.x = Math.PI / 2; b.position.set(x, y, 0.012); cop.add(b); clickables.push({ obj: b, act, reach: 1.3 }); return b; };
      for (const [n, x, y] of spots) cop.userData.floorBtns[n] = mkBtn(window.fnum ? window.fnum(n) : String(n), x, y, "floor" + n);
      for (const [l, x, y, a] of ctl) mkBtn(l, x, y, a);
      const dC = document.createElement("canvas"); dC.width = 128; dC.height = 64; const dT = new THREE.CanvasTexture(dC); dT.colorSpace = THREE.SRGBColorSpace;
      const dispM = new THREE.MeshBasicMaterial({ map: dT, toneMapped: false });
      const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), dispM); disp.position.set(0, 0.27, 0.011); cop.add(disp);
      // The floor again over the doors, inside (where people actually look) and out.
      for (const [z, ry, s] of [[-0.078, Math.PI, 1], [0.066, 0, 1.25]]) { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(0.24 * s, 0.11 * s), dispM)); m.position.set(0, -1 + D.h + (ry ? 0.075 : 0.20), z); m.rotation.y = ry; m.userData.noCollide = true; }
      put("metal", box(0.36, 0.20, 0.014), BRASS, 0, -1 + D.h + 0.20, 0.057);
      digitPaint = (n, dir) => {
        const g = dC.getContext("2d"); g.fillStyle = "#14100c"; g.fillRect(0, 0, 128, 64);
        g.fillStyle = "#ff9a48"; g.font = "bold 44px Vazirmatn, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText((dir > 0 ? "▲ " : dir < 0 ? "▼ " : "") + (window.fnum ? window.fnum(n) : n), 64, 35); dT.needsUpdate = true;
      };
      noCol(cop); add(cop);
      put("plain", box(0.82, 0.018, 1.02), WHITE, 0, L.top - 0.008, -0.65); inGlow.push(lightPanel(0.74, 0.94, 0, L.top - 0.017, -0.65, lampHex, 0.7));
    } else {
      // The closet's hall: a front hall like anybody's.
      const rugMaps = makeRugMaps();
      const runner = add(new THREE.Mesh(new THREE.PlaneGeometry(0.86, 2.1), new THREE.MeshStandardMaterial({ map: rugMaps.albedo, normalMap: rugMaps.normal, color: 0xc9a894, roughness: 0.98 })));
      runner.rotation.x = -Math.PI / 2; runner.position.set(0, -0.993, 1.32); runner.receiveShadow = true; runner.userData.noCollide = true;
      hang("land", 0.44, 0.33, -0.98, 0.62, 0.05, 0); at(0.98, -1, 0.05); put("wood", box(0.72, 0.09, 0.022), OAK, 0, 1.70, 0.011); room0(); for (let i = 0; i < 3; i++) hookArm(0.74 + i * 0.24, 0.68, 0.07, 0, 0.07); coat(0.76, 0.64, 0.08, 0, 0x5b7f74, 0.78); put("cloth", cyl(0.13, 0.14, 0.012, 22), 0xc79a5a, 1.22, 0.66, 0.135, 1.3); put("cloth", cyl(0.075, 0.085, 0.09, 20), 0xc79a5a, 1.22, 0.68, 0.18, 1.3);
      at(0.98, -1, 0.20); for (const [x, hex] of [[-0.16, 0x8a4a34], [0.12, 0x3f5e6a]]) for (const s of [-1, 1]) { put("plain", rbox(0.075, 0.055, 0.22, 0.025), hex, x + s * 0.045, 0.045, 0.03); put("plain", rbox(0.072, 0.07, 0.11, 0.028), hex, x + s * 0.045, 0.085, -0.03); } shade(0.7, 0.5, 0, 0.02); room0();
      // left wall: a console with the day's post, a round mirror, a lamp
      at(O.x0 + 0.17, -1, 1.35, Math.PI / 2); put("wood", rbox(0.9, 0.035, 0.30, 0.01, 2), OAK, 0, 0.80, 0); put("wood", box(0.82, 0.11, 0.26), OAK_D, 0, 0.73, 0); for (const s of [-1, 1]) for (const z of [-0.11, 0.11]) put("wood", cyl(0.018, 0.012, 0.70, 8), OAK_D, s * 0.40, 0.35, z); put("metal", ball(0.012), BRASS, 0, 0.73, 0.14); solid(0.9, 0.82, 0.3, 0, 0.41, 0); shade(1.2, 0.65, 0, 0);
      put("plain", cyl(0.10, 0.06, 0.05, 20), TEAL, 0.22, 0.845, 0.02); put("metal", new THREE.TorusGeometry(0.022, 0.004, 6, 14).rotateX(1.4), BRASS, 0.21, 0.868, 0.03); put("art", pic("page", 0.13, 0.18).rotateX(-Math.PI / 2), 0xffffff, 0.02, 0.820, 0.03, 0, 0.4); put("plain", cyl(0.055, 0.065, 0.02), BRASS, -0.30, 0.828, 0); put("plain", ball(0.055, 1, 1.2, 1), 0xe9dcc4, -0.30, 0.895, 0); put("glow", cyl(0.065, 0.105, 0.14, 22), 0xffe2b0, -0.30, 1.05, 0); room0();
      at(O.x0, 0.62, 1.35, Math.PI / 2); put("wood", cyl(0.27, 0.27, 0.025, 40), OAK, 0, 0, 0.012, Math.PI / 2); put("metal", cyl(0.235, 0.235, 0.006, 40), 0xdfe6e4, 0, 0, 0.026, Math.PI / 2); room0();
      hang("kid", 0.30, 0.25, O.x1, 0.70, 0.75, -Math.PI / 2, 0xd9a441); hang("sail", 0.34, 0.45, O.x1, 0.60, 1.30, -Math.PI / 2); hang("fern", 0.30, 0.40, O.x1, 0.62, 1.88, -Math.PI / 2);
      // far end: the front door, daylight in its glass; a radiator; a plant
      at(0.6, -1, O.z1, Math.PI); put("plain", box(1.0, 2.16, 0.03), WHITE, 0, 1.08, 0.014); put("plain", box(0.84, 2.02, 0.04), 0x4f7468, 0, 1.01, 0.034); for (const s of [-1, 1]) put("plain", box(0.29, 0.72, 0.012), 0x5d8477, s * 0.19, 0.52, 0.058); put("wood", box(0.66, 0.70, 0.014), WHITE, 0, 1.50, 0.056); put("metal", box(0.24, 0.055, 0.010), BRASS, 0, 1.02, 0.060); put("metal", ball(0.030), BRASS, -0.35, 1.02, 0.085); room0();
      { const v = viewPane(0.60, 0.64, 0.30, 0.36, 0.52, 0.86); v.rotation.y = Math.PI; v.position.set(0.6, 0.50, O.z1 - 0.066); v.userData.noCollide = true; at(0.6, 0.50, O.z1 - 0.068, Math.PI); put("plain", box(0.018, 0.64, 0.010), WHITE); put("plain", box(0.60, 0.018, 0.010), WHITE); room0(); }
      put("cloth", tbox(0.70, 0.016, 0.42), 0x9a7a50, 0.6, -0.990, O.z1 - 0.28);
      at(-0.72, -1, O.z1 - 0.08, Math.PI); for (let i = 0; i < 11; i++) put("plain", rbox(0.062, 0.58, 0.09, 0.022, 2), WHITE, -0.36 + i * 0.072, 0.40, 0); solid(0.9, 0.7, 0.12, 0, 0.35, 0); put("wood", box(0.96, 0.03, 0.18), OAK, 0, 0.74, 0.01); room0(); plant(-0.95, -0.245, O.z1 - 0.10, 0.46, "trail", TERRA); books(-0.74, -0.50, -0.245, O.z1 - 0.10, 0.20, 0.13);
      put("plain", cyl(0.06, 0.06, 0.02), BRASS, 0, L.outTop - 0.01, 1.3); put("plain", cyl(0.004, 0.004, 0.10, 5), BRASS, 0, L.outTop - 0.06, 1.3); put("glow", ball(0.115), 0xffe9c6, 0, L.outTop - 0.21, 1.3);

      // The closet: shelves at shoulder height, everything a house puts away.
      const tin = (x, y, z, hex, s = 1) => { put("metal", cyl(0.068 * s, 0.068 * s, 0.15 * s, 18), 0xc9c4b8, x, y + 0.075 * s, z); put("plain", cyl(0.0695 * s, 0.0695 * s, 0.085 * s, 18, true), hex, x, y + 0.072 * s, z); put("metal", cyl(0.071 * s, 0.071 * s, 0.008, 18), 0xdad5ca, x, y + 0.152 * s, z); };
      const jar = (x, y, z, hex) => { put("plain", cyl(0.045, 0.045, 0.12, 14), hex, x, y + 0.06, z); put("metal", cyl(0.047, 0.047, 0.022, 14), BRASS, x, y + 0.131, z); };
      const fold = (x, y, z, cs) => cs.forEach((c, i) => put("cloth", rbox(0.17, 0.045, 0.23, 0.02, 2), c, x, y + 0.024 + i * 0.045, z, 0, _rnd(-0.05, 0.05)));
      const crate = (x, y, z, h, d = 0.24) => { const g = box(0.17, h, d), u = g.attributes.uv, [a, b, c, d2] = ART.card; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); put("art", g, 0xffffff, x, y + h / 2, z, 0, _rnd(-0.06, 0.06)); };
      const basket = (x, y, z, hex) => { put("cloth", rbox(0.18, 0.15, 0.27, 0.03), 0xb98a54, x, y + 0.075, z); put("cloth", rbox(0.15, 0.05, 0.23, 0.02), hex, x, y + 0.155, z); };
      for (const s of [-1, 1]) {
        const x = s * 0.40;
        for (const y of [-0.55, -0.05, 0.42, 0.82]) { put("wood", tbox(0.2, 0.022, 0.8), OAK, x, y, -0.56); put("wood", box(0.012, 0.035, 0.8), OAK_D, x - s * 0.096, y, -0.56); }
        for (const z of [-0.95, -0.17]) put("wood", tbox(0.2, 1.9, 0.02), OAK_D, x, -0.05, z);
        const Y = [-0.539, -0.039, 0.431, 0.831];
        if (s < 0) { crate(x, Y[0], -0.76, 0.30, 0.34); basket(x, Y[0], -0.38, 0xe9dcc4); tin(x, Y[1], -0.82, TERRA); tin(x, Y[1], -0.66, SAGE); tin(x + 0.01, Y[1] + 0.153, -0.74, MUSTARD, 0.8); basket(x, Y[1], -0.40, TEAL); jar(x, Y[2], -0.84, 0xd9c49a); jar(x + 0.02, Y[2], -0.73, 0x8a5a3a); jar(x, Y[2], -0.62, 0xc8a24a); fold(x, Y[2], -0.38, [0xe9dcc4, SAGE, 0xd8a07c, 0x8fb0bd]); crate(x, Y[3], -0.70, 0.18, 0.30); fold(x, Y[3], -0.36, [0xd8c8b0, 0xb87a6a]); }
        else { basket(x, Y[0], -0.78, SAGE); crate(x, Y[0], -0.42, 0.24, 0.32); fold(x, Y[1], -0.80, [0x8fb0bd, 0xe9dcc4, 0x8fb0bd, 0xd8a07c]); put("plain", rbox(0.15, 0.17, 0.30, 0.02), 0xb5523c, x, Y[1] + 0.085, -0.44); put("metal", box(0.02, 0.03, 0.16), 0xdad5ca, x, Y[1] + 0.20, -0.44); at(x, Y[2], -0.58, -Math.PI / 2); books(-0.28, 0.06, 0, 0, 0.24, 0.15); room0(); tin(x, Y[2], -0.32, TEAL, 0.9); jar(x, Y[3], -0.82, 0xe9dcc4); basket(x, Y[3], -0.56, MUSTARD); }
      }
      // the back wall, at eye height: a month half crossed off, the fuse box, the lantern's hook
      at(0, -1, I.z0 + 0.05); put("art", pic("month", 0.17, 0.17), 0xffffff, -0.12, 1.90, 0.004); put("plain", box(0.24, 0.27, 0.06), 0xe2ded2, 0.14, 1.82, 0.03); put("art", pic("fuse", 0.21, 0.23), 0xffffff, 0.14, 1.82, 0.0615); put("wood", box(0.52, 0.07, 0.02), OAK_D, 0, 1.655, 0.010); room0();
      hookArm(LANTERN.x, 0.655, I.z0 + 0.07, 0, 0.09); hookArm(0.05, 0.655, I.z0 + 0.07, 0, 0.05); hookArm(0.17, 0.655, I.z0 + 0.07, 0, 0.05);
      at(0.05, 0.42, I.z0 + 0.12); put("plain", box(0.012, 0.30, 0.012), 0xc8452f, 0, 0.09, 0); put("plain", box(0.11, 0.12, 0.02), 0xc8452f, 0, -0.10, 0); room0();     // dustpan
      put("wood", cyl(0.011, 0.011, 1.36, 8), OAK, 0.20, -0.28, I.z0 + 0.14, 0.06, 0, -0.03); put("cloth", cyl(0.03, 0.085, 0.17, 14), 0xd9b36a, 0.215, -0.90, I.z0 + 0.19);           // broom
      put("plain", cyl(0.115, 0.09, 0.24, 20, true), 0x4d8f99, -0.12, -0.875, I.z0 + 0.20); put("metal", new THREE.TorusGeometry(0.115, 0.004, 6, 22, Math.PI), 0xdad5ca, -0.12, -0.76, I.z0 + 0.20, 0.7); put("cloth", rbox(0.14, 0.08, 0.10, 0.03), MUSTARD, -0.12, -0.77, I.z0 + 0.20);
      // Bare bulb on a ceiling rose, with a pull cord.
      const bulb = add(mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 2.2 }), 0, L.top - 0.13, -0.5, false));
      bulb.scale.y = 1.25; bulb.userData.noCollide = true; inGlow.push(bulb);
      put("plain", cyl(0.04, 0.05, 0.05), WHITE, 0, L.top - 0.03, -0.5); put("plain", cyl(0.004, 0.004, 0.06, 6), 0x2c2e31, 0, L.top - 0.08, -0.5); put("plain", cyl(0.0025, 0.0025, 0.62, 5), 0xe8e0d0, 0.06, L.top - 0.38, -0.46);
      cordBead = add(mesh(new THREE.SphereGeometry(0.014, 10, 8), std(0xd8c8a8, 0.5), 0.06, L.top - 0.7, -0.46, false)); cordBead.userData.noCollide = true;
      clickables.push({ obj: cordBead, act: "light", reach: 1.4 }, { obj: bulb, act: "light", reach: 1.4 });
    }
    bake();
    // Door click target: the leaf (or the lift's leaves).
    for (const lf of doorLeaves) clickables.push({ obj: lf, act: "door", reach: 1.9 });
  }

  // ---------------- MRI ----------------
  // You lie on the table. The world is built in the patient's own frame
  // (table top y = 0, eye at y = EYE, head toward +z, feet toward −z) and
  // turned so the eye's upward gaze becomes the camera's forward: looking
  // "up" is the bore just above your face, looking "down" runs along your
  // body to your feet, and turning your head turns it about your long axis.
  // The turn stops TILT short of a right angle — the chin tucked on the
  // pillow — because the body lies just below eye level, which a camera that
  // can't pitch past straight down would otherwise never reach.
  // The table slides in by moving the room (and scanner) past you.
  const P = new THREE.Group();
  const room = new THREE.Group();
  // Head on a wedge pillow: the eye sits a hand above the chest, so a glance
  // down the body finds it (flat, the body would sit exactly at eye level).
  const EYE = 0.34, BORE_R = 0.34, BORE_Y = 0.22, SLIDE = 1.3, TILT = 0.52;
  let slideK = 0, slideTarget = 0, boreLight = null;
  if (MRI) {
    if (r) r.toneMappingExposure = 0.88;
    P.rotation.x = -Math.PI / 2 + TILT;
    // camera eye (groundY −1 + 1.62) lands on local (0, EYE, 0)
    P.position.set(0, 0.62 - EYE * Math.sin(TILT), EYE * Math.cos(TILT));
    add(P); P.add(room);
    const FLOOR = -0.78, TOP = 1.95;
    // Room shell: warm walls, and a painted valley across the one you face.
    const vinyl = new THREE.MeshStandardMaterial({ map: noiseTex("#cdbfa8", 0.07, [5, 5]), roughness: 0.5, envMapIntensity: 0.3 });
    const fl = mesh(new THREE.PlaneGeometry(5.2, 8), vinyl, 0, FLOOR, -0.6, false); fl.rotation.x = -Math.PI / 2; room.add(fl);
    const H = TOP - FLOOR;
    put("wall", flat(5.2, 8), 0xf7f3ea, 0, TOP, -0.6, Math.PI);
    for (const [w, x, z, ry] of [[5.2, 0, 3.4, Math.PI], [8, -2.6, -0.6, Math.PI / 2], [8, 2.6, -0.6, -Math.PI / 2]]) {
      at(x, FLOOR, z, ry); put("wall", tbox(w, H, 0.02), 0xf3eadb, 0, H / 2, -0.01); put("wall", tbox(w, 1.0, 0.012), SAGE, 0, 0.5, 0.006); put("wood", box(w, 0.045, 0.028), OAK, 0, 1.02, 0.014); put("plain", box(w, 0.10, 0.018), WHITE, 0, 0.05, 0.009); room0();
    }
    const mw = new THREE.Mesh(new THREE.PlaneGeometry(5.2, H), new THREE.MeshStandardMaterial({ map: mural(), roughness: 0.95, envMapIntensity: 0.15 })); mw.position.set(0, (TOP + FLOOR) / 2, -4.6); mw.receiveShadow = true; room.add(mw);
    // The way out, always in sight past your feet; the lantern's table beside it.
    at(1.86, FLOOR, -4.58); put("wood", box(1.06, 2.14, 0.03), OAK_D, 0, 1.07, 0.012); put("wood", tbox(0.94, 2.06, 0.04), 0xd3a670, 0, 1.03, 0.026); put("metal", rbox(0.15, 0.022, 0.022, 0.009, 2), 0xd8d2c4, -0.36, 1.03, 0.075); put("plain", box(0.20, 0.46, 0.006), 0xf6ecd0, 0.22, 1.50, 0.049); put("art", pic("mr", 0.20, 0.20), 0xffffff, -0.14, 1.55, 0.050); put("art", pic("exit", 0.40, 0.20), 0xffffff, 0, 2.32, 0.03); room0();
    at(0.98, FLOOR, -3.98); put("wood", cyl(0.27, 0.27, 0.03, 28), OAK, 0, 0.735, 0); put("wood", cyl(0.20, 0.20, 0.02, 24), OAK_D, 0, 0.30, 0); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; put("wood", cyl(0.016, 0.012, 0.74, 8), OAK_D, Math.sin(a) * 0.19, 0.36, Math.cos(a) * 0.19, 0.06 * Math.cos(a), 0, -0.06 * Math.sin(a)); } books(-0.10, 0.09, 0.31, 0, 0.17, 0.13); shade(0.9, 0.9, 0, 0); room0();
    // your clothes on a chair, your shoes under it
    at(-1.45, FLOOR, -3.7, 0.5); put("cloth", rbox(0.52, 0.09, 0.50, 0.035), TEAL, 0, 0.45, 0); put("cloth", rbox(0.50, 0.46, 0.07, 0.03), TEAL, 0, 0.76, -0.23, -0.12); for (const x of [-0.21, 0.21]) for (const z of [-0.20, 0.20]) put("wood", cyl(0.018, 0.013, 0.42, 8), OAK_D, x, 0.21, z); [0xc0714c, 0x4a6a7c, 0xe9dcc4].forEach((c, i) => put("cloth", rbox(0.34 - i * 0.03, 0.05, 0.26, 0.022), c, 0, 0.52 + i * 0.05, 0.02, 0, 0.1 - i * 0.1)); for (const x of [-0.08, 0.05]) { put("plain", rbox(0.085, 0.06, 0.25, 0.028), 0x8a4a34, x, 0.035, 0.10); put("plain", rbox(0.08, 0.08, 0.12, 0.03), 0x8a4a34, x, 0.08, 0.04); } shade(0.9, 0.9, 0, 0); room0();
    // open shelves: blankets, a plant, the coils in their crates
    at(2.38, FLOOR, -2.3, -Math.PI / 2); for (const x of [-0.72, 0.72]) put("wood", box(0.03, 1.9, 0.38), OAK_D, x, 0.95, 0); for (const y of [0.12, 0.62, 1.12, 1.62]) put("wood", box(1.46, 0.03, 0.38), OAK, 0, y, 0);
    for (const [x, y, cs] of [[-0.45, 0.635, [0x8fb0bd, 0xe9dcc4, 0x8fb0bd, 0xd8a07c]], [0.0, 0.635, [0xe9dcc4, SAGE, 0xe9dcc4]], [0.45, 1.135, [0xd8a07c, 0xe9dcc4, 0x8fb0bd]]]) cs.forEach((c, i) => put("cloth", rbox(0.36, 0.075, 0.30, 0.03), c, x, y + 0.04 + i * 0.075, 0)); for (const [x, y, c] of [[-0.42, 1.135, 0xf0e9da], [0.02, 1.135, 0xf0e9da], [0.46, 0.635, MUSTARD]]) put("plain", rbox(0.34, 0.24, 0.30, 0.04), c, x, y + 0.12, 0); put("cloth", rbox(1.2, 0.36, 0.32, 0.04), 0xb98a54, 0, 0.32, 0); room0();
    plant(1.95 + 0.42, FLOOR + 1.635, -2.75, 0.7, "trail", TERRA); plant(-2.2, FLOOR, -4.1, 1.35, "rubber", 0xe6d8c0); shade(0.9, 0.9, -2.2, -4.1, FLOOR + 0.006);
    // A backlit "sky" ceiling panel over the table — MRI suites really have them.
    const skyT = canvasTex(256, 256, (g, w, h) => {
      const sk = g.createLinearGradient(0, 0, 0, h); sk.addColorStop(0, "#7fb2e6"); sk.addColorStop(1, "#cfe4f6"); g.fillStyle = sk; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { const x = Math.random() * w, y = Math.random() * h, rr = 20 + Math.random() * 40; const cg = g.createRadialGradient(x, y, 0, x, y, rr); cg.addColorStop(0, "rgba(255,255,255,0.9)"); cg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = cg; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      g.strokeStyle = "rgba(40,60,30,0.85)"; g.lineCap = "round";
      const br = (x, y, a, len, wd) => { if (wd < 0.8) return; const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); g.fillStyle = "rgba(70,120,50,0.8)"; g.beginPath(); g.arc(x2, y2, wd * 1.6, 0, Math.PI * 2); g.fill(); br(x2, y2, a - 0.5, len * 0.7, wd * 0.65); br(x2, y2, a + 0.4, len * 0.7, wd * 0.62); };
      br(0, 30, 0.35, 60, 7); br(w, h - 20, Math.PI + 0.3, 55, 6);
    });
    const skyP = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.8), new THREE.MeshBasicMaterial({ map: skyT, toneMapped: false, color: 0xa8a8a8 }));
    skyP.rotation.x = Math.PI / 2; skyP.rotation.z = Math.PI; skyP.position.set(0, TOP - 0.01, -0.8); room.add(skyP);
    for (const z of [-2.6, 1.4]) { const lp = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshStandardMaterial({ emissive: 0xf4f6ff, emissiveIntensity: 0.9, color: 0xffffff })); lp.rotation.x = Math.PI / 2; lp.position.set(0, TOP - 0.01, z); room.add(lp); }
    const rl1 = new THREE.PointLight(0xffefd8, 3.4, 12, 2); rl1.position.set(0, TOP - 0.2, -1.2); rl1.castShadow = !IS_LOW_POWER; rl1.shadow.mapSize.set(1024, 1024); rl1.shadow.bias = -0.002; room.add(rl1);
    // Hemisphere "up" is the room's up — which, in this turned frame, is (0, sin, −cos) of the tilt.
    const hemi = add(new THREE.HemisphereLight(0xfdf6ea, 0x9a8a74, 0.85)); hemi.position.set(0, Math.sin(TILT), -Math.cos(TILT));
    // The control room's window, and the technician at it: a hand up, listening.
    at(-2.6, FLOOR, 0.6, Math.PI / 2); put("wood", box(1.96, 1.20, 0.05), OAK, 0, 1.62, 0.02); put("glow", box(1.84, 1.08, 0.01), 0xf0d9ae, 0, 1.62, 0.042); put("wood", box(2.06, 0.035, 0.16), OAK, 0, 1.00, 0.06); room0();
    { const g = pic("tech", 1.80, 1.04); at(-2.6, FLOOR, 0.6, Math.PI / 2); put("art", g, 0xffffff, 0, 1.62, 0.050); room0(); }
    hang("land", 0.90, 0.68, -2.6, 0.72, -1.9, Math.PI / 2); hang("fern", 0.44, 0.58, 2.6, 0.72, -0.6, -Math.PI / 2);
    // The gantry: a white housing with the bore through it, a flared mouth.
    const GZ = 0.5, GD = 1.5;   // mouth at z = 0.5 before sliding in
    const outer = new THREE.Shape();
    const gw = 1.1, gy0 = FLOOR, gy1 = FLOOR + 2.15, cr = 0.4;
    outer.moveTo(-gw + cr, gy0); outer.lineTo(gw - cr, gy0); outer.quadraticCurveTo(gw, gy0, gw, gy0 + cr); outer.lineTo(gw, gy1 - cr); outer.quadraticCurveTo(gw, gy1, gw - cr, gy1);
    outer.lineTo(-gw + cr, gy1); outer.quadraticCurveTo(-gw, gy1, -gw, gy1 - cr); outer.lineTo(-gw, gy0 + cr); outer.quadraticCurveTo(-gw, gy0, -gw + cr, gy0);
    const hole = new THREE.Path(); hole.absarc(0, BORE_Y, BORE_R + 0.2, 0, Math.PI * 2, true); outer.holes.push(hole);
    const shellMat = new THREE.MeshPhysicalMaterial({ color: 0xf6f1e6, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.8 });
    const gantry = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: GD, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 48 }), shellMat);
    gantry.position.z = GZ; gantry.castShadow = !IS_LOW_POWER; gantry.receiveShadow = true; room.add(gantry);
    // flared mouths (front and back): a lathe from the bore out to the housing hole
    // Each mouth narrows from the housing's hole at the face to the bore,
    // 0.22 m in (lathe y runs from the bore up to the face).
    const MD = 0.22;
    const mouthPts = []; for (let k = 0; k <= 10; k++) { const u = k / 10; mouthPts.push(new THREE.Vector2(BORE_R + 0.2 * Math.pow(u, 1.6), MD * (1 - Math.cos(u * Math.PI / 2)))); }
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0xdfe5ec, roughness: 0.35, side: THREE.DoubleSide });
    for (const [face, dir] of [[GZ, 1], [GZ + GD, -1]]) {
      // dir = which way is "into the gantry" from this face
      const m = new THREE.Mesh(new THREE.LatheGeometry(mouthPts, 64), mouthMat);
      m.rotation.x = dir > 0 ? -Math.PI / 2 : Math.PI / 2;   // lathe +y → toward the face
      m.position.set(0, BORE_Y, face + dir * MD); room.add(m);
      const accent = new THREE.Mesh(new THREE.TorusGeometry(BORE_R + 0.205, 0.012, 8, 64), std(0xd98a66, 0.4)); accent.position.set(0, BORE_Y, face - dir * 0.045); room.add(accent);
    }
    // bore liner, its light strip and a ventilation grille at the far end
    // The liner: moulded panels with seams, a couple of labels, faint scuffs.
    const linerT = painted("bore", 1024, 512, (g, w, h) => {
      g.fillStyle = "#efebe2"; g.fillRect(0, 0, w, h); const k = w / 1024;
      for (let i = 0; i < 3500; i++) { g.fillStyle = `rgba(60,40,20,${Math.random() * 0.03})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
      g.strokeStyle = "rgba(90,80,66,0.22)"; g.lineWidth = 2 * k;
      for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo((i + 0.5) * w / 8, 0); g.lineTo((i + 0.5) * w / 8, h); g.stroke(); }
      for (const y of [0.33, 0.66]) { g.beginPath(); g.moveTo(0, h * y); g.lineTo(w, h * y); g.stroke(); }
      g.fillStyle = "rgba(147,171,154,.55)"; g.fillRect(0, h * 0.47, w, h * 0.05);
      const C = ["#e0a848", "#6f9fb0", "#d98a66", "#8fae94"];
      for (let i = 0; i < 40; i++) { const x = _rnd(0.02, 0.98) * w, y = _rnd(0.05, 0.95) * h, s = _rnd(9, 17) * k; if (Math.abs(y / h - 0.495) < 0.07) continue; g.fillStyle = C[i % 4]; g.beginPath(); if (i % 5 === 0) { g.arc(x, y, s, 0.6, 4.9); g.quadraticCurveTo(x - s * 0.3, y, x + s * 0.82, y + s * 0.56); } else for (let j = 0; j < 10; j++) { const a = j * 0.628 + i, q = j % 2 ? s * 0.45 : s; g[j ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
    });
    const liner = new THREE.Mesh(new THREE.CylinderGeometry(BORE_R, BORE_R, GD - 2 * MD + 0.02, 64, 1, true), new THREE.MeshStandardMaterial({ map: linerT, color: 0xe4ded2, roughness: 0.6, side: THREE.BackSide, envMapIntensity: 0.2 }));
    liner.rotation.x = Math.PI / 2; liner.position.set(0, BORE_Y, GZ + GD / 2); liner.receiveShadow = true; room.add(liner);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.035, GD - 2 * MD - 0.08), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d8, emissiveIntensity: 0.7 }));
    strip.rotation.x = Math.PI / 2; strip.position.set(0, BORE_Y + BORE_R - 0.004, GZ + GD / 2); room.add(strip);
    boreLight = new THREE.PointLight(0xfff2e0, 0.22, 2.2, 2); boreLight.position.set(0, BORE_Y + BORE_R - 0.08, GZ + GD / 2); room.add(boreLight);
    // bore rails the table rides on
    for (const x of [-0.07, 0.07]) { const rl = mesh(new THREE.BoxGeometry(0.03, 0.02, GD - 2 * MD), std(0xb8bcc0, 0.3, 0.8), x, BORE_Y - BORE_R + 0.02, GZ + GD / 2, false); room.add(rl); }
    // a small status screen above the mouth
    const gC = document.createElement("canvas"); gC.width = 256; gC.height = 96; const gT = new THREE.CanvasTexture(gC); gT.colorSpace = THREE.SRGBColorSpace;
    const gScr = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.13), new THREE.MeshBasicMaterial({ map: gT, toneMapped: false }));
    gScr.rotation.set(0, Math.PI, Math.PI);   // reads upright from the table
    gScr.position.set(0, BORE_Y + BORE_R + 0.42, GZ - 0.05); room.add(gScr);
    gantryPaint = (line1, line2) => {
      const g = gC.getContext("2d"); g.fillStyle = "#0e1418"; g.fillRect(0, 0, 256, 96);
      g.fillStyle = "#8fd6ff"; g.font = "bold 30px Vazirmatn, sans-serif"; g.textAlign = "center"; g.fillText(line1, 128, 42);
      g.fillStyle = "#cfe6f2"; g.font = "24px sans-serif"; g.fillText(line2 || "", 128, 78); gT.needsUpdate = true;
    };
    gantryPaint("● " + window.t("mri.ready", "READY"), "");
    // table pedestal (part of the room; the table top slides over it)
    const ped = mesh(rbox(0.56, -0.16 - FLOOR, 1.6, 0.05), shellMat, 0, (FLOOR - 0.16) / 2, -0.4); room.add(ped);
    // ---- the patient (fixed to the camera) ----
    const tableM = std(0x4a6a72, 0.55);
    P.add(mesh(rbox(0.46, 0.06, 2.5, 0.025), tableM, 0, -0.03, -0.85));
    P.add(mesh(new THREE.BoxGeometry(0.28, 0.05, 2.5), std(0xd8dce0, 0.4), 0, -0.085, -0.85, false));
    // the blanket over your body: a draped sheet whose height follows your shape
    const prof = [[0.3, 0.02], [0.12, 0.12], [-0.25, 0.2], [-0.55, 0.22], [-0.85, 0.19], [-1.1, 0.17], [-1.45, 0.13], [-1.65, 0.145], [-1.95, 0.11], [-2.07, 0.19], [-2.14, 0.16], [-2.2, 0.02]];
    const hAt = (z) => { for (let k = 0; k < prof.length - 1; k++) { const [z0, h0] = prof[k], [z1, h1] = prof[k + 1]; if (z <= z0 && z >= z1) { const u = (z0 - z) / (z0 - z1); const s2 = u * u * (3 - 2 * u); return h0 + (h1 - h0) * s2; } } return 0.02; };
    const bg = new THREE.PlaneGeometry(0.52, 2.5, 20, 60); bg.rotateX(-Math.PI / 2);
    const bp = bg.attributes.position;
    for (let k = 0; k < bp.count; k++) {
      const x = bp.getX(k), z = bp.getZ(k) - 0.95;
      const h = hAt(z), wx = Math.abs(x) / 0.26;
      const drape = Math.max(0, 1 - Math.pow(wx, 3.2));
      bp.setXYZ(k, x * (1 - 0.06 * drape), 0.012 + h * Math.sqrt(drape) + Math.sin(z * 9 + x * 5) * 0.006 * drape, z);
    }
    bg.computeVertexNormals();
    const blanket = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g, w, h) => { g.fillStyle = "#8fb3b4"; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? "rgba(255,255,255,.10)" : "rgba(20,50,60,.10)"; g.fillRect(i * 16, j * 16, 16, 16); } g.fillStyle = "#f0e4cb"; g.fillRect(0, 96, w, 14); g.fillStyle = "#d98a66"; g.fillRect(0, 114, w, 5); }, [3, 6]), color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide }));
    blanket.castShadow = !IS_LOW_POWER; blanket.receiveShadow = true; P.add(blanket);
    // the call ball in your hand, resting on your belly, its cable off the side
    callBall = mesh(new THREE.SphereGeometry(0.038, 18, 14), std(0xe8742c, 0.45), 0.09, hAt(-0.78) + 0.04, -0.78, false);
    callBall.scale.set(1, 0.85, 1.25); P.add(callBall);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.09, hAt(-0.82) + 0.03, -0.83), new THREE.Vector3(0.22, 0.1, -0.9), new THREE.Vector3(0.3, 0.02, -1.0), new THREE.Vector3(0.31, -0.02, -1.6)]), 24, 0.005, 6), std(0x6a6e74, 0.6));
    P.add(cable);
    clickables.push({ obj: callBall, act: "ball", reach: 9 });
    bake(room);
    noCol(P);
    camera.fov = 74; camera.updateProjectionMatrix();
  }

  // ---------------- The coach ----------------
  const E_COACH = [
    { sizeMul: 0.40, tau: 11, hFloor: 0.30 },
    { sizeMul: 0.50, tau: 12, hFloor: 0.32 },
    { sizeMul: 0.62, tau: 14, hFloor: 0.34 },
    { sizeMul: 0.74, tau: 16, hFloor: 0.36 },
    { sizeMul: 0.86, tau: 18, hFloor: 0.38 },
  ][rung];
  // The skill star is the room's own actions: close the door and
  // go and touch the far wall; in the booth, a hand on two of its walls;
  // ride the lift; pull the closet light. (The scanner is lying still.)
  const eSkill = [
    { id: "shutTouch",  icon: "✋", verb: "door", when: () => inside,  need: 2, text: window.t("dc.e.gShutTouch", "Close the door, then touch the far wall") },
    { id: "touchWalls", icon: "✋", verb: "door", when: () => inside,  need: 2, text: window.t("dc.e.gTouchWalls", "Door closed, rest a hand on two of the walls") },
    { id: "ride",  icon: "↕",  verb: "ride", when: () => inside && liftState !== "moving",  need: 2, text: window.t("dc.e.gRide", "Ride two floors with the doors shut") },
    { id: "dark",  icon: "💡", verb: "light", text: window.t("dc.e.gDark", "Pull the light off for 5 seconds") },
    { id: "scan",  icon: "🥁", text: window.t("dc.e.gScan", "Lie still through a whole scan") },
  ][rung];
  // One step further, once the trial is held.
  const eDare = [
    { id: "hush", icon: "💡", verb: "light", when: () => inside && lightOn, text: window.t("dare.e.hush", "Switch the light off and stay 8 seconds") },
    { id: "nose", icon: "👃", text: window.t("dare.e.nose", "Go nose to the wall for 8 seconds") },
    { id: "backRide", icon: "↕", verb: "ride", text: window.t("dare.e.back", "Ride once more with your back to the doors") },
    { id: "feel", icon: "✋", verb: "touch", text: window.t("dare.e.feel", "Light off: find the back wall by hand") },
    { id: "scan2", icon: "🥁", text: window.t("dare.e.scan2", "Stay in for one more scan") },
  ][rung];
  const coach = makeCreatureCoach({
    dare: eDare,
    kit: creatureKit("enclosed"),
    stage: document.getElementById("stage"),
    levelIdx: rung, intensity: rung >= 4 ? "apex" : rung >= 2 ? "alert" : "calm",
    dogName: window.t("coach.e.name", "the space"), title: window.t(`level.enclosed.${rung}.title`, level.title),
    inZoneDist: 1.0, nearD: 0.2, farSpan: 2.6,
    sizeMul: E_COACH.sizeMul, tau: E_COACH.tau, hFloor: E_COACH.hFloor,
    minHold: level.minHold || 12, coarse: IS_COARSE_POINTER,
    holdText: LIFT ? { begin: () => window.t("dc.e.hBeginLift", "Step into the lift and press a floor to begin — at your pace"), back: () => window.t("dc.e.hBackLift", "Paused — the doors are open. Close them, or ride again, to carry on") }
      : MRI ? { begin: () => window.t("dc.e.hBeginMri", "Tap “Slide in” when you're ready — at your pace"), back: () => window.t("dc.e.hBackMri", "Paused — you're out of the scanner. Slide back in when you're ready") }
      : null,
    expect: (() => { const e = window.__pendingExpect; return (e && e.phobia === "enclosed" && e.level === levelIdx) ? e : null; })(),
    goals: [
      eSkill,
      { id: "read", icon: "👁", need: 2, text: window.t("dc.e.gRead", "Name what you feel and hear") },
      { id: "settle", icon: "〰", required: true, text: window.t("dc.gSettle", "Stay until your alarm settles") },
    ],
  });
  const footText = () => (!lightOn && (rung === 0 || rung === 3))
    ? window.t("dc.e.footDark", "lights off, door closed")
    : window.t(`dc.e.foot.${rung}`, ["door closed, lights on", "a glass door, walls within reach", "doors shut between floors", "shelves at your shoulders", "inside the scanner"][rung]);
  coach.setFoot(footText());
  window.__coach = coach;
  let lastDist = 9;
  if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(() => coach.target(), (st) => coach.pulse(st, "event", lastDist));
  window.__holdPolicy = coach.holdPolicy;
  const sig = (id) => {
    if (document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return false;
    // The scanner's reads are of lying in it: none while the table slides
    // (in or out). A question opened mid-slide sat in front of the
    // technician's words — the arrival line, and "sliding you out now".
    if (MRI && mriState !== "in") return false;
    return coach.signal(id, { dist: lastDist });
  };

  // ---------------- State + actions ----------------
  let clock = 0, disposed = false, inside = false, shut = false, wasEngaged = false;
  let everClosedInside = false, darkT = 0, dareT = 0, dareScan = false, backT = 0, lampSeated = !MRI, reachT = 0, touchT = 0, sigGap = 4, moved = 0, prevX = null, prevZ = null;
  let latchSaid = false, ventSaid = false, humSaid = false, knockSaid = false, nextEventAt = 9 + Math.random() * 4;
  const bodySaid = {};
  const A = () => window.PhobiaAudio;
  const doorWorld = () => new THREE.Vector3(L ? L.door.x0 + L.door.w / 2 : 0, 0, 0);
  function setDoor(open, byPlayer) {
    if (MRI) return;
    const was = doorTarget;
    doorTarget = open ? 1 : 0;
    if (was === doorTarget) return;
    const dp = doorWorld();
    try {
      A()?.doorMove?.(LIFT ? "lift" : rung === 1 ? "booth" : "door", open, { x: dp.x, y: 0, z: dp.z });
    } catch {}
    if (byPlayer) reachT = 0.7;
    if (open && byPlayer && coach.engaged) { coach.note("door"); coach.safety("door"); }
  }
  // Lift.
  let floor = 1, liftState = "open", liftTarget = 1, moveT = 0, moveDur = 0, idleT = 0, floorsRidden = 0, rideStartInside = false, liftPrevPz = 0, liftWasInside = false;
  function liftGo(n) {
    if (!LIFT) return;
    if (!inside) { coach.teach("liftOut", window.t("dc.e.tLiftOut", "Step inside the lift first — then pick a floor."), 4500, true); return; }
    if (liftState === "moving" || n === floor) return;
    liftTarget = n;
    if (cop) { const b = cop.userData.floorBtns[n]; if (b) b.material.emissiveIntensity = 0.9; }
    try { A()?.object?.("lift_button"); } catch {}
    if (doorAmt > 0.001 || doorTarget > 0) { setDoor(false, false); liftState = "closing"; } else startRide();
  }
  function startRide() {
    liftState = "moving"; moveT = 0; backT = 0; moveDur = 2.4 + 2.6 * Math.abs(liftTarget - floor);
    rideStartInside = inside;
    try { A()?.machine?.("lift_ride", moveDur, 0.32); } catch {}
    coach.pulse(0.22, "noise", lastDist);
    if (!humSaid) setTimeout(() => { if (!disposed && sig("hum")) humSaid = true; }, 1500);
  }
  // MRI.
  let mriState = "out", scanOn = false, scanT = 0, scanDur = 0, nextScanAt = 0, scanHandle = null, scansDone = 0, techSaid = false, techAt = -99;
  function slide(inward) {
    if (!MRI) return;
    if (inward && mriState === "out") {
      mriState = "sliding"; slideTarget = 1;
      try { A()?.machine?.("mri_table", SLIDE / 0.2 + 0.4, 0.3); } catch {}
    } else if (!inward && mriState !== "out") {
      if (coach.engaged) { coach.note("out"); coach.note("door"); coach.safety("out"); }
      stopScan(false);
      mriState = "out"; slideTarget = 0;
      coach.teach("techOut" + Date.now(), window.t("dc.e.tTechOut", "Technician: “I'm here — sliding you out now.”"), 4000, true);
      try { A()?.machine?.("mri_table", SLIDE / 0.3 + 0.3, 0.3); } catch {}
    }
  }
  function startScan() {
    scanOn = true; dareScan = !!coach.dareOpen; scanT = 0; scanDur = 6 + Math.random() * 4;
    try { scanHandle = A() && A().mriSequence ? A().mriSequence(scanDur) : null; } catch { scanHandle = null; }
    coach.pulse(0.26, "noise", lastDist); coach.note("knock");
    if (!knockSaid) setTimeout(() => { if (!disposed && scanOn && sig("knock")) knockSaid = true; }, 900);
  }
  function stopScan(completed) {
    if (!scanOn) return;
    scanOn = false;
    try { if (scanHandle && !completed) scanHandle.stop(); } catch {}
    scanHandle = null;
    if (completed) {
      scansDone++; if (coach.engaged) coach.goalDone("scan");
      if (dareScan) coach.dareDone?.();
      try { window.PhobiaExperiments && window.PhobiaExperiments.signal("mri.scan"); } catch {}
    }
    nextScanAt = clock + 5 + Math.random() * 4;
  }
  function toggleLight() {
    if (MRI || LIFT) return;
    lightOn = !lightOn;
    coach.setFoot(footText());
    try { A()?.object?.(rung === 3 ? "cord_switch" : "switch"); } catch {}
    if (rung === 3 && cordBead) cordBead.userData.pull = 1;
  }
  function act(a) {
    // The lift's leaves go through the panel's own open/close rules: a raw
    // toggle opened them between floors mid-ride, and a close by hand left
    // liftState "open", so the safety edge never reopened them on you.
    if (a === "door" && LIFT) act(doorTarget < 0.5 ? "open" : "close");
    else if (a === "door") setDoor(doorTarget < 0.5, true);
    else if (a === "open") { if (LIFT) liftOpen(); else setDoor(true, true); }
    else if (a === "close") { if (LIFT) { if (liftState === "open") { setDoor(false, true); liftState = "closing-idle"; } } else setDoor(false, true); }
    else if (a === "light") toggleLight();
    else if (a === "ride") liftGo(floor <= 2 ? floor + 2 : floor - 2);
    else if (/^floor\d$/.test(a)) liftGo(+a.slice(5));
    else if (a === "slide") slide(mriState === "out");
    else if (a === "ball") slide(false);
    else if (a === "touch") touchWallNow();
  }
  // A hand flat on a wall: the one you're facing within reach (else the
  // nearest). Counted on the first two rungs with the door shut — the walls
  // of a small space, touched by choice, are the space's real size.
  const FACE = [0.055, 0.082, 0.062, 0.055, 0][rung];
  let touchWall = null;
  const touched = new Set();
  function touchWallNow() {
    touchT = 3;
    const c = controlsRef; if (!c || !I || !inside) { touchWall = null; return; }
    const px = c.position.x, pz = c.position.z, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const cands = [["left", I.x0 + FACE, pz, 1, 0], ["right", I.x1 - FACE, pz, -1, 0], ["back", px, I.z0 + FACE + (rung === 0 ? 0.025 : 0), 0, 1]];
    let best = null, score = -9;
    for (const w of cands) {
      const dx = w[1] - px, dz = w[2] - pz, dd = Math.hypot(dx, dz);
      if (dd > 0.9) continue;
      const sc = (dx * fx + dz * fz) / (dd || 1) - dd * 0.5;
      if (sc > score) { score = sc; best = w; }
    }
    touchWall = best;
    if (!best) return;
    if (!shut) return;
    if (rung === 3 && best[0] === "back" && !lightOn) coach.dareDone?.();
    if (rung === 0 && best[0] === "back") coach.goalCount("shutTouch", 2);
    if (rung === 1) { touched.add(best[0]); coach.goalCount("touchWalls", touched.size); }
    coach.note("touch");
  }
  function liftOpen() {
    if (liftState === "moving") { coach.teach("liftMoving" + Math.floor(clock / 6), window.t("dc.e.tLiftMoving", "Lift doors open at a floor — you'll be there in a few seconds."), 4000, true); return; }
    if (doorTarget < 0.5) {
      setDoor(true, true); liftState = "opening";
      if (cop) for (const n in cop.userData.floorBtns) cop.userData.floorBtns[n].material.emissiveIntensity = 0;
    }
  }

  // ---------------- Input: clicks, keys, command bar ----------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const canvasEl = r ? r.domElement : document.querySelector("#stage canvas");
  let downX = 0, downY = 0, downT = 0, downId = -1, controlsRef = null;
  const onDown = (e) => { downX = e.clientX; downY = e.clientY; downT = performance.now(); downId = e.pointerId; };
  const onUp = (e) => {
    if (e.pointerId !== downId || Math.hypot(e.clientX - downX, e.clientY - downY) > 6 || performance.now() - downT > 400) return;
    const rect = canvasEl.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(clickables.map((c) => c.obj), true);
    if (!hits.length) return;
    let o = hits[0].object, c = null;
    while (o && !(c = clickables.find((k) => k.obj === o))) o = o.parent;
    if (!c) return;
    const pp = controlsRef ? controlsRef.position : null;
    const wp = hits[0].point;
    if (pp && Math.hypot(wp.x - pp.x, wp.z - pp.z) > c.reach) return;
    act(c.act);
  };
  if (canvasEl) { canvasEl.addEventListener("pointerdown", onDown); canvasEl.addEventListener("pointerup", onUp); }
  const onKey = (e) => {
    if (e.code !== "KeyE" || e.repeat || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    if (MRI) act(mriState === "out" ? "slide" : "ball");
    // Lift: outside, E calls it (opens the doors); inside, E rides two floors.
    // Opening the doors from inside is its own button, never a side effect.
    else if (LIFT) { if (!inside) act("open"); else if (liftState !== "moving") act("ride"); }
    else act("door");
  };
  window.addEventListener("keydown", onKey);
  function wireCmds() {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="enclosed"]');
    if (!bar || bar.dataset.wired === "1") return;
    bar.dataset.wired = "1";
    bar.querySelectorAll("[data-cmd]").forEach((b) => { b.onclick = (e) => { e.stopPropagation(); act(b.dataset.cmd); }; });
  }
  const timers = [setTimeout(wireCmds, 0), setTimeout(wireCmds, 400)];
  const syncCmdLabels = () => {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="enclosed"]');
    if (!bar) return;
    const db = bar.querySelector('[data-cmd="door"] .cmd-label');
    if (db) { const want = doorTarget > 0.5 ? window.t("cmd.e.close", "Close the door") : window.t("cmd.e.open", "Open the door"); if (db.textContent !== want) db.textContent = want; }
    const sb = bar.querySelector('[data-cmd="slide"] .cmd-label');
    if (sb) { const want = mriState === "out" ? window.t("cmd.e.slideIn", "Slide in") : window.t("cmd.e.slideOut", "Squeeze the ball"); if (sb.textContent !== want) sb.textContent = want; }
  };

  // Paint the lift displays.
  if (digitPaint) digitPaint(1, 0);
  if (lobbyPaint) lobbyPaint(1);

  const I = L ? L.in : null;
  const _wp = new THREE.Vector3(), _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  return {
    controls: MRI ? {
      mode: "walkable", initialPos: [0, 0, 0], initialYaw: 0, initialPitch: -0.72,
      bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }, speed: 0, lookSpeed: 0.003,
      pitchMin: -1.4, pitchMax: 1.0, yawMin: -1.1, yawMax: 1.1,
      cameraModeLocked: "fp",
    } : {
      mode: "walkable",
      initialPos: [L.spawn.x, 0, L.spawn.z], initialYaw: 0, initialPitch: -0.05,
      bounds: { minX: Math.min(I.x0, L.out.x0) + 0.3, maxX: Math.max(I.x1, L.out.x1) - 0.3, minZ: Math.min(I.z0, L.out.z0 != null ? L.out.z0 : 0) + 0.3, maxZ: L.out.z1 - 0.3 },
      runSpeed: 1.75,
      speed: 1.1, lookSpeed: 0.0035,
      cameraModeLocked: "fp",
    },
    still: MRI,
    body: MRI ? false : undefined,
    hands: MRI ? undefined : { skinColor: 0xd4a07a, sleeveColor: 0x3d3d45 },
    bloom: { strength: 0.3, threshold: 0.92 },
    // Matte rooms get no reflection map: it lit a switched-off closet like day.
    environment: rung === 0 || rung === 3 ? false : undefined,
    surface: ["soft", "soft", "hard", "wood", "hard"][rung],
    groundY: -1,
    lantern: LANTERN,
    onStaticColliders(boxes) { if (!MRI) boxes.push(doorBox); },
    interact(controls, hands) {
      if (!controls || MRI) return null;
      controlsRef = controls;
      const px = controls.position.x, pz = controls.position.z;
      const dp = doorWorld();
      const dDoor = Math.hypot(px - dp.x, pz - dp.z);
      // Hands: onto the handle as you work the door; flat on a wall when you touch it.
      if (hands && hands.setReachTarget) {
        if (reachT > 0 && doorPivot) {
          _wp.set(px, controls.position.y, pz);
          const side = doorPivot.worldToLocal(_wp).z < 0 ? -1 : 1;
          doorPivot.localToWorld(_wp.set(L.door.w - 0.08, 1.0, side * 0.075));
          _n.set(0, 0, side).transformDirection(doorPivot.matrixWorld);
          hands.setReachTarget(_wp, { grip: "wrap", normal: _n, palm: true, maxReach: 0.8 });
        } else if (touchT > 0 && inside && touchWall) {
          // The wall chosen at the touch, tracked as you shift, a little to the
          // hand's own side of you; fingers up the wall, as a hand lies on one.
          const w = touchWall, back = w[0] === "back", rx = Math.cos(controls.yaw), rz = -Math.sin(controls.yaw);
          const toward = back ? -rz : (w[0] === "right" ? rx : -rx), side = toward < -0.6 ? -1 : 1;
          const wx = back ? Math.max(I.x0 + 0.16, Math.min(I.x1 - 0.16, px + side * rx * 0.13)) : w[1], wz = back ? w[2] : Math.max(I.z0 + 0.16, pz + side * rz * 0.13);
          if (Math.hypot(px - wx, pz - wz) < 0.95) { _wp.set(wx, 0.44, wz); _n.set(w[3], 0, w[4]); hands.setReachTarget(_wp, { hand: side < 0 ? "left" : "right", grip: "flat", normal: _n, palm: true, fingers: _up, maxReach: 0.85 }); }
          else hands.clearReachTarget();
        } else hands.clearReachTarget();
      }
      if (LIFT && inside && doorTarget > 0.5) return { gesture: "rest", hint: IS_COARSE_POINTER
        ? window.tf("hint.e.floorT", "tap {btn} below — or a floor on the panel", { btn: window.t("cmd.e.ride", "Ride two floors") })
        : window.t("hint.e.floor", "press a floor on the panel · E rides two floors") };
      if (dDoor < 1.4 && !LIFT) return { gesture: "rest", hint: IS_COARSE_POINTER
        ? (doorTarget > 0.5 ? window.t("hint.e.closeT", "tap the door to close it") : window.t("hint.e.openT", "tap the door to open it · you can leave any time"))
        : (doorTarget > 0.5 ? window.t("hint.e.close", "click the door to close it · E") : window.t("hint.e.open", "click the door to open it · E · you can leave any time")) };
      return { gesture: "rest" };
    },
    update(t, controls, dt) {
      const d = Math.min(0.1, dt || 0.016);
      clock += d;
      if (reachT > 0) reachT -= d;
      if (touchT > 0) touchT -= d;
      syncCmdLabels();
      // ---- Door ----
      if (!MRI) {
        const sp = LIFT ? 0.7 : 1.3;
        doorAmt += Math.sign(doorTarget - doorAmt) * Math.min(Math.abs(doorTarget - doorAmt), d * sp);
        const e2 = doorAmt * doorAmt * (3 - 2 * doorAmt);
        if (LIFT) for (const leaf of doorLeaves) leaf.position.x = leaf.userData.side * (L.door.w / 4 + e2 * L.door.w / 2);
        else if (doorPivot) doorPivot.rotation.y = L.door.swing * 1.5 * e2;
        const blocking = doorAmt < 0.55;
        if (blocking) { doorBox.minX = L.door.x0; doorBox.maxX = L.door.x0 + L.door.w; doorBox.minZ = -0.04; doorBox.maxZ = 0.04; }
        else { doorBox.minX = doorBox.maxX = 1e6; doorBox.minZ = doorBox.maxZ = 1e6; }
      }
      // ---- Lights ----
      if (gapStrip) { gapStrip.visible = doorAmt < 0.04; gapStrip.material.opacity = lightOn ? 0.35 : 1; }
      // Lights off: the sky fill goes too (the booth keeps the office's light through its glass).
      if (hemiL) { const hb = hemiL.userData.base != null ? hemiL.userData.base : (hemiL.userData.base = hemiL.intensity); hemiL.intensity += ((lightOn || !inside ? hb : hb * (rung === 1 ? 0.7 : 0.15)) - hemiL.intensity) * Math.min(1, d * 10); }
      if (outL && rung !== 1) { const base = outL.userData.base || (outL.userData.base = outL.intensity); outL.intensity = base * (inside ? Math.min(1, doorAmt * 1.4) : 1); }
      for (const l of inLights) { const base = l.userData.base != null ? l.userData.base : (l.userData.base = l.intensity); l.intensity += ((lightOn ? base : 0) - l.intensity) * Math.min(1, d * 14); }
      for (const g of inGlow) { const base = g.userData.base != null ? g.userData.base : (g.userData.base = g.material.emissiveIntensity); g.material.emissiveIntensity = lightOn ? base : 0.02; }
      if (cordBead && cordBead.userData.pull > 0) { cordBead.userData.pull = Math.max(0, cordBead.userData.pull - d * 3); cordBead.position.y = L.top - 0.7 - Math.sin(cordBead.userData.pull * Math.PI) * 0.05; }
      if (wallClock) wallClock.userData.sec.rotation.z = -((Date.now() / 1000) % 60) / 60 * Math.PI * 2;
      // The scanner room is a turned frame that slides past you: the engine's
      // lantern has to live in it, not in the world.
      if (!lampSeated) { const o = scene.getObjectByName("trial-lantern"); if (o) { room.add(o); lampSeated = true; } }
      if (!controls) return;
      controlsRef = controls;
      const px = controls.position.x, pz = controls.position.z;
      if (prevX != null) moved += Math.hypot(px - prevX, pz - prevZ);
      prevX = px; prevZ = pz;

      // ---- Where you are, and how shut in ----
      if (MRI) {
        slideK += Math.sign(slideTarget - slideK) * Math.min(Math.abs(slideTarget - slideK), d * (slideTarget > slideK ? 0.2 : 0.3));
        const e3 = slideK * slideK * (3 - 2 * slideK);
        room.position.z = -SLIDE * e3;
        if (mriState === "sliding" && slideK >= 0.999) {
          mriState = "in"; nextScanAt = clock + 5;
          // The technician speaks as you arrive — urgent, so it isn't queued
          // behind Mira's lessons (it reached the screen ~40 s late, after
          // the scans it was warning about). Body reads hold off while it's
          // up (see the body signals below).
          if (!techSaid) { techSaid = true; techAt = clock; coach.teach("tech1", window.t("dc.e.tTech", "Technician, in your headphones: “All good. The scans are loud. Squeeze the ball any time.”"), 7000, true); }
        }
        inside = slideK > 0.72; shut = inside;
        lastDist = 0.2 + (1 - e3) * 2.8;
        if (window.TrialHud) window.TrialHud.want("spot", mriState === "out" ? "slide" : null);
        // scans
        // After the hold, scans go on only for the star that wants one, or for the dare (which doesn't keep you waiting).
        if (coach.dareOpen && !dareT) { dareT = 1; nextScanAt = Math.min(nextScanAt, clock + 3); }
        if (mriState === "in" && !scanOn && clock > nextScanAt && (!window.__rungHoldComplete || coach.goalOpen("scan") || coach.dareOpen)) startScan();
        if (scanOn) {
          scanT += d;
          const left = Math.max(0, Math.ceil(scanDur - scanT));
          if (gantryPaint) gantryPaint("● " + window.t("mri.scanning", "SCANNING"), "0:" + String(left).padStart(2, "0"));
          P.position.x = Math.sin(clock * 71) * 0.0005;
          if (scanT >= scanDur) { stopScan(true); if (gantryPaint) gantryPaint("● " + window.t("mri.ready", "READY"), ""); }
        } else P.position.x = 0;
        // the bore's own sounds and air, between scans
        if (mriState === "in" && !scanOn && clock > nextEventAt && clock < nextScanAt - 2) {
          nextEventAt = clock + 10 + Math.random() * 6;
          if (!ventSaid && clock > 12) { if (sig("vent")) ventSaid = true; }
          else { coach.pulse(0.1, "noise", lastDist); if (!humSaid) setTimeout(() => { if (!disposed && sig("hum")) humSaid = true; }, 1200); }
        }
      } else {
        inside = px > I.x0 && px < I.x1 && pz > I.z0 && pz < -0.12;
        shut = doorAmt < 0.06;
        const deep = Math.hypot(px - L.deep.x, pz - L.deep.z);
        const dp = doorWorld();
        lastDist = inside ? (shut ? 0.2 + 0.25 * deep : 1.15 + 0.6 * doorAmt) : 1.6 + 0.6 * Math.hypot(px - dp.x, pz - dp.z);
        // the latch: closing yourself in
        if (inside && shut && doorTarget === 0 && !everClosedInside) {
          everClosedInside = true;
          if (!LIFT) {
            coach.pulse(0.18, "latch", lastDist);
            // Step one of the first two rungs' stars: the door is shut by you.
            if (rung === 0) coach.goalCount("shutTouch", 1);
            if (!latchSaid) setTimeout(() => { if (!disposed && sig("latch")) latchSaid = true; }, 700);
          }
        }
        // ---- Lift ----
        if (LIFT) {
          // Safety edge, as real lifts have: doors that are closing reopen
          // for anyone in the doorway or heading out. Shutting on a player
          // who is leaving (and shoving them back in) taught "trapped" —
          // the one belief this realm exists to undo.
          const headingOut = pz - liftPrevPz > 0.002;
          const atDoor = Math.abs(px) < 0.6 && pz > -0.55;
          liftPrevPz = pz;
          // Walking out of the car is the way out, however the doors came
          // open (they open by themselves when a ride ends): the alarm's drop
          // out in the lobby is relief, and used to be praised as "you stayed".
          if (liftWasInside && !inside && (floorsRidden > 0 || coach.engaged)) { coach.note("out"); coach.safety("out"); }
          liftWasInside = inside;
          if ((liftState === "closing" || liftState === "closing-idle") && doorAmt > 0.02 && atDoor && (headingOut || Math.abs(pz) < 0.4)) {
            setDoor(true, false); liftState = "opening"; idleT = 0;
          }
          if (liftState === "closing" && doorAmt <= 0.001) startRide();
          else if (liftState === "closing-idle" && doorAmt <= 0.001) liftState = "closed";
          else if (liftState === "opening" && doorAmt >= 0.999) { liftState = "open"; idleT = 0; }
          else if (liftState === "moving") {
            moveT += d; if (inside && Math.cos(controls.yaw) > 0.5) backT += d;
            const k = Math.min(1, moveT / moveDur);
            const shown = Math.round(floor + (liftTarget - floor) * Math.min(1, Math.max(0, (k - 0.1) / 0.8)));
            if (digitPaint && shown !== digitPaint._last) { digitPaint._last = shown; digitPaint(shown, Math.sign(liftTarget - floor)); }
            const acc = k < 0.12 || k > 0.88 ? 1 : 0.25;
            camera.position.y += Math.sin(clock * 11) * 0.0025 * acc;
            if (k >= 1) {
              const rode = Math.abs(liftTarget - floor);
              floor = liftTarget; liftState = "opening";
              if (digitPaint) { digitPaint._last = floor; digitPaint(floor, 0); }
              if (lobbyPaint) lobbyPaint(floor);
              if (cop) for (const n in cop.userData.floorBtns) cop.userData.floorBtns[n].material.emissiveIntensity = 0;
              try { A() && A().liftChime && A().liftChime(); } catch {}
              coach.pulse(0.1, "noise", lastDist);
              if (inside && rideStartInside) {
                floorsRidden += rode; coach.goalCount("ride", floorsRidden);
                if (backT > moveDur * 0.75) coach.dareDone?.();
                try { window.PhobiaExperiments && window.PhobiaExperiments.signal("lift.arrive"); } catch {}
              }
              setDoor(true, false);
            }
          } else if (liftState === "open") {
            idleT += d;
            const inDoorway = Math.abs(pz) < 0.4 && Math.abs(px) < 0.6;
            // After a ride, an idle lift closes its doors again with you inside —
            // as lifts do. Before the first ride it waits for you to pick a floor.
            if (inDoorway || (headingOut && pz > -0.9)) idleT = 0;
            if (floorsRidden > 0 && idleT > 7 && inside && !inDoorway) { setDoor(false, false); liftState = "closing-idle"; }
          }
        }
        // rung goals
        // (Rungs 1–2's stars land in touchWallNow; the lit button follows
        // the step you're on — the door until it's shut, then a wall.)
        // What the place you're standing in offers: the way in, or on.
        if (window.TrialHud) window.TrialHud.want("spot", LIFT
          ? (inside ? (liftState === "open" ? "ride" : null) : (doorTarget < 0.5 && liftState !== "moving" && Math.hypot(px - L.door.x0 - L.door.w / 2, pz) < 2 ? "open" : null))
          : (inside && doorTarget > 0.5 ? "door" : null));
        if (rung <= 1) coach.setVerb(rung === 0 ? "shutTouch" : "touchWalls", inside && shut ? "touch" : "door");
        if (rung === 3 && inside && shut && !lightOn) { darkT += d; if (darkT > 5) coach.goalDone("dark"); } else if (rung === 3) darkT = 0;
        if (rung === 3) coach.setVerb("feel", lightOn ? "light" : "touch");   // the light first, then the wall
        if (rung <= 1 && coach.dareOpen) {
          const fx = -Math.sin(controls.yaw), fz = -Math.cos(controls.yaw);
          const nose = (px - I.x0 - 0.05 < 0.40 && fx < -0.8) || (I.x1 - 0.05 - px < 0.40 && fx > 0.8) || (pz - I.z0 - 0.05 < 0.55 && fz < -0.8);
          dareT = inside && shut && (rung === 0 ? !lightOn : nose) ? dareT + d : 0;
          if (dareT > 8) coach.dareDone?.();
        }
        // the room's own sounds and air, one at a time, while you're in it
        // (Quiet once the trial is held — unless its read star is still open.)
        if (inside && shut && clock > nextEventAt && (!window.__rungHoldComplete || coach.goalOpen("read")) && (!LIFT || liftState !== "moving")) {
          nextEventAt = clock + 11 + Math.random() * 7;
          const kind = (rung === 0 || rung === 1 || LIFT) && !ventSaid && Math.random() < 0.6 ? "vent" : "hum";
          if (kind === "vent") { try { A()?.object?.("vent_swell", { x: 0, y: 1.2, z: -0.8 }); } catch {} coach.pulse(0.08, "noise", lastDist); if (sig("vent")) ventSaid = true; }
          else { try { if (rung === 3) A()?.object?.("pipes", { x: 0.6, y: 0.4, z: -0.8 }); else if (LIFT) A()?.object?.("cabin_creak"); else A()?.machine?.("light_hum", 5, 0.16); } catch {} coach.pulse(0.12, "noise", lastDist); if (!humSaid) setTimeout(() => { if (!disposed && sig("hum")) humSaid = true; }, 1800); }
        }
      }
      // ---- The coach ----
      coach.update(d, {
        dist: lastDist, gaze: 1, dogToward: 0,
        px: null, pz: null, dogX: null, dogZ: null,
        onScreen: true, dogGazing: false, trust: null,
      });
      const eng = coach.engaged;
      if (eng && !wasEngaged) sigGap = Math.max(sigGap, 4);
      wasEngaged = eng;
      // Body signals, by how loud the alarm is — one at a time.
      if (eng) {
        sigGap -= d;
        const a = coach.alarm;
        // (In the scanner: not while the technician's first words are up.)
        if (sigGap <= 0 && !coach.readOpen && !(MRI && clock - techAt < 7.5)) {
          const order = [["breath", 22], ["exit", 34], ["closer", 30], ["heat", 26]];
          for (const [id, thr] of order) {
            if (bodySaid[id] || a < thr) continue;
            if (sig(id)) { bodySaid[id] = true; sigGap = 9; }
            break;
          }
        }
      }
      if (window.__rungHoldComplete && coach.everSettled) coach.goalDone("settle");
    },
    dispose() {
      disposed = true;
      timers.forEach((id) => clearTimeout(id));
      try { stopScan(false); } catch {}
      try { window.removeEventListener("keydown", onKey); } catch {}
      try { if (canvasEl) { canvasEl.removeEventListener("pointerdown", onDown); canvasEl.removeEventListener("pointerup", onUp); } } catch {}
      try {
        const ev = coach.evidence();
        ev.notes.moved = +moved.toFixed(1);
        if (MRI) { ev.notes.mri = 1; ev.notes.scans = scansDone; }
        if (LIFT) { ev.notes.lift = 1; ev.notes.floors = floorsRidden; }
        window.__lastTrialEvidence = Object.assign(ev, { phobia: "enclosed", level: levelIdx, ts: Date.now() });
      } catch {}
      try { coach.dispose(); } catch {}
      try { if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(null); } catch {}
      try { if (window.__holdPolicy === coach.holdPolicy) window.__holdPolicy = null; } catch {}
      try { if (window.__coach === coach) window.__coach = null; } catch {}
      try { const bar = document.querySelector('.scene-cmd-bar[data-scene="enclosed"]'); if (bar) bar.dataset.wired = ""; } catch {}
      void pieces;
    },
  };
}

export { setupEnclosed };
