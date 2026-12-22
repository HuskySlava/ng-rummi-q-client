import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ownError } from "../api/api-error";
import type { PlayerCreated } from "../api/protocol";
import { SessionService } from "../api/session.service";
import { Coach } from "../coach/coach-service";
import { LastGame } from "../services/last-game.service";
import { AudioEngine } from "../sound/audio-engine";
import { fakeDialog } from "../testing/fake-dialog";
import { fakeStorage } from "../testing/fake-storage";
import { FakeWait } from "../testing/fake-wait";
import { RELOAD_HOME } from "./forget-device";
import { SettingsSheet } from "./settings-sheet";

const ADA: PlayerCreated = { player_id: "p_1", name: "Ada", token: "tok_1" };
const LINUS: PlayerCreated = { player_id: "p_2", name: "Linus", token: "tok_2" };
const QUESTION = "This starts a new profile. Your scores stay with the old one.";

describe("SettingsSheet", () => {
	const player = signal<PlayerCreated | null>(ADA);
	const root = document.documentElement;
	let values: Map<string, string>;
	let replacePlayer: ReturnType<typeof vi.fn<(name: string) => Promise<PlayerCreated>>>;
	let restart: ReturnType<typeof vi.fn>;
	let forget: ReturnType<typeof vi.fn>;
	let reload: ReturnType<typeof vi.fn>;
	let fixture: ComponentFixture<SettingsSheet>;
	let element: HTMLElement;
	let speech: FakeWait;
	let home: HTMLElement;

	beforeEach(() => {
		fakeDialog();
		values = new Map();
		vi.stubGlobal("localStorage", fakeStorage(values));
		player.set(ADA);
		restart = vi.fn();
		forget = vi.fn();
		reload = vi.fn();
		replacePlayer = vi.fn(() => {
			player.set(LINUS);
			return Promise.resolve(LINUS);
		});
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		element.remove();
		home.remove();
		vi.unstubAllGlobals();
		["data-theme", "data-motion", "data-tile-size"].forEach((name) =>
			root.removeAttribute(name),
		);
	});

	async function render(inGame = false): Promise<void> {
		speech = new FakeWait();
		TestBed.configureTestingModule({
			providers: [
				speech.provider,
				{ provide: SessionService, useValue: { player, replacePlayer, forget } },
				{ provide: RELOAD_HOME, useValue: reload },
				{ provide: Coach, useValue: { restart } },
				{ provide: AudioEngine, useValue: { state: "none", open: vi.fn() } },
			],
		});
		home = speech.listen();
		fixture = TestBed.createComponent(SettingsSheet);
		fixture.componentRef.setInput("inGame", inGame);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		await settle();
	}

	async function settle(): Promise<void> {
		for (let i = 0; i < 10; i++) {
			await Promise.resolve();
		}
		await fixture.whenStable();
	}

	const settings = () => JSON.parse(values.get("rummi-q.settings") ?? "{}") as unknown;
	const text = () => element.textContent?.replace(/\s+/g, " ") ?? "";
	const field = () => element.querySelector<HTMLInputElement>("#settings-name");
	const error = () => element.querySelector(".error")?.textContent;
	const findButton = (label: string) =>
		[...element.querySelectorAll("button")].find(
			(one) => (one.getAttribute("aria-label") ?? one.textContent)?.trim() === label,
		);
	const button = (label: string) => findButton(label) ?? expect.fail(`No button ${label}`);

	async function press(label: string): Promise<void> {
		button(label).click();
		await settle();
	}

	/** Picks an answer, by the title of the group and the label. */
	async function pick(legend: string, label: string): Promise<void> {
		const group = [...element.querySelectorAll("fieldset")].find(
			(one) => one.querySelector("legend")?.textContent === legend,
		);
		const option = [...(group?.querySelectorAll("label") ?? [])].find(
			(one) => one.textContent?.trim() === label,
		);
		option?.querySelector("input")?.click();
		await settle();
	}

	const picked = () =>
		[...element.querySelectorAll<HTMLInputElement>("input:checked")].map((one) =>
			one.closest("label")?.textContent?.trim(),
		);

	async function typeName(name: string): Promise<void> {
		const input = field()!;
		input.value = name;
		input.dispatchEvent(new Event("input"));
		await settle();
	}

	it("applies and saves each setting at once", async () => {
		await render();
		expect(element.querySelector("h2")?.textContent).toBe("Settings");
		expect(picked()).toEqual(["System", "On", "Auto"]);

		await pick("Theme", "Dark");
		expect(root.getAttribute("data-theme")).toBe("dark");
		expect(values.get("rq-theme")).toBe("dark");

		await pick("Motion", "Reduced");
		expect(root.getAttribute("data-motion")).toBe("reduced");
		await pick("Tile size", "Larger");
		expect(root.getAttribute("data-tile-size")).toBe("larger");
		expect(button("Sound").getAttribute("aria-checked")).toBe("true");
		await press("Sound");
		expect(button("Sound").getAttribute("aria-checked")).toBe("false");
		expect(settings()).toEqual({ motion: "off", tileSize: "larger", sound: false });
		expect(picked()).toEqual(["Dark", "Reduced", "Larger"]);
	});

	it("shows what was saved", async () => {
		values.set("rq-theme", "light");
		values.set("rummi-q.settings", '{"motion":"off","tileSize":"larger","sound":false}');
		await render();
		expect(picked()).toEqual(["Light", "Reduced", "Larger"]);
		expect(button("Sound").getAttribute("aria-checked")).toBe("false");
	});

	it("says when the device asks for reduced motion", async () => {
		await render();
		expect(text()).not.toContain("Your device asks");
		TestBed.resetTestingModule();
		element.remove();
		home.remove();
		const query = { matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() };
		vi.stubGlobal("matchMedia", () => query);
		await render();
		expect(text()).toContain("Your device asks for reduced motion.");
	});

	it("turns the tips on again", async () => {
		await render();
		await press("Show first-game tips again");
		expect(restart).toHaveBeenCalledTimes(1);
		expect(text()).toContain("Tips are on again.");
		expect(speech.heard()).toBe("Tips are on again.");
	});

	it("wants to close", async () => {
		await render();
		const dismiss = vi.fn();
		fixture.componentInstance.dismiss.subscribe(dismiss);
		await press("Close");
		expect(dismiss).toHaveBeenCalledTimes(1);
	});

	describe("forget me", () => {
		const FORGET = "Forget me on this device";
		const WARNING =
			"This removes your name and settings from this device. You can't get this profile back.";

		it("asks in the same sheet, and then does it once", async () => {
			await render();
			expect(text()).not.toContain(WARNING);
			await press(FORGET);
			expect(text()).toContain(WARNING);
			expect(element.querySelectorAll("dialog").length).toBe(1);
			expect(document.activeElement).toBe(button("Cancel"));
			expect(forget).not.toHaveBeenCalled();
			await press("Forget me");
			expect(forget).toHaveBeenCalledTimes(1);
			expect(reload).toHaveBeenCalledTimes(1);
		});

		it("changes nothing after Cancel", async () => {
			values.set("rq-theme", "dark");
			await render();
			await press(FORGET);
			await press("Cancel");
			expect(text()).not.toContain(WARNING);
			expect(document.activeElement).toBe(button(FORGET));
			expect(forget).not.toHaveBeenCalled();
			expect(reload).not.toHaveBeenCalled();
			expect(values.get("rq-theme")).toBe("dark");
		});

		it("is there during a game, but not without a player", async () => {
			await render(true);
			expect(findButton(FORGET)).toBeDefined();
			player.set(null);
			await settle();
			expect(findButton(FORGET)).toBeUndefined();
		});

		it("waits while my name changes, also when it asked already", async () => {
			let answer!: (created: PlayerCreated) => void;
			replacePlayer.mockReturnValue(new Promise((resolve) => (answer = resolve)));
			await render();
			await typeName("Linus");
			await press("Change name");
			button("Start new profile").click();
			await settle();
			expect(button(FORGET).disabled).toBe(true);
			answer(LINUS);
			await settle();

			await press(FORGET);
			replacePlayer.mockReturnValue(new Promise(() => undefined));
			await typeName("Grace");
			await press("Change name");
			button("Start new profile").click();
			await settle();
			expect(button("Forget me").disabled).toBe(true);
		});
	});

	describe("my name", () => {
		it("changes only after a yes, and my last game is not mine any more", async () => {
			await render();
			TestBed.inject(LastGame).save("K7QM2P", "playing");
			const renamed = vi.fn();
			fixture.componentInstance.renamed.subscribe(renamed);
			expect(field()?.value).toBe("Ada");
			await typeName(" Linus ");
			await press("Change name");
			expect(text()).toContain(QUESTION);
			expect(element.querySelectorAll("dialog").length).toBe(1);
			expect(document.activeElement).toBe(button("Cancel"));
			expect(replacePlayer).not.toHaveBeenCalled();

			await press("Start new profile");
			expect(replacePlayer).toHaveBeenCalledExactlyOnceWith(" Linus ");
			expect(field()?.value).toBe("Linus");
			expect(document.activeElement).toBe(field());
			expect(speech.heard()).toBe("Your name is Linus.");
			expect(renamed).toHaveBeenCalledTimes(1);
			expect(TestBed.inject(LastGame).statusOf("K7QM2P")).toBeNull();
		});

		it("stays after Cancel", async () => {
			await render();
			await typeName("Linus");
			await press("Change name");
			await press("Cancel");
			expect(replacePlayer).not.toHaveBeenCalled();
			expect(text()).not.toContain(QUESTION);
			expect(document.activeElement).toBe(field());
		});

		it("asks with Enter too, but not in an input method", async () => {
			await render();
			await typeName("Linus");
			const enter = { key: "Enter", bubbles: true };
			field()?.dispatchEvent(new KeyboardEvent("keydown", { ...enter, isComposing: true }));
			await settle();
			expect(text()).not.toContain(QUESTION);
			field()?.dispatchEvent(new KeyboardEvent("keydown", enter));
			await settle();
			expect(text()).toContain(QUESTION);
		});

		it.each([
			["Ada ", ""],
			["", "Enter your name to play."],
			["a".repeat(21), "Use 20 characters or fewer."],
		])("asks nothing for %j", async (name, problem) => {
			await render();
			await typeName(name);
			await press("Change name");
			expect(text()).not.toContain(QUESTION);
			expect(error()).toBe(problem);
		});

		it("keeps the old profile and says why when it fails", async () => {
			replacePlayer.mockRejectedValue(ownError("network"));
			await render();
			TestBed.inject(LastGame).save("K7QM2P", "playing");
			await typeName("Linus");
			await press("Change name");
			await press("Start new profile");
			expect(error()).toBe(ownError("network").message);
			expect(speech.heard()).toBe(ownError("network").message);
			expect(player()).toBe(ADA);
			expect(field()?.value).toBe("Linus");
			expect(TestBed.inject(LastGame).statusOf("K7QM2P")).toBe("playing");
			await typeName("Grace");
			expect(error()).toBe("");
		});

		it("sends one request for two taps, also when the sheet closes before the answer", async () => {
			let answer!: (created: PlayerCreated) => void;
			replacePlayer.mockReturnValue(new Promise((resolve) => (answer = resolve)));
			await render();
			const lastGame = TestBed.inject(LastGame);
			lastGame.save("K7QM2P", "playing");
			await typeName("Linus");
			await press("Change name");
			const yes = button("Start new profile");
			yes.click();
			yes.click();
			await settle();
			yes.click();
			expect(yes.disabled).toBe(true);
			expect(yes.getAttribute("aria-busy")).toBe("true");
			expect(replacePlayer).toHaveBeenCalledTimes(1);
			fixture.destroy();
			answer(LINUS);
			for (let i = 0; i < 10; i++) {
				await Promise.resolve();
			}
			expect(lastGame.statusOf("K7QM2P")).toBeNull();
		});

		it("can't change during a game", async () => {
			await render(true);
			expect(field()).toBeNull();
			expect(findButton("Change name")).toBeUndefined();
			expect(element.querySelector(".current")?.textContent).toBe("Ada");
			expect(text()).toContain("Leave the game to change your name.");
		});

		it("is hidden without a player", async () => {
			player.set(null);
			await render();
			expect(text()).not.toContain("Your name");
		});
	});
});
