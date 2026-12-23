import type { Tip } from "../../../game/coach";

/** A box on the screen, in pixels. */
export type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;

/** What the place of a tip depends on. */
export interface TipSurroundings {
	/** The size of the tip. */
	readonly tip: Pick<Box, "width" | "height">;
	readonly screen: Pick<Box, "width" | "height">;
	/** The space between things, and to the edges of the screen. */
	readonly gap: number;
	/** What is visible of the table. */
	readonly table: Box;
	/** Where the rack and the buttons are. */
	readonly shelf: Box;
	/** The meld or the button that the tip is about. Without one it is about the whole table. */
	readonly anchor: Box | null;
}

/**
 * Where a tip goes: near what it is about, but never over it, and always inside the screen. The one
 * about End turn is above the shelf, so it covers no tile of the rack.
 */
export function placeTip(kind: Tip, around: TipSurroundings): Pick<Box, "left" | "top"> {
	const { tip, screen, gap, table, shelf } = around;
	const anchor = around.anchor ?? table;
	const lowest = table.top + table.height - gap - tip.height;

	let top = lowest;
	if (kind === "end") {
		top = shelf.top - gap - tip.height;
	} else if ((kind === "thirty" || kind === "seam") && around.anchor) {
		// What the tip about seams is about can be pressed a little below the meld.
		const below = anchor.top + anchor.height + (kind === "seam" ? 2 * gap : gap);
		top = below <= lowest ? below : anchor.top - gap - tip.height;
	}
	return {
		left: clamp(
			anchor.left + (anchor.width - tip.width) / 2,
			gap,
			screen.width - tip.width - gap,
		),
		top: clamp(top, gap, screen.height - tip.height - gap),
	};
}

/** The start wins when the tip is larger than the screen. */
function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(value, max));
}
