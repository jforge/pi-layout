# Tiles, status dots and the use-case spec

This guide covers the designs from the connector visualization (CAMEL-0). It has two generations:

- **v1**: four use cases. One big tile per use case, and one flow page per use case.
- **v2**: about 60 to 100 use cases in clusters. Two drop-downs with status dots, a tile deck in three sizes, and one JSON spec per use case.

Colors and type are in `DESIGN.md`. The flow stage is in `DESIGN.md` (section "Flow") and `js/flow.js`. The drop-down is `js/dropdown.js`. The roll is `js/roll.js`. This file adds the tile deck (`js/tiles.js`, demo `pages/tiles.html`), the status dot, and the spec.

The handover for the next agent is `CAMEL-VIZ-HANDOVER.md`.

## 1. v1: four use cases

![v1 overview, four tiles](images/camel/v1-overview-4-tiles.png)

One page per level:

| Page | What it shows |
|---|---|
| Overview | One big tile per use case. Rate (big number), service state, last event with a short value. |
| Use case | Flow stage (two lanes), edge table, detail panel, event log. |
| Connectors | Roll: live connectors first, then the catalog by family. |

Overview tile (`.pi-card`, link to the use-case page):

- Grid: `repeat(auto-fill, minmax(19rem, 1fr))`, gap 1rem. Minimum height 15rem.
- Header: short name (`.pi-call`, for example "UC-1 AMQP") left, protocol (`.pi-sub`) right.
- Line 2: the use-case name, dim.
- Rate: 2.2rem, cyan, title glow. Unit `msg/s` small and dim. Window 10 s.
- Facts (`.pi-kvs`): state with a dot and a word, service, last event (time, edge, short value).
- Hover: cyan inner frame.

The flow page:

![v1 flow, AMQP](images/camel/v1-flow-uc1-amqp.png)

![v1 flow, SNMP with alarm table](images/camel/v1-flow-uc2-snmp.png)

- Nodes run left to right in contract order: producer, queue, connector, broker, receiver.
- A node that is on both lanes is a tall card. Both lanes run through it.
- One particle per real message. At most 30 new particles per second. The caption says "showing 30 of N".
- Edge table: one row per contract arrow. Rate over 10 s, p50 of the last 50 latencies, time of the last message. Latency = now minus the message `timestamp`.
- Detail panel per protocol: queue depths, a lane × sensor table, an alarm list with ack state, a turnaround time.
- Event log: newest first, 25 rows.

When 4 tiles fit on one screen, this is the right design. Each tile can carry facts and a raw value.

## 2. v2: many use cases

### 2.1 Navigation: two drop-downs with status dots

![Cluster drop-down open](images/camel/v2-dropdown-cluster.png)

![Use-case drop-down open](images/camel/v2-dropdown-usecase.png)

- Header row: `Overview` · drop-down **CLUSTER** · drop-down **USE CASE** · `Dashboard` · `Connectors`.
- Picking a cluster opens the use-case list of that cluster.
- Each entry has a status dot. The dot is updated every 3 s without a rebuild, so an open list keeps its focus.
- A cluster entry says how many use cases it has ("5 use cases").
- A use-case entry: dot, short name (bold), use-case name, protocol (dim).
- Keys: Left and Right move between the header controls. Enter or Down opens. Up and Down move. Enter picks. Escape closes.

In pi-layout, use `js/dropdown.js` for the lists. It already has the 10-foot sizes, the focus ring and the Back key. It does not show a status dot per item yet (see the handover, open tasks).

Difference to keep in mind: the CAMEL-0 lists wrap around at the ends. `js/dropdown.js` stops at the ends, because a TV remote has no "wrap" signal. Keep the pi-layout rule.

### 2.2 Status dot

Class `.pi-dot` with `data-s`. Same four states everywhere: tile, group heading, drop-down entry, legend.

| `data-s` | Look | Tile state | Word (page copy) | Rule |
|---|---|---|---|---|
| `up` | `--ok`, small glow | `live` | live | Connected, and a message in the last 35 s (drop-downs: rate > 0 in 10 s) |
| `wait` | `--warn` | `wait` | deployed, silent | Connected without traffic, or reconnecting |
| `lost` | `--hot`, blink | `down` | down | The service or its resources are down |
| `off` | ring, no fill | `idle` | idle: stack not running | No service state, or not deployed |

- A group dot sums its tiles: one `down` makes it `lost`. Else one `live` makes it `up`. Else one `wait` makes it `wait`. Else `off`.
- The word is always present: in the accessible name, in the tooltip, and in the legend. Color is never the only signal.
- Blink stops with reduced motion.
- **Idle is honest.** A use case whose stack does not run is idle, not failed. Live mode never shows sample data. Demo mode says "DEMO · sample data" in the header.

### 2.3 Tile deck (all protocols)

![Dashboard, normal tiles](images/camel/v2-dashboard-normal.png)

Sample page in this repo: `pages/tiles.html`.

![Tiles sample, night, normal](images/tiles-night.png)

Parts:

| Part | Class | Rule |
|---|---|---|
| Bar | `.pi-tiles-bar` | TILES size switch for all groups, Expand all, Collapse all, legend. |
| Size switch | `.pi-seg` of buttons, `aria-pressed` | The pressed button has a cyan frame and a cyan bottom line. |
| Group | `.pi-tgroup` with `data-size` | One per cluster. `content-visibility: auto`, so an off-screen group costs no layout. |
| Group heading | `.pi-tgh` > `.pi-ttoggle` | Dot, cluster name (cyan), "N / M live · R ev/s", caret ▾ or ▸. Right side: Auto, N, M, m. |
| Tile | `.pi-card.pi-tile` with `data-st` | A link to the use-case page. `contain: layout paint`. |
| Chain | `.pi-tchain` | The nodes of the main path as small boxes with "›" between. Left edge colour by kind. |
| Edges | `.pi-tedges` | One row per edge: ▶ forward or ◀ back, label, rate. |
| Sparkline | `svg.pi-spark` | Rate of the last 60 frames. Scaled to the max, at least 1. |

Tile looks by state: `idle` is 62 % opacity. `down` has a hot inner frame. `live` colours the top of the chain boxes.

Chain colours by node kind: `hub` cyan, `queue` warn, `connector` ok, others dim. (The CAMEL-0 names were `broker` = hub, `queue`, `connector`, `producer` and `receiver` = source and sink.)

### 2.4 Sizing rules: 4 tiles against 100 tiles

Three tile sizes. The person picks one. The page does not pick by count.

| Size | Shows | Grid column minimum | Gap | Good for |
|---|---|---|---|---|
| Normal (N) | header, name, rate and sparkline, chain, rate per edge, last message | 21rem | 0.8rem | up to about 20 tiles, or one open group |
| Mini (M) | header, name, rate (1.2rem) and sparkline | 14rem | 0.5rem | about 20 to 60 tiles |
| Minimal (m) | dot, short name and use-case name in one line; rate in the tooltip | 12rem | 0.3rem 0.6rem | 60 tiles and more; about 40 tiles in 9 groups per 1440 × 1000 screen (the group headings take the most space) |

![Dashboard, mini](images/camel/v2-dashboard-mini.png)

![Dashboard, minimal](images/camel/v2-dashboard-minimal.png)

![Tiles sample, day, minimal](images/tiles-day.png)

Rules:

1. The size for all groups (bar) wins. Pressing it resets every group to Auto.
2. A group size (N, M, m) overrides the size for all groups for that group only. Auto follows the bar.
3. Sizes and closed groups are saved in `localStorage` (prefix per page, for example `pi-tiles.`).
4. Text never wraps in a tile. Long names end with "…". The full name is in the `title`.
5. The v1 overview (19rem, min height 15rem, facts and raw value) is for 4 to 8 tiles only. Do not use it for more.
6. A count rule ("pick the size from the number of tiles") is not built. A proposal is in the handover.

### 2.5 Speed rules (measured at 56 tiles)

- One aggregated stream per page. The server sends one frame per second for all tiles. The frame size depends on the tile count, not on the message rate.
- One render per animation frame. A DOM value is written only when it changed.
- A closed group builds its tiles on the first open only.
- An off-screen group: no layout (`content-visibility`), no JS update (IntersectionObserver).
- A hidden tab closes the stream. The first frame after the return brings the sparkline history.
- No endless CSS animation. A pulse on live arrows cost 13 ms style work per second at 56 tiles. The sparkline is the motion.

Numbers are in the handover (section "Known limits").

## 3. Use-case spec

v2 draws every use case from one JSON file. Adding a use case needs no code change. The schema is `viz/specs/schema.json` on branch `create/camel-viz-2` of the connector repo (draft 2020-12, the server checks a subset). Below is the shape, without the product-specific parts.

Top level:

| Key | Required | Meaning |
|---|---|---|
| `service` | yes | Service name. The id is the name without non-alphanumerics. |
| `title` | yes | `"<short> · <use case>"`. The short part is the drop-down and tile label. Pattern: exactly one ` · `. |
| `cluster` | yes | Group id (enum). Becomes the tile group and the CLUSTER drop-down entry. |
| `proto` | yes | Protocol label (tile tag). |
| `lanes` | yes | `{ top, bottom }`: the lane captions. Top goes into the hub, bottom is the return path. |
| `nodes` | yes, ≥ 2 | `{ id, label, kind, col, lane?, slot? }`. `kind`: producer, connector, broker, receiver, queue. `lane`: top, bottom, both (tall card). `slot`: place when several nodes share a column. |
| `edges` | yes, ≥ 2 | `{ id, label, topic, lane, path[], demo? }`. `topic` may be an MQTT filter (`+`, `#` at the end). An exact edge wins over a wildcard edge. `path` = node ids in travel order. |
| `key` | no | URL key. Default: the service id. |
| `status` | no | `done`, `blocked`, `deferred`. Only `done` gets a tile. The others are listed under NOT DONE with `statusNote`. |
| `order` | no | Place inside the cluster. |
| `scheme`, `image` | no | For the connectors roll. |
| `redact` | no | Regex list. Matching payload keys become `redacted` on the server, before any browser sees them. |
| `rabbit`, `turnaround` | no | Extra metrics: queue depths for a node; start and end edge paired by key for a turnaround time. |
| `detail` | no | Detail panels (below). |
| `demo` | no | `wild`: values per `+` position for demo topics. |

Detail panel (`detail[]`):

| `type` | Shows |
|---|---|
| `kvs` | Label and value from the last message of an edge (`items[]` of cells with `h`, `src`). |
| `table` | Rows from one or more edges (`from[]`, regex on the edge id). `mode`: `latest` (one row per key) or `stream` (newest first, `max`). `rowKey`, `expand` (an array in the value), `ackFrom` (match acks). |
| `metric` | Queue depths of a node (`node`, `rows`). |
| `tat` | Turnaround times. |

Cell (`columns[]`, `items[]`): `h` header, `f` field names (first present wins, also one level down), `unit`, `digits`, `scale`, `enum` labels, `bool { match, yes, no }`, `tpl` text with `{a,b|0}`, `parts[]`, `pct [a, b]` (100·a/(a+b)), `time`, `age`, `ack`, `wild` (topic capture), `max` (cut length).

Row colour (`rowState[]`, first match wins): `{ col, match, flags, ack, state }`, `state` = `fresh`, `alarm`, `stale` or `""`. Example: vibration ≥ 7 mm/s → `alarm`.

Demo generator per edge (`edges[].demo`): `every` (seconds, or `[min, max]`) or `after` another edge (with `delay`, `prob`). `lat` = latency range. `payload` is a template with `$` generators: `$rand`, `$int`, `$choice` (+ `w` weights), `$seq`, `$now`, `$clock`, `$walk`, `$acc`, `$wild`, `$var`, `$ref`, `$lin`, `$band`, `$str`, `$date`. `$cur` is used by a spec but is not in the schema text.

Smallest useful spec (sketch):

```json
{
  "service": "uc-sample", "cluster": "edge", "status": "done", "title": "S1 Sample · Line telemetry", "proto": "TCP",
  "lanes": { "top": "telemetry → hub", "bottom": "ack → device" },
  "nodes": [
    { "id": "dev", "label": "Device", "kind": "producer", "col": 0 },
    { "id": "con", "label": "Connector", "kind": "connector", "col": 1 },
    { "id": "hub", "label": "Hub", "kind": "broker", "col": 2 }
  ],
  "edges": [
    { "id": "tel", "label": "telemetry → hub", "topic": "plant/line1/+/telemetry", "lane": "top", "path": ["dev", "con", "hub"],
      "demo": { "every": 1, "payload": { "v": { "$walk": [20, 0, 50, 0.5, 1] }, "ts": { "$now": true } } } },
    { "id": "ack", "label": "hub → device ack", "topic": "plant/line1/+/ack", "lane": "bottom", "path": ["hub", "con", "dev"],
      "demo": { "after": "tel", "prob": 0.1, "payload": { "ok": true } } }
  ],
  "demo": { "wild": [["m1", "m2"]] }
}
```

How the spec maps to pi-layout:

| Spec | pi-layout |
|---|---|
| `nodes`, `edges`, `lanes` | `piFlow(stage, topo)` in `js/flow.js` (rename kinds: broker → hub, producer → source, receiver → sink) |
| `title`, `proto`, main top edge `path` | one tile in `piTiles` (`title`, `sub`, `tag`, `chain`) |
| `edges` | `edges` of the tile (`back: true` for lane bottom) |
| `cluster`, `order` | tile group and drop-down order |
| `status` | `done` only gets a tile |
