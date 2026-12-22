// For specs only: the app must never import this file.
import { ConfettiCanvas, type Piece } from "../confetti/confetti-canvas";
import { FakeFrames } from "./fake-frames";

/** For specs only: records what is drawn, and draws nothing. */
export class FakeConfettiCanvas extends ConfettiCanvas {
	readonly frames = new FakeFrames();
	/** Every `open` and `close` in order. */
	readonly calls: ("open" | "close")[] = [];
	/** The pieces of every frame. */
	readonly drawn: (readonly Piece[])[] = [];

	/** Whether the canvas is on the page. */
	get isOpen(): boolean {
		return this.calls.at(-1) === "open";
	}

	override open(): void {
		this.calls.push("open");
	}

	/** How often it was put above a dialog. */
	raised = 0;

	override raise(): void {
		this.raised++;
	}

	override size(): { width: number; height: number } {
		return { width: 400, height: 800 };
	}

	override draw(pieces: readonly Piece[]): void {
		this.drawn.push(pieces);
	}

	override frame(run: (ms: number) => void): () => void {
		return this.frames.source(run);
	}

	override close(): void {
		this.calls.push("close");
	}
}
