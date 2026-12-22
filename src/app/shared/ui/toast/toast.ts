import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ToastService } from "./toast.service";

/** Shows the message of `ToastService` over the page. A tap takes it away. Once in the app. */
@Component({
	selector: "rq-toast",
	template: `
		@if (toasts.toast(); as toast) {
			<!-- A new message is a new element, so it fades in again. -->
			@for (one of [toast]; track one.id) {
				<button type="button" class="toast" title="Dismiss" (click)="toasts.dismiss()">
					{{ one.text }}
				</button>
			}
		}
	`,
	styleUrl: "./toast.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Toast {
	protected readonly toasts = inject(ToastService);
}
