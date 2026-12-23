import { classify, seams } from "./melds";
import { allTiles } from "./tiles";

const SHORT = "This meld needs 3 tiles.";
const COLOUR = "A run is one colour.";
const ORDER = "These numbers don't follow each other.";
const GROUP_COLOURS = "A group needs different colours.";
const GROUP_SIZE = "A group has at most 4 tiles.";

const RED_1_TO_13 = "r01a r02a r03a r04a r05a r06a r07a r08a r09a r10a r11a r12a r13a";

/** Splits "r05a r06a" into tile ids, frozen so a change to the input would throw. */
function meld(text: string): readonly string[] {
	return Object.freeze(text.split(" ").filter(Boolean));
}

/** A small seeded random generator (mulberry32), so a failure can be repeated. */
function seededRandom(seed: number): () => number {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

describe("seams", () => {
	const RUN = RED_1_TO_13.split(" ");

	it.each<[number, number[]]>([
		[3, []],
		[4, []],
		[5, []],
		[6, [3]],
		[7, [3, 4]],
		[8, [3, 4, 5]],
		[9, [3, 4, 5, 6]],
		[10, [3, 4, 5, 6, 7]],
		[11, [3, 4, 5, 6, 7, 8]],
		[12, [3, 4, 5, 6, 7, 8, 9]],
		[13, [3, 4, 5, 6, 7, 8, 9, 10]],
	])("leave 3 tiles on both sides of a meld of %i", (length, expected) => {
		const plain = RUN.slice(0, length);
		expect(seams(plain)).toEqual(expected);
		expect(seams(["j1", ...plain.slice(1)])).toEqual(expected);
		expect(seams([...plain.slice(0, 2), "j1", ...plain.slice(3)])).toEqual(expected);
		expect(seams(["j2", ...plain.slice(1, -1), "j1"])).toEqual(expected);
	});

	it("are also in a meld that isn't valid", () => {
		expect(seams(meld("r01a k05a b09a r02a k07a b03a"))).toEqual([3]);
		expect(seams([])).toEqual([]);
	});
});

describe("classify", () => {
	it.each<[string, string, number]>([
		["three in a row", "r05a r06a r07a", 18],
		["mixed copies", "r07a r08a r09b", 24],
		["1 as the lowest", "b01a b02a b03a", 6],
		["13 as the highest", "k11a k12a k13a", 36],
		["five tiles", "p04a p05b p06a p07b p08a", 30],
		["the longest run", RED_1_TO_13, 91],
		["the longest run with a joker as 1", RED_1_TO_13.replace("r01a", "j1"), 91],
		["a joker at the start", "j1 r05a r06a", 15],
		["a joker in the middle", "r05a j1 r07a", 18],
		["a joker at the end", "r05a r06a j1", 18],
		["a joker as 1", "j1 r02a r03a", 6],
		["a joker as 13", "r11a r12a j1", 36],
		["two jokers inside", "r05a j1 j2 r08a", 26],
		["two jokers at the start", "j1 j2 r05a r06a", 18],
		["two jokers at the end", "r05a r06a j1 j2", 26],
		["jokers on both sides", "j1 r05a r06a j2", 22],
		["jokers in two gaps", "r05a j1 r07a j2 r09a", 35],
		["one tile then two jokers, higher as a run", "r05a j1 j2", 18],
		["one tile between jokers, worth the same as a group", "j1 r05a j2", 15],
		["a single 1 before two jokers", "r01a j1 j2", 6],
		["a single 11 before two jokers", "r11a j1 j2", 36],
	])("run: %s", (_, tiles, value) => {
		expect(classify(meld(tiles))).toEqual({ kind: "run", value });
	});

	it.each<[string, string, number]>([
		["three colours", "r05a b05a k05a", 15],
		["four colours", "r05a b05a k05a p05a", 20],
		["any colour order and copies", "p13b r13a k13b", 39],
		["the lowest", "r01a b01a p01a", 3],
		["a joker at the end", "b11a k11a j1", 33],
		["a joker at the start", "j1 b11a k11a", 33],
		["a joker in the middle", "b11a j1 k11a", 33],
		["three tiles and a joker", "r08a b08a k08a j1", 32],
		["two tiles and two jokers", "r08a j1 j2 p08a", 32],
		["one tile after two jokers, higher as a group", "j1 j2 r05a", 15],
		["one 12 before two jokers, as a run would pass 13", "r12a j1 j2", 36],
		["one 13 between jokers, as a run would pass 13", "j1 r13a j2", 39],
		["one 1 after two jokers, as a run would start below 1", "j1 j2 r01a", 3],
	])("group: %s", (_, tiles, value) => {
		expect(classify(meld(tiles))).toEqual({ kind: "group", value });
	});

	it.each<[string, string, string]>([
		["nothing", "", SHORT],
		["one tile", "r05a", SHORT],
		["two in a row", "r05a r06a", SHORT],
		["two of a number", "r05a b05a", SHORT],
		["two jokers", "j1 j2", SHORT],
		["no wrap from 13 to 1", "r12a r13a r01a", ORDER],
		["a joker before 1", "j1 r01a r02a", ORDER],
		["a joker after 13", "r12a r13a j1", ORDER],
		["a second joker before 1", "j1 j2 r02a r03a", ORDER],
		["descending", "r07a r06a r05a", ORDER],
		["the right tiles in the wrong order", "r05a r07a r06a", ORDER],
		["a gap", "r05a r06a r08a", ORDER],
		["a gap too big for the joker", "r05a j1 r08a", ORDER],
		["a joker where there is no gap", "r05a j1 r06a", ORDER],
		["a number twice in a run", "r05a r05b r06a", ORDER],
		["14 tiles", `${RED_1_TO_13} j1`, ORDER],
		["only jokers, which no real set allows", "j1 j2 j1", ORDER],
		["a run in two colours", "r05a b06a r07a", COLOUR],
		["a run in two colours with a joker", "r05a j1 b07a", COLOUR],
		["different numbers and colours", "r05a b05a k06a", COLOUR],
		["a colour twice in a group of 3", "r05a r05b b05a", GROUP_COLOURS],
		["a colour twice in a group of 4", "r05a b05a k05a b05b", GROUP_COLOURS],
		["a colour twice with a joker", "r05a r05b j1", GROUP_COLOURS],
		["a group of 5", "r05a b05a k05a p05a r05b", GROUP_SIZE],
		["a full group and a joker", "r05a b05a k05a p05a j1", GROUP_SIZE],
		["three tiles and two jokers", "r05a b05a k05a j1 j2", GROUP_SIZE],
	])("invalid: %s", (_, tiles, reason) => {
		expect(classify(meld(tiles))).toEqual({ kind: "invalid", value: 0, reason });
	});

	it("takes unknown ids as invalid", () => {
		expect(classify(meld("j1 j2 x05a")).kind).toBe("invalid");
		expect(classify(meld("r13a r14a r15a")).kind).toBe("invalid");
	});

	it("never throws on 2,000 random melds", () => {
		const random = seededRandom(22);
		const tiles = allTiles();
		for (let round = 0; round < 2000; round++) {
			const length = Math.floor(random() * 15);
			const input = Array.from({ length }, () => tiles[Math.floor(random() * tiles.length)]);
			const result = classify(Object.freeze(input));
			const label = input.join(" ");
			expect(["run", "group", "invalid"], label).toContain(result.kind);
			expect(result.reason !== undefined, label).toBe(result.kind === "invalid");
			expect(result.value > 0, label).toBe(result.kind !== "invalid");
		}
	});
});
