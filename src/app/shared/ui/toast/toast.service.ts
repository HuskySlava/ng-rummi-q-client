import { DestroyRef, inject, Injectable, signal } from "@angular/core";
import { AnnounceService } from "../../a11y/announce.service";
import type { Message } from "../message/message-parts";

/** How long a toast stays. */
export const TOAST_MS = 4000;

/** A message on the screen. */
export interface ToastMessage {
	/** A new one for every `show`, also with the same text. */
	readonly id: number;
	readonly text: Message;
}

/**
 * The one place for short messages. There is at most one, and the newest replaces the others.
 * `rq-toast` shows it on every page, and a screen reader reads it out.
 */
@Injectable({ providedIn: "root" })
export class ToastService {
	private readonly announce = inject(AnnounceService);
	private readonly current = signal<ToastMessage | null>(null);
	private count = 0;
	private timer: ReturnType<typeof setTimeout> | undefined;

	/** What is shown now, or `null`. */
	readonly toast = this.current.asReadonly();

	constructor() {
		inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
	}

	/**
	 * Shows a message for the full time, instead of the one that is there. With `silent` it isn't
	 * read out, because something else says it already.
	 */
	show(text: Message, { silent = false } = {}): void {
		if (!silent) {
			this.announce.say(text);
		}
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
