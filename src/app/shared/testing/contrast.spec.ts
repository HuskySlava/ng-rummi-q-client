import { contrast, mix } from "./contrast";

describe("contrast", () => {
	it.each([
		["#000000", "#ffffff", 21],
		["#FFFFFF", "#FFFFFF", 1],
		["#767676", "#ffffff", 4.54],
		["#ffffff", "#ff0000", 4],
	])("of %s and %s is %d", (a, b, expected) => {
		expect(contrast(a, b)).toBeCloseTo(expected, 2);
		expect(contrast(b, a)).toBe(contrast(a, b));
	});

	it("reads only full colours", () => {
		expect(() => contrast("#fff", "#000000")).toThrow();
		expect(() => contrast("white", "#000000")).toThrow();
	});

	it("mixes two colours", () => {
		expect(mix("#000000", "#ffffff", 20)).toBe("#333333");
		expect(mix("#102030", "#ffffff", 0)).toBe("#102030");
	});
});
