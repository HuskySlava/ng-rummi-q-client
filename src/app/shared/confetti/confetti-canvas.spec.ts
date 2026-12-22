import { TestBed } from "@angular/core/testing";
import { FRAMES } from "../motion/frames";
import { FakeFrames } from "../testing/fake-frames";
import { readText } from "../testing/files";
import { BrowserConfettiCanvas, ConfettiCanvas, type Piece } from "./confetti-canvas";

const PIECE: Piece = {
	x: 50,
	y: 60,
	width: 10,
	height: 6,
	angle: 1,
	opacity: 0.5,
	color: "--tile-blue",
};

describe("ConfettiCanvas", () => {
	const context = {
		globalAlpha: 1,
		fillStyle: "",
		save: vi.fn(),
		restore: vi.fn(),
		clearRect: vi.fn(),
		translate: vi.fn(),
		rotate: vi.fn(),
		fillRect: vi.fn(),
		setTransform: vi.fn(),
	};
	let frames: FakeFrames;
	let canvas: ConfettiCanvas;

	const all = () => document.querySelectorAll<HTMLCanvasElement>("canvas");

	function create(found: typeof context | null): void {
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
			found as unknown as CanvasRenderingContext2D,
		);
		frames = new FakeFrames();
		TestBed.configureTestingModule({
			providers: [{ provide: FRAMES, useValue: frames.source }],
		});
		canvas = TestBed.inject(ConfettiCanvas);
	}

	afterEach(() => {
		canvas.close();
		document.documentElement.removeAttribute("style");
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		vi.clearAllMocks();
	});

	it("is the one of the browser by default", () => {
		create(context);
		expect(canvas).toBeInstanceOf(BrowserConfettiCanvas);
	});

	it("puts one canvas over the page, and takes it away", () => {
		create(context);
		canvas.open();
		canvas.open();
		expect(all().length).toBe(1);
		const [element] = all();
		expect(element.parentElement).toBe(document.body);
		expect(element.className).toBe("rq-confetti");
		expect(element.getAttribute("aria-hidden")).toBe("true");
		canvas.close();
		expect(all().length).toBe(0);
	});

	it("goes above a dialog that opened after it, where the browser can", () => {
		create(context);
		canvas.raise();
		canvas.open();
		expect(() => canvas.raise()).not.toThrow();
		const showPopover = vi.fn();
		const [element] = all();
		Object.assign(element, { showPopover });
		canvas.raise();
		expect(showPopover).toHaveBeenCalledTimes(1);
		expect(element.popover).toBe("manual");
	});

	it("lies above everything, and lets every press through", async () => {
		create(context);
		const rule = /\.rq-confetti \{([^}]*)\}/.exec(
			await readText("src/styles/_motion.css"),
		)?.[1];
		expect(rule).toContain("position: fixed;");
		expect(rule).toContain("pointer-events: none;");
		expect(rule).toContain("z-index: var(--z-confetti);");
	});

	it("draws in the colours of the tiles", () => {
		create(context);
		document.documentElement.style.setProperty("--tile-blue", " blue ");
		canvas.open();
		canvas.draw([PIECE]);
		expect(context.clearRect).toHaveBeenCalledTimes(1);
		expect(context.fillStyle).toBe("blue");
		expect(context.globalAlpha).toBe(0.5);
		expect(context.translate).toHaveBeenCalledWith(50, 60);
		expect(context.fillRect).toHaveBeenCalledExactlyOnceWith(-5, -3, 10, 6);
	});

	it("follows the size of the window, with at most two pixels for one", () => {
		create(context);
		vi.stubGlobal("devicePixelRatio", 3);
		vi.stubGlobal("innerWidth", 300);
		vi.stubGlobal("innerHeight", 500);
		canvas.open();
		const [element] = all();
		expect([element.width, element.height]).toEqual([600, 1000]);
		vi.stubGlobal("innerWidth", 400);
		window.dispatchEvent(new Event("resize"));
		expect(element.width).toBe(800);
		expect(canvas.size()).toEqual({ width: 400, height: 500 });
		expect(context.setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
		canvas.close();
		vi.stubGlobal("innerWidth", 200);
		window.dispatchEvent(new Event("resize"));
		expect(element.width).toBe(800);
	});

	it("does nothing without a 2D context", () => {
		create(null);
		canvas.open();
		canvas.draw([PIECE]);
		expect(all().length).toBe(0);
		canvas.close();
	});

	it("takes its frames from the browser", () => {
		create(context);
		const run = vi.fn();
		canvas.frame(run);
		canvas.frame(run)();
		frames.run(16);
		expect(run).toHaveBeenCalledExactlyOnceWith(16);
	});
});
