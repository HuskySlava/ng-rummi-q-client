import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, Router, withComponentInputBinding } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { ApiError } from "../../shared/api/api-error";
import { GameSocket } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { GameState, LastMove, StateMessage } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { ConfettiCanvas } from "../../shared/confetti/confetti-canvas";
import { LayoutService, type Orientation } from "../../shared/layout/layout.service";
import { LONG_PRESS_MS } from "../../shared/long-press";
import { FRAMES } from "../../shared/motion/frames";
import { type MotionSetting, SettingsService } from "../../shared/services/settings.service";
import { FakeConfettiCanvas } from "../../shared/testing/fake-confetti-canvas";
import { fakeDialog } from "../../shared/testing/fake-dialog";
import { FakeFrames } from "../../shared/testing/fake-frames";
import { FakeWait, liveRegions } from "../../shared/testing/fake-wait";
import { fakeStorage } from "../../shared/testing/fake-storage";
import { readText } from "../../shared/testing/files";
import {
	FakeGameSocket,
	finishedExample,
	playingExample,
	waitingExample,
} from "../../shared/testing/fake-game-socket";
import { ThemeService } from "../../shared/theme/theme-service";
import { TOAST_MS, ToastService } from "../../shared/ui/toast/toast.service";
import { BACK_MS } from "./connection-banner/connection-notice.service";
import { GamePage } from "./game-page";
import { RACK_STORAGE } from "./game-store";
import { BANNER_MS, LINE_MS } from "./turn-news.service";

const CODE = "K7QM2P";
const RUN = ["r07a", "r08a", "r09b"];
const GROUP = ["b11a", "k11a", "j1"];
/** Long enough for one seam. */
const LONG = ["b03a", "b04a", "b05a", "b06a", "b07a", "b08a"];

@Component({ template: "" })
class Blank {}

describe("the styles of the game page", () => {
	it("have a table from edge to edge, and a shelf that rises from it", async () => {
		const css = await readText("src/app/pages/game-page/game-page.css");
		const table = /^\.table \{([^}]*)\}/m.exec(css)?.[1];
		expect(table).toContain("overflow-y: auto;");
		expect(table).not.toMatch(/max-width|align-self/);
		const backing = /^\.backing \{([^}]*)\}/m.exec(css)?.[1];
		expect(backing).toMatch(/box-shadow:[^;]*var\(--shelf-edge\),\s*var\(--shadow-up\);/);
	});

	describe("have a top bar", () => {
		let wide: string;
		let phone: string;

		beforeAll(async () => {
			const css = await readText("src/app/pages/game-page/game-page.css");
			[wide, phone] = css.split(/@media \(max-width: (?:599|359)\.98px\) \{/);
		});

		const rule = (css: string, selector: string) =>
			css.split(`${selector} {`)[1]?.split("}")[0] ?? expect.fail(`No ${selector}`);

		it("with the players and the tools in one row on a phone", () => {
			expect(rule(phone, ".bar")).toContain("grid-template-columns: minmax(0, 1fr) auto;");
			expect(rule(phone, ".players")).toContain("grid-area: 1 / 1;");
			expect(rule(phone, ".players")).toContain("justify-content: flex-start;");
			expect(rule(phone, ".tools")).toContain("grid-area: 1 / 2;");
		});

		it("that is one touch target high there, with 4 px above and below", () => {
			const bar = rule(phone, ".bar");
			expect(bar).toMatch(
				/\spadding: var\(--space-4\) calc\([^;]*--safe-right\)\) var\(--space-4\)\s+calc\(/,
			);
			// With larger text the tools stay at the top.
			expect(bar).toContain("align-items: start;");
			expect(rule(phone, ".players")).toContain("min-height: var(--touch);");
			expect(rule(phone, ".tools")).toContain("min-height: var(--touch);");
			// The fan of the pool is 1.5 times as high as its tiles are wide.
			expect(bar).toContain("--stack-w: var(--space-24);");
			expect(24 * 1.5).toBeLessThanOrEqual(44);
			expect(bar).toContain("--stack-count: var(--fs-13);");
		});

		it("with the players in the middle on a larger screen", () => {
			expect(rule(wide, "\n.bar")).toContain(
				"grid-template-columns: 1fr minmax(0, auto) 1fr;",
			);
			expect(rule(wide, "\n.bar")).toContain("--stack-w: var(--space-32);");
			expect(rule(wide, "\n.players")).toContain("grid-column: 2;");
			expect(rule(wide, "\n.players")).toContain("justify-content: center;");
			expect(rule(wide, "\n.tools")).toContain("grid-column: 3;");
		});
	});
});

describe("GamePage", () => {
	let playing: StateMessage;
	let finished: StateMessage;
	let waiting: StateMessage;
	let socket: FakeGameSocket;
	let lobbyInfo: ReturnType<typeof vi.fn<(code: string) => Promise<void>>>;
	let fixture: ComponentFixture<unknown>;
	let element: HTMLElement;
	let canvas: FakeConfettiCanvas;
	let frames: FakeFrames;
	let speech: FakeWait;
	/** Holds the live region while no dialog is open, as in the app. */
	let home: HTMLElement;
	/** What the browser remembers. */
	let values: Map<string, string>;
	const motion = signal<MotionSetting>("on");
	const tileSize = signal("auto");
	const compact = signal(false);
	const narrow = signal(false);
	const orientation = signal<Orientation>("landscape");
	const touch = signal(false);

	beforeAll(async () => {
		playing = await playingExample();
		finished = await finishedExample();
		waiting = await waitingExample();
	});

	beforeEach(() => {
		motion.set("on");
		compact.set(false);
		narrow.set(false);
		orientation.set("landscape");
		touch.set(false);
		canvas = new FakeConfettiCanvas();
		frames = new FakeFrames();
		socket = new FakeGameSocket();
		lobbyInfo = vi.fn(() => Promise.resolve());
		speech = new FakeWait();
		fakeDialog();
		// My first game is over, so there are no tips.
		values = new Map([["rq-coach", JSON.stringify({ code: null, done: [], over: true })]]);
		vi.stubGlobal("localStorage", fakeStorage(values));
	});

	afterEach(() => {
		home.remove();
		vi.unstubAllGlobals();
	});

	/** Opens the page through the router, as the app does. */
	async function open(url = `/game/${CODE}`): Promise<void> {
		const storage = {
			getItem: () => null,
			setItem: () => undefined,
			removeItem: () => undefined,
		};
		TestBed.configureTestingModule({
			providers: [
				provideRouter(
					[
						{ path: "", pathMatch: "full", component: Blank },
						{ path: "lobby/:code", component: Blank },
						{ path: "game/:code", component: GamePage },
					],
					withComponentInputBinding(),
				),
				{ provide: GameSocket, useValue: socket },
				{ provide: LobbyApi, useValue: { lobbyInfo } },
				{
					provide: SessionService,
					useValue: { forget: () => undefined, player: signal(null) },
				},
				{ provide: RACK_STORAGE, useValue: () => storage },
				{ provide: ThemeService, useValue: { theme: signal("system") } },
				{ provide: SettingsService, useValue: { motion, sound: signal(false), tileSize } },
				{ provide: ConfettiCanvas, useValue: canvas },
				{ provide: FRAMES, useValue: frames.source },
				{ provide: LayoutService, useValue: { compact, narrow, orientation, touch } },
				speech.provider,
			],
		});
		home = speech.listen();
		const harness = await RouterTestingHarness.create(url);
		fixture = harness.fixture;
		element = harness.fixture.nativeElement as HTMLElement;
		document.body.append(element);
		await settle();
	}

	async function settle(): Promise<void> {
		for (let i = 0; i < 20; i++) {
			await Promise.resolve();
		}
		await fixture.whenStable();
	}

	/** Opens the page in a game that the socket is in already, as after the lobby. */
	async function openGame(rack = playing.you.rack, more: Partial<StateMessage> = {}) {
		socket.receive({ ...playing, you: { ...playing.you, rack }, ...more });
		await open();
	}

	async function receive(state: StateMessage): Promise<void> {
		socket.receive(state);
		await settle();
	}

	const url = () => TestBed.inject(Router).url;
	const text = (selector: string) => element.querySelector(selector)?.textContent?.trim();
	/** What is read out since the last call. */
	const announced = () => speech.heard();
	/** The app shows it, outside of the page. */
	const toast = () => TestBed.inject(ToastService).toast()?.text;
	const mainButton = () =>
		element.querySelector<HTMLButtonElement>("app-turn-controls .btn-accent");
	const tile = (id: string) =>
		element.querySelector<HTMLButtonElement>(`[data-tile="${id}"]`) ??
		expect.fail(`No tile ${id}`);
	/** The tiles on the table, also when it is read-only and they aren't buttons. */
	const melds = () =>
		[...element.querySelectorAll(".meld")].map((meld) =>
			[...meld.querySelectorAll("rq-tile")].map((one) => one.getAttribute("data-motion-key")),
		);
	const button = (label: string) =>
		[...element.querySelectorAll<HTMLButtonElement>("button")].find(
			(one) => (one.getAttribute("aria-label") ?? one.textContent)?.trim() === label,
		) ?? expect.fail(`No button ${label}`);

	async function click(target: HTMLElement, shiftKey = false): Promise<void> {
		target.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey }));
		await settle();
	}

	/** Presses a key on what has the focus. */
	async function key(
		name: string,
		target: Element = document.body,
		more: KeyboardEventInit = {},
	): Promise<KeyboardEvent> {
		const init = { key: name, bubbles: true, cancelable: true, ...more };
		const event = new KeyboardEvent("keydown", init);
		target.dispatchEvent(event);
		target.dispatchEvent(new KeyboardEvent("keyup", init));
		await settle();
		return event;
	}

	describe("on entry", () => {
		it.each(["K7QM2P", "k7qm2p"])("connects once to %s", async (code) => {
			await open(`/game/${code}`);
			expect(announced()).toBe("Connecting…");
			expect(lobbyInfo).toHaveBeenCalledExactlyOnceWith(CODE);
			await receive(playing);
			await receive(playing);
			expect(socket.calls.filter((call) => call !== "close")).toEqual([`connect ${CODE}`]);
			expect(announced()).toBe("Your turn.");
		});

		it("keeps the connection of the lobby", async () => {
			await openGame();
			expect(socket.calls).toEqual([]);
			expect(liveRegions().length).toBe(1);
		});

		it("goes to the lobby once when the game hasn't started", async () => {
			await open();
			const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
			socket.receive(waiting);
			await settle();
			await receive({ ...waiting, version: 9 });
			expect(navigate).toHaveBeenCalledExactlyOnceWith(["/lobby", CODE], {
				replaceUrl: true,
			});
			expect(url()).toBe(`/lobby/${CODE}`);
		});

		it("ignores a state of another lobby", async () => {
			await open();
			await receive({ ...playing, lobby: { ...playing.lobby, code: "ABCDEF" } });
			expect(announced()).toBe("Connecting…");
			expect(element.querySelector("app-game-table")).toBeNull();
		});

		it("says when there is no such game", async () => {
			lobbyInfo.mockRejectedValue(new ApiError("not_found", "Lobby not found."));
			await open();
			expect(text("h1")).toBe("There is no game at K7QM2P.");
			expect(announced()).toBe("Connecting… There is no game at K7QM2P.");
			await click(button("Back to start"));
			expect(url()).toBe("/");
		});

		it("says that my game ended when its lobby is gone", async () => {
			values.set("rq-last-game", JSON.stringify({ code: CODE, status: "playing" }));
			lobbyInfo.mockRejectedValue(new ApiError("not_found", "Lobby not found."));
			await open();
			expect(text("h1")).toBe("This game ended while you were away.");
			expect(text("rq-empty-state .text")).toBeUndefined();
		});
	});

	describe("the tips of my first game", () => {
		const TILES = ["k01a", "k02a", "k03a", "r10a"];
		const DRAG = "Drag tiles to the table to make a meld.";
		const THIRTY = "Your first play needs 30 points. Add more or draw.";
		const SEAM = "Press a dot under a long meld to split it.";
		const END = "Looks good. End your turn.";
		const tip = () => text("app-coach-tip p");
		const saved = () =>
			JSON.parse(values.get("rq-coach") ?? "null") as { over: boolean } | null;

		beforeEach(() => values.delete("rq-coach"));

		async function openFirst(melded = false): Promise<void> {
			await openGame(undefined, { you: { ...playing.you, rack: TILES, melded } });
		}

		/** Puts three tiles down as a new meld, worth 6. */
		async function meld(): Promise<void> {
			await click(tile("k01a"));
			await click(button("New meld"));
			await click(tile("k02a"));
			await click(tile("k03a"), true);
			await click(tile("k01a"));
		}

		it("shows each one when it helps, and says it", async () => {
			await openFirst();
			expect(tip()).toBe(DRAG);
			expect(announced()).toContain(DRAG);
			await meld();
			expect(tip()).toBe(THIRTY);
			expect(announced()).toContain(THIRTY);
			await click(button("Got it"));
			expect(tip()).toBeUndefined();
			expect(saved()?.over).toBe(false);
		});

		it("shows the last one when the turn can end", async () => {
			await openFirst(true);
			await click(tile("r10a"));
			await click(tile("r09b"));
			expect(tip()).toBe(END);
			await click(button("Got it"));
			expect(tip()).toBeUndefined();
		});

		it("shows how to split a long meld, but not while a tile is selected", async () => {
			const you = { ...playing.you, rack: TILES, melded: true };
			await openGame(undefined, { you, game: { ...playing.game!, table: [LONG, GROUP] } });
			expect(tip()).toBe(SEAM);
			expect(announced()).toContain(SEAM);
			await click(tile("r10a"));
			expect(tip()).toBeUndefined();
			await click(tile("r10a"));
			expect(tip()).toBe(SEAM);
			await click(button("Split between blue 5 and blue 6"));
			expect(tip()).not.toBe(SEAM);
			await click(button("Undo"));
			expect(tip()).not.toBe(SEAM);
		});

		it("doesn't show it for a meld that I may not change yet", async () => {
			const you = { ...playing.you, rack: TILES, melded: false };
			await openGame(undefined, { you, game: { ...playing.game!, table: [LONG, GROUP] } });
			expect(tip()).toBe(DRAG);
			expect(element.querySelector(".rq-seam")).toBeNull();
		});

		it("ends all of them with Skip tips, and gives the focus to the rack", async () => {
			await openFirst();
			button("Skip tips").focus();
			await click(button("Skip tips"));
			expect(tip()).toBeUndefined();
			expect(document.activeElement?.closest("app-tile-rack")).not.toBeNull();
			expect(saved()?.over).toBe(true);
			await meld();
			expect(tip()).toBeUndefined();
		});

		it("hides while a tile is dragged, and isn't said again", async () => {
			await openFirst();
			announced();
			const init = { pointerType: "mouse", isPrimary: true, bubbles: true, buttons: 1 };
			tile("r10a").dispatchEvent(new PointerEvent("pointerdown", init));
			window.dispatchEvent(new PointerEvent("pointermove", { ...init, clientX: 50 }));
			await settle();
			expect(element.querySelector("rq-drag-layer rq-tile")).not.toBeNull();
			expect(tip()).toBeUndefined();
			window.dispatchEvent(
				new PointerEvent("pointerup", { ...init, buttons: 0, clientX: 50 }),
			);
			await settle();
			expect(tip()).toBe(DRAG);
			expect(announced()).not.toContain(DRAG);
		});

		it("hides under a dialog, without a connection and when it isn't my turn", async () => {
			touch.set(true);
			await openFirst();
			await click(button("Menu"));
			expect(tip()).toBeUndefined();
			await click(button("Close menu"));
			expect(tip()).toBe(DRAG);
			socket.drop();
			await settle();
			expect(tip()).toBeUndefined();
			await receive({ ...playing, version: 98, game: { ...playing.game!, turn_seat: 0 } });
			expect(tip()).toBeUndefined();
		});

		it.each<[string, boolean, string[][], () => Promise<void>, string]>([
			["the first one", false, [RUN, GROUP], () => Promise.resolve(), DRAG],
			["the one about 30 points", false, [RUN, GROUP], meld, THIRTY],
			["the one about seams", true, [LONG, GROUP], () => Promise.resolve(), SEAM],
			[
				"the last one",
				true,
				[RUN, GROUP],
				async () => {
					await click(tile("r10a"));
					await click(tile("r09b"));
				},
				END,
			],
		])("shows %s in a game without hints, with no word of them", async (...args) => {
			const [, melded, table, act, expected] = args;
			await openGame(undefined, {
				lobby: { ...playing.lobby, hints: false },
				you: { ...playing.you, rack: TILES, melded },
				game: { ...playing.game!, table },
			});
			await act();
			expect(tip()).toBe(expected);
			expect(text("app-coach-tip")).not.toMatch(/hint/i);
		});

		it("starts again from the settings", async () => {
			await openFirst();
			await click(button("Skip tips"));
			await click(button("Menu"));
			await click(button("Settings"));
			await click(button("Show first-game tips again"));
			await click(button("Close"));
			expect(tip()).toBe(DRAG);
		});
	});

	it("shows the players in seat order with me, the pool, the table and my rack", async () => {
		await openGame();
		const names = [...element.querySelectorAll("app-player-pill .name")];
		expect(names.map((one) => one.textContent?.trim())).toEqual(["Ada", "You", "Bot Juno"]);
		expect(text("rq-tile-stack .count")).toBe("62");
		expect(melds()).toEqual([RUN, GROUP]);
		expect(element.querySelectorAll("app-tile-rack rq-tile").length).toBe(6);
		expect(mainButton()?.textContent?.trim()).toBe("Draw");
	});

	it("has the places of the flights in the two parts of the top bar on a phone", async () => {
		compact.set(true);
		await openGame();
		const places = (part: string) =>
			[...element.querySelectorAll(`.bar > ${part} [data-motion-place]`)].map((one) =>
				one.getAttribute("data-motion-place"),
			);
		expect(places(".players")).toEqual(["seat-0", "seat-1", "seat-2"]);
		expect(places(".tools")).toEqual(["pool"]);
	});

	describe("the tile counts", () => {
		const counts = () =>
			[...element.querySelectorAll("app-player-pill")].map(
				(one) => one.querySelector(".count .now")?.textContent ?? null,
			);
		const names = () =>
			[...element.querySelectorAll("app-player-pill .visually-hidden")].map((one) =>
				one.textContent?.trim(),
			);
		const hidden = (): StateMessage => ({
			...playing,
			lobby: { ...playing.lobby, tile_counts: false },
			seats: playing.seats.map((one) => (one.seat === 1 ? one : { ...one, tiles: null })),
		});

		it("show for everyone, also with an older server that doesn't say it", async () => {
			await openGame(undefined, { lobby: { ...playing.lobby, tile_counts: undefined } });
			expect(counts()).toEqual(["9", "6", "15"]);
			expect(names()).toEqual([
				"Ada, 9 tiles",
				"You, 6 tiles, playing now",
				"Bot Juno, 15 tiles",
			]);
		});

		it("are only mine when they are hidden, until the game ends, and in a rematch", async () => {
			await openGame(undefined, hidden());
			expect(counts()).toEqual([null, "6", null]);
			expect(names()).toEqual(["Ada", "You, 6 tiles, playing now", "Bot Juno"]);
			expect(text(".players")).not.toMatch(/null|NaN/);

			const lobby = { ...finished.lobby, tile_counts: false };
			await receive({ ...finished, lobby });
			expect(counts()).toEqual(["3", "0", "5"]);
			expect(names()).toEqual(["Ada, 3 tiles", "You, 0 tiles", "Bot Juno, 5 tiles"]);
			expect(text("app-game-over h2")).toBe("You win!");
			expect(text("app-game-over .reason")).toBe("You played every tile.");
			expect(element.querySelectorAll("app-game-over .points").length).toBe(3);

			const again = hidden();
			await receive({ ...again, version: 98, game: { ...again.game!, last: null } });
			expect(counts()).toEqual([null, "6", null]);
			expect(names()).toEqual(["Ada", "You, 6 tiles, playing now", "Bot Juno"]);
		});

		it("are only mine on a phone too", async () => {
			compact.set(true);
			await openGame(undefined, hidden());
			expect(counts()).toEqual([null, "6", null]);
			const labels = [...element.querySelectorAll("app-player-pill button")].map((one) =>
				one.getAttribute("aria-label"),
			);
			expect(labels).toEqual(["Ada", "You, 6 tiles, playing now", "Bot Juno"]);
		});
	});

	describe("the shape of the screen", () => {
		const page = () => element.querySelector("app-game-page") ?? expect.fail("No page");
		const place = () => [...page().classList].filter((name) => name.startsWith("buttons-"));

		it.each<[string, boolean, Orientation, string]>([
			["an upright phone", true, "portrait", "buttons-below"],
			["a small phone on its side", true, "landscape", "buttons-side"],
			["an upright tablet", false, "portrait", "buttons-side"],
			["a desktop", false, "landscape", "buttons-side"],
		])("puts the buttons where they fit on %s", async (_, small, way, expected) => {
			compact.set(small);
			orientation.set(way);
			await openGame();
			expect(place()).toEqual([expected]);
			// The words are always there, also when only the icon shows.
			const labels = [...element.querySelectorAll("app-turn-controls button")].map((one) =>
				one.textContent?.trim(),
			);
			expect(labels).toEqual(["Draw", "Undo", "Sort", "Hint"]);
		});

		it("keeps the same buttons, and the focus, when the phone is turned", async () => {
			compact.set(true);
			orientation.set("portrait");
			await openGame();
			const before = mainButton();
			before?.focus();
			orientation.set("landscape");
			await settle();
			expect(place()).toEqual(["buttons-side"]);
			expect(mainButton()).toBe(before);
			expect(document.activeElement).toBe(before);
		});

		it("follows the class with the styles of the buttons", async () => {
			const css = await readText("src/app/pages/game-page/turn-controls/turn-controls.css");
			expect(css).toMatch(
				/:host-context\(\.buttons-below\) \.buttons \{\s*grid-template-columns: 1fr repeat\(3, auto\);/,
			);
		});
	});

	it("draws", async () => {
		await openGame();
		await click(mainButton()!);
		expect(socket.sent).toEqual([{ type: "draw" }]);
		expect(mainButton()?.disabled).toBe(true);
	});

	it("plays a turn with clicks and shift-clicks", async () => {
		await openGame(["r10a", "k01a", "p02a", "k02a", "k03a"]);
		await click(tile("r10a"));
		await click(tile("r09b"));
		expect(melds()).toEqual([[...RUN, "r10a"], GROUP]);
		expect(document.activeElement).toBe(tile("r10a"));
		expect(mainButton()?.textContent?.trim()).toBe("End turn");
		expect(mainButton()?.getAttribute("aria-disabled")).toBeNull();

		await click(tile("k01a"));
		await click(button("New meld"));
		expect(mainButton()?.getAttribute("aria-disabled")).toBe("true");
		expect(text("#turn-reason")).toBe("1 meld to fix");
		// Once on the page, at its meld.
		expect(element.textContent.split("This meld needs 3 tiles.").length).toBe(2);
		expect(text('app-table-meld:has([data-meld="2"]) .problem')).toBe(
			"This meld needs 3 tiles.",
		);
		await click(mainButton()!);
		expect(socket.sent).toEqual([]);

		await click(tile("k02a"));
		await click(tile("k03a"), true);
		await click(tile("k01a"));
		expect(melds()[2]).toEqual(["k01a", "k02a", "k03a"]);
		await click(mainButton()!);
		expect(socket.sent).toEqual([
			{ type: "play", table: [[...RUN, "r10a"], GROUP, ["k01a", "k02a", "k03a"]] },
		]);
	});

	it("leads to the first meld to fix: the focus goes there, and it says why", async () => {
		await openGame(["k01a", "b05a", "p02a"]);
		for (const id of ["k01a", "b05a"]) {
			await click(tile(id));
			await click(button("New meld"));
		}
		expect(document.activeElement).toBe(tile("b05a"));
		announced();
		await click(button("2 melds to fix"));
		expect(document.activeElement).toBe(tile("k01a"));
		expect(announced()).toBe("Meld 3 is not valid: this meld needs 3 tiles.");
		expect(socket.sent).toEqual([]);
	});

	it("selects several tiles with a long press", async () => {
		await openGame(["r10a", "r11a"]);
		await click(tile("r10a"));
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		const init = { pointerType: "touch", isPrimary: true, bubbles: true };
		tile("r11a").dispatchEvent(new PointerEvent("pointerdown", init));
		vi.advanceTimersByTime(LONG_PRESS_MS);
		tile("r11a").dispatchEvent(new PointerEvent("pointerup", init));
		tile("r11a").click();
		vi.useRealTimers();
		await settle();
		expect(tile("r10a").getAttribute("aria-pressed")).toBe("true");
		expect(tile("r11a").getAttribute("aria-pressed")).toBe("true");
		await click(tile("r09b"));
		expect(melds()[0]).toEqual([...RUN, "r10a", "r11a"]);
	});

	it("inserts into a gap, takes back, undoes and resets", async () => {
		await openGame(["r10a", "k01a"]);
		await click(tile("k01a"));
		await click(button("Insert between red 7 and red 8"));
		expect(melds()[0]).toEqual(["r07a", "k01a", "r08a", "r09b"]);
		await click(tile("k01a"));
		await click(tile("r10a"));
		expect(melds()[0]).toEqual(RUN);
		expect(mainButton()?.textContent?.trim()).toBe("Draw");
		await click(button("Undo"));
		expect(melds()[0]).toContain("k01a");
		await click(button("Menu"));
		await click(button("Reset"));
		expect(melds()).toEqual([RUN, GROUP]);
	});

	describe("dragging", () => {
		/** Gives an element a place, because nothing is laid out here. */
		function put(selector: string, x: number, y: number, width: number, height = 50, step = 0) {
			element.querySelectorAll(selector).forEach((one, i) => {
				const rect = new DOMRect(x + i * step, y, width, height);
				vi.spyOn(one, "getBoundingClientRect").mockReturnValue(rect);
			});
		}

		/** The table is above y = 300 with the first meld at 100, the rack is below at 400. */
		function layOut(): void {
			put("app-game-table", 0, 0, 1000, 300);
			put(".meld", 0, 100, 200, 50, 300);
			put(".new-meld", 700, 100, 200);
			put('[data-meld="0"] .rq-draggable', 0, 100, 40, 50, 44);
			put('[data-meld="1"] .rq-draggable', 300, 100, 40, 50, 44);
			put("app-tile-rack", 0, 400, 1000);
			put("app-tile-rack .rq-draggable", 0, 400, 40, 50, 44);
		}

		function pointer(
			target: EventTarget,
			type: string,
			clientX: number,
			clientY: number,
		): void {
			const buttons = type === "pointerup" ? 0 : 1;
			const init = { pointerType: "mouse", isPrimary: true, bubbles: true, buttons };
			target.dispatchEvent(new PointerEvent(type, { ...init, clientX, clientY }));
		}

		async function dragTo(id: string, x: number, y: number): Promise<void> {
			layOut();
			const { left, top } = tile(id).getBoundingClientRect();
			pointer(tile(id), "pointerdown", left + 20, top + 25);
			pointer(tile(id), "pointermove", x, y);
			await settle();
			expect(tile(id).classList).toContain("rq-ghost");
			expect(element.querySelectorAll("rq-drag-layer rq-tile").length).toBe(1);
			pointer(tile(id), "pointerup", x, y);
			await settle();
		}

		it("moves a tile from the rack to a meld", async () => {
			await openGame(["r10a", "k01a"]);
			await dragTo("r10a", 180, 125);
			expect(melds()).toEqual([[...RUN, "r10a"], GROUP]);
			expect(mainButton()?.textContent?.trim()).toBe("End turn");
		});

		it("adds a selection that is dropped just right of a meld", async () => {
			await openGame(["r10a", "r11a", "r12a", "k01a"]);
			await click(tile("r10a"));
			await click(tile("r11a"), true);
			await click(tile("r12a"), true);
			layOut();
			pointer(tile("r10a"), "pointerdown", 20, 425);
			pointer(tile("r10a"), "pointermove", 150, 125);
			pointer(tile("r10a"), "pointerup", 150, 125);
			await settle();
			expect(melds()).toEqual([[...RUN, "r10a", "r11a", "r12a"], GROUP]);
		});

		it("marks exactly one target while a tile is held", async () => {
			await openGame(["r10a", "k01a"]);
			layOut();
			// Close to the first one, so that their bands meet.
			put('[data-meld="0"]', 0, 100, 128);
			put('[data-meld="1"]', 160, 100, 128);
			put('[data-meld="1"] .rq-draggable', 160, 100, 40, 50, 44);
			const targets = [".meld", ".new-meld", "app-tile-rack"]
				.map((one) => `${one}.rq-drop-active`)
				.join();
			const marked = () =>
				[...element.querySelectorAll(targets)].map(
					(one) => one.getAttribute("data-meld") ?? one.localName,
				);
			vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
			try {
				expect(marked()).toEqual([]);
				pointer(tile("r10a"), "pointerdown", 20, 425);
				for (const [x, y, target] of [
					[60, 125, "0"],
					[140, 125, "0"],
					[148, 125, "1"],
					[500, 250, "button"],
					[500, 425, "app-tile-rack"],
				] as const) {
					pointer(tile("r10a"), "pointermove", x, y);
					vi.advanceTimersByTime(16);
					await settle();
					expect(marked()).toEqual([target]);
				}
				pointer(tile("r10a"), "pointerup", 500, 425);
				await settle();
				expect(marked()).toEqual([]);
			} finally {
				vi.useRealTimers();
			}
		});

		it("moves a whole meld by its line onto another one, as one step", async () => {
			await openGame(["r10a"]);
			layOut();
			const line = element.querySelector(".meld .line")!;
			pointer(line, "pointerdown", 60, 155);
			pointer(line, "pointermove", 490, 125);
			await settle();
			expect(element.querySelectorAll("rq-drag-layer rq-tile").length).toBe(3);
			pointer(line, "pointerup", 490, 125);
			await settle();
			expect(melds()).toEqual([[...GROUP, ...RUN]]);
			await click(button("Undo"));
			expect(melds()).toEqual([RUN, GROUP]);
		});

		it("moves a long meld by the line under one of its upper tiles", async () => {
			await openGame(["r10a"], { game: { ...playing.game!, table: [LONG, GROUP] } });
			layOut();
			const piece = element.querySelector(".meld .underline")!;
			pointer(piece, "pointerdown", 20, 160);
			pointer(piece, "pointermove", 490, 125);
			await settle();
			expect(element.querySelectorAll("rq-drag-layer rq-tile").length).toBe(6);
			expect(element.querySelector(".rq-seam")).toBeNull();
			pointer(piece, "pointerup", 490, 125);
			await settle();
			expect(melds()).toEqual([[...GROUP, ...LONG]]);
		});

		it("drags a selection by the edge of a tile, which is under a gap", async () => {
			await openGame(["r10a", "k01a", "p02a"]);
			await click(tile("r10a"));
			await click(tile("k01a"), true);
			layOut();
			const gap = button("Insert between red 10 and black 1");
			pointer(gap, "pointerdown", 47, 425);
			pointer(gap, "pointermove", 47, 418);
			await settle();
			expect(element.querySelectorAll("rq-drag-layer rq-tile").length).toBe(2);
			pointer(gap, "pointermove", 800, 125);
			pointer(gap, "pointerup", 800, 125);
			gap.click();
			await settle();
			expect(melds()).toEqual([RUN, GROUP, ["r10a", "k01a"]]);
		});

		it("still inserts with a press on a gap that doesn't move", async () => {
			await openGame(["r10a", "k01a", "p02a"]);
			await click(tile("r10a"));
			layOut();
			const gap = button("Insert between black 1 and orange 2");
			pointer(gap, "pointerdown", 91, 425);
			pointer(gap, "pointerup", 91, 425);
			await click(gap);
			const rack = [...element.querySelectorAll("app-tile-rack [data-tile]")];
			expect(rack.map((one) => one.getAttribute("data-tile"))).toEqual([
				"k01a",
				"r10a",
				"p02a",
			]);
		});

		it("reorders the rack, also when it isn't my turn", async () => {
			await openGame(["r10a", "k01a", "p02a"], { game: { ...playing.game!, turn_seat: 0 } });
			await dragTo("r10a", 70, 425);
			const rack = [...element.querySelectorAll("app-tile-rack [data-tile]")];
			expect(rack.map((one) => one.getAttribute("data-tile"))).toEqual([
				"k01a",
				"r10a",
				"p02a",
			]);
		});
	});

	describe("the helpers", () => {
		const row = (label: string) =>
			[...element.querySelectorAll<HTMLButtonElement>("#game-menu .action")].find(
				(one) => one.querySelector("span")?.textContent === label,
			) ?? expect.fail(`No row ${label}`);
		const hinted = () =>
			[...element.querySelectorAll("rq-tile.hinted")].map((one) =>
				one.closest("[data-tile]")?.getAttribute("data-tile"),
			);
		const dialog = () => element.querySelector("dialog");
		const question = () => text("dialog h2");
		const selected = () => element.querySelectorAll('[aria-pressed="true"]').length;
		const selectors = "app-tile-rack [data-tile]";
		const rack = () =>
			[...element.querySelectorAll(selectors)].map((one) => one.getAttribute("data-tile"));

		beforeEach(() => {
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		});

		afterEach(() => vi.useRealTimers());

		it("shows and says a hint for 8 seconds, and moves nothing", async () => {
			await openGame(["r10a", "k01a"]);
			announced();
			await click(button("Hint"));
			expect(hinted()).toEqual(["r10a"]);
			const glowing = [...element.querySelectorAll(".meld.rq-hinted")];
			expect(glowing.map((one) => one.getAttribute("data-meld"))).toEqual(["0"]);
			expect(text(".last")).toBe("Add red 10 to the red run.");
			expect(announced()).toBe("Add red 10 to the red run.");
			expect(melds()).toEqual([RUN, GROUP]);
			expect(rack()).toEqual(["r10a", "k01a"]);

			vi.advanceTimersByTime(8000);
			await settle();
			expect(hinted()).toEqual([]);
			expect(element.querySelector(".rq-hinted")).toBeNull();
			expect(text(".last")).toBe("");
			expect(announced()).toBe("");
			// It is gone, so this shows it again and plays nothing.
			await key("h");
			expect(hinted()).toEqual(["r10a"]);
			expect(melds()).toEqual([RUN, GROUP]);
		});

		it.each<[string, string[], string[][], string[]]>([
			["a tile", ["r10a", "k01a"], [[...RUN, "r10a"], GROUP], ["k01a"]],
			[
				"a new meld",
				["k03a", "k01a", "p09a", "k02a"],
				[RUN, GROUP, ["k01a", "k02a", "k03a"]],
				["p09a"],
			],
		])("plays %s with a second press, and Undo takes it back", async (_, mine, table, left) => {
			await openGame(mine);
			const ways = [() => click(button("Play the hint")), () => key("h")];
			for (const press of ways) {
				await key("h");
				await press();
				expect(melds()).toEqual(table);
				expect(rack()).toEqual(left);
				expect(hinted()).toEqual([]);
				expect(text(".last")).toBe("");
				expect(document.activeElement?.closest(".meld")).not.toBeNull();
				// Too early for the next one.
				expect(button("Hint").getAttribute("aria-disabled")).toBe("true");
				await click(button("Undo"));
				expect(melds()).toEqual([RUN, GROUP]);
				expect(rack()).toEqual(mine);
				expect(button("Undo").disabled).toBe(true);
				vi.advanceTimersByTime(5000);
				await settle();
			}
		});

		it("shows the last news again when the hint goes", async () => {
			await openGame(["r10a", "k01a"], { game: { ...playing.game!, turn_seat: 0 } });
			const last: LastMove = { seat: 0, action: "draw", tiles: [] };
			await receive({
				...playing,
				version: 42,
				you: { ...playing.you, rack: ["r10a", "k01a"] },
				game: { ...playing.game!, last },
			});
			expect(text(".last")).toBe("Ada drew a tile");
			await key("h");
			expect(text(".last")).toBe("Add red 10 to the red run.");
			await key("h");
			expect(text(".last")).toBe("Ada drew a tile");
		});

		it("says when there is no hint, until I move a tile", async () => {
			await openGame(["k01a"]);
			announced();
			await click(button("Hint"));
			expect(text(".last")).toBe("Nothing to play. Draw a tile.");
			expect(announced()).toBe("Nothing to play. Draw a tile.");
			expect(button("Hint").getAttribute("aria-disabled")).toBe("true");
			await click(tile("k01a"));
			await click(button("New meld"));
			expect(text(".last")).toBe("");
			expect(text("#turn-reason")).toBe("1 meld to fix");
		});

		describe("in a game without hints", () => {
			const openWithout = () =>
				openGame(["r10a", "k01a", "b01a"], { lobby: { ...playing.lobby, hints: false } });

			it.each<[string, boolean, Orientation]>([
				["beside the rack", false, "landscape"],
				["below the rack", true, "portrait"],
			])("has no Hint button %s", async (_, small, way) => {
				compact.set(small);
				orientation.set(way);
				await openWithout();
				const labels = [...element.querySelectorAll("app-turn-controls button")].map(
					(one) => one.textContent?.trim(),
				);
				expect(labels).toEqual(["Draw", "Undo", "Sort"]);
			});

			it("has no Hint in the menu", async () => {
				await openWithout();
				await click(button("Menu"));
				const labels = [...element.querySelectorAll("#game-menu .action span")].map(
					(one) => one.textContent,
				);
				expect(labels).toEqual(["Draw", "End turn", "Undo", "Sort", "Clear selection"]);
			});

			it("does nothing with H, but sorts with S", async () => {
				await openWithout();
				announced();
				await key("h");
				await key("h");
				expect(hinted()).toEqual([]);
				expect(element.querySelector(".rq-hinted")).toBeNull();
				expect(text(".last")).toBe("");
				expect(announced()).toBe("");
				expect(toast()).toBeUndefined();
				expect(melds()).toEqual([RUN, GROUP]);
				await key("s");
				expect(rack()).toEqual(["r10a", "b01a", "k01a"]);
			});
		});

		it("has hints when an older server doesn't say it", async () => {
			await openGame(["r10a", "k01a"], { lobby: { ...playing.lobby, hints: undefined } });
			expect(button("Hint").disabled).toBe(false);
			await key("h");
			expect(hinted()).toEqual(["r10a"]);
		});

		it("does everything with keys", async () => {
			await openGame(["r10a", "k01a", "b01a"]);
			await key("s");
			expect(rack()).toEqual(["r10a", "b01a", "k01a"]);
			await click(tile("r10a"));
			expect(selected()).toBe(1);
			await key("Escape");
			expect(selected()).toBe(0);

			await click(tile("r10a"));
			await click(tile("r09b"));
			await key("z");
			expect(melds()[0]).toEqual(RUN);
			await key("Enter");
			expect(socket.sent).toEqual([]);
			await click(tile("r10a"));
			await click(tile("r09b"));
			await key("Enter");
			expect(socket.sent).toEqual([{ type: "play", table: [[...RUN, "r10a"], GROUP] }]);
		});

		it("draws with a key, but not from a text field", async () => {
			await openGame();
			const input = document.createElement("input");
			element.append(input);
			await key("d", input);
			expect(socket.sent).toEqual([]);
			await key("d");
			expect(socket.sent).toEqual([{ type: "draw" }]);
			expect(dialog()).toBeNull();
		});

		it("does nothing with keys when it isn't my turn, but sorts", async () => {
			await openGame(["r10a", "k01a", "b01a"], { game: { ...playing.game!, turn_seat: 0 } });
			for (const name of ["d", "Enter", "z", "h", "Escape"]) {
				await key(name);
			}
			expect(socket.sent).toEqual([]);
			expect(hinted()).toEqual([]);
			await key("s");
			expect(rack()).toEqual(["r10a", "b01a", "k01a"]);
			await click(button("Menu"));
			expect(row("Draw").disabled).toBe(true);
			expect(row("Sort").disabled).toBe(false);
		});

		it.each([
			["the key", () => key("d")],
			["the menu", () => click(button("Menu")).then(() => click(row("Draw")))],
		])("asks before it draws after a move, with %s", async (_, draw) => {
			await openGame(["r10a", "k01a"]);
			await click(tile("r10a"));
			await click(tile("r09b"));
			await draw();
			expect(question()).toBe("Take your tiles back and draw?");
			expect(document.activeElement).toBe(button("Keep playing"));
			await click(button("Keep playing"));
			expect(dialog()).toBeNull();
			expect(melds()[0]).toEqual([...RUN, "r10a"]);
			expect(socket.sent).toEqual([]);

			await draw();
			// The keys wait for the answer.
			await key("Enter");
			await key("z");
			expect(melds()[0]).toEqual([...RUN, "r10a"]);
			await click(button("Take back and draw"));
			expect(dialog()).toBeNull();
			expect(melds()[0]).toEqual(RUN);
			expect(rack()).toEqual(["r10a", "k01a"]);
			expect(socket.sent).toEqual([{ type: "draw" }]);
		});

		it("takes the question back when my turn ends", async () => {
			await openGame(["r10a", "k01a"]);
			await click(tile("r10a"));
			await click(tile("r09b"));
			await key("d");
			expect(dialog()).not.toBeNull();
			await receive({ ...playing, version: 98, game: { ...playing.game!, turn_seat: 0 } });
			expect(dialog()).toBeNull();
			expect(socket.sent).toEqual([]);
		});

		it("splits a meld with a double-click, and joins it again with its line", async () => {
			await openGame(["r10a"]);
			const gap = element.querySelector(".meld app-tile-gap button")!;
			for (const detail of [1, 2]) {
				gap.dispatchEvent(new MouseEvent("click", { bubbles: true, detail }));
				await settle();
			}
			expect(melds()).toEqual([["r07a"], ["r08a", "r09b"], GROUP]);
			expect(selected()).toBe(0);
			const badges = [...element.querySelectorAll("app-meld-badge")];
			expect(badges.map((one) => one.getAttribute("aria-label"))).toEqual([
				"This meld isn't valid.",
				"This meld isn't valid.",
			]);

			await click(element.querySelectorAll<HTMLElement>(".meld .line")[1]);
			expect(selected()).toBe(2);
			await click(tile("r07a"));
			expect(melds()).toEqual([RUN, GROUP]);
			expect(element.querySelector("app-meld-badge")).toBeNull();
		});

		it("splits a long meld with a press on a grip, and Undo joins it again", async () => {
			await openGame(["r10a"], { game: { ...playing.game!, table: [LONG, GROUP] } });
			announced();
			await click(button("Split between blue 5 and blue 6"));
			expect(melds()).toEqual([LONG.slice(0, 3), LONG.slice(3), GROUP]);
			expect(document.activeElement).toBe(tile("b06a"));
			expect(announced()).toBe(
				"Split. Meld 1, run, blue 3 to 5, valid. Meld 2, run, blue 6 to 8, valid.",
			);
			expect(element.querySelector(".rq-seam")).toBeNull();
			await click(button("Undo"));
			expect(melds()).toEqual([LONG, GROUP]);
			expect(element.querySelectorAll(".rq-seam").length).toBe(1);
		});

		it("has no grips while a tile is selected, or when it isn't my turn", async () => {
			const game = { ...playing.game!, table: [LONG, GROUP] };
			await openGame(["r10a"], { game });
			await click(tile("r10a"));
			expect(element.querySelector(".rq-seam")).toBeNull();
			await key("Escape");
			expect(element.querySelector(".rq-seam")).not.toBeNull();
			await receive({ ...playing, version: 98, game: { ...game, turn_seat: 0 } });
			expect(element.querySelector(".rq-seam")).toBeNull();
		});
	});

	it("shows the first meld until I have melded", async () => {
		await openGame(undefined, { you: { ...playing.you, melded: false } });
		expect(text(".meter")).toBe("First meld: 0 of 30");
	});

	it("is read-only when it isn't my turn, but the rack isn't", async () => {
		await openGame(["r10a", "k01a"], { game: { ...playing.game!, turn_seat: 0 } });
		expect(mainButton()).toBeNull();
		expect(text(".waiting")).toBe("Waiting for Ada");
		expect(element.querySelector("app-game-table button")).toBeNull();
		await click(tile("k01a"));
		await click(button("Put at the start of the rack"));
		const rack = [...element.querySelectorAll("app-tile-rack [data-tile]")];
		expect(rack.map((one) => one.getAttribute("data-tile"))).toEqual(["k01a", "r10a"]);
	});

	it("shows why a play was refused, twice if need be, and keeps the draft", async () => {
		await openGame(["r10a"]);
		await click(tile("r10a"));
		await click(tile("r09b"));
		announced();
		for (let i = 1; i <= 2; i++) {
			await click(mainButton()!);
			expect(socket.sent.length).toBe(i);
			const before = liveRegions()[0].textContent;
			socket.refuse("invalid_play", "A meld on the table is not valid.");
			await settle();
			expect(toast()).toBe("A meld on the table is not valid.");
			// Read out each time.
			expect(announced()).toBe("A meld on the table is not valid.");
			expect(liveRegions()[0].textContent).not.toBe(before);
			expect(melds()[0]).toEqual([...RUN, "r10a"]);
			expect(mainButton()?.getAttribute("aria-disabled")).toBeNull();
		}
	});

	it("doesn't show an error from before", async () => {
		socket.receive(playing);
		socket.refuse("not_ready", "Not everyone is ready.");
		await open();
		expect(toast()).toBeUndefined();
	});

	describe("the turn", () => {
		const ADA_DREW: LastMove = { seat: 0, action: "draw", tiles: [] };
		const MY_TIMEOUT: LastMove = { seat: 1, action: "timeout", tiles: [] };
		const at = (time: string) => `2030-01-01T${time}Z`;
		const withGame = (game: Partial<GameState>, rack = playing.you.rack): StateMessage => ({
			...playing,
			you: { ...playing.you, rack },
			game: { ...playing.game!, ...game },
		});
		const banner = () => text(".rq-turn-banner:not(.leaving)");
		/** Whose pill is the large one. */
		const onTurn = () =>
			[...element.querySelectorAll("app-player-pill .current .name")].map((one) =>
				one.textContent?.trim(),
			);
		/** What is gone of each ring, by whose pill it is around. */
		const rings = () =>
			[...element.querySelectorAll("rq-timer-ring")].map((one) => [
				one.closest(".player")?.querySelector(".name")?.textContent?.trim(),
				one.querySelector(".left")?.getAttribute("stroke-dashoffset"),
			]);
		const line = () =>
			element.querySelector<HTMLElement>(".shelf .backing app-turn-line .left");

		beforeEach(() => {
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
			vi.setSystemTime(at("12:00:00"));
		});

		afterEach(() => {
			TestBed.resetTestingModule();
			vi.useRealTimers();
			vi.restoreAllMocks();
		});

		async function pass(ms: number): Promise<void> {
			vi.advanceTimersByTime(ms);
			await settle();
		}

		it("shows my time around my pill and on top of the shelf", async () => {
			await openGame(undefined, withGame({ turn_ends_at: at("12:01:00") }));
			expect(onTurn()).toEqual(["You"]);
			expect(rings()).toEqual([["You", "0"]]);
			expect(line()?.style.transform).toBe("scaleX(1)");
			await pass(30_000);
			expect(rings()).toEqual([["You", "0.5"]]);
			expect(line()?.style.transform).toBe("scaleX(0.5)");
			expect(line()?.classList).not.toContain("urgent");
			await pass(20_000);
			expect(line()?.classList).toContain("urgent");
			expect(element.querySelector("rq-timer-ring.bad")).not.toBeNull();
		});

		it("shows the time of another player only around their pill", async () => {
			await openGame(undefined, withGame({ turn_ends_at: at("12:00:45"), turn_seat: 0 }));
			expect(onTurn()).toEqual(["Ada"]);
			expect(rings()).toEqual([["Ada", "0.25"]]);
			expect(line()).toBeNull();
		});

		it("has no ring and no line without a timer", async () => {
			await openGame(undefined, {
				...withGame({ turn_ends_at: at("12:01:00") }),
				lobby: { ...playing.lobby, turn_seconds: 0 },
			});
			expect(onTurn()).toEqual(["You"]);
			expect(rings()).toEqual([]);
			expect(line()).toBeNull();
		});

		it("begins with a banner, also in the title of a tab in the background", async () => {
			const before = document.title;
			await openGame(undefined, withGame({ turn_seat: 0 }));
			expect(banner()).toBeUndefined();
			vi.spyOn(document, "hidden", "get").mockReturnValue(true);
			await receive(withGame({}));
			expect(banner()).toBe("Your turn");
			expect(document.title).toBe("Your turn · Rummi Q");
			await pass(BANNER_MS);
			expect(banner()).toBeUndefined();
			await receive(withGame({ turn_seat: 0 }));
			expect(document.title).toBe(before);
		});

		it("says my turn once, and shows no second banner after a reconnect", async () => {
			await openGame(undefined, withGame({ turn_seat: 0 }));
			announced();
			await receive({ ...withGame({}), version: 42 });
			expect(banner()).toBe("Your turn");
			// Only the live region is read out.
			expect(element.querySelector(".rq-turn-banner")?.getAttribute("aria-hidden")).toBe(
				"true",
			);
			expect(announced().match(/Your turn/g)?.length).toBe(1);
			await pass(BANNER_MS);
			expect(banner()).toBeUndefined();
			socket.status.set("reconnecting");
			await settle();
			await receive({ ...withGame({}), version: 43 });
			socket.status.set("open");
			await settle();
			expect(banner()).toBeUndefined();
		});

		it("lets presses through the banner and the news", async () => {
			const banners = await readText("src/styles/_turn.css");
			expect(banners).toMatch(/^\.rq-turn-banner \{[^}]*pointer-events: none;/m);
			const css = await readText("src/app/pages/game-page/game-page.css");
			expect(css).toMatch(/^\.last \{[^}]*height: 0;[^}]*pointer-events: none;/m);
			expect(css).toMatch(/^\.last-move \{[^}]*font-size: var\(--fs-15\);/m);
		});

		it("slides the banner in and out, and only fades it with reduced motion", async () => {
			// Global: Angular renames the keyframes of a component, but not every use of them.
			expect(await readText("src/app/pages/game-page/game-page.css")).not.toContain(
				"turn-banner",
			);
			const css = await readText("src/styles/_turn.css");
			const start = css.indexOf("@media (prefers-reduced-motion: reduce)");
			expect(start).toBeGreaterThan(-1);
			const normal = css.slice(0, start);
			const reduced = css.slice(start);
			expect(normal).toMatch(/^\.rq-turn-banner \{[^}]*\sanimation: rq-turn-banner-in /m);
			expect(normal).toMatch(
				/^\.rq-turn-banner\.leaving \{\s*animation: rq-turn-banner-out /m,
			);
			for (const place of [String.raw`\t`, String.raw`\[data-motion="reduced"\] `]) {
				const selector = String.raw`^${place}\.rq-turn-banner`;
				expect(reduced).toMatch(
					new RegExp(
						String.raw`${selector} \{\s*animation: rq-turn-banner-fade-in `,
						"m",
					),
				);
				expect(reduced).toMatch(
					new RegExp(
						String.raw`${selector}\.leaving \{\s*animation: rq-turn-banner-fade-out `,
						"m",
					),
				);
			}
			for (const name of ["in", "out", "fade-in", "fade-out"]) {
				expect(css).toContain(`@keyframes rq-turn-banner-${name} {`);
			}
			expect(css).not.toMatch(/^\s*--[\w-]+:/m);
		});

		it("says for 4 seconds what another player did", async () => {
			await openGame(undefined, withGame({ turn_seat: 0 }));
			expect(text(".last")).toBe("");
			expect(announced()).toBe("Ada's turn.");
			await receive({ ...withGame({ last: ADA_DREW, turn_seat: 2 }), version: 42 });
			expect(text(".last")).toBe("Ada drew a tile");
			expect(announced()).toBe("Ada drew a tile. Bot Juno's turn.");
			await pass(LINE_MS);
			expect(text(".last")).toBe("");
		});

		describe("of another player", () => {
			const PLAYED: LastMove = { seat: 0, action: "play", tiles: ["r10a"] };
			const played = () => ({
				...withGame({ last: PLAYED, table: [[...RUN, "r10a"], GROUP], turn_seat: 2 }),
				version: 42,
			});

			async function arrange(table: string[][]): Promise<void> {
				socket.arrange(0, table);
				await settle();
			}

			it("shows the move while it is made, and then the finished one", async () => {
				await openGame(undefined, withGame({ turn_seat: 0 }));
				announced();
				const step = [["r07a", "r08a"], GROUP, ["r09b", "r10a"]];
				await arrange(step);
				expect(melds()).toEqual(step);
				expect(text(".last")).toBe("Ada is moving tiles");
				expect(announced()).toBe("Ada is moving tiles");
				expect(element.querySelector(".meld.bad, app-meld-badge")).toBeNull();
				expect(element.querySelector("app-game-table button")).toBeNull();
				expect(element.querySelectorAll("rq-tile.state-placing").length).toBe(1);

				await pass(2 * LINE_MS);
				await arrange([[...RUN, "r10a"], GROUP]);
				expect(text(".last")).toBe("Ada is moving tiles");
				expect(announced()).toBe("");

				await receive(played());
				expect(melds()).toEqual([[...RUN, "r10a"], GROUP]);
				expect(text(".last")).toBe("Ada played 1 tile");
				expect(announced()).toBe("Ada played red 10. Bot Juno's turn.");
				expect(element.querySelector("rq-tile.state-placing")).toBeNull();
				expect(element.querySelectorAll("rq-tile.state-played").length).toBe(1);
				await pass(LINE_MS);
				expect(text(".last")).toBe("");
			});

			it("shows only the finished move with a server that doesn't tell more", async () => {
				await openGame(undefined, withGame({ turn_seat: 0 }));
				announced();
				expect(text(".last")).toBe("");
				expect(melds()).toEqual([RUN, GROUP]);
				await receive(played());
				expect(melds()).toEqual([[...RUN, "r10a"], GROUP]);
				expect(text(".last")).toBe("Ada played 1 tile");
				expect(announced()).toBe("Ada played red 10. Bot Juno's turn.");
			});
		});

		it("shows my table to the others while I build my turn", async () => {
			await openGame(["r10a", "k01a"]);
			await click(tile("r10a"));
			await click(tile("r09b"));
			expect(socket.arranged).toEqual([]);
			await pass(1000);
			expect(socket.arranged).toEqual([[[...RUN, "r10a"], GROUP]]);
			await click(button("Undo"));
			await pass(1000);
			expect(socket.arranged.slice(1)).toEqual([[RUN, GROUP]]);
			expect(socket.sent).toEqual([]);
		});

		it("drops my moves when my time runs out, and says so once", async () => {
			await openGame(["r10a", "k01a"]);
			await click(tile("r10a"));
			await click(tile("r09b"));
			announced();
			const next = {
				...withGame({ last: MY_TIMEOUT, turn_seat: 2 }, ["r10a", "k01a", "p01a"]),
				version: 42,
			};
			await receive(next);
			expect(melds()).toEqual([RUN, GROUP]);
			expect(tile("r10a").closest("app-tile-rack")).not.toBeNull();
			expect(toast()).toBe("Time ran out. You drew a tile.");
			expect(announced()).toBe("Time ran out. You drew orange 1. Bot Juno's turn.");
			await pass(TOAST_MS);
			expect(toast()).toBeUndefined();
			// Old news isn't read again.
			expect(announced()).toBe("");
			await receive({ ...next, version: 50 });
			expect(toast()).toBeUndefined();
		});

		it("says that I passed when the pool is empty", async () => {
			await openGame(["r10a"], withGame({ pool: 0 }, ["r10a"]));
			await receive(withGame({ pool: 0, last: MY_TIMEOUT, turn_seat: 2 }, ["r10a"]));
			expect(toast()).toBe("Time ran out. You passed.");
		});
	});

	describe("the connection", () => {
		let onLine: boolean;

		beforeEach(() => {
			onLine = true;
			vi.spyOn(navigator, "onLine", "get").mockImplementation(() => onLine);
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		});

		afterEach(() => {
			TestBed.resetTestingModule();
			vi.useRealTimers();
			vi.restoreAllMocks();
		});

		async function setStatus(status: "open" | "reconnecting"): Promise<void> {
			socket.status.set(status);
			await settle();
		}

		async function setNetwork(online: boolean): Promise<void> {
			onLine = online;
			window.dispatchEvent(new Event(online ? "online" : "offline"));
			await settle();
		}

		it("says when it is lost and when it is back", async () => {
			await openGame();
			announced();
			expect(text(".banner")).toBeUndefined();
			await setStatus("reconnecting");
			expect(text(".banner")).toBe("Reconnecting…");
			expect(announced()).toBe("Reconnecting…");
			await setNetwork(false);
			expect(text(".banner")).toBe("You're offline");
			expect(announced()).toBe("You're offline");
			await setNetwork(true);
			announced();
			await setStatus("open");
			expect(text(".banner")).toBe("Back online");
			expect(announced()).toBe("Back online");
			vi.advanceTimersByTime(BACK_MS);
			await settle();
			expect(text(".banner")).toBeUndefined();
			expect(announced()).toBe("");
		});

		it.each([
			["reconnecting", () => setStatus("reconnecting")],
			["offline", () => setNetwork(false)],
		])("blocks everything but the menu while %s, and keeps my moves", async (_, lose) => {
			await openGame(["r10a", "k01a"]);
			await click(tile("r10a"));
			await click(tile("r09b"));
			await lose();
			expect(element.querySelector("app-game-table button")).toBeNull();
			for (const label of ["Undo", "Sort by colour", "Hint"]) {
				expect(button(label).disabled).toBe(true);
			}
			expect(mainButton()?.getAttribute("aria-disabled")).toBe("true");
			await click(mainButton()!);
			await click(tile("k01a"));
			for (const key of ["d", "Enter", "z", "s", "h"]) {
				document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
			}
			await settle();
			expect(melds()).toEqual([[...RUN, "r10a"], GROUP]);
			expect(element.querySelector('[aria-pressed="true"]')).toBeNull();
			expect(socket.sent).toEqual([]);
			await click(button("Menu"));
			expect(button("Leave game").disabled).toBe(false);
		});

		it("gives up a drag without a move", async () => {
			await openGame(["r10a", "k01a"]);
			const init = { pointerType: "mouse", isPrimary: true, bubbles: true, buttons: 1 };
			tile("r10a").dispatchEvent(new PointerEvent("pointerdown", init));
			window.dispatchEvent(new PointerEvent("pointermove", { ...init, clientX: 50 }));
			await settle();
			expect(element.querySelector("rq-drag-layer rq-tile")).not.toBeNull();
			await setStatus("reconnecting");
			expect(element.querySelector("rq-drag-layer rq-tile")).toBeNull();
			window.dispatchEvent(new PointerEvent("pointerup", { ...init, clientX: 50 }));
			await settle();
			expect(melds()).toEqual([RUN, GROUP]);
		});

		it("goes on with my moves after it, unless the table is another one", async () => {
			await openGame(["r10a", "k01a"]);
			await click(tile("r10a"));
			await click(tile("r09b"));
			const mine = { ...playing, you: { ...playing.you, rack: ["k01a", "r10a"] } };
			await setStatus("reconnecting");
			await receive({ ...mine, version: 42 });
			expect(melds()).toEqual([[...RUN, "r10a"], GROUP]);
			await setStatus("reconnecting");
			await receive({ ...mine, version: 43, game: { ...playing.game!, table: [RUN] } });
			expect(melds()).toEqual([RUN]);
		});

		it("ends when the lobby is gone, also with the menu open", async () => {
			await openGame();
			await click(button("Menu"));
			announced();
			lobbyInfo.mockRejectedValue(new ApiError("not_found", "Lobby not found."));
			socket.drop();
			await settle();
			await settle();
			expect(text("h1")).toBe("This game ended while you were away.");
			expect(announced()).toMatch(/This game ended while you were away\.$/);
			expect(document.activeElement).toBe(element.querySelector("h1"));
			expect(element.querySelector("dialog")).toBeNull();
			expect(element.querySelector("app-game-table")).toBeNull();
			expect(text(".banner")).toBeUndefined();
			expect(socket.status()).toBe("closed");
			await click(button("Back to start"));
			expect(url()).toBe("/");
		});

		it("ends with a message instead of the game, and a way home", async () => {
			await openGame();
			announced();
			socket.refuse("game_in_progress", "Server text.", true);
			await settle();
			expect(text("app-final-error h1")).toBe("This game has already started.");
			expect(announced()).toBe("This game has already started.");
			expect(document.activeElement).toBe(element.querySelector("app-final-error h1"));
			expect(text(".banner")).toBeUndefined();
			expect(element.querySelector("app-game-table")).toBeNull();
			expect(element.querySelectorAll(".btn-accent").length).toBe(1);
			await click(button("Back to start"));
			expect(url()).toBe("/");
		});

		it("lets the browser ask before a running game is closed, until I leave", async () => {
			const asks = () => {
				const event = new Event("beforeunload", { cancelable: true });
				window.dispatchEvent(event);
				return event.defaultPrevented;
			};
			await openGame();
			expect(asks()).toBe(true);
			await click(button("Menu"));
			await click(button("Leave game"));
			expect(asks()).toBe(false);
		});
	});

	describe("the end", () => {
		const sheet = () => element.querySelector("app-game-over");
		const points = () =>
			[...element.querySelectorAll("app-game-over .points")].map((one) => one.textContent);
		const pulsing = () =>
			[...element.querySelectorAll(".pulse .name")].map((one) => one.textContent);
		const inert = () =>
			["app-game-table", ".shelf"].map((one) =>
				element.querySelector(one)?.hasAttribute("inert"),
			);
		const lost = () => ({ ...finished, result: { ...finished.result!, winner_seat: 0 } });
		const asHost = (state: StateMessage) => ({
			...state,
			lobby: { ...state.lobby, host_seat: 1 },
		});

		async function frame(ms: number): Promise<void> {
			frames.run(ms);
			await settle();
		}

		it("celebrates my win: a sheet, scores that count, and confetti", async () => {
			await openGame();
			expect(inert()).toEqual([false, false]);
			announced();
			await receive(finished);
			expect(text("app-game-over h2")).toBe("You win!");
			expect(text("app-game-over .reason")).toBe("You played every tile.");
			expect(document.activeElement).toBe(element.querySelector("app-game-over h2"));
			// In the dialog, because everything around it is silent.
			expect(liveRegions()[0].closest("dialog")).toBe(
				element.querySelector("app-game-over dialog"),
			);
			expect(announced()).toBe("You played red 10. You win.");
			await receive({ ...finished, version: 98 });
			expect(announced()).toBe("");
			expect(canvas.raised).toBe(1);
			expect(canvas.calls).toEqual(["open"]);
			expect(pulsing()).toEqual([]);
			expect(points()).toEqual(["0", "0", "0"]);
			await frame(0);
			await frame(800);
			expect(points()).toEqual(["58", "-21", "-37"]);
		});

		it("dims the game, but not the sheet and the news, and takes the buttons of the turn away", async () => {
			await openGame();
			// A loser may still get their tiles from the server.
			await receive({ ...lost(), you: { ...finished.you, rack: ["r01a"] } });
			expect(inert()).toEqual([true, true]);
			expect(element.querySelectorAll(".dimmed").length).toBe(2);
			expect(sheet()?.closest("[inert]")).toBeNull();
			expect(liveRegions()[0].closest("[inert]")).toBeNull();
			expect(element.querySelector("app-turn-controls")).toBeNull();
			expect(element.querySelector("app-tile-rack rq-tile")).toBeNull();
		});

		it("lets the winner's pill pulse when it isn't me, without confetti", async () => {
			await openGame();
			await receive(lost());
			expect(text("app-game-over h2")).toBe("Ada wins");
			expect(pulsing()).toEqual(["Ada"]);
			expect(canvas.calls).toEqual([]);
		});

		it("starts nothing again when the same end comes again", async () => {
			await openGame();
			await receive(finished);
			await frame(0);
			await frame(800);
			const before = sheet();
			await receive({ ...finished, version: 98 });
			expect(sheet()).toBe(before);
			expect(points()).toEqual(["58", "-21", "-37"]);
			expect(frames.pending).toBe(0);
			expect(canvas.calls).toEqual(["open"]);
		});

		it("only shows an end that was there before me", async () => {
			socket.receive(finished);
			await open();
			expect(points()).toEqual(["58", "-21", "-37"]);
			expect(canvas.calls).toEqual([]);
			expect(pulsing()).toEqual([]);
			expect(text("app-game-over .away")).toBeUndefined();
		});

		it("says when it ended while I was away, without confetti", async () => {
			await openGame();
			socket.drop();
			await settle();
			await receive({ ...finished, version: 98 });
			expect(text("app-game-over .away")).toBe("This game ended while you were away.");
			expect(canvas.calls).toEqual([]);
			expect(points()).toEqual(["58", "-21", "-37"]);
		});

		it("has no confetti with reduced motion, but a glow", async () => {
			motion.set("off");
			await openGame();
			await receive(finished);
			expect(canvas.calls).toEqual([]);
			expect(points()).toEqual(["58", "-21", "-37"]);
			expect(element.querySelector("app-game-over .glow")).not.toBeNull();
		});

		it("lets the host play again, and the sheet goes with the new game", async () => {
			await openGame();
			await receive(asHost(finished));
			expect(element.querySelectorAll(".btn-accent").length).toBe(1);
			await click(button("Play again"));
			expect(socket.sent).toEqual([{ type: "rematch" }]);
			expect(button("Play again").disabled).toBe(true);
			expect(canvas.isOpen).toBe(true);
			announced();

			await receive(asHost({ ...playing, version: 98 }));
			expect(announced()).toBe("Your turn.");
			expect(liveRegions()[0].parentElement).toBe(home);
			expect(sheet()).toBeNull();
			expect(canvas.isOpen).toBe(false);
			expect(inert()).toEqual([false, false]);
			expect(element.querySelector(".dimmed")).toBeNull();
			expect(element.querySelectorAll("app-tile-rack rq-tile").length).toBe(6);
			expect(mainButton()?.textContent?.trim()).toBe("Draw");
			expect(document.activeElement).toBe(element.querySelector("h1"));

			await receive({ ...finished, version: 99 });
			expect(canvas.calls).toEqual(["open", "close", "open"]);
		});

		it("says who won once, also when the menu was open", async () => {
			await openGame();
			await click(button("Menu"));
			announced();
			await receive(finished);
			expect(liveRegions().length).toBe(1);
			expect(liveRegions()[0].closest("app-game-over dialog")).not.toBeNull();
			expect(announced()).toBe("You played red 10. You win.");
		});

		it("shows the table with Escape, and the result again", async () => {
			await openGame();
			await receive(finished);
			announced();
			const escape = new Event("cancel", { cancelable: true });
			element.querySelector("app-game-over dialog")?.dispatchEvent(escape);
			await settle();
			expect(escape.defaultPrevented).toBe(true);
			expect(sheet()).toBeNull();
			expect(inert()).toEqual([false, false]);
			expect(liveRegions()[0].parentElement).toBe(home);
			await click(button("Show result"));
			expect(text("app-game-over h2")).toBe("You win!");
			// It is no news any more.
			expect(announced()).toBe("");
		});

		it("shows and says in the dialog why there is no new game", async () => {
			await openGame();
			await receive(asHost(finished));
			announced();
			await click(button("Play again"));
			socket.refuse("not_host", "Only the host can do this.");
			await settle();
			const dialog = element.querySelector("app-game-over dialog");
			expect(text("app-game-over .error")).toBe("Only the host can do this.");
			const described = dialog?.getAttribute("aria-describedby")?.split(" ");
			expect(described).toContain(element.querySelector("app-game-over .error")?.id);
			expect(liveRegions()[0].closest("dialog")).toBe(dialog);
			expect(announced()).toBe("Only the host can do this.");
		});

		it("lets the others wait, or leave", async () => {
			await openGame();
			await receive(finished);
			expect(text("app-game-over .waiting")).toBe("Waiting for the host…");
			expect(element.querySelector(".btn-accent")).toBeNull();
			await click(button("Leave"));
			expect(socket.calls).toEqual([{ type: "leave" }, "close"]);
			expect(url()).toBe("/");
			expect(canvas.isOpen).toBe(false);
		});
	});

	describe("with the keyboard only", () => {
		const focused = () => document.activeElement ?? expect.fail("No focus");
		const focusedTile = () => focused().getAttribute("data-tile");
		const press = (name: string, more: KeyboardEventInit = {}) => key(name, focused(), more);
		const isMarked = () => element.querySelector(".rq-line-before, .rq-line-after") !== null;

		/** Opens the game with the focus on the first tile of the rack, through the skip link. */
		async function start(rack = ["r10a", "k01a", "p02a"], more: Partial<StateMessage> = {}) {
			await openGame(rack, more);
			await click(element.querySelector<HTMLElement>(".skip-link")!);
			announced();
		}

		it("skips to the rack with the first link of the page", async () => {
			await start();
			const first = element.querySelector("a[href], button, [tabindex]");
			expect(first?.textContent).toBe("Skip to your rack");
			expect(focusedTile()).toBe("r10a");
		});

		it("plays a turn: picks up, moves the cursor, drops and ends the turn", async () => {
			await start();
			// Nothing is laid out here, and the line needs to know the row.
			RUN.forEach((id, i) => {
				const rect = new DOMRect(i * 44, 100, 40, 50);
				vi.spyOn(tile(id), "getBoundingClientRect").mockReturnValue(rect);
			});
			const pickUp = await press(" ");
			expect(pickUp.defaultPrevented).toBe(true);
			expect(announced()).toBe("You picked up red 10. New meld.");
			expect(tile("r10a").classList).toContain("rq-carried");

			await press("ArrowUp");
			expect(announced()).toBe("Meld 2, position 1.");
			await press("ArrowUp");
			await press("End");
			expect(announced()).toMatch(/Meld 1, position 4\.$/);
			expect(isMarked()).toBe(true);
			// Nothing moves before the drop, and the focus stays.
			expect(melds()).toEqual([RUN, GROUP]);
			expect(focusedTile()).toBe("r10a");

			await press(" ");
			expect(announced()).toBe("Dropped in meld 1, position 4.");
			expect(melds()).toEqual([[...RUN, "r10a"], GROUP]);
			expect(isMarked()).toBe(false);
			expect(element.querySelector(".rq-carried")).toBeNull();
			expect(focusedTile()).toBe("r10a");
			expect(focused().closest(".meld")).not.toBeNull();

			mainButton()?.focus();
			await press("Enter");
			mainButton()?.click();
			await settle();
			expect(socket.sent).toEqual([{ type: "play", table: [[...RUN, "r10a"], GROUP] }]);
		});

		it("says which meld is wrong after a drop, and when the turn can't end", async () => {
			await start();
			await press(" ");
			await press("ArrowUp");
			announced();
			await press("Enter");
			const said = announced();
			expect(said).toMatch(/^Dropped in meld 2, position 1\. Meld 2 is not valid: \w.*\.$/);
			await click(mainButton()!);
			expect(announced()).toMatch(/^Meld 2 is not valid: /);
			expect(socket.sent).toEqual([]);
		});

		it.each<[string, () => Promise<unknown>]>([
			["Escape", () => press("Escape")],
			["Tab", () => press("Tab")],
			["the focus somewhere else", async () => mainButton()?.focus()],
		])("puts the tile back with %s", async (_, act) => {
			await start();
			await press(" ");
			await press("ArrowUp");
			announced();
			await act();
			await settle();
			expect(announced()).toBe("Cancelled.");
			expect(isMarked()).toBe(false);
			expect(element.querySelector(".rq-carried")).toBeNull();
			expect(melds()).toEqual([RUN, GROUP]);
		});

		it("lets Tab go on while a tile is held", async () => {
			await start();
			await press(" ");
			expect((await press("Tab")).defaultPrevented).toBe(false);
		});

		it("selects more tiles with Shift and Space, and moves them together", async () => {
			await start(["k01a", "k02a", "k03a"]);
			for (const next of ["ArrowRight", "ArrowRight", ""]) {
				await press(" ", { shiftKey: true });
				if (next) {
					await press(next);
				}
			}
			expect(element.querySelectorAll('[aria-pressed="true"]').length).toBe(3);
			announced();
			await press(" ");
			expect(announced()).toBe("You picked up black 1, black 2, black 3. New meld.");
			await press("Enter");
			expect(melds()[2]).toEqual(["k01a", "k02a", "k03a"]);
			expect(announced()).toBe("Dropped in a new meld, meld 3.");
		});

		it("lets go when my turn ends", async () => {
			await start();
			await press(" ");
			announced();
			const last: LastMove = { seat: 1, action: "timeout", tiles: [] };
			await receive({
				...playing,
				version: 42,
				you: { ...playing.you, rack: ["r10a", "k01a", "p02a", "b05a"] },
				game: { ...playing.game!, last, turn_seat: 0 },
			});
			const said = announced();
			expect(said).toContain("Time ran out. You drew blue 5. Ada's turn.");
			expect(said).toContain("Cancelled.");
			expect(element.querySelector(".rq-carried")).toBeNull();
			await press(" ");
			expect(announced()).toBe("You can move tiles on your turn.");
		});

		it("reads the table when it isn't my turn", async () => {
			await start(undefined, { game: { ...playing.game!, turn_seat: 0 } });
			element.querySelector<HTMLElement>('app-game-table [tabindex="0"]')?.focus();
			expect(focusedTile()).toBe("r07a");
			await press("ArrowDown");
			expect(focusedTile()).toBe("b11a");
			await press("End");
			expect(focused().getAttribute("aria-label")).toBe("joker");
		});
	});

	it("names its parts, and explains the keys", async () => {
		await openGame();
		const parts = [...element.querySelectorAll('[role="region"]')].map((one) =>
			one.getAttribute("aria-label"),
		);
		expect(parts).toEqual(["Top bar", "Table", "Rack", "Actions"]);
		for (const one of element.querySelectorAll('[role="application"]')) {
			expect(one.getAttribute("aria-describedby")).toBe("keys-help");
		}
		expect(text("#keys-help")).toContain("Space picks a tile up");
	});

	it("says inside the open menu that it is my turn", async () => {
		await openGame(undefined, { game: { ...playing.game!, turn_seat: 0 } });
		announced();
		await click(button("Menu"));
		await receive({ ...playing, version: 42 });
		expect(liveRegions().length).toBe(1);
		expect(liveRegions()[0].closest("#game-menu")).not.toBeNull();
		expect(announced()).toMatch(/Your turn\.$/);
	});

	it("tells no old moves after a reconnect", async () => {
		await openGame(undefined, { game: { ...playing.game!, turn_seat: 0 } });
		socket.status.set("reconnecting");
		await settle();
		announced();
		socket.receive({ ...playing, version: 50 });
		socket.status.set("open");
		await settle();
		const said = announced();
		expect(said).toContain("Your turn.");
		expect(said).not.toContain("played");
	});

	it("leaves: tells the server, closes, and goes home", async () => {
		await openGame();
		await click(button("Menu"));
		await click(button("Leave game"));
		expect(socket.calls).toEqual([{ type: "leave" }, "close"]);
		expect(url()).toBe("/");
	});
});
