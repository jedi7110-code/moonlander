#!/bin/sh
# pack.sh OUT_DIR: move a finished build to where the cabin and the study load it.
set -e
HERE=$(cd "$(dirname "$0")/../../public/assets/obs" && pwd)/mouse
mkdir -p "$HERE"
PATH=$PATH:/opt/homebrew/bin
cp "$1/mouse.glb" "$HERE/mouse.glb"
cwebp -quiet -q 80 -m 6 -sharp_yuv "$1/mouse-coat.png" -o "$HERE/mouse-coat.webp"
cwebp -quiet -q 78 -m 6 "$1/mouse-normal.png" -o "$HERE/mouse-normal.webp"
ls -la "$HERE"
