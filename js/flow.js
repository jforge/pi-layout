/* PI LAYOUT flow: two lanes of nodes (sources -> hubs -> sinks), one particle per event, rate limited.
   The page owns the words and the data; this file owns the stage, the motion and the counters.

   piFlow(stage, topo, opts) -> { event(edgeId, ev), state(nodeId, state, text), stop() }
     stage: a .pi-flow element (position: relative). A canvas is added for edges and particles.
     topo:  { lanes: { top: "label", bottom: "label" },
              nodes: [{ id, label, kind: "source"|"hub"|"queue"|"sink", col, lane: "top"|"bottom"|"both", slot }],
              edges: [{ id, label, lane, path: [nodeId, ...] }] }
     ev:    { value: "short text", latencyMs, ts }   state: "up" | "wait" | "lost" (text is the word)
     opts:  { maxPerSec: 30, travelMs: 1400, windowMs: 10000, freshMs: 35000,
              edges: <tbody>, log: <ol>, cap: <p>, total: <b> }   (all optional)
   Pure helpers for tests: piFlow.rate, piFlow.p50, piFlow.bucket. */
(function (root) {
  "use strict";
  var LANE_Y = { top: 0.27, bottom: 0.73 }, SLOT_H = 0.165;

  // events in the last windowMs per second; drops older entries from the array
  function rate(times, now, windowMs) {
    while (times.length && times[0] < now - windowMs) times.shift();
    return times.length / (windowMs / 1000);
  }
  function p50(values) {
    var a = values.slice().sort(function (x, y) { return x - y; });
    return a.length ? a[Math.floor(a.length / 2)] : null;
  }
  // token bucket: take() is true max times per tick(); the page calls tick() once a second
  function bucket(max) {
    var left = max, seen = 0, shown = 0;
    return {
      take: function () { seen++; if (left < 1) return false; left--; shown++; return true; },
      tick: function () { var r = { seen: seen, shown: shown }; left = max; seen = 0; shown = 0; return r; }
    };
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function hhmmss(ts) { return new Date(ts).toTimeString().slice(0, 8); }
  function push(map, key, v, cap) { (map[key] = map[key] || []).push(v); if (map[key].length > cap) map[key].shift(); }

  function piFlow(stage, topo, opts) {
    opts = opts || {};
    var MAX = opts.maxPerSec || 30, TRAVEL = opts.travelMs || 1400, WIN = opts.windowMs || 10000, FRESH = opts.freshMs || 35000;
    var times = {}, lats = {}, last = {}, states = {}, log = [], particles = [], gate = bucket(MAX), lastTick = { seen: 0, shown: 0 };
    var cards = {}, byId = {}, running = true, raf = 0;
    var cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    stage.appendChild(cv);
    var cols = Math.max.apply(null, topo.nodes.map(function (n) { return n.col; })) + 1;

    topo.nodes.forEach(function (n) {
      var el = document.createElement("article");
      el.className = "pi-card pi-node";
      el.dataset.kind = n.kind; el.dataset.lane = n.lane;
      el.style.left = "calc(var(--node-w) / 2 + 1rem + " + (cols > 1 ? n.col / (cols - 1) : 0.5) + " * (100% - var(--node-w) - 2rem))";
      if (n.lane !== "both") {  // nodes of one lane stack around the lane line
        var peers = topo.nodes.filter(function (m) { return m.col === n.col && m.lane === n.lane; }).length;
        el.style.top = ((LANE_Y[n.lane] + ((n.slot || 0) - (peers - 1) / 2) * SLOT_H) * 100) + "%";
      }
      el.innerHTML = '<header><span class="pi-call">' + esc(n.label) + '</span></header><p class="pi-link" data-state="wait">waiting</p>' +
        '<dl class="pi-kvs"><dt>rate</dt><dd class="r">0.0/s</dd><dt>last</dt><dd class="l">—</dd></dl>';
      stage.appendChild(el);
      cards[n.id] = el; byId[n.id] = n;
    });

    function event(edgeId, ev) {
      var e = topo.edges.filter(function (x) { return x.id === edgeId; })[0];
      if (!e || !running) return;
      var now = Date.now(), ts = ev.ts || now;
      push(times, "e/" + e.id, now, 5000); push(times, "all", now, 5000);
      e.path.forEach(function (id) { push(times, "n/" + id, now, 5000); last["n/" + id] = { ts: ts, v: ev.value }; });
      if (ev.latencyMs != null) push(lats, e.id, ev.latencyMs, 50);
      last["e/" + e.id] = ts;
      if (gate.take()) particles.push({ edge: e.id, t0: performance.now() });
      log.unshift({ ts: ts, what: e.label, ms: ev.latencyMs, v: ev.value }); if (log.length > 40) log.pop();
    }
    function state(id, st, text) {
      states[id] = { st: st, text: text };
      log.unshift({ ts: Date.now(), what: (byId[id] ? byId[id].label : id) + " state", v: text, state: true }); if (log.length > 40) log.pop();
    }

    function centre(id, box) {
      var r = cards[id].getBoundingClientRect();
      return [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2];
    }
    // a lane is one line through the tall cards; edges of one lane sit 6 px apart
    function points(e, box, i, n) {
      var off = (i - (n - 1) / 2) * 6, y = LANE_Y[e.lane] * box.height + off;
      return e.path.map(function (id) { var p = centre(id, box); return [p[0], byId[id].lane === "both" ? y : p[1] + off]; });
    }
    function along(pts, f) {
      var lens = [], total = 0, i;
      for (i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); lens.push(l); total += l; }
      var d = f * total;
      for (i = 0; i < lens.length; i++) {
        if (d <= lens[i] || i === lens.length - 1) { var k = lens[i] ? d / lens[i] : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; }
        d -= lens[i];
      }
      return pts[0];
    }
    function css(name) { return getComputedStyle(stage).getPropertyValue(name).trim(); }

    function draw() {
      if (!running) return;
      var box = stage.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      if (cv.width !== Math.round(box.width * dpr) || cv.height !== Math.round(box.height * dpr)) {
        cv.width = Math.round(box.width * dpr); cv.height = Math.round(box.height * dpr);
      }
      var cx = cv.getContext("2d"), nowP = performance.now(), now = Date.now(), pts = {};
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, box.width, box.height);
      var line = css("--line"), dim = css("--dim"), cyan = css("--cyan");
      // lane names sit in the free corners: lane 1 top left, lane 2 bottom left
      cx.font = "12px " + css("--font-data"); cx.fillStyle = dim; cx.textAlign = "left";
      Object.keys(topo.lanes || {}).forEach(function (lane, k) {
        cx.fillText("LANE " + (k + 1) + " · " + topo.lanes[lane], 12, lane === "top" ? 20 : box.height - 10);
      });
      topo.edges.forEach(function (e) {
        var same = topo.edges.filter(function (x) { return x.lane === e.lane; }), p = pts[e.id] = points(e, box, same.indexOf(e), same.length);
        var live = rate(times["e/" + e.id] || [], now, WIN) > 0;
        cx.strokeStyle = live ? dim : line; cx.lineWidth = live ? 1.5 : 1; cx.setLineDash(live ? [] : [4, 4]);
        cx.beginPath(); p.forEach(function (q, k) { k ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1]); }); cx.stroke();
        var a = p[p.length - 2], b = p[p.length - 1], m = along([a, b], 0.75), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        cx.setLineDash([]); cx.beginPath();
        cx.moveTo(m[0], m[1]); cx.lineTo(m[0] - 8 * Math.cos(ang - 0.4), m[1] - 8 * Math.sin(ang - 0.4));
        cx.moveTo(m[0], m[1]); cx.lineTo(m[0] - 8 * Math.cos(ang + 0.4), m[1] - 8 * Math.sin(ang + 0.4)); cx.stroke();
      });
      // reduced motion: no travel, the dot sits at the end of its edge for the travel time
      var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      cx.fillStyle = cyan; cx.shadowColor = cyan; cx.shadowBlur = document.documentElement.dataset.resolved === "light" ? 0 : 8;
      particles = particles.filter(function (p) {
        var f = (nowP - p.t0) / TRAVEL;
        if (f >= 1 || !pts[p.edge]) return false;
        var q = along(pts[p.edge], still ? 1 : f);
        cx.beginPath(); cx.arc(q[0], q[1], 3.2, 0, 6.283); cx.fill();
        return true;
      });
      cx.shadowBlur = 0;
      raf = requestAnimationFrame(draw);
    }

    function render() {
      var now = Date.now();
      topo.nodes.forEach(function (n) {
        var el = cards[n.id], s = states[n.id], l = last["n/" + n.id], chip = el.querySelector(".pi-link");
        if (!s) s = !l ? { st: "wait", text: "waiting" } : now - l.ts < FRESH ? { st: "up", text: "traffic" } : { st: "wait", text: "silent " + Math.round((now - l.ts) / 1000) + " s" };
        chip.dataset.state = s.st; chip.textContent = s.text;
        el.dataset.state = s.st === "lost" ? "lost" : "up";
        el.querySelector(".r").textContent = rate(times["n/" + n.id] || [], now, WIN).toFixed(1) + "/s";
        el.querySelector(".l").textContent = l ? String(l.v).slice(0, 64) : "—";
      });
      if (opts.edges) opts.edges.innerHTML = topo.edges.map(function (e) {
        var r = rate(times["e/" + e.id] || [], now, WIN), p = p50(lats[e.id] || []), t = last["e/" + e.id];
        return '<tr data-state="' + (t && now - t < FRESH ? "fresh" : "stale") + '"><td>' + esc(e.label) + "</td><td>" + r.toFixed(1) + "/s</td><td>" +
          (p == null ? "—" : p + " ms") + "</td><td>" + (t ? hhmmss(t) : "—") + "</td></tr>";
      }).join("");
      if (opts.log) opts.log.innerHTML = log.slice(0, 25).map(function (x) {
        return "<li" + (x.state ? ' data-kind="state"' : "") + "><time>" + hhmmss(x.ts) + "</time> <b>" + esc(x.what) + "</b> " +
          (x.ms != null ? '<span class="pi-sub">' + x.ms + " ms</span> " : "") + esc(String(x.v == null ? "" : x.v).slice(0, 120)) + "</li>";
      }).join("");
      if (opts.total) opts.total.textContent = rate(times.all || [], now, WIN).toFixed(1) + " ev/s";
      if (opts.cap) opts.cap.textContent = lastTick.seen > lastTick.shown
        ? "showing " + lastTick.shown + " of " + lastTick.seen + " ev/s (one particle per event up to " + MAX + "/s)" : "one particle per event";
    }

    var tick = setInterval(function () { lastTick = gate.tick(); }, 1000), paint = setInterval(render, 500);
    raf = requestAnimationFrame(draw);
    render();
    return {
      event: event, state: state,
      stop: function () {
        running = false; cancelAnimationFrame(raf); clearInterval(tick); clearInterval(paint);
        cv.remove(); Object.keys(cards).forEach(function (id) { cards[id].remove(); });
      }
    };
  }

  piFlow.rate = rate; piFlow.p50 = p50; piFlow.bucket = bucket;
  root.piFlow = piFlow;
  if (typeof module !== "undefined") module.exports = piFlow;
})(typeof window !== "undefined" ? window : globalThis);
