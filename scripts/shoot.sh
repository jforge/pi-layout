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
shot compare.png 1440,980 "$BASE/pages/compare.html?shot=COMPARE"
shot home-night.png 1280,900 "$BASE/index.html?theme=dark&shot=HOME%20NIGHT"
shot home-day.png 1280,900 "$BASE/index.html?theme=light&shot=HOME%20DAY"
shot watch-night.png 1280,900 "$BASE/pages/watch.html?theme=dark&shot=WATCH%20NIGHT"
shot watch-day.png 1280,900 "$BASE/pages/watch.html?theme=light&shot=WATCH%20DAY"
shot pulse-night.png 1280,900 "$BASE/pages/pulse.html?theme=dark&shot=PULSE%20NIGHT"
shot pulse-day.png 1280,900 "$BASE/pages/pulse.html?theme=light&shot=PULSE%20DAY"
shot snake-night.png 1280,900 "$BASE/pages/snake.html?theme=dark&shot=SNAKE%20NIGHT"
shot snake-day.png 1280,900 "$BASE/pages/snake.html?theme=light&shot=SNAKE%20DAY"
shot weather-night.png 1280,900 "$BASE/pages/weather.html?theme=dark&shot=WEATHER%20NIGHT"
shot weather-day.png 1280,900 "$BASE/pages/weather.html?theme=light&shot=WEATHER%20DAY"
shot tiles-night.png 1280,900 "$BASE/pages/tiles.html?theme=dark&shot=TILES%20NIGHT"
shot controls-night.png 1280,980 "$BASE/pages/controls.html?theme=dark&shot=CONTROLS%20NIGHT"
shot controls-day.png 1280,980 "$BASE/pages/controls.html?theme=light&shot=CONTROLS%20DAY"
shot link-night.png 1280,900 "$BASE/pages/link.html?theme=dark&shot=LINK%20NIGHT"
shot link-day.png 1280,900 "$BASE/pages/link.html?theme=light&shot=LINK%20DAY"
shot matrix-night.png 1440,1100 "$BASE/pages/matrix.html?theme=dark&shot=MATRIX%20NIGHT"
shot matrix-day.png 1440,1100 "$BASE/pages/matrix.html?theme=light&shot=MATRIX%20DAY"
# Star map: ?tick= holds one poll, so the picture is the same on every run. Window taller than the page.
SM="$BASE/pages/starmap.html"
shot starmap-single-night.png 1600,1560 "$SM?theme=dark&cluster=single&tick=6&shot=STARMAP%20SINGLE%20NIGHT"
shot starmap-single-day.png 1600,1560 "$SM?theme=light&cluster=single&tick=6&shot=STARMAP%20SINGLE%20DAY"
shot starmap-cluster-night.png 1600,1560 "$SM?theme=dark&cluster=c5&tick=6&shot=STARMAP%20CLUSTER%20NIGHT"
shot starmap-cluster-day.png 1600,1560 "$SM?theme=light&cluster=c5&tick=6&shot=STARMAP%20CLUSTER%20DAY"
shot starmap-node-down-night.png 1600,1560 "$SM?theme=dark&cluster=c5&scene=node-down&tick=4&shot=STARMAP%20NODE%20DOWN%20NIGHT"
shot starmap-node-down-day.png 1600,1560 "$SM?theme=light&cluster=c5&scene=node-down&tick=4&shot=STARMAP%20NODE%20DOWN%20DAY"
shot starmap-netsplit-night.png 1600,1560 "$SM?theme=dark&cluster=c5&scene=netsplit&tick=4&shot=STARMAP%20NETSPLIT%20NIGHT"
shot starmap-netsplit-day.png 1600,1560 "$SM?theme=light&cluster=c5&scene=netsplit&tick=4&shot=STARMAP%20NETSPLIT%20DAY"
shot starmap-tv-night.png 960,540 "$SM?theme=dark&cluster=c5&scene=node-down&tick=4&shot=STARMAP%20TV%20NIGHT"
shot flow-night.png 1440,1100 "$BASE/pages/flow.html?theme=dark&shot=FLOW%20NIGHT"
shot flow-day.png 1440,1100 "$BASE/pages/flow.html?theme=light&flow=burst&shot=FLOW%20DAY"
# Flow as the deck opens it (a tile links to ?pipeline=<id>): "Back to deck" is shown.
shot flow-pipeline-night.png 1440,1100 "$BASE/pages/flow.html?theme=dark&pipeline=climate&shot=FLOW%20PIPELINE%20NIGHT"
shot roll-night.png 1280,900 "$BASE/pages/roll.html?theme=dark&paused=1&shot=ROLL%20NIGHT"
shot roll-day.png 1280,900 "$BASE/pages/roll.html?theme=light&paused=1&shot=ROLL%20DAY"
shot deck-night.png 1440,1000 "$BASE/pages/deck.html?theme=dark&shot=DECK%20NIGHT"
shot deck-day.png 1440,900 "$BASE/pages/deck.html?theme=light&size=minimal&shot=DECK%20DAY"
rm -rf "$TMP"
echo "wrote $OUT"
