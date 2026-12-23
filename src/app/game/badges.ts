import { TEXT } from "../shared/text";
import type { Draft } from "./draft";
import { classify } from "./melds";

/** What a badge says about a meld: its value before my first meld, and whether it is valid after. */
export type MeldBadge =
	| { readonly kind: "value"; readonly value: number }
	| { readonly kind: "valid" | "invalid"; readonly label: string };

/**
 * A badge for each meld that I made or changed in this turn, and `null` for the others. The value
 * is what the meld counts towards the first 30, so it is 0 with a tile from the table in it.
 */
export function meldBadges(draft: Draft): (MeldBadge | null)[] {
	const untouched = new Set(draft.startTable.map((meld) => meld.join(" ")));
	const mine = new Set(draft.startRack);
	return draft.melds.map((meld) => {
		if (meld.length === 0 || untouched.has(meld.join(" "))) {
			return null;
		}
		const { kind, value } = classify(meld);
		if (!draft.melded) {
			return { kind: "value", value: meld.every((id) => mine.has(id)) ? value : 0 };
		}
		// The text under the meld says why, and a screen reader shouldn't hear it twice.
		return kind === "invalid"
			? { kind, label: TEXT.table.invalidMeld }
			: { kind: "valid", label: TEXT.table.validMeld };
	});
}
