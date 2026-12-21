import { nameProblem } from "./player-name";

describe("nameProblem", () => {
	it.each([
		["1 character", "A"],
		["20 characters", "a".repeat(20)],
		["20 emoji", "🎲".repeat(20)],
		["20 characters with spaces around them", `  ${"a".repeat(20)}  `],
	])("accepts %s", (_, name) => {
		expect(nameProblem(name)).toBeNull();
	});

	it.each([
		["an empty name", "", "Enter your name to play."],
		["only spaces", "   ", "Enter your name to play."],
		["21 characters", "a".repeat(21), "Use 20 characters or fewer."],
		["a control character", "A\u0007da", "Remove the control characters."],
	])("refuses %s", (_, name, reason) => {
		expect(nameProblem(name)).toBe(reason);
	});
});
