#!/bin/bash
# Rebuild the people of the game: assets/models/people/*.glb.
#
#   scripts/people/build.sh            everything (about ten minutes, four processes at a time)
#   scripts/people/build.sh outfits    tee, hoodie and jacket, with trousers and shoes
#   scripts/people/build.sh swim       shorts, rolled-up trousers, bare legs
#   scripts/people/build.sh heads
#   scripts/people/build.sh hand
#
# OUT=some/folder writes there instead; RAW=1 leaves the files uncompressed, for
# Blender and the like (the game wants the compressed ones). Needs `npm install` in scripts/ (gltfpack).
set -e
cd "$(dirname "$0")"
export NODE_NO_WARNINGS=1
OUT=${OUT:-../../assets/models/people}
what=${1:-all}
want() { [ "$what" = all ] || [ "$what" = "$1" ]; }
want hand && node hands.mjs "$OUT"
if want outfits; then
  for top in tee hoodie jacket; do
    for who in man woman boy girl; do node make.mjs $who hi,lo "$OUT" $top & done; wait
  done
fi
if want swim;  then for who in man woman boy girl; do node makeswim.mjs $who hi,lo "$OUT" & done; wait; fi
if want heads; then for who in man woman boy girl; do node headmake.mjs $who hi,lo "$OUT" & done; wait; fi
exit 0
