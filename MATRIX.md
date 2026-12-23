# Matrix deck

A matrix deck shows many remote systems on one page. Each system is a **deck card**. Each card has a **matrix** of probe cells. The reference page is MCP Matrix Deck, a separate private app. The sample is `pages/matrix.html`.

Colors, type and the short rule table are in `DESIGN.md` (section "Matrix deck"). This file explains the modes and how to build a page.

## 1. Parts of a card

```
┌ KUBE-A ─────────────────────────── LINK ┐   header: name (.pi-call) + state word (.pi-sub)
│ URL    https://kube-a.example/mcp │   facts (.pi-kvs): first two always stay visible
│ TLS    trust this CA                     │
│ TOOLS  12 of 12        AGE 4 s · fresh   │
│ ┌──────────┐┌──────────┐┌──────────┐┌──  │   matrix (.pi-matrix) of cells (.pi-cell)
│ │identity   ││health·ASKED││services  ││    │   cell: name / state word + time / short result
│ │OK · 22 ms ││OK · 41 ms  ││OK · 30 ms││    │
│ └──────────┘└──────────┘└──────────┘└──  │
│ { raw result of the pressed cell }       │   detail (.pi-raw), one cell at a time
│ ▌ Markdown answer … tools: [services.list]│   answer (.pi-answer) with chips (.pi-chip)
│                        [SWEEP] [UNDOCK]  │   actions (.pi-row-actions, .pi-btn)
└──────────────────────────────────────────┘   behind it: seeded rain (canvas.pi-rain)
```

## 2. Card modes

A card is in one of six modes. The page link in the header (`.pi-link`) describes the deck server, not the cards. One lost card never sets the page link to lost.

| Mode | Card attributes | Header word | What shows | Alarm | Retry |
|---|---|---|---|---|---|
| **Up** | `data-state="up"` | LINK | Everything | none | every sweep (deck: 60 s) |
| **Sweep** | (unchanged) | SWEEP, in `--warn` | Everything | none | a request is in flight |
| **Lost** | `data-state="lost"`, `data-lost-since` | LINK LOST · since hh:mm | Everything; hot top rule; rain turns `--hot` | **once**, when it becomes lost | every sweep |
| **Lost, slow** | as Lost; lost longer than the slow limit (deck: 5 min) | LINK LOST · since hh:mm | Everything; AGE says "retry every 5 min" | none | only every slow limit |
| **Gone** | as Lost + `data-gone`; lost longer than the gone limit (deck: 30 min) | GONE · since hh:mm | Dim row at the end of the grid: header, first two facts, actions | none | only every slow limit |
| **Back** | `data-state="up"`; `data-lost-since` and `data-gone` removed | LINK | Everything again (unfolds) | one note: "back after N min" (`ok`) | every sweep |

The modes in one line:

```
Up ──no answer──▶ Lost ──5 min──▶ Lost, slow ──30 min──▶ Gone
 ▲                  │                 │                    │
 └──────── answer again (Back: one note, card unfolds) ◀───┘
```

Why: Dev and QA systems come and go. A dead system must not alarm every minute, must not slow the page, and must not take space from the live ones. It must come back by itself, without someone docking it again.

### Timing rules (`js/gone.js`)

`js/gone.js` owns the timing and the card attributes. The page owns the words and the alarms. One file, so every page behaves the same.

| Function | Use |
|---|---|
| `piGone.due(card, now, opts)` | Before an automatic sweep. `false` means: skip this card now (it is in slow retry). A sweep the user starts by hand ignores it. |
| `piGone.result(card, ok, now, opts)` | After each sweep, with `ok` = the system answered. Sets the attributes and returns `{ event, since, gone, lostMs }`. `event` is `"lost"` (alarm now), `"back"` (show the note), or `null`. |
| `opts` | `{ slowMs, goneMs }`. Defaults: 5 min and 30 min. The slow limit is never longer than the gone limit. |

Rules the code keeps:

1. The first failure alarms. The next failures do not.
2. Lost up to the slow limit: retried on every sweep.
3. Lost longer than the slow limit: retried only when the slow limit has passed since the last try.
4. Gone when lost **longer** than the gone limit (equal is not yet gone). Because of rule 3, the fold happens at the first slow retry after the limit.
5. One answer ends all of it: attributes are cleaned up and the card unfolds.

The state lives in the page. A reload starts the count again, and two viewers do not share it.

## 3. Cell modes

A cell has a **tone** (the color) and a **word** (the meaning). The tone comes from the theme. The word comes from the page and is always printed, because color is never the only signal.

| Tone `data-state` | Color | Use | Words in MCP Matrix Deck |
|---|---|---|---|
| `ok` | `--ok` | The probe answered. | OK · 22 ms |
| `wait` | `--warn` | Not now, try later. | RATE LIMIT |
| `hot` | `--hot` | The probe failed. | ERROR |
| `off` | `--dim` | Not available here. Not a failure. | K8S ONLY (tool needs Kubernetes), NO SCOPE (outside the key's scope), NO DATA (nothing to probe) |

Keep the page's own probe result next to the tone, for example `data-probe="k8s-only"`. The deck maps it to a tone in one table.

**Used mark.** `data-used` on a cell marks the tools the last answer used. The cell gets a cyan inner frame and the word from `--pi-used-word` (default `" · ASKED"`). The mark stays across sweeps until the next answer.

**Detail.** Pressing a cell opens its raw result in `.pi-raw` (pretty JSON when the result is JSON). Pressing it again closes it. One cell is open per card.

## 4. Answer and chips

- `.pi-answer` holds answer text from a remote system. Render it with `js/md.js`: `box.innerHTML = renderMarkdown(text)`.
- `md.js` is safe for untrusted text: it escapes every character first and adds only its own tags. Links are `http(s)` only. It covers paragraphs, line breaks, lists (nested, with continuation lines), tables, code, quotes and rules. No HTML, no images.
- Tables keep words whole and scroll sideways.
- Under the answer, a `small` line holds model, time and one `.pi-chip` per tool used. A failed tool gets `data-kind="hot"`. Pressing a chip opens the matching cell.

## 5. Rain

- `canvas.pi-rain` as the first child of the card, then `piRain(canvas, url)` from `js/rain.js`.
- The seed is the system URL, so each card always has its own pattern.
- Color: `--ok`, or `--hot` while the card is lost. It is hidden when the card is gone.
- It stops when the tab is hidden, and is off when the system asks for less motion.

## 6. Dock form

- `.pi-dock` with `input.pi-field`, `select.pi-field`, `textarea.pi-field` and a `button.pi-btn.pi-go`.
- A secret (an API key) goes to the server and is never shown again. A listing never returns it.

## 7. Build a page

1. Copy `css/pi.css`, `js/theme.js`, `js/rain.js`, `js/md.js`, `js/gone.js` into the project. Do not link to this repo.
2. In the head: `theme-color` meta, `theme.js`, `pi.css`. Load `rain.js`, `md.js`, `gone.js` before the page script.
3. Grid: `<main class="pi-decks">`. Card: `<article class="pi-card" data-state="up">` with the parts of section 1.
4. Sweep loop (shortened from MCP Matrix Deck):

```js
const GONE = { goneMs: 30 * 60000 };
async function sweep(card, auto) {
  if (auto && !piGone.due(card, Date.now(), GONE)) return;   // slow retry
  let data, err;
  try { data = await probe(card); } catch (e) { err = e; }
  const r = piGone.result(card, !err, Date.now(), GONE);      // attributes + event
  if (r.event === "lost") alarm(card, err);                   // once
  if (r.event === "back") note(card, r.lostMs);               // once
  word(card, err ? (r.gone ? "GONE" : "LINK LOST") + " · since " + hhmm(r.since) : "LINK");
  if (!err) render(card, data);
}
// sweep all cards in parallel: a dead system must not delay the others
setInterval(() => Promise.allSettled([...cards].map(c => sweep(c, true))), 60000);
```

5. Keep words in the page language. Set `--pi-used-word` for the used mark.

## 8. Test

| What | How |
|---|---|
| Gone logic | `node js/gone.test.js` |
| Markdown | `node md.test.js` in MCP Matrix Deck (includes attacks: script tags, `javascript:` links, quotes) |
| Gone fold on a live page | open the page with `?gone=0.01` (gone limit 0.6 s) |
| The whole lifecycle | `pages/matrix.html?gone-demo=run`: 1 s = 1 min; lost at T+3, slow retry from T+9, gone at T+38, back at T+43 |
| Screenshots | `scripts/shoot.sh`. For the gone demo use a window taller than the page; the demo scrolls itself into view, and a scrolled headless screenshot comes out empty. |

## 9. Accessibility

- Every state has a word. Color only repeats it.
- Cells and chips are buttons with a visible focus ring. A pressed cell has `aria-pressed="true"`.
- The alert list is `aria-live="polite"`.
- Reduced motion turns off the rain, the blink and the sweep bar.
