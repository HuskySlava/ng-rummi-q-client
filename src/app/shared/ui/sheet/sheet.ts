import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { Modal } from "../../a11y/modal";
import { TEXT } from "../../text";
import { Icon } from "../icon/icon";

/**
 * A sheet from the bottom with a title, around what the parent puts in it. It is open as long as it
 * is on the page. The parent takes it away when it wants to close.
 */
@Component({
	selector: "rq-sheet",
	imports: [Icon, Modal],
	template: `
		<dialog
			#dialog
			rqModal
			class="sheet"
			aria-labelledby="sheet-title"
			(opened)="title.focus({ preventScroll: true })"
			(dismiss)="dismiss.emit()"
			(click)="clickBeside($event, dialog)"
		>
			<!-- It fills the dialog, so a click on the dialog itself is one beside it. -->
			<div class="content">
				<header class="top">
					<h2 #title id="sheet-title" class="title" tabindex="-1">{{ heading() }}</h2>
					<button
						type="button"
						class="btn btn-ghost close"
						[attr.aria-label]="closeText"
						(click)="dismiss.emit()"
					>
						<rq-icon name="close" />
					</button>
				</header>
				<ng-content />
			</div>
		</dialog>
	`,
	styleUrl: "./sheet.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sheet {
	/** The title. */
	readonly heading = input.required<string>();

	/** The player wants to close it. */
	readonly dismiss = output<void>();

	protected readonly closeText = TEXT.common.close;

	protected clickBeside(event: Event, dialog: HTMLElement): void {
		if (event.target === dialog) {
			this.dismiss.emit();
		}
	}
}
