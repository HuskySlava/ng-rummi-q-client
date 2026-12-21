import { TestBed } from "@angular/core/testing";
import { TileGap } from "./tile-gap";

describe("TileGap", () => {
	let button: HTMLButtonElement;
	let calls: string[];

	beforeEach(async () => {
		const fixture = TestBed.createComponent(TileGap);
		fixture.componentRef.setInput("label", "Insert between red 7 and red 8");
		calls = [];
		fixture.componentInstance.insert.subscribe(() => calls.push("insert"));
		fixture.componentInstance.extend.subscribe((side) => calls.push(side));
		await fixture.whenStable();
		button = (fixture.nativeElement as HTMLElement).querySelector("button")!;
		vi.spyOn(button, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 24, 50));
	});

	it("has a name and inserts on a click or a key", () => {
		expect(button.getAttribute("aria-label")).toBe("Insert between red 7 and red 8");
		button.click();
		button.dispatchEvent(new MouseEvent("click", { shiftKey: true, detail: 0 }));
		expect(calls).toEqual(["insert", "insert"]);
	});

	it("passes a shift-click on to the tile below", () => {
		const click = (clientX: number) =>
			button.dispatchEvent(new MouseEvent("click", { shiftKey: true, detail: 1, clientX }));
		click(105);
		click(120);
		expect(calls).toEqual(["start", "end"]);
	});
});
