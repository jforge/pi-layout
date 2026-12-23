/* Full-screen matrix. An outside MQTT publish opens 1..n message boxes.
   ?mqtt=ws://host:port  ?topic=pi/tiles
   Payload {"text":"Bay door","n":2} or a plain string. */
(function () {
  var params = new URLSearchParams(location.search);
  var broker = params.get("mqtt");
  var topic = params.get("topic") || "pi/tiles";
  var boxes = document.getElementById("boxes");
  var field = document.getElementById("field");
  if (window.piRain && field) window.piRain(field, "tiles-view");

  function show(text, count) {
    var n = Math.max(1, Math.min(6, count || 1));
    for (var i = 0; i < n; i++) {
      var node = document.createElement("article");
      node.className = "tile-box";
      node.setAttribute("role", "status");
      var title = document.createElement("b");
      title.textContent = "MESSAGE " + (i + 1) + " / " + n;
      var body = document.createElement("p");
      body.textContent = text;
      node.appendChild(title);
      node.appendChild(body);
      boxes.appendChild(node);
      window.setTimeout(function (el) { el.remove(); }, 12000, node);
    }
  }

  function utf8(bytes, start, length) {
    return new TextDecoder().decode(bytes.subarray(start, start + length));
  }

  function mqttString(text) {
    var encoded = new TextEncoder().encode(text);
    var out = [encoded.length >> 8, encoded.length & 255];
    for (var i = 0; i < encoded.length; i++) out.push(encoded[i]);
    return out;
  }

  function withLength(head, body) {
    var rest = body.length;
    var lens = [];
    do {
      var digit = rest % 128;
      rest = Math.floor(rest / 128);
      if (rest > 0) digit |= 128;
      lens.push(digit);
    } while (rest > 0);
    return new Uint8Array([head].concat(lens, body));
  }

  function connectPacket() {
    var id = "pi-tiles-" + Math.floor(Math.random() * 100000);
    var body = [0, 4, 77, 81, 84, 84, 4, 2, 0, 60].concat(mqttString(id));
    return withLength(0x10, body);
  }

  function subscribePacket() {
    var body = [0, 1].concat(mqttString(topic), [0]);
    return withLength(0x82, body);
  }

  function readLength(bytes, offset) {
    var value = 0;
    var shift = 0;
    var i = offset;
    var digit = 0;
    do {
      if (i >= bytes.length) return null;
      digit = bytes[i++];
      value += (digit & 127) * Math.pow(2, shift);
      shift += 7;
    } while (digit & 128);
    return { value: value, next: i };
  }

  function onPublish(payload) {
    var text = payload;
    var count = 1;
    try {
      var data = JSON.parse(payload);
      if (data && typeof data.text === "string") {
        text = data.text;
        if (isFinite(+data.n) && +data.n > 0) count = Math.floor(+data.n);
      }
    } catch (err) {}
    if (text) show(text, count);
  }

  function handle(bytes, socket) {
    var i = 0;
    while (i < bytes.length) {
      var head = bytes[i++];
      var size = readLength(bytes, i);
      if (!size) return;
      var start = size.next;
      var end = start + size.value;
      if (end > bytes.length) return;
      var kind = head >> 4;
      if (kind === 2 && socket && !socket._piSub) {
        socket._piSub = true;
        socket.send(subscribePacket());
      }
      if (kind === 3) {
        var topicLen = (bytes[start] << 8) | bytes[start + 1];
        var bodyAt = start + 2 + topicLen;
        onPublish(utf8(bytes, bodyAt, end - bodyAt));
      }
      i = end;
    }
  }

  var live = null;

  function listen() {
    if (!broker) return;
    var socket = new WebSocket(broker, ["mqtt"]);
    live = socket;
    socket.binaryType = "arraybuffer";
    socket.onopen = function () {
      socket.send(connectPacket());
    };
    socket.onmessage = function (event) {
      handle(new Uint8Array(event.data), socket);
    };
    socket.onclose = function () {
      if (live === socket) window.setTimeout(listen, 4000);
    };
  }

  if (broker) {
    window.setInterval(function () {
      if (live && live.readyState === 1) live.send(new Uint8Array([0xc0, 0]));
    }, 30000);
    listen();
  }
})();
