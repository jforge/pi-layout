# PI LAYOUT

A science-fiction page design for live status screens. The dark "night deck" is the default, and "day bay" is the light variant. It is made for desktops and for a TV seen from the sofa.

It is plain HTML, CSS and JavaScript. There is no build step, no framework and no network dependency. Copy the files into a project, and the pages work offline.

![Night deck and day bay](images/compare.png)

## What is inside

- **A design system:** color tokens, type, cards, link states, alarms, meters and a theme switch. The values live in [DESIGN.md](DESIGN.md).
- **Components:** each one is a small script with a self-test:
  - a flow stage;
  - a tile deck;
  - a drop-down for a TV remote;
  - an auto-scrolling catalog;
  - a matrix deck;
  - "gone" logic for systems that come and go.
- **Two live models:** each one has a neutral data model, a seeded sample, and a hook for live data. The page shows SAMPLE, LIVE or LINK LOST, and it falls back to the sample.
  - [Star map](STARMAP.md): a broker cluster as stations, mesh links, client orbits and shared groups.
  - [Pipelines](PIPELINES.md): many message pipelines as a tile deck (overview), a flow (detail) and a roll (catalog).
- **14 sample pages.** See [PAGES.md](PAGES.md).

| Star map | Pipelines: deck and flow |
|---|---|
| ![Star map, node down](images/starmap-node-down-night.png) | ![Tile deck](images/deck-night.png) ![Flow](images/flow-pipeline-night.png) |

## Quick start

```sh
python3 -m http.server 8770 --bind 127.0.0.1
```

- Open http://127.0.0.1:8770/.
- Run the self-tests: `for t in js/*.test.js; do node "$t"; done`

To use the look in a project:

1. Copy `css/pi.css` and `js/theme.js`, plus the component scripts you need.
2. Copy `LICENSE` with them.
3. Do not load the files from this repo over the network.

## Guides

| Guide | What it covers |
|---|---|
| [DESIGN.md](DESIGN.md) | Tokens, components, motion, query parameters, flow, drop-down, roll, tile deck |
| [KEYWORDS.md](KEYWORDS.md) | The words for the look |
| [PAGES.md](PAGES.md) | Every sample page, its parameters, and all screenshots |
| [STARMAP.md](STARMAP.md) | Star map model, states, live source hook, TV rules |
| [PIPELINES.md](PIPELINES.md) | Pipeline model, spec, frames, live source hook |
| [TILES.md](TILES.md) | Tile deck sizes, status dot, speed rules |
| [MATRIX.md](MATRIX.md) | Matrix deck card modes, timing, cell tones |
| [DIFF.md](DIFF.md) | How three earlier status pages became one layout |
| [FIRETV.md](FIRETV.md) | Fire TV apps that use these pages, and their license rules |

## Scripts

| File | Use |
|---|---|
| `css/pi.css` | Tokens and components |
| `js/theme.js` | Night, day and system. Night is the default. A saved choice wins. |
| `js/gone.js` | Lifecycle of volatile systems, and the SAMPLE / LIVE / LINK LOST chip |
| `js/starmap.js` + `css/starmap.css` | Star map model, simulation and page (`piStarmap`) |
| `js/pipelines.js` | Pipeline model, sample and live hook (`piPipelines`) |
| `js/flow.js` | Flow stage (`piFlow`) |
| `js/deck.js` | Tile deck (`piTiles`) |
| `js/roll.js` | Auto-scrolling catalog (`piRoll`) |
| `js/dropdown.js` | Drop-down for a TV remote (`piDropdown`) |
| `js/rain.js` | Seeded matrix rain (`piRain`) |
| `js/md.js` | Safe Markdown to HTML, escaped first (`renderMarkdown`) |

The screenshots come from `scripts/shoot.sh`, which uses headless Chrome.

## License

The repo has three licenses. The full text is in [LICENSE](LICENSE).

| Part | License |
|---|---|
| Code: `css/`, `js/`, `pages/`, `index.html`, `scripts/` | MIT |
| Design: the visual design, page layouts, guides (`*.md`) and `images/` | CC BY-SA 4.0 |
| Brand: `brand-assets/` | All rights reserved |

Credit for the design: "Design based on PI LAYOUT by Klaus Pittig, https://github.com/jforge/pi-layout, CC BY-SA 4.0."
