import { ComponentFixture, TestBed } from "@angular/core/testing";
import { LONG_PRESS_MS } from "../../../shared/long-press";
import { TableMeld } from "./table-meld";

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

	it("says what is wrong", async () => {
		await render({ problem: "A run is one colour." });
		const id = list().getAttribute("aria-describedby");
		expect(element.querySelector(`#${id}`)?.textContent).toBe("A run is one colour.");
		expect(meld().classList).toContain("bad");
	});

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
