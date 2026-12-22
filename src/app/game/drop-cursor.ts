import { type Draft, dropTiles, type MoveTarget } from "./draft";
import type { TileId } from "./tiles";

/** A place in rows of places, both from 0. */
export interface CursorAt {
	readonly row: number;
	readonly column: number;
}

/** The keys that move a cursor, as in `KeyboardEvent.key`. */
export type CursorKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";

const CURSOR_KEYS: ReadonlySet<string> = new Set<CursorKey>([
	"ArrowLeft",
	"ArrowRight",
	"ArrowUp",
	"ArrowDown",
	"Home",
	"End",
]);

/** Whether a key moves a cursor. */
export function isCursorKey(key: string): key is CursorKey {
	return CURSOR_KEYS.has(key);
}

/**
 * Every place where dropping these tiles changes the turn: a row for each meld that is shown, then
 * the new meld, then the rack. Rows without a place are left out. An index counts only the tiles
 * that stay in the meld, as in `moveTile`.
 */
export function legalPlaces(draft: Draft, tiles: readonly TileId[]): MoveTarget[][] {
	const moving = new Set(tiles);
	const rows = draft.melds.map((meld, index): MoveTarget[] => {
		if (meld.length === 0) {
			return [];
		}
		const staying = meld.filter((id) => !moving.has(id)).length;
		return Array.from({ length: staying + 1 }, (_, place) => ({
			kind: "meld",
			meld: index,
			index: place,
		}));
	});
	rows.push([{ kind: "newMeld" }], [{ kind: "rack" }]);
	return rows
		.map((row) => row.filter((to) => dropTiles(draft, tiles, to) !== draft))
		.filter((row) => row.length > 0);
}

/** Where the cursor starts: at the new meld, or at the first place when that isn't legal. */
export function firstPlace(rows: readonly (readonly MoveTarget[])[]): CursorAt {
	const row = rows.findIndex(([first]) => first.kind === "newMeld");
	return { row: Math.max(row, 0), column: 0 };
}

/** Moves a cursor through rows of anything. It stops at the ends, and a shorter row clamps it. */
export function moveCursor(
	rows: readonly (readonly unknown[])[],
	at: CursorAt,
	key: CursorKey,
): CursorAt {
	const { row, column } = at;
	switch (key) {
		case "ArrowLeft":
			return clamp(rows, row, column - 1);
		case "ArrowRight":
			return clamp(rows, row, column + 1);
		case "ArrowUp":
			return clamp(rows, row - 1, column);
		case "ArrowDown":
			return clamp(rows, row + 1, column);
		case "Home":
			return clamp(rows, row, 0);
		case "End":
			return clamp(rows, row, Infinity);
	}
}

function clamp(rows: readonly (readonly unknown[])[], row: number, column: number): CursorAt {
	const inRow = Math.max(Math.min(row, rows.length - 1), 0);
	const last = (rows[inRow]?.length ?? 1) - 1;
	return { row: inRow, column: Math.max(Math.min(column, last), 0) };
}
