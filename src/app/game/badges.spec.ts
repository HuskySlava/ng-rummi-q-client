import { meldBadges } from "./badges";
import { type Draft, moveTiles, startDraft } from "./draft";

const RUN = "r05a r06a r07a";
const VALID = { kind: "valid", label: "Valid meld" };

const tiles = (text: string) => text.split(" ").filter(Boolean);

function draftOf(rack: string, melded: boolean): Draft {
	return startDraft({ you: { rack: tiles(rack), melded }, game: { table: [tiles(RUN)] } });
}

function build(draft: Draft, text: string): Draft {
	return moveTiles(draft, tiles(text), { kind: "newMeld" });
}

describe("meldBadges", () => {
	it("has none for melds that I didn't change, and for empty ones", () => {
		const start = draftOf("k01a", true);
		expect(meldBadges(start)).toEqual([null]);
		const back = moveTiles(build(start, "k01a"), ["k01a"], { kind: "rack" });
		expect(meldBadges(back)).toEqual([null, null]);
	});

	it("shows the value before my first meld", () => {
		const draft = build(draftOf("k10a k11a k12a b01a b02a", false), "k10a k11a k12a");
		expect(meldBadges(draft)).toEqual([null, { kind: "value", value: 33 }]);
		// Not valid, so it counts nothing yet.
		expect(meldBadges(build(draft, "b01a b02a"))[2]).toEqual({ kind: "value", value: 0 });
	});

	it("counts nothing for a meld with a tile from the table", () => {
		const start = draftOf("r08a", false);
		const draft = moveTiles(start, ["r08a"], { kind: "meld", meld: 0, index: 3 });
		expect(meldBadges(draft)).toEqual([{ kind: "value", value: 0 }]);
	});

	it("says whether a meld is valid after my first meld, but not why it isn't", () => {
		const start = draftOf("r08a k01a k02a", true);
		const longer = moveTiles(start, ["r08a"], { kind: "meld", meld: 0, index: 3 });
		expect(meldBadges(build(longer, "k01a k02a"))).toEqual([
			VALID,
			{ kind: "invalid", label: "This meld isn't valid." },
		]);
	});
});
