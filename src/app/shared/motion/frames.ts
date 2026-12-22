import { InjectionToken } from "@angular/core";

/**
 * Runs something once, before the browser draws its next frame, with the time in ms. Returns what
 * cancels it.
 */
export type FrameSource = (run: (ms: number) => void) => () => void;

/** The frames of the browser. Specs replace it with a fake. */
export const FRAMES = new InjectionToken<FrameSource>("FRAMES", {
	providedIn: "root",
	factory: () => (run) => {
		const id = requestAnimationFrame(run);
		return () => cancelAnimationFrame(id);
	},
});
