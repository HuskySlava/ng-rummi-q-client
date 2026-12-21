import { TestBed } from "@angular/core/testing";
import { Haptics } from "./haptics";

describe("Haptics", () => {
	function stub(vibrate: unknown): void {
		Object.defineProperty(navigator, "vibrate", { configurable: true, value: vibrate });
	}

	afterEach(() => Reflect.deleteProperty(navigator, "vibrate"));

	it("vibrates when the device can", () => {
		const vibrate = vi.fn();
		stub(vibrate);
		TestBed.inject(Haptics).vibrate([12, 40, 12]);
		expect(vibrate).toHaveBeenCalledExactlyOnceWith([12, 40, 12]);
	});

	it("does nothing when it can't", () => {
		stub(undefined);
		expect(() => TestBed.inject(Haptics).vibrate(8)).not.toThrow();
	});
});
