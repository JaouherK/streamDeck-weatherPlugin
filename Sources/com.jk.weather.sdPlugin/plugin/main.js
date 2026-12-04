let websocket = null,
  pluginUUID = null,
  apiKey = "",
  provider = "";

// One entry per visible button, keyed by its context.
// { settings: {...}, nextFetch: <epoch ms> | Infinity }
const instances = {};

// When each context last fetched, keyed by context. Unlike `instances` this
// survives willDisappear: a hidden button has no timer, so on its way back it
// needs to know how old its data actually is. Without this, every page switch
// restarted the countdown from zero and a 30-minute interval never fired.
const lastFetched = {};

// Last successful reading per context: { cityName, unit, roundDegree,
// temperature, iconUrl }. Lets a display-only settings change redraw at once.
const lastData = {};

// Instead of one long setInterval per button we poll on a short tick and compare
// against a deadline, so a late or coalesced tick still fires, just late.
// (The hidden webview turned out not to throttle timers -- what actually broke
// long intervals was willDisappear, handled by lastFetched above.)
const TICK_MS = 15000;

// A deadline is set from the moment its fetch runs, which is a few ms after the
// tick that triggered it sampled the clock. Every frequency is a whole number of
// ticks, so that few ms puts the deadline just out of reach of the tick that
// should have caught it, and each cycle runs one full tick late. Let a tick
// claim a deadline it is about to reach.
const TICK_SLOP_MS = TICK_MS / 2;

// Open-Meteo addresses locations by coordinate, not by name, so a city is
// geocoded once and the answer kept for the life of the plugin. Cities do not
// move, and this keeps the extra request off the refresh path.
const geocodeCache = {};

// Open-Meteo reports a WMO weather code rather than an icon URL. Map it onto the
// OpenWeatherMap icon set the other provider already uses: the look stays
// consistent between providers, and those icon files are public static assets
// that need no API key. Codes are from the WMO interpretation table in the
// Open-Meteo docs; anything unmapped falls through to the bundled default.
const WMO_ICON = {
  0: "01", // clear sky
  1: "02",
  2: "03",
  3: "04", // mainly clear -> overcast
  45: "50",
  48: "50", // fog
  51: "09",
  53: "09",
  55: "09", // drizzle
  56: "09",
  57: "09", // freezing drizzle
  61: "10",
  63: "10",
  65: "10", // rain
  66: "10",
  67: "10", // freezing rain
  71: "13",
  73: "13",
  75: "13",
  77: "13", // snow
  80: "09",
  81: "09",
  82: "09", // rain showers
  85: "13",
  86: "13", // snow showers
  95: "11",
  96: "11",
  99: "11", // thunderstorm
};

// Open-Meteo is keyless for non-commercial use, so the "waiting for an API key"
// path must not apply to it.
function providerNeedsKey() {
  return provider !== "openMeteo";
}

function log(message) {
  console.log(message);
  if (websocket && websocket.readyState === 1) {
    websocket.send(
      JSON.stringify({
        event: "logMessage",
        // OpenDeck already prefixes these with the plugin name.
        payload: { message },
      })
    );
  }
}

function connectElgatoStreamDeckSocket(
  inPort,
  inPluginUUID,
  inRegisterEvent,
  inInfo
) {
  pluginUUID = inPluginUUID;

  // Open the web socket
  // 127.0.0.1, not "localhost": OpenDeck binds 0.0.0.0, which is IPv4 only,
  // and on Linux "localhost" normally resolves to ::1 first - where nothing
  // is listening. Chromium would fall back eventually, but this skips the
  // stall entirely and matches what the OpenDeck SDK itself uses.
  websocket = new WebSocket("ws://127.0.0.1:" + inPort);

  websocket.onopen = function () {
    // WebSocket is connected, register the plugin
    const json = {
      event: inRegisterEvent,
      uuid: inPluginUUID,
    };

    websocket.send(JSON.stringify(json));

    // Pull the API key straight away rather than waiting for a key press,
    // otherwise the first scheduled fetch has nothing to authenticate with.
    requestGlobalSettings();
  };

  websocket.onmessage = function (evt) {
    // Received message from Stream Deck
    const jsonObj = JSON.parse(evt.data);
    const context = jsonObj["context"];
    const event = jsonObj["event"];

    if (event === "willAppear") {
      const settings = readSettings(jsonObj.payload);
      // OpenDeck sends willAppear twice per button on startup. Re-arming on
      // the second one would fire a duplicate request and push the deadline
      // out, so keep the schedule an unchanged button already has.
      const existing = instances[context];
      if (existing && sameSettings(existing.settings, settings)) {
        log(`${context} appeared again, keeping existing schedule`);
        return;
      }
      instances[context] = { settings, nextFetch: Infinity };
      log(
        `${context} appeared: city=${settings.cityName} frequency=${settings.frequency}ms`
      );
      // "On push" buttons keep their old behaviour and wait for a press.
      if (settings.frequency > 0) resume(context);
    } else if (event === "willDisappear") {
      // A hidden button stops fetching -- nobody can see it, and refreshing
      // it anyway just burns API calls. Its last-fetch time stays behind so
      // resume() can pick the countdown back up where it left off.
      log(`${context} disappeared, holding ${describeAge(context)}`);
      delete instances[context];
    } else if (event === "didReceiveSettings") {
      const settings = readSettings(jsonObj.payload);
      const entry = instances[context] || (instances[context] = {});
      entry.settings = settings;
      entry.nextFetch = Infinity;
      log(
        `${context} settings changed: city=${settings.cityName} frequency=${settings.frequency}ms`
      );
      // Reflect a settings change immediately so the property inspector
      // gives feedback without needing a press.
      if (settings.frequency > 0) {
        refresh(context);
      } else {
        // "On push" buttons don't fetch here, but a display-only change
        // (city position, spelling of the name) can be redrawn from the
        // data already held, so the option visibly takes effect.
        const last = lastData[context];
        if (
          last &&
          last.cityName === settings.cityName &&
          last.unit === settings.unit &&
          last.roundDegree === settings.roundDegree
        ) {
          render(context, settings);
        }
      }
    } else if (event === "keyUp") {
      const settings = readSettings(jsonObj.payload);
      const entry = instances[context] || (instances[context] = {});
      entry.settings = settings;
      refresh(context, { alertOnMisconfig: true });
    } else if (event === "didReceiveGlobalSettings") {
      // The provider must be picked up even when no key has ever been
      // typed, otherwise selecting keyless Open-Meteo on a fresh install
      // would leave the provider unset.
      const globals = jsonObj.payload && jsonObj.payload.settings;
      if (globals != null) {
        if (globals.hasOwnProperty("apiKey")) apiKey = globals["apiKey"];
        provider = globals["provider"] || "weatherApi";
      }
    } else if (event === "keyDown") {
      requestGlobalSettings();
    }
  };

  websocket.onclose = function () {
    log("websocket closed");
  };

  setInterval(tick, TICK_MS);
}

function requestGlobalSettings() {
  if (websocket && websocket.readyState === 1) {
    websocket.send(
      JSON.stringify({ event: "getGlobalSettings", context: pluginUUID })
    );
  }
}

function readSettings(payload) {
  const s = (payload && payload.settings) || {};
  return {
    cityName: (s.cityName || "").toLowerCase(),
    // What the button shows: the name as typed. cityName is lowercased for
    // the request and the geocode cache only.
    cityLabel: (s.cityName || "").trim(),
    unit: s.unit || "celsius",
    displayCity: parseInt(s.displayCity, 10) || 0,
    roundDegree:
      s.roundDegree === undefined ? true : String(s.roundDegree) === "true",
    frequency: parseInt(s.frequency, 10) || 0,
  };
}

function sameSettings(a, b) {
  if (!a || !b) return false;
  return (
    a.cityName === b.cityName &&
    a.cityLabel === b.cityLabel &&
    a.unit === b.unit &&
    a.displayCity === b.displayCity &&
    a.roundDegree === b.roundDegree &&
    a.frequency === b.frequency
  );
}

// Bring a button that just came into view back onto its schedule. Freshness is
// measured in wall-clock age, not in how long the button was on screen, so this
// is also self-correcting after sleep, hibernate or an OpenDeck restart.
function resume(context) {
  const entry = instances[context];
  if (!entry || !entry.settings) return;
  const last = lastFetched[context];
  const age = last === undefined ? Infinity : Date.now() - last;

  if (age >= entry.settings.frequency) {
    refresh(context);
    return;
  }

  entry.nextFetch = last + entry.settings.frequency;
  log(
    `${context} still fresh (${describeAge(
      context
    )}), next fetch in ${Math.round((entry.nextFetch - Date.now()) / 1000)}s`
  );
}

function describeAge(context) {
  const last = lastFetched[context];
  if (last === undefined) return "no data yet";
  return `data ${Math.round((Date.now() - last) / 1000)}s old`;
}

function tick() {
  const now = Date.now();

  for (const context in instances) {
    const entry = instances[context];
    if (
      entry &&
      entry.nextFetch !== Infinity &&
      now >= entry.nextFetch - TICK_SLOP_MS
    ) {
      const skew = now - entry.nextFetch;
      log(
        `scheduled refresh for ${context} (${
          skew >= 0 ? skew + "ms late" : -skew + "ms early"
        })`
      );
      refresh(context);
    }
  }
}

function refresh(context, options) {
  const entry = instances[context];
  if (!entry || !entry.settings) return;
  const settings = entry.settings;
  const now = Date.now();

  // Schedule the next run first, so an early return can't leave the button
  // stuck with no future fetch.
  entry.nextFetch =
    settings.frequency > 0 ? now + settings.frequency : Infinity;

  const needsKey = providerNeedsKey();
  if (settings.cityName === "" || (needsKey && apiKey === "")) {
    if (needsKey && apiKey === "") {
      requestGlobalSettings();
      // Retry a few times in case the key is merely still in flight, but
      // give up rather than spin forever when none has been configured.
      entry.keyRetries = (entry.keyRetries || 0) + 1;
      if (settings.cityName !== "" && entry.keyRetries <= 5) {
        entry.nextFetch = now + 3000;
      } else if (entry.keyRetries > 5) {
        log("giving up waiting for an API key");
      }
    }
    if (options && options.alertOnMisconfig) showAlert(context);
    return;
  }

  entry.keyRetries = 0;
  // Only a real attempt counts as fresh -- a missing city or API key must not
  // make the button look up to date to resume().
  lastFetched[context] = now;
  sendRequest(context, settings);
}

function showAlert(context) {
  if (websocket && websocket.readyState === 1) {
    websocket.send(JSON.stringify({ event: "showAlert", context }));
  }
}

function prepareUrl(cityName, unit, coords) {
  let url;
  const u = unit === "celsius" ? "metric" : "imperial";
  // A city with a space or an ampersand in it used to go into the query string
  // raw. Encode it.
  const q = encodeURIComponent(cityName);
  switch (provider) {
    case "weatherApi":
      url = `https://api.weatherapi.com/v1/current.json?key=${apiKey}&q=${q}&aqi=no`;
      break;
    case "openWeatherMap":
      url = `https://api.openweathermap.org/data/2.5/weather?q=${q}&appid=${apiKey}&units=${u}`;
      break;
    case "openMeteo":
      url =
        `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude}` +
        `&longitude=${coords.longitude}` +
        `&current=temperature_2m,weather_code,is_day` +
        `&temperature_unit=${unit === "celsius" ? "celsius" : "fahrenheit"}` +
        `&timezone=auto`;
      break;
  }
  return url;
}

// Turn a city name into coordinates through Open-Meteo's geocoder, caching the
// result. Calls back with null when the city cannot be resolved.
function geocode(cityName, callback) {
  const cached = geocodeCache[cityName];
  if (cached) {
    callback(cached);
    return;
  }
  const request = new XMLHttpRequest();
  request.open(
    "GET",
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      cityName
    )}&count=1&language=en&format=json`
  );
  request.onreadystatechange = function () {
    if (request.readyState !== XMLHttpRequest.DONE) return;
    if (request.status !== 200) {
      log(`geocoding ${cityName} failed with status ${request.status}`);
      callback(null);
      return;
    }
    let response;
    try {
      response = JSON.parse(request.responseText);
    } catch (err) {
      log(`geocoding ${cityName} returned unparseable JSON`);
      callback(null);
      return;
    }
    // An unknown city comes back with no `results` key at all rather than an
    // empty array, so check for the key before indexing it.
    const hit = response.results && response.results[0];
    if (!hit) {
      callback(null);
      return;
    }
    const coords = { latitude: hit.latitude, longitude: hit.longitude };
    geocodeCache[cityName] = coords;
    log(
      `geocoded ${cityName} to ${coords.latitude},${coords.longitude} (${
        hit.name
      }, ${hit.country || "?"})`
    );
    callback(coords);
  };
  request.send();
}

// The old per-provider code tested the temperature for truthiness, so a reading
// of exactly 0 was falsy and displayed as "NaN". Check the type instead.
function formatTemperature(value, unit, roundDegree) {
  if (typeof value !== "number" || !isFinite(value)) return "NaN";
  return (
    value.toFixed(roundDegree ? 0 : 2) + (unit === "celsius" ? "°C" : "°F")
  );
}

function prepareTemperature(response, unit, roundDegree) {
  let temp;
  switch (provider) {
    case "weatherApi":
      // weatherApi returns both scales regardless of what was requested.
      temp = formatTemperature(
        unit === "celsius" ? response.current.temp_c : response.current.temp_f,
        unit,
        roundDegree
      );
      break;
    case "openWeatherMap":
      temp = formatTemperature(response.main.temp, unit, roundDegree);
      break;
    case "openMeteo":
      temp = formatTemperature(
        response.current.temperature_2m,
        unit,
        roundDegree
      );
      break;
  }
  return temp;
}

// Draw the button from the last reading: temperature as the title, icon plus
// the city overlay as the image.
function render(context, settings) {
  const last = lastData[context];
  if (!last) return;
  websocket.send(
    JSON.stringify({
      event: "setTitle",
      context,
      payload: { title: last.temperature },
    })
  );
  dataFromCanvasDraw(
    last.iconUrl,
    settings.cityLabel,
    settings.displayCity,
    (dataUrl) => {
      websocket.send(
        JSON.stringify({
          event: "setImage",
          context,
          payload: { image: dataUrl },
        })
      );
    }
  );
}

function iconUrlFor(response) {
  let url;
  const defaultImg =
    "https://raw.githubusercontent.com/JaouherK/streamDeck-weatherPlugin/master/Sources/com.jk.weather.sdPlugin/resources/actionIcon.png";
  switch (provider) {
    case "weatherApi":
      url =
        response.current.condition.icon != null
          ? "https:" + response.current.condition.icon
          : defaultImg;
      break;
    case "openWeatherMap":
      url =
        response.weather[0].icon != null
          ? "https://openweathermap.org/img/wn/" +
            response.weather[0].icon +
            ".png"
          : defaultImg;
      break;
    case "openMeteo": {
      const icon = WMO_ICON[response.current.weather_code];
      url = icon
        ? "https://openweathermap.org/img/wn/" +
          icon +
          (response.current.is_day ? "d" : "n") +
          ".png"
        : defaultImg;
      break;
    }
  }
  return url;
}

function sendRequest(context, settings) {
  // Open-Meteo takes coordinates, so a city has to be resolved first. Every
  // other provider queries by name and goes straight out.
  if (provider === "openMeteo") {
    geocode(settings.cityName, (coords) => {
      if (!coords) {
        log(`${settings.cityName} was not found by the Open-Meteo geocoder`);
        showAlert(context);
        return;
      }
      fetchWeather(
        context,
        settings,
        prepareUrl(settings.cityName, settings.unit, coords)
      );
    });
    return;
  }
  fetchWeather(context, settings, prepareUrl(settings.cityName, settings.unit));
}

function fetchWeather(context, settings, url) {
  const { cityName, unit, roundDegree } = settings;
  const request = new XMLHttpRequest();
  request.open("GET", url);
  // Registered before send(), not after - the old order only worked because a
  // response cannot arrive synchronously.
  request.onreadystatechange = function () {
    if (request.readyState === XMLHttpRequest.DONE) {
      if (request.status === 200) {
        const response = JSON.parse(request.responseText);
        const temperature = prepareTemperature(response, unit, roundDegree);
        lastData[context] = {
          cityName,
          unit,
          roundDegree,
          temperature,
          iconUrl: iconUrlFor(response),
        };
        log(`${context} updated to ${temperature}`);
        // Draw with the button's current settings, not the ones this
        // request started with, in case they changed in flight.
        const entry = instances[context];
        render(context, (entry && entry.settings) || settings);
      } else {
        log(`request for ${cityName} failed with status ${request.status}`);
        showAlert(context);
      }
    }
  };
  request.send();
}

function dataFromCanvasDraw(url, city, displayCity = 0, callback) {
  const canvas = document.getElementById("idCanvas");
  const context = canvas.getContext("2d");
  let imageObj = new Image();
  imageObj.setAttribute("crossOrigin", "anonymous");

  // Only onload was handled, so an icon that failed to load meant the callback
  // never ran and no image was ever set. Fall back to the bundled icon once.
  let triedFallback = false;
  imageObj.onerror = function () {
    if (triedFallback) {
      log(`icon failed to load: ${url}`);
      return;
    }
    triedFallback = true;
    imageObj.src = "../resources/actionIcon.png";
  };

  imageObj.onload = ((city, displayCity) => {
    const canvas = document.getElementById("idCanvas");
    // Layout was written for a 70px canvas; scale it to whatever size the
    // canvas is (main.html now uses 144px so the text stays sharp).
    const s = canvas.width / 70;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      imageObj,
      0,
      0,
      imageObj.width,
      imageObj.height,
      5 * s,
      10 * s,
      canvas.width - 10 * s,
      canvas.height - 20 * s
    );
    // 1 top left, 2 top right, 3 bottom left, 4 bottom right,
    // 5 top centre, 6 bottom centre (added after 1-4, so saved values keep
    // their meaning).
    if (displayCity >= 1 && displayCity <= 6 && city) {
      const left = displayCity === 1 || displayCity === 3;
      const centre = displayCity === 5 || displayCity === 6;
      const bottom =
        displayCity === 3 || displayCity === 4 || displayCity === 6;
      // At a fixed 13px a name like "Bucharest" was wider than the whole
      // key, so it ran edge to edge and left/right looked the same. Shrink
      // it to at most 3/4 of the width, then shorten it with an ellipsis,
      // so it really sits in the chosen corner.
      const maxWidth = canvas.width * 0.75;
      // Arial is a Microsoft font and is absent on a stock Arch or Mint
      // install. Liberation Sans is metric-compatible with it, so the
      // overlay keeps its size and spacing; DejaVu Sans is the universal
      // backstop. Windows and macOS still pick Arial.
      const fontFor = (px) =>
        `small-caps bold ${px}px Arial, "Liberation Sans", "DejaVu Sans", sans-serif`;
      let px = 13 * s;
      context.font = fontFor(px);
      while (context.measureText(city).width > maxWidth && px > 9 * s) {
        px -= 0.5;
        context.font = fontFor(px);
      }
      let text = city;
      if (context.measureText(text).width > maxWidth) {
        while (
          text.length > 1 &&
          context.measureText(text + "…").width > maxWidth
        ) {
          text = text.slice(0, -1);
        }
        text += "…";
      }
      context.textAlign = centre ? "center" : left ? "left" : "right";
      context.textBaseline = bottom ? "bottom" : "top";
      const x = centre ? canvas.width / 2 : left ? 3 * s : canvas.width - 3 * s;
      const y = bottom ? canvas.height - 2 * s : 2 * s;
      // Dark outline so white text stays readable over a light icon.
      context.lineJoin = "round";
      context.lineWidth = 2 * s;
      context.strokeStyle = "black";
      context.strokeText(text, x, y);
      context.fillStyle = "white";
      context.fillText(text, x, y);
    }
    const dataURL = canvas.toDataURL();
    callback(dataURL);
  }).bind(this, city, displayCity);
  imageObj.src = url;
}
