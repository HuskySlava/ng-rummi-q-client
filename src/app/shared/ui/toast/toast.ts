import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { TEXT } from "../../text";
import { MessageText } from "../message/message";
import { ToastService } from "./toast.service";

/** Shows the message of `ToastService` over the page. A tap takes it away. Once in the app. */
@Component({
	selector: "rq-toast",
	imports: [MessageText],
	template: `
		@if (toasts.toast(); as toast) {
			<!-- A new message is a new element, so it fades in again. -->
			@for (one of [toast]; track one.id) {
				<button
					type="button"
					class="toast press"
					[title]="dismissText"
					(click)="toasts.dismiss()"
				>
					<rq-message [message]="one.text" />
				</button>
			}
		}
	`,
	styleUrl: "./toast.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Toast {
	protected readonly toasts = inject(ToastService);
	protected readonly dismissText = TEXT.common.dismiss;
}
