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

	it.each(["not json", "null", "[1]", '"off"', '{"motion":"fast"}'])("ignores a saved %s", (text) => {
		values.set(KEY, text);
		const settings = TestBed.inject(SettingsService);
		expect(settings.motion()).toBe("on");
		settings.setMotion("off");
		expect(JSON.parse(values.get(KEY) ?? "")).toEqual({ motion: "off" });
	});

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
	});
});
