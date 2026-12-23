// The SDF-built head: face landmarks and FACS morphs, eyes and lids, hair
// locks and the strand texture.

import * as THREE from "three";
import { surfaceDetail, weldParts, _hsat, _sstep, _falloff, pbrMat } from "./human-base.js";

// ---- sculpted head surface ---------------------------------------------
// Returns a function (theta, phi) -> THREE.Vector3 giving a point on a REAL
// head: an ellipsoid pushed and pulled by anatomical fields. Nothing here is
// a separate glued-on mesh — the brow ridge, eye sockets, nose, lips, jaw and
// chin are all one continuous surface, which is the whole reason the face
// finally reads as a face instead of a bowling ball with beads on it.
//
// Head-local space: origin at the middle of the skull, +Z is forward (the
// face), +Y up. Canonical head height ≈ 0.232 m (crown +0.116, chin −0.116).
// Vertical landmarks follow the classical head canon: pupils on the head's
// horizontal midline, nose base halfway from brow to chin, lip seam a third
// of the way down from nose base to chin.
const FACE = {
  eyeY:      0.0050,  // pupil line — a real head's eyes sit at its vertical middle
  eyeX:      0.0318,  // pupil separation / 2 (slightly closer for female soft face)
  eyeZ:      0.0688,  // eyeball CENTRE depth — the cornea apex lands ~8 mm behind the brow
  eyeR:      0.0131,  // eyeball radius — a touch over anatomical, for a readable eye at game distance
  browY:     0.0205,
  noseTipY: -0.0335,
  noseBaseY:-0.0445,
  mouthY:   -0.0635,  // the lip seam
  chinY:    -0.0975,
  earY:     -0.0080,
};

// The head is a signed-distance sculpt: a skull, a face mass, a jaw, a chin,
// cheekbones, a nose and lips as soft solids blended into ONE surface, with
// the eye sockets carved out of it. headPoint(theta, phi) casts a ray from the
// skull centre in that direction and returns where it leaves the solid, so
// every consumer that walks the head by angle (the shells, the brows, the
// mouth patch, the landmark probes) keeps working unchanged.
//
// This replaced an ellipsoid pushed around by ~40 gaussian fields. That
// approach could not hold a face together: every push was centred on a depth
// that the pushes before it had already moved, so each retune shifted the
// others, and the head settled into a flat mask with a wedge for a mouth.
// Solids compose — a nose is a nose wherever the cheek ends up.
function _sdEll(x, y, z, rx, ry, rz) {
  const a = x / rx, b = y / ry, c = z / rz;
  const k0 = Math.sqrt(a * a + b * b + c * c);
  const a1 = a / rx, b1 = b / ry, c1 = c / rz;
  const k1 = Math.sqrt(a1 * a1 + b1 * b1 + c1 * c1);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
// Round cone from A (radius ra) to B (radius rb) — a capsule whose radius
// varies linearly along it. Good enough for a nose bridge and a jaw line.
function _sdCone(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const px = x - ax, py = y - ay, pz = z - az;
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const h = _hsat((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz));
  const dx = px - ux * h, dy = py - uy * h, dz = pz - uz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
}
function _smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
function _smax(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

// Where the hairline sits, as the polar angle from the crown, for |theta|
// around the head (0 = face). Measured on the SDF sculpt: forehead line ~4.5
// cm above the brow, temples lower, sideburn in front of the ear, clear over
// the ear, down to the nape at the back.
const _HAIR_REACH = [
  [0.00, 0.80], [0.45, 0.84], [0.85, 1.00], [1.12, 1.30], [1.33, 1.44],
  [1.52, 1.30], [1.72, 1.40], [2.05, 1.88], [2.55, 2.10], [Math.PI, 2.14],
];
function _hairReach(a) {
  const T = _HAIR_REACH;
  if (a <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) {
    if (a <= T[i][0]) {
      const f = (a - T[i - 1][0]) / (T[i][0] - T[i - 1][0]);
      const k = f * f * (3 - 2 * f);
      return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * k;
    }
  }
  return T[T.length - 1][1];
}

// Fine strand texture shared by every hair surface: soft vertical streaks,
// tileable both ways, used as a light albedo modulation and a bump map. A
// flat-coloured shell is the "helmet"; streaks that run WITH the fall are
// most of what makes a surface read as hair.
let _hairStrandTex = null;
function getHairStrandTex(repU, repV) {
  if (!_hairStrandTex) {
    if (typeof document === "undefined") return null;
    const W = 256, H = 256;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.fillStyle = "rgb(218,218,218)";
    g.fillRect(0, 0, W, H);
    let seed = 1234567;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1100; i++) {
      const x0 = rnd() * W, v = (150 + rnd() * 105) | 0;
      const amp = rnd() * 2.5, ph = rnd() * Math.PI * 2;
      g.strokeStyle = `rgba(${v},${v},${v},${(0.30 + rnd() * 0.55).toFixed(2)})`;
      g.lineWidth = 0.6 + rnd() * 1.8;
      for (const off of [-W, 0, W]) {
        g.beginPath();
        for (let y = 0; y <= H; y += 8) {
          const xx = x0 + off + Math.sin((y / H) * Math.PI * 2 + ph) * amp;
          if (y === 0) g.moveTo(xx, y); else g.lineTo(xx, y);
        }
        g.stroke();
      }
    }
    _hairStrandTex = new THREE.CanvasTexture(c);
    _hairStrandTex.wrapS = _hairStrandTex.wrapT = THREE.RepeatWrapping;
    _hairStrandTex.anisotropy = 4;
  }
  const t = _hairStrandTex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repU, repV);
  t.needsUpdate = true;
  return t;
}

// Rest angles of the animated lid caps (rotation.x). Positive closes the
// upper lid and opens the lower one.
// Rest: the upper lid over the top ~2 mm of a 12 mm iris, the lower lid just
// touching its bottom. (−0.29 sat the upper lid 4.9 mm above centre, which
// exposed the whole iris once the iris was its real size.)
const LID_UP0 = -0.205, LID_LO0 = 0.25;

// Ambient occlusion of a surface point from its distance field: step out
// along the normal and see how much of the step the solid takes back.
function _sdfAO(sdf, p) {
  const e = 2e-4;
  let nx = sdf(p.x + e, p.y, p.z) - sdf(p.x - e, p.y, p.z);
  let ny = sdf(p.x, p.y + e, p.z) - sdf(p.x, p.y - e, p.z);
  let nz = sdf(p.x, p.y, p.z + e) - sdf(p.x, p.y, p.z - e);
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  let occ = 0, wsum = 0;
  const H = [0.0025, 0.005, 0.009, 0.015];
  for (let i = 0; i < H.length; i++) {
    const h = H[i], w = 1 / (i + 1);
    const d = sdf(p.x + nx * h, p.y + ny * h, p.z + nz * h);
    occ += Math.max(0, (h - d) / h) * w;
    wsum += w;
  }
  const ao = 1 - Math.min(1, occ / wsum) * 1.25;
  return 0.84 + 0.16 * Math.max(0, ao);
}

// ---- the lips ---------------------------------------------------------------
// The lips are a RELIEF on the muzzle — a height in metres over (x, y) on the
// front of the face — and not solids of their own. As two ellipsoids with a
// 1.8 mm slot cut between them and 3 mm "tucks" at the corners they were made
// of features smaller than a cell of the head grid (3.1 mm columns, 2.4 mm
// rows): the slot was caught by some columns and missed by the next, which
// drew a row of vertical ridges exactly like bared teeth; each tuck was one
// spiked vertex, a notch at either corner; and the slot under the lower lip
// came out as a rectangle. Nothing here is narrower than two cells except the
// seam itself, and the head shell lays a row of vertices ALONG the seam
// (`seamY` in buildHeadShell), so that one line is drawn rather than sampled.
//
// The same function gives the vermilion mask, so the lip colour cannot drift
// off the lip shape: read `_lipRelief.mask` (0..1) and `.upper` (0..1, how
// much of that is the upper lip) after a call.
const LIP = {
  halfW: 0.0257,                 // seam centre to the corner of the mouth
  // Vermilion heights at the midline. The upper lip was 7.4 mm less a bow dip —
  // 5.5 mm, most of it facing the floor — and read as a line over a lower lip.
  upH: 0.0079, loH: 0.0094,
  upA: 0.0018, loA: 0.0021,      // how far each lip stands proud — lower is fuller
  bow: 0.33,                     // depth of the cupid's-bow dip, as a share of upH
  // The lip line is not ruled: it dips a hair under the tubercle and the
  // corners rest a little ABOVE the middle — the difference between a mouth at
  // ease and a stern one. (Millimetres; more than ~2 is a smirk.)
  cornerUp: 0.0008, midDip: 0.0005,
  // The mouth can open. The skull grid carries FOUR rows along the seam, 20 µm
  // apart in height: the edge of the upper lip, two rows of mouth interior, the
  // edge of the lower lip. The two interior rows sit `cavity` metres BEHIND the
  // edges (less toward the corners), so between the lips there is already a
  // pocket — roof, back wall, floor — folded shut. The jawOpen field carries
  // everything below the seam down with the jaw and leaves everything above
  // it, which unfolds the pocket; the teeth stand inside it.
  rowGap: 0.00002,
  cavity: 0.0120,
};
// Height of the lip line at x. Flat beyond the corners (and with no slope AT
// the corner, so the grid rows that follow it do not kink there).
function _lipSeamY(x) {
  const u = Math.min(1, Math.abs(x) / LIP.halfW);
  const g = u * Math.sqrt(u), k = g * g * (3 - 2 * g);
  return FACE.mouthY + LIP.cornerUp * k - LIP.midDip * Math.exp(-(x * x) / (0.0046 * 0.0046));
}
// How far the lips can part at this x: 1 mid-mouth, 0 at and beyond the corners.
function _lipAperture(x) {
  const u = x / (LIP.halfW * 0.95);
  return u * u >= 1 ? 0 : Math.pow(1 - u * u, 0.75);
}
// Depth of the folded mouth pocket behind the lip edges at x.
function _lipCavity(x) {
  return LIP.cavity * Math.sqrt(_lipAperture(x));
}
function _lipRelief(x, y) {
  const ax = Math.abs(x), u = ax / LIP.halfW;
  const v = y - _lipSeamY(x);
  let h = 0, mask = 0, upper = 0;
  if (u < 1) {
    const e = 1 - u * u;
    const amp = Math.pow(e, 0.85);
    // Cupid's bow: the upper border peaks ~6 mm either side of the midline
    // and dips between the peaks — wide enough to land on several columns of
    // the head grid, or it is gone at any distance.
    const bow = 1 - LIP.bow * Math.exp(-(x * x) / (0.0040 * 0.0040));
    const Hu = LIP.upH * Math.pow(e, 0.55) * bow;
    const Hl = LIP.loH * Math.pow(1 - u * u * Math.sqrt(u), 0.70);
    if (v >= 0) {
      // The upper lip is fullest low down, a third of the way up from the
      // seam, and from there it leans back only a little to its border; the
      // skin above the border ramps out to meet it. (It used to fall all the
      // way back to the face at the border, which made the lip a ridge whose
      // lower, larger half faced the floor: under any light from above the
      // whole upper lip was one dark line.)
      const full = LIP.upA * amp * (1 + 0.14 * Math.exp(-(x * x) / (0.0045 * 0.0045)));   // + the tubercle
      const B = 0.60, t = v / Math.max(1e-5, Hu);
      if (t < 1) {
        const k = t < 0.32 ? 1 - 0.40 * (1 - t / 0.32) * (1 - t / 0.32)
          : B + (1 - B) * (0.5 + 0.5 * Math.cos(Math.PI * (t - 0.32) / 0.68));
        h += full * k;
      } else {
        const s = (v - Hu) / 0.0068;
        if (s < 1) h += full * B * (0.5 + 0.5 * Math.cos(Math.PI * s));
      }
      mask = _sstep(1.05, 0.88, t); upper = 1;
    } else {
      const t = -v / Math.max(1e-5, Hl);
      if (t < 1) {
        const k = t < 0.38 ? 1 - 0.42 * (1 - t / 0.38) * (1 - t / 0.38) : 0.5 + 0.5 * Math.cos(Math.PI * (t - 0.38) / 0.62);
        h += LIP.loA * amp * k;
      }
      mask = _sstep(1.04, 0.86, t);
    }
    mask *= _sstep(1.0, 0.90, u);
    // The seam: a fine crease where the lips meet, fading out to the corners.
    h -= 0.0004 * Math.sqrt(e) * Math.exp(-(v * v) / (0.0011 * 0.0011));
  }
  // Corners: a soft, shallow hollow just outside each end of the seam.
  const cx = ax - LIP.halfW - 0.0012;
  h -= 0.0011 * Math.exp(-(cx * cx) / (0.0042 * 0.0042) - (v * v) / (0.0046 * 0.0046));
  // Philtrum: a faint groove from the bow up toward the nose.
  const pv = (v - 0.0128) / 0.0050;
  h -= 0.0009 * Math.exp(-(x * x) / (0.0034 * 0.0034) - pv * pv);
  // Mentolabial fold: the soft dip between the lower lip and the chin.
  const mv = (v + 0.0166) / 0.0048;
  h -= 0.00085 * Math.exp(-(x * x) / (0.0150 * 0.0150) - mv * mv);
  _lipRelief.mask = mask; _lipRelief.upper = upper;
  return h;
}
_lipRelief.mask = 0; _lipRelief.upper = 0;
// The front surface of the head straight in front of (x, y).
function _frontZ(sdf, x, y) {
  let z = 0.135;
  while (z > 0.03 && sdf(x, y, z) > 0) z -= 0.001;
  let lo = z, hi = z + 0.001;
  for (let i = 0; i < 12; i++) { const m = (lo + hi) * 0.5; if (sdf(x, y, m) < 0) lo = m; else hi = m; }
  return (lo + hi) * 0.5;
}

// Radial samples in millimetres from the CC0 MakeHuman hm08 base head.
// Rows run crown to jaw in 15° steps. Columns run midline to nape in 15° steps.
// Aligned to the rig's eyes and crown. The eye, nose and mouth geometry are
// authored below so their animation landmarks stay registered.
const HEAD_PROFILE = [
  116, 116, 116, 116, 116, 116, 116, 116, 116, 116, 116, 116, 116,
  117, 117, 117, 117, 117, 116, 115, 116, 116, 116, 115, 115, 115,
  116, 115, 115, 114, 112, 111, 109, 110, 111, 112, 113, 112, 112,
  111, 110, 108, 105, 102, 99, 98, 98, 102, 104, 107, 106, 105,
  106, 104, 100, 95, 90, 86, 86, 87, 89, 92, 98, 98, 96,
  99, 96, 93, 87, 79, 76, 75, 77, 79, 82, 88, 89, 88,
  95, 85, 89, 86, 78, 73, 76, 70, 72, 75, 80, 84, 83,
  114, 95, 94, 89, 80, 74, 73, 67, 68, 72, 76, 77, 77,
  114, 107, 100, 91, 83, 78, 71, 67, 70, 75, 79, 77, 75,
  128, 120, 108, 98, 89, 80, 74, 74, 78, 87, 93, 87, 83,
];

function anatomicalHeadRadius(theta, phi) {
  const col = Math.min(theta, 2 * Math.PI - theta) * 12 / Math.PI;
  const row = Math.min(8.999, phi * 12 / Math.PI);
  const x = Math.min(11, Math.floor(col)), y = Math.floor(row);
  const i = y * 13 + x;
  const mix = THREE.MathUtils.lerp;
  return 0.001 * mix(
    mix(HEAD_PROFILE[i], HEAD_PROFILE[i + 1], col - x),
    mix(HEAD_PROFILE[i + 13], HEAD_PROFILE[i + 14], col - x),
    row - y
  );
}

function makeHeadSurface(shape) {
  // shape: 0 = softer/rounder (woman/child), 1 = squarer/heavier (man)
  const sq = shape;
  const EX = FACE.eyeX, EY = FACE.eyeY, EZ = FACE.eyeZ;
  function sdf(x, y, z) {
    const ax = Math.abs(x);
    // --- the big masses -------------------------------------------------
    // Cranium, long front-to-back, and the rounded forehead rising out of it.
    // Measured 2026-11-07 (widths in cm by height): the old single ellipsoid
    // was widest at EYE level (14.9) and tapered to 12.3 five centimetres
    // above — an egg, with the face as its broadest band. A real skull is
    // widest at the parietal eminences, well above the ears (~15.3), and the
    // face below is narrower than the skull above it; that is what reads as
    // "temples", and without it a face looks long whatever its thirds are.
    // So: the cranium carries the face width, a second mass above it carries
    // the parietal fullness.
    let d = _sdEll(x, y - 0.0200, z + 0.0060, 0.0705 + 0.0015 * sq, 0.0880, 0.0900);
    d = _smin(d, _sdEll(x, y - 0.0480, z + 0.0120, 0.0745 + 0.0015 * sq, 0.0500, 0.0800), 0.014);
    d = _smin(d, _sdEll(x, y - 0.0450, z - 0.0300, 0.0580, 0.0450, 0.0560), 0.020);
    // Midface — the block the eyes, cheeks and upper jaw sit in.
    d = _smin(d, _sdEll(x, y + 0.0200, z - 0.0300, 0.0590 + 0.0040 * sq, 0.0450, 0.0580), 0.032);
    // Lower face: the maxilla's curve under the lips and the mandible body.
    d = _smin(d, _sdEll(x, y + 0.0585, z - 0.0200, 0.0375 + 0.0080 * sq, 0.0340, 0.0680), 0.034);
    // Mandible: chin → jaw angle → up the ramus toward the ear. A soft V for
    // the soft faces, a wider angle for the square ones.
    const gx = 0.0400 + 0.0100 * sq, gy = -0.0650 + 0.0020 * sq;
    d = _smin(d, _sdCone(ax, y, z, 0.0090, -0.0880, 0.0650, gx, gy, -0.0040, 0.0078, 0.0070 + 0.0025 * sq), 0.018);
    d = _smin(d, _sdCone(ax, y, z, gx, gy, -0.0040, 0.0460, -0.0300, -0.0140, 0.0070 + 0.0025 * sq, 0.0085), 0.016);
    // Chin: a small rounded mass, set well behind the nose tip.
    d = _smin(d, _sdEll(x, y + 0.0840, z - 0.0730, 0.0220 + 0.0040 * sq, 0.0150, 0.0160), 0.018);
    // Cheekbones, and the soft apples of the cheeks under the eyes.
    // Zygomatic arch: further out and deeper front-to-back, so the face has a
    // cheekbone plane (bizygomatic ~13.2 cm) instead of a smooth egg side.
    d = _smin(d, _sdEll(ax - 0.0520, y + 0.0060, z - 0.0480, 0.0135, 0.0105, 0.0200), 0.028);
    d = _smin(d, _sdEll(ax - 0.0330, y + 0.0190, z - 0.0740, 0.0190, 0.0150, 0.0120), 0.026);
    // Buccal fullness: a young face is convex from cheekbone to jaw. Without
    // it the side of the face caves in under the cheekbone (the gaunt look).
    d = _smin(d, _sdEll(ax - 0.0380, y + 0.0440, z - 0.0450, 0.0160 - 0.0020 * sq, 0.0230, 0.0300), 0.030);
    // Brow ridge — a soft shelf over the eye, heavier on square heads.
    d = _smin(d, _sdEll(ax - 0.0260, y - 0.0215, z - 0.0770, 0.0260, 0.0075 + 0.0015 * sq, 0.0080 + 0.0030 * sq), 0.016);

    const r = Math.sqrt(x * x + y * y + z * z);
    if (r > 0.043 && r < 0.145) {
      const theta = Math.atan2(ax, z);
      const phi = Math.acos(y / r);
      const crown = _sstep(0.033, 0.083, y);
      const cheekSide = _sstep(0.045, 0.069, ax) * _sstep(-0.077, -0.041, y);
      const profileWeight = Math.max(crown, 0.8 * cheekSide)
        * _sstep(2.35, 1.98, phi) * _sstep(0.043, 0.062, r);
      const profile = anatomicalHeadRadius(theta, phi) + 0.002 * sq;
      const difference = THREE.MathUtils.clamp(r - profile - d, -0.012, 0.012);
      d += difference * (0.52 * profileWeight);
    }

    // --- eyes -----------------------------------------------------------
    // An orbit recessed around each eye, a skin "lid ball" hugging the globe
    // (the eyelids ARE this surface), and an almond fissure cut through it so
    // the globe shows. The animated lid caps sit just inside the lid ball and
    // set the actual aperture, so blinking and fear still work unchanged.
    {
      const ex = ax - EX, ey = y - EY, ez = z - EZ;
      d = _smax(d, -_sdEll(ex, ey - 0.0010, ez - 0.0140, 0.0180, 0.0120, 0.0090), 0.008);
      const lidR = FACE.eyeR * 1.096;
      d = _smin(d, Math.sqrt(ex * ex + ey * ey + ez * ez) - lidR, 0.005);
      // Fissure, tilted a few degrees up at the outer corner.
      const ty = ey - 0.09 * ex;
      // ~11.5 mm tall, like a real palpebral fissure. At 0.54 (14 mm) the
      // sclera showed above and below the iris — the startled stare.
      d = _smax(d, -_sdEll(ex + 0.0006, ty, ez - lidR, FACE.eyeR * 1.22, FACE.eyeR * 0.47, 0.0100), 0.0016);
    }

    // --- nose -----------------------------------------------------------
    {
      let n = _sdCone(x, y, z, 0, 0.0040, 0.0820, 0, -0.0225, 0.1025, 0.0074, 0.0078);
      n = _smin(n, _sdEll(x, y + 0.0295, z - 0.1050, 0.0078, 0.0074, 0.0080), 0.006);
      n = _smin(n, _sdEll(ax - 0.0100, y + 0.0352, z - 0.0930, 0.0058, 0.0050, 0.0058), 0.006);
      d = _smin(d, n, 0.013);
      // Nostrils: two shallow dents under the tip, so they catch their own shade.
      d = _smax(d, -_sdEll(ax - 0.0072, y + 0.0412, z - 0.0985, 0.0026, 0.0015, 0.0030), 0.003);
    }
    // --- mouth ----------------------------------------------------------
    {
      // The muzzle: the convexity of the teeth and gums under the lips. Real
      // lips stand ~3 mm proud of the subnasale and the chin sits a little
      // behind them — but as one broad mound, never a block set on the face.
      d = _smin(d, _sdEll(x, y + 0.0630, z - 0.0795, 0.0250, 0.0150, 0.0130), 0.016);
      // Subnasal trough: the skin dips between the nose base and the upper lip.
      d = _smax(d, -_sdEll(x, y + 0.0445, z - 0.0975, 0.0095, 0.0028, 0.0045), 0.004);
      // The lips themselves, the seam, the corners, the philtrum and the fold
      // over the chin are one relief on that mound (see _lipRelief).
      if (z > 0.045) d -= _lipRelief(x, y) * _sstep(0.045, 0.065, z);
    }
    return d;
  }
  // Ray-cast from the skull centre. Sphere-trace inward from outside the head
  // (so the OUTERMOST surface wins where a ray grazes a feature), then bisect.
  const out = () => new THREE.Vector3();
  function headPoint(theta, phi) {
    const sp = Math.sin(phi);
    const dx = sp * Math.sin(theta), dy = Math.cos(phi), dz = sp * Math.cos(theta);
    let t = 0.18;
    for (let i = 0; i < 64; i++) {
      const d = sdf(dx * t, dy * t, dz * t);
      if (d < 4e-5) break;
      t -= Math.max(d * 0.8, 2e-5);
      if (t < 0.02) { t = 0.02; break; }
    }
    let lo = t - 0.004, hi = t + 0.004;
    for (let i = 0; i < 4 && sdf(dx * lo, dy * lo, dz * lo) > 0; i++) lo -= 0.004;
    for (let i = 0; i < 4 && sdf(dx * hi, dy * hi, dz * hi) < 0; i++) hi += 0.004;
    for (let i = 0; i < 14; i++) {
      const m = (lo + hi) * 0.5;
      if (sdf(dx * m, dy * m, dz * m) < 0) lo = m; else hi = m;
    }
    const r = (lo + hi) * 0.5;
    const v = out();
    v.set(dx * r, dy * r, dz * r);
    return v;
  }
  headPoint.sdf = sdf;
  headPoint.shape = shape;
  return headPoint;
}

// ---- the sculpt, measured ahead of time ---------------------------------
// Ray-casting the sculpt is ~600,000 distance-field calls: two seconds of a
// frozen page on a fast laptop and five or more on a cheap phone, in every
// player's first trial, for an answer that depends only on the head's shape
// and the grid. scripts/bake-heads.cjs casts them once and writes the radii
// (assets/models/heads/<shape>-<lo|hi>.bin); main.js fetches the player's file
// beside the realm's code. Without the file, or with one that no longer
// matches this sculpt, everything is cast here exactly as before.
const HEAD_BAKE_R0 = 0.02, HEAD_BAKE_R1 = 0.20;      // metres, the uint16's range
const _headBakes = new Map();                         // "<shape>|<grid>" → { r, ao }
let _bakeRec = null;                                  // set by the bake script only
const headBakeName = (bodyType) => (bodyType === "man" ? "man" : bodyType === "woman" ? "woman" : "other");
const headShapeOf = (bodyType) => (bodyType === "man" ? 1.0 : bodyType === "woman" ? 0.25 : 0.5);
const _gridKey = (NU, NV, warp, seam) => NU + "x" + NV + (warp ? "w" : "") + (seam ? "s" : "");
function seedHeadBake(bodyType, buf) {
  const shape = headShapeOf(bodyType), dv = new DataView(buf);
  const hl = dv.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  let at = 4 + hl;
  const take = (n) => {
    // Stored as differences, low bytes then high bytes: a smooth surface
    // gzips to about half that way.
    const out = new Uint16Array(n), lo = new Uint8Array(buf, at, n), hi = new Uint8Array(buf, at + n, n);
    let v = 0;
    for (let i = 0; i < n; i++) { v = (v + (lo[i] | (hi[i] << 8))) & 65535; out[i] = v; }
    at += n * 2;
    return out;
  };
  const hp = makeHeadSurface(shape), grids = [];
  for (const g of head.grids) grids.push([g.key, { r: take(g.n), ao: g.ao ? take(g.n) : null }]);
  // Does the file still describe this sculpt? A few rays say so.
  for (const [th, ph, r] of head.probe) {
    if (Math.abs(hp(th, ph).length() - r) > 2e-5) throw new Error("head bake is out of date: run scripts/bake-heads.cjs");
  }
  for (const [k, g] of grids) _headBakes.set(shape + "|" + k, g);
  if (!_earSurfCache.has(shape)) _earSurfCache.set(shape, head.ear);
}
const _bakeLoads = new Map();
// Never rejects (false: no usable file) and never holds a trial back for long:
// the bake only saves time.
function loadHeadBake(bodyType, lowDetail) {
  const name = headBakeName(bodyType) + (lowDetail ? "-lo" : "-hi");
  if (!_bakeLoads.has(name)) {
    const got = fetch("./assets/models/heads/" + name + ".bin")
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((b) => { if (b) seedHeadBake(bodyType, b); return !!b; })
      .catch((e) => { console.warn("head bake:", (e && e.message) || e); return false; });
    _bakeLoads.set(name, Promise.race([got, new Promise((r) => setTimeout(() => r(false), 4000))]));
  }
  return _bakeLoads.get(name);
}
// For scripts/bake-heads.cjs: record every grid the figures built meanwhile ask for.
function recordHeadBake(on) { const was = _bakeRec; _bakeRec = on ? new Map() : null; return was; }

// ---- facial expression fields (FACS-lite morph targets) -----------------
// Everything above sculpts ONE face. Until now that face never moved: the only
// expression channels were rotating the brow ribbons, rotating the eyelids and
// popping a dark cap open at the lip line. Skin that never deforms is exactly
// what makes a character read as a mask, however good the neutral sculpt is.
//
// Each entry here is a displacement FIELD over head-local space — a pure
// function of a point on the neutral surface, returning where that point goes
// at full strength. Because it is a function of position and not of (theta,
// phi), the very same field can be applied to any mesh cut from this surface:
// the skull, the beard shell, the hair cap. That is what keeps a beard from
// tearing off the chin when the jaw drops.
//
// Named for the Action Units they stand in for, because that is the vocabulary
// the fear/relief/speech drivers are written in.
const FACE_MORPHS = [
  // AU26 jaw drop. A real jaw ROTATES about a condyle just in front of the ear,
  // so the chin swings down AND back; translating the lower face straight down
  // is the classic puppet-hinge tell.
  { name: "jawOpen", apply(x, y, z, o) {
      // Cheeks and the corners of the mouth stretch between a still upper face
      // and a moving jaw; between the corners the lips PART — the upper lip
      // stays with the skull, the lower lip goes with the jaw.
      const lat = _sstep(-0.042, -0.084, y);
      const ap = z > 0.04 ? _lipAperture(x) : 0;
      // (Below the lip LINE, which is not level — see _lipSeamY.)
      const below = y < _lipSeamY(x) - 1.5 * LIP.rowGap;
      const w = (below ? lat + (1 - lat) * ap : lat * (1 - ap)) * _sstep(-0.150, -0.060, z);
      if (w <= 0) return;
      const PY = FACE.earY + 0.012, PZ = -0.030;          // condyle
      // Radians at full open. (Negative about +x: the chin goes down and back.
      // This used to be +0.30, which swung the jaw UP and forward through the
      // upper lip.)
      const a = -0.20 * w;
      const dy = y - PY, dz = z - PZ;
      o.y += (dy * Math.cos(a) + dz * Math.sin(a)) - dy;
      o.z += (-dy * Math.sin(a) + dz * Math.cos(a)) - dz;
      // The lower lip rides the jaw only partly — it is slung between the
      // corners, so the middle trails and the aperture opens as a lens.
      if (below) o.y += 0.0045 * _falloff(x, y + 0.0720, z - 0.1080, 0.0210, 0.0130, 0.040);
    } },
  // AU12 + AU6, the real smile: corners up and OUT, cheek mass lifts, the fold
  // beside the nose deepens. Corners alone give the rictus of a jack-o-lantern.
  { name: "smile", apply(x, y, z, o) {
      const sgn = Math.sign(x || 1);
      const corner = _falloff(Math.abs(x) - 0.0250, y - FACE.mouthY, z - 0.0800, 0.0175, 0.0135, 0.045);
      o.y += 0.0125 * corner;
      o.x += sgn * 0.0090 * corner;
      o.z -= 0.0035 * corner;
      const cheek = _falloff(Math.abs(x) - 0.0430, y + 0.0210, z - 0.0780, 0.0230, 0.0190, 0.050);
      o.y += 0.0058 * cheek; o.z += 0.0042 * cheek;
      const fold = _falloff(Math.abs(x) - 0.0270, y + 0.0480, z - 0.0900, 0.0075, 0.0190, 0.038);
      o.z -= 0.0042 * fold;
      // Lips thin and stretch as they draw back over the teeth.
      const lips = _falloff(x, y + 0.0655, z - 0.1050, 0.0240, 0.0150, 0.040);
      o.z -= 0.0022 * lips;
    } },
  // AU20 + AU15, the fear/grimace mouth: corners pull back and DOWN, the lips
  // flatten and tighten. This is the shape that separates fear from surprise.
  { name: "mouthStretch", apply(x, y, z, o) {
      const sgn = Math.sign(x || 1);
      const corner = _falloff(Math.abs(x) - 0.0250, y - FACE.mouthY, z - 0.0800, 0.0195, 0.0150, 0.045);
      o.x += sgn * 0.0105 * corner;
      o.y -= 0.0060 * corner;
      o.z -= 0.0050 * corner;
      const lips = _falloff(x, y + 0.0655, z - 0.1050, 0.0250, 0.0165, 0.040);
      o.z -= 0.0048 * lips;
      const chin = _falloff(x, y + 0.0880, z - 0.1000, 0.0230, 0.0140, 0.038);
      o.z += 0.0030 * chin; o.y -= 0.0016 * chin;         // mentalis bunches
    } },
  // AU1 + AU2 brow raise — the forehead skin actually travels, which is what
  // puts horizontal folds above the brow. Rotating a brow ribbon cannot.
  { name: "browRaise", apply(x, y, z, o) {
      const w = _falloff(Math.abs(x) - 0.0250, y - 0.0330, z - 0.0800, 0.0330, 0.0260, 0.050);
      o.y += 0.0072 * w;
      o.z += 0.0022 * _falloff(Math.abs(x) - 0.0250, y - 0.0520, z - 0.0720, 0.0340, 0.0170, 0.045);
      const lid = _falloff(Math.abs(x) - FACE.eyeX, y - FACE.eyeY - 0.0130, z - 0.0760, 0.0250, 0.0110, 0.040);
      o.y += 0.0030 * lid;
    } },
  // AU4 brow knit: inner ends down and together, glabella bunches forward.
  // Without the bunch a knit is invisible on a smooth forehead.
  { name: "browFurrow", apply(x, y, z, o) {
      const sgn = Math.sign(x || 1);
      const inner = _falloff(Math.abs(x) - 0.0140, y - FACE.browY - 0.004, z - 0.0870, 0.0175, 0.0150, 0.042);
      o.y -= 0.0052 * inner;
      o.x -= sgn * 0.0058 * inner;
      o.z += 0.0032 * inner;
      const gl = _falloff(x, y - FACE.browY - 0.006, z - 0.0900, 0.0090, 0.0130, 0.038);
      o.z += 0.0030 * gl;
      const dip = _falloff(Math.abs(x) - 0.0210, y - 0.0400, z - 0.0830, 0.0250, 0.0160, 0.045);
      o.y -= 0.0022 * dip;
    } },
  // AU6 + AU7 squint: lower lid rides up, the cheek packs against it, and the
  // outer canthus creases. The eye narrows from BELOW, not by dropping the lid.
  { name: "squint", apply(x, y, z, o) {
      const low = _falloff(Math.abs(x) - FACE.eyeX, y - FACE.eyeY + 0.0135, z - 0.0730, 0.0270, 0.0110, 0.040);
      o.y += 0.0060 * low; o.z += 0.0026 * low;
      const crow = _falloff(Math.abs(x) - 0.0530, y - FACE.eyeY, z - 0.0620, 0.0130, 0.0180, 0.040);
      o.z -= 0.0026 * crow;
    } },
  // AU9/AU10, the sneer that rides on disgust and hard fear: the nose wing
  // lifts, the upper lip lifts with it, the fold beside the nostril deepens.
  { name: "sneer", apply(x, y, z, o) {
      const wing = _falloff(Math.abs(x) - 0.0170, y + 0.0400, z - 0.1000, 0.0110, 0.0130, 0.030);
      o.y += 0.0044 * wing;
      const upper = _falloff(x, y + 0.0580, z - 0.1010, 0.0180, 0.0110, 0.036);
      o.y += 0.0034 * upper; o.z -= 0.0016 * upper;
      const fold = _falloff(Math.abs(x) - 0.0240, y + 0.0500, z - 0.0930, 0.0070, 0.0150, 0.036);
      o.z -= 0.0038 * fold;
    } },
  // AU18, the lip pucker ("OO" viseme): the lips push FORWARD and the corners
  // draw inward toward a rounded aperture. Without it, speech can only ever
  // open and stretch — every rounded vowel reads as the same jaw flap.
  { name: "mouthPucker", apply(x, y, z, o) {
      const sgn = Math.sign(x || 1);
      // Both lips come forward and slightly together.
      const lips = _falloff(x, y + 0.0665, z - 0.1000, 0.0225, 0.0140, 0.034);
      o.z += 0.0105 * lips;
      o.x -= sgn * 0.0065 * lips * Math.min(1, Math.abs(x) / 0.020);
      // Corners pull toward the midline (the round aperture, not the wide one).
      const corner = _falloff(Math.abs(x) - 0.0250, y - FACE.mouthY, z - 0.0800, 0.0160, 0.0130, 0.042);
      o.x -= sgn * 0.0090 * corner;
      o.z += 0.0035 * corner;
      // Chin dimpling under the puckered lower lip.
      const chin = _falloff(x, y + 0.0840, z - 0.1000, 0.0190, 0.0110, 0.034);
      o.z += 0.0020 * chin;
    } },
  // Asymmetric AU12, LEFT side only: the half-smile of a private thought —
  // relief, amusement, the moment a fear first turns into "maybe I can".
  // A full symmetric smile on command reads as a mask; the lopsided one is
  // the expression that makes a face feel like somebody's home.
  { name: "smileL", apply(x, y, z, o) {
      const side = _sstep(0.002, 0.014, x);            // 0 on the right, 1 on the left
      if (side <= 0) return;
      const corner = _falloff(Math.abs(x) - 0.0250, y - FACE.mouthY, z - 0.0800, 0.0175, 0.0135, 0.045) * side;
      o.y += 0.0115 * corner;
      o.x += 0.0075 * corner;
      o.z -= 0.0030 * corner;
      const cheek = _falloff(Math.abs(x) - 0.0430, y + 0.0210, z - 0.0780, 0.0230, 0.0190, 0.050) * side;
      o.y += 0.0045 * cheek; o.z += 0.0035 * cheek;
      // Slight asymmetric squint partner: the left lower lid rides up a touch.
      const lid = _falloff(Math.abs(x) - FACE.eyeX, y - FACE.eyeY + 0.0135, z - 0.0730, 0.0260, 0.0105, 0.040) * side;
      o.y += 0.0030 * lid;
    } },
];

// Turn a neutral position array into one morph-delta array per field above.
// Deltas, not absolute targets — three.js morph attributes are relative, and
// keeping them relative is what lets several expressions stack.
const _fmO = { x: 0, y: 0, z: 0 };
function buildFaceMorphs(posArray) {
  const n = posArray.length;
  const out = [];
  for (const M of FACE_MORPHS) {
    const d = new Float32Array(n);
    for (let i = 0; i < n; i += 3) {
      const x = posArray[i], y = posArray[i + 1], z = posArray[i + 2];
      _fmO.x = 0; _fmO.y = 0; _fmO.z = 0;
      M.apply(x, y, z, _fmO);
      d[i] = _fmO.x; d[i + 1] = _fmO.y; d[i + 2] = _fmO.z;
    }
    out.push({ name: M.name, delta: d });
  }
  return out;
}

// A thin ribbon laid along the head's surface. `path(t)` returns [theta, phi];
// `half(t)` is the ribbon's half-width in radians of phi. Used for eyebrows —
// a mask-thresholded shell gives staircase edges, and a swept tube floats.
function surfaceRibbon(headPoint, path, half, lift, mat, segs = 26) {
  const pos = [], uv = [], idx = [];
  const A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3();
  const n = new THREE.Vector3(), du = new THREE.Vector3(), dv = new THREE.Vector3();
  const ACROSS = 4;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const [th, ph] = path(t);
    const h = half(t);
    for (let k = 0; k <= ACROSS; k++) {
      const w = (k / ACROSS - 0.5) * 2;                 // −1 … +1
      const phk = ph + w * h;
      A.copy(headPoint(th, phk));
      Bv.copy(headPoint(th + 0.012, phk));
      C.copy(headPoint(th, phk + 0.012));
      du.subVectors(Bv, A); dv.subVectors(C, A);
      n.crossVectors(dv, du).normalize();
      if (!isFinite(n.x)) n.copy(A).normalize();
      // Taper to nothing at both ends so the brow has a head and a tail.
      const taper = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.35;
      const off = lift * (1 - w * w * 0.55) * taper;
      pos.push(A.x + n.x * off, A.y + n.y * off, A.z + n.z * off);
      uv.push(t, k / ACROSS);
    }
  }
  const row = ACROSS + 1;
  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < ACROSS; k++) {
      const a = i * row + k, b = a + 1, c = (i + 1) * row + k + 1, d = (i + 1) * row + k;
      idx.push(a, c, b, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = false;
  return m;
}

// Build the sculpted skull mesh plus a matching mask-driven shell generator
// (used for hair and beards, so they conform exactly to this head).
// Sculpted head geometry depends only on SHAPE and STYLE, never on colour —
// but the character creator rebuilds the whole figure on every swatch click.
// Caching the vertex arrays turns a ~77 ms hitch into a copy; the colour
// attribute is still recomputed each time, which is the cheap half.
const _headGeoCache = new Map();
const _earSurfCache = new Map();   // head shape → where the ear meets the skull (buildHead)
function buildHeadShell(headPoint, mat, opts = {}) {
  const NU = opts.nu || 56, NV = opts.nv || 40;
  const off = opts.offset || 0;      // outward thickness (hair / beard shells)
  const mask = opts.mask || null;    // (theta, phi, p) -> 0..1 keep factor
  const tint = opts.tint || null;    // (p) -> [r,g,b] multiplier, for lips/sockets
  // `fade` writes a vec4 vertex colour whose ALPHA follows the mask, so a
  // masked shell dissolves into the skin instead of ending on a polygon edge.
  // A mask boundary always steps along grid lines; no resolution fixes that.
  const fade = !!opts.fade;
  // Expression morph targets are a pure function of the baked positions, so
  // they ride the geometry cache with everything else — the cost is paid once
  // per (shape, resolution), not per swatch click in the creator.
  const attachMorphs = (g, mesh, packed) => {
    if (!packed) return;
    g.morphAttributes.position = packed.pos.map((a) => new THREE.Float32BufferAttribute(a.slice(), 3));
    g.morphAttributes.normal = packed.nor.map((a) => new THREE.Float32BufferAttribute(a.slice(), 3));
    g.morphTargetsRelative = true;
    mesh.morphTargetInfluences = new Array(packed.pos.length).fill(0);
    mesh.morphTargetDictionary = packed.dict;
  };
  const cached = opts.cacheKey && !_bakeRec ? _headGeoCache.get(opts.cacheKey) : null;
  if (cached) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(cached.pos.slice(), 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(cached.nor.slice(), 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(cached.uv.slice(), 2));
    if (tint) {
      const c = new Float32Array(cached.tintPts.length);
      for (let i = 0; i < cached.tintPts.length; i += 3) {
        const t = tint(_hsP.set(cached.tintPts[i], cached.tintPts[i + 1], cached.tintPts[i + 2]));
        const ao = cached.ao ? cached.ao[i / 3] : 1;
        c[i] = t[0] * ao; c[i + 1] = t[1] * ao; c[i + 2] = t[2] * ao;
      }
      g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    } else if (cached.col) {
      g.setAttribute("color", new THREE.Float32BufferAttribute(cached.col.slice(), 4));
    }
    g.setIndex(new THREE.BufferAttribute(cached.idx.slice(), 1));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    attachMorphs(g, m, cached.morphs);
    return m;
  }
  const pos = [], uv = [], col = [], idx = [], tintPts = [], aoArr = [];
  const grid = [];
  const P = new THREE.Vector3(), n = new THREE.Vector3();
  let count = 0;
  // Sample density follows the face. A uniform grid spends as many rows on
  // the crown (under hair) as on the lips, and a lip seam is ~2 mm: the warp
  // puts ~2x the columns across the front and ~1.7x the rows through the
  // brow-to-chin band, at the same vertex count.
  const warp = opts.warp !== false;
  const WK_T = 0.5, WK_P = 0.4, WC_P = 0.15;
  let rowPhiT = null;
  const rowPhi = (j) => {
    if (rowPhiT) return rowPhiT[j];
    const sP = (j / NV) * Math.PI;
    return warp ? sP + WK_P * 0.5 * (Math.sin(2 * (sP - WC_P)) + Math.sin(2 * WC_P)) : sP;
  };
  const colTheta = (i) => {
    const sT = (i / NU) * Math.PI * 2 - Math.PI;
    return warp ? sT - WK_T * Math.sin(sT) : sT;     // signed, 0 = the face
  };
  // `seamY` (the skull only): the grid is rebuilt around the mouth, because a
  // mouth is the one place this parameterisation cannot draw. Three things
  // are wrong with sampling it blind: (1) rows here land ~5 mm apart in
  // height — a whole upper lip gets ONE row; (2) the seam is a line of
  // constant height while rows are lines of constant angle, so it crosses
  // them at a slant and comes out as a staircase of little vertical ridges;
  // (3) rays from the skull centre arrive at the mouth 33° downhill, so the
  // upper lip shadows the seam and the top of the lower lip from them.
  // So: extra rows are packed into a band around the mouth; inside the mouth
  // zone each row is given a HEIGHT (one row exactly on the seam, its
  // neighbours ~1.3 mm either side, easing back to the band's edges) and the
  // vertex is dropped onto the surface from straight in front.
  let seam = null;
  if (opts.seamY != null && headPoint.sdf) {
    const sdfS = headPoint.sdf;
    const TAU = Math.PI * 2;
    const yAt = (th, ph) => headPoint((th + TAU) % TAU, ph).y;
    let lo = 0.9, hi = 2.3;
    for (let k = 0; k < 18; k++) { const m = (lo + hi) * 0.5; if (yAt(0, m) > opts.seamY) lo = m; else hi = m; }
    const phC = (lo + hi) * 0.5;
    // Re-space the rows: the band keeps its share of the base rows and takes
    // all of the extra ones.
    const extra = opts.seamRows || 11, NV0 = NV - extra, BAND = 0.088;
    const base = [];
    for (let j = 0; j <= NV0; j++) {
      const sP = (j / NV0) * Math.PI;
      base.push(warp ? sP + WK_P * 0.5 * (Math.sin(2 * (sP - WC_P)) + Math.sin(2 * WC_P)) : sP);
    }
    let jA = 0; while (jA < NV0 && base[jA + 1] < phC - BAND) jA++;
    let jB0 = NV0; while (jB0 > 0 && base[jB0 - 1] > phC + BAND) jB0--;
    const nIn = jB0 - jA + extra, table = [];
    for (let j = 0; j <= jA; j++) table.push(base[j]);
    for (let k = 1; k < nIn; k++) table.push(base[jA] + (base[jB0] - base[jA]) * (k / nIn));
    for (let j = jB0; j <= NV0; j++) table.push(base[j]);
    const jB = jA + nIn;
    // Rows j0..j0+3 are the four seam rows (see LIP.rowGap).
    let j0 = jA + 1;
    for (let j = jA + 1; j < jB; j++) if (Math.abs(table[j] - phC) < Math.abs(table[j0] - phC)) j0 = j;
    j0 = Math.max(jA + 2, Math.min(jB - 5, j0 - 2));
    rowPhiT = table;
    const halfW = opts.seamHalfW || 0.026;
    seam = { j0, jA, jB, cols: [], x: new Float32Array(NU + 1), w: new Float32Array(NU + 1), yTop: new Float32Array(NU + 1), yBot: new Float32Array(NU + 1) };
    for (let i = 0; i <= NU; i++) {
      const th = colTheta(i);
      if (Math.abs(th) > 0.9) continue;
      const q = headPoint((th + TAU) % TAU, table[j0]);
      seam.w[i] = _sstep(halfW * 1.9, halfW * 1.12, Math.abs(q.x));
      seam.x[i] = q.x;
      seam.yTop[i] = yAt(th, table[jA]);
      seam.yBot[i] = yAt(th, table[jB]);
    }
    // The surface straight in front of (x, y).
    seam.z = (x, y, zGuess) => {
      let z = zGuess + 0.012;
      while (z > 0.03 && sdfS(x, y, z) > 0) z -= 0.0008;
      let a = z, b = z + 0.0008;
      for (let k = 0; k < 12; k++) { const m = (a + b) * 0.5; if (sdfS(x, y, m) < 0) a = m; else b = m; }
      return (a + b) * 0.5;
    };
    seam.y = opts.seamY;
  }
  const gridKey = headPoint.shape == null ? null : headPoint.shape + "|" + _gridKey(NU, NV, warp, !!seam);
  const baked = gridKey && !_bakeRec ? _headBakes.get(gridKey) : null;
  let rec = null;
  if (_bakeRec && gridKey && !_bakeRec.has(gridKey)) {
    rec = { r: new Float64Array((NU + 1) * (NV + 1)), ao: opts.ao ? new Float64Array((NU + 1) * (NV + 1)) : null };
    _bakeRec.set(gridKey, rec);
  }
  for (let j = 0; j <= NV; j++) {
    const phiRow = rowPhi(j);
    const row = [];
    for (let i = 0; i <= NU; i++) {
      // Offset by π so the wrap seam sits on the back of the skull, never
      // down the middle of the face.
      const theta = (colTheta(i) + Math.PI * 2) % (Math.PI * 2);
      const phi = phiRow;
      const phiC = Math.max(1e-3, Math.min(Math.PI - 1e-3, phi)), gi = j * (NU + 1) + i;
      if (baked) {
        const r = HEAD_BAKE_R0 + (baked.r[gi] / 65535) * (HEAD_BAKE_R1 - HEAD_BAKE_R0), sp = Math.sin(phiC);
        P.set(sp * Math.sin(theta) * r, Math.cos(phiC) * r, sp * Math.cos(theta) * r);
      } else P.copy(headPoint(theta, phiC));
      if (rec) rec.r[gi] = P.length();
      if (seam && seam.w[i] > 0 && j > seam.jA && j < seam.jB) {
        const up = j < seam.j0, jL = seam.j0 + 3;
        let yReg;
        let x2 = P.x;
        let sink = 0;
        if (!up && j <= jL) {
          // The four seam rows share one x as well, so at rest they are one
          // line — the lip line, which curves (see _lipSeamY).
          x2 += (seam.x[i] - x2) * seam.w[i];
          yReg = _lipSeamY(x2) - (j - seam.j0) * LIP.rowGap;
          // The two interior rows are the back of the mouth pocket.
          if (j > seam.j0 && j < jL && seam.w[i] >= 1) sink = _lipCavity(x2);
        } else {
          const sK = up ? (seam.j0 - j) / (seam.j0 - seam.jA) : (j - jL) / (seam.jB - jL);
          const gK = sK * (0.55 + 0.45 * sK);
          const sY = _lipSeamY(x2);
          yReg = (up ? sY : sY - 3 * LIP.rowGap) + ((up ? seam.yTop[i] : seam.yBot[i]) - sY) * gK;
        }
        const y2 = P.y + (yReg - P.y) * seam.w[i];
        P.set(x2, y2, seam.z(x2, y2, P.z) - sink);
      }
      // Radial approximation is only used to push masked shells (hair, beard)
      // outward; the shading normals come from computeVertexNormals() below.
      // Sampling the sculpt three times per vertex for an analytic normal
      // tripled build cost for no visible gain on a grid this dense.
      n.copy(P).normalize();
      let keep = 1;
      if (mask) keep = mask(theta, phi, P, n);
      row.push({ p: P.clone(), n: n.clone(), keep });
      if (keep > 0 || !mask) {
        // Fading shells keep a floor under the offset: collapsing onto the
        // skull at the edge would z-fight with it.
        // `edgeFloor` (hats): the rim stays that fraction of the offset off the
        // skull instead of collapsing onto it, so hair fits underneath.
        const o = off * (mask ? (fade ? 0.12 + 0.88 * keep : Math.max(opts.edgeFloor || 0, Math.min(1, keep * 1.6))) : 1)
          * (opts.thickMul ? opts.thickMul(theta, phi) : 1);
        if (fade) {
          const A = keep * keep * (3 - 2 * keep);
          const sh = opts.shade ? opts.shade(theta, phi) : 1;
          col.push(sh, sh, sh, A);
        }
        pos.push(P.x + n.x * o, P.y + n.y * o, P.z + n.z * o);
        uv.push(i / NU, 1 - j / NV);
        tintPts.push(P.x, P.y, P.z);
        if (tint) {
          const c = tint(P);
          const ao = !opts.ao ? 1 : (baked && baked.ao) ? baked.ao[gi] / 65535 : opts.ao(P);
          if (rec && rec.ao) rec.ao[gi] = ao;
          aoArr.push(ao);
          col.push(c[0] * ao, c[1] * ao, c[2] * ao);
        }
        row[row.length - 1].idx = count++;
        if (seam && j === seam.j0 && seam.w[i] >= 1) seam.cols.push(i);
      } else {
        row[row.length - 1].idx = -1;
      }
    }
    grid.push(row);
  }
  let seamCol = null, idxLip = null;
  if (seam) {
    seamCol = new Uint8Array(NU + 2); idxLip = [];
    for (const ci of seam.cols) seamCol[ci] = 1;
  }
  for (let j = 0; j < NV; j++) {
    for (let i = 0; i < NU; i++) {
      const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
      if (a.idx < 0 || b.idx < 0 || c.idx < 0 || d.idx < 0) continue;
      if (mask && Math.min(a.keep, b.keep, c.keep, d.keep) <= 0) continue;
      // (a,c,b)/(a,d,c) — this winding puts the face normal OUTWARD for the
      // theta/phi parameterisation used here; the naive order renders inside-out.
      // The quad diagonal is MIRRORED across the face's midline. With one
      // diagonal everywhere the two halves of the face triangulate differently
      // — it runs along a fold on one side and across it on the other, which
      // showed as a crease from one mouth corner to the chin only.
      const at = idx.length;
      if (i * 2 < NU) idx.push(a.idx, d.idx, b.idx, b.idx, d.idx, c.idx);
      else idx.push(a.idx, c.idx, b.idx, a.idx, d.idx, c.idx);
      // The faces of the mouth pocket (between the four seam rows, inside the
      // lips) take no part in shading the lips — see lipNormals.
      if (seamCol && j >= seam.j0 && j < seam.j0 + 3 && seamCol[i] && seamCol[i + 1]) continue;
      if (idxLip) idxLip.push(idx[at], idx[at + 1], idx[at + 2], idx[at + 3], idx[at + 4], idx[at + 5]);
    }
  }
  if (idx.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (tint) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  else if (fade) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  // Shading normals. Away from the mouth these are the ordinary averaged face
  // normals. Along the seam they are built by hand, because nothing averaged
  // from the pocket's faces is usable: shut, they are slivers and folded sheets
  // whose normals point anywhere; open, the mirrored quad diagonals give the
  // vertex on the midline a different share of pocket and lip than its
  // neighbours (that was the nick at the top-centre of the upper lip and the
  // pale streak down the middle of the open mouth). So:
  //   · the two lip edges take the normal of their OWN lip only — the pocket
  //     faces are left out of the average altogether (`idxLip`);
  //   · while the lips are together the edges lean toward each other away
  //     from mid-mouth, and beyond the lips, where there is no seam at all,
  //     they are welded to one normal, or the grid's own bunching shows as a
  //     crease running on from each corner of the mouth;
  //   · the two interior rows face straight out of the mouth, all alike, so
  //     the dark of the pocket is even.
  const lipNormals = (posArr) => {
    const ng = new THREE.BufferGeometry();
    ng.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    ng.setIndex(idxLip || idx);
    ng.computeVertexNormals();
    const norArr = ng.attributes.normal.array;
    ng.dispose();
    if (!seam) return norArr;
    for (const ci of seam.cols) {
      const r = [0, 1, 2, 3].map((k) => grid[seam.j0 + k][ci].idx * 3);
      const ap = _lipAperture(grid[seam.j0][ci].p.x);
      const apart = Math.hypot(posArr[r[0]] - posArr[r[3]], posArr[r[0] + 1] - posArr[r[3] + 1], posArr[r[0] + 2] - posArr[r[3] + 2]) > 0.0004;
      const k = apart ? 0 : 1 - Math.min(1, ap * 1.4);
      const ux = norArr[r[0]], uy = norArr[r[0] + 1], uz = norArr[r[0] + 2];
      const lx = norArr[r[3]], ly = norArr[r[3] + 1], lz = norArr[r[3] + 2];
      let ax = ux + k * lx, ay = uy + k * ly, az = uz + k * lz;
      let bx = lx + k * ux, by = ly + k * uy, bz = lz + k * uz;
      const al = Math.hypot(ax, ay, az) || 1, bl = Math.hypot(bx, by, bz) || 1;
      ax /= al; ay /= al; az /= al; bx /= bl; by /= bl; bz /= bl;
      norArr[r[0]] = ax; norArr[r[0] + 1] = ay; norArr[r[0] + 2] = az;
      norArr[r[3]] = bx; norArr[r[3] + 1] = by; norArr[r[3] + 2] = bz;
      if (ap > 0) {
        for (const q of [r[1], r[2]]) { norArr[q] = 0; norArr[q + 1] = 0; norArr[q + 2] = 1; }
      } else {
        norArr[r[1]] = ax; norArr[r[1] + 1] = ay; norArr[r[1] + 2] = az;
        norArr[r[2]] = bx; norArr[r[2] + 1] = by; norArr[r[2] + 2] = bz;
      }
    }
    return norArr;
  };
  g.setAttribute("normal", new THREE.BufferAttribute(lipNormals(g.attributes.position.array), 3));
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  // Morph normals are computed, not skipped. A jaw drop rotates the whole
  // lower face ~17°, and shading it with the neutral pose's normals is exactly
  // the "the mesh moved but the light didn't" artefact that reads as a puppet.
  let packedMorphs = null;
  if (opts.morphs) {
    const base = g.attributes.position.array;
    const baseNor = g.attributes.normal.array;
    const fields = buildFaceMorphs(base);
    const posArrs = [], norArrs = [], dict = {};
    const moved = new Float32Array(base.length);
    for (let f = 0; f < fields.length; f++) {
      const d = fields[f].delta;
      for (let i = 0; i < base.length; i++) moved[i] = base[i] + d[i];
      const nn = lipNormals(moved);
      const dn = new Float32Array(base.length);
      for (let i = 0; i < base.length; i++) dn[i] = nn[i] - baseNor[i];
      posArrs.push(d); norArrs.push(dn); dict[fields[f].name] = f;
    }
    packedMorphs = { pos: posArrs, nor: norArrs, dict };
    attachMorphs(g, m, packedMorphs);
  }
  if (opts.cacheKey) {
    _headGeoCache.set(opts.cacheKey, {
      pos: g.attributes.position.array, nor: g.attributes.normal.array,
      uv: g.attributes.uv.array, idx: g.index.array,
      tintPts: new Float32Array(tintPts),
      ao: (tint && opts.ao) ? new Float32Array(aoArr) : null,
      col: (!tint && fade && g.attributes.color) ? g.attributes.color.array : null,
      morphs: packedMorphs,
    });
  }
  return m;
}
const _hsP = new THREE.Vector3();

// ---- the head assembly (skull + eyes + brows + ears + hair + extras) -----
// Returns a Group whose local origin is the head JOINT (base of the skull),
// so it can be parented straight onto the head bone.
// Distance from the head JOINT up to the centre of the skull. Chosen so the
// pupils land on FACE.eyeY above the head bone, i.e. exactly at the camera's
// eye height — the first-person / third-person camera contract.
const HEAD_LIFT = 0.0555;

// Taper, flatten and curve a capsule along its length so it reads as a LOCK OF
// HAIR rather than a sausage. A capsule is a constant-radius tube, and constant
// radius is the whole tell — real hair narrows toward its tip, is flattened
// against the head rather than round, and falls in a curve instead of hanging
// as a straight rod. `t` runs 0 at the top to 1 at the tip.
function shapeHairLock(geom, opts = {}) {
  const tipR = opts.tipR != null ? opts.tipR : 0.35;
  const flat = opts.flat != null ? opts.flat : 1;
  const curve = opts.curve || 0;
  const widen = opts.widen || 0;          // >0 fans the lock out sideways
  const pos = geom.attributes.position;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(1e-6, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = (maxY - y) / span;
    const s = t * t * (3 - 2 * t);                 // smoothstep, so the taper eases
    const k = 1 + (tipR - 1) * s;
    pos.setXYZ(i, x * (k + widen * s), y, z * k * flat + curve * s);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

// ---- teeth ------------------------------------------------------------------
// One row: a strip standing in the mouth pocket just behind a lip edge, the
// upper row hanging from behind the upper lip, the lower (shorter, darker,
// further back) rising from behind the lower lip.
//
// Every COLUMN of the strip rides the point of the lip edge in front of it:
// its morph deltas are the expression fields evaluated at that one point. So
// the upper row stays with the skull and the lower row goes down with the jaw,
// and whatever else the lips do — draw back in a stretch, lift at the corners
// in a smile, push forward in a pucker — the teeth keep the same few
// millimetres behind them. Morphs blend linearly, so that holds for every mix
// of expressions, and it is what keeps a tooth from coming through a lip.
// (Teeth that stretch a little with the mouth are a fair price for it.)
//
// They are an ordinary lit material with no emissive: in a dark room they are
// as dark as the face around them. The shading under the lip, between the
// teeth and out toward the cheeks is vertex colour.
function buildTeeth(sdf, lower, mat) {
  // Tooth boundaries from the midline out, as seen from the front (the arch
  // turns away, so the back teeth are foreshortened).
  const cuts = lower ? [0, 0.0053, 0.0108, 0.0162, 0.0204] : [0, 0.0086, 0.0150, 0.0204];
  const HW = cuts[cuts.length - 1];
  const xs = [];                                   // [x, isBoundary]
  for (let k = cuts.length - 1; k > 0; k--) {
    const a = cuts[k], b = cuts[k - 1], e = Math.min(0.0008, (a - b) * 0.2);
    xs.push([-a, 1], [-a + e, 0], [-(a + b) * 0.5, 0], [-b - e, 0]);
  }
  xs.push([0, 1]);
  for (let k = 1; k < cuts.length; k++) {
    const a = cuts[k - 1], b = cuts[k], e = Math.min(0.0008, (b - a) * 0.2);
    xs.push([a + e, 0], [(a + b) * 0.5, 0], [b - e, 0], [b, 1]);
  }
  const ROWS = 4;
  const pos = [], col = [], idx = [], refs = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i][0], cut = xs[i][1], s = Math.abs(x) / HW;
    const sY = _lipSeamY(x);
    const zE = _frontZ(sdf, x, sY);
    // Snug behind the lips in front; the arch turns back faster than the lips
    // do, into the dark at the corners of the mouth.
    const z = zE - (lower ? 0.0042 : 0.0027) - 0.0034 * s * s * s;
    const side = 1 - 0.50 * s * s * s;
    const groove = cut ? (i === (xs.length - 1) / 2 ? 0.80 : 0.66) : 1;
    let ys, cs;
    if (lower) {
      // Tops a millimetre above the lower lip's edge (at rest: tucked up
      // behind the upper row), a notch between neighbours.
      const top = sY + 0.0019 - (cut ? 0.0004 : 0);
      ys = [top, sY - 0.0006, sY - 0.0026, sY - 0.0062];
      cs = [0.70, 0.56, 0.40, 0.28];
    } else {
      // The biting edge: a little below the lip line, rising toward the
      // sides, each tooth's corners rounded off.
      const bite = FACE.mouthY - 0.0031 + 0.0013 * s * s + (cut ? 0.0004 : 0);
      ys = [sY + 0.0052, sY + 0.0002, sY - 0.0013, bite];
      cs = [0.40, 0.58, 0.84, 0.96];
    }
    for (let r = 0; r < ROWS; r++) {
      pos.push(x, ys[r], z);
      const c = cs[r] * side * groove;
      col.push(c, c, c);
    }
    // The lip edge this column rides. (The lower edge is the fourth seam row.)
    refs.push(x, lower ? sY - 3 * LIP.rowGap : sY, zE);
  }
  for (let i = 0; i < xs.length - 1; i++) for (let r = 0; r < ROWS - 1; r++) {
    const a = i * ROWS + r, b = a + ROWS;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const dict = {};
  g.morphAttributes.position = FACE_MORPHS.map((M, f) => {
    const d = new Float32Array(pos.length);
    for (let i = 0; i < xs.length; i++) {
      _fmO.x = 0; _fmO.y = 0; _fmO.z = 0;
      M.apply(refs[i * 3], refs[i * 3 + 1], refs[i * 3 + 2], _fmO);
      for (let r = 0; r < ROWS; r++) {
        const q = (i * ROWS + r) * 3;
        d[q] = _fmO.x; d[q + 1] = _fmO.y; d[q + 2] = _fmO.z;
      }
    }
    dict[M.name] = f;
    return new THREE.Float32BufferAttribute(d, 3);
  });
  g.morphTargetsRelative = true;
  const m = new THREE.Mesh(g, mat);
  m.morphTargetInfluences = new Array(FACE_MORPHS.length).fill(0);
  m.morphTargetDictionary = dict;
  m.castShadow = false;
  m.visible = false;                  // shown only while the lips are parted
  return m;
}

function buildHead(o) {
  const grp = new THREE.Group();
  const shape = headShapeOf(o.bodyType);
  const headPoint = makeHeadSurface(shape);
  grp.userData.headPoint = headPoint;

  const skinCol = new THREE.Color(o.skinColor);
  const hairCol = new THREE.Color(o.hairColor);
  // Skin: a little translucency-ish warmth in the shadows via sheen instead of
  // a flat diffuse — the cheapest thing that stops skin reading as painted clay.
  const skinM = pbrMat(o.lowDetail, {
    color: skinCol, roughness: 0.64, metalness: 0.0,
    sheen: 0.20, sheenRoughness: 0.85,
    sheenColor: skinCol.clone().lerp(new THREE.Color(0xff6a5a), 0.55),
    envMapIntensity: 0.40,
  });
  // Hair is fibrous, not metallic: a physical material with a light-coloured
  // sheen gives the strand highlight real hair has, so brown hair reads as
  // brown under night lighting instead of collapsing to a black helmet.
  // Sheen lifted every brunette to a dusty tan under the rooms' soft light —
  // the strand texture now carries the fibre read, so the sheen stays low.
  const hairM = pbrMat(o.lowDetail, {
    color: hairCol, roughness: 0.60, metalness: 0.0,
    sheen: 0.20, sheenRoughness: 0.55,
    sheenColor: hairCol.clone().lerp(new THREE.Color(0xfff2e0), 0.28),
    envMapIntensity: 0.5,
  });
  // Draw tapered strokes into the brow ribbon's UVs. The gaps between
  // hairs expose the moving face underneath.
  const browAlpha = document.createElement("canvas");
  browAlpha.width = 128;
  browAlpha.height = 32;
  const browPaint = browAlpha.getContext("2d");
  browPaint.fillStyle = "#000";
  browPaint.fillRect(0, 0, 128, 32);
  browPaint.lineCap = "round";
  for (let i = 0; i < 80; i++) {
    const t = i / 80;
    const x = t * 128;
    const drift = Math.sin(i * 8.37);
    const span = Math.sin(Math.PI * t) ** 0.5;
    browPaint.beginPath();
    browPaint.moveTo(x - 2, 16 + span * (9 + drift * 3));
    browPaint.quadraticCurveTo(x + 2 + t * 5, 16, x + 3 + t * 9, 16 - span * (8 - drift * 3));
    browPaint.strokeStyle = `rgba(255,255,255,${0.64 + 0.21 * drift})`;
    browPaint.lineWidth = 2.0 + 0.7 * drift;
    browPaint.stroke();
  }
  const browTexture = new THREE.CanvasTexture(browAlpha);
  const browM = new THREE.MeshStandardMaterial({
    // Grey and fair hair still has darker brows; at the hair's own colour they
    // vanished into the skin and the face lost its expression.
    color: hairCol.clone().lerp(skinCol, 0.09).multiplyScalar(1 - 0.62 * _sstep(0.10, 0.32, hairCol.r * 0.3 + hairCol.g * 0.6 + hairCol.b * 0.1)), roughness: 0.95,
    alphaMap: browTexture, transparent: true, depthWrite: false,
    side: THREE.DoubleSide,   // the ribbon winds the other way on the −X side
  });

  // --- skull ---------------------------------------------------------------
  const fhKind = o.facialHair || "none";
  const hairStyleKind = o.hairStyle || "short";
  // Hairline: front is high (forehead shows), temples dip, sides run to the ear
  // tops, the back drops to the nape. `phi` is polar from the crown.
  function hairlineMask(theta, phi) {
    // Polar angle (from the crown) at which the hair stops, by direction
    // around the head: a rounded forehead line, lower down the temples, a
    // sideburn in front of the ear, clear of the ear itself, then down behind
    // it to the nape. `theta` 0 is the face; the table is by |theta|.
    const a = theta > Math.PI ? Math.PI * 2 - theta : theta;
    const reach = _hairReach(a);
    return _sstep(reach + 0.10, reach - 0.14, phi);
  }
  // Beard region: a cheek line running from the sideburn down to the corner of
  // the mouth, with the lips kept clear.
  function beardMask(p) {
    const ax = Math.abs(p.x);
    const cheekLine = -0.080 + _hsat(ax / 0.070) * 0.046;
    let v = _sstep(cheekLine + 0.012, cheekLine - 0.014, p.y);
    if (v <= 0) return 0;
    v *= 1 - _falloff(p.x, p.y - FACE.mouthY, p.z - 0.086, 0.029, 0.015, 0.030);
    v *= _sstep(-0.030, 0.005, p.z);
    return v;
  }

  // Resolution matters more here than anywhere else in the app: a lip seam is
  // ~5 mm on a 22 cm head, so a coarse grid literally cannot represent the
  // mouth — the old head looked blank because its cells were bigger than its
  // features. Tinting does the other half of the work: skin is not one flat
  // colour, and lips/sockets/brows carry most of a face's readability.
  // (The skull adds `seamRows` rows of its own, all of them around the mouth.)
  const dense = o.lowDetail ? { nu: 72, nv: 54, seamRows: 9 } : { nu: 112, nv: 86, seamRows: 11 };
  // Skin: slightly oilier T-zone (forehead/nose via roughness map) + cheek
  // sheen warmth so the face stops reading as matte clay. Vertex colours still
  // drive lip / socket / blush tinting on top of the baked albedo.
  const faceM = pbrMat(o.lowDetail, {
    // Matte-ish: at 0.56/0.28 the cheeks and forehead took the key light as a
    // plastic gloss. Skin's specular is broad and dim.
    color: skinCol, roughness: 0.55, metalness: 0.0,
    sheen: 0.16, sheenRoughness: 0.80,
    sheenColor: skinCol.clone().lerp(new THREE.Color(0xff6a5a), 0.58),
    envMapIntensity: 0.42, vertexColors: true,
  });
  if (!o.lowDetail) {
    faceM.bumpMap = surfaceDetail("skin", 6); faceM.bumpScale = 0.00019;
    skinM.bumpMap = surfaceDetail("skin", 6); skinM.bumpScale = 0.00010;
    for (const material of [faceM, skinM]) material.addEventListener("dispose", () => material.bumpMap.dispose());
    faceM.specularIntensity = 0.48; skinM.specularIntensity = 0.65;
  }
  // The photo bake is NOT applied: it was registered to the old gaussian
  // sculpt, and on any other surface its painted nostrils, lip line and
  // sockets land beside the real ones. The face is shaded by its own
  // geometry plus the tint fields below.
  // Lips are a little redder and darker than the skin around them — not a
  // different material. At 0.545/0.515 they went brown enough that, with the
  // seam shading on top, a closed mouth read as an open one.
  // A multiplier alone cannot do that on every skin: 0.64 of a deep brown is
  // black, and the mouth vanished into the face. So the lip is the skin
  // reddened AND lifted by a fixed amount of rose — on fair skin that lands a
  // step darker and pinker, on deep skin a step lighter and rosier, which is
  // how lips actually sit against each.
  const lipTone = [0.96, 0.72, 0.74];
  const lipRose = [0.39, 0.075, 0.084];
  const mouthIn = [0.014, 0.003, 0.004].map((c, i) => c / Math.max(0.02, [skinCol.r, skinCol.g, skinCol.b][i]));
  const lipMul = [0, 1, 2].map((i) => lipTone[i]
    + 0.100 * lipRose[i] / Math.max(0.02, [skinCol.r, skinCol.g, skinCol.b][i]));
  // Bust the geometry cache when the sculpt/tint changes so creator previews
  // pick up the new face immediately (old keys would serve stale morphs).
  const skull = buildHeadShell(headPoint, faceM, {
    nu: dense.nu, nv: dense.nv + dense.seamRows, morphs: true, cacheKey: "skull|v13|" + shape + "|" + dense.nu,
    seamY: FACE.mouthY, seamHalfW: LIP.halfW, seamRows: dense.seamRows,
    // Cavity shading baked from the sculpt's own distance field: sockets, the
    // nostrils, the lip seam, the corners of the mouth and the folds read as
    // form even under flat, frontal light (which is most of this game).
    ao: headPoint.sdf ? (p) => _sdfAO(headPoint.sdf, p) : null,
    tint: (p) => {
      let r = 1, g = 1, b = 1;
      const ax = Math.abs(p.x);
      // Every field below is centred on where the SDF sculpt actually puts
      // that landmark (makeHeadSurface) — a tint centred a centimetre behind
      // its feature fires at a fraction of its strength and on the wrong side
      // of the curve, which is how a mouth turns into a brown smear.
      // Lips — the mask comes from the lip relief itself, so the colour sits
      // on the shape. Upper vermilion a touch darker than the lower (it faces
      // down).
      if (p.z > 0.05) {
        _lipRelief(p.x, p.y);
        const lip = _lipRelief.mask, sh = 1 - 0.07 * _lipRelief.upper * lip;
        r *= (1 + (lipMul[0] - 1) * lip) * sh; g *= (1 + (lipMul[1] - 1) * lip) * sh; b *= (1 + (lipMul[2] - 1) * lip) * sh;
        // Lip seam — darker than the lips, never a void; the crease carries the rest.
        const sY = _lipSeamY(p.x);
        const u = Math.abs(p.x) / LIP.halfW, dv = (p.y - sY) / 0.0015;
        const seam = u < 1 ? Math.pow(1 - u * u, 0.35) * Math.exp(-dv * dv) : 0;
        const sk = 1 - 0.32 * seam; r *= sk; g *= sk * 0.94; b *= sk * 0.95;
        // The two interior rows: the inside of the mouth, seen only when the
        // lips part.
        if (p.y < sY - 0.5 * LIP.rowGap && p.y > sY - 2.5 * LIP.rowGap && _lipAperture(p.x) > 0) {
          r = mouthIn[0]; g = mouthIn[1]; b = mouthIn[2];
        }
      }
      // Upper-lid crease and a faint warm shadow in the inner corner.
      const crease = _falloff(ax - FACE.eyeX, p.y - FACE.eyeY - 0.0118, p.z - 0.0800, 0.0150, 0.0035, 0.030);
      const ck = 1 - 0.16 * crease; r *= ck; g *= ck * 0.97; b *= ck * 0.97;
      const inner = _falloff(ax - FACE.eyeX + 0.0135, p.y - FACE.eyeY, p.z - 0.0790, 0.0040, 0.0050, 0.030);
      r *= 1 - 0.05 * inner; g *= 1 - 0.10 * inner; b *= 1 - 0.09 * inner;
      // Nostrils — two small shadowed openings.
      const nos = _falloff(ax - 0.0072, p.y + 0.0412, p.z - 0.0950, 0.0036, 0.0023, 0.014);
      const nk = 1 - 0.50 * nos; r *= nk; g *= nk; b *= nk;
      // Cheek warmth, nose-tip warmth, a slightly cooler forehead and jaw —
      // skin that is not one flat paint.
      const flush = _falloff(ax - 0.039, p.y + 0.028, p.z - 0.073, 0.024, 0.028, 0.045);
      r *= 1 + 0.025 * flush; g *= 1 - 0.028 * flush; b *= 1 - 0.038 * flush;
      const cheek = _falloff(ax - 0.0360, p.y + 0.0240, p.z - 0.0830, 0.0180, 0.0140, 0.040);
      r *= 1 + 0.05 * cheek; g *= 1 - 0.055 * cheek; b *= 1 - 0.060 * cheek;
      const tip = _falloff(p.x, p.y + 0.0295, p.z - 0.1110, 0.0080, 0.0070, 0.020);
      r *= 1 + 0.035 * tip; g *= 1 - 0.015 * tip; b *= 1 - 0.02 * tip;
      const complexion = Math.sin(p.x * 730 + p.y * 333) * Math.sin(p.y * 510 - p.z * 254);
      const freckles = Math.max(0, complexion - 0.38) * 0.16 * (flush + 0.3 * tip);
      r *= 1 - freckles * 0.54; g *= 1 - freckles; b *= 1 - freckles * 1.26;
      const forehead = _falloff(p.x, p.y - 0.055, p.z - 0.080, 0.045, 0.030, 0.050) * _hsat(p.z * 8);
      r *= 1 - 0.015 * forehead; g *= 1 - 0.005 * forehead; b *= 1 + 0.012 * forehead;
      const jaw = _sstep(-0.050, -0.090, p.y) * Math.max(0, p.z) * 12;
      const jk = 1 - 0.035 * Math.min(1, jaw); r *= jk; g *= jk * 0.995; b *= 1 - 0.015 * Math.min(1, jaw);
      // Nasolabial fold and the shadow under the lower lip — faint.
      const nlf = _falloff(ax - 0.0225, p.y + 0.0500, p.z - 0.0920, 0.0060, 0.0140, 0.030);
      const nk2 = 1 - 0.06 * nlf; r *= nk2; g *= nk2 * 0.98; b *= nk2 * 0.98;
      const sulcus = _falloff(p.x, p.y + 0.0793, p.z - 0.0925, 0.0140, 0.0045, 0.030);
      const sk2 = 1 - 0.08 * sulcus; r *= sk2; g *= sk2 * 0.98; b *= sk2 * 0.975;
      // Shade the scalp under the hair and the jaw under a beard toward the
      // hair colour, so the shells' polygon edges land on matching skin.
      const toHair = (amt) => {
        if (amt <= 0) return;
        const hr = hairCol.r / Math.max(0.02, skinCol.r);
        const hg = hairCol.g / Math.max(0.02, skinCol.g);
        const hb = hairCol.b / Math.max(0.02, skinCol.b);
        r += (hr - r) * amt; g += (hg - g) * amt; b += (hb - b) * amt;
      };
      if (hairStyleKind !== "bald") {
        const dir = Math.atan2(p.x, p.z);
        const th2 = dir < 0 ? dir + Math.PI * 2 : dir;
        const ph2 = Math.acos(Math.max(-1, Math.min(1, p.y / Math.max(1e-4, p.length()))));
        toHair(hairlineMask(th2, ph2) * (hairStyleKind === "buzz" ? 0.75 : 0.95));
      }
      if (fhKind === "beard") toHair(beardMask(p) * 0.92);
      else if (fhKind === "stubble") toHair(beardMask(p) * 0.45);
      return [r, g, b];
    },
  });
  skull.position.y = HEAD_LIFT;
  grp.add(skull);
  // Every mesh that carries the expression morphs. Driving them through one
  // list keeps the beard in lockstep with the skin it grows out of.
  const expressionMeshes = [skull];
  const face = new THREE.Group();
  face.position.copy(skull.position);
  grp.add(face);                                      // everything else shares the skull's frame

  // --- eyes ----------------------------------------------------------------
  // A real eyeball in a real socket, with lids that ROTATE shut. (Squashing a
  // lid's scale.y was the old blink and it looked like a shutter.)
  const scleraM = pbrMat(o.lowDetail, {
    color: 0xc4bdb4, roughness: 0.24, clearcoat: 0.44, clearcoatRoughness: 0.14,
    envMapIntensity: 0.7,
  });
  const irisM = pbrMat(o.lowDetail, {
    color: new THREE.Color(o.eyeColor), roughness: 0.16, vertexColors: true,
    clearcoat: 0.8, clearcoatRoughness: 0.06,
    emissive: new THREE.Color(o.eyeColor).multiplyScalar(0.035),
    envMapIntensity: 0.65,
  });
  // Pigment varies along radial fibres, with a lighter collar around the
  // pupil and a gradual darkening toward the outer edge.
  const irisGeometry = new THREE.SphereGeometry(FACE.eyeR * 1.002, 64, 14, 0, Math.PI * 2, 0, 0.470);
  irisGeometry.rotateX(Math.PI / 2);
  const irisUV = irisGeometry.attributes.uv;
  const pigment = [];
  for (let i = 0; i < irisUV.count; i++) {
    const angle = irisUV.getX(i) * Math.PI * 2;
    const radius = 1 - irisUV.getY(i);
    const fibres = Math.cos(angle * 17 + radius * 2) * 0.11 + Math.cos(angle * 27) * 0.08;
    const collar = 0.22 * Math.exp(-Math.pow((radius - 0.53) / 0.13, 2));
    const shade = 0.88 + fibres + collar - 0.34 * Math.pow(radius, 5);
    pigment.push(shade, shade, shade);
  }
  irisGeometry.setAttribute("color", new THREE.Float32BufferAttribute(pigment, 3));
  const pupilM = new THREE.MeshBasicMaterial({ color: 0x040303 });
  const limbalM = new THREE.MeshStandardMaterial({
    color: new THREE.Color(o.eyeColor).multiplyScalar(0.28), roughness: 0.3,
  });
  const glintM = new THREE.MeshBasicMaterial({ color: 0xfff5e8, transparent: true, opacity: 0.32 });
  const lashM  = new THREE.MeshStandardMaterial({
    color: hairCol.clone().multiplyScalar(0.22), roughness: 1.0,
  });
  // Where does the skin actually sit at the pupil? Sample the sculpted surface
  // rather than trusting a constant — this is what keeps the cornea proud of
  // the socket floor no matter how the face is retuned.
  // The sculpt carves each orbit and grows a skin "lid ball" around a globe
  // centred on FACE.eyeZ (see makeHeadSurface), so the globe goes exactly
  // there. eyeSurfZ is the lid skin's front, which the glasses stand off.
  const eyeCz = FACE.eyeZ;
  const eyeSurfZ = FACE.eyeZ + FACE.eyeR * 1.096;
  const eyes = [];
  for (const sx of [-1, 1]) {
    const socket = new THREE.Group();
    socket.position.set(sx * FACE.eyeX, FACE.eyeY, eyeCz);
    face.add(socket);
    // Eyeball — the globe; only the front cap is ever visible.
    const globe = new THREE.Group();
    socket.add(globe);
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(FACE.eyeR, 24, 18), scleraM);
    globe.add(sclera);
    // Iris / pupil / catchlight are spherical CAPS on the globe's front — a flat
    // disc at any depth is either swallowed by the sphere or floats off it.
    const cap = (rad, ang) => {
      const g = new THREE.SphereGeometry(rad, 24, 14, 0, Math.PI * 2, 0, ang);
      g.rotateX(Math.PI / 2);          // face +Z
      return g;
    };
    // Limbal ring: the dark band where iris meets sclera. It is the single
    // cheapest thing that stops an eye reading as a painted bead — real irises
    // are never a flat disc of colour with a hard edge.
    const limbal = new THREE.Mesh(cap(FACE.eyeR * 1.0005, 0.500), limbalM);
    globe.add(limbal);
    // Chord = 2·R·sin(a): on this 13.1 mm globe 0.47 rad is an 11.9 mm iris,
    // 0.175 a 4.6 mm pupil. The old 0.345 was an 8.9 mm iris lost in white.
    const iris = new THREE.Mesh(irisGeometry, irisM);
    globe.add(iris);
    const pupil = new THREE.Mesh(cap(FACE.eyeR * 1.010, 0.175), pupilM);
    globe.add(pupil);
    const glint = new THREE.Mesh(
      cap(FACE.eyeR * 1.020, 0.035),
      glintM
    );
    glint.rotation.set(-0.42, 0.38, 0);
    globe.add(glint);

    // Lids — spherical caps slightly larger than the globe, hinged at its centre.
    const lidGeo = (from, to) => new THREE.SphereGeometry(
      FACE.eyeR * 1.06, 20, 10, 0, Math.PI * 2, from, to - from
    );
    const upper = new THREE.Mesh(lidGeo(0, Math.PI * 0.47), skinM);
    // A relaxed eye is NOT wide open: the upper lid rests over the top ~1 mm
    // of the iris. Fully exposed irises are a startled stare; much lower and
    // the character looks drowsy (−0.055 had it half-asleep).
    upper.rotation.x = LID_UP0;
    socket.add(upper);
    const lower = new THREE.Mesh(lidGeo(Math.PI * 0.55, Math.PI), skinM);
    lower.rotation.x = LID_LO0;                      // open: sits just under the iris
    socket.add(lower);
    // Lash line — a dark rim at the upper lid margin. Tiny mesh, huge payoff:
    // it's what stops the eye reading as a bead pressed into dough.
    const lash = new THREE.Mesh(
      new THREE.TorusGeometry(FACE.eyeR * 1.0, FACE.eyeR * 0.050, 6, 24, Math.PI),
      lashM
    );
    lash.rotation.x = Math.PI / 2;              // lies IN the lid-margin plane
    lash.position.y = FACE.eyeR * 0.19;         // the margin circle's height on the globe
    upper.add(lash);
    // A fixed per-side lid offset and blink gain. Perfect bilateral symmetry is
    // a subtle doll cue at close range; real lids never sit or close identically.
    eyes.push({
      group: socket, globe, upper, lower, iris, pupil, side: sx,
      lidJit: sx * 0.008, blinkGain: 1 + sx * 0.035,
    });
  }

  // --- eyebrows ------------------------------------------------------------
  // Cut from the SAME sculpted surface as the skull and offset a hair's width
  // outward, so a brow can never float off the brow ridge or poke through the
  // temple — which is exactly what a swept tube did.
  const brows = [];
  for (const sx of [-1, 1]) {
    const brow = surfaceRibbon(
      headPoint,
      // Head-on it runs from just inside the eye to past its outer corner,
      // arching over the middle and dipping at the tail.
      (t) => [sx * (0.150 + t * 0.560), Math.PI * 0.5 - (0.235 + Math.sin(Math.pow(t, 0.8) * Math.PI) * 0.034 - t * 0.030)],
      // Tapered, not a slab. A ribbon of constant half-width ends in two blunt
      // square tips, which is exactly what made the brows read as stickers
      // pressed onto the forehead. Real brows are thickest at the head, thin
      // to nothing at the tail.
      (t) => 0.011 + Math.pow(Math.sin(Math.pow(t, 0.72) * Math.PI), 0.60) * 0.021 * (1 - 0.50 * t),
      0.0009, browM, 32
    );
    brow.renderOrder = 1;
    brow.position.copy(skull.position);
    brow.userData.baseY = brow.position.y;
    brow.userData.baseX = brow.position.x;
    brow.userData.side = sx;
    grp.add(brow);
    brows.push(brow);
  }

  // --- mouth opening -------------------------------------------------------
  // There is no separate mouth patch any more. The opening is part of the
  // skull: four rows of vertices along the lip seam that the jawOpen field
  // pulls apart (see LIP.rowGap). A dark cap laid over a sealed face could not
  // follow a smile or a stretch, and sat proud of the lips it was meant to be
  // behind.
  // What shows in the opening is the teeth (see buildTeeth). Off-white, a
  // little glossy, and lit like everything else — no emissive, a low env
  // term — so they dim with the room instead of glowing in it.
  const teeth = [];
  if (headPoint.sdf) {
    const toothM = new THREE.MeshStandardMaterial({
      color: 0xdbd2c2, roughness: 0.42, metalness: 0.0, vertexColors: true,
      envMapIntensity: 0.25, side: THREE.DoubleSide,
    });
    for (const lower of [false, true]) {
      const row = buildTeeth(headPoint.sdf, lower, toothM);
      face.add(row);
      teeth.push(row);
      expressionMeshes.push(row);
    }
  }

  // --- ears ----------------------------------------------------------------
  // Where is the side of the head, actually? Parked at a hard-coded x = 0.068
  // the whole ear sat INSIDE the skull — the temple flattening and the jaw
  // taper put the surface further out than the constant assumed, so the
  // character simply had no visible ears from any angle. Measure it, the same
  // way the eye socket depth is measured.
  // (A pure function of the head shape — 4,225 ray-marches, ~100k SDF calls —
  // so it's measured once per shape, not on every trial's rebuild.)
  const earSurf = _earSurfCache.get(shape) || (() => {
    let bx = 0.072, bz = -0.012, bd = Infinity;
    for (let i = 0; i <= 64; i++) {
      const th = Math.PI * 0.5 + (i / 64 - 0.5) * 0.9;
      for (let j = 0; j <= 64; j++) {
        const ph = Math.PI * 0.5 + (j / 64 - 0.5) * 0.7;
        const q = headPoint(th, ph);
        const d = Math.pow(q.y - FACE.earY, 2) + Math.pow(q.z + 0.014, 2) * 0.35;
        if (d < bd) { bd = d; bx = Math.abs(q.x); bz = q.z; }
      }
    }
    return { x: bx, z: bz };
  })();
  _earSurfCache.set(shape, earSurf);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Group();
    // Sunk 3 mm into the surface so the root never shows a seam, and pitched
    // back ~10° like a real auricle rather than standing square off the skull.
    ear.position.set(sx * (earSurf.x - 0.003), FACE.earY, earSurf.z - 0.004);
    ear.rotation.y = sx * 0.34;
    ear.rotation.z = sx * -0.14;
    ear.rotation.x = -0.16;
    face.add(ear);
    const helix = new THREE.Mesh(new THREE.TorusGeometry(0.0175, 0.0048, 8, 20, Math.PI * 1.55), skinM);
    helix.rotation.y = Math.PI / 2;
    helix.rotation.z = -0.5;
    helix.scale.set(1, 1.30, 1);
    ear.add(helix);
    const concha = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 12, 10), skinM);
    concha.scale.set(0.34, 1.15, 0.85);
    ear.add(concha);
    // Antihelix — the inner Y-shaped ridge. Without it the ear is a ring with
    // a dish in it, which is exactly what a cartoon ear looks like.
    const anti = new THREE.Mesh(new THREE.TorusGeometry(0.0098, 0.0028, 6, 14, Math.PI * 1.1), skinM);
    anti.rotation.y = Math.PI / 2;
    anti.rotation.z = -0.35;
    anti.scale.set(1, 1.25, 0.8);
    anti.position.set(sx * 0.0015, 0.0012, -0.0016);
    ear.add(anti);
    // Tragus — the little flap over the canal, and the one part of an ear the
    // eye actually checks for at conversational distance.
    const tragus = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 6), skinM);
    tragus.scale.set(0.5, 1.25, 0.9);
    tragus.position.set(sx * 0.0016, -0.0035, 0.0092);
    ear.add(tragus);
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 10, 8), skinM);
    lobe.scale.set(0.55, 1.1, 0.9);
    lobe.position.set(0, -0.0195, 0.0025);
    ear.add(lobe);
  }

  // --- hair ----------------------------------------------------------------
  // Every style is a SHELL of the sculpted skull, cut by a hairline mask, so it
  // sits on the head like hair instead of a helmet — and, critically, the
  // hairline stops above the brow instead of curtaining over the face.
  const style = hairStyleKind;
  // A headscarf covers the hair: whatever the style, only a thin shell is
  // built under it (so no fringe, curls or tail poke through the cloth).
  const underScarf = o.headwear === "scarf";
  // A cap or beanie sits ON the hair: above the hat's rim the hair shell is
  // pressed thinner than the hat (it used to keep its full volume, so the hat
  // read as a headband with hair growing through it and vanished from behind);
  // below the rim it springs back to its own thickness. `hatOff` is the hat
  // shell's offset, `hatRim` the polar angle where the hat ends, and
  // `hatBack` swells the hat over the back of the head for long hair, whose
  // skinned curtain (human-rig.js) starts on the crown at full thickness.
  const hatKind = (o.headwear === "beanie" || o.headwear === "cap") ? o.headwear : null;
  const hatOff = hatKind === "beanie" ? 0.0150 : 0.0125;
  const hatRim = hatKind === "beanie" ? 1.28 : 1.24;
  const HAT_EDGE = 0.80;
  const hatBack = (hatKind && hairStyleKind === "long") ? 0.0190 / hatOff : 1;
  // An afro does not flatten to nothing under a hat: the hat rides a
  // centimetre of packed hair round the sides and back (in front it still
  // sits on the forehead, below the hairline). Without this the hat hugged
  // the skull and the hair stood out under it as a ledge.
  const hatLift = (hatKind && hairStyleKind === "afro") ? 1.48 : 1;
  const hatMul = (th, ph) => {
    if (hatBack === 1 && hatLift === 1) return 1;
    const a = th > Math.PI ? Math.PI * 2 - th : th;
    // (Over the crown the lift is the same all round, so the dome has no
    // pinch at its pole; it eases off only toward the forehead.)
    const lift = Math.max(_sstep(0.55, 1.25, a), _sstep(1.00, 0.50, ph));
    return (1 + (hatBack - 1) * _sstep(1.25, 1.80, a)) * (1 + (hatLift - 1) * lift);
  };
  const hatKey = hatBack + "|" + hatLift;
  const hairGroup = new THREE.Group();
  hairGroup.position.copy(skull.position);
  grp.add(hairGroup);
  let hairFlutter = null;
  if (style !== "bald") {
    // Shell thickness IS the hair's volume — it is an offset of the sculpted
    // skull, so raising it lifts the whole mass off the scalp the way hair
    // actually sits. At 8.5 mm the styles with real bulk (long, curly, pony)
    // were a skin painted on the head, which is most of the "helmet" read.
    // Buzz stays thin because a buzz cut genuinely is.
    const thick = underScarf ? 0.0080
      : style === "buzz" ? 0.0040
      : style === "curly" ? 0.0190
      : style === "afro" ? 0.0400
      : style === "long" ? 0.0165
      : style === "pony" ? 0.0145
      : style === "bun" ? 0.0125
      : 0.0120;
    const hairShellM = hairM.clone();
    hairShellM.transparent = true;
    hairShellM.vertexColors = true;
    hairShellM.depthWrite = true;
    // The afro's hairline: on a 4 cm shell the ordinary 0.24 rad fade is a
    // wide translucent band floating above the forehead with the skin showing
    // through, and no fade at all is a stair-stepped rim. A narrow (~1 cm)
    // fade, with the shell tapering down to the hair-tinted scalp across it
    // (thickMul below), gives a soft edge that lands on matching colour.
    const afro = style === "afro";
    const afroMask = (th, ph) => {
      const a = th > Math.PI ? Math.PI * 2 - th : th;
      const reach = _hairReach(a);
      return _sstep(reach + 0.04, reach - 0.06, ph);
    };
    // The strand texture reads as straight hair lying flat; an afro is a
    // matte, tightly coiled mass — no strands, a rougher surface, and its
    // volume comes from a bumpy shell (thickMul below) rather than curls.
    const strands = style === "afro" ? null : getHairStrandTex(22, 3);
    if (strands) { hairShellM.map = strands; hairShellM.bumpMap = strands; hairShellM.bumpScale = 0.0012; }
    if (style === "afro") { hairShellM.roughness = 0.90; hairShellM.sheen = 0.06; }
    const afroBump = (th, ph) => {
      const s = Math.sin(th * 7.3 + ph * 2.1) * Math.sin(ph * 5.1 - th * 1.3)
        + 0.6 * Math.sin(th * 13.7 + 0.8) * Math.sin(ph * 11.2 + 1.9)
        + 0.35 * Math.sin(th * 23.1 + ph * 3.3) * Math.sin(ph * 19.4);
      return s / 1.95;   // ≈ −1..1
    };
    // Volume is not a uniform offset: hair lifts at the crown, lies flatter
    // over the ears and at the nape, and PARTS down the middle of the top,
    // where the scalp shows as a darker line. A constant-thickness shell of
    // the skull is exactly what reads as a helmet.
    const partW = (style === "buzz" || style === "afro") ? 0 : 1;
    const partK = (th, ph) => {
      const a = th > Math.PI ? th - Math.PI * 2 : th;
      return partW * Math.exp(-(a / 0.075) * (a / 0.075)) * _sstep(0.95, 0.60, ph) * _sstep(0.10, 0.30, ph);
    };
    // (Shallow and wide enough to be a line in the hair: at half the hair's
    // depth it was a gash, and black on grey hair.)
    const partShade = 0.34 - 0.16 * _sstep(0.10, 0.32, hairCol.r * 0.3 + hairCol.g * 0.6 + hairCol.b * 0.1);
    const cap = buildHeadShell(headPoint, hairShellM, {
      // Dense enough that the faded hairline does not step along grid lines.
      nu: o.lowDetail ? 72 : 120, nv: o.lowDetail ? 56 : 96, offset: thick, fade: true,
      cacheKey: "hairF14|" + shape + "|" + style + "|" + thick + "|" + (hatKind || "-"),
      mask: afro ? afroMask : (th, ph) => hairlineMask(th, ph),
      thickMul: (th, ph) => {
        const m = hairMul(th, ph);
        if (!hatKind) return m;
        // Under the hat: no thicker than the hat's rim clearance. The shell's
        // own fade floor (≥0.12) is already inside `m`'s base, so cap the
        // product conservatively against the full `thick`.
        const room = (hatOff * hatMul(th, ph) * HAT_EDGE - 0.0035) / thick;
        if (afro) {
          // Pressed hair does not spring back to its full 4 cm the moment it
          // clears the rim (that was the "mushroom shelf"): it leaves the hat
          // at the hat's own thickness and swells out over the next three or
          // four centimetres to a packed-down volume, a little over half its
          // free one, before tapering to the nape like any afro.
          const k = _sstep(hatRim - 0.04, hatRim + 0.46, ph);
          return Math.min(m, room) * (1 - k) + Math.min(m, m * 0.44 + room * 0.42) * k;
        }
        const k = _sstep(hatRim - 0.02, hatRim + 0.26, ph);
        return Math.min(m, room) * (1 - k) + m * k;
      },
      shade: (th, ph) => style === "afro" ? 1 - 0.12 * (0.5 - 0.5 * afroBump(th, ph)) : 1 - partShade * partK(th, ph),
    });
    function hairMul(th, ph) {
      {
        const a = th > Math.PI ? Math.PI * 2 - th : th;
        const crown = _sstep(1.35, 0.35, ph);                   // top of the head
        if (style === "afro") {
          // A 4 cm shell has to come DOWN to the scalp at the hairline, or
          // the faded rim floats above the forehead as a translucent band.
          // The geometric taper is WIDE (≈3 cm behind the hairline) while the
          // alpha fade stays narrow: a 4 cm drop inside two grid rows made
          // stretched sliver triangles that read as spokes round the face.
          const ta = th > Math.PI ? Math.PI * 2 - th : th;
          const reach = _hairReach(ta);
          const tp = _sstep(reach + 0.04, reach - 0.34, ph), taper = tp * tp * (3 - 2 * tp);
          return (1.0 + 0.12 * crown) * (1 + 0.17 * afroBump(th, ph)) * (0.05 + 0.95 * taper);
        }
        const ears = Math.exp(-Math.pow((a - 1.52) / 0.32, 2)) * _sstep(1.0, 1.35, ph);
        const sweep = Math.sin(th * 5 + 0.5 * Math.sin(ph * 3)) * 0.08
          + Math.sin(th * 12 + ph * 2) * 0.025;
        const flow = style === "long" || style === "short" ? sweep * Math.sin(ph) : 0;
        return (0.80 + 0.32 * crown + flow) * (1 - 0.35 * ears) * (1 - 0.30 * partK(th, ph));
      }
    }
    if (cap) hairGroup.add(cap);
  }
  if (underScarf) {
    // Tucked away — the shell above is all that shows at the hairline.
  } else if (style === "curly") {
    // Curl cluster riding the cap, biased to the upper-back of the skull.
    for (let i = 0; i < 26; i++) {
      const th = (i / 26) * Math.PI * 2 + (i % 3) * 0.4;
      // Under a hat the curls spill out BELOW its rim (sides and back) instead
      // of riding the crown, where they would poke through the cloth.
      const ph = hatKind ? hatRim + 0.24 + ((i * 7) % 11) / 11 * 0.42
        : 0.35 + ((i * 7) % 11) / 11 * 0.75;
      if (hairlineMask(th, ph) <= (hatKind ? 0.75 : 0.2)) continue;
      const p = headPoint(th, ph);
      const curl = new THREE.Mesh(new THREE.SphereGeometry((0.019 + (i % 4) * 0.004) * (hatKind ? 0.72 : 1), 10, 8), hairM);
      curl.position.copy(p).multiplyScalar(hatKind ? 1.10 : 1.055);
      hairGroup.add(curl);
    }
  } else if (style === "afro") {
    // The bumpy shell above IS the afro (sphere "curls" on top of it, at any
    // size, read as a cluster of balls).
  } else if (style === "bun") {
    // Hair drawn back smooth, gathered in a bun high on the back of the head.
    const bun = new THREE.Group();
    // (Under a hat it is a low bun at the nape, clear of the rim.)
    if (hatKind) { bun.position.set(0, -0.022, -0.094); bun.scale.setScalar(0.84); }
    else bun.position.set(0, 0.062, -0.082);
    hairGroup.add(bun);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 12), hairM);
    knot.scale.set(1.0, 0.84, 0.90);
    bun.add(knot);
    const tie = new THREE.Mesh(
      new THREE.TorusGeometry(0.030, 0.0045, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0x2a2f3d, roughness: 0.8 })
    );
    tie.rotation.x = 0.35;
    tie.position.set(0, 0, 0.016);
    bun.add(tie);
  } else if (style === "long") {
    // Long hair is a skinned CURTAIN built on the rig (buildHairCurtain): it
    // has to follow the head at the scalp and the upper back where it lies,
    // which a mesh parented to the head alone cannot do.
  } else if (style === "pony") {
    const tail = new THREE.Group();
    // Tied lower under a hat, so the tail leaves below the rim.
    tail.position.set(0, hatKind ? 0.004 : 0.030, hatKind ? -0.080 : -0.072);
    hairGroup.add(tail);
    const tie = new THREE.Mesh(
      new THREE.TorusGeometry(0.019, 0.0055, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0x2a2f3d, roughness: 0.8 })
    );
    tie.rotation.x = Math.PI / 2;
    tail.add(tie);
    // The tail itself: a lock, not a rod — full just under the tie, tapering
    // to the tip, a little flattened, leaving the head backward and curving
    // in toward the neck as it falls. (It was a constant-radius capsule.)
    const tailM = hairM.clone();
    { const st = getHairStrandTex(22, 3); tailM.map = st; tailM.bumpMap = st; tailM.bumpScale = 1.4; }
    const lockG = new THREE.SphereGeometry(1, 14, 18);
    lockG.scale(0.027, 0.100, 0.024);
    {
      // Fatten the upper third so it reads as hair gathered by the tie.
      const lp = lockG.attributes.position;
      for (let i = 0; i < lp.count; i++) {
        const t = (0.100 - lp.getY(i)) / 0.200;            // 0 top … 1 tip
        const k = 1 + 0.22 * Math.exp(-Math.pow((t - 0.22) / 0.20, 2));
        const bow = -0.030 * Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.55;   // swings out behind, returns
        lp.setXYZ(i, lp.getX(i) * k, lp.getY(i), lp.getZ(i) * k + bow);
      }
    }
    shapeHairLock(lockG, { tipR: 0.42, flat: 0.92, curve: 0.012 });
    const body = new THREE.Mesh(lockG, tailM);
    body.position.set(0, -0.092, -0.006);
    body.rotation.x = -0.10;
    body.castShadow = true;
    tail.add(body);
    hairFlutter = tail;
  } else if (style === "short" && !hatKind) {
    // A soft fringe sweeping across the forehead — the cue that reads "styled"
    // rather than "shaved cap".
    const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.040, 14, 10), hairM);
    fringe.scale.set(1.55, 0.42, 0.60);
    fringe.position.set(0.008, 0.062, 0.062);
    fringe.rotation.z = 0.12;
    hairGroup.add(fringe);
  }

  // --- facial hair ---------------------------------------------------------
  const fh = fhKind;
  if (fh !== "none") {
    const fhM = new THREE.MeshStandardMaterial({
      color: hairCol.clone().multiplyScalar(0.82), roughness: 0.98,
      transparent: fh === "stubble", opacity: fh === "stubble" ? 0.55 : 1,
    });
    // Stubble is a SHADOW in the skin, not a layer on it: the skull's own
    // vertex tint (toHair(beardMask) above) carries it, smooth at any distance.
    // The translucent shell it also had sat 0.2–1.6 mm off the skin, z-fought
    // along its edge and read as a solid brown patch with a stepped outline.
    if (fh === "beard") {
      // Jaw-and-chin mask: everything below the mouth line and forward of the ears.
      const beardM = fhM.clone();
      beardM.transparent = true;
      beardM.vertexColors = true;
      beardM.depthWrite = true;
      const beard = buildHeadShell(headPoint, beardM, {
        nu: o.lowDetail ? 52 : 76, nv: o.lowDetail ? 40 : 56,
        offset: fh === "stubble" ? 0.0016 : 0.0055, fade: true,
        // The expression fields are functions of position, so the beard takes
        // the very same morphs as the skin underneath it and rides the jaw
        // instead of tearing off it.
        morphs: true,
        cacheKey: "beardF8|" + shape + "|" + fh,
        // Slightly tighter than the tinted zone so the shell's polygon edge
        // always lands on skin that is already beard-coloured.
        mask: (th, ph, p) => { const v = beardMask(p); return v > 0.30 ? (v - 0.30) / 0.70 : 0; },
      });
      if (beard) { beard.position.copy(skull.position); grp.add(beard); expressionMeshes.push(beard); }
    }
    if (fh === "beard" || fh === "moustache") {
      // A moustache is a pad lying ON the upper lip: built as a domed sheet
      // over the MEASURED surface (the old one was a squashed sphere at a
      // hard-coded depth that the sculpt had since moved in front of — it sat
      // wholly under the skin and the option showed nothing). Two wings from
      // the philtrum past the mouth corners, drooping and thinning outward.
      const sdf = headPoint.sdf;
      const surfZ = (x, y) => {
        let z = 0.135;
        while (z > 0.03 && sdf(x, y, z) > 0) z -= 0.001;
        let lo = z, hi = z + 0.001;
        for (let i = 0; i < 10; i++) { const m = (lo + hi) * 0.5; if (sdf(x, y, m) < 0) lo = m; else hi = m; }
        return (lo + hi) * 0.5;
      };
      const NUs = 30, NVs = 8, HWs = 0.0285;
      const sp = [], si = [];
      for (let i = 0; i <= NUs; i++) {
        const u = (i / NUs) * 2 - 1, au = Math.abs(u);
        const x = u * HWs;
        // Centre line sits under the nose and droops toward the corners; the
        // pad is tallest beside the philtrum and thins to a point.
        const yc = -0.0497 - 0.0056 * Math.pow(au, 1.7);   // clear of the upper lip's border (which is taller now)
        const half = 0.0046 * (1 - 0.80 * au * au) * (0.78 + 0.22 * Math.min(1, au * 5));
        const lift = 0.0036 * (1 - 0.55 * au * au);
        for (let j = 0; j <= NVs; j++) {
          const v = (j / NVs) * 2 - 1;
          const y = yc + v * half;
          const dome = Math.sqrt(Math.max(0, 1 - v * v));
          // Edges are sunk a hair INTO the skin so the pad is sealed all round.
          sp.push(x, y, surfZ(x, y) - 0.0006 + lift * (0.25 + 0.75 * dome) * Math.min(1, (1 - au) * 6 + 0.15));
        }
      }
      for (let i = 0; i < NUs; i++) for (let j = 0; j < NVs; j++) {
        const a = i * (NVs + 1) + j, b = a + NVs + 1;
        si.push(a, b, a + 1, a + 1, b, b + 1);
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
      sg.setIndex(si);
      sg.computeVertexNormals();
      const stacheM = fhM.clone();
      stacheM.side = THREE.DoubleSide;
      const stache = new THREE.Mesh(sg, stacheM);
      face.add(stache);
    }
  }

  // --- headwear ------------------------------------------------------------
  const hw = o.headwear || "none";
  if (hw === "scarf") {
    // A headscarf: a soft shell over the whole head with the face left open,
    // and a short drape round the neck to the shoulders. Coordinates with the
    // top like the hats do, a shade lighter so it reads as its own cloth.
    const scarfM = new THREE.MeshStandardMaterial({
      color: new THREE.Color(o.shirtColor).lerp(new THREE.Color(0xfff4e4), 0.22),
      roughness: 0.92, side: THREE.DoubleSide,
    });
    scarfM.transparent = true; scarfM.vertexColors = true; scarfM.depthWrite = true;
    const shell = buildHeadShell(headPoint, scarfM, {
      nu: o.lowDetail ? 64 : 100, nv: o.lowDetail ? 48 : 80, offset: 0.0135, fade: true,
      cacheKey: "scarf3|" + shape,
      // The face opening: an oval from the hairline to under the chin, about
      // the width of the face. `phi` runs from the crown (0) through eye
      // level (~1.57) to the chin (~2.5); the top edge sits ON the hairline
      // (reach ≈ 0.80 at the front) so no strip of scalp shows under the cloth.
      mask: (th, ph) => {
        const a = th > Math.PI ? Math.PI * 2 - th : th;
        const d = Math.hypot(a / 0.86, (ph - 1.70) / 0.87);
        return _sstep(0.90, 1.08, d);
      },
    });
    if (shell) { shell.position.copy(skull.position); grp.add(shell); }
    const drapeM = new THREE.MeshStandardMaterial({ color: scarfM.color.clone(), roughness: 0.92, side: THREE.DoubleSide });
    const drape = new THREE.Mesh(
      new THREE.LatheGeometry([
        new THREE.Vector2(0.086, -0.078), new THREE.Vector2(0.098, -0.112),
        new THREE.Vector2(0.118, -0.146), new THREE.Vector2(0.142, -0.176),
      ], 28),
      drapeM
    );
    drape.scale.set(1, 1, 0.78);
    drape.position.copy(skull.position);
    drape.position.z -= 0.012;
    drape.castShadow = true;
    grp.add(drape);
  } else if (hw === "beanie" || hw === "cap") {
    // Double-sided: the rim now stands off the skull, so its inside can show.
    const hwM = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.shirtColor), roughness: 0.94, side: THREE.DoubleSide });
    const bandM = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.shirtColor).multiplyScalar(0.78), roughness: 0.94, side: THREE.DoubleSide });
    if (hw === "beanie") {
      const dome = buildHeadShell(headPoint, hwM, {
        nu: 56, nv: 40, offset: hatOff, cacheKey: "beanie5|" + shape + "|" + hatKey,
        edgeFloor: HAT_EDGE, thickMul: hatMul,
        mask: (th, ph) => _sstep(hatRim, hatRim - 0.16, ph),
      });
      if (dome) { dome.position.copy(skull.position); grp.add(dome); }
      // The cuff is a second shell of the same head, a few mm outside the
      // dome's lower edge, so it follows the rim all the way round. (It was a
      // torus at a fixed height: the rim follows the skull, a torus does not,
      // and the dome poked through it in ragged flaps.)
      const cuffOff = hatOff + 0.0040;
      const band = buildHeadShell(headPoint, bandM, {
        nu: 56, nv: 48, offset: cuffOff, cacheKey: "beanieCuff2|" + shape + "|" + hatKey,
        edgeFloor: (hatOff * HAT_EDGE + 0.0006) / cuffOff, thickMul: hatMul,
        mask: (th, ph) => _sstep(hatRim + 0.05, hatRim - 0.01, ph) * _sstep(hatRim - 0.30, hatRim - 0.22, ph),
      });
      if (band) { band.position.copy(skull.position); grp.add(band); }
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), bandM);
      pom.position.set(0, HEAD_LIFT + 0.128 + hatOff * (hatLift - 1), 0);
      grp.add(pom);
    } else {
      const dome = buildHeadShell(headPoint, hwM, {
        nu: 56, nv: 40, offset: hatOff, cacheKey: "cap5|" + shape + "|" + hatKey,
        edgeFloor: HAT_EDGE, thickMul: hatMul,
        mask: (th, ph) => _sstep(hatRim, hatRim - 0.16, ph),
      });
      if (dome) { dome.position.copy(skull.position); grp.add(dome); }
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.008, 20, 1, false, 0, Math.PI), bandM);
      brim.scale.set(1.15, 1, 1.30);
      // The half-disc's round edge faces FORWARD (+Z). It was turned +90°,
      // which pointed the visor backward into the skull — only two slivers at
      // the temples ever showed.
      brim.rotation.y = -Math.PI / 2;
      brim.position.set(0, HEAD_LIFT + 0.045, 0.040);
      brim.rotation.x = 0.10;
      grp.add(brim);
    }
  }

  // --- glasses -------------------------------------------------------------
  if (o.glasses === "round" || o.glasses === "square") {
    const fr = pbrMat(o.lowDetail, {
      color: 0x14100f, roughness: 0.28, metalness: 0.55, clearcoat: 0.6,
    });
    const lensM = pbrMat(o.lowDetail, {
      color: 0xbfd6e6, roughness: 0.05, metalness: 0.1, transparent: true,
      opacity: 0.15, depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.02,
    });
    const zFront = eyeSurfZ + 0.0085;
    // Half-width of the head at (y, z): march in from outside along +X.
    const sideX = (y, z) => {
      const sdf = headPoint.sdf;
      let x = 0.115;
      while (x > 0.02 && sdf(x, y, z) > 0) x -= 0.001;
      return x + 0.0005;
    };
    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(
        o.glasses === "round"
          ? new THREE.TorusGeometry(0.0196, 0.0017, 8, 26)
          : new THREE.TorusGeometry(0.0206, 0.0017, 4, 4),
        fr
      );
      if (o.glasses === "square") { rim.rotation.z = Math.PI / 4; rim.scale.set(1.0, 0.82, 1); }
      rim.position.set(sx * FACE.eyeX, FACE.eyeY, zFront);
      face.add(rim);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0193, 20), lensM);
      lens.position.copy(rim.position);
      lens.position.z -= 0.0008;
      if (o.glasses === "square") lens.scale.set(1.0, 0.82, 1);
      face.add(lens);
      // Temple arm: from the rim's outer edge back along the side of the head
      // to the top of the ear, then a short hook down behind it. The path is
      // laid on the MEASURED head surface (the arm was a 62 mm bar at a fixed
      // angle that floated beside the temple, attached to nothing).
      const armY = FACE.eyeY + 0.004;
      const hingeX = FACE.eyeX + (o.glasses === "round" ? 0.0200 : 0.0150);
      const earZ = earSurf.z - 0.006;
      const earX = Math.max(earSurf.x, sideX(armY, earZ)) + 0.0024;
      const pts = [new THREE.Vector3(sx * hingeX, armY, zFront)];
      const NA = 9;
      for (let k = 1; k <= NA; k++) {
        const t = k / NA;
        const z = zFront + (earZ - zFront) * t;
        const line = hingeX + (earX - hingeX) * Math.min(1, t * 1.6);
        pts.push(new THREE.Vector3(sx * Math.max(line, sideX(armY, z) + 0.0024), armY, z));
      }
      pts.push(new THREE.Vector3(sx * (sideX(armY - 0.007, earZ - 0.009) + 0.0022), armY - 0.007, earZ - 0.009));
      const arm = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.2), 22, 0.0013, 5, false), fr);
      face.add(arm);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.0024, 0.0024), fr);
    bridge.position.set(0, FACE.eyeY + 0.004, zFront);
    face.add(bridge);
  }

  // --- expression + gaze driver -------------------------------------------
  // Blinks close by ROTATING the lids (real eyelids sweep across the globe),
  // gaze swivels the eyeballs, and fear widens the eyes + lifts the brows.
  const _gz = new THREE.Vector3();
  // Morph plumbing. `_mi` is the index map, shared by every expression mesh
  // (they were all built from the same field list, so the order matches).
  const _mIdx = (skull.morphTargetDictionary) || {};
  const _mCount = FACE_MORPHS.length;
  const _mWant = new Float32Array(_mCount);
  grp.userData.face = {
    eyes,
    blink: 0, gazeX: 0, gazeY: 0, wide: 0, verge: 0,
    fear: 0, relief: 0, talk: 0, jaw: 0, smile: 0, effort: 0, soft: 0,
    // Speech is more than aperture: `talkWide` is the stretched "EE" corner
    // pull, `talkRound` the puckered "OO" — the viseme driver sets all three.
    talkWide: 0, talkRound: 0,
    // Asymmetric micro-smile (idle liveliness + relief beats), left corner.
    halfSmile: 0,
    // One place composes every muscle channel, because expressions ADD: a
    // frightened face that then smiles in relief is both at once, and whichever
    // setter ran last used to silently win.
    _applyMorphs() {
      const f = this.fear || 0, rl = this.relief || 0;
      const open = Math.max(this.talk || 0, this.jaw || 0);
      _mWant.fill(0);
      const put = (name, v) => { const i = _mIdx[name]; if (i != null) _mWant[i] = Math.max(_mWant[i], Math.min(1, v)); };
      // Dead zone: the idle jaw hovers around 0.07 and the closed-lips beat of
      // speech is 0.06. Now that the lips really part, a mouth at rest has to
      // be SHUT, not open a millimetre.
      put("jawOpen", open <= 0.10 ? 0 : (open - 0.10) / 0.90);
      // A big voluntary smile parts the lips over the upper teeth. (Relief and
      // the small contact smile — 0.7 and under — stay closed-lipped.)
      put("jawOpen", Math.max(0, (this.smile || 0) - 0.72) / 0.28 * 0.20);
      // Fear: brows up AND knitted, mouth drawn back, a touch of sneer at the
      // top of the range. Raise without knit is surprise; knit without raise is
      // anger. Fear is the corner where both are true.
      put("browRaise", f * 0.85 + rl * 0.12);
      put("browFurrow", f * 0.62 + (this.effort || 0) * 0.5);
      // Speech shares the stretch channel with fear — an "EE" mid-sentence and
      // a grimace both draw the corners back, so they compose instead of fight.
      put("mouthStretch", Math.max(f * 0.70, (this.talkWide || 0) * 0.85));
      // The rounded viseme only reads when the face isn't stretching — fear
      // and "EE" both suppress a pucker in real speech too.
      put("mouthPucker", (this.talkRound || 0) * (1 - Math.max(f, this.talkWide || 0) * 0.8));
      put("sneer", Math.max(0, f - 0.45) * 0.9);
      // Soft/fond: mild contented squint (AU6) that coexists with smile.
      // Fear clamps it — you cannot look fond and terrified at once.
      const softK = (this.soft || 0) * (1 - f * 0.85);
      put("squint", Math.max(rl * 0.55, (this.effort || 0) * 0.35, Math.max(0, f - 0.6) * 0.4, softK * 0.50));
      // Relief reads as a real, small smile — the arousal-comes-down half of
      // the story this whole game is about.
      put("smile", Math.max(this.smile || 0, rl * 0.75, softK * 0.35));
      put("smileL", (this.halfSmile || 0) * (1 - f * 0.7));
      for (const m of expressionMeshes) {
        const inf = m.morphTargetInfluences;
        if (!inf) continue;
        for (let i = 0; i < inf.length && i < _mCount; i++) inf[i] = _mWant[i];
      }
      // The teeth are drawn only while the lips are parted: shut, there is
      // nothing of them to see, so nothing of them can show.
      const parted = _mIdx.jawOpen != null && _mWant[_mIdx.jawOpen] > 0.003;
      for (const t of teeth) t.visible = parted;
    },
    setBlink(k) {
      this.blink = k;
      // Lids follow vertical gaze (clinical lid excursion primary→downgaze is
      // ~1 mm): fully raised lids over downward-rotated globes is the look of a
      // doll staring at the floor. Relief relaxes the aperture and raises the
      // LOWER lid — the Duchenne cue that separates "calm" from "blank".
      // Soft/fond eyes share that lower-lid rise (contented, not startled).
      const gy = this.gazeY || 0, rl = this.relief || 0;
      const softK = (this.soft || 0) * (1 - (this.fear || 0) * 0.85);
      for (const e of eyes) {
        const kk = Math.min(1, k * e.blinkGain);
        e.upper.rotation.x = LID_UP0 + (1.09 - this.wide * 0.10) * kk - this.wide * 0.22
          + gy * 0.45 + rl * 0.05 + softK * 0.04 + e.lidJit;
        e.lower.rotation.x = LID_LO0 - 0.13 * kk + this.wide * 0.10
          - gy * 0.25 + rl * 0.10 + softK * 0.14 - e.lidJit * 0.6;
      }
    },
    // Eye rotation in HEAD-local space. `verge` converges both globes toward
    // the midline for a near target — parallel eyes at 40 cm are the classic
    // thousand-yard stare through whatever the character is touching.
    setGaze(x, y, verge = 0) {
      this.gazeX = x; this.gazeY = y; this.verge = verge;
      for (const e of eyes) {
        e.globe.rotation.y = x - e.side * verge;
        e.globe.rotation.x = y;
      }
      this.setBlink(this.blink);
    },
    lookAtWorld(target, headObj) {
      if (!target || !headObj) return;
      headObj.updateMatrixWorld();
      _gz.copy(target);
      headObj.worldToLocal(_gz);
      const d = Math.max(0.15, _gz.length());
      this.setGaze(
        Math.max(-0.42, Math.min(0.42, Math.atan2(_gz.x, Math.max(0.05, _gz.z)))),
        Math.max(-0.30, Math.min(0.30, Math.asin(Math.max(-1, Math.min(1, _gz.y / d))) * -1)),
        Math.min(0.12, 0.032 / d)
      );
    },
    setWide(k) { this.wide = k; this.setBlink(this.blink); },
    // Brows carry both the fear shape and the relief release, so one place
    // composes them — otherwise whichever setter ran last silently won.
    _applyBrows() {
      const f = this.fear || 0, rl = this.relief || 0;
      this._applyMorphs();
      // One-sided flash (the "oh!" lift): only on the +x brow so it pairs
      // with the half-smile side. Fear overrides it — a startled face raises
      // BOTH brows and never just one.
      const flash = (this._browFlash || 0) * (1 - f);
      for (const b of brows) {
        const sd = b.userData.side;
        // Inner ends lift and pull together — the distress shape. Rotating the
        // ribbon about the head's centre raises whichever end is further out,
        // so the sign flips per side to lift the INNER end. Relief rolls it the
        // other way, past neutral.
        b.rotation.z = -sd * f * 0.30 + sd * rl * 0.08
          + (sd > 0 ? -flash * 0.06 : 0);
        b.position.y = b.userData.baseY + f * 0.010 - rl * 0.004
          + (sd > 0 ? flash * 0.0055 : 0);
        // AU4, the brow KNIT: without it a wide-eyed raised brow reads as
        // surprise, not fear — the knit is the only thing separating them.
        b.position.x = b.userData.baseX - sd * f * 0.0045;
      }
    },
    // Mouth aperture. Talking wins; a frightened face keeps its lips parted.
    _applyMouth() {
      this._applyMorphs();
    },
    // Fear, on the face. The whole game is about arousal going up and coming
    // back down, and the character used to walk up to a barking dog wearing the
    // same expression it has on the title screen. 0..1.
    setFear(k) {
      this.fear = k;
      this.setWide(k * 0.95);
      this._applyBrows();
      this.jaw = k * 0.22;                    // AU26 — lips part under real fear
      this._applyMouth();
      // Pupils dilate with arousal — the strongest close-range physiological
      // tell there is, and the mesh has been sitting here unused. Scale in the
      // socket plane only: scaling depth too would push the black cap out
      // through the cornea.
      const ps = Math.min(1.35, 1 + 0.30 * k);
      for (const e of eyes) e.pupil.scale.set(ps, ps, 1);
    },
    // Relief: the arousal-comes-down half of the story the therapy loop tells.
    // Brows past neutral, lids relaxed, lower lid raised (Duchenne). 0..1.
    setRelief(k) {
      this.relief = Math.max(0, Math.min(1, k || 0));
      this._applyBrows();
      this.setBlink(this.blink);
    },
    // Speech aperture, 0..1. Driven in phoneme pulses, not a smooth ramp.
    setTalk(k) {
      this.talk = Math.max(0, Math.min(1, k || 0));
      this._applyMouth();
    },
    // Full viseme state: aperture plus mouth SHAPE (0 corners-back "EE",
    // 1 lips-pursed "OO"). The viseme random-walk in the body drives this;
    // plain setTalk callers leave the shape channels untouched.
    setTalkShape(open, wide, round) {
      this.talk = Math.max(0, Math.min(1, open || 0));
      this.talkWide = Math.max(0, Math.min(1, wide || 0));
      this.talkRound = Math.max(0, Math.min(1, round || 0));
      this._applyMouth();
    },
    // Asymmetric micro-smile (left corner), 0..1 — the idle "somebody's
    // home" cue and the small private smile of a relief beat.
    setHalfSmile(k) {
      this.halfSmile = Math.max(0, Math.min(1, k || 0));
      this._applyMorphs();
    },
    // A one-brow lift, 0..1 (same side as the half-smile) — paired with
    // setHalfSmile it's the universal "oh, interesting" flash. The body's
    // micro-expression driver sets the envelope every frame.
    setBrowFlash(k) {
      this._browFlash = Math.max(0, Math.min(1, k || 0));
      this._applyBrows();
    },
    // A voluntary smile, separate from relief — used when the guide praises
    // you and when a creature finally accepts contact. 0..1.
    setSmile(k) {
      this.smile = Math.max(0, Math.min(1, k || 0));
      this._applyMorphs();
    },
    // Soft/fond eyes: the look of a calm person touching something warm.
    // Lower lids rise (Duchenne cue), mild squint — opposite of the
    // wide-eyed fear stare. Suppressed by fear so the two never fight.
    setSoft(k) {
      this.soft = Math.max(0, Math.min(1, k || 0));
      this._applyMorphs();
      this.setBlink(this.blink);
    },
    // Physical exertion (reaching at full stretch, holding a rail hard). Reads
    // as a brow knit plus a squint, and it is the difference between "the arm
    // moved" and "the person is doing something". 0..1.
    setEffort(k) {
      this.effort = Math.max(0, Math.min(1, k || 0));
      this._applyMorphs();
    },
  };
  grp.userData.brows = brows;
  grp.userData.face.setBlink(0);
  grp.userData.hairFlutter = hairFlutter;
  grp.userData.eyes = eyes;
  grp.userData.materials = { skinM, hairM };
  return weldParts(grp);
}

export { _hairReach, getHairStrandTex, HEAD_LIFT, buildHead, loadHeadBake, recordHeadBake, headShapeOf, makeHeadSurface, _earSurfCache as earSurfaces };
