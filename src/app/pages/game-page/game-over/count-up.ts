import { signal } from "@angular/core";
import type { FrameSource } from "../../../shared/motion/frames";

/** How long the scores count, in ms. */
export const COUNT_UP_MS = 800;

/** Lets numbers count from 0 to their targets, all at the same time. Without `start` they are there. */
export class CountUp {
	/** From 0 to 1. */
	private readonly progress = signal(1);
	private cancelFrame: (() => void) | null = null;

	constructor(private readonly frames: FrameSource) {}

	/** Starts at 0. */
	start(): void {
		this.stop();
		this.progress.set(0);
		let begin: number | null = null;
		const step = (ms: number) => {
			begin ??= ms;
			const progress = Math.min(1, (ms - begin) / COUNT_UP_MS);
			this.progress.set(progress);
			this.cancelFrame = progress < 1 ? this.frames(step) : null;
		};
		this.cancelFrame = this.frames(step);
	}

	/** What to show now for a number. It is a signal read, and at the end exactly the target. */
	of(target: number): number {
		const progress = this.progress();
		// Adding 0 turns -0 into 0.
		return progress === 1 ? target : Math.round(target * progress) + 0;
	}

	/** Stops the counting, for a screen that goes away. */
	stop(): void {
		this.cancelFrame?.();
		this.cancelFrame = null;
	}
}
