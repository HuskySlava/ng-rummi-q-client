/**
 * Runtime checks for what the server sends over the WebSocket, made from the parts in
 * `protocol-guards.ts`. They have a file of their own because only the lobby and the game need them,
 * so they stay out of the first download.
 */
import { isLobbyCode } from "../lobby-code";
import { ALL_TILE_IDS, type TileId } from "../models/tile";
import type {
	ArrangingMessage,
	ErrorMessage,
	GameResult,
	GameState,
	LastMove,
	LobbyState,
	PongMessage,
	SeatScore,
	SeatState,
	StateMessage,
	TurnSeconds,
	YouState,
} from "./protocol";
import {
	type Guard,
	isCount,
	isInteger,
	isLobbyStatus,
	isProtocolError,
	isString,
	listOf,
	oneOf,
	optional,
	shape,
	where,
} from "./protocol-guards";

const TILE_IDS: ReadonlySet<unknown> = new Set(ALL_TILE_IDS);
const MAX_TILES = ALL_TILE_IDS.length;
const MAX_SEATS = 4;
/** A valid meld has at least 3 tiles. */
const MAX_MELDS = Math.floor(MAX_TILES / 3);
/** The date and the time of RFC 3339. `Date.parse` alone also takes "1". */
const RFC_3339 = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/;

/** `true` or `false`. */
export const isBoolean: Guard<boolean> = (value) => typeof value === "boolean";
/** The number of a seat. */
export const isSeat = where(isCount, (value) => value < MAX_SEATS);
const isTileCount = where(isCount, (value) => value <= MAX_TILES);
/** One of the 106 tiles. */
export const isTileId: Guard<TileId> = (value): value is TileId => TILE_IDS.has(value);
const isTime = where(isString, (value) => RFC_3339.test(value) && !Number.isNaN(Date.parse(value)));

function allDifferent(values: readonly unknown[]): boolean {
	return new Set(values).size === values.length;
}

function nullable<T>(guard: Guard<T>): Guard<T | null> {
	return (value): value is T | null => value === null || guard(value);
}

/** A list with at most one item for each seat. */
function perSeat<T extends { readonly seat: number }>(guard: Guard<T>): Guard<readonly T[]> {
	return where(listOf(guard, MAX_SEATS), (list) => allDifferent(list.map(({ seat }) => seat)));
}

const isTurnSeconds = oneOf<TurnSeconds>(0, 30, 60, 120);
const isTiles = listOf(isTileId, MAX_TILES);
const isFilledMeld = where(isTiles, (meld) => meld.length > 0);
/** The table as the server sends it. */
const isGameTable = listOf(isFilledMeld, MAX_MELDS);
/** The table in the middle of a turn, where a meld can have 1 tile. */
const isOpenTable = where(listOf(isFilledMeld, MAX_TILES), (melds) => allDifferent(melds.flat()));

const isStateShape = shape<StateMessage>({
	type: oneOf("state"),
	version: isCount,
	lobby: shape<LobbyState>({
		code: isLobbyCode,
		status: isLobbyStatus,
		host_seat: isSeat,
		turn_seconds: isTurnSeconds,
		hints: optional(isBoolean),
		tile_counts: optional(isBoolean),
	}),
	you: shape<YouState>({ seat: isSeat, rack: isTiles, melded: isBoolean }),
	seats: perSeat(
		shape<SeatState>({
			seat: isSeat,
			name: isString,
			bot: isBoolean,
			ready: isBoolean,
			connected: isBoolean,
			tiles: nullable(isTileCount),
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
