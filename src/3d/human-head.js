// The head: the sculpted face and neck (assets/models/people/*-head-*.glb), its
// colours and how it moves, the eyes, the glasses, a beard and what is worn on
// top. Where the lines of a face run is in human-face.js, shared with the kit
// that sculpted it; the hair is human-hair.js.
//
// The face is one mesh, from the crown to under the collar: it hangs on the
// figure's own skeleton, so the neck bends where a neck bends, and there is no
// seam under the jaw. Its shape belongs to the build (woman, man, boy, girl) and
// is shared by everyone of it; everything that differs from one person to the
// next is a colour or an amount in the material.

import * as THREE from "three";
import { weldParts, skinDetail, clothFolds, surfaceDetail, _sstep, pbrMat, BODY_TYPES_3D, _NOISE_GLSL } from "./human-base.js";
import { buildOf, piecesOf, fieldOf, bodyHere, softSkin, BONE_AT } from "./human-body.js";
import { EYE, LIDS, FACES, PART, mouthOf, lipAt, beardAt, flush, movesOf, lidUp, lidLow } from "./human-face.js";
import { buildHair, hangWeights, hairReach, hatRim, hatRoom, hairTone, hairMaterial, furMaterial } from "./human-hair.js";
import { loadGLTF } from "./assets.js";
import { IS_LOW_POWER, shareGeometry } from "./renderer.js";

// From the head JOINT up to the middle of the skull. The pupils land at the
// camera's own eye height: the first-person / third-person contract.
const HEAD_LIFT = 0.0555;

// ---- the shape ----
const _heads = new Map();     // "woman|hi" -> what prepare() makes
const _coming = new Map();
const headKey = (bodyType, low) => buildOf(bodyType) + (low ? "|lo" : "|hi");
function loadHead(bodyType, low) {
  const key = headKey(bodyType, low);
  if (_heads.has(key)) return Promise.resolve(_heads.get(key));
  if (_coming.has(key)) return _coming.get(key);
  const build = buildOf(bodyType);
  const p = loadGLTF(`assets/models/people/${build}-head-${low ? "lo" : "hi"}.glb`).then((gltf) => {
    const made = prepare(piecesOf(gltf)[0], build); shareGeometry(made.geo);
    _heads.set(key, made); _coming.delete(key);
    return made;
  });
  p.catch(() => _coming.delete(key));
  _coming.set(key, p);
  return p;
}
const headHere = (bodyType, low) => _heads.get(headKey(bodyType, low)) || null;

const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
// Colours that are not skin: linear, before the light.
const PAINT = { white: [0.53, 0.465, 0.42], corner: [0.46, 0.23, 0.19], lash: [0.012, 0.008, 0.007], tooth: [0.70, 0.64, 0.54], gum: [0.38, 0.13, 0.12], tongue: [0.40, 0.14, 0.13], mouth: [0.15, 0.032, 0.028] };
// The white of the eye darkens toward its corners and under the upper lid; the
// globe (EYE_SKIN) and the corners beyond it are shaded by the same numbers.
const whiteAt = (ex, y) => (1 - 0.42 * _sstep(0.0050, 0.0150, Math.abs(ex))) * (0.34 + 0.66 * _sstep(0.0002, 0.0034, lidUp(EYE.x + ex) - y)) * (0.80 + 0.20 * _sstep(-0.52, -0.34, (y - EYE.y) / EYE.r));
function prepare(p, build) {
  const S = FACES[build], M = mouthOf(S), n = p.n, bt = BODY_TYPES_3D[build], k = bt.head * bt.h;
  const P = new Float32Array(n * 3), part = new Uint8Array(n), face = new Float32Array(n * 4);
  const tint = new Uint8Array(n * 4), paint = new Uint8Array(n * 4), hair = new Uint8Array(n * 4), c = [1, 1, 1];
  const put = (i, col, wet, inside) => { for (let j = 0; j < 3; j++) paint[i * 4 + j] = byte(Math.sqrt(col[j])); paint[i * 4 + 3] = 255; tint[i * 4 + 3] = byte(wet); hair[i * 4 + 3] = byte(inside); };
  for (let i = 0; i < n; i++) {
    // (the files stand in the body's own space, like its clothes; the face is worked out in the skull's)
    const x = p.position[i * 3] / k, y = (p.position[i * 3 + 1] / bt.h - 1.49) / bt.head - HEAD_LIFT, z = p.position[i * 3 + 2] / k;
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    const q = part[i] = Math.round(p.shade[i * 4 + 1] / 20), open = 1 - p.shade[i * 4] / 255, ax = Math.abs(x), skin = q === PART.skin || q === PART.lower || q === PART.ear;
    face[i * 4 + 2] = skin && q !== PART.ear ? lipAt(M, x, y, z) : 4; face[i * 4 + 3] = open;
    flush(S, M, x, y, z, c);
    for (let j = 0; j < 3; j++) tint[i * 4 + j] = byte(c[j] / 1.275);
    if (skin) {
      // the edge of the upper lid stays light, for when it comes down
      if (z > 0.06 && ax > LIDS.in && ax < LIDS.out && y > 0 && y - lidUp(ax) < 0.006) face[i * 4 + 3] = Math.max(open, 0.80);
      const r = Math.hypot(x, y, z), th = Math.abs(Math.atan2(x, z)), reach = hairReach(th), ph = Math.acos(Math.max(-1, Math.min(1, y / r)));
      hair[i * 4] = q === PART.ear ? 0 : byte(0.5 + (reach - ph) * 1.5);   // (how far inside the hairline)
      const [b, t] = q === PART.ear ? [0, 0] : beardAt(S, M, x, y, z);
      hair[i * 4 + 1] = byte(b); hair[i * 4 + 2] = byte(t);
      // forehead, nose and chin are a little oilier than the rest
      tint[i * 4 + 3] = byte(z < 0.05 ? 0 : Math.max(Math.exp(-((ax / 0.030) ** 2 + ((y - 0.045) / 0.030) ** 2)), Math.exp(-((ax / 0.010) ** 2 + ((y + 0.012) / 0.028) ** 2)), 0.6 * Math.exp(-((ax / 0.013) ** 2 + ((y - S.chinY - 0.004) / 0.012) ** 2))));
    } else if (q === PART.white) {
      // (they face the way the globe beside them does, so that no edge shows where it ends)
      const nx = x - Math.sign(x) * EYE.x, ny = y - EYE.y, nz = Math.max(0.003, z - EYE.z), l = Math.hypot(nx, ny, nz); p.normal[i * 3] = nx / l; p.normal[i * 3 + 1] = ny / l; p.normal[i * 3 + 2] = nz / l;
      face[i * 4 + 3] = 1; const e = _sstep(LIDS.in + 0.0050, LIDS.in + 0.0008, ax), s = whiteAt(ax - EYE.x, y); put(i, PAINT.white.map((w, j) => (w + (PAINT.corner[j] - w) * e) * s), 1, 0); }
    else if (q === PART.lash || q === PART.lashLow) put(i, PAINT.lash, 0, 0);
    else if (q === PART.tooth || q === PART.toothLow) { put(i, PAINT.tooth, 1, 1); face[i * 4 + 3] = 0.62 - 7 * Math.max(0, ax - 0.010); face[i * 4 + 1] = 20 + (q === PART.tooth ? y - M.Y - 0.0064 : M.Y - 0.0082 - y) / 0.0009; }   // (above 10: a tooth, and how far into the gum)
    else if (q === PART.tongue) { put(i, PAINT.tongue, 0.8, 1); face[i * 4 + 3] = 0.55; }
    else { put(i, PAINT.mouth, 0.8, 1); face[i * 4 + 3] = 0.35; }
  }
  const geo = new THREE.BufferGeometry(), I = p.index;
  geo.setAttribute("position", new THREE.BufferAttribute(P, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(p.normal, 3));
  geo.setAttribute("aFace", new THREE.BufferAttribute(face, 4));
  geo.setAttribute("aTint", new THREE.BufferAttribute(tint, 4, true));
  geo.setAttribute("aPaint", new THREE.BufferAttribute(paint, 4, true));
  geo.setAttribute("aHair", new THREE.BufferAttribute(hair, 4, true));
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(p.skinIndex, 4));
  geo.setAttribute("skinWeight", new THREE.BufferAttribute(p.skinWeight, 4));
  geo.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1));
  addMoves(geo, movesOf(S, M), P, part, I);
  let skull = null, nape = null;
  return {
    geo, build,
    get headPoint() { return skull || (skull = surfaceOf(P, I, part)); },
    // How far back the neck and the clothes come at (x, y), and how high the
    // clothes stand at (x, z), in the head's own space. `size`, `h`: the figure's.
    behind(backAt, size, h) {
      nape = nape || fieldOf(P, I, (t) => part[I[t]] === PART.skin && P[I[t] * 3 + 1] < -0.02 && P[I[t] * 3 + 2] < 0.01, { step: 0.006, from: -0.09, n: 31 });
      return (x, y) => Math.min(nape(x, y), backAt ? backAt(x * size, (y + HEAD_LIFT) * size + 1.49 * h) / size : Infinity);
    },
    under: (topAt, size, h) => (x, z) => (topAt ? (topAt(x * size, z * size) - 1.49 * h) / size - HEAD_LIFT : -Infinity),
  };
}

// What each muscle does to every point, and to the way it faces.
function addMoves(geo, moves, P, part, I) {
  const n = P.length / 3, sum = new Float32Array(n * 3), base = new Float32Array(n * 3), o = { x: 0, y: 0, z: 0 };
  const face3 = (Q, a, b, c, out) => {
    const ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[c] - Q[a], vy = Q[c + 1] - Q[a + 1], vz = Q[c + 2] - Q[a + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx;
  };
  const f = [0, 0, 0], g = [0, 0, 0];
  // which lash a point belongs to, and where that one grows
  const lash = new Int32Array(n).map((_, i) => i), whose = (i) => { while (lash[i] !== i) i = lash[i] = lash[lash[i]]; return i; }, root = new Map();
  const isLash = (i) => part[i] === PART.lash || part[i] === PART.lashLow;
  for (let t = 0; t < I.length; t += 3) if (isLash(I[t])) { lash[whose(I[t])] = whose(I[t + 1]); lash[whose(I[t + 1])] = whose(I[t + 2]); }
  for (let i = 0; i < n; i++) if (isLash(i)) { const k = whose(i), ax = Math.abs(P[i * 3]), d = Math.hypot(ax - EYE.x, P[i * 3 + 1] - EYE.y, P[i * 3 + 2] - EYE.z), r = root.get(k); if (!r || d < r.d) root.set(k, { d, ax }); }
  for (let t = 0; t < I.length; t += 3) { face3(P, I[t] * 3, I[t + 1] * 3, I[t + 2] * 3, f); for (let c = 0; c < 3; c++) { const v = I[t + c] * 3; sum[v] += f[0]; sum[v + 1] += f[1]; sum[v + 2] += f[2]; } }
  for (let v = 0; v < n * 3; v += 3) { const l = Math.hypot(sum[v], sum[v + 1], sum[v + 2]) || 1; base[v] = sum[v] / l; base[v + 1] = sum[v + 1] / l; base[v + 2] = sum[v + 2] / l; }
  const Q = new Float32Array(n * 3), S = new Float32Array(n * 3), moved = new Uint8Array(n), N = geo.attributes.normal.array;
  geo.morphAttributes.position = []; geo.morphAttributes.normal = [];
  for (const m of moves) {
    const d = new Float32Array(n * 3), dn = new Float32Array(n * 3), lid = m.name === "lidUp" || m.name === "lidLow";
    Q.set(P); S.set(sum); moved.fill(0);
    for (let i = 0; i < n; i++) {
      o.x = o.y = o.z = 0; m.at(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], part[i], o, isLash(i) ? root.get(whose(i)).ax : undefined);
      if (Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.z) < 2e-5) continue;
      moved[i] = 1; d[i * 3] = o.x; d[i * 3 + 1] = o.y; d[i * 3 + 2] = o.z; Q[i * 3] += o.x; Q[i * 3 + 1] += o.y; Q[i * 3 + 2] += o.z;
    }
    for (let t = 0; t < I.length; t += 3) {
      if (!moved[I[t]] && !moved[I[t + 1]] && !moved[I[t + 2]]) continue;
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; face3(P, a, b, c, f); face3(Q, a, b, c, g);
      for (const v of [a, b, c]) { S[v] += g[0] - f[0]; S[v + 1] += g[1] - f[1]; S[v + 2] += g[2] - f[2]; moved[v / 3] |= 2; }
    }
    for (let i = 0; i < n; i++) {
      // (a lash keeps its shading)
      if (!moved[i] || part[i] === PART.lash || part[i] === PART.lashLow) continue;
      const v = i * 3, l = Math.hypot(S[v], S[v + 1], S[v + 2]) || 1;
      dn[v] = S[v] / l - base[v]; dn[v + 1] = S[v + 1] / l - base[v + 1]; dn[v + 2] = S[v + 2] / l - base[v + 2];
      if (lid) {
        // a lid lies on the globe: it faces straight out of it, however its few points are strung
        const k = _sstep(0.0004, 0.0030, Math.hypot(d[v], d[v + 1], d[v + 2])), ex = Q[v] - Math.sign(P[v]) * EYE.x, ey = Q[v + 1] - EYE.y, ez = Q[v + 2] - EYE.z, r = Math.hypot(ex, ey, ez) || 1;
        dn[v] += (ex / r - N[v] - dn[v]) * k; dn[v + 1] += (ey / r - N[v + 1] - dn[v + 1]) * k; dn[v + 2] += (ez / r - N[v + 2] - dn[v + 2]) * k;
      }
    }
    const pa = new THREE.BufferAttribute(d, 3); pa.name = m.name;
    geo.morphAttributes.position.push(pa); geo.morphAttributes.normal.push(new THREE.BufferAttribute(dn, 3));
  }
  geo.morphTargetsRelative = true;
}

// The skull as a function of direction: theta round the head (0 = the face,
// positive to the figure's left), phi down from the crown. Hair, hats and
// glasses are laid on it. Ears and the inside of the mouth are not part of it.
// `.sdf(x, y, z)` says how far outside it a point is, along that direction.
function surfaceOf(P, I, part) {
  const NT = 128, NP = 72, R = new Float32Array((NT + 1) * (NP + 1)), TAU = Math.PI * 2;
  const dir = (th, ph) => [Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)];
  const D = []; for (let j = 0; j <= NP; j++) for (let i = 0; i <= NT; i++) D.push(dir(i / NT * TAU, j / NP * Math.PI));
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]]; if (v.some((q) => part[q] !== PART.skin && part[q] !== PART.lower)) continue;
    const q = v.map((a) => [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]]), ph = q.map((a) => Math.acos(a[1] / Math.hypot(...a))), th = q.map((a) => (Math.atan2(a[0], a[2]) + TAU) % TAU);
    let t0 = Math.min(...th), t1 = Math.max(...th); const p0 = Math.min(...ph), p1 = Math.max(...ph);
    if (p0 < 0.10 || p1 > Math.PI - 0.10) { t0 = 0; t1 = TAU; } else if (t1 - t0 > Math.PI) { const w = th.map((a) => (a < Math.PI ? a + TAU : a)); t0 = Math.min(...w); t1 = Math.max(...w); }
    // where the ray through each grid point leaves this triangle
    const [A, B, C] = q, e1 = [0, 1, 2].map((k) => B[k] - A[k]), e2 = [0, 1, 2].map((k) => C[k] - A[k]);
    const N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], dA = N[0] * A[0] + N[1] * A[1] + N[2] * A[2], nn = N[0] * N[0] + N[1] * N[1] + N[2] * N[2];
    for (let j = Math.max(0, Math.ceil(p0 / Math.PI * NP - 0.02)); j <= Math.min(NP, Math.floor(p1 / Math.PI * NP + 0.02)); j++) for (let a = Math.ceil(t0 / TAU * NT - 0.02); a <= Math.floor(t1 / TAU * NT + 0.02); a++) {
      const i = ((a % NT) + NT) % NT, g = j * (NT + 1) + i, d = D[g], den = N[0] * d[0] + N[1] * d[1] + N[2] * d[2]; if (den < 1e-12) continue;
      const r = dA / den; if (r <= R[g]) continue;
      const w = [0, 1, 2].map((k) => d[k] * r - A[k]), c1 = [w[1] * e2[2] - w[2] * e2[1], w[2] * e2[0] - w[0] * e2[2], w[0] * e2[1] - w[1] * e2[0]], c2 = [e1[1] * w[2] - e1[2] * w[1], e1[2] * w[0] - e1[0] * w[2], e1[0] * w[1] - e1[1] * w[0]];
      const u = (c1[0] * N[0] + c1[1] * N[1] + c1[2] * N[2]) / nn, s = (c2[0] * N[0] + c2[1] * N[1] + c2[2] * N[2]) / nn;
      if (u > -0.03 && s > -0.03 && u + s < 1.03) R[g] = r;
    }
  }
  { let s = 0; for (let i = 0; i < NT; i++) s += R[NT + 1 + i]; for (let i = 0; i <= NT; i++) R[i] = s / NT; }   // (the crown itself lies inside a triangle)
  for (let j = 0; j <= NP; j++) R[j * (NT + 1) + NT] = R[j * (NT + 1)];
  for (let i = 0; i <= NT; i++) for (let j = 1; j <= NP; j++) if (!R[j * (NT + 1) + i]) R[j * (NT + 1) + i] = R[(j - 1) * (NT + 1) + i];   // (below the neck)
  const radius = (th, ph) => {
    const a = ((th / TAU % 1) + 1) % 1 * NT, b = Math.max(0, Math.min(NP - 1e-6, ph / Math.PI * NP)), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, g = j * (NT + 1) + i;
    return (R[g] * (1 - u) + R[g + 1] * u) * (1 - v) + (R[g + NT + 1] * (1 - u) + R[g + NT + 2] * u) * v;
  };
  const at = (th, ph) => { const r = radius(th, ph), s = Math.sin(ph); return new THREE.Vector3(s * Math.sin(th) * r, Math.cos(ph) * r, s * Math.cos(th) * r); };
  at.radius = radius;
  at.sdf = (x, y, z) => { const r = Math.hypot(x, y, z) || 1e-6; return r - radius(Math.atan2(x, z), Math.acos(Math.max(-1, Math.min(1, y / r)))); };
  return at;
}

// ---- the skin of it ----
const FACE_SKIN = `#include <map_fragment>
float fcN = cfNoise(vHeadP * 1150.0);
diffuseColor.rgb *= vTint.rgb * 1.275;
float brM = 0.0;
// the lips: the skin's own colour, redder; fine creases across them, a dark line between
float fcL = 1.0 - smoothstep(0.80, 1.14, vFace.z);
if (fcL > 0.0) {
  float fcC = cfNoise(vec3(vHeadP.x * 1900.0, vHeadP.y * 260.0, 2.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, (diffuseColor.rgb * vec3(0.86, 0.52, 0.54) + vec3(0.030, 0.004, 0.008) * smoothstep(0.02, 0.30, diffuseColor.g)) * (0.95 + 0.10 * fcC), fcL * 0.92);
  diffuseColor.rgb *= 1.0 - vec3(0.42, 0.52, 0.50) * (1.0 - smoothstep(0.02, 0.24, vFace.z));
}
// hair on the scalp and the jaw, as deep as it shows between the locks
float fcS = smoothstep(-0.030, 0.055, (vHair.x - 0.5) / 1.5 + (cfNoise(vHeadP * vec3(1500.0, 460.0, 460.0)) - 0.5) * 0.07) * uScalp;
diffuseColor.rgb = mix(diffuseColor.rgb, uHair.rgb * (0.50 + 0.30 * fcN), fcS);
float fcB = max(vHair.y * uBeard.x, vHair.z * uBeard.y);
if (fcB > 0.0) {
  vec3 bdP = vHeadP * 1900.0; float bdW = clamp(length(fwidth(bdP)) - 0.6, 0.0, 1.0);
  float bdD = mix(smoothstep(0.50, 0.72, cfNoise(bdP)), 0.36, bdW);
  diffuseColor.rgb = mix(diffuseColor.rgb, uHair.rgb * 0.62 + diffuseColor.rgb * vec3(0.16, 0.17, 0.19), fcB * (0.60 + 0.40 * bdD));
}
// the eyebrows, hair by hair: up at the nose, lying down toward the tail. Worked
// out by the pixel from where the point sits on the skull, so the edge is a
// clean curve however coarse the face is (uBrowT: how full it is).
float brX = abs(vHeadP.x), brU = (brX - 0.0122) / 0.0455;
if (brU > -0.12 && brU < 1.12 && vHeadP.z > 0.03 && vHeadP.y > 0.008 && vHeadP.y < 0.036) {
  float brC = clamp(brU, 0.0, 1.0);
  float brY = 0.0212 + 0.0092 * brC - 0.0024 * brC * brC - 0.0118 * brC * brC * brC * brC;
  float brT = uBrowT * mix(mix(0.0030, 0.0036, smoothstep(0.0, 0.30, brC)), 0.0007, smoothstep(0.34, 1.0, brC));
  float brV = (vHeadP.y - brY) / brT, brPx = fwidth(vHeadP.y) / brT;
  float brLie = mix(1.25, 0.10, smoothstep(0.0, 0.42, brC)) - 0.35 * brV * smoothstep(0.10, 0.5, brC);
  vec2 brQ = vec2(brX - 0.0122, vHeadP.y - brY) * 1000.0;            // (millimetres)
  float brS = brQ.x * sin(brLie) - brQ.y * cos(brLie), brL = brQ.x * cos(brLie) + brQ.y * sin(brLie);
  float brW = clamp(length(fwidth(brQ)) * 2.6 - 0.55, 0.0, 1.0);        // (finer than a pixel: an even tone)
  float brA = cfNoise(vec3(brS * 4.6, brL * 0.42, 7.0)), brB = cfNoise(vec3(brS * 7.3 + 3.0, brL * 0.55, 19.0));
  float brH = mix(smoothstep(0.38, 0.62, max(brA, brB * 0.94)), 0.80, brW);
  // thin at the head and the edges, thickest in the body of it
  float brE = smoothstep(1.18 + brPx, 0.30, abs(brV + (brA - 0.5) * 0.5)) * smoothstep(-0.07, 0.20, brU + (brB - 0.5) * 0.10) * smoothstep(1.06, 0.70, brU);
  brM = clamp(brE * 1.25, 0.0, 1.0) * uBrow.a * (0.26 + 0.74 * brH);
  diffuseColor.rgb = mix(diffuseColor.rgb, uBrow.rgb, brM);
}
// the fold of the upper lid, and the line the lashes stand in
if (brX > 0.0150 && brX < 0.0500 && vHeadP.z > 0.060 && vPaint.a < 0.5) {
  float ldT = clamp((brX - 0.0165) / 0.0303, 0.0, 1.0), ldB = mix(0.0028, 0.0062, ldT);
  float ldU = ldB + 0.0066 * pow(max(0.0, sin(3.14159 * pow(ldT, 0.84))), 0.74), ldF = ldB + 0.0106 * pow(max(0.02, sin(3.14159 * pow(ldT * 0.94 + 0.03, 0.80))), 0.55);
  float ldP = fwidth(vHeadP.y), ldW = 0.00055 + ldP * 0.5, ldE = smoothstep(0.02, 0.16, ldT);
  float ldC = exp(-pow((vHeadP.y - ldF) / (0.00065 + ldP * 0.5), 2.0)) * smoothstep(0.03, 0.22, ldT) * smoothstep(1.0, 0.82, ldT);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.52, 0.48), 0.62 * ldC);
  float ldL = smoothstep(ldW * 2.2, ldW * 0.4, vHeadP.y - ldU) * smoothstep(-0.0011, -0.0003, vHeadP.y - ldU) * ldE * smoothstep(1.0, 0.95, ldT);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.013, 0.011), ldL * uLash);
}
// what is not skin: lashes, teeth, the wet corners of the eye
diffuseColor.rgb = mix(diffuseColor.rgb, vPaint.rgb * vPaint.rgb * mix(1.0, uMouth, vHair.w), vPaint.a);
if (vFace.y > 10.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${PAINT.gum.join(", ")}) * uMouth, smoothstep(-0.7, 0.7, vFace.y - 20.0));`;
function faceShade(material, u) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    if (prev) prev.call(this, shader, renderer);
    Object.assign(shader.uniforms, u);
    const V = "varying vec4 vFace, vTint, vPaint, vHair;\nvarying vec3 vHeadP;";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 aFace, aTint, aPaint, aHair;\n${V}`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFace = aFace; vTint = aTint; vPaint = aPaint; vHair = aHair; vHeadP = position;");
    shader.fragmentShader = softSkin(shader.fragmentShader)
      .replace("#include <common>", `#include <common>\n${V}\nuniform vec4 uHair, uBrow;\nuniform float uBrowT, uLash;\nuniform vec2 uBeard;\nuniform float uScalp, uMouth;${shader.fragmentShader.includes("float cfNoise") ? "" : _NOISE_GLSL}`)
      .replace("#include <map_fragment>", FACE_SKIN)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
roughnessFactor = mix(mix(roughnessFactor, 0.45, vTint.w * 0.85), 0.36, fcL * 0.8);
roughnessFactor = mix(mix(roughnessFactor, 0.9, max(fcS, brM * 0.7)), mix(0.95, 0.20, vTint.w), vPaint.a);`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
{ float open = vFace.w;
  reflectedLight.indirectDiffuse *= mix(0.16, 1.0, open);
  reflectedLight.indirectSpecular *= open * open;
  reflectedLight.directDiffuse *= mix(0.55, 1.0, smoothstep(0.0, 0.75, open));
  reflectedLight.directSpecular *= smoothstep(0.0, 0.6, open); }`);
  };
  const prevKey = material.customProgramCacheKey;
  material.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + "|face3"; };
}

// ---- the eyes ----
// Two wet globes, one draw. The iris is drawn by the pixel, so it is sharp from
// any distance: fibres, a lighter collar round the pupil, a dark rim, and a
// little depth behind the cornea. They turn by moving the drawing, not the ball.
const _eyeGeo = {};
function eyeGeometry(low) {
  if (_eyeGeo[low]) return _eyeGeo[low];
  const rings = low ? 6 : 10, seg = low ? 14 : 24, pos = [], nor = [], side = [], idx = [];
  for (const sx of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= rings; j++) for (let i = 0; i < seg; i++) {
      const a = j / rings * 1.42, t = i / seg * Math.PI * 2, n = [Math.sin(a) * Math.cos(t), Math.sin(a) * Math.sin(t), Math.cos(a)];
      pos.push(sx * EYE.x + n[0] * EYE.r, EYE.y + n[1] * EYE.r, EYE.z + n[2] * EYE.r); nor.push(...n); side.push(sx);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * seg + i, b = base + j * seg + (i + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1)); g.setIndex(idx);
  return (_eyeGeo[low] = shareGeometry(g));
}
const EYE_SKIN = `#include <map_fragment>
vec3 eyQ = normalize(vEyeQ), eyV = normalize(vEyeV);
vec2 eyI = (eyQ.xy - eyV.xy * max(0.0, eyQ.z - 0.868) * 0.8 / max(eyV.z, 0.3)) / 0.484;
float eyR = eyQ.z > 0.0 ? length(eyI) : 9.0, eyW = max(fwidth(eyR), 0.004), eyP = 0.34 * uPupil;
vec2 eyA = eyI / max(eyR, 0.001);
float eyF = cfNoise(vec3(eyA * 9.0, eyR * 1.4)) * 0.55 + cfNoise(vec3(eyA * 24.0, eyR * 2.2 + 5.0)) * 0.45;
vec3 eyC = uIris * (0.50 + 1.05 * eyF);
eyC = mix(eyC, uIris * vec3(1.45, 1.15, 0.80) + vec3(0.040, 0.022, 0.006), 0.6 * exp(-pow((eyR - 0.47) / 0.11, 2.0)) * (0.5 + eyF));
eyC *= (1.0 - 0.86 * smoothstep(0.62, 0.98, eyR)) * smoothstep(eyP - 0.03 - eyW, eyP + 0.04 + eyW, eyR);
vec3 eyS = mix(vec3(0.58, 0.535, 0.495), vec3(0.53, 0.465, 0.42), smoothstep(0.30, 0.62, abs(vEyeP.x)));
eyS *= 0.96 + 0.08 * cfNoise(vEyeP * 9.0);
diffuseColor.rgb = mix(eyC, eyS, smoothstep(0.88 - eyW, 1.10 + eyW, eyR));
// the shade of the upper lid, and of the corners (whiteAt)
{ float ex = vEyeP.x * 0.0122, t = clamp((ex * vEyeS + 0.0150) / 0.0303, 0.0, 1.0);
  float up = mix(0.0028, 0.0062, t) + 0.0066 * pow(max(0.0, sin(3.14159 * pow(t, 0.84))), 0.74) - (0.0050 + vEyeP.y * 0.0122);
  diffuseColor.rgb *= (1.0 - 0.42 * smoothstep(0.0050, 0.0150, abs(ex))) * mix(0.34, 1.0, smoothstep(0.0002, 0.0034, up)) * mix(0.80, 1.0, smoothstep(-0.52, -0.34, vEyeP.y)); }`;
function eyeMaterial(low, u) {
  const m = pbrMat(low, { color: 0xffffff, roughness: 0.10, metalness: 0, envMapIntensity: 0.55 });
  m.onBeforeCompile = function (shader) {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aSide;\nuniform vec4 uLook;\nvarying vec3 vEyeQ, vEyeV, vEyeP, vEyeG;\nvarying float vEyeS;\nvec3 eyTurn(vec3 v, vec2 k) { float c = cos(k.y), s = sin(k.y); v = vec3(v.x, v.y * c + v.z * s, v.z * c - v.y * s); c = cos(k.x); s = sin(k.x); return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vEyeS = aSide;
vec2 eyK = aSide > 0.0 ? uLook.xy : uLook.zw;
vEyeP = normal; vEyeQ = eyTurn(normal, eyK);
vEyeV = eyTurn((inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - position, eyK);
vEyeG = normalMatrix * vec3(sin(eyK.x), -cos(eyK.x) * sin(eyK.y), cos(eyK.x) * cos(eyK.y));`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vEyeQ, vEyeV, vEyeP, vEyeG;\nvarying float vEyeS;\nuniform vec3 uIris;\nuniform float uPupil;\n${_NOISE_GLSL}`)
      .replace("#include <map_fragment>", EYE_SKIN)
      // the cornea stands proud of the globe, and that is where an eye catches the light
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{ vec3 g = normalize(vEyeG); normal = normalize(normal + (normal - g * dot(normal, g)) * 0.60 * (1.0 - smoothstep(0.80, 1.25, eyR))); }`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
{ float lit = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.33)) / max(0.02, dot(diffuseColor.rgb, vec3(0.33)));
  float h = dot(normal, normalize(vec3(-0.30, 0.46, 0.84) + geometryViewDir));
  reflectedLight.directSpecular += vec3(1.0, 0.97, 0.92) * smoothstep(0.9948, 0.9978, h) * min(lit, 1.2) * 0.85;
  reflectedLight.indirectSpecular *= mix(0.25, 1.0, smoothstep(0.44, 0.16, vEyeP.y)); }`);
  };
  m.customProgramCacheKey = () => "eye2";
  return m;
}

// ---- cloth and frames worn on it ----
// A sheet laid over the skull: rows from the crown (or from `from(theta)`) down
// to `rim(theta)`, `off(theta, phi, k)` clear of it, its edge turned under.
function laid(skull, { nu, nv, from = () => 0, rim, off, hem = 0.004, uv = [1, 1] }) {
  const pos = [], uvs = [], idx = [], row = nu + 1, TAU = Math.PI * 2;
  const point = (th, ph, o) => { const r = skull.radius(th, ph) + o, s = Math.sin(ph); return [s * Math.sin(th) * r, Math.cos(ph) * r, s * Math.cos(th) * r]; };
  const rows = nv + 3;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= nu; i++) {
    const th = i / nu * TAU - Math.PI, a = from(th), b = rim(th), k = Math.min(1, j / nv), ph = Math.max(1e-3, a + (b - a) * k), under = Math.max(0, j - nv);
    // (round the edge, then a little way back up inside)
    pos.push(...point(th, under === 3 ? ph - 0.10 : ph + (under === 1 ? 0.006 : 0), off(th, ph, k) - (under === 1 ? hem * 0.45 : under ? hem : 0)));
    uvs.push(i / nu * uv[0], (k + under * 0.02) * uv[1]);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < nu; i++) { const a = j * row + i, b = a + 1, c = a + row; idx.push(a, c, b, b, c, c + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  // one normal where the sheet meets itself at the back, and one at the crown
  const N = g.attributes.normal, n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) { const a = j * row, b = a + nu; n.fromBufferAttribute(N, a).add(m.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z); }
  if (from(0) === 0) for (let i = 0; i <= nu; i++) N.setXYZ(i, 0, 1, 0);
  return g;
}
const _worn = new Map();
const worn = (key, make) => { if (!_worn.has(key)) _worn.set(key, shareGeometry(make())); return _worn.get(key); };
let _knit = null;
function knitTexture() {
  if (_knit || typeof document === "undefined") return _knit;
  const S = 32, px = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    // one stitch: two strands leaning together
    const u = (x + 0.5) / S, v = (y + 0.5) / S, s = Math.abs(u - 0.5) * 2, w = ((v + s * 0.42) % 1 + 1) % 1, h = Math.sqrt(Math.max(0, 1 - ((s - 0.5) / 0.5) ** 2)) * (0.55 + 0.45 * Math.sin(w * Math.PI)), i = (y * S + x) * 4;
    px[i] = px[i + 1] = px[i + 2] = Math.round(40 + 215 * h); px[i + 3] = 255;
  }
  _knit = new THREE.DataTexture(px, S, S); _knit.wrapS = _knit.wrapT = THREE.RepeatWrapping; _knit.magFilter = THREE.LinearFilter; _knit.minFilter = THREE.LinearMipmapLinearFilter; _knit.generateMipmaps = true; _knit.needsUpdate = true;
  return _knit;
}
function buildHat(hat, { skull, build, low, style, color }) {
  const g = new THREE.Group(), room = hatRoom(style, hat), key = [hat, build, low, room].join("|"), cloth = new THREE.Color(color);
  const a = (th) => Math.abs(th), back = (th) => _sstep(1.5, 2.5, a(th));
  if (hat === "beanie") {
    const m = pbrMat(low, { color: cloth, roughness: 0.96, sheen: 0.35, sheenRoughness: 0.8, sheenColor: cloth.clone().lerp(new THREE.Color(0xffffff), 0.25), envMapIntensity: 0.3 });
    m.map = m.bumpMap = knitTexture(); m.bumpScale = 1.6;
    // (it stands up a little off the crown, and slumps toward the back)
    const lift = (th, ph) => room + 0.014 * _sstep(0.85, 0.1, ph) + 0.004 * back(th) * _sstep(0.4, 0.9, ph) + 0.0022 * Math.sin(th * 3 + 1) * Math.sin(ph * 5.2) * _sstep(1.1, 0.7, ph) * _sstep(0.05, 0.4, ph);
    const dome = worn(key, () => laid(skull, { nu: low ? 32 : 64, nv: low ? 14 : 26, rim: (th) => hatRim(hat, th) - 0.05, off: lift, uv: [64, 26] }));
    const cuff = worn(key + "c", () => laid(skull, { nu: low ? 32 : 64, nv: low ? 5 : 9, from: (th) => hatRim(hat, th) - 0.33, rim: (th) => hatRim(hat, th) + 0.02, off: (th, ph, k) => lift(th, ph) + 0.0062 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + k * 0.86)), 0.35), hem: 0.008, uv: [64, 9] }));
    const pom = worn("pom" + low, () => { const p = new THREE.IcosahedronGeometry(0.021, low ? 2 : 4), P = p.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.10 * Math.sin(x * 610 + y * 290) * Math.sin(y * 530 - z * 340) + 0.07 * Math.sin(z * 900 + x * 450); P.setXYZ(i, x * k, y * k * 0.94, z * k); } for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), l = Math.hypot(x, y, z), n = 0.45; p.attributes.normal.setXYZ(i, x / l + n * Math.sin(x * 900 + y * 500), y / l + n * Math.sin(y * 850 - z * 610), z / l + n * Math.sin(z * 930 + x * 700)); } return p; });
    const pm = pbrMat(low, { color: cloth.clone().lerp(new THREE.Color(0xfff6e8), 0.35), roughness: 1, sheen: 0.6, sheenRoughness: 0.7, sheenColor: new THREE.Color(0xffffff), envMapIntensity: 0.3 });
    const top = new THREE.Mesh(pom, pm); top.position.set(0, skull.radius(0, 0.001) + lift(0, 0) + 0.013, -0.004);
    g.add(new THREE.Mesh(dome, m), new THREE.Mesh(cuff, m), top);
  } else {
    const m = pbrMat(low, { color: cloth, roughness: 0.90, sheen: 0.18, sheenRoughness: 0.9, sheenColor: cloth.clone().lerp(new THREE.Color(0xffffff), 0.2), envMapIntensity: 0.3 });
    if (!low) { m.bumpMap = surfaceDetail("cloth", 1); m.bumpMap.repeat.set(1, 1); m.bumpScale = 0.35; m.addEventListener("dispose", () => m.bumpMap.dispose()); }
    // six panels, sewn: a shallow groove down each seam
    const seam = (th) => { const s = Math.abs(((th / (Math.PI / 3) + 0.5) % 1 + 1) % 1 - 0.5) * (Math.PI / 3); return Math.exp(-((s / 0.030) ** 2)); };
    const lift = (th, ph) => room + 0.0105 * _sstep(1.0, 0.25, ph) * (0.55 + 0.45 * _sstep(-0.3, 0.6, Math.cos(th))) - 0.0011 * seam(th) * _sstep(0.06, 0.3, ph);
    const dome = worn(key, () => laid(skull, { nu: low ? 36 : 72, nv: low ? 10 : 20, rim: (th) => hatRim(hat, th), off: lift, uv: [22, 10] }));
    // the peak: out from the front of the rim, bent down at its sides
    const peak = worn(key + "p", () => {
      const NU = low ? 14 : 28, NV = low ? 4 : 8, pos = [], uvs = [], idx = [], W = 1.02;
      for (const face of [1, -1]) for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const u = i / NU * 2 - 1, v = j / NV, th = u * W, ph = hatRim(hat, th) - 0.05, r = skull.radius(th, ph) + lift(th, ph) - 0.001, x = Math.sin(ph) * Math.sin(th) * r, y = Math.cos(ph) * r, z = Math.sin(ph) * Math.cos(th) * r;
        const reach = 0.066 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), 0.62), k = 1 - 0.10 * v * u * u;
        pos.push(x * k, y - 0.004 - 0.010 * v * reach / 0.066 - 0.0135 * u * u * v + (face > 0 ? 0.0011 : -0.0011), z + reach * v); uvs.push(u * 3, v * 2.4);
      }
      const row = NU + 1, half = row * (NV + 1);
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const p = j * row + i; idx.push(p, p + row, p + 1, p + 1, p + row, p + row + 1); const q = p + half; idx.push(q, q + 1, q + row, q + 1, q + row + 1, q + row); }
      for (let i = 0; i < NU; i++) { const p = NV * row + i, q = p + half; idx.push(p, q, p + 1, p + 1, q, q + 1); }
      const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); b.setIndex(idx); b.computeVertexNormals(); return b;
    });
    const knob = new THREE.Mesh(worn("knob", () => new THREE.SphereGeometry(0.0062, 12, 7).scale(1, 0.5, 1)), m); knob.position.set(0, skull.radius(0, 0.001) + lift(0, 0) + 0.0012, 0);
    g.add(new THREE.Mesh(dome, m), new THREE.Mesh(peak, m), knob);
  }
  for (const c of g.children) c.castShadow = c.receiveShadow = true;
  return g;
}

// A headscarf: over the hair, a hand's breadth of it showing in front, close
// under the chin, then loose round the neck and down onto the shoulders.
// `under(x, z)`: how high the clothes are there. It hangs on the skeleton the way
// long hair does: the head turns inside it, the shoulders keep their part.
function buildScarf({ skull, build, low, color, under, top, bones }) {
  const geo = worn(["scarf", build, low, top].join("|"), () => {
    const NU = low ? 40 : 84, NA = low ? 5 : 8, NB = low ? 13 : 26, NC = low ? 11 : 22, pos = [], uvs = [], idx = [], row = NU + 1;
    // the opening: from the hairline to under the chin, as wide as the face
    const P0 = 0.68, P1 = 2.62, wide = (ph) => { const c = (P0 + P1) / 2, h = (P1 - P0) / 2, t = (ph - c) / h; return t * t >= 1 ? 0 : 1.12 * Math.pow(1 - t * t, 0.40); };
    const rows = [];
    for (let j = 0; j < NA; j++) rows.push([P0 * j / NA, 0]);
    for (let j = 0; j <= NB; j++) { const t = (1 - Math.cos(Math.PI * j / NB)) / 2; rows.push([P0 + (P1 - P0) * t, 1]); }
    const fold = (th, y) => 0.0030 * Math.sin(th * 5 + y * 60) + 0.0020 * Math.sin(th * 9 - y * 95 + 1.3);
    const head = (th, ph) => { const d = Math.abs(th), r = skull.radius(th, ph), full = 0.0150 + 0.0065 * _sstep(1.4, 2.6, d) + 0.004 * _sstep(0.5, 0.1, ph), s = Math.sin(ph); const R = r + full + 0.0012 * Math.sin(th * 4 + ph * 7) * _sstep(0.4, 1.2, ph); return [s * Math.sin(th) * R, Math.cos(ph) * R, s * Math.cos(th) * R]; };
    const line = [], lie = new Map();   // per column: where the cloth leaves the head; per point: how high the clothes stand there
    const total = rows.length + NC;
    for (let j = 0; j < total; j++) for (let i = 0; i <= NU; i++) {
      const u = i / NU * 2 - 1;
      if (j < rows.length) {
        const [ph, open] = rows[j], e = open ? wide(ph) : 0, th = (e + (Math.PI - e) * (1 - Math.abs(u))) * (u < 0 ? -1 : 1), back = Math.abs(th);
        // behind the ears it stops following the skull and hangs
        let q = head(th, Math.min(ph, 1.72 + 0.72 * _sstep(1.9, 0.9, back)));
        const over = ph - (1.72 + 0.72 * _sstep(1.9, 0.9, back)); if (over > 0) q = [q[0] * (1 - 0.10 * over), q[1] - 0.085 * over, q[2] * (1 - 0.06 * over)];
        // the edge is rolled in on itself
        const edge = _sstep(0.16, 0.0, back - e) * _sstep(0, 0.35, e); q = q.map((v) => v * (1 - 0.052 * edge * edge));
        pos.push(...q); if (j === rows.length - 1) line.push([q, th]);
      } else {
        const [q0, th] = line[i], t = (j - rows.length + 1) / NC, sx = Math.sin(th), cz = Math.cos(th), r0 = Math.hypot(q0[0], q0[2]);
        const hang = 0.128 + 0.030 * Math.max(0, cz) + 0.012 * Math.sin(th * 2.0 + 0.6), y = q0[1] - (0.105 + 0.018 * Math.max(0, cz)) * Math.pow(t, 0.92);
        const R = r0 + (hang - r0) * Math.pow(t, 1.25) - 0.012 * Math.sin(Math.PI * Math.min(1, t * 1.6)) + fold(th, y) * Math.sin(Math.PI * Math.min(1, t * 1.15));
        const on = _sstep(0, 0.7, t), x = sx * R * (1 + 0.08 * on), z = cz * R * (1 - 0.14 * on) - 0.010 * t, floor = Math.max(under(x, z), under(x + 0.009, z), under(x - 0.009, z), under(x, z + 0.009), under(x, z - 0.009)) + 0.0060 + 0.0015 * Math.sin(th * 7);
        lie.set(pos.length / 3, floor); pos.push(x, Math.max(y, floor), z);
      }
      uvs.push(i / NU * 40, j / total * 34);
    }
    // where the two parts meet, and over the shoulders, it is one soft cloth
    for (let pass = 0; pass < 5; pass++) for (let j = rows.length - 5; j < total - 1; j++) for (let i = 0; i <= NU; i++) {
      const v = (j * row + i) * 3, l = (j * row + (i ? i - 1 : NU - 1)) * 3, r = (j * row + (i < NU ? i + 1 : 1)) * 3, u = v - row * 3, d = v + row * 3, k = j < rows.length + 5 ? 0.5 : 0.25;
      if (j < rows.length && wide(rows[j][0]) > 0.02 && (i < 2 || i > NU - 2)) continue;
      for (let c = 0; c < 3; c++) pos[v + c] += k * ((pos[l + c] + pos[r + c] + pos[u + c] + pos[d + c]) / 4 - pos[v + c]);
      if (lie.has(v / 3)) pos[v + 1] = Math.max(pos[v + 1], lie.get(v / 3));
    }
    for (let j = 0; j < total - 1; j++) for (let i = 0; i < NU; i++) { const a = j * row + i, b = a + 1, c = a + row; idx.push(a, c, b, b, c, c + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); hangWeights(g, bones);
    return g;
  });
  const c = new THREE.Color(color).lerp(new THREE.Color(0xfff4e4), 0.22), m = pbrMat(low, { color: c, roughness: 0.90, sheen: 0.30, sheenRoughness: 0.75, sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.3), envMapIntensity: 0.3, side: THREE.DoubleSide });
  if (!low) { clothFolds(m, { along: [30, 12, 30], across: [16, 34, 16], depth: 0.004, shade: 0.12 }); }
  const mesh = new THREE.SkinnedMesh(geo, m); mesh.name = "scarf"; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}

function buildGlasses(kind, { skull, low }) {
  const g = new THREE.Group(), round = kind === "round", W = round ? 0.0222 : 0.0242, Hh = round ? 0.0212 : 0.0178, n = round ? 2.0 : 3.6, X = round ? 0.0322 : 0.0330;
  const nose = skull.radius(0, Math.PI / 2 - 0.06), Z = Math.max(0.0955, nose * Math.cos(0.06) + 0.0022), Y = 0.0020;
  const frame = pbrMat(low, { color: round ? 0x5a4632 : 0x17120f, roughness: round ? 0.30 : 0.34, metalness: round ? 0.85 : 0.0, clearcoat: 0.5, clearcoatRoughness: 0.2, envMapIntensity: 0.8 });
  const glass = pbrMat(low, { color: 0xdfeaf0, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.10, depthWrite: false, envMapIntensity: 1.2, side: THREE.DoubleSide });
  const loop = (k, N) => Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), -1 / n); return new THREE.Vector3(c * e * W * k, s * e * Hh * k * (s < 0 ? 0.96 : 1), 0); });
  const thick = round ? 0.00095 : 0.0019;
  for (const sx of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(sx * X, Y, Z - 0.0045); eye.rotation.set(0.12, sx * 0.10, 0); g.add(eye);
    const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop(1, 24), true), low ? 28 : 56, thick, low ? 5 : 8, true), frame); rim.scale.z = round ? 1 : 1.25; rim.castShadow = true; eye.add(rim);
    const lens = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(loop(0.985, 28).map((p) => new THREE.Vector2(p.x, p.y)))), glass); lens.renderOrder = 2; eye.add(lens);
    // the arm: from the hinge, along the temple, over the ear and down behind it
    const side = (y, z) => { let x = 0.12; while (x > 0.02 && skull.sdf(x, y, z) > 0) x -= 0.001; return x; };
    const hx = X + W * 0.985, hy = Y + 0.0070, hz = Z - 0.0072, ez = -0.004, pts = [new THREE.Vector3(sx * (hx - 0.0012), hy, hz + 0.0018)];
    for (let k = 1; k <= 8; k++) { const t = k / 8, z = hz + (ez - hz) * t, y = hy + (0.0150 - hy) * t; pts.push(new THREE.Vector3(sx * Math.max(hx + 0.0010 + (0.0735 - hx) * Math.min(1, t * 1.25), side(y, z) + 0.0022), y, z)); }
    for (const [y, z] of [[0.0090, -0.0150], [-0.0040, -0.0225], [-0.0150, -0.0255]]) pts.push(new THREE.Vector3(sx * (side(y, z) + 0.0016), y, z));
    const arm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.4), low ? 18 : 34, round ? 0.0009 : 0.0014, 5, false), frame); arm.castShadow = true; g.add(arm);
  }
  const bx = X - W + 0.0006, by = Y + (round ? 0.0052 : 0.0072), bz = Z - 0.0030;
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-bx, by - 0.0015, bz), new THREE.Vector3(-bx * 0.45, by + 0.0012, Z + 0.0016), new THREE.Vector3(bx * 0.45, by + 0.0012, Z + 0.0016), new THREE.Vector3(bx, by - 0.0015, bz)]), 12, round ? 0.0010 : 0.0017, 6, false), frame));
  return g;
}

// ---- a beard ----  the face's own skin again, a few times over, each a little
// further out and thinner: it moves with the jaw because it is the jaw.
function beardOf(made) {
  if (made.beard) return made.beard;
  const I = made.geo.index.array, H = made.geo.attributes.aHair.array, idx = [];
  for (let t = 0; t < I.length; t += 3) if ([0, 1, 2].some((c) => H[I[t + c] * 4 + 1] > 12 || H[I[t + c] * 4 + 2] > 12)) idx.push(I[t], I[t + 1], I[t + 2]);
  const g = new THREE.BufferGeometry(); for (const k of ["position", "normal", "aHair", "skinIndex", "skinWeight"]) g.setAttribute(k, made.geo.attributes[k]);
  g.morphAttributes = made.geo.morphAttributes; g.morphTargetsRelative = true; g.setIndex(idx); g.boundingSphere = made.geo.boundingSphere;
  return (made.beard = shareGeometry(g));
}

// ---- the head ----
// `o`: the colours and the choices a character is made of, whether to build it
// light, and what of the figure it needs: `size` (how big this head is),
// `backAt` and `topAt` (where its clothes are, for hair and cloth to lie on).
// Returns a Group that rides the head bone: the eyes, the hair and whatever is
// worn. The face itself (`userData.neckPart`) and long hair or a scarf
// (`hairCurtain`) hang on the figure's skeleton, so the rig binds them: see attachHead.
function buildHead(o) {
  const grp = new THREE.Group(), low = !!o.lowDetail, build = buildOf(o.bodyType);
  const skinCol = new THREE.Color(o.skinColor), hairCol = hairTone(o.hairColor), style = o.hairStyle || "short", fh = o.facialHair || "none";
  const hat = o.headwear === "beanie" || o.headwear === "cap" ? o.headwear : null, scarf = o.headwear === "scarf";
  const lum = hairCol.r * 0.3 + hairCol.g * 0.6 + hairCol.b * 0.1;
  const u = {
    uHair: { value: new THREE.Vector4(hairCol.r, hairCol.g, hairCol.b, 1) },
    // grey and fair hair still has darker brows
    uBrow: { value: new THREE.Vector4(...hairCol.clone().lerp(skinCol, 0.06).multiplyScalar(0.48 - 0.20 * _sstep(0.10, 0.32, lum)).toArray(), build === "man" ? 0.94 : 0.88) },
    uBeard: { value: new THREE.Vector2(fh === "beard" ? 0.9 : fh === "stubble" ? 0.80 : 0, fh === "beard" || fh === "moustache" ? 0.9 : fh === "stubble" ? 0.80 : 0) },
    uScalp: { value: style === "bald" ? 0 : style === "buzz" ? 0.72 : 1 }, uMouth: { value: 0.4 },
    uBrowT: { value: FACES[build].browT }, uLash: { value: 0.45 + 0.45 * FACES[build].lash },
  };
  const faceM = pbrMat(low, {
    color: skinCol, roughness: 0.60, metalness: 0, sheen: 0.18, sheenRoughness: 0.85,
    sheenColor: skinCol.clone().lerp(new THREE.Color(0xff6a5a), 0.5), envMapIntensity: 0.45, specularIntensity: 0.75,
  });
  if (!low) skinDetail(faceM, { warm: 0.05, pore: 0.00016 });
  faceShade(faceM, u);
  // (No points at all until the head is here: a shape without the list itself stops the drawing of everything.)
  const skin = new THREE.SkinnedMesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([], 3)), faceM);
  skin.name = "face"; skin.castShadow = skin.receiveShadow = true; skin.frustumCulled = false;
  const eyeU = { uLook: { value: new THREE.Vector4() }, uIris: { value: new THREE.Color(o.eyeColor).multiplyScalar(1.12) }, uPupil: { value: 1 } };
  grp.userData.neckPart = skin;
  grp.userData.face = driver(skin, u, eyeU);

  const dress = (made) => {
    const skull = made.headPoint, inner = new THREE.Group(); inner.position.y = HEAD_LIFT; grp.add(inner);
    grp.userData.headPoint = skull;
    skin.geometry = made.geo; skin.morphTargetInfluences = new Array(MOVES.length).fill(0);
    inner.add(new THREE.Mesh(eyeGeometry(low), eyeMaterial(low, eyeU)));
    // a beard with some depth to it
    if (fh === "beard" || fh === "moustache") {
      const N = low ? 2 : 5, deep = fh === "beard" ? 0.0075 : 0.0055;
      for (let i = 1; i <= N; i++) {
        const m = furMaterial(hairCol, low, { at: i / N, deep: deep * o.size, cell: 1900, lie: 0.30, mask: `max(aHair.y * ${u.uBeard.value.x.toFixed(2)}, aHair.z * ${u.uBeard.value.y.toFixed(2)})` }), s = new THREE.SkinnedMesh(beardOf(made), m);
        s.morphTargetInfluences = skin.morphTargetInfluences; s.frustumCulled = false; s.name = "beard"; s.receiveShadow = true; skin.add(s);
      }
    }
    // hair
    const size = o.size || 1, behind = made.behind(o.backAt, size, o.height || 1);
    const h = buildHair({ style, hat, scarf, skull, build, low, behind, bones: o.bones, top: o.topStyle });
    const hold = new THREE.Group(); inner.add(hold);
    const put = (geo, m, to = hold) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; to.add(q); return q; };
    let hairM = null; const hm = () => (hairM = hairM || hairMaterial(hairCol, low));
    if (h.cap) put(h.cap, hm());
    if (h.fur) for (let i = 0, N = h.fur.layers; i <= N; i++) put(h.fur.geo, furMaterial(hairCol.clone().lerp(skinCol, h.fur.thin || 0), low, { at: h.fur.from + (1 - h.fur.from) * i / N, deep: h.fur.deep, cell: h.fur.cell, mask: "aLen", cloud: h.fur.cloud, solid: h.fur.cloud && !i }));
    if (h.tail || h.knot) {
      const g = new THREE.Group(); g.position.set(...h.tie); hold.add(g); put(h.tail || h.knot, hm(), g).userData.noWeld = true;
      if (h.band) put(h.band, new THREE.MeshStandardMaterial({ color: 0x23262f, roughness: 0.85 }), g).userData.noWeld = true;
      if (h.tail) grp.userData.hairFlutter = g;
    }
    if (h.fall) { const f = new THREE.SkinnedMesh(h.fall, hairMaterial(hairCol, low)); f.name = "hairCurtain"; f.castShadow = f.receiveShadow = true; f.frustumCulled = false; grp.userData.hairCurtain = f; }
    if (hat) inner.add(buildHat(hat, { skull, build, low, style, color: o.shirtColor }));
    if (scarf) grp.userData.hairCurtain = buildScarf({ skull, build, low, color: o.shirtColor, top: o.topStyle, bones: o.bones, under: made.under(o.topAt, size, o.height || 1) });
    if (o.glasses === "round" || o.glasses === "square") inner.add(buildGlasses(o.glasses, { skull, low }));
    weldParts(grp);
  };
  const made = headHere(o.bodyType, low);
  if (made) dress(made);
  else { console.warn("[head] came late:", o.bodyType); grp.userData.ready = loadHead(o.bodyType, low).then(dress); }
  return grp;
}
// Hang the parts of a head that bend on the figure's skeleton. `at`: the matrix
// from the head's own space to the one the skeleton was bound in.
function attachHead(head, group, skeleton, at) {
  const go = () => {
    for (const s of [head.userData.neckPart, ...head.userData.neckPart.children, head.userData.hairCurtain]) { if (!s) continue; if (!s.parent) group.add(s); s.bind(skeleton, at); }
  };
  go();
  if (head.userData.ready) head.userData.ready.then(() => { go(); if (head.userData.hairCurtain) head.userData.hairCurtain.visible = head.visible; }).catch(() => {});
}

// ---- how a face is moved ----
// Every muscle channel is put together in one place, because expressions add: a
// frightened face that then smiles in relief is both at once.
const MOVES = movesOf(FACES.woman).map((m) => m.name), AT = Object.fromEntries(MOVES.map((m, i) => [m, i]));
const unit = (v) => Math.max(0, Math.min(1, v || 0));
const _gz = new THREE.Vector3();
function driver(skin, u, eyeU) {
  const want = new Float32Array(MOVES.length), L = eyeU.uLook.value;
  return {
    blink: 0, gazeX: 0, gazeY: 0, wide: 0, verge: 0,
    fear: 0, relief: 0, talk: 0, jaw: 0, smile: 0, effort: 0, soft: 0,
    // Speech is more than how far the mouth opens: `talkWide` draws the corners
    // back ("ee"), `talkRound` purses the lips ("oo").
    talkWide: 0, talkRound: 0, halfSmile: 0, browFlash: 0,
    _apply() {
      const f = this.fear, rl = this.relief, open = Math.max(this.talk, this.jaw), inf = skin.morphTargetInfluences; if (!inf) return;
      const put = (name, v) => { const i = AT[name]; want[i] = Math.max(want[i], Math.min(1, v)); };
      want.fill(0);
      // (The idle jaw hovers round .07 and speech closes to .06: at rest a mouth is shut.)
      put("jawOpen", open <= 0.10 ? 0 : (open - 0.10) / 0.90);
      // a big smile parts the lips; a small one, or relief, keeps them closed
      put("jawOpen", Math.max(0, this.smile - 0.72) / 0.28 * 0.16);
      // Fear is brows up AND knitted, the mouth drawn back. (Up alone is surprise, knitted alone is anger.)
      put("browRaise", f * 0.80 + rl * 0.12);
      put("browRaiseL", this.browFlash * 0.85 * (1 - f));
      put("browFurrow", f * 0.55 + this.effort * 0.5);
      put("mouthStretch", Math.max(f * 0.70, this.talkWide * 0.85));
      put("mouthPucker", this.talkRound * (1 - Math.max(f, this.talkWide) * 0.8));
      put("sneer", Math.max(0, f - 0.45) * 0.9);
      // You cannot look fond and terrified at once.
      const fond = this.soft * (1 - f * 0.85);
      put("squint", Math.max(rl * 0.55, this.effort * 0.35, Math.max(0, f - 0.6) * 0.4, fond * 0.5, this.smile * 0.55));
      put("smile", Math.max(this.smile, rl * 0.75, fond * 0.35));
      put("smileL", this.halfSmile * (1 - f * 0.7));
      // The lids follow the eyes up and down (`gazeY` is down), open wide in
      // fear and rise from below when the eyes smile.
      const k = Math.min(1, this.blink);
      want[AT.lidUp] = Math.min(1, k * (1 - this.wide * 0.09) - (1 - k) * this.wide * 0.22 + this.gazeY * 0.55 * (1 - k) + (rl * 0.05 + fond * 0.04) * (1 - k));
      want[AT.lidLow] = Math.min(1, k + (1 - k) * (rl * 0.5 + fond * 0.6 - this.wide * 0.35 - this.gazeY * 0.9));
      for (let i = 0; i < want.length; i++) inf[i] = want[i];
      u.uMouth.value = 0.42 + 0.58 * unit(want[AT.jawOpen] * 2.2);
    },
    setBlink(k) { this.blink = k || 0; this._apply(); },
    // Which way the eyes turn, in the head's own space. `verge` brings them
    // together for something near: eyes that stay parallel look through it.
    setGaze(x, y, verge = 0) { this.gazeX = x; this.gazeY = y; this.verge = verge; L.set(x - verge, y, x + verge, y); this._apply(); },
    lookAtWorld(target, headObj) {
      if (!target || !headObj) return;
      headObj.updateMatrixWorld(); headObj.worldToLocal(_gz.copy(target)); _gz.y -= HEAD_LIFT + EYE.y;
      const d = Math.max(0.15, _gz.length());
      this.setGaze(Math.max(-0.42, Math.min(0.42, Math.atan2(_gz.x, Math.max(0.05, _gz.z)))), Math.max(-0.30, Math.min(0.30, -Math.asin(Math.max(-1, Math.min(1, _gz.y / d))))), Math.min(0.12, EYE.x / d));
    },
    setWide(k) { this.wide = k || 0; this._apply(); },
    setFear(k) { this.fear = unit(k); this.wide = this.fear * 0.95; this.jaw = this.fear * 0.22; eyeU.uPupil.value = Math.min(1.35, 1 + 0.30 * this.fear); this._apply(); },   // (pupils widen with alarm)
    setRelief(k) { this.relief = unit(k); this._apply(); },
    setTalk(k) { this.talk = unit(k); this._apply(); },
    setTalkShape(open, wide, round) { this.talk = unit(open); this.talkWide = unit(wide); this.talkRound = unit(round); this._apply(); },
    setHalfSmile(k) { this.halfSmile = unit(k); this._apply(); },     // one corner, on the figure's left
    setBrowFlash(k) { this.browFlash = unit(k); this._apply(); },     // and the brow over it
    setSmile(k) { this.smile = unit(k); this._apply(); },
    setSoft(k) { this.soft = unit(k); this._apply(); },               // the eyes of someone fond of what they see
    setEffort(k) { this.effort = unit(k); this._apply(); },           // reaching at full stretch, holding on hard
  };
}

// Shape somebody's hair ahead of time: what is slow about it stays in the caches,
// and the figure that needs it next only picks it up. `look`: a traveler, or as
// much of one as matters here.
function warmHead(look = {}) {
  const low = IS_LOW_POWER, made = headHere(look.bodyType, low), clothes = bodyHere(look.bodyType, look.topStyle, low); if (!made) return;
  const bt = BODY_TYPES_3D[made.build], hat = look.headwear === "beanie" || look.headwear === "cap" ? look.headwear : null, style = look.hairStyle || "short";
  if (style === "long" && !clothes) return;
  buildHair({ style, hat, scarf: look.headwear === "scarf", skull: made.headPoint, build: made.build, low, behind: made.behind(clothes && clothes.backAt, bt.head * bt.h, bt.h), bones: BONE_AT, top: look.topStyle });
}

export { buildHead, attachHead, loadHead, headHere, warmHead, HEAD_LIFT };
