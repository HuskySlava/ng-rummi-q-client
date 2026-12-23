import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { GameSocket } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { GameState, LobbyStatus, StateMessage } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { ConfettiCanvas } from "../../shared/confetti/confetti-canvas";
import { ANIMATOR } from "../../shared/motion/animator";
import { FRAMES } from "../../shared/motion/frames";
import { type MotionSetting, SettingsService } from "../../shared/services/settings.service";
import { AudioEngine } from "../../shared/sound/audio-engine";
import { FakeAnimator } from "../../shared/testing/fake-animator";
import { FakeAudioEngine } from "../../shared/testing/fake-audio-engine";
import { FakeConfettiCanvas } from "../../shared/testing/fake-confetti-canvas";
import { fakeDialog } from "../../shared/testing/fake-dialog";
import { FakeFrames } from "../../shared/testing/fake-frames";
import { FakeGameSocket, playingExample } from "../../shared/testing/fake-game-socket";
import { ThemeService } from "../../shared/theme/theme-service";
import { TOUCH_HOLD_MS } from "./drag/drag.service";
import { GamePage } from "./game-page";
import { GameStore, RACK_STORAGE } from "./game-store";

const ME = 1;
const ADA = 0;
const JUNO = 2;
const RUN = ["r05a", "r06a", "r07a"];
const GROUP = ["b11a", "k11a", "p11a"];
const RACK = ["r08a", "k01a", "b02a"];
const JUNO_DREW: GameState["last"] = { seat: JUNO, action: "draw", tiles: [] };

interface Options extends Partial<GameState> {
	rack?: string[];
	status?: LobbyStatus;
	counts?: [number, number, number];
	winner?: number;
}

/** The page through real components, with a fake layout, a fake animator and a fake engine. */
describe("GameSounds", () => {
	let example: StateMessage;
	let socket: FakeGameSocket;
	let animator: FakeAnimator;
	let engine: FakeAudioEngine;
	let fixture: ComponentFixture<GamePage>;
	let element: HTMLElement;
	let version: number;
	/** Places that a test chose itself. */
	let places: Map<Element, DOMRect>;
	const motion = signal<MotionSetting>("on");
	const sound = signal(true);

	beforeAll(async () => {
		example = await playingExample();
	});

	beforeEach(() => {
		fakeDialog();
		version = 0;
		places = new Map();
		motion.set("on");
		sound.set(true);
		animator = new FakeAnimator();
		engine = new FakeAudioEngine();
		engine.state = "running";
		socket = new FakeGameSocket();
		vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
			this: Element,
		) {
			return places.get(this) ?? layOut(this);
		});
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
		vi.restoreAllMocks();
		document.body.replaceChildren();
		document.documentElement.removeAttribute("data-motion");
	});

	/** Melds are at y 100, each 200 further, the rack is at y 400, and the top bar at y 0. */
	function layOut(one: Element): DOMRect {
		const at = (list: string) =>
			40 * [...(one.closest(list)?.querySelectorAll("rq-tile") ?? [])].indexOf(one);
		if (one.classList.contains("rq-flight")) {
			const { left, top, width, height } = (one as HTMLElement).style;
			return new DOMRect(...[left, top, width, height].map(parseFloat));
		}
		if (one.matches("rq-tile[data-motion-key]")) {
			const meld = one.closest("[data-meld]")?.getAttribute("data-meld");
			return meld
				? new DOMRect(200 * Number(meld) + at(".meld"), 100, 30, 40)
				: new DOMRect(at("app-tile-rack"), 400, 30, 40);
		}
		if (one.matches("[data-motion-place]")) {
			return new DOMRect(600, 0, 30, 40);
		}
		if (one.matches('[data-motion-zone="rack"]')) {
			return new DOMRect(0, 390, 600, 180);
		}
		if (one.matches("[data-motion-zone]")) {
			return new DOMRect(0, 0, 1000, 600);
		}
		return new DOMRect();
	}

	function state(options: Options = {}): StateMessage {
		const { rack = RACK, status = "playing", counts = [9, 3, 15], winner, ...game } = options;
		return {
			...example,
			version: ++version,
			lobby: { ...example.lobby, status },
			you: { seat: ME, rack, melded: true },
			seats: example.seats.map((one, index) => ({ ...one, tiles: counts[index] })),
			game: {
				...example.game!,
				table: [RUN, GROUP],
				turn_seat: ME,
				turn_ends_at: null,
				last: JUNO_DREW,
				...game,
			},
			result:
				winner === undefined
					? null
					: { winner_seat: winner, reason: "rack_empty", scores: [] },
		};
	}

	/** Opens the page in a running game. */
	async function open(options?: Options): Promise<void> {
		const storage = {
			getItem: () => null,
			setItem: () => undefined,
			removeItem: () => undefined,
		};
		TestBed.configureTestingModule({
			providers: [
				provideRouter([]),
				{ provide: ANIMATOR, useValue: animator },
				{ provide: ConfettiCanvas, useValue: new FakeConfettiCanvas() },
				{ provide: FRAMES, useValue: new FakeFrames().source },
				{ provide: AudioEngine, useValue: engine },
				{
					provide: SettingsService,
					useValue: { motion, sound, tileSize: signal("auto") },
				},
				{ provide: GameSocket, useValue: socket },
				{ provide: LobbyApi, useValue: { lobbyInfo: () => Promise.resolve() } },
				{ provide: SessionService, useValue: { forget: () => undefined } },
				{ provide: RACK_STORAGE, useValue: () => storage },
				{ provide: ThemeService, useValue: { theme: signal("system") } },
			],
		});
		socket.receive(state(options));
		fixture = TestBed.createComponent(GamePage);
		fixture.componentRef.setInput("code", example.lobby.code);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		await fixture.whenStable();
	}

	async function receive(options?: Options): Promise<void> {
		socket.receive(state(options));
		await fixture.whenStable();
	}

	async function click(selector: string, shiftKey = false): Promise<void> {
		const target =
			element.querySelector<HTMLElement>(selector) ?? expect.fail(`No ${selector}`);
		target.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey }));
		await fixture.whenStable();
	}

	/** Lets everything that moves come to its end. */
	async function land(): Promise<void> {
		while (animator.running.length > 0) {
			await animator.finishAll();
			await fixture.whenStable();
		}
	}

	/** What was heard since the last time. */
	function heard(): string[] {
		const names = engine.names;
		engine.played.length = 0;
		return names;
	}

	const tile = (id: string) => `[data-tile="${id}"]`;
	const UNDO = "app-turn-controls .btn:not(.main)";

	describe("a pick up", () => {
		beforeEach(() => open());

		it("is heard for a selected tile, and not when it is let go", async () => {
			await click(tile("r08a"));
			expect(heard()).toEqual(["pickup"]);
			await click(tile("k01a"), true);
			expect(heard()).toEqual(["pickup"]);
			await click(tile("k01a"));
			expect(heard()).toEqual([]);
		});

		it("is one sound for a whole meld", async () => {
			await click(".meld .line");
			expect(heard()).toEqual(["pickup"]);
		});

		it("is one sound for a finger that lifts and then selects", async () => {
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
			const target = element.querySelector<HTMLElement>(tile("r08a"))!;
			target.setPointerCapture = () => undefined;
			const init = { pointerType: "touch", isPrimary: true, bubbles: true };
			target.dispatchEvent(new PointerEvent("pointerdown", init));
			vi.advanceTimersByTime(TOUCH_HOLD_MS);
			TestBed.tick();
			expect(heard()).toEqual(["pickup"]);
			target.dispatchEvent(new PointerEvent("pointerup", init));
			await click(tile("r08a"));
			expect(element.querySelector(tile("r08a"))?.getAttribute("aria-pressed")).toBe("true");
			expect(heard()).toEqual([]);

			// The next time it is selected without a touch.
			await click(tile("r08a"));
			await click(tile("r08a"));
			expect(heard()).toEqual(["pickup"]);
		});
	});

	describe("a drop", () => {
		it("is heard when the tile lands, and not for tiles that make room", async () => {
			await open();
			await click(tile("r08a"));
			await click(tile("r07a"));
			expect(animator.travels.length).toBeGreaterThan(1);
			expect(heard()).toEqual(["pickup"]);
			await land();
			expect(heard()).toEqual(["drop"]);
		});

		it("is heard once for a split, and for every tile of a join", async () => {
			await open();
			const store = fixture.debugElement.injector.get(GameStore);
			store.split(0, 1);
			await fixture.whenStable();
			expect(heard()).toEqual([]);
			// Both tiles of the second part glide.
			expect(animator.travels.length).toBeGreaterThan(1);
			await land();
			expect(heard()).toEqual(["drop"]);
			store.place(["r06a", "r07a"], { kind: "meld", meld: 0, index: 1 });
			await fixture.whenStable();
			await land();
			expect(heard()).toEqual(["drop", "drop"]);
		});

		it("is heard in the rack, also when it isn't my turn", async () => {
			await open({ turn_seat: ADA });
			const store = fixture.debugElement.injector.get(GameStore);
			store.place(["r08a"], { kind: "rack", index: 3 });
			await fixture.whenStable();
			await land();
			expect(heard()).toEqual(["drop"]);
		});

		it("is heard once when a state comes while the tile flies", async () => {
			await open();
			await click(tile("r08a"));
			await click(tile("r07a"));
			await receive();
			await land();
			expect(heard()).toEqual(["pickup", "drop"]);
		});

		it("isn't heard again when the server says what I played", async () => {
			await open();
			await click(tile("r08a"));
			await click(tile("r07a"));
			await land();
			await click(".main");
			expect(heard()).toEqual(["pickup", "drop"]);
			await receive({
				rack: ["k01a", "b02a"],
				table: [[...RUN, "r08a"], GROUP],
				last: { seat: ME, action: "play", tiles: ["r08a"] },
				turn_seat: JUNO,
			});
			await land();
			expect(heard()).toEqual([]);
		});

		it("isn't heard for undo, also when the tile turns around in the air, or for a sort", async () => {
			await open();
			await click(tile("r08a"));
			await click(tile("r07a"));
			await land();
			heard();
			await click(UNDO);
			await land();
			expect(heard()).toEqual([]);

			await click(tile("r08a"));
			await click(tile("r07a"));
			await click(UNDO);
			await land();
			expect(heard()).toEqual(["pickup"]);

			await click('button[aria-label="Sort by colour"]');
			await land();
			expect(heard()).toEqual([]);
		});

		it("is heard at once with reduced motion", async () => {
			motion.set("off");
			await open();
			await click(tile("r08a"));
			await click(tile("r07a"));
			expect(heard()).toEqual(["pickup", "drop"]);
			await land();
			expect(heard()).toEqual([]);
		});
	});

	describe("a drag", () => {
		function pointer(type: string, clientX: number, clientY: number, on: EventTarget = window) {
			const init = { pointerType: "mouse", isPrimary: true, bubbles: true, buttons: 1 };
			on.dispatchEvent(new PointerEvent(type, { ...init, clientX, clientY }));
		}

		/** Lifts red 8 by its middle, and holds it over the place for a new meld. */
		async function lift(): Promise<void> {
			const target = element.querySelector<HTMLElement>(tile("r08a"))!;
			target.setPointerCapture = () => undefined;
			target.releasePointerCapture = () => undefined;
			places.set(target, new DOMRect(0, 400, 30, 40));
			places.set(element.querySelector(".new-meld")!, new DOMRect(700, 100, 100, 50));
			places.set(element.querySelector("app-game-table")!, new DOMRect(0, 50, 900, 300));
			pointer("pointerdown", 15, 420, target);
			pointer("pointermove", 720, 130);
			await fixture.whenStable();
		}

		beforeEach(() => open());

		it("is heard as it lifts and as it lands, not as the pointer lets go", async () => {
			await lift();
			expect(heard()).toEqual(["pickup"]);
			pointer("pointerup", 720, 130);
			await fixture.whenStable();
			expect(element.querySelector('[data-meld="2"]')).not.toBeNull();
			expect(heard()).toEqual([]);
			await land();
			expect(heard()).toEqual(["drop"]);
		});

		it("is silent when the tile flies back", async () => {
			await lift();
			heard();
			window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
			await fixture.whenStable();
			pointer("pointerup", 720, 130);
			await land();
			expect(heard()).toEqual([]);
		});
	});

	describe("the server", () => {
		const ADA_PLAYS: Options = {
			table: [["r04a", ...RUN, "r08b"], GROUP],
			last: { seat: ADA, action: "play", tiles: ["r08b", "r04a"] },
			counts: [7, 3, 15],
			turn_seat: JUNO,
		};

		it("is silent at first, also with a deal", async () => {
			await open({ table: [], last: null });
			expect(animator.travels.length).toBeGreaterThan(0);
			await land();
			expect(heard()).toEqual([]);
		});

		it("lets me hear each tile of another player as it lands", async () => {
			await open({ turn_seat: ADA });
			await receive(ADA_PLAYS);
			expect(heard()).toEqual([]);
			await land();
			expect(heard()).toEqual(["opponentPlay", "opponentPlay"]);
		});

		it("lets me hear each tile while they place it, and not again with the play", async () => {
			await open({ turn_seat: ADA });
			socket.arrange(ADA, [[...RUN, "r08b"], GROUP]);
			await fixture.whenStable();
			expect(heard()).toEqual([]);
			await land();
			expect(heard()).toEqual(["opponentPlay"]);
			socket.arrange(ADA, [["r04a", ...RUN, "r08b"], GROUP]);
			await fixture.whenStable();
			await land();
			expect(heard()).toEqual(["opponentPlay"]);
			await receive(ADA_PLAYS);
			await land();
			expect(heard()).toEqual([]);
		});

		it("is silent for a tile that they take back, also in the air", async () => {
			await open({ turn_seat: ADA });
			socket.arrange(ADA, [[...RUN, "r08b"], GROUP]);
			await fixture.whenStable();
			socket.arrange(ADA, [RUN, GROUP]);
			await fixture.whenStable();
			await land();
			expect(heard()).toEqual([]);
		});

		it("lets me hear a tile that I draw as it lands", async () => {
			await open();
			await receive({
				rack: [...RACK, "r01b"],
				last: { seat: ME, action: "timeout", tiles: [] },
				turn_seat: JUNO,
			});
			expect(heard()).toEqual([]);
			await land();
			expect(heard()).toEqual(["draw"]);
		});

		it("is silent for a pass, and when others draw", async () => {
			await open();
			await receive({ last: { seat: ME, action: "pass", tiles: [] }, turn_seat: JUNO });
			await receive({ counts: [9, 3, 16], turn_seat: ADA });
			await land();
			expect(heard()).toEqual([]);
		});

		it("says once that it is my turn", async () => {
			await open({ turn_seat: ADA });
			await receive({ turn_seat: ME });
			await receive({ turn_seat: ME });
			await land();
			expect(heard()).toEqual(["myTurn"]);
		});

		it.each([
			["win", ME],
			["lose", ADA],
		])("plays %s once at the end", async (name, winner) => {
			await open();
			await receive({ status: "finished", winner });
			await receive({ status: "finished", winner });
			await land();
			expect(heard()).toEqual([name]);
		});

		it("is silent for what happened while I was away", async () => {
			await open({ turn_seat: ADA });
			socket.status.set("reconnecting");
			await fixture.whenStable();
			await receive({ ...ADA_PLAYS, rack: [...RACK, "r01b"], turn_seat: ME });
			await land();
			expect(heard()).toEqual([]);
			await receive({ turn_seat: JUNO });
			await receive({ turn_seat: ME });
			expect(heard()).toEqual(["myTurn"]);

			socket.status.set("reconnecting");
			await fixture.whenStable();
			await receive({ status: "finished", winner: ADA });
			expect(heard()).toEqual([]);
		});
	});

	describe("a play that isn't valid", () => {
		it.each<MotionSetting>(["on", "off"])(
			"is one sound for all melds, with motion %s",
			async (setting) => {
				motion.set(setting);
				await open();
				for (const id of ["r08a", "k01a"]) {
					await click(tile(id));
					await click(".new-meld");
				}
				await land();
				heard();
				await click(".main");
				expect(socket.sent).toEqual([]);
				expect(heard()).toEqual(["invalid"]);
			},
		);

		it("is heard for every refusal of the server", async () => {
			await open();
			await click(tile("r08a"));
			await click(tile("r07a"));
			await land();
			heard();
			for (let i = 0; i < 2; i++) {
				await click(".main");
				socket.refuse("invalid_play", "A meld on the table is not valid.");
				await fixture.whenStable();
				expect(heard()).toEqual(["invalid"]);
			}
			socket.refuse("not_your_turn", "It is not your turn.");
			await fixture.whenStable();
			expect(heard()).toEqual([]);
		});
	});

	it("doesn't play anything again when the sound is turned on", async () => {
		await open({ turn_seat: ADA });
		sound.set(false);
		await receive({ turn_seat: ME });
		await click(tile("r08a"));
		sound.set(true);
		await fixture.whenStable();
		expect(heard()).toEqual([]);
	});

	describe("the clock", () => {
		const inSeconds = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

		beforeEach(() => {
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
			vi.setSystemTime("2030-01-01T12:00:00Z");
		});

		/** Lets seconds pass, and says how many ticks each of them had. */
		function pass(seconds: number): number[] {
			return Array.from({ length: seconds }, () => {
				vi.advanceTimersByTime(1000);
				TestBed.tick();
				return heard().filter((name) => name === "tick").length;
			});
		}

		it("ticks once in each of my last 5 seconds", async () => {
			await open({ turn_ends_at: inSeconds(7) });
			expect(heard()).toEqual([]);
			// 6, 5, 4, 3, 2, 1, 0 and after.
			expect(pass(9)).toEqual([0, 1, 1, 1, 1, 1, 0, 0, 0]);
		});

		it("doesn't tick twice when a state comes again", async () => {
			const turn_ends_at = inSeconds(5);
			await open({ turn_ends_at });
			expect(heard()).toEqual(["tick"]);
			await receive({ turn_ends_at });
			expect(heard()).toEqual([]);
			expect(pass(1)).toEqual([1]);
			await receive({ turn_ends_at });
			expect(heard()).toEqual([]);
		});

		it.each<[string, () => Options]>([
			[
				"in the turn of another player",
				() => ({ turn_ends_at: inSeconds(7), turn_seat: ADA }),
			],
			["without a timer", () => ({ turn_ends_at: null })],
			[
				"after the end",
				() => ({ turn_ends_at: inSeconds(7), status: "finished", winner: ME }),
			],
		])("doesn't tick %s", async (_, options) => {
			await open(options());
			expect(pass(8)).toEqual(Array(8).fill(0));
		});

		it("doesn't catch up after a sleep", async () => {
			await open({ turn_ends_at: inSeconds(30) });
			vi.setSystemTime(Date.now() + 27_000);
			vi.advanceTimersByTime(100);
			TestBed.tick();
			expect(heard()).toEqual(["tick"]);
			expect(pass(1)).toEqual([1]);
		});

		it("is silent without a connection", async () => {
			await open({ turn_ends_at: inSeconds(7) });
			socket.status.set("reconnecting");
			expect(pass(4)).toEqual([0, 0, 0, 0]);
			socket.status.set("open");
			expect(pass(1)).toEqual([1]);
			vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
			window.dispatchEvent(new Event("offline"));
			expect(pass(1)).toEqual([0]);
		});

		it("stops when I end my turn", async () => {
			await open({ turn_ends_at: inSeconds(6) });
			expect(pass(2)).toEqual([1, 1]);
			await receive({ turn_seat: JUNO, turn_ends_at: inSeconds(60) });
			expect(pass(5)).toEqual([0, 0, 0, 0, 0]);
		});
	});
});
