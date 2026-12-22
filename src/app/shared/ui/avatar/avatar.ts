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

	protected readonly initial = computed(() => firstGrapheme(this.name().trim()).toUpperCase());
}

/** The first letter as a person sees it, so an emoji that is made of several stays whole. */
function firstGrapheme(text: string): string {
	// Not every browser that Angular supports has it. Then such an emoji loses some of its parts.
	if (typeof Intl.Segmenter !== "function") {
		return [...text][0] ?? "";
	}
	const [first] = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text);
	return first?.segment ?? "";
}
