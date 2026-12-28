// PhobiaAcoustics — what each place does to a sound made in it: the stone that
// throws a drip back at you, the coats that swallow it, the barn wall across
// the yard, the tree line on the far side of the water.
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.
//
// Nothing here is a recording. A place is written down as what it is — its
// size in metres, how hard its walls are, how long it rings low/mid/high — and
// impulse() works out the sound of one clap in it. PhobiaAudio (audio.js)
// plays every placed sound through the place you are standing in: place().

"use strict";

const PhobiaAcoustics = (() => {
  const SPEED = 343;   // metres a second

  // Rooms    size [wide, high, long] · hard: how much of a sound a wall gives
  //          back (0–1) · dull: Hz left after one bounce · rt: seconds to die
  //          away by 60 dB, [low, mid, high]
  // Outdoors echoes [[seconds, strength, Hz left, how smeared (s)], …]: one per
  //          thing out there big enough to answer; a wall is sharp, trees smear
  // wet      how much of it you hear beside a sound one step away
  // fall     how fast that fades as the sound gets further off (a room fills
  //          with it, open ground doesn't)
  // wall     what's left of the outside once it is shut: [Hz, gain]
  const PLACES = {
    // the barn across the yard, the shed behind you, the pines
    yard:     { echoes: [[0.082, 0.60, 2600, 0.006], [0.135, 0.42, 1900, 0.010], [0.340, 0.55, 900, 0.130]], rt: [0.5, 0.35, 0.2], tail: 0.25, wet: 0.15, fall: 0.6 },
    // open scrub: next to nothing, a long way off
    trail:    { echoes: [[0.055, 0.30, 1800, 0.030], [0.190, 0.42, 1500, 0.060], [0.460, 0.50, 800, 0.200]], rt: [0.4, 0.3, 0.15], tail: 0.15, wet: 0.09, fall: 0.7 },
    // bare stone under a wooden floor
    cellar:   { size: [6, 2.5, 7.5], hard: 0.88, dull: 5400, rt: [1.35, 1.05, 0.55], tail: 1.3, wet: 0.40, fall: 0.30 },
    // a square: fronts on both sides, handing it back and forth
    street:   { echoes: [[0.052, 0.50, 3200, 0.008], [0.128, 0.46, 2500, 0.012], [0.185, 0.32, 2100, 0.020], [0.262, 0.26, 1700, 0.030], [0.390, 0.20, 1200, 0.050]], rt: [2.0, 1.4, 0.6], tail: 0.5, wet: 0.17, fall: 0.55 },
    // above the roofs: one tower answers, late
    roof:     { echoes: [[0.240, 0.50, 1400, 0.025], [0.410, 0.38, 1000, 0.060]], rt: [2.4, 1.6, 0.5], tail: 0.6, wet: 0.09, fall: 0.6 },
    // plaster, a rug, a made bed
    bedroom:  { size: [4.2, 2.6, 4.4], hard: 0.62, dull: 2600, rt: [0.50, 0.34, 0.22], tail: 0.8, wet: 0.20, fall: 0.35 },
    // boards and bare walls, long and narrow
    landing:  { size: [1.4, 2.6, 8], hard: 0.78, dull: 3800, rt: [0.75, 0.58, 0.36], tail: 1.0, wet: 0.27, fall: 0.32 },
    corridor: { size: [2.6, 2.7, 13], hard: 0.82, dull: 4200, rt: [0.95, 0.80, 0.50], tail: 1.0, wet: 0.28, fall: 0.32 },
    office:   { size: [12, 2.8, 16], hard: 0.60, dull: 2600, rt: [0.60, 0.42, 0.28], tail: 0.8, wet: 0.17, fall: 0.40 },
    // the small ones
    boxroom:  { size: [2.5, 2.4, 2.9], hard: 0.80, dull: 4600, rt: [0.55, 0.45, 0.32], tail: 0.8, wet: 0.31, fall: 0.25, wall: [420, 0.45] },
    booth:    { size: [1.1, 2.2, 1.0], hard: 0.78, dull: 5200, rt: [0.24, 0.18, 0.13], tail: 0.5, wet: 0.33, fall: 0.2, wall: [760, 0.42] },
    lift:     { size: [1.15, 2.3, 1.2], hard: 0.90, dull: 5000, rt: [0.55, 0.42, 0.26], tail: 0.6, wet: 0.36, fall: 0.2, wall: [360, 0.4] },
    closet:   { size: [1.0, 2.3, 0.9], hard: 0.42, dull: 1100, rt: [0.18, 0.10, 0.05], tail: 0.4, wet: 0.16, fall: 0.2, wall: [300, 0.5] },
    scanroom: { size: [6, 3, 7], hard: 0.74, dull: 3600, rt: [0.85, 0.62, 0.40], tail: 1.0, wet: 0.24, fall: 0.32 },
    bore:     { size: [0.7, 0.62, 2.0], hard: 0.90, dull: 4300, rt: [0.34, 0.27, 0.17], tail: 0.5, wet: 0.44, fall: 0.15, wall: [1500, 0.7] },
    // tile and steel
    clinic:   { size: [4.6, 2.8, 5.4], hard: 0.89, dull: 7200, rt: [0.95, 0.90, 0.60], tail: 1.1, wet: 0.31, fall: 0.30 },
    // forty metres of glass and terrazzo
    hall:     { size: [38, 9, 60], hard: 0.84, dull: 3800, rt: [2.3, 1.9, 0.9], tail: 1.6, wet: 0.30, fall: 0.35 },
    // carpet, seat backs, people
    cabin:    { size: [3.6, 2.1, 22], hard: 0.52, dull: 1900, rt: [0.36, 0.25, 0.14], tail: 0.6, wet: 0.20, fall: 0.35 },
    // flat water, and the trees on the other side of it
    lake:     { echoes: [[0.030, 0.20, 2400, 0.012], [0.310, 0.32, 1500, 0.050], [0.720, 0.60, 900, 0.170]], rt: [0.4, 0.25, 0.1], tail: 0.1, wet: 0.13, fall: 0.6 },
    // The everyday places (places.js). Tiles underfoot, cupboards, a full table
    kitchen:  { size: [5.2, 2.6, 7.2], hard: 0.70, dull: 3400, rt: [0.55, 0.42, 0.30], tail: 0.8, wet: 0.20, fall: 0.35 },
    // grass all round, and trees a good way off
    park:     { echoes: [[0.210, 0.34, 1500, 0.060], [0.420, 0.42, 900, 0.180]], rt: [0.4, 0.3, 0.15], tail: 0.12, wet: 0.08, fall: 0.7 },
    // vinyl, plasterboard and a tiled ceiling that swallows sound
    dayclinic: { size: [4.4, 2.7, 4.4], hard: 0.66, dull: 3200, rt: [0.48, 0.38, 0.27], tail: 0.8, wet: 0.19, fall: 0.35 },
    // tiles, glass and flat water: everything rings
    poolhall: { size: [15, 6.5, 30], hard: 0.93, dull: 4600, rt: [2.5, 2.1, 1.1], tail: 1.7, wet: 0.36, fall: 0.30 },
    under:    { size: [9, 3, 14], hard: 0.80, dull: 700, rt: [1.6, 0.6, 0.12], tail: 1.4, wet: 0.45, fall: 0.15 },
    stage:    { size: [18, 7, 24], hard: 0.70, dull: 3200, rt: [1.5, 1.2, 0.7], tail: 1.2, wet: 0.28, fall: 0.35 },
    car:      { size: [1.45, 1.15, 2.4], hard: 0.45, dull: 1500, rt: [0.12, 0.08, 0.05], tail: 0.4, wet: 0.16, fall: 0.2 },
  };

  // Which one a trial opens in. A scene that moves you from one to another
  // (a lift, a scanner, under the water) says so itself.
  function placeFor(realm, rung = 0, info = {}) {
    const lv = info.lv || {};
    const own = { pool: "poolhall", kitchen: "kitchen", park: "park", dayclinic: "dayclinic" }[info.place];   // (the other places keep their realm's shape)
    if (own) return own;
    switch (realm) {
      case "dogs": return "yard";
      case "spiders": return "cellar";
      case "snakes": return "trail";
      case "heights": return (lv.height == null ? 0.5 : lv.height) < 0.4 ? "street" : "roof";
      case "dark": return rung === 3 ? "landing" : "bedroom";
      case "enclosed": return ["corridor", "office", "corridor", "bedroom", "scanroom"][rung] || "corridor";
      case "needles": return "clinic";
      case "flying": return rung === 0 ? "hall" : "cabin";
      case "water": return "lake";
      case "speaking": return "stage";
      case "driving": return "car";
      case "storms": return "bedroom";
    }
    return null;
  }

  const lowpass = (data, hz, rate) => {
    const a = 1 - Math.exp(-2 * Math.PI * Math.min(hz, rate * 0.45) / rate);
    let y = 0;
    for (let i = 0; i < data.length; i++) { y += a * (data[i] - y); data[i] = y; }
  };
  const energy = (chans) => { let e = 0; for (const d of chans) for (let i = 0; i < d.length; i++) e += d[i] * d[i]; return e / chans.length; };

  // The first bounces off six flat walls: every wall is a mirror, and every
  // reflection is a copy of the sound standing somewhere behind one. Close
  // walls give a tight, coloured flutter (a lift); far ones, separate slaps.
  function bounces(P, rate, len, chans) {
    const [w, h, l] = P.size, ear = [w * 0.47, Math.min(1.6, h * 0.66), l * 0.56], src = [w * 0.62, Math.min(1.1, h * 0.42), l * 0.36];
    const dims = [w, h, l], N = Math.max(w, h, l) < 3 ? 6 : 3;
    // (each bounce takes some of the top off: sorted by how many there were)
    const by = [1, 2, 3].map(() => [new Float32Array(len), new Float32Array(len)]);
    const at = (k, n) => (n % 2 ? n * dims[k] + dims[k] - src[k] : n * dims[k] + src[k]);
    const direct = Math.hypot(src[0] - ear[0], src[1] - ear[1], src[2] - ear[2]);
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) for (let k = -N; k <= N; k++) {
      const n = Math.abs(i) + Math.abs(j) + Math.abs(k);
      if (!n || n > N + 1) continue;
      const dx = at(0, i) - ear[0], dy = at(1, j) - ear[1], dz = at(2, k) - ear[2], r = Math.hypot(dx, dy, dz);
      const amp = Math.pow(P.hard, n) * direct / r, side = dx / r, t = (r - direct) / SPEED;
      for (let ch = 0; ch < 2; ch++) {
        const s = ch ? side : -side, x = (t + (1 - s) * 0.00030) * rate, x0 = Math.floor(x), f = x - x0;
        if (x0 + 1 >= len) continue;
        const g = amp * (0.72 + 0.28 * s), d = by[Math.min(3, n) - 1][ch];
        d[x0] += g * (1 - f); d[x0 + 1] += g * f;
      }
    }
    by.forEach((pair, n) => pair.forEach((d, ch) => {
      lowpass(d, P.dull / (n * 0.7 + 1), rate);
      const out = chans[ch]; for (let i = 0; i < len; i++) out[i] += d[i];
    }));
  }

  // Outdoors: each thing that answers, once.
  function answers(P, rate, len, chans) {
    P.echoes.forEach(([t, g, hz, smear], nth) => {
      const n = Math.max(24, Math.floor(smear * 4 * rate)), at = Math.floor((t - smear) * rate), side = nth % 2 ? 0.28 : -0.28;
      for (let ch = 0; ch < 2; ch++) {
        const d = new Float32Array(n);
        for (let i = 0; i < n; i++) { const u = (i / rate - smear * 1.2) / (smear * (i / rate < smear * 1.2 ? 0.45 : 1)); d[i] = (Math.random() * 2 - 1) * Math.exp(-u * u); }
        lowpass(d, hz, rate); lowpass(d, hz * 1.6, rate);
        const k = g * (1 + (ch ? side : -side)) / Math.sqrt(energy([d]) || 1), out = chans[ch];
        for (let i = 0; i < n; i++) if (at + i >= 0 && at + i < len) out[at + i] += d[i] * k;
      }
    });
  }

  // Everything after that: too many bounces to tell apart, different in each
  // ear, the top dying first.
  function tail(P, rate, len, chans, from) {
    const vol = P.size ? P.size[0] * P.size[1] * P.size[2] : 4000, start = P.echoes ? 0.02 : Math.min(0.055, 0.0022 * Math.sqrt(vol));
    const aLow = 1 - Math.exp(-2 * Math.PI * 350 / rate), aMid = 1 - Math.exp(-2 * Math.PI * 3000 / rate);
    const fall = P.rt.map((rt) => Math.pow(10, -3 / (rt * rate)));
    const out = [new Float32Array(len), new Float32Array(len)];
    for (const d of out) {
      let lo = 0, mid = 0, gl = 1.6, gm = 1, gh = 0.4;
      for (let i = 0; i < len; i++) {
        const x = Math.random() * 2 - 1;
        lo += aLow * (x - lo); mid += aMid * (x - mid);
        const t = i / rate, rise = t < start ? (t / start) * (t / start) : 1;
        d[i] = (lo * gl + (mid - lo) * gm + (x - mid) * gh) * rise;
        gl *= fall[0]; gm *= fall[1]; gh *= fall[2];
      }
    }
    const k = Math.sqrt(P.tail * from / (energy(out) || 1));
    for (let ch = 0; ch < 2; ch++) for (let i = 0; i < len; i++) chans[ch][i] += out[ch][i] * k;
  }

  // One clap in a place, as a stereo AudioBuffer whose energy is 1: `wet` is
  // then simply how loud the place is beside the sound itself.
  const made = new Map();
  function impulse(ctx, name, short = false) {
    const P = PLACES[name]; if (!P || !ctx) return null;
    const key = name + (short ? "-" : "") + ctx.sampleRate;
    if (made.has(key)) return made.get(key);
    const rate = ctx.sampleRate, last = P.echoes ? P.echoes[P.echoes.length - 1] : null;
    const secs = Math.min(short ? 0.8 : 2.2, Math.max(P.rt[1] * 1.05, P.rt[0] * 0.8, last ? last[0] + last[3] * 2.6 : 0) + 0.04), len = Math.ceil(secs * rate);
    const buf = ctx.createBuffer(2, len, rate), chans = [buf.getChannelData(0), buf.getChannelData(1)];
    if (P.echoes) answers(P, rate, len, chans); else bounces(P, rate, len, chans);
    tail(P, rate, len, chans, energy(chans));
    const k = 1 / Math.sqrt(energy(chans) || 1), out = Math.floor(len * 0.88);
    for (const d of chans) for (let i = 0; i < len; i++) d[i] *= k * (i > out ? 1 - (i - out) / (len - out) : 1);
    made.set(key, buf);
    return buf;
  }

  return { PLACES, placeFor, impulse };
})();
window.PhobiaAcoustics = PhobiaAcoustics;
