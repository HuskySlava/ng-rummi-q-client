import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import type { TurnTime } from "../../../shared/time/turn-timer";

/**
 * The time that is left in my turn, as a line on top of the shelf that shrinks to nothing. It lies
 * at the top of its parent, which needs a position. A screen reader doesn't hear of it.
 */
@Component({
	selector: "app-turn-line",
	template: `
		<div
			class="left"
			[class.urgent]="time().urgent"
			[style.transform]="'scaleX(' + time().fraction + ')'"
		></div>
	`,
	styleUrl: "./turn-line.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { "aria-hidden": "true" },
})
export class TurnLine {
	/** What is left of my turn. */
	readonly time = input.required<TurnTime>();
}
