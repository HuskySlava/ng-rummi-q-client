import type { Table } from "./draft";
import type { TileId } from "./tiles";

/** A meld with a key that stays the same while the meld changes or goes to another index. */
export interface KeyedMeld {
	readonly key: number;
	readonly tiles: readonly TileId[];
}

/** The melds of a table with their keys, and the first key that was never used. */
export interface KeyedTable {
	readonly melds: readonly KeyedMeld[];
	readonly next: number;
}

/** Before the first table. */
export const NO_KEYS: KeyedTable = { melds: [], next: 0 };

/**
 * Gives each meld of a table a key. A meld keeps the key of the earlier meld that it shares the most
 * tiles with, and no two have the same one. A meld with the same tiles as before also keeps the same
 * list, so what draws it has nothing to do.
 */
export function keyMelds(previous: KeyedTable, melds: Table): KeyedTable {
	const home = new Map<TileId, number>();
	previous.melds.forEach(({ tiles }, index) => tiles.forEach((id) => home.set(id, index)));

	const pairs = melds.flatMap((tiles, index) => {
		const shared = new Map<number, number>();
		for (const id of tiles) {
			const from = home.get(id);
			if (from !== undefined) {
				shared.set(from, (shared.get(from) ?? 0) + 1);
			}
		}
		return [...shared].map(([from, count]) => ({ index, from, count }));
	});
	// With as many shared tiles, the earlier meld wins.
	pairs.sort((a, b) => b.count - a.count || a.index - b.index || a.from - b.from);

	const origins = new Map<number, number>();
	const taken = new Set<number>();
	for (const { index, from } of pairs) {
		if (!origins.has(index) && !taken.has(from)) {
			origins.set(index, from);
			taken.add(from);
		}
	}

	let next = previous.next;
	const keyed = melds.map((tiles, index): KeyedMeld => {
		const origin = previous.melds[origins.get(index) ?? -1];
		if (!origin) {
			return { key: next++, tiles };
		}
		return { key: origin.key, tiles: sameTiles(origin.tiles, tiles) ? origin.tiles : tiles };
	});
	return { melds: keyed, next };
}

function sameTiles(a: readonly TileId[], b: readonly TileId[]): boolean {
	return a.length === b.length && a.every((id, index) => id === b[index]);
}
