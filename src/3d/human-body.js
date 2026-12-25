// The clothed body: trousers, shoes, a top and the skin that shows, shaped
// ahead of time (scripts/people) and kept as ordinary glTF files, one for the
// legs and one for each top, in a full and a light version. They carry the
// rig's own bone names, so a file edited in Blender drops straight in.
// For the water there are shorts, trousers rolled to the calf, and the bare
// legs and feet that go with either.
//
// The hand is a file too, on its own sixteen joints.
//
// Here they are fetched, joined into one geometry per outfit and shared by
// every figure that wears it; human-rig.js hangs it on its skeleton.

import * as THREE from "three";
import { loadGLTF } from "./assets.js";
import { shareGeometry } from "./renderer.js";
import { BODY_TYPES_3D, _sstep } from "./human-base.js";

const SLOT = { skin: 0, shirt: 1, trousers: 2, shoe: 3, trim: 4, sole: 5 };
// The order buildHumanRig makes its bones in: a shared geometry points at them by number.
const RIG_BONES = ["pelvis", "spine", "chest", "breath", "neck", "head",
  "L_shoulder", "L_elbow", "L_wrist", "L_hip", "L_knee", "L_ankle",
  "R_shoulder", "R_elbow", "R_wrist", "R_hip", "R_knee", "R_ankle", "L_toe", "R_toe",
  "L_fore", "L_cuff", "R_fore", "R_cuff"];
// The sole of a grown man's foot, measured from under the ankle, in metres:
// back of the heel, the ball (and the height of its joint), the tip of the toe,
// how far that springs off the ground, and how far the foot turns out.
const BALL = { heel: -0.082, z: 0.100, y: 0.013, toe: 0.174, spring: 0.0087, out: 0.09 };

const _bind = new THREE.Matrix4();
const BONE_AT = Object.fromEntries(RIG_BONES.map((b, i) => [b, i]));

const buildOf = (bodyType) => (bodyType === "woman" || bodyType === "boy" || bodyType === "girl" ? bodyType : "man");
const topOf = (topStyle) => (topStyle === "hoodie" || topStyle === "jacket" ? topStyle : "tee");
const fileOf = (build, part, low) => `assets/models/people/${build}-${part}-${low ? "lo" : "hi"}.glb`;
const legsOf = (legs) => (legs === "shorts" || legs === "rolled" ? legs : "legs");
const keyOf = (bodyType, topStyle, low, legs) => `${buildOf(bodyType)}|${topOf(topStyle)}|${legsOf(legs)}|${low ? "lo" : "hi"}`;

const _made = new Map();      // key -> { body, backAt, topAt }
const _coming = new Map();    // key -> Promise

// Every piece of a file, as plain arrays: which mesh it belongs to, which
// material it takes, its points and what moves them.
function piecesOf(gltf) {
  const out = [];
  gltf.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry, n = g.attributes.position.count, A = g.attributes;
    const bone = o.skeleton.bones.map((b) => Math.max(0, RIG_BONES.indexOf(b.name)));
    // (how high the elbows and wrists were when the skin was laid on them)
    const heightOf = (name) => { const i = o.skeleton.bones.findIndex((b) => b.name === name); return i < 0 ? null : _bind.copy(o.skeleton.boneInverses[i]).invert().elements[13]; };
    const p = { slot: SLOT[o.material.name] ?? 0, n, index: g.index.array, elbowY: heightOf("R_elbow"), wristY: heightOf("R_wrist"),
      position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2),
      shade: new Uint8Array(n * 4), skinIndex: new Uint16Array(n * 4), skinWeight: new Float32Array(n * 4) };
    for (let i = 0; i < n; i++) {
      p.position[i * 3] = A.position.getX(i); p.position[i * 3 + 1] = A.position.getY(i); p.position[i * 3 + 2] = A.position.getZ(i);
      p.normal[i * 3] = A.normal.getX(i); p.normal[i * 3 + 1] = A.normal.getY(i); p.normal[i * 3 + 2] = A.normal.getZ(i);
      p.uv[i * 2] = A.uv.getX(i); p.uv[i * 2 + 1] = A.uv.getY(i);
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        p.shade[i * 4 + k] = Math.round(A.color.getComponent(i, k) * 255);
        const w = A.skinWeight.getComponent(i, k);
        p.skinIndex[i * 4 + k] = w > 0 ? bone[A.skinIndex.getComponent(i, k)] : 0;
        p.skinWeight[i * 4 + k] = w; sum += w;
      }
      for (let k = 0; k < 4; k++) p.skinWeight[i * 4 + k] /= sum || 1;
    }
    out.push(p);
  });
  return out;
}

// The files know nothing of the ball of the foot (nothing in them bends there),
// so what lies in front of it is handed to the toes here.
function bendToes(pieces, bodyType) {
  const b = BODY_TYPES_3D[bodyType] || BODY_TYPES_3D.man, H = b.h, from = (BALL.z - 0.020) * H, to = (BALL.z + 0.014) * H;
  for (const side of [-1, 1]) {
    const ankle = BONE_AT[side > 0 ? "R_ankle" : "L_ankle"], toe = BONE_AT[side > 0 ? "R_toe" : "L_toe"], st = Math.sin(side * BALL.out), ct = Math.cos(side * BALL.out);
    for (const p of pieces) for (let i = 0; i < p.n; i++) {
      const z = (p.position[i * 3] - side * 0.10 * b.hip) * st + p.position[i * 3 + 2] * ct; if (z <= from) continue;
      for (let k = 0; k < 4; k++) if (p.skinIndex[i * 4 + k] === ankle && p.skinWeight[i * 4 + k] > 0) {
        const w = p.skinWeight[i * 4 + k], t = _sstep(from, to, z);
        if (t > 0.999) { p.skinIndex[i * 4 + k] = toe; break; }
        let free = -1; for (let q = 0; q < 4; q++) if (!(p.skinWeight[i * 4 + q] > 0)) { free = q; break; }
        if (free < 0) break;
        p.skinWeight[i * 4 + k] = w * (1 - t); p.skinIndex[i * 4 + free] = toe; p.skinWeight[i * 4 + free] = w * t;
        break;
      }
    }
  }
  return pieces;
}

// A forearm turns over along its whole length, the wrist end all the way and
// the elbow end not at all: two bones turn with the hand and never bend. (With
// the turn left to the wrist alone, a palm turned up wrung the skin there like
// a sweet wrapper.)
function turnForearms(pieces) {
  for (const p of pieces) {
    if (p.elbowY == null || p.wristY == null) continue;
    const from = p.elbowY - 0.03, to = p.wristY + 0.03;
    for (let i = 0; i < p.n; i++) for (let k = 0; k < 4; k++) {
      const b = p.skinIndex[i * 4 + k], w = p.skinWeight[i * 4 + k], S = b === BONE_AT.L_elbow ? "L" : b === BONE_AT.R_elbow ? "R" : null; if (!S || !(w > 0)) continue;
      const g = Math.max(0, Math.min(1, (from - p.position[i * 3 + 1]) / (from - to))) * 2, near = g < 1 ? b : BONE_AT[S + "_fore"], far = BONE_AT[S + (g < 1 ? "_fore" : "_cuff")], f = g < 1 ? g : g - 1;
      let free = -1; for (let q = 0; q < 4; q++) if (!(p.skinWeight[i * 4 + q] > 0)) { free = q; break; }
      if (free < 0) { p.skinIndex[i * 4 + k] = f > 0.5 ? far : near; break; }
      p.skinIndex[i * 4 + k] = near; p.skinWeight[i * 4 + k] = w * (1 - f); p.skinIndex[i * 4 + free] = far; p.skinWeight[i * 4 + free] = w * f;
      break;
    }
  }
  return pieces;
}

// One geometry out of many pieces, a group for each material.
function join(pieces) {
  pieces = [...pieces].sort((a, b) => a.slot - b.slot);
  const n = pieces.reduce((s, p) => s + p.n, 0), m = pieces.reduce((s, p) => s + p.index.length, 0);
  const g = new THREE.BufferGeometry(), index = n > 65535 ? new Uint32Array(m) : new Uint16Array(m);
  const all = (name, T, size, norm) => { const a = new T(n * size); let at = 0; for (const p of pieces) { a.set(p[name], at); at += p[name].length; } return new THREE.BufferAttribute(a, size, norm); };
  g.setAttribute("position", all("position", Float32Array, 3));
  g.setAttribute("normal", all("normal", Float32Array, 3));
  g.setAttribute("uv", all("uv", Float32Array, 2));
  g.setAttribute("aShade", all("shade", Uint8Array, 4, true));
  g.setAttribute("skinIndex", all("skinIndex", Uint16Array, 4));
  g.setAttribute("skinWeight", all("skinWeight", Float32Array, 4));
  let v = 0, i = 0;
  for (const p of pieces) {
    const last = g.groups[g.groups.length - 1];
    if (last && last.materialIndex === p.slot) last.count += p.index.length; else g.addGroup(i, p.index.length, p.slot);
    for (const k of p.index) index[i++] = k + v;
    v += p.n;
  }
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

// How far a surface comes at any place, seen along one axis: `a` and `b` say
// where, `c` is what is measured, its lowest value or (sign 1) its highest.
// Infinity (or -Infinity) where there is nothing. Worked out when first asked.
function fieldOf(P, I, keep, { a = 0, b = 1, c = 2, sign = -1, step = 0.012, from = -0.24, n: NX = 41 } = {}) {
  const map = new Map(), none = sign < 0 ? Infinity : -Infinity;
  let ready = false;
  const fill = () => {
    ready = true;
    for (let t = 0; t < I.length; t += 3) {
      if (!keep(t)) continue;
      const p = I[t] * 3, q = I[t + 1] * 3, r = I[t + 2] * 3, x0 = P[p + a], y0 = P[p + b], x1 = P[q + a], y1 = P[q + b], x2 = P[r + a], y2 = P[r + b];
      const D = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(D) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(x0, x1, x2) - from) / step - 0.01)), i1 = Math.min(NX - 1, Math.floor((Math.max(x0, x1, x2) - from) / step + 0.01));
      const j0 = Math.ceil(Math.min(y0, y1, y2) / step - 0.01), j1 = Math.floor(Math.max(y0, y1, y2) / step + 0.01);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = from + i * step, y = j * step;
        const u = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / D, w = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / D;
        if (u < -0.02 || w < -0.02 || u + w > 1.02) continue;
        const z = P[p + c] + (P[q + c] - P[p + c]) * u + (P[r + c] - P[p + c]) * w, k = j * NX + i, old = map.get(k);
        if (old === undefined || (z - old) * sign > 0) map.set(k, z);
      }
    }
  };
  return (x, y) => {
    if (!ready) fill();
    const fx = (x - from) / step, fy = y / step, i = Math.floor(fx), j = Math.floor(fy);
    let z = 0, w = 0;
    for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) {
      const q = i + u < 0 || i + u >= NX ? undefined : map.get((j + v) * NX + i + u); if (q === undefined) continue;
      const k = (u ? fx - i : 1 - fx + i) * (v ? fy - j : 1 - fy + j); z += q * k; w += k;
    }
    return w > 0.25 ? z / w : none;
  };
}
// Where hair can lie down a back, and where a scarf comes to rest on the shoulders.
function clothesOf(geo) {
  const P = geo.attributes.position.array, I = geo.index.array, top = geo.groups.filter((G) => G.materialIndex === SLOT.shirt || G.materialIndex === SLOT.trim);
  const cloth = (t) => top.some((G) => t >= G.start && t < G.start + G.count);
  return {
    backAt: fieldOf(P, I, (t) => cloth(t) && Math.min(P[I[t] * 3 + 2], P[I[t + 1] * 3 + 2], P[I[t + 2] * 3 + 2]) <= 0.02),
    topAt: fieldOf(P, I, (t) => cloth(t) && P[I[t] * 3 + 1] > 0.8, { b: 2, c: 1, sign: 1 }),
  };
}

// The hand: modelled once, thumb toward +X, and mirrored for the other side.
// Its joints come in the order buildHand makes them (the hand itself, three to
// a finger, two to the thumb), each with the matrix that undoes its own pose.
const _hands = {};            // 1 and -1 -> { geo, inv }
let _handsComing = null;
function mirrored({ geo, inv }) {
  const g = geo.clone(), P = g.attributes.position.array, N = g.attributes.normal.array, S = g.attributes.aShade.array, I = g.index.array;
  for (let i = 0; i < P.length; i += 3) { P[i] = -P[i]; N[i] = -N[i]; }
  for (let i = 1; i < S.length; i += 4) S[i] = 255 - S[i];
  for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  const D = new THREE.Matrix4().makeScale(-1, 1, 1);
  return { geo: g, inv: inv.map((m) => new THREE.Matrix4().multiplyMatrices(D, m).multiply(D)) };
}
function loadHands() {
  if (_hands[1]) return Promise.resolve(_hands);
  if (!_handsComing) {
    _handsComing = loadGLTF("assets/models/people/hand.glb").then((gltf) => {
      let o = null;
      gltf.scene.traverse((q) => { if (q.isSkinnedMesh) o = q; });
      const A = o.geometry.attributes, n = A.position.count, geo = new THREE.BufferGeometry();
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), shade = new Uint8Array(n * 4), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        pos.set([A.position.getX(i), A.position.getY(i), A.position.getZ(i)], i * 3);
        nor.set([A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i)], i * 3);
        shade.set([A.color.getX(i), A.color.getY(i), A.color.getZ(i), A.color.getW(i)].map((v) => Math.round(v * 255)), i * 4);
        si.set([A.skinIndex.getX(i), A.skinIndex.getY(i), A.skinIndex.getZ(i), A.skinIndex.getW(i)], i * 4);
        sw.set([A.skinWeight.getX(i), A.skinWeight.getY(i), A.skinWeight.getZ(i), A.skinWeight.getW(i)], i * 4);
      }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      geo.setAttribute("aShade", new THREE.BufferAttribute(shade, 4, true));
      geo.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
      geo.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
      geo.setIndex(new THREE.BufferAttribute(Uint16Array.from(o.geometry.index.array), 1));
      _hands[1] = { geo, inv: o.skeleton.boneInverses.map((m) => m.clone()) };
      _hands[-1] = mirrored(_hands[1]);
      shareGeometry(_hands[1].geo); shareGeometry(_hands[-1].geo);
      return _hands;
    });
    _handsComing.catch(() => { _handsComing = null; });
  }
  return _handsComing;
}
const handHere = (side) => _hands[side > 0 ? 1 : -1] || null;

function loadBody(bodyType, topStyle, low, legs) {
  const key = keyOf(bodyType, topStyle, low, legs);
  if (_made.has(key)) return Promise.resolve(_made.get(key));
  if (_coming.has(key)) return _coming.get(key);
  const build = buildOf(bodyType), below = legsOf(legs), files = [fileOf(build, below, low), fileOf(build, topOf(topStyle), low)];
  if (below !== "legs") files.push(`assets/models/people/${build}-bare.glb`);
  const p = Promise.all([loadHands(), ...files.map((f) => loadGLTF(f))]).then(([, ...parts]) => {
    const made = { body: shareGeometry(join(turnForearms(bendToes(parts.flatMap(piecesOf), build)))) };
    Object.assign(made, clothesOf(made.body));
    _made.set(key, made); _coming.delete(key);
    return made;
  });
  p.catch(() => _coming.delete(key));     // asked for again next time
  _coming.set(key, p);
  return p;
}
const bodyHere = (bodyType, topStyle, low, legs) => _made.get(keyOf(bodyType, topStyle, low, legs)) || null;

// What the shape alone cannot show. The files keep, for every point, how much
// of the open air it sees and how far it is from the nearest seam: the first
// keeps the sky out from under an arm or a hem, the second draws the stitching
// and sinks it into the cloth. (A mesh without the numbers is simply open.)
// On a hand or a bare foot (the fourth number under .9) the two in the middle
// are the place on the fingertip instead, and the fourth how near a joint is:
// from those the skin gets its nails, its redder knuckles and its paler palm.
const HAND_SKIN = `#include <map_fragment>
float nlK = 0.0;
if (vShade.w < 0.9) {
  vec2 nlQ = abs((vShade.yz - 0.50196) * 4.0);
  float nlE = pow(pow(nlQ.x, 2.6) + pow(nlQ.y, 2.6), 0.3846), nlW = clamp(fwidth(nlE), 0.03, 0.6);
  nlK = 1.0 - smoothstep(1.0 - nlW, 1.0 + nlW, nlE);
  float nlTip = smoothstep(0.74, 0.80, (vShade.z - 0.50196) * 4.0) * nlK, nlRim = smoothstep(1.0 - nlW * 2.0 - 0.14, 1.0, nlE) * (1.0 - smoothstep(1.0, 1.16 + nlW * 2.0, nlE));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.34, 0.25), 0.26 * vPalm);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.02, 0.86, 0.82), 0.75 - vShade.w * 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.10, 0.98, 0.97) + vec3(0.050, 0.030, 0.028), nlK);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.7 + vec3(0.20, 0.18, 0.16), nlTip * 0.55);
  diffuseColor.rgb *= 1.0 - 0.20 * nlRim;
}`;
// Light goes a little way into skin and comes out redder, so the edge of a
// shadow on it is warm and soft: the same for a face, a neck and a hand.
const softSkin = (frag) => frag.replace("#include <lights_physical_pars_fragment>", THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  "reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );",
  `vec3 skW = vec3( 0.20, 0.11, 0.08 ), skL = directLight.color;
	float skM = max( skL.r, max( skL.g, skL.b ) );
	if ( skM > 6.0 ) skL *= pow( skM / 6.0, - 0.7 );   // (a lamp a hand's breadth away: skin doesn't burn out)
	reflectedLight.directDiffuse += max( vec3( 0.0 ), ( vec3( dot( geometryNormal, directLight.direction ) ) + skW ) / ( ( 1.0 + skW ) * ( 1.0 + skW ) ) ) * skL * BRDF_Lambert( material.diffuseColor );`));
function bodyShade(material, { seam = 0, skin = false } = {}) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    if (prev) prev.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 aShade;\nvarying vec4 vShade;${skin ? "\nvarying float vPalm;" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvShade = aShade;${skin ? "\nvPalm = aShade.w < 0.9 ? smoothstep(0.10, 0.80, -normal.z) : 0.0;" : ""}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", (skin ? "#include <common>\nvarying float vPalm;" : "#include <common>") + "\nvarying vec4 vShade;\nfloat seamAt(float d, float w, float px) { return (1.0 - smoothstep(w, w + px, abs(d))) * w / (w + px * 0.5); }")
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
{ float open = 1.0 - vShade.x;
  reflectedLight.indirectDiffuse *= mix(0.12, 1.0, open);
  reflectedLight.indirectSpecular *= open * open;
  reflectedLight.directDiffuse *= mix(0.62, 1.0, smoothstep(0.0, 0.75, open));
  reflectedLight.directSpecular *= smoothstep(0.0, 0.6, open); }`);
    if (skin) shader.fragmentShader = softSkin(shader.fragmentShader)
      .replace("#include <map_fragment>", HAND_SKIN)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.36, nlK);");
    if (!seam) return;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <map_fragment>", `#include <map_fragment>
float smD = (vShade.y - 0.50196) * 0.05, smP = max(fwidth(smD), 1e-5), smV = smoothstep(0.08, 0.30, vShade.z);
float smH = smV * (seamAt(smD, 0.0011, smP) + 0.55 * seamAt(smD - 0.0062, 0.0006, smP));
diffuseColor.rgb *= 1.0 - ${seam.toFixed(3)} * smH;`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{ vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), s1 = cross(sY, normal), s2 = cross(normal, sX);
  float sD = dot(sX, s1) * faceDirection, sK = 0.0009 * (1.0 - smoothstep(1.4, 3.0, length(vViewPosition)));
  normal = normalize(abs(sD) * normal + sign(sD) * (dFdx(smH) * s1 + dFdy(smH) * s2) * sK); }`);
  };
  const prevKey = material.customProgramCacheKey;
  material.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + "|shade" + seam + (skin ? "s" : ""); };
}

export { SLOT, BALL, BONE_AT, buildOf, piecesOf, fieldOf, softSkin, loadBody, bodyHere, loadHands, handHere, bodyShade };
