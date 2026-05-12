# OpenWeather

A Stream Deck and OpenDeck plugin that displays current weather conditions and temperature for any city.

Supports WeatherAPI and OpenWeatherMap as data providers. Weather icons from [Meteocons](https://github.com/basmilius/weather-icons) by Bas Milius (MIT).


![screen](screenshot.png)

## Installation

### OpenDeck

Copy `Sources/com.garrettfaucher.openweather.sdPlugin` into your OpenDeck plugins directory:

```
~/.config/opendeck/plugins/
```

Then restart OpenDeck.

### Stream Deck (macOS / Windows)

Copy `Sources/com.garrettfaucher.openweather.sdPlugin` into your Stream Deck plugins directory:

- **macOS**: `~/Library/Application Support/com.elgato.StreamDeck/Plugins/`
- **Windows**: `%appdata%\Elgato\StreamDeck\Plugins\`

Then restart Stream Deck.

## Configuration

Once installed, drag the **OpenWeather** action onto a button and open its settings:

| Setting | Description |
|---|---|
| Provider | WeatherAPI or OpenWeatherMap |
| API Key | Your API key from the provider |
| City | City name to show weather for |
| Temperature unit | Celsius or Fahrenheit |
| Fetch frequency | How often to refresh (on press, 10 min, 30 min, 1 hr) |
| Display city name | Show city name on the button and where |
| Round to nearest degree | Toggle decimal places |

Get an API key: [WeatherAPI](https://www.weatherapi.com/my/) · [OpenWeatherMap](https://home.openweathermap.org/api_keys)

## Development

The plugin source lives in `Sources/com.garrettfaucher.openweather.sdPlugin`. Install dependencies before running:

```
cd Sources/com.garrettfaucher.openweather.sdPlugin
npm install
```

The Linux/OpenDeck backend is `plugin/main.js` (Node.js). The Mac/Windows backend is `plugin/main-browser.js` loaded by `plugin/main.html`.
