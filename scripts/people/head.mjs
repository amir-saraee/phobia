// The head, sculpted as one solid: skull, face, lids, nose, lips, ears and the top of the neck. Head space: metres, the origin in the middle of
// the skull, +z the way it looks, pupils at y=.005. Everything above the hairline is the same on every build, so hair and hats fit all of them.
import * as L from "./lib.mjs";

import { anatomy } from "./people.mjs";

import { FIT } from "./wear.mjs";

import { LOOSE } from "./blouson.mjs";

const {clamp: clamp, mix: mix, smooth: smooth, smin: smin, smax: smax, ell: ell, cone: cone, track: track, noise: noise} = L, {sqrt: sqrt, abs: abs, exp: exp, hypot: hypot, max: max, min: min, PI: PI, sin: sin, cos: cos, atan2: atan2} = Math;

import { EYE, LIDS, FACES, lidBase, lidUp, lidLow as lidLo, lidFold, mouthOf } from "../../src/3d/human-face.js";

export { EYE };

const lids = LIDS, SHAPE = FACES, mouthMap = mouthOf, G = (x, s) => exp(-(x * x) / (s * s)), lidT = x => clamp((x - lids.in) / (lids.out - lids.in));

export function head(type) {
  const S = SHAPE[type], A = anatomy(type), hs = {
    man: 1,
    woman: .97,
    boy: 1.16,
    girl: 1.18
  }[type], M = mouthMap(S), dy = S.noseL, {seam: seam, up: up, low: lo, W: W} = M;
  // the neck, down into the shoulders: the body's own shape, with the two cords from behind the ear to the breastbone and the collar bones
    const neck = (X, Y, Z) => {
    // (slimmer under the jaw than where it leaves the shirt, so that the jaw has an edge)
    const x = abs(X) * hs / mix(1, S.neckW, smooth(-.125, -.082, Y)), y = 1.49 + hs * (Y + .0555), z = Z * hs;
    let d = smin(smin(A.neck(x, y, z), A.trunk(x, y, z), .03), A.girdle(x, y, z), .035);
    if (y > 1.52) return A.neck(x, y, z) / hs;
    const t = clamp((y - 1.385) / .095), cx = mix(.01, .043, t), cz = mix(.026, -.01, t);
    d = smin(d, hypot(x - cx, z - cz - (A.D.neck[0] - .0475) * .8) - mix(.006, .009, t), .014);
    d = smin(d, cone(x, y, z, [ .014, 1.376, .018 ], [ .105, 1.392, -.012 ], .007, .006), .012);
    return (d + .0016 * smooth(1.4, 1.37, y)) / hs;
  };
  // how much of it shows in, or lies just under, the widest neckline there is
    const holes = [ FIT[type] && FIT[type].tee && FIT[type].tee.neck, LOOSE[type].neck ].filter(Boolean), collar = (X, Y, Z) => {
    const x = X * hs, y = 1.49 + hs * (Y + .0555), z = Z * hs;
    return min(...holes.map(q => ell(x, y - q[1], z - q[2], q[3] + .013, q[4] + .013, q[5] + .013))) / hs;
  };
  // ---- the ear, in its own flat frame: u back, v up, w away from the head ----
    const eo = [ .0672, -.013, -.0065 ], lean = .2, flare = .38, cl = cos(lean), sl = sin(lean), cf = cos(flare), sf = sin(flare);
  // the rim: out of the bowl, over the top, down the back, into the lobe
    const HX = [ [ .006, -.001, 6e-4 ], [ .001, .003, .0022 ], [ -.002, .0115, .004 ], [ -5e-4, .0205, .005 ], [ .0055, .0275, .0055 ], [ .014, .03, .0056 ], [ .0215, .0265, .0052 ], [ .0258, .018, .0046 ], [ .0262, .008, .004 ], [ .0232, -.003, .0034 ], [ .018, -.013, .0028 ], [ .0128, -.0205, .0022 ] ];
  // the inner ridge, forked at the top
    const AH = [ [ .0168, -.0105, .003 ], [ .0186, -.003, .004 ], [ .0182, .005, .0044 ], [ .016, .012, .0042 ], [ .014, .0185, .0034 ] ], AF = [ [ .0168, .01, .0042 ], [ .011, .0128, .0036 ], [ .005, .014, .0024 ] ];
  const curve = (P, m) => {
    const o = [], n = P.length - 1;
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
      const t = k / m, p = [ P[max(0, i - 1)], P[i], P[i + 1], P[min(n, i + 2)] ];
      o.push([ 0, 1, 2 ].map(j => .5 * (2 * p[1][j] + (p[2][j] - p[0][j]) * t + (2 * p[0][j] - 5 * p[1][j] + 4 * p[2][j] - p[3][j]) * t * t + (3 * p[1][j] - p[0][j] - 3 * p[2][j] + p[3][j]) * t * t * t)));
    }
    o.push(P[n]);
    return o;
  };
  const HXc = curve(HX, 3), AHc = curve(AH, 2);
  const chain = (P, u, v, w, r0, r1) => {
    let b = 9;
    const n = P.length - 1;
    for (let i = 0; i < n; i++) {
      const a = P[i], c = P[i + 1], ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], h = clamp(((u - a[0]) * ux + (v - a[1]) * uy + (w - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)), t = (i + h) / n, d = hypot(u - a[0] - ux * h, v - a[1] - uy * h, w - a[2] - uz * h) - mix(r0, r1, t);
      b = i ? smin(b, d, 8e-4) : d;
    }
    return b;
  };
  const earAt = (x, y, z) => {
    const X = x - eo[0], Y = y - eo[1], Z = z - eo[2], v = Y * cl + Z * sl, b = -(Z * cl - Y * sl);
    return [ b * cf + X * sf, v, X * cf - b * sf ];
  };
  const ear = (x, y, z) => {
    const [u, v, w] = earAt(x, y, z);
    if (u < -.022 || u > .046 || abs(v - .002) > .046 || w < -.03 || w > .03) return max(hypot(max(0, abs(u - .012) - .024), max(0, abs(v - .002) - .038), max(0, abs(w) - .018)), .004);
    // the plate it is cut from, dished toward the hole
        const cu = u - .0118, cv = v - .0045, rv = cv > 0 ? .0245 : .0265, ru = .0152 + (cv < 0 ? -.0045 * smooth(0, -.022, cv) : 0), q = hypot(cu / ru, cv / rv), out = (q - 1) * min(ru, rv) * .9, bow = .0034 * q * q - 2e-4;
    let d = smax(out, abs(w - bow) - .0015, .0024);
    d = smin(d, chain(HXc, u, v, w, .0017, .002), .0014);
    d = smin(d, chain(AHc, u, v, w, .0019, .0019), .0026);
    d = smin(d, chain(AF, u, v, w, .0016, .001), .0024);
    d = smin(d, ell(u - .0085, v + .0215, w - .0012, .0062, .0066, .003), .0036);
 // lobe
        d = smin(d, ell(u - .014, v + .013, w - .003, .0036, .0034, .0026), .0024);
 // the bump over the lobe
    // the bowl goes in, the hollow between rim and ridge
        d = smax(d, -ell(u - .0092, v + .0015, w - .005, .0062, .0088, .0078), .0018);
    d = smax(d, -chain([ [ .0215, .0195, .0052 ], [ .0232, .011, .0046 ], [ .0222, .001, .004 ] ], u, v, w, .0014, .001), .0012);
    d = smin(d, ell(u - 8e-4, v + .004, w - .004, .0026, .0048, .0032), .002);
 // the flap in front of the hole
    // behind, where it grows out of the head
        d = smin(d, ell(u - .007, v + 5e-4, w + .005, .007, .0165, .006), .0036);
    return d;
  };
  const zLid = EYE.r + EYE.lid;
  function f(X, y, z, open = 0) {
    const x = abs(X);
    // ---- skull ----
        let d = ell(x, y - .03, z + .012, .0735, .083, .088);
    d = smin(d, ell(x, y - .045, z + .02, .0762, .056, .072), .012);
    d = smin(d, ell(x, y - .005, z + .043, .06, .052, .057), .02);
    {
      const a = x / .0600, b = abs(y - .040) / .058, c = z > .016 ? (z - .016) / .0695 : (.016 - z) / .055, q = Math.pow(Math.pow(a, 2.5) + Math.pow(b, 2.5) + Math.pow(c, 2.5), .4), r = hypot(x, y - .040, z - .016);
      d = smin(d, q > 1e-6 ? (q - 1) * r / q : -.05, .016);
    }
    if (y < .06 && z > -.06) {
      // ---- the masses of the face ----
      const x0 = abs(X), x = x0 / mix(1, S.slim, smooth(.03, -.02, y) * smooth(-.055, -.01, z));
 // how narrow it is from the cheekbones down
            let m = ell(x, y + .018, z - .028, .056, .048, .052);
      m = smin(m, ell(x, y + .062, z - .034, .037 + .004 * (S.jaw - .0425) / .006, max(.038, -.049 - S.chinY), .050), .03);
      const J = [ S.jaw, S.jawY, S.jawZ ];
      // (its edge runs low from the chin and turns up only near the angle, so it stands clear of the neck)
      const Q = [ mix(S.chinW * .7, S.jaw, .62), mix(S.chinY, S.jawY, .30) + .001, mix(S.chinZ - .004, S.jawZ, .47) ];
      m = smin(m, cone(x, y, z, [ S.chinW * .62, S.chinY, S.chinZ - .003 ], Q, .0128, .0106), .02);
      m = smin(m, cone(x, y, z, Q, J, .0106, S.jawR), .018);
      m = smin(m, cone(x, y, z, J, [ .056, -.022, -.004 ], S.jawR, .0095), .022);
      m = smin(m, ell(x - S.zyg, y + .0125, z - .044, .0182, .013, .0275), .022);
      m = smin(m, cone(x, y, z, [ .054, -.0115, .044 ], [ .066, -.011, .002 ], .01, .007), .016);
      m = smin(m, ell(x - .0345, y + .03, z - .057, .0195, .02, .02 * (.9 + .1 * S.cheek)), .022);
 // the cheek
            m = smin(m, ell(x - .036, y + .047, z - .04, .0165 * S.fat, .027, .029), .026);
 // and the soft of it, down to the jaw
            m = smin(m, ell(x - .047, y + .037, z - .014, .0135 * S.fat, .028, .027), .024);
      m = smin(m, ell(x, y - S.chinY, z - S.chinZ, S.chinW, .0135, S.chinR + .001), .02);
      m = smin(m, ell(x, y - S.mouthY, z - .0745, .025, .021, .0175), .022);
 // the teeth under the lips
            d = smin(d, m, .028);
    }
    // ---- brow, sockets ----
        if (z > .03 && y < .055 && y > -.075) {
      d = smin(d, ell(x - .025, y - .0215, z - .0742, .024, .0085 + .001 * S.brow, .0066 + .004 * S.brow), .022);
      d = smin(d, ell(x, y - .02, z - .079, .013, .012, .0078 + .002 * S.brow), .018);
      const ex = x - EYE.x, ey = y - EYE.y, ez = z - EYE.z;
      d = smax(d, -ell(ex + .001, ey - .0042, ez - .0205, .0195, .0092, .0098), .013);
      d = smax(d, -ell(x - .0148, y - .0065, z - .09, .0056, .0095, .0082), .01);
      d = smin(d, ell(x - .0320, y + .0125, z - .0700, .0170, .0085, .0098), .012);
      // the lids lie on the globe
            const g = hypot(ex, ey, ez);
      d = smin(d, g - zLid, mix(.015, .006, smooth(-.006, .004, ey)));
      // ---- nose ----
            const Y = y - 0;
      let n = cone(x, Y, z, [ 0, .0135, .0808 ], [ 0, -.0215 - dy, .0980 + .0045 * (S.nose - 1) ], .0056 * S.noseW, .0060 * S.noseW);
      n = smin(n, cone(x, Y, z, [ .0050, .006, .0735 ], [ .0080 * S.noseW, -.0225 - dy, .0825 ], .0052, .0066), .010);
      const pz = .0992 + .0045 * (S.nose - 1) * 2;
      n = smin(n, ell(x, Y + .0264 + dy, z - pz, S.tip, .0078, .0084), .008);
      n = smin(n, cone(x, Y, z, [ 0, -.0325 - dy, pz + .0015 ], [ 0, -.0382 - dy, .0915 ], .0036, .004), .004);
      const al = cone(x, Y, z, [ .0068 * S.noseW, -.0314 - dy, .0975 ], [ .0106 * S.noseW, -.0328 - dy, .0872 ], .004, .005);
      const na = smin(n, al, .006);
      d = smin(d, n, .0085);
      d = smin(d, na, .0028);
      d = smax(d, -ell(x - .0066 * S.noseW, Y + .0374 + dy, z - .0945, .0031, .0040, .0056), .0012);
      d += 4e-4 * G(hypot(x - .0162 * S.noseW, (Y + .033 + dy) * .8), .0036) * smooth(.07, .08, z);
      d += 4e-4 * G(x - .0098 * S.noseW - .1 * max(0, Y + .0275 + dy), .0022) * G(Y + .0262 + dy, .003) * smooth(.082, .09, z);
      // ---- crease of the upper lid, bag of the lower ----
            if (g < .026) {
        const t = lidT(x), cy = lidBase(x) + .0106 * Math.pow(max(.02, sin(PI * Math.pow(t * .94 + .03, .8))), .55);
        d += .0008 * G(y - cy, .0021) * smooth(-.02, .12, t) * smooth(1, .8, t) * smooth(.066, .074, z);
        d -= 25e-5 * G(y - (lidLo(x) - .0052), .003) * smooth(0, .25, t) * smooth(1, .75, t);
      }
    }
    // ---- mouth ----
        if (z > .045 && y < -.03 && y > -.105) {
      const q = smooth(.045, .066, z), sy = seam(x), U = up(x), D = lo(x), u = min(1, x / W), e = max(0, 1 - u * u);
      let h = 0;
      const v = y - sy;
      if (v >= 0) {
        const t = v / max(U, .0012);
        if (U > 3e-4) h += Math.pow(e, .6) * (t < 1 ? .0036 * S.lipU * (1 - .5 * Math.pow(1 - min(1, t / .42), 2)) * (t < .42 ? 1 : mix(1, .52, smooth(.42, 1, t))) : .0036 * S.lipU * .52 * exp(-Math.pow((v - U) / .0036, 2) * 1));
        h += 5e-4 * S.lipU * G(x, .0052) * G(v - .003, .0026);
        h += 35e-5 * G(v - U, 8e-4) * Math.pow(e, .4);
      } else {
        const t = -v / max(D, .0012);
        if (D > 3e-4) h += Math.pow(e, .55) * (t < 1 ? .0042 * S.lipL * (1 - .5 * Math.pow(1 - min(1, t / .46), 2)) * (t < .46 ? 1 : mix(1, .2, smooth(.46, 1, t))) : .0042 * S.lipL * .2 * exp(-Math.pow((-v - D) / .003, 2)));
        h += 3e-4 * G(x - .0075, .006) * G(v + .0048, .0032);
      }
      h -= .001 * G(x - W - 8e-4, .0032) * G(v - 2e-4, .0032);
      h += 4e-4 * G(x - W - .006, .006) * G(v + .0015, .008);
 // the corners, and the little cushion beside them
            h -= .001 * G(x, .003) * smooth(sy + U - 5e-4, sy + U + .003, y) * smooth(-.0385 - dy, -.0425 - dy, y);
      h += 5e-4 * G(x - .0048, .0022) * smooth(sy + U - 5e-4, sy + U + .003, y) * smooth(-.0385 - dy, -.043 - dy, y);
 // philtrum
            h -= .0019 * G(x, .017) * G(y - (sy - lo(0) - .0058), .0046);
 // over the chin
            d -= h * q;
    }
    if (z > .04 && y < -.022 && y > -.075) {
      const t = clamp((-.03 - y) / .034), lx = mix(.0195, .0325, Math.pow(t, 1.1));
      d += (1e-4 + 3e-4 * S.brow) * G(x - lx, .0060) * smooth(0, .12, t) * smooth(1, .72, t) * smooth(.045, .06, z);
    }
 // from the wing of the nose
        if (y < -.02) d = smin(d, neck(x, y, z), S.neckK);
    // the eyes open
        if (z > EYE.z && x > .012 && x < .052 && abs(y - .005) < .012) {
      const fis = max(y - lidUp(x), lidLo(x) - y, lids.in - x, x - lids.out), fl = ell(x - EYE.x + 4e-4, y - EYE.y, z - EYE.z + .001, .0166, .0128, .0112);
      d = smax(d, -max(fis, -(z - EYE.z), -fl), 6e-4);
    }
    return d;
  }
  const both = (X, y, z) => {
    const d = f(X, y, z), x = abs(X);
    return x > .045 && abs(y + .012) < .05 && abs(z + .018) < .05 ? smin(d, ear(x, y, z), .003) : d;
  };
  return {
    S: S,
    A: A,
    M: M,
    f: f,
    both: both,
    neck: neck,
    collar: collar,
    ear: ear,
    earAt: earAt,
    hs: hs
  };
}

export const inBody = (hs, p) => [ p[0] * hs, 1.49 + hs * (p[1] + .0555), p[2] * hs ];
