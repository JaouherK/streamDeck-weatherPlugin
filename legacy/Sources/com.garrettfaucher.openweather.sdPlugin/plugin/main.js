const WebSocket = require("ws");

// OpenDeck launches plugins with: -port <p> -pluginUUID <u> -registerEvent <e> -info <json>
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  args[process.argv[i].replace(/^-/, "")] = process.argv[i + 1];
}

const port = args.port;
const pluginUUID = args.pluginUUID;
const registerEvent = args.registerEvent;

if (!port || !pluginUUID || !registerEvent) {
  console.error("Missing required args: -port, -pluginUUID, -registerEvent");
  process.exit(1);
}

let apiKey = "";
let provider = "";
const buttons = [];
const intervals = new Map();

const ws = new WebSocket(`ws://localhost:${port}`);

ws.on("open", () => {
  ws.send(JSON.stringify({ event: registerEvent, uuid: pluginUUID }));
});

ws.on("message", (data) => {
  const jsonObj = JSON.parse(data.toString());
  const context = jsonObj["context"];

  if (jsonObj["event"] === "willAppear") {
    buttons.push({ context, jsonObj });
    getGlobalSettings();
  } else if (jsonObj["event"] === "keyUp") {
    getWeather(jsonObj, context);
  } else if (jsonObj["event"] === "didReceiveGlobalSettings") {
    const settings = jsonObj.payload?.settings;
    if (settings?.apiKey) {
      apiKey = settings.apiKey;
      provider = settings.provider || "weatherApi";
      for (const button of buttons) {
        if (Object.keys(button.jsonObj.payload.settings).length > 0) {
          getWeather(button.jsonObj, button.context);
        }
      }
    }
  } else if (jsonObj["event"] === "keyDown") {
    getGlobalSettings();
  } else if (jsonObj["event"] === "didReceiveSettings") {
    if (apiKey && provider) {
      getWeather(jsonObj, context);
    }
  }
});

ws.on("error", (err) => console.error("WebSocket error:", err));

function send(obj) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj));
  }
}

function getGlobalSettings() {
  send({ event: "getGlobalSettings", context: pluginUUID });
}

function prepareUrl(cityName, unit) {
  const u = unit === "celsius" ? "metric" : "imperial";
  switch (provider) {
    case "weatherApi":
      return `https://api.weatherapi.com/v1/current.json?key=${apiKey}&q=${cityName}&aqi=no`;
    case "openWeatherMap":
      return `https://api.openweathermap.org/data/2.5/weather?q=${cityName}&appid=${apiKey}&units=${u}`;
  }
}

function prepareTemperature(response, unit, roundDegree) {
  switch (provider) {
    case "weatherApi": {
      const val = unit === "celsius" ? response.current.temp_c : response.current.temp_f;
      const suffix = unit === "celsius" ? "°C" : "°F";
      return val != null ? val.toFixed(roundDegree ? 0 : 2) + suffix : "NaN";
    }
    case "openWeatherMap": {
      const val = response.main.temp;
      const suffix = unit === "celsius" ? "°C" : "°F";
      return val != null ? val.toFixed(roundDegree ? 0 : 2) + suffix : "NaN";
    }
  }
}

const OWM_ICONS = {
  "01d": "clear-day",              "01n": "clear-night",
  "02d": "partly-cloudy-day",      "02n": "partly-cloudy-night",
  "03d": "cloudy",                 "03n": "cloudy",
  "04d": "overcast-day",           "04n": "overcast-night",
  "09d": "rain",                   "09n": "rain",
  "10d": "partly-cloudy-day-rain", "10n": "partly-cloudy-night-rain",
  "11d": "thunderstorms-day",      "11n": "thunderstorms-night",
  "13d": "snow",                   "13n": "snow",
  "50d": "mist",                   "50n": "mist",
};

const WAPI_ICONS = {
  1000: { day: "clear-day",                  night: "clear-night" },
  1003: { day: "partly-cloudy-day",          night: "partly-cloudy-night" },
  1006: "cloudy",
  1009: { day: "overcast-day",               night: "overcast-night" },
  1030: "mist",
  1063: { day: "partly-cloudy-day-rain",     night: "partly-cloudy-night-rain" },
  1066: { day: "partly-cloudy-day-snow",     night: "partly-cloudy-night-snow" },
  1069: { day: "partly-cloudy-day-sleet",    night: "partly-cloudy-night-sleet" },
  1072: { day: "partly-cloudy-day-sleet",    night: "partly-cloudy-night-sleet" },
  1087: { day: "thunderstorms-day",          night: "thunderstorms-night" },
  1114: "snow", 1117: "snow",
  1135: { day: "fog-day",                    night: "fog-night" },
  1147: { day: "fog-day",                    night: "fog-night" },
  1150: "drizzle", 1153: "drizzle",
  1168: "sleet",   1171: "sleet",
  1180: { day: "partly-cloudy-day-rain",     night: "partly-cloudy-night-rain" },
  1183: "rain", 1186: "rain", 1189: "rain", 1192: "rain", 1195: "rain",
  1198: "sleet", 1201: "sleet",
  1204: "sleet", 1207: "sleet",
  1210: { day: "partly-cloudy-day-snow",     night: "partly-cloudy-night-snow" },
  1213: "snow", 1216: "snow", 1219: "snow", 1222: "snow", 1225: "snow",
  1237: "hail",
  1240: "rain", 1243: "rain", 1246: "rain",
  1249: "sleet", 1252: "sleet",
  1255: "snow", 1258: "snow",
  1261: "hail", 1264: "hail",
  1273: { day: "thunderstorms-day-rain",     night: "thunderstorms-night-rain" },
  1276: { day: "thunderstorms-day-rain",     night: "thunderstorms-night-rain" },
  1279: { day: "thunderstorms-day-snow",     night: "thunderstorms-night-snow" },
  1282: { day: "thunderstorms-day-snow",     night: "thunderstorms-night-snow" },
};

function meteoconUrl(name) {
  return `https://cdn.jsdelivr.net/gh/basmilius/weather-icons@v2.0.0/production/fill/all/${name}.svg`;
}

function prepareIconUrl(response) {
  switch (provider) {
    case "weatherApi": {
      const code = response.current?.condition?.code;
      const isDay = response.current?.is_day === 1;
      const entry = WAPI_ICONS[code];
      if (!entry) return meteoconUrl("not-available");
      const name = typeof entry === "string" ? entry : (isDay ? entry.day : entry.night);
      return meteoconUrl(name);
    }
    case "openWeatherMap": {
      const code = response.weather?.[0]?.icon;
      return meteoconUrl(OWM_ICONS[code] || "not-available");
    }
  }
}

function getWeather(jsonObj, context) {
  const settings = jsonObj.payload?.settings;
  if (
    !settings?.cityName ||
    !settings?.unit ||
    !settings?.frequency ||
    !settings?.roundDegree
  ) {
    return;
  }

  const cityName = settings.cityName.toLowerCase();
  const unit = settings.unit;
  const roundDegree = settings.roundDegree === "true";
  const frequency =
    settings.frequency !== "0" ? parseInt(settings.frequency) : false;

  if (!cityName || !apiKey) {
    send({ event: "showAlert", context: jsonObj.context });
    return;
  }

  doFetch(context, cityName, unit, roundDegree);

  if (intervals.has(context)) {
    clearInterval(intervals.get(context));
    intervals.delete(context);
  }
  if (frequency) {
    intervals.set(context, setInterval(() => doFetch(context, cityName, unit, roundDegree), frequency));
  }
}

async function doFetch(context, cityName, unit, roundDegree) {
  const url = prepareUrl(cityName, unit);
  try {
    const res = await fetch(url);
    if (!res.ok) {
      send({ event: "showAlert", context });
      return;
    }
    const response = await res.json();
    const temperature = prepareTemperature(response, unit, roundDegree);

    send({ event: "setTitle", context, payload: { title: temperature } });

    const iconUrl = prepareIconUrl(response);
    if (iconUrl) {
      const imgRes = await fetch(iconUrl);
      const arrayBuffer = await imgRes.arrayBuffer();
      const contentType = imgRes.headers.get("content-type") || "image/png";
      const base64 = Buffer.from(arrayBuffer).toString("base64");
      send({
        event: "setImage",
        context,
        payload: { image: `data:${contentType};base64,${base64}` },
      });
    }
  } catch (err) {
    console.error("Weather fetch error:", err);
    send({ event: "showAlert", context });
  }
}
