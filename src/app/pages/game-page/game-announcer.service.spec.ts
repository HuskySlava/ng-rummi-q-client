import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { type Draft, moveTile, splitMeld, startDraft, type Table } from "../../game/draft";
import type { ArrangingMessage, StateMessage } from "../../shared/api/protocol";
import { finishedExample, playingExample } from "../../shared/testing/fake-game-socket";
import { FakeWait } from "../../shared/testing/fake-wait";
import { RoomConnection } from "../room-shell/room-connection";
import { ConnectionNotice } from "./connection-banner/connection-notice.service";
import { GameAnnouncer } from "./game-announcer.service";
import { GameStore, type LatestMove } from "./game-store";
import { HintService } from "./hint.service";

describe("GameAnnouncer", () => {
	let playing: StateMessage;
	let finished: StateMessage;
	let speech: FakeWait;
	let announcer: GameAnnouncer;

	const state = signal<StateMessage | null>(null);
	const arranging = signal<ArrangingMessage | null>(null);
	const online = signal(true);
	const draft = signal<Draft | null>(null);
	const moved = signal<LatestMove | null>(null);
	const table = signal<Table>([]);
	const meldProblems = signal<ReadonlyMap<number, string>>(new Map());
	const notice = signal<string | null>(null);
	const hint = signal("");

	beforeAll(async () => {
		playing = await playingExample();
		finished = await finishedExample();
	});

	beforeEach(() => {
		state.set(null);
		arranging.set(null);
		online.set(true);
		draft.set(null);
		moved.set(null);
		table.set([]);
		meldProblems.set(new Map());
		notice.set(null);
		hint.set("");
		speech = new FakeWait();
		TestBed.configureTestingModule({
			providers: [
				GameAnnouncer,
				{ provide: RoomConnection, useValue: { state, arranging, online } },
				{ provide: GameStore, useValue: { draft, moved, table, meldProblems } },
				{ provide: ConnectionNotice, useValue: { text: notice } },
				{ provide: HintService, useValue: { text: hint } },
				speech.provider,
			],
		});
		speech.listen();
		announcer = TestBed.inject(GameAnnouncer);
		TestBed.tick();
	});

	/** Someone moves tiles. Returns what is said. */
	function arrange(seat: number, ...table: string[][]): string {
		arranging.set({ type: "arranging", seat, table });
		TestBed.tick();
		return speech.heard();
	}

	function receive(next: StateMessage): string {
		arranging.set(null);
		state.set(next);
		TestBed.tick();
		return speech.heard();
	}

	const adaPlays = (version: number): StateMessage => ({
		...playing,
		version,
		game: { ...playing.game!, turn_seat: 0 },
	});

	it("says whose turn it is, and each turn after it", () => {
		expect(receive(adaPlays(1))).toBe("Ada's turn.");
		const last = { seat: 0, action: "draw", tiles: [] } as const;
		const mine = { ...playing, version: 2, game: { ...playing.game!, last } };
		expect(receive(mine)).toBe("Ada drew a tile. Your turn.");
		expect(receive({ ...mine, version: 3 })).toBe("");
	});

	it("says once in each turn that someone is moving tiles, and then their move as always", () => {
		receive(adaPlays(1));
		expect(arrange(0, ["r01a"])).toBe("Ada is moving tiles");
		expect(arrange(0, ["r01a", "r02a"])).toBe("");
		// Someone else lost the connection.
		expect(receive(adaPlays(2))).toBe("");
		expect(arrange(0, ["r01a", "r02a"])).toBe("");

		const played = { seat: 0, action: "play", tiles: ["r10a"] } as const;
		const juno = { ...playing.game!, turn_seat: 2, last: played };
		expect(receive({ ...playing, version: 3, game: juno })).toBe(
			"Ada played red 10. Bot Juno's turn.",
		);
		expect(arrange(2, ["r01a"])).toBe("Bot Juno is moving tiles");

		// Both others passed in between, and it is Juno's turn again.
		const last = { seat: 1, action: "pass", tiles: [] } as const;
		receive({ ...playing, version: 9, game: { ...juno, last } });
		expect(arrange(2, ["r01a"])).toBe("Bot Juno is moving tiles");
	});

	it("says whose turn it is before that they move tiles", () => {
		state.set(adaPlays(1));
		expect(arrange(0, ["r01a"])).toBe("Ada's turn. Ada is moving tiles");
	});

	it("doesn't tell old moves after a reconnect", () => {
		receive(adaPlays(1));
		online.set(false);
		TestBed.tick();
		online.set(true);
		expect(receive({ ...playing, version: 9 })).toBe("Your turn.");
	});

	it("keeps the end until the result is open, and says it once", () => {
		receive(playing);
		expect(receive(finished)).toBe("");
		announcer.resultOpened();
		expect(speech.heard()).toBe("You played red 10. You win.");
		announcer.resultOpened();
		expect(receive({ ...finished, version: 98 })).toBe("");
		expect(receive({ ...playing, version: 99 })).toBe("Your turn.");
		expect(receive({ ...finished, version: 100 })).toBe("");
		announcer.resultOpened();
		expect(speech.heard()).toContain("You win.");
	});

	it("says where my tile went, but not for another order of my rack", () => {
		const start = startDraft({
			you: { rack: ["r08a", "k01a"], melded: true },
			game: { table: [["r05a", "r06a", "r07a"]] },
		});
		draft.set(start);
		TestBed.tick();
		draft.set(moveTile(start, "r08a", { kind: "meld", meld: 0, index: 3 }));
		moved.set({ tile: "r08a" });
		TestBed.tick();
		expect(speech.heard()).toBe("Dropped in meld 1, position 4.");
		moved.set({ tile: "k01a" });
		TestBed.tick();
		expect(speech.heard()).toBe("");
	});

	it.each([
		[3, "Split. Meld 1, run, red 3 to 5, valid. Meld 2, run, red 6 to 8, valid."],
		[1, "Split. Meld 1, red 3. Meld 2, run, red 4 to 8, valid."],
	])("says both melds after a split at %i", (index, expected) => {
		const start = startDraft({
			you: { rack: ["k01a"], melded: true },
			game: { table: [["r03a", "r04a", "r05a", "r06a", "r07a", "r08a"], ["b01a"]] },
		});
		draft.set(start);
		TestBed.tick();
		draft.set(splitMeld(start, 0, index));
		moved.set({ tile: start.melds[0][index], split: 0 });
		TestBed.tick();
		expect(speech.heard()).toBe(expected);
	});

	it("says why the turn can't end", () => {
		table.set([["r05a", "r06a"], [], ["r07a", "r08a", "r09a"]]);
		meldProblems.set(
			new Map([
				[0, "This meld needs 3 tiles."],
				[2, "Play your first meld without changing the table."],
			]),
		);
		const first = "Meld 1 is not valid: this meld needs 3 tiles.";
		const second = "Meld 2 is not valid: play your first meld without changing the table.";
		announcer.refuseEnd("Move a tile first.");
		expect(speech.heard()).toBe(`${first} ${second}`);
		announcer.sayProblem(2);
		expect(speech.heard()).toBe(second);
		announcer.sayProblem(1);
		expect(speech.heard()).toBe("");
		meldProblems.set(new Map());
		announcer.refuseEnd("Move a tile first.");
		expect(speech.heard()).toBe("Move a tile first.");
	});

	it("says hints, and news of the connection", () => {
		hint.set("Add red 8 to the red run.");
		TestBed.tick();
		expect(speech.heard()).toBe("Add red 8 to the red run.");
		notice.set("Reconnecting…");
		TestBed.tick();
		expect(speech.heard()).toBe("Reconnecting…");
	});
});
