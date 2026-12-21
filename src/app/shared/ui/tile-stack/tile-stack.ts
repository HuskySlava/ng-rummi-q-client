import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { Tile } from "../tile/tile";

const MAX_FAN = 3;

/** A small fan of face-down tiles with a count, for the pool and for other players. */
@Component({
	selector: "rq-tile-stack",
	imports: [Tile],
	templateUrl: "./tile-stack.html",
	styleUrl: "./tile-stack.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		role: "img",
		"[attr.aria-label]": "label()",
	},
})
export class TileStack {
	/** How many tiles there are. The fan shows three at most. */
	readonly count = input.required<number>();

	protected readonly label = computed(() =>
		this.count() === 1 ? "1 hidden tile" : `${this.count()} hidden tiles`,
	);

	/** One entry per tile in the fan: how many steps it is turned from upright. */
	protected readonly turns = computed(() => {
		const length = Math.min(this.count(), MAX_FAN);
		return Array.from({ length }, (_, index) => index - (length - 1) / 2);
	});
}
