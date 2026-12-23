import { TestBed } from "@angular/core/testing";
import { SettingsService } from "./settings.service";

const KEY = "rummi-q.settings";

describe("SettingsService", () => {
	let values: Map<string, string>;

	beforeEach(() => {
		values = new Map();
		vi.stubGlobal("localStorage", {
			getItem: (key: string) => values.get(key) ?? null,
			setItem: (key: string, value: string) => void values.set(key, value),
		});
	});

	afterEach(() => vi.unstubAllGlobals());

	it("has motion on by default", () => {
		expect(TestBed.inject(SettingsService).motion()).toBe("on");
	});

	it("reads what was saved", () => {
		values.set(KEY, '{"motion":"off"}');
		expect(TestBed.inject(SettingsService).motion()).toBe("off");
	});

	it("changes and saves the setting", () => {
		const settings = TestBed.inject(SettingsService);
		settings.setMotion("off");
		expect(settings.motion()).toBe("off");
		expect(values.get(KEY)).toBe('{"motion":"off"}');
	});

	it.each(["not json", "null", "[1]", '"off"', '{"motion":"fast"}'])(
		"ignores a saved %s",
		(text) => {
			values.set(KEY, text);
			const settings = TestBed.inject(SettingsService);
			expect(settings.motion()).toBe("on");
			settings.setMotion("off");
			expect(JSON.parse(values.get(KEY) ?? "")).toEqual({ motion: "off" });
		},
	);

	it("keeps fields that it doesn't know", () => {
		values.set(KEY, '{"speed":"fast","motion":"off"}');
		TestBed.inject(SettingsService).setMotion("on");
		expect(JSON.parse(values.get(KEY) ?? "")).toEqual({ speed: "fast", motion: "on" });
	});

	it("has sound on by default, and remembers it next to the motion", () => {
		const settings = TestBed.inject(SettingsService);
		expect(settings.sound()).toBe(true);
		settings.setMotion("off");
		settings.setSound(false);
		expect(settings.sound()).toBe(false);

		TestBed.resetTestingModule();
		const next = TestBed.inject(SettingsService);
		expect([next.sound(), next.motion()]).toEqual([false, "off"]);
		next.setSound(true);
		expect(JSON.parse(values.get(KEY) ?? "")).toEqual({ sound: true, motion: "off" });
	});

	it.each(["not json", "null", '{"sound":"loud"}'])("has sound on with a saved %s", (text) => {
		values.set(KEY, text);
		expect(TestBed.inject(SettingsService).sound()).toBe(true);
	});

	describe("the tile size", () => {
		const attribute = () => document.documentElement.getAttribute("data-tile-size");

		afterEach(() => document.documentElement.removeAttribute("data-tile-size"));

		it.each(["{}", "not json", '{"tileSize":"huge"}'])("is auto with a saved %s", (text) => {
			values.set(KEY, text);
			document.documentElement.setAttribute("data-tile-size", "larger");
			expect(TestBed.inject(SettingsService).tileSize()).toBe("auto");
			expect(attribute()).toBeNull();
		});

		it("applies a saved one", () => {
			values.set(KEY, '{"tileSize":"larger"}');
			expect(TestBed.inject(SettingsService).tileSize()).toBe("larger");
			expect(attribute()).toBe("larger");
		});

		it("changes at once, and is saved next to the others", () => {
			const settings = TestBed.inject(SettingsService);
			settings.setMotion("off");
			settings.setTileSize("larger");
			expect(settings.tileSize()).toBe("larger");
			expect(attribute()).toBe("larger");
			expect(JSON.parse(values.get(KEY) ?? "")).toEqual({
				motion: "off",
				tileSize: "larger",
			});
			settings.setTileSize("auto");
			expect(settings.tileSize()).toBe("auto");
			expect(attribute()).toBeNull();
		});
	});

	describe("the time per turn", () => {
		it("is a minute by default", () => {
			expect(TestBed.inject(SettingsService).turnSeconds()).toBe(60);
		});

		it.each([30, 60, 120, 0] as const)("remembers %s next to the others", (seconds) => {
			const settings = TestBed.inject(SettingsService);
			settings.setMotion("off");
			settings.setTurnSeconds(seconds);
			expect(settings.turnSeconds()).toBe(seconds);
			expect(JSON.parse(values.get(KEY) ?? "")).toEqual({
				motion: "off",
				turnSeconds: seconds,
			});

			TestBed.resetTestingModule();
			const next = TestBed.inject(SettingsService);
			expect([next.turnSeconds(), next.motion()]).toEqual([seconds, "off"]);
		});

		it.each(['{"turnSeconds":45}', '{"turnSeconds":"30"}', '{"turnSeconds":null}', "not json"])(
			"is a minute with a saved %s",
			(text) => {
				values.set(KEY, text);
				expect(TestBed.inject(SettingsService).turnSeconds()).toBe(60);
			},
		);
	});

	describe("the hints", () => {
		it("are on by default", () => {
			expect(TestBed.inject(SettingsService).hints()).toBe(true);
		});

		it.each([false, true])("remembers %s next to the others", (hints) => {
			const settings = TestBed.inject(SettingsService);
			settings.setTurnSeconds(30);
			settings.setHints(!hints);
			settings.setHints(hints);
			expect(settings.hints()).toBe(hints);
			expect(JSON.parse(values.get(KEY) ?? "")).toEqual({ turnSeconds: 30, hints });

			TestBed.resetTestingModule();
			const next = TestBed.inject(SettingsService);
			expect([next.hints(), next.turnSeconds()]).toEqual([hints, 30]);
		});

		it.each(['{"hints":"off"}', '{"hints":0}', '{"hints":null}', "not json"])(
			"are on with a saved %s",
			(text) => {
				values.set(KEY, text);
				expect(TestBed.inject(SettingsService).hints()).toBe(true);
			},
		);
	});

	describe("the tile counts", () => {
		it("show by default", () => {
			expect(TestBed.inject(SettingsService).tileCounts()).toBe(true);
		});

		it.each([false, true])("remembers %s next to the others", (tileCounts) => {
			const settings = TestBed.inject(SettingsService);
			settings.setHints(!tileCounts);
			settings.setTileCounts(!tileCounts);
			settings.setTileCounts(tileCounts);
			expect(settings.tileCounts()).toBe(tileCounts);
			expect(JSON.parse(values.get(KEY) ?? "")).toEqual({ hints: !tileCounts, tileCounts });

			TestBed.resetTestingModule();
			const next = TestBed.inject(SettingsService);
			expect([next.tileCounts(), next.hints()]).toEqual([tileCounts, !tileCounts]);
		});

		it.each(['{"tileCounts":"off"}', '{"tileCounts":0}', '{"tileCounts":null}', "not json"])(
			"show with a saved %s",
			(text) => {
				values.set(KEY, text);
				expect(TestBed.inject(SettingsService).tileCounts()).toBe(true);
			},
		);
	});

	it("still changes when storage is blocked", () => {
		const blocked = () => {
			throw new Error("blocked");
		};
		vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
		const settings = TestBed.inject(SettingsService);
		expect(settings.motion()).toBe("on");
		settings.setMotion("off");
		expect(settings.motion()).toBe("off");
		expect(settings.sound()).toBe(true);
		settings.setSound(false);
		expect(settings.sound()).toBe(false);
		settings.setTileSize("larger");
		expect(settings.tileSize()).toBe("larger");
		settings.setTileSize("auto");
		expect(settings.turnSeconds()).toBe(60);
		settings.setTurnSeconds(0);
		expect(settings.turnSeconds()).toBe(0);
		expect(settings.hints()).toBe(true);
		settings.setHints(false);
		expect(settings.hints()).toBe(false);
		expect(settings.tileCounts()).toBe(true);
		settings.setTileCounts(false);
		expect(settings.tileCounts()).toBe(false);
	});
});
