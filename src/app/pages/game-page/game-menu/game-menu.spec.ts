import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { SessionService } from "../../../shared/api/session.service";
import { LayoutService } from "../../../shared/layout/layout.service";
import { SoundService } from "../../../shared/sound/sound.service";
import { fakeDialog } from "../../../shared/testing/fake-dialog";
import { readText } from "../../../shared/testing/files";
import { ThemeService } from "../../../shared/theme/theme-service";
import { type ShortcutAction, SHORTCUTS } from "../shortcuts.service";
import { GameMenu } from "./game-menu";

describe("GameMenu", () => {
	let fixture: ComponentFixture<GameMenu>;
	let element: HTMLElement;
	let soundToggle: ReturnType<typeof vi.fn>;

	const touch = signal(false);

	beforeEach(() => {
		touch.set(false);
		fakeDialog();
	});

	async function render(canReset = true): Promise<void> {
		const theme = { theme: signal("system"), set: vi.fn() };
		soundToggle = vi.fn();
		TestBed.configureTestingModule({
			providers: [
				{ provide: ThemeService, useValue: theme },
				{ provide: SessionService, useValue: { player: signal(null) } },
				{ provide: LayoutService, useValue: { touch } },
				{ provide: SoundService, useValue: { on: signal(true), toggle: soundToggle } },
			],
		});
		fixture = TestBed.createComponent(GameMenu);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		fixture.componentRef.setInput("canReset", canReset);
		await fixture.whenStable();
	}

	const toggle = () => element.querySelector<HTMLButtonElement>('[aria-label="Menu"]')!;
	const panel = () => element.querySelector<HTMLDialogElement>("#game-menu");
	const rows = () => [...element.querySelectorAll<HTMLButtonElement>("#game-menu .action")];
	const item = (label: string) =>
		[...element.querySelectorAll<HTMLElement>("#game-menu button, #game-menu a")].find(
			(one) => one.textContent?.trim() === label,
		);

	const escape = () => panel()?.dispatchEvent(new Event("cancel", { cancelable: true }));

	async function press(target: HTMLElement | null | undefined): Promise<void> {
		target?.focus();
		target?.click();
		await fixture.whenStable();
	}

	it("opens as a dialog with a name", async () => {
		await render();
		expect(panel()).toBeNull();
		expect(toggle().getAttribute("aria-expanded")).toBe("false");
		await press(toggle());
		expect(panel()?.open).toBe(true);
		expect(toggle().getAttribute("aria-expanded")).toBe("true");
		const title = element.querySelector(`#${panel()?.getAttribute("aria-labelledby")}`);
		expect(title?.textContent).toBe("Menu");
		expect(panel()?.contains(document.activeElement)).toBe(true);
	});

	it.each<[string, boolean, () => void]>([
		["Escape", false, escape],
		["Escape", true, escape],
		["a click beside it", false, () => panel()?.click()],
		["a click beside it", true, () => panel()?.click()],
		["its button", true, () => item("Close menu")?.click()],
	])("closes with %s (touch: %s) and gives the focus back", async (_, touches, act) => {
		touch.set(touches);
		await render();
		await press(toggle());
		act();
		await fixture.whenStable();
		expect(panel()).toBeNull();
		expect(document.activeElement).toBe(toggle());
	});

	it("opens right under its button in the one row of a phone", async () => {
		const phone = "@media (max-width: 599.98px) {";
		const menu = await readText("src/app/pages/game-page/game-menu/game-menu.css");
		expect(menu.split(phone)[1]).toMatch(
			/^\s*\.panel \{\s*top: calc\(var\(--space-4\) \+ var\(--touch\) \+ var\(--safe-top\)\);\s*\}/,
		);
		// The bar has the same space above the button.
		const page = await readText("src/app/pages/game-page/game-page.css");
		expect(page.split(phone)[1]).toMatch(/^\s*\.bar \{[^}]*\spadding: var\(--space-4\) /);
	});

	it("has a button to close it only for touch", async () => {
		await render();
		await press(toggle());
		expect(item("Close menu")).toBeUndefined();
		touch.set(true);
		await fixture.whenStable();
		expect(item("Close menu")).toBeDefined();
	});

	it("has a line between the actions of the turn and the rest", async () => {
		await render();
		await press(toggle());
		const lines = panel()!.querySelectorAll("hr");
		expect(lines.length).toBe(1);
		expect(lines[0].previousElementSibling).toBe(item("Reset"));
		expect(lines[0].nextElementSibling?.querySelector('[role="switch"]')).not.toBeNull();
	});

	it("shows every key, and does what it does", async () => {
		await render();
		const all = SHORTCUTS.map((one) => one.action);
		fixture.componentRef.setInput("available", new Set(all));
		const actions: ShortcutAction[] = [];
		fixture.componentInstance.action.subscribe((action) => actions.push(action));
		await press(toggle());
		expect(rows().map((row) => [...row.children].map((one) => one.textContent))).toEqual([
			["Draw", "D"],
			["End turn", "Enter"],
			["Undo", "Z"],
			["Sort", "S"],
			["Hint", "H"],
			["Clear selection", "Esc"],
		]);
		escape();
		await fixture.whenStable();
		expect(panel()).toBeNull();
		for (let i = 0; i < all.length; i++) {
			await press(toggle());
			await press(rows()[i]);
			expect(panel()).toBeNull();
		}
		expect(actions).toEqual(all);
	});

	it("has the same rows without Hint in a game without hints", async () => {
		await render();
		const others = SHORTCUTS.filter((one) => one.action !== "hint");
		fixture.componentRef.setInput("hints", false);
		fixture.componentRef.setInput("available", new Set(SHORTCUTS.map((one) => one.action)));
		const actions: ShortcutAction[] = [];
		fixture.componentInstance.action.subscribe((action) => actions.push(action));
		await press(toggle());
		expect(rows().map((row) => row.querySelector("span")?.textContent)).toEqual(
			others.map((one) => one.label),
		);
		expect(panel()?.textContent).not.toMatch(/hint/i);
		escape();
		await fixture.whenStable();
		for (let i = 0; i < others.length; i++) {
			await press(toggle());
			await press(rows()[i]);
		}
		expect(actions).toEqual(others.map((one) => one.action));
	});

	it("blocks what isn't possible now", async () => {
		await render();
		fixture.componentRef.setInput("available", new Set(["sort"]));
		await press(toggle());
		expect(rows().map((row) => row.disabled)).toEqual([true, true, true, false, true, true]);
	});

	it("has one quick button for the sound, and stays open for it", async () => {
		await render();
		await press(toggle());
		const switches = panel()?.querySelectorAll<HTMLElement>('[role="switch"]');
		expect(switches?.length).toBe(1);
		await press(switches?.[0]);
		expect(soundToggle).toHaveBeenCalledOnce();
		expect(panel()).not.toBeNull();
	});

	it("resets the turn and closes", async () => {
		await render();
		const reset = vi.fn();
		fixture.componentInstance.resetTurn.subscribe(reset);
		await press(toggle());
		await press(item("Reset"));
		expect(reset).toHaveBeenCalledTimes(1);
		expect(panel()).toBeNull();
	});

	it("blocks Reset when nothing was moved", async () => {
		await render(false);
		await press(toggle());
		expect((item("Reset") as HTMLButtonElement).disabled).toBe(true);
	});

	it("leaves", async () => {
		await render();
		const leave = vi.fn();
		fixture.componentInstance.leave.subscribe(leave);
		await press(toggle());
		await press(item("Leave game"));
		expect(leave).toHaveBeenCalledTimes(1);
	});

	it.each([
		["Settings", "rq-settings-sheet"],
		["How to play", "rq-how-to-play"],
	])("opens %s in its place, and gives the focus back to its button", async (label, content) => {
		await render();
		await press(toggle());
		await press(item(label));
		const dialogs = [...element.querySelectorAll("dialog")];
		expect(dialogs.length).toBe(1);
		expect(dialogs[0].open).toBe(true);
		expect(element.querySelector("dialog h2")?.textContent).toBe(label);
		expect(element.querySelector(content)).not.toBeNull();
		expect(dialogs[0].contains(document.activeElement)).toBe(true);

		await press(element.querySelector<HTMLElement>('dialog [aria-label="Close"]'));
		expect(element.querySelector("dialog")).toBeNull();
		expect(document.activeElement).toBe(toggle());
	});
});
