import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import type { Table } from "../../../game/draft";
import type { TileId } from "../../../game/tiles";
import type { MeldEnd } from "../game-view";
import { type MeldTilePress, TableMeld } from "../table-meld/table-meld";

/** The middle of the game: all melds, and on my turn a place for a new one. */
@Component({
	selector: "app-game-table",
	imports: [TableMeld],
	templateUrl: "./game-table.html",
	styleUrl: "./game-table.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameTable {
	/** The melds. Empty ones are not shown, but they count for the index of the others. */
	readonly table = input.required<Table>();
	/** Whether it is my turn, so that I can change the table. */
	readonly editable = input(false);
	/** All selected tiles, also those in the rack. */
	readonly selection = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** The tiles that I put on the table in this turn. */
	readonly played = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** What is wrong with a meld, by its index. */
	readonly problems = input<ReadonlyMap<number, string>>(new Map<number, string>());

	/** A tile was pressed. */
	readonly tilePress = output<MeldTilePress>();
	/** A meld was pressed beside its tiles. */
	readonly meldPress = output<{ readonly meld: number; readonly end: MeldEnd }>();
	/** The gap before the tile at `index` was pressed. */
	readonly gapPress = output<{ readonly meld: number; readonly index: number }>();
	/** The place for a new meld was pressed. */
	readonly newMeld = output<void>();

	protected readonly melds = computed(() =>
		this.table()
			.map((tiles, index) => ({ tiles, index }))
			.filter((meld) => meld.tiles.length > 0),
	);
}
