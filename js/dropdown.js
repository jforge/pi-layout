/* PI LAYOUT drop-down: a button that opens a list of items. Built for many items and for a TV remote.
   piDropdown(el, { label, items: [{ value, label }], value, onChange(value) }) -> { set(items, value), value(), open(), close() }
     el: an empty .pi-drop element. The button shows "LABEL  current item".
   Keys: closed button: Enter, Space, ArrowDown open. Open list: ArrowUp/ArrowDown move (stop at the ends),
   Home/End, PageUp/PageDown (5), Enter selects, Escape closes, Tab closes. Left/Right are kept in the open list.
   Back on a TV and in the browser closes the open list: open pushes one history entry, popstate closes.
   Pure helper for tests: piDropdown.move(index, key, count) -> new index, or -1 when the key is not a move. */
(function (root) {
  "use strict";
  function move(i, key, n) {
    var to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: n - 1, PageDown: i + 5, PageUp: i - 5 }[key];
    return to === undefined ? -1 : Math.max(0, Math.min(n - 1, to));
  }
  var uid = 0, openOne = null, backing = false, waiting = null;
  // One history entry for the open list. Our own history.back() is async: a list opened before it lands waits for it.
  function pushFor(d) {
    if (backing) { waiting = d; return; }
    try { history.pushState({ piDrop: true }, ""); d.pushed = true; } catch (err) { d.pushed = false; }
  }
  // Back over our own entry must not scroll the page to where the list was opened.
  if (typeof history !== "undefined") history.scrollRestoration = "manual";
  if (typeof window !== "undefined") window.addEventListener("popstate", function () {
    if (backing) { backing = false; var w = waiting; waiting = null; if (w && w === openOne) pushFor(w); return; }
    if (openOne) openOne.close(true);  // Back key or browser back
  });

  function piDropdown(el, o) {
    var items = [], current = null, active = 0, id = "pi-drop-" + (++uid), self = { pushed: false, close: close };
    el.innerHTML = '<button type="button" class="pi-drop-btn" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + id + '">' +
      '<span class="pi-drop-label"></span> <b></b></button><ul class="pi-drop-list" role="listbox" id="' + id + '" hidden></ul>';
    var btn = el.querySelector("button"), list = el.querySelector("ul");
    el.querySelector(".pi-drop-label").textContent = o.label || "";
    list.setAttribute("aria-label", o.label || "");

    function opts() { return list.querySelectorAll("[role=option]"); }
    function focusAt(i) {
      var all = opts(); if (!all.length) return;
      active = i; all[i].focus(); all[i].scrollIntoView({ block: "nearest" });
    }
    function set(next, value) {
      items = next || [];
      list.innerHTML = "";
      items.forEach(function (it, i) {
        var li = document.createElement("li");
        li.setAttribute("role", "option"); li.tabIndex = -1; li.dataset.i = i; li.textContent = it.label;
        list.appendChild(li);
      });
      pick(value !== undefined ? value : items.length ? items[0].value : null, true);
    }
    function pick(value, quiet) {
      var i = items.findIndex(function (it) { return it.value === value; });
      if (i < 0 && items.length) i = 0;
      current = i < 0 ? null : items[i].value; active = Math.max(i, 0);
      btn.querySelector("b").textContent = i < 0 ? "—" : items[i].label;
      opts().forEach(function (li, k) { li.setAttribute("aria-selected", String(k === i)); });
      if (!quiet && o.onChange) o.onChange(current);
    }
    function open() {
      if (openOne === self || !items.length) return;
      if (openOne) openOne.close(false, true);
      openOne = self; list.hidden = false; btn.setAttribute("aria-expanded", "true"); el.dataset.open = "";
      pushFor(self);
      focusAt(active);
    }
    // fromHistory: the Back key already removed our entry. keepFocus: another list takes the focus.
    function close(fromHistory, keepFocus) {
      if (openOne !== self) return;
      openOne = null; list.hidden = true; btn.setAttribute("aria-expanded", "false"); delete el.dataset.open;
      if (waiting === self) waiting = null;
      if (self.pushed && !fromHistory) { backing = true; history.back(); }
      self.pushed = false;
      if (!keepFocus) btn.focus();
    }

    btn.addEventListener("click", function () { openOne === self ? close() : open(); });
    btn.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === " " || e.key === "Enter") { e.preventDefault(); open(); }
    });
    list.addEventListener("keydown", function (e) {
      var to = move(active, e.key, items.length);
      if (to >= 0) { e.preventDefault(); focusAt(to); return; }
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); var v = items[active].value; close(); pick(v); }
      else if (e.key === "Escape" || e.key === "Backspace") { e.preventDefault(); close(); }
      else if (e.key === "Tab") close();
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight") e.preventDefault();  // stay in the open list
    });
    list.addEventListener("click", function (e) {
      var li = e.target.closest("[role=option]"); if (!li) return;
      var v = items[Number(li.dataset.i)].value; close(); pick(v);
    });
    document.addEventListener("pointerdown", function (e) { if (openOne === self && !el.contains(e.target)) close(false, true); });

    set(o.items, o.value);
    return { set: set, value: function () { return current; }, open: open, close: function () { close(); } };
  }

  piDropdown.move = move;
  root.piDropdown = piDropdown;
  if (typeof module !== "undefined") module.exports = piDropdown;
})(typeof window !== "undefined" ? window : globalThis);
