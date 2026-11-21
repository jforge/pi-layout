/* Small, safe Markdown renderer for assistant answers. The text holds tool data (untrusted), so every
   character is HTML-escaped first and only this file's own tags are added. Links: http(s) only.
   Covers what LLM answers use: headings, paragraphs, line breaks, ordered/unordered lists (nested by
   indent, continuation lines), code fences, inline code, bold, italic, links, blockquotes, tables, rules.
   shortcut: no reference links, images, HTML or footnotes; vendor a full parser (marked + DOMPurify) if answers need them. */
(function (root) {
  var esc = function (s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };

  function inline(raw) {
    var codes = [];
    var s = esc(raw).replace(/`([^`]+)`/g, function (_, c) { codes.push(c); return "\u0000" + (codes.length - 1) + "\u0000"; });
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
         .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
         .replace(/__([^_]+)__/g, "<strong>$1</strong>")
         .replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\*)/g, "$1<em>$2</em>")
         .replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g, "$1<em>$2</em>");
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return "<code>" + codes[+i] + "</code>"; });
  }

  var LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  var cells = function (row) { return row.trim().replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); }); };
  var indentOf = function (line) { return line.match(/^(\s*)/)[1].length; };

  function list(lines, i, indent) {
    var first = lines[i].match(LIST);
    var ordered = /\d/.test(first[2]);
    var start = parseInt(first[2], 10);
    var out = ordered ? (start > 1 ? '<ol start="' + start + '">' : "<ol>") : "<ul>";
    var item = null;
    var close = function () { if (item !== null) { out += "<li>" + item + "</li>"; item = null; } };
    while (i < lines.length) {
      var line = lines[i];
      var m = line.match(LIST);
      if (m && m[1].length === indent && /\d/.test(m[2]) === ordered) { close(); item = inline(m[3]); i++; continue; }
      if (m && m[1].length > indent && item !== null) { var sub = list(lines, i, m[1].length); item += sub.html; i = sub.i; continue; }
      if (!m && line.trim() && indentOf(line) > indent && item !== null) { item += "<br>" + inline(line.trim()); i++; continue; }
      // a blank line inside a list: keep the list when the next line continues it
      var next = lines[i + 1];
      if (!line.trim() && next !== undefined && next.trim() && indentOf(next) >= indent &&
          (LIST.test(next) ? indentOf(next) > indent || /\d/.test(next.match(LIST)[2]) === ordered : indentOf(next) > indent)) { i++; continue; }
      break;
    }
    close();
    return { html: out + (ordered ? "</ol>" : "</ul>"), i: i };
  }

  function render(text) {
    var lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    var out = "";
    var para = [];
    var flush = function () { if (para.length) { out += "<p>" + para.map(inline).join("<br>") + "</p>"; para = []; } };
    for (var i = 0; i < lines.length;) {
      var line = lines[i];
      if (/^\s*```/.test(line)) {
        flush();
        var body = [];
        for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) body.push(lines[i]);
        out += "<pre><code>" + esc(body.join("\n")) + "</code></pre>";
        i++; continue;
      }
      var h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) { flush(); var n = Math.min(h[1].length + 2, 6); out += "<h" + n + ">" + inline(h[2]) + "</h" + n + ">"; i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); out += "<hr>"; i++; continue; }
      if (/^\s*>/.test(line)) {
        flush();
        var q = [];
        for (; i < lines.length && /^\s*>/.test(lines[i]); i++) q.push(lines[i].replace(/^\s*>\s?/, ""));
        out += "<blockquote>" + render(q.join("\n")) + "</blockquote>";
        continue;
      }
      if (line.indexOf("|") >= 0 && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1] || "")) {
        flush();
        out += "<table><thead><tr>" + cells(line).map(function (c) { return "<th>" + inline(c) + "</th>"; }).join("") + "</tr></thead><tbody>";
        for (i += 2; i < lines.length && lines[i].indexOf("|") >= 0 && lines[i].trim(); i++) {
          out += "<tr>" + cells(lines[i]).map(function (c) { return "<td>" + inline(c) + "</td>"; }).join("") + "</tr>";
        }
        out += "</tbody></table>";
        continue;
      }
      var m = line.match(LIST);
      if (m) { flush(); var l = list(lines, i, m[1].length); out += l.html; i = l.i; continue; }
      if (!line.trim()) { flush(); i++; continue; }
      para.push(line.trim()); i++;
    }
    flush();
    return out;
  }

  root.renderMarkdown = render;
  if (typeof module !== "undefined") module.exports = render;
})(typeof window !== "undefined" ? window : globalThis);
