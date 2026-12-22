import type { TileId } from "../models/tile";
import { TEXT } from "../text";

/** How a tile of an illustration gets to its place. Each one is a class in its styles. */
export type HowMove =
	| "still"
	| "settle"
	| "slide"
	| "gather-1"
	| "gather-2"
	| "gather-3"
	| "gather-4"
	| "land-1"
	| "land-2"
	| "land-3"
	| "part-left"
	| "part-right"
	| "join";

/** A finished meld of an illustration. */
export interface HowMeld {
	readonly tiles: readonly { readonly id: TileId; readonly move: HowMove }[];
	readonly caption?: string;
}

/** One card of "How to play". */
export interface HowCard {
	readonly text: string;
	readonly melds: readonly HowMeld[];
	/** Shows how the points of the first meld add up to 30. */
	readonly meter?: boolean;
}

function meld(ids: readonly TileId[], moves: readonly HowMove[], caption?: string): HowMeld {
	return { tiles: ids.map((id, index) => ({ id, move: moves[index] ?? moves[0] })), caption };
}

/** The five cards, in order. */
export const HOW_CARDS: readonly HowCard[] = [
	{
		text: TEXT.how.melds,
		melds: [
			meld(["r05a", "r06a", "r07a"], ["settle"]),
			meld(["b09a", "k09a", "p09a"], ["settle"]),
		],
	},
	{
		text: TEXT.how.run,
		melds: [meld(["b03a", "b04a", "b05a", "b06a"], ["slide"])],
	},
	{
		text: TEXT.how.group,
		melds: [
			meld(
				["r08a", "b08a", "k08a", "p08a"],
				["gather-1", "gather-2", "gather-3", "gather-4"],
			),
		],
	},
	{
		text: TEXT.how.thirty,
		melds: [meld(["r09a", "r10a", "r11a"], ["land-1", "land-2", "land-3"])],
		meter: true,
	},
	{
		text: TEXT.how.rearrange,
		// The run from 3 to 7 splits, and the second red 5 comes from the rack.
		melds: [
			meld(["r03a", "r04a", "r05b"], ["part-left", "part-left", "join"]),
			meld(["r05a", "r06a", "r07a"], ["part-right"]),
			meld(["k09a", "j1", "k11a"], ["still"], TEXT.how.joker),
		],
	},
];
