import { DOCUMENT, inject, Injectable, InjectionToken } from "@angular/core";

/** One running animation. */
export interface MotionHandle {
	/** Resolves at the end, and also after `cancel`. It never rejects. */
	readonly finished: Promise<void>;
	/** Stops the animation and takes everything it did off the element. */
	cancel(): void;
}

/** Runs animations. An interface, because jsdom can't: specs use a fake that records them. */
export interface Animator {
	/** Starts an animation of an element. */
	animate(
		element: Element,
		frames: Keyframe[],
		options: KeyframeAnimationOptions,
	): MotionHandle;
}

/** The animator that the browser has: the Web Animations API. */
@Injectable({ providedIn: "root" })
export class WebAnimator implements Animator {
	private readonly document = inject(DOCUMENT);

	animate(
		element: Element,
		frames: Keyframe[],
		options: KeyframeAnimationOptions,
	): MotionHandle {
		// Nobody sees a hidden page, and there the end of an animation can come very late.
		if (typeof element.animate !== "function" || this.document.hidden) {
			return { finished: Promise.resolve(), cancel: () => undefined };
		}
		const animation = element.animate(frames, options);
		const done = () => undefined;
		return {
			// It rejects when the animation is cancelled.
			finished: animation.finished.then(done, done),
			cancel: () => animation.cancel(),
		};
	}
}

/** What runs all animations of the app. */
export const ANIMATOR = new InjectionToken<Animator>("ANIMATOR", {
	providedIn: "root",
	factory: () => inject(WebAnimator),
});
