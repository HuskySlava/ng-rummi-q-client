import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { LONG_PRESS_MS, LongPress } from "./long-press";

@Component({
	imports: [LongPress],
	template: `<button
		rqLongPress
		(longPress)="presses = presses + 1"
		(click)="clicks = clicks + 1"
	>
		<span>Tile</span>
	</button>`,
})
class Host {
	presses = 0;
	clicks = 0;
}

describe("LongPress", () => {
	let host: Host;
	let button: HTMLButtonElement;
	let destroy: () => void;

	beforeEach(() => {
		vi.useFakeTimers();
		const fixture = TestBed.createComponent(Host);
		fixture.detectChanges();
		host = fixture.componentInstance;
		button = (fixture.nativeElement as HTMLElement).querySelector("button")!;
		destroy = () => fixture.destroy();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	function pointer(type: string, x = 0, pointerType = "touch"): void {
		const init = { bubbles: true, isPrimary: true, pointerType, clientX: x };
		button.querySelector("span")?.dispatchEvent(new PointerEvent(type, init));
	}

	function contextMenu(): boolean {
		return button.dispatchEvent(new Event("contextmenu", { cancelable: true }));
	}

	it("fires once when the finger stays", () => {
		pointer("pointerdown");
		vi.advanceTimersByTime(LONG_PRESS_MS - 1);
		expect(host.presses).toBe(0);
		vi.advanceTimersByTime(1);
		expect(host.presses).toBe(1);
		vi.advanceTimersByTime(LONG_PRESS_MS * 3);
		expect(host.presses).toBe(1);
	});

	it("still fires after a small move", () => {
		pointer("pointerdown");
		pointer("pointermove", 8);
		vi.advanceTimersByTime(LONG_PRESS_MS);
		expect(host.presses).toBe(1);
	});

	it.each<[string, () => void]>([
		["a move", () => pointer("pointermove", 9)],
		["a release", () => pointer("pointerup")],
		["a scroll", () => pointer("pointercancel")],
		["the end of the element", () => destroy()],
	])("is cancelled by %s", (_, act) => {
		pointer("pointerdown");
		act();
		vi.advanceTimersByTime(LONG_PRESS_MS);
		expect(host.presses).toBe(0);
	});

	it("ignores a mouse", () => {
		pointer("pointerdown", 0, "mouse");
		vi.advanceTimersByTime(LONG_PRESS_MS);
		expect(host.presses).toBe(0);
		expect(contextMenu()).toBe(true);
	});

	it("swallows the click and the menu that follow, but not the next click", () => {
		pointer("pointerdown");
		vi.advanceTimersByTime(LONG_PRESS_MS);
		expect(contextMenu()).toBe(false);
		pointer("pointerup");
		button.click();
		expect(host.clicks).toBe(0);
		button.click();
		expect(host.clicks).toBe(1);
	});

	it("doesn't wait for a click that never comes", () => {
		pointer("pointerdown");
		vi.advanceTimersByTime(LONG_PRESS_MS);
		pointer("pointerup");
		vi.advanceTimersByTime(LONG_PRESS_MS);
		button.click();
		expect(host.clicks).toBe(1);
	});

	it("leaves a short tap alone", () => {
		pointer("pointerdown");
		pointer("pointerup");
		button.click();
		expect(host.clicks).toBe(1);
		expect(contextMenu()).toBe(true);
	});
});
