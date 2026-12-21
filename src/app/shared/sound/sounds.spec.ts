import { SOUNDS } from "./sounds";

describe("SOUNDS", () => {
	it.each(Object.entries(SOUNDS))("has short and soft notes for %s", (_, notes) => {
		expect(notes.length).toBeGreaterThan(0);
		for (const { length, gain, at } of notes) {
			expect(gain).toBeGreaterThan(0);
			expect(gain).toBeLessThanOrEqual(1);
			expect(at + length).toBeLessThan(1);
		}
	});

	it("follows the pitches and lengths of the design", () => {
		expect(SOUNDS.pickup).toMatchObject([{ from: 420, length: 0.03 }]);
		expect(SOUNDS.drop).toMatchObject([{ from: 220, length: 0.06 }]);
		expect(SOUNDS.invalid.length).toBe(2);
		expect(SOUNDS.win.length).toBe(4);
	});

	it("plays the tiles of others like mine, but softer", () => {
		const [mine] = SOUNDS.drop;
		const [theirs] = SOUNDS.opponentPlay;
		expect({ ...theirs, gain: mine.gain }).toEqual(mine);
		expect(theirs.gain).toBeLessThan(mine.gain);
	});

	it("rises for my turn, and falls when I lose", () => {
		const [low, high] = SOUNDS.myTurn;
		expect(high.from).toBeGreaterThan(low.from);
		const [first, second] = SOUNDS.lose;
		expect(second.from).toBeLessThan(first.from);
		expect([SOUNDS.myTurn.length, SOUNDS.lose.length]).toEqual([2, 2]);
	});
});
