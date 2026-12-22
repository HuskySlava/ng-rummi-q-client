import { FakeFrames } from "../../../shared/testing/fake-frames";
import { CountUp } from "./count-up";

describe("CountUp", () => {
	let frames: FakeFrames;
	let count: CountUp;

	beforeEach(() => {
		frames = new FakeFrames();
		count = new CountUp(frames.source);
	});

	const both = () => [count.of(58), count.of(-21)];

	it("is at the target when it doesn't count", () => {
		expect(both()).toEqual([58, -21]);
		expect(frames.pending).toBe(0);
	});

	it("goes from 0 to exactly the target in 800 ms", () => {
		count.start();
		expect(both()).toEqual([0, 0]);
		frames.run(5000);
		expect(both()).toEqual([0, 0]);
		frames.run(5400);
		expect(both()).toEqual([29, -10]);
		frames.run(5799);
		expect(frames.pending).toBe(1);
		frames.run(5800);
		expect(both()).toEqual([58, -21]);
		expect(frames.pending).toBe(0);
	});

	it("ends on the target also when the frames are uneven", () => {
		count.start();
		for (const ms of [3, 20, 21, 333, 790, 4321]) {
			frames.run(ms);
		}
		expect(both()).toEqual([58, -21]);
		expect(frames.pending).toBe(0);
	});

	it("asks for no more frames once it is stopped", () => {
		count.start();
		frames.run(0);
		count.stop();
		expect(frames.pending).toBe(0);
	});
});
