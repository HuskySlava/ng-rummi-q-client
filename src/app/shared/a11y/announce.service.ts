import { DestroyRef, DOCUMENT, inject, Injectable, InjectionToken, signal } from "@angular/core";
import { joinMessages, type Message, messageParts, plainText } from "../ui/message/message-parts";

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
	private readonly document = inject(DOCUMENT);
	private readonly wait = inject(ANNOUNCE_WAIT);
	private readonly region = createRegion(this.document);

	private home: HTMLElement | null = null;
	/** The open dialogs, the top one last. */
	private readonly dialogs: HTMLElement[] = [];
	private readonly anyDialog = signal(false);
	/** Whether a dialog is open, so what is around it can't be used. */
	readonly dialogOpen = this.anyDialog.asReadonly();
	private readonly queue: Message[] = [];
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

	/** Reads a message out, after what was said just before it. */
	say(message: Message): void {
		if (plainText(message).trim()) {
			this.queue.push(typeof message === "string" ? message.trim() : message);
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
		const message = joinSentences(this.queue.splice(0));
		const same = plainText(message) === this.region.textContent;
		this.region.replaceChildren(
			...messageParts(message).map((part) =>
				typeof part === "string" ? part : createName(this.document, part.name),
			),
			// The same text again would be no change, and so it wouldn't be read.
			...(same ? ["\u00a0"] : []),
		);
	}
}

/** A name keeps its writing direction inside, as `rq-player-name` does it on the screen. */
function createName(document: Document, name: string): HTMLElement {
	const element = document.createElement("bdi");
	element.textContent = name;
	return element;
}

function createRegion(document: Document): HTMLElement {
	const region = document.createElement("div");
	region.className = "visually-hidden";
	region.setAttribute("aria-live", "polite");
	region.setAttribute("aria-atomic", "true");
	return region;
}

/** Puts several messages in a row, with a full stop after those that end with a word or a name. */
function joinSentences(messages: readonly Message[]): Message {
	return joinMessages(
		messages.map((message, index) => {
			const endsWithName = typeof messageParts(message).at(-1) === "object";
			const open = endsWithName || /\w$/.test(plainText(message));
			if (index === messages.length - 1 || !open) {
				return message;
			}
			return typeof message === "string" ? `${message}.` : [...message, "."];
		}),
	);
}
