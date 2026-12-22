import {
	booleanAttribute,
	ChangeDetectionStrategy,
	Component,
	computed,
	input,
} from "@angular/core";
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
			<!-- The length counts as 1, so the line can be drawn without measuring it. -->
			<path [class.draws]="draws()" pathLength="1" [attr.d]="path()" />
		</svg>
	`,
	styles: `
		:host {
			display: inline-flex;
			flex-shrink: 0;
		}

		.draws {
			stroke-dasharray: 1;
			animation: icon-draw var(--t-base) var(--ease);
		}

		@keyframes icon-draw {
			from {
				stroke-dashoffset: 1;
			}
		}

		@media (prefers-reduced-motion: reduce) {
			.draws {
				animation: none;
			}
		}

		:host-context([data-motion="reduced"]) .draws {
			animation: none;
		}
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Icon {
	/** Which icon to draw. */
	readonly name = input.required<IconName>();

	/** Width and height in pixels. */
	readonly size = input(24);

	/** Draws the line from its start when it comes, such as a check mark. */
	readonly draws = input(false, { transform: booleanAttribute });

	protected readonly path = computed(() => ICONS[this.name()]);
}
