#!/bin/sh
# Capture the sample pages. Needs Google Chrome. Does not use the normal Chrome profile.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUT="$ROOT/images"
TMP=${TMPDIR:-/tmp}/pi-layout-chrome
mkdir -p "$OUT"
rm -rf "$TMP"

shot() {
  name=$1
  size=$2
  url=$3
  "$CHROME" \
    --headless=new \
    --disable-gpu \
    --hide-scrollbars \
    --force-device-scale-factor=1 \
    --user-data-dir="$TMP" \
    --window-size="$size" \
    --virtual-time-budget=2500 \
    --screenshot="$OUT/$name" \
    "$url"
}

BASE="file://$ROOT"
shot compare.png 1440,980 "$BASE/pages/compare.html"
shot home-night.png 1280,900 "$BASE/index.html?theme=dark"
shot home-day.png 1280,900 "$BASE/index.html?theme=light"
shot watch-night.png 1280,900 "$BASE/pages/watch.html?theme=dark"
shot watch-day.png 1280,900 "$BASE/pages/watch.html?theme=light"
shot controls-night.png 1280,980 "$BASE/pages/controls.html?theme=dark"
shot controls-day.png 1280,980 "$BASE/pages/controls.html?theme=light"
shot link-night.png 1280,900 "$BASE/pages/link.html?theme=dark"
shot link-day.png 1280,900 "$BASE/pages/link.html?theme=light"
shot flow-night.png 1440,1100 "$BASE/pages/flow.html?theme=dark"
shot flow-day.png 1440,1100 "$BASE/pages/flow.html?theme=light&flow=burst"
shot tiles-night.png 1440,1000 "$BASE/pages/tiles.html?theme=dark"
shot tiles-day.png 1440,900 "$BASE/pages/tiles.html?theme=light&size=minimal"
shot roll-night.png 1280,900 "$BASE/pages/roll.html?theme=dark&paused=1"
shot roll-day.png 1280,900 "$BASE/pages/roll.html?theme=light&paused=1"
rm -rf "$TMP"
echo "wrote $OUT"
shot matrix-night.png 1440,1100 "$BASE/pages/matrix.html?theme=dark"
shot matrix-day.png 1440,1100 "$BASE/pages/matrix.html?theme=light"
