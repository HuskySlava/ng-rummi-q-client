import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import type { TileId } from "../../../game/tiles";
import { tileName } from "../../../shared/models/tile";
import { Tile } from "../../../shared/ui/tile/tile";
import { Draggable } from "../drag/draggable";
import { DropZone } from "../drag/drop-zone";
import { clickedHalf, type MeldEnd, nearerEnd } from "../game-view";
import { TileButton, type TilePress } from "../tile-button/tile-button";
import { TileGap } from "../tile-gap/tile-gap";

/** A press on a tile of a meld. `end` is the end of the meld that is nearer. */
export interface MeldTilePress {
	readonly id: TileId;
	readonly extend: boolean;
	readonly end: MeldEnd;
}

/** One meld on the table, with what is wrong with it. */
@Component({
	selector: "app-table-meld",
	imports: [Draggable, DropZone, Tile, TileButton, TileGap],
	templateUrl: "./table-meld.html",
	styleUrl: "./table-meld.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableMeld {
	/** The tiles in order. */
	readonly tiles = input.required<readonly TileId[]>();
	/** The number of the meld on the table, from 0. */
	readonly index = input.required<number>();
	/** Why the meld is not valid, or `null`. */
	readonly problem = input<string | null>(null);
	/** Whether I can change the meld. */
	readonly editable = input(false);
	/** All selected tiles, here and elsewhere. */
	readonly selection = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** The tiles that another player just put on the table. */
	readonly played = input<ReadonlySet<TileId>>(new Set<TileId>());

	/** A tile was pressed. */
	readonly tilePress = output<MeldTilePress>();
	/** The meld was pressed beside its tiles. */
	readonly meldPress = output<MeldEnd>();
	/** The gap before the tile with this index was pressed. */
	readonly gapPress = output<number>();

	protected readonly problemId = computed(() => `meld-problem-${this.index()}`);
	protected readonly showGaps = computed(() => this.editable() && this.selection().size > 0);

	protected gapLabel(index: number): string {
		const tiles = this.tiles();
		return `Insert between ${tileName(tiles[index - 1])} and ${tileName(tiles[index])}`;
	}

	protected pressTile(id: TileId, index: number, { extend, half }: TilePress): void {
		this.tilePress.emit({ id, extend, end: nearerEnd(index, this.tiles().length, half) });
	}

	/** A shift-click on a gap is meant for the tile below it. */
	protected extendAt(index: number, side: MeldEnd): void {
		const id = this.tiles()[side === "start" ? index - 1 : index];
		this.tilePress.emit({ id, extend: true, end: "end" });
	}

	/** Only for a pointer beside the tiles: with the keyboard, the tiles do the same. */
	protected pressBeside(event: MouseEvent, meld: HTMLElement): void {
		const onButton = event.target instanceof Element && event.target.closest("button");
		if (this.editable() && !onButton) {
			this.meldPress.emit(clickedHalf(event, meld));
		}
	}
}
