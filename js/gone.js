/* PI LAYOUT gone logic for volatile systems (Dev, QA): a card whose system stops answering alarms once,
   is retried less often, folds when gone, and unfolds by itself when the system answers again.
   The page owns the words and the alarms; this file owns the timing and the card attributes:
   data-state ("up" | "lost"), data-lost-since (ms), data-last-try (ms), data-gone (present when gone).

   piGone.due(card, now, opts)        -> false while a long-lost card waits for its slow retry
   piGone.result(card, ok, now, opts) -> { event: "lost" | "back" | null, since, gone, lostMs }
   opts: { slowMs: 5 min, goneMs: 30 min } (defaults; slow retry starts after slowMs lost)
   piGone.feed(hasSource, ok, g, fmt)  -> { live, state, word }: which picture a page with a live source shows, and its chip */
(function (root) {
  var MIN = 60000;
  function cfg(opts) {
    var goneMs = (opts && opts.goneMs) || 30 * MIN;
    return { goneMs: goneMs, slowMs: Math.min((opts && opts.slowMs) || 5 * MIN, goneMs) };
  }

  // presence, not truthiness: a clock may start at 0 (demos, tests)
  var lostSince = function (card) { return card.dataset.lostSince === undefined ? null : Number(card.dataset.lostSince); };

  function due(card, now, opts) {
    var c = cfg(opts), since = lostSince(card);
    if (since === null || now - since <= c.slowMs) return true;
    return now - Number(card.dataset.lastTry || 0) >= c.slowMs;
  }

  function result(card, ok, now, opts) {
    var c = cfg(opts), since = lostSince(card);
    card.dataset.lastTry = now;
    if (ok) {
      delete card.dataset.lostSince;
      card.removeAttribute("data-gone");
      card.dataset.state = "up";
      return { event: since === null ? null : "back", since: since, gone: false, lostMs: since === null ? 0 : now - since };
    }
    var first = since === null;
    if (first) { since = now; card.dataset.lostSince = now; }
    var gone = now - since > c.goneMs;
    card.toggleAttribute("data-gone", gone);
    card.dataset.state = "lost";
    return { event: first ? "lost" : null, since: since, gone: gone, lostMs: now - since };
  }

  // hasSource: a live source is registered. ok: the last poll answered (null before the first try).
  // g: the last result(). fmt: time to text. Used by the star map and the pipeline pages.
  function feed(hasSource, ok, g, fmt) {
    if (!hasSource) return { live: false, state: "up", word: "SAMPLE" };
    if (ok === null) return { live: false, state: "wait", word: "CONNECTING · SAMPLE" };
    if (ok) return { live: true, state: "up", word: "LIVE" };
    return { live: false, state: "lost", word: "LIVE · LINK " + (g && g.gone ? "GONE" : "LOST") + " since " + fmt(g ? g.since : 0) + " · SAMPLE" };
  }

  var api = { due: due, result: result, feed: feed };
  root.piGone = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
