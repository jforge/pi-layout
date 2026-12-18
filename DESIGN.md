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

## Flow

A live picture of events that move from sources through hubs to sinks. From a connector visualization. Script `js/flow.js`, demo `pages/flow.html`.

### Anatomy

| Part | Class | Rule |
|---|---|---|
| Stage | `.pi-flow` (position relative, 40rem high) | Holds one canvas for edges and particles. Node cards sit on top. `--node-w` sets the card width (13.5rem). |
| Lane | `topo.lanes.top`, `topo.lanes.bottom` | Two horizontal lanes at 27 % and 73 % of the stage. The name is drawn in a free corner: lane 1 top left, lane 2 bottom left. |
| Node | `.pi-card.pi-node` with `data-kind` and `data-lane` | Header (name), state chip (`.pi-link`), rate, last value. Columns run left to right: sources, hubs, sinks. |
| Tall card | `.pi-node[data-lane="both"]` | A node of both lanes (a bridge, a hub, a queue) is 92 % of the stage high. Both lanes run through it. |
| Kind | `data-kind` `source`, `hub`, `queue`, `sink` | Top rule: hub cyan, queue warn, source and sink line. |
| Edge | canvas line with an arrow at 75 % of the last segment | Solid `--dim` when the edge had an event in the last 10 s. Dashed `--line` when it is idle. Edges of one lane sit 6 px apart. |
| Particle | canvas dot, `--cyan`, 3.2 px | One dot per event. It travels the edge in 1.4 s. Glow at night, flat by day. |
| Caption | `.pi-flow-cap` | "one particle per event", or "showing 30 of 83 ev/s" when the limit is reached. |
| Edge table | `.pi-data` | Edge, rate over 10 s, p50 of the last 50 latencies, time of the last event. Row `fresh` or `stale` (35 s). |
| Event log | `.pi-log` | Newest first, 25 rows, one line each. State rows (`data-kind="state"`) have a warn name. |

### Node states

| State | Chip `data-state` | Word (page copy) |
|---|---|---|
| No event yet | `wait` | waiting |
| Events in the last 35 s | `up` | traffic |
| No event for 35 s | `wait` | silent N s |
| Set by the page | `up`, `wait`, `lost` | connected, reconnecting, down |

`lost` also draws a hot top rule on the card. The word is always printed. A page state wins over the traffic state.

### Motion rules

- One particle per event. A particle never stands for a batch.
- Rate limit: at most 30 new particles per second (`maxPerSec`). Extra events still count in the rates, the table and the log. The caption then says how many were shown.
- The rate window is 10 s. Rates are events per second over that window.
- Reduced motion: particles do not travel. The dot sits at the end of its edge for the travel time. Scan lines and blink stop as usual.

## Drop-down

Group and item lists for pages with many items. Script `js/dropdown.js`. Used on `pages/flow.html` (group, flow) and `pages/roll.html` (jump to a group).

| Part | Class | Rule |
|---|---|---|
| Group | `.pi-drops` | Row of drop-downs. Group first, item second. A new group fills the item list and picks its first item. |
| Button | `.pi-drop-btn` | Small label (dim, tracked), then the current item, then ▾. Open shows ▴. |
| List | `.pi-drop-list` (`role="listbox"`) | Under the button. At most 60 % of the screen high, scrolls inside. The current item has a green dot. |
| Item | `[role="option"]` | 1.1rem text, 2.8rem high. |

### TV and D-pad

- Sizes are for 10-foot viewing: 1.1rem text, 2.8rem rows, a 3px cyan focus ring. Focus is a ring and a fill, not only a color.
- Closed button: Enter, Space, or Down opens the list. The current item gets the focus.
- Open list: Up and Down move and stop at the ends (no wrap on a remote). Home, End, Page Up, Page Down jump. Enter (OK) picks and closes. Escape closes. Left and Right stay in the list.
- Back closes the open list. Opening pushes one history entry. The browser back button and the TV Back key pop it. The page does not leave. `history.scrollRestoration` is set to `manual`, so Back does not move the page.
- After a pick or a close the focus goes back to the button.
- One list is open at a time.

## Roll

A catalog that scrolls by itself, for a wall screen or a TV. Script `js/roll.js`, demo `pages/roll.html`.

| Part | Class | Rule |
|---|---|---|
| Counters | `.pi-roll-hud` on the `.pi-hud` | Sticky at the top. Big numbers: all, featured (`data-kind="ok"`), to go. Play or Pause button. |
| Featured | `.pi-feature-grid` of `.pi-card.pi-feature` | First on the page. Green inner frame. |
| Group | `.pi-roll-h` and `.pi-rows` | One heading per group with its count, then rows. |
| Row | `.pi-rows li` | Name, code, badges on the right (`.pi-badge`, `data-kind` `ok`, `info`, `warn`). |

Motion:

- Hold 6 s on the featured items, scroll at 40 px/s, hold 3 s at the end, start again at the top.
- Pause, an arrow key, Page Up or Page Down, or a jump stops the roll. Play starts it again from where the page is.
- `?speed=<px/s>`, `?hold=<ms>`, `?paused=1`.
- Reduced motion starts paused.

## Tiles

Many live items on one page, in collapsible groups. From the connector visualization. Script `js/tiles.js`, demo `pages/tiles.html`. The full guide (sizes, states, speed rules, the use-case spec) is `TILES.md`.

| Part | Class | Rule |
|---|---|---|
| Status dot | `.pi-dot` with `data-s` `up`, `wait`, `lost`, `off` | Green with glow, warn, hot with blink, ring without fill. The word is always next to it or in the accessible name. |
| Group | `.pi-tgroup` with `data-size` | Heading: dot, name, "N / M live · rate", size switch Auto N M m. Closed groups build no tiles. |
| Tile | `.pi-card.pi-tile` with `data-st` `live`, `wait`, `down`, `idle` | `idle` is 62 % opacity, `down` has a hot frame. |
| Size | `normal`, `mini`, `minimal` | Column minimum 21rem, 14rem, 12rem. The size for all groups wins and resets the group sizes. |
