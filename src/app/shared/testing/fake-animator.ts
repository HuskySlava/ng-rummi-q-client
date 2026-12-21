// For specs only: the app must never import this file.
import type { Animator, MotionHandle } from "../motion/animator";

/** For specs only: one animation that was asked for. It runs until the spec ends it. */
export class FakeAnimation implements MotionHandle {
	readonly finished: Promise<void>;
	/** How it ended, or `running`. */
	status: "running" | "finished" | "cancelled" = "running";
	private resolve: () => void = () => undefined;

	constructor(
		readonly element: Element,
		readonly frames: readonly Keyframe[],
		readonly options: KeyframeAnimationOptions,
	) {
		this.finished = new Promise((resolve) => (this.resolve = resolve));
	}

	/** Whether it moves something. The others only fade or hide. */
	get travels(): boolean {
		return this.frames.some((frame) => frame["transform"] !== undefined);
	}

	/** It comes to its end. What waits for that runs a moment later. */
	finish(): void {
		this.end("finished");
	}

	cancel(): void {
		this.end("cancelled");
	}

	private end(status: "finished" | "cancelled"): void {
		if (this.status === "running" || status === "cancelled") {
			this.status = status;
		}
		this.resolve();
	}
}

/** For specs only: records every animation in order, and runs none. */
export class FakeAnimator implements Animator {
	readonly all: FakeAnimation[] = [];

	/** Those that are not over. */
	get running(): FakeAnimation[] {
		return this.all.filter((one) => one.status === "running");
	}

	/** Those that move something, also when they are over. */
	get travels(): FakeAnimation[] {
		return this.all.filter((one) => one.travels);
	}

	animate(
		element: Element,
		frames: Keyframe[],
		options: KeyframeAnimationOptions,
	): FakeAnimation {
		const animation = new FakeAnimation(element, frames, options);
		this.all.push(animation);
		return animation;
	}

	/** Forgets what is recorded. */
	clear(): void {
		this.all.length = 0;
	}

	/** Ends all that travel or fade, and waits for what follows. */
	async finishAll(): Promise<void> {
		this.running.forEach((one) => one.finish());
		await Promise.resolve();
		await Promise.resolve();
	}
}
