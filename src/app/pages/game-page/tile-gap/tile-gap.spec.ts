import { ComponentFixture, TestBed } from "@angular/core/testing";
import { LONG_PRESS_MS } from "../../../shared/long-press";
import { TileGap } from "./tile-gap";

describe("TileGap", () => {
	let fixture: ComponentFixture<TileGap>;
	let button: HTMLButtonElement;
	let calls: string[];

	beforeEach(async () => {
		fixture = TestBed.createComponent(TileGap);
		fixture.componentRef.setInput("label", "Insert between red 7 and red 8");
		calls = [];
		const gap = fixture.componentInstance;
		gap.insert.subscribe(() => calls.push("insert"));
		gap.extend.subscribe((side) => calls.push(side));
		gap.under.subscribe((side) => calls.push(`under ${side}`));
		gap.split.subscribe(() => calls.push("split"));
		gap.longPress.subscribe(() => calls.push("long press"));
		await fixture.whenStable();
		button = (fixture.nativeElement as HTMLElement).querySelector("button")!;
		vi.spyOn(button, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 24, 50));
	});

	async function setIdle(idle: boolean): Promise<void> {
		fixture.componentRef.setInput("idle", idle);
		await fixture.whenStable();
	}

	const click = (clientX: number, detail = 1, shiftKey = false) =>
		button.dispatchEvent(new MouseEvent("click", { shiftKey, detail, clientX }));

	function hold(): void {
		vi.useFakeTimers();
		const init = { pointerType: "touch", isPrimary: true, clientX: 105 };
		button.dispatchEvent(new PointerEvent("pointerdown", init));
		vi.advanceTimersByTime(LONG_PRESS_MS);
		button.dispatchEvent(new PointerEvent("pointerup", init));
		button.click();
		vi.useRealTimers();
	}

	it("has a name and inserts on a click or a key", () => {
		expect(button.getAttribute("aria-label")).toBe("Insert between red 7 and red 8");
		button.click();
		button.dispatchEvent(new MouseEvent("click", { shiftKey: true, detail: 0 }));
		expect(calls).toEqual(["insert", "insert"]);
	});

	it("passes a shift-click and a long press on to the tile below", () => {
		click(105, 1, true);
		click(120, 1, true);
		hold();
		expect(calls).toEqual(["start", "end", "end"]);
	});

	it("doesn't split on a double-click while tiles are selected", async () => {
		click(105);
		await setIdle(true);
		click(105, 2);
		expect(calls).toEqual(["insert", "under start"]);
	});

	describe("when it is idle", () => {
		beforeEach(() => setIdle(true));

		it("is hidden from the keyboard and from screen readers, and takes no focus", () => {
			expect(button.tabIndex).toBe(-1);
			expect(button.getAttribute("aria-hidden")).toBe("true");
			expect(button.hasAttribute("aria-label")).toBe(false);
			const down = () => new MouseEvent("mousedown", { cancelable: true });
			expect(button.dispatchEvent(down())).toBe(false);
		});

		it("passes a click on to the tile below", () => {
			click(105);
			click(120);
			click(120, 1, true);
			expect(calls).toEqual(["under start", "under end", "end"]);
		});

		it("splits with a double-click, also when the first click selected a tile", async () => {
			click(105);
			await setIdle(false);
			click(105, 2);
			expect(calls).toEqual(["under start", "split"]);
		});

		it("tells of a long press, without a click", () => {
			hold();
			expect(calls).toEqual(["long press"]);
		});
	});

	it("takes the focus when it isn't idle", () => {
		expect(button.dispatchEvent(new MouseEvent("mousedown", { cancelable: true }))).toBe(true);
	});
});
