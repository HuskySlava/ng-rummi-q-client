/**
 * Runtime checks for what `protocol.ts` describes. Unknown extra fields are allowed. What can't be
 * in a real game is refused, so the screens never have to show it.
 */
import { isLobbyCode } from "../lobby-code";
import { ALL_TILE_IDS, type TileId } from "../models/tile";
import type {
	AddBotMessage,
	ArrangeMessage,
	ArrangingMessage,
	DrawMessage,
	ErrorBody,
	ErrorCode,
	ErrorMessage,
	GameResult,
	GameState,
	Health,
	HelloMessage,
	LastMove,
	Leaderboard,
	LeaderboardEntry,
	LeaveMessage,
	LobbyCreated,
	LobbyInfo,
	LobbyState,
	LobbyStatus,
	Me,
	PingMessage,
	PlayerCreated,
	PlayMessage,
	PongMessage,
	ProtocolError,
	ReadyMessage,
	RematchMessage,
	RemoveBotMessage,
	SeatScore,
	SeatState,
	StartMessage,
	StateMessage,
	TurnSeconds,
	YouState,
} from "./protocol";

/** Says whether a value from outside has the type `T`. */
export type Guard<T> = (value: unknown) => value is T;

const TILE_IDS: ReadonlySet<unknown> = new Set(ALL_TILE_IDS);
const MAX_TILES = ALL_TILE_IDS.length;
const MAX_SEATS = 4;
/** A valid meld has at least 3 tiles. */
const MAX_MELDS = Math.floor(MAX_TILES / 3);
/** The date and the time of RFC 3339. `Date.parse` alone also takes "1". */
const RFC_3339 = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/;

const isString: Guard<string> = (value) => typeof value === "string";
const isBoolean: Guard<boolean> = (value) => typeof value === "boolean";
const isInteger: Guard<number> = (value): value is number => Number.isInteger(value);

// The functions that make guards are marked for the bundler: a guard that only specs use, such as
// one for a message that the client sends, is then left out of the app.

/** A guard with one more condition. */
// @__NO_SIDE_EFFECTS__
function where<T>(guard: Guard<T>, test: (value: T) => boolean): Guard<T> {
	return (value): value is T => guard(value) && test(value);
}

/** Versions and counts. */
const isCount = where(isInteger, (value) => value >= 0);
const isSeat = where(isCount, (value) => value < MAX_SEATS);
const isTileCount = where(isCount, (value) => value <= MAX_TILES);
const isTileId: Guard<TileId> = (value): value is TileId => TILE_IDS.has(value);
const isTime = where(isString, (value) => RFC_3339.test(value) && !Number.isNaN(Date.parse(value)));

function allDifferent(values: readonly unknown[]): boolean {
	return new Set(values).size === values.length;
}

// @__NO_SIDE_EFFECTS__
function oneOf<const T>(...allowed: readonly T[]): Guard<T> {
	const values: ReadonlySet<unknown> = new Set(allowed);
	return (value): value is T => values.has(value);
}

function nullable<T>(guard: Guard<T>): Guard<T | null> {
	return (value): value is T | null => value === null || guard(value);
}

function optional<T>(guard: Guard<T>): Guard<T | undefined> {
	return (value): value is T | undefined => value === undefined || guard(value);
}

/** The length is checked first, so a huge list costs nothing. */
// @__NO_SIDE_EFFECTS__
function listOf<T>(guard: Guard<T>, max = Infinity): Guard<readonly T[]> {
	return (value): value is readonly T[] =>
		Array.isArray(value) && value.length <= max && value.every(guard);
}

/** A list with at most one item for each seat. */
function perSeat<T extends { readonly seat: number }>(guard: Guard<T>): Guard<readonly T[]> {
	return where(listOf(guard, MAX_SEATS), (list) => allDifferent(list.map(({ seat }) => seat)));
}

/** An object with these fields. The compiler refuses a guard that forgets a field of `T`. */
// @__NO_SIDE_EFFECTS__
function shape<T>(fields: { readonly [K in keyof T]-?: Guard<T[K]> }): Guard<T> {
	const checks = Object.entries<Guard<unknown>>(fields);
	return (value): value is T => {
		if (typeof value !== "object" || value === null || Array.isArray(value)) {
			return false;
		}
		const record = value as Record<string, unknown>;
		return checks.every(([key, guard]) => guard(record[key]));
	};
}

const isLobbyStatus = oneOf<LobbyStatus>("waiting", "playing", "finished");
const isTurnSeconds = oneOf<TurnSeconds>(0, 30, 60, 120);
const isTiles = listOf(isTileId, MAX_TILES);
const isFilledMeld = where(isTiles, (meld) => meld.length > 0);
/** The table as the server sends it. */
const isGameTable = listOf(isFilledMeld, MAX_MELDS);
/** The table in the middle of a turn, where a meld can have 1 tile. */
const isOpenTable = where(listOf(isFilledMeld, MAX_TILES), (melds) => allDifferent(melds.flat()));
const isErrorCode = oneOf<ErrorCode>(
	"bad_request",
	"unauthorized",
	"not_found",
	"lobby_full",
	"game_in_progress",
	"rate_limited",
	"internal",
	"not_host",
	"not_your_turn",
	"not_ready",
	"invalid_play",
);
// `detail` can be any string: an unfamiliar one must not hide the error.
const isProtocolError = shape<ProtocolError>({
	code: isErrorCode,
	message: isString,
	detail: optional(isString),
});

/** Checks the body of a refused HTTP request. */
export const isErrorBody = shape<ErrorBody>({ error: isProtocolError });

/** Checks the answer to `POST /api/players`, and the saved player. */
export const isPlayerCreated = shape<PlayerCreated>({
	player_id: isString,
	name: isString,
	token: isString,
});

/** Checks the answer to `GET /api/players/me`. */
export const isMe = shape<Me>({ player_id: isString, name: isString });

/** Checks the answer to `POST /api/lobbies`. */
export const isLobbyCreated = shape<LobbyCreated>({ code: isLobbyCode });

/** Checks the answer to `GET /api/lobbies/{code}`. */
export const isLobbyInfo = shape<LobbyInfo>({
	code: isLobbyCode,
	status: isLobbyStatus,
	seats_taken: isCount,
	seats_total: isCount,
});

/** Checks the answer to `GET /api/leaderboard`. */
export const isLeaderboard = shape<Leaderboard>({
	entries: listOf(
		shape<LeaderboardEntry>({
			name: isString,
			games: isCount,
			wins: isCount,
			score: isInteger,
		}),
	),
});

/** Checks the answer to `GET /api/health`. */
export const isHealth = shape<Health>({ ok: oneOf(true) });

/** Checks a `hello` message. */
export const isHelloMessage = shape<HelloMessage>({ type: oneOf("hello"), token: isString });

/** Checks a `ready` message. */
export const isReadyMessage = shape<ReadyMessage>({ type: oneOf("ready"), ready: isBoolean });

/** Checks an `add_bot` message. */
export const isAddBotMessage = shape<AddBotMessage>({ type: oneOf("add_bot") });

/** Checks a `remove_bot` message. */
export const isRemoveBotMessage = shape<RemoveBotMessage>({
	type: oneOf("remove_bot"),
	seat: isSeat,
});

/** Checks a `start` message. */
export const isStartMessage = shape<StartMessage>({ type: oneOf("start") });

/** Checks a `play` message. It has no limits: the server says what is wrong with a turn. */
export const isPlayMessage = shape<PlayMessage>({
	type: oneOf("play"),
	table: listOf(listOf(isTileId)),
});

/** Checks a `draw` message. */
export const isDrawMessage = shape<DrawMessage>({ type: oneOf("draw") });

/** Checks an `arrange` message. Like `play`, it has no limits. */
export const isArrangeMessage = shape<ArrangeMessage>({
	type: oneOf("arrange"),
	table: listOf(listOf(isTileId)),
});

/** Checks a `rematch` message. */
export const isRematchMessage = shape<RematchMessage>({ type: oneOf("rematch") });

/** Checks a `leave` message. */
export const isLeaveMessage = shape<LeaveMessage>({ type: oneOf("leave") });

/** Checks a `ping` message. */
export const isPingMessage = shape<PingMessage>({ type: oneOf("ping") });

const isStateShape = shape<StateMessage>({
	type: oneOf("state"),
	version: isCount,
	lobby: shape<LobbyState>({
		code: isLobbyCode,
		status: isLobbyStatus,
		host_seat: isSeat,
		turn_seconds: isTurnSeconds,
		hints: optional(isBoolean),
	}),
	you: shape<YouState>({ seat: isSeat, rack: isTiles, melded: isBoolean }),
	seats: perSeat(
		shape<SeatState>({
			seat: isSeat,
			name: isString,
			bot: isBoolean,
			ready: isBoolean,
			connected: isBoolean,
			tiles: isTileCount,
			melded: isBoolean,
		}),
	),
	game: nullable(
		shape<GameState>({
			table: isGameTable,
			pool: isTileCount,
			turn_seat: isSeat,
			turn_ends_at: nullable(isTime),
			last: nullable(
				shape<LastMove>({
					seat: isSeat,
					action: oneOf("play", "draw", "pass", "timeout"),
					// They are also on the table, so only this list is checked for the same tile twice.
					tiles: where(isTiles, allDifferent),
				}),
			),
		}),
	),
	result: nullable(
		shape<GameResult>({
			winner_seat: isSeat,
			reason: oneOf("rack_empty", "pool_empty"),
			scores: perSeat(shape<SeatScore>({ seat: isSeat, score: isInteger })),
		}),
	),
});

/** Checks a `state` message, down to every tile id. No tile can be at two places. */
export const isStateMessage = where(isStateShape, ({ you, game }) =>
	allDifferent([...you.rack, ...(game?.table.flat() ?? [])]),
);

/** Checks an `error` message. */
export const isErrorMessage = shape<ErrorMessage>({
	type: oneOf("error"),
	error: isProtocolError,
});

/** Checks a `pong` message. */
export const isPongMessage = shape<PongMessage>({ type: oneOf("pong") });

/** Checks an `arranging` message. Its melds need not be valid, but no tile is there twice. */
export const isArrangingMessage = shape<ArrangingMessage>({
	type: oneOf("arranging"),
	seat: isSeat,
	table: isOpenTable,
});
