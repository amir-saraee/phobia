// Sheets: a closed solid's skin, cut open where the garment has its openings.
import * as L from "./lib.mjs";

// drop everything where cut(x,y,z)>0, then lay the new edge exactly on the cut
export function openAt(m, cut, surf, it = 6, where = () => true) {
  const P = m.pos, T = m.tri, n = P.length / 3, c = new Float64Array(n);
  for (let i = 0; i < n; i++) c[i] = cut(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  const keep = [];
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], d = T[t + 2];
    if ((c[a] + c[b] + c[d]) / 3 <= 0) keep.push(a, b, d);
  }
  // drop ears: triangles hanging on by one edge at the rim
    let tri = keep;
  for (let r = 0; r < 3; r++) {
    const E = new Map;
    for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = tri[t + k], b = tri[t + (k + 1) % 3], q = a < b ? a * n + b : b * n + a;
      E.set(q, (E.get(q) || 0) + 1);
    }
    const o = [];
    for (let t = 0; t < tri.length; t += 3) {
      let s = 0;
      for (let k = 0; k < 3; k++) {
        const a = tri[t + k], b = tri[t + (k + 1) % 3], q = a < b ? a * n + b : b * n + a;
        if (E.get(q) === 1) s++;
      }
      if (s < 2) o.push(tri[t], tri[t + 1], tri[t + 2]);
    }
    if (o.length === tri.length) break;
    tri = o;
  }
  m = compact({
    pos: P,
    tri: Uint32Array.from(tri)
  });
  const g = [ 0, 0, 0, 0 ], near = l => l.reduce((s, v) => s + Math.abs(cut(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2])), 0) / l.length < .02;
  const rimNew = rims(m).filter(l => near(l) && where(m.pos[l[0] * 3], m.pos[l[0] * 3 + 1], m.pos[l[0] * 3 + 2]));
  for (let r = 0; r < it; r++) {
    const rim = rimNew;
    for (const loop of rim) {
      const k = loop.length, Q = loop.map(v => [ m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2] ]);
      for (let i = 0; i < k; i++) {
        const v = loop[i], a = Q[(i + k - 1) % k], b = Q[(i + 1) % k];
        for (let j = 0; j < 3; j++) m.pos[v * 3 + j] = Q[i][j] * .4 + (a[j] + b[j]) * .3;
        for (let s = 0; s < 3; s++) {
          let x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2];
          L.grad(cut, x, y, z, .001, g);
          const d = L.clamp(cut(x, y, z) / Math.max(.3, g[3]), -.01, .01);
          x -= g[0] * d;
          y -= g[1] * d;
          z -= g[2] * d;
          if (surf) {
            L.grad(surf, x, y, z, .001, g);
            const e = L.clamp(surf(x, y, z) / Math.max(.3, g[3]), -.01, .01);
            x -= g[0] * e;
            y -= g[1] * e;
            z -= g[2] * e;
          }
          m.pos[v * 3] = x;
          m.pos[v * 3 + 1] = y;
          m.pos[v * 3 + 2] = z;
        }
      }
    }
    const isRim = new Uint8Array(m.pos.length / 3);
    rims(m).flat().forEach(v => isRim[v] = 1);
    L.relax(m, surf, 1, .5, i => isRim[i] ? 0 : 1);
  }
  L.flips(m);
  return m;
}

export function compact(m, extra = {}) {
  const n = m.pos.length / 3, map = new Int32Array(n).fill(-1), pos = [], tri = [], src = [];
  for (const v of m.tri) {
    if (map[v] < 0) {
      map[v] = src.length;
      src.push(v);
      pos.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]);
    }
    tri.push(map[v]);
  }
  return {
    pos: Float64Array.from(pos),
    tri: Uint32Array.from(tri),
    src: src
  };
}

// the open edges as ordered loops (walking with the cloth on the left)
export function rims(m) {
  const n = m.pos.length / 3, D = new Map, T = m.tri;
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = T[t + k], b = T[t + (k + 1) % 3];
    D.set(a * n + b, 1);
  }
  const nx = new Map;
  for (const q of D.keys()) {
    const a = Math.floor(q / n), b = q % n;
    if (!D.has(b * n + a)) nx.set(a, b);
  }
  const out = [], seen = new Set;
  for (const s of nx.keys()) {
    if (seen.has(s)) continue;
    const L = [];
    let v = s;
    while (v !== undefined && !seen.has(v)) {
      seen.add(v);
      L.push(v);
      v = nx.get(v);
    }
    if (L.length > 5) out.push(L);
  }
  return out;
}

// fold the edge of a sheet in: a rounded lip `thick` deep and then a strip `up` metres back along the inside
export function foldIn(m, nor, loop, thick, up, rows = [ [ .35, 0 ], [ 1, .12 ], [ 1.15, .55 ], [ 1.1, 1 ] ]) {
  const P = Array.from(m.pos), N = Array.from(nor), T = Array.from(m.tri), k = loop.length;
  const dirs = loop.map((v, i) => {
    const a = loop[(i + k - 2) % k], b = loop[(i + 2) % k], tx = m.pos[b * 3] - m.pos[a * 3], ty = m.pos[b * 3 + 1] - m.pos[a * 3 + 1], tz = m.pos[b * 3 + 2] - m.pos[a * 3 + 2], n = [ nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2] ];
    let c = [ n[1] * tz - n[2] * ty, n[2] * tx - n[0] * tz, n[0] * ty - n[1] * tx ];
    const l = Math.hypot(...c) || 1;
    return {
      n: n,
      c: c.map(q => q / l),
      p: [ m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2] ]
    };
  });
  let prev = loop.slice();
  const added = [];
  rows.forEach(([dn, du], r) => {
    const cur = [];
    for (let i = 0; i < k; i++) {
      const {n: n, c: c, p: p} = dirs[i];
      cur.push(P.length / 3);
      const bul = r === 0 ? -.35 * thick : du * up;
      P.push(...[ 0, 1, 2 ].map(j => p[j] - n[j] * dn * thick + c[j] * bul));
      const nn = r === 0 ? [ 0, 1, 2 ].map(j => -c[j] * .9 + n[j] * .1) : [ 0, 1, 2 ].map(j => -n[j] * (r === 1 ? .7 : 1) - c[j] * (r === 1 ? .7 : 0)), l = Math.hypot(...nn) || 1;
      N.push(...nn.map(q => q / l));
    }
    for (let i = 0; i < k; i++) {
      const a = prev[i], b = prev[(i + 1) % k], c = cur[i], d = cur[(i + 1) % k];
      T.push(b, a, c, b, c, d);
    }
    added.push(cur);
    prev = cur;
  });
  return {
    pos: Float64Array.from(P),
    nor: Float64Array.from(N),
    tri: Uint32Array.from(T),
    added: added
  };
}
