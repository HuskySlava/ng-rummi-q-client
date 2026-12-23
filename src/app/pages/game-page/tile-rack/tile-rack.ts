import { NgTemplateOutlet } from "@angular/common";
import {
	afterNextRender,
	afterRenderEffect,
	ChangeDetectionStrategy,
	ChangeDetectorRef,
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
import { rackColumns, rackRows, TILE_MIN } from "../../../shared/layout/tile-width";
import { SettingsService } from "../../../shared/services/settings.service";
import { TEXT } from "../../../shared/text";
import { DropZone } from "../drag/drop-zone";
import type { MeldEnd } from "../game-view";
import { TileButton } from "../tile-button/tile-button";
import { TileGap } from "../tile-gap/tile-gap";

interface RackTile {
	readonly id: TileId;
	/** Its place in the whole rack, from 0. */
	readonly index: number;
	/** The row that it is in, from 0. */
	readonly row: number;
	/** The tile before it, also when that is in the row above. */
	readonly previous: TileId | null;
	/** What the gap before it is called. */
	readonly gapLabel: string;
	/** Whether a run or a group ends before it, and after it. */
	readonly afterBreak: boolean;
	readonly beforeBreak: boolean;
}

/** What the rows depend on, in px. */
interface Space {
	/** The width that the tiles can use. */
	readonly width: number;
	/** The largest tile for this screen and this setting. */
	readonly maxTile: number;
}

/**
 * My tiles, in one row when they fit. Otherwise in even rows: two, or up to three on an upright
 * screen. The tiles get smaller to fit, and then the rack scrolls sideways. Only the order can
 * change here: the parent keeps it. It always has the height of two rows, but not inside of an
 * element with the class `buttons-below`.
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
	private readonly settings = inject(SettingsService);
	private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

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
	/** As wide as the rack without its padding. */
	private readonly content = viewChild.required<ElementRef<HTMLElement>>("content");

	protected readonly words = TEXT.table;
	protected readonly name = computed(() => rackName(this.tiles().length));
	protected readonly showGaps = computed(() => this.selection().size > 0);
	protected readonly last = computed(() => this.tiles().at(-1) ?? null);

	/** Measured after a render. Until then the tiles are in as many rows as there may be. */
	private readonly space = signal<Space>(
		{ width: 0, maxTile: 0 },
		{ equal: (a, b) => a.width === b.width && a.maxTile === b.maxTile },
	);
	/** How many tiles each row has. */
	protected readonly rows = computed(() => {
		const { width, maxTile } = this.space();
		const most = this.layout.orientation() === "landscape" ? 2 : 3;
		return rackRows(this.tiles().length, width, most, maxTile);
	});

	protected readonly rack = computed((): RackTile[] => {
		const breaks = this.breaks();
		const rowOf = this.rows().flatMap((length, row) => Array.from({ length }, () => row));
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
				row: rowOf[index],
				previous,
				gapLabel,
				afterBreak: previous !== null && breaks.has(id),
				beforeBreak: next !== undefined && breaks.has(next),
			};
		});
	});

	/** How many tiles must fit in a row. */
	protected readonly columns = computed(() =>
		rackColumns(this.tiles().length, Math.max(1, this.rows().length)),
	);
	/** The most breaks that one of the rows has. */
	protected readonly breaksInRow = computed(() => {
		const breaks = this.rack().filter((tile) => tile.beforeBreak);
		const counts = this.rows().map(
			(_, row) => breaks.filter((tile) => tile.row === row).length,
		);
		return Math.max(0, ...counts);
	});

	/** Changes with the size of the window. */
	protected readonly resized = signal({});
	/** The rows are wider than the rack, so a finger on a tile must be able to scroll them. */
	protected readonly scrolls = signal(false);

	constructor() {
		const changes = inject(ChangeDetectorRef);
		// Before `MotionService` measures in `mixedReadWrite`, or the deal would fly to other places.
		afterNextRender({
			earlyRead: () => this.measure(),
			write: (space) => {
				this.space.set(space);
				changes.detectChanges();
			},
		});
		afterRenderEffect({
			read: () => {
				this.tiles();
				this.columns();
				this.breaksInRow();
				this.resized();
				this.layout.orientation();
				this.settings.tileSize();
				this.space.set(this.measure());
				this.scrolls.set(this.element.scrollWidth > this.element.clientWidth);
			},
		});
	}

	private measure(): Space {
		const maxTile = getComputedStyle(this.element).getPropertyValue("--tile-max");
		return {
			width: this.content().nativeElement.clientWidth,
			maxTile: parseFloat(maxTile) || TILE_MIN,
		};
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
