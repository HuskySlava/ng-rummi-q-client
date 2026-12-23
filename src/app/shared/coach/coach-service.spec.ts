import { TestBed } from "@angular/core/testing";
import { type Draft, moveTile, moveTiles, splitMeld, startDraft, undo } from "../../game/draft";
import type { TileId } from "../../game/tiles";
import type { LastMove, StateMessage } from "../api/protocol";
import { playingExample } from "../testing/fake-game-socket";
import { fakeStorage } from "../testing/fake-storage";
import { Coach } from "./coach-service";

const KEY = "rq-coach";
/** 12 points, and with the 9, 10 and 11 of black 30 more. */
const LOW: readonly TileId[] = ["r03a", "r04a", "r05a"];
const HIGH: readonly TileId[] = ["k09b", "k10b", "k11b"];

describe("Coach", () => {
	let example: StateMessage;
	let values: Map<string, string>;
	let coach: Coach;
	let pool: number;

	beforeAll(async () => {
		example = await playingExample();
	});

	beforeEach(() => {
		values = new Map();
		pool = 60;
		vi.stubGlobal("localStorage", fakeStorage(values));
		coach = TestBed.inject(Coach);
	});

	afterEach(() => vi.unstubAllGlobals());

	const saved = () => JSON.parse(values.get(KEY) ?? "null") as unknown;

	/** My turn on seat 1, after a move of another player. Every one is new. */
	function myTurn(code = "K7QM2P"): StateMessage {
		return {
			...example,
			lobby: { ...example.lobby, code },
			you: { seat: 1, rack: [...LOW, ...HIGH], melded: false },
			game: {
				...example.game!,
				turn_seat: 1,
				pool: pool--,
				last: { seat: 0, action: "draw", tiles: [] },
			},
		};
	}

	/** After my move, so it is the turn of another player. */
	function after(action: LastMove["action"], seat = 1): StateMessage {
		const mine = myTurn();
		return {
			...mine,
			game: { ...mine.game!, turn_seat: 2, last: { seat, action, tiles: [] } },
		};
	}

	/** Begins my turn, and the page shows the tip. */
	function begin(state = myTurn()): { state: StateMessage; draft: Draft } {
		const draft = startDraft(state);
		coach.follow(state, draft);
		show();
		return { state, draft };
	}

	/** Moves tiles in my turn, and the page shows the tip, or can't. */
	function build(
		{ state, draft }: { state: StateMessage; draft: Draft },
		tiles: readonly TileId[],
		visible = true,
	): { state: StateMessage; draft: Draft } {
		const next = moveTiles(draft, tiles, { kind: "newMeld" });
		coach.follow(state, next);
		if (visible) {
			show();
		}
		return { state, draft: next };
	}

	function show(): void {
		const tip = coach.tip();
		if (tip) {
			coach.shown(tip);
		}
	}

	function reload(): void {
		TestBed.resetTestingModule();
		coach = TestBed.inject(Coach);
	}

	it("goes from the first tile to the end of the turn", () => {
		const turn = begin();
		expect(coach.tip()).toBe("drag");
		const low = build(turn, LOW);
		expect(coach.tip()).toBe("thirty");
		build(low, HIGH);
		expect(coach.tip()).toBe("end");
		coach.follow(after("play"), null);
		expect(coach.tip()).toBeNull();
		expect(saved()).toEqual({ code: "K7QM2P", done: ["drag", "thirty", "end"], over: false });
	});

	it("is done with the first tip when a tile is on the table, also after an undo", () => {
		const { state, draft } = begin();
		const moved = moveTile(draft, "r03a", { kind: "newMeld" });
		coach.follow(state, moved);
		coach.follow(state, undo(moved));
		expect(coach.tip()).toBeNull();
	});

	it("shows the first tip only in my first turn", () => {
		begin();
		coach.follow(after("draw"), null);
		begin();
		expect(coach.tip()).toBeNull();
	});

	it("still has the tip about 30 points after a draw without a meld", () => {
		begin();
		coach.follow(after("draw"), null);
		build(begin(), LOW);
		expect(coach.tip()).toBe("thirty");
	});

	it.each(["draw", "pass"] as const)(
		"is done with 30 points after it was shown and a %s",
		(action) => {
			build(begin(), LOW);
			coach.follow(after(action), null);
			build(begin(), LOW);
			expect(coach.tip()).toBeNull();
		},
	);

	it("keeps the tip about 30 points when it wasn't on the screen", () => {
		const hidden = build(begin(), LOW, false);
		build(hidden, HIGH);
		coach.gotIt();
		coach.follow(after("draw"), null);
		build(begin(), LOW);
		expect(coach.tip()).toBe("thirty");
	});

	it("forgets what was on the screen in the turn before", () => {
		build(begin(), LOW);
		coach.follow(after("timeout"), null);
		begin();
		coach.follow(after("draw"), null);
		build(begin(), LOW);
		expect(coach.tip()).toBe("thirty");
	});

	describe("the tip about seams", () => {
		const LONG = ["b01a", "b02a", "b03a", "b04a", "b05a", "b06a"];

		/** My turn after my first play, with a long meld on the table. */
		function longTurn(melded = true): StateMessage {
			const state = myTurn();
			return {
				...state,
				you: { ...state.you, melded },
				game: { ...state.game!, table: [LONG] },
			};
		}

		it("comes once I may split the meld", () => {
			begin(longTurn(false));
			expect(coach.tip()).toBe("drag");
			begin(longTurn());
			expect(coach.tip()).toBe("seam");
		});

		it("is done after Got it", () => {
			begin(longTurn());
			coach.gotIt();
			expect(coach.tip()).toBe("drag");
		});

		it("is done after any split, also after an undo", () => {
			const { state, draft } = begin(longTurn());
			const split = splitMeld(draft, 0, 1);
			coach.follow(state, split);
			coach.follow(state, undo(split));
			expect(coach.tip()).toBe("drag");
			expect(saved()).toMatchObject({ done: ["seam"] });
		});

		it("is done when the turn ends in which it was shown", () => {
			begin(longTurn());
			coach.follow(after("draw"), null);
			begin(longTurn());
			expect(coach.tip()).toBeNull();
		});

		it("stays when it wasn't on the screen in that turn", () => {
			const state = longTurn();
			coach.follow(state, startDraft(state));
			coach.follow(after("draw"), null);
			begin(longTurn());
			expect(coach.tip()).toBe("seam");
		});
	});

	it("doesn't take a move of another player for mine", () => {
		build(begin(), LOW);
		coach.follow(after("draw", 0), null);
		build(begin(), LOW);
		expect(coach.tip()).toBe("thirty");
	});

	it("notices the end of my turn when it is my turn again at once", () => {
		begin();
		begin();
		expect(coach.tip()).toBeNull();
	});

	it("goes on when a player only comes or goes", () => {
		const { state, draft } = begin();
		coach.follow({ ...state, version: 99, seats: [] }, draft);
		expect(coach.tip()).toBe("drag");
	});

	it("tells whether a tip is new in this turn", () => {
		const state = myTurn();
		coach.follow(state, startDraft(state));
		expect([coach.shown("drag"), coach.shown("drag")]).toEqual([true, false]);
	});

	it("takes the next tip after Got it, and none after Skip tips", () => {
		const low = build(begin(), LOW);
		coach.gotIt();
		expect(coach.tip()).toBeNull();
		build(low, HIGH);
		expect(coach.tip()).toBe("end");
		coach.skip();
		expect(coach.tip()).toBeNull();
		reload();
		begin();
		expect(coach.tip()).toBeNull();
	});

	it("starts again in the open game at once, also after it was over", () => {
		begin();
		coach.skip();
		coach.restart();
		expect(coach.tip()).toBe("drag");
		expect(saved()).toEqual({ code: "K7QM2P", done: [], over: false });
	});

	it("starts again in the next game when none is open", () => {
		begin();
		coach.skip();
		coach.follow(null, null);
		coach.restart();
		expect(saved()).toEqual({ code: null, done: [], over: false });
		begin(myTurn("ABCDEF"));
		expect(coach.tip()).toBe("drag");
	});

	it("goes on after a reload", () => {
		build(begin(), LOW);
		coach.gotIt();
		reload();
		build(begin(), LOW);
		expect(coach.tip()).toBeNull();
		expect(saved()).toEqual({ code: "K7QM2P", done: ["drag", "thirty"], over: false });
	});

	it("ends with the game, also for a rematch", () => {
		begin();
		const end = after("play");
		coach.follow({ ...end, lobby: { ...end.lobby, status: "finished" } }, null);
		expect(saved()).toMatchObject({ over: true });
		begin();
		expect(coach.tip()).toBeNull();
	});

	it("ends when another game starts, but not in its lobby", () => {
		begin();
		const other = myTurn("ABCDEF");
		coach.follow({ ...other, lobby: { ...other.lobby, status: "waiting" }, game: null }, null);
		expect(saved()).toMatchObject({ over: false });
		begin(other);
		expect(coach.tip()).toBeNull();
		expect(saved()).toMatchObject({ over: true });
	});

	it.each(["{", "null", "[]", '"over"', '{"code":7,"done":"drag","over":"no"}'])(
		"starts from nothing with a saved %s",
		(text) => {
			values.set(KEY, text);
			reload();
			begin();
			expect(coach.tip()).toBe("drag");
		},
	);

	it("works when storage is blocked", () => {
		const blocked = () => {
			throw new Error("blocked");
		};
		vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
		reload();
		begin();
		expect(coach.tip()).toBe("drag");
		coach.skip();
		expect(coach.tip()).toBeNull();
	});
});
