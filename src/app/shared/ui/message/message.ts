import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { PlayerName } from "../player-name/player-name";
import { type Message, messageParts } from "./message-parts";

/** Shows a message, with every name in it as a name. */
@Component({
	selector: "rq-message",
	imports: [PlayerName],
	template: `
		@for (part of parts(); track $index) {
			@if (part.isName) {
				<rq-player-name [name]="part.text" />
			} @else {
				<ng-container>{{ part.text }}</ng-container>
			}
		}
	`,
	styles: `
		/* For a parent that is a grid or a flexbox: a long name must not make it wider. */
		:host {
			min-width: 0;
			max-width: 100%;
		}
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageText {
	/** What to show. */
	readonly message = input.required<Message>();

	protected readonly parts = computed(() =>
		messageParts(this.message()).map((part) =>
			typeof part === "string"
				? { isName: false, text: part }
				: { isName: true, text: part.name },
		),
	);
}
