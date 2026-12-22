import { type Problem, startDraft } from "./draft";
import { problemText } from "./problem-text";

describe("problemText", () => {
	const draft = startDraft({
		you: { rack: [], melded: false },
		game: {
			table: [
				["r07a", "r08a"],
				["r07a", "r08a", "b09a"],
			],
		},
	});

	it.each<[Problem, string]>([
		[{ code: "meld_invalid", meld: 0 }, "This meld needs 3 tiles."],
		[{ code: "meld_invalid", meld: 1 }, "A run is one colour."],
		[{ code: "no_tile_played" }, "Play a tile from your rack."],
		[{ code: "initial_meld_too_low" }, "Your first meld needs 30 points."],
		[
			{ code: "initial_meld_touches_table", meld: 0 },
			"Play your first meld without changing the table.",
		],
		[{ code: "tiles_not_owned", meld: 0 }, "Reset your turn and try again."],
		[{ code: "table_tiles_missing" }, "Reset your turn and try again."],
		[{ code: "duplicate_tile", meld: 0 }, "Reset your turn and try again."],
	])("explains %o", (problem, text) => {
		expect(problemText(problem, draft)).toBe(text);
	});
});
