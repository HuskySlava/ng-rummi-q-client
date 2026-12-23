import { DOCUMENT, inject, Injectable } from "@angular/core";
import { LayoutService } from "../layout/layout.service";

/** How sharing ended: sent to an app, closed by the player, or not possible. */
export type ShareResult = "shared" | "closed" | "failed";

/**
 * Gives something to other apps: with the share sheet of the system, or with the clipboard. The
 * browser has both only on a secure page, whatever their types say.
 */
@Injectable({ providedIn: "root" })
export class ShareService {
	private readonly document = inject(DOCUMENT);
	private readonly layout = inject(LayoutService);

	/** Whether to offer the share sheet for this data: only on a device that is used by touch. */
	canShare(data: ShareData): boolean {
		const navigator = this.navigator;
		if (!this.layout.touchFirst() || typeof navigator?.share !== "function") {
			return false;
		}
		return typeof navigator.canShare !== "function" || navigator.canShare(data);
	}

	/** Opens the share sheet. Call it right in a press, or the browser refuses. Never rejects. */
	async share(data: ShareData): Promise<ShareResult> {
		const navigator = this.navigator;
		if (typeof navigator?.share !== "function") {
			return "failed";
		}
		try {
			await navigator.share(data);
			return "shared";
		} catch (error) {
			// Closing the share sheet is a choice, not a failure.
			return error instanceof DOMException && error.name === "AbortError"
				? "closed"
				: "failed";
		}
	}

	/** Copies a text, and tells whether that worked. Never rejects. */
	async copy(text: string): Promise<boolean> {
		const clipboard: Clipboard | undefined = this.navigator?.clipboard;
		if (!clipboard) {
			return false;
		}
		try {
			await clipboard.writeText(text);
			return true;
		} catch {
			return false;
		}
	}

	private get navigator(): Navigator | undefined {
		return this.document.defaultView?.navigator;
	}
}
