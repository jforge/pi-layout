/* PI LAYOUT star map: a role model for an MQTT broker cluster (and the single node).
   Part 1 (this IIFE, no DOM): the neutral data model, a seeded, deterministic simulation, and merge() for live polls.
   A live source (window.piStarmapSource, see STARMAP.md "Live source") fills the same plain objects. Self-test: node js/starmap.test.js

   cluster  { id, name, env, endpoint, hint, tick, nodes[], links[], clients[], groups[], retained, events[] }
   node     { name, state: "ready" | "not-ready" | "down" | "left", msgIn, msgOut }   rates per second
   link     { from, to, reaches }   one row per node view: "from" says whether it reaches "to".
                                    A down node gives no rows: nobody can ask it.
   client   { id, node, state: "online" | "offline" | "unknown", qos: 0 | 1 | 2 | null, queue,
              offlineSince (ms or null), flash: "connect" | "reconnect" | null, flashTick, rate }
   group    { name, filter, members: [client id] }   $share/<name>/<filter>
   event    { t (ms), kind, text } */
(function (root) {
  "use strict";
  var TICK_MS = 2000;                              // one tick = one poll = 2 s of sample time
  var T0 = Date.UTC(2026, 0, 1, 12, 0, 0);         // fixed sample clock, so the same seed gives the same times
  var SCENES = ["steady", "node-down", "netsplit", "rejoin", "churn", "leave"];
  var CLUSTERS = [
    { id: "single", name: "Bench", env: "LOCAL", nodes: 1, hint: "docker · 127.0.0.1", endpoint: "http://127.0.0.1:8888", clients: 14, groups: 2 },
    { id: "c3", name: "Lab", env: "LAB", nodes: 3, hint: "kind · lab", endpoint: "http://broker.lab.example:8888", clients: 30, groups: 3 },
    { id: "c5", name: "Plant", env: "STAGING", nodes: 5, hint: "EKS · staging", endpoint: "https://broker.staging.example:8888", clients: 50, groups: 5 }
  ];
  var FILTERS = ["plant/+/temp", "plant/+/state", "plant/+/alarm", "plant/+/count", "plant/#"];
  var GROUPS = ["archiver", "alarms", "quality", "scoring", "bridge"];

  function rng(seed) {                             // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function create(id, scene, seed) {
    var def = CLUSTERS.filter(function (d) { return d.id === id; })[0] || CLUSTERS[2];
    scene = SCENES.indexOf(scene) >= 0 ? scene : "steady";
    var r = rng(hash(def.id + ":" + scene + ":" + (seed || 1)));
    var c = { id: def.id, name: def.name, env: def.env, endpoint: def.endpoint, hint: def.hint, scene: scene,
      tick: 0, target: def.clients, nodes: [], links: [], clients: [], groups: [], retained: 30 + Math.floor(r() * 40), events: [], rand: r, serial: 0 };
    for (var i = 0; i < def.nodes; i++) c.nodes.push({ name: "n-" + i, state: "ready", msgIn: 0, msgOut: 0 });
    for (var g = 0; g < def.groups; g++) c.groups.push({ name: GROUPS[g], filter: FILTERS[g], members: [] });
    var workers = def.groups * 3;
    for (var k = 0; k < def.clients; k++) {
      var node = c.nodes[k % def.nodes].name, cl;
      if (k < workers) {                            // shared group members, spread over the nodes
        var grp = c.groups[k % def.groups];
        cl = client(grp.name + "-" + grp.members.length, node, 1 + (k % 2), r);
        grp.members.push(cl.id);
      } else if (k % 3 === 0) cl = client("dashboard-" + pad(k), node, k % 9 === 0 ? 2 : 0, r);
      else cl = client("sensor-" + pad(k), node, null, r);
      cl.flash = null;
      c.clients.push(cl);
    }
    meshAll(c);
    if (scene === "rejoin" && c.nodes.length > 1) split(c, false);
    rates(c);
    return c;
  }
  function client(id, node, qos, r) {
    return { id: id, node: node, state: "online", qos: qos, queue: 0, offlineSince: null, flash: "connect", flashTick: 0,
      rate: qos === null ? 0.5 + Math.round(r() * 25) / 10 : 0 };
  }

  function live(c) { return c.nodes.filter(function (n) { return n.state === "ready" || n.state === "not-ready"; }); }
  function node(c, name) { return c.nodes.filter(function (n) { return n.name === name; })[0]; }
  function now(c) { return T0 + c.tick * TICK_MS; }
  function log(c, kind, text) { c.events.push({ t: now(c), kind: kind, text: text }); if (c.events.length > 60) c.events.shift(); }

  // Each live node reports a view of every member that has not left.
  function meshAll(c) {
    var members = c.nodes.filter(function (n) { return n.state !== "left"; });
    c.links = [];
    live(c).forEach(function (a) {
      members.forEach(function (b) { if (a !== b) c.links.push({ from: a.name, to: b.name, reaches: b.state !== "down" }); });
    });
  }
  function reaches(c, a, b) {
    for (var i = 0; i < c.links.length; i++) if (c.links[i].from === a && c.links[i].to === b) return c.links[i].reaches;
    return false;                                   // no row: that node gave no view
  }
  function setReach(c, a, b, v) { c.links.forEach(function (l) { if (l.from === a && l.to === b) l.reaches = v; }); }
  function linkState(c, a, b) {
    var ab = reaches(c, a, b), ba = reaches(c, b, a);
    return ab && ba ? "both" : ab || ba ? "one-sided" : "broken";
  }
  function sides(c) { var h = Math.ceil(c.nodes.length / 2); return [c.nodes.slice(0, h), c.nodes.slice(h)]; }
  // A netsplit: no view crosses the two sides. The broker marks the cluster not ready while a member is unreachable.
  function split(c, log_) {
    var s = sides(c);
    s[0].forEach(function (a) { s[1].forEach(function (b) { setReach(c, a.name, b.name, false); setReach(c, b.name, a.name, false); }); });
    c.nodes.forEach(function (n) { if (n.state === "ready") n.state = "not-ready"; });
    if (log_) log(c, "split", "netsplit: " + names(s[0]) + " | " + names(s[1]) + " · both sides keep their clients");
  }
  function worker(c, cl) { return c.groups.some(function (g) { return g.members.indexOf(cl.id) >= 0; }); }
  function names(list) { return list.map(function (n) { return n.name; }).join(", "); }

  function health(c) {
    var up = live(c);
    if (!up.length) return "DOWN";
    var seen = {}, stack = [up[0].name];
    seen[up[0].name] = 1;
    while (stack.length) {
      var a = stack.pop();
      up.forEach(function (b) { if (!seen[b.name] && linkState(c, a, b.name) !== "broken") { seen[b.name] = 1; stack.push(b.name); } });
    }
    if (Object.keys(seen).length < up.length) return "SPLIT";
    var bad = c.nodes.some(function (n) { return n.state === "down" || n.state === "not-ready"; });
    for (var i = 0; i < up.length && !bad; i++) for (var j = i + 1; j < up.length; j++) if (linkState(c, up[i].name, up[j].name) !== "both") bad = true;
    return bad ? "DEGRADED" : "READY";
  }

  function flash(c, cl, kind) { cl.flash = kind; cl.flashTick = c.tick; }
  function move(c, cl, to, why) {
    var from = cl.node;
    cl.node = to; cl.state = "online"; cl.queue = 0; cl.offlineSince = null; flash(c, cl, "reconnect");
    log(c, "move", cl.id + " " + why + " · " + from + " → " + to);
  }

  function script(c) {
    var t = c.tick, n = c.nodes, victim = n[n.length - 1];
    if (c.scene === "node-down" && t === 3) {
      victim.state = "down";
      meshAll(c);
      log(c, "node-down", victim.name + " stops answering · its clients are unknown");
      n.slice(0, -1).forEach(function (a) { log(c, "link", a.name + " no longer reaches " + victim.name); });
      c.clients.forEach(function (cl) { if (cl.node === victim.name) { cl.state = "unknown"; cl.flash = null; } });
    }
    if (c.scene === "node-down" && (t === 5 || t === 6)) {
      var up = live(c), lost = c.clients.filter(function (cl) { return cl.node === victim.name; });
      if (up.length) lost.slice(0, t === 5 ? Math.ceil(lost.length / 2) : lost.length).forEach(function (cl, i) {
        move(c, cl, up[i % up.length].name, "reconnects");
      });
    }
    if (c.scene === "netsplit" && n.length > 1) {
      var s = sides(c);
      if (t === 2) {                                 // one node notices first: its view is gone, the other side still sees it
        s[1].forEach(function (b) { setReach(c, s[0][0].name, b.name, false); });
        s[0][0].state = "not-ready";
        log(c, "link", s[0][0].name + " no longer reaches " + names(s[1]) + " · the other side still reaches it (one-sided)");
      }
      if (t === 3) split(c, true);
    }
    if (c.scene === "rejoin" && n.length > 1) {
      var r = sides(c);
      if (t === 3) {
        r[0].forEach(function (a) { r[1].forEach(function (b) { setReach(c, a.name, b.name, true); }); });
        log(c, "link", names(r[0]) + " reach " + names(r[1]) + " again · the other side not yet (one-sided)");
      }
      if (t === 4) {
        meshAll(c);
        n.forEach(function (x) { x.state = "ready"; });
        log(c, "healed", "the partition healed · all nodes ready");
      }
    }
    if (c.scene === "leave" && n.length > 1) {
      if (t === 3) {
        c.leaving = victim.name;
        log(c, "leave", victim.name + " leaves the cluster · its listeners stop, its clients reconnect elsewhere");
        var others = n.slice(0, -1);
        c.clients.filter(function (cl) { return cl.node === victim.name; }).forEach(function (cl, i) { move(c, cl, others[i % others.length].name, "migrates"); });
      }
      if (t === 5) { victim.state = "left"; meshAll(c); log(c, "node-left", victim.name + " left · it is no longer a member"); }
      if (t === 15) { c.nodes.pop(); log(c, "info", victim.name + " removed from the map"); }
    }
  }

  function churn(c) {
    var r = c.rand, p = c.scene === "churn" ? 0.12 : 0.03, up = live(c).filter(function (n) { return n.name !== c.leaving; });
    c.clients.slice().forEach(function (cl) {
      var x = r();
      if (cl.state === "online" && x < p && !worker(c, cl)) {
        if (cl.qos === null) { if (x > p / 3) return; c.clients.splice(c.clients.indexOf(cl), 1); log(c, "gone", cl.id + " disconnects · clean session, nothing kept"); }
        else { cl.state = "offline"; cl.offlineSince = now(c); cl.flash = null; log(c, "offline", cl.id + " goes offline · session and queue kept"); }
      } else if (cl.state === "offline") {
        if (cl.qos > 0) cl.queue += 1 + Math.floor(r() * 4);
        if (x < p * 3 && up.length) {
          var to = up[Math.floor(r() * up.length)].name, q = cl.queue;
          if (to !== cl.node) move(c, cl, to, "reconnects after " + Math.round((now(c) - cl.offlineSince) / 1000) + " s offline, queue " + q);
          else { cl.state = "online"; cl.queue = 0; cl.offlineSince = null; flash(c, cl, "reconnect"); log(c, "reconnect", cl.id + " reconnects on " + to + " · queue " + q + " delivered"); }
        } else if (now(c) - cl.offlineSince > 40 * TICK_MS) {
          c.clients.splice(c.clients.indexOf(cl), 1); log(c, "expired", cl.id + " session expired after offline time limit");
        }
      }
    });
    if (up.length && c.clients.length < c.target && r() < 0.5) {   // new publishers keep the count near the start
      var id = "sensor-" + (100 + c.serial++), cl = client(id, up[Math.floor(r() * up.length)].name, null, r);
      cl.flashTick = c.tick + 1;
      c.clients.push(cl);
      log(c, "connect", id + " connects on " + cl.node);
    }
    if (r() < 0.3) c.retained++;
  }

  // Rates come from the clients; a node only forwards what reaches it.
  function rates(c) {
    var by = {};
    c.nodes.forEach(function (n) { by[n.name] = { pub: 0, subs: 0 }; });
    c.clients.forEach(function (cl) {
      if (cl.state !== "online" || !by[cl.node]) return;
      if (cl.qos === null) by[cl.node].pub += cl.rate; else by[cl.node].subs++;
    });
    c.nodes.forEach(function (n) {
      var ok = n.state === "ready" || n.state === "not-ready";
      n.msgIn = ok ? Math.round(by[n.name].pub * 10) / 10 : 0;
      var seen = ok ? by[n.name].pub : 0;
      if (ok) c.nodes.forEach(function (o) { if (o !== n && reaches(c, n.name, o.name) && reaches(c, o.name, n.name)) seen += by[o.name].pub; });
      n.msgOut = ok ? Math.round(seen * 0.4 * by[n.name].subs) / 10 : 0;
    });
  }

  function step(c) {
    c.tick++;
    script(c);
    churn(c);
    rates(c);
    return c;
  }

  function facts(c) {
    var count = function (s) { return c.clients.filter(function (cl) { return cl.state === s; }).length; };
    var sum = function (f) { return c.nodes.reduce(function (a, n) { return a + f(n); }, 0); };
    var subs = c.clients.filter(function (cl) { return cl.qos !== null; }).length;
    return {
      nodes: c.nodes.filter(function (n) { return n.state !== "left"; }).length,
      ready: c.nodes.filter(function (n) { return n.state === "ready"; }).length,
      online: count("online"), offline: count("offline"), unknown: count("unknown"),
      subscriptions: subs, groups: c.groups.length, retained: c.retained,
      queued: c.clients.reduce(function (a, cl) { return a + cl.queue; }, 0),
      msgIn: Math.round(sum(function (n) { return n.msgIn; }) * 10) / 10,
      msgOut: Math.round(sum(function (n) { return n.msgOut; }) * 10) / 10,
      health: health(c)
    };
  }

  // ---------- live source (optional) ----------
  // A live poll returns { nodes, links, clients?, groups?, retained? }. Without clients it is a light poll:
  // nodes and links change, the rest is kept from the last poll. merge() fills defaults, keeps offlineSince,
  // sets the flashes and writes the events by diffing two polls. prev is null on the first poll: no events.
  function merge(prev, next, def, t) {
    var c = { id: def.id, name: def.name || def.id, env: def.env || "LIVE", endpoint: def.endpoint || "", hint: def.hint || "",
      scene: "live", tick: prev ? prev.tick + 1 : 0, events: prev ? prev.events.slice() : [], error: null,
      retained: next.retained != null ? next.retained : prev ? prev.retained : 0 };
    var ev = function (kind, text) { if (prev) c.events.push({ t: t, kind: kind, text: text }); };
    c.nodes = (next.nodes || []).map(function (n) { return { name: n.name, state: n.state || "ready", msgIn: n.msgIn || 0, msgOut: n.msgOut || 0 }; });
    c.links = (next.links || []).map(function (l) { return { from: l.from, to: l.to, reaches: !!l.reaches }; });
    var old = {};
    if (prev) prev.nodes.forEach(function (n) { old[n.name] = n; });
    c.nodes.forEach(function (n) {
      var o = old[n.name];
      if (!o) ev("node-new", n.name + " is a member now");
      else if (o.state !== n.state) ev(n.state === "down" ? "node-down" : n.state === "left" ? "node-left" : "node",
        n.name + " " + o.state.replace("-", " ") + " → " + n.state.replace("-", " ") + (n.state === "down" ? " · its clients are unknown" : ""));
      delete old[n.name];
    });
    Object.keys(old).forEach(function (k) { ev("node-left", k + " is no longer listed"); });
    if (prev) c.links.forEach(function (l) {
      var pn = node(prev, l.from);
      if (pn && pn.state !== "down" && reaches(prev, l.from, l.to) !== l.reaches) ev("link", l.from + (l.reaches ? " reaches " : " no longer reaches ") + l.to);
    });
    c.detail = !!next.clients;                      // client events need two detail polls in a row
    if (!next.clients) { c.clients = prev ? prev.clients : []; c.groups = prev ? prev.groups : []; }
    else {
      var was = {}, base = prev && prev.detail;
      if (prev) prev.clients.forEach(function (x) { was[x.id] = x; });
      c.clients = next.clients.map(function (x) {
        var q = was[x.id], p = base ? q : null, cl = { id: x.id, node: x.node, state: x.state || "online", qos: x.qos == null ? null : x.qos, queue: x.queue || 0,
          offlineSince: null, flash: null, flashTick: c.tick };
        if (cl.state === "offline") cl.offlineSince = x.offlineSince || (q && q.offlineSince) || t;
        if (!p) { if (base) { cl.flash = "connect"; ev("connect", cl.id + " connects on " + cl.node); } }
        else if (cl.state === "online" && p.state !== "online") {
          cl.flash = "reconnect";
          ev(p.node !== cl.node ? "move" : "reconnect", cl.id + " reconnects" + (p.node !== cl.node ? " · " + p.node + " → " + cl.node : " on " + cl.node));
        } else if (cl.state === "online" && p.node !== cl.node) { cl.flash = "reconnect"; ev("move", cl.id + " moves · " + p.node + " → " + cl.node); }
        else if (cl.state === "offline" && p.state !== "offline") ev("offline", cl.id + " goes offline · session and queue kept");
        delete was[x.id];
        return cl;
      });
      if (base) Object.keys(was).forEach(function (k) { ev("gone", k + " has no session any more"); });
      c.groups = (next.groups || []).map(function (g) { return { name: g.name, filter: g.filter || "", members: (g.members || []).slice() }; });
    }
    if (c.events.length > 60) c.events.splice(0, c.events.length - 60);
    return c;
  }

  // The fallback rule and the chip words are shared with the pipeline pages: js/gone.js (piGone.feed).
  var feed = (root.piGone || require("./gone.js")).feed;

  var api = { rng: rng, TICK_MS: TICK_MS, T0: T0, SCENES: SCENES, CLUSTERS: CLUSTERS, create: create, step: step,
    health: health, linkState: linkState, reaches: reaches, live: live, facts: facts, merge: merge, feed: feed };
  root.piStarmap = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);

/* Part 2: the page. Canvas map, cluster switcher, sidebar (facts, detail, legend), event ticker. */
(function () {
  "use strict";
  if (typeof document === "undefined" || !document.getElementById("map")) return;
  var S = window.piStarmap;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]; }); };
  var two = function (n) { return n < 10 ? "0" + n : n; };
  var localTime = function (t) { var d = new Date(t); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join(":"); };
  var hhmmss = function (t) {                       // sample times are on the fixed UTC sample clock, live times are local
    if (mode.live) return localTime(t);
    var d = new Date(t); return [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()].map(two).join(":");
  };
  var q = new URLSearchParams(location.search);
  var seed = parseInt(q.get("seed"), 10) || 1;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var HEALTH_KIND = { READY: "ok", DEGRADED: "warn", SPLIT: "alarm", DOWN: "alarm" };

  var sims = {}, wanted = q.get("cluster"), curId = wanted, selected = null;
  if (!S.CLUSTERS.some(function (d) { return d.id === curId; })) curId = "c5";
  S.CLUSTERS.forEach(function (d) { sims[d.id] = S.create(d.id, d.id === curId ? q.get("scene") : "steady", seed); });
  var skip = Math.min(200, parseInt(q.get("tick"), 10) || 0);   // ?tick=N: jump to that poll (screenshots, tests)
  for (var i = 0; i < skip; i++) S.CLUSTERS.forEach(function (d) { S.step(sims[d.id]); });

  // Live source: optional. Without one, or while it does not answer, the page shows the simulation and says so.
  var src = window.piStarmapSource || null, chip = $("feed");
  var mode = S.feed(!!src, null, null, localTime), liveDefs = [], models = {}, errs = {};
  var defs = function () { return mode.live ? liveDefs : S.CLUSTERS; };
  var cur = function () { return (mode.live ? models : sims)[curId]; };
  function liveCur() {                             // the live cluster to show: the current one, the asked one, or the first
    var ok = liveDefs.filter(function (d) { return !d.error; }), has = function (id) { return ok.some(function (d) { return d.id === id; }); };
    return has(curId) ? curId : has(wanted) ? wanted : ok[0].id;
  }
  function pickCur() {
    if (mode.live) curId = liveCur();
    else if (!sims[curId]) curId = sims[wanted] ? wanted : "c5";
  }

  // ---------- colors ----------
  var C = {};
  function colors() {
    var cs = getComputedStyle(document.documentElement);
    ["--bg", "--fg", "--dim", "--line", "--cyan", "--ok", "--warn", "--hot", "--hw-light-blue", "--hw-green", "--hw-orange", "--hw-white", "--hw-blue"].forEach(function (k) { C[k] = cs.getPropertyValue(k).trim(); });
    C.light = document.documentElement.dataset.resolved === "light";
    C.q = C.light ? ["#0b5f99", "#0b6b3e", "#a04400"] : [C["--hw-light-blue"], C["--hw-green"], C["--hw-orange"]];
  }
  function alpha(hex, a) {
    var h = hex.replace("#", "");
    if (h.length === 3) h = h.split("").map(function (x) { return x + x; }).join("");
    var n = parseInt(h.slice(0, 6), 16);
    return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")";
  }

  // ---------- switcher ----------
  function renderSwitcher() {
    var envs = [], list = defs(), pool = mode.live ? models : sims;
    list.forEach(function (d) { if (envs.indexOf(d.env) < 0) envs.push(d.env); });
    $("switcher").innerHTML = envs.map(function (env) {
      return "<li><span class='sm-env'>" + esc(env) + "</span>" + list.filter(function (d) { return d.env === env; }).map(function (d) {
        var c = pool[d.id], bad = d.error || (mode.live && errs[d.id]) || (!c && "WAIT");
        var f = bad ? null : S.facts(c), word = bad ? String(bad).toUpperCase() : f.health;
        return "<button type='button' class='sm-cluster' data-id='" + esc(d.id) + "' data-health='" + esc(bad ? "NONE" : f.health) + "' aria-pressed='" + (d.id === curId) + "'" + (d.error ? " disabled" : "") + ">" +
          "<b>" + esc(d.name || d.id) + "</b><span class='pi-chip sm-count'>" + (f ? f.nodes + (f.nodes === 1 ? " node" : " nodes") : "-") + "</span>" +
          "<i>" + esc(word) + "</i><small>" + esc(d.hint || "") + "</small></button>";
      }).join("") + "</li>";
    }).join("");
    $("c-count").textContent = list.length + (mode.live ? " · live" : " · sample");
  }
  $("switcher").addEventListener("click", function (e) {
    var b = e.target.closest("[data-id]");
    if (!b || b.dataset.id === curId) return;
    curId = wanted = b.dataset.id; selected = null; vis.clear(); particles = [];
    var u = new URL(location.href); u.searchParams.set("cluster", curId); history.replaceState(null, "", u);
    redraw();
    if (mode.live) pollLive(true);                  // the new cluster needs its detail poll now
  });
  $("scenes").addEventListener("click", function (e) {
    var b = e.target.closest("[data-scene]");
    if (!b) return;
    sims[curId] = S.create(curId, b.dataset.scene, seed); selected = null; vis.clear(); particles = [];
    var u = new URL(location.href); u.searchParams.set("scene", b.dataset.scene); u.searchParams.delete("tick"); history.replaceState(null, "", u);
    redraw();
  });

  // ---------- sidebar ----------
  function kvs(rows) { return rows.map(function (r) { return "<dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd>"; }).join(""); }
  function renderFacts() {
    var c = cur(), f = S.facts(c);
    $("c-name").textContent = c.name.toUpperCase();
    $("c-health").textContent = f.health;
    $("c-health").className = "pi-sub sm-health-" + f.health.toLowerCase();
    $("c-facts").innerHTML = kvs([
      ["ENDPOINT", c.endpoint], ["ENV", c.env + " · " + c.hint],
      ["NODES", f.nodes + " · ready " + f.ready],
      ["CLIENTS", f.online + " online · " + f.offline + " offline" + (f.unknown ? " · " + f.unknown + " unknown" : "")],
      ["SUBSCRIBERS", f.subscriptions + " · " + f.groups + " shared groups"],
      ["RETAINED", f.retained], ["QUEUED", f.queued],
      ["MSG IN / OUT", f.msgIn + " / " + f.msgOut + " per s"],
      ["POLL", "#" + c.tick + " · " + (mode.live ? localTime(c.polledAt) + " · live" : hhmmss(S.T0 + c.tick * S.TICK_MS) + " · sample")]
    ]);
    $("banners").innerHTML = alerts(c, f).map(function (a) { return "<p class='pi-alert' data-kind='" + a[0] + "'>" + esc(a[1]) + "</p>"; }).join("");
  }
  function alerts(c, f) {
    var out = [];
    c.nodes.forEach(function (n) {
      if (n.state === "down") out.push(["alarm", "NODE DOWN " + n.name + " · no answer · its clients are unknown until they reconnect"]);
      if (n.state === "left") out.push(["info", "NODE LEFT " + n.name + " · it is no longer a member"]);
    });
    if (f.health === "SPLIT") out.push(["alarm", "NETSPLIT · the nodes form more than one group · each side keeps its own clients"]);
    else if (c.nodes.some(function (n) { return n.state === "not-ready"; })) out.push(["warn", "CLUSTER NOT READY · a member is not reachable from every node"]);
    return out;
  }

  function shapeSvg(qos) {
    var col = "var(--sm-q" + qos + ")";
    if (qos === 0) return "<circle r='5' fill='" + col + "'/>";
    if (qos === 1) return "<polygon points='0,-6 6,0 0,6 -6,0' fill='" + col + "'/>";
    return "<polygon points='0,-6 6,5 -6,5' fill='" + col + "'/>";
  }
  function icon(inner, wide) { return "<svg viewBox='" + (wide ? "-13 -9 26 18" : "-9 -9 18 18") + "' aria-hidden='true'>" + inner + "</svg>"; }
  function hexPts(r) { var p = []; for (var k = 0; k < 6; k++) { var a = Math.PI / 3 * k + Math.PI / 6; p.push((r * Math.cos(a)).toFixed(1) + "," + (r * Math.sin(a)).toFixed(1)); } return p.join(" "); }
  function legend() {
    var row = function (svg, label) { return svg + "<span>" + label + "</span>"; };
    $("legend").innerHTML =
      "<h3>QOS OF A SUBSCRIPTION · shape and color</h3>" +
      row(icon(shapeSvg(0)), "QoS 0 · at most once · circle") +
      row(icon(shapeSvg(1)), "QoS 1 · at least once · diamond") +
      row(icon(shapeSvg(2)), "QoS 2 · exactly once · triangle") +
      row(icon("<rect x='-3.5' y='-3.5' width='7' height='7' fill='var(--dim)'/>"), "no subscription · publisher · square") +
      "<h3>CLIENT STATE</h3>" +
      row(icon("<circle r='5' fill='var(--sm-q0)'/>"), "online · solid") +
      row(icon("<circle r='5' fill='none' stroke='var(--dim)' stroke-dasharray='2 2'/>"), "offline · dashed ghost · session and queue kept · offline since") +
      row(icon("<circle r='7' fill='var(--warn)' opacity='.3'/><circle r='3' fill='none' stroke='var(--dim)'/>"), "queue · halo grows with the queue size") +
      row(icon("<circle r='6' fill='none' stroke='var(--warn)'/><text y='3' font-size='8' text-anchor='middle' fill='var(--warn)'>?</text>"), "unknown · its node does not answer") +
      row(icon("<circle r='7' fill='none' stroke='var(--ok)'/><circle r='3' fill='var(--ok)'/>"), "connect · green ring, once") +
      row(icon("<circle r='7' fill='none' stroke='var(--cyan)' stroke-dasharray='4 2'/><circle r='3' fill='var(--cyan)'/>"), "reconnect · dashed cyan ring, once") +
      "<h3>NODE STATE · word under the node</h3>" +
      row(icon("<polygon points='" + hexPts(7) + "' fill='none' stroke='var(--ok)' stroke-width='1.5'/>"), "READY · solid green") +
      row(icon("<polygon points='" + hexPts(7) + "' fill='none' stroke='var(--warn)' stroke-width='1.5'/><circle r='2' fill='var(--warn)'/>"), "NOT READY · yellow, a peer is missing") +
      row(icon("<polygon points='" + hexPts(7) + "' fill='none' stroke='var(--hot)' stroke-dasharray='2 2' stroke-width='1.5'/><path d='M-3 -3 L3 3 M3 -3 L-3 3' stroke='var(--hot)'/>"), "DOWN · red dashed with a cross") +
      row(icon("<polygon points='" + hexPts(7) + "' fill='none' stroke='var(--dim)' stroke-dasharray='1 3'/>"), "LEFT · dim dotted · no longer a member") +
      "<h3>LINK · each node's own view</h3>" +
      row(icon("<line x1='-12' x2='12' stroke='var(--cyan)' stroke-width='1.5'/>", 1), "both reach each other · solid") +
      row(icon("<line x1='-12' x2='12' stroke='var(--warn)' stroke-dasharray='6 3' stroke-width='1.5'/><path d='M8 -3 L12 0 L8 3' fill='none' stroke='var(--warn)'/>", 1), "one-sided · dashed · arrow from the side that still reaches") +
      row(icon("<line x1='-12' x2='12' stroke='var(--hot)' stroke-dasharray='2 3' stroke-width='1.5'/><path d='M-2 -3 L2 3 M2 -3 L-2 3' stroke='var(--hot)'/>", 1), "broken · dotted red with a cross") +
      "<h3>OTHER</h3>" +
      row(icon("<path d='M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z' fill='var(--cyan)'/>"), "shared group $share/&lt;group&gt;/&lt;filter&gt; · lines to its members") +
      row(icon("<circle cx='-6' r='1.6' fill='var(--fg)'/><circle cx='0' r='1.6' fill='var(--fg)' opacity='.6'/><circle cx='6' r='1.6' fill='var(--fg)' opacity='.3'/>", 1), "particles · message rate in and out of a node (off with reduced motion)") +
      row(icon("<circle r='7' fill='var(--warn)' opacity='.3'/><polygon points='" + hexPts(4) + "' fill='none' stroke='var(--ok)'/>"), "halo around a node · messages queued on it");
  }

  function showDetail() {
    var c = cur(), box = $("detail");
    if (!selected) { box.innerHTML = "<p class='pi-sub'>Select a node or a shared group on the map. Arrow keys move, Enter opens.</p>"; return; }
    if (selected.type === "node") {
      var n = c.nodes.filter(function (x) { return x.name === selected.key; })[0];
      if (!n) { selected = null; return showDetail(); }
      var peers = c.nodes.filter(function (o) { return o !== n && o.state !== "left"; });
      var mine = c.clients.filter(function (cl) { return cl.node === n.name; });
      box.innerHTML = "<p class='pi-id'>NODE " + esc(n.name) + "</p><dl class='pi-kvs'>" + kvs([
        ["STATE", n.state.toUpperCase().replace("-", " ")], ["MSG IN / OUT", n.msgIn + " / " + n.msgOut + " per s"],
        ["CLIENTS", mine.filter(function (x) { return x.state === "online"; }).length + " online · " + mine.filter(function (x) { return x.state === "offline"; }).length + " offline" + (n.state === "down" ? " · " + mine.length + " unknown" : "")],
        ["QUEUED", mine.reduce(function (a, x) { return a + x.queue; }, 0)], ["RETAINED", n.state === "down" ? "unknown" : c.retained + " · same on every node"]
      ]) + "</dl>" +
      (peers.length ? "<p class='pi-sub'>ITS VIEW OF THE PEERS</p><ul class='sm-peers'>" + peers.map(function (o) {
        var mineV = n.state === "down" ? "no view" : S.reaches(c, n.name, o.name) ? "reaches" : "MISSES";
        var theirs = o.state === "down" ? "no view" : S.reaches(c, o.name, n.name) ? "reaches it" : "MISSES it";
        return "<li>" + esc(o.name) + " · " + mineV + " · " + esc(o.name) + " " + theirs + " · <b>" + S.linkState(c, n.name, o.name).toUpperCase() + "</b></li>";
      }).join("") + "</ul>" : "<p class='pi-sub'>Single node: no peers, no mesh.</p>") +
      "<p class='pi-sub'>CLIENTS · Enter opens one</p><div class='sm-clients'>" + mine.slice(0, 16).map(clientBtn).join("") +
      (mine.length > 16 ? "<span class='pi-sub'>+ " + (mine.length - 16) + " more</span>" : "") + "</div>";
    } else if (selected.type === "group") {
      var g = c.groups.filter(function (x) { return x.name === selected.key; })[0];
      var mem = c.clients.filter(function (cl) { return g.members.indexOf(cl.id) >= 0; });
      box.innerHTML = "<p class='pi-id'>SHARED $share/" + esc(g.name) + "/" + esc(g.filter) + "</p><dl class='pi-kvs'>" +
        kvs([["MEMBERS", mem.length + " · on " + mem.map(function (x) { return x.node; }).filter(function (v, k, a) { return a.indexOf(v) === k; }).length + " nodes"]]) +
        "</dl><div class='sm-clients'>" + mem.map(clientBtn).join("") + "</div>";
    } else {
      var cl = c.clients.filter(function (x) { return x.id === selected.key; })[0];
      if (!cl) { box.innerHTML = "<p class='pi-bad'>" + esc(selected.key) + " has no session any more.</p>"; return; }
      var grp = c.groups.filter(function (x) { return x.members.indexOf(cl.id) >= 0; })[0];
      box.innerHTML = "<p class='pi-id'>CLIENT " + esc(cl.id) + "</p><dl class='pi-kvs'>" + kvs([
        ["STATE", cl.state.toUpperCase() + (cl.state === "offline" ? " · since " + hhmmss(cl.offlineSince) : cl.state === "unknown" ? " · its node does not answer" : "")],
        ["NODE", cl.node], ["QOS", cl.qos === null ? "no subscription (publisher)" : "QoS " + cl.qos], ["QUEUE", cl.queue],
        ["SUBSCRIPTION", grp ? "$share/" + grp.name + "/" + grp.filter : cl.qos === null ? "-" : mode.live ? "QoS " + cl.qos + " (highest)" : "plant/#"]
      ].concat(mode.live ? [] : [["MOUNTPOINT", "(default, empty)"]])) + "</dl><button type='button' class='pi-btn' data-node='" + esc(cl.node) + "'>BACK TO " + esc(cl.node.toUpperCase()) + "</button>";
    }
  }
  function clientBtn(cl) {
    return "<button type='button' class='pi-chip sm-client' data-client='" + esc(cl.id) + "' data-state='" + cl.state + "'>" +
      "<svg viewBox='-9 -9 18 18' aria-hidden='true'>" + (cl.qos === null ? "<rect x='-3.5' y='-3.5' width='7' height='7' fill='var(--dim)'/>" : shapeSvg(cl.qos)) + "</svg>" +
      esc(cl.id) + (cl.state === "online" ? "" : " · " + cl.state) + "</button>";
  }
  $("detail").addEventListener("click", function (e) {
    var b = e.target.closest("[data-client],[data-node]");
    if (!b) return;
    selected = b.dataset.client ? { type: "client", key: b.dataset.client } : { type: "node", key: b.dataset.node };
    showDetail();
    var first = $("detail").querySelector("button");
    if (first) first.focus();
  });

  function renderTicker() {
    $("ticker").innerHTML = cur().events.slice(-14).reverse().map(function (e) {
      return "<li data-kind='" + esc(e.kind) + "'><time>" + hhmmss(e.t) + "</time><b>" + esc(e.kind.toUpperCase()) + "</b>" + esc(e.text) + "</li>";
    }).join("") || "<li><b>QUIET</b>no change since the first poll</li>";
  }

  // ---------- map ----------
  var canvas = $("map"), ctx = canvas.getContext("2d"), W = 0, H = 0, DPR = 1;
  var vis = new Map(), particles = [], scene = { links: [], cx: 0, cy: 0, m: 0 };
  function fit() {
    DPR = window.devicePixelRatio || 1;
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    layout();
  }
  function upsert(key, type, data, tx, ty) {
    var v = vis.get(key);
    if (!v) { v = { key: key, type: type, x: tx, y: ty }; vis.set(key, v); }
    v.data = data; v.tx = tx; v.ty = ty; v.live = true;
    return v;
  }
  function layout() {
    var c = cur();
    if (!W) return;
    var m = Math.min(W, H), cx = W / 2, cy = H / 2, one = c.nodes.length === 1, pos = {};
    scene = { cx: cx, cy: cy, m: m, one: one, links: [] };
    vis.forEach(function (v) { v.live = false; });
    c.nodes.forEach(function (n, k) {
      var a = -Math.PI / 2 + k * 2 * Math.PI / c.nodes.length, R = one ? 0 : m * 0.32;
      pos[n.name] = { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), a: a };
      upsert("node:" + n.name, "node", n, pos[n.name].x, pos[n.name].y);
    });
    c.groups.forEach(function (g, k) {
      var a = -Math.PI / 2 + (k + 0.5) * 2 * Math.PI / c.groups.length, R = one ? m * 0.38 : m * 0.13;
      upsert("group:" + g.name, "group", g, cx + R * Math.cos(a), cy + R * Math.sin(a));
    });
    var by = {};
    c.clients.forEach(function (cl) { (by[cl.node] = by[cl.node] || []).push(cl); });
    Object.keys(by).forEach(function (nn) {
      var p = pos[nn] || { x: cx, y: cy, a: 0 }, list = by[nn], R0 = one ? m * 0.2 : m * 0.085;
      list.forEach(function (cl, k) {
        var ring = one ? 0 : Math.floor(k / 14), inRing = one ? list.length : Math.min(14, list.length - ring * 14);
        var a = (p.a || 0) + (one ? k : k % 14 + 0.5 * ring) * 2 * Math.PI / Math.max(inRing, 1);   // one node: one orbit, any count
        upsert("client:" + cl.id, "client", cl, p.x + (R0 + ring * 14) * Math.cos(a), p.y + (R0 + ring * 14) * Math.sin(a));
      });
    });
    vis.forEach(function (v, k) { if (!v.live) vis.delete(k); });
    var members = c.nodes.filter(function (n) { return n.state !== "left"; });
    for (var a = 0; a < members.length; a++) for (var b = a + 1; b < members.length; b++) {
      var A = members[a].name, B = members[b].name;
      scene.links.push({ a: A, b: B, state: S.linkState(c, A, B), ab: S.reaches(c, A, B) });
    }
    renderHotspots();
  }

  // Focusable hotspots over the canvas: nodes and groups are D-pad stops; clients are reached from the detail panel.
  function renderHotspots() {
    var box = $("hotspots");
    box.innerHTML = "";
    vis.forEach(function (v) {
      if (v.type === "client") return;
      var b = document.createElement("button"), r = v.type === "node" ? 30 : 16, d = v.data;
      b.type = "button"; b.className = "sm-hot"; b.dataset.key = v.key;
      b.style.left = (v.tx - r) + "px"; b.style.top = (v.ty - r) + "px"; b.style.width = b.style.height = 2 * r + "px";
      b.setAttribute("aria-label", v.type === "node" ? "Node " + d.name + ", " + d.state.replace("-", " ") : "Shared group " + d.name + ", filter " + d.filter);
      if (selected && selected.key === d.name && selected.type === v.type) b.setAttribute("aria-pressed", "true");
      b.onclick = function (e) {
        selected = { type: v.type, key: d.name }; showDetail(); renderHotspots();
        var first = e.detail === 0 && $("detail").querySelector("button");   // keyboard or remote: go on into the detail
        if (first) { first.focus({ preventScroll: true }); first.scrollIntoView({ block: "nearest" }); }
      };
      box.appendChild(b);
    });
  }

  function shape(qos, x, y, r, fill, stroke, dash) {
    ctx.beginPath();
    if (qos === 1) { ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r * 1.25, y); ctx.lineTo(x, y + r * 1.25); ctx.lineTo(x - r * 1.25, y); ctx.closePath(); }
    else if (qos === 2) { ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r * 1.2, y + r); ctx.lineTo(x - r * 1.2, y + r); ctx.closePath(); }
    else if (qos === 0) ctx.arc(x, y, r, 0, 2 * Math.PI);
    else ctx.rect(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5);
    ctx.setLineDash(dash ? [2, 2] : []);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
    ctx.setLineDash([]);
  }
  function hex(x, y, r, rot) { ctx.beginPath(); for (var k = 0; k < 6; k++) { var a = rot + Math.PI / 3 * k; ctx[k ? "lineTo" : "moveTo"](x + r * Math.cos(a), y + r * Math.sin(a)); } ctx.closePath(); }
  function text(s, x, y, color, size, align) { ctx.fillStyle = color; ctx.font = (size || 11) + "px ui-monospace, Menlo, monospace"; ctx.textAlign = align || "center"; ctx.fillText(s, x, y); }
  function glow(x, y, r, color, a) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, alpha(color, a)); g.addColorStop(1, alpha(color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
  }
  function cross(x, y, s, color) { ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke(); }
  var NODE_COLOR = { ready: "--ok", "not-ready": "--warn", down: "--hot", left: "--dim" };

  var stars = [], sr = S.rng(seed);
  for (var s = 0; s < 140; s++) stars.push([sr(), sr(), sr()]);

  function spawn(dt) {
    if (reduced) return;
    var c = cur();
    c.nodes.forEach(function (n) {
      var nv = vis.get("node:" + n.name);
      if (!nv || (n.state !== "ready" && n.state !== "not-ready")) return;
      var mine = []; vis.forEach(function (v) { if (v.type === "client" && v.data.node === n.name && v.data.state === "online") mine.push(v); });
      var pubs = mine.filter(function (v) { return v.data.qos === null; }), subs = mine.filter(function (v) { return v.data.qos !== null; });
      var perS = function (x) { return Math.min(30, 3 * Math.log2(1 + x)); };
      if (pubs.length && Math.random() < perS(n.msgIn) * dt) particles.push({ from: pubs[Math.floor(Math.random() * pubs.length)], to: nv, t0: performance.now(), dur: 900, c: C["--fg"] });
      if (subs.length && Math.random() < perS(n.msgOut) * dt) { var t = subs[Math.floor(Math.random() * subs.length)]; particles.push({ from: nv, to: t, t0: performance.now(), dur: 900, c: C.q[t.data.qos] }); }
    });
    scene.links.forEach(function (l) {
      if (l.state === "both" && Math.random() < 0.8 * dt) {
        var a = vis.get("node:" + l.a), b = vis.get("node:" + l.b);
        if (!a || !b) return;
        if (Math.random() < 0.5) { var x = a; a = b; b = x; }
        particles.push({ from: a, to: b, t0: performance.now(), dur: 1400, c: C["--cyan"] });
      }
    });
    if (particles.length > 500) particles.splice(0, particles.length - 500);
  }

  var lastFrame = 0, tickAt = 0, hover = null;
  function frame(now) {
    var dt = Math.min(0.1, (now - (lastFrame || now)) / 1000), c = cur(), m = scene.m, cx = scene.cx, cy = scene.cy;
    lastFrame = now;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    stars.forEach(function (st) { ctx.fillStyle = alpha(C["--fg"], 0.06 + 0.2 * st[2]); ctx.fillRect(st[0] * W, st[1] * H, 1.2, 1.2); });
    var k = reduced ? 1 : 1 - Math.pow(0.002, dt), spin = reduced ? 0 : now / 7000;
    vis.forEach(function (v) { v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; });
    spawn(dt);

    if (scene.one) {
      [0.2, 0.38].forEach(function (f, i) { ctx.strokeStyle = alpha(C["--cyan"], 0.14); ctx.setLineDash(i ? [2, 6] : []); ctx.beginPath(); ctx.arc(cx, cy, m * f, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]); });
    }
    // links
    scene.links.forEach(function (l) {
      var a = vis.get("node:" + l.a), b = vis.get("node:" + l.b);
      if (!a || !b) return;
      var col = l.state === "both" ? alpha(C["--cyan"], 0.55) : l.state === "one-sided" ? C["--warn"] : C["--hot"];
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.setLineDash(l.state === "both" ? [] : l.state === "one-sided" ? [8, 4] : [2, 4]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (l.state === "broken") cross(mx, my, 4, C["--hot"]);
      if (l.state === "one-sided") {                 // arrow from the side that still reaches toward the one it reaches
        var f = l.ab ? a : b, t = l.ab ? b : a, ang = Math.atan2(t.y - f.y, t.x - f.x);
        ctx.fillStyle = C["--warn"]; ctx.beginPath(); ctx.moveTo(mx + 7 * Math.cos(ang), my + 7 * Math.sin(ang));
        ctx.lineTo(mx + 6 * Math.cos(ang + 2.5), my + 6 * Math.sin(ang + 2.5)); ctx.lineTo(mx + 6 * Math.cos(ang - 2.5), my + 6 * Math.sin(ang - 2.5)); ctx.fill();
      }
    });
    // group lines
    vis.forEach(function (v) {
      if (v.type !== "group") return;
      v.data.members.forEach(function (id) {
        var cv = vis.get("client:" + id);
        if (!cv) return;
        ctx.strokeStyle = alpha(cv.data.qos === null ? C["--dim"] : C.q[cv.data.qos], 0.35); ctx.lineWidth = 1;
        ctx.setLineDash(cv.data.state === "online" ? [] : [2, 3]);
        ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(cv.x, cv.y); ctx.stroke(); ctx.setLineDash([]);
      });
    });
    // nodes
    vis.forEach(function (v) {
      if (v.type !== "node") return;
      var n = v.data, key = NODE_COLOR[n.state], col = C[key], R = (scene.one ? 34 : 24) + 2.5 * Math.log2(1 + n.msgIn + n.msgOut);
      var queued = c.clients.reduce(function (a, cl) { return a + (cl.node === n.name ? cl.queue : 0); }, 0);
      if (n.state !== "left") glow(v.x, v.y, R * 2.4 + Math.min(50, 4 * Math.sqrt(queued)), queued ? C["--warn"] : col, C.light ? 0.16 : 0.26);
      hex(v.x, v.y, R, spin); ctx.fillStyle = alpha(C["--bg"], 0.88); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(n.state === "down" ? [5, 4] : n.state === "left" ? [1, 4] : []); ctx.stroke(); ctx.setLineDash([]);
      if (n.state === "down") cross(v.x, v.y - 16, 5, col);
      hex(v.x, v.y, R * 0.6, -spin * 1.6); ctx.strokeStyle = alpha(col, 0.45); ctx.lineWidth = 1; ctx.stroke();
      text(n.name.toUpperCase(), v.x, v.y - 1, C["--fg"], 11);
      text(n.msgIn + "↓ " + n.msgOut + "↑", v.x, v.y + 12, C["--dim"], 9);
      var mine = c.clients.filter(function (cl) { return cl.node === n.name; });
      var on = mine.filter(function (cl) { return cl.state === "online"; }).length, off = mine.filter(function (cl) { return cl.state === "offline"; }).length;
      var ux = 0, uy = 1, dl = Math.hypot(v.x - cx, v.y - cy);
      if (!scene.one && dl > 1) { ux = (v.x - cx) / dl; uy = (v.y - cy) / dl; }
      var under = scene.one ? R + 18 : R + m * 0.125;
      var lx = Math.max(70, Math.min(W - 70, v.x + ux * under)), ly = Math.max(16, Math.min(H - 30, v.y + uy * under + (uy < -0.5 ? -14 : 0)));
      text(n.state.toUpperCase().replace("-", " "), lx, ly, col, 11);
      text(n.state === "down" ? mine.length + " unknown" : on + " on · " + off + " off · q " + queued, lx, ly + 12, C["--dim"], 9);
      if (scene.one) text("RETAINED " + c.retained, lx, ly + 24, C["--dim"], 9);
      if (selected && selected.type === "node" && selected.key === n.name) { ctx.strokeStyle = C["--cyan"]; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(v.x, v.y, R + 8, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]); }
    });
    // particles
    var pnow = performance.now();
    particles = particles.filter(function (p) {
      var t = (pnow - p.t0) / p.dur;
      if (t >= 1) return false;
      var e = t * t * (3 - 2 * t);
      ctx.fillStyle = alpha(p.c, 0.85 * (1 - t * 0.5)); ctx.beginPath(); ctx.arc(p.from.x + (p.to.x - p.from.x) * e, p.from.y + (p.to.y - p.from.y) * e, 1.7, 0, 2 * Math.PI); ctx.fill();
      return true;
    });
    // group stars
    vis.forEach(function (v) {
      if (v.type !== "group") return;
      var g = v.data, r = 6 + g.members.length;
      glow(v.x, v.y, r * 2.2, C["--cyan"], 0.3);
      ctx.beginPath();
      for (var k2 = 0; k2 < 8; k2++) { var a = spin * 2 + k2 * Math.PI / 4, rr = k2 % 2 ? r * 0.35 : r; ctx[k2 ? "lineTo" : "moveTo"](v.x + rr * Math.cos(a), v.y + rr * Math.sin(a)); }
      ctx.closePath(); ctx.fillStyle = C["--cyan"]; ctx.fill();
      var gx = v.x - cx, gy = v.y - cy, gd = Math.hypot(gx, gy) || 1, side = gx < -5 ? "right" : gx > 5 ? "left" : "center", off = r + 6;
      text("$share/" + g.name, v.x + gx / gd * off, v.y + gy / gd * off, C["--cyan"], 10, side);
      if (selected && selected.type === "group" && selected.key === g.name) { ctx.strokeStyle = C["--cyan"]; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(v.x, v.y, r + 6, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]); }
    });
    // clients
    vis.forEach(function (v) {
      if (v.type !== "client") return;
      var cl = v.data, r = 4, col = cl.qos === null ? C["--dim"] : C.q[cl.qos];
      if (cl.queue > 0) glow(v.x, v.y, 6 + Math.min(26, 2.4 * Math.sqrt(cl.queue)), C["--warn"], 0.4);
      if (cl.state === "online") shape(cl.qos, v.x, v.y, r, col, null, false);
      else if (cl.state === "offline") { ctx.globalAlpha = 0.6; shape(cl.qos, v.x, v.y, r, null, col, true); ctx.globalAlpha = 1; }
      else { ctx.strokeStyle = C["--warn"]; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(v.x, v.y, r + 2, 0, 2 * Math.PI); ctx.stroke(); text("?", v.x, v.y + 3, C["--warn"], 9); }
      var age = c.tick - cl.flashTick;
      if (cl.flash && age <= 1 && cl.state === "online") {         // a flash lasts one poll; with reduced motion it is a still ring
        var fl = reduced ? 0.3 : Math.min(1, (now - tickAt) / Math.min(period, 1500));
        if (fl < 1) {
          ctx.strokeStyle = alpha(cl.flash === "connect" ? C["--ok"] : C["--cyan"], 1 - fl); ctx.lineWidth = 1.5;
          ctx.setLineDash(cl.flash === "reconnect" ? [4, 2] : []); ctx.beginPath(); ctx.arc(v.x, v.y, r + 3 + 12 * fl, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
        }
      }
      if ((hover && hover.key === v.key) || (selected && selected.type === "client" && selected.key === cl.id)) {
        ctx.strokeStyle = C["--cyan"]; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(v.x, v.y, r + 6, 0, 2 * Math.PI); ctx.stroke();
        text(cl.id + (cl.state === "offline" ? " · offline since " + hhmmss(cl.offlineSince) : cl.state === "unknown" ? " · unknown" : ""), v.x + 10, v.y - 8, C["--fg"], 10, "left");
      }
    });
    if (!reduced) requestAnimationFrame(frame);
  }

  canvas.addEventListener("mousemove", function (e) { hover = pick(e); if (reduced) frame(performance.now()); });
  canvas.addEventListener("click", function (e) {
    var v = pick(e);
    if (!v) return;
    selected = { type: v.type, key: v.type === "client" ? v.data.id : v.data.name };
    showDetail(); renderHotspots();
    if (reduced) frame(performance.now());
  });
  function pick(e) {
    var rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top, best = null, bd = 1e9;
    vis.forEach(function (v) { var d = Math.hypot(v.x - x, v.y - y), lim = v.type === "client" ? 9 : v.type === "group" ? 16 : 34; if (d < lim && d < bd) { bd = d; best = v; } });
    return best;
  }

  // D-pad: arrow keys move focus to the nearest focusable element in that direction. Enter is the native click.
  document.addEventListener("keydown", function (e) {
    var dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    var from = document.activeElement;
    if (!dir || (from && /INPUT|SELECT|TEXTAREA/.test(from.tagName))) return;
    var fr = from && from !== document.body ? from.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
    var fx = fr.left + fr.width / 2, fy = fr.top + fr.height / 2, best = null, bd = 1e9;
    Array.prototype.forEach.call(document.querySelectorAll("a[href], button:not([disabled])"), function (el) {
      if (el === from || !el.offsetParent) return;
      var r = el.getBoundingClientRect(), dx = r.left + r.width / 2 - fx, dy = r.top + r.height / 2 - fy;
      var along = dx * dir[0] + dy * dir[1], across = Math.abs(dx * dir[1] + dy * dir[0]);
      if (along <= 4) return;
      var d = along + 3 * across + (2 * across > along ? 1e5 : 0);   // a narrow cone first, like a TV remote
      if (d < bd) { bd = d; best = el; }
    });
    if (best) { e.preventDefault(); best.focus(); best.scrollIntoView({ block: "nearest" }); }
  });

  function redraw() {
    // re-rendering replaces buttons: keep the D-pad focus on the same thing
    var a = document.activeElement, ds = a && a.dataset || {}, attr = ["id", "client", "node", "key", "scene"].filter(function (k) { return ds[k]; })[0], val = attr && ds[attr];
    colors();
    renderSwitcher(); renderFacts(); renderTicker(); layout(); showDetail();
    Array.prototype.forEach.call(document.querySelectorAll("[data-scene]"), function (el) { el.setAttribute("aria-pressed", String(el.dataset.scene === cur().scene)); });
    $("scenes").hidden = mode.live;
    chip.textContent = mode.word;
    chip.dataset.state = mode.state;
    $("broker-meta").textContent = mode.live ? "MQTT cluster · live" : "MQTT cluster · sample";
    $("ticker-note").textContent = "changes between two polls, newest first · " + (mode.live ? "live" : "sample");
    if (attr) {
      var el = document.querySelector("[data-" + attr + "='" + CSS.escape(val) + "']");
      if (el && el !== document.activeElement) el.focus({ preventScroll: true });
    }
    var f = S.facts(cur());
    canvas.setAttribute("aria-label", "Star map of " + cur().name + ": " + f.nodes + " nodes, " + f.health + ", " + f.online + " clients online, " + f.offline + " offline");
    if (reduced) frame(performance.now());
  }

  var period = 1000 / window.piRefresh.hz(0.5, 2);
  if (!q.has("tick")) setInterval(function () {   // ?tick= holds that poll; otherwise one step per refresh period
    S.CLUSTERS.forEach(function (d) { S.step(sims[d.id]); });
    if (mode.live) return;
    tickAt = performance.now();
    redraw();
  }, period);

  // One live poll: the cluster list now and then, the selected cluster in detail, the others light (nodes and links).
  // A failure of the list or of the selected cluster is a lost link; a failure of another cluster only marks that one.
  var busy = false, polls = 0;
  function pollLive(now) {
    if (busy || (!now && !window.piGone.due(chip, Date.now()))) return;
    busy = true;
    var list = !liveDefs.length || polls++ % 12 === 0 ? src.clusters() : Promise.resolve(liveDefs);
    list.then(function (l) {
      if (!l || !l.some(function (d) { return !d.error; })) throw new Error("no cluster with an answer");
      liveDefs = l;
      var sel = liveCur();
      return Promise.all(l.filter(function (d) { return !d.error; }).map(function (d) {
        return src.poll(d.id, d.id === sel).then(function (m) {
          models[d.id] = S.merge(models[d.id] || null, m, d, Date.now()); models[d.id].polledAt = Date.now(); delete errs[d.id];
        }, function (e) { if (d.id === sel) throw e; errs[d.id] = "NO ANSWER"; });
      }));
    }).then(function () { done(true); }, function (e) { done(false, e); });
  }
  function done(ok, e) {
    busy = false;
    var g = window.piGone.result(chip, ok, Date.now()), was = mode.live;
    if (!ok && g.event === "lost" && window.console) console.warn("star map: live source lost", e && e.message);
    mode = S.feed(true, ok, g, localTime);
    if (was !== mode.live) { selected = null; vis.clear(); particles = []; pickCur(); }
    tickAt = performance.now();
    redraw();
  }
  if (src) { pollLive(true); setInterval(pollLive, src.intervalMs || 5000); }
  new MutationObserver(function () { colors(); if (reduced) frame(performance.now()); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-resolved"] });
  window.addEventListener("resize", function () { fit(); if (reduced) frame(performance.now()); });
  legend();
  colors();
  fit();
  redraw();
  if (!reduced) requestAnimationFrame(frame);
  window.starmap = { sims: sims, vis: vis, models: models, mode: function () { return mode; } };   // read-only hook for tests and screenshots
})();
