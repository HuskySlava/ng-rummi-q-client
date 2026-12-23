import {
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	computed,
	DOCUMENT,
	effect,
	ElementRef,
	inject,
	input,
	linkedSignal,
	output,
	viewChild,
} from "@angular/core";
import type { MeldBadge as Badge } from "../../../game/badges";
import { seams as seamsOf } from "../../../game/melds";
import { meldName, openMeldName, tileName } from "../../../game/spoken";
import type { TileId } from "../../../game/tiles";
import { TEXT } from "../../../shared/text";
import { Tile, type TileState } from "../../../shared/ui/tile/tile";
import { DragService } from "../drag/drag.service";
import { Draggable } from "../drag/draggable";
import { DropZone } from "../drag/drop-zone";
import { clickedHalf, type MeldEnd, nearerEnd } from "../game-view";
import { MeldBadge } from "../meld-badge/meld-badge";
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
	imports: [Draggable, DropZone, MeldBadge, Tile, TileButton, TileGap],
	templateUrl: "./table-meld.html",
	styleUrl: "./table-meld.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableMeld {
	private readonly document = inject(DOCUMENT);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	protected readonly drag = inject(DragService, { optional: true });

	/** The tiles in order. */
	readonly tiles = input.required<readonly TileId[]>();
	/** The number of the meld on the table, from 0. */
	readonly index = input.required<number>();
	/** The spoken number of the meld, from 1. Emptied melds don't count for it. */
	readonly number = input.required<number>();
	/** Why the meld is not valid, or `null`. */
	readonly problem = input<string | null>(null);
	/** What the badge says, or `null` for none. */
	readonly badge = input<Badge | null>(null);
	/** Whether I can change the meld. */
	readonly editable = input(false);
	/** Whether I can also split the meld and move it as a whole. */
	readonly movable = input(false);
	/** Whether a hint is about this meld. */
	readonly hinted = input(false);
	/** All selected tiles, here and elsewhere. */
	readonly selection = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** The tiles that another player just put on the table. */
	readonly played = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** The tiles that another player put on the table and can still take back. */
	readonly placing = input<ReadonlySet<TileId>>(new Set<TileId>());
	/** Whether another player is moving tiles, so that the meld need not be valid yet. */
	readonly arranging = input(false);

	/** A tile was pressed. */
	readonly tilePress = output<MeldTilePress>();
	/** The meld was pressed beside its tiles. */
	readonly meldPress = output<MeldEnd>();
	/** The gap before the tile with this index was pressed. */
	readonly gapPress = output<number>();
	/** The meld should be split before the tile with this index. */
	readonly split = output<number>();
	/** The line under the meld was pressed, which stands for the whole meld. */
	readonly linePress = output<void>();

	protected readonly name = computed(() =>
		this.arranging()
			? openMeldName(this.tiles(), this.number())
			: meldName(this.tiles(), this.number()),
	);
	protected readonly tileName = tileName;
	protected readonly words = TEXT.table;
	protected readonly problemId = computed(() => `meld-problem-${this.index()}`);
	protected readonly showGaps = computed(() => this.editable() && this.selection().size > 0);

	/** Whether the meld could have seams: then each row of it has a line of its own. */
	protected readonly long = computed(() => seamsOf(this.tiles()).length > 0);
	/** The places with a grip that splits the meld, by the index of the tile after them. */
	protected readonly seams = computed((): readonly number[] => {
		const held = (this.drag?.dragged().length ?? 0) + (this.drag?.carried().length ?? 0) > 0;
		const free = this.movable() && this.selection().size === 0 && !held;
		return free ? seamsOf(this.tiles()) : [];
	});
	/** The seam that is pointed at or has the focus, or `null`. */
	protected readonly previewAt = linkedSignal<unknown, number | null>({
		source: () => [this.tiles(), this.seams()],
		computation: () => null,
	});

	private readonly splitButton = viewChild<ElementRef<HTMLElement>>("splitButton");
	/** Where "Split here" is, or `null`. Any change of the table and any drag closes it. */
	protected readonly splitAt = linkedSignal<unknown, number | null>({
		source: () => [this.tiles(), this.movable(), this.drag?.target()],
		computation: () => null,
	});

	constructor() {
		afterRenderEffect(() => this.splitButton()?.nativeElement.focus({ preventScroll: true }));
		// A press or a focus anywhere else closes "Split here".
		effect((onCleanup) => {
			if (this.splitAt() === null) {
				return;
			}
			const leave = (event: Event) => {
				const button = this.splitButton()?.nativeElement;
				if (!(event.target instanceof Node && button?.contains(event.target))) {
					this.splitAt.set(null);
				}
			};
			const types = ["pointerdown", "focusin"];
			types.forEach((type) => this.document.addEventListener(type, leave, { capture: true }));
			onCleanup(() =>
				types.forEach((type) =>
					this.document.removeEventListener(type, leave, { capture: true }),
				),
			);
		});
	}

	/** How a tile looks that I can't move now. */
	protected stillState(tile: TileId): TileState {
		if (this.played().has(tile)) {
			return "played";
		}
		return this.placing().has(tile) ? "placing" : "rest";
	}

	protected gapLabel(index: number): string {
		const tiles = this.tiles();
		return TEXT.table.insertBetween(tileName(tiles[index - 1]), tileName(tiles[index]));
	}

	protected seamLabel(index: number): string {
		const tiles = this.tiles();
		return TEXT.table.splitBetween(tileName(tiles[index - 1]), tileName(tiles[index]));
	}

	/** Which way a tile makes room: for the preview of a split, or else for the dragged tiles. */
	protected slide(index: number, zone: DropZone): -1 | 0 | 1 {
		const seam = this.previewAt();
		if (seam === null) {
			return zone.slide(index);
		}
		return index < seam ? -1 : 1;
	}

	/** Another seam can have the preview by now, and keeps it. */
	protected endPreview(index: number): void {
		this.previewAt.update((at) => (at === index ? null : at));
	}

	/** The second click of a double-click can land on another grip, and means nothing there. */
	protected pressSeam(index: number, event: MouseEvent): void {
		if (event.detail <= 1) {
			this.split.emit(index);
		}
	}

	/** The line under a row takes hold of the whole meld, as the button in the last row does. */
	protected pullPiece(piece: HTMLElement, event: PointerEvent): void {
		if (this.movable()) {
			this.drag?.pressMeld(this.index(), this.tiles(), piece, event);
		}
	}

	protected pressPiece(event: Event): void {
		if (this.movable()) {
			// Or it would also be a press beside the tiles.
			event.stopPropagation();
			this.linePress.emit();
		}
	}

	protected pressTile(id: TileId, index: number, { extend, half }: TilePress): void {
		this.tilePress.emit({ id, extend, end: nearerEnd(index, this.tiles().length, half) });
	}

	/** A click on an idle gap, or a shift-click on any, is meant for the tile below it. */
	protected pressUnder(index: number, side: MeldEnd, extend: boolean): void {
		const id = this.tiles()[side === "start" ? index - 1 : index];
		this.tilePress.emit({ id, extend, end: "end" });
	}

	/** Shift and Enter on a tile offer to split before it. The first tile has only the gap after. */
	protected offerSplit(index: number, event: Event): void {
		// With a tile picked up, the same keys drop it.
		if (!event.defaultPrevented && this.movable() && this.tiles().length > 1) {
			// Or the tile would also be pressed.
			event.preventDefault();
			this.splitAt.set(Math.max(index, 1));
		}
	}

	protected splitHere(index: number): void {
		this.splitAt.set(null);
		this.split.emit(index);
	}

	protected cancelSplit(index: number, event: Event): void {
		// Escape does only this, and doesn't also clear the selection.
		event.preventDefault();
		this.splitAt.set(null);
		this.host.nativeElement
			.querySelector<HTMLElement>(`[data-tile="${this.tiles()[index]}"]`)
			?.focus({ preventScroll: true });
	}

	/** Only for a pointer beside the tiles: with the keyboard, the tiles do the same. */
	protected pressBeside(event: MouseEvent, meld: HTMLElement): void {
		const onButton = event.target instanceof Element && event.target.closest("button");
		if (this.editable() && !onButton) {
			this.meldPress.emit(clickedHalf(event, meld));
		}
	}
}
