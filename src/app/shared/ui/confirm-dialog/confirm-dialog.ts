import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { Modal } from "../../a11y/modal";

/**
 * Asks before something that can't be taken back. It is open as long as it is on the page, and
 * the safe answer has the focus. The parent takes it away after either answer.
 */
@Component({
	selector: "rq-confirm-dialog",
	imports: [Modal],
	template: `
		<dialog
			rqModal
			class="dialog"
			aria-labelledby="confirm-question"
			(opened)="no.focus()"
			(dismiss)="answer.emit(false)"
		>
			<h2 id="confirm-question" class="question">{{ question() }}</h2>
			<div class="buttons">
				<button #no type="button" class="btn" (click)="answer.emit(false)">
					{{ noLabel() }}
				</button>
				<button type="button" class="btn" (click)="answer.emit(true)">
					{{ yesLabel() }}
				</button>
			</div>
		</dialog>
	`,
	styleUrl: "./confirm-dialog.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
	/** The question, as a sentence. */
	readonly question = input.required<string>();
	/** What the button says that does it. */
	readonly yesLabel = input.required<string>();
	/** What the button says that changes nothing. */
	readonly noLabel = input.required<string>();

	/** The answer. Escape is a no. */
	readonly answer = output<boolean>();
}
