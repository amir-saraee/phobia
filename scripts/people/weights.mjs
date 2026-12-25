// Which bone moves which bit of cloth or skin. Worked out from where a point is on the body, the same for every layer, so layers never slide apart.
import { clamp, mix, smooth } from "./lib.mjs";

import { A_POSE } from "./people.mjs";

export const BONES = [ "pelvis", "spine", "chest", "breath", "neck", "head", "L_shoulder", "L_elbow", "L_wrist", "R_shoulder", "R_elbow", "R_wrist", "L_hip", "L_knee", "L_ankle", "R_hip", "R_knee", "R_ankle" ];

export const NB = BONES.length;

const I = Object.fromEntries(BONES.map((b, i) => [ b, i ]));

// kind: "top" (shirt), "arm" (skin of the arm), "pants", "shoe", "hand"
export function weigh(A, kind, X, y, z) {
  const W = new Float64Array(NB), {K: K} = A, x = Math.abs(X), S = X >= 0 ? "R" : "L";
  if (kind === "shoe") {
    const a = smooth(.128, .088, y);
    W[I[S + "_ankle"]] = a;
    W[I[S + "_knee"]] = 1 - a;
    return W;
  }
  if (kind === "neck") {
    const n = smooth(1.352, 1.425, y), h = smooth(1.44, 1.5, y);
    W[I.head] = n * h;
    W[I.neck] = n * (1 - h);
    W[I.chest] = 1 - n;
    return W;
  }
  if (kind !== "arm" && (kind === "pants" || y < 1 && x < .235)) {
    // (Only at the crotch do the two legs and the pelvis share the cloth: further down each trouser leg is its own.)
    const wide = mix(.003, .045, smooth(.66, .78, y)), both = smooth(-wide, wide, X), leg = smooth(.95, .772, y) * mix(.62, 1, Math.max(smooth(0, .055, x), smooth(.73, .64, y))), kn = smooth(.532, .414, y);
    const R = both, L = 1 - both;
    const t = kind === "pants" || y < 1 ? leg : 0;
    W[I.R_hip] = t * R * (1 - kn);
    W[I.L_hip] = t * L * (1 - kn);
    W[I.R_knee] = t * R * kn;
    W[I.L_knee] = t * L * kn;
    const up = smooth(.955, 1.085, y);
    W[I.pelvis] = (1 - t) * (1 - up);
    W[I.spine] = (1 - t) * up;
    return W;
  }
  let arm = 0;
  const [s] = A.armAt(x, y, z);
  if (kind === "arm") arm = 1; else if (x > .05) {
    const dt = A.trunk(x, y, z), da = A.arm(x, y, z);
    arm = smooth(-.034, .03, dt - da) * smooth(-.052, .07, s);
  }
  const el = smooth(-.05, .05, s - K.U), wr = smooth(-.034, .016, s - K.U - K.F);
  W[I[S + "_shoulder"]] = arm * (1 - el);
  W[I[S + "_elbow"]] = arm * el * (1 - wr);
  W[I[S + "_wrist"]] = arm * el * wr;
  const up = smooth(.955, 1.085, y), ch = smooth(1.13, 1.265, y), r = 1 - arm;
  W[I.pelvis] = r * (1 - up);
  W[I.spine] = r * up * (1 - ch);
  const br = .8 * smooth(1.1, 1.19, y) * smooth(1.325, 1.255, y);
  W[I.chest] = r * up * ch * (1 - br);
  W[I.breath] = r * up * ch * br;
  return W;
}

// Where a sleeve hangs against the body, how near a point is to either says
// nothing about which of the two it is part of: the underside of a short sleeve
// stayed behind on the ribs when the arm went up. So there it is the cloth that
// tells: what is plainly sleeve and what is plainly body stay as they are, and
// everything between takes after its neighbours, along the cloth. The surest
// sleeve is its open end: from there on, nearness is measured along the cloth.
function sleeves(A, pos, nb, W, tri) {
  const n = pos.length / 3, first = new Map, rep = new Int32Array(n), arm = new Float64Array(n), free = [], sure = [], N = Array.from({
    length: n
  }, () => []);
  for (let i = 0; i < n; i++) {
    const k = [ 0, 1, 2 ].map(c => Math.round(pos[i * 3 + c] * 2e5)).join();
    if (!first.has(k)) first.set(k, i);
    rep[i] = first.get(k);
  }
  for (let i = 0; i < n; i++) for (const j of nb[i]) if (rep[j] !== rep[i]) N[rep[i]].push(rep[j]);
  const seen = new Map, far = new Float64Array(n).fill(9), todo = [];
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = rep[tri[t + k]], b = rep[tri[t + (k + 1) % 3]], e = a < b ? a * n + b : b * n + a;
    if (a !== b) seen.set(e, (seen.get(e) || 0) + 1);
  }
  for (const [e, c] of seen) if (c === 1) for (const v of [ Math.floor(e / n), e % n ]) if (Math.abs(pos[v * 3]) > .1 && pos[v * 3 + 1] > 1 && pos[v * 3 + 1] < 1.3 && far[v]) {
    far[v] = 0;
    todo.push(v);
  }
  for (let q = 0; q < todo.length; q++) for (const j of N[todo[q]]) {
    const i = todo[q], d = far[i] + Math.hypot(pos[i * 3] - pos[j * 3], pos[i * 3 + 1] - pos[j * 3 + 1], pos[i * 3 + 2] - pos[j * 3 + 2]);
    if (d < far[j] - 1e-6 && d < .2) {
      far[j] = d;
      todo.push(j);
    }
  }
  for (let i = 0; i < n; i++) {
    const S = pos[i * 3] >= 0 ? "R" : "L", x = Math.abs(pos[i * 3]), y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    arm[i] = W[i * NB + I[S + "_shoulder"]] + W[i * NB + I[S + "_elbow"]] + W[i * NB + I[S + "_wrist"]];
    if (rep[i] !== i || x < .08 || !N[i].length) continue;
    const [s, u] = A.armAt(x, y, z), k = A.trunk(x, y, z) - A.arm(x, y, z);
    if (s < .025) continue;
    if (far[i] < .05) {
      arm[i] = 1;
      sure.push(i);
    } else if (u < .012 && k < .028 && (k > -.046 || far[i] < .16)) free.push(i);
  }
  for (let r = 0; r < 900; r++) for (const i of free) {
    let v = 0;
    for (const j of N[i]) v += arm[j];
    arm[i] += (v / N[i].length - arm[i]) * 1.5;
  }
  const isFree = new Uint8Array(n);
  for (const i of [ ...free, ...sure ]) isFree[i] = 1;
  for (let i = 0; i < n; i++) {
    const q = rep[i];
    if (!isFree[q]) continue;
    const X = pos[q * 3], S = X >= 0 ? "R" : "L", a = clamp(arm[q]), own = weigh(A, "arm", X, pos[q * 3 + 1], pos[q * 3 + 2]), y = pos[q * 3 + 1];
    const up = smooth(.955, 1.085, y), ch = smooth(1.13, 1.265, y), br = .8 * smooth(1.1, 1.19, y) * smooth(1.325, 1.255, y), o = i * NB;
    for (let b = 0; b < NB; b++) W[o + b] = own[b] * a;
    W[o + I.pelvis] = (1 - a) * (1 - up);
    W[o + I.spine] = (1 - a) * up * (1 - ch);
    W[o + I.chest] = (1 - a) * up * ch * (1 - br);
    W[o + I.breath] = (1 - a) * up * ch * br;
  }
}

export function weights(A, kind, pos, nb = null, blur = 0, opts = {}) {
  const n = pos.length / 3, W = new Float64Array(n * NB);
  for (let i = 0; i < n; i++) W.set(weigh(A, typeof kind === "function" ? kind(i) : kind, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), i * NB);
  if (nb && kind === "top" && opts.sleeves) sleeves(A, pos, nb, W, opts.tri);
  if (nb) for (let s = 0; s < blur; s++) {
    const Q = Float64Array.from(W);
    for (let i = 0; i < n; i++) {
      const L = nb[i];
      if (!L.length) continue;
      for (let b = 0; b < NB; b++) {
        let v = 0;
        for (const j of L) v += Q[j * NB + b];
        W[i * NB + b] = Q[i * NB + b] * .5 + v / L.length * .5;
      }
    }
  }
  return W;
}

// a pose: bone -> [axis, angle] turned about its joint, children follow. Matrices as 3x4 rows, relative to where the points are now.
const mul = (A, B) => {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c] + (c === 3 ? A[r * 4 + 3] : 0);
  return o;
};

export const about = (p, ax, a) => {
  const c = Math.cos(a), s = Math.sin(a), [x, y, z] = ax, t = 1 - c, R = [ t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c ];
  return [ R[0], R[1], R[2], p[0] - R[0] * p[0] - R[1] * p[1] - R[2] * p[2], R[3], R[4], R[5], p[1] - R[3] * p[0] - R[4] * p[1] - R[5] * p[2], R[6], R[7], R[8], p[2] - R[6] * p[0] - R[7] * p[1] - R[8] * p[2] ];
};

const ID = [ 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0 ];

export function pose(A, P) {
  const {K: K} = A, J = {
    pelvis: [ 0, K.pelvisY, 0 ],
    spine: [ 0, K.waistY, 0 ],
    chest: [ 0, K.chestY, 0 ],
    breath: [ 0, K.chestY, 0 ],
    neck: [ 0, K.neckY, 0 ],
    head: [ 0, K.headY, 0 ]
  };
  for (const [S, sg] of [ [ "R", 1 ], [ "L", -1 ] ]) {
    J[S + "_shoulder"] = [ K.S[0] * sg, K.S[1], 0 ];
    J[S + "_elbow"] = [ K.E[0] * sg, K.E[1], 0 ];
    J[S + "_wrist"] = [ K.W[0] * sg, K.W[1], 0 ];
    J[S + "_hip"] = [ K.hx * sg, K.hip[1], 0 ];
    J[S + "_knee"] = [ K.hx * sg, K.knee[1], 0 ];
    J[S + "_ankle"] = [ K.hx * sg, K.ankle[1], 0 ];
  }
  const par = {
    spine: "pelvis",
    chest: "spine",
    breath: "chest",
    neck: "chest",
    head: "neck",
    R_shoulder: "chest",
    L_shoulder: "chest",
    R_elbow: "R_shoulder",
    L_elbow: "L_shoulder",
    R_wrist: "R_elbow",
    L_wrist: "L_elbow",
    R_hip: "pelvis",
    L_hip: "pelvis",
    R_knee: "R_hip",
    L_knee: "L_hip",
    R_ankle: "R_knee",
    L_ankle: "L_knee"
  }, M = {};
  for (const b of BONES) {
    const up = par[b] ? M[par[b]] : ID;
    let m = up;
    for (const [ax, a] of P[b] || []) m = mul(m, about(J[b], ax, a));
    M[b] = m;
  }
  return BONES.map(b => M[b]);
}

export function skinTo(pos, W, M, inverse = false) {
  const n = pos.length / 3, O = new Float64Array(pos.length);
  for (let i = 0; i < n; i++) {
    const m = new Float64Array(12);
    let t = 0;
    for (let b = 0; b < NB; b++) {
      const w = W[i * NB + b];
      if (!w) continue;
      t += w;
      for (let k = 0; k < 12; k++) m[k] += w * M[b][k];
    }
    for (let k = 0; k < 12; k++) m[k] /= t || 1;
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (!inverse) {
      O[i * 3] = m[0] * x + m[1] * y + m[2] * z + m[3];
      O[i * 3 + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
      O[i * 3 + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
    } else {
      const px = x - m[3], py = y - m[7], pz = z - m[11], a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], k = m[10], D = a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g);
      O[i * 3] = ((e * k - f * h) * px + (c * h - b * k) * py + (b * f - c * e) * pz) / D;
      O[i * 3 + 1] = ((f * g - d * k) * px + (a * k - c * g) * py + (c * d - a * f) * pz) / D;
      O[i * 3 + 2] = ((d * h - e * g) * px + (b * g - a * h) * py + (a * e - b * d) * pz) / D;
    }
  }
  return O;
}

// from the sculpting stance to the skeleton's own rest (arms straight down)
export const toRest = A => pose(A, {
  R_shoulder: [ [ [ 0, 0, 1 ], -A_POSE ] ],
  L_shoulder: [ [ [ 0, 0, 1 ], A_POSE ] ]
});
