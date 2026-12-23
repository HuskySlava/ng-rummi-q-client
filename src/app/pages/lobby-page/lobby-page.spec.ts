import { Component } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, Router, withComponentInputBinding } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { ApiError, ownError } from "../../shared/api/api-error";
import { GameSocket } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { LobbyInfo, LobbyStatus, SeatState, StateMessage } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { FakeGameSocket, seat, waitingExample } from "../../shared/testing/fake-game-socket";
import { fakeStorage } from "../../shared/testing/fake-storage";
import { FakeWait, liveRegions } from "../../shared/testing/fake-wait";
import { readText } from "../../shared/testing/files";
import { LobbyPage } from "./lobby-page";

const CODE = "K7QM2P";
const INFO: LobbyInfo = { code: CODE, status: "waiting", seats_taken: 1, seats_total: 4 };
const NOT_FOUND = new ApiError("not_found", "Lobby not found.");

const ADA = seat(0, "Ada");
const ADA_READY = seat(0, "Ada", { ready: true });
const LINUS = seat(1, "Linus");
const LINUS_READY = seat(1, "Linus", { ready: true });
const bot = (index: number) => seat(index, `Bot ${index}`, { bot: true });

const ADD_BOT = { type: "add_bot" };
const READY = { type: "ready", ready: true };
const START = { type: "start" };

@Component({ template: "" })
class Blank {}

describe("LobbyPage", () => {
	let example: StateMessage;
	let version: number;
	let socket: FakeGameSocket;
	let lobbyInfo: ReturnType<typeof vi.fn<(code: string) => Promise<LobbyInfo>>>;
	let forget: ReturnType<typeof vi.fn>;
	let harness: RouterTestingHarness;
	let fixture: ComponentFixture<unknown>;
	let element: HTMLElement;

	beforeAll(async () => {
		example = await waitingExample();
	});

	let speech: FakeWait;

	beforeEach(() => {
		speech = new FakeWait();
		version = 0;
		socket = new FakeGameSocket();
		lobbyInfo = vi.fn(() => Promise.resolve(INFO));
		forget = vi.fn();
		vi.stubGlobal("localStorage", fakeStorage());
	});

	afterEach(() => vi.unstubAllGlobals());

	/** Opens the page through the router, as the app does. */
	async function open(url = `/lobby/${CODE}`): Promise<void> {
		TestBed.configureTestingModule({
			providers: [
				provideRouter(
					[
						{ path: "", pathMatch: "full", component: Blank },
						{ path: "lobby/:code", component: LobbyPage },
						{ path: "game/:code", component: Blank },
					],
					withComponentInputBinding(),
				),
				{ provide: GameSocket, useValue: socket },
				{ provide: LobbyApi, useValue: { lobbyInfo } },
				{ provide: SessionService, useValue: { forget } },
				speech.provider,
			],
		});
		speech.listen();
		harness = await RouterTestingHarness.create(url);
		fixture = harness.fixture;
		element = harness.fixture.nativeElement as HTMLElement;
		await settle();
	}

	async function settle(): Promise<void> {
		for (let i = 0; i < 20; i++) {
			await Promise.resolve();
		}
		await fixture.whenStable();
	}

	/** A state as I see it. Ada on seat 0 is the host. */
	function state(you: number, seats: SeatState[], status: LobbyStatus = "waiting"): StateMessage {
		return {
			...example,
			version: ++version,
			lobby: { ...example.lobby, status },
			you: { ...example.you, seat: you },
			seats,
		};
	}

	async function receive(...args: Parameters<typeof state>): Promise<void> {
		socket.receive(state(...args));
		await settle();
	}

	async function refuse(...args: Parameters<FakeGameSocket["refuse"]>): Promise<void> {
		socket.refuse(...args);
		await settle();
	}

	async function setStatus(status: "open" | "reconnecting"): Promise<void> {
		socket.status.set(status);
		await settle();
	}

	const url = () => TestBed.inject(Router).url;
	const text = (selector: string) => element.querySelector(selector)?.textContent?.trim();
	/** What is read out since the last call. */
	const announced = () => speech.heard();
	const alert = () => text(".error");
	const findButton = (label: string) =>
		[...element.querySelectorAll<HTMLButtonElement>("button")].find(
			(one) => (one.getAttribute("aria-label") ?? one.textContent)?.trim() === label,
		);
	const button = (label: string) => findButton(label) ?? expect.fail(`No button ${label}`);

	async function press(label: string): Promise<void> {
		button(label).click();
		await settle();
	}

	describe("on entry", () => {
		it.each(["K7QM2P", "k7qm2p"])("connects once to %s in upper case", async (code) => {
			await open(`/lobby/${code}`);
			expect(text("h1")).toBe(CODE);
			expect(announced()).toBe("Connecting…");
			expect(lobbyInfo).toHaveBeenCalledExactlyOnceWith(CODE);
			await receive(0, [ADA]);
			await receive(0, [ADA_READY]);
			expect(socket.calls.filter((call) => call !== "close")).toEqual([`connect ${CODE}`]);
		});

		it("keeps a socket that is already on this lobby", async () => {
			socket.receive(state(0, [ADA]));
			await open();
			expect(socket.calls).toEqual([]);
			expect(lobbyInfo).not.toHaveBeenCalled();
			expect(announced()).toBe("1 of 4 players, 0 ready");
		});

		it("connects when the server can't be asked first", async () => {
			lobbyInfo.mockRejectedValue(ownError("network"));
			await open();
			expect(socket.calls).toContain(`connect ${CODE}`);
		});

		it("connects to a full or running game, where I may have a seat", async () => {
			lobbyInfo.mockResolvedValue({ ...INFO, status: "playing", seats_taken: 4 });
			await open();
			expect(socket.calls).toContain(`connect ${CODE}`);
		});

		it("changes to another lobby, and ignores the late answer for the first", async () => {
			let answerFirst!: (info: LobbyInfo) => void;
			lobbyInfo.mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)));
			await open();
			await harness.navigateByUrl("/lobby/ABCDEF");
			await settle();
			answerFirst(INFO);
			await settle();
			expect(socket.calls.filter((call) => call !== "close")).toEqual(["connect ABCDEF"]);
			// A state of the first lobby is not this lobby's.
			await receive(0, [ADA]);
			expect(element.querySelector("app-seat-card")).toBeNull();
		});

		it("connects to nothing when I have left before the answer", async () => {
			let answer!: (info: LobbyInfo) => void;
			lobbyInfo.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
			await open();
			await press("Leave");
			answer(INFO);
			await settle();
			expect(url()).toBe("/");
			expect(socket.calls).not.toContain(`connect ${CODE}`);
		});
	});

	describe("the lobby", () => {
		it("shows four seats and sums them up", async () => {
			await open();
			announced();
			await receive(1, [ADA_READY, LINUS, bot(3)]);
			expect(element.querySelectorAll("app-seat-card").length).toBe(4);
			expect(element.querySelectorAll(".free").length).toBe(1);
			expect(announced()).toBe("3 of 4 players, 2 ready");
			expect(liveRegions().length).toBe(1);
		});

		it.each([
			[30, "30 seconds per turn"],
			[60, "1 minute per turn"],
			[120, "2 minutes per turn"],
			[0, "No turn timer"],
		] as const)("tells everyone the time per turn of %s", async (turn_seconds, line) => {
			await open();
			expect(element.querySelector(".turn-time")).toBeNull();
			for (const you of [0, 1]) {
				const next = state(you, [ADA, LINUS]);
				socket.receive({ ...next, lobby: { ...next.lobby, turn_seconds } });
				await settle();
				expect(findButton("Start game") !== undefined).toBe(you === 0);
				expect(text(".turn-time")).toBe(line);
				expect(element.querySelector('input[type="radio"]')).toBeNull();
			}
		});

		it.each([
			[60, true, true, "1 minute per turn"],
			[60, false, true, "1 minute per turn · No hints"],
			[60, true, false, "1 minute per turn · Hidden tile counts"],
			[60, false, false, "1 minute per turn · No hints · Hidden tile counts"],
			[0, true, true, "No turn timer"],
			[0, false, true, "No turn timer · No hints"],
			[0, true, false, "No turn timer · Hidden tile counts"],
			[0, false, false, "No turn timer · No hints · Hidden tile counts"],
			// From an older server.
			[60, undefined, undefined, "1 minute per turn"],
			[60, false, undefined, "1 minute per turn · No hints"],
		] as const)(
			"with a time of %s, hints %s and tile counts %s says: %s",
			async (turn_seconds, hints, tile_counts, line) => {
				await open();
				for (const you of [0, 1]) {
					const next = state(you, [ADA, LINUS]);
					const lobby = { ...next.lobby, turn_seconds, hints, tile_counts };
					socket.receive({ ...next, lobby });
					await settle();
					expect(findButton("Start game") !== undefined).toBe(you === 0);
					expect(text(".turn-time")).toBe(line);
					expect(element.querySelector('[role="switch"]')).toBeNull();
				}
			},
		);

		it("turns ready on and off, by what the server says", async () => {
			await open();
			await receive(1, [ADA, LINUS]);
			expect(button("Ready").getAttribute("aria-pressed")).toBe("false");
			await press("Ready");
			expect(socket.sent).toEqual([READY]);
			expect(button("Ready").getAttribute("aria-pressed")).toBe("false");

			await receive(1, [ADA, LINUS_READY]);
			expect(button("Ready").getAttribute("aria-pressed")).toBe("true");
			await press("Ready");
			expect(socket.sent).toEqual([READY, { type: "ready", ready: false }]);
		});

		describe("the start of the game", () => {
			const reason = () => {
				const id = button("Start game").getAttribute("aria-describedby") ?? "none";
				// Beside the button.
				expect(button("Start game").nextElementSibling?.id).toBe(id);
				return text(`#${id}`);
			};
			const accents = () =>
				[...element.querySelectorAll(".btn-accent")].map((one) => one.textContent?.trim());

			it.each<[string, SeatState[], string]>([
				["I am alone", [ADA_READY], "Add a bot or invite a player"],
				["someone isn't ready", [ADA_READY, LINUS], "Waiting for everyone to be ready"],
				["I am not ready", [ADA, LINUS_READY], "Waiting for everyone to be ready"],
			])("is a quiet button with the reason while %s", async (_, seats, expected) => {
				await open();
				await receive(0, seats);
				expect(button("Start game").disabled).toBe(true);
				expect(accents()).toEqual([]);
				expect(reason()).toBe(expected);
			});

			it("is quiet while the connection is down, and says so", async () => {
				await open();
				await receive(0, [ADA_READY, LINUS_READY]);
				await setStatus("reconnecting");
				expect(button("Start game").disabled).toBe(true);
				expect(accents()).toEqual([]);
				expect(reason()).toBe("Reconnecting…");
			});

			it("is the one accent button as soon as nothing is missing", async () => {
				await open();
				await receive(0, [ADA_READY, LINUS]);
				await receive(0, [ADA_READY, LINUS_READY]);
				expect(button("Start game").disabled).toBe(false);
				expect(accents()).toEqual(["Start game"]);
				expect(reason()).toBe("");
				await press("Start game");
				expect(socket.sent).toEqual([START]);
			});

			it("keeps the place of the reason, beside the buttons or under them", async () => {
				const css = await readText("src/app/pages/lobby-page/lobby-page.css");
				const [wide, narrow] = css.split("@media (max-width: 599.98px)");
				expect(wide).toMatch(
					/^\.host \{[^}]*grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\);/m,
				);
				expect(narrow).toMatch(/\.host \{\s*grid-template-columns: auto auto;/);
				expect(narrow).toMatch(
					/\.reason \{\s*grid-column: 1 \/ -1;[^}]*min-height: calc\(1em \* var\(--lh-text\)\);/,
				);
			});
		});

		it("lets the host add and remove bots", async () => {
			await open();
			await receive(0, [ADA, bot(2)]);
			await press("Add bot");
			await press("Remove Bot 2");
			expect(socket.sent).toEqual([ADD_BOT, { type: "remove_bot", seat: 2 }]);
		});

		it("copies the link from a free seat, and says so only there", async () => {
			const writeText = vi.fn(() => Promise.resolve());
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
			Object.defineProperty(navigator, "clipboard", {
				value: { writeText },
				configurable: true,
			});
			try {
				await open();
				await receive(0, [ADA, LINUS]);
				const seats = () =>
					[...element.querySelectorAll(".free")].map((one) =>
						[...one.querySelectorAll("button")].map((it) => it.textContent?.trim()),
					);
				expect(seats()).toEqual([
					["Add bot", "Invite"],
					["Add bot", "Invite"],
				]);
				element
					.querySelectorAll<HTMLElement>(".free")[1]
					.querySelectorAll("button")[1]
					.click();
				await settle();
				expect(writeText).toHaveBeenCalledExactlyOnceWith(
					`${location.origin}/lobby/${CODE}`,
				);
				expect(seats()).toEqual([
					["Add bot", "Invite"],
					["Add bot", "Copied"],
				]);
				expect(findButton("Copy invite link")).toBeDefined();
				expect(socket.sent).toEqual([]);
			} finally {
				vi.useRealTimers();
				Reflect.deleteProperty(navigator, "clipboard");
			}
		});

		it("opens the share sheet from a free seat on touch, with the same data", async () => {
			const share = vi.fn(() => Promise.resolve());
			Object.defineProperty(navigator, "share", { value: share, configurable: true });
			vi.stubGlobal("matchMedia", (media: string) => ({
				matches: media === "(pointer: coarse)",
				addEventListener: () => undefined,
				removeEventListener: () => undefined,
			}));
			try {
				await open();
				await receive(0, [ADA, LINUS, bot(2)]);
				expect(findButton("Copy link")).toBeDefined();
				await press("Share invite");
				element.querySelector<HTMLElement>(".free button:last-child")?.click();
				await settle();
				const data = {
					title: "Rummi Q",
					text: "Join my game of Rummi Q",
					url: `${location.origin}/lobby/${CODE}`,
				};
				expect(share.mock.calls).toEqual([[data], [data]]);
				expect(text(".free button:last-child")).toBe("Share invite");
			} finally {
				Reflect.deleteProperty(navigator, "share");
			}
		});

		it("hides all of that from the others", async () => {
			await open();
			await receive(1, [ADA_READY, LINUS_READY, bot(2)]);
			expect(findButton("Start game")).toBeUndefined();
			expect(findButton("Add bot")).toBeUndefined();
			expect(findButton("Invite")).toBeUndefined();
			expect(text(".free")).toBe("Waiting…");
			expect(findButton("Remove Bot 2")).toBeUndefined();
			expect(element.querySelector("#start-problem")).toBeNull();
		});

		it("shows why an action was refused, until the next action or state", async () => {
			await open();
			await receive(0, [ADA_READY, LINUS_READY]);
			announced();
			await refuse("not_ready", "Not everyone is ready.");
			expect(alert()).toBe("Not everyone is ready.");
			expect(announced()).toBe("Not everyone is ready.");
			await press("Ready");
			expect(alert()).toBe("");

			await refuse("not_ready", "Not everyone is ready.");
			expect(alert()).toBe("Not everyone is ready.");
			await receive(0, [ADA_READY, LINUS]);
			expect(alert()).toBe("");
		});
	});

	describe("with ?bots=", () => {
		it("adds the bots, sets me ready and starts, each once", async () => {
			await open(`/lobby/${CODE}?bots=2`);
			expect(text("h1")).toBe("Setting up your game…");
			expect(findButton("Leave")).toBeDefined();
			expect(url()).toBe(`/lobby/${CODE}?bots=2`);

			await receive(0, [ADA]);
			expect(socket.sent).toEqual([ADD_BOT, ADD_BOT, READY]);
			expect(url()).toBe(`/lobby/${CODE}`);
			await receive(0, [ADA, bot(1)]);
			await receive(0, [ADA, bot(1), bot(2)]);
			expect(socket.sent.length).toBe(3);

			await receive(0, [ADA_READY, bot(1), bot(2)]);
			await receive(0, [ADA_READY, bot(1), bot(2)]);
			expect(socket.sent).toEqual([ADD_BOT, ADD_BOT, READY, START]);
			expect(announced()).toMatch(/Setting up your game…$/);

			await receive(0, [ADA_READY, bot(1), bot(2)], "playing");
			expect(url()).toBe(`/game/${CODE}`);
		});

		it("counts the bots that are there, and starts at once when nothing is missing", async () => {
			await open(`/lobby/${CODE}?bots=2`);
			await receive(0, [ADA, bot(1)]);
			expect(socket.sent).toEqual([ADD_BOT, READY]);

			TestBed.resetTestingModule();
			socket = new FakeGameSocket();
			await open(`/lobby/${CODE}?bots=1`);
			await receive(0, [ADA_READY, bot(1)]);
			expect(socket.sent).toEqual([START]);
		});

		it("adds no more bots than there are free seats", async () => {
			await open(`/lobby/${CODE}?bots=3`);
			await receive(0, [ADA, LINUS_READY, seat(2, "Grace", { ready: true })]);
			expect(socket.sent).toEqual([ADD_BOT, READY]);
		});

		it.each(["0", "4", "abc"])("ignores ?bots=%s", async (bots) => {
			await open(`/lobby/${CODE}?bots=${bots}`);
			await receive(0, [ADA]);
			expect(socket.sent).toEqual([]);
			expect(findButton("Start game")).toBeDefined();
		});

		it("ignores it when I'm not the host, also if I become it later", async () => {
			await open(`/lobby/${CODE}?bots=2`);
			await receive(1, [ADA, LINUS]);
			expect(findButton("Ready")).toBeDefined();
			const alone = state(1, [LINUS]);
			socket.receive({ ...alone, lobby: { ...alone.lobby, host_seat: 1 } });
			await settle();
			expect(findButton("Start game")).toBeDefined();
			expect(socket.sent).toEqual([]);
		});

		describe("falls back to the lobby", () => {
			beforeEach(async () => {
				await open(`/lobby/${CODE}?bots=2`);
				await receive(0, [ADA]);
				expect(announced()).toMatch(/Setting up your game…$/);
			});

			async function expectNoStart(): Promise<void> {
				expect(findButton("Start game")).toBeDefined();
				await receive(0, [ADA_READY, bot(1), bot(2)]);
				expect(socket.sent).not.toContainEqual(START);
				expect(button("Start game").disabled).toBe(false);
			}

			it("on an error", async () => {
				await refuse("internal", "Something went wrong.");
				expect(alert()).toBe("Something went wrong.");
				await expectNoStart();
			});

			it("on a drop", async () => {
				await setStatus("reconnecting");
				await expectNoStart();
			});

			it("when someone takes a seat and isn't ready", async () => {
				await receive(0, [ADA_READY, LINUS, bot(2)]);
				await expectNoStart();
			});
		});
	});

	describe("the move to the game", () => {
		it("happens once, when the game starts", async () => {
			await open();
			await receive(0, [ADA_READY, LINUS_READY]);
			const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
			socket.receive(state(0, [ADA_READY, LINUS_READY], "playing"));
			await settle();
			await receive(0, [ADA_READY, LINUS_READY], "playing");
			expect(navigate).toHaveBeenCalledExactlyOnceWith(["/game", CODE], { replaceUrl: true });
			expect(url()).toBe(`/game/${CODE}`);
			expect(socket.calls.at(-1)).toBe(`connect ${CODE}`);
		});

		it.each(["playing", "finished"] as const)(
			"happens at once for a %s game",
			async (status) => {
				await open();
				await receive(1, [ADA_READY, LINUS_READY], status);
				expect(url()).toBe(`/game/${CODE}`);
			},
		);
	});

	describe("the connection", () => {
		it("shows a banner over the last seats while it is down, and blocks the actions", async () => {
			await open();
			await receive(0, [ADA_READY, LINUS_READY, bot(2)]);
			announced();
			await setStatus("reconnecting");
			expect(text(".banner")).toBe("Reconnecting…");
			expect(announced()).toBe("Reconnecting…");
			expect(element.querySelectorAll(".taken").length).toBe(3);
			for (const label of ["Ready", "Start game", "Add bot", "Remove Bot 2"]) {
				expect(button(label).disabled).toBe(true);
			}
			expect(button("Leave").disabled).toBe(false);
			expect(button("Copy invite link").disabled).toBe(false);
			expect(button("Invite").disabled).toBe(false);

			await setStatus("open");
			expect(element.querySelector(".banner")).toBeNull();
			expect(button("Ready").disabled).toBe(false);
		});

		it("notices when the lobby is gone after a drop", async () => {
			await open();
			await receive(0, [ADA]);
			lobbyInfo.mockClear().mockRejectedValue(NOT_FOUND);
			await setStatus("reconnecting");
			// The question was asked during the last render, so its answer needs another round.
			await settle();
			expect(lobbyInfo).toHaveBeenCalledTimes(1);
			expect(text("h1")).toBe("There is no game at K7QM2P.");
			expect(announced()).toMatch(/There is no game at K7QM2P\.$/);
			expect(element.querySelector(".banner")).toBeNull();
			expect(element.querySelector("app-seat-card")).toBeNull();
			expect(socket.status()).toBe("closed");
		});

		it("notices it also after a later try", async () => {
			await open();
			await receive(0, [ADA]);
			lobbyInfo.mockRejectedValue(ownError("network"));
			socket.drop();
			await settle();
			await settle();
			expect(text(".banner")).toBe("Reconnecting…");
			lobbyInfo.mockRejectedValue(NOT_FOUND);
			socket.drop();
			await settle();
			await settle();
			expect(text("h1")).toBe("There is no game at K7QM2P.");
		});

		it("never connects to an unknown code", async () => {
			lobbyInfo.mockRejectedValue(NOT_FOUND);
			await open(`/lobby/${CODE}?bots=2`);
			expect(text("h1")).toBe("There is no game at K7QM2P.");
			expect(text("rq-empty-state .text")).toBe("Check the code, or start a new game.");
			expect(socket.calls).not.toContain(`connect ${CODE}`);
			await press("Back to start");
			expect(url()).toBe("/");
		});

		it.each([
			["lobby_full", "This game is full."],
			["game_in_progress", "This game has already started."],
			["not_host", "Connection lost. Go back and join again."],
		] as const)("ends with a message after %s", async (code, message) => {
			await open();
			announced();
			await refuse(code, "Server text.", true);
			expect(text("h1")).toBe(message);
			expect(announced()).toBe(message);
			expect(element.querySelector("app-invite")).toBeNull();
			expect([...element.querySelectorAll("button")].length).toBe(1);
			await press("Back to start");
			expect(url()).toBe("/");
		});

		it("asks for a name again when the server doesn't know me", async () => {
			await open();
			await refuse("unauthorized", "Who are you?", true);
			expect(forget).toHaveBeenCalledTimes(1);
			expect(url()).toBe(`/?join=${CODE}`);
		});
	});

	it("leaves: tells the server, closes, and goes home", async () => {
		await open();
		await receive(0, [ADA]);
		await press("Leave");
		expect(socket.calls.slice(-2)).toEqual([{ type: "leave" }, "close"]);
		expect(url()).toBe("/");
	});
});
