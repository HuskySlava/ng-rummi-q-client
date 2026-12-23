import type { GameState, LobbyStatus, StateMessage } from "../../../shared/api/protocol";
import { playingExample } from "../../../shared/testing/fake-game-socket";
import { cuesFor, tableChange } from "./game-cues";

const ME = 1;
const ADA = 0;
const JUNO = 2;

describe("tableChange", () => {
	it("tells what came and what went, but not what only moved", () => {
		const before = [["r05a", "r06a", "r07a"], ["k01a"]];
		const after = [["r06a", "r07a"], ["b02a", "r05a"], ["b01a"]];
		expect(tableChange(before, after)).toEqual({ came: ["b02a", "b01a"], went: ["k01a"] });
		expect(tableChange(before, before)).toEqual({ came: [], went: [] });
	});
});

describe("cuesFor", () => {
	let example: StateMessage;

	beforeAll(async () => {
		example = await playingExample();
	});

	interface Options extends Partial<GameState> {
		rack?: string[];
		status?: LobbyStatus;
		code?: string;
		/** The tile counts of Ada, me and Juno. `null` is a hidden one. */
		counts?: [number | null, number, number | null];
	}

	/** By default it is Ada's turn, after a move of Juno. */
	function state(options: Options = {}): StateMessage {
		const {
			rack = ["r01a", "r02b"],
			status = "playing",
			code,
			counts = [9, 2, 15],
			...game
		} = options;
		return {
			...example,
			lobby: { ...example.lobby, status, code: code ?? example.lobby.code },
			you: { ...example.you, rack },
			seats: example.seats.map((one, index) => ({ ...one, tiles: counts[index] })),
			game: {
				...example.game!,
				table: [["b11a", "k11a", "p11a"]],
				turn_seat: ADA,
				last: { seat: JUNO, action: "draw", tiles: [] },
				...game,
			},
		};
	}

	const DEAL = { kind: "deal" };

	it("deals a game that just began", () => {
		const next = state({ last: null });
		expect(cuesFor(null, next)).toEqual([DEAL]);
		expect(cuesFor(state({ status: "waiting", last: null }), next)).toContainEqual(DEAL);
		expect(
			cuesFor({ ...next, game: null, lobby: { ...next.lobby, status: "waiting" } }, next),
		).toEqual([DEAL]);
	});

	it("deals once", () => {
		expect(cuesFor(state({ last: null }), state({ last: null }))).toEqual([]);
	});

	it("deals a rematch, and nothing in it is drawn", () => {
		const prev = state({ status: "finished", counts: [3, 0, 5], rack: [], turn_seat: ME });
		const next = state({ last: null, counts: [14, 14, 14], rack: ["r05a"] });
		expect(cuesFor(prev, next)).toEqual([DEAL, { kind: "turn", mine: false }]);
	});

	it("says nothing when I open a running game, or another one", () => {
		expect(cuesFor(null, state())).toEqual([]);
		expect(cuesFor(state({ code: "ABCDEF", turn_seat: ME, rack: [] }), state())).toEqual([]);
	});

	it("sees what I drew", () => {
		const next = state({ rack: ["r01a", "p05a", "r02b"], turn_seat: JUNO });
		expect(cuesFor(state({ turn_seat: ME }), next)).toEqual([
			{ kind: "myDraw", tiles: ["p05a"] },
			{ kind: "turn", mine: false },
		]);
	});

	it("sees what another player put on the table, without what was there", () => {
		const next = state({
			table: [
				["r05a", "r06a", "r07a", "k11a"],
				["b11a", "p11a"],
			],
			last: { seat: ADA, action: "play", tiles: ["r07a", "r06a", "k11a", "r05a"] },
			counts: [6, 2, 15],
			turn_seat: ME,
		});
		expect(cuesFor(state(), next)).toEqual([
			{ kind: "play", seat: ADA, tiles: ["r07a", "r06a", "r05a"] },
			{ kind: "turn", mine: true },
		]);
		// Someone reconnects: the same `last` comes again.
		expect(cuesFor(next, { ...next, version: next.version + 1 })).toEqual([]);
	});

	it("leaves my own play alone", () => {
		const next = state({
			table: [["r01a"]],
			last: { seat: ME, action: "play", tiles: ["r01a"] },
			rack: ["r02b"],
			turn_seat: JUNO,
		});
		expect(cuesFor(state({ turn_seat: ME }), next)).toEqual([{ kind: "turn", mine: false }]);
	});

	it.each(["draw", "timeout"] as const)("sees a %s of another player by the count", (action) => {
		const next = state({
			last: { seat: ADA, action, tiles: [] },
			counts: [10, 2, 15],
			turn_seat: ME,
		});
		expect(cuesFor(state(), next)).toEqual([
			{ kind: "draw", seat: ADA },
			{ kind: "turn", mine: true },
		]);
	});

	it("has no draw for a pass", () => {
		const next = state({ last: { seat: ADA, action: "pass", tiles: [] }, turn_seat: ME });
		expect(cuesFor(state(), next)).toEqual([{ kind: "turn", mine: true }]);
	});

	describe("with hidden tile counts", () => {
		const HIDDEN: Options = { counts: [null, 2, null], pool: 62 };
		const TURN = { kind: "turn", mine: true };

		it.each(["draw", "timeout"] as const)("sees a %s by the pool", (action) => {
			const last = { seat: ADA, action, tiles: [] };
			const next = state({ ...HIDDEN, last, pool: 61, turn_seat: ME });
			expect(cuesFor(state(HIDDEN), next)).toEqual([{ kind: "draw", seat: ADA }, TURN]);
			// The same state again, as when someone reconnects.
			expect(cuesFor(next, { ...next, version: next.version + 1 })).toEqual([]);
		});

		it.each([
			["a pass", "pass", 0],
			["a timeout with an empty pool", "timeout", 0],
		] as const)("has no draw for %s", (_, action, pool) => {
			const last = { seat: ADA, action, tiles: [] };
			const next = state({ ...HIDDEN, last, pool, turn_seat: ME });
			expect(cuesFor(state({ ...HIDDEN, pool }), next)).toEqual([TURN]);
		});

		it("has no draw for a play", () => {
			const table = [["b11a", "k11a", "p11a", "r11a"]];
			const last = { seat: ADA, action: "play" as const, tiles: ["r11a"] };
			const next = state({ ...HIDDEN, table, last, turn_seat: ME });
			expect(cuesFor(state(HIDDEN), next)).toEqual([
				{ kind: "play", seat: ADA, tiles: ["r11a"] },
				TURN,
			]);
		});

		it("doesn't take my draw for one of the others", () => {
			const last = { seat: ME, action: "draw" as const, tiles: [] };
			const rack = ["r01a", "r02b", "p05a"];
			const counts: Options["counts"] = [null, 3, null];
			const next = state({ ...HIDDEN, counts, rack, last, pool: 61, turn_seat: JUNO });
			expect(cuesFor(state({ ...HIDDEN, turn_seat: ME }), next)).toEqual([
				{ kind: "myDraw", tiles: ["p05a"] },
				{ kind: "turn", mine: false },
			]);
		});

		it("draws nothing when the counts come back at the end", () => {
			const last = { seat: ADA, action: "pass" as const, tiles: [] };
			const before = state({ ...HIDDEN, pool: 0 });
			const next = state({ status: "finished", counts: [9, 2, 15], last, pool: 0 });
			expect(cuesFor(before, next)).toEqual([]);
		});
	});

	it("says nothing about a change without a move", () => {
		expect(cuesFor(state(), state())).toEqual([]);
	});

	it("shows the last play of a game, but no next turn", () => {
		const next = state({
			status: "finished",
			table: [["b11a", "k11a", "p11a", "r11a"]],
			last: { seat: ADA, action: "play", tiles: ["r11a"] },
			turn_seat: ME,
		});
		expect(cuesFor(state(), next)).toEqual([{ kind: "play", seat: ADA, tiles: ["r11a"] }]);
	});
});
