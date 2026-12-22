import { TestBed } from "@angular/core/testing";
import { of, throwError } from "rxjs";
import { IDLE, PreloadWhenIdle } from "./preload-when-idle";

describe("PreloadWhenIdle", () => {
	let waiting: (() => void)[];
	let strategy: PreloadWhenIdle;

	beforeEach(() => {
		waiting = [];
		const idle = (run: () => void) => {
			waiting.push(run);
			return () => {
				waiting = waiting.filter((one) => one !== run);
			};
		};
		TestBed.configureTestingModule({ providers: [{ provide: IDLE, useValue: idle }] });
		strategy = TestBed.inject(PreloadWhenIdle);
	});

	it("loads a screen only when the browser is idle", () => {
		const load = vi.fn(() => of("screen"));
		const loaded: unknown[] = [];
		strategy.preload({}, load).subscribe((one) => loaded.push(one));
		expect(load).not.toHaveBeenCalled();
		waiting[0]();
		expect(load).toHaveBeenCalledTimes(1);
		expect(loaded).toEqual(["screen"]);
	});

	it("says nothing when a screen can't load", () => {
		const failed = vi.fn();
		strategy
			.preload({}, () => throwError(() => new Error("offline")))
			.subscribe({ error: failed });
		waiting[0]();
		expect(failed).not.toHaveBeenCalled();
	});

	it("stops waiting when nobody needs it", () => {
		const load = vi.fn(() => of(null));
		strategy.preload({}, load).subscribe().unsubscribe();
		expect(waiting).toEqual([]);
		expect(load).not.toHaveBeenCalled();
	});
});
