import type { TileId } from "../models/tile";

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
		text: "Make melds of 3 or more tiles.",
		melds: [
			meld(["r05a", "r06a", "r07a"], ["settle"]),
			meld(["b09a", "k09a", "p09a"], ["settle"]),
		],
	},
	{
		text: "A run: one colour, numbers in a row.",
		melds: [meld(["b03a", "b04a", "b05a", "b06a"], ["slide"])],
	},
	{
		text: "A group: one number, different colours.",
		melds: [
			meld(["r08a", "b08a", "k08a", "p08a"], ["gather-1", "gather-2", "gather-3", "gather-4"]),
		],
	},
	{
		text: "Your first play needs 30 points.",
		melds: [meld(["r09a", "r10a", "r11a"], ["land-1", "land-2", "land-3"])],
		meter: true,
	},
	{
		text: "After that, rearrange anything. Empty your rack to win.",
		// The run from 3 to 7 splits, and the second red 5 comes from the rack.
		melds: [
			meld(["r03a", "r04a", "r05b"], ["part-left", "part-left", "join"]),
			meld(["r05a", "r06a", "r07a"], ["part-right"]),
			meld(["k09a", "j1", "k11a"], ["still"], "The joker stands for black 10."),
		],
	},
];
