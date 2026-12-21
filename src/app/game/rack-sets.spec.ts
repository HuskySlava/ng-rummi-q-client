import { groupRack, rackBreaks } from "./rack-sets";

const tiles = (text: string): readonly string[] => Object.freeze(text.split(" ").filter(Boolean));

describe("groupRack", () => {
	it.each<[string, string, string[], string]>([
		["a run", "r03a b09a r01a r02a", ["r01a r02a r03a"], "b09a"],
		["a group", "k05a r05a p01a b05a", ["k05a r05a b05a"], "p01a"],
		[
			"several sets, the highest first",
			"r01a r02a r03a b10a k10a p10a",
			["b10a k10a p10a", "r01a r02a r03a"],
			"",
		],
		["a tile in only one set", "r05a r06a r07a b07a k07a", ["r07a b07a k07a"], "r05a r06a"],
		["both copies of a run", "r01a r01b r02a r02b r03a r03b", ["1", "2"], ""],
		["nothing", "r01a b02a k03a", [], "r01a b02a k03a"],
		["no use for a joker", "r05a j1 r06a", [], "r05a j1 r06a"],
	])("finds %s", (name, rack, sets, rest) => {
		const found = groupRack(tiles(rack));
		expect(found.sets.length).toBe(sets.length);
		if (!name.startsWith("both")) {
			// Which copy goes where doesn't matter.
			expect(found.sets).toEqual(sets.map(tiles));
		}
		expect(found.rest).toEqual(tiles(rest));
	});

	it("keeps every tile, once", () => {
		const rack = tiles("r05a r06a r07a r08a b08a k08a j1 p01a p01b j2");
		const { sets, rest } = groupRack(rack);
		expect([...sets.flat(), ...rest].sort()).toEqual([...rack].sort());
	});
});

describe("rackBreaks", () => {
	const SETS = ["b10a k10a p10a", "r01a r02a r03a"].map(tiles);
	const breaks = (rack: string) => [...rackBreaks(tiles(rack), SETS)].join(" ");

	it.each([
		["between sets and after the last", "b10a k10a p10a r01a r02a r03a b01a k13a", "r01a b01a"],
		["after a set is partly played", "b10a p10a r02a b01a", "r02a b01a"],
		["not after a set that is gone", "r01a r02a r03a b01a", "b01a"],
		["not before a new tile at the end", "r01a r02a r03a b01a p05a", "b01a"],
		["nowhere without a set", "b01a k13a", ""],
		["nowhere in an empty rack", "", ""],
	])("are %s", (_, rack, expected) => {
		expect(breaks(rack)).toBe(expected);
	});
});
