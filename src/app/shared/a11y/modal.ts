import {
	afterNextRender,
	DestroyRef,
	Directive,
	DOCUMENT,
	ElementRef,
	inject,
	output,
} from "@angular/core";
import { AnnounceService } from "./announce.service";

/**
 * Makes a `<dialog>` modal for as long as it is on the page: it keeps the focus, tells when Escape
 * wants to close it, holds the live region, and gives the focus back when it goes.
 */
@Directive({
	selector: "dialog[rqModal]",
	host: {
		"(cancel)": "cancel($event)",
		"(close)": "closed()",
		"(keydown.tab)": "wrap($event, false)",
		"(keydown.shift.tab)": "wrap($event, true)",
	},
})
export class Modal {
	private readonly announce = inject(AnnounceService);
	private readonly document = inject(DOCUMENT);
	private readonly dialog = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement;

	/** The dialog is open, and messages are read inside it. */
	readonly opened = output<void>();
	/** The player wants to close it. The parent must take it off the page. */
	readonly dismiss = output<void>();

	private isOpen = false;
	private opener: Element | null = null;

	constructor() {
		afterNextRender(() => this.open());
		inject(DestroyRef).onDestroy(() => this.leave());
	}

	private open(): void {
		// Not earlier: another dialog may just have closed and given the focus back.
		this.opener = this.document.activeElement;
		this.dialog.showModal();
		this.isOpen = true;
		this.announce.enter(this.dialog);
		if (!this.dialog.contains(this.document.activeElement)) {
			this.focusable()[0]?.focus();
		}
		this.opened.emit();
	}

	private leave(): void {
		if (!this.isOpen) {
			return;
		}
		this.isOpen = false;
		this.announce.leave(this.dialog);
		// It can stay for its way out, and must not block the page then.
		this.dialog.close();
		this.giveBackFocus();
	}

	private giveBackFocus(): void {
		const { document, opener } = this;
		if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
			opener.focus({ preventScroll: true });
			if (document.activeElement === opener) {
				return;
			}
		}
		// The opener is gone, or it can't have the focus any more.
		const title = document.querySelector("h1");
		if (title) {
			title.tabIndex = -1;
			title.focus({ preventScroll: true });
		}
	}

	protected cancel(event: Event): void {
		event.preventDefault();
		this.dismiss.emit();
	}

	/** Some browsers close a dialog after a second Escape, whatever `cancel` says. */
	protected closed(): void {
		if (this.isOpen && !this.dialog.open) {
			this.dismiss.emit();
		}
	}

	protected wrap(event: Event, backwards: boolean): void {
		const all = this.focusable();
		const from = backwards ? all[0] : all.at(-1);
		const to = backwards ? all.at(-1) : all[0];
		const active = this.document.activeElement;
		if (!to || active === from || !all.some((one) => one === active)) {
			event.preventDefault();
			to?.focus();
		}
	}

	/** What Tab reaches in the dialog, in the order of the page. */
	private focusable(): HTMLElement[] {
		const all = [...this.dialog.querySelectorAll<HTMLElement>("*")];
		return all.filter(
			(one) => one.tabIndex >= 0 && !one.matches(":disabled") && !one.closest("[hidden]"),
		);
	}
}
