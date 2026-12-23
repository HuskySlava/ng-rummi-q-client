// For specs only: the app must never import this file.
import { ShareService, type ShareResult } from "../share/share.service";

/** For specs only: records what is shared and copied, and answers what the spec says. */
export class FakeShare implements Pick<ShareService, "canShare" | "share" | "copy"> {
	/** Whether the share sheet is offered. */
	able = false;
	/** How the next share ends. */
	result: ShareResult | Promise<ShareResult> = "shared";
	/** Whether the clipboard works. */
	copies = true;

	/** What was asked about, shared and copied, in order. */
	readonly asked: ShareData[] = [];
	readonly shared: ShareData[] = [];
	readonly copied: string[] = [];

	/** Put this in the providers. */
	readonly provider = { provide: ShareService, useValue: this };

	canShare(data: ShareData): boolean {
		this.asked.push(data);
		return this.able;
	}

	async share(data: ShareData): Promise<ShareResult> {
		this.shared.push(data);
		return this.result;
	}

	/** Records also a copy that doesn't work. */
	async copy(text: string): Promise<boolean> {
		this.copied.push(text);
		return this.copies;
	}
}
