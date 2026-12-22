import { type Draft, moveTiles, startDraft } from "./draft";
import {
	type CursorAt,
	type CursorKey,
	firstPlace,
	isCursorKey,
	legalPlaces,
	moveCursor,
} from "./drop-cursor";

describe("legalPlaces", () => {
	const RUN = ["r05a", "r06a", "r07a"];
	const GROUP = ["b11a", "k11a", "p11a"];
	const start = startDraft({
		you: { rack: ["r08a", "k01a"], melded: true },
		game: { table: [RUN, GROUP] },
	});
	const kinds = (draft: Draft, tiles: string[]) =>
		legalPlaces(draft, tiles).map((row) => [row[0].kind, row.length]);

	it("has every place in the melds, then a new meld, for a tile of the rack", () => {
		expect(kinds(start, ["k01a"])).toEqual([
			["meld", 4],
			["meld", 4],
			["newMeld", 1],
		]);
		expect(legalPlaces(start, ["k01a"])[1][2]).toEqual({ kind: "meld", meld: 1, index: 2 });
	});

	it("has the rack only for my own tiles", () => {
		const placed = moveTiles(start, ["k01a"], { kind: "newMeld" });
		expect(kinds(placed, ["k01a"]).at(-1)).toEqual(["rack", 1]);
		expect(kinds(start, ["r05a"]).map(([kind]) => kind)).not.toContain("rack");
	});

	it("leaves out emptied melds, and places that change nothing", () => {
		const emptied = moveTiles(start, RUN, { kind: "meld", meld: 1, index: 0 });
		const melds = legalPlaces(emptied, ["k01a"]).flatMap(([to]) =>
			to.kind === "meld" ? [to.meld] : [],
		);
		expect(melds).toEqual([1]);
		const inMeld = legalPlaces(start, ["k11a"]).flat();
		expect(inMeld).not.toContainEqual({ kind: "meld", meld: 1, index: 1 });
		expect(inMeld).toContainEqual({ kind: "meld", meld: 1, index: 0 });
	});

	it("starts at the new meld, or else at the first place", () => {
		expect(firstPlace(legalPlaces(start, ["k01a"]))).toEqual({ row: 2, column: 0 });
		expect(firstPlace([[{ kind: "rack" }]])).toEqual({ row: 0, column: 0 });
	});
});

describe("moveCursor", () => {
	const rows = [["a", "b", "c", "d"], ["e"], ["f", "g", "h"]];
	const at = (row: number, column: number): CursorAt => ({ row, column });

	it.each<[CursorKey, CursorAt, CursorAt]>([
		["ArrowRight", at(0, 0), at(0, 1)],
		["ArrowRight", at(0, 3), at(0, 3)],
		["ArrowLeft", at(0, 1), at(0, 0)],
		["ArrowLeft", at(2, 0), at(2, 0)],
		["ArrowDown", at(0, 3), at(1, 0)],
		["ArrowDown", at(2, 1), at(2, 1)],
		["ArrowUp", at(2, 2), at(1, 0)],
		["ArrowUp", at(0, 2), at(0, 2)],
		["Home", at(2, 2), at(2, 0)],
		["End", at(0, 0), at(0, 3)],
	])("%s goes from %o to %o", (key, from, to) => {
		expect(moveCursor(rows, from, key)).toEqual(to);
	});

	it("knows its keys", () => {
		expect(["Home", "ArrowUp"].every(isCursorKey)).toBe(true);
		expect(["Enter", " ", "a"].some(isCursorKey)).toBe(false);
	});
});
