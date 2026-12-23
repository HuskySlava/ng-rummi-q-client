import {
	booleanAttribute,
	ChangeDetectionStrategy,
	Component,
	computed,
	input,
	output,
} from "@angular/core";

/** One of the answers of a `Choice`. */
export interface ChoiceOption<T extends string | number> {
	readonly value: T;
	readonly label: string;
}

/**
 * Lets the player pick one of a few answers, side by side in one track. A thumb glides to the
 * chosen one. Native radio inputs do the work, unseen, so the arrow keys and screen readers know it.
 */
@Component({
	selector: "rq-choice",
	template: `
		<fieldset class="group" [disabled]="disabled()">
			<legend class="legend">{{ legend() }}</legend>
			<div
				#track
				class="track"
				[class.two-by-two]="options().length === 4"
				[style.--count]="options().length"
				[style.--at]="at()"
				[style.--col]="at() % 2"
				[style.--row]="row()"
				(keydown)="jump($event, track)"
			>
				@if (at() >= 0) {
					<span class="thumb" aria-hidden="true"></span>
				}
				@for (option of options(); track option.value) {
					<label class="option">
						<input
							type="radio"
							class="radio"
							[name]="name()"
							[value]="option.value"
							[checked]="option.value === value()"
							(change)="valueChange.emit(option.value)"
						/>
						<span class="segment" [class.chosen]="option.value === value()">{{
							option.label
						}}</span>
					</label>
				}
			</div>
		</fieldset>
	`,
	styleUrl: "./choice.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Choice<T extends string | number> {
	/** What is asked. */
	readonly legend = input.required<string>();
	/** Keeps the answers together. Another one for every choice on the page. */
	readonly name = input.required<string>();
	/** All answers. */
	readonly options = input.required<readonly ChoiceOption<T>[]>();
	/** The answer now. */
	readonly value = input.required<T>();
	/** Shows the answer, but another one can't be picked now. */
	readonly disabled = input(false, { transform: booleanAttribute });

	/** Another answer was picked. */
	readonly valueChange = output<T>();

	/** The place of the answer, or -1 when it isn't one of the options. */
	protected readonly at = computed(() =>
		this.options().findIndex((option) => option.value === this.value()),
	);
	/** Its row when the options are two by two. */
	protected readonly row = computed(() => Math.floor(this.at() / 2));

	/** Home and End pick the first and the last answer. Browsers do only the arrow keys. */
	protected jump(event: KeyboardEvent, track: HTMLElement): void {
		const modified = event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
		if (modified || (event.key !== "Home" && event.key !== "End")) {
			return;
		}
		event.preventDefault();
		const radios = [...track.querySelectorAll("input")];
		const target = event.key === "Home" ? radios[0] : radios.at(-1);
		target?.focus();
		// Tells about a change only when it wasn't the answer already.
		target?.click();
	}
}
