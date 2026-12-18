# PI LAYOUT

Shared page design for the local instrument pages.

Night deck is the science-fiction look from ADS-B Skywatch, operator-pad, and SIGNAL DECK. Day bay is the same layout in daylight. System follows the computer and is the default.

## Open

From this folder:

```sh
python3 -m http.server 8770 --bind 127.0.0.1
```

Open http://127.0.0.1:8770/

Port 8770 stays off 8787 (operator-pad), 8791 (SIGNAL DECK), and 8080 (Skywatch).

The theme is saved for this origin. Opening the files directly does not share one saved choice across pages. A one-off view uses `?theme=dark`, `?theme=light`, or `?theme=system`.

## Pages

| Page | What it shows |
|---|---|
| `index.html` | Swatches and the theme switch |
| `pages/watch.html` | Scope, scan lines, contact card, alarm |
| `pages/controls.html` | Switch pads and hardware colors |
| `pages/link.html` | Link states, alerts, remote rows |
| `pages/matrix.html` | Matrix deck: one card per remote system, probe matrix, seeded rain, dock form |
| `pages/flow.html` | Flow: two lanes, sources, hubs, sinks, one particle per event, edge table, event log, group and flow drop-downs |
| `pages/tiles.html` | Tiles: many live items in collapsible groups, three tile sizes (normal, mini, minimal), status dots, sparklines |
| `pages/roll.html` | Roll: auto-scrolling catalog with featured cards, sticky counters, and a jump drop-down |
| `pages/compare.html` | Night deck and day bay together |

## Documents

- `DESIGN.md` — colors and page attributes. This is the source for the hex values.
- `DIFF.md` — the three projects, what each job forced, and how to shrink the real diffs.
- `MATRIX.md` — the matrix deck: card modes (up, sweep, lost, lost slow, gone, back) with their timing, cell tones and words, answer and chips, how to build and test a page.
- `TILES.md` — the tile deck, the status dot, the sizing rules for 4 against 100 tiles, and the use-case spec. From the connector visualization (CAMEL-0), v1 and v2.
- `CAMEL-VIZ-HANDOVER.md` — handover for the next agent: sources, components, limits, open tasks.
- `KEYWORDS.md` — words for the look.

Flow, drop-down, and roll rules (anatomy, states, motion, TV and D-pad) are in `DESIGN.md`.

## Assets

- `css/pi.css` — tokens and components.
- `js/theme.js` — system, night, and day. Default is system.
- `js/rain.js` — seeded matrix rain for a card canvas (`piRain(canvas, seed)`). Optional.
- `js/md.js` — safe Markdown for assistant answers (`renderMarkdown(text)` → HTML, escaped first). Optional. Self-test in MCP Matrix Deck (`md.test.js`).
- `js/gone.js` — gone logic for volatile systems (`piGone.due`, `piGone.result`): one alarm, slow retry after 5 min, fold after 30 min, return by itself. Self-test `node js/gone.test.js`. Live demo at the end of `pages/matrix.html` (`?gone-demo=run`).

- `js/flow.js` — flow stage (`piFlow(stage, topo, opts)`): lanes, node cards, edges, particles with a rate limit, edge table, event log. Self-test `node js/flow.test.js`.
- `js/dropdown.js` — drop-down for many items (`piDropdown(el, { label, items, value, onChange })`). Arrow keys, Enter, Escape, and Back. Self-test `node js/dropdown.test.js`.
- `js/tiles.js` — tile deck (`piTiles(root, groups, opts)` → `update(data)`, `setSize(size)`): groups, three sizes, status dots, sparklines, one render per frame. Self-test `node js/tiles.test.js`.
- `js/roll.js` — auto-scroll with a hold on the featured items (`piRoll({ button })`). Self-test `node js/roll.test.js`.

Copy both files into a project. Do not link across repos. Local pages must work offline.

## Skill or assets

Both, with one home each.

- The assets own the colors, the type, and the components.
- The marketplace skill `pi-layout` owns the steps. It points here. It does not copy the hex table.

## Screenshots

Night is on the left in the compare image. Day is on the right.

![Night deck and day bay](images/compare.png)

Home, night and day:

![Home night](images/home-night.png)
![Home day](images/home-day.png)

Watch, night and day:

![Watch night](images/watch-night.png)
![Watch day](images/watch-day.png)

Controls, night and day:

![Controls night](images/controls-night.png)
![Controls day](images/controls-day.png)

Link, night and day:

![Link night](images/link-night.png)
![Link day](images/link-day.png)

Flow, night (Line orders) and day (Burst, rate limit reached):

![Flow night](images/flow-night.png)
![Flow day](images/flow-day.png)

Tiles, night (normal) and day (minimal):

![Tiles night](images/tiles-night.png)
![Tiles day](images/tiles-day.png)

The connector visualization screens behind it are in `TILES.md` (`images/camel/`).

Roll, night and day:

![Roll night](images/roll-night.png)
![Roll day](images/roll-day.png)

Regenerate with `scripts/shoot.sh`.

## Light mode

Day bay is acceptable. It keeps the grid, the wide title, the link dot, the chamfer card, and the alarm. It drops the phosphor glow, because a glow on a light ground does not read as an instrument. New pages ship night, day, and system. System stays the default so the page does not pick a theme the person did not ask for.

## License

MIT. Copyright 2026 Klaus Pittig.
