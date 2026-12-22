import { TEXT } from "../shared/text";
import { type Draft, FIRST_MELD_MIN, type Problem } from "./draft";
import { classify } from "./melds";

/** Says in words what stops the turn from ending, and so what to do. */
export function problemText(problem: Problem, draft: Draft): string {
	const { problems } = TEXT;
	switch (problem.code) {
		case "meld_invalid":
			return classify(draft.melds[problem.meld ?? -1] ?? []).reason ?? problems.other;
		case "no_tile_played":
			return problems.nothingPlayed;
		case "initial_meld_too_low":
			return problems.firstMeldLow(FIRST_MELD_MIN);
		case "initial_meld_touches_table":
			return problems.firstMeldTouches;
		default:
			return problems.other;
	}
}
