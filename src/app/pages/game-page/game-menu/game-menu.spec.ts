import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, type Routes } from "@angular/router";
import { SoundService } from "../../../shared/sound/sound.service";
import { ThemeService } from "../../../shared/theme/theme-service";
import { type ShortcutAction, SHORTCUTS } from "../shortcuts.service";
import { GameMenu } from "./game-menu";

@Component({ template: "" })
class Blank {}

describe("GameMenu", () => {
	let fixture: ComponentFixture<GameMenu>;
	let element: HTMLElement;
	let soundToggle: ReturnType<typeof vi.fn>;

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
	const panel = () => element.querySelector<HTMLElement>("#game-menu")!;
	const item = (label: string) =>
		[...panel().querySelectorAll<HTMLElement>("button, a")].find(
			(one) => one.textContent?.trim() === label,
		);

	async function press(target: HTMLElement | undefined): Promise<void> {
		target?.focus();
		target?.click();
		await fixture.whenStable();
	}

	it("opens and closes with its button", async () => {
		await render();
		expect(panel().hidden).toBe(true);
		expect(toggle().getAttribute("aria-expanded")).toBe("false");
		await press(toggle());
		expect(panel().hidden).toBe(false);
		expect(toggle().getAttribute("aria-expanded")).toBe("true");
		await press(toggle());
		expect(panel().hidden).toBe(true);
	});

	it("closes with Escape and gives the focus back", async () => {
		await render();
		await press(toggle());
		item("Leave game")?.focus();
		const escape = () =>
			new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
		const first = escape();
		item("Leave game")?.dispatchEvent(first);
		await fixture.whenStable();
		expect(panel().hidden).toBe(true);
		expect(document.activeElement).toBe(toggle());
		// Only the one that closes the menu is used up.
		const second = escape();
		toggle().dispatchEvent(second);
		expect([first.defaultPrevented, second.defaultPrevented]).toEqual([true, false]);
	});

	it("shows every key, and does what it does", async () => {
		await render();
		const all = SHORTCUTS.map((one) => one.action);
		fixture.componentRef.setInput("available", new Set(all));
		const actions: ShortcutAction[] = [];
		fixture.componentInstance.action.subscribe((action) => actions.push(action));
		const rows = [...panel().querySelectorAll<HTMLButtonElement>(".action")];
		expect(rows.map((row) => [...row.children].map((one) => one.textContent))).toEqual([
			["Draw", "D"],
			["End turn", "Enter"],
			["Undo", "Z"],
			["Sort", "S"],
			["Hint", "H"],
			["Clear selection", "Esc"],
		]);
		for (const row of rows) {
			await press(toggle());
			await press(row);
			expect(panel().hidden).toBe(true);
		}
		expect(actions).toEqual(all);
	});

	it("blocks what isn't possible now", async () => {
		await render();
		fixture.componentRef.setInput("available", new Set(["sort"]));
		await fixture.whenStable();
		const rows = [...panel().querySelectorAll<HTMLButtonElement>(".action")];
		expect(rows.map((row) => row.disabled)).toEqual([true, true, true, false, true, true]);
	});

	it("closes with a click outside, but not with one on the theme or the sound", async () => {
		await render();
		await press(toggle());
		await press(panel().querySelector<HTMLElement>("rq-theme-button button") ?? undefined);
		expect(panel().hidden).toBe(false);
		expect(soundToggle).not.toHaveBeenCalled();
		await press(panel().querySelector<HTMLElement>('[role="switch"][aria-label="Sound"]')!);
		expect(soundToggle).toHaveBeenCalledOnce();
		expect(panel().hidden).toBe(false);
		await press(document.body);
		expect(panel().hidden).toBe(true);
	});

	it("resets the turn and closes", async () => {
		await render();
		const reset = vi.fn();
		fixture.componentInstance.resetTurn.subscribe(reset);
		await press(toggle());
		await press(item("Reset"));
		expect(reset).toHaveBeenCalledTimes(1);
		expect(panel().hidden).toBe(true);
	});

	it("blocks Reset when nothing was moved", async () => {
		await render(false);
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
		expect(item("How to play")).toBeUndefined();
		TestBed.resetTestingModule();
		await render(true, [{ path: "how", component: Blank }]);
		expect(item("How to play")?.getAttribute("href")).toBe("/how");
	});
});
