import { allTiles, isJoker, tileColor, tileNumber, tilePoints } from "./tiles";

describe("tiles", () => {
	it("has 106 different tiles", () => {
		expect(allTiles().length).toBe(106);
		expect(new Set(allTiles()).size).toBe(106);
	});

	it("has two copies of each number in each colour, and two jokers", () => {
		const counts = new Map<string, number>();
		for (const id of allTiles()) {
			const face = isJoker(id) ? "joker" : `${tileColor(id)} ${tileNumber(id)}`;
			counts.set(face, (counts.get(face) ?? 0) + 1);
		}
		expect(counts.size).toBe(4 * 13 + 1);
		expect([...counts.values()].every((count) => count === 2)).toBe(true);
	});

	it("keeps a stable order and hands out a new list each time", () => {
		const tiles = allTiles();
		expect(tiles.slice(0, 3)).toEqual(["r01a", "r01b", "r02a"]);
		expect(tiles.slice(-3)).toEqual(["p13b", "j1", "j2"]);
		tiles.pop();
		expect(allTiles().length).toBe(106);
	});

	it.each([
		["r07a", 7, "red"],
		["b01b", 1, "blue"],
		["k13b", 13, "black"],
		["p10a", 10, "orange"],
	])("reads %s", (id, number, color) => {
		expect(tileNumber(id)).toBe(number);
		expect(tileColor(id)).toBe(color);
		expect(tilePoints(id)).toBe(number);
		expect(isJoker(id)).toBe(false);
	});

	it.each(["j1", "j2"])("reads the joker %s", (id) => {
		expect(tileNumber(id)).toBe(0);
		expect(tileColor(id)).toBeNull();
		expect(tilePoints(id)).toBe(30);
		expect(isJoker(id)).toBe(true);
	});

	it.each(["", "r00a", "r14a", "x05a", "r05c", "j3"])("doesn't know %j", (id) => {
		expect(tileNumber(id)).toBe(0);
		expect(tileColor(id)).toBeNull();
		expect(isJoker(id)).toBe(false);
	});
});
