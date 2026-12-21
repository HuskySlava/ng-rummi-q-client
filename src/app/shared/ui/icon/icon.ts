import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { IconName, ICONS } from "./icons";

/**
 * Draws one icon in the colour of the text around it.
 * It is hidden from screen readers, so the button or label next to it must have words.
 */
@Component({
	selector: "rq-icon",
	template: `
		<svg
			viewBox="0 0 24 24"
			aria-hidden="true"
			fill="none"
			stroke="currentColor"
			stroke-width="1.75"
			stroke-linecap="round"
			stroke-linejoin="round"
			[attr.width]="size()"
			[attr.height]="size()"
		>
			<path [attr.d]="path()" />
		</svg>
	`,
	styles: `
		:host {
			display: inline-flex;
			flex-shrink: 0;
		}
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Icon {
	/** Which icon to draw. */
	readonly name = input.required<IconName>();

	/** Width and height in pixels. */
	readonly size = input(24);

	protected readonly path = computed(() => ICONS[this.name()]);
}
