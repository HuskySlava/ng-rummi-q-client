import { ChangeDetectionStrategy, Component, effect, input, linkedSignal } from "@angular/core";

/** How long a toast stays. */
export const TOAST_MS = 5000;

/** A message to show. A new `id` shows the same text again. */
export interface ToastMessage {
	readonly id: number;
	readonly text: string;
}

/** Shows a short message over the page for a few seconds, and reads it out. */
@Component({
	selector: "rq-toast",
	template: `
		@if (shown(); as toast) {
			@for (one of [toast]; track one.id) {
				<p class="toast">{{ one.text }}</p>
			}
		}
	`,
	styleUrl: "./toast.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { role: "alert" },
})
export class Toast {
	/** The latest message, or `null` for none. */
	readonly message = input.required<ToastMessage | null>();

	protected readonly shown = linkedSignal({
		source: this.message,
		computation: (message) => message,
		equal: (a, b) => a?.id === b?.id,
	});

	constructor() {
		effect((onCleanup) => {
			if (this.shown()) {
				const timer = setTimeout(() => this.shown.set(null), TOAST_MS);
				onCleanup(() => clearTimeout(timer));
			}
		});
	}
}
