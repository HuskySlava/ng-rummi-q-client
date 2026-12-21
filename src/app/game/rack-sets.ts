import { bestMeld } from "./hint";
import { isJoker, type TileId } from "./tiles";

/** A rack, split into the melds that are in it and everything else. */
export interface RackGroups {
	/** Runs and groups, the highest value first. No tile is in two of them. */
	readonly sets: readonly (readonly TileId[])[];
	/** The other tiles, also all jokers, in the order of the rack. */
	readonly rest: readonly TileId[];
}

/** Finds the runs and groups in a rack: always the best one of what is left. */
export function groupRack(rack: readonly TileId[]): RackGroups {
	const sets: (readonly TileId[])[] = [];
	let left = rack.filter((id) => !isJoker(id));
	for (let best = bestMeld(left); best; best = bestMeld(left)) {
		const used = new Set(best.tiles);
		sets.push(best.tiles);
		left = left.filter((id) => !used.has(id));
	}
	const grouped = new Set(sets.flat());
	return { sets, rest: rack.filter((id) => !grouped.has(id)) };
}

/** The tiles that have a small gap before them: where a set begins, and where the last one ends. */
export function rackBreaks(
	rack: readonly TileId[],
	sets: readonly (readonly TileId[])[],
): ReadonlySet<TileId> {
	const setOf = new Map(sets.flatMap((set, index) => set.map((id) => [id, index] as const)));
	return new Set(rack.filter((id, i) => i > 0 && setOf.get(id) !== setOf.get(rack[i - 1])));
}
