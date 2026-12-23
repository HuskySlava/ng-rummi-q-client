import {
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	ElementRef,
	inject,
	input,
	linkedSignal,
	output,
} from "@angular/core";
import type { MeldBadge } from "../../../game/badges";
import type { Table } from "../../../game/draft";
import { type KeyedTable, keyMelds, NO_KEYS } from "../../../game/meld-keys";
import type { TileId } from "../../../game/tiles";
import { RovingFocus } from "../../../shared/a11y/roving-focus";
import { TEXT } from "../../../shared/text";
import { DragService } from "../drag/drag.service";
import { DropZone } from "../drag/drop-zone";
import type { MeldEnd } from "../game-view";
import { type MeldTilePress, TableMeld } from "../table-meld/table-meld";

/**
 * The middle of the game: all melds, and on my turn a place for a new one, which shows while tiles
 * are held or selected.
 */
@Component({
	selector: "app-game-table",
	imports: [DropZone, RovingFocus, TableMeld],
	templateUrl: "./game-table.html",
	styleUrl: "./game-table.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameTable {
	private readonly drag = inject(DragService, { optional: true });

	/** The melds. Empty ones are not shown, but they count for the index of the others. */
	readonly table = input.required<Table>();
	/** Whether it is my turn, so that I can change the table. */
	readonly editable = input(false);
	/** All selected tiles, also those in the rack. */
	readonly selection = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** The tiles that another player just put on the table. */
	readonly played = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** The tiles that another player put on the table and can still take back. */
	readonly placing = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** Whether another player is moving tiles, so that a meld need not be valid yet. */
	readonly arranging = input(false);
	/** What is wrong with a meld, by its index. */
	readonly problems = input<ReadonlyMap<number, string>>(new Map<number, string>());
	/** The badge of each meld, by its index. */
	readonly badges = input<readonly (MeldBadge | null)[]>([]);
	/** The melds that I can split and move as a whole, by their index. */
	readonly movable = input<ReadonlySet<number>>(new Set<number>());
	/** The meld that a hint is about, or `null`. */
	readonly hinted = input<number | null>(null);

	/** A tile was pressed. */
	readonly tilePress = output<MeldTilePress>();
	/** A meld was pressed beside its tiles. */
	readonly meldPress = output<{ readonly meld: number; readonly end: MeldEnd }>();
	/** The gap before the tile at `index` was pressed. */
	readonly gapPress = output<{ readonly meld: number; readonly index: number }>();
	/** A meld should be split before the tile at `index`. */
	readonly split = output<{ readonly meld: number; readonly index: number }>();
	/** The line under a meld was pressed. */
	readonly linePress = output<number>();
	/** The place for a new meld was pressed. */
	readonly newMeld = output<void>();

	protected readonly words = TEXT.table;

	/** Keeps an element for each meld, also when the melds before it go or it gets another index. */
	private readonly keyed = linkedSignal<Table, KeyedTable>({
		source: this.table,
		computation: (table, previous) => keyMelds(previous?.value ?? NO_KEYS, table),
	});
	protected readonly melds = computed(() =>
		this.keyed()
			.melds.map((meld, index) => ({ ...meld, index }))
			.filter((meld) => meld.tiles.length > 0)
			.map((meld, shown) => ({ ...meld, number: shown + 1 })),
	);

	/** Whether there are tiles that could start a new meld. */
	protected readonly offered = computed(
		() =>
			this.selection().size > 0 ||
			(this.drag?.dragged().length ?? 0) > 0 ||
			(this.drag?.carried().length ?? 0) > 0,
	);

	constructor() {
		// The table scrolls when a tile is dragged to its edge.
		const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
		const remove = this.drag?.registerScroller(element);
		if (remove) {
			inject(DestroyRef).onDestroy(remove);
		}
	}
}
