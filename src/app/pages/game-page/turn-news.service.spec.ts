import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { SocketError } from "../../shared/api/game-socket";
import type {
	ArrangingMessage,
	GameState,
	LastMove,
	StateMessage,
} from "../../shared/api/protocol";
import { T_BASE } from "../../shared/motion/motion-tokens";
import { finishedExample, playingExample } from "../../shared/testing/fake-game-socket";
import { ToastService } from "../../shared/ui/toast/toast.service";
import { RoomConnection } from "../room-shell/room-connection";
import { DragService } from "./drag/drag.service";
import { BANNER_MS, LINE_MS, TurnNews } from "./turn-news.service";
import { TurnTitle } from "./turn-title.service";

const ADA = 0;
const ME = 1;
const JUNO = 2;
const ADA_DREW: LastMove = { seat: ADA, action: "draw", tiles: [] };
const JUNO_PASSED: LastMove = { seat: JUNO, action: "pass", tiles: [] };
const MY_TIMEOUT: LastMove = { seat: ME, action: "timeout", tiles: [] };

describe("TurnNews", () => {
	let example: StateMessage;
	let finished: StateMessage;
	let news: TurnNews;
	let titles: string[];
	let show: ReturnType<typeof vi.fn<(text: string) => void>>;
	let cancel: ReturnType<typeof vi.fn<() => void>>;
	const state = signal<StateMessage | null>(null);
	const arranging = signal<ArrangingMessage | null>(null);
	const refusal = signal<SocketError | null>(null);
	const failure = signal<string | null>(null);

	beforeAll(async () => {
		example = await playingExample();
		finished = await finishedExample();
	});

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		state.set(null);
		arranging.set(null);
		refusal.set(null);
		failure.set(null);
		titles = [];
		show = vi.fn();
		cancel = vi.fn();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	function start(): void {
		TestBed.configureTestingModule({
			providers: [
				TurnNews,
				{ provide: RoomConnection, useValue: { state, arranging, refusal, failure } },
				{ provide: DragService, useValue: { cancel } },
				{ provide: ToastService, useValue: { show } },
				{
					provide: TurnTitle,
					useValue: {
						call: () => titles.push("call"),
						restore: () => titles.push("restore"),
					},
				},
			],
		});
		news = TestBed.inject(TurnNews);
		TestBed.tick();
	}

	function arrange(seat: number, ...table: string[][]): void {
		arranging.set({ type: "arranging", seat, table });
		TestBed.tick();
	}

	function receive(game: Partial<GameState>, rack = example.you.rack): void {
		arranging.set(null);
		state.set({
			...example,
			you: { ...example.you, rack },
			game: { ...example.game!, ...game },
		});
		TestBed.tick();
	}

	function pass(ms: number): void {
		vi.advanceTimersByTime(ms);
		TestBed.tick();
	}

	describe("the line", () => {
		beforeEach(() => {
			start();
			receive({ turn_seat: ADA });
		});

		it("says nothing about what was there before me", () => {
			expect(news.line()).toBeNull();
		});

		it("stays for 4 seconds, and another state doesn't bring it back", () => {
			receive({ last: ADA_DREW, turn_seat: JUNO });
			expect(news.line()?.text).toEqual([{ name: "Ada" }, " drew a tile"]);
			pass(LINE_MS - 1);
			receive({ last: { ...ADA_DREW }, turn_seat: JUNO });
			expect(news.line()?.text).toEqual([{ name: "Ada" }, " drew a tile"]);
			pass(1);
			expect(news.line()).toBeNull();
			receive({ last: { ...ADA_DREW }, turn_seat: JUNO });
			expect(news.line()).toBeNull();
		});

		it("gives a newer move the full time", () => {
			receive({ last: ADA_DREW, turn_seat: JUNO });
			pass(3000);
			receive({ last: JUNO_PASSED, turn_seat: ME });
			pass(LINE_MS - 1);
			expect(news.line()?.text).toEqual([{ name: "Bot Juno" }, " passed"]);
			pass(1);
			expect(news.line()).toBeNull();
		});

		it("goes with my own move, and with a new game", () => {
			receive({ last: ADA_DREW });
			receive({ last: { seat: ME, action: "draw", tiles: [] } });
			expect(news.line()).toBeNull();
			receive({ last: ADA_DREW });
			receive({ last: null });
			expect(news.line()).toBeNull();
		});
	});

	describe("the line while someone moves tiles", () => {
		const MOVING = [{ name: "Bot Juno" }, " is moving tiles"];

		beforeEach(() => {
			start();
			receive({ turn_seat: ADA });
			receive({ last: ADA_DREW, turn_seat: JUNO });
		});

		it("takes the place of the last news, and stays the same for every step", () => {
			arrange(JUNO, ["r01a"]);
			const first = news.line();
			expect(first?.text).toEqual(MOVING);
			pass(2 * LINE_MS);
			arrange(JUNO, ["r01a", "r02a"]);
			expect(news.line()?.text).toEqual(MOVING);
			expect(news.line()?.id).toBe(first?.id);
		});

		it("ends with the state, and then the finished move has its full time", () => {
			arrange(JUNO, ["r01a"]);
			receive({ last: { seat: JUNO, action: "play", tiles: ["r01a"] }, turn_seat: ME });
			expect(news.line()?.text).toEqual([{ name: "Bot Juno" }, " played 1 tile"]);
			pass(LINE_MS - 1);
			expect(news.line()).not.toBeNull();
			pass(1);
			expect(news.line()).toBeNull();
		});

		it("doesn't bring the old news back when a state comes in the same turn", () => {
			arrange(JUNO, ["r01a"]);
			receive({ last: { ...ADA_DREW }, turn_seat: JUNO });
			expect(news.line()).toBeNull();
		});
	});

	describe("the banner", () => {
		it("comes once for each turn of mine, and for nobody else's", () => {
			start();
			const seen = new Set<object>();
			const turns = [
				{ turn_seat: ADA },
				{ turn_seat: ME, last: ADA_DREW },
				{ turn_seat: ME, last: ADA_DREW },
				{ turn_seat: JUNO, last: null },
				{ turn_seat: ADA, last: JUNO_PASSED },
				{ turn_seat: ME, last: ADA_DREW },
			];
			const shown = turns.map((turn) => {
				receive(turn);
				const banner = news.banner();
				if (banner) {
					seen.add(banner);
				}
				return banner !== null;
			});
			expect(shown).toEqual([false, true, true, false, false, true]);
			expect(seen.size).toBe(2);
		});

		it("shows for 1.2 seconds when I open the page on my turn", () => {
			expect(BANNER_MS - T_BASE).toBe(1200);
			start();
			receive({});
			expect(news.banner()).not.toBeNull();
			pass(BANNER_MS - 1);
			receive({});
			expect(news.banner()).not.toBeNull();
			pass(1);
			expect(news.banner()).toBeNull();
			receive({});
			expect(news.banner()).toBeNull();
		});

		it("goes early with my turn, also at the end", () => {
			start();
			for (const over of [() => receive({ turn_seat: JUNO }), () => state.set(finished)]) {
				receive({ turn_seat: ADA });
				receive({ turn_seat: ME });
				expect(news.banner()).not.toBeNull();
				over();
				TestBed.tick();
				expect(news.banner()).toBeNull();
			}
		});

		it("comes with the title, which my turn takes along", () => {
			start();
			receive({ turn_seat: ADA });
			titles = [];
			receive({ turn_seat: ME });
			receive({ turn_seat: ME });
			expect(titles).toEqual(["call"]);
			receive({ turn_seat: JUNO });
			expect(titles).toEqual(["call", "restore"]);
		});

		it("goes when the connection is given up", () => {
			start();
			receive({});
			failure.set("The connection was lost.");
			TestBed.tick();
			expect(news.banner()).toBeNull();
			expect(titles.at(-1)).toBe("restore");
		});
	});

	describe("my timeout", () => {
		it("is a toast, once, and ends a drag", () => {
			start();
			receive({});
			expect(cancel).not.toHaveBeenCalled();
			const rack = [...example.you.rack, "p01a"];
			receive({ last: MY_TIMEOUT, pool: 61, turn_seat: JUNO }, rack);
			receive({ last: MY_TIMEOUT, pool: 61, turn_seat: JUNO }, rack);
			// The announcer says it, with the name of the tile.
			expect(show).toHaveBeenCalledExactlyOnceWith("Time ran out. You drew a tile.", {
				silent: true,
			});
			expect(cancel).toHaveBeenCalledTimes(1);
			expect(news.line()).toBeNull();
		});

		it("says that I passed when the pool is empty", () => {
			start();
			receive({ pool: 0 });
			receive({ pool: 0, last: MY_TIMEOUT, turn_seat: JUNO });
			expect(show).toHaveBeenCalledExactlyOnceWith("Time ran out. You passed.", {
				silent: true,
			});
		});

		it("is old when it was there before me", () => {
			start();
			receive({ last: MY_TIMEOUT, turn_seat: JUNO });
			expect(show).not.toHaveBeenCalled();
		});
	});

	it("shows every refusal, but none from before", () => {
		const error = { code: "invalid_play", message: "Not valid." } as const;
		refusal.set({ error, count: 1 });
		start();
		expect(show).not.toHaveBeenCalled();
		for (const count of [2, 3]) {
			refusal.set({ error, count });
			TestBed.tick();
		}
		expect(show.mock.calls).toEqual([["Not valid."], ["Not valid."]]);
	});

	it("leaves no timer behind", () => {
		start();
		receive({ turn_seat: ADA });
		receive({ last: ADA_DREW, turn_seat: ME });
		expect(vi.getTimerCount()).toBe(2);
		TestBed.resetTestingModule();
		expect(vi.getTimerCount()).toBe(0);
	});
});
