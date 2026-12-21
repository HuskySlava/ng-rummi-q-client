import {
	afterNextRender,
	ChangeDetectionStrategy,
	Component,
	DestroyRef,
	DOCUMENT,
	ElementRef,
	inject,
	input,
	output,
	viewChild,
} from "@angular/core";

/**
 * Asks before something that can't be taken back. It is open as long as it is on the page, and
 * the safe answer has the focus. The parent takes it away after either answer.
 */
@Component({
	selector: "rq-confirm-dialog",
	template: `
		<dialog
			#dialog
			class="dialog"
			aria-labelledby="confirm-question"
			(cancel)="cancel($event)"
		>
			<p id="confirm-question" class="question">{{ question() }}</p>
			<div class="buttons">
				<button #no type="button" class="btn" (click)="answer.emit(false)">{{ noLabel() }}</button>
				<button type="button" class="btn" (click)="answer.emit(true)">{{ yesLabel() }}</button>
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

	private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>("dialog");
	private readonly no = viewChild.required<ElementRef<HTMLElement>>("no");

	constructor() {
		const before = inject(DOCUMENT).activeElement;
		afterNextRender(() => {
			this.dialog().nativeElement.showModal();
			this.no().nativeElement.focus();
		});
		inject(DestroyRef).onDestroy(() => {
			// A dialog that is taken off the page doesn't give the focus back by itself.
			if (before instanceof HTMLElement && before.isConnected) {
				before.focus({ preventScroll: true });
			}
		});
	}

	protected cancel(event: Event): void {
		event.preventDefault();
		this.answer.emit(false);
	}
}
