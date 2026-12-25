// Where the finished files go, and how they are packed for the game: meshopt,
// positions and normals to 10 bits and better, names and materials kept.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const OUT = path.join(here, "../../assets/models/people");
const GLTFPACK = path.join(here, "../node_modules/gltfpack/cli.js");

// RAW=1 leaves them as they are: larger, and any 3D program can open them.
export function pack(glb, file) {
  if (process.env.RAW) { fs.writeFileSync(file, glb); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "people-")), src = path.join(dir, "in.glb");
  try {
    fs.writeFileSync(src, glb);
    execFileSync("node", [GLTFPACK, "-i", src, "-o", file, "-cc", "-vpf", "-vtf", "-vn", "10", "-kn", "-km", "-kv"], { stdio: "pipe" });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
