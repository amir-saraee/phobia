// node make.mjs <types> <lods> <outdir> <tops: tee,hoodie,jacket>   (the trousers and shoes come with the tee)
import fs from "node:fs";

import { OUT, pack } from "./pack.mjs";

import { buildPerson, SLOT } from "./person.mjs";

import { shade, lineTee, toRestPose, weave, glb } from "./bake.mjs";

import { sew, lines } from "./seams.mjs";

const [types, lods, dir, tops] = [ (process.argv[2] || "woman").split(","), (process.argv[3] || "hi,lo").split(","), process.argv[4] || OUT, (process.argv[5] || "tee").split(",") ];

fs.mkdirSync(dir, {
  recursive: true
});

for (const type of types) for (const top of tops) for (const lod of lods) {
  let t = Date.now();
  const R = buildPerson(type, {
    lod: lod,
    top: top
  }), isLeg = m => m.kind === "pants" || m.kind === "shoe", all = R.out;
  if (top !== "tee") R.out = R.out.filter(m => !isLeg(m));
  if (lod === "hi") R.out = R.out.map(m => {
    const l = lines(R.A, R.F, m, m.edges, top);
    return l ? sew(m, l) : m;
  });
  shade(type, R);
  if (top === "tee") R.out = R.out.map(m => m.name === "shirt" ? lineTee(R.A, m) : m);
  const rest = R.out.filter(m => m.name !== "neck").map(m => {
    const cx = m.kind === "arm" ? Math.sign(m.pos[0]) * R.A.K.S[0] : 0;
    const r = toRestPose(R.A, m);
    r.cx = cx;
    return r;
  });
  const W = rest.map(m => weave(m)), legs = W.filter(isLeg), up = W.filter(m => !isLeg(m));
  for (const [n, ps] of [ [ "legs", legs ], [ top, up ] ]) {
    if (!ps.length) continue;
    const f = `${dir}/${type}-${n}-${lod}`, b = glb(R.A, ps, R.A.K.h);
    pack(b, f + ".glb");
    console.log(f.split("/").pop(), ps.reduce((a, m) => a + m.tri.length / 3, 0), "tris", ps.reduce((a, m) => a + m.pos.length / 3, 0), "verts", (fs.statSync(f + ".glb").size / 1024).toFixed(0) + " KB", Date.now() - t, "ms");
    t = Date.now();
  }
}
