#!/bin/sh
# pack.sh OUT_DIR: move a finished build to where the cabin and the study load it.
# Raise LUCY_FUR_VERSION in src/obs/lucy-fur.js (and in src/obs.html) when the model changes.
set -e
HERE=$(cd "$(dirname "$0")/../../public/assets/obs/lucy" && pwd)
cp "$1/lucy-fur.glb" "$HERE/lucy-fur.glb"
PATH=$PATH:/opt/homebrew/bin cwebp -quiet -q 88 -m 6 -sharp_yuv "$1/lucy-coat.png" -o "$HERE/lucy-coat.webp"
ls -la "$HERE"/lucy-fur.glb "$HERE"/lucy-coat.webp
