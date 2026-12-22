import { swipeStep } from "./swipe";

describe("swipeStep", () => {
	it.each([
		["left", -100, 0, 400, 1],
		["right", 100, 10, 400, -1],
		["too short", -40, 0, 400, 0],
		["short but fast", -30, 0, 40, 1],
		["short, fast, to the right", 30, 0, 40, -1],
		["mostly vertical", -60, 80, 100, 0],
		["a tap", 0, 0, 50, 0],
		["exactly far enough", -48, 0, 5000, 1],
		["just not far enough", -47, 0, 5000, 0],
		["exactly long and fast enough for a flick", -24, 0, 48, 1],
		["just too slow for a flick", -24, 0, 49, 0],
		["just too short for a flick", -23, 0, 1, 0],
		["exactly too steep", -60, 40, 400, 0],
		["just not too steep", -61, 40, 400, 1],
	])("%s", (_, dx, dy, ms, step) => {
		expect(swipeStep(dx, dy, ms)).toBe(step);
	});
});
