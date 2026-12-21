import { arrangeRun, smartIndex } from "./arrange";

const tiles = (text: string): readonly string[] => Object.freeze(text.split(" ").filter(Boolean));

describe("smartIndex", () => {
	it.each<[string, string, string, number | null]>([
		["the front of a run", "r05a r06a r07a", "r04a", 0],
		["the back of a run", "r05a r06a r07a", "r08a", 3],
		["the middle of a run", "r05a r07a r08a", "r06a", 1],
		["a meld that was too short", "r05a r06a", "r07a", 2],
		["a run, for several tiles", "r05a r06a r07a", "r08a r09a", 3],
		["the one place beside a joker", "r05a r06a j1", "r04a", 0],
		["an empty meld", "", "r05a r06a r07a", 0],
		["nowhere when it fits nowhere", "r05a r06a r07a", "k01a", null],
		["nowhere for tiles in the wrong order", "r05a r06a r07a", "r09a r08a", null],
		["nowhere in a group, where all places are good", "b11a k11a p11a", "r11a", null],
		["nowhere for a joker that fits at both ends", "r05a r06a r07a", "j1", null],
		["the back for a joker when 1 is at the front", "r01a r02a r03a", "j1", 3],
	])("finds %s", (_, meld, block, expected) => {
		expect(smartIndex(tiles(meld), tiles(block))).toBe(expected);
	});
});

describe("arrangeRun", () => {
	it.each([
		["shuffled tiles", "r07a r05a r08a r06a", "r05a r06a r07a r08a"],
		["a joker into the gap", "j1 r07a r05a", "r05a j1 r07a"],
		["two jokers into one gap", "r08a j1 j2 r05a", "r05a j1 j2 r08a"],
		["a spare joker to the high end", "j1 r06a r05a", "r05a r06a j1"],
		["a spare joker to the low end after 13", "r13a j1 r12a", "j1 r12a r13a"],
		["one spare joker to each end", "j1 r12a j2 r11a r10a", "j2 r10a r11a r12a j1"],
	])("puts %s", (_, from, expected) => {
		expect(arrangeRun(tiles(from))).toEqual(tiles(expected));
	});

	it.each([
		["too few tiles", "r05a r06a"],
		["two of the same number", "r05a r05b r06a r07a"],
		["two colours", "r05a r06a b07a"],
		["a gap without a joker", "r05a r06a r08a"],
		["only jokers", "j1 j2"],
		["nothing", ""],
		["a group", "r05a b05a k05a"],
	])("gives up on %s", (_, from) => {
		expect(arrangeRun(tiles(from))).toBeNull();
	});
});
