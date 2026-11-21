/* Theme choice. Default is "system". ?theme=dark|light|system forces one view and does not save. */
(function () {
  var KEY = "pi-layout-theme";
  var root = document.documentElement;
  var query = new URLSearchParams(location.search).get("theme");
  var forced = query === "dark" || query === "light" || query === "system";

  function systemTheme() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function stored() {
    try {
      var value = localStorage.getItem(KEY);
      if (value === "dark" || value === "light" || value === "system") return value;
    } catch (err) {}
    return "system";
  }

  function choice() {
    return forced ? query : stored();
  }

  function apply() {
    var picked = choice();
    var resolved = picked === "system" ? systemTheme() : picked;
    root.dataset.theme = picked;
    root.dataset.resolved = resolved;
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
})();
