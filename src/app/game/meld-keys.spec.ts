import type { Table } from "./draft";
import { keyMelds, type KeyedTable, NO_KEYS } from "./meld-keys";

const RUN = ["r05a", "r06a", "r07a", "r08a"];
const GROUP = ["b11a", "k11a", "p11a"];
const OTHER = ["k01a", "k02a", "k03a"];

describe("keyMelds", () => {
	const start = keyMelds(NO_KEYS, [RUN, GROUP, OTHER]);
	const keys = (table: KeyedTable) => table.melds.map((meld) => meld.key);
	const after = (table: Table) => keyMelds(start, table);

	it("gives every meld its own key", () => {
		expect(keys(start)).toEqual([0, 1, 2]);
	});

	it("keeps the keys and the lists of a table that is the same", () => {
		const again = after([[...RUN], [...GROUP], [...OTHER]]);
		expect(keys(again)).toEqual([0, 1, 2]);
		again.melds.forEach((meld, index) => expect(meld.tiles).toBe(start.melds[index].tiles));
	});

	it("keeps the keys when a tile moves, and takes the new lists", () => {
		const table = [["r05a", "r06a", "r07a"], [...GROUP, "r08a"], OTHER];
		const moved = after(table);
		expect(keys(moved)).toEqual([0, 1, 2]);
		expect(moved.melds[1].tiles).toBe(table[1]);
	});

	it("follows the melds when an empty one is dropped", () => {
		const emptied = after([RUN, [], [...OTHER]]);
		expect(keys(emptied)[0]).toBe(0);
		expect(keys(emptied)[2]).toBe(2);
		expect(keys(keyMelds(emptied, [RUN, OTHER]))).toEqual([0, 2]);
	});

	it.each<[string, number, number[]]>([
		["the first part when it is larger", 3, [0, 3, 1, 2]],
		["the second part when it is larger", 1, [3, 0, 1, 2]],
		["the first part when both are as large", 2, [0, 3, 1, 2]],
	])("gives the key of a split meld to %s, and the others keep theirs", (_, index, expected) => {
		const split = after([RUN.slice(0, index), RUN.slice(index), GROUP, OTHER]);
		expect(keys(split)).toEqual(expected);
		expect(keys(keyMelds(split, [RUN, GROUP, OTHER])).slice(1)).toEqual([1, 2]);
	});

	it("gives a meld that is put together the key of its larger part", () => {
		expect(keys(after([[...GROUP, ...RUN], OTHER]))).toEqual([0, 2]);
	});

	it("never uses a key twice", () => {
		const fewer = keyMelds(start, [RUN]);
		expect(keys(keyMelds(fewer, [RUN, GROUP]))).toEqual([0, 3]);
		const halves = after([
			["r05a", "r06a"],
			["r07a", "r08a"],
		]);
		expect(keys(halves)).toEqual([0, 3]);
	});
});
