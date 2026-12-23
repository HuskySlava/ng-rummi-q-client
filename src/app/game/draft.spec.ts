import { protocolExamples } from "../shared/testing/protocol-examples";
import {
	check,
	Draft,
	DraftState,
	dropTiles,
	hasMoved,
	moveTile,
	moveTiles,
	MoveTarget,
	orderRack,
	refreshDraft,
	reset,
	SortBy,
	sortOrder,
	splitMeld,
	startDraft,
	Table,
	toArrangeMessage,
	toPlayMessage,
	undo,
} from "./draft";

const NEW_MELD: MoveTarget = { kind: "newMeld" };
const RACK: MoveTarget = { kind: "rack" };

/** Freezes a value and everything in it, so any change in place throws. */
function deepFreeze<T>(value: T): T {
	if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
		Object.freeze(value);
		Object.values(value).forEach(deepFreeze);
	}
	return value;
}

function tiles(text: string): string[] {
	return text.split(" ").filter(Boolean);
}

function at(meld: number, index: number): MoveTarget {
	return { kind: "meld", meld, index };
}

/** A frozen draft from a rack and melds written as text. */
function draftOf(rack: string, table: string[] = [], melded = true): Draft {
	const state = { you: { rack: tiles(rack), melded }, game: { table: table.map(tiles) } };
	return deepFreeze(startDraft(deepFreeze(state)));
}

/** Makes moves one after another, freezing every draft on the way. */
function play(draft: Draft, ...moves: [string, MoveTarget][]): Draft {
	return moves.reduce((now, [tile, to]) => deepFreeze(moveTile(now, tile, to)), draft);
}

/** Moves tiles from the rack into one new meld. */
function build(draft: Draft, text: string): Draft {
	const [first, ...rest] = tiles(text);
	const meld = draft.melds.length;
	return play(
		draft,
		[first, NEW_MELD],
		...rest.map((tile, i): [string, MoveTarget] => [tile, at(meld, i + 1)]),
	);
}

/** Sorts the rack, as the game does. */
function sortBy(draft: Draft, by: SortBy): Draft {
	return orderRack(draft, sortOrder(draft.startRack, draft.rack, by));
}

/** A draft that `moveTile` can't reach: the same start with other melds. */
function withMelds(draft: Draft, ...melds: string[]): Draft {
	return deepFreeze({ ...draft, melds: melds.map(tiles) });
}

describe("startDraft", () => {
	it("starts from the server's table and my rack", async () => {
		const state = (await protocolExamples())["s_state_playing"] as DraftState;
		const draft = startDraft(deepFreeze(state));
		expect(draft.melds).toEqual(state.game?.table);
		expect(draft.rack).toEqual(state.you.rack);
		expect(draft.melded).toBe(true);
		expect(draft.history).toEqual([]);
	});

	it("copies the lists of the state", () => {
		const state = { you: { rack: ["r01a"], melded: false }, game: { table: [["r07a"]] } };
		const draft = startDraft(state);
		state.you.rack.push("r02a");
		state.game.table[0].push("r08a");
		expect(draft.rack).toEqual(["r01a"]);
		expect(draft.melds).toEqual([["r07a"]]);
	});

	it("has an empty table without a game", () => {
		expect(startDraft({ you: { rack: [], melded: false }, game: null }).melds).toEqual([]);
	});
});

describe("moveTile", () => {
	const RUN = "r05a r06a r07a";
	const GROUP = "b05a k05a p05a r05b";
	const ALL = "r04a r08a k01a";
	const start = draftOf(ALL, [RUN, GROUP]);

	// The melds after the move are separated by "/".
	it.each<[string, string, MoveTarget, string, string]>([
		["rack to a new meld", "k01a", NEW_MELD, `${RUN} / ${GROUP} / k01a`, "r04a r08a"],
		["rack to the start of a meld", "r04a", at(0, 0), `r04a ${RUN} / ${GROUP}`, "r08a k01a"],
		["rack into a meld", "k01a", at(0, 1), `r05a k01a r06a r07a / ${GROUP}`, "r04a r08a"],
		["rack to the end of a meld", "r08a", at(0, 3), `${RUN} r08a / ${GROUP}`, "r04a k01a"],
		["to an index past the end", "r08a", at(0, 99), `${RUN} r08a / ${GROUP}`, "r04a k01a"],
		["to an index below 0", "r04a", at(0, -5), `r04a ${RUN} / ${GROUP}`, "r08a k01a"],
		["forwards within a meld", "r05a", at(0, 2), `r06a r07a r05a / ${GROUP}`, ALL],
		["backwards within a meld", "r07a", at(0, 0), `r07a r05a r06a / ${GROUP}`, ALL],
		["between melds", "r05b", at(0, 0), `r05b ${RUN} / b05a k05a p05a`, ALL],
		["table to a new meld", "r05b", NEW_MELD, `${RUN} / b05a k05a p05a / r05b`, ALL],
	])("moves %s", (_, tile, to, melds, rack) => {
		const next = moveTile(start, tile, to);
		expect(next.melds).toEqual(melds.split("/").map(tiles));
		expect(next.rack).toEqual(tiles(rack));
		expect(next.history).toEqual([start.melds]);
	});

	it("takes my own tile back to its place in the rack and keeps the empty meld", () => {
		const back = play(start, ["r08a", NEW_MELD], ["r08a", RACK]);
		expect(back.rack).toEqual(start.rack);
		expect(back.melds).toEqual([...start.melds, []]);
		expect(back.history.length).toBe(2);
	});

	it("can fill an empty meld again", () => {
		const draft = play(start, ["r08a", NEW_MELD], ["r08a", RACK], ["k01a", at(2, 0)]);
		expect(draft.melds[2]).toEqual(["k01a"]);
	});

	it.each<[string, string, MoveTarget]>([
		["an unknown tile", "p13a", NEW_MELD],
		["a table tile to the rack", "r05a", RACK],
		["a rack tile to the rack", "r04a", RACK],
		["a meld that isn't there", "r04a", at(2, 0)],
		["a negative meld", "r04a", at(-1, 0)],
		["the same place", "r06a", at(0, 1)],
		["the end when it is there already", "r07a", at(0, 99)],
	])("does nothing for %s", (_, tile, to) => {
		expect(moveTile(start, tile, to)).toBe(start);
	});

	it("keeps the lists of the melds that it doesn't change", () => {
		const table = draftOf("k01a", [RUN, GROUP, "b11a k11a p11a"]);
		const next = play(table, ["r05b", at(0, 0)]);
		expect(next.melds[2]).toBe(table.melds[2]);
		expect(next.melds[0]).not.toBe(table.melds[0]);
		const added = play(table, ["k01a", NEW_MELD]);
		expect(added.melds.slice(0, 3).every((meld, i) => meld === table.melds[i])).toBe(true);
	});

	it("does nothing for a lone tile to a new meld", () => {
		const draft = play(start, ["r08a", NEW_MELD]);
		expect(moveTile(draft, "r08a", NEW_MELD)).toBe(draft);
	});

	it("leaves earlier drafts as they were", () => {
		const before = structuredClone(start);
		play(start, ["r04a", at(0, 0)], ["r05b", NEW_MELD], ["r04a", RACK]);
		expect(start).toEqual(before);
	});
});

describe("moveTiles", () => {
	const RUN = "r05a r06a r07a r08a";
	const start = draftOf("r04a r09a k01a", [RUN, "b11a k11a p11a"]);
	const move = (ids: string, to: MoveTarget, from = start) =>
		deepFreeze(moveTiles(from, tiles(ids), to));

	it("moves tiles from several places in the order given, as one step", () => {
		const next = move("r08a k01a r09a", NEW_MELD);
		expect(next.melds).toEqual(
			["r05a r06a r07a", "b11a k11a p11a", "r08a k01a r09a"].map(tiles),
		);
		expect(next.rack).toEqual(["r04a"]);
		expect(next.history).toEqual([start.melds]);
		expect(undo(next)).toEqual(start);
	});

	it("counts the index without the tiles that move", () => {
		expect(move("r05a r06a", at(0, 1)).melds[0]).toEqual(tiles("r07a r05a r06a r08a"));
	});

	it("takes several tiles back, also with one that is in the rack already", () => {
		const placed = move("r04a r09a", NEW_MELD);
		expect(move("r04a r09a", RACK, placed).rack).toEqual(start.rack);
		expect(move("r04a k01a", RACK, placed).rack).toEqual(["r04a", "k01a"]);
	});

	it.each<[string, string, MoveTarget]>([
		["nothing", "", NEW_MELD],
		["one unknown tile", "r04a p13a", NEW_MELD],
		["tiles that stay in place", "r05a r06a", at(0, 0)],
		["a whole meld to a new one", RUN, NEW_MELD],
		["a meld that isn't there", "r04a r09a", at(5, 0)],
	])("does nothing for %s", (_, ids, to) => {
		expect(moveTiles(start, tiles(ids), to)).toBe(start);
	});

	it("takes nothing back when one tile isn't mine", () => {
		const placed = move("r04a", NEW_MELD);
		expect(moveTiles(placed, ["r04a", "r05a"], RACK)).toBe(placed);
	});
});

describe("dropTiles", () => {
	const RUN = "r05a r06a r07a";
	const GROUP = "b11a k11a p11a";
	const start = draftOf("r04a r08a k01a r11a j1 r09a", [RUN, GROUP]);
	const drop = (ids: string, to: MoveTarget, from = start) =>
		deepFreeze(dropTiles(from, tiles(ids), to));

	it.each([0, 1, 2, 3])("puts a 4 at the front of 5 6 7 from gap %i", (index) => {
		const next = drop("r04a", at(0, index));
		expect(next.melds).toEqual([`r04a ${RUN}`, GROUP].map(tiles));
		expect(undo(next)).toEqual(start);
	});

	it.each<[string, string, MoveTarget, string]>([
		["an 8 to the back", "r08a", at(0, 0), `${RUN} r08a`],
		["two tiles to the back, in ascending order", "r09a r08a", at(0, 1), `${RUN} r08a r09a`],
		["a joker that fits at both ends to the gap", "j1", at(0, 3), `${RUN} j1`],
		["a joker that fits at both ends to the other gap", "j1", at(0, 0), `j1 ${RUN}`],
		["what fits nowhere to the gap", "k01a", at(0, 1), "r05a k01a r06a r07a"],
	])("puts %s", (_, ids, to, expected) => {
		expect(drop(ids, to).melds[0]).toEqual(tiles(expected));
	});

	it.each([0, 1, 2, 3])("leaves the place in a group to the player: gap %i", (index) => {
		const expected = tiles(GROUP);
		expected.splice(index, 0, "r11a");
		expect(drop("r11a", at(1, index)).melds[1]).toEqual(expected);
	});

	it("puts a tile right that is moved within its meld", () => {
		const wrong = withMelds(start, "r05a r07a r06a", GROUP);
		expect(drop("r06a", at(0, 0), wrong).melds[0]).toEqual(tiles(RUN));
		expect(dropTiles(start, ["r05a"], at(0, 2))).toBe(start);
	});

	it.each<[string, string, string]>([
		["shuffled tiles", "k03a k01a k02a", "k01a k02a k03a"],
		["a joker in the gap", "k01a k03a j1", "k01a j1 k03a"],
		["an order that is valid already, with the joker in front", "j1 k02a k03a", "j1 k02a k03a"],
		["no run", "k01a k03a b05a", "k01a k03a b05a"],
	])("arranges a new meld from my rack: %s", (_, ids, expected) => {
		const mine = draftOf("k01a k02a k03a j1 b05a");
		const next = drop(ids, NEW_MELD, mine);
		expect(next.melds).toEqual([tiles(expected)]);
		expect(next.history.length).toBe(1);
	});

	it("arranges a new meld that grows one by one, and undoes only the last tile", () => {
		const mine = draftOf("k07a k05a k08a k06a");
		const three = drop("k08a", at(0, 0), drop("k05a", at(0, 1), drop("k07a", NEW_MELD, mine)));
		expect(three.melds[0]).toEqual(tiles("k08a k07a k05a"));
		const four = drop("k06a", at(0, 0), three);
		expect(four.melds[0]).toEqual(tiles("k05a k06a k07a k08a"));
		expect(undo(four)).toEqual(three);
	});

	it("doesn't arrange a meld with a tile from the table", () => {
		expect(drop("r09a r07a r08a", NEW_MELD).melds[2]).toEqual(tiles("r09a r07a r08a"));
	});

	it("takes tiles back to the rack", () => {
		expect(drop("k01a", RACK, drop("k01a", NEW_MELD)).rack).toEqual(start.rack);
	});

	describe("for a whole meld", () => {
		const TABLE = ["r05a r06a r07a", "r08a r09a r10a", "r01a r02a r03a", "r04a", GROUP];
		const table = draftOf("k01a", TABLE);
		const join = (from: number, to: number, index = 0) =>
			drop(table.melds[from].join(" "), at(to, index), table).melds;

		it("joins at the front and at the back, and leaves an empty meld", () => {
			expect(join(0, 1, 3)[1]).toEqual(tiles("r05a r06a r07a r08a r09a r10a"));
			expect(join(1, 0)[0]).toEqual(tiles("r05a r06a r07a r08a r09a r10a"));
			expect(join(1, 0)[1]).toEqual([]);
		});

		it("joins in the middle", () => {
			const split = draftOf("k01a", ["r01a r02a r05a", "r03a r04a"]);
			expect(drop("r03a r04a", at(0, 0), split).melds[0]).toEqual(
				tiles("r01a r02a r03a r04a r05a"),
			);
		});

		it("goes to the gap when it fits nowhere", () => {
			expect(join(2, 4, 1)[4]).toEqual(tiles("b11a r01a r02a r03a k11a p11a"));
		});

		it("does nothing on itself, also when it isn't in order", () => {
			const wrong = withMelds(table, "r07a r05a r06a");
			expect(dropTiles(table, table.melds[0], at(0, 2))).toBe(table);
			expect(dropTiles(wrong, wrong.melds[0], at(0, 1))).toBe(wrong);
		});
	});
});

describe("splitMeld", () => {
	const start = draftOf("k01a", ["r05a r06a r07a r08a", "b11a k11a p11a"]);

	it("puts the second part right after the first, as one step", () => {
		const next = deepFreeze(splitMeld(start, 0, 1));
		expect(next.melds).toEqual(["r05a", "r06a r07a r08a", "b11a k11a p11a"].map(tiles));
		expect(next.melds[2]).toBe(start.melds[1]);
		expect(next.history.length).toBe(1);
		expect(undo(next)).toEqual(start);
	});

	it("splits the last meld, and keeps an empty one before it", () => {
		const table = withMelds(start, "", "r05a r06a r07a r08a");
		expect(splitMeld(table, 1, 2).melds).toEqual([[], tiles("r05a r06a"), tiles("r07a r08a")]);
	});

	it.each([
		["the start", 0, 0],
		["the end", 0, 4],
		["a place outside", 0, 9],
		["a meld that isn't there", 5, 1],
	])("does nothing at %s", (_, meld, index) => {
		expect(splitMeld(start, meld, index)).toBe(start);
	});
});

describe("refreshDraft", () => {
	const TABLE = ["r05a r06a r07a"];
	const moved = play(draftOf("r08a k01a", TABLE, false), ["r08a", at(0, 3)]);
	const stateOf = (rack: string, table = TABLE, melded = false): DraftState =>
		deepFreeze({ you: { rack: tiles(rack), melded }, game: { table: table.map(tiles) } });

	it("keeps the moves on the same table", () => {
		expect(refreshDraft(moved, stateOf("r08a k01a"))).toEqual(moved);
	});

	it("takes the new order of the rack, and melded", () => {
		const start = play(draftOf("r08a k01a b02a", TABLE, false), ["r08a", at(0, 3)]);
		const next = refreshDraft(start, stateOf("b02a k01a r08a", TABLE, true));
		expect(next.melds).toEqual(start.melds);
		expect(next.history).toEqual(start.history);
		expect(next.rack).toEqual(["b02a", "k01a"]);
		expect(next.melded).toBe(true);
	});

	it.each([
		["I got a tile", stateOf("r08a k01a b02a")],
		["the table has changed", stateOf("r08a k01a", ["r05a r06a r07a r08b"])],
		["the order in a meld has changed", stateOf("r08a k01a", ["r06a r05a r07a"])],
		["there is one more meld", stateOf("r08a k01a", [...TABLE, "b11a k11a p11a"])],
		["a placed tile isn't mine any more", stateOf("k01a")],
	])("starts again when %s", (_, state) => {
		expect(refreshDraft(moved, state)).toEqual(startDraft(state));
	});

	it("starts again when undo would bring back a tile that isn't mine", () => {
		const back = play(moved, ["r08a", RACK]);
		const state = stateOf("k01a");
		expect(refreshDraft(back, state)).toEqual(startDraft(state));
	});
});

describe("hasMoved", () => {
	const start = draftOf("r08a r09a", ["r05a r06a r07a"]);

	it("is false at the start and when everything is back", () => {
		expect(hasMoved(start)).toBe(false);
		const there = play(start, ["r08a", NEW_MELD], ["r07a", NEW_MELD]);
		expect(hasMoved(there)).toBe(true);
		expect(hasMoved(play(there, ["r08a", RACK], ["r07a", at(0, 2)]))).toBe(false);
	});

	it("doesn't mind where a meld is", () => {
		const draft = withMelds(draftOf("", ["r05a r06a", "b01a"]), "b01a", "", "r05a r06a");
		expect(hasMoved(draft)).toBe(false);
	});
});

describe("orderRack", () => {
	it("changes only the order, and leaves placed tiles on the table", () => {
		const moved = play(draftOf("r01a r02a r03a"), ["r02a", NEW_MELD]);
		const next = orderRack(moved, tiles("r03a r02a r01a"));
		expect(next.rack).toEqual(["r03a", "r01a"]);
		expect(next.melds).toEqual(moved.melds);
		expect(next.history).toEqual(moved.history);
		expect(undo(next).rack).toEqual(["r03a", "r02a", "r01a"]);
	});
});

describe("undo and reset", () => {
	const start = draftOf("r08a r04a", ["r05a r06a r07a"]);

	it("takes back moves one by one", () => {
		const one = play(start, ["r08a", at(0, 3)]);
		const two = play(one, ["r04a", at(0, 0)]);
		const back = deepFreeze(undo(two));
		expect(back).toEqual(one);
		expect(undo(back)).toEqual(start);
	});

	it("does nothing without history", () => {
		expect(undo(start)).toBe(start);
	});

	it("keeps the sorting when a move is undone", () => {
		const moved = play(start, ["r08a", at(0, 3)]);
		const back = undo(deepFreeze(sortBy(moved, "number")));
		expect(back.melds).toEqual(start.melds);
		expect(back.rack).toEqual(["r04a", "r08a"]);
	});

	it("resets the turn and keeps the sorting", () => {
		const sorted = deepFreeze(sortBy(start, "number"));
		const moved = play(sorted, ["r08a", at(0, 3)], ["r05a", NEW_MELD]);
		const back = reset(moved);
		expect(back.melds).toEqual(start.melds);
		expect(back.rack).toEqual(["r04a", "r08a"]);
		expect(back.history).toEqual([]);
	});
});

describe("sortOrder", () => {
	const start = draftOf("j2 p02a k13a r09b b05a r09a j1 r02a");

	it("sorts by colour, then number, jokers last", () => {
		expect(sortBy(start, "color").rack).toEqual(tiles("r02a r09a r09b b05a k13a p02a j1 j2"));
	});

	it("sorts by number, then colour, jokers last", () => {
		expect(sortBy(start, "number").rack).toEqual(tiles("r02a p02a b05a r09a r09b k13a j1 j2"));
	});

	it("puts sets first, then the rest by colour, jokers last", () => {
		const rack = draftOf("j1 k13a r05a p01a r03a b13a r04a b02a");
		expect(sortBy(rack, "sets").rack).toEqual(tiles("r03a r04a r05a b02a b13a k13a p01a j1"));
	});

	it("makes sets only of what is still in the rack", () => {
		const rack = draftOf("b02a r05a r03a r04a k01a");
		const moved = play(rack, ["r04a", NEW_MELD]);
		const sorted = sortBy(moved, "sets");
		expect(sorted.rack).toEqual(tiles("r03a r05a b02a k01a"));
		expect(sorted.startRack).toEqual(tiles("r03a r05a b02a k01a r04a"));
	});

	it("is not a move, and leaves played tiles on the table", () => {
		const moved = play(start, ["b05a", NEW_MELD]);
		const sorted = sortBy(moved, "color");
		expect(sorted.rack).toEqual(tiles("r02a r09a r09b k13a p02a j1 j2"));
		expect(sorted.melds).toEqual(moved.melds);
		expect(sorted.history).toEqual(moved.history);
	});
});

describe("check", () => {
	const TABLE = ["r05a r06a r07a", "b11a k11a p11a"];

	it("allows a valid play", () => {
		const draft = play(draftOf("r08a k01a", TABLE), ["r08a", at(0, 3)]);
		expect(check(draft)).toEqual({ problems: [], canEndTurn: true, firstMeldValue: 0 });
	});

	it("allows a free rearrangement after the first meld", () => {
		const draft = play(
			draftOf("r08a r09a r11a", TABLE),
			["r07a", NEW_MELD],
			["r08a", at(2, 1)],
			["r09a", at(2, 2)],
			["r11a", at(1, 3)],
		);
		expect(check(draft).problems).toEqual([{ code: "meld_invalid", meld: 0 }]);
		const fixed = play(draft, ["r05a", at(2, 0)], ["r06a", at(2, 1)]);
		expect(check(fixed)).toEqual({ problems: [], canEndTurn: true, firstMeldValue: 0 });
	});

	it("meld_invalid: names each meld and skips empty ones", () => {
		const draft = play(
			draftOf("r08a k01a k02a", TABLE),
			["r08a", NEW_MELD],
			["r08a", at(0, 3)],
			["k01a", NEW_MELD],
			["k02a", at(1, 0)],
		);
		expect(draft.melds[2]).toEqual([]);
		expect(check(draft).problems).toEqual([
			{ code: "meld_invalid", meld: 1 },
			{ code: "meld_invalid", meld: 3 },
		]);
		expect(check(draft).canEndTurn).toBe(false);
	});

	it("tiles_not_owned: a tile from nowhere", () => {
		const draft = withMelds(
			draftOf("r08a", TABLE),
			"r05a r06a r07a r08a",
			"b11a k11a p11a r11a",
		);
		expect(check(draft).problems).toEqual([{ code: "tiles_not_owned", meld: 1 }]);
	});

	it("table_tiles_missing: a table tile that is gone", () => {
		const draft = withMelds(draftOf("r08a", TABLE), "r06a r07a r08a", "b11a k11a p11a");
		expect(check(draft).problems).toEqual([{ code: "table_tiles_missing" }]);
	});

	it("no_tile_played: nothing moved, or only table tiles", () => {
		const start = draftOf("r08a", ["r05a r06a r07a", "b05a k05a p05a r05b"]);
		expect(check(start).problems).toEqual([{ code: "no_tile_played" }]);
		expect(check(start).canEndTurn).toBe(false);
		const moved = play(start, ["b05a", at(1, 3)]);
		expect(check(moved).problems).toEqual([{ code: "no_tile_played" }]);
	});

	it("no_tile_played: not also too low before the first meld", () => {
		expect(check(draftOf("r08a", TABLE, false)).problems).toEqual([{ code: "no_tile_played" }]);
	});

	it("duplicate_tile: names the meld with the second one", () => {
		const start = draftOf("r08a", TABLE);
		const across = withMelds(start, ...TABLE, "r06a r07a r08a");
		expect(check(across).problems).toEqual([{ code: "duplicate_tile", meld: 2 }]);
		const within = withMelds(start, "r05a r06a r07a r08a", "b11a k11a p11a p11a");
		expect(check(within).problems).toEqual([
			{ code: "meld_invalid", meld: 1 },
			{ code: "duplicate_tile", meld: 1 },
		]);
	});

	it("initial_meld_too_low: 29 is not enough, 30 is", () => {
		// 2 + 3 + 4 + 5 = 14 and 5 + 5 + 5 = 15.
		const start = draftOf("r02a r03a r04a r05b b05a k05a p05a", TABLE, false);
		const low = build(build(start, "r02a r03a r04a r05b"), "b05a k05a p05a");
		expect(check(low)).toEqual({
			problems: [{ code: "initial_meld_too_low" }],
			canEndTurn: false,
			firstMeldValue: 29,
		});
		const enough = build(draftOf("r09a r10a r11a", TABLE, false), "r09a r10a r11a");
		expect(check(enough)).toEqual({ problems: [], canEndTurn: true, firstMeldValue: 30 });
	});

	it("adds up several first melds", () => {
		const one = build(draftOf("r04a r05b r06b b05a k05a p05a", TABLE, false), "r04a r05b r06b");
		expect(check(one).firstMeldValue).toBe(15);
		const two = build(one, "b05a k05a p05a");
		expect(check(two)).toEqual({ problems: [], canEndTurn: true, firstMeldValue: 30 });
	});

	it("doesn't count an invalid meld towards the first 30", () => {
		const draft = build(draftOf("r11a r12a r13a k13a", TABLE, false), "r12a r13a k13a");
		expect(check(draft)).toEqual({
			problems: [{ code: "meld_invalid", meld: 2 }, { code: "initial_meld_too_low" }],
			canEndTurn: false,
			firstMeldValue: 0,
		});
	});

	it("has no minimum once I have melded", () => {
		const draft = build(draftOf("r01a r02a r03a", TABLE), "r01a r02a r03a");
		expect(check(draft)).toEqual({ problems: [], canEndTurn: true, firstMeldValue: 6 });
	});

	it("initial_meld_touches_table: adding to a meld on the table", () => {
		const start = draftOf("r08a r09a r10a r11a", TABLE, false);
		const draft = play(build(start, "r09a r10a r11a"), ["r08a", at(0, 3)]);
		expect(check(draft)).toEqual({
			problems: [{ code: "initial_meld_touches_table", meld: 0 }],
			canEndTurn: false,
			firstMeldValue: 30,
		});
	});

	it("initial_meld_touches_table: another order in a meld on the table", () => {
		const start = draftOf("r09a r10a r11a", TABLE, false);
		const draft = play(build(start, "r09a r10a r11a"), ["b11a", at(1, 2)]);
		expect(check(draft).problems).toEqual([{ code: "initial_meld_touches_table", meld: 1 }]);
	});

	it("doesn't mind another order of the melds before the first meld", () => {
		const start = draftOf("r09a r10a r11a", TABLE, false);
		const draft = withMelds(start, "b11a k11a p11a", "r09a r10a r11a", "r05a r06a r07a");
		expect(check(draft).problems).toEqual([]);
	});
});

describe("toArrangeMessage", () => {
	it("has the table without empty melds, valid or not, and changes nothing", () => {
		const start = draftOf("r08a k01a", ["r05a r06a r07a"]);
		const draft = deepFreeze(
			play(start, ["r08a", NEW_MELD], ["r08a", at(0, 3)], ["k01a", NEW_MELD]),
		);
		expect(draft.melds.length).toBe(3);
		expect(toArrangeMessage(draft)).toEqual({
			type: "arrange",
			table: [["r05a", "r06a", "r07a", "r08a"], ["k01a"]],
		});
	});
});

describe("toPlayMessage", () => {
	it("has the shape of the protocol example", async () => {
		const example = (await protocolExamples())["c_play"] as { table: Table };
		const [run, group] = example.table.map((meld) => meld.join(" "));
		const draft = build(build(draftOf(`${group} ${run}`), run), group);
		expect(toPlayMessage(draft)).toEqual(example);
	});

	it("drops empty melds", () => {
		const draft = play(
			draftOf("r08a", ["r05a r06a r07a"]),
			["r08a", NEW_MELD],
			["r08a", at(0, 3)],
		);
		expect(draft.melds.length).toBe(2);
		expect(toPlayMessage(draft)).toEqual({
			type: "play",
			table: [["r05a", "r06a", "r07a", "r08a"]],
		});
	});
});
