import { classify } from "./melds";
import { isJoker, MAX_NUMBER, tileColor, type TileId, tileNumber } from "./tiles";

/**
 * Where tiles go in a meld, as one block, so that it becomes valid. `null` when there is no such
 * place, and also when there are several: then the player has to choose.
 */
export function smartIndex(meld: readonly TileId[], tiles: readonly TileId[]): number | null {
	let found: number | null = null;
	for (let index = 0; index <= meld.length; index++) {
		const next = [...meld.slice(0, index), ...tiles, ...meld.slice(index)];
		if (classify(next).kind === "invalid") {
			continue;
		}
		if (found !== null) {
			return null;
		}
		found = index;
	}
	return found;
}

/**
 * Orders tiles as a run, or returns `null` when they aren't one. Jokers fill the gaps first, then
 * they go to the high end, then to the low end.
 */
export function arrangeRun(tiles: readonly TileId[]): TileId[] | null {
	const jokers = tiles.filter(isJoker);
	const plain = tiles.filter((id) => !isJoker(id)).sort((a, b) => tileNumber(a) - tileNumber(b));
	if (plain.length === 0) {
		return null;
	}
	const run: TileId[] = [];
	let next = tileNumber(plain[0]);
	for (const tile of plain) {
		for (; next < tileNumber(tile); next++) {
			const joker = jokers.shift();
			if (joker === undefined) {
				return null;
			}
			run.push(joker);
		}
		run.push(tile);
		next++;
	}
	const high = jokers.splice(0, Math.max(MAX_NUMBER + 1 - next, 0));
	const arranged = [...jokers, ...run, ...high];
	const color = tileColor(plain[0]);
	// `classify` also refuses two tiles with the same number, and too few tiles.
	const isRun =
		plain.every((id) => tileColor(id) === color) && classify(arranged).kind !== "invalid";
	return isRun ? arranged : null;
}
