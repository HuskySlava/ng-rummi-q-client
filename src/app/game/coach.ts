import type { Draft, DraftCheck, Table } from "./draft";
import { classify, FIRST_MELD_MIN, seams } from "./melds";
import type { TileId } from "./tiles";

/** The tips of the first game: start a meld, reach 30 points, split a long meld, end the turn. */
export type Tip = "drag" | "thirty" | "seam" | "end";

/** All tips, for checking what was saved. */
export const TIPS: readonly Tip[] = ["drag", "thirty", "seam", "end"];

/** What decides which tip helps now. */
export interface CoachInput {
	readonly myTurn: boolean;
	/** Whether I have made my first play. */
	readonly melded: boolean;
	/** Whether a tile from my rack is on the table. */
	readonly placed: boolean;
	/** Whether a meld that I may change is long enough to be split. */
	readonly seam: boolean;
	readonly check: Pick<DraftCheck, "canEndTurn" | "firstMeldValue">;
	/** The tips that I don't need any more. */
	readonly done: ReadonlySet<Tip>;
}

/** The one tip that helps now, or `null`. */
export function nextTip({ myTurn, melded, placed, seam, check, done }: CoachInput): Tip | null {
	if (!myTurn) {
		return null;
	}
	const helps: Record<Tip, boolean> = {
		end: check.canEndTurn,
		thirty: !melded && check.firstMeldValue > 0 && check.firstMeldValue < FIRST_MELD_MIN,
		seam,
		drag: !placed,
	};
	const order: readonly Tip[] = ["end", "thirty", "seam", "drag"];
	return order.find((tip) => helps[tip] && !done.has(tip)) ?? null;
}

/** Whether a tile from my rack is on the table. */
export function hasPlaced(draft: Draft): boolean {
	return draft.rack.length < draft.startRack.length;
}

/** The index of the first valid meld that is only from my rack, or `null`. */
export function firstNewMeld(draft: Draft): number | null {
	const mine = new Set(draft.startRack);
	const index = draft.melds.findIndex(
		(meld) => meld.every((id) => mine.has(id)) && classify(meld).kind !== "invalid",
	);
	return index < 0 ? null : index;
}

/**
 * The index of the first meld with a seam that I may split, or `null`. Before my first play these
 * are only melds from my rack.
 */
export function firstSeamMeld(draft: Draft): number | null {
	const mine = new Set(draft.startRack);
	const index = draft.melds.findIndex(
		(meld) => seams(meld).length > 0 && (draft.melded || meld.every((id) => mine.has(id))),
	);
	return index < 0 ? null : index;
}

/** Whether the only change between two tables is that a meld became two, next to each other. */
export function isSplit(before: Table, after: Table): boolean {
	const at = before.findIndex((meld, index) => !sameTiles(meld, after[index] ?? []));
	if (at < 0 || after.length !== before.length + 1) {
		return false;
	}
	const [first, second] = [after[at], after[at + 1]];
	return (
		first.length > 0 &&
		second.length > 0 &&
		sameTiles(before[at], [...first, ...second]) &&
		before.slice(at + 1).every((meld, index) => sameTiles(meld, after[at + 2 + index]))
	);
}

function sameTiles(a: readonly TileId[], b: readonly TileId[]): boolean {
	return a.length === b.length && a.every((id, index) => id === b[index]);
}
