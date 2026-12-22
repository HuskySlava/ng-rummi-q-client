import {
	afterNextRender,
	ChangeDetectionStrategy,
	Component,
	type ElementRef,
	input,
	output,
	viewChild,
} from "@angular/core";
import { TEXT } from "../../../shared/text";

/** Takes the place of the whole game when the connection is given up. The only way is back home. */
@Component({
	selector: "app-final-error",
	template: `
		<h1 #title tabindex="-1">{{ text() }}</h1>
		<button type="button" class="btn btn-accent btn-lg" (click)="home.emit()">
			{{ words.backToStart }}
		</button>
	`,
	styleUrl: "./final-error.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinalError {
	/** What went wrong, as a sentence. */
	readonly text = input.required<string>();

	/** Go to the first screen. */
	readonly home = output<void>();

	protected readonly words = TEXT.common;
	private readonly title = viewChild.required<ElementRef<HTMLElement>>("title");

	constructor() {
		// What had the focus is gone with the game.
		afterNextRender(() => this.title().nativeElement.focus());
	}
}
