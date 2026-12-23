/** A tile id as in `docs/RULES.md`, such as `r07a`, or `j1` for a joker. */
export type TileId = string;

/** The four tile colours. Jokers have none. */
export type TileColor = "red" | "blue" | "black" | "orange";

/** The colours in display order. */
export const TILE_COLORS: readonly TileColor[] = ["red", "blue", "black", "orange"];

/** The highest number on a tile. The lowest is 1. */
export const MAX_NUMBER = 13;

const JOKER_POINTS = 30;

/**
 * The first letter of a tile id. The server calls the fourth colour purple, so its letter is `p`.
 * The client shows it as orange, and this is the only place that translates it.
 */
const COLOR_LETTERS: Record<TileColor, string> = { red: "r", blue: "b", black: "k", orange: "p" };

interface Face {
	readonly number: number;
	readonly color: TileColor | null;
}

const JOKER: Face = { number: 0, color: null };

const FACES: ReadonlyMap<TileId, Face> = buildFaces();

function buildFaces(): Map<TileId, Face> {
	const faces = new Map<TileId, Face>();
	for (const color of TILE_COLORS) {
		for (let number = 1; number <= MAX_NUMBER; number++) {
			for (const copy of ["a", "b"]) {
				const id = `${COLOR_LETTERS[color]}${String(number).padStart(2, "0")}${copy}`;
				faces.set(id, { number, color });
			}
		}
	}
	return faces.set("j1", JOKER).set("j2", JOKER);
}

/** All 106 tiles, by colour, then number, then copy, with the jokers last. */
export function allTiles(): TileId[] {
	return [...FACES.keys()];
}

/** The number on a tile, or 0 for a joker or an unknown id. */
export function tileNumber(id: TileId): number {
	return FACES.get(id)?.number ?? 0;
}

/** The colour of a tile, or `null` for a joker or an unknown id. */
export function tileColor(id: TileId): TileColor | null {
	return FACES.get(id)?.color ?? null;
}

/** Whether a tile is one of the two jokers. */
export function isJoker(id: TileId): boolean {
	return FACES.get(id) === JOKER;
}

/** What a tile left in a rack counts at the end of the game. A joker counts 30. */
export function tilePoints(id: TileId): number {
	return isJoker(id) ? JOKER_POINTS : tileNumber(id);
}
