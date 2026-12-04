let websocket = null,
  uuid = null,
  actionInfo = {};

function connectElgatoStreamDeckSocket(
  inPort,
  inPropertyInspectorUUID,
  inRegisterEvent,
  inInfo,
  inActionInfo
) {
  uuid = inPropertyInspectorUUID;
  actionInfo = JSON.parse(inActionInfo);

  // See the note in plugin/main.js: OpenDeck binds IPv4-only.
  websocket = new WebSocket("ws://127.0.0.1:" + inPort);

  websocket.onopen = function () {
    // WebSocket is connected, register the Property Inspector
    let json = {
      event: inRegisterEvent,
      uuid: inPropertyInspectorUUID,
    };
    websocket.send(JSON.stringify(json));

    json = {
      event: "getSettings",
      context: uuid,
    };
    websocket.send(JSON.stringify(json));

    json = {
      event: "getGlobalSettings",
      context: uuid,
    };
    websocket.send(JSON.stringify(json));
  };

  websocket.onmessage = function (evt) {
    // Received message from Stream Deck
    const jsonObj = JSON.parse(evt.data);
    if (jsonObj.event === "didReceiveSettings") {
      const payload = jsonObj.payload.settings;
      initiateElement("cityName", payload.cityName);
      initiateElement("frequency", payload.frequency, 0);
      initiateElement("displayCity", payload.displayCity, 0);
      initiateElement("unit", payload.unit, "celsius");
      initiateElement("roundDegree", payload.roundDegree, "true");
    }
    if (jsonObj.event === "didReceiveGlobalSettings") {
      const payload = jsonObj.payload.settings;
      initiateElement("apiKey", payload.apiKey);
      initiateElement("provider", payload.provider, "weatherApi");
      applyProviderUi();
      const el = document.querySelector(".sdpi-wrapper");
      el && el.classList.remove("hidden");
    }
  };
}

function initiateElement(element, value, fallback = "") {
  if (typeof value === "undefined") {
    document.getElementById(element).value = fallback;
    return;
  }
  document.getElementById(element).value = value;
}

function updateSettings() {
  if (websocket && websocket.readyState === 1) {
    let payload = {};
    payload.cityName = document.getElementById("cityName").value;
    payload.frequency = document.getElementById("frequency").value;
    payload.unit = document.getElementById("unit").value;
    payload.roundDegree = document.getElementById("roundDegree").value;
    payload.displayCity = parseInt(
      document.getElementById("displayCity").value
    );
    const json = {
      event: "setSettings",
      context: uuid,
      payload: payload,
    };
    websocket.send(JSON.stringify(json));
  }
}

// Open-Meteo needs no account, so hide the key field and relabel the button
// rather than leaving a required-looking input that must stay empty.
function applyProviderUi() {
  const provider = document.getElementById("provider").value || "weatherApi";
  const keyless = provider === "openMeteo";

  const container = document.getElementById("apiKeyContainer");
  if (container) container.style.display = keyless ? "none" : "";

  const key = document.getElementById("apiKey");
  if (key) key.required = !keyless;

  const button = document.getElementById("apiKeyButton");
  if (button) {
    button.textContent = keyless ? "About Open-Meteo" : "Get my API key";
  }
}

function updateGlobal() {
  applyProviderUi();
  if (websocket && websocket.readyState === 1) {
    let payload = {};
    payload.provider = document.getElementById("provider").value;
    payload.apiKey = document.getElementById("apiKey").value;
    const json = {
      event: "setGlobalSettings",
      context: uuid,
      payload,
    };
    websocket.send(JSON.stringify(json));
  }
}

function openPage(site) {
  if (websocket && websocket.readyState === 1) {
    const json = {
      event: "openUrl",
      payload: {
        url: `https://${site}`,
      },
    };
    websocket.send(JSON.stringify(json));
  }
}

function getProviderUrl() {
  const provider = document.getElementById("provider").value || "weatherApi";
  let url;
  switch (provider) {
    case "weatherApi":
      url = "weatherapi.com/my/";
      break;
    case "openWeatherMap":
      url = "home.openweathermap.org/api_keys";
      break;
    case "openMeteo":
      url = "open-meteo.com/en/docs";
      break;
  }
  return url;
}
