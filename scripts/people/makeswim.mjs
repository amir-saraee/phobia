// node makeswim.mjs <types> <lods> <outdir>
import fs from "node:fs";

import { OUT, pack } from "./pack.mjs";

import * as L from "./lib.mjs";

import { cache } from "./person.mjs";

import { tee } from "./wear.mjs";

import { bare, bareLeg, legwear } from "./swim.mjs";

import { shade, toRestPose, weave, glb } from "./bake.mjs";

import { sew, lines } from "./seams.mjs";

import { trousers } from "./wear.mjs";

const [types, lods, dir] = [ (process.argv[2] || "woman").split(","), (process.argv[3] || "hi,lo").split(","), process.argv[4] || OUT ];

fs.mkdirSync(dir, {
  recursive: true
});

for (const type of types) for (const lod of lods) {
  let t = Date.now();
  const legs = bare(type), S = {};
  for (const style of [ "shorts", "rolled" ]) {
    const R = legwear(type, style, lod);
    if (lod === "hi") R.out = R.out.map(m => {
      const l = m.name === "trousers" && lines(R.A, R.F, m, m.edges, style);
      return l ? sew(m, l) : m;
    });
    const long = cache("p" + type, () => trousers(R.A, R.F));
    R.T = cache("t" + type, () => tee(R.A, R.F, {
      over: long.form,
      under: long.m
    }));
    R.SL = R.F.tee.sleeve;
    R.top = "tee";
    R.bare = bareLeg(R.A);
    if (style === "shorts") R.out.push(...legs);
    shade(type + "-" + style, R);
    S[style] = R;
  }
  for (const [n, R] of [ [ "shorts", S.shorts ], [ "rolled", S.rolled ], ...lod === "hi" ? [ [ "bare", S.shorts ] ] : [] ]) {
    const ps = R.out.filter(m => n === "bare" ? m.kind === "bare" : m.kind !== "bare").map(m => weave(toRestPose(R.A, m))), f = n === "bare" ? `${dir}/${type}-bare` : `${dir}/${type}-${n}-${lod}`;
    pack(glb(R.A, ps, R.A.K.h), f + ".glb");
    console.log(f.split("/").pop(), ps.reduce((a, m) => a + m.tri.length / 3, 0), "tris", (fs.statSync(f + ".glb").size / 1024).toFixed(0) + " KB", Date.now() - t, "ms");
    t = Date.now();
  }
}
