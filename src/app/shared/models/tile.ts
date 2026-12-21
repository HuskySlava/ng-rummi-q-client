import { allTiles, isJoker, tileColor, TileId, tileNumber } from "../../game/tiles";

export type { TileId } from "../../game/tiles";

/** How a tile is coloured on screen. The joker counts as its own colour. */
export type TileColor = "red" | "blue" | "black" | "purple" | "joker";

/** What a tile id says about the tile. A joker has no number. */
export interface ParsedTile {
	readonly id: TileId;
	readonly color: TileColor;
	readonly number: number | null;
}

/** All 106 tile ids, by colour, then number, then copy, with the jokers last. */
export const ALL_TILE_IDS: readonly TileId[] = allTiles();

/** Reads a tile id. Throws if it isn't one of the 106 ids in `docs/RULES.md`. */
export function parseTile(id: TileId): ParsedTile {
	if (isJoker(id)) {
		return { id, color: "joker", number: null };
	}
	const color = tileColor(id);
	if (color === null) {
		throw new Error(`Unknown tile id: ${JSON.stringify(id)}`);
	}
	return { id, color, number: tileNumber(id) };
}

/** The spoken name of a tile, such as "red 7" or "joker". Throws on a bad id. */
export function tileName(id: TileId): string {
	const { color, number } = parseTile(id);
	return number === null ? color : `${color} ${number}`;
}
