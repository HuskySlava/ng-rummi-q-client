// For specs only: the app must never import this file.
import type { FrameSource } from "../motion/frames";

/** For specs only: frames that come when the spec says so. */
export class FakeFrames {
	private readonly waiting = new Set<(ms: number) => void>();

	/** How many callbacks wait for the next frame. */
	get pending(): number {
		return this.waiting.size;
	}

	/** What to provide as `FRAMES`. */
	readonly source: FrameSource = (run) => {
		// Its own function, so the same callback can wait twice.
		const one = (ms: number) => run(ms);
		this.waiting.add(one);
		return () => this.waiting.delete(one);
	};

	/** One frame at this time. What is asked for meanwhile waits for the next one. */
	run(ms: number): void {
		const now = [...this.waiting];
		this.waiting.clear();
		now.forEach((one) => one(ms));
	}
}
