// For specs only: the app must never import this file.
import { TestBed } from "@angular/core/testing";
import { ANNOUNCE_WAIT, AnnounceService, type Wait } from "../a11y/announce.service";

/** For specs only: the timer of `AnnounceService`, which runs when the spec says so. */
export class FakeWait {
	private waiting: (() => void) | null = null;
	/** How often a wait began. */
	started = 0;

	readonly wait: Wait = (run) => {
		this.started++;
		this.waiting = run;
		return () => {
			if (this.waiting === run) {
				this.waiting = null;
			}
		};
	};

	/** Put this in the providers. */
	readonly provider = { provide: ANNOUNCE_WAIT, useValue: this.wait };

	/** Whether something waits. */
	get pending(): boolean {
		return this.waiting !== null;
	}

	/** The time is over. */
	pass(): void {
		const run = this.waiting;
		this.waiting = null;
		run?.();
	}

	/** Gives the live region a home, as the app does. Returns that. */
	listen(): HTMLElement {
		const home = document.createElement("div");
		document.body.append(home);
		TestBed.inject(AnnounceService).setHome(home);
		return home;
	}

	/** What is read out now, or an empty text when nothing is new. */
	heard(): string {
		if (!this.pending) {
			return "";
		}
		this.pass();
		return liveRegions()[0]?.textContent?.trim() ?? "";
	}
}

/** For specs only: every live region on the page. There must be one. */
export function liveRegions(): Element[] {
	return [...document.querySelectorAll('[aria-live], [role="status"], [role="alert"]')];
}
