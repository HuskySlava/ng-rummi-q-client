import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { type MotionSetting, SettingsService } from "../services/settings.service";
import { FakeConfettiCanvas } from "../testing/fake-confetti-canvas";
import { readText } from "../testing/files";
import { ConfettiCanvas, CONFETTI_COLORS } from "./confetti-canvas";
import { CONFETTI_MS, ConfettiService } from "./confetti.service";

describe("ConfettiService", () => {
	const setting = signal<MotionSetting>("on");
	let hidden: boolean;
	let canvas: FakeConfettiCanvas;
	let confetti: ConfettiService;

	beforeEach(() => {
		setting.set("on");
		hidden = false;
		vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
		canvas = new FakeConfettiCanvas();
		TestBed.configureTestingModule({
			providers: [
				{ provide: ConfettiCanvas, useValue: canvas },
				{ provide: SettingsService, useValue: { motion: setting } },
			],
		});
		confetti = TestBed.inject(ConfettiService);
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
		document.documentElement.removeAttribute("data-motion");
	});

	function show(visible: boolean): void {
		hidden = !visible;
		document.dispatchEvent(new Event("visibilitychange"));
	}

	/** Frames from one time to another, 100 ms apart. */
	function play(from: number, to: number): void {
		for (let ms = from; ms <= to; ms += 100) {
			canvas.frames.run(ms);
		}
	}

	it("falls for as long as the design doc says", async () => {
		expect(await readText("docs/DESIGN.md")).toContain(
			`confetti from the top for ${CONFETTI_MS / 1000} s`,
		);
	});

	it("falls from the top in the four tile colours, with at most 140 pieces", () => {
		confetti.start();
		play(1000, 3400);
		const counts = canvas.drawn.map((pieces) => pieces.length);
		expect(Math.max(...counts)).toBeGreaterThan(0);
		expect(Math.max(...counts)).toBeLessThanOrEqual(140);
		expect(new Set(canvas.drawn.flat().map((one) => one.color))).toEqual(
			new Set(CONFETTI_COLORS),
		);
		const middle = (pieces: readonly { y: number }[]) =>
			pieces.reduce((sum, { y }) => sum + y, 0) / pieces.length;
		expect(middle(canvas.drawn[3])).toBeLessThan(middle(canvas.drawn[12]));
	});

	it("is gone after 2.5 s", () => {
		confetti.start();
		canvas.frames.run(1000);
		canvas.frames.run(1000 + CONFETTI_MS - 1);
		expect(canvas.isOpen).toBe(true);
		canvas.frames.run(1000 + CONFETTI_MS);
		expect(canvas.calls).toEqual(["open", "close"]);
		expect(canvas.frames.pending).toBe(0);
		show(true);
		expect(canvas.frames.pending).toBe(0);
	});

	it("waits while the page is hidden, and goes on without a jump", () => {
		confetti.start();
		play(0, 1000);
		show(false);
		expect(canvas.frames.pending).toBe(0);
		expect(canvas.isOpen).toBe(true);
		show(true);
		canvas.frames.run(60_000);
		// No time went by, so nothing moved.
		expect(canvas.drawn.at(-1)).toEqual(canvas.drawn.at(-2));
		canvas.frames.run(61_499);
		expect(canvas.isOpen).toBe(true);
		canvas.frames.run(61_500);
		expect(canvas.isOpen).toBe(false);
	});

	it("waits for the page when it starts hidden", () => {
		hidden = true;
		confetti.start();
		expect(canvas.frames.pending).toBe(0);
		show(true);
		expect(canvas.frames.pending).toBe(1);
	});

	it("stops at once, and only once", () => {
		confetti.stop();
		expect(canvas.calls).toEqual([]);
		confetti.start();
		confetti.stop();
		confetti.stop();
		expect(canvas.calls).toEqual(["open", "close"]);
		expect(canvas.frames.pending).toBe(0);
	});

	it("starts again instead of twice", () => {
		confetti.start();
		play(0, 2000);
		confetti.start();
		expect(canvas.calls).toEqual(["open", "close", "open"]);
		expect(canvas.frames.pending).toBe(1);
		play(2100, 4500);
		expect(canvas.isOpen).toBe(true);
		play(4600, 4600);
		expect(canvas.isOpen).toBe(false);
	});

	it("doesn't start with reduced motion, and stops when that is turned on", () => {
		setting.set("off");
		confetti.start();
		expect(canvas.calls).toEqual([]);
		setting.set("on");
		confetti.start();
		TestBed.tick();
		expect(canvas.isOpen).toBe(true);
		setting.set("off");
		TestBed.tick();
		expect(canvas.isOpen).toBe(false);
	});
});
