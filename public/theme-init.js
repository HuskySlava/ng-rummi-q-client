// Applies the saved settings before the first paint. ThemeService and SettingsService use the same
// keys. It is a file of its own because the content policy of the page blocks inline scripts.
try {
	var theme = localStorage.getItem("rq-theme");
	if (theme === "light" || theme === "dark") {
		document.documentElement.setAttribute("data-theme", theme);
	}
	var settings = JSON.parse(localStorage.getItem("rummi-q.settings")) || {};
	if (settings.motion === "off") {
		document.documentElement.setAttribute("data-motion", "reduced");
	}
	if (settings.tileSize === "larger") {
		document.documentElement.setAttribute("data-tile-size", "larger");
	}
} catch (e) {}
