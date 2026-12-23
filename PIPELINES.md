# Pipelines

A pipeline carries events from sources, through connectors, hubs and queues, to sinks. This file is the one model behind three pages:

| View | Page | Script | What it shows |
|---|---|---|---|
| Overview | `pages/deck.html` | `js/deck.js` | All pipelines as tiles, in groups. |
| Detail | `pages/flow.html` | `js/flow.js` | One pipeline: lanes, nodes, edges, particles, edge table, event log. |
| Catalog | `pages/roll.html` | `js/roll.js` | The parts that nodes can use. Parts in use come first. |

`js/pipelines.js` holds the model, a seeded sample, and the live source hook. All three pages read from it.

The model does not name a product. Section 6 lists what a live source must provide.

Colors and the page parts are in `DESIGN.md` (sections "Flow", "Tile deck", "Roll", "Pipelines"). The tile sizes and the status dot are in `TILES.md`.

## 1. Terms

| Term | Meaning |
|---|---|
| pipeline | One path of events with an id, a title and a group. One tile in the deck. One stage in the flow. |
| group | A set of pipelines. One collapsible group in the deck. One entry in the GROUP drop-down. |
| node | A step of a pipeline. One card on the flow stage. One box in the tile chain. |
| lane | One of two horizontal paths on the stage: `top` (lane 1) and `bottom` (lane 2). A node on `both` lanes is a tall card. |
| edge | A path through nodes, in travel order. It carries events. |
| frame | One update for all pipelines: state, rate, rate per edge, last value. About one per second. |
| part | A catalog entry, such as a connector type. A node may name the part it uses. |

### Node kinds

| Kind | Role | Colour on the stage and in the chain |
|---|---|---|
| `source` | Makes events. | line |
| `connector` | Reads from or writes to another system. | ok |
| `hub` | Receives events and passes them on by topic. | cyan |
| `queue` | Keeps events until a reader takes them. | warn |
| `sink` | Uses events. | line |

Older words are still read and mapped (`piPipelines.kind`):

| Older word | Neutral word |
|---|---|
| producer | source |
| receiver | sink |
| broker | hub |

### Edge facts

| Fact | Rule |
|---|---|
| path | Node ids in travel order. At least two. All ids must exist. |
| topic filter | Optional `topic`. A `+` matches one level. A `#` at the end matches the rest. An exact edge wins over a filter edge. |
| rate | Events per second over 10 s. |
| p50 latency | The middle of the last 50 latencies. Latency is the arrival time minus the event time. |
| last value | The newest event, cut to a short text. |

### States

Pipeline (`st` in a frame, the tile and the status dot):

| State | Dot `data-s` | Word | Rule |
|---|---|---|---|
| `live` | `up` | live | Connected, with events in the last 35 s. |
| `wait` | `wait` | silent | Connected without events, or reconnecting. |
| `down` | `lost` | down | The pipeline or a part of it is down. |
| `idle` | `off` | idle | The source does not run. This is not a fault. |

- A group is `down` when one pipeline is down. Else `live` when one is live. Else `wait` when one waits. Else `idle`.
- A frame without a state: a rate above 0 is `live`, else `idle`. A pipeline missing from a frame is `idle`.

Edge (a row in the edge table):

| State | Rule |
|---|---|
| `fresh` | An event in the last 35 s. |
| `stale` | No event for 35 s, or none yet. |

Node (the chip on a flow card): `waiting`, `traffic`, `silent N s`. A source may set a node state (`up`, `wait`, `lost`) with its own word. The source state wins.

### How the views link

1. The deck shows every pipeline as a tile. A tile is a link.
2. Enter or a click on a tile opens `flow.html?pipeline=<id>`. The flow then shows "◀ Back to deck".
3. The flow has two drop-downs: GROUP and PIPELINE. Both lists come from the model.
4. The roll lists the catalog. A part that a node names in `part` is "in use". The card says which pipelines use it.
5. All three pages show the same chip: `SAMPLE`, `CONNECTING · SAMPLE`, `LIVE`, or a lost link (section 7).

## 2. Pipeline spec

One JSON object per pipeline. Adding a pipeline needs no code change. `piPipelines.validate(spec)` checks the rules below and returns a list of errors.

| Key | Required | Meaning |
|---|---|---|
| `id` | yes | Unique id. The URL key: `flow.html?pipeline=<id>`. |
| `title` | yes | `"<short> · <name>"`. The short part is the tile label. The full title is the drop-down label. |
| `group` | yes | Group id. |
| `tag` | no | A short word on the tile (for example `stream`, `queue`, `file`, `poll`). |
| `lanes` | yes | `{ top, bottom }`: the lane captions. `top` is required. |
| `nodes` | yes, ≥ 2 | `{ id, label, kind, col, lane?, slot?, part? }`. `kind`: section 1. `col`: column from 0, left to right. `lane`: `top` (default), `bottom`, `both`. `slot`: place when several nodes of one lane share a column. `part`: catalog code. |
| `edges` | yes, ≥ 1 | `{ id, label, lane, path[], topic? }`. `lane`: `top` or `bottom`. Edges in the bottom lane are drawn as return paths (◀ on the tile). |
| `status` | no | `done` (default), `blocked`, `deferred`. Only `done` pipelines are shown. |
| `order` | no | Place inside the group. |
| `metrics` | no | `{ node, rows }`: queue depths of one node, for a `metric` panel. |
| `turnaround` | no | Start and end edge, paired by a key, for a turnaround time. |
| `redact` | no | List of patterns. Matching payload keys become `redacted` in the source, before any browser sees them. |
| `detail` | no | Detail panels (below). |
| `demo` | no | Sample generator (below). |

The tile is built from the spec (`piPipelines.tileOf`):

- title and name from `title`, tag from `tag`;
- the chain is the path of the first `top` edge;
- one row per edge, with ◀ for the bottom lane.

The flow stage is built from the spec too (`piPipelines.topoOf`).

### Detail panels

| `type` | Shows |
|---|---|
| `kvs` | Label and value from the last event of an edge (`items[]` of cells). |
| `table` | Rows from one or more edges (`from[]`, a pattern on the edge id). `mode`: `latest` (one row per key) or `stream` (newest first, `max`). `rowKey`, `expand` (an array in the value), `ackFrom` (match acks). |
| `metric` | Queue depths of a node (`metrics`). |
| `tat` | Turnaround times (`turnaround`). |

Cell (`columns[]`, `items[]`): `h` header, `f` field names (the first present wins, also one level down), `unit`, `digits`, `scale`, `enum` labels, `bool { match, yes, no }`, `tpl` text with `{a,b|0}`, `parts[]`, `pct [a, b]` (100·a/(a+b)), `time`, `age`, `ack`, `wild` (topic capture), `max` (cut length).

Row colour (`rowState[]`, the first match wins): `{ col, match, flags, ack, state }`. `state` is `fresh`, `alarm`, `stale` or `""`. Example: vibration ≥ 7 mm/s is `alarm`.

The pages in this repo do not draw detail panels yet. The keys are kept so a spec stays complete.

### Demo generator

- `demo.rate`: events per second per edge. `demo.unit`: unit of the sample value. `demo.back`: factor for bottom-lane edges (default 1).
- The sample in this repo reads only these three keys.
- A demo server may add a generator per edge (`edges[].demo`): `every` (seconds, or `[min, max]`) or `after` another edge (with `delay`, `prob`). `lat` is a latency range. `payload` is a template with `$` generators such as `$rand`, `$int`, `$choice`, `$seq`, `$now`, `$walk`.

### Older specs

`piPipelines.neutral(spec)` reads an older spec:

- `service` becomes `id`, `cluster` becomes `group`, `proto` becomes `tag`;
- older node kinds are mapped (section 1);
- `scheme` and `image` are dropped. The catalog link is now `nodes[].part`.

A neutral key wins when both are present.

### Smallest complete example

```json
{
  "id": "line-1", "group": "plant", "title": "L1 · Line telemetry", "tag": "stream",
  "lanes": { "top": "telemetry → hub", "bottom": "ack → device" },
  "nodes": [
    { "id": "dev", "label": "Device", "kind": "source", "col": 0, "lane": "both" },
    { "id": "con", "label": "Connector", "kind": "connector", "col": 1, "lane": "both", "part": "net-101" },
    { "id": "hub", "label": "Hub", "kind": "hub", "col": 2, "lane": "both" },
    { "id": "view", "label": "Viewer", "kind": "sink", "col": 3 }
  ],
  "edges": [
    { "id": "tel", "label": "telemetry → viewer", "lane": "top", "path": ["dev", "con", "hub", "view"], "topic": "plant/line1/+/telemetry" },
    { "id": "ack", "label": "hub → device ack", "lane": "bottom", "path": ["hub", "con", "dev"] }
  ],
  "demo": { "rate": 2, "unit": "°C" }
}
```

## 3. Frame

One frame per interval for all pipelines:

```js
{
  "<pipelineId>": {
    st: "live" | "wait" | "down" | "idle",   // optional: derived from r when missing
    r: 12.5,                                  // events per second, all edges
    e: { "<edgeId>": 10.0 },                  // events per second per edge
    last: "12:00:01 · tel · {\"v\":21.4}",    // short text of the newest event
    events: [{ edge, value, latencyMs, ts }], // optional: only for the pipeline in focus
    nodes: { "<nodeId>": { st: "up" | "wait" | "lost", text: "reconnecting" } }   // optional
  }
}
```

- `piPipelines.merge(pipelines, frame)` makes one deck entry per pipeline. Missing pipelines are `idle`. Unknown ids are dropped. A rate below 0 or not a number is 0.
- `events` drive the flow particles, the edge table and the event log. The flow spreads them over the interval. Without `events` the flow shows no particles.
- The frame size depends on the number of pipelines, not on the event rate. Only the pipeline in focus carries `events`.

## 4. Sample

`piPipelines.sample(seed)` is a source object with the same hook (section 5). It is seeded, so every load shows the same model.

- 15 groups, 66 pipelines.
- Groups Plant, Building and Lab: six detailed pipelines (`orders`, `burst`, `climate`, `valves`, `results`, `samples`). `burst` sends about 80 events per second, over the 30 particle limit.
- Groups 1 to 12: five pipelines each, chain source → queue → connector → hub → sink, with an ack edge back. Groups 9 to 12 are idle. A few pipelines are down or silent.
- A catalog of 188 parts in 8 families. Four are used by the detailed pipelines.
- `sample.tick(focus, ms)` gives one frame at once, without a Promise. The deck uses it to fill the sparklines on load.

## 5. Live source

A page shows the sample unless a live source is registered. A source is a plain object on `window`. Register it in a script that loads before `js/pipelines.js`. The pages have a comment at that place.

```js
window.piPipelineSource = {
  intervalMs: 5000,                        // optional; default 5000
  groups: function () {                    // -> Promise<[{ id, label }]>
    return Promise.resolve([{ id: "plant", label: "Plant" }]);
  },
  pipelines: function (groupId) {         // -> Promise<[spec]>   (section 2)
    return Promise.resolve([ /* specs of this group */ ]);
  },
  frame: function (focusId) {              // -> Promise<frame>   (section 3)
    // focusId: the pipeline open in the flow, or null. Only that one needs events.
    return Promise.resolve({});
  },
  catalog: function () {                   // optional -> Promise<[{ code, name, family, level }]>
    return Promise.resolve([]);            // level: ready | basic | preview
  }
};
```

What the page does with it (`piPipelines.run`):

1. It loads `groups()`, then `pipelines(id)` for each group, then `catalog()`. It does this on the first poll and then every 12th poll.
2. Each spec goes through `neutral()` and `validate()`. An invalid spec is dropped with a console warning. A spec with a status other than `done` is left out.
3. It asks `frame(focus)` once per `intervalMs` (deck and flow; the roll needs no frames).
4. The page rebuilds a view only when the model changes.

## 6. What a live source must provide

Per group:

1. An id and a label.

Per pipeline:

1. The spec (section 2): nodes, edges, lanes.
2. A state: running, connected, down, or not deployed.
3. Counters or rates per edge. Counters need two polls for a rate. The source divides the change by the poll time.
4. The newest value per pipeline, as a short text.

For the pipeline in focus:

1. Each event with its edge, a short value and its event time. The latency is computed from the event time.
2. Node states, if the source knows them (for example a connector that reconnects).

For the catalog (optional):

1. One entry per part: code, name, family, level.

Not needed:

- Full payloads. Send a short value. Cut long values in the source.
- Credentials. A key that a page needs stays in a local config file that is not committed.

## 7. Fallback and the link chip

The chip in the header says which picture you see. `piGone.feed` in `js/gone.js` owns the rule. The star map uses the same rule. `piGone.result` and `piGone.due` own the timing.

| Case | Picture | Chip |
|---|---|---|
| No source | sample | `SAMPLE` |
| Source, first poll not done | sample | `CONNECTING · SAMPLE` |
| Source answers | live | `LIVE` |
| A call fails, or no valid pipeline | sample | `LIVE · LINK LOST since hh:mm:ss · SAMPLE`, red, blinking |
| Lost for more than 30 minutes | sample | `LIVE · LINK GONE since hh:mm:ss · SAMPLE` |

- After 5 minutes lost, the page retries only every 5 minutes.
- When the source answers again, the page goes back to live by itself.
- A page never mixes live and sample data.

## 8. Accessibility and TV

- A tile is a link. Tab or a D-pad moves to it. Enter opens its flow.
- The drop-downs keep their TV rules (`DESIGN.md`, "Drop-down"). Back closes an open list.
- "◀ Back to deck" is a normal link.
- Every state has a word. Color only repeats it.
- Reduced motion: flow particles do not travel. The roll starts paused.

## 9. Test

| What | How |
|---|---|
| Sample spec rules, word mapping, fallback rule, frame merge | `node js/pipelines.test.js` |
| Overview | `pages/deck.html` (`?size=normal|mini|minimal`) |
| Detail | `pages/flow.html?pipeline=<id>` (`?flow=<id>` still works) |
| Catalog | `pages/roll.html?paused=1` |
| Screenshots | `scripts/shoot.sh` (`flow-pipeline-night.png` is the flow as a tile opens it) |
