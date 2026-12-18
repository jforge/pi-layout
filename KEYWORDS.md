# Keywords

Use these words when you ask for the look, or when you tag a component.

## Modes

- `night-deck` — dark science-fiction instrument. Preferred look. Token set `dark`.
- `day-bay` — same instrument in a lit bay. Ink, not phosphor. Token set `light`.
- `system` — follow the computer. This is the default. Do not start a person on night or day unless they pick it.

## Scene

- `cockpit` — header bar, wide tracking, cyan title.
- `hud` — the header facts: link, source, age.
- `grid` — square ground lines, 32px unless the page overrides.
- `glow` — top ellipse only. Night titles may glow. Day titles do not.
- `scanline` — class `pi-scan`. Watch pages only.
- `scope` — round radar, sweep, blips. Watch pages only.
- `chamfer` — cut corner on `.pi-card`. Watch cards, not control pads.
- `well` — sunken field or empty cell.

## Signals

- `link-wait` — connecting. Dim dot.
- `link-up` — source is live. Ok dot.
- `link-lost` — source is gone. Hot dot, blink.
- `fresh` — remote value inside the age limit.
- `stale` — one old field. Dim. Does not by itself drop the page link.
- `alarm` — emergency value. Hot, even if fresh.
- `wait` — command in flight. Warn.
- `hardware-color` — Launchpad lamp color. Never themed.

## Do not use as theme words

- `orbitron` — a Skywatch font, not the shared face.
- `google-font` — do not add one to a local or offline page.
- `invert` — day bay is not night with the colors flipped.

## Matrix deck

- `deck` — one card per remote system, with its own link state.
- `matrix` — grid of probe cells on a deck card.
- `cell` — one probe: name, state word, time, short result. States `ok`, `wait`, `hot`, `off`.
- `rain` — seeded matrix rain behind a deck card. Ambient, like scanline.
- `dock` — the form that adds a remote system.
- `answer` — assistant text in a well with a cyan rule, Markdown rendered.
- `chip` — small outline reference button under an answer.
- `asked` — the used mark on a cell (`data-used`).
- `gone` — a deck lost longer than the page's limit. Folds to a dim row at the end, unfolds when back.

## Flow

- `flow` — events from sources through hubs to sinks, drawn live.
- `lane` — one of two horizontal paths through the stage. Lane 1 on top, lane 2 below.
- `node` — a card on the stage: name, state chip, rate, last value.
- `tall-card` — a node of both lanes. Both lanes run through it.
- `source`, `hub`, `queue`, `sink` — node kinds.
- `edge` — a line between nodes. Solid when it carried an event in the last 10 s, dashed when idle.
- `particle` — one dot per event, rate limited to 30 per second.
- `edge-table` — rate, p50 latency, last time per edge.
- `event-log` — newest first, one line per event.

## Tiles

- `tile-deck` — many live items as tiles, in collapsible groups.
- `status-dot` — the small round state mark: up, wait, lost, off (ring).
- `tile-size` — normal, mini, minimal. The size for all groups wins.
- `idle` — the source is not running. Not failed.
- `sparkline` — the rate of the last 60 frames in a tile. The only motion on the deck.
- `use-case-spec` — one JSON file per use case that drives the flow and the tile.

## Navigation and roll

- `drop-down` — a button with a list. Group first, item second. D-pad and keyboard friendly.
- `ten-foot` — sizes and focus for a TV seen from the sofa.
- `roll` — a catalog that scrolls by itself and holds on the featured items.
- `featured` — the first cards of a roll, with a green frame.
- `sticky-counters` — the big numbers in the header that stay in view during a roll.
