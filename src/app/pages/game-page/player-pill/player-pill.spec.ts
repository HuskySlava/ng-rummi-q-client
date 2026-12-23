import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { LayoutService } from "../../../shared/layout/layout.service";
import { readText } from "../../../shared/testing/files";
import type { TurnTime } from "../../../shared/time/turn-timer";
import type { TablePlayer } from "../game-view";
import { PlayerPill } from "./player-pill";

describe("PlayerPill", () => {
	const ADA: TablePlayer = {
		seat: 0,
		name: "Ada",
		tiles: 9,
		connected: true,
		onTurn: false,
		isYou: false,
	};

	async function render(more: Partial<TablePlayer> = {}): Promise<HTMLElement> {
		const fixture = TestBed.createComponent(PlayerPill);
		fixture.componentRef.setInput("player", { ...ADA, ...more });
		await fixture.whenStable();
		return fixture.nativeElement as HTMLElement;
	}

	/** Everything that a screen reader reads. */
	function spoken(element: HTMLElement): string | undefined {
		const copy = element.cloneNode(true) as HTMLElement;
		copy.querySelectorAll('[aria-hidden="true"]').forEach((one) => one.remove());
		return copy.textContent?.trim();
	}
	const shown = (element: HTMLElement) =>
		element.querySelector(".text")?.textContent?.replace(/\s+/g, " ").trim();
	const classes = (element: HTMLElement) => element.querySelector(".player")?.classList;

	it("shows the avatar, the name and the tile count", async () => {
		const element = await render();
		expect(element.querySelector("rq-avatar")?.textContent).toBe("A");
		expect(shown(element)).toMatch(/^Ada ?9 tiles$/);
		expect(spoken(element)).toBe("Ada, 9 tiles");
		expect(classes(element)).not.toContain("current");
		expect(classes(element)).not.toContain("on-turn");
		expect(classes(element)).not.toContain("offline");
	});

	it("calls me You, with the letter of my name", async () => {
		const element = await render({ isYou: true, tiles: 6 });
		expect(element.querySelector("rq-avatar")?.textContent).toBe("A");
		expect(shown(element)).toMatch(/^You ?6 tiles$/);
		expect(spoken(element)).toBe("You, 6 tiles");
	});

	it("counts one tile", async () => {
		const element = await render({ tiles: 1 });
		expect(shown(element)).toMatch(/1 tile$/);
		expect(spoken(element)).toBe("Ada, 1 tile");
	});

	it("marks the turn, also in words", async () => {
		const element = await render({ onTurn: true });
		expect(classes(element)).toContain("current");
		expect(classes(element)).toContain("on-turn");
		expect(spoken(element)).toBe("Ada, 9 tiles, playing now");
	});

	it("marks a disconnected player as away, for everyone to see and hear", async () => {
		const element = await render({ connected: false });
		expect(classes(element)).toContain("offline");
		expect(element.querySelector(".away")?.classList).not.toContain("visually-hidden");
		expect(spoken(element)).toBe("Ada, 9 tiles, away");
		expect((await render()).querySelector(".away")).toBeNull();
	});

	/** Everything that anyone could see or hear of a pill, also in its attributes. */
	function traces(element: HTMLElement): string {
		const attributes = [...element.querySelectorAll("[aria-label], [title]")].flatMap((one) => [
			one.getAttribute("aria-label") ?? "",
			one.getAttribute("title") ?? "",
		]);
		return [element.textContent, ...attributes].join(" ");
	}
	const A_COUNT = /\d|tile|null|NaN/i;

	describe("with a hidden tile count", () => {
		it.each<[Partial<TablePlayer>, string, string]>([
			[{}, "Ada", "Ada"],
			[{ connected: false }, "Ada away", "Ada, away"],
			[{ onTurn: true }, "Ada", "Ada, playing now"],
			[{ connected: false, onTurn: true }, "Ada away", "Ada, away, playing now"],
		])("leaves no trace of it: %o", async (more, seen, heard) => {
			const element = await render({ tiles: null, ...more });
			expect(element.querySelector(".count, .unit, rq-rolling-count")).toBeNull();
			expect(traces(element)).not.toMatch(A_COUNT);
			expect(
				shown(element)
					?.replace(/(Ada) ?/, "$1 ")
					.trim(),
			).toBe(seen);
			expect(spoken(element)).toBe(heard);
		});

		it("still shows a count of 0, and mine", async () => {
			expect(shown(await render({ tiles: 0 }))).toMatch(/^Ada ?0 tiles$/);
			expect(shown(await render({ isYou: true, tiles: 6 }))).toMatch(/^You ?6 tiles$/);
		});

		it("shows the count at once when it comes back, without a roll", async () => {
			const fixture = TestBed.createComponent(PlayerPill);
			fixture.componentRef.setInput("player", { ...ADA, tiles: null });
			await fixture.whenStable();
			fixture.componentRef.setInput("player", { ...ADA, tiles: 3 });
			await fixture.whenStable();
			const element = fixture.nativeElement as HTMLElement;
			expect(shown(element)).toMatch(/^Ada ?3 tiles$/);
			expect(element.querySelector(".old")).toBeNull();
		});

		it("has the name in the middle, and the avatar alone in the middle", async () => {
			const css = await readText("src/app/pages/game-page/player-pill/player-pill.css");
			expect(css).toMatch(/^\.name:last-child \{\s*padding-top: var\(--space-4\);/m);
			expect(css).toMatch(
				/^\.compact\.bare \{\s*justify-content: center;\s*padding-inline: var\(--space-4\);/m,
			);
		});
	});

	describe("the time", () => {
		async function renderTime(onTurn: boolean, time: TurnTime | null): Promise<HTMLElement> {
			const fixture = TestBed.createComponent(PlayerPill);
			fixture.componentRef.setInput("player", { ...ADA, onTurn });
			fixture.componentRef.setInput("time", time);
			await fixture.whenStable();
			return fixture.nativeElement as HTMLElement;
		}
		const LEFT: TurnTime = { fraction: 0.25, secondsLeft: 15, urgent: false };

		it("is a ring around the pill of who is on turn", async () => {
			const element = await renderTime(true, LEFT);
			const ring = element.querySelector("rq-timer-ring");
			expect(ring?.parentElement).toBe(element.querySelector(".player"));
			expect(classes(element)).toContain("current");
			expect(ring?.querySelector(".left")?.getAttribute("stroke-dashoffset")).toBe("0.75");
			expect(ring?.classList).not.toContain("bad");
			// One ring is enough.
			expect(classes(element)).not.toContain("on-turn");
			expect(spoken(element)).toContain(", playing now");
		});

		it("is in another colour at the end", async () => {
			const element = await renderTime(true, { fraction: 0.1, secondsLeft: 6, urgent: true });
			expect(element.querySelector("rq-timer-ring")?.classList).toContain("bad");
		});

		it("isn't there for the others, or without a timer", async () => {
			expect((await renderTime(false, LEFT)).querySelector("rq-timer-ring")).toBeNull();
			const element = await renderTime(true, null);
			expect(element.querySelector("rq-timer-ring")).toBeNull();
			expect(classes(element)).toContain("on-turn");
		});
	});

	describe("on a small screen", () => {
		const compact = signal(true);

		beforeEach(() => {
			compact.set(true);
			const layout: Partial<LayoutService> = { compact };
			TestBed.configureTestingModule({
				providers: [{ provide: LayoutService, useValue: layout }],
			});
		});

		afterEach(() => document.body.replaceChildren());

		async function show(more: Partial<TablePlayer> = {}) {
			const fixture = TestBed.createComponent(PlayerPill);
			fixture.componentRef.setInput("player", { ...ADA, ...more });
			const element = fixture.nativeElement as HTMLElement;
			document.body.append(element);
			await fixture.whenStable();
			const button = element.querySelector("button") ?? expect.fail("No button");
			return {
				element,
				button,
				name: () => element.querySelector(".popover")?.textContent,
				async act(event: () => void) {
					event();
					await fixture.whenStable();
				},
			};
		}

		const escape = () =>
			new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });

		it("shows only the avatar and the count, but says the name", async () => {
			const { element, button, name } = await show();
			expect(element.querySelector("rq-avatar")?.textContent).toBe("A");
			expect(element.querySelector(".text")?.textContent?.trim()).toBe("9");
			expect(element.querySelector(".name")).toBeNull();
			expect(name()).toBeUndefined();
			expect(button.getAttribute("aria-expanded")).toBe("false");
			expect(button.getAttribute("aria-label")).toBe("Ada, 9 tiles");
		});

		it.each([
			["Ada", false],
			["You", true],
		])("also shows the name of who is on turn: %s", async (expected, isYou) => {
			const { element, button } = await show({ onTurn: true, isYou });
			expect(element.querySelector(".name")?.textContent?.trim()).toBe(expected);
			expect(element.querySelector(".count")?.textContent).toBe("9");
			expect(button.classList).toContain("current");
			expect(button.getAttribute("aria-label")).toBe(`${expected}, 9 tiles, playing now`);
		});

		it("shows only the avatar when the count is hidden, and the name after a tap", async () => {
			const { element, button, name, act } = await show({ tiles: null });
			expect(element.querySelector(".text")).toBeNull();
			expect(button.classList).toContain("bare");
			expect(button.getAttribute("aria-label")).toBe("Ada");
			expect(traces(element)).not.toMatch(A_COUNT);
			await act(() => button.click());
			expect(name()).toBe("Ada");
			expect(traces(element)).not.toMatch(A_COUNT);
		});

		it.each<[Partial<TablePlayer>, string, string]>([
			[{ onTurn: true }, "Ada", "Ada, playing now"],
			[{ connected: false }, "away", "Ada, away"],
			[{ connected: false, onTurn: true }, "Adaaway", "Ada, away, playing now"],
		])("still shows the rest when the count is hidden: %o", async (more, seen, heard) => {
			const { element, button } = await show({ tiles: null, ...more });
			expect(shown(element)?.replace(/\s/g, "")).toBe(seen);
			expect(element.querySelector(".count")).toBeNull();
			expect(button.classList).not.toContain("bare");
			expect(button.getAttribute("aria-label")).toBe(heard);
			expect(traces(element)).not.toMatch(A_COUNT);
		});

		it("still shows a count of 0, and mine", async () => {
			for (const more of [{ tiles: 0 }, { tiles: 6, isYou: true }]) {
				const { element, button } = await show(more);
				expect(element.querySelector(".count")?.textContent).toBe(`${more.tiles}`);
				expect(button.classList).not.toContain("bare");
			}
		});

		it("says and shows who is away, and says who is on turn", async () => {
			const { element, button } = await show({ tiles: 1, connected: false, onTurn: true });
			expect(button.getAttribute("aria-label")).toBe("Ada, 1 tile, away, playing now");
			expect(element.querySelector(".away")?.textContent).toBe("away");
			expect(element.querySelector(".rq-turn-marker")).not.toBeNull();
			expect(button.classList).toContain("on-turn");
		});

		it("shows the name after a tap, and hides it after another", async () => {
			const { element, button, name, act } = await show();
			await act(() => button.click());
			expect(name()).toBe("Ada");
			expect(button.getAttribute("aria-expanded")).toBe("true");
			expect(element.querySelector(".popover")?.id).toBe(
				button.getAttribute("aria-controls"),
			);
			await act(() => {
				button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
				button.click();
			});
			expect(name()).toBeUndefined();
		});

		it.each([
			["a tap elsewhere", () => document.body.dispatchEvent(new PointerEvent("pointerdown"))],
			["Escape", () => document.body.dispatchEvent(escape())],
			["a wider screen", () => compact.set(false)],
		])("hides the name after %s", async (_, event) => {
			const { button, name, act } = await show();
			await act(() => button.click());
			expect(name()).toBe("Ada");
			await act(event);
			expect(name()).toBeUndefined();
		});

		it("uses Escape up only while the name shows", async () => {
			const { button, act } = await show();
			const before = escape();
			await act(() => document.body.dispatchEvent(before));
			expect(before.defaultPrevented).toBe(false);
			await act(() => button.click());
			const after = escape();
			await act(() => document.body.dispatchEvent(after));
			expect(after.defaultPrevented).toBe(true);
		});

		it("shows one name at a time", async () => {
			const ada = await show();
			const juno = await show({ seat: 2, name: "Juno" });
			await ada.act(() => ada.button.click());
			await juno.act(() => {
				juno.button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
				juno.button.click();
			});
			await ada.act(() => undefined);
			expect(juno.name()).toBe("Juno");
			expect(ada.name()).toBeUndefined();
		});
	});

	it("is small enough for four in a row at 320 px, also with a long name on turn", async () => {
		const pill = await readText("src/app/pages/game-page/player-pill/player-pill.css");
		const page = await readText("src/app/pages/game-page/game-page.css");
		const narrow = "@media (max-width: 359.98px) {";
		expect(pill.split(narrow)[1]).toMatch(/^\s*\.compact \{\s*gap: var\(--space-4\);/);
		expect(pill.split(narrow)[1]).toMatch(
			/\.compact \.name \{\s*max-width: calc\(var\(--space-48\) \+ var\(--space-8\)\);/,
		);
		expect(page.split(narrow)[1]).toMatch(/^\s*\.players \{\s*gap: var\(--space-4\);/);
		// Padding, avatar, gap, and then a count of two digits or the name.
		const quiet = 4 + 24 + 4 + 17 + 8;
		const onTurn = 4 + 32 + 4 + 56 + 8;
		expect(3 * quiet + onTurn + 3 * 4).toBeLessThanOrEqual(320 - 2 * 8);
	});

	it("has no button on a larger screen", async () => {
		expect((await render()).querySelector("button")).toBeNull();
	});

	it("pulses when it is told to", async () => {
		const fixture = TestBed.createComponent(PlayerPill);
		fixture.componentRef.setInput("player", ADA);
		await fixture.whenStable();
		const element = fixture.nativeElement as HTMLElement;
		expect(classes(element)).not.toContain("pulse");
		fixture.componentRef.setInput("pulsing", true);
		await fixture.whenStable();
		expect(classes(element)).toContain("pulse");
	});
});
