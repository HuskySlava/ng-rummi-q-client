import { mergeOrder, moveInOrder } from "./rack-order";

const tiles = (text: string) => text.split(" ").filter(Boolean);

describe("mergeOrder", () => {
	it.each([
		["keeps the order", "r03a r01a r02a", "r01a r02a r03a", "r03a r01a r02a"],
		["puts new tiles at the end", "r03a r01a", "b01a r01a b02a r03a", "r03a r01a b01a b02a"],
		["drops missing tiles", "r03a r01a r02a", "r02a r03a", "r03a r02a"],
		["starts with the rack", "", "r02a r01a", "r02a r01a"],
		["shows a tile once", "r01a r01a", "r01a r02a", "r01a r02a"],
	])("%s", (_, order, rack, expected) => {
		expect(mergeOrder(tiles(order), tiles(rack))).toEqual(tiles(expected));
	});
});

describe("moveInOrder", () => {
	it.each([
		["r01a", "r04a", "r02a r03a r01a r04a"],
		["r04a", "r01a", "r04a r01a r02a r03a"],
		["r01a", null, "r02a r03a r04a r01a"],
		["r03a r01a", "r04a", "r02a r03a r01a r04a"],
		// The place is marked by a moving tile.
		["r02a r04a", "r02a", "r01a r02a r04a r03a"],
		["r03a r04a", "r03a", "r01a r02a r03a r04a"],
		// The place is marked by a tile that isn't there.
		["r01a", "b01a", "r02a r03a r04a r01a"],
	])("moves %s before %s", (ids, before, expected) => {
		const order = Object.freeze(tiles("r01a r02a r03a r04a"));
		expect(moveInOrder(order, tiles(ids), before)).toEqual(tiles(expected));
	});
});
