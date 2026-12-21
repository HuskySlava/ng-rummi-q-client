import { startDraft, toPlayMessage } from "../../game/draft";
import { protocolExamples } from "../testing/protocol-examples";
import type { PlayMessage } from "./protocol";
import {
	type Guard,
	isAddBotMessage,
	isDrawMessage,
	isErrorBody,
	isErrorMessage,
	isHealth,
	isHelloMessage,
	isLeaderboard,
	isLeaveMessage,
	isLobbyCreated,
	isLobbyInfo,
	isMe,
	isPingMessage,
	isPlayerCreated,
	isPlayMessage,
	isPongMessage,
	isReadyMessage,
	isRematchMessage,
	isRemoveBotMessage,
	isStartMessage,
	isStateMessage,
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
	c_rematch: isRematchMessage,
	c_leave: isLeaveMessage,
	c_ping: isPingMessage,
	s_state_waiting: isStateMessage,
	s_state_playing: isStateMessage,
	s_state_finished: isStateMessage,
	s_error: isErrorMessage,
	s_pong: isPongMessage,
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
		["s_state_waiting", "version", undefined],
		["s_state_waiting", "game", undefined],
		["s_state_waiting", "lobby.status", "paused"],
		["s_state_waiting", "lobby.turn_seconds", 45],
		["s_state_waiting", "you", null],
		["s_state_waiting", "seats.1.connected", undefined],
		["s_state_playing", "you.rack.0", "x01a"],
		["s_state_playing", "seats.0.tiles", ["r01a"]],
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
	});
});
