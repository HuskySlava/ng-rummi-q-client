import { sameTurnTime, turnTime } from "./turn-timer";

const END = "2030-01-01T12:01:00Z";
const at = (secondsLeft: number) => Date.parse(END) - secondsLeft * 1000;

describe("turnTime", () => {
	it.each([
		[60, 1, 60, false],
		[45, 0.75, 45, false],
		[10.001, 10.001 / 60, 11, false],
		[10, 10 / 60, 10, true],
		[5, 5 / 60, 5, true],
		[0.2, 0.2 / 60, 1, true],
		[0, 0, 0, true],
		[-3, 0, 0, true],
		[90, 1, 90, false],
	])("with %d seconds left", (left, fraction, secondsLeft, urgent) => {
		const time = turnTime(END, 60, at(left));
		expect(time?.fraction).toBeCloseTo(fraction, 6);
		expect(time).toMatchObject({ secondsLeft, urgent });
	});

	it.each([
		["without a timer", END, 0],
		["without an end", null, 60],
		["with an end that is no date", "soon", 60],
	])("is null %s", (_, end, seconds) => {
		expect(turnTime(end, seconds, at(30))).toBeNull();
	});

	it("compares by what it says", () => {
		const time = turnTime(END, 60, at(30));
		expect(sameTurnTime(time, turnTime(END, 60, at(30)))).toBe(true);
		expect(sameTurnTime(time, turnTime(END, 60, at(29.9)))).toBe(false);
		expect(sameTurnTime(time, null)).toBe(false);
		expect(sameTurnTime(null, null)).toBe(true);
	});
});
