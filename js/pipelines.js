/* PI LAYOUT pipelines: one neutral model for three views. Deck = overview, flow = detail, roll = catalog.
   The model, the spec and the live source hook are in PIPELINES.md. Load js/gone.js first.

   window.piPipelineSource (optional; register it before this file):
     { groups()            -> Promise<[{ id, label }]>,
       pipelines(groupId)  -> Promise<[spec]>,
       frame(focusId)      -> Promise<{ <pipelineId>: { st, r, e: { <edgeId>: rate }, last, events?, nodes? } }>,
       catalog()           -> Promise<[{ code, name, family, level }]>   (optional),
       intervalMs }                                                      (optional, default 5000)
   piPipelines.run({ chip, frames, focus(), onModel(model, mode), onFrame(frame, mode, ms), sample })
     shows the seeded sample until the live source answers, falls back to it when the link is lost,
     and writes the chip (rule: piGone.feed, timing: piGone.result and piGone.due).
   Pure helpers for tests: KINDS, kind, neutral, validate, tileOf, topoOf, deckGroups, merge, inUse, sample. */
(function (root) {
  "use strict";
  var G = root.piGone || require("./gone.js");
  var KINDS = ["source", "connector", "hub", "queue", "sink"], LANES = ["top", "bottom", "both"], STATES = ["live", "wait", "down", "idle"];
  var OLD_KINDS = { producer: "source", receiver: "sink", broker: "hub" };   // older words, still read
  var OLD_KEYS = { service: "id", cluster: "group", proto: "tag" };

  function kind(word) { return OLD_KINDS[word] || word; }

  // A copy with the neutral words: old keys renamed, old node kinds mapped, product-only keys dropped.
  function neutral(spec) {
    var s = {};
    Object.keys(spec).forEach(function (k) { if (k !== "scheme" && k !== "image") s[OLD_KEYS[k] && !(OLD_KEYS[k] in spec) ? OLD_KEYS[k] : k] = spec[k]; });
    s.nodes = (s.nodes || []).map(function (n) { var m = Object.assign({}, n); m.kind = kind(n.kind); return m; });
    return s;
  }

  // Error texts for one spec; an empty list means valid. A live source is a trust boundary: invalid specs are dropped.
  function validate(s) {
    var err = [], ids = {};
    if (!s || typeof s !== "object") return ["not an object"];
    ["id", "title", "group"].forEach(function (k) { if (typeof s[k] !== "string" || !s[k]) err.push(k + " missing"); });
    if (!s.lanes || typeof s.lanes.top !== "string") err.push("lanes.top missing");
    if (!Array.isArray(s.nodes) || s.nodes.length < 2) err.push("nodes: at least 2");
    (s.nodes || []).forEach(function (n, i) {
      if (!n || !n.id) { err.push("node " + i + ": id missing"); return; }
      if (ids[n.id]) err.push("node " + n.id + ": id twice");
      ids[n.id] = true;
      if (KINDS.indexOf(kind(n.kind)) < 0) err.push("node " + n.id + ": kind " + n.kind);
      if (!(n.col >= 0 && n.col % 1 === 0)) err.push("node " + n.id + ": col");
      if (n.lane != null && LANES.indexOf(n.lane) < 0) err.push("node " + n.id + ": lane " + n.lane);
    });
    if (!Array.isArray(s.edges) || !s.edges.length) err.push("edges: at least 1");
    var eids = {};
    (s.edges || []).forEach(function (e, i) {
      if (!e || !e.id) { err.push("edge " + i + ": id missing"); return; }
      if (eids[e.id]) err.push("edge " + e.id + ": id twice");
      eids[e.id] = true;
      if (e.lane !== "top" && e.lane !== "bottom") err.push("edge " + e.id + ": lane " + e.lane);
      if (!Array.isArray(e.path) || e.path.length < 2) err.push("edge " + e.id + ": path of at least 2 nodes");
      else e.path.forEach(function (id) { if (!ids[id]) err.push("edge " + e.id + ": unknown node " + id); });
    });
    return err;
  }

  function split(title) { var i = title.indexOf(" · "); return i < 0 ? [title, ""] : [title.slice(0, i), title.slice(i + 3)]; }
  function byId(nodes) { var m = {}; nodes.forEach(function (n) { m[n.id] = n; }); return m; }

  // One deck tile: the chain is the path of the first top edge.
  function tileOf(s) {
    var t = split(s.title), nodes = byId(s.nodes), main = s.edges.filter(function (e) { return e.lane === "top"; })[0] || s.edges[0];
    return { id: s.id, title: t[0], sub: t[1], tag: s.tag || "", href: "flow.html?pipeline=" + encodeURIComponent(s.id),
      chain: main.path.map(function (id) { return { label: nodes[id].label, kind: kind(nodes[id].kind) }; }),
      edges: s.edges.map(function (e) { return { id: e.id, label: e.label || e.id, back: e.lane === "bottom" }; }) };
  }
  // The flow stage (js/flow.js) of one pipeline.
  function topoOf(s) {
    return { lanes: s.lanes, edges: s.edges.map(function (e) { return { id: e.id, label: e.label || e.id, lane: e.lane, path: e.path }; }),
      nodes: s.nodes.map(function (n) { return { id: n.id, label: n.label || n.id, kind: kind(n.kind), col: n.col, lane: n.lane || "top", slot: n.slot || 0 }; }) };
  }
  // Deck groups (js/deck.js) in source order; a group without pipelines is left out.
  function deckGroups(m) {
    return m.groups.map(function (g) {
      return { id: g.id, label: g.label || g.id, items: m.pipelines.filter(function (p) { return p.group === g.id; }).map(tileOf) };
    }).filter(function (g) { return g.items.length; });
  }
  // One deck frame: every pipeline of the model gets an entry. Missing = idle. Unknown ids are dropped.
  function merge(pipelines, frame) {
    var out = {};
    frame = frame || {};
    pipelines.forEach(function (p) {
      var f = frame[p.id] || {}, r = Number(f.r) > 0 ? Number(f.r) : 0;
      out[p.id] = { st: STATES.indexOf(f.st) >= 0 ? f.st : r > 0 ? "live" : "idle", r: r, e: f.e || {}, last: f.last ? String(f.last) : "" };
    });
    return out;
  }
  // Catalog items that a node uses (node.part), first; each with the titles of the pipelines that use it.
  function inUse(m) {
    var used = {};
    m.pipelines.forEach(function (p) { p.nodes.forEach(function (n) { if (n.part) (used[n.part] = used[n.part] || []).push(split(p.title)[0]); }); });
    return {
      used: m.catalog.filter(function (c) { return used[c.code]; }).map(function (c) { return Object.assign({ by: used[c.code] }, c); }),
      rest: m.catalog.filter(function (c) { return !used[c.code]; })
    };
  }

  // ---------- seeded sample source: same model, same picture every load ----------
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
  function hhmmss(t) { return new Date(t).toTimeString().slice(0, 8); }

  // sources -> bridge (both lanes) -> hub or queue (both lanes) -> two sinks
  function detail(id, group, title, tag, lanes, top, bottom, sinks, rate, hubKind, unit, part) {
    var nodes = [], edges = [];
    top.forEach(function (n, i) { nodes.push({ id: "t" + i, label: n, kind: "source", col: 0, lane: "top", slot: i }); });
    bottom.forEach(function (n, i) { nodes.push({ id: "b" + i, label: n, kind: "source", col: 0, lane: "bottom", slot: i }); });
    nodes.push({ id: "bridge", label: "Bridge", kind: "connector", col: 1, lane: "both", part: part });
    nodes.push({ id: "hub", label: hubKind === "queue" ? "Queue" : "Hub", kind: hubKind, col: 2, lane: "both" });
    nodes.push({ id: "st", label: sinks[0], kind: "sink", col: 3, lane: "top" });
    nodes.push({ id: "sb", label: sinks[1], kind: "sink", col: 3, lane: "bottom" });
    top.forEach(function (n, i) { edges.push({ id: "et" + i, label: n + " → " + sinks[0], lane: "top", path: ["t" + i, "bridge", "hub", "st"] }); });
    bottom.forEach(function (n, i) { edges.push({ id: "eb" + i, label: n + " → " + sinks[1], lane: "bottom", path: ["b" + i, "bridge", "hub", "sb"] }); });
    return { id: id, group: group, title: title, tag: tag, lanes: { top: lanes[0], bottom: lanes[1] }, nodes: nodes, edges: edges, demo: { rate: rate, unit: unit } };
  }

  function sample(seed) {
    var rnd = rng(seed || 11);
    var groups = [{ id: "plant", label: "Plant" }, { id: "building", label: "Building" }, { id: "lab", label: "Lab" }];
    var specs = [
      detail("orders", "plant", "P1 · Line orders", "stream", ["orders", "counts"], ["Order desk"], ["Line controller"], ["Line display", "Planning"], 4, "hub", "pcs", "mes-100"),
      detail("burst", "plant", "P2 · Burst", "stream", ["fast", "slow"], ["Fast sensor"], ["Slow sensor"], ["Archive", "Dashboard"], 40, "hub", "mV", "mes-101"),
      detail("climate", "building", "B1 · Climate", "poll", ["rooms", "windows"], ["Room 1", "Room 2"], ["Window sensors"], ["Building control", "Alarm desk"], 3, "hub", "°C", "mes-102"),
      detail("valves", "building", "B2 · Valves", "queue", ["setpoints", "read-back"], ["Planner"], ["Valve 1", "Valve 2"], ["Valves", "Planner view"], 2, "queue", "%", "mes-103"),
      detail("results", "lab", "L1 · Results", "queue", ["orders", "results"], ["Order system"], ["Analyzer A", "Analyzer B"], ["Analyzers", "Lab view"], 3, "queue", "mmol/l", "mes-100"),
      detail("samples", "lab", "L2 · Samples", "file", ["arrivals", "storage"], ["Front desk"], ["Fridge"], ["Tracking", "Store view"], 1.5, "hub", "°C", "mes-101")
    ];
    var state = {};
    specs.forEach(function (s) { state[s.id] = { st: "live" }; });
    var NAMES = ["Line", "Dock", "Press", "Oven", "Gate", "Pump", "Crane", "Belt", "Scale", "Valve"];
    for (var g = 0; g < 12; g++) {
      groups.push({ id: "g" + g, label: "Group " + (g + 1) });
      for (var i = 0; i < 5; i++) {
        var id = "g" + g + "i" + i, n = NAMES[(g + i) % 10] + " " + (g + 1) + "." + (i + 1);
        specs.push({ id: id, group: "g" + g, title: "T" + (g + 1) + "." + (i + 1) + " · " + n + " events", tag: ["queue", "stream", "file", "poll"][(g + i) % 4],
          lanes: { top: "events → viewer", bottom: "ack → source" },
          nodes: [{ id: "src", label: n, kind: "source", col: 0, lane: "both" }, { id: "queue", label: "Queue", kind: "queue", col: 1, lane: "top" },
                  { id: "con", label: "Connector", kind: "connector", col: 2, lane: "both" }, { id: "hub", label: "Hub", kind: "hub", col: 3, lane: "both" },
                  { id: "sink", label: "Viewer", kind: "sink", col: 4, lane: "top" }],
          edges: [{ id: "in", label: n.toLowerCase() + " → viewer", lane: "top", path: ["src", "queue", "con", "hub", "sink"] },
                  { id: "ack", label: "hub → " + n.toLowerCase() + " ack", lane: "bottom", path: ["hub", "con", "src"] }],
          demo: { rate: 0.2 + rnd() * 3, unit: "", back: 0.25 } });
        // groups 9 to 12 idle (source not running); a few down, a few silent, the rest live
        state[id] = { st: g >= 8 ? "idle" : rnd() < 0.08 ? "down" : rnd() < 0.15 ? "wait" : "live" };
      }
    }
    // the catalog: seeded names in families; the first four are used by the detail pipelines (node.part)
    var crnd = rng(7), PARTS = ["al", "bor", "cen", "dor", "el", "fen", "gar", "hal", "ion", "jor", "kel", "lum", "mar", "nor", "or", "pex", "quin", "ros", "sil", "tor"];
    var catalog = [];
    ["messaging", "sensors", "network", "storage", "files", "display", "tools", "archive"].forEach(function (f, k) {
      for (var i = 0, n = 34 - k * 3; i < n; i++) {
        var w = PARTS[Math.floor(crnd() * 20)] + PARTS[Math.floor(crnd() * 20)];
        catalog.push({ code: f.slice(0, 3) + "-" + (100 + i), name: w[0].toUpperCase() + w.slice(1), family: f,
          level: crnd() < 0.5 ? "ready" : crnd() < 0.7 ? "basic" : "preview" });
      }
    });

    var acc = {}, seq = 0, flick = {};
    function tick(focus, ms) {
      var dt = (ms || 1000) / 1000, out = {}, now = Date.now();
      specs.forEach(function (s) {
        var st = state[s.id].st, e = {}, r = 0, f = { st: st, e: e };
        s.edges.forEach(function (ed) {
          var v = st === "live" ? s.demo.rate * (ed.lane === "bottom" ? s.demo.back || 1 : 1) * (0.6 + rnd() * 0.8) : 0;
          e[ed.id] = v; r += v;
        });
        f.r = r;
        f.last = r ? hhmmss(now) + " · " + s.edges[0].id + " · {\"v\":" + (rnd() * 100).toFixed(1) + "}" : "";
        if (s.id === focus) {
          f.events = []; f.nodes = {};
          s.edges.forEach(function (ed) {
            var k = s.id + "/" + ed.id;
            for (acc[k] = (acc[k] || 0) + e[ed.id] * dt; acc[k] >= 1; acc[k]--)
              f.events.push({ edge: ed.id, value: "#" + (++seq) + " · " + (rnd() * 100).toFixed(1) + (s.demo.unit ? " " + s.demo.unit : ""), latencyMs: Math.round(8 + rnd() * 30) });
          });
          var tall = s.nodes.filter(function (n) { return n.kind === "connector"; })[0];
          if (flick[s.id]) { f.nodes[flick[s.id]] = { st: "up", text: "connected" }; flick[s.id] = null; }
          else if (tall && rnd() < 0.04) { f.nodes[tall.id] = { st: "wait", text: "reconnecting" }; flick[s.id] = tall.id; }
        }
        out[s.id] = f;
      });
      return out;
    }
    function p(v) { return Promise.resolve(v); }
    return {
      intervalMs: 1000, specs: specs, tick: tick,
      groups: function () { return p(groups.slice()); },
      pipelines: function (gid) { return p(specs.filter(function (s) { return s.group === gid; })); },
      frame: function (focus) { return p(tick(focus, 1000)); },
      catalog: function () { return p(catalog.slice()); }
    };
  }

  // ---------- the feed: live source, fallback to the sample, chip ----------
  function localTime(t) { return hhmmss(t); }
  function load(src) {
    return src.groups().then(function (gs) {
      if (!Array.isArray(gs)) throw new Error("groups: not a list");
      return Promise.all(gs.map(function (g) { return src.pipelines(g.id); })).then(function (lists) {
        var ps = [];
        lists.forEach(function (l) {
          (l || []).forEach(function (raw) {
            var s = neutral(raw), err = validate(s);
            if (s.status && s.status !== "done") return;        // only done pipelines are shown
            if (err.length) { if (root.console) console.warn("pipelines: spec " + s.id + " dropped: " + err.join("; ")); return; }
            ps.push(s);
          });
        });
        if (!ps.length) throw new Error("no valid pipeline");
        return (src.catalog ? src.catalog() : Promise.resolve([])).then(function (cat) { return { groups: gs, pipelines: ps, catalog: cat || [] }; });
      });
    });
  }

  function run(o) {
    var src = root.piPipelineSource || null, smp = o.sample || sample(), chip = o.chip, frames = o.frames !== false;
    var focus = o.focus || function () { return null; };
    var mode = G.feed(!!src, null, null, localTime), models = { sample: null, live: null }, shown = null, polls = 0, busy = false;
    function paint() { if (chip) { chip.textContent = mode.word; chip.dataset.state = mode.state; } }
    function show() {
      var m = mode.live ? models.live : models.sample, sig = m && JSON.stringify([mode.live, m]);
      if (m && sig !== shown) { shown = sig; if (o.onModel) o.onModel(m, mode); }
    }
    paint();
    load(smp).then(function (m) {
      models.sample = m; show();
      function next() { if (!mode.live && o.onFrame) smp.frame(focus()).then(function (f) { o.onFrame(f, mode, smp.intervalMs); }); }
      if (frames) { next(); setInterval(next, smp.intervalMs); }   // the first frame at once: no empty stage on load
    });
    if (!src) return { mode: function () { return mode; } };
    var ms = src.intervalMs || 5000;
    function poll(first) {
      if (busy || (!first && !G.due(chip, Date.now()))) return;
      busy = true;
      var model = polls++ % 12 === 0 || !models.live ? load(src) : Promise.resolve(models.live);   // the list on the first poll, then every 12th
      model.then(function (m) {
        models.live = m;
        return frames ? src.frame(focus()) : null;
      }).then(function (f) { done(true, f); }, function (e) { done(false, null, e); });
    }
    function done(ok, f, e) {
      busy = false;
      var g = G.result(chip, ok, Date.now());
      if (!ok && g.event === "lost" && root.console) console.warn("pipelines: live source lost", e && e.message);
      mode = G.feed(true, ok, g, localTime);
      paint(); show();
      if (ok && f && o.onFrame) o.onFrame(f, mode, ms);
    }
    poll(true);
    setInterval(poll, ms);
    return { mode: function () { return mode; } };
  }

  var api = { KINDS: KINDS, kind: kind, neutral: neutral, validate: validate, tileOf: tileOf, topoOf: topoOf, deckGroups: deckGroups,
    merge: merge, inUse: inUse, sample: sample, run: run };
  root.piPipelines = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
