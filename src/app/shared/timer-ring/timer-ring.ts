import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/**
 * A ring that drains with the time of a turn. It lies around its parent, which needs a position, and
 * changes no sizes. A screen reader doesn't hear of it.
 */
@Component({
	selector: "rq-timer-ring",
	template: `
		<svg aria-hidden="true" focusable="false">
			<rect class="track" />
			<rect
				class="left"
				pathLength="1"
				stroke-dasharray="1 1"
				[attr.stroke-dashoffset]="1 - fraction()"
			/>
		</svg>
	`,
	styleUrl: "./timer-ring.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { "[class.bad]": "urgent()", "[class.button]": "shape() === 'button'" },
})
export class TimerRing {
	/** How much is left, from 1 to 0. */
	readonly fraction = input.required<number>();
	/** Whether the time is almost over. */
	readonly urgent = input(false);
	/** What the ring is around. */
	readonly shape = input<"circle" | "button">("circle");
}
