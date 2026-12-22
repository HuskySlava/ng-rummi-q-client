import { DestroyRef, DOCUMENT, inject, Injectable, InjectionToken, signal } from "@angular/core";

/** How long messages are collected before they are read out together. */
export const ANNOUNCE_MS = 100;

/** Runs something after a while. Returns what cancels it. */
export type Wait = (run: () => void, ms: number) => () => void;

/** The timer of `AnnounceService`. Specs use a fake. */
export const ANNOUNCE_WAIT = new InjectionToken<Wait>("ANNOUNCE_WAIT", {
	providedIn: "root",
	factory: () => (run, ms) => {
		const timer = setTimeout(run, ms);
		return () => clearTimeout(timer);
	},
});

/**
 * Tells a screen reader what happens, through the only live region of the app. An open dialog makes
 * everything around it silent, so the region always sits in the top one. The element is made here:
 * a dialog that goes can't take it along.
 */
@Injectable({ providedIn: "root" })
export class AnnounceService {
	private readonly wait = inject(ANNOUNCE_WAIT);
	private readonly region = createRegion(inject(DOCUMENT));

	private home: HTMLElement | null = null;
	/** The open dialogs, the top one last. */
	private readonly dialogs: HTMLElement[] = [];
	private readonly anyDialog = signal(false);
	/** Whether a dialog is open, so what is around it can't be used. */
	readonly dialogOpen = this.anyDialog.asReadonly();
	private readonly queue: string[] = [];
	private cancelWait: (() => void) | null = null;

	constructor() {
		inject(DestroyRef).onDestroy(() => {
			this.cancelWait?.();
			this.region.remove();
		});
	}

	/** Sets the element that holds the region while no dialog is open. */
	setHome(home: HTMLElement): void {
		this.home = home;
		this.place();
	}

	/** Reads a text out, after what was said just before it. */
	say(text: string): void {
		const trimmed = text.trim();
		if (trimmed) {
			this.queue.push(trimmed);
			if (!this.cancelWait) {
				this.startWait();
			}
		}
	}

	/** A dialog opened on top of everything. */
	enter(dialog: HTMLElement): void {
		this.dialogs.push(dialog);
		this.anyDialog.set(true);
		this.place();
	}

	/** A dialog closed. It doesn't have to be the top one. */
	leave(dialog: HTMLElement): void {
		const index = this.dialogs.indexOf(dialog);
		if (index >= 0) {
			this.dialogs.splice(index, 1);
			this.anyDialog.set(this.dialogs.length > 0);
			this.place();
		}
	}

	/** Screen readers read only what changes after the region is there, so the wait starts again. */
	private place(): void {
		const parent = this.dialogs.at(-1) ?? this.home;
		if (!parent || this.region.parentElement === parent) {
			return;
		}
		this.region.textContent = "";
		parent.append(this.region);
		if (this.queue.length > 0) {
			this.startWait();
		}
	}

	private startWait(): void {
		this.cancelWait?.();
		this.cancelWait = this.wait(() => {
			this.cancelWait = null;
			this.write();
		}, ANNOUNCE_MS);
	}

	private write(): void {
		const text = joinTexts(this.queue.splice(0));
		// The same text again would be no change, and so it wouldn't be read.
		this.region.textContent = text === this.region.textContent ? `${text}\u00a0` : text;
	}
}

function createRegion(document: Document): HTMLElement {
	const region = document.createElement("div");
	region.className = "visually-hidden";
	region.setAttribute("aria-live", "polite");
	region.setAttribute("aria-atomic", "true");
	return region;
}

/** Puts several texts in a row, with a full stop after those that end with a word. */
function joinTexts(texts: readonly string[]): string {
	return texts
		.map((text, index) => (index < texts.length - 1 && /\w$/.test(text) ? `${text}.` : text))
		.join(" ");
}
