/** Runtime checks for what `protocol.ts` describes. Unknown extra fields are allowed. */
import { ALL_TILE_IDS, type TileId } from "../models/tile";
import type {
	AddBotMessage,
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

const isString: Guard<string> = (value) => typeof value === "string";
const isBoolean: Guard<boolean> = (value) => typeof value === "boolean";
const isInteger: Guard<number> = (value): value is number => Number.isInteger(value);
/** Seats, versions and counts. */
const isCount: Guard<number> = (value): value is number => isInteger(value) && value >= 0;
const isTileId: Guard<TileId> = (value): value is TileId => TILE_IDS.has(value);
const isTime: Guard<string> = (value): value is string =>
	isString(value) && !Number.isNaN(Date.parse(value));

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

function listOf<T>(guard: Guard<T>): Guard<readonly T[]> {
	return (value): value is readonly T[] => Array.isArray(value) && value.every(guard);
}

/** An object with these fields. The compiler refuses a guard that forgets a field of `T`. */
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
const isTable = listOf(listOf(isTileId));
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
export const isLobbyCreated = shape<LobbyCreated>({ code: isString });

/** Checks the answer to `GET /api/lobbies/{code}`. */
export const isLobbyInfo = shape<LobbyInfo>({
	code: isString,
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
	seat: isCount,
});

/** Checks a `start` message. */
export const isStartMessage = shape<StartMessage>({ type: oneOf("start") });

/** Checks a `play` message. */
export const isPlayMessage = shape<PlayMessage>({ type: oneOf("play"), table: isTable });

/** Checks a `draw` message. */
export const isDrawMessage = shape<DrawMessage>({ type: oneOf("draw") });

/** Checks a `rematch` message. */
export const isRematchMessage = shape<RematchMessage>({ type: oneOf("rematch") });

/** Checks a `leave` message. */
export const isLeaveMessage = shape<LeaveMessage>({ type: oneOf("leave") });

/** Checks a `ping` message. */
export const isPingMessage = shape<PingMessage>({ type: oneOf("ping") });

/** Checks a `state` message, down to every tile id. */
export const isStateMessage = shape<StateMessage>({
	type: oneOf("state"),
	version: isCount,
	lobby: shape<LobbyState>({
		code: isString,
		status: isLobbyStatus,
		host_seat: isCount,
		turn_seconds: isTurnSeconds,
	}),
	you: shape<YouState>({ seat: isCount, rack: listOf(isTileId), melded: isBoolean }),
	seats: listOf(
		shape<SeatState>({
			seat: isCount,
			name: isString,
			bot: isBoolean,
			ready: isBoolean,
			connected: isBoolean,
			tiles: isCount,
			melded: isBoolean,
		}),
	),
	game: nullable(
		shape<GameState>({
			table: isTable,
			pool: isCount,
			turn_seat: isCount,
			turn_ends_at: nullable(isTime),
			last: nullable(
				shape<LastMove>({
					seat: isCount,
					action: oneOf("play", "draw", "pass", "timeout"),
					tiles: listOf(isTileId),
				}),
			),
		}),
	),
	result: nullable(
		shape<GameResult>({
			winner_seat: isCount,
			reason: oneOf("rack_empty", "pool_empty"),
			scores: listOf(shape<SeatScore>({ seat: isCount, score: isInteger })),
		}),
	),
});

/** Checks an `error` message. */
export const isErrorMessage = shape<ErrorMessage>({
	type: oneOf("error"),
	error: isProtocolError,
});

/** Checks a `pong` message. */
export const isPongMessage = shape<PongMessage>({ type: oneOf("pong") });
