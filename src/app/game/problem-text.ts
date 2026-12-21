import { type Draft, FIRST_MELD_MIN, type Problem } from "./draft";
import { classify } from "./melds";

const FALLBACK = "Reset your turn and try again.";

/** Says in words what stops the turn from ending, and so what to do. */
export function problemText(problem: Problem, draft: Draft): string {
	switch (problem.code) {
		case "meld_invalid":
			return classify(draft.melds[problem.meld ?? -1] ?? []).reason ?? FALLBACK;
		case "no_tile_played":
			return "Play a tile from your rack.";
		case "initial_meld_too_low":
			return `Your first meld needs ${FIRST_MELD_MIN} points.`;
		case "initial_meld_touches_table":
			return "Play your first meld without changing the table.";
		default:
			return FALLBACK;
	}
}
