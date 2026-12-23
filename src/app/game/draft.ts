import { arrangeRun, smartIndex } from "./arrange";
import { classify, FIRST_MELD_MIN } from "./melds";
import { groupRack } from "./rack-sets";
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
	/**
	 * The table now. Emptied melds stay in the list, so a move doesn't shift the indexes. Only a
	 * split does: the melds after it go up by one.
	 */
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

/** What a rack is sorted by first. "sets" puts the runs and groups in it together. */
export type SortBy = "color" | "number" | "sets";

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

/** The `arrange` message of `docs/PROTOCOL.md`. */
export interface ArrangeMessage {
	type: "arrange";
	table: TileId[][];
}

export { FIRST_MELD_MIN } from "./melds";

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
 * Goes on with a turn after a new `state`, for example after a reconnect. The moves stay when the
 * table and the tiles of my rack are still those the turn started from. Otherwise it is another
 * turn, which starts again.
 */
export function refreshDraft(draft: Draft, state: DraftState): Draft {
	const mine = new Set(draft.startRack);
	const sameRack =
		mine.size === state.you.rack.length && state.you.rack.every((id) => mine.has(id));
	if (!sameRack || !sameTable(draft.startTable, state.game?.table ?? [])) {
		return startDraft(state);
	}
	const { melded, rack } = state.you;
	return withMelds({ ...draft, melded, startRack: [...rack] }, draft.melds, draft.history);
}

/**
 * Moves a tile to a meld, a new meld or the rack. Only tiles from my rack can go back to it.
 * A move that isn't possible, or changes nothing, returns the same draft.
 */
export function moveTile(draft: Draft, tileId: TileId, to: MoveTarget): Draft {
	return moveTiles(draft, [tileId], to);
}

/**
 * Moves several tiles together, in the order given, as one step for `undo`. `to.index` counts only
 * the tiles that stay in the meld. If one tile can't move, or nothing changes, returns the same
 * draft.
 */
export function moveTiles(draft: Draft, ids: readonly TileId[], to: MoveTarget): Draft {
	return relocate(draft, ids, to, insertAt);
}

/**
 * Moves tiles like `moveTiles`, but helps: they go where they make the meld valid, if there is
 * exactly one such place. A meld that is only from my rack becomes a run if its tiles are one.
 */
export function dropTiles(draft: Draft, ids: readonly TileId[], to: MoveTarget): Draft {
	const moving = new Set(ids);
	const target = to.kind === "meld" ? draft.melds[to.meld] : undefined;
	if (target?.length === moving.size && target.every((id) => moving.has(id))) {
		// A meld that is dropped on itself.
		return draft;
	}
	const mine = new Set(draft.startRack);
	const insert = to.kind === "meld" ? insertSmart : insertAt;
	return relocate(draft, ids, to, (staying, tiles, index) => {
		const meld = insert(staying, tiles, index);
		const arranges = classify(meld).kind === "invalid" && meld.every((id) => mine.has(id));
		return (arranges ? arrangeRun(meld) : null) ?? meld;
	});
}

/**
 * Splits a meld before the tile at `index`, as one step for `undo`. The second part comes right
 * after the first, so the indexes of the melds behind it go up by one. At either end there is
 * nothing to split.
 */
export function splitMeld(draft: Draft, meld: number, index: number): Draft {
	const tiles = draft.melds[meld] ?? [];
	if (index <= 0 || index >= tiles.length) {
		return draft;
	}
	const parts = [tiles.slice(0, index), tiles.slice(index)];
	return step(
		draft,
		draft.melds.flatMap((one, i) => (i === meld ? parts : [one])),
	);
}

/** Makes a meld from the tiles that stay in it and those that come. */
type Insert = (staying: readonly TileId[], tiles: readonly TileId[], index: number) => TileId[];

const insertAt: Insert = (staying, tiles, index) => [
	...staying.slice(0, index),
	...tiles,
	...staying.slice(index),
];

/** Tries the tiles as they come, then in ascending order. Otherwise they go to `index`. */
const insertSmart: Insert = (staying, tiles, index) => {
	for (const block of [tiles, sortTiles(tiles, "number")]) {
		const place = smartIndex(staying, block);
		if (place !== null) {
			return insertAt(staying, block, place);
		}
	}
	return insertAt(staying, tiles, index);
};

function relocate(draft: Draft, ids: readonly TileId[], to: MoveTarget, insert: Insert): Draft {
	const moving = new Set(ids);
	const known = new Set([...draft.melds.flat(), ...draft.rack]);
	if (moving.size === 0 || ids.some((id) => !known.has(id))) {
		return draft;
	}
	const tiles = [...moving];
	// A meld that nothing leaves stays the same list, so nothing of it is drawn again.
	const melds = draft.melds.map((meld) =>
		meld.some((id) => moving.has(id)) ? meld.filter((id) => !moving.has(id)) : meld,
	);

	switch (to.kind) {
		case "rack":
			if (tiles.some((id) => !draft.startRack.includes(id))) {
				return draft;
			}
			break;
		case "newMeld":
			// Tiles that are a meld of their own already are a new meld.
			if (draft.melds.some((meld) => meldKey(meld) === meldKey(tiles))) {
				return draft;
			}
			melds.push(insert([], tiles, 0));
			break;
		case "meld": {
			const target = melds[to.meld];
			if (!target) {
				return draft;
			}
			melds[to.meld] = insert(target, tiles, Math.min(Math.max(to.index, 0), target.length));
			break;
		}
	}
	return sameTable(melds, draft.melds) ? draft : step(draft, melds);
}

/** Whether the table differs from the start of the turn. The order of the melds doesn't count. */
export function hasMoved(draft: Draft): boolean {
	return tableKey(draft.melds) !== tableKey(draft.startTable);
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

/**
 * Sorts all tiles of a rack. `here` are those that are in it now: only they make "sets", and then
 * the tiles that are on the table follow at the end.
 */
export function sortOrder(all: readonly TileId[], here: readonly TileId[], by: SortBy): TileId[] {
	if (by !== "sets") {
		return sortTiles(all, by);
	}
	const { sets, rest } = groupRack(here);
	const away = all.filter((id) => !here.includes(id));
	return [...sets.flat(), ...sortTiles(rest, "color"), ...away];
}

/** Shows the rack in another order. `order` holds the same tiles as `startRack`. Not a move. */
export function orderRack(draft: Draft, order: readonly TileId[]): Draft {
	return withMelds({ ...draft, startRack: [...order] }, draft.melds, draft.history);
}

/** Sorts tiles by colour or by number, jokers last. Returns a new list. */
export function sortTiles(tiles: readonly TileId[], by: Exclude<SortBy, "sets">): TileId[] {
	return [...tiles].sort((a, b) => {
		const jokers = Number(isJoker(a)) - Number(isJoker(b));
		const color = colorRank(a) - colorRank(b);
		const number = tileNumber(a) - tileNumber(b);
		const byId = a < b ? -1 : Number(a > b);
		return jokers || (by === "color" ? color || number : number || color) || byId;
	});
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
	return { type: "play", table: filledMelds(draft) };
}

/** The message that shows the others my table before my turn ends, also without empty melds. */
export function toArrangeMessage(draft: Draft): ArrangeMessage {
	return { type: "arrange", table: filledMelds(draft) };
}

function filledMelds(draft: Draft): TileId[][] {
	return copyTable(draft.melds).filter((meld) => meld.length > 0);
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

/** Whether two tables have the same melds in the same places. */
export function sameTable(a: Table, b: Table): boolean {
	return a.length === b.length && a.every((meld, index) => meldKey(meld) === meldKey(b[index]));
}

/** The same text for the same melds in any order. Empty melds don't count. */
function tableKey(table: Table): string {
	const filled = table.filter((meld) => meld.length > 0);
	return filled.map(meldKey).sort().join("/");
}

function meldKey(meld: readonly TileId[]): string {
	return meld.join(" ");
}

function colorRank(id: TileId): number {
	const color = tileColor(id);
	return color ? TILE_COLORS.indexOf(color) : TILE_COLORS.length;
}
