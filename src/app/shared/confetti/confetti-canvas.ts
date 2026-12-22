import { DOCUMENT, inject, Injectable } from "@angular/core";
import { FRAMES } from "../motion/frames";

/** The four tile colours, by their token. */
export const CONFETTI_COLORS = [
	"--tile-red",
	"--tile-blue",
	"--tile-black",
	"--tile-purple",
] as const;

/** One piece of confetti as it is now. The place is that of its middle, in CSS pixels. */
export interface Piece {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
	/** In radians. */
	readonly angle: number;
	/** From 0 to 1. */
	readonly opacity: number;
	readonly color: (typeof CONFETTI_COLORS)[number];
}

/** What confetti is drawn on. An interface, because jsdom has no canvas: specs use a fake. */
@Injectable({ providedIn: "root", useFactory: () => inject(BrowserConfettiCanvas) })
export abstract class ConfettiCanvas {
	/** Puts the one canvas over the page. */
	abstract open(): void;
	/** Puts it above a dialog that opened after it. */
	abstract raise(): void;
	/** The size of the canvas in CSS pixels. */
	abstract size(): { readonly width: number; readonly height: number };
	/** Draws these pieces instead of the ones before. */
	abstract draw(pieces: readonly Piece[]): void;
	/** Runs something before the next frame. Returns what cancels it. */
	abstract frame(run: (ms: number) => void): () => void;
	/** Takes the canvas off the page. */
	abstract close(): void;
}

/** More pixels than this cost time, and nobody sees them. */
const MAX_PIXEL_RATIO = 2;

/** A real canvas over the whole page. Without a 2D context it shows nothing. */
@Injectable({ providedIn: "root" })
export class BrowserConfettiCanvas extends ConfettiCanvas {
	private readonly document = inject(DOCUMENT);
	private readonly frames = inject(FRAMES);

	private element: HTMLCanvasElement | null = null;
	private context: CanvasRenderingContext2D | null = null;
	/** The tokens as real colours: a canvas can't read `var()`. */
	private colors: ReadonlyMap<string, string> = new Map();

	override open(): void {
		this.close();
		const element = this.document.createElement("canvas");
		const context = element.getContext("2d");
		if (!context) {
			return;
		}
		element.className = "rq-confetti";
		element.setAttribute("aria-hidden", "true");
		this.element = element;
		this.context = context;
		const style = getComputedStyle(this.document.documentElement);
		this.colors = new Map(
			CONFETTI_COLORS.map((name) => [name, style.getPropertyValue(name).trim()]),
		);
		this.fit();
		window.addEventListener("resize", this.fit);
		this.document.body.append(element);
	}

	/** Only another element of the top layer can lie above a dialog. The last one shown wins. */
	override raise(): void {
		const { element } = this;
		if (element && typeof element.showPopover === "function") {
			element.popover = "manual";
			if (element.matches(":popover-open")) {
				element.hidePopover();
			}
			element.showPopover();
		}
	}

	override size(): { width: number; height: number } {
		return { width: window.innerWidth, height: window.innerHeight };
	}

	override draw(pieces: readonly Piece[]): void {
		const { context } = this;
		if (!context) {
			return;
		}
		const { width, height } = this.size();
		context.clearRect(0, 0, width, height);
		for (const piece of pieces) {
			context.save();
			context.globalAlpha = piece.opacity;
			context.fillStyle = this.colors.get(piece.color) ?? "";
			context.translate(piece.x, piece.y);
			context.rotate(piece.angle);
			context.fillRect(-piece.width / 2, -piece.height / 2, piece.width, piece.height);
			context.restore();
		}
	}

	override frame(run: (ms: number) => void): () => void {
		return this.frames(run);
	}

	override close(): void {
		window.removeEventListener("resize", this.fit);
		this.element?.remove();
		this.element = null;
		this.context = null;
	}

	/** Gives the canvas as many pixels as the window has. That also clears it. */
	private readonly fit = (): void => {
		if (!this.element || !this.context) {
			return;
		}
		const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
		const { width, height } = this.size();
		this.element.width = Math.round(width * ratio);
		this.element.height = Math.round(height * ratio);
		this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
	};
}
