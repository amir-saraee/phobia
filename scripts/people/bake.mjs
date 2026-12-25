// Soft shading, seams, weave coordinates, bone weights; then back from the sculpting stance to the skeleton's rest, and out as a glTF binary.
import fs from "node:fs";

import * as L from "./lib.mjs";

import { gridded } from "./people.mjs";

import { weights, skinTo, toRest, pose, BONES, NB } from "./weights.mjs";

import { shoe } from "./wear.mjs";

import { SLOT, cache } from "./person.mjs";

import { hoodForm } from "./blouson.mjs";

const {clamp: clamp, ell: ell} = L;

export function shade(type, R, {rays: rays = 36} = {}) {
  const {A: A, F: F, P: P, T: T, out: out, SL: SL, top: top} = R, {K: K} = A;
  // cloth is a thin shell round a slightly slimmer body, so a sleeve, a hem or a collar shades what goes into it and nothing else
    const solid = cache("solid" + type + top, () => {
    const hood = top === "hoodie" ? hoodForm(A, type) : null;
    const wide = top === "tee" ? .36 : .47, tf = L.sheetField(T.m, [ -wide, .84, -.18, wide, 1.44, .18 ], .005, T.form), pf = L.sheetField(P.m, [ -.22, .05, -.16, .22, 1, .16 ], .005, P.form), s0 = SL, shell = d => Math.abs(d) - .0032;
    const f = (X, y, z) => {
      const x = Math.abs(X), s = A.armAt(x, y, z)[0];
      let d = 9;
      if (y > .845 && y < 1.44 && !(s > s0 + .004 && A.arm(x, y, z) < .03)) d = Math.min(d, shell(tf(X, y, z)));
      if (y > (R.hem || .055) && y < .99) d = Math.min(d, shell(pf(X, y, z)));
      d = Math.min(d, A.trunk(x, y, z) + .006);
      if (y < .9 && y > .12) d = Math.min(d, A.leg(x, y, z) + .005);
      if (x > .05 && y > .7) d = Math.min(d, A.arm(x, y, z) + .002);
      if (y < .2) d = Math.min(d, R.bare ? R.bare(x, y, z) + .001 : shoe(x, y, z, K.hx) + .001);
      if (y > 1.3) {
        d = Math.min(d, A.neck(x, y, z) + .003);
        d = Math.min(d, ell(x, y - 1.578, z - .006, .071, .115, .092));
      }
      if (hood && y > 1.21 && x < .18) d = Math.min(d, hood(X, y, z) + 4e-4);
      return Math.min(d, y + 5e-4);
    };
    return gridded(f, [ -.44, -.02, -.2, .44, 1.72, .22 ], .005);
  });
  for (const m of out) {
    const n = m.pos.length / 3;
    if (!m.ao) {
      const a = L.occlusion(m.pos, m.nor, solid, {
        rays: rays,
        reach: .15,
        bias: .007
      });
      const nb = L.neighbours(n, m.tri);
      for (let s = 0; s < 1; s++) {
        const q = Float32Array.from(a);
        for (let i = 0; i < n; i++) {
          let v = 0;
          for (const j of nb[i]) v += q[j];
          if (nb[i].length) a[i] = q[i] * .6 + v / nb[i].length * .4;
        }
      }
      if (m.name === "neckband" || m.name === "cuffR" || m.name === "cuffL" || m.name === "hemrib") for (let i = 0; i < n; i++) a[i] = Math.max(a[i], .68);
      // (Shaded with the arms a little out: raised, an armpit is not a hole.)
      const pits = new Float64Array(n);
      if (m.kind === "top") for (let i = 0; i < n; i++) {
        const x = Math.abs(m.pos[i * 3]), y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
        if (y < .98 || x < .06) continue;
        const [s, u] = A.armAt(x, y, z), k = A.trunk(x, y, z) - A.arm(x, y, z), pit = L.smooth(.0, .05, s) * L.smooth(.36, .28, s) * L.smooth(.02, -.02, u) * L.smooth(-.15, -.09, k);
        a[i] = Math.max(a[i], .74 * pit);
        pits[i] = pit;
      }
      for (let r = 0; r < 14; r++) {
        const q = Float32Array.from(a);
        for (let i = 0; i < n; i++) {
          if (!pits[i] || !nb[i].length) continue;
          let v = 0;
          for (const j of nb[i]) v += q[j];
          a[i] = q[i] + (v / nb[i].length - q[i]) * .6 * pits[i];
        }
      }
      m.ao = a;
      m.pits = pits;
    }
    if (!m.W) m.W = weights(A, m.kind, m.pos, m.kind === "top" || m.kind === "pants" ? L.neighbours(n, m.tri) : null, m.kind === "top" ? 3 : m.kind === "pants" ? 2 : 0, {
      sleeves: true,
      tri: m.tri
    });
    if (m.kind === "top" && m.pits) openPits(A, m);
  }
  return R;
}

// The cloth in an armpit is folded away until the arm goes forward or back, and
// then it is spread out between the sleeve and the ribs, facing sideways. It is
// seen in no other pose, so it gets the direction it has in those.
function openPits(A, m) {
  const n = m.pos.length / 3, arm = [ "R_shoulder", "R_elbow", "L_shoulder", "L_elbow" ].map(b => BONES.indexOf(b)), sum = new Float64Array(n * 3);
  for (const a of [ -1.25, -.7, .7, 1.1 ]) {
    const M = pose(A, {
      R_shoulder: [ [ [ 1, 0, 0 ], a ] ],
      L_shoulder: [ [ [ 1, 0, 0 ], a ] ]
    }), turn = M.map(q => q.map((v, k) => k % 4 === 3 ? 0 : v)), N = skinTo(L.meshNormals(skinTo(m.pos, m.W, M), m.tri), m.W, turn, true);
    for (let i = 0; i < n; i++) {
      const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
      for (let k = 0; k < 3; k++) sum[i * 3 + k] += N[i * 3 + k] / l;
    }
  }
  const nor = Float64Array.from(m.nor), mine = [];
  for (let i = 0; i < n; i++) {
    const w = arm.reduce((a, b) => a + m.W[i * NB + b], 0), k = m.pits[i] * L.smooth(.01, .1, w) * L.smooth(1, .9, w);
    if (!k) continue;
    sum[i * 3] += Math.sign(m.pos[i * 3]) * 1.5;
    const l = Math.hypot(sum[i * 3], sum[i * 3 + 1], sum[i * 3 + 2]) || 1, q = [ 0, 1, 2 ].map(c => L.mix(m.nor[i * 3 + c], sum[i * 3 + c] / l, k)), h = Math.hypot(...q);
    if (h > .05) for (let c = 0; c < 3; c++) nor[i * 3 + c] = q[c] / h;
    mine.push(i);
  }
  const nb = L.neighbours(n, m.tri);
  for (let r = 0; r < 4; r++) {
    const was = Float64Array.from(nor);
    for (const i of mine) {
      const q = [ 0, 1, 2 ].map(c => nb[i].reduce((a, j) => a + was[j * 3 + c], was[i * 3 + c])), h = Math.hypot(...q);
      if (h > .05) for (let c = 0; c < 3; c++) nor[i * 3 + c] = q[c] / h;
    }
  }
  m.nor = nor;
}

// A short sleeve is wide enough to look up into, and so is the hem over a raised
// thigh: both get an inside. Made of the finished cloth, bone weights and all,
// so the two never come apart.
export function lineTee(A, m, gap = .0022) {
  const n = m.pos.length / 3, arm = [ "R_shoulder", "R_elbow", "L_shoulder", "L_elbow" ].map(b => BONES.indexOf(b)), at = new Map, pos = Array.from(m.pos), nor = Array.from(m.nor), ao = Array.from(m.ao), W = Array.from(m.W), tri = Array.from(m.tri);
  const held = i => arm.reduce((a, b) => a + m.W[i * NB + b], 0);
  let low = 9, end = 0;
  for (let i = 0; i < n; i++) {
    low = Math.min(low, m.pos[i * 3 + 1]);
    if (held(i) > .9) end = Math.max(end, A.armAt(Math.abs(m.pos[i * 3]), m.pos[i * 3 + 1], m.pos[i * 3 + 2])[0]);
  }
  // (1: cloth that faces out, -1: what is turned in at an edge, 0: neither hem nor sleeve)
  const side = i => {
    const q = i * 3, X = m.pos[q], z = m.pos[q + 2];
    if (m.pos[q + 1] < low + .075) return m.nor[q] * X + m.nor[q + 2] * z > .02 * Math.hypot(X, z) ? 1 : -1;
    if (held(i) < .55) return 0;
    const [s, u, v] = A.armAt(Math.abs(X), m.pos[q + 1], z), nx = m.nor[q] * Math.sign(X);
    if (s < .05) return 0;
    if ((nx * -A.K.dir[1] + m.nor[q + 1] * A.K.dir[0]) * u + m.nor[q + 2] * v > -.2 * Math.hypot(u, v)) return 1;
    return s > end - .045 ? -1 : 0;      // (further up it is the ribs that face the arm)
  }, ok = i => side(i) > 0, own = i => {
    if (!at.has(i)) {
      at.set(i, pos.length / 3);
      for (let k = 0; k < 3; k++) pos.push(m.pos[i * 3 + k] - m.nor[i * 3 + k] * gap);
      for (let k = 0; k < 3; k++) nor.push(-m.nor[i * 3 + k]);
      for (let b = 0; b < NB; b++) W.push(m.W[i * NB + b]);
      ao.push(.5);
    }
    return at.get(i);
  };
  for (let i = 0; i < n; i++) if (side(i) < 0) ao[i] = .5;
  for (let t = 0; t < m.tri.length; t += 3) {
    const [a, b, c] = [ m.tri[t], m.tri[t + 1], m.tri[t + 2] ];
    if (ok(a) && ok(b) && ok(c)) tri.push(own(a), own(c), own(b));
  }
  return {
    ...m,
    pos: Float64Array.from(pos),
    nor: Float64Array.from(nor),
    ao: Float32Array.from(ao),
    W: Float64Array.from(W),
    tri: Uint32Array.from(tri)
  };
}

// weave: a tile every 12 cm round the body and down it, split where the pattern would run backwards
export function toRestPose(A, m) {
  const M = toRest(A), pos = skinTo(m.pos, m.W, M), n = m.pos.length / 3, nor = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, z = 0;
    for (let b = 0; b < NB; b++) {
      const w = m.W[i * NB + b];
      if (!w) continue;
      const q = M[b], a = m.nor[i * 3], c = m.nor[i * 3 + 1], d = m.nor[i * 3 + 2];
      x += w * (q[0] * a + q[1] * c + q[2] * d);
      y += w * (q[4] * a + q[5] * c + q[6] * d);
      z += w * (q[8] * a + q[9] * c + q[10] * d);
    }
    const l = Math.hypot(x, y, z) || 1;
    nor[i * 3] = x / l;
    nor[i * 3 + 1] = y / l;
    nor[i * 3 + 2] = z / l;
  }
  return {
    ...m,
    pos: pos,
    nor: nor
  };
}

export function weave(m) {
  if (m.nail) return {
    ...m,
    uv: null
  };
  const n = m.pos.length / 3, ang = new Float64Array(n), rad = m.kind === "shoe" ? .05 : .12, side = m.kind === "arm" ? Math.sign(m.pos[0]) : 0;
  for (let i = 0; i < n; i++) {
    let cx = 0;
    const x = m.pos[i * 3], z = m.pos[i * 3 + 2];
    if (m.kind === "arm") cx = m.cx || 0; else if (m.kind === "pants" || m.kind === "shoe") cx = Math.sign(x) * .11;
    ang[i] = Math.atan2(x - cx, z);
  }
  const pos = [], nor = [], uv = [], ao = [], seam = [], W = [], tri = [], map = new Map;
  const reps = m.kind === "arm" ? 2 : m.kind === "shoe" ? 3 : m.kind === "pants" ? 4 : 8;
  const get = (v, w) => {
    const k = v * 3 + w;
    let i = map.get(k);
    if (i === undefined) {
      i = pos.length / 3;
      map.set(k, i);
      pos.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]);
      nor.push(m.nor[v * 3], m.nor[v * 3 + 1], m.nor[v * 3 + 2]);
      uv.push((ang[v] / 6.283185 + .5 + w) * reps, m.pos[v * 3 + 1] / rad);
      ao.push(m.ao[v]);
      seam.push(m.seam ? m.seam[v * 2] : 0, m.seam ? m.seam[v * 2 + 1] : 0);
      for (let b = 0; b < NB; b++) W.push(m.W[v * NB + b]);
    }
    return i;
  };
  for (let t = 0; t < m.tri.length; t += 3) {
    const v = [ m.tri[t], m.tri[t + 1], m.tri[t + 2] ], a = v.map(i => ang[i]), hi = Math.max(...a), far = hi - Math.min(...a) > Math.PI;
    for (let k = 0; k < 3; k++) tri.push(get(v[k], far && a[k] < 0 ? 1 : 0));
  }
  return {
    ...m,
    pos: Float64Array.from(pos),
    nor: Float64Array.from(nor),
    uv: uv,
    ao: Float32Array.from(ao),
    seam: seam,
    W: Float64Array.from(W),
    tri: Uint32Array.from(tri)
  };
}

// ---- glTF ----
const NAMES = [ "skin", "shirt", "trousers", "shoe", "trim", "sole" ];

export function glb(A, parts, h, extras = {}) {
  const bin = [], views = [], acc = [];
  let off = 0;
  const put = (arr, type, comp, target, minmax, norm) => {
    const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    while (off % 4) {
      bin.push(Buffer.alloc(1));
      off++;
    }
    views.push({
      buffer: 0,
      byteOffset: off,
      byteLength: b.length,
      ...target ? {
        target: target
      } : {}
    });
    const c = {
      SCALAR: 1,
      VEC2: 2,
      VEC3: 3,
      VEC4: 4,
      MAT4: 16
    }[type], a = {
      bufferView: views.length - 1,
      componentType: comp,
      count: arr.length / c,
      type: type
    };
    if (norm) a.normalized = true;
    if (minmax) {
      a.min = [];
      a.max = [];
      for (let k = 0; k < c; k++) {
        let lo = 1e9, hi = -1e9;
        for (let i = k; i < arr.length; i += c) {
          lo = Math.min(lo, arr[i]);
          hi = Math.max(hi, arr[i]);
        }
        a.min.push(lo);
        a.max.push(hi);
      }
    }
    acc.push(a);
    bin.push(b);
    off += b.length;
    return acc.length - 1;
  };
  const {K: K} = A, J = {
    pelvis: [ 0, K.pelvisY, 0 ],
    spine: [ 0, K.waistY, 0 ],
    chest: [ 0, K.chestY, 0 ],
    breath: [ 0, K.chestY, 0 ],
    neck: [ 0, K.neckY, 0 ],
    head: [ 0, K.headY, 0 ]
  };
  for (const [S, s] of [ [ "R", 1 ], [ "L", -1 ] ]) {
    J[S + "_shoulder"] = [ K.S[0] * s, K.S[1], 0 ];
    J[S + "_elbow"] = [ K.S[0] * s, K.S[1] - K.U, 0 ];
    J[S + "_wrist"] = [ K.S[0] * s, K.S[1] - K.U - K.F, 0 ];
    J[S + "_hip"] = [ K.hx * s, K.hip[1], 0 ];
    J[S + "_knee"] = [ K.hx * s, K.knee[1], 0 ];
    J[S + "_ankle"] = [ K.hx * s, K.ankle[1], 0 ];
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
  };
  const nodes = BONES.map(b => {
    const p = J[b], q = par[b] ? J[par[b]] : [ 0, 0, 0 ];
    const c = BONES.map((x, i) => par[x] === b ? i : -1).filter(i => i >= 0);
    return {
      name: b,
      translation: p.map((v, i) => +((v - q[i]) * h).toFixed(6)),
      ...c.length ? {
        children: c
      } : {}
    };
  });
  const ibm = new Float32Array(NB * 16);
  BONES.forEach((b, i) => {
    const p = J[b];
    ibm.set([ 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0] * h, -p[1] * h, -p[2] * h, 1 ], i * 16);
  });
  const groups = new Map;
  for (const m of parts) {
    const k = m.mesh || "body";
    if (!groups.has(k)) groups.set(k, new Map);
    const g = groups.get(k);
    if (!g.has(m.slot)) g.set(m.slot, []);
    g.get(m.slot).push(m);
  }
  const mats = NAMES.map((name, i) => ({
    name: name,
    pbrMetallicRoughness: {
      baseColorFactor: [ [ .78, .6, .47, 1 ], [ .25, .56, .54, 1 ], [ .18, .23, .32, 1 ], [ .9, .88, .85, 1 ], [ .18, .48, .46, 1 ], [ .79, .77, .73, 1 ] ][i],
      metallicFactor: 0,
      roughnessFactor: .9
    }
  }));
  const meshes = [], scene = [ 0 ];
  for (const [k, g] of groups) {
    const prims = [];
    for (const [slot, ms] of [ ...g ].sort((a, b) => a[0] - b[0])) {
      let n = 0, t = 0;
      for (const m of ms) {
        n += m.pos.length / 3;
        t += m.tri.length;
      }
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Uint8Array(n * 4), JI = new Uint8Array(n * 4), WW = new Uint8Array(n * 4), I = n > 65535 ? new Uint32Array(t) : new Uint16Array(t);
      let o = 0, q = 0;
      for (const m of ms) {
        const c = m.pos.length / 3;
        for (let i = 0; i < c; i++) {
          for (let d = 0; d < 3; d++) {
            P[(o + i) * 3 + d] = m.pos[i * 3 + d] * h;
            N[(o + i) * 3 + d] = m.nor[i * 3 + d];
          }
          U[(o + i) * 2] = m.uv ? m.uv[i * 2] : 0;
          U[(o + i) * 2 + 1] = m.uv ? m.uv[i * 2 + 1] : 0;
          C[(o + i) * 4] = Math.round(255 * (1 - clamp(m.ao[i])));
          C[(o + i) * 4 + 1] = Math.round(255 * clamp(m.nail ? m.nail[i * 2] / 4 + .5 : (m.seam ? m.seam[i * 2] : 0) / .05 + .5));
          C[(o + i) * 4 + 2] = Math.round(255 * clamp(m.nail ? m.nail[i * 2 + 1] / 4 + .5 : m.seam ? m.seam[i * 2 + 1] : 0));
          C[(o + i) * 4 + 3] = m.kn ? Math.round(255 * m.kn[i]) : 255;
          const w = [ ...Array(NB).keys() ].map(b => [ m.W[i * NB + b], b ]).sort((x, y) => y[0] - x[0]).slice(0, 4), s = w.reduce((x, y) => x + y[0], 0) || 1;
          let left = 255;
          for (let d = 0; d < 4; d++) {
            const v = d === 3 ? left : Math.min(left, Math.round(w[d][0] / s * 255));
            JI[(o + i) * 4 + d] = v ? w[d][1] : 0;
            WW[(o + i) * 4 + d] = v;
            left -= v;
          }
          if (left > 0) WW[(o + i) * 4] += left;
        }
        for (const v of m.tri) I[q++] = v + o;
        o += c;
      }
      prims.push({
        attributes: {
          POSITION: put(P, "VEC3", 5126, 34962, true),
          NORMAL: put(N, "VEC3", 5126, 34962),
          TEXCOORD_0: put(U, "VEC2", 5126, 34962),
          COLOR_0: put(C, "VEC4", 5121, 34962, false, true),
          JOINTS_0: put(JI, "VEC4", 5121, 34962),
          WEIGHTS_0: put(WW, "VEC4", 5121, 34962, false, true)
        },
        indices: put(I, "SCALAR", n > 65535 ? 5125 : 5123, 34963),
        material: slot
      });
    }
    meshes.push({
      name: k,
      primitives: prims
    });
    nodes.push({
      name: k,
      mesh: meshes.length - 1,
      skin: 0
    });
    scene.push(nodes.length - 1);
  }
  const im = put(ibm, "MAT4", 5126);
  const json = {
    asset: {
      version: "2.0",
      generator: "lanternwalk scripts/people"
    },
    scene: 0,
    scenes: [ {
      nodes: scene
    } ],
    nodes: nodes,
    meshes: meshes,
    materials: mats,
    skins: [ {
      joints: BONES.map((_, i) => i),
      inverseBindMatrices: im,
      skeleton: 0
    } ],
    accessors: acc,
    bufferViews: views,
    buffers: [ {
      byteLength: 0
    } ],
    ...Object.keys(extras).length ? {
      extras: extras
    } : {}
  };
  while (off % 4) {
    bin.push(Buffer.alloc(1));
    off++;
  }
  json.buffers[0].byteLength = off;
  let js = Buffer.from(JSON.stringify(json));
  while (js.length % 4) js = Buffer.concat([ js, Buffer.from(" ") ]);
  const H = Buffer.alloc(12), a = Buffer.alloc(8), b = Buffer.alloc(8);
  H.write("glTF", 0);
  H.writeUInt32LE(2, 4);
  H.writeUInt32LE(28 + js.length + off, 8);
  a.writeUInt32LE(js.length, 0);
  a.writeUInt32LE(1313821514, 4);
  b.writeUInt32LE(off, 0);
  b.writeUInt32LE(5130562, 4);
  return Buffer.concat([ H, a, js, b, ...bin ]);
}
