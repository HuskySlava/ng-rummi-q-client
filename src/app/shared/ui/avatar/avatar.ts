import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";

/**
 * A round picture of a player: the first letter of the name in the colour of the seat.
 * It is hidden from screen readers, so the name must be next to it. `--avatar-w` sets the size.
 */
@Component({
	selector: "rq-avatar",
	template: `{{ initial() }}`,
	styleUrl: "./avatar.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: "avatar",
		"aria-hidden": "true",
		"[attr.data-seat]": "seat()",
	},
})
export class Avatar {
	/** The name of the player. */
	readonly name = input.required<string>();
	/** The seat, from 0 to 3. */
	readonly seat = input.required<number>();

	/** The first letter, by code point, so an emoji stays whole. */
	protected readonly initial = computed(() => ([...this.name().trim()][0] ?? "").toUpperCase());
}
