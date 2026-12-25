// The people: where their bones are (the game's own numbers) and the shapes their bodies and clothes are cut from.
import { clamp, mix, smooth, smin, smax, ell, cone, track as track0, noise } from "./lib.mjs";

const STAT = 1.55 / .935;

export const BT = {
  man: {
    h: 1,
    shoulder: 1,
    hip: 1
  },
  woman: {
    h: .96,
    shoulder: .84,
    hip: 1.08
  },
  boy: {
    h: .8,
    shoulder: .8,
    hip: .96
  },
  girl: {
    h: .78,
    shoulder: .76,
    hip: 1.02
  }
};

export const A_POSE = 26 * Math.PI / 180;

// a smooth curve through a table: sampled finely and blurred a touch, so no ring shows where two rows meet
export const track = (K, blur = .012) => {
  const f = track0(K), x0 = K[0][0], x1 = K[K.length - 1][0], n = 400, h = (x1 - x0) / n, raw = new Float64Array(n + 1), out = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) raw[i] = f(x0 + i * h);
  const r = Math.max(1, Math.round(blur * 2.5 / h));
  for (let i = 0; i <= n; i++) {
    let s = 0, w = 0;
    for (let j = -r; j <= r; j++) {
      const q = i + j, v = q < 0 ? 2 * raw[0] - raw[Math.min(n, -q)] : q > n ? 2 * raw[n] - raw[Math.max(0, 2 * n - q)] : raw[q], g = Math.exp(-.5 * (j * h / blur) ** 2);
      s += v * g;
      w += g;
    }
    out[i] = s / w;
  }
  return x => {
    const t = (x - x0) / h;
    if (t <= 0) return out[0];
    if (t >= n) return out[n];
    const i = t | 0, u = t - i;
    return out[i] + (out[i + 1] - out[i]) * u;
  };
};

// every length below is in "eye at 1.55 m" units and multiplied by h on the way out
export function skeleton(type) {
  const b = BT[type], h = b.h, sx = .115 * STAT * b.shoulder * .86 / h, hx = .1 * b.hip / h, s = Math.sin(A_POSE), c = Math.cos(A_POSE), S = [ sx, 1.3761 - .02, 0 ], U = .188 * STAT, F = .145 * STAT, E = [ S[0] + s * U, S[1] - c * U, 0 ], W = [ E[0] + s * F, E[1] - c * F, 0 ];
  return {
    type: type,
    h: h,
    sx: sx,
    hx: hx,
    S: S,
    E: E,
    W: W,
    U: U,
    F: F,
    dir: [ s, -c, 0 ],
    hip: [ hx, .8785, 0 ],
    knee: [ hx, .4724, 0 ],
    ankle: [ hx, .0646, 0 ],
    waistY: 1.0193,
    chestY: 1.1975,
    neckY: 1.4056,
    headY: 1.49,
    pelvisY: .8785
  };
}

// a trunk by its outline: half width, front and back at each height, and how square the section is
export const slab = T => {
  const w = track(T.map(r => [ r[0], r[1] ])), f = track(T.map(r => [ r[0], r[2] ])), b = track(T.map(r => [ r[0], r[3] ])), n = track(T.map(r => [ r[0], r[4] || 2.2 ])), y0 = T[0][0], y1 = T[T.length - 1][0];
  const g = (x, y, z, grow = 0) => {
    const yy = clamp(y, y0, y1), W = w(yy) + grow, F = f(yy) + grow, B = b(yy) - grow, c = (F + B) / 2, d = (F - B) / 2, p = n(yy), a = Math.abs(x) / W, q = Math.abs(z - c) / d, r = Math.pow(Math.pow(a, p) + Math.pow(q, p), 1 / p), pz = z - c, len = Math.hypot(x, pz), dy = Math.max(y0 - y, y - y1, 0);
    if (dy > 0) {
      const rc = Math.min(W, d) * .7, R = Math.hypot(r, dy / rc);
      return Math.hypot(len, dy) * (1 - 1 / R);
    }
    return r < 1e-6 ? -Math.min(W, d) : len * (1 - 1 / r);
  };
  return Object.assign(g, {
    w: w,
    f: f,
    b: b,
    n: n,
    y0: y0,
    y1: y1
  });
};

export const PEOPLE = {
  woman: {
    // y, half width, front, back, squareness
    trunk: [ [ .75, .12, .058, -.078, 2.1 ], [ .78, .168, .082, -.1, 2.25 ], [ .81, .177, .09, -.108, 2.35 ], [ .85, .1745, .093, -.11, 2.35 ], [ .9, .165, .094, -.103, 2.35 ], [ .95, .149, .095, -.087, 2.3 ], [ 1, .1325, .094, -.071, 2.25 ], [ 1.05, .1205, .092, -.062, 2.2 ], [ 1.1, .1165, .093, -.061, 2.2 ], [ 1.15, .12, .101, -.069, 2.25 ], [ 1.2, .128, .117, -.081, 2.3 ], [ 1.235, .133, .12, -.088, 2.35 ], [ 1.28, .135, .1, -.093, 2.4 ], [ 1.32, .128, .07, -.091, 2.3 ], [ 1.36, .095, .042, -.08, 2.2 ], [ 1.4, .06, .022, -.066, 2 ] ],
    neck: [ .0475, .0455 ],
    shoulderR: .0435,
    trap: .038,
    arm: [ [ 0, .037, .042 ], [ .05, .0405, .0455 ], [ .09, .0395, .045 ], [ .16, .035, .0415 ], [ .27, .0325, .0365 ], [ .312, .0333, .0345 ], [ .36, .034, .0345 ], [ .42, .0302, .0312 ], [ .49, .0235, .0245 ], [ .552, .0205, .0165 ] ],
    leg: [ [ .05, .03, .034 ], [ .09, .033, .038 ], [ .16, .0385, .046 ], [ .24, .046, .055 ], [ .32, .0515, .0605 ], [ .4, .053, .0615 ], [ .44, .0525, .0605 ], [ .4724, .053, .061 ], [ .52, .0565, .064 ], [ .6, .0665, .075 ], [ .7, .079, .085 ], [ .76, .0825, .088 ], [ .8, .079, .086 ], [ .84, .066, .074 ], [ .88, .045, .05 ] ],
    legC: [ [ .05, 0, -.006 ], [ .16, 0, -.011 ], [ .24, 0, -.015 ], [ .36, 0, -.016 ], [ .47, -.001, -.004 ], [ .6, -.006, .003 ], [ .7, -.012, .001 ], [ .76, -.0145, -.004 ], [ .8, -.017, -.009 ], [ .88, -.024, -.012 ] ]
  },
  man: {
    trunk: [ [ .75, .115, .058, -.074, 2.1 ], [ .78, .157, .08, -.092, 2.3 ], [ .81, .165, .087, -.098, 2.4 ], [ .85, .164, .09, -.101, 2.4 ], [ .9, .159, .091, -.097, 2.4 ], [ .95, .151, .093, -.085, 2.4 ], [ 1, .1445, .095, -.077, 2.4 ], [ 1.05, .1415, .096, -.073, 2.4 ], [ 1.1, .142, .099, -.074, 2.4 ], [ 1.15, .147, .105, -.081, 2.45 ], [ 1.2, .153, .111, -.09, 2.5 ], [ 1.25, .1575, .11, -.099, 2.55 ], [ 1.3, .156, .096, -.103, 2.5 ], [ 1.335, .141, .073, -.099, 2.4 ], [ 1.37, .108, .046, -.086, 2.25 ], [ 1.41, .066, .026, -.072, 2 ] ],
    neck: [ .059, .056 ],
    shoulderR: .052,
    trap: .047,
    arm: [ [ 0, .044, .049 ], [ .05, .049, .0545 ], [ .09, .048, .054 ], [ .16, .044, .0505 ], [ .27, .0395, .044 ], [ .312, .041, .0415 ], [ .36, .042, .0415 ], [ .42, .038, .0375 ], [ .49, .029, .029 ], [ .552, .0245, .02 ] ],
    leg: [ [ .05, .033, .037 ], [ .09, .036, .042 ], [ .16, .042, .049 ], [ .24, .05, .059 ], [ .32, .0555, .065 ], [ .4, .057, .065 ], [ .44, .0565, .0645 ], [ .4724, .0575, .0655 ], [ .52, .061, .0695 ], [ .6, .0695, .079 ], [ .7, .079, .0865 ], [ .76, .082, .089 ], [ .8, .077, .085 ], [ .84, .064, .072 ], [ .88, .044, .049 ] ],
    legC: [ [ .05, 0, -.006 ], [ .16, 0, -.011 ], [ .24, 0, -.015 ], [ .36, 0, -.016 ], [ .47, 0, -.004 ], [ .6, -.003, .003 ], [ .7, -.007, .001 ], [ .76, -.009, -.004 ], [ .8, -.011, -.008 ], [ .88, -.018, -.01 ] ]
  },
  boy: {
    trunk: [ [ .735, .12, .056, -.07, 2.1 ], [ .77, .158, .076, -.086, 2.3 ], [ .8, .166, .085, -.093, 2.4 ], [ .86, .163, .089, -.095, 2.4 ], [ .92, .156, .094, -.087, 2.4 ], [ .98, .149, .099, -.079, 2.4 ], [ 1.05, .1455, .102, -.076, 2.4 ], [ 1.12, .147, .102, -.08, 2.4 ], [ 1.19, .15, .102, -.088, 2.45 ], [ 1.25, .149, .097, -.092, 2.45 ], [ 1.3, .144, .083, -.093, 2.4 ], [ 1.335, .13, .063, -.088, 2.3 ], [ 1.37, .098, .041, -.077, 2.2 ], [ 1.41, .06, .024, -.064, 2 ] ],
    neck: [ .05, .048 ],
    shoulderR: .045,
    trap: .041,
    arm: [ [ 0, .038, .042 ], [ .05, .0415, .0455 ], [ .09, .0405, .0445 ], [ .16, .0375, .0415 ], [ .27, .035, .0375 ], [ .312, .036, .036 ], [ .36, .0365, .036 ], [ .42, .0335, .033 ], [ .49, .0265, .0265 ], [ .552, .023, .019 ] ],
    leg: [ [ .05, .033, .037 ], [ .09, .0355, .04 ], [ .16, .0405, .047 ], [ .24, .047, .055 ], [ .32, .052, .06 ], [ .4, .0535, .0605 ], [ .44, .054, .0605 ], [ .4724, .055, .062 ], [ .52, .058, .065 ], [ .6, .066, .0735 ], [ .7, .0755, .0815 ], [ .76, .078, .084 ], [ .8, .073, .08 ], [ .84, .061, .068 ], [ .88, .043, .048 ] ],
    legC: [ [ .05, 0, -.006 ], [ .24, 0, -.013 ], [ .36, 0, -.014 ], [ .47, 0, -.004 ], [ .6, -.004, .003 ], [ .7, -.008, .001 ], [ .76, -.011, -.004 ], [ .8, -.013, -.007 ], [ .88, -.02, -.01 ] ]
  }
};

// her hip joints sit wider for her size: the legs come in under her instead of spreading
PEOPLE.girl = {
  ...PEOPLE.boy,
  leg: PEOPLE.boy.leg.map(([y, a, b]) => [ y, a * mix(1, .95, smooth(.5, .76, y)), b ]),
  legC: [ [ .05, 0, -.006 ], [ .24, -.002, -.013 ], [ .36, -.004, -.014 ], [ .47, -.006, -.004 ], [ .6, -.013, .003 ], [ .7, -.019, .001 ], [ .76, -.022, -.004 ], [ .8, -.024, -.007 ], [ .88, -.031, -.01 ] ]
};

export function anatomy(type) {
  const K = skeleton(type), D = PEOPLE[type], trunk = slab(D.trunk), aX = track(D.arm.map(r => [ r[0], r[1] ])), aZ = track(D.arm.map(r => [ r[0], r[2] ])), lX = track(D.leg.map(r => [ r[0], r[1] ])), lZ = track(D.leg.map(r => [ r[0], r[2] ])), cX = track(D.legC.map(r => [ r[0], r[1] ])), cZ = track(D.legC.map(r => [ r[0], r[2] ])), Ltot = K.U + K.F;
  const armAt = (x, y, z) => {
    const px = x - K.S[0], py = y - K.S[1];
    return [ px * K.dir[0] + py * K.dir[1], px * -K.dir[1] + py * K.dir[0], z ];
  };
  const arm = (x, y, z, gx = 0, gz = gx) => {
    const px = x - K.S[0], py = y - K.S[1], t = px * K.dir[0] + py * K.dir[1], u = px * -K.dir[1] + py * K.dir[0], tt = clamp(t, 0, Ltot), rx = aX(tt) + gx, rz = aZ(tt) + gz, o = Math.max(-t, t - Ltot, 0), w = z + .004, r = Math.hypot(u / rx, w / rz, o / Math.min(rx, rz));
    return r < 1e-6 ? -Math.min(rx, rz) : Math.hypot(u, w, o) * (1 - 1 / r);
  };
  const leg = (x, y, z, g = 0) => {
    const yy = clamp(y, .05, .88), cx = K.hx + cX(yy), cz = cZ(yy), rx = lX(yy) + g, rz = lZ(yy) + g, px = x - cx, pz = z - cz, o = Math.max(.05 - y, y - .88, 0), r = Math.hypot(px / rx, pz / rz, o / Math.min(rx, rz));
    return r < 1e-6 ? -Math.min(rx, rz) : Math.hypot(px, pz, o) * (1 - 1 / r);
  };
  const neck = (x, y, z) => {
    const t = clamp((y - 1.36) / .14), r = mix(D.neck[0], D.neck[1], t), cz = mix(-.022, .004, t), o = Math.max(1.3 - y, y - 1.52, 0), e = Math.hypot(x, z - cz) - r;
    return o > 0 ? Math.hypot(Math.max(e, 0), o) : e;
  };
  const girdle = (x, y, z) => cone(x, y, z, [ .03, 1.398, -.02 ], [ K.S[0] - .01, K.S[1] - .008, -.006 ], D.trap, D.shoulderR - .003);
  // the bare figure (a tailor's dummy: what the cloth lies on)
    const skin = (X, y, z, pit = .042) => {
    const x = Math.abs(X);
    let d = trunk(x, y, z);
    if (y > 1.2) {
      d = smin(d, neck(x, y, z), .03);
      d = smin(d, girdle(x, y, z), .035);
    }
    if (x > .06) d = smin(d, arm(x, y, z), y > 1.2 ? pit < .042 && armAt(x, y, z)[1] < 0 ? mix(.042, pit, smooth(0, -.02, armAt(x, y, z)[1])) : .042 : .004);
    if (y < .95) d = smin(d, leg(x, y, z), .006 + .034 * smooth(.12, .03, x));
    return d;
  };
  return {
    K: K,
    D: D,
    trunk: trunk,
    arm: arm,
    armAt: armAt,
    leg: leg,
    neck: neck,
    girdle: girdle,
    skin: skin,
    lX: lX,
    lZ: lZ,
    cX: cX,
    cZ: cZ,
    aX: aX,
    aZ: aZ,
    Ltot: Ltot
  };
}

// a field read off a grid: many times faster than the formula, exact enough for cloth to lie on
export function gridded(f, [x0, y0, z0, x1, y1, z1], h = .005) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, G = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) G[i + nx * (j + ny * k)] = f(x0 + i * h, y0 + j * h, z0 + k * h);
  return (x, y, z) => {
    let a = (x - x0) / h, b = (y - y0) / h, c = (z - z0) / h;
    a = a < 0 ? 0 : a > nx - 1.001 ? nx - 1.001 : a;
    b = b < 0 ? 0 : b > ny - 1.001 ? ny - 1.001 : b;
    c = c < 0 ? 0 : c > nz - 1.001 ? nz - 1.001 : c;
    const i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k, o = i + nx * (j + ny * k), p = o + nx * ny, L = q => {
      const A = G[q] + (G[q + 1] - G[q]) * u, B = G[q + nx] + (G[q + nx + 1] - G[q + nx]) * u;
      return A + (B - A) * v;
    }, A = L(o);
    return A + (L(p) - A) * w;
  };
}
