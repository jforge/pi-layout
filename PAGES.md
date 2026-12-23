# Pages

Every sample page, its query parameters, and its screenshots.

## Open the samples

From the repo folder:

```sh
python3 -m http.server 8770 --bind 127.0.0.1
```

Then open http://127.0.0.1:8770/.

- The theme is saved per origin. Files opened with `file://` do not share one saved choice.
- `?theme=dark`, `?theme=light` or `?theme=system` shows a theme once and does not save it.
- `?meter=drain` plays the poll bar drain. The default is a still bar.

## Pages

| Page | What it shows |
|---|---|
| `index.html` | Swatches and the theme switch |
| `pages/watch.html` | Scope, scan lines, contact card, alarm |
| `pages/pulse.html` | Spine sample. CPU above the cord, memory below, cores and pages. |
| `pages/tiles.html` | Full-screen matrix. MQTT can open 1 to 6 message boxes. |
| `pages/snake.html` | Snake. Arrow keys or the pad. |
| `pages/weather.html` | Weather board. Sample, station, Open-Meteo, or AccuWeather. Graph tabs. |
| `pages/controls.html` | Switch pads and hardware colors |
| `pages/link.html` | Link states, alerts, remote rows |
| `pages/matrix.html` | Matrix deck: one card per remote system, probe matrix, seeded rain, dock form |
| `pages/starmap.html` | Star map: a broker cluster (1, 3 or 5 nodes) as stations, mesh, client orbits, shared groups. Seeded sample with scenes: node down, netsplit, rejoin, churn, leave. An optional live source replaces the sample. |
| `pages/flow.html` | Flow: two lanes, sources, hubs, sinks, one particle per event, edge table, event log, group and flow drop-downs |
| `pages/deck.html` | Tile deck: many live items in collapsible groups, three tile sizes (normal, mini, minimal), status dots, sparklines |
| `pages/roll.html` | Roll: auto-scrolling catalog with featured cards, sticky counters, and a jump drop-down |
| `pages/compare.html` | Night deck and day bay together |

Tiles listens when `?mqtt=` is a WebSocket URL, for example `ws://127.0.0.1:9001`. The topic defaults to `pi/tiles`. A JSON payload `{"text":"Bay door","n":2}` opens two boxes. A plain string opens one. `n` stops at 6. With no `?mqtt=`, the page is only the matrix.

Weather starts on the sample trace. `?source=station` reads `?station=` JSON. `?source=open` reads Open-Meteo at `?lat=` and `?lon=` (default 53.55, 10.00). `?source=accu` needs `?accuKey=` and `?accuLocation=`. Graph tabs are temp, humidity, wind, and pressure.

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

Star map, 5 nodes with one node down, night and day:

![Star map node down night](images/starmap-node-down-night.png)
![Star map netsplit day](images/starmap-netsplit-day.png)

More star map shots: `images/starmap-*.png` (single, cluster, node down, netsplit, night and day, and a 960 × 540 TV view).

More page shots: `images/pulse-*.png`, `images/snake-*.png`, `images/weather-*.png` and `images/tiles-night.png` (night and day).

Flow, night (Line orders) and day (Burst, rate limit reached):

![Flow night](images/flow-night.png)
![Flow day](images/flow-day.png)

Tile deck, night (normal) and day (minimal):

![Deck night](images/deck-night.png)
![Deck day](images/deck-day.png)


Roll, night and day:

![Roll night](images/roll-night.png)
![Roll day](images/roll-day.png)

Flow as a deck tile opens it (`?pipeline=climate`): `images/flow-pipeline-night.png`.

All screenshots come from `scripts/shoot.sh` (headless Chrome, about 30 s).
