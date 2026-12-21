import { TestBed } from "@angular/core/testing";
import { AudioEngine } from "./audio-engine";
import { SOUNDS } from "./sounds";

/** Records what is done with one value over time, such as a pitch. */
class FakeParam {
	value = 1;
	readonly steps: [string, number, number][] = [];
	setValueAtTime(value: number, time: number): void {
		this.steps.push(["set", value, time]);
	}
	linearRampToValueAtTime(value: number, time: number): void {
		this.steps.push(["linear", value, time]);
	}
	exponentialRampToValueAtTime(value: number, time: number): void {
		this.steps.push(["exponential", value, time]);
	}
}

class FakeNode {
	readonly gain = new FakeParam();
	readonly frequency = new FakeParam();
	type = "";
	onended: (() => void) | null = null;
	readonly connect = vi.fn<(to: unknown) => void>();
	readonly disconnect = vi.fn();
	readonly start = vi.fn<(time: number) => void>();
	readonly stop = vi.fn<(time: number) => void>();
}

class FakeContext {
	static all: FakeContext[] = [];
	state = "suspended";
	currentTime = 3;
	readonly destination = {};
	readonly gains: FakeNode[] = [];
	readonly oscillators: FakeNode[] = [];
	readonly resume = vi.fn(() => Promise.resolve());
	readonly suspend = vi.fn(() => Promise.resolve());

	constructor() {
		FakeContext.all.push(this);
	}
	createGain(): FakeNode {
		return add(this.gains);
	}
	createOscillator(): FakeNode {
		return add(this.oscillators);
	}
}

function add(list: FakeNode[]): FakeNode {
	const node = new FakeNode();
	list.push(node);
	return node;
}

describe("WebAudioEngine", () => {
	beforeEach(() => {
		FakeContext.all = [];
		vi.stubGlobal("AudioContext", FakeContext);
	});

	afterEach(() => vi.unstubAllGlobals());

	const inject = () => TestBed.inject(AudioEngine);

	it("makes one context, and only when it is opened", () => {
		const engine = inject();
		engine.suspend();
		engine.play(SOUNDS.drop, 0);
		expect(engine.state).toBe("none");
		expect(engine.now()).toBe(0);
		expect(FakeContext.all).toEqual([]);

		engine.open();
		engine.open();
		expect(FakeContext.all.length).toBe(1);
		const [context] = FakeContext.all;
		expect(context.resume).toHaveBeenCalledTimes(2);
		expect(context.gains[0].gain.value).toBe(0.25);
		expect(context.gains[0].connect).toHaveBeenCalledExactlyOnceWith(context.destination);
		expect(engine.now()).toBe(3);
	});

	it.each([
		["running", "running"],
		["suspended", "suspended"],
		["interrupted", "suspended"],
		["closed", "suspended"],
	])("calls a context that is %s %s", (state, expected) => {
		const engine = inject();
		engine.open();
		FakeContext.all[0].state = state;
		expect(engine.state).toBe(expected);
	});

	it("plays each note through its own envelope, and cleans up", () => {
		const engine = inject();
		engine.open();
		engine.play([{ wave: "sine", from: 300, to: 600, at: 1, length: 0.5, gain: 0.8 }], 4);
		const { gains, oscillators } = FakeContext.all[0];
		const [master, envelope] = gains;
		const [oscillator] = oscillators;
		expect(oscillator.type).toBe("sine");
		expect(oscillator.frequency.steps).toEqual([
			["set", 300, 5],
			["exponential", 600, 5.5],
		]);
		expect(envelope.gain.steps).toEqual([
			["set", 0, 5],
			["linear", 0.8, 5.004],
			["exponential", 0.0001, 5.5],
		]);
		expect(oscillator.connect).toHaveBeenCalledExactlyOnceWith(envelope);
		expect(envelope.connect).toHaveBeenCalledExactlyOnceWith(master);
		expect(oscillator.start).toHaveBeenCalledExactlyOnceWith(5);
		expect(oscillator.stop).toHaveBeenCalledExactlyOnceWith(5.5);

		oscillator.onended?.();
		expect(oscillator.disconnect).toHaveBeenCalledOnce();
		expect(envelope.disconnect).toHaveBeenCalledOnce();
	});

	it("survives a browser that refuses", async () => {
		const engine = inject();
		engine.open();
		const [context] = FakeContext.all;
		context.resume.mockRejectedValue(new Error("refused"));
		context.suspend.mockRejectedValue(new Error("refused"));
		engine.open();
		engine.suspend();
		await Promise.resolve();
		expect(context.suspend).toHaveBeenCalledOnce();
	});

	it.each<[string, unknown]>([
		["is missing", undefined],
		[
			"throws",
			class {
				constructor() {
					throw new Error("no device");
				}
			},
		],
	])("stays silent when the context %s", (_, context) => {
		vi.stubGlobal("AudioContext", context);
		const engine = inject();
		engine.open();
		engine.play(SOUNDS.drop, 0);
		engine.suspend();
		expect(engine.state).toBe("none");
	});
});
