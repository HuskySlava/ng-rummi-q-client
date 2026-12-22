import { type CoachInput, firstNewMeld, hasPlaced, nextTip, type Tip } from "./coach";
import { moveTile, moveTiles, startDraft } from "./draft";

const START: CoachInput = {
	myTurn: true,
	melded: false,
	placed: false,
	check: { canEndTurn: false, firstMeldValue: 0 },
	done: new Set(),
};

function tip(more: Partial<CoachInput>, canEndTurn = false, firstMeldValue = 0): Tip | null {
	return nextTip({ ...START, check: { canEndTurn, firstMeldValue }, ...more });
}

describe("nextTip", () => {
	it("begins with how to make a meld, until a tile is on the table", () => {
		expect(tip({})).toBe("drag");
		expect(tip({ placed: true })).toBeNull();
	});

	it.each([
		[0, null],
		[1, "thirty"],
		[29, "thirty"],
		[30, null],
	])("with %i points on the table", (value, expected) => {
		expect(tip({ placed: true }, false, value)).toBe(expected);
	});

	it("says nothing about 30 points after my first play", () => {
		expect(tip({ placed: true, melded: true }, false, 12)).toBeNull();
	});

	it("shows how to end the turn before anything else", () => {
		expect(tip({ placed: true }, true, 30)).toBe("end");
		expect(tip({}, true, 12)).toBe("end");
		expect(tip({ done: new Set<Tip>(["end"]) }, true, 12)).toBe("thirty");
		expect(tip({ done: new Set<Tip>(["end", "thirty"]) }, true, 12)).toBe("drag");
		expect(tip({ done: new Set<Tip>(["end", "thirty", "drag"]) }, true, 12)).toBeNull();
	});

	it("shows nothing when it isn't my turn", () => {
		expect(tip({ myTurn: false })).toBeNull();
		expect(tip({ myTurn: false, placed: true }, true, 30)).toBeNull();
	});
});

describe("my tiles on the table", () => {
	const start = startDraft({
		you: { rack: ["r01a", "k05a", "k06a", "k07a"], melded: false },
		game: { table: [["b01a", "b02a", "b03a"]] },
	});

	it("are found once one is there", () => {
		expect(hasPlaced(start)).toBe(false);
		expect(hasPlaced(moveTile(start, "r01a", { kind: "newMeld" }))).toBe(true);
	});

	it("make a new meld when they are valid", () => {
		expect(firstNewMeld(start)).toBeNull();
		const one = moveTile(start, "r01a", { kind: "newMeld" });
		expect(firstNewMeld(one)).toBeNull();
		expect(firstNewMeld(moveTiles(one, ["k05a", "k06a", "k07a"], { kind: "newMeld" }))).toBe(2);
	});
});
