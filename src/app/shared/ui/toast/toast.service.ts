import { DestroyRef, inject, Injectable, signal } from "@angular/core";

/** How long a toast stays. */
export const TOAST_MS = 4000;

/** A message on the screen. */
export interface ToastMessage {
	/** A new one for every `show`, also with the same text. */
	readonly id: number;
	readonly text: string;
}

/**
 * The one place for short messages. There is at most one, and the newest replaces the others.
 * `rq-toast` shows it on every page. The page reads `toast` out in its own live region.
 */
@Injectable({ providedIn: "root" })
export class ToastService {
	private readonly current = signal<ToastMessage | null>(null);
	private count = 0;
	private timer: ReturnType<typeof setTimeout> | undefined;

	/** What is shown now, or `null`. */
	readonly toast = this.current.asReadonly();

	constructor() {
		inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
	}

	/** Shows a message for the full time, instead of the one that is there. */
	show(text: string): void {
		clearTimeout(this.timer);
		this.current.set({ id: ++this.count, text });
		this.timer = setTimeout(() => this.current.set(null), TOAST_MS);
	}

	/** Takes the message away at once. */
	dismiss(): void {
		clearTimeout(this.timer);
		this.current.set(null);
	}
}
