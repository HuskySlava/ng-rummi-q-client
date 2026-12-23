import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { type Draft, moveTile, startDraft } from "../../game/draft";
import { GameStore } from "./game-store";
import { HINT_COOLDOWN_MS, HINT_SHOWN_MS, HintService } from "./hint.service";

const tiles = (text: string) => text.split(" ").filter(Boolean);

function draftOf(rack: string, table: string[] = [], melded = true): Draft {
	return startDraft({ you: { rack: tiles(rack), melded }, game: { table: table.map(tiles) } });
}

describe("HintService", () => {
	const draft = signal<Draft | null>(null);
	const place = vi.fn<GameStore["place"]>();
	let hints: HintService;

	beforeEach(() => {
		vi.useFakeTimers();
		place.mockReset();
		TestBed.configureTestingModule({
			providers: [HintService, { provide: GameStore, useValue: { draft, place } }],
		});
		hints = TestBed.inject(HintService);
	});

	afterEach(() => vi.useRealTimers());

	const suggested = () => [...hints.tiles()].join(" ");

	it("suggests a meld from my rack, and says it", () => {
		draft.set(draftOf("k01a r09a r07a r08a"));
		expect(suggested()).toBe("");
		expect(hints.text()).toBe("");
		hints.press();
		expect(suggested()).toBe("r07a r08a r09a");
		expect(hints.meld()).toBeNull();
		expect(hints.text()).toBe("Try red 7, 8, 9 as a run: 24 points.");
		expect(place).not.toHaveBeenCalled();
	});

	it("suggests a tile for a meld on the table", () => {
		draft.set(draftOf("k01a r08a", ["b11a k11a p11a", "r05a r06a r07a"]));
		hints.press();
		expect(suggested()).toBe("r08a");
		expect(hints.meld()).toBe(1);
		expect(hints.text()).toBe("Add red 8 to the red run.");
	});

	it("looks at the turn as it is now, and at the first 30", () => {
		draft.set(draftOf("r07a r08a r09a", [], false));
		hints.press();
		expect(hints.hint()).toBeNull();
		expect(hints.text()).toBe("Nothing to play. Draw a tile.");
	});

	it("goes after 8 seconds, also when nothing was found", () => {
		expect(HINT_SHOWN_MS).toBe(8000);
		for (const rack of ["r07a r08a r09a", "k01a"]) {
			draft.set(draftOf(rack));
			hints.press();
			vi.advanceTimersByTime(HINT_SHOWN_MS - 1);
			expect(hints.text()).not.toBe("");
			vi.advanceTimersByTime(1);
			expect(hints.hint()).toBeNull();
			expect(hints.text()).toBe("");
			// The wait began with the press, so it is over.
			expect(hints.coolingDown()).toBe(false);
		}
		expect(place).not.toHaveBeenCalled();
	});

	it("plays a new meld with the second press", () => {
		draft.set(draftOf("k01a r09a r07a r08a"));
		hints.press();
		expect(hints.coolingDown()).toBe(false);
		hints.press();
		expect(place).toHaveBeenCalledExactlyOnceWith(["r07a", "r08a", "r09a"], {
			kind: "newMeld",
		});
	});

	it("plays a tile for a meld with the second press", () => {
		draft.set(draftOf("k01a r08a", ["b11a k11a p11a", "r05a r06a r07a"]));
		hints.press();
		hints.press();
		expect(place).toHaveBeenCalledExactlyOnceWith(["r08a"], {
			kind: "meld",
			meld: 1,
			index: 3,
		});
	});

	it("doesn't play a hint that is gone, but shows it again", () => {
		draft.set(draftOf("r07a r08a r09a"));
		hints.press();
		vi.advanceTimersByTime(HINT_SHOWN_MS);
		hints.press();
		expect(place).not.toHaveBeenCalled();
		expect(suggested()).toBe("r07a r08a r09a");
	});

	it("waits 5 seconds after the press when a move cleared the hint", () => {
		draft.set(draftOf("r07a r08a r09a"));
		hints.press();
		vi.advanceTimersByTime(1000);
		draft.set(draftOf("r07a r08a r09a"));
		expect(hints.hint()).toBeNull();
		expect(hints.coolingDown()).toBe(true);
		vi.advanceTimersByTime(HINT_COOLDOWN_MS - 1001);
		hints.press();
		expect(suggested()).toBe("");
		vi.advanceTimersByTime(1);
		expect(hints.coolingDown()).toBe(false);
		hints.press();
		expect(suggested()).toBe("r07a r08a r09a");
		// The timer of the first hint would end now.
		vi.advanceTimersByTime(HINT_SHOWN_MS - 1);
		expect(suggested()).toBe("r07a r08a r09a");
		expect(place).not.toHaveBeenCalled();
	});

	it("waits as long as it says that there is nothing to play", () => {
		draft.set(draftOf("k01a"));
		hints.press();
		vi.advanceTimersByTime(HINT_COOLDOWN_MS);
		expect(hints.coolingDown()).toBe(true);
		hints.press();
		vi.advanceTimersByTime(HINT_SHOWN_MS - HINT_COOLDOWN_MS);
		expect(hints.text()).toBe("");
		expect(hints.coolingDown()).toBe(false);
	});

	it("goes with a move and with the end of my turn", () => {
		draft.set(draftOf("r07a r08a r09a"));
		hints.press();
		draft.update((now) => now && moveTile(now, "r07a", { kind: "newMeld" }));
		expect(hints.hint()).toBeNull();
		expect(hints.text()).toBe("");

		vi.advanceTimersByTime(HINT_COOLDOWN_MS);
		draft.set(draftOf("r07a r08a r09a"));
		hints.press();
		expect(hints.hint()).not.toBeNull();
		draft.set(null);
		expect(hints.hint()).toBeNull();
	});

	it("does nothing when it isn't my turn", () => {
		draft.set(null);
		hints.press();
		expect(hints.text()).toBe("");
		expect(hints.coolingDown()).toBe(false);
	});

	it("leaves no timers behind", () => {
		draft.set(draftOf("r07a r08a r09a"));
		hints.press();
		expect(vi.getTimerCount()).toBe(2);
		TestBed.resetTestingModule();
		expect(vi.getTimerCount()).toBe(0);
	});
});
