# Tiles and status dots

This guide covers the tile designs for pipelines. It has two generations:

- **v1**: four pipelines. One big tile per pipeline, and one flow page per pipeline.
- **v2**: about 60 to 100 pipelines in groups. Two drop-downs with status dots, a tile deck in three sizes, and one JSON spec per pipeline.

Colors and type are in `DESIGN.md`. The flow stage is in `DESIGN.md` (section "Flow") and `js/flow.js`. The drop-down is `js/dropdown.js`. The roll is `js/roll.js`. This file adds the tile deck (`js/deck.js`, demo `pages/deck.html`) and the status dot. The model and the spec are in `PIPELINES.md`.

## 1. v1: four pipelines

One page per level:

| Page | What it shows |
|---|---|
| Overview | One big tile per pipeline. Rate (big number), state, last event with a short value. |
| Pipeline | Flow stage (two lanes), edge table, detail panel, event log. |
| Catalog | Roll: parts in use first, then the catalog by family. |

Overview tile (`.pi-card`, link to the pipeline page):

- Grid: `repeat(auto-fill, minmax(19rem, 1fr))`, gap 1rem. Minimum height 15rem.
- Header: short name (`.pi-call`, for example "P1") left, tag (`.pi-sub`) right.
- Line 2: the pipeline name, dim.
- Rate: 2.2rem, cyan, title glow. Unit `ev/s` small and dim. Window 10 s.
- Facts (`.pi-kvs`): state with a dot and a word, last event (time, edge, short value).
- Hover: cyan inner frame.

The flow page:

- Nodes run left to right: source, queue, connector, hub, sink.
- A node that is on both lanes is a tall card. Both lanes run through it.
- One particle per real event. At most 30 new particles per second. The caption says "showing 30 of N".
- Edge table: one row per edge. Rate over 10 s, p50 of the last 50 latencies, time of the last event. Latency = now minus the event time.
- Detail panel per pipeline: queue depths, a lane × sensor table, an alarm list with ack state, a turnaround time.
- Event log: newest first, 25 rows.

When 4 tiles fit on one screen, this is the right design. Each tile can carry facts and a raw value.

## 2. v2: many pipelines

### 2.1 Navigation: two drop-downs with status dots

- Header row: `Overview` · drop-down **GROUP** · drop-down **PIPELINE** · `Dashboard` · `Catalog`.
- Picking a group opens the pipeline list of that group.
- Each entry has a status dot. The dot is updated every 3 s without a rebuild, so an open list keeps its focus.
- A group entry says how many pipelines it has ("5 pipelines").
- A pipeline entry: dot, short name (bold), pipeline name, tag (dim).
- Keys: Left and Right move between the header controls. Enter or Down opens. Up and Down move. Enter picks. Escape closes.

In pi-layout, use `js/dropdown.js` for the lists. It already has the 10-foot sizes, the focus ring and the Back key. It does not show a status dot per item yet.

Difference to keep in mind: the original lists wrap around at the ends. `js/dropdown.js` stops at the ends, because a TV remote has no "wrap" signal. Keep the pi-layout rule.

### 2.2 Status dot

Class `.pi-dot` with `data-s`. Same four states everywhere: tile, group heading, drop-down entry, legend.

| `data-s` | Look | Tile state | Word (page copy) | Rule |
|---|---|---|---|---|
| `up` | `--ok`, small glow | `live` | live | Connected, and an event in the last 35 s (drop-downs: rate > 0 in 10 s) |
| `wait` | `--warn` | `wait` | deployed, silent | Connected without traffic, or reconnecting |
| `lost` | `--hot`, blink | `down` | down | The pipeline or its resources are down |
| `off` | ring, no fill | `idle` | idle: source not running | No state, or not deployed |

- A group dot sums its tiles: one `down` makes it `lost`. Else one `live` makes it `up`. Else one `wait` makes it `wait`. Else `off`.
- The word is always present: in the accessible name, in the tooltip, and in the legend. Color is never the only signal.
- Blink stops with reduced motion.
- **Idle is honest.** A pipeline whose source does not run is idle, not failed. A page never mixes live and sample data. When it shows sample data, the chip says `SAMPLE` (rules in `PIPELINES.md`).

### 2.3 Tile deck (all pipelines)

Sample page in this repo: `pages/deck.html`.

![Tiles sample, night, normal](images/deck-night.png)

Parts:

| Part | Class | Rule |
|---|---|---|
| Bar | `.pi-tiles-bar` | TILES size switch for all groups, Expand all, Collapse all, legend. |
| Size switch | `.pi-seg` of buttons, `aria-pressed` | The pressed button has a cyan frame and a cyan bottom line. |
| Group | `.pi-tgroup` with `data-size` | One per group. `content-visibility: auto`, so an off-screen group costs no layout. |
| Group heading | `.pi-tgh` > `.pi-ttoggle` | Dot, group name (cyan), "N / M live · R ev/s", caret ▾ or ▸. Right side: Auto, N, M, m. |
| Tile | `.pi-card.pi-tile` with `data-st` | A link to the flow of its pipeline (`flow.html?pipeline=<id>`). `contain: layout paint`. |
| Chain | `.pi-tchain` | The nodes of the main path as small boxes with "›" between. Left edge colour by kind. |
| Edges | `.pi-tedges` | One row per edge: ▶ forward or ◀ back, label, rate. |
| Sparkline | `svg.pi-spark` | Rate of the last 60 frames. Scaled to the max, at least 1. |

Tile looks by state: `idle` is 62 % opacity. `down` has a hot inner frame. `live` colours the top of the chain boxes.

Chain colours by node kind: `hub` cyan, `queue` warn, `connector` ok, others dim. Older words are mapped in `PIPELINES.md`.

### 2.4 Sizing rules: 4 tiles against 100 tiles

Three tile sizes. The person picks one. The page does not pick by count.

| Size | Shows | Grid column minimum | Gap | Good for |
|---|---|---|---|---|
| Normal (N) | header, name, rate and sparkline, chain, rate per edge, last event | 21rem | 0.8rem | up to about 20 tiles, or one open group |
| Mini (M) | header, name, rate (1.2rem) and sparkline | 14rem | 0.5rem | about 20 to 60 tiles |
| Minimal (m) | dot, short name and pipeline name in one line; rate in the tooltip | 12rem | 0.3rem 0.6rem | 60 tiles and more; about 40 tiles in 9 groups per 1440 × 1000 screen (the group headings take the most space) |

![Tiles sample, day, minimal](images/deck-day.png)

Rules:

1. The size for all groups (bar) wins. Pressing it resets every group to Auto.
2. A group size (N, M, m) overrides the size for all groups for that group only. Auto follows the bar.
3. Sizes and closed groups are saved in `localStorage` (prefix per page, for example `pi-tiles.`).
4. Text never wraps in a tile. Long names end with "…". The full name is in the `title`.
5. The v1 overview (19rem, min height 15rem, facts and raw value) is for 4 to 8 tiles only. Do not use it for more.
6. A count rule ("pick the size from the number of tiles") is not built.

### 2.5 Speed rules (measured at 56 tiles)

- One aggregated stream per page. The source sends one frame per second for all tiles. The frame size depends on the tile count, not on the event rate.
- One render per animation frame. A DOM value is written only when it changed.
- A closed group builds its tiles on the first open only.
- An off-screen group: no layout (`content-visibility`), no JS update (IntersectionObserver).
- A hidden tab closes the stream. The first frame after the return brings the sparkline history.
- No endless CSS animation. A pulse on live arrows cost 13 ms style work per second at 56 tiles. The sparkline is the motion.

## 3. Pipeline spec

The spec moved to `PIPELINES.md`. It is the neutral model for the deck, the flow and the roll.
