import { TEXT } from "../shared/text";
import { isJoker, MAX_NUMBER, tileColor, TileId, tileNumber } from "./tiles";

/** What a list of tiles is. `reason` is a sentence for the player, only on invalid melds. */
export interface MeldResult {
	readonly kind: "run" | "group" | "invalid";
	readonly value: number;
	readonly reason?: string;
}

/** What the first melds of a player must be worth together. */
export const FIRST_MELD_MIN = 30;

const MIN_MELD = 3;
const MAX_GROUP = 4;

/** Says whether tiles, in the order given, are a run, a group or neither, and what they are worth. */
export function classify(meld: readonly TileId[]): MeldResult {
	if (meld.length < MIN_MELD) {
		return invalid(TEXT.problems.short);
	}
	const run = runValue(meld);
	const group = groupValue(meld);
	if (run === 0 && group === 0) {
		return invalid(invalidReason(meld));
	}
	return run >= group ? { kind: "run", value: run } : { kind: "group", value: group };
}

/**
 * The places where a meld can be split into two that are each long enough: the indexes of the tiles
 * right after them. Only the number of tiles counts, not whether the parts are valid.
 */
export function seams(meld: readonly TileId[]): number[] {
	return meld.flatMap((_, index) =>
		index >= MIN_MELD && meld.length - index >= MIN_MELD ? [index] : [],
	);
}

function invalid(reason: string): MeldResult {
	return { kind: "invalid", value: 0, reason };
}

/** The value as a run, or 0 if it isn't one. */
function runValue(meld: readonly TileId[]): number {
	const first = meld.findIndex((id) => !isJoker(id));
	if (first < 0) {
		return 0;
	}
	const color = tileColor(meld[first]);
	const start = tileNumber(meld[first]) - first;
	const end = start + meld.length - 1;
	if (start < 1 || end > MAX_NUMBER) {
		return 0;
	}
	const fits = meld.every(
		(id, index) => isJoker(id) || (tileColor(id) === color && tileNumber(id) === start + index),
	);
	return fits ? ((start + end) * meld.length) / 2 : 0;
}

/** The value as a group, or 0 if it isn't one. */
function groupValue(meld: readonly TileId[]): number {
	if (meld.length > MAX_GROUP) {
		return 0;
	}
	const plain = meld.filter((id) => !isJoker(id));
	if (plain.length === 0 || !sameNumber(plain)) {
		return 0;
	}
	const colors = new Set(plain.map(tileColor));
	return colors.size === plain.length ? tileNumber(plain[0]) * meld.length : 0;
}

function invalidReason(meld: readonly TileId[]): string {
	const plain = meld.filter((id) => !isJoker(id));
	if (plain.length > 1 && sameNumber(plain)) {
		return meld.length > MAX_GROUP ? TEXT.problems.bigGroup : TEXT.problems.groupColors;
	}
	if (new Set(plain.map(tileColor)).size > 1) {
		return TEXT.problems.runColors;
	}
	return TEXT.problems.runNumbers;
}

function sameNumber(tiles: readonly TileId[]): boolean {
	return tiles.every((id) => tileNumber(id) === tileNumber(tiles[0]));
}
