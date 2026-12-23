import { ALL_TILE_IDS, ParsedTile, parseTile, tileName } from "./tile";

// Written out from docs/RULES.md, so it doesn't lean on the code under test.
const LETTERS = [
	["r", "red"],
	["b", "blue"],
	["k", "black"],
	["p", "orange"], // The client's own name for it. The rest is as in the rules.
] as const;
const NUMBERS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12", "13"];

const EXPECTED: ParsedTile[] = [
	...LETTERS.flatMap(([letter, color]) =>
		NUMBERS.flatMap((digits, index) =>
			["a", "b"].map((copy) => ({
				id: `${letter}${digits}${copy}`,
				color,
				number: index + 1,
			})),
		),
	),
	{ id: "j1", color: "joker", number: null },
	{ id: "j2", color: "joker", number: null },
];

describe("tile model", () => {
	it("parses all 106 ids", () => {
		expect(EXPECTED.length).toBe(106);
		expect(EXPECTED.map(({ id }) => parseTile(id))).toEqual(EXPECTED);
	});

	it("lists exactly those ids, once each", () => {
		expect([...ALL_TILE_IDS].sort()).toEqual(EXPECTED.map(({ id }) => id).sort());
	});

	it.each([
		"",
		"x05a",
		"r00a",
		"r14a",
		"r07c",
		"r07",
		"r7a",
		"r007a",
		"R07a",
		"r07A",
		"r07ab",
		" r07a",
		"r07a ",
		"r07a\n",
		"j",
		"j0",
		"j3",
		"j01",
		"J1",
		"joker",
		"constructor",
	])("throws on the bad id %j and names it", (id) => {
		expect(() => parseTile(id)).toThrow(JSON.stringify(id));
		expect(() => tileName(id)).toThrow(JSON.stringify(id));
	});

	it.each([
		["r07a", "red 7"],
		["b01b", "blue 1"],
		["k13b", "black 13"],
		["p10a", "orange 10"],
		["j1", "joker"],
		["j2", "joker"],
	])("says %s as %s", (id, name) => {
		expect(tileName(id)).toBe(name);
	});
});
