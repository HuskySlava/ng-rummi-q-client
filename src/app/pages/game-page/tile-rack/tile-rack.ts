import { NgTemplateOutlet } from "@angular/common";
import {
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	computed,
	ElementRef,
	inject,
	input,
	output,
	signal,
	viewChild,
} from "@angular/core";
import { rackName, tileName } from "../../../game/spoken";
import type { TileId } from "../../../game/tiles";
import { RovingFocus } from "../../../shared/a11y/roving-focus";
import { LayoutService } from "../../../shared/layout/layout.service";
import { rackColumns } from "../../../shared/layout/tile-width";
import { TEXT } from "../../../shared/text";
import { DropZone } from "../drag/drop-zone";
import type { MeldEnd } from "../game-view";
import { TileButton } from "../tile-button/tile-button";
import { TileGap } from "../tile-gap/tile-gap";

interface RackTile {
	readonly id: TileId;
	/** Its place in the whole rack, from 0. */
	readonly index: number;
	/** The tile before it, also when that is in the row above. */
	readonly previous: TileId | null;
	/** What the gap before it is called. */
	readonly gapLabel: string;
	/** Whether a run or a group ends before it, and after it. */
	readonly afterBreak: boolean;
	readonly beforeBreak: boolean;
}

/**
 * My tiles, in two rows, or three on an upright screen. The tiles get smaller to fit, and then the
 * rack scrolls sideways. Only the order can change here: the parent keeps it.
 */
@Component({
	selector: "app-tile-rack",
	imports: [DropZone, NgTemplateOutlet, RovingFocus, TileButton, TileGap],
	templateUrl: "./tile-rack.html",
	styleUrl: "./tile-rack.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		"[class.rq-rack-scrolls]": "scrolls()",
		"(click)": "pressBeside($event)",
		"(window:resize)": "resized.set({})",
	},
})
export class TileRack {
	private readonly layout = inject(LayoutService);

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

	private readonly roving = viewChild.required(RovingFocus);

	protected readonly words = TEXT.table;
	protected readonly name = computed(() => rackName(this.tiles().length));
	protected readonly showGaps = computed(() => this.selection().size > 0);
	protected readonly last = computed(() => this.tiles().at(-1) ?? null);

	protected readonly rack = computed((): RackTile[] => {
		const breaks = this.breaks();
		return this.tiles().map((id, index, tiles): RackTile => {
			const previous = tiles[index - 1] ?? null;
			const next = tiles[index + 1];
			const gapLabel =
				previous === null
					? TEXT.table.rackStart
					: TEXT.table.insertBetween(tileName(previous), tileName(id));
			return {
				id,
				index,
				previous,
				gapLabel,
				afterBreak: previous !== null && breaks.has(id),
				beforeBreak: next !== undefined && breaks.has(next),
			};
		});
	});

	/** How many tiles must fit in a row. */
	protected readonly columns = computed(() =>
		rackColumns(this.tiles().length, this.layout.orientation() === "landscape" ? 2 : 3),
	);
	/** The most breaks that so many tiles in a row can have, wherever the row begins. */
	protected readonly breaksInRow = computed(() => {
		const rack = this.rack();
		const columns = this.columns();
		const counts = rack.map(
			(_, start) =>
				rack.slice(start, start + columns).filter((tile) => tile.beforeBreak).length,
		);
		return Math.max(0, ...counts);
	});

	/** Changes with the size of the window. */
	protected readonly resized = signal({});
	/** The rows are wider than the rack, so a finger on a tile must be able to scroll them. */
	protected readonly scrolls = signal(false);

	constructor() {
		const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
		afterRenderEffect({
			read: () => {
				this.columns();
				this.breaksInRow();
				this.resized();
				this.scrolls.set(element.scrollWidth > element.clientWidth);
			},
		});
	}

	/** Focuses the tile that had the focus last, or the rack itself when it is empty. */
	focusTile(): void {
		this.roving().focus();
	}

	/** A shift-click on a gap is meant for the tile below it. */
	protected extend(side: MeldEnd, previous: TileId | null, next: TileId | null): void {
		const id = side === "start" ? previous : next;
		if (id !== null) {
			this.tilePress.emit({ id, extend: true });
		}
	}

	/** Only for a pointer on the empty space: for others, the last gap does the same. */
	protected pressBeside(event: MouseEvent): void {
		if (!(event.target instanceof Element && event.target.closest("button"))) {
			this.rackPress.emit(null);
		}
	}
}
