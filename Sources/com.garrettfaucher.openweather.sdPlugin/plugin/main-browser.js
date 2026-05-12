let websocket = null,
  pluginUUID = null,
  apiKey = "",
  provider = "";

const buttons = [];

function connectElgatoStreamDeckSocket(
  inPort,
  inPluginUUID,
  inRegisterEvent,
  inInfo
) {
  pluginUUID = inPluginUUID;

  // Open the web socket
  websocket = new WebSocket("ws://localhost:" + inPort);

  websocket.onopen = function () {
    // WebSocket is connected, register the plugin
    const json = {
      event: inRegisterEvent,
      uuid: inPluginUUID,
    };

    websocket.send(JSON.stringify(json));
  };

  websocket.onmessage = function (evt) {
    // Received message from Stream Deck
    const jsonObj = JSON.parse(evt.data);
    const context = jsonObj["context"];
    if (jsonObj["event"] === "willAppear") {
      // Register buttons
      buttons.push({
        context: context,
        jsonObj: jsonObj
      })
      // Initialize with get GlobalSettings
      getGlobalSettings()
    }
    if (jsonObj["event"] === "keyUp") {
      getWeather(jsonObj, context)
    } else if (jsonObj["event"] === "didReceiveGlobalSettings") {
      if (
        jsonObj.payload.settings != null &&
        jsonObj.payload.settings.hasOwnProperty("apiKey")
      ) {
        apiKey = jsonObj.payload.settings["apiKey"];
        provider = jsonObj.payload.settings["provider"] || "weatherApi";
        // Auto Fetch Weather when initialized.
        if (buttons.length > 0) {
          for (const button of buttons) {
            // Check if button has settings
            if (Object.keys(button.jsonObj.payload.settings).length > 0) {
              getWeather(button.jsonObj, button.context)
            }
          }
        }
      }
    } else if (jsonObj["event"] === "keyDown") {
      getGlobalSettings()
    } else if (jsonObj["event"] === "didReceiveSettings") {
      // Fetch weather on change
      if (apiKey && provider) {
        getWeather(jsonObj, context)
      }
    }
  };
}

function getGlobalSettings () {
  const json = {
    event: "getGlobalSettings",
    context: pluginUUID,
  };

  websocket.send(JSON.stringify(json));
}

function getWeather (jsonObj, context) {
  let cityName = "";
  let unit = "";
  let displayCity = 0;
  let roundDegree = true;
  let frequency = null;

  if (
    jsonObj.payload.settings != null &&
    jsonObj.payload.settings.hasOwnProperty("cityName") &&
    jsonObj.payload.settings.hasOwnProperty("unit") &&
    jsonObj.payload.settings.hasOwnProperty("frequency") &&
    jsonObj.payload.settings.hasOwnProperty("roundDegree")

  ) {
    cityName = jsonObj.payload.settings["cityName"].toLowerCase();
    unit = jsonObj.payload.settings["unit"];
    displayCity = jsonObj.payload.settings["displayCity"];
    roundDegree = jsonObj.payload.settings["roundDegree"] === "true";
    frequency =
      jsonObj.payload.settings["frequency"] !== "0"
        ? parseInt(jsonObj.payload.settings["frequency"])
        : false;
  }

  if (cityName === "" || apiKey === "") {
    const json = {
      event: "showAlert",
      context: jsonObj.context,
    };
    websocket.send(JSON.stringify(json));
  } else {
    sendRequest(context, cityName, displayCity, unit, roundDegree);
    if (frequency) {
      setInterval(
        () => sendRequest(context, cityName, displayCity, unit, roundDegree),
        frequency
      );
    }
  }
}

function prepareUrl(cityName, unit) {
  let url;
  const u = unit === "celsius" ? "metric" : "imperial";
  switch (provider) {
    case "weatherApi":
      url = `https://api.weatherapi.com/v1/current.json?key=${apiKey}&q=${cityName}&aqi=no`;
      break;
    case "openWeatherMap":
      url = `https://api.openweathermap.org/data/2.5/weather?q=${cityName}&appid=${apiKey}&units=${u}`;
      break;
  }
  return url;
}

function prepareTemperature(response, unit, roundDegree) {
  let temp;
  switch (provider) {
    case "weatherApi":
      if (unit === "celsius") {
        temp = response.current.temp_c != null
          ? response.current.temp_c.toFixed(roundDegree ? 0 : 2) + "°C"
          : "NaN";
      }
      if (unit === "fahrenheit") {
        temp = response.current.temp_f != null
          ? response.current.temp_f.toFixed(roundDegree ? 0 : 2) + "°F"
          : "NaN";
      }
      break;
    case "openWeatherMap":
      if (unit === "celsius") {
        temp = response.main.temp != null
          ? response.main.temp.toFixed(roundDegree ? 0 : 2) + "°C"
          : "NaN";
      }
      if (unit === "fahrenheit") {
        temp = response.main.temp != null
          ? response.main.temp.toFixed(roundDegree ? 0 : 2) + "°F"
          : "NaN";
      }
      break;
  }
  return temp;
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
  return meteoconUrl("not-available");
}

function setImageAndCity(response, context, city, displayCity) {
  const url = prepareIconUrl(response);
  dataFromCanvasDraw(url, city, displayCity, (dataUrl) => {
    let json = {
      event: "setImage",
      context,
      payload: {
        image: dataUrl,
      },
    };
    websocket.send(JSON.stringify(json));
  });

  return url;
}

function sendRequest(context, cityName, displayCity, unit, roundDegree) {
  const request = new XMLHttpRequest();
  const url = prepareUrl(cityName, unit);
  request.open("GET", url);
  request.send();
  request.onreadystatechange = function () {
    if (request.readyState === XMLHttpRequest.DONE) {
      if (request.status === 200) {
        const response = JSON.parse(request.responseText);
        const temperature = prepareTemperature(response, unit, roundDegree);

        let jsonDeck = {
          event: "setTitle",
          context,
          payload: {
            title: temperature,
          },
        };

        websocket.send(JSON.stringify(jsonDeck));

        setImageAndCity(response, context, cityName, displayCity);
      } else {
        const json = {
          event: "showAlert",
          context,
        };
        websocket.send(JSON.stringify(json));
      }
    }
  };
}

function dataFromCanvasDraw(url, city, displayCity = 0, callback) {
  const canvas = document.getElementById("idCanvas");
  const context = canvas.getContext("2d");
  let imageObj = new Image();
  imageObj.setAttribute("crossOrigin", "anonymous");

  imageObj.onload = ((city, displayCity) => {
    const canvas = document.getElementById("idCanvas");
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      imageObj,
      0,
      0,
      imageObj.width,
      imageObj.height,
      5,
      10,
      canvas.width - 10,
      canvas.height - 20
    );
    if (displayCity !== 0) {
      context.font = "small-caps bold 13px Arial";
      context.fillStyle = "white";
      let align = "right";
      let x = 65;
      let y = 13;
      switch (displayCity) {
        case 1:
          x = 10;
          align = "left";
          break;
        case 3:
          x = 10;
          y = 65;
          align = "left";
          break;
        case 4:
          y = 65;
          break;
      }
      context.textAlign = align;
      context.fillText(city, x, y);
    }
    const dataURL = canvas.toDataURL();
    callback(dataURL);
  }).bind(this, city, displayCity);
  imageObj.src = url;
}
