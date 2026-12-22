import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, Router, withComponentInputBinding } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { ApiError } from "../../shared/api/api-error";
import { GameSocket } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { StateMessage } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { ConfettiCanvas } from "../../shared/confetti/confetti-canvas";
import { LONG_PRESS_MS } from "../../shared/long-press";
import { FRAMES } from "../../shared/motion/frames";
import { type MotionSetting, SettingsService } from "../../shared/services/settings.service";
import { FakeConfettiCanvas } from "../../shared/testing/fake-confetti-canvas";
import { fakeDialog } from "../../shared/testing/fake-dialog";
import { FakeFrames } from "../../shared/testing/fake-frames";
import {
	FakeGameSocket,
	finishedExample,
	playingExample,
	waitingExample,
} from "../../shared/testing/fake-game-socket";
import { ThemeService } from "../../shared/theme/theme-service";
import { GamePage } from "./game-page";
import { RACK_STORAGE } from "./game-store";

const CODE = "K7QM2P";
const RUN = ["r07a", "r08a", "r09b"];
const GROUP = ["b11a", "k11a", "j1"];

@Component({ template: "" })
class Blank {}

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
	const motion = signal<MotionSetting>("on");

	beforeAll(async () => {
		playing = await playingExample();
		finished = await finishedExample();
		waiting = await waitingExample();
	});

	beforeEach(() => {
		motion.set("on");
		canvas = new FakeConfettiCanvas();
		frames = new FakeFrames();
		socket = new FakeGameSocket();
		lobbyInfo =vi.fn(() => Promise.resolve());
	});

	/** Opens the page through the router, as the app does. */
	async function open(url = `/game/${CODE}`): Promise<void> {
		const storage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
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
				{ provide: SessionService, useValue: { forget: () => undefined } },
				{ provide: RACK_STORAGE, useValue: () => storage },
				{ provide: ThemeService, useValue: { theme: signal("system") } },
				{ provide: SettingsService, useValue: { motion, sound: signal(false) } },
				{ provide: ConfettiCanvas, useValue: canvas },
				{ provide: FRAMES, useValue: frames.source },
			],
		});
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
	const announced = () => text('[role="status"]');
	const toast = () => text('[role="alert"]');
	const mainButton = () => element.querySelector<HTMLButtonElement>("app-turn-controls .btn-accent");
	const tile = (id: string) =>
		element.querySelector<HTMLButtonElement>(`[data-tile="${id}"]`) ?? expect.fail(`No tile ${id}`);
	const melds = () =>
		[...element.querySelectorAll(".meld")].map((meld) =>
			[...meld.querySelectorAll("[data-tile]")].map((one) => one.getAttribute("data-tile")),
		);
	const button = (label: string) =>
		[...element.querySelectorAll<HTMLButtonElement>("button")].find(
			(one) => (one.getAttribute("aria-label") ?? one.textContent)?.trim() === label,
		) ?? expect.fail(`No button ${label}`);

	async function click(target: HTMLElement, shiftKey = false): Promise<void> {
		target.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey }));
		await settle();
	}

	describe("on entry", () => {
		it.each(["K7QM2P", "k7qm2p"])("connects once to %s", async (code) => {
			await open(`/game/${code}`);
			expect(announced()).toBe("Connecting…");
			expect(lobbyInfo).toHaveBeenCalledExactlyOnceWith(CODE);
			await receive(playing);
			await receive(playing);
			expect(socket.calls.filter((call) => call !== "close")).toEqual([`connect ${CODE}`]);
			expect(announced()).toBe("Ada played red 9. Your turn");
		});

		it("keeps the connection of the lobby", async () => {
			await openGame();
			expect(socket.calls).toEqual([]);
			expect(element.querySelectorAll('[role="status"]').length).toBe(1);
		});

		it("goes to the lobby once when the game hasn't started", async () => {
			await open();
			const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
			socket.receive(waiting);
			await settle();
			await receive({ ...waiting, version: 9 });
			expect(navigate).toHaveBeenCalledExactlyOnceWith(["/lobby", CODE], { replaceUrl: true });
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
			expect(text("h1")).toBe("No game with this code.");
			expect(announced()).toBe("No game with this code.");
			await click(button("Back home"));
			expect(url()).toBe("/");
		});
	});

	it("shows the others, the pool, the table and my rack", async () => {
		await openGame();
		const names = [...element.querySelectorAll("app-player-pill .name")];
		expect(names.map((one) => one.textContent)).toEqual(["Bot Juno", "Ada"]);
		expect(text("rq-tile-stack .count")).toBe("62");
		expect(melds()).toEqual([RUN, GROUP]);
		expect(element.querySelectorAll("app-tile-rack rq-tile").length).toBe(6);
		expect(mainButton()?.textContent?.trim()).toBe("Draw");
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
		expect(text("#turn-reason")).toBe("A meld needs 3 tiles.");
		expect(text(".meld .problem")).toBe("A meld needs 3 tiles.");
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
			put(".meld .rq-draggable", 0, 100, 40, 50, 44);
			put("app-tile-rack", 0, 400, 1000);
			put("app-tile-rack .rq-draggable", 0, 400, 40, 50, 44);
		}

		function pointer(target: EventTarget, type: string, clientX: number, clientY: number): void {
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
			const gap = button("Insert between black 1 and purple 2");
			pointer(gap, "pointerdown", 91, 425);
			pointer(gap, "pointerup", 91, 425);
			await click(gap);
			const rack = [...element.querySelectorAll("app-tile-rack [data-tile]")];
			expect(rack.map((one) => one.getAttribute("data-tile"))).toEqual(["k01a", "r10a", "p02a"]);
		});

		it("reorders the rack, also when it isn't my turn", async () => {
			await openGame(["r10a", "k01a", "p02a"], { game: { ...playing.game!, turn_seat: 0 } });
			await dragTo("r10a", 70, 425);
			const rack = [...element.querySelectorAll("app-tile-rack [data-tile]")];
			expect(rack.map((one) => one.getAttribute("data-tile"))).toEqual(["k01a", "r10a", "p02a"]);
		});
	});

	describe("the helpers", () => {
		/** Presses a key on what has the focus. */
		async function key(name: string, target: Element = document.body): Promise<void> {
			const init = { key: name, bubbles: true, cancelable: true };
			target.dispatchEvent(new KeyboardEvent("keydown", init));
			await settle();
		}

		const row = (label: string) =>
			[...element.querySelectorAll<HTMLButtonElement>("#game-menu .action")].find(
				(one) => one.querySelector("span")?.textContent === label,
			) ?? expect.fail(`No row ${label}`);
		const hinted = () =>
			[...element.querySelectorAll("rq-tile.hinted")].map((one) =>
				one.closest("[data-tile]")?.getAttribute("data-tile"),
			);
		const dialog = () => element.querySelector("dialog");
		const question = () => text("dialog p");
		const selected = () => element.querySelectorAll('[aria-pressed="true"]').length;
		const selectors = "app-tile-rack [data-tile]";
		const rack = () =>
			[...element.querySelectorAll(selectors)].map((one) => one.getAttribute("data-tile"));

		beforeEach(() => {
			fakeDialog();
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		});

		afterEach(() => vi.useRealTimers());

		it("shows a hint for 3 seconds, moves nothing, and waits 5 seconds for the next", async () => {
			await openGame(["r10a", "k01a"]);
			await click(button("Hint"));
			expect(hinted()).toEqual(["r10a"]);
			const glowing = [...element.querySelectorAll(".meld.rq-hinted")];
			expect(glowing.map((one) => one.getAttribute("data-meld"))).toEqual(["0"]);
			expect(announced()).toBe("Hint: red 10 fits meld 1");
			expect(melds()).toEqual([RUN, GROUP]);
			expect(rack()).toEqual(["r10a", "k01a"]);

			vi.advanceTimersByTime(3000);
			await settle();
			expect(hinted()).toEqual([]);
			expect(element.querySelector(".rq-hinted")).toBeNull();
			// The old news isn't read again.
			expect(announced()).toBe("");
			await click(button("Hint"));
			await key("h");
			expect(hinted()).toEqual([]);

			vi.advanceTimersByTime(2000);
			await settle();
			await key("h");
			expect(hinted()).toEqual(["r10a"]);
		});

		it("says when there is no hint, and clears a hint with a move", async () => {
			await openGame(["k01a"]);
			await click(button("Hint"));
			expect(text("#turn-reason")).toBe("No move found. Draw a tile.");
			expect(announced()).toBe("No move found. Draw a tile.");
			await click(tile("k01a"));
			await click(button("New meld"));
			expect(text("#turn-reason")).toBe("A meld needs 3 tiles.");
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
			expect(row("Draw").disabled).toBe(true);
			expect(row("Sort").disabled).toBe(false);
		});

		it.each([
			["the key", () => key("d")],
			["the menu", () => click(row("Draw"))],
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
			expect(melds()).toEqual([["r07a"], GROUP, ["r08a", "r09b"]]);
			expect(selected()).toBe(0);
			const badges = [...element.querySelectorAll("app-meld-badge")];
			expect(badges.map((one) => one.getAttribute("aria-label"))).toEqual([
				"A meld needs 3 tiles.",
				"A meld needs 3 tiles.",
			]);

			await click(element.querySelectorAll<HTMLElement>(".meld .line")[2]);
			expect(selected()).toBe(2);
			await click(tile("r07a"));
			expect(melds()).toEqual([RUN, GROUP]);
			expect(element.querySelector("app-meld-badge")).toBeNull();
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
		for (let i = 1; i <= 2; i++) {
			await click(mainButton()!);
			expect(socket.sent.length).toBe(i);
			const before = element.querySelector(".toast");
			socket.refuse("invalid_play", "A meld on the table is not valid.");
			await settle();
			expect(toast()).toBe("A meld on the table is not valid.");
			expect(element.querySelector(".toast")).not.toBe(before);
			expect(melds()[0]).toEqual([...RUN, "r10a"]);
			expect(mainButton()?.getAttribute("aria-disabled")).toBeNull();
		}
	});

	it("doesn't show an error from before", async () => {
		socket.receive(playing);
		socket.refuse("not_ready", "Not everyone is ready.");
		await open();
		expect(toast()).toBe("");
	});

	it("says when the connection is lost, and keeps the game", async () => {
		await openGame();
		socket.status.set("reconnecting");
		await settle();
		expect(text(".banner")).toBe("Reconnecting…");
		expect(announced()).toBe("Reconnecting…");
		expect(mainButton()?.disabled).toBe(true);
		expect(melds()).toEqual([RUN, GROUP]);
	});

	describe("the end", () => {
		const sheet = () => element.querySelector("app-game-over");
		const points = () =>
			[...element.querySelectorAll("app-game-over .points")].map((one) => one.textContent);
		const pulsing = () =>
			[...element.querySelectorAll(".pulse .name")].map((one) => one.textContent);
		const inert = () =>
			["app-game-table", ".shelf"].map((one) => element.querySelector(one)?.hasAttribute("inert"));
		const lost = () => ({ ...finished, result: { ...finished.result!, winner_seat: 0 } });
		const asHost = (state: StateMessage) => ({ ...state, lobby: { ...state.lobby, host_seat: 1 } });

		async function frame(ms: number): Promise<void> {
			frames.run(ms);
			await settle();
		}

		it("celebrates my win: a sheet, scores that count, and confetti", async () => {
			await openGame();
			expect(inert()).toEqual([false, false]);
			await receive(finished);
			expect(text("app-game-over h2")).toBe("You win!");
			expect(text("app-game-over .reason")).toBe("You played every tile.");
			expect(document.activeElement).toBe(element.querySelector("app-game-over h2"));
			expect(announced()).toBe("You played red 10. You win! You played every tile.");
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
			expect(element.querySelector('[role="status"]')?.closest("[inert]")).toBeNull();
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

			await receive(asHost({ ...playing, version: 98 }));
			expect(sheet()).toBeNull();
			expect(canvas.isOpen).toBe(false);
			expect(inert()).toEqual([false, false]);
			expect(element.querySelector(".dimmed")).toBeNull();
			expect(element.querySelectorAll("app-tile-rack rq-tile").length).toBe(6);
			expect(mainButton()?.textContent?.trim()).toBe("Draw");
			expect(document.activeElement).toBe(element.querySelector(".shelf"));

			await receive({ ...finished, version: 99 });
			expect(canvas.calls).toEqual(["open", "close", "open"]);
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

	it("leaves: tells the server, closes, and goes home", async () => {
		await openGame();
		await click(button("Menu"));
		await click(button("Leave game"));
		expect(socket.calls).toEqual([{ type: "leave" }, "close"]);
		expect(url()).toBe("/");
	});
});
