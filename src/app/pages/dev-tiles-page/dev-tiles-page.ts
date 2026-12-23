import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ALL_TILE_IDS } from "../../shared/models/tile";
import { TileStack } from "../../shared/ui/tile-stack/tile-stack";
import { Tile, TileSize, TileState } from "../../shared/ui/tile/tile";

/** For developers, at `/dev/tiles`: every tile in every size, state and theme, to check by eye. */
@Component({
	selector: "app-dev-tiles-page",
	imports: [Tile, TileStack],
	templateUrl: "./dev-tiles-page.html",
	styleUrl: "./dev-tiles-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DevTilesPage {
	protected readonly tiles = ALL_TILE_IDS;
	protected readonly themes = [
		{ id: "light", name: "Light" },
		{ id: "dark", name: "Dark" },
	] as const;
	protected readonly sizes: readonly { id: TileSize; name: string }[] = [
		{ id: "s", name: "Small" },
		{ id: "m", name: "Medium" },
		{ id: "l", name: "Large" },
	];
	protected readonly states: readonly TileState[] = [
		"rest",
		"selected",
		"invalid",
		"played",
		"placing",
	];
	protected readonly counts = [0, 1, 2, 14] as const;
	protected readonly sample = "r07a";
}
