# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.1.1] - 2026-05-12

### Changed

- Renamed plugin to **OpenWeather** (`com.garrettfaucher.openweather`). Existing installations must be removed and reinstalled.
- Removed binary releases from the repository. Install by copying the `Sources/com.garrettfaucher.openweather.sdPlugin` directory manually.
- Updated author to Garrett Faucher.

## [3.1.0] - 2026-05-12

### Changed

- Weather icons now use [Meteocons](https://github.com/basmilius/weather-icons) (MIT) via jsDelivr CDN. Crisp SVGs with day/night variants for both WeatherAPI and OpenWeatherMap providers.

## [3.0.0] - 2026-05-12

### Added

- OpenDeck (Linux) support via a new Node.js backend (`plugin/main.js`)
- `CodePathLin`, `Nodejs.Version`, `linux` platform entry, and top-level `UUID` in manifest
- `package.json` declaring `ws` dependency

### Changed

- Split plugin backend into two entry points: `plugin/main.js` (Node.js, Linux/OpenDeck) and `plugin/main-browser.js` (browser, Mac/Windows). Mac/Windows behavior is unchanged.
- Fixed `FontSize` value type from string to number in manifest

## [2.1.2] - 2020-06-25

### Added

- New setting to round to nearest integer value of temperature by @thepaulstella

### Changed

- Force load settings on page start
- Update screenshot

## [2.1.1] - 2020-05-23

### Added

- New input to choose where to display the city name or hide it
- Fixed default values after plugin update by @jahands

### Changed

- make the weather icon smaller

## [2.1.0] - 2020-05-19

### Added

- New provider Open Map API for weather data
- Add weather Icon + city name in same canvas and render from it
- Display city name
- Generic link to "Get API Key" dependant on the selected provider
- Added badge of version

### Changed

- Align software and hardware display
- Fix small bugs

## [2.0.2] - 2020-04-25

### Changed

- New function to set default value for dropdown
- Cleaned javascript code

## [2.0.1] - 2020-04-20

### Added

- Catch failure in response from weatherAPI to display error alert
- Show the city name in the software title
- Initial gitignore and Changelog files

### Changed

- Updated manifest file (tooltip, author full name, author website, description, version bump)
- Force the city name to be transformed to lowercase
- Added a link in plugin to submit a bug report
- Screenshot for readme updated

### Removed

- hidden .idea folder has been deleted

## [2.0.0] - 2020-04-18

### Added

- Possible selection of temperature units (celsius or fahrenheit)
- Set frequency of fetching of data (on push, 10 minutes, 30 minutes, 1 hour)

### Changed

- Select provider drop down list
- Rework the whole script for fetching data while implementing setInterval to get relevant data

## [1.0.0] - 2020-04-16

### Added

- Initial structure of plugin
- link to weatherAPI to fetch data
- Inputs provided are API key and City

[1.0.0]: https://github.com/JaouherK/streamDeck-weatherPlugin/releases/tag/v0.5
[2.0.0]: https://github.com/JaouherK/streamDeck-weatherPlugin/releases/tag/v1.0
[2.0.1]: https://github.com/JaouherK/streamDeck-weatherPlugin/releases/tag/v2.0.1
[2.0.2]: https://github.com/JaouherK/streamDeck-weatherPlugin/releases/tag/v2.0.2
[2.1.0]: https://github.com/JaouherK/streamDeck-weatherPlugin/releases/tag/v2.1.0
[2.1.1]: https://github.com/JaouherK/streamDeck-weatherPlugin/releases/tag/v2.1.1
[2.1.2]: https://github.com/JaouherK/streamDeck-weatherPlugin/releases/tag/v2.1.2
[3.0.0]: https://github.com/JaouherK/streamDeck-weatherPlugin/releases/tag/v3.0.0
[3.1.0]: https://github.com/JaouherK/streamDeck-weatherPlugin/releases/tag/v3.1.0
[3.1.1]: https://github.com/garrettfaucher/streamDeck-weatherPlugin/releases/tag/v3.1.1
