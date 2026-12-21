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
	let hints: HintService;

	beforeEach(() => {
		vi.useFakeTimers();
		TestBed.configureTestingModule({
			providers: [HintService, { provide: GameStore, useValue: { draft } }],
		});
		hints = TestBed.inject(HintService);
	});

	afterEach(() => vi.useRealTimers());

	const suggested = () => [...hints.tiles()].join(" ");

	it("suggests a meld from my rack, and says it", () => {
		draft.set(draftOf("k01a r09a r07a r08a"));
		expect(suggested()).toBe("");
		hints.show();
		expect(suggested()).toBe("r07a r08a r09a");
		expect(hints.meld()).toBeNull();
		expect(hints.message()).toBe("");
		expect(hints.announcement()).toBe("Hint: red 7, red 8, red 9");
	});

	it("suggests a tile for a meld on the table", () => {
		draft.set(draftOf("k01a r08a", ["b11a k11a p11a", "r05a r06a r07a"]));
		hints.show();
		expect(suggested()).toBe("r08a");
		expect(hints.meld()).toBe(1);
		expect(hints.announcement()).toBe("Hint: red 8 fits meld 2");
	});

	it("looks at the turn as it is now, and at the first 30", () => {
		draft.set(draftOf("r07a r08a r09a", [], false));
		hints.show();
		expect(hints.hint()).toBeNull();
		expect(hints.message()).toBe("No move found. Draw a tile.");
		expect(hints.announcement()).toBe("No move found. Draw a tile.");
	});

	it("goes after 3 seconds, also when nothing was found", () => {
		for (const rack of ["r07a r08a r09a", "k01a"]) {
			draft.set(draftOf(rack));
			hints.show();
			vi.advanceTimersByTime(HINT_SHOWN_MS - 1);
			expect(hints.announcement()).not.toBe("");
			vi.advanceTimersByTime(1);
			expect(hints.hint()).toBeNull();
			expect(hints.announcement()).toBe("");
			vi.advanceTimersByTime(HINT_COOLDOWN_MS);
		}
	});

	it("comes again only 5 seconds after the last press", () => {
		draft.set(draftOf("r07a r08a r09a"));
		hints.show();
		expect(hints.coolingDown()).toBe(true);
		vi.advanceTimersByTime(HINT_COOLDOWN_MS - 1);
		hints.show();
		expect(suggested()).toBe("");
		vi.advanceTimersByTime(1);
		expect(hints.coolingDown()).toBe(false);
		hints.show();
		expect(suggested()).toBe("r07a r08a r09a");
	});

	it("goes with a move and with the end of my turn, but the wait stays", () => {
		draft.set(draftOf("r07a r08a r09a"));
		hints.show();
		draft.update((now) => now && moveTile(now, "r07a", { kind: "newMeld" }));
		expect(hints.hint()).toBeNull();
		expect(hints.coolingDown()).toBe(true);

		vi.advanceTimersByTime(HINT_COOLDOWN_MS);
		draft.set(draftOf("r07a r08a r09a"));
		hints.show();
		expect(hints.hint()).not.toBeNull();
		draft.set(null);
		expect(hints.hint()).toBeNull();
	});

	it("does nothing when it isn't my turn", () => {
		draft.set(null);
		hints.show();
		expect(hints.message()).toBe("");
		expect(hints.coolingDown()).toBe(false);
	});

	it("leaves no timers behind", () => {
		draft.set(draftOf("r07a r08a r09a"));
		hints.show();
		expect(vi.getTimerCount()).toBe(2);
		TestBed.resetTestingModule();
		expect(vi.getTimerCount()).toBe(0);
	});
});
