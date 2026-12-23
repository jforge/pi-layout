# Design diff

Sources, read on 2026-11-18. The folders were renamed on 2026-11-22:

- `skywatch-ftv/index.html` (was `adsb-skywatch`)
- `operator-ftv/static/index.html` (was `operator-pad`)
- `shelly-deck-ftv/static/index.html` (was `shelly-deck`)

No file in those three projects was changed.

## Use and what it forced

### ADS-B Skywatch

A local page for aircraft from a home ADS-B feed. The server proxies `flights.json` because the feed sends no CORS header. The page is a watch, not a control.

- The radar scope, the sweep, and the scan lines exist because the data is spatial.
- Altitude picks a hue per contact. That hue is data, not the theme.
- Squawk 7500, 7600, and 7700 force `--hot` and a pulse.
- The link is the age of the feed. Older than 30 seconds means link lost. A dead publisher must not look live.
- Orbitron and Share Tech Mono come from Google Fonts. That is acceptable on this one page. It is the wrong default for an offline tool.

### operator-pad

A local page for a Novation Launchpad Mini MK3 on USB. The service listens on `127.0.0.1:8787`. The grid on the pad is the real signal. The page shows the same picture.

- The cell colors are the pad's own lamps. They must not change with the theme.
- The ground stays near black so those lamps read the way they do on the hardware.
- There is no scan line over the cells. Small labels have to stay sharp.
- The link is the MIDI port, not a poll age. Unplug, a failed send, or five seconds of silence means link lost.
- No network font. The page must work with the pad and nothing else.

### SIGNAL DECK (shelly-deck-ftv)

A local progressive web app for Shelly plugs. The browser talks only to `127.0.0.1:8791`. The server talks to the plugs. The UI is German. Two lamps and a TV get large on and off pads.

- Hit targets are large. The page is used up close, including on a phone.
- On, off, wait, and bad are states of a switch. They use ok, dim, warn, and hot.
- The grid is finer (28px) and there is no top glow and no scan line. The pads are the picture.
- No network font, and no `color-scheme`. The manifest theme color is `#02070c`.
- The link is the last search and the last talk to a plug. A bad row is marked on that row.

## Shared already

These six values match in all three files:

| Token | Hex |
|---|---|
| bg | `#02070c` |
| fg | `#a8f7ff` |
| dim | `#4f8e98` |
| line | `#0e3d46` |
| cyan | `#00e5ff` |
| hot | `#ff3d6e` |

Ok green `#3dff9e` is a token in SIGNAL DECK and a raw value in the other two. Warn yellow `#ffe14a` is a token in SIGNAL DECK and a pad color in operator-pad.

## Diffs

| Item | Skywatch | operator-pad | SIGNAL DECK | Significant? |
|---|---|---|---|---|
| Link markup | CSS `::after` on `.link` | Text node plus `b` color | Class `.status` | Yes |
| Green and yellow | Raw hex | Raw hex, plus pad pigments | Tokens | Yes, for the states |
| Fonts | Google Fonts | System mono | System mono | Yes |
| Scan lines and sweep | On | Off | Off | No. Keep. |
| Top glow | Ellipse at 30% | Ellipse at 20% | None | Small |
| Grid | 40px | 40px, one axis | 28px | Small |
| Title glow | Cyan glow, Orbitron | Tracking, no glow | Tracking, mono | Small |
| `color-scheme` | dark | dark | missing | Yes |
| Hardware pigments | No | Fixed lamp colors | No | No. Keep. |
| Language | English | English | German | No. Copy, not design. |
| Panel shape | Chamfer cards | Square cells | Square pads | No. Watch vs control. |

## Plan to close the significant diffs

Do this only when a project is next edited. Do not restyle them just to match.

1. Copy `css/pi.css` and `js/theme.js` into the project. Delete the copied `:root` block. Keep one override if a page needs a different `--grid-size`.
2. Replace the three link mechanisms with `.pi-link` and `data-state="wait|up|lost"`. Keep the local words.
3. Use `--ok` and `--warn` for states. Leave `--hw-*` on the Launchpad cells only.
4. Drop the Google Fonts link from Skywatch when that page is touched. The tracking and the cyan title carry the look. A font file may be added later inside the repo. Do not add a network font to SIGNAL DECK or operator-pad.
5. Set `color-scheme` and `theme-color` from the shared files. Add night, day, and system. Night is the default. A saved choice still wins.
6. Add the top glow to SIGNAL DECK. It is the one visual gap in the family. Do not add scan lines or a sweep there.
7. Leave the scope, the scan lines, the chamfer cards, the square pads, and the hardware pigments where they are. Those diffs come from the job of each page.

Grid size 28 vs 40 is not worth a migration. `--grid-size` may stay overridden per page.
