import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { GameSocket } from "../../../shared/api/game-socket";
import { LobbyApi } from "../../../shared/api/lobby-api";
import type { GameState, LobbyStatus, StateMessage } from "../../../shared/api/protocol";
import { SessionService } from "../../../shared/api/session.service";
import { ANIMATOR } from "../../../shared/motion/animator";
import { EASE, EASE_SPRING, T_BASE, T_FAST, T_SLOW } from "../../../shared/motion/motion-tokens";
import { type MotionSetting, SettingsService } from "../../../shared/services/settings.service";
import { type FakeAnimation, FakeAnimator } from "../../../shared/testing/fake-animator";
import { fakeDialog } from "../../../shared/testing/fake-dialog";
import { FakeGameSocket, playingExample } from "../../../shared/testing/fake-game-socket";
import { readText } from "../../../shared/testing/files";
import { ThemeService } from "../../../shared/theme/theme-service";
import { GamePage } from "../game-page";
import { RACK_STORAGE } from "../game-store";

const ME = 1;
const ADA = 0;
const JUNO = 2;
const RUN = ["r05a", "r06a", "r07a"];
const GROUP = ["b11a", "k11a", "p11a"];
const RACK = ["r08a", "k01a", "b02a"];
const JUNO_DREW: GameState["last"] = { seat: JUNO, action: "draw", tiles: [] };

/** The page through real components, with a fake layout and a fake animator. */
describe("GameMotion", () => {
	let example: StateMessage;
	let socket: FakeGameSocket;
	let animator: FakeAnimator;
	let fixture: ComponentFixture<GamePage>;
	let element: HTMLElement;
	let version: number;
	/** Where copies are seen that are on their way. */
	let seen: Map<Element, DOMRect>;
	const setting = signal<MotionSetting>("on");

	beforeAll(async () => {
		example = await playingExample();
	});

	beforeEach(() => {
		fakeDialog();
		version = 0;
		seen = new Map();
		setting.set("on");
		animator = new FakeAnimator();
		socket = new FakeGameSocket();
		vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
			this: Element,
		) {
			return seen.get(this) ?? layOut(this);
		});
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
		document.body.replaceChildren();
		document.documentElement.removeAttribute("data-motion");
	});

	/**
	 * Tiles are 30 by 40. The table's melds are at y 100, each 200 further, and the rack at y 400.
	 * The pills are at y 0, each 100 further, and the pool is at x 600. The shelf begins at y 384.
	 */
	function layOut(one: Element): DOMRect {
		const at = (list: string, tile: string) =>
			[...(one.closest(list)?.querySelectorAll(tile) ?? [])].indexOf(one);
		if (one.classList.contains("rq-flight")) {
			const { left, top, width, height } = (one as HTMLElement).style;
			return new DOMRect(...[left, top, width, height].map(parseFloat));
		}
		if (one.classList.contains("rq-turn-marker")) {
			const pill = one.closest("[data-motion-place]") ?? expect.fail("No pill");
			return new DOMRect(layOut(pill).x + 40, 38, 20, 4);
		}
		if (one.classList.contains("backing")) {
			return new DOMRect(0, one.classList.contains("lifted") ? 380 : 384, 900, 200);
		}
		switch (one.getAttribute("data-motion-zone")) {
			case "bar":
				return new DOMRect(0, 0, 900, 45);
			case "table":
				return new DOMRect(0, 50, 900, 300);
			case "shelf":
				return new DOMRect(0, 384, 900, 200);
			case "rack":
				return new DOMRect(0, 390, 600, 180);
		}
		if (one.matches("rq-tile[data-motion-key]")) {
			const meld = one.closest("[data-meld]");
			return meld
				? new DOMRect(
						200 * Number(meld.getAttribute("data-meld")) + 40 * at(".meld", "rq-tile"),
						100,
						30,
						40,
					)
				: new DOMRect(40 * at("app-tile-rack", "rq-tile"), 400, 30, 40);
		}
		const place = one.getAttribute("data-motion-place");
		if (place === "pool") {
			return new DOMRect(600, 0, 30, 40);
		}
		if (place) {
			return new DOMRect(100 * Number(place.replace("seat-", "")), 0, 100, 40);
		}
		return new DOMRect(0, 0, 0, 0);
	}

	interface Options extends Partial<GameState> {
		rack?: string[];
		status?: LobbyStatus;
		/** The tile counts of Ada, me and Juno. `null` is a hidden one. */
		counts?: [number | null, number, number | null];
	}

	function state(options: Options = {}): StateMessage {
		const { rack = RACK, status = "playing", counts = [9, 3, 15], ...game } = options;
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
				last: JUNO_DREW,
				...game,
			},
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
				{
					provide: SettingsService,
					useValue: { motion: setting, sound: signal(false), tileSize: signal("auto") },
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

	async function click(selector: string): Promise<void> {
		const target =
			element.querySelector<HTMLElement>(selector) ?? expect.fail(`No ${selector}`);
		target.click();
		await fixture.whenStable();
	}

	const tile = (id: string) => `[data-tile="${id}"]`;
	const button = (label: string) => `button[aria-label="${label}"]`;
	const UNDO = "app-turn-controls .btn:not(.main)";

	/** What was asked, in words: which element, from where, and how. */
	interface Asked {
		readonly key: string;
		readonly from: string;
		readonly delay?: number;
		readonly duration?: number;
		readonly easing?: string;
	}

	function asked(one: FakeAnimation, key: string): Asked {
		const from = String(one.frames[0]["transform"]).replace(/[^\d ,.-]/g, "");
		const { delay, duration, easing } = one.options;
		return { key, from, delay, duration: Number(duration), easing };
	}

	const keyOf = (one: Element) => one.getAttribute("data-motion-key");

	/** The flights, each with the element that is hidden for it. */
	const flights = (face?: "back") =>
		animator.all.flatMap((one, index) => {
			const isFlight = one.element.classList.contains("rq-flight");
			const hidden = animator.all[index + 1];
			const key = hidden?.options.fill === "both" ? keyOf(hidden.element) : null;
			const isBack = one.element.classList.contains("rq-tile-back");
			return isFlight && key !== null && isBack === (face === "back")
				? [asked(one, key)]
				: [];
		});

	/** What moves on its own, without a copy. */
	const moves = () =>
		animator.travels.flatMap((one) => {
			const key = keyOf(one.element);
			return key === null ? [] : [asked(one, key)];
		});

	/** What only fades in. */
	const fades = () =>
		animator.all.flatMap((one) =>
			one.frames.length === 1 ? [[keyOf(one.element), one.options.duration]] : [],
		);

	const glowing = () =>
		[...element.querySelectorAll("rq-tile.state-played")].map((one) => keyOf(one));

	async function expectClean(): Promise<void> {
		while (animator.running.length > 0) {
			await animator.finishAll();
			await fixture.whenStable();
		}
		expect(document.querySelector(".rq-flights")).toBeNull();
		expect(element.querySelector("[data-motion-key][style], .meld[style]")).toBeNull();
	}

	const SETTLE = { delay: 0, duration: T_BASE, easing: EASE };

	it("shows nothing when a running game opens", async () => {
		await open();
		expect(animator.all).toEqual([]);
		await receive();
		expect(animator.all).toEqual([]);
	});

	describe("my moves", () => {
		beforeEach(() => open());

		it("fly from the rack to the table, and the rest moves up", async () => {
			await click(tile("r08a"));
			await click(tile("r07a"));
			expect(flights()).toEqual([{ key: "r08a", from: "-120, 300", ...SETTLE }]);
			expect(moves()).toEqual([
				{ key: "k01a", from: "40, 0", ...SETTLE },
				{ key: "b02a", from: "40, 0", ...SETTLE },
			]);
			// Only what others play glows.
			expect(glowing()).toEqual([]);
			await expectClean();
		});

		it("fly back with undo", async () => {
			await click(tile("r08a"));
			await click(tile("r07a"));
			await expectClean();
			animator.clear();
			await click(UNDO);
			expect(flights()).toEqual([{ key: "r08a", from: "120, -300", ...SETTLE }]);
			expect(moves().map((one) => one.key)).toEqual(["k01a", "b02a"]);
			await expectClean();
		});

		it("fly back with reset", async () => {
			for (const id of ["r08a", "k01a"]) {
				await click(tile(id));
				await click(".new-meld");
			}
			await expectClean();
			animator.clear();
			await click(button("Menu"));
			const reset = [...element.querySelectorAll("button")].find(
				(one) => one.textContent?.trim() === "Reset",
			);
			reset?.click();
			await fixture.whenStable();
			expect(flights().map((one) => one.key)).toEqual(["r08a", "k01a"]);
			await expectClean();
		});

		it("sort the rack one after the other, in the new order", async () => {
			await click(button("Sort by colour"));
			expect(moves()).toEqual([
				{ ...SETTLE, key: "b02a", from: "40, 0", delay: 15 },
				{ ...SETTLE, key: "k01a", from: "-40, 0", delay: 30 },
			]);
			await expectClean();
		});

		it("don't wait for each other: a tile turns around from where it is", async () => {
			await click(tile("r08a"));
			await click(tile("r07a"));
			const copy = document.querySelector(".rq-flight")!;
			seen.set(copy, new DOMRect(60, 250, 30, 40));
			animator.clear();
			await click(UNDO);
			expect(copy.isConnected).toBe(false);
			expect(flights()).toEqual([{ key: "r08a", from: "60, -150", ...SETTLE }]);
			await expectClean();
		});
	});

	describe("a drag", () => {
		beforeEach(() => open());

		function pointer(type: string, clientX: number, clientY: number, on: EventTarget = window) {
			const init = { pointerType: "mouse", isPrimary: true, bubbles: true, buttons: 1 };
			on.dispatchEvent(new PointerEvent(type, { ...init, clientX, clientY }));
		}

		/** Lifts red 8, the first tile in the rack, by its middle. */
		async function lift(x: number, y: number): Promise<void> {
			const target = element.querySelector(tile("r08a")) as HTMLElement;
			target.setPointerCapture = () => undefined;
			target.releasePointerCapture = () => undefined;
			seen.set(target, new DOMRect(0, 400, 30, 40));
			seen.set(element.querySelector(".new-meld")!, new DOMRect(700, 100, 100, 50));
			seen.set(element.querySelector("app-game-table")!, new DOMRect(0, 50, 900, 300));
			pointer("pointerdown", 15, 420, target);
			pointer("pointermove", x, y);
			await fixture.whenStable();
			expect(element.querySelector("rq-drag-layer rq-tile")).not.toBeNull();
			expect(element.classList).toContain("rq-dragging");
		}

		it("settles from the pointer with a spring, and the rest without", async () => {
			await lift(720, 130);
			animator.clear();
			pointer("pointerup", 720, 130);
			await fixture.whenStable();
			// The copy at the pointer goes as the flight starts.
			expect(element.querySelector("rq-drag-layer rq-tile")).toBeNull();
			expect(element.classList).not.toContain("rq-dragging");
			// Held in its middle, it was at 705, 110. Its new place is 400, 100.
			expect(flights()).toEqual([
				{ key: "r08a", from: "305, 10", ...SETTLE, easing: EASE_SPRING },
			]);
			expect(moves()).toContainEqual({ key: "k01a", from: "40, 0", ...SETTLE });
			await expectClean();
		});

		it("flies back from the pointer when it is cancelled", async () => {
			await lift(500, 200);
			animator.clear();
			window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
			await fixture.whenStable();
			expect(flights()).toEqual([{ key: "r08a", from: "485, -220", ...SETTLE }]);
			expect(moves()).toEqual([]);
			pointer("pointerup", 500, 200);
			await expectClean();
		});
	});

	describe("the server", () => {
		const RACK_14 = Array.from(
			{ length: 14 },
			(_, i) => `${i < 7 ? "r" : "b"}0${(i % 7) + 1}a`,
		);
		const NEW_GAME = { rack: RACK_14, table: [], last: null };

		it("deals from the pool, 40 ms apart and face down", async () => {
			await open(NEW_GAME);
			expect(flights()).toEqual([]);
			const dealt = flights("back");
			expect(dealt.map((one) => one.key)).toEqual(RACK_14);
			expect(dealt.map((one) => one.delay)).toEqual(RACK_14.map((_, i) => i * 40));
			expect(dealt.at(-1)?.delay).toBe(520);
			expect(dealt[0]).toEqual({
				key: RACK_14[0],
				from: "600, -400",
				delay: 0,
				duration: T_SLOW,
				easing: EASE,
			});
			await expectClean();
		});

		it("deals once, and a small message doesn't disturb it", async () => {
			await open(NEW_GAME);
			const count = animator.all.length;
			await receive(NEW_GAME);
			expect(animator.all.length).toBe(count);
			expect(animator.running.length).toBe(count);
		});

		it("lets me sort during the deal", async () => {
			const rack = ["b05a", "r01a"];
			await open({ ...NEW_GAME, rack });
			const [first] = document.querySelectorAll(".rq-flight");
			seen.set(first, new DOMRect(300, 200, 30, 40));
			animator.clear();
			await click(button("Sort by colour"));
			expect(flights("back")).toEqual([
				{ ...SETTLE, key: "r01a", from: "40, 0", delay: 0 },
				{ ...SETTLE, key: "b05a", from: "260, -200", delay: 15 },
			]);
			await expectClean();
		});

		it("deals again for a rematch", async () => {
			await open({ status: "finished", rack: [] });
			await receive(NEW_GAME);
			expect(flights("back").length).toBe(14);
			await expectClean();
		});

		it("deals the whole rack of a rematch once, also tiles that I had before", async () => {
			await open({ rack: RACK_14.slice(0, 3) });
			await receive({ rack: RACK_14.slice(0, 3), status: "finished" });
			animator.clear();
			await receive(NEW_GAME);
			await receive(NEW_GAME);
			expect(flights("back").map((one) => one.key)).toEqual(RACK_14);
			await expectClean();
		});

		it("gives me a tile from the pool, at the end of my rack", async () => {
			await open();
			await receive({ rack: ["r01b", ...RACK], turn_seat: JUNO });
			expect(flights("back")).toEqual([
				{ key: "r01b", from: "480, -400", delay: 0, duration: T_SLOW, easing: EASE },
			]);
			await expectClean();
		});

		it("lets the tiles of another player fly from their pill, and glow when they land", async () => {
			await open({ turn_seat: ADA });
			animator.clear();
			await receive({
				table: [["r04a", ...RUN, "r08b"], GROUP],
				last: { seat: ADA, action: "play", tiles: ["r08b", "r04a"] },
				counts: [7, 3, 15],
				turn_seat: JUNO,
			});
			// Ada's pill is at 0 to 100, so a tile in its middle is at 35.
			const slow = { duration: T_SLOW, easing: EASE };
			expect(flights()).toEqual([
				{ key: "r04a", from: "35, -100", delay: 60, ...slow },
				{ key: "r08b", from: "-125, -100", delay: 0, ...slow },
			]);
			expect(moves().filter((one) => RUN.includes(one.key))).toEqual(
				RUN.map((key) => ({ key, from: "-40, 0", ...SETTLE })),
			);
			expect(glowing()).toEqual([]);

			const last = [...document.querySelectorAll(".rq-flight")].at(-1);
			animator.all.find((one) => one.element === last)?.finish();
			await Promise.resolve();
			await fixture.whenStable();
			expect(glowing()).toEqual(["r08b"]);
			await expectClean();
			expect(glowing()).toEqual(["r04a", "r08b"]);
		});

		describe("the glow of the last move", () => {
			const PLAYED: Options = {
				table: [[...RUN, "r08b"], GROUP],
				last: { seat: ADA, action: "play", tiles: ["r08b"] },
				counts: [8, 3, 15],
			};

			/** Ada plays a tile, and then it is my turn. */
			async function play(): Promise<void> {
				await open({ turn_seat: ADA });
				await receive(PLAYED);
			}

			it("stays while nobody moves, also when I sort", async () => {
				await play();
				await expectClean();
				expect(glowing()).toEqual(["r08b"]);
				await receive(PLAYED);
				await click(button("Sort by colour"));
				await expectClean();
				expect(glowing()).toEqual(["r08b"]);
			});

			it("ends when I move a tile", async () => {
				await play();
				await expectClean();
				await click(tile("k01a"));
				expect(glowing()).toEqual(["r08b"]);
				await click(".new-meld");
				expect(glowing()).toEqual([]);
				await expectClean();
				expect(glowing()).toEqual([]);
			});

			it("ends with the next move", async () => {
				await open({ turn_seat: ADA });
				await receive({ ...PLAYED, turn_seat: JUNO });
				await expectClean();
				expect(glowing()).toEqual(["r08b"]);
				await receive({ ...PLAYED, last: JUNO_DREW, counts: [8, 3, 16] });
				expect(glowing()).toEqual([]);
				await expectClean();
			});

			it("doesn't begin when I moved before the tile landed", async () => {
				await play();
				await click(tile("k01a"));
				await click(".new-meld");
				await expectClean();
				expect(glowing()).toEqual([]);
			});
		});

		it("counts a tile that I draw when it is in my rack", async () => {
			await open();
			animator.clear();
			await receive({ rack: [...RACK, "r01b"], counts: [9, 4, 15], turn_seat: JUNO });
			const rolls = animator.all.filter((one) => one.element.closest("rq-rolling-count"));
			expect(rolls.map((one) => [one.element.textContent, one.options.delay])).toEqual([
				["3", T_SLOW],
				["4", T_SLOW],
			]);
			await expectClean();
		});

		it("lets a hidden tile fly to a player who draws, and then counts it", async () => {
			await open({ turn_seat: ADA });
			animator.clear();
			await receive({
				last: { seat: ADA, action: "draw", tiles: [] },
				counts: [10, 3, 15],
				turn_seat: JUNO,
			});
			const [fly] = animator.all;
			expect(fly.element.classList).toContain("rq-tile-back");
			expect(fly.frames[0]).toEqual({ transform: "translate(565px, 0px)", opacity: 1 });
			expect(fly.options.duration).toBe(T_SLOW);
			const rolls = animator.all.filter((one) => one.element.closest("rq-rolling-count"));
			expect(rolls.map((one) => [one.element.textContent, one.options.delay])).toEqual([
				["9", T_SLOW],
				["10", T_SLOW],
			]);
			await expectClean();
		});

		it("lets it fly from the right to the left in the one row of a phone", async () => {
			await open({ turn_seat: JUNO });
			const place = (name: string) =>
				element.querySelector(`[data-motion-place="${name}"]`) ?? expect.fail(`No ${name}`);
			seen.set(place(`seat-${JUNO}`), new DOMRect(122, 4, 66, 44));
			seen.set(place("pool"), new DOMRect(252, 8, 60, 36));
			animator.clear();
			await receive({ last: JUNO_DREW, counts: [9, 3, 16], turn_seat: ADA });
			const [fly] = animator.all;
			expect(fly.element.classList).toContain("rq-tile-back");
			// It ends as a tile in the middle of the pill, at 155, 26.
			const { x, y, width, height } = layOut(fly.element);
			expect([x, y, width, height]).toEqual([138.5, 4, 33, 44]);
			// And starts as one of 27 by 36 in the middle of the pool, at 282, 26.
			expect(fly.frames[0]["transform"]).toBe("translate(127px, 0px) scale(0.818, 0.818)");
			await expectClean();
		});

		it("lets it fly to them also when their count is hidden, and counts nothing", async () => {
			const counts: Options["counts"] = [null, 3, null];
			await open({ turn_seat: ADA, counts, pool: 62 });
			animator.clear();
			await receive({
				last: { seat: ADA, action: "draw", tiles: [] },
				counts,
				pool: 61,
				turn_seat: JUNO,
			});
			const [fly] = animator.all;
			expect(fly.element.classList).toContain("rq-tile-back");
			expect(fly.frames[0]).toEqual({ transform: "translate(565px, 0px)", opacity: 1 });
			expect(animator.all.some((one) => one.element.closest("rq-rolling-count"))).toBe(false);
			await expectClean();
		});
	});

	describe("a move of another player while they make it", () => {
		const SLOW = { duration: T_SLOW, easing: EASE };
		const LONGER = [[...RUN, "r08b"], GROUP];
		const PLAYED: Options = {
			table: LONGER,
			last: { seat: ADA, action: "play", tiles: ["r08b"] },
			counts: [8, 3, 15],
			turn_seat: JUNO,
		};

		async function arrange(table: string[][], seat = ADA): Promise<void> {
			socket.arrange(seat, table);
			await fixture.whenStable();
		}

		/** Copies that fly to a place where nothing waits for them, by the name of the tile. */
		const leaving = () =>
			animator.all.flatMap((one) => {
				const name = one.element.querySelector("rq-tile")?.getAttribute("aria-label");
				return one.frames.length === 3 && name
					? [[name, one.frames[0]["transform"], one.options.duration]]
					: [];
			});
		const placing = () =>
			[...element.querySelectorAll("rq-tile.state-placing")].map((one) => keyOf(one));

		beforeEach(async () => {
			await open({ turn_seat: ADA });
			animator.clear();
		});

		it("lets tiles of their rack fly from their pill, lifted and without a glow", async () => {
			await arrange([["r04a", ...RUN], GROUP, ["k05a"]]);
			expect(flights()).toEqual([
				{ key: "r04a", from: "35, -100", delay: 0, ...SLOW },
				{ key: "k05a", from: "-365, -100", delay: 60, ...SLOW },
			]);
			expect(moves()).toEqual(RUN.map((key) => ({ key, from: "-40, 0", ...SETTLE })));
			expect(placing()).toEqual(["r04a", "k05a"]);
			await expectClean();
			expect(placing()).toEqual(["r04a", "k05a"]);
			expect(glowing()).toEqual([]);
		});

		it("lets tiles of the table glide to their new place", async () => {
			await arrange([["r05a", "r06a"], GROUP, ["r07a"]]);
			expect(flights()).toEqual([]);
			expect(leaving()).toEqual([]);
			expect(moves()).toEqual([{ key: "r07a", from: "-320, 0", ...SETTLE }]);
			expect(placing()).toEqual([]);
			await expectClean();
		});

		it("lets a tile that they take back fly to their pill", async () => {
			await arrange(LONGER);
			await expectClean();
			animator.clear();
			await arrange([RUN, GROUP]);
			expect(leaving()).toEqual([["red 8", "translate(85px, 100px)", T_SLOW]]);
			expect(flights()).toEqual([]);
			await expectClean();
		});

		it("lets it turn around in the air", async () => {
			await arrange(LONGER);
			seen.set(document.querySelector(".rq-flight")!, new DOMRect(60, 50, 30, 40));
			animator.clear();
			await arrange([RUN, GROUP]);
			expect(leaving()).toEqual([["red 8", "translate(25px, 50px)", T_SLOW]]);
			expect(document.querySelectorAll(".rq-flight").length).toBe(1);
			await expectClean();
		});

		it("settles with a glow and no second flight when the play comes", async () => {
			await arrange(LONGER);
			await expectClean();
			animator.clear();
			await receive(PLAYED);
			expect(flights()).toEqual([]);
			expect(leaving()).toEqual([]);
			expect(moves().map((one) => one.key)).toEqual(["turn"]);
			expect(placing()).toEqual([]);
			expect(glowing()).toEqual(["r08b"]);
			await expectClean();
			expect(glowing()).toEqual(["r08b"]);
		});

		it("lets a tile go on that is still in the air when the play comes", async () => {
			await arrange(LONGER);
			const copy = document.querySelector(".rq-flight");
			await receive(PLAYED);
			expect(flights().length).toBe(1);
			expect(copy?.isConnected).toBe(true);
			await expectClean();
			expect(glowing()).toEqual(["r08b"]);
		});

		it("lets tiles fly that I didn't see before the play", async () => {
			await arrange(LONGER);
			await expectClean();
			animator.clear();
			await receive({
				...PLAYED,
				table: [["r04a", ...RUN, "r08b"], GROUP],
				last: { seat: ADA, action: "play", tiles: ["r08b", "r04a"] },
			});
			expect(flights()).toEqual([{ key: "r04a", from: "35, -100", delay: 0, ...SLOW }]);
			expect(glowing()).toEqual(["r08b"]);
			await expectClean();
			expect(glowing()).toEqual(["r04a", "r08b"]);
		});

		it.each(["draw", "timeout"] as const)("lets all fly back with a %s", async (action) => {
			await arrange([["r05a", "r06a", "r08b"], GROUP, ["r07a"]]);
			await expectClean();
			animator.clear();
			await receive({
				last: { seat: ADA, action, tiles: [] },
				counts: [10, 3, 15],
				turn_seat: JUNO,
			});
			expect(leaving()).toEqual([["red 8", "translate(45px, 100px)", T_SLOW]]);
			expect(moves()).toContainEqual({ key: "r07a", from: "320, 0", ...SETTLE });
			expect(glowing()).toEqual([]);
			await expectClean();
		});

		it("lets them fly back with a state in the same turn, and come again", async () => {
			await arrange(LONGER);
			await expectClean();
			animator.clear();
			await receive({ turn_seat: ADA });
			expect(leaving().length).toBe(1);
			await arrange(LONGER);
			expect(flights().map((one) => one.key)).toEqual(["r08b"]);
			await expectClean();
		});

		it("shows a play and the first step of the next player at once", async () => {
			socket.receive(state(PLAYED));
			await arrange([...LONGER, ["k05a"]], JUNO);
			// Juno's pill is at 200 to 300.
			expect(flights()).toEqual([
				{ key: "r08b", from: "-85, -100", delay: 0, ...SLOW },
				{ key: "k05a", from: "-165, -100", delay: 0, ...SLOW },
			]);
			expect(placing()).toEqual(["k05a"]);
			await expectClean();
			expect(glowing()).toEqual([]);
		});

		it("ends the glow of the move before", async () => {
			await receive(PLAYED);
			await expectClean();
			expect(glowing()).toEqual(["r08b"]);
			await arrange([...LONGER, ["k05a"]], JUNO);
			expect(glowing()).toEqual([]);
			await expectClean();
		});

		it("lets nothing fly back when a new game begins", async () => {
			await arrange(LONGER);
			await expectClean();
			animator.clear();
			await receive({ table: [], last: null, turn_seat: ADA });
			expect(leaving()).toEqual([]);
			await expectClean();
		});

		it("only changes the table with reduced motion", async () => {
			setting.set("off");
			await fixture.whenStable();
			await arrange([["r05a", "r06a", "r08b"], GROUP, ["r07a"]]);
			expect(fades()).toEqual([["r08b", T_FAST]]);
			expect(placing()).toEqual(["r08b"]);
			await arrange([RUN, GROUP]);
			await arrange(LONGER);
			await receive(PLAYED);
			expect(glowing()).toEqual(["r08b"]);
			expect(animator.travels).toEqual([]);
			await expectClean();
		});
	});

	describe("the turn", () => {
		it("slides the marker from pill to pill", async () => {
			await open({ turn_seat: ADA });
			await receive({ turn_seat: JUNO });
			expect(moves()).toEqual([{ key: "turn", from: "-200, 0", ...SETTLE }]);
			expect(element.querySelectorAll(".rq-turn-marker").length).toBe(1);
			await expectClean();
		});

		it("lifts the shelf and fades the main button in when it is mine", async () => {
			await open({ turn_seat: ADA });
			await receive({ turn_seat: ME });
			// The marker only slides on to my pill.
			expect(flights()).toEqual([]);
			expect(moves()).toEqual([
				{ key: "turn", from: "-100, 0", ...SETTLE },
				{ key: "shelf", from: "0, 4", ...SETTLE },
			]);
			expect(element.querySelectorAll(".rq-turn-marker").length).toBe(1);
			expect(fades()).toContainEqual(["main", T_BASE]);
			await expectClean();
		});

		it("lets a pill glide to its new place without stretching it", async () => {
			await open({ turn_seat: ADA });
			const juno = element.querySelector('[data-motion-key="pill-2"]')!;
			// First where it was, and then wider and further to the right.
			juno.getBoundingClientRect = vi
				.fn(() => new DOMRect(200, 0, 140, 40))
				.mockReturnValueOnce(new DOMRect(180, 0, 100, 40));
			await receive({ turn_seat: JUNO });
			const glide = animator.travels.find((one) => one.element === juno);
			expect(glide?.frames[0]).toEqual({ transform: "translate(-40px, 0px)" });
			await expectClean();
		});

		it("lifts the shelf with a property that the animation doesn't replace", async () => {
			const css = await readText("src/app/pages/game-page/game-page.css");
			const lifted = /\.lifted\s*\{([^}]*)\}/.exec(css)?.[1];
			expect(lifted).toMatch(/\btranslate: 0 /);
			expect(lifted).not.toContain("transform");
		});
	});

	describe("my timeout", () => {
		const TIMED_OUT: Options = {
			last: { seat: ME, action: "timeout", tiles: [] },
			turn_seat: JUNO,
			rack: [...RACK, "p01a"],
		};

		it("lets my tiles glide back, once, while the new one comes from the pool", async () => {
			await open();
			await click(tile("r08a"));
			await click(tile("r07a"));
			await expectClean();
			animator.clear();
			await receive(TIMED_OUT);
			expect(flights()).toContainEqual({ key: "r08a", from: "120, -300", ...SETTLE });
			expect(flights().filter((one) => one.key === "r08a").length).toBe(1);
			expect(flights("back").map((one) => one.key)).toEqual(["p01a"]);
			await receive(TIMED_OUT);
			expect(flights("back").length).toBe(1);
			await expectClean();
		});

		it("only fades them with reduced motion", async () => {
			setting.set("off");
			await open();
			await click(tile("r08a"));
			await click(tile("r07a"));
			await expectClean();
			animator.clear();
			await receive(TIMED_OUT);
			expect(animator.travels).toEqual([]);
			expect(fades()).toContainEqual(["r08a", T_FAST]);
		});
	});

	describe("a meld that isn't valid", () => {
		const shaken = () =>
			animator.all
				.filter((one) => one.options.iterations === 3)
				.map((one) => one.element.getAttribute("data-meld"));

		beforeEach(() => open());

		it("shakes when I press End turn, and nothing is sent", async () => {
			await click(tile("r08a"));
			await click(".new-meld");
			await click(".main");
			expect(shaken()).toEqual(["2"]);
			expect(socket.sent).toEqual([]);
			await expectClean();
		});

		describe("when I press how many there are to fix", () => {
			const pulses = () =>
				animator.all
					.filter((one) => one.element.hasAttribute("data-meld"))
					.map((one) => [
						one.element.getAttribute("data-meld"),
						one.options.delay,
						one.travels,
					]);
			const scrolls = vi.fn<Element["scrollIntoView"]>();

			/** Makes two wrong melds, and places the first one at this height. The table ends at 350. */
			async function fix(top: number): Promise<void> {
				for (const id of ["r08a", "k01a"]) {
					await click(tile(id));
					await click(".new-meld");
				}
				await expectClean();
				animator.clear();
				const whole = element.querySelector('[data-meld="2"]')!.closest("app-table-meld")!;
				seen.set(whole, new DOMRect(400, top, 100, 90));
				scrolls.mockClear();
				whole.scrollIntoView = scrolls;
				await click(".fix");
			}

			it("pulses the first one, and scrolls no further than needed", async () => {
				await fix(100);
				expect(scrolls).toHaveBeenCalledExactlyOnceWith({
					block: "nearest",
					behavior: "smooth",
				});
				expect(pulses()).toEqual([["2", 0, true]]);
				expect(shaken()).toEqual([]);
				await expectClean();
			});

			it("waits for the scroll when the meld was out of sight", async () => {
				await fix(300);
				expect(pulses()).toEqual([["2", T_SLOW, true]]);
				await expectClean();
			});

			it("jumps there and fades with reduced motion", async () => {
				setting.set("off");
				await fixture.whenStable();
				await fix(300);
				expect(scrolls).toHaveBeenCalledExactlyOnceWith({
					block: "nearest",
					behavior: "auto",
				});
				expect(pulses()).toEqual([["2", 0, false]]);
				await expectClean();
			});
		});

		it("shakes when the server refuses what I played", async () => {
			await click(tile("r08a"));
			await click(tile("r07a"));
			await click(".main");
			expect(shaken()).toEqual([]);
			expect(socket.sent.length).toBe(1);
			socket.refuse("invalid_play", "A meld on the table is not valid.");
			await fixture.whenStable();
			expect(shaken()).toEqual(["0"]);
			socket.refuse("not_your_turn", "It is not your turn.");
			await fixture.whenStable();
			expect(shaken()).toEqual(["0"]);
		});
	});

	describe("with reduced motion", () => {
		beforeEach(() => setting.set("off"));

		it("fades the deal in at once", async () => {
			await open({ table: [], last: null });
			expect(animator.travels).toEqual([]);
			expect(fades()).toEqual(RACK.map((id) => [id, T_FAST]));
			expect(animator.all.every((one) => !one.options.delay)).toBe(true);
			await expectClean();
		});

		it("fades my moves, and does nothing for a sort", async () => {
			await open();
			await click(button("Sort by colour"));
			expect(animator.all).toEqual([]);
			await click(tile("r08a"));
			await click(tile("r07a"));
			expect(fades()).toEqual([["r08a", T_FAST]]);
			await click(UNDO);
			expect(animator.travels).toEqual([]);
			await expectClean();
		});

		it("fades what others play, and nothing flies, rolls or shakes", async () => {
			await open({ turn_seat: ADA });
			await receive({
				table: [[...RUN, "r08b"], GROUP],
				last: { seat: ADA, action: "play", tiles: ["r08b"] },
				counts: [8, 3, 16],
				turn_seat: ME,
			});
			expect(animator.travels).toEqual([]);
			expect(fades()).toContainEqual(["r08b", T_FAST]);
			expect(fades().every(([, duration]) => duration === T_FAST)).toBe(true);
			expect(glowing()).toEqual(["r08b"]);
			await click(tile("r08a"));
			await click(".new-meld");
			await click(".main");
			expect(animator.travels).toEqual([]);
			await expectClean();
		});
	});

	it("stops everything when the page goes", async () => {
		await open({ table: [], last: null });
		expect(animator.running.length).toBeGreaterThan(0);
		fixture.destroy();
		expect(animator.running).toEqual([]);
		expect(document.querySelector(".rq-flights")).toBeNull();
	});
});
