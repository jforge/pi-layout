/* PI LAYOUT rain: matrix rain on a card canvas, seeded so one remote system always gets the same pattern.
   piRain(canvas, seedText). Colors come from the theme: --ok, or --hot when the card has data-state="lost".
   Does nothing when the system asks for less motion. Pauses while the tab is hidden. */
(function () {
  var rains = [];
  var last = 0;

  function hash(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function random(seed) {
    return function () {
      seed = (Math.imul(seed ^ (seed >>> 15), 2246822507) + 1) >>> 0;
      return seed / 4294967296;
    };
  }

  window.piRain = function (canvas, seedText) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var rand = random(hash(seedText || ""));
    var glyphs = "01アイウエオカキクケコサシスセソタチツテトナニヌネノΣΔΞ" + (seedText || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
    var speed = 0.4 + rand() * 0.9;
    var density = 0.5 + rand() * 0.5;
    var size = 12;
    var ctx = canvas.getContext("2d");
    var cols = [];
    function fit() {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
      cols = [];
      for (var i = 0; i < Math.ceil(canvas.width / size); i++) {
        cols.push(rand() < density ? -rand() * canvas.height / size : null);
      }
    }
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas);
    rains.push({ canvas: canvas, step: function () {
      var css = getComputedStyle(document.documentElement);
      var card = canvas.closest("[data-state]");
      ctx.fillStyle = css.getPropertyValue("--bg").trim() + "33";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = css.getPropertyValue(card && card.dataset.state === "lost" ? "--hot" : "--ok");
      ctx.font = size + "px ui-monospace, monospace";
      for (var i = 0; i < cols.length; i++) {
        if (cols[i] === null) continue;
        ctx.fillText(glyphs[Math.floor(rand() * glyphs.length)], i * size, cols[i] * size);
        cols[i] = cols[i] * size > canvas.height && rand() > 0.97 ? 0 : cols[i] + speed;
      }
    } });
  };

  function loop(t) {
    if (!document.hidden && t - last > 66) {
      last = t;
      rains = rains.filter(function (r) { return r.canvas.isConnected; });
      rains.forEach(function (r) { r.step(); });
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
