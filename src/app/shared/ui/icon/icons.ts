const SPEAKER = "M4 9.5v5h3.5l4.5 4v-13l-4.5 4z";

/** Our own icons: one SVG path each, drawn as strokes on a 24 px grid. */
export const ICONS = {
	back: "M19 12H5M11 6l-6 6 6 6",
	next: "M5 12h14M13 6l6 6-6 6",
	menu: "M4 7h16M4 12h16M4 17h16",
	settings:
		"M4 7.5h8M18 7.5h2M4 16.5h2M12 16.5h8M18 7.5a3 3 0 0 1-6 0a3 3 0 0 1 6 0zM12 16.5a3 3 0 0 1-6 0a3 3 0 0 1 6 0z",
	copy: "M10 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2",
	check: "M5 12.5l4.5 4.5L19 7.5",
	close: "M6 6l12 12M18 6L6 18",
	"sound-on": `${SPEAKER}M15.5 9a4.25 4.25 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11`,
	"sound-off": `${SPEAKER}M16 9.5l5 5M21 9.5l-5 5`,
	sun: "M16 12a4 4 0 0 1-8 0a4 4 0 0 1 8 0zM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1",
	moon: "M20 14.5A8.5 8.5 0 1 1 9.5 4A7.5 7.5 0 0 0 20 14.5z",
	system: "M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM12 16v4M8.5 20h7",
	sort: "M4 7h9M4 12h6M4 17h3M17 6v12M13.5 14.5L17 18l3.5-3.5",
	undo: "M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10H9",
	hint: "M9 16.5c0-1.6-.9-2.4-1.7-3.4a6 6 0 1 1 9.4 0c-.8 1-1.7 1.8-1.7 3.4zM10 20h4",
	bot: "M7 8h10a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3zM12 8V4.5M9 12.5v1M15 12.5v1M10 16h4",
	crown: "M4 8l4 4 4-6.5 4 6.5 4-4-1.5 10h-13z",
} as const;

/** The name of an icon that `rq-icon` can draw. */
export type IconName = keyof typeof ICONS;
