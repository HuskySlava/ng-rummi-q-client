import type { Draft, DraftCheck } from "./draft";
import { classify, FIRST_MELD_MIN } from "./melds";

/** The tips of the first game: start a meld, reach 30 points, end the turn. */
export type Tip = "drag" | "thirty" | "end";

/** All tips, for checking what was saved. */
export const TIPS: readonly Tip[] = ["drag", "thirty", "end"];

/** What a tip says. */
export const TIP_TEXTS: Record<Tip, string> = {
	drag: "Drag tiles to the table to make a meld.",
	thirty: "Your first play needs 30 points. Add more or draw.",
	end: "Looks good. End your turn.",
};

/** What decides which tip helps now. */
export interface CoachInput {
	readonly myTurn: boolean;
	/** Whether I have made my first play. */
	readonly melded: boolean;
	/** Whether a tile from my rack is on the table. */
	readonly placed: boolean;
	readonly check: Pick<DraftCheck, "canEndTurn" | "firstMeldValue">;
	/** The tips that I don't need any more. */
	readonly done: ReadonlySet<Tip>;
}

/** The one tip that helps now, or `null`. */
export function nextTip({ myTurn, melded, placed, check, done }: CoachInput): Tip | null {
	if (!myTurn) {
		return null;
	}
	const helps: Record<Tip, boolean> = {
		end: check.canEndTurn,
		thirty: !melded && check.firstMeldValue > 0 && check.firstMeldValue < FIRST_MELD_MIN,
		drag: !placed,
	};
	const order: readonly Tip[] = ["end", "thirty", "drag"];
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
