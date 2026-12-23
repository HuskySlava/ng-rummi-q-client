import { TEXT } from "../shared/text";
import type { Table } from "./draft";
import type { Hint } from "./hint";
import { classify } from "./melds";
import { runEnds, tileName, tileNames } from "./spoken";
import { isJoker, type TileId, tileNumber } from "./tiles";

/**
 * What a hint says to do, as a sentence for the screen and for a screen reader. `null` is a hint
 * that found nothing. `table` has the melds that the hint was found for.
 */
export function hintText(hint: Hint | null, table: Table): string {
	if (!hint) {
		return TEXT.hints.none;
	}
	if (hint.kind === "extend") {
		return extendText(hint.tile, table, hint.meld, hint.index);
	}
	return classify(hint.tiles).kind === "group"
		? TEXT.hints.group(tileNames(hint.tiles), hint.value)
		: TEXT.hints.run(runTiles(hint.tiles), hint.value);
}

/** The tiles of a run. Only the first one that isn't a joker names the colour of all. */
function runTiles(tiles: readonly TileId[]): string {
	const first = tiles.findIndex((id) => !isJoker(id));
	return tiles
		.map((id, index) =>
			isJoker(id) || index === first ? tileName(id) : String(tileNumber(id)),
		)
		.join(", ");
}

function extendText(tile: TileId, table: Table, meld: number, index: number): string {
	const tiles = table[meld];
	const name = isJoker(tile) ? TEXT.hints.joker : tileName(tile);
	// With the tile in it: one tile and two jokers can still become a run or a group.
	const extended = [...tiles.slice(0, index), tile, ...tiles.slice(index)];
	if (classify(extended).kind === "group") {
		const plain = extended.find((id) => !isJoker(id)) ?? tile;
		return TEXT.hints.addToGroup(name, tileNumber(plain));
	}
	const { color, from, to } = runEnds(tiles);
	const sameColor = table.filter(
		(one) => classify(one).kind === "run" && runEnds(one).color === color,
	);
	return sameColor.length > 1
		? TEXT.hints.addToOneRun(name, color, from, to)
		: TEXT.hints.addToRun(name, color);
}
