/// Map OWM icon codes to Bas Milius meteocon names.
/// Code is the `weather[0].icon` field from the OWM API response (e.g. "01d").
pub fn owm_icon(code: &str) -> &'static str {
	match code {
		"01d" => "clear-day",
		"01n" => "clear-night",
		"02d" => "partly-cloudy-day",
		"02n" => "partly-cloudy-night",
		"03d" | "03n" => "cloudy",
		"04d" => "overcast-day",
		"04n" => "overcast-night",
		"09d" | "09n" => "rain",
		"10d" => "partly-cloudy-day-rain",
		"10n" => "partly-cloudy-night-rain",
		"11d" => "thunderstorms-day",
		"11n" => "thunderstorms-night",
		"13d" | "13n" => "snow",
		"50d" | "50n" => "mist",
		_ => "not-available",
	}
}

/// Map WeatherAPI condition codes to Bas Milius meteocon names.
/// `is_day` is true when `response.current.is_day == 1`.
pub fn wapi_icon(code: u32, is_day: bool) -> &'static str {
	match (code, is_day) {
		(1000, true) => "clear-day",
		(1000, false) => "clear-night",
		(1003, true) => "partly-cloudy-day",
		(1003, false) => "partly-cloudy-night",
		(1006, _) => "cloudy",
		(1009, true) => "overcast-day",
		(1009, false) => "overcast-night",
		(1030, _) => "mist",
		(1063, true) => "partly-cloudy-day-rain",
		(1063, false) => "partly-cloudy-night-rain",
		(1066, true) => "partly-cloudy-day-snow",
		(1066, false) => "partly-cloudy-night-snow",
		(1069, true) | (1072, true) => "partly-cloudy-day-sleet",
		(1069, false) | (1072, false) => "partly-cloudy-night-sleet",
		(1087, true) => "thunderstorms-day",
		(1087, false) => "thunderstorms-night",
		(1114, _) | (1117, _) => "snow",
		(1135, true) | (1147, true) => "fog-day",
		(1135, false) | (1147, false) => "fog-night",
		(1150, _) | (1153, _) => "drizzle",
		(1168, _) | (1171, _) => "sleet",
		(1180, true) | (1183, _) | (1186, _) | (1189, _) | (1192, _) | (1195, _) => "rain",
		(1180, false) => "partly-cloudy-night-rain",
		(1198, _) | (1201, _) => "sleet",
		(1204, _) | (1207, _) => "sleet",
		(1210, true) => "partly-cloudy-day-snow",
		(1210, false) => "partly-cloudy-night-snow",
		(1213, _) | (1216, _) | (1219, _) | (1222, _) | (1225, _) => "snow",
		(1237, _) => "hail",
		(1240, _) | (1243, _) | (1246, _) => "rain",
		(1249, _) | (1252, _) => "sleet",
		(1255, _) | (1258, _) => "snow",
		(1261, _) | (1264, _) => "hail",
		(1273, true) | (1276, true) => "thunderstorms-day-rain",
		(1273, false) | (1276, false) => "thunderstorms-night-rain",
		(1279, true) | (1282, true) => "thunderstorms-day-snow",
		(1279, false) | (1282, false) => "thunderstorms-night-snow",
		_ => "not-available",
	}
}

pub fn meteocon_url(name: &str) -> String {
	format!(
		"https://cdn.jsdelivr.net/gh/basmilius/weather-icons@v2.0.0/production/fill/animated/{name}.svg"
	)
}
