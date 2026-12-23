import { computed, DestroyRef, Directive, ElementRef, inject, input } from "@angular/core";
import { DragService, type DropZoneSpec } from "./drag.service";

/**
 * A place where dragged tiles can go: a meld, a gap in a list, the place for a new meld or the
 * rack. The `DragService` decides how far around it a drop counts. It also tells a list where to
 * show the gap. Without a `DragService` it does nothing.
 */
@Directive({
	selector: "[rqDropZone]",
	exportAs: "rqDropZone",
	host: { "[class.rq-drop-active]": "active()" },
})
export class DropZone {
	private readonly drag = inject(DragService, { optional: true });

	/** What this place is. */
	readonly rqDropZone = input.required<DropZoneSpec>();

	/** Whether the tiles would land here now. */
	readonly active = computed(() => {
		const zone = this.rqDropZone();
		const target = this.drag?.target() ?? null;
		if (target === null || target.kind !== zone.kind) {
			return false;
		}
		if (target.kind === "newMeld" || zone.kind === "newMeld") {
			return true;
		}
		const sameMeld =
			target.kind !== "meld" || zone.kind !== "meld" || target.meld === zone.meld;
		return sameMeld && (zone.index === undefined || zone.index === target.index);
	});

	/** The gap where the tiles would land, or `null`. */
	readonly index = computed(() => {
		const target = this.drag?.target() ?? null;
		return this.active() && target !== null && target.kind !== "newMeld" ? target.index : null;
	});

	constructor() {
		const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
		const remove = this.drag?.registerZone({ element, spec: this.rqDropZone });
		if (remove) {
			inject(DestroyRef).onDestroy(remove);
		}
	}

	/** Which way the tile at `index` makes room: -1 to the left, 1 to the right, 0 not at all. */
	slide(index: number): -1 | 0 | 1 {
		const gap = this.index();
		const row = this.drag?.row() ?? null;
		if (gap === null || row === null || index < row.start || index >= row.end) {
			return 0;
		}
		return index < gap ? -1 : 1;
	}

	/** Whether the insertion line is before the tile at `index`. */
	lineBefore(index: number): boolean {
		return this.index() === index && this.slide(index) === 1;
	}

	/** Whether the insertion line is after the tile at `index`: only at the end of a row. */
	lineAfter(index: number): boolean {
		return this.index() === index + 1 && index + 1 === this.drag?.row()?.end;
	}
}
