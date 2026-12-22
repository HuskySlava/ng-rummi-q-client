import {
	afterNextRender,
	booleanAttribute,
	ChangeDetectionStrategy,
	Component,
	ElementRef,
	inject,
	input,
	output,
} from "@angular/core";

/** Says in a few words why there is nothing to see, with the one thing to do about it. */
@Component({
	selector: "rq-empty-state",
	template: `
		@if (inPage()) {
			<h2 class="heading" tabindex="-1">{{ heading() }}</h2>
		} @else {
			<h1 class="heading" tabindex="-1">{{ heading() }}</h1>
		}
		@if (text()) {
			<p class="text">{{ text() }}</p>
		}
		<button type="button" class="btn btn-accent btn-lg" (click)="action.emit()">
			{{ actionLabel() }}
		</button>
	`,
	styleUrl: "./empty-state.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyState {
	/** What is wrong, as a sentence. */
	readonly heading = input.required<string>();
	/** What helps, or nothing. */
	readonly text = input("");
	/** What the button says. */
	readonly actionLabel = input.required<string>();
	/** Whether it is a part of a page that has its own title. */
	readonly inPage = input(false, { transform: booleanAttribute });
	/** Whether it takes the focus, because it comes in the place of what had it. */
	readonly takeFocus = input(false, { transform: booleanAttribute });

	/** The button was pressed. */
	readonly action = output<void>();

	constructor() {
		const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
		afterNextRender(() => {
			if (this.takeFocus()) {
				host.querySelector<HTMLElement>(".heading")?.focus();
			}
		});
	}
}
