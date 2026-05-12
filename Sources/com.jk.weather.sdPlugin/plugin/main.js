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

function prepareIconUrl(response) {
  switch (provider) {
    case "weatherApi":
      return response.current?.condition?.icon
        ? "https:" + response.current.condition.icon
        : null;
    case "openWeatherMap":
      return response.weather?.[0]?.icon
        ? `https://openweathermap.org/img/wn/${response.weather[0].icon}.png`
        : null;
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
  if (frequency) {
    setInterval(() => doFetch(context, cityName, unit, roundDegree), frequency);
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
