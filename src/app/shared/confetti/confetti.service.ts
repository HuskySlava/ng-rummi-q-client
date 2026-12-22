import { DestroyRef, DOCUMENT, effect, inject, Injectable, untracked } from "@angular/core";
import { MotionService } from "../motion/motion.service";
import { CONFETTI_COLORS, ConfettiCanvas, type Piece } from "./confetti-canvas";

/** How long confetti falls, in ms. Only the time that the page is seen counts. */
export const CONFETTI_MS = 2500;
/** How many pieces there are at most. */
export const CONFETTI_PIECES = 140;

/** At the end the pieces that are still there fade for so long, in ms. */
const FADE_MS = 400;
/** The last piece starts so long after the first, in ms. */
const SPREAD_MS = 700;
/** How far outside of the canvas a piece can't be seen, in px. */
const MARGIN_PX = 16;

/** How one piece falls. Where it is follows from the time alone. */
interface Fall {
	/** From 0 to 1 across the screen. */
	readonly x: number;
	/** In ms. */
	readonly delay: number;
	/** In screen heights per second. */
	readonly speed: number;
	/** How far it swings to each side, in px. */
	readonly sway: number;
	/** Where in its swing and its turn it starts, in radians. */
	readonly phase: number;
	/** In radians per second. */
	readonly spin: number;
	/** In px. */
	readonly size: number;
	readonly color: Piece["color"];
}

/** Lets confetti in the four tile colours fall from the top, once. Not with reduced motion. */
@Injectable({ providedIn: "root" })
export class ConfettiService {
	private readonly canvas = inject(ConfettiCanvas);
	private readonly document = inject(DOCUMENT);
	private readonly motion = inject(MotionService);

	/** The pieces in the air, or `null` when there is no confetti. */
	private falls: readonly Fall[] | null = null;
	private cancelFrame: (() => void) | null = null;
	/** The time that was seen, in ms. */
	private elapsed = 0;
	/** The time of the last frame, or `null` when the page wasn't seen since. */
	private lastFrame: number | null = null;

	constructor() {
		effect(() => {
			if (this.motion.reduced()) {
				untracked(() => this.stop());
			}
		});
		inject(DestroyRef).onDestroy(() => this.stop());
	}

	/** Starts the confetti, instead of what may still be falling. */
	start(): void {
		this.stop();
		if (untracked(this.motion.reduced)) {
			return;
		}
		this.falls = Array.from({ length: CONFETTI_PIECES }, (_, index) => newFall(index));
		this.elapsed = 0;
		this.canvas.open();
		this.document.addEventListener("visibilitychange", this.onVisibility);
		this.onVisibility();
	}

	/** Puts the confetti, if any, above a dialog that just opened. */
	raise(): void {
		if (this.falls) {
			this.canvas.raise();
		}
	}

	/** Takes the confetti away at once. */
	stop(): void {
		if (!this.falls) {
			return;
		}
		this.falls = null;
		this.pause();
		this.document.removeEventListener("visibilitychange", this.onVisibility);
		this.canvas.close();
	}

	private readonly onVisibility = (): void => {
		this.pause();
		if (!this.document.hidden) {
			this.next();
		}
	};

	private pause(): void {
		this.cancelFrame?.();
		this.cancelFrame = null;
		this.lastFrame = null;
	}

	private next(): void {
		this.cancelFrame = this.canvas.frame((ms) => this.step(ms));
	}

	private step(ms: number): void {
		this.elapsed += this.lastFrame === null ? 0 : ms - this.lastFrame;
		this.lastFrame = ms;
		if (!this.falls || this.elapsed >= CONFETTI_MS) {
			this.stop();
			return;
		}
		const { width, height } = this.canvas.size();
		const pieces = this.falls
			.map((fall) => pieceAt(fall, this.elapsed, width, height))
			.filter(({ y }) => y > -MARGIN_PX && y < height + MARGIN_PX);
		this.canvas.draw(pieces);
		this.next();
	}
}

function newFall(index: number): Fall {
	return {
		x: Math.random(),
		delay: Math.random() * SPREAD_MS,
		speed: between(0.5, 1),
		sway: between(8, 24),
		phase: between(0, 2 * Math.PI),
		spin: between(-6, 6),
		size: between(8, 14),
		color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
	};
}

function pieceAt(fall: Fall, elapsed: number, width: number, height: number): Piece {
	const seconds = (elapsed - fall.delay) / 1000;
	return {
		x: fall.x * width + fall.sway * Math.sin(fall.phase + seconds * 3),
		y: seconds * fall.speed * height - MARGIN_PX,
		width: fall.size,
		height: fall.size * 0.6,
		angle: fall.phase + seconds * fall.spin,
		opacity: Math.min(1, (CONFETTI_MS - elapsed) / FADE_MS),
		color: fall.color,
	};
}

function between(low: number, high: number): number {
	return low + Math.random() * (high - low);
}
