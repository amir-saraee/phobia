// Where things are sewn. The sheet is cut along every stitched line and a finger's breadth either side of it, so the line runs
// along edges and comes out clean however big the triangles around it are.
import * as L from "./lib.mjs";

import { POUCH, WELT } from "./blouson.mjs";

const {clamp: clamp, mix: mix, smooth: smooth} = L;

export const BAND = .011;

// how far a point is from a loop of points (the edge of a hem, as it hangs)
export const toLoops = loops => (x, y, z) => {
  let best = 1;
  for (const P of loops) for (let i = 0, n = P.length; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz || 1e-12)), d = (px - ux * t) ** 2 + (py - uy * t) ** 2 + (pz - uz * t) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
};

// outward distance to a convex outline given anticlockwise
export const outline = P => (x, y) => {
  let d = -9;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ux = b[0] - a[0], uy = b[1] - a[1];
    d = Math.max(d, ((x - a[0]) * uy - (y - a[1]) * ux) / Math.hypot(ux, uy));
  }
  return d;
};

// lines: [{d(x,y,z), v(x,y,z)}], the more important first: a lesser one stops short of it
export function sew(m, lines) {
  const pos = Array.from(m.pos), nor = Array.from(m.nor), n0 = pos.length / 3, outer = m.outer ?? n0, S = new Array(n0).fill(0), Z = new Array(n0).fill(0), near = new Array(n0).fill(1);
  let T = Array.from(m.tri);
  for (const line of lines) {
    let n = pos.length / 3;
    const D = new Array(n), V = new Array(n);
    for (let i = 0; i < n; i++) {
      const p = [ pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2] ];
      V[i] = i < n0 && i >= outer ? 0 : clamp(line.v(...p, i)) * near[i];
      D[i] = V[i] > 0 ? line.d(...p) : 9;
    }
    // a point just beside the line may be out of sight itself: it still needs to know how far it is
        for (let i = 0; i < n; i++) if (D[i] === 9) D[i] = line.d(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    for (const c of [ 0, BAND, -BAND ]) {
      const E = new Map, N = pos.length / 3, cut = (a, b) => {
        const k = a < b ? a * 4194304 + b : b * 4194304 + a;
        let v = E.get(k);
        if (v !== undefined) return v;
        v = -1;
        const da = D[a] - c, db = D[b] - c;
        if (da * db < 0 && Math.max(V[a], V[b]) > .02 && Math.abs(da - db) < .12) {
          const t = da / (da - db);
          if (t < .05 && Math.abs(da) < .0012) {
            D[a] = c;
          } else if (t > .95 && Math.abs(db) < .0012) {
            D[b] = c;
          } else {
            v = pos.length / 3;
            for (let k2 = 0; k2 < 3; k2++) pos.push(mix(pos[a * 3 + k2], pos[b * 3 + k2], t));
            const q = [ 0, 1, 2 ].map(k2 => mix(nor[a * 3 + k2], nor[b * 3 + k2], t)), l = Math.hypot(...q) || 1;
            nor.push(q[0] / l, q[1] / l, q[2] / l);
            D.push(c);
            V.push(mix(V[a], V[b], t));
            S.push(mix(S[a], S[b], t));
            Z.push(mix(Z[a], Z[b], t));
            near.push(mix(near[a], near[b], t));
          }
        }
        E.set(k, v);
        return v;
      };
      const O = [], d2 = (a, b) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
      // (which points were moved onto the line has to be settled before any triangle is divided)
            for (let r = 0; r < 2; r++) {
        for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) {
          const a = T[i + k], b = T[i + (k + 1) % 3], da = D[a] - c, db = D[b] - c;
          if (da * db < 0 && Math.max(V[a], V[b]) > .02 && Math.abs(da - db) < .12) {
            const t = da / (da - db);
            if (t < .05 && Math.abs(da) < .0012) D[a] = c; else if (t > .95 && Math.abs(db) < .0012) D[b] = c;
          }
        }
      }
      for (let i = 0; i < T.length; i += 3) {
        const a = T[i], b = T[i + 1], d = T[i + 2], x = cut(a, b), y = cut(b, d), z = cut(d, a), k = (x >= 0) + (y >= 0) + (z >= 0);
        if (!k) {
          O.push(a, b, d);
          continue;
        }
        const two = (A, B, C, m1, m2) => {
          O.push(m1, B, m2);
          if (d2(A, m2) < d2(m1, C)) O.push(A, m1, m2, A, m2, C); else O.push(A, m1, C, m1, m2, C);
        };
        if (k === 1) {
          if (x >= 0) O.push(a, x, d, x, b, d); else if (y >= 0) O.push(b, y, a, y, d, a); else O.push(d, z, b, z, a, b);
        } else if (k === 2) {
          if (z < 0) two(a, b, d, x, y); else if (x < 0) two(b, d, a, y, z); else two(d, a, b, z, x);
        } else O.push(a, b, d);
      }
      T = O;
    }
    n = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const a = Math.abs(D[i]);
      if (V[i] > .02 && a < BAND + 1e-5) {
        const z = V[i] * (1 - a / BAND);
        if (z >= Z[i] || Z[i] === 0) {
          Z[i] = z;
          S[i] = D[i];
        }
      }
      if (V[i] > .02) near[i] = Math.min(near[i], mix(1, smooth(.9 * BAND, 1.9 * BAND, a), V[i]));
    }
  }
  const seam = new Float32Array(pos.length / 3 * 2);
  for (let i = 0; i < seam.length / 2; i++) {
    seam[i * 2] = S[i];
    seam[i * 2 + 1] = Z[i];
  }
  return {
    ...m,
    pos: Float64Array.from(pos),
    nor: Float64Array.from(nor),
    tri: Uint32Array.from(T),
    seam: seam,
    outer: undefined
  };
}

// which points of a sheet lie within `far` of these loops, measured along the cloth
function along(m, loops, far) {
  const P = m.pos, n = P.length / 3, nb = L.neighbours(n, m.tri), to = toLoops(loops), D = new Float64Array(n).fill(9), todo = [];
  for (let i = 0; i < n; i++) if (to(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) < .001) {
    D[i] = 0;
    todo.push(i);
  }
  for (let q = 0; q < todo.length; q++) for (const j of nb[todo[q]]) {
    const i = todo[q], d = D[i] + Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
    if (d < D[j] - 1e-6 && d < far) {
      D[j] = d;
      todo.push(j);
    }
  }
  return D;
}

// ---- which lines a garment has ----
export function lines(A, F, m, edges, style = "tee") {
  const {K: K} = A, hem = toLoops(edges || []);
  if (m.name === "trousers" && (style === "shorts" || style === "rolled")) {
    const cz = y => mix(A.cZ(clamp(y, .05, .88)), -.006, smooth(.7, .86, y)), mid = y => K.hx + A.cX(clamp(y, .05, .88)), rx = y => A.lX(clamp(y, .05, .88)), pk = outline([ [ -.058, .048 ], [ -.052, -.04 ], [ 0, -.058 ], [ .052, -.04 ], [ .058, .048 ] ]);
    return [ ...style === "shorts" ? [ {
      d: (x, y, z) => y < .72 ? hem(x, y, z) - .02 : 9,
      v: (x, y) => y < .66 ? 1 : 0
    } ] : [], {
      d: (x, y, z) => -pk(Math.abs(x) - (K.hx - .022), y - .838),
      v: (x, y, z) => z < -.02 && y > .74 ? 1 : 0
    }, {
      d: x => x,
      v: (x, y, z) => y > .7 ? smooth(.05, .02, Math.abs(x)) : 0
    }, {
      d: (x, y, z) => z - cz(y),
      v: (x, y, z) => smooth(.3, .62, (Math.abs(x) - mid(y)) / rx(y) + smooth(.72, .86, y) * .6)
    } ];
  }
  if (m.name === "trousers") {
    const mid = y => K.hx + A.cX(clamp(y, .05, .88)), cz = y => mix(A.cZ(clamp(y, .05, .88)), -.006, smooth(.7, .86, y)), rx = y => A.lX(clamp(y, .05, .88)), pk = outline([ [ -.058, .048 ], [ -.052, -.04 ], [ 0, -.058 ], [ .052, -.04 ], [ .058, .048 ] ]);
    return [ {
      d: (x, y, z) => y < .3 ? hem(x, y, z) - .016 : 9,
      v: (x, y) => y < .26 ? 1 : 0
    }, {
      d: (x, y, z) => -pk(Math.abs(x) - (K.hx - .022), y - .838),
      v: (x, y, z) => z < -.02 && y > .74 ? 1 : 0
    }, {
      d: x => x,
      v: (x, y, z) => y > .7 ? smooth(.05, .02, Math.abs(x)) : 0
    }, {
      d: (x, y, z) => z - cz(y) - .004,
      v: (x, y, z) => y < .75 ? smooth(-.3, -.6, (Math.abs(x) - mid(y)) / rx(y)) : 0
    }, {
      d: (x, y, z) => z - cz(y),
      v: (x, y, z) => smooth(.3, .62, (Math.abs(x) - mid(y)) / rx(y) + smooth(.72, .86, y) * .6)
    } ];
  }
  if (m.name === "shirt" && style !== "tee") {
    const lean = .1, c = Math.cos(lean), s = Math.sin(lean), ax = K.S[0] + .016, ay = 1.372, arm = (x, y) => -((Math.abs(x) - ax) * c + (y - ay) * s), front = (x, y, z) => z > .02 ? 1 : 0;
    const P = style === "hoodie" ? [ {
      d: (x, y) => -POUCH(x, y),
      v: (x, y, z) => z > .02 && y > .925 && y < 1.09 ? 1 : 0
    } ] : [ {
      d: x => Math.abs(x) - .0125,
      v: (x, y, z) => z > 0 && Math.abs(x) < .03 ? 1 : 0
    }, {
      d: (x, y) => -WELT(Math.abs(x), y),
      v: (x, y, z) => z > .02 && y > .95 && y < 1.14 && Math.abs(x) < .15 ? 1 : 0
    } ];
    return [ ...P, {
      d: (x, y) => arm(x, y),
      v: (x, y) => y > 1.12 ? 1 : 0
    }, {
      d: (x, y, z) => -(z + .008),
      v: (x, y, z) => y > 1.33 ? smooth(-.004, .012, arm(x, y)) : 0
    } ];
  }
  if (m.name === "shirt") {
    const lean = .1, c = Math.cos(lean), s = Math.sin(lean), ax = K.S[0] + .008, ay = 1.372, arm = (x, y) => -((Math.abs(x) - ax) * c + (y - ay) * s);
    // The hem of a sleeve hangs beside the ribs: each hem goes by its own edge,
    // and a sleeve's is found along the cloth, not across the gap.
    const wide = P => Math.abs(P.reduce((a, q) => a + q[0], 0) / P.length) > .1, low = P => P.reduce((a, q) => a + q[1], 0) / P.length < 1.02, arms = (edges || []).filter(wide), foot = toLoops((edges || []).filter(low)), wrist = toLoops(arms), on = along(m, arms, .06);
    return [ {
      d: (x, y, z) => wrist(x, y, z) - .019,
      v: (x, y, z, i) => on[i] < .06 ? 1 : 0
    }, {
      d: (x, y, z) => y < 1.02 ? foot(x, y, z) - .019 : 9,
      v: (x, y) => y < 1.02 ? 1 : 0
    }, {
      d: (x, y) => arm(x, y),
      v: (x, y) => y > 1.13 ? 1 : 0
    }, {
      d: (x, y, z) => -(z + .008),
      v: (x, y, z) => y > 1.33 ? smooth(-.004, .012, arm(x, y)) : 0
    }, {
      d: (x, y, z) => z + .006,
      v: (x, y, z) => y < 1.2 && arm(x, y) > .004 ? smooth(.5, .78, Math.abs(x) / (K.S[0] + .01)) * smooth(.004, -.006, A.trunk(Math.abs(x), y, z) - A.arm(Math.abs(x), y, z)) : 0
    } ];
  }
  return null;
}
