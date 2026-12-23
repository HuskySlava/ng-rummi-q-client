/** The requests, responses and messages of `docs/PROTOCOL.md`, field by field. Types only. */
import type { TileId } from "../models/tile";

/** Every error code the server can send, over HTTP or the WebSocket. */
export type ErrorCode =
	| "bad_request"
	| "unauthorized"
	| "not_found"
	| "lobby_full"
	| "game_in_progress"
	| "rate_limited"
	| "internal"
	| "not_host"
	| "not_your_turn"
	| "not_ready"
	| "invalid_play";

/** The known values of `detail` when the code is `invalid_play`. */
export type InvalidPlayDetail =
	| "meld_invalid"
	| "tiles_not_owned"
	| "table_tiles_missing"
	| "no_tile_played"
	| "initial_meld_too_low"
	| "initial_meld_touches_table"
	| "duplicate_tile";

/** Where a lobby is in its life. */
export type LobbyStatus = "waiting" | "playing" | "finished";

/** The allowed turn lengths. 0 means no timer. */
export type TurnSeconds = 0 | 30 | 60 | 120;

/** What went wrong, the same over HTTP and the WebSocket. */
export interface ProtocolError {
	readonly code: ErrorCode;
	readonly message: string;
	/** An `InvalidPlayDetail` for `invalid_play`. A plain string, so a new value still gets through. */
	readonly detail?: string;
}

/** The body of a refused HTTP request. */
export interface ErrorBody {
	readonly error: ProtocolError;
}

/** The body of `POST /api/players`. */
export interface CreatePlayerRequest {
	readonly name: string;
}

/** The answer to `POST /api/players`. The only time the server sends the token. */
export interface PlayerCreated {
	readonly player_id: string;
	readonly name: string;
	readonly token: string;
}

/** The answer to `GET /api/players/me`. */
export interface Me {
	readonly player_id: string;
	readonly name: string;
}

/** The body of `POST /api/lobbies`. */
export interface CreateLobbyRequest {
	readonly turn_seconds: TurnSeconds;
	readonly hints: boolean;
	readonly tile_counts: boolean;
}

/** The answer to `POST /api/lobbies`. */
export interface LobbyCreated {
	readonly code: string;
}

/** The answer to `GET /api/lobbies/{code}`. */
export interface LobbyInfo {
	readonly code: string;
	readonly status: LobbyStatus;
	readonly seats_taken: number;
	readonly seats_total: number;
}

/** One line of the leaderboard. */
export interface LeaderboardEntry {
	readonly name: string;
	readonly games: number;
	readonly wins: number;
	readonly score: number;
}

/** The answer to `GET /api/leaderboard`. */
export interface Leaderboard {
	readonly entries: readonly LeaderboardEntry[];
}

/** The answer to `GET /api/health`. */
export interface Health {
	readonly ok: true;
}

/** The first message on a socket: says who I am. */
export interface HelloMessage {
	readonly type: "hello";
	readonly token: string;
}

/** Says whether I am ready to start. */
export interface ReadyMessage {
	readonly type: "ready";
	readonly ready: boolean;
}

/** Host only: puts a bot on a free seat. */
export interface AddBotMessage {
	readonly type: "add_bot";
}

/** Host only: takes a bot off its seat. */
export interface RemoveBotMessage {
	readonly type: "remove_bot";
	readonly seat: number;
}

/** Host only: starts the game. */
export interface StartMessage {
	readonly type: "start";
}

/** Ends my turn with the whole table as I want it. */
export interface PlayMessage {
	readonly type: "play";
	readonly table: readonly (readonly TileId[])[];
}

/** Ends my turn by taking a tile, or passing when the pool is empty. */
export interface DrawMessage {
	readonly type: "draw";
}

/** Shows the others the table as I have it now, before my turn ends. Changes nothing in the game. */
export interface ArrangeMessage {
	readonly type: "arrange";
	readonly table: readonly (readonly TileId[])[];
}

/** Host only: a new game with the same seats. */
export interface RematchMessage {
	readonly type: "rematch";
}

/** Leaves the lobby. */
export interface LeaveMessage {
	readonly type: "leave";
}

/** Keeps the connection open. */
export interface PingMessage {
	readonly type: "ping";
}

/** Everything the client can send. */
export type ClientMessage =
	| HelloMessage
	| ReadyMessage
	| AddBotMessage
	| RemoveBotMessage
	| StartMessage
	| PlayMessage
	| DrawMessage
	| ArrangeMessage
	| RematchMessage
	| LeaveMessage
	| PingMessage;

/** What the UI may send. `GameSocket` sends `hello` and `ping` itself. */
export type GameAction = Exclude<ClientMessage, HelloMessage | PingMessage>;

/** The lobby part of a `state` message. */
export interface LobbyState {
	readonly code: string;
	readonly status: LobbyStatus;
	readonly host_seat: number;
	readonly turn_seconds: TurnSeconds;
	/** Whether this game offers hints. An older server doesn't send it, and that counts as true. */
	readonly hints?: boolean;
	/**
	 * Whether the players see how many tiles the others hold. An older server doesn't send it, and
	 * that counts as true.
	 */
	readonly tile_counts?: boolean;
}

/** My own seat and rack. */
export interface YouState {
	readonly seat: number;
	readonly rack: readonly TileId[];
	readonly melded: boolean;
}

/** What everyone may know about a taken seat. `tiles` is a count. */
export interface SeatState {
	readonly seat: number;
	readonly name: string;
	readonly bot: boolean;
	readonly ready: boolean;
	readonly connected: boolean;
	/** `null` for the others while a game with hidden tile counts is `playing`. */
	readonly tiles: number | null;
	readonly melded: boolean;
}

/** The previous move, for animation. */
export interface LastMove {
	readonly seat: number;
	readonly action: "play" | "draw" | "pass" | "timeout";
	readonly tiles: readonly TileId[];
}

/** The table and the turn. */
export interface GameState {
	readonly table: readonly (readonly TileId[])[];
	readonly pool: number;
	readonly turn_seat: number;
	/** RFC 3339 in UTC, or `null` without a timer or after the end. */
	readonly turn_ends_at: string | null;
	readonly last: LastMove | null;
}

/** What one seat won or lost. */
export interface SeatScore {
	readonly seat: number;
	readonly score: number;
}

/** How the game ended. */
export interface GameResult {
	readonly winner_seat: number;
	readonly reason: "rack_empty" | "pool_empty";
	readonly scores: readonly SeatScore[];
}

/** The whole lobby as I may see it. Sent after `hello` and after every change. */
export interface StateMessage {
	readonly type: "state";
	readonly version: number;
	readonly lobby: LobbyState;
	readonly you: YouState;
	readonly seats: readonly SeatState[];
	/** `null` while the lobby is `waiting`. */
	readonly game: GameState | null;
	/** `null` until the lobby is `finished`. */
	readonly result: GameResult | null;
}

/** The server refused something I sent. */
export interface ErrorMessage {
	readonly type: "error";
	readonly error: ProtocolError;
}

/** The answer to `ping`. */
export interface PongMessage {
	readonly type: "pong";
}

/** The table as the player on turn has it now. It is no state: the next `state` ends it. */
export interface ArrangingMessage {
	readonly type: "arranging";
	readonly seat: number;
	/** The melds need not be valid. */
	readonly table: readonly (readonly TileId[])[];
}

/** Everything the server can send over the WebSocket. */
export type ServerMessage = StateMessage | ErrorMessage | PongMessage | ArrangingMessage;
