// Renders the object sounds of the three place realms added in December 2026
// (the clinic, the flight, the lake) from first principles, the way
// render-ambience.cjs renders beds: shaped noise, modal resonators, stick-slip
// trains. No recordings are used. ffmpeg encodes the result.
//
//   node scripts/render-foley.cjs              # everything
//   node scripts/render-foley.cjs chime gear   # just these
//
// shots → assets/audio/foley/<name>.m4a: `n` takes in equal slots, peak 0.72,
//         matching FOLEY in src/app/audio.js (checked below).
// loops → assets/audio/field/<name>.m4a: seamless, −20 dBFS RMS.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");
const SR = 44100, TAU = Math.PI * 2, ROOT = path.join(__dirname, "..");

let seed = 1;
const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const RR = (a, b) => a + (b - a) * R();
const buf = (s) => new Float32Array(Math.round(s * SR));
const smooth = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
// RBJ biquad over a whole buffer; f may be a function of seconds.
function filt(x, type, f, q = 0.707) {
  const y = new Float32Array(x.length); let z1 = 0, z2 = 0, b0, b1, b2, a1, a2;
  const set = (fc) => {
    const w = TAU * Math.min(SR * 0.46, Math.max(12, fc)) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (type === "lp") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === "hp") { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
  };
  const moving = typeof f === "function"; if (!moving) set(f);
  for (let i = 0; i < x.length; i++) { if (moving && (i & 31) === 0) set(f(i / SR)); const v = x[i], o = b0 * v + z1; z1 = b1 * v - a1 * o + z2; z2 = b2 * v - a2 * o; y[i] = o; }
  return y;
}
const noise = (s, env = () => 1) => { const b = buf(s); for (let i = 0; i < b.length; i++) b[i] = (R() * 2 - 1) * env(i / SR); return b; };
const add = (to, x, at = 0, g = 1) => { const o = Math.round(at * SR); for (let i = 0; i < x.length && o + i < to.length; i++) if (o + i >= 0) to[o + i] += x[i] * g; return to; };
// A struck thing: [hz, seconds to −60 dB, level] modes and a short contact noise.
function strike(modes, { hard = 0.004, contact = 0.4, bend = 0 } = {}) {
  const len = Math.max(...modes.map((m) => m[1])), b = buf(len + 0.02);
  for (const [f, d, g] of modes) { const ph = RR(0, TAU), k = 6.9 / d; for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] += Math.sin(ph + TAU * f * t * (1 + bend * Math.exp(-t * 60))) * g * Math.exp(-k * t) * Math.min(1, t / 0.0006); } }
  return add(b, filt(noise(hard * 5, (t) => Math.exp(-t / hard)), "hp", 900), 0, contact);
}
// Water: a bubble's note rises as it closes.
const bubble = (f, d, up = 1.7) => { const b = buf(d * 2.2); let ph = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; ph += TAU * f * (1 + (up - 1) * smooth(t / d)) / SR; b[i] = Math.sin(ph) * Math.exp(-t * 5 / d) * Math.min(1, t / 0.002); } return b; };
// Wood or metal dragged in tiny jerks: impulses at a gliding rate, rung through resonators.
function creak(s, rate, modes, env) {
  const x = buf(s); let t = 0.01; while (t < s) { x[Math.floor(t * SR)] += env(t) * RR(0.6, 1); t += RR(0.75, 1.25) / rate(t); }
  const y = buf(s); for (const [f, q, g] of modes) add(y, filt(x, "bp", f, q), 0, g); return y;
}
const room = (x, amt = 0.2, size = 0.031, damp = 3200) => {   // a small space around it
  const y = Float32Array.from(x); for (const k of [1, 1.31, 1.73, 2.09]) { const d = Math.round(size * k * SR), z = new Float32Array(x.length); for (let i = d; i < x.length; i++) z[i] = x[i - d] + z[i - d] * 0.55; add(y, filt(z, "lp", damp), 0, amt / 2); } return y;
};

const SHOTS = {
  // ---- the clinic ----
  glove_snap: [2, 0.4, () => {
    const b = buf(0.4); add(b, filt(creak(0.13, (t) => 90 + t * 900, [[1500, 3, 1], [2600, 4, 0.6]], (t) => t * 5), "hp", 900), 0, 0.5);
    add(b, filt(noise(0.12, (t) => Math.exp(-t / 0.009)), "bp", 2600, 0.8), 0.14, 3.2); add(b, strike([[190, 0.09, 1], [410, 0.06, 0.6]]), 0.14, 0.5); return room(b, 0.16); }],
  wrapper: [2, 0.9, () => {
    const b = buf(0.9); for (let i = 0; i < 130; i++) { const t = RR(0, 0.82), e = Math.sin(Math.PI * t / 0.85); add(b, filt(noise(0.012, (u) => Math.exp(-u / RR(0.001, 0.004))), "bp", RR(2200, 7800), 1.6), t, e * RR(0.2, 1)); }
    return add(b, filt(noise(0.8, (t) => smooth(t / 0.2) * smooth((0.8 - t) / 0.3)), "hp", 3000), 0.05, 0.10); }],
  cap_off: [2, 0.3, () => { const b = buf(0.3); add(b, strike([[1450, 0.05, 1], [2900, 0.04, 0.7], [4300, 0.03, 0.4]]), 0.02, 0.7); add(b, bubble(520, 0.03, 1.8), 0.026, 0.8); return room(b, 0.14); }],
  vial_tap: [3, 0.25, () => { const k = RR(0.95, 1.06), b = buf(0.25); add(b, strike([[2150 * k, 0.07, 1], [3900 * k, 0.05, 0.55], [6300 * k, 0.03, 0.3], [620, 0.03, 0.5]]), 0.01); return room(b, 0.12); }],
  strap: [1, 0.9, () => {
    const b = buf(0.9); add(b, filt(creak(0.6, (t) => 60 + t * 260, [[700, 2.5, 1], [1300, 3, 0.7], [2400, 3, 0.35]], (t) => smooth(t / 0.15) * smooth((0.6 - t) / 0.12)), "lp", 4200), 0.02, 1);
    add(b, strike([[1700, 0.05, 1], [2600, 0.04, 0.8], [3900, 0.03, 0.4]]), 0.66, 0.9); return room(b, 0.12); }],
  swab: [2, 0.7, () => { const b = buf(0.7); for (const at of [0.02, 0.33]) add(b, filt(filt(noise(0.28, (t) => Math.sin(Math.PI * t / 0.28) ** 1.6 * (0.7 + 0.3 * Math.sin(t * 190))), "hp", 1500), "lp", 6200), at); return b; }],
  tray: [2, 0.7, () => { const b = buf(0.7), k = RR(0.96, 1.05); for (const [at, g] of [[0.01, 1], [RR(0.09, 0.13), 0.35], [RR(0.17, 0.2), 0.14]]) add(b, strike([[1880 * k, 0.45, 1], [3110 * k, 0.32, 0.7], [4720 * k, 0.2, 0.45], [6900 * k, 0.12, 0.3], [430, 0.08, 0.5]]), at, g); return room(b, 0.2); }],
  // ---- the flight ----
  chime: [1, 1.8, () => { const b = buf(1.8); for (const [f, g, d] of [[493.9, 1, 1.7], [987.8, 0.22, 1.1], [1481, 0.07, 0.7]]) for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] += Math.sin(TAU * f * t) * g * Math.exp(-5.2 * t / d) * smooth(t / 0.012); } return room(filt(b, "bp", 760, 0.45), 0.3, 0.027, 2600); }],
  cabin_door: [1, 2.2, () => {
    const b = buf(2.2); add(b, filt(noise(0.7, (t) => smooth(t / 0.4) * smooth((0.7 - t) / 0.1)), "bp", 420, 0.8), 0.02, 0.5);
    add(b, strike([[62, 0.5, 1], [97, 0.36, 0.8], [164, 0.24, 0.5], [410, 0.1, 0.25]], { hard: 0.012, contact: 0.5 }), 0.72, 1.4);
    for (const [at, g] of [[1.12, 0.7], [1.3, 0.5]]) add(b, strike([[230, 0.16, 1], [540, 0.12, 0.7], [1240, 0.07, 0.45], [2300, 0.04, 0.3]]), at, g * 0.7);
    add(b, filt(noise(0.6, (t) => Math.exp(-t * 6)), "hp", 2400), 1.4, 0.10); return room(b, 0.24); }],
  belt_click: [2, 0.35, () => { const b = buf(0.35); add(b, strike([[2600, 0.06, 1], [4150, 0.05, 0.7], [1180, 0.05, 0.6], [6100, 0.03, 0.3]]), 0.02); add(b, strike([[2250, 0.09, 1], [3500, 0.06, 0.6], [900, 0.05, 0.6]]), 0.075, 0.8); return room(b, 0.12); }],
  gear: [1, 5.0, () => {
    const b = buf(5); add(b, strike([[58, 0.5, 1], [88, 0.4, 0.8], [150, 0.2, 0.5]], { hard: 0.014 }), 0.05, 1.1);
    const e = (t) => smooth(t / 0.5) * smooth((3.4 - t) / 0.25); add(b, filt(noise(3.4, e), "bp", 130, 0.6), 0.2, 1.1);
    const w = buf(3.4); let ph = 0; for (let i = 0; i < w.length; i++) { const t = i / SR; ph += (74 + 16 * smooth(t / 3)) / SR; w[i] = ((ph % 1) * 2 - 1) * e(t) * (0.75 + 0.25 * Math.sin(TAU * 11 * t)); } add(b, filt(w, "bp", 420, 0.9), 0.2, 0.32);
    add(b, strike([[52, 0.6, 1], [79, 0.45, 0.9], [138, 0.25, 0.5], [330, 0.1, 0.25]], { hard: 0.016 }), 3.62, 1.7); add(b, strike([[70, 0.4, 1], [120, 0.25, 0.6]], { hard: 0.012 }), 4.2, 0.9);
    return filt(b, "lp", 1500); }],
  flaps: [1, 4.0, () => {
    const b = buf(4), e = (t) => smooth(t / 0.35) * smooth((3.9 - t) / 0.5); let ph = 0;
    for (let i = 0; i < b.length; i++) { const t = i / SR, f = 262 + 46 * smooth(t / 0.7) + 3 * Math.sin(t * 9) - 40 * smooth((t - 3.3) / 0.6); ph += TAU * f / SR; b[i] = (Math.sin(ph) + 0.5 * Math.sin(ph * 2) + 0.28 * Math.sin(ph * 3) + 0.12 * Math.sin(ph * 5)) * e(t) * (0.86 + 0.14 * Math.sin(TAU * 23 * t)); }
    add(b, filt(noise(4, e), "bp", 700, 0.7), 0, 0.5); return room(filt(b, "lp", 1300), 0.2); }],
  cabin_rattle: [3, 1.0, () => {
    const b = buf(1); add(b, filt(noise(1, (t) => Math.sin(Math.PI * Math.min(1, t / 0.9)) ** 1.4), "lp", 95), 0, 5);
    let t = 0.02; while (t < 0.86) { const e = Math.sin(Math.PI * t / 0.9), k = RR(0.7, 1.5); add(b, strike([[310 * k, 0.05, 1], [760 * k, 0.04, 0.6], [1500 * k, 0.03, 0.35]], { hard: 0.002 }), t, e * RR(0.12, 0.42)); t += RR(0.018, 0.07); }
    return room(b, 0.18); }],
  // ---- the lake ----
  jetty: [2, 1.6, () => { const k = RR(0.88, 1.1), b = creak(1.6, (t) => 26 + 38 * Math.sin(Math.PI * t / 1.5) ** 2, [[205 * k, 9, 1], [348 * k, 11, 0.8], [540 * k, 12, 0.5], [905 * k, 10, 0.22]], (t) => smooth(t / 0.25) * smooth((1.5 - t) / 0.4)); return add(b, strike([[84, 0.3, 1], [133, 0.2, 0.6]], { hard: 0.012 }), 1.12, 0.12); }],
  fish_rise: [2, 0.9, () => { const b = buf(0.9); add(b, bubble(RR(330, 420), 0.07, 2.1), 0.03, 1); add(b, filt(noise(0.25, (t) => Math.exp(-t * 18)), "bp", 1500, 0.7), 0.03, 0.4); for (let i = 0; i < 6; i++) add(b, bubble(RR(900, 2200), RR(0.012, 0.03)), RR(0.12, 0.6), RR(0.05, 0.22)); return b; }],
  hand_water: [3, 0.9, () => { const b = filt(noise(0.9, (t) => Math.sin(Math.PI * Math.min(1, t / 0.85)) ** 1.8), "bp", (t) => 700 + 900 * Math.sin(t * 3.4), 0.7); for (let i = 0; i < 16; i++) add(b, bubble(RR(500, 1700), RR(0.014, 0.05)), RR(0.05, 0.75), RR(0.04, 0.2)); return b; }],
  boat_slosh: [2, 2.2, () => { const b = filt(noise(2.2, (t) => 0.25 * smooth(t / 0.3) * smooth((2.1 - t) / 0.7) + Math.exp(-(((t - 0.8) / 0.3) ** 2)) + 0.6 * Math.exp(-(((t - 1.45) / 0.22) ** 2))), "bp", (t) => 330 + 220 * Math.sin(t * 4), 0.6); add(b, strike([[118, 0.3, 1], [205, 0.22, 0.7], [330, 0.12, 0.4]], { hard: 0.012, contact: 0.15 }), 0.74, 0.16); for (let i = 0; i < 12; i++) add(b, bubble(RR(300, 1100), RR(0.02, 0.06)), RR(0.6, 1.8), RR(0.04, 0.14)); return b; }],
};
const LOOPS = {
  // Full power from inside the cabin: broadband roar, two fans a hair apart, the buzz of the blade tips.
  jet_power: [8, (s) => {
    const b = add(add(filt(noise(s), "bp", 170, 0.4), filt(noise(s), "bp", 520, 0.5), 0, 0.55), filt(noise(s), "bp", 1900, 0.6), 0, 0.14);
    for (const [f, g] of [[86.3, 0.05], [87.1, 0.05], [172.9, 0.03], [345.4, 0.014], [2210, 0.004]]) for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] += Math.sin(TAU * f * t + 0.5 * Math.sin(t * 1.7)) * g * (0.8 + 0.2 * Math.sin(t * TAU * 0.4 + f)); }
    return b; }],
  // Tyres on concrete: rumble and a soft tick at each joint.
  taxi_roll: [6, (s) => { const b = add(filt(noise(s), "lp", 120), filt(noise(s), "bp", 260, 0.6), 0, 0.3); for (let t = 0.2; t < s; t += 0.75) for (const d of [0, 0.11]) add(b, strike([[64, 0.16, 1], [118, 0.1, 0.5]], { hard: 0.008, contact: 0.1 }), t + d, 0.05); return b; }],
};

function wav(file, x) {
  const d = Buffer.alloc(44 + x.length * 2); d.write("RIFF", 0); d.writeUInt32LE(36 + x.length * 2, 4); d.write("WAVEfmt ", 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(1, 22);
  d.writeUInt32LE(SR, 24); d.writeUInt32LE(SR * 2, 28); d.writeUInt16LE(2, 32); d.writeUInt16LE(16, 34); d.write("data", 36); d.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) d.writeInt16LE(Math.max(-1, Math.min(1, x[i])) * 32767 | 0, 44 + i * 2); fs.writeFileSync(file, d);
}
function save(dir, name, x, rate) {
  const tmp = path.join(os.tmpdir(), `lw-${process.pid}-${name}.wav`), out = path.join(ROOT, "assets/audio", dir, name + ".m4a"); wav(tmp, x);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", tmp, "-ac", "1", "-c:a", "aac", "-b:a", rate, "-movflags", "+faststart", out]); fs.unlinkSync(tmp);
  console.log(`${dir}/${name}.m4a  ${(x.length / SR).toFixed(2)} s  ${(fs.statSync(out).size / 1024).toFixed(1)} KB`);
}
const table = fs.readFileSync(path.join(ROOT, "src/app/audio.js"), "utf8"), want = process.argv.slice(2);
for (const [name, [n, slot, make]] of Object.entries(SHOTS)) {
  if (want.length && !want.includes(name)) continue;
  const row = table.match(new RegExp(`\\b${name}: \\[(\\d+), ([\\d.]+)\\]`));
  if (!row || +row[1] !== n || +row[2] !== slot) { console.error(`${name}: FOLEY in audio.js doesn't say [${n}, ${slot}]`); process.exitCode = 1; }
  const all = buf(n * slot), S = Math.round(slot * SR); seed = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7);
  for (let k = 0; k < n; k++) {
    const x = filt(make(), "hp", 28); let pk = 1e-9; for (let i = 0; i < S && i < x.length; i++) pk = Math.max(pk, Math.abs(x[i]));
    for (let i = 0; i < S && i < x.length; i++) all[k * S + i] = x[i] / pk * 0.72 * Math.min(1, i / 60) * smooth((S - i) / (SR * 0.03));
  }
  save("foley", name, all, "56k");
}
for (const [name, [s, make]] of Object.entries(LOOPS)) {
  if (want.length && !want.includes(name)) continue;
  seed = 99; const xf = 1, x = make(s + xf), N = Math.round(s * SR), F = Math.round(xf * SR), out = new Float32Array(N); let e = 0;
  for (let i = 0; i < N; i++) { const h = i / F; out[i] = i < F ? x[i] * Math.sin(h * Math.PI / 2) + x[N + i] * Math.cos(h * Math.PI / 2) : x[i]; e += out[i] ** 2; }
  const g = 0.1 / Math.sqrt(e / N); for (let i = 0; i < N; i++) out[i] *= g; save("field", name, out, "48k");
}
