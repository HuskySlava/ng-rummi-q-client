import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Tile } from "../../../shared/ui/tile/tile";

/** A few faint tiles that drift slowly behind the page. Only decoration: it takes no input. */
@Component({
	selector: "app-tile-drift",
	imports: [Tile],
	template: `
		@for (id of tiles; track id) {
			<span class="drifter"><rq-tile [tile]="id" size="l" /></span>
		}
	`,
	styleUrl: "./tile-drift.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { "aria-hidden": "true" },
})
export class TileDrift {
	/** Fixed, so the page looks the same on every visit. The stylesheet has a place for each. */
	protected readonly tiles = ["r07a", "b11a", "k03a", "p09a", "j1", "b05a", "r12a"] as const;
}
