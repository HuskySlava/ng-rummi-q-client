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
		const narrow = signal(false);

		beforeEach(() => {
			compact.set(true);
			narrow.set(false);
			const layout: Partial<LayoutService> = { compact, narrow };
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
		])("also shows the name of who is on turn, from 400 px up: %s", async (expected, isYou) => {
			const { element, button } = await show({ onTurn: true, isYou });
			expect(element.querySelector(".name")?.textContent?.trim()).toBe(expected);
			expect(element.querySelector(".count")?.textContent).toBe("9");
			expect(button.classList).toContain("current");
			expect(button.getAttribute("aria-label")).toBe(`${expected}, 9 tiles, playing now`);
		});

		it("shows the name on turn below 400 px only after a tap, but all the rest", async () => {
			narrow.set(true);
			const { element, button, name, act } = await show({ onTurn: true });
			expect(element.querySelector(".name")).toBeNull();
			expect(element.querySelector("rq-avatar")?.textContent).toBe("A");
			expect(element.querySelector(".count")?.textContent).toBe("9");
			expect(element.querySelector(".rq-turn-marker")).not.toBeNull();
			expect(button.classList).toContain("on-turn");
			expect(button.getAttribute("aria-label")).toBe("Ada, 9 tiles, playing now");
			await act(() => button.click());
			expect(name()).toBe("Ada");
		});

		it("keeps the ring of the time below 400 px", async () => {
			narrow.set(true);
			const time: TurnTime = { fraction: 0.5, secondsLeft: 30, urgent: false };
			const fixture = TestBed.createComponent(PlayerPill);
			fixture.componentRef.setInput("player", { ...ADA, onTurn: true });
			fixture.componentRef.setInput("time", time);
			await fixture.whenStable();
			const element = fixture.nativeElement as HTMLElement;
			expect(element.querySelector("button > rq-timer-ring")).not.toBeNull();
			expect(element.querySelector(".name")).toBeNull();
		});

		it("follows the width with the name on turn", async () => {
			narrow.set(true);
			const { element, act } = await show({ onTurn: true });
			expect(element.querySelector(".name")).toBeNull();
			await act(() => narrow.set(false));
			expect(element.querySelector(".name")?.textContent?.trim()).toBe("Ada");
			await act(() => narrow.set(true));
			expect(element.querySelector(".name")).toBeNull();
		});

		it("shows only the avatar on turn below 400 px when the count is hidden", async () => {
			narrow.set(true);
			const { element, button } = await show({ tiles: null, onTurn: true });
			expect(button.classList).toContain("bare");
			expect(button.classList).toContain("current");
			expect(element.querySelector(".text")).toBeNull();
			expect(element.querySelector(".rq-turn-marker")).not.toBeNull();
			expect(button.getAttribute("aria-label")).toBe("Ada, playing now");
			expect(traces(element)).not.toMatch(A_COUNT);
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

		it.each<[Partial<TablePlayer>, string | undefined, string]>([
			[{ onTurn: true }, "Ada", "Ada, playing now"],
			[{ connected: false }, undefined, "Ada, away"],
			[{ connected: false, onTurn: true }, "Ada", "Ada, away, playing now"],
		])("still shows the rest when the count is hidden: %o", async (more, seen, heard) => {
			const { element, button } = await show({ tiles: null, ...more });
			expect(shown(element)).toBe(seen);
			expect(element.querySelector(".count")).toBeNull();
			expect(button.classList.contains("bare")).toBe(seen === undefined);
			expect(button.classList.contains("offline")).toBe(more.connected === false);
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

		it("says who is away and on turn, and shows the word away only with the name", async () => {
			const { element, button, act } = await show({
				tiles: 1,
				connected: false,
				onTurn: true,
			});
			expect(button.getAttribute("aria-label")).toBe("Ada, 1 tile, away, playing now");
			// In the pill, a word that comes and goes would change its width.
			expect(element.querySelector(".away")).toBeNull();
			expect(button.classList).toContain("offline");
			expect(element.querySelector(".rq-turn-marker")).not.toBeNull();
			expect(button.classList).toContain("on-turn");
			await act(() => button.click());
			expect(element.querySelector(".popover bdi")?.textContent).toBe("Ada");
			expect(element.querySelector(".popover > .away")?.textContent).toBe("away");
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

	describe("the styles on a small screen", () => {
		let pill: string;
		let smallPill: string;
		let page: string;
		let smallPage: string;

		beforeAll(async () => {
			const smallest = "@media (max-width: 359.98px) {";
			const css = await readText("src/app/pages/game-page/player-pill/player-pill.css");
			[pill, smallPill] = css.split(smallest);
			const all = await readText("src/app/pages/game-page/game-page.css");
			[page, smallPage] = all.split("@media (max-width: 599.98px) {")[1].split(smallest);
		});

		const rule = (css: string, selector: string) =>
			css.split(`${selector} {`)[1]?.split("}")[0] ?? expect.fail(`No ${selector}`);

		it("have the sizes that the sums below are made of", () => {
			const quiet = rule(pill, "\n.compact");
			expect(quiet).toContain("--avatar-w: var(--space-24);");
			expect(quiet).toMatch(/\sgap: var\(--space-4\);/);
			expect(quiet).toContain("padding-right: var(--space-4);");
			const current = rule(pill, "\n.compact.current");
			expect(current).toContain("--avatar-w: var(--space-32);");
			expect(current).toContain("padding-right: var(--space-8);");
			expect(rule(pill, "\n.compact .text")).toContain("grid-template-columns: auto;");
			expect(rule(pill, "\n.compact .name")).toContain(
				"max-width: calc(var(--space-48) + var(--space-8));",
			);
			expect(rule(smallPill, ".compact.current")).toContain("--avatar-w: var(--space-24);");

			const bar = rule(page, ".bar");
			expect(bar).toContain("--stack-w: var(--space-24);");
			expect(bar).toMatch(/\sgap: var\(--space-4\);/);
			expect(bar).toContain("calc(var(--space-4) + var(--safe-right))");
			expect(bar).toContain("calc(var(--space-8) + var(--safe-left))");
			expect(rule(page, ".players")).toContain("gap: var(--space-8) var(--space-4);");
			expect(rule(page, ".tools")).toMatch(/\sgap: 0;/);
			const smallBar = rule(smallPage, ".bar");
			expect(smallBar).toContain("--stack-w: var(--space-16);");
			expect(smallBar).toContain("padding-left: calc(var(--space-4) + var(--safe-left));");
			expect(rule(smallPage, ".players")).toContain("column-gap: 0;");
		});

		/** About as wide as two digits in 13 px. */
		const COUNT = 17;
		const NAME = 48 + 8;
		it.each([
			{ screen: 320, avatar: 24, text: COUNT, between: 0, tile: 16, left: 4 },
			{ screen: 360, avatar: 32, text: COUNT, between: 4, tile: 24, left: 8 },
			{ screen: 400, avatar: 32, text: NAME, between: 4, tile: 24, left: 8 },
		])("fit four players, the pool and the menu in $screen px", (one) => {
			// Padding, avatar, gap, text, padding.
			const quiet = 4 + 24 + 4 + COUNT + 4;
			const onTurn = 4 + one.avatar + 4 + one.text + 8;
			const players = 3 * quiet + onTurn + 3 * one.between;
			const tools = one.tile * (1.7 + 0.1) + COUNT + 44;
			expect(one.left + players + 4 + tools + 4).toBeLessThanOrEqual(one.screen);
			// The name under the last pill, at its widest.
			const last = one.left + players - quiet;
			expect(last + 3 * 48).toBeLessThanOrEqual(one.screen);
		});

		it("open the name to the right, and no wider than there is room", () => {
			const popover = rule(smallPill, "\n.popover");
			expect(popover).toMatch(/\sleft: 0;/);
			expect(popover).not.toMatch(/\sright:/);
			expect(popover).toContain("max-width: calc(var(--space-48) * 3);");
		});

		it("have the focus inside the pill on turn, where the screen can't cut it off", () => {
			expect(rule(pill, "\n.compact.current:focus-visible")).toContain(
				"outline-offset: calc(var(--ring-w) * -2);",
			);
		});

		it("have an avatar alone in the middle, also on turn", () => {
			// Both are as strong, so the later one wins.
			expect(pill.indexOf("\n.compact.bare {")).toBeGreaterThan(
				pill.indexOf("\n.compact.current {"),
			);
		});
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
