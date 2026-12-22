import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";

/** One of the answers of a `Choice`. */
export interface ChoiceOption<T extends string> {
	readonly value: T;
	readonly label: string;
}

/** Lets the player pick one of a few answers. Native radio buttons, so the arrow keys work. */
@Component({
	selector: "rq-choice",
	template: `
		<fieldset class="group">
			<legend class="legend">{{ legend() }}</legend>
			<div class="options">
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
						{{ option.label }}
					</label>
				}
			</div>
		</fieldset>
	`,
	styleUrl: "./choice.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Choice<T extends string> {
	/** What is asked. */
	readonly legend = input.required<string>();
	/** Keeps the radio buttons together. Another one for every choice on the page. */
	readonly name = input.required<string>();
	/** All answers. */
	readonly options = input.required<readonly ChoiceOption<T>[]>();
	/** The answer now. */
	readonly value = input.required<T>();

	/** Another answer was picked. */
	readonly valueChange = output<T>();
}
