import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, Router, withComponentInputBinding } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { ApiError, ownError } from "../../shared/api/api-error";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { LobbyCreated, LobbyInfo, PlayerCreated } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { fakeDialog } from "../../shared/testing/fake-dialog";
import { fakeStorage } from "../../shared/testing/fake-storage";
import { FakeWait } from "../../shared/testing/fake-wait";
import { readText } from "../../shared/testing/files";
import { ThemeService } from "../../shared/theme/theme-service";
import { ICONS } from "../../shared/ui/icon/icons";
import { WelcomePage } from "./welcome-page";

const CODE = "K7QM2P";
const ADA: PlayerCreated = { player_id: "p_1", name: "Ada", token: "tok_1" };
const WAITING: LobbyInfo = { code: CODE, status: "waiting", seats_taken: 2, seats_total: 4 };

@Component({ template: "" })
class Blank {}

/** A promise that the test settles itself. */
function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
}

describe("WelcomePage", () => {
	const player = signal<PlayerCreated | null>(null);
	/** Every call that matters, in order. */
	let calls: string[];
	let session: Record<"ensurePlayer" | "replacePlayer" | "forget", ReturnType<typeof vi.fn>>;
	let health: ReturnType<typeof vi.fn<() => Promise<unknown>>>;
	let createLobby: ReturnType<
		typeof vi.fn<
			(seconds: number, hints: boolean, tileCounts: boolean) => Promise<LobbyCreated>
		>
	>;
	let lobbyInfo: ReturnType<typeof vi.fn<(code: string) => Promise<LobbyInfo>>>;
	let fixture: ComponentFixture<unknown>;
	let element: HTMLElement;

	let speech: FakeWait;
	/** What the browser has stored. */
	let stored: Map<string, string>;

	beforeEach(() => {
		speech = new FakeWait();
		stored = new Map();
		calls = [];
		player.set(ADA);
		session = {
			ensurePlayer: vi.fn(async (name: string) => {
				calls.push(`ensure ${name}`);
				player.update((current) => current ?? { ...ADA, name });
				return player();
			}),
			replacePlayer: vi.fn(async (name: string) => {
				calls.push(`replace ${name}`);
				player.set({ ...ADA, name });
				return player();
			}),
			forget: vi.fn(() => {
				calls.push("forget");
				player.set(null);
			}),
		};
		health = vi.fn(async () => ({ status: "ok" }));
		fakeDialog();
		vi.stubGlobal("localStorage", fakeStorage(stored));
		createLobby = vi.fn(async (seconds: number, hints: boolean, tileCounts: boolean) => {
			calls.push(`create ${seconds} ${hints} ${tileCounts}`);
			return { code: CODE };
		});
		lobbyInfo = vi.fn(async (code: string) => {
			calls.push(`info ${code}`);
			return WAITING;
		});
	});

	afterEach(() => vi.unstubAllGlobals());

	/** Opens the page through the router, as the app does. */
	async function open(url = "/"): Promise<void> {
		TestBed.configureTestingModule({
			providers: [
				provideRouter(
					[
						{ path: "", component: WelcomePage },
						{ path: "lobby/:code", component: Blank },
						{ path: "leaderboard", component: Blank },
					],
					withComponentInputBinding(),
				),
				{ provide: SessionService, useValue: { ...session, player } },
				{ provide: LobbyApi, useValue: { createLobby, health, lobbyInfo } },
				{ provide: ThemeService, useValue: { theme: signal("system"), set: vi.fn() } },
				speech.provider,
			],
		});
		speech.listen();
		const harness = await RouterTestingHarness.create(url);
		fixture = harness.fixture;
		element = harness.fixture.nativeElement as HTMLElement;
		await settle();
	}

	/** Lets the settled promises run, then renders. */
	async function settle(): Promise<void> {
		for (let i = 0; i < 20; i++) {
			await Promise.resolve();
		}
		await fixture.whenStable();
	}

	const url = () => TestBed.inject(Router).url;
	const nameField = () => element.querySelector<HTMLInputElement>("#player-name")!;
	const codeField = () => element.querySelector<HTMLInputElement>("app-code-field input")!;
	const reason = () => element.querySelector("#name-problem")?.textContent;
	const alert = () => element.querySelector(".error")?.textContent;
	/** Those that do something with the form, so not the switches and what opens them. */
	const buttons = () => [
		...element.querySelectorAll<HTMLButtonElement>(
			'.card button:not([role="switch"], [aria-expanded])',
		),
	];
	const button = (text: string) =>
		buttons().find((one) => one.textContent?.trim() === text) ??
		expect.fail(`No button ${text}`);
	const enabled = () =>
		buttons().flatMap((one) => (one.disabled ? [] : [one.textContent?.trim()]));

	const timeGroup = () => element.querySelector<HTMLFieldSetElement>(".card fieldset")!;
	const times = () => [...timeGroup().querySelectorAll<HTMLInputElement>('input[type="radio"]')];
	const timeLabel = (radio: HTMLInputElement) => radio.labels?.[0]?.textContent?.trim();
	const chosenTime = () =>
		times()
			.filter((one) => one.checked)
			.map(timeLabel);

	const optionsRow = () => element.querySelector<HTMLButtonElement>(".card [aria-expanded]")!;
	const switches = () => [
		...element.querySelectorAll<HTMLButtonElement>('.card [role="switch"]'),
	];
	const hints = () => element.querySelector<HTMLButtonElement>("#hints")!;
	const hintsOn = () => hints().getAttribute("aria-checked");
	const tileCounts = () => element.querySelector<HTMLButtonElement>("#tile-counts")!;
	const tileCountsOn = () => tileCounts().getAttribute("aria-checked");

	/** Opens the row with the switches, or closes it. */
	async function pressOptions(): Promise<void> {
		optionsRow().click();
		await settle();
	}

	async function pressHints(): Promise<void> {
		hints().click();
		await settle();
	}

	async function pressTileCounts(): Promise<void> {
		tileCounts().click();
		await settle();
	}

	async function pickTime(label: string): Promise<void> {
		const radio = times().find((one) => timeLabel(one) === label);
		(radio ?? expect.fail(`No time ${label}`)).click();
		await settle();
	}

	async function press(text: string): Promise<void> {
		button(text).click();
		await settle();
	}

	async function type(field: HTMLInputElement, text: string): Promise<void> {
		field.value = text;
		field.dispatchEvent(new Event("input"));
		await settle();
	}

	async function enter(field: HTMLInputElement, init: KeyboardEventInit = {}): Promise<void> {
		field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...init }));
		await settle();
	}

	function expectOneAccent(): void {
		const accents = [...element.querySelectorAll(".btn-accent")];
		expect(accents.map((one) => one.textContent?.trim())).toEqual(["Play with bots"]);
	}

	describe("at rest", () => {
		it("shows the logo, one line and one accent button", async () => {
			await open();
			expect(element.querySelector("h1")?.textContent?.trim()).toBe("Rummi Q");
			expect(element.textContent).toContain("A tile game for 2 to 4 players.");
			expectOneAccent();
		});

		it("has one button for the settings, which opens the sheet", async () => {
			await open();
			const labels = [...element.querySelectorAll(".settings button")].map((one) =>
				one.getAttribute("aria-label"),
			);
			expect(labels).toEqual(["Settings"]);
			expect(element.querySelector("dialog")).toBeNull();
			element.querySelector<HTMLButtonElement>(".settings button")?.click();
			await settle();
			expect(element.querySelector("rq-settings-sheet dialog h2")?.textContent).toBe(
				"Settings",
			);
			element.querySelector<HTMLButtonElement>('dialog [aria-label="Close"]')?.click();
			await settle();
			expect(element.querySelector("dialog")).toBeNull();
		});

		it("links to the leaderboard and to How to play", async () => {
			await open();
			const links = [...element.querySelectorAll("nav a")];
			expect(links.map((link) => link.getAttribute("href"))).toEqual([
				"/leaderboard",
				"/how",
			]);
		});
	});

	describe("without a server", () => {
		const TEXT = "Can't reach the game server.";
		const lost = () => element.querySelector("rq-empty-state h2")?.textContent;
		const retry = async () => {
			element.querySelector<HTMLButtonElement>("rq-empty-state button")?.click();
			await settle();
		};

		it("shows the form while it asks", async () => {
			health.mockReturnValue(deferred<unknown>().promise);
			await open();
			expect(lost()).toBeUndefined();
			expect(enabled()).toEqual(["Play with bots", "Create a game"]);
		});

		it.each(["network", "internal"] as const)("says so after a %s error", async (code) => {
			health.mockRejectedValue(ownError(code));
			await open();
			expect(lost()).toBe(TEXT);
			expect(speech.heard()).toBe(TEXT);
			expect(element.querySelector(".card")).toBeNull();
			expect(element.querySelectorAll("nav a").length).toBe(2);
			expect(element.querySelector(".settings button")).not.toBeNull();
			expect(element.querySelectorAll(".btn-accent").length).toBe(1);
		});

		it("tries again, and brings the form back with the focus on the name", async () => {
			health.mockRejectedValue(ownError("network"));
			await open(`/?join=${CODE}`);
			speech.heard();
			await retry();
			expect(health).toHaveBeenCalledTimes(2);
			expect(lost()).toBe(TEXT);
			expect(speech.heard()).toBe(TEXT);

			health.mockResolvedValue({ status: "ok" });
			await retry();
			expect(lost()).toBeUndefined();
			expect(document.activeElement).toBe(nameField());
			expect(codeField().value).toBe(CODE);
			expect(enabled()).toEqual(["Play with bots", "Create a game", "Join"]);
		});

		it("asks once at a time", async () => {
			health.mockRejectedValue(ownError("network"));
			await open();
			health.mockReturnValue(deferred<unknown>().promise);
			await retry();
			await retry();
			expect(health).toHaveBeenCalledTimes(2);
		});

		it("takes any other answer for a server that is there", async () => {
			health.mockRejectedValue(ownError("rate_limited"));
			await open();
			expect(lost()).toBeUndefined();
		});
	});

	describe("the name", () => {
		it("comes from the session", async () => {
			await open();
			expect(nameField().value).toBe("Ada");
			expect(reason()).toBe("");
			expect(enabled()).toEqual(["Play with bots", "Create a game"]);
		});

		it("follows the session until the player types", async () => {
			await open();
			player.set({ ...ADA, name: "Ada L" });
			await settle();
			expect(nameField().value).toBe("Ada L");

			await type(nameField(), "");
			player.set(ADA);
			await settle();
			expect(nameField().value).toBe("");
		});

		it("disables the buttons with a reason until it is valid", async () => {
			player.set(null);
			await open(`/?join=${CODE}`);
			expect(reason()).toBe("Enter your name to play.");
			expect(enabled()).toEqual([]);
			for (const one of buttons()) {
				expect(one.getAttribute("aria-describedby")).toBe("name-problem");
			}

			await type(nameField(), "a".repeat(21));
			expect(reason()).toBe("Use 20 characters or fewer.");
			expect(nameField().getAttribute("aria-invalid")).toBe("true");
			expect(enabled()).toEqual([]);

			await type(nameField(), "Linus");
			expect(reason()).toBe("");
			expect(enabled()).toEqual(["Play with bots", "Create a game", "Join"]);
		});
	});

	describe("a new lobby", () => {
		it("with bots: creates it and goes there", async () => {
			await open();
			await press("Play with bots");
			expect(calls).toEqual(["ensure Ada", "create 60 true true"]);
			expect(url()).toBe("/lobby/K7QM2P?bots=2");
		});

		it("without bots: creates it and goes there", async () => {
			await open();
			await press("Create a game");
			expect(calls).toEqual(["ensure Ada", "create 60 true true"]);
			expect(url()).toBe("/lobby/K7QM2P");
		});

		it("starts a new player when the name has changed", async () => {
			await open();
			await type(nameField(), " Linus ");
			await press("Create a game");
			expect(calls).toEqual(["replace Linus", "create 60 true true"]);
		});

		it("keeps the player when only spaces were added", async () => {
			await open();
			await type(nameField(), "Ada ");
			await press("Create a game");
			expect(calls).toEqual(["ensure Ada", "create 60 true true"]);
		});
	});

	describe("the time per turn", () => {
		const KEY = "rummi-q.settings";
		const BUTTONS = ["Play with bots", "Create a game"];
		const TIMES = [
			["30 s", 30],
			["1 min", 60],
			["2 min", 120],
			["No timer", 0],
		] as const;

		it("is one group with a label, between the name and the buttons", async () => {
			await open();
			expect(timeGroup().querySelector("legend")?.textContent).toBe("Time per turn");
			expect(times().map(timeLabel)).toEqual(["30 s", "1 min", "2 min", "No timer"]);
			expect(new Set(times().map((one) => one.name)).size).toBe(1);
			expect(times()[0].name).not.toBe("");
			expect(chosenTime()).toEqual(["1 min"]);
			const after = Node.DOCUMENT_POSITION_FOLLOWING;
			expect(nameField().compareDocumentPosition(timeGroup()) & after).toBeTruthy();
			expect(timeGroup().compareDocumentPosition(buttons()[0]) & after).toBeTruthy();
		});

		it("is one track, which can be two by two", async () => {
			await open();
			const tracks = timeGroup().querySelectorAll(".track");
			expect(tracks.length).toBe(1);
			expect(tracks[0].classList).toContain("two-by-two");
			expect(tracks[0].querySelectorAll("input").length).toBe(4);
		});

		it("still shows the choice while a request runs", async () => {
			createLobby.mockReturnValue(deferred<LobbyCreated>().promise);
			await open();
			await pickTime("2 min");
			await press("Create a game");
			expect(timeGroup().disabled).toBe(true);
			expect(chosenTime()).toEqual(["2 min"]);
			expect(timeGroup().querySelector(".chosen")?.textContent).toBe("2 min");
			expect(timeGroup().querySelector(".thumb")).not.toBeNull();
		});

		it.each(BUTTONS.flatMap((text) => TIMES.map((time) => [text, ...time] as const)))(
			"%s sends %s as %s",
			async (text, label, seconds) => {
				await open();
				await pickTime(label);
				expect(chosenTime()).toEqual([label]);
				await press(text);
				expect(calls).toEqual(["ensure Ada", `create ${seconds} true true`]);
			},
		);

		it("is stored with the other settings", async () => {
			stored.set(KEY, '{"motion":"off"}');
			await open();
			await pickTime("No timer");
			expect(JSON.parse(stored.get(KEY) ?? "")).toEqual({ motion: "off", turnSeconds: 0 });
		});

		it.each([
			[120, "2 min", 120],
			[0, "No timer", 0],
			[45, "1 min", 60],
		])("with a stored %s shows %s and sends %s", async (saved, label, seconds) => {
			stored.set(KEY, JSON.stringify({ turnSeconds: saved }));
			await open();
			expect(chosenTime()).toEqual([label]);
			await press("Create a game");
			expect(calls).toEqual(["ensure Ada", `create ${seconds} true true`]);
		});

		it("can be chosen before there is a name", async () => {
			player.set(null);
			await open();
			expect(enabled()).toEqual([]);
			expect(timeGroup().disabled).toBe(false);
		});

		it("doesn't matter for joining with a code", async () => {
			await open();
			await pickTime("30 s");
			await type(codeField(), CODE);
			expect(createLobby).not.toHaveBeenCalled();
			expect(calls).toEqual([`info ${CODE}`, "ensure Ada"]);
			expect(url()).toBe("/lobby/K7QM2P");
		});
	});

	describe("the game options", () => {
		it("are closed at first, and open and close with their row", async () => {
			await open();
			expect(optionsRow().textContent?.trim()).toBe("Game options");
			expect(optionsRow().getAttribute("aria-expanded")).toBe("false");
			expect(optionsRow().hasAttribute("aria-controls")).toBe(false);
			expect(switches()).toEqual([]);

			await pressOptions();
			expect(optionsRow().getAttribute("aria-expanded")).toBe("true");
			const id = optionsRow().getAttribute("aria-controls") ?? "none";
			expect([
				...(element.querySelector(`#${id}`)?.querySelectorAll("button") ?? []),
			]).toEqual(switches());
			expect(switches().map((one) => one.labels[0].textContent)).toEqual([
				"Hints",
				"Show tile counts",
			]);

			await pressOptions();
			expect(optionsRow().getAttribute("aria-expanded")).toBe("false");
			expect(switches()).toEqual([]);
		});

		it("are between the time and the buttons, and can open while a request runs", async () => {
			createLobby.mockReturnValue(deferred<LobbyCreated>().promise);
			await open();
			const after = Node.DOCUMENT_POSITION_FOLLOWING;
			expect(timeGroup().compareDocumentPosition(optionsRow()) & after).toBeTruthy();
			expect(optionsRow().compareDocumentPosition(buttons()[0]) & after).toBeTruthy();
			await press("Create a game");
			expect(optionsRow().disabled).toBe(false);
			await pressOptions();
			expect(switches().map((one) => one.disabled)).toEqual([true, true]);
		});

		it("turn their arrow, but at once with reduced motion", async () => {
			const css = (await readText("src/app/pages/welcome-page/welcome-page.css")).replace(
				/\s+/g,
				" ",
			);
			const none = ".chevron { transition: none; }";
			expect(css).toContain(`@media (prefers-reduced-motion: reduce) { ${none} }`);
			expect(css).toContain(`:host-context([data-motion="reduced"]) ${none}`);
		});
	});

	describe("the tile counts", () => {
		const KEY = "rummi-q.settings";
		const icon = () => tileCounts().querySelector(".thumb path")?.getAttribute("d");

		it("show the first time, and change with the switch and its name", async () => {
			await open();
			await pressOptions();
			expect(tileCounts().querySelector(".track")?.getAttribute("aria-hidden")).toBe("true");
			expect([tileCountsOn(), icon()]).toEqual(["true", ICONS.count]);
			await pressTileCounts();
			expect([tileCountsOn(), icon()]).toEqual(["false", ICONS["count-off"]]);
			expect(hintsOn()).toBe("true");
			tileCounts().labels[0].click();
			await settle();
			expect(tileCountsOn()).toBe("true");
		});

		it.each(["Play with bots", "Create a game"])("are sent by %s, on and off", async (text) => {
			createLobby.mockRejectedValueOnce(ownError("rate_limited"));
			await open();
			await press(text);
			await pressOptions();
			await pressTileCounts();
			await press(text);
			expect(createLobby.mock.calls).toEqual([
				[60, true, true],
				[60, true, false],
			]);
		});

		it("are stored with the other settings", async () => {
			stored.set(KEY, '{"motion":"off"}');
			await open();
			await pressOptions();
			await pressTileCounts();
			expect(JSON.parse(stored.get(KEY) ?? "")).toEqual({ motion: "off", tileCounts: false });
		});

		it("are as they were on the last visit, also when the row stays closed", async () => {
			stored.set(KEY, '{"tileCounts":false}');
			await open();
			await press("Create a game");
			expect(calls).toEqual(["ensure Ada", "create 60 true false"]);
		});

		it("show as they were on the last visit", async () => {
			stored.set(KEY, '{"tileCounts":false}');
			await open();
			await pressOptions();
			expect([hintsOn(), tileCountsOn()]).toEqual(["true", "false"]);
		});
	});

	describe("the hints", () => {
		const KEY = "rummi-q.settings";
		const icon = () => hints().querySelector(".thumb path")?.getAttribute("d");

		it("are a switch with a name, between the time and the buttons", async () => {
			await open();
			await pressOptions();
			expect([...hints().labels].map((one) => one.textContent)).toEqual(["Hints"]);
			expect(hints().querySelector(".track")?.getAttribute("aria-hidden")).toBe("true");
			const after = Node.DOCUMENT_POSITION_FOLLOWING;
			expect(timeGroup().compareDocumentPosition(hints()) & after).toBeTruthy();
			expect(hints().compareDocumentPosition(buttons()[0]) & after).toBeTruthy();
		});

		it("are on the first time, and change with the switch and its name", async () => {
			await open();
			await pressOptions();
			expect([hintsOn(), icon()]).toEqual(["true", ICONS.hint]);
			await pressHints();
			expect([hintsOn(), icon()]).toEqual(["false", ICONS["hint-off"]]);
			hints().labels[0].click();
			await settle();
			expect(hintsOn()).toBe("true");
		});

		it.each(["Play with bots", "Create a game"])("are sent by %s, on and off", async (text) => {
			createLobby.mockRejectedValueOnce(ownError("rate_limited"));
			await open();
			await press(text);
			await pressOptions();
			await pressHints();
			await press(text);
			expect(createLobby.mock.calls).toEqual([
				[60, true, true],
				[60, false, true],
			]);
		});

		it("are stored with the other settings", async () => {
			stored.set(KEY, '{"motion":"off"}');
			await open();
			await pickTime("2 min");
			await pressOptions();
			await pressHints();
			expect(JSON.parse(stored.get(KEY) ?? "")).toEqual({
				motion: "off",
				turnSeconds: 120,
				hints: false,
			});
		});

		it("are as they were on the last visit", async () => {
			stored.set(KEY, '{"hints":false}');
			await open();
			await pressOptions();
			expect(hintsOn()).toBe("false");
			await press("Create a game");
			expect(calls).toEqual(["ensure Ada", "create 60 false true"]);
		});

		it("leave the name at the top of its row on a phone on its side", async () => {
			const css = await readText("src/app/pages/welcome-page/welcome-page.css");
			const side = css.split("@media (min-width: 480px) and (max-height: 500px) {")[1];
			expect(side).toMatch(/\.actions \{[^}]*align-items: start;/);
		});
	});

	describe("joining with a code", () => {
		it("is one block with the code and then the button", async () => {
			await open();
			const join = element.querySelector(".join");
			// The layout of a phone on its side counts on this place.
			expect(join?.matches(".actions > :nth-child(5)")).toBe(true);
			expect([...(join?.children ?? [])].map((one) => one.localName)).toEqual([
				"h2",
				"app-code-field",
				"button",
			]);
			expect(join?.lastElementChild).toBe(button("Join"));
		});

		it("is one row from 480 px, with boxes as high as the button", async () => {
			const wide = "@media (min-width: 480px) {";
			const css = await readText("src/app/pages/welcome-page/welcome-page.css");
			const [before, row] = css.split(wide);
			expect(before).toMatch(/^\.join \{/m);
			expect(before).not.toContain("grid-template-columns");
			expect(row).toMatch(
				/^\s*\.join \{\s*grid-template-columns: minmax\(0, 1fr\) auto;\s*align-items: center;/,
			);
			expect(row).toMatch(/\.join > \.label \{\s*grid-column: 1 \/ -1;/);
			// The spinner is 23 px to the left of the label.
			expect(row).toMatch(/\.join > \.btn \{\s*padding-inline: var\(--space-32\);/);

			const boxes = await readText("src/app/pages/welcome-page/code-field/code-field.css");
			expect(boxes.split(wide)[1]).toMatch(/^\s*\.box \{\s*min-height: var\(--touch\);/);
		});

		it("checks a completed code and goes there", async () => {
			await open();
			await type(codeField(), "k7qm2");
			expect(calls).toEqual([]);
			await type(codeField(), "K7QM2p");
			expect(calls).toEqual([`info ${CODE}`, "ensure Ada"]);
			expect(url()).toBe("/lobby/K7QM2P");
		});

		it.each<[string, () => Promise<LobbyInfo>, string]>([
			[
				"an unknown code",
				() => Promise.reject(new ApiError("not_found", "Lobby not found.")),
				"No game with this code.",
			],
			[
				"a full lobby",
				() => Promise.resolve({ ...WAITING, seats_taken: 4 }),
				"This game is full.",
			],
			[
				"a running game, also when it is full",
				() => Promise.resolve({ ...WAITING, status: "playing", seats_taken: 4 }),
				"This game has already started.",
			],
			[
				"a finished game",
				() => Promise.resolve({ ...WAITING, status: "finished" }),
				"This game has already started.",
			],
		])("refuses %s and creates no player", async (_, answer, message) => {
			player.set(null);
			lobbyInfo.mockImplementation(answer);
			await open();
			await type(nameField(), "Ada");
			await type(codeField(), CODE);
			expect(alert()).toBe(message);
			expect(speech.heard()).toBe(message);
			expect(codeField().getAttribute("aria-invalid")).toBe("true");
			expect(calls).toEqual([]);
			expect(url()).toBe("/");

			await type(codeField(), "K7QM2");
			expect(alert()).toBe("");
			expect(codeField().hasAttribute("aria-invalid")).toBe(false);
		});

		it("shows another error without blaming the code, and can try again", async () => {
			lobbyInfo.mockRejectedValueOnce(ownError("rate_limited"));
			await open();
			await type(codeField(), CODE);
			expect(alert()).toBe(ownError("rate_limited").message);
			expect(codeField().hasAttribute("aria-invalid")).toBe(false);

			await press("Join");
			expect(url()).toBe("/lobby/K7QM2P");
		});

		it("sends nothing while the name is not valid", async () => {
			player.set(null);
			await open();
			await type(codeField(), CODE);
			await enter(codeField());
			expect(calls).toEqual([]);
			expect(url()).toBe("/");
		});
	});

	describe("while a request runs", () => {
		const busy = () =>
			buttons().flatMap((one) =>
				one.getAttribute("aria-busy") === "true" ? [one.textContent?.trim()] : [],
			);
		const spinners = () =>
			[...element.querySelectorAll(".spinner")].map((one) =>
				one.closest("button")?.textContent?.trim(),
			);

		it.each(["Play with bots", "Create a game"])("shows it on %s only", async (text) => {
			const answer = deferred<LobbyCreated>();
			createLobby.mockReturnValue(answer.promise);
			await open(`/?join=${CODE}`);
			await pressOptions();
			await press(text);

			expect(busy()).toEqual([text]);
			expect(spinners()).toEqual([text]);
			expect(enabled()).toEqual([]);
			expect(nameField().readOnly).toBe(true);
			expect(codeField().readOnly).toBe(true);
			expect(timeGroup().disabled).toBe(true);
			expect(switches().map((one) => one.disabled)).toEqual([true, true]);
			expectOneAccent();

			// A second start, by a way that a disabled button doesn't stop.
			await enter(nameField());
			expect(lobbyInfo).not.toHaveBeenCalled();
			expect(createLobby).toHaveBeenCalledTimes(1);

			answer.resolve({ code: CODE });
			await settle();
			expect(url()).toMatch(/^\/lobby\/K7QM2P/);
		});

		it("shows it on Join only", async () => {
			lobbyInfo.mockReturnValue(deferred<LobbyInfo>().promise);
			await open(`/?join=${CODE}`);
			await pressOptions();
			await press("Join");
			expect(busy()).toEqual(["Join"]);
			expect(spinners()).toEqual(["Join"]);
			expect(enabled()).toEqual([]);
			expect(timeGroup().disabled).toBe(true);
			expect(switches().map((one) => one.disabled)).toEqual([true, true]);
		});

		it("goes nowhere when the player has left the page", async () => {
			const answer = deferred<LobbyCreated>();
			createLobby.mockReturnValue(answer.promise);
			await open();
			await press("Play with bots");
			await TestBed.inject(Router).navigateByUrl("/leaderboard");
			answer.resolve({ code: CODE });
			await settle();
			expect(url()).toBe("/leaderboard");
		});

		it("creates no player when the player has left during the check of a code", async () => {
			const answer = deferred<LobbyInfo>();
			lobbyInfo.mockReturnValue(answer.promise);
			await open();
			await type(codeField(), CODE);
			await TestBed.inject(Router).navigateByUrl("/leaderboard");
			answer.resolve(WAITING);
			await settle();
			expect(calls).toEqual([]);
			expect(url()).toBe("/leaderboard");
		});
	});

	describe("after a failure", () => {
		it("shows the reason, gives the focus back and lets me try again", async () => {
			const answer = deferred<LobbyCreated>();
			createLobby.mockReturnValueOnce(answer.promise);
			await open();
			button("Create a game").focus();
			await press("Create a game");
			// A browser takes the focus from a disabled button; jsdom doesn't.
			button("Create a game").blur();
			answer.reject(ownError("rate_limited"));
			await settle();

			expect(alert()).toBe(ownError("rate_limited").message);
			expect(element.querySelector(".spinner")).toBeNull();
			expect(document.activeElement).toBe(button("Create a game"));

			await press("Create a game");
			expect(url()).toBe("/lobby/K7QM2P");
		});

		it.each(["Play with bots", "Create a game", "Join"])(
			"lets me choose the time and the options again after %s, and keeps the choice",
			async (text) => {
				createLobby.mockRejectedValueOnce(ownError("rate_limited"));
				lobbyInfo.mockRejectedValueOnce(ownError("rate_limited"));
				await open(`/?join=${CODE}`);
				await pickTime("2 min");
				await pressOptions();
				await pressHints();
				await pressTileCounts();
				await press(text);
				expect(alert()).toBe(ownError("rate_limited").message);
				expect(timeGroup().disabled).toBe(false);
				expect(chosenTime()).toEqual(["2 min"]);
				expect(switches().map((one) => one.disabled)).toEqual([false, false]);
				expect([hintsOn(), tileCountsOn()]).toEqual(["false", "false"]);
			},
		);

		it("leaves the focus where the player has put it", async () => {
			const answer = deferred<LobbyCreated>();
			createLobby.mockReturnValueOnce(answer.promise);
			await open();
			await press("Create a game");
			nameField().focus();
			answer.reject(ownError("rate_limited"));
			await settle();
			expect(document.activeElement).toBe(nameField());
		});

		it("says when the server is gone, with the focus, and keeps the name", async () => {
			createLobby.mockRejectedValueOnce(ownError("network"));
			await open();
			await type(nameField(), "Linus");
			button("Create a game").focus();
			await press("Create a game");
			const heading = element.querySelector("rq-empty-state h2");
			expect(heading?.textContent).toBe("Can't reach the game server.");
			expect(document.activeElement).toBe(heading);
			expect(alert()).toBe("");
			element.querySelector<HTMLButtonElement>("rq-empty-state button")?.click();
			await settle();
			expect(nameField().value).toBe("Linus");
			await press("Create a game");
			expect(url()).toBe("/lobby/K7QM2P");
		});

		it("forgets a player the server doesn't know, but keeps the name", async () => {
			createLobby.mockRejectedValueOnce(ownError("unauthorized"));
			await open();
			await press("Create a game");
			expect(session.forget).toHaveBeenCalledTimes(1);
			expect(nameField().value).toBe("Ada");

			calls = [];
			await press("Create a game");
			expect(calls).toEqual(["ensure Ada", "create 60 true true"]);
			expect(url()).toBe("/lobby/K7QM2P");
		});
	});

	describe("an invite", () => {
		it("fills the code, focuses the name and waits for Enter", async () => {
			player.set(null);
			await open("/?join=k7qm2p");
			expect(codeField().value).toBe(CODE);
			expect(document.activeElement).toBe(nameField());
			expectOneAccent();

			await type(nameField(), "Linus");
			await enter(nameField(), { isComposing: true });
			expect(calls).toEqual([]);

			await enter(nameField());
			expect(calls).toEqual([`info ${CODE}`, "ensure Linus"]);
			expect(url()).toBe("/lobby/K7QM2P");
		});

		it("can be joined with the button", async () => {
			await open(`/?join=${CODE}`);
			expect(calls).toEqual([]);
			await press("Join");
			expect(url()).toBe("/lobby/K7QM2P");
		});

		it.each(["/", "/?join=", "/?join=A&join=B"])("is not there at %s", async (address) => {
			await open(address);
			expect(codeField().value).toBe("");
			expect(document.activeElement).not.toBe(nameField());
			await enter(nameField());
			expect(calls).toEqual([]);
			expect(url()).toBe("/");
		});

		it.each([
			"K7QM2",
			"K7QM2PX",
			"K7QM20",
			"https%3A%2F%2Fevil.example%2FK7QM2P",
			"%2F%2Fevil.example",
			"//evil.example",
			"%2e%2e",
			"%2e%2e%2f%2e%2e",
			"javascript:alert(1)",
			"%3Cscript%3E",
			"%C3%9F7QM2",
			"K7QM2%C3%9F",
			"K7QM2O",
			"K7QM21",
			"K7QM2I",
			"K7QM2L",
			"K7QM2P&join=K7QM2P",
		])("takes only ?join=%s out of the address", async (join) => {
			await open(`/?a=1&join=${join}&b=2#c`);
			expect(codeField().value).toBe("");
			expect(url()).toBe("/?a=1&b=2#c");
			expect(calls).toEqual([]);
		});

		it("keeps a valid code in the address", async () => {
			await open(`/?join=${CODE}`);
			expect(url()).toBe(`/?join=${CODE}`);
		});
	});
});
