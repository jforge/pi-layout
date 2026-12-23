/* PI LAYOUT tile deck: many live items as tiles, in collapsible groups, in three sizes. From a connector dashboard (56 tiles).
   piTiles(root, groups, opts) -> { update(data), setSize(size) }
     groups: [{ id, label, items: [{ id, title, sub, tag, href, chain: [{ label, kind }], edges: [{ id, label, back }] }] }]
     data:   { <item id>: { st: "live"|"wait"|"down"|"idle", r: rate, e: { <edge id>: rate }, last: "text" } }  (one frame, about 1 per second)
     opts:   { store: localStorage prefix (default "pi-tiles."), unit: "ev/s", words: { live, wait, down, idle } }
   Sizes: normal (chain, rate, sparkline, rate per edge, last), mini (name, rate, sparkline, dot), minimal (dot and name).
   The size for all groups wins: it resets the group sizes. A group size "" (Auto) follows the size for all groups.
   Speed: tiles of a closed group are built on the first open; off-screen groups are not updated; one render per
   animation frame; a DOM value is written only when it changed; no endless CSS animation (the sparkline is the motion).
   Pure helpers for tests: piTiles.sizeOf, piTiles.groupState, piTiles.spark. Rules in TILES.md. */
(function (root) {
  "use strict";
  var SIZES = ["normal", "mini", "minimal"], HIST = 60;
  var DOT = { live: "up", wait: "wait", down: "lost", idle: "off" };

  function sizeOf(groupSize, allSize) { return SIZES.indexOf(groupSize) >= 0 ? groupSize : allSize; }
  // one down tile makes the group dot red; else one live tile makes it green
  function groupState(states) {
    if (states.indexOf("down") >= 0) return "down";
    if (states.indexOf("live") >= 0) return "live";
    return states.indexOf("wait") >= 0 ? "wait" : "idle";
  }
  // polyline points in a (HIST - 1) x 20 box, newest value on the right
  function spark(h) {
    var max = Math.max(1, Math.max.apply(null, h)), off = HIST - h.length;
    return h.map(function (v, i) { return (off + i) + "," + (20 - 19 * v / max).toFixed(1); }).join(" ");
  }

  function piTiles(el, groups, o) {
    o = o || {};
    var pre = o.store || "pi-tiles.", unit = o.unit || "ev/s";
    var words = o.words || { live: "live", wait: "silent", down: "down", idle: "idle" };
    var G = {}, T = {}, hist = {}, data = {}, queued = false, tick = 0;
    function ls(k, v) {
      try { if (v === undefined) return localStorage.getItem(pre + k); if (v) localStorage.setItem(pre + k, v); else localStorage.removeItem(pre + k); }
      catch (e) { /* private mode: no saved layout */ }
      return null;
    }
    function put(node, key, v) { if (node["_" + key] !== v) { node["_" + key] = v; if (key === "text") node.textContent = v; else node.setAttribute(key, v); } }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
    function seg(label, auto) {
      return '<span class="pi-seg" role="group" aria-label="' + esc(label) + '">' + (auto ? '<button type="button" data-size="">Auto</button>' : "") +
        SIZES.map(function (s) { return '<button type="button" data-size="' + s + '" title="' + s + '">' + (auto ? { normal: "N", mini: "M", minimal: "m" }[s] : s) + "</button>"; }).join("") + "</span>";
    }
    function pressed(box, v) { box.querySelectorAll("button[data-size]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.size === v)); }); }
    var all = SIZES.indexOf(ls("size")) >= 0 ? ls("size") : "normal";

    el.innerHTML = '<div class="pi-tiles-bar"><span class="pi-drop-label">TILES</span>' + seg("Tile size for all groups") +
      '<span class="pi-seg"><button type="button" data-all="open">Expand all</button><button type="button" data-all="close">Collapse all</button></span>' +
      '<p class="pi-sub pi-tiles-legend">' + ["live", "wait", "down", "idle"].map(function (s) { return '<span class="pi-dot" data-s="' + DOT[s] + '"></span> ' + esc(words[s]); }).join(" ") +
      '</p></div><div class="pi-tgroups"></div>';
    var bar = el.querySelector(".pi-tiles-bar"), box = el.querySelector(".pi-tgroups");

    function tile(it) {
      var a = document.createElement("a");
      a.className = "pi-card pi-tile"; a.href = it.href || "#";
      a.innerHTML = '<header><span class="pi-dot" data-s="off"></span><span class="pi-call">' + esc(it.title) + '</span><span class="pi-sub pi-ttag">' + esc(it.tag) + "</span></header>" +
        '<p class="pi-tname">' + esc(it.sub) + '</p><p class="pi-trate"><b>0.0</b> <small>' + esc(unit) + "</small>" +
        '<svg class="pi-spark" viewBox="0 0 ' + (HIST - 1) + ' 20" preserveAspectRatio="none" aria-hidden="true"><polyline points=""></polyline></svg></p>' +
        '<ol class="pi-tchain" aria-label="Chain">' + (it.chain || []).map(function (n) { return '<li data-kind="' + esc(n.kind) + '" title="' + esc(n.label) + '">' + esc(n.label) + "</li>"; }).join("") + "</ol>" +
        '<ul class="pi-tedges">' + (it.edges || []).map(function (e) { return '<li><span aria-hidden="true">' + (e.back ? "◀" : "▶") + "</span><span>" + esc(e.label) + "</span><b>0.0/s</b></li>"; }).join("") + "</ul>" +
        '<p class="pi-tlast pi-sub">no event yet</p>';
      T[it.id] = { el: a, it: it, dot: a.querySelector(".pi-dot"), rate: a.querySelector(".pi-trate b"), line: a.querySelector("polyline"),
                   edges: a.querySelectorAll(".pi-tedges b"), last: a.querySelector(".pi-tlast"), tick: -1 };
      return a;
    }
    function apply(g) { g.sec.dataset.size = sizeOf(g.size, all); pressed(g.seg, g.size); tick++; schedule(); }
    function setOpen(g, open) {
      g.open = open; g.btn.setAttribute("aria-expanded", String(open)); g.grid.hidden = !open; ls("closed." + g.id, open ? null : "1");
      if (open && !g.built) { g.built = true; g.items.forEach(function (it) { g.grid.appendChild(tile(it)); }); }
      tick++; schedule();
    }
    var io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(function (list) {
      list.forEach(function (en) { var g = G[en.target.dataset.g]; g.visible = en.isIntersecting; if (g.visible) { tick++; schedule(); } });
    }, { rootMargin: "200px" }) : null;

    groups.forEach(function (c) {
      var sec = document.createElement("section");
      sec.className = "pi-tgroup"; sec.dataset.g = c.id;
      sec.innerHTML = '<h2 class="pi-tgh"><button type="button" class="pi-ttoggle"><span class="pi-dot" data-s="off"></span> <span class="pi-tglabel">' + esc(c.label) +
        '</span> <span class="pi-sub"><b class="pi-tn">0</b> / ' + c.items.length + ' live · <b class="pi-tr">0.0</b> ' + esc(unit) + "</span></button>" + seg("Tile size for " + c.label, true) +
        '</h2><div class="pi-tgrid"></div>';
      box.appendChild(sec);
      var g = G[c.id] = { id: c.id, items: c.items, sec: sec, btn: sec.querySelector(".pi-ttoggle"), grid: sec.querySelector(".pi-tgrid"), seg: sec.querySelector(".pi-seg"),
                          dot: sec.querySelector(".pi-dot"), n: sec.querySelector(".pi-tn"), r: sec.querySelector(".pi-tr"), visible: true, built: false,
                          size: SIZES.indexOf(ls("size." + c.id)) >= 0 ? ls("size." + c.id) : "" };
      g.btn.addEventListener("click", function () { setOpen(g, !g.open); });
      g.seg.addEventListener("click", function (e) { var b = e.target.closest("button[data-size]"); if (b) { g.size = b.dataset.size; ls("size." + g.id, g.size); apply(g); } });
      setOpen(g, ls("closed." + c.id) !== "1"); apply(g);
      if (io) io.observe(sec);
    });

    function setSize(s) {
      all = s; ls("size", s); pressed(bar, s);
      Object.keys(G).forEach(function (k) { G[k].size = ""; ls("size." + k, null); apply(G[k]); });  // the size for all groups wins
    }
    pressed(bar, all);
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.size) setSize(b.dataset.size);
      else Object.keys(G).forEach(function (k) { setOpen(G[k], b.dataset.all === "open"); });
    });

    function schedule() { if (!queued) { queued = true; requestAnimationFrame(render); } }
    function render() {
      queued = false;
      if (document.hidden) return;
      Object.keys(G).forEach(function (k) {
        var g = G[k], sum = 0, live = 0, st = [];
        g.items.forEach(function (it) { var d = data[it.id] || { st: "idle", r: 0 }; sum += d.r; st.push(d.st); if (d.st === "live") live++; });
        put(g.n, "text", String(live)); put(g.r, "text", sum.toFixed(1)); put(g.dot, "data-s", DOT[groupState(st)]);
        if (!g.open || !g.visible) return;
        var size = sizeOf(g.size, all);
        g.items.forEach(function (it) {
          var t = T[it.id], d = data[it.id] || { st: "idle", r: 0 };
          put(t.dot, "data-s", DOT[d.st]); put(t.el, "data-st", d.st); put(t.el, "aria-label", it.title + ", " + words[d.st]);
          if (size === "minimal") { put(t.el, "title", words[d.st] + " · " + d.r.toFixed(1) + " " + unit); return; }
          put(t.rate, "text", d.r.toFixed(1));
          if (t.tick !== tick) { t.tick = tick; put(t.line, "points", spark(hist[it.id] || [])); }
          if (size !== "normal") return;
          (it.edges || []).forEach(function (e, i) { put(t.edges[i], "text", ((d.e || {})[e.id] || 0).toFixed(1) + "/s"); });
          put(t.last, "text", d.last || (d.st === "idle" ? "idle: source not running" : "no event yet"));
        });
      });
    }
    function update(next) {
      data = next || {};
      Object.keys(data).forEach(function (id) { var h = hist[id] = hist[id] || []; h.push(data[id].r); if (h.length > HIST) h.shift(); });
      tick++; schedule();
    }
    return { update: update, setSize: setSize, destroy: function () { if (io) io.disconnect(); } };
  }

  piTiles.sizeOf = sizeOf;
  piTiles.groupState = groupState;
  piTiles.spark = spark;
  root.piTiles = piTiles;
  if (typeof module !== "undefined") module.exports = piTiles;
})(typeof window !== "undefined" ? window : globalThis);
