import { ComponentFixture, TestBed } from "@angular/core/testing";
import { LONG_PRESS_MS } from "../../../shared/long-press";
import { TileButton, type TilePress } from "./tile-button";

describe("TileButton", () => {
	let fixture: ComponentFixture<TileButton>;
	let presses: TilePress[];

	beforeEach(async () => {
		fixture = TestBed.createComponent(TileButton);
		fixture.componentRef.setInput("tile", "r07a");
		presses = [];
		fixture.componentInstance.pressed.subscribe((press) => presses.push(press));
		await fixture.whenStable();
	});

	const button = () => (fixture.nativeElement as HTMLElement).querySelector("button")!;
	const tileClass = () => button().querySelector("rq-tile")?.className;

	it("is a button with the name of the tile", () => {
		expect(button().getAttribute("aria-label")).toBe("red 7");
		expect(button().getAttribute("aria-pressed")).toBe("false");
		expect(button().getAttribute("data-tile")).toBe("r07a");
		expect(tileClass()).toContain("state-rest");
	});

	it("shows played, and selected above that", async () => {
		fixture.componentRef.setInput("played", true);
		await fixture.whenStable();
		expect(tileClass()).toContain("state-played");
		fixture.componentRef.setInput("selected", true);
		await fixture.whenStable();
		expect(tileClass()).toContain("state-selected");
		expect(button().getAttribute("aria-pressed")).toBe("true");
	});

	it("shows a hint", async () => {
		expect(tileClass()).not.toContain("hinted");
		fixture.componentRef.setInput("hinted", true);
		await fixture.whenStable();
		expect(tileClass()).toContain("hinted");
	});

	it("tells the half of a click, and the end for a key", () => {
		vi.spyOn(button(), "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 40, 50));
		const click = (clientX: number, detail: number) =>
			button().dispatchEvent(new MouseEvent("click", { clientX, detail }));
		click(119, 1);
		click(121, 1);
		click(0, 0);
		expect(presses.map((press) => press.half)).toEqual(["start", "end", "end"]);
	});

	it("extends the selection with shift", () => {
		button().click();
		button().dispatchEvent(new MouseEvent("click", { shiftKey: true }));
		expect(presses.map((press) => press.extend)).toEqual([false, true]);
	});

	it("extends the selection with a long press, once", () => {
		vi.useFakeTimers();
		const init = { pointerType: "touch", isPrimary: true };
		button().dispatchEvent(new PointerEvent("pointerdown", init));
		vi.advanceTimersByTime(LONG_PRESS_MS);
		button().dispatchEvent(new PointerEvent("pointerup", init));
		button().click();
		vi.useRealTimers();
		expect(presses).toEqual([{ extend: true, half: "end" }]);
	});
});
