import { TestBed } from "@angular/core/testing";
import { FRAMES } from "./frames";

describe("FRAMES", () => {
	afterEach(() => vi.restoreAllMocks());

	it("asks the browser for a frame, and can cancel it", () => {
		const request = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(7);
		const cancel = vi.spyOn(window, "cancelAnimationFrame").mockReturnValue();
		const run = () => undefined;
		const stop = TestBed.inject(FRAMES)(run);
		expect(request).toHaveBeenCalledExactlyOnceWith(run);
		expect(cancel).not.toHaveBeenCalled();
		stop();
		expect(cancel).toHaveBeenCalledExactlyOnceWith(7);
	});
});
