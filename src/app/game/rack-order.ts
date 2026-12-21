import type { TileId } from "./tiles";

/** Fits a saved order to the rack: known tiles keep their place and new ones go to the end. */
export function mergeOrder(order: readonly TileId[], rack: readonly TileId[]): TileId[] {
	const mine = new Set(rack);
	return [...new Set([...order.filter((id) => mine.has(id)), ...rack])];
}

/** Moves tiles together to the place before another tile, or to the end for `null`. */
export function moveInOrder(
	order: readonly TileId[],
	ids: readonly TileId[],
	before: TileId | null,
): TileId[] {
	const moving = new Set(ids);
	const from = before === null ? -1 : order.indexOf(before);
	// `before` can be one of the moving tiles: then the next one that stays marks the place.
	const anchor = from < 0 ? undefined : order.slice(from).find((id) => !moving.has(id));
	const staying = order.filter((id) => !moving.has(id));
	const index = anchor === undefined ? staying.length : staying.indexOf(anchor);
	return [...staying.slice(0, index), ...ids, ...staying.slice(index)];
}
