import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, type Routes } from "@angular/router";
import { SoundService } from "../../../shared/sound/sound.service";
import { fakeDialog } from "../../../shared/testing/fake-dialog";
import { ThemeService } from "../../../shared/theme/theme-service";
import { type ShortcutAction, SHORTCUTS } from "../shortcuts.service";
import { GameMenu } from "./game-menu";

@Component({ template: "" })
class Blank {}

describe("GameMenu", () => {
	let fixture: ComponentFixture<GameMenu>;
	let element: HTMLElement;
	let soundToggle: ReturnType<typeof vi.fn>;

	beforeEach(() => fakeDialog());

	async function render(canReset = true, routes: Routes = []): Promise<void> {
		const theme = { theme: signal("system"), set: vi.fn() };
		soundToggle = vi.fn();
		TestBed.configureTestingModule({
			providers: [
				provideRouter(routes),
				{ provide: ThemeService, useValue: theme },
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

	it.each<[string, () => void]>([
		["Escape", () => panel()?.dispatchEvent(new Event("cancel", { cancelable: true }))],
		["its button", () => item("Close menu")?.click()],
		["a click beside it", () => panel()?.click()],
	])("closes with %s and gives the focus back", async (_, act) => {
		await render();
		await press(toggle());
		act();
		await fixture.whenStable();
		expect(panel()).toBeNull();
		expect(document.activeElement).toBe(toggle());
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
		await press(item("Close menu"));
		for (let i = 0; i < all.length; i++) {
			await press(toggle());
			await press(rows()[i]);
			expect(panel()).toBeNull();
		}
		expect(actions).toEqual(all);
	});

	it("blocks what isn't possible now", async () => {
		await render();
		fixture.componentRef.setInput("available", new Set(["sort"]));
		await press(toggle());
		expect(rows().map((row) => row.disabled)).toEqual([true, true, true, false, true, true]);
	});

	it("stays open for the theme and the sound", async () => {
		await render();
		await press(toggle());
		await press(panel()?.querySelector<HTMLElement>("rq-theme-button button"));
		expect(soundToggle).not.toHaveBeenCalled();
		await press(panel()?.querySelector<HTMLElement>('[role="switch"][aria-label="Sound"]'));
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

	it("links to How to play only when that page exists", async () => {
		await render();
		await press(toggle());
		expect(item("How to play")).toBeUndefined();
		TestBed.resetTestingModule();
		await render(true, [{ path: "how", component: Blank }]);
		await press(toggle());
		expect(item("How to play")?.getAttribute("href")).toBe("/how");
	});
});
