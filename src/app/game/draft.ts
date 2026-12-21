import { classify } from "./melds";
import { isJoker, TILE_COLORS, tileColor, TileId, tileNumber } from "./tiles";

/** The melds on the table, each a list of tiles in order. */
export type Table = readonly (readonly TileId[])[];

/** The parts of the server's `state` message that a turn starts from. */
export interface DraftState {
	readonly you: { readonly rack: readonly TileId[]; readonly melded: boolean };
	readonly game: { readonly table: Table } | null;
}

/** The turn being built. Never changed in place: every function here returns a new one. */
export interface Draft {
	readonly startTable: Table;
	/** The whole rack from the start of the turn, in display order. */
	readonly startRack: readonly TileId[];
	readonly melded: boolean;
	/** The table now. Emptied melds stay in the list, so indexes don't shift during a turn. */
	readonly melds: Table;
	/** The start rack without the tiles that are on the table now. */
	readonly rack: readonly TileId[];
	/** Earlier values of `melds`, oldest first. */
	readonly history: readonly Table[];
}

/** Where a tile goes. `index` is its position in the meld once it is there. */
export type MoveTarget =
	| { readonly kind: "meld"; readonly meld: number; readonly index: number }
	| { readonly kind: "newMeld" }
	| { readonly kind: "rack" };

/** The `detail` codes of `invalid_play` in `docs/PROTOCOL.md`. */
export type ProblemCode =
	| "meld_invalid"
	| "tiles_not_owned"
	| "table_tiles_missing"
	| "no_tile_played"
	| "initial_meld_too_low"
	| "initial_meld_touches_table"
	| "duplicate_tile";

/**
 * Something that stops the turn from ending. Without `meld` it is about the whole turn.
 *
 * `meld` is an index in `Draft.melds`, which can hold empty melds. The `play` message drops those,
 * so an index in the sent table can be lower.
 */
export interface Problem {
	readonly code: ProblemCode;
	readonly meld?: number;
}

/** The outcome of checking a draft. */
export interface DraftCheck {
	readonly problems: readonly Problem[];
	readonly canEndTurn: boolean;
	/** The value of the valid melds made only from my rack, which counts towards the first 30. */
	readonly firstMeldValue: number;
}

/** The `play` message of `docs/PROTOCOL.md`. */
export interface PlayMessage {
	type: "play";
	table: TileId[][];
}

/** What the first melds of a player must be worth together. */
export const FIRST_MELD_MIN = 30;

/** Starts a turn from the server's table and my rack. */
export function startDraft(state: DraftState): Draft {
	const startTable = copyTable(state.game?.table ?? []);
	const startRack = [...state.you.rack];
	return {
		startTable,
		startRack,
		melded: state.you.melded,
		melds: startTable,
		rack: startRack,
		history: [],
	};
}

/**
 * Moves a tile to a meld, a new meld or the rack. Only tiles from my rack can go back to it.
 * A move that isn't possible, or changes nothing, returns the same draft.
 */
export function moveTile(draft: Draft, tileId: TileId, to: MoveTarget): Draft {
	const from = draft.melds.findIndex((meld) => meld.includes(tileId));
	if (from < 0 && !draft.rack.includes(tileId)) {
		return draft;
	}
	// New lists, so the "meld" case can insert into one.
	const without = draft.melds.map((meld) => meld.filter((id) => id !== tileId));

	switch (to.kind) {
		case "rack":
			return from >= 0 && draft.startRack.includes(tileId) ? step(draft, without) : draft;
		case "newMeld":
			// A tile that is alone in its meld already is a new meld.
			return from >= 0 && draft.melds[from].length === 1
				? draft
				: step(draft, [...without, [tileId]]);
		case "meld": {
			const target = without[to.meld];
			if (!target) {
				return draft;
			}
			const index = Math.min(Math.max(to.index, 0), target.length);
			if (from === to.meld && draft.melds[from].indexOf(tileId) === index) {
				return draft;
			}
			target.splice(index, 0, tileId);
			return step(draft, without);
		}
	}
}

/** Takes back the last move. */
export function undo(draft: Draft): Draft {
	const last = draft.history.at(-1);
	return last ? withMelds(draft, last, draft.history.slice(0, -1)) : draft;
}

/** Takes back the whole turn. The rack keeps its sorting. */
export function reset(draft: Draft): Draft {
	return withMelds(draft, draft.startTable, []);
}

/** Sorts the rack, jokers last. This is not a move, so `undo` doesn't take it back. */
export function sortRack(draft: Draft, by: "color" | "number"): Draft {
	const startRack = [...draft.startRack].sort((a, b) => {
		const jokers = Number(isJoker(a)) - Number(isJoker(b));
		const color = colorRank(a) - colorRank(b);
		const number = tileNumber(a) - tileNumber(b);
		const byId = a < b ? -1 : Number(a > b);
		return jokers || (by === "color" ? color || number : number || color) || byId;
	});
	return withMelds({ ...draft, startRack }, draft.melds, draft.history);
}

/** Finds what stops the turn from ending. The server checks again and decides. */
export function check(draft: Draft): DraftCheck {
	const problems: Problem[] = [];
	const tableTiles = new Set(draft.startTable.flat());
	const rackTiles = new Set(draft.startRack);
	const untouched = new Set(draft.startTable.map(meldKey));
	const seen = new Set<TileId>();
	let firstMeldValue = 0;

	draft.melds.forEach((tiles, meld) => {
		if (tiles.length === 0) {
			return;
		}
		const result = classify(tiles);
		if (result.kind === "invalid") {
			problems.push({ code: "meld_invalid", meld });
		}
		if (tiles.some((id) => !tableTiles.has(id) && !rackTiles.has(id))) {
			problems.push({ code: "tiles_not_owned", meld });
		}
		let duplicate = false;
		for (const id of tiles) {
			duplicate ||= seen.has(id);
			seen.add(id);
		}
		if (duplicate) {
			problems.push({ code: "duplicate_tile", meld });
		}
		if (
			!draft.melded &&
			!untouched.has(meldKey(tiles)) &&
			tiles.some((id) => tableTiles.has(id))
		) {
			problems.push({ code: "initial_meld_touches_table", meld });
		}
		if (tiles.every((id) => rackTiles.has(id))) {
			firstMeldValue += result.value;
		}
	});

	if ([...tableTiles].some((id) => !seen.has(id))) {
		problems.push({ code: "table_tiles_missing" });
	}
	if (!draft.startRack.some((id) => seen.has(id))) {
		problems.push({ code: "no_tile_played" });
	} else if (!draft.melded && firstMeldValue < FIRST_MELD_MIN) {
		problems.push({ code: "initial_meld_too_low" });
	}
	return { problems, canEndTurn: problems.length === 0, firstMeldValue };
}

/** The message that ends the turn: the whole table, without empty melds. */
export function toPlayMessage(draft: Draft): PlayMessage {
	return { type: "play", table: copyTable(draft.melds).filter((meld) => meld.length > 0) };
}

/** A move: the new melds, with the current ones added to the history. */
function step(draft: Draft, melds: Table): Draft {
	return withMelds(draft, melds, [...draft.history, draft.melds]);
}

/** The only place that works out `rack`, so it always fits `melds` and the chosen sorting. */
function withMelds(draft: Draft, melds: Table, history: readonly Table[]): Draft {
	const placed = new Set(melds.flat());
	const rack = draft.startRack.filter((id) => !placed.has(id));
	return { ...draft, melds, rack, history };
}

function copyTable(table: Table): TileId[][] {
	return table.map((meld) => [...meld]);
}

function meldKey(meld: readonly TileId[]): string {
	return meld.join(" ");
}

function colorRank(id: TileId): number {
	const color = tileColor(id);
	return color ? TILE_COLORS.indexOf(color) : TILE_COLORS.length;
}
