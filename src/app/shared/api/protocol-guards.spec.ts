import { startDraft, toArrangeMessage, toPlayMessage } from "../../game/draft";
import { ALL_TILE_IDS } from "../models/tile";
import {
	isAddBotMessage,
	isArrangeMessage,
	isDrawMessage,
	isHelloMessage,
	isLeaveMessage,
	isPingMessage,
	isPlayMessage,
	isReadyMessage,
	isRematchMessage,
	isRemoveBotMessage,
	isStartMessage,
} from "../testing/client-message-guards";
import { protocolExamples } from "../testing/protocol-examples";
import {
	isArrangingMessage,
	isErrorMessage,
	isPongMessage,
	isStateMessage,
} from "./message-guards";
import type { ArrangeMessage, PlayMessage } from "./protocol";
import {
	type Guard,
	isErrorBody,
	isHealth,
	isLeaderboard,
	isLobbyCreated,
	isLobbyInfo,
	isMe,
	isPlayerCreated,
} from "./protocol-guards";

const GUARDS: Record<string, Guard<unknown>> = {
	error: isErrorBody,
	player_created: isPlayerCreated,
	lobby_created: isLobbyCreated,
	lobby_info: isLobbyInfo,
	leaderboard: isLeaderboard,
	c_hello: isHelloMessage,
	c_ready: isReadyMessage,
	c_add_bot: isAddBotMessage,
	c_remove_bot: isRemoveBotMessage,
	c_start: isStartMessage,
	c_play: isPlayMessage,
	c_draw: isDrawMessage,
	c_arrange: isArrangeMessage,
	c_rematch: isRematchMessage,
	c_leave: isLeaveMessage,
	c_ping: isPingMessage,
	s_state_waiting: isStateMessage,
	s_state_playing: isStateMessage,
	s_state_finished: isStateMessage,
	s_error: isErrorMessage,
	s_pong: isPongMessage,
	s_arranging: isArrangingMessage,
};

/** A copy with one value changed, or removed when `value` is `undefined`. */
function changed(source: unknown, path: string, value: unknown): unknown {
	const copy: unknown = structuredClone(source);
	const keys = path.split(".");
	const last = keys.pop() ?? "";
	let target = copy as Record<string, unknown>;
	for (const key of keys) {
		target = target[key] as Record<string, unknown>;
	}
	expect(Object.hasOwn(target, last)).toBe(true);
	if (value === undefined) {
		delete target[last];
	} else {
		target[last] = value;
	}
	return copy;
}

describe("protocol guards", () => {
	let examples: Record<string, unknown>;

	beforeAll(async () => {
		examples = await protocolExamples();
	});

	it("has a guard for every example", () => {
		expect(Object.keys(GUARDS).sort()).toEqual(Object.keys(examples).sort());
	});

	it.each(Object.keys(GUARDS))("accepts the example %s", (name) => {
		expect(GUARDS[name](examples[name])).toBe(true);
	});

	it.each(Object.keys(GUARDS))("refuses %s when it is not an object", (name) => {
		for (const value of [null, undefined, "text", 1, true, [], [examples[name]], {}]) {
			expect(GUARDS[name](value)).toBe(false);
		}
	});

	it.each(Object.keys(GUARDS).filter((name) => /^[cs]_/.test(name)))(
		"refuses %s with another type",
		(name) => {
			expect(GUARDS[name](changed(examples[name], "type", "other"))).toBe(false);
		},
	);

	it.each<[string, string, unknown]>([
		["error", "error.code", "teapot"],
		["error", "error.message", undefined],
		["error", "error.detail", 7],
		["error", "error.detail", null],
		["player_created", "token", undefined],
		["player_created", "name", null],
		["lobby_created", "code", 5],
		["lobby_info", "status", "paused"],
		["lobby_info", "seats_taken", 1.5],
		["lobby_info", "seats_taken", -1],
		["lobby_info", "seats_total", "4"],
		["leaderboard", "entries", null],
		["leaderboard", "entries.0.wins", undefined],
		["leaderboard", "entries.0.score", "310"],
		["c_hello", "token", undefined],
		["c_ready", "ready", "yes"],
		["c_remove_bot", "seat", null],
		["c_play", "table.0.0", "r14a"],
		["c_play", "table.0", "r07a"],
		["c_arrange", "table.0.0", "r14a"],
		["c_arrange", "table", null],
		["s_arranging", "seat", 4],
		["s_arranging", "seat", undefined],
		["s_arranging", "table", undefined],
		["s_arranging", "table.0", []],
		["s_arranging", "table.0.0", "x01a"],
		["s_arranging", "table.0.0", "j1"],
		["s_state_waiting", "version", undefined],
		["s_state_waiting", "game", undefined],
		["s_state_waiting", "lobby.status", "paused"],
		["s_state_waiting", "lobby.turn_seconds", 45],
		["s_state_waiting", "lobby.hints", "true"],
		["s_state_waiting", "lobby.hints", 1],
		["s_state_waiting", "lobby.hints", null],
		["s_state_waiting", "lobby.tile_counts", "true"],
		["s_state_waiting", "lobby.tile_counts", 1],
		["s_state_waiting", "lobby.tile_counts", null],
		["s_state_waiting", "you", null],
		["s_state_waiting", "seats.1.connected", undefined],
		["s_state_playing", "you.rack.0", "x01a"],
		["s_state_playing", "seats.0.tiles", ["r01a"]],
		["s_state_playing", "seats.0.tiles", undefined],
		["s_state_playing", "seats.0.tiles", "9"],
		["s_state_playing", "seats.0.tiles", -1],
		["s_state_playing", "game.table.0.1", null],
		["s_state_playing", "game.pool", null],
		["s_state_playing", "game.turn_ends_at", "soon"],
		["s_state_playing", "game.last.action", "cheat"],
		["s_state_playing", "game.last.tiles", null],
		["s_state_finished", "result.reason", "boredom"],
		["s_state_finished", "result.scores.0.score", null],
		["s_error", "error", null],
		["s_error", "error.code", "teapot"],
	])("refuses %s with %s set to %j", (name, path, value) => {
		expect(GUARDS[name](changed(examples[name], path, value))).toBe(false);
	});

	it.each(
		["s_state_waiting", "s_state_playing", "s_state_finished"].flatMap((name) => [
			[name, "lobby.hints"],
			[name, "lobby.tile_counts"],
		]),
	)("accepts %s with %s on, off, and from a server that doesn't say it", (name, path) => {
		for (const value of [true, false, undefined]) {
			expect(isStateMessage(changed(examples[name], path, value))).toBe(true);
		}
	});

	it("accepts a hidden tile count", () => {
		expect(isStateMessage(changed(examples["s_state_playing"], "seats.0.tiles", null))).toBe(
			true,
		);
	});

	describe("the limits of a state", () => {
		const state = (path: string, value: unknown) =>
			isStateMessage(changed(examples["s_state_playing"], path, value));
		const finished = (path: string, value: unknown) =>
			isStateMessage(changed(examples["s_state_finished"], path, value));
		const seats = (...numbers: number[]) => {
			const [first] = (examples["s_state_playing"] as { seats: object[] }).seats;
			return numbers.map((seat) => ({ ...first, seat }));
		};
		const scores = (...numbers: number[]) => numbers.map((seat) => ({ seat, score: 0 }));
		/** A table of melds with one tile each. */
		const melds = (count: number) => ALL_TILE_IDS.slice(0, count).map((id) => [id]);

		it.each([
			"lobby.host_seat",
			"you.seat",
			"seats.0.seat",
			"game.turn_seat",
			"game.last.seat",
		])("takes a seat from 0 to 3 as %s", (path) => {
			expect(state(path, 3)).toBe(true);
			for (const seat of [4, 99, -1, 1.5, "1"]) {
				expect(state(path, seat)).toBe(false);
			}
		});

		it("takes a seat from 0 to 3 in the result", () => {
			for (const path of ["result.winner_seat", "result.scores.0.seat"]) {
				expect(finished(path, 3)).toBe(true);
				expect(finished(path, 4)).toBe(false);
			}
		});

		it("takes up to 4 seats, each once", () => {
			expect(state("seats", seats(0, 1, 2, 3))).toBe(true);
			expect(state("seats", seats(0, 1, 2, 3, 0))).toBe(false);
			expect(state("seats", seats(0, 1, 1))).toBe(false);
			expect(finished("result.scores", scores(0, 1, 2, 3))).toBe(true);
			expect(finished("result.scores", scores(0, 1, 2, 3, 0))).toBe(false);
			expect(finished("result.scores", scores(2, 2))).toBe(false);
		});

		it("takes a rack of up to 106 tiles", () => {
			const alone = changed(examples["s_state_playing"], "game.table", []);
			const rack = (tiles: unknown) => isStateMessage(changed(alone, "you.rack", tiles));
			expect(rack(ALL_TILE_IDS)).toBe(true);
			expect(rack([...ALL_TILE_IDS, "r01a"])).toBe(false);
			expect(rack(Array(500).fill("r01a"))).toBe(false);
		});

		it("takes up to 35 melds, and none that is empty", () => {
			const alone = changed(examples["s_state_playing"], "you.rack", []);
			const table = (value: unknown) => isStateMessage(changed(alone, "game.table", value));
			expect(table([])).toBe(true);
			expect(table(melds(35))).toBe(true);
			expect(table(melds(36))).toBe(false);
			expect(table(Array(500).fill(["r01a"]))).toBe(false);
			expect(table([["r01a"], []])).toBe(false);
		});

		it("takes each of the 106 tiles once, in the rack and on the table together", () => {
			expect(state("you.rack", ["r01a", "r01b"])).toBe(true);
			expect(state("you.rack", ["r01a", "r01a"])).toBe(false);
			expect(state("you.rack", ["r07a"])).toBe(false);
			expect(state("you.rack", ["r01c"])).toBe(false);
			expect(state("you.rack", ["j3"])).toBe(false);
			expect(state("game.table", [["p01a", "p02a"], ["p01a"]])).toBe(false);
		});

		it("takes the tiles of the last move from the table, but none twice", () => {
			expect(state("game.last.tiles", ["r09b", "r08a"])).toBe(true);
			expect(state("game.last.tiles", ["r09b", "r09b"])).toBe(false);
		});

		it.each(["game.pool", "seats.0.tiles"])("takes from 0 to 106 as %s", (path) => {
			expect([0, 106].map((count) => state(path, count))).toEqual([true, true]);
			expect([-1, 107, 1.5].some((count) => state(path, count))).toBe(false);
		});

		it.each([
			["2030-01-01T12:00:45Z", true],
			["2030-01-01T12:00:45.123456789Z", true],
			["2030-01-01T12:00:45+02:00", true],
			[null, true],
			["1", false],
			["2030", false],
			["2030-01-01", false],
			["2030-01-01T12:00:45", false],
			["2030-13-01T12:00:45Z", false],
			["2030-01-01T99:00:45Z", false],
			["not a date", false],
			["", false],
			[1893499245, false],
		])("as the end of the turn, %j is %s", (value, valid) => {
			expect(state("game.turn_ends_at", value)).toBe(valid);
		});

		it.each(["k7qm2p", "K7QM20", "K7QM2", "//evil.example", "../x"])(
			"refuses %j as a code",
			(code) => {
				expect(state("lobby.code", code)).toBe(false);
				expect(isLobbyCreated({ code })).toBe(false);
				expect(isLobbyInfo(changed(examples["lobby_info"], "code", code))).toBe(false);
			},
		);

		it("allows melds of 1 tile while someone arranges, and as many as there are tiles", () => {
			const arranging = (table: unknown) =>
				isArrangingMessage({ type: "arranging", seat: 0, table });
			expect(arranging([])).toBe(true);
			expect(arranging(melds(36))).toBe(true);
			expect(arranging(melds(106))).toBe(true);
			expect(arranging([...melds(106), ["r01a"]])).toBe(false);
			expect(arranging(Array(500).fill(["r01a"]))).toBe(false);
		});

		it("doesn't hold for what I play: the server answers that", () => {
			expect(isPlayMessage({ type: "play", table: [...melds(36), [], ["r01a"]] })).toBe(true);
		});
	});

	it("ignores extra fields at every level of a state", () => {
		const copy = structuredClone(examples["s_state_playing"]) as Record<string, object>;
		const extra = { extra: "<img src=x>", __proto__x: [1] };
		for (const key of ["lobby", "you", "game"]) {
			copy[key] = { ...copy[key], ...extra };
		}
		expect(isStateMessage({ ...copy, ...extra })).toBe(true);
	});

	it("accepts no move yet, unknown fields and an unfamiliar detail", () => {
		expect(isStateMessage(changed(examples["s_state_playing"], "game.last", null))).toBe(true);
		expect(isErrorBody(changed(examples["error"], "error.detail", "something_new"))).toBe(true);
		expect(isPongMessage({ type: "pong", extra: 1 })).toBe(true);
	});

	it("checks the answers that have no example", () => {
		expect(isMe({ player_id: "p_1", name: "Ada" })).toBe(true);
		expect(isMe({ player_id: "p_1" })).toBe(false);
		expect(isHealth({ ok: true })).toBe(true);
		expect(isHealth({ ok: false })).toBe(false);
	});

	it("fits the turn draft", () => {
		const state = examples["s_state_playing"];
		if (!isStateMessage(state)) {
			throw new Error("The example is not a state message.");
		}
		const message: PlayMessage = toPlayMessage(startDraft(state));
		expect(message.table).toEqual(state.game?.table);
		expect(isPlayMessage(message)).toBe(true);
		const arrange: ArrangeMessage = toArrangeMessage(startDraft(state));
		expect(isArrangeMessage(arrange)).toBe(true);
	});
});
