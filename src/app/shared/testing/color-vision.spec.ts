import { Deficiency, seenDifference } from "./color-vision";

describe("seenDifference", () => {
	describe.each<Deficiency>(["protanopia", "deuteranopia", "tritanopia"])("with %s", (as) => {
		it("is 100 between black and white", () => {
			expect(seenDifference("#000000", "#ffffff", as)).toBeCloseTo(100, 1);
		});

		it("is 0 for the same colour", () => {
			expect(seenDifference("#c8102e", "#C8102E", as)).toBe(0);
		});

		it("doesn't depend on the order", () => {
			expect(seenDifference("#c8102e", "#0b5fd6", as)).toBe(
				seenDifference("#0b5fd6", "#c8102e", as),
			);
		});

		it("reads only full colours", () => {
			expect(() => seenDifference("#fff", "#000000", as)).toThrow();
			expect(() => seenDifference("#000000", "white", as)).toThrow();
		});
	});

	it("is small only for those who mix the two colours up", () => {
		const [red, green] = ["#b05050", "#707030"];
		expect(seenDifference(red, green, "deuteranopia")).toBeLessThan(
			seenDifference(red, green, "tritanopia") / 2,
		);
	});
});
