/* Snake on the night deck. Arrow keys, WASD, and the on-screen pad. */
(function () {
  var COLS = 28;
  var ROWS = 18;
  var STEP = 130;
  var canvas = document.getElementById("board");
  var scoreEl = document.getElementById("score");
  var stateEl = document.getElementById("state");
  var ctx = canvas.getContext("2d");
  var dirs = {
    up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0]
  };
  var snake, dir, queued, food, score, alive, paused, acc, last;

  function color(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function same(a, b) { return a[0] === b[0] && a[1] === b[1]; }

  function placeFood() {
    var open = [];
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var hit = snake.some(function (part) { return part[0] === x && part[1] === y; });
        if (!hit) open.push([x, y]);
      }
    }
    food = open[Math.floor(Math.random() * open.length)] || [1, 1];
  }

  function reset() {
    snake = [[6, 9], [5, 9], [4, 9]];
    dir = [1, 0];
    queued = [1, 0];
    score = 0;
    alive = true;
    paused = false;
    acc = 0;
    scoreEl.textContent = "0";
    stateEl.textContent = "RUN";
    placeFood();
    canvas.focus();
  }

  function steer(next) {
    if (!next) return;
    if (next[0] === -dir[0] && next[1] === -dir[1]) return;
    queued = next;
  }

  function step() {
    if (!alive || paused) return;
    dir = queued;
    var head = [snake[0][0] + dir[0], snake[0][1] + dir[1]];
    var hitWall = head[0] < 0 || head[1] < 0 || head[0] >= COLS || head[1] >= ROWS;
    var hitSelf = snake.some(function (part) { return same(part, head); });
    if (hitWall || hitSelf) {
      alive = false;
      stateEl.textContent = "END";
      return;
    }
    snake.unshift(head);
    if (same(head, food)) {
      score += 1;
      scoreEl.textContent = String(score);
      placeFood();
    } else {
      snake.pop();
    }
  }

  function fit() {
    var ratio = window.devicePixelRatio || 1;
    var width = canvas.clientWidth;
    var height = canvas.clientHeight;
    canvas.width = Math.max(1, Math.floor(width * ratio));
    canvas.height = Math.max(1, Math.floor(height * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function cell(x, y, inset) {
    var w = canvas.clientWidth / COLS;
    var h = canvas.clientHeight / ROWS;
    var pad = inset * Math.min(w, h);
    return [x * w + pad, y * h + pad, w - pad * 2, h - pad * 2];
  }

  function round(box, radius) {
    var x = box[0];
    var y = box[1];
    var w = box[2];
    var h = box[3];
    var r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw() {
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = color("--bg") || "#02070c";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = color("--line") || "#14515c";
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    for (var x = 1; x < COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * w / COLS, 0);
      ctx.lineTo(x * w / COLS, h);
      ctx.stroke();
    }
    for (var y = 1; y < ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * h / ROWS);
      ctx.lineTo(w, y * h / ROWS);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    var meal = cell(food[0], food[1], 0.22);
    ctx.fillStyle = color("--hot") || "#ff2a32";
    ctx.beginPath();
    ctx.moveTo(meal[0] + meal[2] / 2, meal[1]);
    ctx.lineTo(meal[0] + meal[2], meal[1] + meal[3] / 2);
    ctx.lineTo(meal[0] + meal[2] / 2, meal[1] + meal[3]);
    ctx.lineTo(meal[0], meal[1] + meal[3] / 2);
    ctx.closePath();
    ctx.fill();
    snake.forEach(function (part, index) {
      var box = cell(part[0], part[1], index === 0 ? 0.08 : 0.16);
      ctx.fillStyle = index === 0 ? (color("--fg") || "#d7fbff") : (color("--cyan") || "#00e5ff");
      round(box, 6);
      ctx.fill();
    });
    if (!alive) {
      ctx.fillStyle = "rgba(2, 7, 12, 0.55)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = color("--fg") || "#d7fbff";
      ctx.font = "700 22px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText("END  " + score, w / 2, h / 2);
    }
  }

  function frame(now) {
    if (!last) last = now;
    var delta = now - last;
    last = now;
    if (alive && !paused) {
      acc += delta;
      while (acc >= STEP) {
        acc -= STEP;
        step();
      }
    }
    draw();
    requestAnimationFrame(frame);
  }

  document.addEventListener("keydown", function (event) {
    var key = event.key.toLowerCase();
    if (key === " ") {
      if (alive) {
        paused = !paused;
        stateEl.textContent = paused ? "HOLD" : "RUN";
      }
      event.preventDefault();
      return;
    }
    var next = dirs[key] || dirs[event.key.toLowerCase()];
    if (event.key === "ArrowUp") next = dirs.up;
    if (event.key === "ArrowDown") next = dirs.down;
    if (event.key === "ArrowLeft") next = dirs.left;
    if (event.key === "ArrowRight") next = dirs.right;
    if (next) {
      steer(next);
      event.preventDefault();
    }
  });

  document.querySelectorAll("[data-dir]").forEach(function (button) {
    button.addEventListener("click", function () {
      steer(dirs[button.getAttribute("data-dir")]);
      canvas.focus();
    });
  });

  document.getElementById("again").addEventListener("click", reset);
  window.addEventListener("resize", fit);
  fit();
  reset();
  requestAnimationFrame(frame);
})();
