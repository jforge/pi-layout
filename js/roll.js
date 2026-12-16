/* PI LAYOUT roll: the page scrolls by itself, holds on the featured items at the top, holds at the end,
   then starts again at the top. Counters stay in view with .pi-roll-hud (sticky).
   piRoll({ speed: 40 px/s, hold: 6000 ms at the top, endHold: 3000 ms, paused: false, button }) -> { pause(on) }
     button: a .pi-btn that toggles Play / Pause (aria-pressed). An arrow key also pauses, so a person can read.
   URL: ?speed=<px/s>, ?hold=<ms>, ?paused=1. Reduced motion starts paused.
   Pure helper for tests: piRoll.step(s, now, dt, max, cfg) moves s = { y, holdUntil } and returns s. */
(function (root) {
  "use strict";
  function step(s, now, dt, max, cfg) {
    if (now < s.holdUntil) return s;
    if (s.y >= max) { s.y = 0; s.holdUntil = now + cfg.hold; return s; }  // back to the featured items
    s.y = Math.min(max, s.y + cfg.speed * dt);
    if (s.y >= max) s.holdUntil = now + cfg.endHold;
    return s;
  }

  function piRoll(o) {
    o = o || {};
    var q = new URLSearchParams(location.search);
    var cfg = {
      speed: Number(q.get("speed")) || o.speed || 40,
      hold: q.has("hold") ? Number(q.get("hold")) : o.hold != null ? o.hold : 6000,
      endHold: o.endHold != null ? o.endHold : 3000
    };
    var paused = q.get("paused") === "1" || !!o.paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var s = { y: 0, holdUntil: performance.now() + cfg.hold }, last = null, btn = o.button;
    function show() { if (btn) { btn.textContent = paused ? "Play" : "Pause"; btn.setAttribute("aria-pressed", String(paused)); } }
    function pause(on) { paused = on; s.y = window.scrollY; show(); }
    if (btn) btn.addEventListener("click", function () { pause(!paused); });
    document.addEventListener("keydown", function (e) { if (/^Arrow|^Page/.test(e.key) && !paused) pause(true); });
    show();
    function frame(now) {
      var dt = last == null ? 0 : (now - last) / 1000; last = now;
      if (!paused) {
        step(s, now, dt, document.documentElement.scrollHeight - innerHeight, cfg);
        window.scrollTo(0, Math.round(s.y));  // whole pixels: sharper text
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { pause: pause };
  }

  piRoll.step = step;
  root.piRoll = piRoll;
  if (typeof module !== "undefined") module.exports = piRoll;
})(typeof window !== "undefined" ? window : globalThis);
