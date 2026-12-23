/* Theme choice. Default is night. ?theme=dark|light|system forces one view and does not save. */
(function () {
  var KEY = "pi-layout-theme";
  var root = document.documentElement;
  var params = new URLSearchParams(location.search);
  var query = params.get("theme");
  var shotLabel = params.get("shot");
  var meter = params.get("meter");
  var forced = query === "dark" || query === "light" || query === "system";

  function applyShotLabel() {
    var body = document.body;
    if (!body) return;
    var existing = body.querySelector(".pi-shot-badge");
    if (!shotLabel) {
      if (existing) existing.remove();
      return;
    }
    if (!existing) {
      existing = document.createElement("div");
      existing.className = "pi-shot-badge";
      body.appendChild(existing);
    }
    existing.textContent = shotLabel;
  }

  function systemTheme() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function stored() {
    try {
      var value = localStorage.getItem(KEY);
      if (value === "dark" || value === "light" || value === "system") return value;
    } catch (err) {}
    return "dark";
  }

  function choice() {
    return forced ? query : stored();
  }

  function applyMeter() {
    if (meter === "drain") root.dataset.meter = "drain";
    else delete root.dataset.meter;
  }

  function apply() {
    applyMeter();
    var picked = choice();
    var resolved = picked === "system" ? systemTheme() : picked;
    root.dataset.theme = picked;
    root.dataset.resolved = resolved;
    applyShotLabel();
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", resolved === "light" ? "#e7f3f4" : "#02070c");
    var nodes = document.querySelectorAll("[data-theme-choice]");
    for (var i = 0; i < nodes.length; i++) {
      var on = nodes[i].getAttribute("data-theme-choice") === picked;
      nodes[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  document.addEventListener("click", function (event) {
    var btn = event.target.closest ? event.target.closest("[data-theme-choice]") : null;
    if (!btn) return;
    var next = btn.getAttribute("data-theme-choice");
    forced = false;
    try { localStorage.setItem(KEY, next); } catch (err) {}
    apply();
  });

  apply();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", apply);
  window.addEventListener("storage", function () {
    if (!forced) apply();
  });

  function hz(fallbackHz, maxHz) {
    var raw = new URLSearchParams(location.search).get("refreshRate");
    var value = fallbackHz;
    if (raw != null && raw !== "") {
      var parsed = Number(raw);
      if (isFinite(parsed) && parsed > 0) value = parsed;
    }
    if (!isFinite(value) || value <= 0) value = 1 / 60;
    if (value < 1 / 60) value = 1 / 60;
    if (typeof maxHz === "number" && isFinite(maxHz) && value > maxHz) value = maxHz;
    return value;
  }

  function formatRate(rate) {
    return String(Math.round(rate * 1000) / 1000) + " Hz";
  }

  function intervalHz(raw) {
    if (raw == null) return null;
    var text = String(raw).trim();
    if (!text) return null;
    var ms = /ms$/i.test(text);
    var amount = parseFloat(text);
    if (!isFinite(amount) || amount <= 0) return null;
    var seconds = ms ? amount / 1000 : amount;
    if (!(seconds > 0)) return null;
    return 1 / seconds;
  }

  function nickMissing(node) {
    var child = node.firstElementChild;
    while (child) {
      if (child.tagName === "I" && child.getAttribute("aria-hidden") === "true") return false;
      child = child.nextElementSibling;
    }
    return true;
  }

  function fit() {
    var meters = document.querySelectorAll(".pi-meter");
    for (var i = 0; i < meters.length; i++) {
      var node = meters[i];
      node.style.setProperty("--nick-run", Math.max(0, node.clientWidth - 4) + "px");
      if (nickMissing(node)) {
        var mark = document.createElement("i");
        mark.setAttribute("aria-hidden", "true");
        node.appendChild(mark);
      }
    }
  }

  function applyRate(fallbackHz, maxHz) {
    var rate = hz(fallbackHz, maxHz);
    var period = (1 / rate) + "s";
    root.style.setProperty("--interval", period);
    var meters = document.querySelectorAll(".pi-meter");
    for (var i = 0; i < meters.length; i++) {
      meters[i].style.setProperty("--interval", period);
    }
    var label = formatRate(rate);
    var nodes = document.querySelectorAll("[data-pi-rate]");
    for (var j = 0; j < nodes.length; j++) nodes[j].textContent = label;
    fit();
    return rate;
  }

  function restart() {
    var nodes = document.querySelectorAll(".pi-meter, .pi-meter > i");
    for (var i = 0; i < nodes.length; i++) {
      if (!nodes[i].getAnimations) continue;
      var anims = nodes[i].getAnimations();
      for (var k = 0; k < anims.length; k++) anims[k].currentTime = 0;
    }
  }

  function rateFromMeter() {
    var meterNode = document.querySelector(".pi-meter");
    if (!meterNode) return;
    var fallback = intervalHz(meterNode.style.getPropertyValue("--interval"));
    if (fallback == null) return;
    var maxRaw = meterNode.getAttribute("data-refresh-max");
    var maxHz = null;
    if (maxRaw != null && maxRaw !== "") {
      var maxN = Number(maxRaw);
      if (isFinite(maxN)) maxHz = maxN;
    }
    applyRate(fallback, maxHz);
  }

  window.piRefresh = {
    hz: hz,
    format: formatRate,
    apply: applyRate,
    fit: fit,
    restart: restart
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", rateFromMeter);
  else rateFromMeter();
  window.addEventListener("resize", rateFromMeter);
})();
