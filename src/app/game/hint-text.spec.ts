import { findHint } from "./hint";
import { hintText } from "./hint-text";

const tiles = (text: string) => text.split(" ").filter(Boolean);

describe("hintText", () => {
	/** The sentence for what is found in a rack, after the first meld. */
	const say = (rack: string, table: string[] = []) => {
		const melds = table.map(tiles);
		return hintText(findHint(tiles(rack), melds, true), melds);
	};

	it.each<[string, string, string[], string]>([
		["a run", "b06a j1 b08a b09a b10a", [], "Try blue 6, joker, 8, 9, 10 as a run: 40 points."],
		["a group", "r08a b08a j1", [], "Try red 8, blue 8, joker as a group: 24 points."],
		["a tile for a run", "r07a", ["r04a r05a r06a"], "Add red 7 to the red run."],
		[
			"a tile for one of several red runs",
			"r07a",
			["r09a r10a r11a", "r04a r05a r06a", "b01a b02a b03a"],
			"Add red 7 to the red run 4 to 6.",
		],
		[
			"a run that begins with a joker",
			"r07a",
			["r11a r12a r13a", "j1 r05a r06a"],
			"Add red 7 to the red run 4 to 6.",
		],
		[
			"a run, when the others have another colour",
			"r07a",
			["r04a r05a r06a", "b04a b05a b06a", "r01a b01a k01a"],
			"Add red 7 to the red run.",
		],
		["a tile for a group", "r08a", ["b08a k08a p08a"], "Add red 8 to the group of 8s."],
		["a joker for a run", "j1", ["r04a r05a r06a"], "Add a joker to the red run."],
		["a joker for a group", "j1", ["b08a k08a p08a"], "Add a joker to the group of 8s."],
		[
			"a tile that makes a group of a run with two jokers",
			"b08a",
			["r08a j1 j2"],
			"Add blue 8 to the group of 8s.",
		],
		["nothing", "r01a", [], "Nothing to play. Draw a tile."],
	])("says what to do with %s", (_, rack, table, expected) => {
		expect(say(rack, table)).toBe(expected);
	});

	it("names the colour at the first tile that isn't a joker", () => {
		const run = { kind: "meld", tiles: ["j1", "b06a", "b07a"], value: 18 } as const;
		expect(hintText(run, [])).toBe("Try joker, blue 6, 7 as a run: 18 points.");
	});
});
