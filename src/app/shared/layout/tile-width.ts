/** No tile is smaller than this, in px: `--tile-min`. */
export const TILE_MIN = 30;
/** Between two tiles of a row, in px: `--tile-gap`. */
export const TILE_GAP = 4;
/** The largest tile in px, by the least width of the screen that it is for: `--tile-max`. */
export const TILE_MAX: readonly (readonly [minWidth: number, tile: number])[] = [
	[1200, 56],
	[600, 44],
	[0, 36],
];

/** Half of the first 14 tiles: a rack is never narrower than that. */
const MIN_COLUMNS = 7;

/** How many tiles a row of the rack must have room for, so that all fit in so many rows. */
export function rackColumns(tiles: number, rows: number): number {
	return Math.max(MIN_COLUMNS, Math.ceil(tiles / rows));
}

/**
 * How many tiles each row of the rack has. A new row starts only when the largest tiles don't fit,
 * and the rows are even, so that no tile is alone. With `maxRows` the tiles get smaller instead.
 */
export function rackRows(
	tiles: number,
	width: number,
	maxRows: number,
	maxTile: number,
): readonly number[] {
	const fits = Math.floor((width + TILE_GAP) / (maxTile + TILE_GAP));
	const rows = Math.min(maxRows, Math.ceil(tiles / Math.max(MIN_COLUMNS, fits)));
	// The first rows take what is left over.
	return Array.from({ length: rows }, (_, row) => Math.ceil((tiles - row) / rows));
}

/** The largest tile in px for a width. */
function maxTile(width: number): number {
	return TILE_MAX.find(([minWidth]) => width >= minWidth)?.[1] ?? TILE_MIN;
}

/**
 * How wide a tile of the rack is, in whole px. The same formula is in `tile-rack.css`, which does
 * the work on the page: change both together.
 */
export function tileWidth(
	containerWidth: number,
	tiles: number,
	rows = 3,
	max = maxTile(containerWidth),
): number {
	const columns = rackColumns(tiles, rows);
	const width = Math.floor((containerWidth - (columns - 1) * TILE_GAP) / columns);
	return Math.min(Math.max(width, TILE_MIN), max);
}
