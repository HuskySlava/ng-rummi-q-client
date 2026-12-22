import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { tileNumber } from "../../game/tiles";
import { Tile } from "../ui/tile/tile";
import type { HowCard } from "./how-cards";

/**
 * The live picture on a card of "How to play", made of real tiles. It loops, and holds still as the
 * finished picture under reduced motion. The text of the card says the same, so it is hidden from
 * screen readers.
 */
@Component({
	selector: "rq-how-illustration",
	imports: [Tile],
	template: `
		@for (meld of card().melds; track $index) {
			<div class="meld">
				<div class="tiles">
					@for (tile of meld.tiles; track tile.id) {
						<span [class]="'tile ' + tile.move" [style.--n]="$index">
							<rq-tile size="s" [tile]="tile.id" />
						</span>
					}
				</div>
				@if (meld.caption) {
					<p class="caption">{{ meld.caption }}</p>
				}
			</div>
		}
		@if (card().meter) {
			<div class="meter">
				<span class="track"><span class="fill"></span></span>
				<span class="points">
					@for (sum of sums(); track $index) {
						<span [class]="'sum sum-' + ($index + 1)">{{ sum }}</span>
					}
				</span>
			</div>
		}
	`,
	styleUrl: "./how-illustration.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { "aria-hidden": "true" },
})
export class HowIllustration {
	/** The card to draw. */
	readonly card = input.required<HowCard>();

	/** What the tiles are worth together after each one. */
	protected readonly sums = computed(() => {
		let sum = 0;
		const tiles = this.card().melds.flatMap((meld) => meld.tiles);
		return tiles.map((tile) => (sum += tileNumber(tile.id)));
	});
}
