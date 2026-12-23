/* Sample spine. One stored sample per period. CPU above the cord, memory below. No live feed. */
(function () {
  var CPU_WARN = 60;
  var CPU_ALARM = 85;
  var MEM_WARN = 75;
  var MEM_ALARM = 90;
  var SPAN = 180;
  var CORES = 8;
  var TOTAL = 16 * 1073741824;
  var SWAP_TOTAL = 1073741824;
  var SWAP_USED = Math.round(SWAP_TOTAL * 0.06);

  var link = document.getElementById("link");
  var hull = document.getElementById("hull");
  var cores = document.getElementById("cores");
  var pages = document.getElementById("pages");
  var cursor = document.getElementById("cursor");
  var state = { samples: [] };
  var hoverX = null;
  var play = -1;
  var shownAt = performance.now();
  var boot = Math.floor(Date.now() / 1000) - (3 * 3600 + 12 * 60);
  var t0 = Math.floor(Date.now() / 1000);

  var refreshRate = window.piRefresh.hz(1, 1);
  var periodS = 1 / refreshRate;

  function band(value, warn, alarmAt) {
    if (value >= alarmAt) return "hot";
    if (value >= warn) return "warn";
    return "ok";
  }

  function bandWord(name) {
    if (name === "hot") return "ALARM";
    if (name === "warn") return "WARN";
    return "OK";
  }

  function gib(bytes) {
    if (bytes == null || !isFinite(bytes)) return "—";
    return (bytes / 1073741824).toFixed(1) + " GiB";
  }

  function pct(value) {
    return Math.round(value) + "%";
  }

  function clock(unix) {
    var date = new Date(unix * 1000);
    function pad(n) { return String(n).padStart(2, "0"); }
    return pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds());
  }

  function ago(seconds) {
    var whole = Math.max(0, Math.round(seconds));
    if (whole < 90) return whole + " s";
    var minutes = Math.round(whole / 60);
    return minutes + " m";
  }

  function uptime(since) {
    var seconds = Math.max(0, Math.round(Date.now() / 1000 - since));
    var days = Math.floor(seconds / 86400);
    var hours = Math.floor((seconds % 86400) / 3600);
    var minutes = Math.floor((seconds % 3600) / 60);
    if (days > 0) return days + " d " + hours + " h";
    if (hours > 0) return hours + " h " + minutes + " m";
    return minutes + " m";
  }

  function text(id, value) {
    document.getElementById(id).textContent = value;
  }

  function clamp(value) {
    if (value < 0) return 0;
    if (value > 100) return 100;
    return value;
  }

  function wave(phase, cycles, offset) {
    return Math.sin((phase / SPAN) * Math.PI * 2 * cycles + offset);
  }

  function phaseOf(step) {
    return ((step % SPAN) + SPAN) % SPAN;
  }

  function cpuAt(phase) {
    return clamp(38 + 32 * wave(phase, 2, 0.4) + 18 * wave(phase, 5, 1.1));
  }

  function memAt(phase) {
    return clamp(66 + 20 * wave(phase, 1, 2.2) + 16 * wave(phase, 3, 0.15));
  }

  function coresAt(phase, cpu) {
    var list = [];
    for (var i = 0; i < CORES; i++) {
      list.push(clamp(cpu * (0.72 + i * 0.05) + 8 * wave(phase, 4, i * 0.7)));
    }
    return list;
  }

  function partsAt(mem) {
    var used = TOTAL * (mem / 100);
    return {
      free: Math.max(TOTAL * 0.04, TOTAL - used),
      idle: Math.max(TOTAL * 0.07, used * 0.28),
      active: Math.max(TOTAL * 0.08, used * 0.5),
      packed: TOTAL * 0.06,
      wired: TOTAL * 0.11
    };
  }

  function make(step) {
    var phase = phaseOf(step);
    var cpu = cpuAt(phase);
    var mem = memAt(phase);
    var loadBase = (cpu / 100) * 4;
    return {
      t: t0 + step,
      cpu: cpu,
      mem: mem,
      cores: coresAt(phase, cpu),
      parts: partsAt(mem),
      memUsed: TOTAL * (mem / 100),
      load: [loadBase.toFixed(2), (loadBase * 0.92).toFixed(2), (loadBase * 0.81).toFixed(2)],
      procs: 64 + Math.round(cpu / 4)
    };
  }

  function visible() {
    var list = [];
    for (var step = play - (SPAN - 1); step <= play; step++) list.push(make(step));
    return list;
  }

  function colorOf(token) {
    return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  }

  function fade(hex, alpha) {
    var raw = hex.replace("#", "");
    if (raw.length !== 6) return hex;
    var r = parseInt(raw.slice(0, 2), 16);
    var g = parseInt(raw.slice(2, 4), 16);
    var b = parseInt(raw.slice(4, 6), 16);
    return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
  }

  function plotBox() {
    var width = hull.clientWidth;
    var height = hull.clientHeight;
    return {
      width: width,
      height: height,
      left: 36,
      right: Math.max(48, width - 10),
      top: 14,
      bottom: Math.max(28, height - 18),
      mid: height / 2
    };
  }

  function xAt(index, count, box) {
    if (count <= 1) return box.right;
    return box.left + (index / (count - 1)) * (box.right - box.left);
  }

  function yCpu(value, box) {
    return box.mid - (value / 100) * (box.mid - box.top);
  }

  function yMem(value, box) {
    return box.mid + (value / 100) * (box.bottom - box.mid);
  }

  function indexFromX(x) {
    var samples = state.samples;
    if (!samples.length) return -1;
    var box = plotBox();
    var span = box.right - box.left;
    if (span <= 0) return samples.length - 1;
    var ratio = (x - box.left) / span;
    var index = Math.round(ratio * (samples.length - 1));
    if (index < 0) return 0;
    if (index >= samples.length) return samples.length - 1;
    return index;
  }

  function draw() {
    var width = hull.clientWidth;
    var height = hull.clientHeight;
    if (width < 20 || height < 20) return;
    var ratio = window.devicePixelRatio || 1;
    var nextW = Math.round(width * ratio);
    var nextH = Math.round(height * ratio);
    if (hull.width !== nextW || hull.height !== nextH) {
      hull.width = nextW;
      hull.height = nextH;
    }
    var pen = hull.getContext("2d");
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);

    var box = plotBox();
    var night = document.documentElement.dataset.resolved !== "light";
    var cyan = colorOf("--cyan");
    var ok = colorOf("--ok");
    var warn = colorOf("--warn");
    var hot = colorOf("--hot");
    var dim = colorOf("--dim");
    var fg = colorOf("--fg");
    pen.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    pen.lineJoin = "round";
    pen.lineCap = "round";

    function guide(y, color, label) {
      pen.save();
      pen.strokeStyle = color;
      pen.globalAlpha = 0.4;
      pen.setLineDash([3, 5]);
      pen.beginPath();
      pen.moveTo(box.left, y);
      pen.lineTo(box.right, y);
      pen.stroke();
      pen.restore();
      pen.fillStyle = color;
      pen.globalAlpha = 0.85;
      pen.textAlign = "right";
      pen.textBaseline = "middle";
      pen.fillText(label, box.left - 6, y);
      pen.globalAlpha = 1;
    }

    guide(yCpu(100, box), dim, "100");
    guide(yCpu(CPU_ALARM, box), hot, String(CPU_ALARM));
    guide(yCpu(CPU_WARN, box), warn, String(CPU_WARN));
    guide(box.mid, cyan, "0");
    guide(yMem(MEM_WARN, box), warn, String(MEM_WARN));
    guide(yMem(MEM_ALARM, box), hot, String(MEM_ALARM));
    guide(yMem(100, box), dim, "100");

    pen.strokeStyle = cyan;
    pen.globalAlpha = night ? 0.95 : 0.75;
    pen.lineWidth = 1.5;
    pen.beginPath();
    pen.moveTo(box.left, box.mid);
    pen.lineTo(box.right, box.mid);
    pen.stroke();
    pen.globalAlpha = 1;

    var samples = state.samples;
    if (!samples.length) return;

    function runs(key, yFn) {
      var groups = [];
      var group = [];
      var prev = null;
      for (var i = 0; i < samples.length; i++) {
        var sample = samples[i];
        if (prev !== null && sample.t - prev > 6 && group.length) {
          groups.push(group);
          group = [];
        }
        group.push({ x: xAt(i, samples.length, box), y: yFn(sample[key], box) });
        prev = sample.t;
      }
      if (group.length) groups.push(group);
      return groups;
    }

    function paint(groups, color) {
      groups.forEach(function (group) {
        if (group.length < 2) return;
        pen.beginPath();
        pen.moveTo(group[0].x, box.mid);
        group.forEach(function (point) { pen.lineTo(point.x, point.y); });
        pen.lineTo(group[group.length - 1].x, box.mid);
        pen.closePath();
        pen.fillStyle = fade(color, night ? 0.16 : 0.12);
        pen.fill();
        pen.beginPath();
        group.forEach(function (point, index) {
          if (index === 0) pen.moveTo(point.x, point.y);
          else pen.lineTo(point.x, point.y);
        });
        pen.strokeStyle = color;
        pen.lineWidth = 1.8;
        if (night) {
          pen.shadowColor = color;
          pen.shadowBlur = 8;
        }
        pen.stroke();
        pen.shadowBlur = 0;
      });
    }

    paint(runs("cpu", yCpu), cyan);
    paint(runs("mem", yMem), ok);

    var index = hoverX == null ? -1 : indexFromX(hoverX);
    if (index < 0 || index >= samples.length) index = samples.length - 1;
    var sample = samples[index];
    var x = xAt(index, samples.length, box);
    pen.strokeStyle = fg;
    pen.globalAlpha = 0.45;
    pen.lineWidth = 1;
    pen.beginPath();
    pen.moveTo(x, box.top);
    pen.lineTo(x, box.bottom);
    pen.stroke();
    pen.globalAlpha = 1;

    function dot(y, color) {
      pen.fillStyle = color;
      pen.beginPath();
      pen.arc(x, y, 3.2, 0, Math.PI * 2);
      pen.fill();
    }
    dot(yCpu(sample.cpu, box), cyan);
    dot(yMem(sample.mem, box), ok);

    var live = index === samples.length - 1;
    var when = live ? "NOW" : clock(sample.t);
    cursor.innerHTML = "<b>CPU " + pct(sample.cpu) + "</b> · <b>MEM " + pct(sample.mem) + "</b> · " + when;
  }

  function renderCores(list) {
    var html = "";
    (list || []).forEach(function (value, index) {
      var name = band(value, CPU_WARN, CPU_ALARM);
      var reach = Math.max(0, Math.min(100, value)).toFixed(1);
      html += '<div class="bone" data-band="' + name + '">'
        + "<span>P" + index + "</span>"
        + '<b><i style="--reach:' + reach + '%"></i></b>'
        + "</div>";
    });
    if (cores.innerHTML !== html) cores.innerHTML = html;
  }

  function renderPages(parts, total) {
    var order = [
      ["free", "FREE", "idle"],
      ["idle", "IDLE", "idle"],
      ["active", "ACTIVE", "ok"],
      ["packed", "PACKED", "warn"],
      ["wired", "WIRED", "hold"]
    ];
    var html = "";
    order.forEach(function (row) {
      var bytes = parts ? parts[row[0]] || 0 : 0;
      if (bytes <= 0 || !total) return;
      var share = bytes / total;
      var label = share < 0.1 ? (share * 100).toFixed(1) + "%" : Math.round(share * 100) + "%";
      html += '<div class="seg" data-band="' + row[2] + '" style="--share:' + share.toFixed(4) + '">'
        + "<b>" + row[1] + "</b><span>" + label + "</span></div>";
    });
    if (pages.innerHTML !== html) pages.innerHTML = html;
  }

  function showSample(sample) {
    text("host", "sample");
    link.dataset.state = "up";
    link.textContent = "SAMPLE";
    text("model", "sample");
    text("ncpu", String(CORES));
    text("procs", String(sample.procs));
    text("load", sample.load.join(" · "));
    text("cpu-now", pct(sample.cpu));
    text("mem-now", pct(sample.mem));
    text("mem-used", gib(sample.memUsed));
    text("mem-total", gib(TOTAL));
    text("swap-now", pct(100 * SWAP_USED / SWAP_TOTAL));
    text("swap-used", gib(SWAP_USED));
    text("swap-free", gib(SWAP_TOTAL - SWAP_USED));
    text("uptime", uptime(boot));
    text("rate", window.piRefresh.format(refreshRate));
    renderCores(sample.cores);
    renderPages(sample.parts, TOTAL);

    var cpuBand = band(sample.cpu, CPU_WARN, CPU_ALARM);
    var memBand = band(sample.mem, MEM_WARN, MEM_ALARM);
    var fresh = document.getElementById("fresh");
    fresh.className = "pi-sub pi-fresh";
    fresh.textContent = "fresh";
    text("age", ago((performance.now() - shownAt) / 1000) + " · fresh");
    text("cpu-band", bandWord(cpuBand) + " · fresh");
    text("mem-band", bandWord(memBand) + " · fresh");
    text("swap-band", "OK · fresh");
    document.getElementById("card-cpu").toggleAttribute("data-alarm", cpuBand === "hot");
    document.getElementById("card-mem").toggleAttribute("data-alarm", memBand === "hot");
    document.getElementById("card-swap").removeAttribute("data-alarm");
  }

  function step() {
    play += 1;
    shownAt = performance.now();
    state.samples = visible();
    showSample(state.samples[state.samples.length - 1]);
    draw();
    window.piRefresh.fit();
    window.piRefresh.restart();
  }

  hull.addEventListener("pointermove", function (event) {
    var rect = hull.getBoundingClientRect();
    hoverX = event.clientX - rect.left;
    draw();
  });
  hull.addEventListener("pointerleave", function () {
    hoverX = null;
    draw();
  });

  window.addEventListener("resize", function () {
    draw();
    window.piRefresh.fit();
  });
  document.addEventListener("click", function () { setTimeout(draw, 0); });
  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
      setTimeout(draw, 0);
    });
  }

  document.getElementById("meter").style.setProperty("--interval", periodS + "s");
  text("rate", window.piRefresh.format(refreshRate));
  step();
  setInterval(step, periodS * 1000);
  setInterval(function () {
    text("age", ago((performance.now() - shownAt) / 1000) + " · fresh");
    text("uptime", uptime(boot));
  }, 1000);
})();
