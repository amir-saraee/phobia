// The hand on its own joints: node hands.mjs <outdir>. Drawn as a right-hand model with the thumb toward +x; the game mirrors it for the other side.
import fs from "node:fs";

import { OUT, pack } from "./pack.mjs";

import * as L from "./lib.mjs";

import { handSculpt, SPEC, THUMB } from "./hand.mjs";

const {clamp: clamp, smooth: smooth, smax: smax} = L, dir = process.argv[2] || OUT, hd = handSculpt(), {org: org, mats: mats} = hd;

// it stops just past the wrist, inside the sleeve of skin the forearm brings: a longer stub would poke out when the wrist bends
const whole = hd.sdf;

hd.sdf = (x, y, z) => smax(whole(x, y, z), y - .0085, .005);

export const JOINTS = [ "hand", ...[ "index", "middle", "ring", "little" ].flatMap(n => [ 1, 2, 3 ].map(k => n + k)), "thumb0", "thumb1", "thumb2" ];

const inv = (m, p) => {
  const x = p[0] - m[3], y = p[1] - m[7], z = p[2] - m[11];
  return [ m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z ];
};

// where a point is on its fingertip, unrolled round the finger: (0,0) the middle of the nail, 1 its edge
const NAIL = [ ...SPEC.map((f, i) => ({
  m: mats[3 + i * 3],
  y: -(f.len[2] - .0062),
  h: .0054,
  r: .0056
})), {
  m: mats[15],
  y: -(THUMB.len[2] - .0074),
  h: .0060,
  r: .0060
} ];

const TIP = [ 3, 6, 9, 12, 15 ];

const nailAt = (x, y, z, W) => {
  let b = 0;
  for (let i = 1; i < 5; i++) if (W[TIP[i]] > W[TIP[b]]) b = i;
  if (W[TIP[b]] < .45) return [ 1.98, 1.98 ];
  const n = NAIL[b], q = inv(n.m, [ x, y, z ]);
  return [ clamp(Math.atan2(q[0], q[2]) / .98, -1.98, 1.98), clamp((n.y - q[1]) / n.h, -1.98, 1.98) ];
};

// joints: the skin over them is a little redder
const JN = [];

SPEC.forEach((f, i) => {
  for (let s = 0; s < 3; s++) JN.push([ org[1 + i * 3 + s], s ? .0052 : .0078, s ? 1 : .8 ]);
});

JN.push([ org[15], .0062, 1 ], [ org[14], .0085, .6 ]);

const knuckle = (x, y, z) => {
  let k = 0;
  for (const [o, r, a] of JN) k = Math.max(k, a * smooth(1.7, .5, Math.hypot(x - o[0], y - o[1], z - o[2]) / r));
  for (let i = 0; i < 5; i++) {
    const e = hd.end(TIP[i], i === 4 ? THUMB.len[2] - .004 : SPEC[i].len[2] - .004);
    k = Math.max(k, .75 * smooth(1.6, .5, Math.hypot(x - e[0], y - e[1], z - e[2]) / .0072));
  }
  return k;
};

const fine = L.surfaceNets(hd.sdf, [ -.052, -.136, -.05, .068, .042, .048 ], .00125);

L.settle(fine, hd.sdf, 2, 3e-4);

const tight = (x, y, z) => y < -.055 || x > .024 ? 1 : y > .004 ? .42 : .72;

function finish(target, name) {
  const m = L.simplify(fine, target, {
    size: .35,
    dens: tight
  });
  L.settle(m, hd.sdf, 2, 3e-4);
  L.flips(m);
  const n = m.pos.length / 3, nor = L.fieldNormals(m, whole, 6e-4), ao = L.occlusion(m.pos, nor, hd.sdf, {
    rays: 40,
    reach: .03,
    bias: .0012
  }), W = new Float64Array(n * 16), nail = new Float32Array(n * 2), kn = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = [ m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2] ], w = hd.weigh(...p);
    W.set(w, i * 16);
    const q = nailAt(...p, w);
    nail[i * 2] = q[0];
    nail[i * 2 + 1] = q[1];
    kn[i] = knuckle(...p);
  }
  return {
    pos: m.pos,
    tri: m.tri,
    nor: nor,
    ao: ao,
    W: W,
    nail: nail,
    kn: kn,
    name: name
  };
}

function glb(m) {
  const bin = [], views = [], acc = [];
  let off = 0;
  const put = (arr, type, comp, target, mm, norm) => {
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
    if (mm) {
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
  const n = m.pos.length / 3, C = new Uint8Array(n * 4), J = new Uint8Array(n * 4), WW = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    C[i * 4] = Math.round(255 * clamp(1 - m.ao[i]));
    C[i * 4 + 1] = Math.round(255 * clamp(m.nail[i * 2] / 4 + .5));
    C[i * 4 + 2] = Math.round(255 * clamp(m.nail[i * 2 + 1] / 4 + .5));
    C[i * 4 + 3] = Math.round(255 * .88 * (1 - clamp(m.kn[i])));
    const w = [ ...Array(16).keys() ].map(b => [ m.W[i * 16 + b], b ]).sort((a, b) => b[0] - a[0]).slice(0, 4), s = w.reduce((a, q) => a + q[0], 0) || 1;
    let left = 255;
    for (let d = 3; d > 0; d--) {
      const v = Math.round(255 * w[d][0] / s);
      WW[i * 4 + d] = v;
      J[i * 4 + d] = v ? w[d][1] : 0;
      left -= v;
    }
    WW[i * 4] = left;
    J[i * 4] = w[0][1];
  }
  const at = {
    POSITION: put(Float32Array.from(m.pos), "VEC3", 5126, 34962, true),
    NORMAL: put(Float32Array.from(m.nor), "VEC3", 5126, 34962),
    COLOR_0: put(C, "VEC4", 5121, 34962, false, true),
    JOINTS_0: put(J, "VEC4", 5121, 34962),
    WEIGHTS_0: put(WW, "VEC4", 5121, 34962, false, true)
  }, idx = put(Uint16Array.from(m.tri), "SCALAR", 5123, 34963);
  // joints as nodes: local = parent^-1 * own (column major, as glTF wants)
    const par = [ -1, 0, 1, 2, 0, 4, 5, 0, 7, 8, 0, 10, 11, 0, 13, 14 ], full = mats.map(a => [ a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], 0, 0, 0, 1 ]), rinv = a => {
    const o = new Array(16).fill(0);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) o[r * 4 + c] = a[c * 4 + r];
      o[r * 4 + 3] = -(a[r] * a[3] + a[4 + r] * a[7] + a[8 + r] * a[11]);
    }
    o[15] = 1;
    return o;
  }, mul = (a, b) => {
    const o = new Array(16).fill(0);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[r * 4 + c] += a[r * 4 + k] * b[k * 4 + c];
    return o;
  }, col = a => [ 0, 1, 2, 3 ].flatMap(c => [ 0, 1, 2, 3 ].map(r => a[r * 4 + c]));
  const nodes = JOINTS.map((name, i) => {
    const c = par.map((p, j) => p === i ? j : -1).filter(j => j >= 0), l = par[i] < 0 ? full[i] : mul(rinv(full[par[i]]), full[i]);
    return {
      name: name,
      matrix: col(l).map(v => +v.toFixed(7)),
      ...c.length ? {
        children: c
      } : {}
    };
  });
  const ibm = new Float32Array(16 * 16);
  full.forEach((a, i) => ibm.set(col(rinv(a)), i * 16));
  nodes.push({
    name: "skin",
    mesh: 0,
    skin: 0
  });
  const im = put(ibm, "MAT4", 5126), json = {
    asset: {
      version: "2.0",
      generator: "lanternwalk scripts/people"
    },
    scene: 0,
    scenes: [ {
      nodes: [ 0, 16 ]
    } ],
    nodes: nodes,
    meshes: [ {
      name: "hand",
      primitives: [ {
        attributes: at,
        indices: idx,
        material: 0
      } ]
    } ],
    materials: [ {
      name: "skin",
      pbrMetallicRoughness: {
        baseColorFactor: [ .78, .6, .47, 1 ],
        metallicFactor: 0,
        roughnessFactor: .9
      }
    } ],
    skins: [ {
      joints: JOINTS.map((_, i) => i),
      inverseBindMatrices: im,
      skeleton: 0
    } ],
    accessors: acc,
    bufferViews: views,
    buffers: [ {
      byteLength: 0
    } ]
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

fs.mkdirSync(dir, {
  recursive: true
});

for (const [lod, t] of [ [ "hi", 4400 ] ]) {
  const m = finish(t, lod);
  pack(glb(m), dir + "/hand.glb");
  console.log("hand", m.tri.length / 3, "tris", m.pos.length / 3, "verts", (fs.statSync(dir + "/hand.glb").size / 1024).toFixed(0) + " KB");
}
