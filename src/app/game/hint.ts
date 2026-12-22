import type { Table } from "./draft";
import { classify, FIRST_MELD_MIN } from "./melds";
import {
	isJoker,
	MAX_NUMBER,
	TILE_COLORS,
	TileColor,
	tileColor,
	TileId,
	tileNumber,
	tilePoints,
} from "./tiles";

/**
 * A suggestion: a meld to build from the rack, or a rack tile to insert at `index` in a meld that
 * is on the table.
 */
export type Hint =
	| { readonly kind: "meld"; readonly tiles: readonly TileId[]; readonly value: number }
	| {
			readonly kind: "extend";
			readonly tile: TileId;
			readonly meld: number;
			readonly index: number;
	  };

type MeldHint = Extract<Hint, { kind: "meld" }>;

/**
 * Suggests one move, or `null`. A meld from the rack comes before extending the table. Before the
 * first meld, only a single meld worth 30 or more counts.
 */
export function findHint(rack: readonly TileId[], table: Table, melded: boolean): Hint | null {
	const best = bestMeld(rack);
	if (!melded) {
		return best && best.value >= FIRST_MELD_MIN ? best : null;
	}
	return best ?? findExtension(rack, table);
}

/** The meld in a rack with the highest value, then the fewest jokers, or `null`. */
export function bestMeld(rack: readonly TileId[]): MeldHint | null {
	let best: MeldHint | null = null;
	let bestJokers = 0;
	for (const tiles of [...runCandidates(rack), ...groupCandidates(rack)]) {
		const { kind, value } = classify(tiles);
		if (kind === "invalid") {
			continue;
		}
		const jokers = tiles.filter(isJoker).length;
		if (!best || value > best.value || (value === best.value && jokers < bestJokers)) {
			best = { kind: "meld", tiles, value };
			bestJokers = jokers;
		}
	}
	return best;
}

/** For each colour, start and end: the run, with jokers in the gaps, if there are enough. */
function runCandidates(rack: readonly TileId[]): TileId[][] {
	const jokers = rack.filter(isJoker);
	const candidates: TileId[][] = [];
	for (const color of TILE_COLORS) {
		const byNumber = new Map(
			rack.filter((id) => tileColor(id) === color).map((id) => [tileNumber(id), id]),
		);
		for (let start = 1; start <= MAX_NUMBER - 2; start++) {
			const tiles: TileId[] = [];
			let used = 0;
			for (let number = start; number <= MAX_NUMBER; number++) {
				const tile = byNumber.get(number) ?? jokers[used++];
				if (!tile) {
					break;
				}
				tiles.push(tile);
				if (tiles.length >= 3) {
					candidates.push([...tiles]);
				}
			}
		}
	}
	return candidates;
}

/** For each number: the groups of 3 and 4, with jokers only for missing colours. */
function groupCandidates(rack: readonly TileId[]): TileId[][] {
	const jokers = rack.filter(isJoker);
	const candidates: TileId[][] = [];
	for (let number = 1; number <= MAX_NUMBER; number++) {
		const byColor = new Map<TileColor | null, TileId>(
			rack.filter((id) => tileNumber(id) === number).map((id) => [tileColor(id), id]),
		);
		for (const size of [3, 4]) {
			const tiles = [...byColor.values(), ...jokers].slice(0, size);
			if (byColor.size > 0 && tiles.length === size) {
				candidates.push(tiles);
			}
		}
	}
	return candidates;
}

/**
 * The first rack tile that fits a meld on the table: jokers last, high tiles first. Every position
 * is tried, not only the ends: `7` fits `5 6 joker` before the joker, which then becomes 8.
 */
function findExtension(rack: readonly TileId[], table: Table): Hint | null {
	const tiles = [...rack].sort(
		(a, b) => Number(isJoker(a)) - Number(isJoker(b)) || tilePoints(b) - tilePoints(a),
	);
	const valid = table.map((meld) => classify(meld).kind !== "invalid");
	for (const tile of tiles) {
		for (let meld = 0; meld < table.length; meld++) {
			if (!valid[meld]) {
				continue;
			}
			for (let index = 0; index <= table[meld].length; index++) {
				const extended = [
					...table[meld].slice(0, index),
					tile,
					...table[meld].slice(index),
				];
				if (classify(extended).kind !== "invalid") {
					return { kind: "extend", tile, meld, index };
				}
			}
		}
	}
	return null;
}
