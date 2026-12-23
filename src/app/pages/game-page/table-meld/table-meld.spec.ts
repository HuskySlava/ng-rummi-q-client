import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { LONG_PRESS_MS } from "../../../shared/long-press";
import { readText } from "../../../shared/testing/files";
import { DragService } from "../drag/drag.service";
import type { DropTarget } from "../game-store";
import { TableMeld } from "./table-meld";

/** A run of blue tiles from 1 on. */
const blue = (count: number) =>
	Array.from({ length: count }, (_, i) => `b${String(i + 1).padStart(2, "0")}a`);

describe("TableMeld", () => {
	let fixture: ComponentFixture<TableMeld>;
	let element: HTMLElement;
	let calls: unknown[];

	async function render(inputs: Record<string, unknown> = {}): Promise<void> {
		fixture = TestBed.createComponent(TableMeld);
		element = fixture.nativeElement as HTMLElement;
		const all = {
			tiles: ["r07a", "r08a", "r09b"],
			index: 1,
			number: 2,
			editable: true,
			...inputs,
		};
		for (const [name, value] of Object.entries(all)) {
			fixture.componentRef.setInput(name, value);
		}
		calls = [];
		fixture.componentInstance.tilePress.subscribe((press) => calls.push(press));
		fixture.componentInstance.meldPress.subscribe((end) => calls.push(end));
		fixture.componentInstance.gapPress.subscribe((index) => calls.push(index));
		await fixture.whenStable();
	}

	const meld = () => element.querySelector<HTMLElement>(".meld")!;
	const list = () => element.querySelector("ul")!;
	const names = () =>
		[...element.querySelectorAll("button")].map((one) => one.getAttribute("aria-label"));
	const button = (name: string) =>
		element.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;

	function click(target: HTMLElement, clientX: number, shiftKey = false): void {
		vi.spyOn(target, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 40, 50));
		target.dispatchEvent(
			new MouseEvent("click", { bubbles: true, detail: 1, clientX, shiftKey }),
		);
	}

	it("shows the tiles, without gaps while nothing is selected", async () => {
		await render();
		expect(names()).toEqual(["red 7", "red 8", "red 9"]);
		expect(list().getAttribute("aria-label")).toBe("Meld 2, run, red 7 to 9, valid");
		expect(list().getAttribute("aria-describedby")).toBeNull();
		expect(list().getAttribute("role")).toBe("list");
		expect([...list().children].map((one) => one.tagName)).toEqual(["LI", "LI", "LI"]);
	});

	it("has a gap between two tiles while something is selected", async () => {
		await render({ selection: new Set(["r01a"]) });
		expect(names()).toEqual([
			"red 7",
			"Insert between red 7 and red 8",
			"red 8",
			"Insert between red 8 and red 9",
			"red 9",
		]);
		button("Insert between red 8 and red 9").click();
		expect(calls).toEqual([2]);
	});

	it("gives a shift-click on a gap to the tile below", async () => {
		await render({ selection: new Set(["r01a"]) });
		click(button("Insert between red 8 and red 9"), 5, true);
		click(button("Insert between red 8 and red 9"), 35, true);
		expect(calls).toEqual([
			{ id: "r08a", extend: true, end: "end" },
			{ id: "r09b", extend: true, end: "end" },
		]);
	});

	it("tells the nearer end for each tile, and the half for the middle one", async () => {
		await render();
		click(button("red 7"), 35);
		click(button("red 8"), 5);
		click(button("red 8"), 35);
		click(button("red 9"), 5);
		expect(calls).toEqual([
			{ id: "r07a", extend: false, end: "start" },
			{ id: "r08a", extend: false, end: "start" },
			{ id: "r08a", extend: false, end: "end" },
			{ id: "r09b", extend: false, end: "end" },
		]);
	});

	it("tells the nearer end for a click beside the tiles", async () => {
		await render();
		click(meld(), 5);
		click(meld(), 35);
		expect(calls).toEqual(["start", "end"]);
	});

	it("shows selected and played tiles", async () => {
		await render({ selection: new Set(["r08a"]), played: new Set(["r08a", "r09b"]) });
		const states = [...element.querySelectorAll("rq-tile")].map(
			(tile) => /state-(\w+)/.exec(tile.className)?.[1],
		);
		expect(states).toEqual(["rest", "selected", "played"]);
	});

	it("shows tiles that aren't final, and doesn't call their meld wrong", async () => {
		await render({
			tiles: ["r07a", "r08a", "k01a"],
			editable: false,
			arranging: true,
			played: new Set(["r08a"]),
			placing: new Set(["r08a", "k01a"]),
		});
		const states = [...element.querySelectorAll("rq-tile")].map(
			(tile) => /state-(\w+)/.exec(tile.className)?.[1],
		);
		expect(states).toEqual(["rest", "played", "placing"]);
		expect(list().getAttribute("aria-label")).toBe("Meld 2, red 7, red 8, black 1");
		expect(meld().classList).not.toContain("bad");
		expect(element.querySelector(".problem")?.textContent).toBe("");

		fixture.componentRef.setInput("tiles", ["r07a", "r08a", "r09b"]);
		await fixture.whenStable();
		expect(list().getAttribute("aria-label")).toBe("Meld 2, run, red 7 to 9, valid");
	});

	it("says what is wrong", async () => {
		await render({ problem: "A run is one colour." });
		const id = list().getAttribute("aria-describedby");
		expect(element.querySelector(`#${id}`)?.textContent).toBe("A run is one colour.");
		expect(meld().classList).toContain("bad");
	});

	it("keeps the place for the problem outside of the meld, also without one", async () => {
		await render();
		const problem = element.querySelector(".problem");
		expect(problem?.textContent).toBe("");
		expect(problem?.closest(".meld")).toBeNull();
		fixture.componentRef.setInput("problem", "A run is one colour.");
		await fixture.whenStable();
		expect(element.querySelector(".problem")).toBe(problem);
		expect(element.querySelectorAll(".problem").length).toBe(1);
		expect(problem?.textContent).toBe("A run is one colour.");
	});

	it.each(Array.from({ length: 13 }, (_, i) => i + 1))(
		"has one badge at the end of the line of a meld of %i",
		async (count) => {
			await render({ tiles: blue(count), badge: { kind: "value", value: 24 } });
			const badges = [...element.querySelectorAll("app-meld-badge.badge")];
			expect(badges.length).toBe(1);
			// A long meld can have a short last row, so there it goes with the last tile.
			const place = count < 6 ? ".row" : ".slot:last-child";
			expect(badges[0].parentElement?.matches(place)).toBe(true);
		},
	);

	it("shows a badge and the glow of a hint", async () => {
		await render();
		expect(element.querySelector("app-meld-badge")).toBeNull();
		expect(meld().classList).not.toContain("rq-hinted");
		await render({ badge: { kind: "value", value: 24 }, hinted: true });
		const badge = element.querySelector("app-meld-badge");
		expect(badge?.getAttribute("aria-label")).toBe("Worth 24");
		expect(meld().classList).toContain("rq-hinted");
	});

	describe("that I can split and move", () => {
		beforeEach(async () => {
			await render({ movable: true });
			document.body.append(element);
			fixture.componentInstance.split.subscribe((index) => calls.push(`split ${index}`));
			fixture.componentInstance.linePress.subscribe(() => calls.push("line"));
		});

		const idleGaps = () => [...element.querySelectorAll<HTMLElement>("app-tile-gap button")];
		const splitHere = () => element.querySelector<HTMLButtonElement>(".split-here");
		const pointer = (target: EventTarget, type: string, clientX = 0) =>
			target.dispatchEvent(
				new PointerEvent(type, {
					pointerType: "touch",
					isPrimary: true,
					bubbles: true,
					clientX,
				}),
			);

		/** Holds a finger on the first gap. */
		async function hold(clientX = 0): Promise<void> {
			vi.useFakeTimers();
			pointer(idleGaps()[0], "pointerdown");
			pointer(idleGaps()[0], "pointermove", clientX);
			vi.advanceTimersByTime(LONG_PRESS_MS);
			pointer(idleGaps()[0], "pointerup", clientX);
			vi.useRealTimers();
			await fixture.whenStable();
		}

		async function shiftEnter(name: string): Promise<KeyboardEvent> {
			const init = { key: "Enter", shiftKey: true, bubbles: true, cancelable: true };
			const event = new KeyboardEvent("keydown", init);
			button(name).dispatchEvent(event);
			await fixture.whenStable();
			return event;
		}

		it("has a place between two tiles that is only for a pointer", () => {
			const all = [...element.querySelectorAll("button:not([aria-hidden])")];
			expect(all.map((one) => one.getAttribute("aria-label"))).toEqual([
				"red 7",
				"red 8",
				"red 9",
				"Move this meld",
			]);
			expect(idleGaps().length).toBe(2);
		});

		it("splits with a double-click between two tiles", () => {
			click(idleGaps()[1], 5);
			idleGaps()[1].dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
			expect(calls).toEqual([{ id: "r08a", extend: false, end: "end" }, "split 2"]);
		});

		it("offers to split with a long press, and splits only with the button", async () => {
			await hold();
			expect(calls).toEqual([]);
			expect(splitHere()?.textContent?.trim()).toBe("Split here");
			splitHere()?.click();
			await fixture.whenStable();
			expect(calls).toEqual(["split 1"]);
			expect(splitHere()).toBeNull();
		});

		it("doesn't offer it when the finger moves on", async () => {
			await hold(50);
			expect(splitHere()).toBeNull();
		});

		it.each<[string, () => void]>([
			["a press elsewhere", () => pointer(document.body, "pointerdown")],
			["a focus elsewhere", () => button("red 9").focus()],
			["a change", () => fixture.componentRef.setInput("tiles", ["r07a", "r08a"])],
			["the end of my turn", () => fixture.componentRef.setInput("movable", false)],
		])("takes the offer back with %s", async (_, act) => {
			await hold();
			expect(splitHere()).not.toBeNull();
			act();
			await fixture.whenStable();
			expect(splitHere()).toBeNull();
			expect(calls).toEqual([]);
		});

		it("offers it with shift and Enter, for the gap before the tile", async () => {
			expect((await shiftEnter("red 9")).defaultPrevented).toBe(true);
			expect(document.activeElement).toBe(splitHere());
			splitHere()?.click();
			expect(calls).toEqual(["split 2"]);
			await shiftEnter("red 7");
			splitHere()?.click();
			expect(calls).toEqual(["split 2", "split 1"]);
		});

		it("closes the offer with Escape, which does nothing else", async () => {
			await shiftEnter("red 8");
			const escape = new KeyboardEvent("keydown", {
				key: "Escape",
				bubbles: true,
				cancelable: true,
			});
			splitHere()?.dispatchEvent(escape);
			await fixture.whenStable();
			expect(escape.defaultPrevented).toBe(true);
			expect(splitHere()).toBeNull();
			expect(document.activeElement).toBe(button("red 8"));
		});

		it("tells of a press on its line, which isn't one beside the tiles", () => {
			button("Move this meld").click();
			expect(calls).toEqual(["line"]);
		});
	});

	describe("that is long", () => {
		const dragged = signal<readonly string[]>([]);
		const carried = signal<readonly string[]>([]);
		const target = signal<DropTarget | null>(null);
		const row = signal<{ start: number; end: number } | null>(null);
		const pressMeld = vi.fn();

		beforeEach(() => {
			dragged.set([]);
			carried.set([]);
			target.set(null);
			row.set(null);
			pressMeld.mockClear();
			const nothing = () => () => undefined;
			const drag = {
				dragged,
				carried,
				target,
				row,
				nudged: signal(null),
				registerTile: nothing,
				registerZone: nothing,
				press: vi.fn(),
				pressThrough: vi.fn(),
				pressMeld,
			};
			TestBed.configureTestingModule({
				providers: [{ provide: DragService, useValue: drag }],
			});
		});

		async function renderLong(
			count: number,
			inputs: Record<string, unknown> = {},
		): Promise<void> {
			await render({ tiles: blue(count), movable: true, ...inputs });
			fixture.componentInstance.split.subscribe((index) => calls.push(`split ${index}`));
			fixture.componentInstance.linePress.subscribe(() => calls.push("line"));
		}

		const grips = () => [...element.querySelectorAll<HTMLButtonElement>(".rq-seam")];
		const pieces = () => [...element.querySelectorAll<HTMLElement>(".underline")];
		const slots = () => [...element.querySelectorAll(".slot")];
		const slides = () =>
			slots().map((slot) =>
				slot.classList.contains("rq-slide-left")
					? -1
					: Number(slot.classList.contains("rq-slide-right")),
			);

		async function send(to: HTMLElement, event: Event): Promise<void> {
			to.dispatchEvent(event);
			await fixture.whenStable();
		}

		it("has a grip at every seam, with a name and without a stop for Tab", async () => {
			await renderLong(8);
			expect(grips().map((one) => one.getAttribute("aria-label"))).toEqual([
				"Split between blue 3 and blue 4",
				"Split between blue 4 and blue 5",
				"Split between blue 5 and blue 6",
			]);
			expect(grips().map((one) => one.tabIndex)).toEqual([-1, -1, -1]);
			expect(grips().map((one) => slots().indexOf(one.closest(".slot")!))).toEqual([3, 4, 5]);
			await render({ tiles: ["b01a", "b02a", "j1", "b04a", "b05a", "j2"], movable: true });
			expect(grips().map((one) => one.getAttribute("aria-label"))).toEqual([
				"Split between joker and blue 4",
			]);
		});

		it("breaks the line at each seam", async () => {
			await renderLong(6);
			const having = (name: string) =>
				pieces().flatMap((one, i) => (one.classList.contains(name) ? [i] : []));
			expect([having("seam-after"), having("seam-before")]).toEqual([[2], [3]]);
			fixture.componentRef.setInput("selection", new Set(["b01a"]));
			await fixture.whenStable();
			expect([having("seam-after"), having("seam-before")]).toEqual([[], []]);
		});

		it.each<[string, () => void]>([
			["with fewer than 6 tiles", () => fixture.componentRef.setInput("tiles", blue(5))],
			["when I may not move it", () => fixture.componentRef.setInput("movable", false)],
			[
				"while a tile is selected",
				() => fixture.componentRef.setInput("selection", new Set(["r01a"])),
			],
			["while a tile is dragged", () => dragged.set(["r01a"])],
			["while the keyboard holds a tile", () => carried.set(["r01a"])],
		])("has no grips %s", async (_, act) => {
			await renderLong(6);
			expect(grips().length).toBe(1);
			act();
			await fixture.whenStable();
			expect(grips()).toEqual([]);
			expect(element.querySelector(".rq-seam-slides")).toBeNull();
		});

		it.each([
			["pointed at", "pointerenter", "pointerleave"],
			["focused", "focus", "blur"],
		])("previews the split while a grip is %s", async (_, begin, end) => {
			await renderLong(8);
			expect(list().classList).toContain("rq-seam-slides");
			await send(grips()[1], new Event(begin));
			expect(grips().map((one) => one.classList.contains("open"))).toEqual([
				false,
				true,
				false,
			]);
			expect(slides()).toEqual([-1, -1, -1, -1, 1, 1, 1, 1]);
			expect(list().classList).toContain("rq-seam-open");
			await send(grips()[1], new Event(end));
			expect(element.querySelector(".open")).toBeNull();
			expect(slides()).toEqual(Array(8).fill(0));
			expect(list().classList).not.toContain("rq-seam-open");
		});

		it("forgets the preview when the tiles change", async () => {
			await renderLong(8);
			await send(grips()[0], new Event("pointerenter"));
			fixture.componentRef.setInput("tiles", blue(7));
			await fixture.whenStable();
			expect(slides()).toEqual(Array(7).fill(0));
		});

		it("splits once with a press on a grip, and nothing else", async () => {
			await renderLong(8);
			click(grips()[1], 20);
			expect(calls).toEqual(["split 4"]);
			await send(grips()[1], new MouseEvent("click", { bubbles: true, detail: 2 }));
			expect(calls).toEqual(["split 4"]);
			// A key or a screen reader.
			grips()[0].click();
			expect(calls).toEqual(["split 4", "split 3"]);
			expect(pressMeld).not.toHaveBeenCalled();
		});

		it("leaves the tiles, the gaps, the line and the keyboard as they are", async () => {
			await renderLong(6);
			click(button("blue 1"), 5);
			expect(calls.splice(0)).toEqual([{ id: "b01a", extend: false, end: "start" }]);
			const gap = element.querySelectorAll<HTMLElement>("app-tile-gap button")[0];
			click(gap, 35);
			gap.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
			expect(calls.splice(0)).toEqual([{ id: "b02a", extend: false, end: "end" }, "split 1"]);
			button("Move this meld").click();
			expect(calls.splice(0)).toEqual(["line"]);

			const offer = () => element.querySelector<HTMLButtonElement>(".split-here");
			const init = { key: "Enter", shiftKey: true, bubbles: true, cancelable: true };
			await send(button("blue 3"), new KeyboardEvent("keydown", init));
			offer()?.click();
			expect(calls.splice(0)).toEqual(["split 2"]);

			vi.useFakeTimers();
			const touch = { pointerType: "touch", isPrimary: true, bubbles: true };
			gap.dispatchEvent(new PointerEvent("pointerdown", touch));
			vi.advanceTimersByTime(LONG_PRESS_MS);
			gap.dispatchEvent(new PointerEvent("pointerup", touch));
			vi.useRealTimers();
			await fixture.whenStable();
			offer()?.click();
			expect(calls).toEqual(["split 1"]);
		});

		it("has a line under every tile from 6 tiles on, also when it isn't my turn", async () => {
			await renderLong(6, { editable: false, movable: false });
			expect(pieces().length).toBe(6);
			expect(meld().classList).toContain("long");
			fixture.componentRef.setInput("tiles", blue(5));
			await fixture.whenStable();
			expect(pieces()).toEqual([]);
			expect(meld().classList).not.toContain("long");
		});

		it("is dragged and selected by the line under any tile", async () => {
			await renderLong(13);
			const event = new PointerEvent("pointerdown", { bubbles: true });
			pieces()[0].dispatchEvent(event);
			expect(pressMeld).toHaveBeenCalledExactlyOnceWith(1, blue(13), pieces()[0], event);
			click(pieces()[0], 5);
			expect(calls).toEqual(["line"]);
		});

		it("lets a press on the line through when it can't be moved", async () => {
			await renderLong(13, { movable: false });
			expect(element.querySelector(".pull")).toBeNull();
			pieces()[0].dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
			click(pieces()[0], 5);
			expect(pressMeld).not.toHaveBeenCalled();
			expect(calls).not.toContain("line");
		});

		it("shows the insertion line and its own line at the end", async () => {
			await renderLong(6);
			dragged.set(["r01a"]);
			target.set({ kind: "meld", meld: 1, index: 6 });
			row.set({ start: 0, end: 6 });
			await fixture.whenStable();
			const last = slots()[5];
			expect(last.classList).toContain("rq-line-after");
			expect(last.querySelector(".underline")).not.toBeNull();
		});
	});

	describe("the styles", () => {
		let css: string;
		/** What a rule says. The selector is the whole line. */
		const rule = (selector: string) =>
			css.split(`\n${selector} {\n`)[1]?.split("}")[0] ?? expect.fail(`No ${selector}`);

		beforeAll(async () => {
			css = await readText("src/app/pages/game-page/table-meld/table-meld.css");
		});

		it("have a badge on the line, right below the tiles", async () => {
			expect(rule(".badge")).toContain("right: 0;");
			// The row ends with 8 px and the line, and a slot with its tile.
			expect(rule(".tiles")).toContain("padding: 0 0 var(--space-8);");
			expect(rule(".row > .badge")).toContain("top: calc(100% - var(--space-8));");
			expect(rule(".slot > .badge")).toContain("top: calc(100% + var(--line-w));");
			const own = await readText("src/app/pages/game-page/meld-badge/meld-badge.css");
			const badge = /^:host \{([^}]*)\}/m.exec(own)?.[1];
			expect(badge).toContain("min-height: var(--space-16);");
			expect(badge).toContain("pointer-events: none;");
		});

		it("always have room for two lines of a problem", () => {
			expect(rule(".problem")).toContain(
				"min-height: calc(var(--space-8) + 2em * var(--lh-text));",
			);
			expect(rule(".problem")).toContain("padding-top: var(--space-8);");
		});

		it("have grips that are big enough, below the tiles", () => {
			expect(rule(".rq-seam")).toContain("top: 100%;");
			expect(rule(".rq-seam")).toContain("width: var(--touch);");
			expect(rule(".rq-seam")).toContain("height: var(--space-24);");
			// The hairline is over the tiles.
			expect(rule(".rq-seam::after")).toContain("pointer-events: none;");
		});

		it("have lines that can be pulled only when the meld can be moved", () => {
			expect(rule(".underline")).toContain("pointer-events: none;");
			expect(rule(".underline.pull")).toContain("pointer-events: auto;");
			expect(rule(".underline.pull")).toContain("touch-action: none;");
		});

		it("never hide the breaks, and leave the slot to the insertion line", () => {
			expect(rule(".long .line::before")).toContain("content: none;");
			expect(css).not.toMatch(/\.slot(?::[\w-]+)?::(?:before|after)/);
		});

		it("show the grips with the system's own colours", async () => {
			const a11y = await readText("src/styles/_a11y.css");
			const forced = a11y.slice(a11y.indexOf("@media (forced-colors: active)"));
			expect(forced).toMatch(/\.rq-seam\[class\]::before \{\s*background-color: CanvasText;/);
			expect(forced).toMatch(
				/\.rq-seam\.open\[class\]::after \{\s*background-color: Highlight;/,
			);
		});

		it("move the two sides 6 px apart", async () => {
			const drag = await readText("src/styles/_drag.css");
			expect(drag).toMatch(/\.rq-seam-open \{\s*--rq-slide: calc\(var\(--space-12\) \/ 4\);/);
		});
	});

	it("can't be split when I may not move it", async () => {
		await render();
		const init = { key: "Enter", shiftKey: true, bubbles: true, cancelable: true };
		const event = new KeyboardEvent("keydown", init);
		button("red 8").dispatchEvent(event);
		await fixture.whenStable();
		expect(event.defaultPrevented).toBe(false);
		expect(element.querySelector(".split-here")).toBeNull();
	});

	it("only shows its tiles when I can't change it", async () => {
		await render({ editable: false, selection: new Set(["r01a"]) });
		expect(names()).toEqual([]);
		expect(element.querySelectorAll("rq-tile").length).toBe(3);
		// They can still have the focus, to be read.
		const tiles = [...element.querySelectorAll('[data-tile][role="img"][tabindex]')];
		expect(tiles.map((one) => one.getAttribute("aria-label"))).toEqual([
			"red 7",
			"red 8",
			"red 9",
		]);
		click(meld(), 5);
		expect(calls).toEqual([]);
	});
});
