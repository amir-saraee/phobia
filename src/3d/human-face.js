// The face in numbers: where its lines run, where its colours lie and how it
// moves. The sculpting kit (scripts/people) shapes the four heads from these,
// and the game paints and moves them by the same ones, so the two cannot
// disagree. Plain arithmetic: nothing here knows about three.js.
//
// Head space: metres, the origin in the middle of the skull, +z the way the
// face looks, the pupils at y = .005.

const { abs, min, max, sin, cos, pow, sqrt, exp, hypot, asin, sign, PI } = Math;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const near = (x, y, z, rx, ry, rz) => exp(-((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2));

// A globe of 12 mm in a lid of 1.6.
export const EYE = { x: 0.0315, y: 0.0050, z: 0.0716, r: 0.0122, lid: 0.0016 };
// The corners of the eye, and how high each sits.
export const LIDS = { in: 0.0165, out: 0.0468, yi: 0.0030, yo: 0.0064 };

// What makes one build's face different from another's.
export const FACES = {
  woman: { jaw: .0405, jawY: -.0650, jawZ: .0120, jawR: .0085, chinW: .0165, chinY: -.0905, chinZ: .0735, chinR: .0138, cheek: 1.00, zyg: .0460, brow: .35, nose: 1.00, noseW: 1.00, noseL: 0, tip: .0084, lipU: 1.00, lipL: 1.00, mouth: .0238, mouthY: -.0610, lash: 1.00, browT: 0.90, fat: 1.08, slim: .935, neckK: .022 },
  man:   { jaw: .0480, jawY: -.0690, jawZ: .0100, jawR: .0105, chinW: .0205, chinY: -.0950, chinZ: .0735, chinR: .0150, cheek: 0.78, zyg: .0478, brow: 1.0, nose: 1.10, noseW: 1.10, noseL: .0025, tip: .0092, lipU: .80, lipL: .88, mouth: .0252, mouthY: -.0635, lash: 0.60, browT: 1.25, fat: 0.88, slim: .975, neckK: .020 },
  boy:   { jaw: .0410, jawY: -.0590, jawZ: .0120, jawR: .0085, chinW: .0155, chinY: -.0835, chinZ: .0715, chinR: .0135, cheek: 1.18, zyg: .0450, brow: .10, nose: 0.84, noseW: 0.94, noseL: -.0035, tip: .0084, lipU: .90, lipL: .95, mouth: .0222, mouthY: -.0570, lash: 0.75, browT: 0.85, fat: 1.24, slim: .965, neckK: .022 },
  girl:  { jaw: .0402, jawY: -.0585, jawZ: .0125, jawR: .0082, chinW: .0150, chinY: -.0830, chinZ: .0715, chinR: .0132, cheek: 1.18, zyg: .0448, brow: .05, nose: 0.80, noseW: 0.90, noseL: -.0040, tip: .0082, lipU: 1.0, lipL: 1.0, mouth: .0218, mouthY: -.0565, lash: 1.00, browT: 0.75, fat: 1.26, slim: .955, neckK: .022 },
};

// What a point belongs to, where its place alone does not say: the two lips
// touch, and only this tells which of them goes down with the jaw.
export const PART = { skin: 0, lower: 1, mouth: 2, mouthLow: 3, white: 4, lash: 5, lashLow: 6, tooth: 7, toothLow: 8, tongue: 9, ear: 10 };

// ---- the eye ----
const lidT = (x) => clamp((x - LIDS.in) / (LIDS.out - LIDS.in));
export const lidBase = (x) => mix(LIDS.yi, LIDS.yo, lidT(x));
export const lidUp = (x) => { const t = lidT(x); return lidBase(x) + 0.0053 * pow(max(0, sin(PI * pow(t, 0.86))), 0.72); };
export const lidLow = (x) => { const t = lidT(x); return lidBase(x) - 0.0050 * pow(max(0, sin(PI * pow(t, 1.12))), 0.86); };
export const lidFold = (x) => { const t = lidT(x); return lidBase(x) + 0.0104 * pow(max(0.02, sin(PI * pow(t * 0.94 + 0.03, 0.80))), 0.55); };

// ---- the mouth ----  (the line between the lips, and how far each lip reaches from it)
export function mouthOf(S) {
  const W = S.mouth, Y = S.mouthY, G = (x, s) => exp(-(x * x) / (s * s));
  return {
    W, Y,
    seam: (x) => { const u = min(1, abs(x) / W), g = u * sqrt(u), k = g * g * (3 - 2 * g); return Y + 0.0004 * k - 0.0006 * G(x, 0.0050) + 0.0005 * G(abs(x) - 0.0095, 0.0050); },
    up: (x) => { const u = min(1, abs(x) / W), e = max(0, 1 - u * u); return S.lipU * (0.0092 * pow(e, 0.58) * (1 - 0.22 * G(x, 0.0036)) + 0.0005 * G(abs(x) - 0.0050, 0.0030)); },
    low: (x) => { const u = min(1, abs(x) / W); return S.lipL * 0.0117 * pow(max(0, 1 - pow(u, 2.7)), 0.80); },
    // how far the lips can part at x: all the way in the middle, not at all in the corners
    part: (x) => { const u = x / W; return u * u >= 1 ? 0 : pow(1 - u * u, 0.75); },
  };
}
// Across the lips: 0 on the line between them, 1 at their border, more outside.
export function lipAt(M, x, y, z) {
  const u = abs(x) / M.W; if (z < 0.05 || u > 1.6) return 4;
  const v = y - M.seam(x), h = max(v >= 0 ? M.up(x) : M.low(x), 0.0009);
  return min(4, max(abs(v) / h, 1 + (u - 0.985) * 7));
}

// ---- hair on the face ----
const track = (T) => (x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const a = T[i - 1], b = T[i], t = (x - a[0]) / (b[0] - a[0]); return mix(a[1], b[1], t * t * (3 - 2 * t)); } return T[T.length - 1][1]; };
const browY = track([[.008, .0184], [.012, .0200], [.020, .0222], [.030, .0243], [.038, .0247], [.046, .0222], [.0555, .0162], [.062, .0118]]);
const browH = track([[.008, .0024], [.012, .0033], [.020, .0036], [.032, .0031], [.042, .0021], [.0555, .0008], [.062, .0006]]);
// Along the eyebrow (0 at the nose, 1 at the tail) and across it (-1 its lower edge, 1 its upper).
export const browAt = (S, x, y) => { const X = clamp(abs(x), 0.004, 0.066); return [(abs(x) - 0.0092) / 0.0480, (y - browY(X)) / (browH(X) * S.browT)]; };
// Where a beard grows, and where a moustache does.
export function beardAt(S, M, x, y, z) {
  const ax = abs(x), line = mix(M.Y + 0.0040, -0.0140, pow(step(0.084, 0.008, z), 1.5));
  const under = mix(-0.090, -0.120, step(0.0, 0.070, z));                      // it ends a finger's width under the jaw
  let jaw = step(line + 0.005, line - 0.015, y) * step(-0.010, 0.012, z) * step(under - 0.004, under + 0.006, y);
  const lip = hypot(ax / (M.W + 0.0040), (y - M.Y + (y < M.Y ? 0.0012 : 0)) / 0.0128);
  jaw *= step(0.90, 1.12, lip);
  // (a thin line runs down beside the mouth, and a tuft sits under it)
  jaw = max(jaw, 0.8 * step(M.Y - 0.0118, M.Y - 0.0140, y) * step(M.Y - 0.030, M.Y - 0.022, y) * step(0.0110, 0.0050, ax) * step(0.06, 0.07, z));
  const top = M.Y + M.up(min(ax, M.W * 0.98)), nose = -0.0405 - S.noseL - 0.0052 * pow(ax / 0.020, 2);
  const tache = z < 0.055 ? 0 : step(top - 0.0004, top + 0.0018, y) * step(nose + 0.0008, nose - 0.0022, y) * step(M.W + 0.0070, M.W - 0.0020, ax);
  return [clamp(jaw), clamp(tache)];
}

// ---- colour ----  a tint on the skin (multipliers): warmer cheeks, nose and ears, a cooler hollow under the eye
export function flush(S, M, x, y, z, out) {
  const ax = abs(x); let r = 1, g = 1, b = 1;
  const add = (k, R, G, B) => { r *= 1 + R * k; g *= 1 + G * k; b *= 1 + B * k; };
  add(near(ax - 0.0385, y + 0.0265, z - 0.070, 0.0190, 0.0150, 0.040), 0.04, -0.085, -0.085);
  add(near(x, y + 0.0290 + S.noseL, z - 0.102, 0.0105, 0.0090, 0.018), 0.03, -0.085, -0.090);
  add(near(ax - 0.0720, y + 0.0110, z + 0.016, 0.0140, 0.0300, 0.026), 0.04, -0.100, -0.100);
  add(near(x, y - S.chinY - 0.004, z - 0.085, 0.0150, 0.0110, 0.025), 0.02, -0.045, -0.045);
  add(near(ax - 0.0285, y + 0.0085, z - 0.080, 0.0130, 0.0052, 0.024), -0.03, -0.055, -0.035);
  add(near(ax - 0.0180, y - 0.0050, z - 0.082, 0.0042, 0.0060, 0.020), -0.04, -0.085, -0.075);
  // the rims of the lids
  if (z > 0.06 && ax > LIDS.in - 0.002 && ax < LIDS.out + 0.002) {
    const u = lidUp(ax), l = lidLow(ax);
    add(exp(-(((y - u) / 0.0016) ** 2)) * (y > (u + l) / 2 ? 1 : 0), -0.16, -0.30, -0.28);
    add(exp(-(((y - l) / 0.0016) ** 2)) * (y <= (u + l) / 2 ? 1 : 0), 0.00, -0.17, -0.15);
    add(step(u - 0.001, u + 0.002, y) * step(lidFold(ax) + 0.0025, lidFold(ax) - 0.001, y), -0.04, -0.085, -0.070);
  }
  // beside the nose, down to the corner of the mouth
  add(near(ax - 0.0165 * S.noseW, y + 0.0350 + S.noseL, z - 0.083, 0.0040, 0.0075, 0.016), -0.03, -0.085, -0.080);
  out[0] = r; out[1] = g; out[2] = b;
  return out;
}

// ---- how it moves ----
// Each of these says how far a point travels when its muscle pulls all the way.
// They add up: a frightened face that then smiles in relief is both at once.
const R = EYE.r + EYE.lid;
// (toward the corners the globe has already turned away: the lid goes no steeper there)
const onLid = (ex, y) => asin(clamp((y - EYE.y) / sqrt(max(0.20 * R * R, R * R - ex * ex)), -1, 1));
// `root`: how far out the lash that this point belongs to grows; a lash turns as one.
function lidTurn(x, y, z, part, o, up, root = abs(x)) {
  const ax = clamp(root, LIDS.in, LIDS.out), hair = part === PART.lash || part === PART.lashLow;
  if (hair ? (part === PART.lash) !== up : (abs(x) < LIDS.in - 0.003 || abs(x) > LIDS.out + 0.004)) return;
  const ex = ax - EYE.x, ey = y - EYE.y, ez = z - EYE.z;
  if (!hair && (ez < -0.004 || ex * ex + ey * ey + ez * ez > 0.0225 * 0.0225)) return;
  const u = lidUp(ax), l = lidLow(ax), rim = up ? u : l, meet = mix(l, u, 0.12);
  if (!hair && (y > (u + l) / 2) !== up) return;
  // (the wet edge goes with its lid, the lining behind it stays)
  const edge = sqrt(max(0, R * R - ex * ex - (rim - EYE.y) ** 2));
  const w = hair ? 1 : part === PART.white ? step(edge - 0.0055, edge - 0.0015, ez) : up ? 1 - step(rim, lidFold(ax) + 0.0008, y) : 1 - step(rim, rim - 0.0070, y);
  if (w <= 0) return;
  const a = (onLid(ex, rim) - onLid(ex, meet)) * w, c = cos(a), s = sin(a);
  o.y += ey * c - ez * s - ey; o.z += ey * s + ez * c - ez;
}
export function movesOf(S, M = mouthOf(S)) {
  const Y = M.Y, W = M.W, corner = W * 0.98, nl = S.noseL;
  const smile = (x, y, z, o, k) => {
    const ax = abs(x), sg = sign(x || 1), c = near(ax - corner, y - Y, z - 0.082, 0.0175, 0.0135, 0.045) * k;
    o.x += sg * 0.0075 * c; o.y += 0.0100 * c; o.z -= 0.0040 * c;
    const ch = near(ax - 0.0390, y + 0.0240, z - 0.0760, 0.0215, 0.0180, 0.050) * k;
    o.y += 0.0052 * ch; o.z += 0.0036 * ch;
    o.z -= 0.0030 * near(ax - 0.0275, y - Y - 0.0155, z - 0.0860, 0.0075, 0.0170, 0.038) * k;
  };
  const raise = (x, y, z, o, k) => {
    const ax = abs(x);
    o.y += (0.0068 * near(ax - 0.0270, y - 0.0320, z - 0.0780, 0.0330, 0.0250, 0.050) + 0.0026 * near(ax - 0.0120, y - 0.0230, z - 0.0880, 0.0110, 0.0120, 0.040)
      + 0.0018 * near(ax - EYE.x, y - 0.0175, z - 0.0760, 0.0250, 0.0060, 0.040)) * k;
    o.z += 0.0016 * near(ax - 0.0250, y - 0.0520, z - 0.0720, 0.0340, 0.0170, 0.045) * k;
  };
  return [
    // A jaw turns about a point just in front of the ear, so the chin goes down
    // and back. Between the corners the lips part: the upper stays, the lower goes.
    { name: "jawOpen", at(x, y, z, part, o) {
      const rigid = part === PART.toothLow || part === PART.tongue;
      let w = 1, low = true;
      if (!rigid) {
        const lat = step(Y + 0.0215, Y - 0.0205, y), ap = z > 0.04 ? M.part(x) : 0;
        // (between the corners every point says which lip it is; the rim of the upper one dips below the line)
        low = part === PART.lower || part === PART.mouthLow || (part === PART.skin && (abs(x) >= W || z <= 0.04 || y < -0.098) && y < M.seam(x));
        w = (low ? lat + (1 - lat) * ap : lat * (1 - ap)) * (1 - step(-0.086, -0.112, y) * step(0.058, 0.030, z)) * step(-0.06, -0.01, z);
      }
      if (w <= 0) return;
      const a = -0.20 * w, dy = y + 0.0060, dz = z + 0.0120, c = cos(a), s = sin(a);
      o.y += dy * c + dz * s - dy; o.z += -dy * s + dz * c - dz;
      if (low && !rigid) o.y += 0.0045 * near(x, y - Y + 0.0085, z - 0.0960, 0.0210, 0.0130, 0.040);
    } },
    { name: "smile", at: (x, y, z, part, o) => smile(x, y, z, o, 1) },
    // the lopsided one, on the figure's own left
    { name: "smileL", at: (x, y, z, part, o) => { const k = step(0.002, 0.014, x); if (k > 0) smile(x, y, z, o, k); } },
    // Fear draws the corners back and down and flattens the lips.
    { name: "mouthStretch", at(x, y, z, part, o) {
      const c = near(abs(x) - corner, y - Y, z - 0.082, 0.0195, 0.0150, 0.045);
      o.x += sign(x || 1) * 0.0085 * c; o.y -= 0.0048 * c; o.z -= 0.0045 * c;
      o.z -= 0.0030 * near(x, y - Y, z - 0.0960, 0.0250, 0.0165, 0.040);
      const ch = near(x, y - S.chinY, z - 0.0860, 0.0230, 0.0140, 0.038); o.z += 0.0022 * ch; o.y -= 0.0012 * ch;
    } },
    { name: "mouthPucker", at(x, y, z, part, o) {
      const l = near(x, y - Y, z - 0.0940, 0.0215, 0.0135, 0.034), c = near(abs(x) - corner, y - Y, z - 0.082, 0.0160, 0.0130, 0.042);
      o.z += 0.0085 * l + 0.0035 * c; o.x -= sign(x || 1) * (0.0060 * l * min(1, abs(x) / 0.020) + 0.0080 * c);
    } },
    { name: "browRaise", at: (x, y, z, part, o) => raise(x, y, z, o, 1) },
    { name: "browRaiseL", at: (x, y, z, part, o) => { const k = step(-0.002, 0.012, x); if (k > 0) raise(x, y, z, o, k); } },
    // The knit: the inner ends down and together, the skin bunching between them.
    { name: "browFurrow", at(x, y, z, part, o) {
      const ax = abs(x), sg = sign(x || 1), i = near(ax - 0.0140, y - 0.0225, z - 0.0860, 0.0165, 0.0135, 0.042);
      o.y -= 0.0044 * i; o.x -= sg * 0.0042 * i * min(1, ax / 0.006); o.z += 0.0022 * i;
      o.z += 0.0018 * near(ax - 0.0045, y - 0.0230, z - 0.0880, 0.0035, 0.0100, 0.038);
    } },
    // The eye narrows from below, and creases at its outer corner.
    { name: "squint", at(x, y, z, part, o) {
      const ax = abs(x), l = near(ax - EYE.x, y + 0.0085, z - 0.0780, 0.0250, 0.0100, 0.040);
      if (part === PART.white) return;
      if (part === PART.skin && z > 0.06 && ax > LIDS.in && ax < LIDS.out && y > (lidUp(ax) + lidLow(ax)) / 2 && y < 0.03) return;
      o.y += 0.0046 * l; o.z += 0.0020 * l; o.z -= 0.0020 * near(ax - 0.0530, y - 0.0050, z - 0.0620, 0.0110, 0.0160, 0.040);
    } },
    { name: "sneer", at(x, y, z, part, o) {
      const ax = abs(x), w = near(ax - 0.0125, y + 0.0330 + nl, z - 0.0920, 0.0095, 0.0110, 0.030), u = near(x, y - Y - 0.0060, z - 0.0950, 0.0180, 0.0090, 0.036);
      const upper = part === PART.lower || part === PART.mouthLow ? 0 : 1;
      o.y += 0.0036 * w + 0.0028 * u * upper; o.z -= 0.0028 * near(ax - 0.0225, y + 0.0440, z - 0.0870, 0.0065, 0.0130, 0.036);
    } },
    { name: "lidUp", at: (x, y, z, part, o, root) => lidTurn(x, y, z, part, o, true, root) },
    { name: "lidLow", at: (x, y, z, part, o, root) => lidTurn(x, y, z, part, o, false, root) },
  ].map((m) => ({ name: m.name, at(x, y, z, part, o, root) {
    if (part === PART.tooth || part === PART.toothLow || part === PART.tongue) { if (m.name !== "jawOpen" || part === PART.tooth) return; }
    if ((part === PART.lash || part === PART.lashLow) && m.name !== "lidUp" && m.name !== "lidLow" && m.name !== "squint") return;
    m.at(x, y, z, part, o, root);
  } }));
}
