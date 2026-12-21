import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { SettingsService } from "../services/settings.service";
import { FakeAudioEngine } from "../testing/fake-audio-engine";
import { AudioEngine } from "./audio-engine";
import { Haptics } from "./haptics";
import { SoundService } from "./sound.service";

describe("SoundService", () => {
	let engine: FakeAudioEngine;
	let service: SoundService;
	let hidden: boolean;
	const vibrate = vi.fn<Haptics["vibrate"]>();
	const sound = signal(true);

	beforeEach(() => {
		vi.useFakeTimers();
		hidden = false;
		vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
		vibrate.mockClear();
		sound.set(true);
		engine = new FakeAudioEngine();
		TestBed.configureTestingModule({
			providers: [
				{ provide: AudioEngine, useValue: engine },
				{ provide: Haptics, useValue: { vibrate } },
				{
					provide: SettingsService,
					useValue: { sound, setSound: (on: boolean) => sound.set(on) },
				},
			],
		});
		service = TestBed.inject(SoundService);
		service.start();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	const pointer = (type: string, pointerType: string) =>
		document.body.dispatchEvent(new PointerEvent(type, { pointerType, bubbles: true }));
	const key = () => document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));

	function show(visible: boolean): void {
		hidden = !visible;
		document.dispatchEvent(new Event("visibilitychange"));
	}

	const starts = () => engine.played.map((one) => Math.round(one.at * 1000));

	describe("before the first gesture", () => {
		it("opens nothing, and drops what would play", () => {
			service.play("drop");
			show(false);
			show(true);
			expect(engine.calls).not.toContain("open");
			key();
			expect(engine.played).toEqual([]);
		});

		it.each<[string, () => void]>([
			["a key", key],
			["a mouse press", () => pointer("pointerdown", "mouse")],
			["the release of a finger", () => pointer("pointerup", "touch")],
			["the release of a pen", () => pointer("pointerup", "pen")],
			["a click", () => document.body.click()],
		])("opens with %s", (_, gesture) => {
			gesture();
			expect(engine.calls).toEqual(["open"]);
			gesture();
			expect(engine.calls).toEqual(["open"]);
			service.play("drop");
			expect(engine.names).toEqual(["drop"]);
		});

		it("doesn't open when a finger only goes down", () => {
			pointer("pointerdown", "touch");
			expect(engine.calls).toEqual([]);
		});
	});

	it("opens again with the next gesture when something stopped the audio", () => {
		key();
		engine.state = "suspended";
		key();
		expect(engine.calls).toEqual(["open", "open"]);
	});

	it("stops listening with the app", () => {
		TestBed.resetTestingModule();
		key();
		show(false);
		expect(engine.calls).toEqual([]);
	});

	describe("the spread", () => {
		beforeEach(key);

		it("starts five sounds at once 30 ms apart", () => {
			engine.time = 2;
			for (let i = 0; i < 5; i++) {
				service.play("drop");
			}
			expect(starts()).toEqual([2000, 2030, 2060, 2090, 2120]);
		});

		it("doesn't delay sounds that are further apart", () => {
			for (const time of [1, 1.03, 1.5]) {
				engine.time = time;
				service.play("tick");
			}
			expect(starts()).toEqual([1000, 1030, 1500]);
		});
	});

	describe("muted", () => {
		beforeEach(() => sound.set(false));

		it("has no audio, no sound and no vibration", () => {
			key();
			pointer("pointerdown", "mouse");
			service.play("drop");
			expect(engine.calls).toEqual([]);
			expect(engine.played).toEqual([]);
			expect(vibrate).not.toHaveBeenCalled();
		});

		it("is silent also when the audio runs", () => {
			engine.state = "running";
			service.play("drop");
			expect(engine.played).toEqual([]);
			expect(vibrate).not.toHaveBeenCalled();
		});

		it("opens the audio as it is turned on, and not as it is turned off", () => {
			service.toggle();
			expect(sound()).toBe(true);
			expect(engine.calls).toEqual(["open"]);
			service.toggle();
			expect(sound()).toBe(false);
			expect(engine.calls).toEqual(["open"]);
		});

		it("doesn't wake the audio when the page is seen again", () => {
			engine.state = "running";
			show(false);
			show(true);
			expect(engine.calls).toEqual(["suspend"]);
		});
	});

	describe("a hidden page", () => {
		it("plays nothing, and goes on without what it missed", () => {
			key();
			show(false);
			expect(engine.calls).toEqual(["open", "suspend"]);
			service.play("drop");
			key();
			expect(vibrate).not.toHaveBeenCalled();
			show(true);
			expect(engine.calls).toEqual(["open", "suspend", "open"]);
			expect(engine.played).toEqual([]);
			service.play("tick");
			expect(engine.names).toEqual(["tick"]);
		});
	});

	describe("vibration", () => {
		it("has a pattern for a pick up, a drop and a refusal, and for nothing else", () => {
			for (const name of ["pickup", "drop", "invalid"] as const) {
				service.play(name);
			}
			expect(vibrate.mock.calls).toEqual([[8], [12], [[12, 40, 12]]]);
			for (const name of ["draw", "myTurn", "opponentPlay", "win", "lose", "tick"] as const) {
				service.play(name);
			}
			expect(vibrate).toHaveBeenCalledTimes(3);
		});

		it("is felt once for five tiles, and again for a later one", () => {
			for (let i = 0; i < 5; i++) {
				service.play("drop");
			}
			expect(vibrate).toHaveBeenCalledTimes(1);
			vi.advanceTimersByTime(30);
			service.play("drop");
			expect(vibrate).toHaveBeenCalledTimes(2);
		});
	});
});
