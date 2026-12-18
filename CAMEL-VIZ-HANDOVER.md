# Handover: connector visualization designs (CAMEL-0) in pi-layout

For the grok and pi skills and agents. Date: 2026-12-18. Branch `camel-viz-designs` (based on `connector-flow`).

## 1. What this is

- CAMEL-0 built Apache Camel connectors for Cybus Connectware.
- It also built a live web page that shows the data flow of each connector use case.
- That page uses the pi-layout look (night, day, system).
- This branch moves the **designs** of that page into pi-layout. The Connectware server code stays in the connector repo.

## 2. What exists

Two generations of the page:

- **v1 (4 use cases)**: AMQP, SNMP, CoAP, MLLP/HL7. One big tile each, one flow page each, a connector roll.
- **v2 (60 to 100 use cases)**: use cases in clusters. Two drop-downs with status dots. A tile deck ("all protocols") in three sizes. Every use case is one JSON spec.

In pi-layout (this repo):

| File | What it is | Branch |
|---|---|---|
| `js/flow.js`, `pages/flow.html` | Flow stage: two lanes, node cards, particles, edge table, event log | `connector-flow` (PR #1) |
| `js/dropdown.js` | Drop-down for many items, TV remote keys | `connector-flow` (PR #1) |
| `js/roll.js`, `pages/roll.html` | Auto-scroll catalog | `connector-flow` (PR #1) |
| `js/tiles.js`, `pages/tiles.html` | Tile deck: groups, three sizes, status dots, sparkline | this branch |
| `js/tiles.test.js` | Self-test: `node js/tiles.test.js` | this branch |
| `css/pi.css` (last block) | `.pi-dot`, `.pi-seg`, `.pi-tgroup`, `.pi-tile`, and the size rules | this branch |
| `TILES.md` | Design guide: v1, v2, status dot, sizing rules, spec schema | this branch |
| `images/camel/*.png` | Screenshots of the CAMEL-0 pages (v1 and v2) | this branch |
| `images/tiles-night.png`, `images/tiles-day.png` | Screenshots of `pages/tiles.html` | this branch |

## 3. Where each source lives

Connector repo: `~/git-own/connectware-camel-connectors` (GitHub `jforge/connectware-camel-connectors`, private). Read with `git show <ref>:<path>`. Do not check out branches in that folder.

| Source | Branch | Path |
|---|---|---|
| v1 page (4 use cases) | `origin/create/camel-0` (merged as PR #1) | `viz/` |
| v2 page (drop-downs, dashboard, specs) | `origin/create/camel-viz-2` | `viz/` |
| Batch 1 to 4 specs (100 specs, no dashboard) | `origin/create/camel-1` (open PR #2) | `viz/specs/` |
| Video frames | `origin/create/camel-1` | `docs/video/frames/*.png` |

Important files in `viz/` on `create/camel-viz-2`:

- `server.py`: spec loader and check, MQTT, pollers, demo generator, SSE streams, `/agg` dashboard frames.
- `specs/schema.json`, `specs/*.json`: the spec schema and 60 specs.
- `static/nav.js`: the two drop-downs with status dots.
- `static/dashboard.html`, `static/dashboard.js`: the tile deck (source of `js/tiles.js`).
- `static/viz.js`, `static/viz.css`: the flow page and v1 overview.
- `scripts/shoot.mjs`, `scripts/record.mjs`, `scripts/perf.mjs`, `scripts/check-uc.mjs`: screenshots, video, performance probe, render check.

Notes and pictures (local, not in git): `~/Documents/Cybus/CAMEL-0/`

- `CAMEL-0-viz-performance-plan.md`: the numbers in section 8.
- `CAMEL-0-all-protocols-sizing.md`: memory and the demo rotation.
- `pi-layout-flow/*.png`, `pi-layout-flow/camel0-cdp.mjs`: TV and D-pad screenshots, and the Chrome driver used for them.
- `video/*.mp4`: two videos (18 MB and 15 MB). Not in git.
- `CAMEL-0-worklog.md`: decisions DL-nn. DL-41 and DL-59 are about the viz.

Note: `create/camel-viz-2` is **not** merged into `create/camel-1`. `camel-1` has 100 specs but no dashboard and no `status` field in its schema. `viz-2` has the dashboard but only 60 specs.

## 4. Components

| Component | pi-layout | Source in CAMEL-0 |
|---|---|---|
| Flow stage | `piFlow(stage, topo, opts)` | `viz.js` (use-case page) |
| Drop-down | `piDropdown(el, { label, items, value, onChange })` | `nav.js` |
| Status dot | `<span class="pi-dot" data-s="up|wait|lost|off">` | `.vz-dot` |
| Tile deck | `piTiles(root, groups, opts)` → `{ update(data), setSize(size) }` | `dashboard.js` |
| Roll | `piRoll({ button })` | `connectors.js` |
| Big overview tile (v1) | described in `TILES.md` §1, no script | `viz.js`, `.vz-tile` |
| Detail panels | described in `TILES.md` §3, no script | `viz.js` (spec `detail`) |

`piTiles` data, one frame about once per second:

```js
deck.update({ "<item id>": { st: "live", r: 1.4, e: { in: 1.1, ack: 0.3 }, last: "11:44:12 · in · {...}" } });
```

`st` is one of `live`, `wait`, `down`, `idle`.

## 5. Sizing rules (short)

- 4 to 8 items: v1 big tiles. Grid column at least 19rem. Facts and a raw value fit.
- More items: the tile deck. Three sizes:
  - Normal: column 21rem. Chain, rate per edge, last message.
  - Mini: column 14rem. Name, rate, sparkline.
  - Minimal: column 12rem. Dot and name in one line.
- The size for all groups wins. It resets the group sizes to Auto.
- A group size overrides only that group.
- Sizes and closed groups are saved in `localStorage`.
- Today the person picks the size. The page does not pick by count.

Details and pictures: `TILES.md` §2.4.

## 6. Spec schema (short)

- One JSON file per use case.
- Required: `service`, `title` (`"<short> · <use case>"`), `cluster`, `proto`, `lanes`, `nodes` (≥ 2), `edges` (≥ 2).
- `nodes`: `id`, `label`, `kind`, `col`, optional `lane` and `slot`.
- `edges`: `id`, `label`, `topic` (MQTT filter allowed), `lane`, `path` (node ids), optional `demo`.
- Optional: `status` (only `done` gets a tile), `redact`, `detail` panels, `rabbit`, `turnaround`, `demo`.
- The full table and an example are in `TILES.md` §3.

## 7. How to run and preview

pi-layout samples (this repo):

```sh
python3 -m http.server 8770 --bind 127.0.0.1
open http://127.0.0.1:8770/pages/tiles.html
node js/tiles.test.js
scripts/shoot.sh        # all screenshots (also rewrites the older ones)
```

- `pages/tiles.html?size=minimal` starts in one size.
- `pages/tiles.html?theme=light` shows day.

CAMEL-0 page (connector repo, demo mode, no Connectware needed):

```sh
python3 viz/server.py --demo                 # http://127.0.0.1:18088/
python3 viz/server.py --demo --speed 20      # 20 times the rates
```

Run it from a checkout or worktree of `create/camel-viz-2`. Do not switch branches in the main connector checkout.

On 2026-12-18 these were running on this Mac (Docker):

- `camel0-viz` on `:18088` (v1 page).
- `camel0-viz-b1` on `:18090`.
- `camel0-viz2` on `:18092` (v2 page with `/dashboard`).

## 8. Known limits

Measured with `viz/scripts/perf.mjs`: headless Chrome on a Mac, 56 tiles, demo at 20 times the rates (about 370 messages per second), window 15 s, viewport 1440 × 900.

| Measure | Old overview | Dashboard, normal | Mini | Minimal |
|---|---|---|---|---|
| CPU (main thread) | 4.4 % | 1.4 % | 1.3 % | 1.3 % |
| Render work | 23.7 ms/s | 5.2 ms/s | 4.4 ms/s | 4.4 ms/s |
| JS heap | 2.9 MB | 2.0 MB | 2.2 MB | 1.8 MB |
| First tile with data | 885 ms | 164 ms | 340 ms | 410 ms |
| Frame p95 | 16.7 ms | 16.8 ms | 16.7 ms | 16.7 ms |
| Input response p50 | 33 ms | 34 ms | 33 ms | 34 ms |
| Stream per browser | ~516 KB/s | ~21 KB/s | ~21 KB/s | ~21 KB/s |

- First-tile times vary by about ±250 ms between runs.
- Shown data is at most about 1 s old (one frame per second; paint after receipt p50 9 to 11 ms).
- Not measured: more than 60 tiles, a weak device (TV stick), the flow page under stress.
- The flow page draws at most 30 particles per second. Rates stay exact.
- The local 16 GB Docker VM runs only 2 to 5 clusters at one time. So most tiles show "idle" in live mode. This is correct, not a bug.

Not tested for the pi-layout copy (`js/tiles.js`):

- No performance run. It uses the same rules as `dashboard.js`, but it was not measured.
- No real TV. No Safari or Firefox.
- Screenshots of the other sample pages were not taken again. They miss the new "Tiles" nav link.

## 9. Finished

- v1 and v2 designs written down (`TILES.md`).
- Tile deck as a neutral component with a sample page and a self-test.
- Status dot as a shared class.
- Spec schema described, with a mapping to `piFlow` and `piTiles`.
- Screenshots: 9 of CAMEL-0 pages, 2 of the sample page (about 6.5 MB).

## 10. Open

- `js/dropdown.js` has no status dot per item. CAMEL-0 `nav.js` has one, with a refresh every 3 s that keeps the focus.
- No count rule for the tile size.
- No spec loader in pi-layout. Specs map to `piFlow` and `piTiles` by hand.
- `js/flow.js` node kinds (`source`, `hub`, `queue`, `sink`) differ from the spec kinds (`producer`, `broker`, `connector`, `receiver`, `queue`). There is no `connector` kind in `flow.js`.
- The v1 big tile and the detail panels have no pi-layout class or script.
- In the connector repo: `create/camel-viz-2` and `create/camel-1` are not merged. Their schemas differ (`status`, `statusNote`, cluster list).
- Schema text does not list the `$cur` demo generator, but the UC-1 spec uses it.

## 11. Next tasks

1. **Status dot in `js/dropdown.js`.** Optional `state` per item (`up`, `wait`, `lost`, `off`). Add `setStates(map)` that changes only the dots. Keep the focus in an open list. Extend `dropdown.test.js`.
2. **Count rule (proposal).** When no size is saved: up to 12 tiles → normal, up to 40 → mini, more → minimal. Count only the tiles of open groups. A saved choice always wins. Add it to `piTiles.sizeOf` and to the self-test.
3. **Spec adapter.** A small `js/spec.js`: spec JSON → `piFlow` topology and `piTiles` item. Map the kinds. Add a `connector` kind to `flow.js` (left border `--ok`). Self-test with the example spec in `TILES.md`.
4. **Detail panels.** Port the `kvs` and `table` panels (with `rowState` colours) as `js/detail.js`. Escape all text. Keep `redact` on the server side; the browser must never get raw personal data.
5. **Performance check of `js/tiles.js`.** Run the CAMEL-0 `perf.mjs` method on `pages/tiles.html` with 60, 200 and 400 tiles. Targets: frame p95 under 20 ms, input under 100 ms, first tile under 500 ms. If 400 tiles fail: a virtual list for minimal, one canvas for all sparklines per group.
6. **Screenshots.** Run `scripts/shoot.sh` once after PR #1 is merged, so all pages show the "Tiles" link.
7. **TV check.** Put `pages/tiles.html` on the Fire TV review build (`camel0-ftv-stage-only.sh` copies `pages/` and `js/`). Check D-pad focus on the size buttons and the group toggles.
8. **Connector repo.** Merge `create/camel-viz-2` into `create/camel-1` (or the reverse). Add `status` to the 40 specs that exist only on `create/camel-1`. Take this with the connector work, not with pi-layout.

## 12. Rules to keep

- No customer names. No secrets, tokens or license keys in any file or picture.
- Copy pi-layout files into a project. Do not link across repos. Pages must work offline.
- Color is never the only signal. Every state has a word.
- No endless CSS animation on many tiles. Motion comes from data.
- Live mode never shows sample data. Idle is not failed.
