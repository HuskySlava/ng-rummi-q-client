import { signal, type Type } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, withComponentInputBinding } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { GamePage } from "../pages/game-page/game-page";
import { LeaderboardPage } from "../pages/leaderboard-page/leaderboard-page";
import { LobbyPage } from "../pages/lobby-page/lobby-page";
import { WelcomePage } from "../pages/welcome-page/welcome-page";
import { ApiError } from "../shared/api/api-error";
import { GameSocket } from "../shared/api/game-socket";
import { LobbyApi } from "../shared/api/lobby-api";
import { isStateMessage } from "../shared/api/message-guards";
import type { StateMessage } from "../shared/api/protocol";
import { SessionService } from "../shared/api/session.service";
import { ConfettiCanvas } from "../shared/confetti/confetti-canvas";
import { LayoutService } from "../shared/layout/layout.service";
import { FRAMES } from "../shared/motion/frames";
import { SettingsSheet } from "../shared/settings/settings-sheet";
import { AudioEngine } from "../shared/sound/audio-engine";
import { FakeConfettiCanvas } from "../shared/testing/fake-confetti-canvas";
import { fakeDialog } from "../shared/testing/fake-dialog";
import { FakeFrames } from "../shared/testing/fake-frames";
import {
	FakeGameSocket,
	finishedExample,
	playingExample,
	waitingExample,
} from "../shared/testing/fake-game-socket";
import { fakeStorage } from "../shared/testing/fake-storage";
import { FakeWait, liveRegions } from "../shared/testing/fake-wait";
import { Toast } from "../shared/ui/toast/toast";
import { ToastService } from "../shared/ui/toast/toast.service";

const NAMES: readonly [string, string][] = [
	["an image with a handler", "<img src=x onerror=alert(1)>"],
	["a script", '"><script>alert(1)</script>'],
	["a template expression", "{{constructor.constructor('alert(1)')()}}"],
	["20 right-to-left overrides", "\u202e".repeat(20)],
	[
		"emoji with joiners",
		"\u{1f469}\u200d\u{1f469}\u200d\u{1f467}\u200d\u{1f466}\u{1f3f3}\ufe0f\u200d\u{1f308}",
	],
];

/** An element with all that is in it, by name and attributes, without any text or value. */
function treeOf(element: Element): string {
	const attributes = element.getAttributeNames().filter((name) => !name.startsWith("_ng"));
	const children = [...element.children].map(treeOf).join("");
	return `<${element.localName} ${attributes.sort().join(" ")}>${children}</>`;
}

describe("a hostile name", () => {
	let waiting: StateMessage;
	let playing: StateMessage;
	let finished: StateMessage;
	let socket: FakeGameSocket;
	let speech: FakeWait;
	let fixture: ComponentFixture<unknown>;
	const alert = vi.fn();
	const createLobby = vi.fn<LobbyApi["createLobby"]>();

	beforeAll(async () => {
		waiting = await waitingExample();
		playing = await playingExample();
		finished = await finishedExample();
	});

	beforeEach(() => {
		alert.mockClear();
		fakeDialog();
		vi.stubGlobal("alert", alert);
	});

	afterEach(() => {
		clear();
		vi.unstubAllGlobals();
	});

	function clear(): void {
		TestBed.resetTestingModule();
		document.body.replaceChildren();
	}

	function configure(name: string, compact = false): void {
		clear();
		// My first game is over, so there are no tips.
		const coach = JSON.stringify({ code: null, done: [], over: true });
		vi.stubGlobal("localStorage", fakeStorage(new Map([["rq-coach", coach]])));
		vi.stubGlobal("sessionStorage", fakeStorage());
		socket = new FakeGameSocket();
		speech = new FakeWait();
		const entry = { name, games: 2, wins: 1, score: 5 };
		const api: Partial<LobbyApi> = {
			leaderboard: () => Promise.resolve({ entries: [entry, entry] }),
			health: () => Promise.resolve({ ok: true }),
			createLobby,
		};
		const player = signal({ player_id: "p_1", name, token: "tok_1" });
		TestBed.configureTestingModule({
			providers: [
				provideRouter(
					[
						{ path: "", pathMatch: "full", component: WelcomePage },
						{ path: "lobby/:code", component: LobbyPage },
						{ path: "game/:code", component: GamePage },
						{ path: "leaderboard", component: LeaderboardPage },
					],
					withComponentInputBinding(),
				),
				speech.provider,
				{ provide: GameSocket, useValue: socket },
				{ provide: LobbyApi, useValue: api },
				{
					provide: SessionService,
					useValue: { player, ensurePlayer: () => Promise.resolve(player()) },
				},
				{ provide: AudioEngine, useValue: { state: "none", open: () => undefined } },
				{ provide: ConfettiCanvas, useValue: new FakeConfettiCanvas() },
				{ provide: FRAMES, useValue: new FakeFrames().source },
				{
					provide: LayoutService,
					useValue: {
						compact: signal(compact),
						narrow: signal(false),
						orientation: signal("landscape"),
						touch: signal(false),
						touchFirst: signal(false),
					},
				},
			],
		});
		speech.listen();
	}

	async function settle(): Promise<void> {
		for (let i = 0; i < 20; i++) {
			await Promise.resolve();
		}
		await fixture.whenStable();
	}

	/** Opens a page through the router, in a lobby where everyone has this name. */
	async function open(url: string): Promise<void> {
		fixture = (await RouterTestingHarness.create(url)).fixture;
		document.body.append(fixture.nativeElement as HTMLElement);
		await settle();
	}

	async function render(component: Type<unknown>, inputs: Record<string, unknown> = {}) {
		fixture = TestBed.createComponent(component);
		Object.entries(inputs).forEach(([key, value]) => fixture.componentRef.setInput(key, value));
		document.body.append(fixture.nativeElement as HTMLElement);
		await settle();
	}

	function receive(state: StateMessage, name: string): void {
		const named = { ...state, seats: state.seats.map((seat) => ({ ...seat, name })) };
		// The guards let any name through, so the screens must cope.
		expect(isStateMessage(named)).toBe(true);
		socket.receive(named);
	}

	/** Every place that shows a name, and where the name must be there. */
	const SCENES: Record<string, { places: string[]; show(name: string): Promise<void> }> = {
		"the lobby": {
			places: ["app-seat-card .name"],
			async show(name) {
				configure(name);
				// I am the host.
				receive({ ...waiting, you: { ...waiting.you, seat: 0 } }, name);
				await open("/lobby/K7QM2P");
			},
		},
		"the game": {
			places: [
				"app-player-pill .visually-hidden",
				"app-player-pill .name",
				".last-move",
				"app-turn-controls .waiting",
				"[aria-live]",
			],
			async show(name) {
				configure(name);
				const game = { ...playing.game!, turn_seat: 0 };
				receive({ ...playing, game }, name);
				await open("/game/K7QM2P");
				const last = { seat: 0, action: "draw", tiles: [] } as const;
				receive({ ...playing, version: 42, game: { ...game, turn_seat: 2, last } }, name);
				await settle();
			},
		},
		"a small screen": {
			places: ["app-player-pill .popover"],
			async show(name) {
				configure(name, true);
				receive(playing, name);
				await open("/game/K7QM2P");
				document.querySelector<HTMLElement>("app-player-pill button")?.click();
				await settle();
			},
		},
		"the end of the game": {
			places: ["#game-over-title", "#game-over-reason", ".score .name", "[aria-live]"],
			async show(name) {
				configure(name);
				receive({ ...finished, result: { ...finished.result!, winner_seat: 0 } }, name);
				await open("/game/K7QM2P");
			},
		},
		"the leaderboard": {
			places: [".row .name"],
			async show(name) {
				configure(name);
				await open("/leaderboard");
			},
		},
		"a toast": {
			places: [".toast", "[aria-live]"],
			async show(name) {
				configure(name);
				TestBed.inject(ToastService).show([{ name }, " left."]);
				await render(Toast);
			},
		},
		"the settings": {
			places: [".current"],
			async show(name) {
				configure(name);
				await render(SettingsSheet, { inGame: true });
			},
		},
	};

	describe.each(Object.entries(SCENES))("in %s", (_, { places, show }) => {
		it.each(NAMES)("is only a text: %s", async (_kind, name) => {
			await show("Ada");
			speech.pass();
			const expected = treeOf(document.body);

			await show(name);
			speech.pass();
			expect(liveRegions().length).toBe(1);
			expect(treeOf(document.body)).toBe(expected);
			expect(document.body.querySelector("img, script")).toBeNull();

			for (const place of places) {
				const names = [...document.body.querySelectorAll(`:is(${place}) bdi`)];
				expect(names.length, place).toBeGreaterThan(0);
			}
			for (const one of document.body.querySelectorAll("bdi")) {
				expect(one.textContent).toBe(name);
			}
			expect(alert).not.toHaveBeenCalled();
		});
	});

	function expectNothingRan(): void {
		expect(document.body.querySelector("img, script")).toBeNull();
		expect(alert).not.toHaveBeenCalled();
	}

	describe.each(NAMES)("outside of a text: %s", (_kind, name) => {
		it("is only the value of the field on the first screen", async () => {
			configure(name);
			await open("/");
			expect(document.querySelector<HTMLInputElement>("#player-name")?.value).toBe(name);
			expectNothingRan();
		});

		it("is only the value of the field in the settings", async () => {
			configure(name);
			await render(SettingsSheet);
			expect(document.querySelector<HTMLInputElement>("#settings-name")?.value).toBe(name);
			expectNothingRan();
		});

		it("is only a part of the label that removes a bot", async () => {
			configure(name);
			receive({ ...waiting, you: { ...waiting.you, seat: 0 } }, name);
			await open("/lobby/K7QM2P");
			const labels = [...document.querySelectorAll("app-seat-card .close")].map((one) =>
				one.getAttribute("aria-label"),
			);
			expect(labels.length).toBe(1);
			expect(labels[0]).toContain(name);
			expectNothingRan();
		});
	});

	describe("in an error of the server", () => {
		const MESSAGE = 'No. <script>alert(1)</script><img src="x" onerror="alert(1)">';

		it("is only a text on the first screen", async () => {
			configure("Ada");
			createLobby.mockRejectedValueOnce(new ApiError("rate_limited", MESSAGE));
			await open("/");
			document.querySelector<HTMLButtonElement>(".card .btn-accent")?.click();
			await settle();
			expect(document.querySelector(".column > .error")?.textContent).toBe(MESSAGE);
			speech.pass();
			expect(liveRegions()[0].textContent).toContain(MESSAGE);
			expectNothingRan();
		});

		it("is only a text in a toast", async () => {
			configure("Ada");
			TestBed.inject(ToastService).show(MESSAGE);
			await render(Toast);
			expect(document.querySelector(".toast")?.textContent).toContain(MESSAGE);
			expectNothingRan();
		});
	});
});
