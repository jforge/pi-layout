# PI LAYOUT

Night deck is the house style. Day bay is the same instrument in daylight. System is the default choice. It follows the computer.

Hex values below are the source. The skill does not copy them.

## Modes

| Choice | What you see | Saved as |
|---|---|---|
| System | Night when the computer is dark. Day when it is light. | `system` |
| Night | Night deck. Preferred look. | `dark` |
| Day | Day bay. | `light` |

The page stores the choice in `localStorage` under `pi-layout-theme`. A new page starts at `system`, so it does not force a theme on someone.

`?theme=dark`, `?theme=light`, or `?theme=system` shows that choice once and does not save it.

## Colors

Night values are the ones already shared by ADS-B Skywatch, operator-pad, and SIGNAL DECK. Night `--hot` is `#ff2a32`. The older shared rose `#ff3d6e` read as magenta on a television, because the alarm text also carried the cyan title glow.

| Token | Night deck | Day bay | Use |
|---|---|---|---|
| `--bg` | `#02070c` | `#e7f3f4` | Page ground |
| `--fg` | `#a8f7ff` | `#04242b` | Main text |
| `--dim` | `#4f8e98` | `#3a6270` | Secondary text |
| `--line` | `#0e3d46` | `#4e8e9c` | Rules and frames |
| `--cyan` | `#00e5ff` | `#005e72` | Titles, focus, primary action |
| `--ok` | `#3dff9e` | `#0b6b3e` | Fresh, on, link up |
| `--warn` | `#ffe14a` | `#6d4f00` | Wait, in flight |
| `--hot` | `#ff2a32` | `#9e123c` | Lost, alarm, bad |
| `--panel` | `#04121bcc` | `#f4fbfccc` | Cards and panels |
| `--well` | `#07141b` | `#d7e7eb` | Fields, empty cells |
| `--glow` | `#06303a` | `#c3e6ec` | Top light |
| `--ink` | `#021014` | `#f7fbfb` | Text on a solid accent |

Aliases: `--green` is `--ok`, `--yellow` is `--warn`, `--off` is `--well`.

Day cyan is darker on purpose. `#00e5ff` is a glow on black. On a light ground it fails as text. Day keeps the same hue and uses ink.

Text on `--bg` meets WCAG AA. `--line` is a line, not text. On night it stays the inherited dark teal. On day it is stronger so frames stay visible.

## Background

- Ground is `--bg`.
- A soft ellipse of `--glow` sits at the top. That is the room light.
- A square grid uses `--grid-line` at `--grid-size` (32px). It sits behind the content.
- Watch pages add the class `pi-scan`. That draws faint scan lines. Control pages do not.

## Lighting and glow

- Night titles use a cyan glow (`--title-glow`).
- Day titles have no glow. Glow on a light ground looks dirty. The frame and the tracking do the work.
- Cards use an inset edge at night and a soft drop shadow by day.
- The radar scope glows at night and is a flat ring by day.
- Focus is a 2px cyan outline. It is the same in both modes.

## Type

- Titles: system sans, weight 700, letter-spacing about 0.22em.
- Data: system monospace.
- Do not load a font from the network. Local tools must work offline. Orbitron on Skywatch is optional and stays on that page until a font file is stored in the project.

## Link

Three states. The dot and the color are the signal. The word is page copy, so a German page can say other words.

| `data-state` | Color | Typical word |
|---|---|---|
| `wait` | `--dim` | CONNECTING |
| `up` | `--ok` | LINK |
| `lost` | `--hot`, blink | LINK LOST |

Put the chip in the header. One page has one link. It describes the remote source, not every row.

## Alerts

| `data-kind` | Color | Meaning |
|---|---|---|
| `info` | cyan | Scan, idle work |
| `ok` | ok | Read-back matches |
| `warn` | warn | Command in flight |
| `alarm` | hot, pulse | Emergency value |

Color is never the only signal. The word is in the text.

## Remote data

- A fresh value uses normal text, or `--ok` with the word "fresh".
- A stale value uses `--dim` and the word "stale". One stale field does not by itself set the page link to lost.
- The page link goes to `lost` when the feed itself is past the page limit. Skywatch uses 30 seconds. Each page names its own limit.
- An emergency value uses `--hot` even when it is fresh. Squawk 7500, 7600, and 7700 are the known case.
- A failed device row uses a hot top rule and the word for the failure.

## Hardware colors

Launchpad Mini pigments are `--hw-red`, `--hw-orange`, `--hw-yellow`, `--hw-green`, `--hw-light-blue`, `--hw-blue`, `--hw-white`. They stay the same in night and day. They are the lamp colors, not theme colors.

On, off, and wait for a switch are theme states. They are not hardware pigments.

## Motion

Blink, pulse, sweep, and the poll bar stop when the system asks for less motion.

## What a page includes

1. `js/theme.js` in the head, then `css/pi.css`. Copy both into the project. Do not link to another repo.
2. `meta name="theme-color"` (`#02070c`, the script updates it).
3. A header: title, link chip, one or two facts, theme buttons.
4. Night, day, and system. System is the default.
5. Sample numbers are labeled sample when the page is a demo.

## Matrix deck

From MCP Matrix Deck. One card per remote system. The page link is the deck server. Each card has its own state. The full guide to the modes, their timing and how to build a page is `MATRIX.md`.

| Part | Class | Rule |
|---|---|---|
| Deck card | `.pi-card` with `data-state` `up` or `lost` | `lost` draws a hot top rule. The words LINK LOST are in the card header. |
| Gone | `.pi-card[data-gone]` (with `data-state="lost"`) | For volatile systems (Dev, QA). A lost card alarms once and says LINK LOST · since hh:mm. The page retries it less often (deck: every 5 min after 5 min). After the gone limit (deck: 30 min) it folds to a dim row at the end: header, first two facts, actions. Rain, matrix, detail, answer and `.pi-fold` parts hide. It unfolds by itself when the system answers again, with one note. Timing and attributes: `js/gone.js` (live demo in `pages/matrix.html`). |
| Probe matrix | `.pi-matrix` of `.pi-cell` | `--cols` sets the columns (default 4). Each cell: name (`b`), state word and time (`i`), short result (`span`). |
| Cell state | `data-state` `ok`, `wait`, `hot`, `off` | `ok` green, `wait` warn (rate limit, in flight), `hot` failed, `off` dim (not here, no scope, no data). The word is always printed. |
| Detail | `.pi-raw` | Raw result of the pressed cell. One cell open per card. |
| Answer | `.pi-answer` + `js/md.js` | Assistant text rendered as Markdown: paragraphs, lists, tables (scroll, no word breaks), code, quotes. `md.js` escapes everything and adds only its own tags; links are http(s) only. Model, time and tools go in `small`. |
| Chip | `.pi-chip`, `data-kind="hot"` when failed | A reference under an answer (a tool, a source). Pressing it opens the matching cell. |
| Used mark | `.pi-cell[data-used]` | Cells the last answer used. Cyan inner frame plus the word from `--pi-used-word` (default `" · ASKED"`; page copy, set it for another language). Kept across sweeps. |
| Dock form | `.pi-dock` with `input.pi-field` | Adds a remote system. Secrets go to the server. The page never shows them again. |
| Rain | `canvas.pi-rain` + `js/rain.js` | Seeded from the system URL, so each card keeps its own pattern. `--ok`, or `--hot` when the card is lost. Off with reduced motion. |

Rain is ambient like scan lines. Use it on watch and deck pages, not on control pads.
