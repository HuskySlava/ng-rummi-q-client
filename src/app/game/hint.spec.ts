import { Table } from "./draft";
import { findHint, Hint } from "./hint";
import { classify } from "./melds";
import { allTiles, isJoker, tileColor, tileNumber } from "./tiles";

function tiles(text: string): readonly string[] {
	return Object.freeze(text.split(" ").filter(Boolean));
}

/** Finds a hint for a rack and melds written as text. All inputs are frozen. */
function hint(rack: string, table: string[], melded: boolean): Hint | null {
	return findHint(tiles(rack), Object.freeze(table.map(tiles)), melded);
}

/** The average time of a call in milliseconds, after a warm-up. */
function averageTime(rack: readonly string[], table: Table): number {
	const calls = 50;
	for (let i = 0; i < calls; i++) {
		findHint(rack, table, true);
	}
	const start = performance.now();
	for (let i = 0; i < calls; i++) {
		findHint(rack, table, true);
	}
	return (performance.now() - start) / calls;
}

describe("findHint before the first meld", () => {
	it("has nothing under 30", () => {
		expect(hint("r07a r08a r09a", [], false)).toBeNull();
	});

	it("suggests a meld worth 30", () => {
		expect(hint("r11a k02a r09a r10a", [], false)).toEqual({
			kind: "meld",
			tiles: ["r09a", "r10a", "r11a"],
			value: 30,
		});
	});

	it("doesn't add up melds that are under 30 each", () => {
		expect(hint("r07a r08a r09a b03a k03a p03a", [], false)).toBeNull();
	});

	it("never extends the table", () => {
		expect(hint("r08a", ["r05a r06a r07a"], false)).toBeNull();
	});
});

describe("findHint after the first meld", () => {
	it("takes the meld with the highest value", () => {
		expect(hint("r01a r02a r03a b05a k05a p05a", [], true)).toEqual({
			kind: "meld",
			tiles: ["b05a", "k05a", "p05a"],
			value: 15,
		});
	});

	it("fills a gap with a joker", () => {
		expect(hint("r07a j1 r05a", [], true)).toEqual({
			kind: "meld",
			tiles: ["r05a", "j1", "r07a"],
			value: 18,
		});
	});

	it("fills a group with a joker", () => {
		expect(hint("r09a j2 b09a", [], true)).toEqual({
			kind: "meld",
			tiles: ["r09a", "b09a", "j2"],
			value: 27,
		});
	});

	it("saves the joker when the value is the same", () => {
		// The run 3 joker 5 is worth 12 too.
		expect(hint("r03a b03a k03a p03a r05a j1", [], true)).toEqual({
			kind: "meld",
			tiles: ["r03a", "b03a", "k03a", "p03a"],
			value: 12,
		});
	});

	it("prefers a meld from the rack to an extension", () => {
		expect(hint("r01a r02a r03a r08a", ["r05a r06a r07a"], true)?.kind).toBe("meld");
	});

	it.each<[string, string, string[], string, number, number]>([
		["the start of a run", "r04a", ["r05a r06a r07a"], "r04a", 0, 0],
		["the end of a run", "r08a", ["r05a r06a r07a"], "r08a", 0, 3],
		["a group", "p11a", ["r05a r06a r07a", "r11a b11a k11a"], "p11a", 1, 0],
		["a run before its last joker", "r07a", ["r05a r06a j1"], "r07a", 0, 2],
		["a run after its first joker", "r04a", ["j1 r05a r06a"], "r04a", 0, 1],
		["a run with the higher tile", "r04a r08a", ["r05a r06a r07a"], "r08a", 0, 3],
		["a run, keeping the joker", "j1 r04a", ["r05a r06a r07a"], "r04a", 0, 0],
		["a run with a joker if nothing else fits", "j1", ["r05a r06a r07a"], "j1", 0, 0],
		["a valid meld, not an invalid one", "r08a", ["r06a r07a", "r05a r06b r07b"], "r08a", 1, 3],
	])("extends %s", (_, rack, table, tile, meld, index) => {
		expect(hint(rack, table, true)).toEqual({ kind: "extend", tile, meld, index });
	});

	it("has nothing when nothing fits", () => {
		expect(hint("r01a b09a", ["r05a r06a r07a"], true)).toBeNull();
		expect(hint("", [], true)).toBeNull();
	});
});

describe("findHint in general", () => {
	it("only suggests valid melds from tiles in the rack, each once", () => {
		const all = allTiles();
		for (let round = 1; round <= 100; round++) {
			// These strides share no factor with 106, so no tile comes twice.
			const stride = [3, 5, 7, 9, 11][round % 5];
			const rack = Array.from(
				{ length: 14 },
				(_, i) => all[(round + i * stride) % all.length],
			);
			const found = findHint(Object.freeze(rack), [], true);
			if (found?.kind !== "meld") {
				continue;
			}
			expect(new Set(found.tiles).size).toBe(found.tiles.length);
			expect(found.tiles.every((id) => rack.includes(id))).toBe(true);
			expect(classify(found.tiles).value).toBe(found.value);
		}
	});

	it("takes under 10 ms for a rack of 30 tiles with both jokers and a full table", () => {
		const rack = allTiles().filter(
			(id) => isJoker(id) || (id.endsWith("a") && tileNumber(id) <= 7),
		);
		const rest = allTiles().filter((id) => id.endsWith("b"));
		const table = [0, 1, 2, 3].map((color) => rest.slice(color * 13, color * 13 + 13));
		expect(rack.length).toBe(30);
		expect(findHint(rack, table, true)?.kind).toBe("meld");
		expect(averageTime(rack, table)).toBeLessThan(10);
	});

	it("takes under 10 ms when it searches the whole table in vain", () => {
		// Red and blue without three in a row: no melds. The table is black and orange only.
		const rack = allTiles()
			.filter((id) => ["red", "blue"].includes(tileColor(id) ?? ""))
			.filter((id) => tileNumber(id) % 3 !== 0)
			.slice(0, 30);
		const table = ["k", "p"].flatMap((color) =>
			["a", "b"].flatMap((copy) =>
				[1, 4, 7, 10].map((start) =>
					[0, 1, 2].map((i) => `${color}${String(start + i).padStart(2, "0")}${copy}`),
				),
			),
		);
		expect(rack.length).toBe(30);
		expect(table.every((meld) => classify(meld).kind === "run")).toBe(true);
		expect(findHint(rack, table, true)).toBeNull();
		expect(averageTime(rack, table)).toBeLessThan(10);
	});
});
