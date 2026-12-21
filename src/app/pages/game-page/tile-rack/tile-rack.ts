import { ChangeDetectionStrategy, Component, computed, inject, input, output } from "@angular/core";
import type { TileId } from "../../../game/tiles";
import { tileName } from "../../../shared/models/tile";
import { DropZone } from "../drag/drop-zone";
import type { MeldEnd } from "../game-view";
import { TileButton } from "../tile-button/tile-button";
import { TileGap } from "../tile-gap/tile-gap";

/** Half of the first 14 tiles: with fewer, the rows don't change while I play. */
const MIN_ROW = 7;

interface RackTile {
	readonly id: TileId;
	/** Its place in the whole rack, from 0. */
	readonly index: number;
	/** The tile before it, also when that is in the row above. */
	readonly previous: TileId | null;
	/** What the gap before it is called. */
	readonly gapLabel: string;
}

/** My tiles, in two rows. Only the order can change here: the parent keeps it. */
@Component({
	selector: "app-tile-rack",
	imports: [DropZone, TileButton, TileGap],
	templateUrl: "./tile-rack.html",
	styleUrl: "./tile-rack.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { "(click)": "pressBeside($event)" },
})
export class TileRack {
	/** The tiles in order. */
	readonly tiles = input.required<readonly TileId[]>();
	/** All selected tiles, also those on the table. */
	readonly selection = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** The tiles with a small gap before them, which shows where a run or a group ends. */
	readonly breaks = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** The tiles that a hint suggests. */
	readonly hinted = input<ReadonlySet<TileId>>(new Set<TileId>());

	/** A tile was pressed. */
	readonly tilePress = output<{ readonly id: TileId; readonly extend: boolean }>();
	/** A gap was pressed. Gives the tile after it, or `null` for the end and for the empty space. */
	readonly rackPress = output<TileId | null>();

	/** The parent makes the rack a drop zone. It is this element, because the rows can be wider. */
	protected readonly zone = inject(DropZone, { self: true, optional: true });

	protected readonly showGaps = computed(() => this.selection().size > 0);
	protected readonly last = computed(() => this.tiles().at(-1) ?? null);

	protected readonly rows = computed((): RackTile[][] => {
		const all = this.tiles().map((id, index, tiles): RackTile => {
			const previous = tiles[index - 1] ?? null;
			const gapLabel =
				previous === null
					? "Put at the start of the rack"
					: `Insert between ${tileName(previous)} and ${tileName(id)}`;
			return { id, index, previous, gapLabel };
		});
		const length = Math.max(MIN_ROW, Math.ceil(all.length / 2));
		return [all.slice(0, length), all.slice(length)];
	});

	/** A shift-click on a gap is meant for the tile below it. */
	protected extend(side: MeldEnd, previous: TileId | null, next: TileId | null): void {
		const id = side === "start" ? previous : next;
		if (id !== null) {
			this.tilePress.emit({ id, extend: true });
		}
	}

	/** Only for a pointer on the empty space: with the keyboard, the last gap does the same. */
	protected pressBeside(event: MouseEvent): void {
		if (!(event.target instanceof Element && event.target.closest("button"))) {
			this.rackPress.emit(null);
		}
	}
}
