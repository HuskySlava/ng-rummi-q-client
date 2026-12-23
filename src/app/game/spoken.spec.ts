import type { GameState, LastMove, StateMessage } from "../shared/api/protocol";
import { finishedExample, playingExample } from "../shared/testing/fake-game-socket";
import { joinMessages, plainText } from "../shared/ui/message/message-parts";
import {
	describeDrop,
	describeProblems,
	describeSplit,
	describeState,
	meldName,
	meldNumber,
	meldProblem,
	openMeldName,
	placeName,
	playerName,
	rackName,
	runEnds,
	tileName,
	tileNames,
} from "./spoken";

const RUN = ["r07a", "r08a", "r09b"];
const GROUP = ["b11a", "k11a", "j1"];

describe("names", () => {
	it("names tiles", () => {
		expect(tileNames(["r07a", "k11b", "b01a", "p13a", "j2"])).toBe(
			"red 7, black 11, blue 1, orange 13, joker",
		);
		expect(() => tileName("x07a")).toThrow();
	});

	it.each([
		[RUN, "Meld 2, run, red 7 to 9, valid"],
		[["j1", "r08a", "r09b"], "Meld 2, run, red 7 to 9, valid"],
		[["r07a", "r08a", "j1"], "Meld 2, run, red 7 to 9, valid"],
		[GROUP, "Meld 2, group, blue 11, black 11, joker, valid"],
		[["r07a", "b09a"], "Meld 2, not valid, red 7, blue 9"],
	])("names the meld %o", (tiles, name) => {
		expect(meldName(tiles, 2)).toBe(name);
	});

	it("numbers only the melds that are shown", () => {
		expect([0, 2, 3].map((index) => meldNumber([RUN, [], GROUP, ["r01a"]], index))).toEqual([
			1, 2, 3,
		]);
	});

	it("says what is wrong with a meld", () => {
		expect(meldProblem(RUN, 1)).toBeNull();
		expect(meldProblem(["r07a", "r08a"], 2)).toBe(
			"Meld 2 is not valid: this meld needs 3 tiles.",
		);
	});

	it("says each problem that the melds have, also one of a valid meld", () => {
		const problems = new Map([
			[0, "Play your first meld without changing the table."],
			[2, "This meld needs 3 tiles."],
		]);
		expect(describeProblems([RUN, [], ["r01a"]], problems)).toEqual([
			"Meld 1 is not valid: play your first meld without changing the table.",
			"Meld 2 is not valid: this meld needs 3 tiles.",
		]);
		expect(describeProblems([RUN], new Map())).toEqual([]);
	});

	it("tells the ends of a run, also with jokers", () => {
		expect(runEnds(RUN)).toEqual({ color: "red", from: 7, to: 9 });
		expect(runEnds(["j1", "b05a", "j2"])).toEqual({ color: "blue", from: 4, to: 6 });
	});

	it("names the rack, the players and the places", () => {
		expect([rackName(14), rackName(1)]).toEqual(["Your rack, 14 tiles", "Your rack, 1 tile"]);
		const ada = { name: "Ada", tiles: 9, connected: true, onTurn: false, isYou: false };
		expect(playerName(ada)).toEqual([{ name: "Ada" }, ", 9 tiles"]);
		expect(playerName({ ...ada, tiles: 6, onTurn: true, isYou: true })).toBe(
			"You, 6 tiles, playing now",
		);
		expect(playerName({ ...ada, tiles: 1, connected: false, onTurn: true })).toEqual([
			{ name: "Ada" },
			", 1 tile, away, playing now",
		]);
		expect(placeName({ kind: "meld", meld: 1, index: 2 }, [[], RUN])).toBe(
			"Meld 1, position 3.",
		);
		expect(placeName({ kind: "newMeld" }, [])).toBe("New meld.");
		expect(placeName({ kind: "rack" }, [])).toBe("Your rack.");
	});

	it.each([
		[true, false, "Ada"],
		[false, false, "Ada, away"],
		[true, true, "Ada, playing now"],
		[false, true, "Ada, away, playing now"],
	])(
		"names a player with a hidden count: connected %s, on turn %s",
		(connected, onTurn, name) => {
			const said = playerName({ name: "Ada", tiles: null, connected, onTurn, isYou: false });
			expect(plainText(said)).toBe(name);
			if (name === "Ada") {
				expect(said).toEqual([{ name: "Ada" }]);
			}
		},
	);
});

describe("describeDrop", () => {
	it("says where the tile is now", () => {
		expect(describeDrop([RUN], [[...RUN, "r10a"]], "r10a")).toEqual([
			"Dropped in meld 1, position 4.",
		]);
		expect(describeDrop([RUN], [RUN, ["r10a"]], "r10a")).toEqual([
			"Dropped in a new meld, meld 2.",
		]);
		expect(describeDrop([RUN, ["r10a"]], [RUN, []], "r10a")).toEqual(["Back in your rack."]);
	});

	it("says which changed melds are wrong, but not of one that is too short", () => {
		const said = describeDrop(
			[RUN, GROUP],
			[
				["r07a", "r09b"],
				[...GROUP, "r08a", "r01a"],
			],
			"r08a",
		);
		expect(said[0]).toBe("Dropped in meld 2, position 4.");
		expect(said.length).toBe(2);
		expect(said[1]).toMatch(/^Meld 2 is not valid: /);
		// It was wrong before.
		const wrong = ["r01a", "k05a", "b09a"];
		expect(describeDrop([wrong], [wrong, ["r10a"]], "r10a")).toHaveLength(1);
	});
});

describe("openMeldName", () => {
	it("names a valid meld as always, and never calls another one wrong", () => {
		expect(openMeldName(RUN, 2)).toBe(meldName(RUN, 2));
		expect(openMeldName(["r07a"], 1)).toBe("Meld 1, red 7");
		expect(openMeldName(["r07a", "b09a", "k01a"], 3)).toBe("Meld 3, red 7, blue 9, black 1");
	});
});

describe("describeSplit", () => {
	it("says both melds, with the numbers that are shown", () => {
		const other = ["r10a", "r11a", "r12a"];
		expect(describeSplit([[], GROUP, RUN, other], 2)).toEqual([
			"Split.",
			"Meld 2, run, red 7 to 9, valid.",
			"Meld 3, run, red 10 to 12, valid.",
		]);
	});

	it("doesn't call a part wrong that is too short, but one that is wrong", () => {
		expect(describeSplit([["r07a"], ["r08a", "r09b"]], 0)).toEqual([
			"Split.",
			"Meld 1, red 7.",
			"Meld 2, red 8, red 9.",
		]);
		expect(describeSplit([["r07a", "b09a", "k01a"], RUN], 0)[1]).toBe(
			"Meld 1, not valid, red 7, blue 9, black 1.",
		);
	});
});

describe("describeState", () => {
	let playing: StateMessage;
	let finished: StateMessage;

	beforeAll(async () => {
		playing = await playingExample();
		finished = await finishedExample();
	});

	const next = (game: Partial<GameState>, rack = playing.you.rack): StateMessage => ({
		...playing,
		version: playing.version + 1,
		you: { ...playing.you, rack },
		game: { ...playing.game!, ...game },
	});

	it.each<[LastMove["action"], string[], string]>([
		["play", ["r09b", "j1"], " played red 9, joker."],
		["draw", [], " drew a tile."],
		["pass", [], " passed."],
		["timeout", [], " ran out of time."],
	])("says that another player did: %s", (action, tiles, text) => {
		const before = next({ turn_seat: 0 });
		const after = { ...next({ last: { seat: 0, action, tiles } }), version: 90 };
		expect(describeState(before, after)).toEqual([[{ name: "Ada" }, text], "Your turn."]);
	});

	it("says what I did, and what I drew", () => {
		const after = (action: LastMove["action"], more: string[] = []) =>
			plainText(
				joinMessages(
					describeState(
						playing,
						next({ turn_seat: 0, last: { seat: 1, action, tiles: [] } }, [
							...playing.you.rack,
							...more,
						]),
					),
				),
			);
		expect(after("draw", ["p01a"])).toBe("You drew orange 1. Ada's turn.");
		expect(after("pass")).toBe("You passed. Ada's turn.");
		expect(after("timeout", ["p01a"])).toBe("Time ran out. You drew orange 1. Ada's turn.");
		expect(after("timeout")).toBe("Time ran out. You passed. Ada's turn.");
	});

	it("says only the turn at first, and nothing for the same turn or an old state", () => {
		expect(describeState(null, playing)).toEqual(["Your turn."]);
		expect(describeState(playing, next({}))).toEqual([]);
		expect(describeState(playing, { ...next({ turn_seat: 0 }), version: 1 })).toEqual([]);
	});

	it("says who won, after the last move", () => {
		expect(describeState(playing, finished)).toEqual(["You played red 10.", "You win."]);
		expect(describeState(null, finished)).toEqual(["You win."]);
		expect(describeState(finished, { ...finished, version: 99 })).toEqual([]);
		const lost = { ...finished, result: { ...finished.result!, winner_seat: 0 } };
		expect(describeState(null, lost)).toEqual([[{ name: "Ada" }, " wins."]]);
		// The others left while it was Ada's turn: my move was told before.
		expect(describeState(next({ turn_seat: 0 }), { ...finished, version: 99 })).toEqual([
			"You win.",
		]);
	});

	it("begins again with a rematch", () => {
		expect(describeState(finished, { ...playing, version: 98 })).toEqual(["Your turn."]);
	});
});
