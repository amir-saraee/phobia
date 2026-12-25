// Geometry kernel for the offline sculpt: distance-field helpers, surface nets, relaxation, quadric simplification, a small cloth solver.
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a || 1e-9));
  return t * t * (3 - 2 * t);
};

export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * .25;
}, smax = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * .25;
};

export const ell = (x, y, z, rx, ry, rz) => {
  const a = x / rx, b = y / ry, c = z / rz, k0 = Math.sqrt(a * a + b * b + c * c), a1 = a / rx, b1 = b / ry, c1 = c / rz, k1 = Math.sqrt(a1 * a1 + b1 * b1 + c1 * c1);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};

export const cone = (x, y, z, A, B, ra, rb) => {
  const px = x - A[0], py = y - A[1], pz = z - A[2], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], h = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz)), dx = px - ux * h, dy = py - uy * h, dz = pz - uz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
};

// monotone-ish cubic track through [[x,y],...]
export const track = K => {
  const n = K.length, X = K.map(k => k[0]), Y = K.map(k => k[1]), d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => {
    if (x <= X[0]) return Y[0];
    if (x >= X[n - 1]) return Y[n - 1];
    let i = 0;
    while (x > X[i + 1]) i++;
    const h = X[i + 1] - X[i], t = (x - X[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * Y[i + 1] + (t3 - t2) * h * m[i + 1];
  };
};

// value noise
const hsh = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967295;
};

export const noise = (x, y, z) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let a = x - i, b = y - j, c = z - k;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  c = c * c * (3 - 2 * c);
  const L = (p, q, t) => p + (q - p) * t;
  return L(L(L(hsh(i, j, k), hsh(i + 1, j, k), a), L(hsh(i, j + 1, k), hsh(i + 1, j + 1, k), a), b), L(L(hsh(i, j, k + 1), hsh(i + 1, j, k + 1), a), L(hsh(i, j + 1, k + 1), hsh(i + 1, j + 1, k + 1), a), b), c) * 2 - 1;
};

export const rng = s => () => {
  s |= 0;
  s = s + 1831565813 | 0;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

export function surfaceNets(f, [x0, y0, z0, x1, y1, z1], H, {Q: Q = 4, lip: lip = 1.35} = {}) {
  const nx = Math.ceil((x1 - x0) / H), ny = Math.ceil((y1 - y0) / H), nz = Math.ceil((z1 - z0) / H), sx = nx + 1, sy = ny + 1, F = new Float32Array(sx * sy * (nz + 1)), I = (i, j, k) => i + sx * (j + sy * k), far = Q * H * .866 * lip + H;
  for (let k = 0; k <= nz; k += Q) for (let j = 0; j <= ny; j += Q) for (let i = 0; i <= nx; i += Q) {
    const c = f(x0 + (i + Q / 2 - .5) * H, y0 + (j + Q / 2 - .5) * H, z0 + (k + Q / 2 - .5) * H), skip = Math.abs(c) > far;
    for (let c2 = k; c2 < Math.min(k + Q, nz + 1); c2++) for (let b = j; b < Math.min(j + Q, ny + 1); b++) for (let a = i; a < Math.min(i + Q, nx + 1); a++) F[I(a, b, c2)] = skip ? c : f(x0 + a * H, y0 + b * H, z0 + c2 * H);
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], CI = (i, j, k) => i + nx * (j + ny * k), E = [ [ 0, 1 ], [ 2, 3 ], [ 4, 5 ], [ 6, 7 ], [ 0, 2 ], [ 1, 3 ], [ 4, 6 ], [ 5, 7 ], [ 0, 4 ], [ 1, 5 ], [ 2, 6 ], [ 3, 7 ] ], g = new Float32Array(8);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let m = 0;
    for (let c = 0; c < 8; c++) {
      g[c] = F[I(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))];
      if (g[c] < 0) m |= 1 << c;
    }
    if (m === 0 || m === 255) continue;
    let ax = 0, ay = 0, az = 0, n = 0;
    for (const [a, b] of E) {
      if ((m >> a & 1) === (m >> b & 1)) continue;
      const t = g[a] / (g[a] - g[b]);
      ax += (a & 1) + ((b & 1) - (a & 1)) * t;
      ay += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t;
      az += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      n++;
    }
    cell[CI(i, j, k)] = pos.length / 3;
    pos.push(x0 + (i + ax / n) * H, y0 + (j + ay / n) * H, z0 + (k + az / n) * H);
  }
  const tri = [], P = pos, d2 = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
  const quad = (a, b, c, d, fl) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (!fl) {
      const t = b;
      b = d;
      d = t;
    }
    if (d2(a, c) <= d2(b, d)) tri.push(a, b, c, a, c, d); else tri.push(a, b, d, b, c, d);
  };
  for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
    const a = F[I(i, j, k)] < 0;
    if (a !== F[I(i + 1, j, k)] < 0) quad(cell[CI(i, j - 1, k - 1)], cell[CI(i, j, k - 1)], cell[CI(i, j, k)], cell[CI(i, j - 1, k)], a);
    if (a !== F[I(i, j + 1, k)] < 0) quad(cell[CI(i - 1, j, k - 1)], cell[CI(i - 1, j, k)], cell[CI(i, j, k)], cell[CI(i, j, k - 1)], a);
    if (a !== F[I(i, j, k + 1)] < 0) quad(cell[CI(i - 1, j - 1, k)], cell[CI(i, j - 1, k)], cell[CI(i, j, k)], cell[CI(i - 1, j, k)], a);
  }
  return {
    pos: Float64Array.from(pos),
    tri: Uint32Array.from(tri)
  };
}

export const grad = (f, x, y, z, e, o) => {
  let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e);
  const l = Math.sqrt(a * a + b * b + c * c) || 1;
  o[0] = a / l;
  o[1] = b / l;
  o[2] = c / l;
  o[3] = l / (2 * e);
  return o;
};

export function settle(m, f, steps = 2, e = 7e-4) {
  const P = m.pos, o = [ 0, 0, 0, 0 ];
  for (let i = 0; i < P.length; i += 3) for (let s = 0; s < steps; s++) {
    grad(f, P[i], P[i + 1], P[i + 2], e, o);
    const d = f(P[i], P[i + 1], P[i + 2]) / Math.max(.35, o[3]);
    const k = clamp(d, -.01, .01);
    P[i] -= o[0] * k;
    P[i + 1] -= o[1] * k;
    P[i + 2] -= o[2] * k;
  }
  return m;
}

export function fieldNormals(m, f, e = 9e-4) {
  const P = m.pos, N = new Float64Array(P.length), o = [ 0, 0, 0, 0 ];
  for (let i = 0; i < P.length; i += 3) {
    grad(f, P[i], P[i + 1], P[i + 2], e, o);
    N[i] = o[0];
    N[i + 1] = o[1];
    N[i + 2] = o[2];
  }
  return N;
}

export function meshNormals(pos, tri) {
  const N = new Float64Array(pos.length);
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [ a, b, c ]) {
      N[v] += nx;
      N[v + 1] += ny;
      N[v + 2] += nz;
    }
  }
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
    N[i] /= l;
    N[i + 1] /= l;
    N[i + 2] /= l;
  }
  return N;
}

export function neighbours(n, tri) {
  const S = Array.from({
    length: n
  }, () => new Set);
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [ tri[i], tri[i + 1], tri[i + 2] ];
    S[a].add(b).add(c);
    S[b].add(a).add(c);
    S[c].add(a).add(b);
  }
  return S.map(s => Uint32Array.from(s));
}

// slide the vertices along the surface until the triangles are even
export function relax(m, f, it = 6, lam = .55, w = null) {
  const n = m.pos.length / 3, nb = neighbours(n, m.tri), P = m.pos, Q = new Float64Array(P.length);
  for (let s = 0; s < it; s++) {
    const N = meshNormals(P, m.tri);
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0;
      const L = nb[i];
      for (const j of L) {
        x += P[j * 3];
        y += P[j * 3 + 1];
        z += P[j * 3 + 2];
      }
      const c = L.length || 1;
      x = x / c - P[i * 3];
      y = y / c - P[i * 3 + 1];
      z = z / c - P[i * 3 + 2];
      const d = x * N[i * 3] + y * N[i * 3 + 1] + z * N[i * 3 + 2], l = w ? lam * w(i) : lam;
      Q[i * 3] = P[i * 3] + l * (x - d * N[i * 3]);
      Q[i * 3 + 1] = P[i * 3 + 1] + l * (y - d * N[i * 3 + 1]);
      Q[i * 3 + 2] = P[i * 3 + 2] + l * (z - d * N[i * 3 + 2]);
    }
    P.set(Q);
    if (f) settle(m, f, 1);
  }
  return m;
}

export function laplace(pos, nb, it, lam, w = null) {
  const n = pos.length / 3, Q = new Float64Array(pos.length);
  for (let s = 0; s < it; s++) {
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0;
      const L = nb[i];
      for (const j of L) {
        x += pos[j * 3];
        y += pos[j * 3 + 1];
        z += pos[j * 3 + 2];
      }
      const c = L.length || 1, l = w ? lam * w(i) : lam;
      Q[i * 3] = pos[i * 3] + l * (x / c - pos[i * 3]);
      Q[i * 3 + 1] = pos[i * 3 + 1] + l * (y / c - pos[i * 3 + 1]);
      Q[i * 3 + 2] = pos[i * 3 + 2] + l * (z / c - pos[i * 3 + 2]);
    }
    pos.set(Q);
  }
  return pos;
}

// flip edges toward Delaunay
export function flips(m, rounds = 3) {
  const P = m.pos, T = m.tri, ang = (a, b, c) => {
    const ux = P[a * 3] - P[c * 3], uy = P[a * 3 + 1] - P[c * 3 + 1], uz = P[a * 3 + 2] - P[c * 3 + 2], vx = P[b * 3] - P[c * 3], vy = P[b * 3 + 1] - P[c * 3 + 1], vz = P[b * 3 + 2] - P[c * 3 + 2];
    return Math.acos(clamp((ux * vx + uy * vy + uz * vz) / (Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz) || 1), -1, 1));
  }, nrm = (a, b, c) => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    return [ x / l, y / l, z / l ];
  };
  let tot = 0;
  for (let r = 0; r < rounds; r++) {
    const E = new Map, n = P.length / 3;
    for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = T[t + k], b = T[t + (k + 1) % 3], key = a < b ? a * n + b : b * n + a, q = E.get(key);
      if (q) q.push(t); else E.set(key, [ t ]);
    }
    const used = new Uint8Array(T.length / 3);
    let c0 = 0;
    for (const [key, q] of E) {
      if (q.length !== 2) continue;
      const [t1, t2] = q;
      if (used[t1 / 3] || used[t2 / 3]) continue;
      const a = Math.floor(key / n), b = key % n;
      let i1 = -1, i2 = -1;
      for (let k = 0; k < 3; k++) {
        if (T[t1 + k] !== a && T[t1 + k] !== b) i1 = k;
        if (T[t2 + k] !== a && T[t2 + k] !== b) i2 = k;
      }
      if (i1 < 0 || i2 < 0) continue;
      const c = T[t1 + i1], d = T[t2 + i2];
      if (c === d || E.has(c < d ? c * n + d : d * n + c)) continue;
      if (ang(a, b, c) + ang(a, b, d) <= Math.PI + .02) continue;
      const p = T[t1 + (i1 + 1) % 3], q2 = T[t1 + (i1 + 2) % 3];
      const n1 = nrm(c, p, d), n2 = nrm(c, d, q2), o = nrm(c, p, q2);
      if (n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2] < .5 || n1[0] * o[0] + n1[1] * o[1] + n1[2] * o[2] < .3) continue;
      T[t1] = c;
      T[t1 + 1] = p;
      T[t1 + 2] = d;
      T[t2] = c;
      T[t2 + 1] = d;
      T[t2 + 2] = q2;
      used[t1 / 3] = used[t2 / 3] = 1;
      c0++;
    }
    tot += c0;
    if (!c0) break;
  }
  return tot;
}

// ---- quadric edge collapse. keep(v): 0..1 extra weight on detail; lock(v): never moves. tag[v]: vertices of different tags never merge except along the tag's own edge.
export function simplify(m, target, {size: size = 0, dens: dens = null, lock: lock = null, minCos: minCos = .2} = {}) {
  const P = Float64Array.from(m.pos), T = Array.from(m.tri), nv = P.length / 3, Q = new Float64Array(nv * 10), VF = Array.from({
    length: nv
  }, () => new Set), alive = new Uint8Array(T.length / 3).fill(1), stamp = new Uint32Array(nv), gone = new Int32Array(nv).fill(-1);
  const add = (v, a, b, c, d, w) => {
    const o = v * 10;
    Q[o] += a * a * w;
    Q[o + 1] += a * b * w;
    Q[o + 2] += a * c * w;
    Q[o + 3] += a * d * w;
    Q[o + 4] += b * b * w;
    Q[o + 5] += b * c * w;
    Q[o + 6] += b * d * w;
    Q[o + 7] += c * c * w;
    Q[o + 8] += c * d * w;
    Q[o + 9] += d * d * w;
  };
  const fn = (a, b, c) => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    return [ uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx ];
  };
  const E = new Map;
  for (let t = 0; t < T.length / 3; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2], n = fn(a, b, c), l = Math.hypot(...n) || 1e-20;
    for (const v of [ a, b, c ]) {
      VF[v].add(t);
      add(v, n[0] / l, n[1] / l, n[2] / l, -(n[0] * P[a * 3] + n[1] * P[a * 3 + 1] + n[2] * P[a * 3 + 2]) / l, l * .5);
    }
    for (const [p, q] of [ [ a, b ], [ b, c ], [ c, a ] ]) {
      const k = p < q ? p * nv + q : q * nv + p;
      E.set(k, E.has(k) ? -1 : t);
    }
  }
  // open borders hold their line
    for (const [k, t] of E) {
    if (t < 0) continue;
    const a = Math.floor(k / nv), b = k % nv, n = fn(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]), l = Math.hypot(...n) || 1;
    const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2];
    let px = ey * n[2] / l - ez * n[1] / l, py = ez * n[0] / l - ex * n[2] / l, pz = ex * n[1] / l - ey * n[0] / l;
    const L = Math.hypot(px, py, pz) || 1;
    px /= L;
    py /= L;
    pz /= L;
    const d = -(px * P[a * 3] + py * P[a * 3 + 1] + pz * P[a * 3 + 2]), w = (ex * ex + ey * ey + ez * ez) * 12;
    add(a, px, py, pz, d, w);
    add(b, px, py, pz, d, w);
  }
  const held = new Uint8Array(nv);
  if (lock) for (let i = 0; i < nv; i++) held[i] = lock(i) ? 1 : 0;
  const heap = [], push = e => {
    let i = heap.length;
    heap.push(e);
    while (i) {
      const p = i - 1 >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [ heap[i], heap[p] ];
      i = p;
    }
  }, pop = () => {
    const r = heap[0], l = heap.pop();
    if (heap.length) {
      heap[0] = l;
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[i][0] <= heap[c][0]) break;
        [heap[i], heap[c]] = [ heap[c], heap[i] ];
        i = c;
      }
    }
    return r;
  };
  const q = new Float64Array(10), err = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const cost = (a, b) => {
    for (let i = 0; i < 10; i++) q[i] = Q[a * 10 + i] + Q[b * 10 + i];
    const la = held[a], lb = held[b];
    if (la && lb) return null;
    const A = [ P[a * 3], P[a * 3 + 1], P[a * 3 + 2] ], B = [ P[b * 3], P[b * 3 + 1], P[b * 3 + 2] ], M = [ (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2 ];
    let best = null;
    const det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]);
    const C = [];
    if (la) C.push(A); else if (lb) C.push(B); else {
      const tr = (q[0] + q[4] + q[7]) / 3;
      if (Math.abs(det) > 1e-4 * tr * tr * tr) {
        const X = -(q[3] * (q[4] * q[7] - q[5] * q[5]) - q[6] * (q[1] * q[7] - q[5] * q[2]) + q[8] * (q[1] * q[5] - q[4] * q[2])) / det, Y = -(q[0] * (q[6] * q[7] - q[8] * q[5]) - q[1] * (q[3] * q[7] - q[8] * q[2]) + q[2] * (q[3] * q[5] - q[6] * q[2])) / det, Z = -(q[0] * (q[4] * q[8] - q[5] * q[6]) - q[1] * (q[1] * q[8] - q[5] * q[3]) + q[2] * (q[1] * q[6] - q[4] * q[3])) / det;
        const L = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
        if (Math.hypot(X - M[0], Y - M[1], Z - M[2]) < L) C.push([ X, Y, Z ]);
      }
      C.push(M, A, B);
    }
    for (const c of C) {
      const e = Math.max(0, err(...c));
      if (!best || e < best[0]) best = [ e, c ];
    }
    const l2 = (A[0] - B[0]) ** 2 + (A[1] - B[1]) ** 2 + (A[2] - B[2]) ** 2, k = dens ? dens(M[0], M[1], M[2]) : 1;
    return [ best[0] * k + size * l2 * l2 * k, best[1] ];
  };
  const vn = v => {
    const s = new Set;
    for (const t of VF[v]) for (let k = 0; k < 3; k++) {
      const w = T[t * 3 + k];
      if (w !== v) s.add(w);
    }
    return s;
  };
  for (const k of E.keys()) {
    const a = Math.floor(k / nv), b = k % nv, c = cost(a, b);
    if (c) push([ c[0], a, b, 0, 0, c[1] ]);
  }
  let faces = T.length / 3;
  while (faces > target && heap.length) {
    const [, a, b, sa, sb, c] = pop();
    if (gone[a] >= 0 || gone[b] >= 0 || stamp[a] !== sa || stamp[b] !== sb) continue;
    const na = vn(a), nb = vn(b);
    let com = 0;
    for (const v of na) if (nb.has(v)) com++;
    let sh = 0;
    for (const t of VF[a]) if (VF[b].has(t)) sh++;
    if (com !== sh) continue;
    let ok = true;
    for (const v of [ a, b ]) for (const t of VF[v]) {
      const I = [ T[t * 3], T[t * 3 + 1], T[t * 3 + 2] ];
      if (I.includes(a) && I.includes(b)) continue;
      const n0 = fn(...I), G = I.map(i => i === v ? c : [ P[i * 3], P[i * 3 + 1], P[i * 3 + 2] ]), ux = G[1][0] - G[0][0], uy = G[1][1] - G[0][1], uz = G[1][2] - G[0][2], vx = G[2][0] - G[0][0], vy = G[2][1] - G[0][1], vz = G[2][2] - G[0][2], n1 = [ uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx ], l0 = Math.hypot(...n0), l1 = Math.hypot(...n1);
      if (l1 < 1e-14 || n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < minCos * l0 * l1) {
        ok = false;
        break;
      }
      const e1 = ux * ux + uy * uy + uz * uz, e2 = vx * vx + vy * vy + vz * vz, e3 = (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2;
      if (l1 < .06 * Math.max(e1, e2, e3) && l1 / Math.max(e1, e2, e3) < l0 / 1e-9 * 0 + .06) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    P[a * 3] = c[0];
    P[a * 3 + 1] = c[1];
    P[a * 3 + 2] = c[2];
    for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
    gone[b] = a;
    held[a] |= held[b];
    for (const t of VF[b]) {
      if (VF[a].has(t)) {
        alive[t] = 0;
        faces--;
        for (let k = 0; k < 3; k++) {
          const v = T[t * 3 + k];
          if (v !== b) VF[v].delete(t);
        }
      } else {
        for (let k = 0; k < 3; k++) if (T[t * 3 + k] === b) T[t * 3 + k] = a;
        VF[a].add(t);
      }
    }
    VF[b].clear();
    stamp[a]++;
    for (const v of vn(a)) {
      const x = cost(a, v);
      if (x) push([ x[0], a, v, stamp[a], stamp[v], x[1] ]);
    }
  }
  const map = new Int32Array(nv).fill(-1), pos = [], tri = [];
  for (let t = 0; t < alive.length; t++) {
    if (!alive[t]) continue;
    for (let k = 0; k < 3; k++) {
      const v = T[t * 3 + k];
      if (map[v] < 0) {
        map[v] = pos.length / 3;
        pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
      }
      tri.push(map[v]);
    }
  }
  return {
    pos: Float64Array.from(pos),
    tri: Uint32Array.from(tri)
  };
}

// a uniform grid over a fine mesh, for closest-point look-ups
export function closest(m, cell = .012) {
  const P = m.pos, T = m.tri, G = new Map, key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, lo = [ 0, 1, 2 ].map(q => Math.floor(Math.min(P[a + q], P[b + q], P[c + q]) / cell)), hi = [ 0, 1, 2 ].map(q => Math.floor(Math.max(P[a + q], P[b + q], P[c + q]) / cell));
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
      const q = key(i, j, k), L = G.get(q);
      if (L) L.push(t); else G.set(q, [ t ]);
    }
  }
  const cp = (p, a, b, c) => {
    const A = [ P[a], P[a + 1], P[a + 2] ], ab = [ P[b] - A[0], P[b + 1] - A[1], P[b + 2] - A[2] ], ac = [ P[c] - A[0], P[c + 1] - A[1], P[c + 2] - A[2] ], ap = [ p[0] - A[0], p[1] - A[1], p[2] - A[2] ], D = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], d1 = D(ab, ap), d2 = D(ac, ap);
    if (d1 <= 0 && d2 <= 0) return [ 1, 0, 0 ];
    const bp = [ p[0] - P[b], p[1] - P[b + 1], p[2] - P[b + 2] ], d3 = D(ab, bp), d4 = D(ac, bp);
    if (d3 >= 0 && d4 <= d3) return [ 0, 1, 0 ];
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      const v = d1 / (d1 - d3);
      return [ 1 - v, v, 0 ];
    }
    const q = [ p[0] - P[c], p[1] - P[c + 1], p[2] - P[c + 2] ], d5 = D(ab, q), d6 = D(ac, q);
    if (d6 >= 0 && d5 <= d6) return [ 0, 0, 1 ];
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      const w = d2 / (d2 - d6);
      return [ 1 - w, 0, w ];
    }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      return [ 0, 1 - w, w ];
    }
    const dn = 1 / (va + vb + vc);
    return [ 1 - vb * dn - vc * dn, vb * dn, vc * dn ];
  };
  return (x, y, z, rmax = 4) => {
    const p = [ x, y, z ], i = Math.floor(x / cell), j = Math.floor(y / cell), k = Math.floor(z / cell);
    let best = 1e9, out = null;
    for (let r = 0; r <= rmax; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
        if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== r) continue;
        const L = G.get(key(i + a, j + b, k + c));
        if (!L) continue;
        for (const t of L) {
          const A = T[t] * 3, B = T[t + 1] * 3, C = T[t + 2] * 3, w = cp(p, A, B, C), X = P[A] * w[0] + P[B] * w[1] + P[C] * w[2] - x, Y = P[A + 1] * w[0] + P[B + 1] * w[1] + P[C + 1] * w[2] - y, Z = P[A + 2] * w[0] + P[B + 2] * w[1] + P[C + 2] * w[2] - z, d = X * X + Y * Y + Z * Z;
          if (d < best) {
            best = d;
            out = [ t, w[0], w[1], w[2], d ];
          }
        }
      }
      if (out && best < (r * cell) ** 2) break;
    }
    return out;
  };
}

// ---- cloth: position-based. rest(i,j,d): the rest length of edge ij; pin(i): 0..1; body: distance field the cloth stays `gap` outside of.
export function drape(m, {rest: rest, pin: pin = () => 0, body: body, gap: gap = .003, g: g = 9.8, steps: steps = 160, iters: iters = 10, dt: dt = 1 / 90, bend: bend = .12, stretch: stretch = 1, compress: compress = .25, damp: damp = .985, fric: fric = .35, onStep: onStep = null, down: down = null}) {
  const P = m.pos, n = P.length / 3, V = new Float64Array(P.length), X = new Float64Array(P.length), W = new Float64Array(n);
  for (let i = 0; i < n; i++) W[i] = 1 - clamp(pin(i));
  const E = [], seen = new Map;
  for (let t = 0; t < m.tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = m.tri[t + k], b = m.tri[t + (k + 1) % 3], c = m.tri[t + (k + 2) % 3], q = a < b ? a * n + b : b * n + a;
    if (!seen.has(q)) {
      seen.set(q, c);
      const d = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
      E.push([ a, b, rest ? rest(a, b, d) : d, 0 ]);
    } else {
      const o = seen.get(q), d = Math.hypot(P[o * 3] - P[c * 3], P[o * 3 + 1] - P[c * 3 + 1], P[o * 3 + 2] - P[c * 3 + 2]);
      E.push([ o, c, rest ? rest(o, c, d) : d, 1 ]);
    }
  }
  const o = [ 0, 0, 0, 0 ], R = rng(7);
  for (let i = E.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [E[i], E[j]] = [ E[j], E[i] ];
  }
  for (let s = 0; s < steps; s++) {
    X.set(P);
    for (let i = 0; i < n; i++) {
      if (!W[i]) continue;
      if (down) for (let k = 0; k < 3; k++) V[i * 3 + k] += down[i * 3 + k] * g * dt; else V[i * 3 + 1] -= g * dt;
      for (let k = 0; k < 3; k++) {
        V[i * 3 + k] *= damp;
        P[i * 3 + k] += V[i * 3 + k] * dt * W[i];
      }
    }
    for (let it = 0; it < iters; it++) {
      for (const [a, b, L, k] of E) {
        const wa = W[a], wb = W[b], w = wa + wb;
        if (!w) continue;
        const A = a * 3, B = b * 3, x = P[B] - P[A], y = P[B + 1] - P[A + 1], z = P[B + 2] - P[A + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-9;
        let c = (d - L) / d;
        c *= k ? bend : d > L ? stretch : compress;
        const ca = c * wa / w, cb = c * wb / w;
        P[A] += x * ca;
        P[A + 1] += y * ca;
        P[A + 2] += z * ca;
        P[B] -= x * cb;
        P[B + 1] -= y * cb;
        P[B + 2] -= z * cb;
      }
      if (body && (it % 2 === 1 || it === iters - 1)) for (let i = 0; i < n; i++) {
        if (!W[i]) continue;
        const A = i * 3, d = body(P[A], P[A + 1], P[A + 2]) - gap;
        if (d < 0) {
          grad(body, P[A], P[A + 1], P[A + 2], 8e-4, o);
          const k = -d / Math.max(.5, o[3]);
          P[A] += o[0] * k;
          P[A + 1] += o[1] * k;
          P[A + 2] += o[2] * k;
          const tx = P[A] - X[A], ty = P[A + 1] - X[A + 1], tz = P[A + 2] - X[A + 2], dn = tx * o[0] + ty * o[1] + tz * o[2];
          P[A] -= (tx - dn * o[0]) * fric;
          P[A + 1] -= (ty - dn * o[1]) * fric;
          P[A + 2] -= (tz - dn * o[2]) * fric;
        }
      }
    }
    for (let i = 0; i < P.length; i++) V[i] = (P[i] - X[i]) / dt;
    if (onStep) onStep(s, P);
  }
  return m;
}

// Ambient light that reaches each vertex: rays against the fields of everything solid nearby (sphere traced).
export function occlusion(pos, nor, f, {rays: rays = 40, reach: reach = .16, bias: bias = .004, floor: floor = 0} = {}) {
  const n = pos.length / 3, A = new Float32Array(n), D = [];
  for (let i = 0; i < rays; i++) {
    const u = (i + .5) / rays, ph = i * 2.399963, c = Math.sqrt(1 - u), s = Math.sqrt(u);
    D.push([ Math.cos(ph) * s, Math.sin(ph) * s, c ]);
  }
  for (let i = 0; i < n; i++) {
    const nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2], sg = nz >= 0 ? 1 : -1, a = -1 / (sg + nz), b = nx * ny * a, t = [ 1 + sg * nx * nx * a, sg * b, -sg * nx ], q = [ b, sg + ny * ny * a, -ny ];
    let sum = 0;
    for (const d of D) {
      const dx = t[0] * d[0] + q[0] * d[1] + nx * d[2], dy = t[1] * d[0] + q[1] * d[1] + ny * d[2], dz = t[2] * d[0] + q[2] * d[1] + nz * d[2];
      let r = bias, v = 1;
      for (let k = 0; k < 22 && r < reach; k++) {
        const h = f(pos[i * 3] + nx * .0015 + dx * r, pos[i * 3 + 1] + ny * .0015 + dy * r, pos[i * 3 + 2] + nz * .0015 + dz * r);
        if (h < 6e-4) {
          v = clamp(r / reach) ** 1.5 * .6;
          break;
        }
        r += Math.max(h * .9, .003);
      }
      sum += v;
    }
    A[i] = Math.max(floor, sum / rays);
  }
  return A;
}

// one round of Loop subdivision; open edges stay smooth curves
export function subdivide(m) {
  const P = m.pos, T = m.tri, n = P.length / 3, E = new Map, key = (a, b) => a < b ? a * n + b : b * n + a;
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = T[t + k], b = T[t + (k + 1) % 3], c = T[t + (k + 2) % 3], q = key(a, b), e = E.get(q);
    if (e) e.o.push(c); else E.set(q, {
      a: a,
      b: b,
      o: [ c ],
      id: 0
    });
  }
  const nb = Array.from({
    length: n
  }, () => []), bd = Array.from({
    length: n
  }, () => []);
  let id = n;
  for (const e of E.values()) {
    e.id = id++;
    nb[e.a].push(e.b);
    nb[e.b].push(e.a);
    if (e.o.length === 1) {
      bd[e.a].push(e.b);
      bd[e.b].push(e.a);
    }
  }
  const O = new Float64Array(id * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    if (bd[i].length === 2) O[i * 3 + k] = .75 * P[i * 3 + k] + .125 * (P[bd[i][0] * 3 + k] + P[bd[i][1] * 3 + k]); else {
      const d = nb[i].length || 1, be = d === 3 ? 3 / 16 : 3 / (8 * d);
      let s = 0;
      for (const j of nb[i]) s += P[j * 3 + k];
      O[i * 3 + k] = P[i * 3 + k] * (1 - d * be) + s * be;
    }
  }
  for (const e of E.values()) for (let k = 0; k < 3; k++) O[e.id * 3 + k] = e.o.length === 2 ? .375 * (P[e.a * 3 + k] + P[e.b * 3 + k]) + .125 * (P[e.o[0] * 3 + k] + P[e.o[1] * 3 + k]) : .5 * (P[e.a * 3 + k] + P[e.b * 3 + k]);
  const R = [];
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [ T[t], T[t + 1], T[t + 2] ], x = E.get(key(a, b)).id, y = E.get(key(b, c)).id, z = E.get(key(c, a)).id;
    R.push(a, x, z, x, b, y, z, y, c, x, y, z);
  }
  return {
    pos: O,
    tri: Uint32Array.from(R)
  };
}

// signed distance to an open sheet, on a grid, where it matters (elsewhere: `far`)
export function sheetField(m, [x0, y0, z0, x1, y1, z1], h, far) {
  const look = closest(m, .015), N = meshNormals(m.pos, m.tri), nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, G = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * h, y = y0 + j * h, z = z0 + k * h, f = far(x, y, z);
    let d = f;
    if (Math.abs(f) < .028) {
      const q = look(x, y, z, 2);
      if (q) {
        const [t, a, b, c, e] = q, A = m.tri[t] * 3, B = m.tri[t + 1] * 3, C = m.tri[t + 2] * 3;
        let s = 0;
        for (let r = 0; r < 3; r++) s += ([ x, y, z ][r] - (m.pos[A + r] * a + m.pos[B + r] * b + m.pos[C + r] * c)) * (N[A + r] * a + N[B + r] * b + N[C + r] * c);
        d = s < 0 ? -Math.sqrt(e) : Math.sqrt(e);
      }
    }
    G[i + nx * (j + ny * k)] = d;
  }
  return (x, y, z) => {
    let a = (x - x0) / h, b = (y - y0) / h, c = (z - z0) / h;
    if (a < 0 || b < 0 || c < 0 || a > nx - 1.001 || b > ny - 1.001 || c > nz - 1.001) return far(x, y, z);
    const i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k, o = i + nx * (j + ny * k), p = o + nx * ny, L = q => {
      const A = G[q] + (G[q + 1] - G[q]) * u, B = G[q + nx] + (G[q + nx + 1] - G[q + nx]) * u;
      return A + (B - A) * v;
    }, A = L(o);
    return A + (L(p) - A) * w;
  };
}
