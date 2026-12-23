/**
 * Runtime checks for what `protocol.ts` describes. Unknown extra fields are allowed. What can't be
 * in a real game is refused, so the screens never have to show it. The checks for HTTP are here,
 * and those for the WebSocket in `message-guards.ts`.
 */
import { isLobbyCode } from "../lobby-code";
import type {
	ErrorBody,
	ErrorCode,
	Health,
	Leaderboard,
	LeaderboardEntry,
	LobbyCreated,
	LobbyInfo,
	LobbyStatus,
	Me,
	PlayerCreated,
	ProtocolError,
} from "./protocol";

/** Says whether a value from outside has the type `T`. */
export type Guard<T> = (value: unknown) => value is T;

/** Any text. */
export const isString: Guard<string> = (value) => typeof value === "string";
/** A whole number, also a negative one. */
export const isInteger: Guard<number> = (value): value is number => Number.isInteger(value);

/** A guard with one more condition. */
export function where<T>(guard: Guard<T>, test: (value: T) => boolean): Guard<T> {
	return (value): value is T => guard(value) && test(value);
}

/** Versions and counts. */
export const isCount = where(isInteger, (value) => value >= 0);

/** One of these values. */
export function oneOf<const T>(...allowed: readonly T[]): Guard<T> {
	const values: ReadonlySet<unknown> = new Set(allowed);
	return (value): value is T => values.has(value);
}

/** A field that can be missing. */
export function optional<T>(guard: Guard<T>): Guard<T | undefined> {
	return (value): value is T | undefined => value === undefined || guard(value);
}

/** A list. The length is checked first, so a huge one costs nothing. */
export function listOf<T>(guard: Guard<T>, max = Infinity): Guard<readonly T[]> {
	return (value): value is readonly T[] =>
		Array.isArray(value) && value.length <= max && value.every(guard);
}

/** An object with these fields. The compiler refuses a guard that forgets a field of `T`. */
export function shape<T>(fields: { readonly [K in keyof T]-?: Guard<T[K]> }): Guard<T> {
	const checks = Object.entries<Guard<unknown>>(fields);
	return (value): value is T => {
		if (typeof value !== "object" || value === null || Array.isArray(value)) {
			return false;
		}
		const record = value as Record<string, unknown>;
		return checks.every(([key, guard]) => guard(record[key]));
	};
}

/** Where a lobby is in its life. */
export const isLobbyStatus = oneOf<LobbyStatus>("waiting", "playing", "finished");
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
/** What went wrong. `detail` can be any string: an unfamiliar one must not hide the error. */
export const isProtocolError = shape<ProtocolError>({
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
