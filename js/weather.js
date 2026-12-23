/* Weather board from the paper draft. Sample works offline. Live sources are optional. */
(function () {
  var params = new URLSearchParams(location.search);
  var lat = params.get("lat") || "53.55";
  var lon = params.get("lon") || "10.00";
  var placeName = params.get("place") || "Sample bay";
  var stationUrl = params.get("station") || "";
  var accuKey = params.get("accuKey") || "";
  var accuLocation = params.get("accuLocation") || "";
  var day = new Date();
  day.setHours(0, 0, 0, 0);
  var source = "sample";
  var graph = "temp";
  var pack = null;

  var el = function (id) { return document.getElementById(id); };

  function iso(date) {
    var m = String(date.getMonth() + 1).padStart(2, "0");
    var d = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + m + "-" + d;
  }

  function skyWord(code) {
    var n = +code;
    if (n === 0) return "CLEAR";
    if (n <= 3) return "CLOUD";
    if (n <= 48) return "FOG";
    if (n <= 67 || (n >= 80 && n <= 82)) return "RAIN";
    if (n <= 77 || (n >= 85 && n <= 86)) return "SNOW";
    if (n >= 95) return "STORM";
    return "CLOUD";
  }

  function samplePack(date) {
    var stamp = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
    var hourly = [];
    for (var h = 0; h < 24; h++) {
      var wave = Math.sin((h - 7) / 24 * Math.PI * 2);
      hourly.push({
        hour: h,
        temp: 2.3 + wave * 3.2,
        humidity: 60 + wave * -12,
        wind: 3 + (h % 5) * 0.4,
        pressure: 1016 + wave * 4,
        code: h % 9 === 0 ? 61 : (h > 18 ? 2 : 1)
      });
    }
    var nowH = Math.min(23, new Date().getHours());
    var now = hourly[stamp === (+iso(new Date()).replace(/-/g, "")) ? nowH : 12];
    return {
      place: placeName,
      temp: now.temp,
      humidity: now.humidity,
      wind: now.wind,
      gust: now.wind + 1,
      dir: 20,
      pressure: now.pressure,
      code: now.code,
      hourly: hourly
    };
  }

  function paint() {
    if (!pack) return;
    el("place").textContent = pack.place || placeName;
    el("day").textContent = iso(day);
    el("temp").textContent = pack.temp.toFixed(1) + "°C";
    el("hum").textContent = Math.round(pack.humidity) + "%";
    el("wind").textContent = pack.wind.toFixed(0) + " (" + pack.gust.toFixed(0) + ") m/s";
    el("press").textContent = Math.round(pack.pressure) + " hPa";
    el("sky").textContent = skyWord(pack.code);
    el("arrow").setAttribute("transform", "rotate(" + (pack.dir || 0) + " 50 50)");
    var hours = el("hours");
    hours.replaceChildren();
    pack.hourly.filter(function (_, i) { return i % 3 === 0; }).forEach(function (row) {
      var card = document.createElement("article");
      var title = document.createElement("b");
      title.textContent = String(row.hour).padStart(2, "0");
      var sky = document.createElement("span");
      sky.textContent = skyWord(row.code);
      var temp = document.createElement("span");
      temp.textContent = row.temp.toFixed(0) + "°";
      card.appendChild(title);
      card.appendChild(sky);
      card.appendChild(temp);
      hours.appendChild(card);
    });
    drawGraph();
  }

  function series() {
    var key = graph === "humidity" ? "humidity" : graph === "wind" ? "wind" : graph === "pressure" ? "pressure" : "temp";
    return pack.hourly.map(function (row) { return row[key]; });
  }

  function drawGraph() {
    var canvas = el("graph");
    var ratio = window.devicePixelRatio || 1;
    var width = canvas.clientWidth || 640;
    var height = canvas.clientHeight || 280;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    var css = getComputedStyle(document.documentElement);
    var fg = css.getPropertyValue("--cyan").trim() || "#00e5ff";
    var line = css.getPropertyValue("--line").trim() || "#14515c";
    var dim = css.getPropertyValue("--dim").trim() || "#7d9aa3";
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = line;
    ctx.globalAlpha = 0.7;
    for (var g = 1; g < 4; g++) {
      ctx.beginPath();
      ctx.moveTo(36, g * height / 4);
      ctx.lineTo(width - 12, g * height / 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    var values = series();
    var min = Math.min.apply(null, values);
    var max = Math.max.apply(null, values);
    if (max === min) max = min + 1;
    ctx.beginPath();
    values.forEach(function (value, index) {
      var x = 36 + index * ((width - 48) / Math.max(1, values.length - 1));
      var y = 16 + (1 - (value - min) / (max - min)) * (height - 36);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = fg;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = dim;
    ctx.font = "12px ui-monospace, monospace";
    ctx.fillText(max.toFixed(0), 4, 20);
    ctx.fillText(min.toFixed(0), 4, height - 10);
  }

  function setSource(name) {
    source = name;
    document.querySelectorAll("[data-source]").forEach(function (button) {
      button.setAttribute("aria-pressed", button.getAttribute("data-source") === name ? "true" : "false");
    });
    load();
  }

  function usePack(next, linkWord) {
    pack = next;
    el("link").textContent = linkWord;
    el("link").dataset.state = "up";
    paint();
  }

  function fail(message) {
    el("link").textContent = "LOST";
    el("link").dataset.state = "lost";
    el("note").textContent = message;
    usePack(samplePack(day), "LOST");
  }

  function fromHourly(list, current) {
    return {
      place: placeName,
      temp: current.temp,
      humidity: current.humidity,
      wind: current.wind,
      gust: current.gust,
      dir: current.dir,
      pressure: current.pressure,
      code: current.code,
      hourly: list
    };
  }

  function loadSample() {
    el("note").textContent = "Sample trace for " + iso(day) + ". Switch the source for a live feed.";
    usePack(samplePack(day), "SAMPLE");
  }

  function loadStation() {
    if (!stationUrl) {
      el("note").textContent = "Station needs ?station= with a JSON URL. Showing the sample.";
      usePack(samplePack(day), "SAMPLE");
      return;
    }
    fetch(stationUrl, { cache: "no-store" }).then(function (res) { return res.json(); }).then(function (data) {
      var hourly = (data.hourly || []).map(function (row, index) {
        return {
          hour: row.hour != null ? row.hour : index,
          temp: +row.temp || 0,
          humidity: +row.humidity || 0,
          wind: +row.wind || 0,
          pressure: +row.pressure || 0,
          code: row.code || 1
        };
      });
      if (!hourly.length) hourly = samplePack(day).hourly;
      usePack(fromHourly(hourly, {
        temp: +data.temp || hourly[0].temp,
        humidity: +data.humidity || hourly[0].humidity,
        wind: +data.wind || hourly[0].wind,
        gust: +data.gust || +data.wind || hourly[0].wind,
        dir: +data.dir || 0,
        pressure: +data.pressure || hourly[0].pressure,
        code: data.code || hourly[0].code
      }), "STATION");
      el("note").textContent = "Own station feed.";
    }).catch(function () { fail("The station URL did not answer. Showing the sample."); });
  }

  function loadOpen() {
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(lat) +
      "&longitude=" + encodeURIComponent(lon) +
      "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure,weather_code" +
      "&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,surface_pressure,weather_code" +
      "&timezone=auto&forecast_days=3";
    fetch(url).then(function (res) { return res.json(); }).then(function (data) {
      var times = data.hourly && data.hourly.time || [];
      var want = iso(day);
      var hourly = [];
      times.forEach(function (stamp, index) {
        if (stamp.slice(0, 10) !== want) return;
        hourly.push({
          hour: +stamp.slice(11, 13),
          temp: data.hourly.temperature_2m[index],
          humidity: data.hourly.relative_humidity_2m[index],
          wind: data.hourly.wind_speed_10m[index],
          pressure: data.hourly.surface_pressure[index],
          code: data.hourly.weather_code[index]
        });
      });
      if (!hourly.length) {
        fail("Open-Meteo has no hours for " + want + ".");
        return;
      }
      var current = data.current || {};
      var useNow = want === iso(new Date());
      usePack(fromHourly(hourly, {
        temp: useNow ? current.temperature_2m : hourly[0].temp,
        humidity: useNow ? current.relative_humidity_2m : hourly[0].humidity,
        wind: useNow ? current.wind_speed_10m : hourly[0].wind,
        gust: useNow ? current.wind_gusts_10m : hourly[0].wind,
        dir: useNow ? current.wind_direction_10m : 0,
        pressure: useNow ? current.surface_pressure : hourly[0].pressure,
        code: useNow ? current.weather_code : hourly[0].code
      }), "METEO");
      el("note").textContent = "Open-Meteo at " + lat + ", " + lon + ".";
    }).catch(function () { fail("Open-Meteo did not answer. Showing the sample."); });
  }

  function loadAccu() {
    if (!accuKey || !accuLocation) {
      el("note").textContent = "AccuWeather needs ?accuKey= and ?accuLocation=. Showing the sample.";
      usePack(samplePack(day), "SAMPLE");
      return;
    }
    var currentUrl = "https://dataservice.accuweather.com/currentconditions/v1/" +
      encodeURIComponent(accuLocation) + "?apikey=" + encodeURIComponent(accuKey) + "&details=true";
    var hourUrl = "https://dataservice.accuweather.com/forecasts/v1/hourly/12hour/" +
      encodeURIComponent(accuLocation) + "?apikey=" + encodeURIComponent(accuKey) + "&metric=true&details=true";
    Promise.all([fetch(currentUrl), fetch(hourUrl)]).then(function (pair) {
      return Promise.all(pair.map(function (res) { return res.json(); }));
    }).then(function (pair) {
      var current = pair[0][0] || {};
      var hourly = (pair[1] || []).map(function (row) {
        var stamp = row.DateTime || "";
        return {
          hour: stamp ? +stamp.slice(11, 13) : 0,
          temp: row.Temperature && row.Temperature.Value,
          humidity: row.RelativeHumidity,
          wind: row.Wind && row.Wind.Speed && row.Wind.Speed.Value,
          pressure: row.Pressure && row.Pressure.Metric && row.Pressure.Metric.Value || 1013,
          code: row.WeatherIcon > 12 ? 61 : 1
        };
      });
      if (!hourly.length) hourly = samplePack(day).hourly;
      usePack(fromHourly(hourly, {
        temp: current.Temperature && current.Temperature.Metric && current.Temperature.Metric.Value || hourly[0].temp,
        humidity: current.RelativeHumidity || hourly[0].humidity,
        wind: current.Wind && current.Wind.Speed && current.Wind.Speed.Metric && current.Wind.Speed.Metric.Value || hourly[0].wind,
        gust: current.WindGust && current.WindGust.Speed && current.WindGust.Speed.Metric && current.WindGust.Speed.Metric.Value || hourly[0].wind,
        dir: current.Wind && current.Wind.Direction && current.Wind.Direction.Degrees || 0,
        pressure: current.Pressure && current.Pressure.Metric && current.Pressure.Metric.Value || hourly[0].pressure,
        code: hourly[0].code
      }), "ACCU");
      el("note").textContent = "AccuWeather location " + accuLocation + ".";
    }).catch(function () { fail("AccuWeather did not answer. Showing the sample."); });
  }

  function load() {
    if (source === "station") loadStation();
    else if (source === "open") loadOpen();
    else if (source === "accu") loadAccu();
    else loadSample();
  }

  function shift(days) {
    day = new Date(day.getTime() + days * 86400000);
    load();
  }

  document.querySelectorAll("[data-source]").forEach(function (button) {
    button.addEventListener("click", function () { setSource(button.getAttribute("data-source")); });
  });
  document.querySelectorAll("[data-graph]").forEach(function (button) {
    button.addEventListener("click", function () {
      graph = button.getAttribute("data-graph");
      document.querySelectorAll("[data-graph]").forEach(function (other) {
        other.setAttribute("aria-pressed", other === button ? "true" : "false");
      });
      drawGraph();
    });
  });
  el("prev").addEventListener("click", function () { shift(-1); });
  el("next").addEventListener("click", function () { shift(1); });
  window.addEventListener("resize", drawGraph);
  var asked = params.get("source");
  if (asked === "station" || asked === "open" || asked === "accu" || asked === "sample") source = asked;
  setSource(source);
})();
