import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/**
 * The name of a player, which other people choose. `<bdi>` keeps its writing direction inside, so it
 * can't reorder what is around it. A name that is too long ends with an ellipsis, by CSS only.
 */
@Component({
	selector: "rq-player-name",
	template: `<bdi>{{ name() }}</bdi>`,
	styleUrl: "./player-name.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerName {
	/** The name, exactly as the server sent it. */
	readonly name = input.required<string>();
}
