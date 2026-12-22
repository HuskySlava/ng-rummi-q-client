import { computed, Directive, effect, ElementRef, inject, input } from "@angular/core";
import type { TileId } from "../../../game/tiles";
import { DRAGGABLE_CLASS, DragService } from "./drag.service";

/**
 * Lets a tile be dragged. The element itself never moves, so it can be measured: what it shows
 * must be in an element with the class `rq-drag-body`. Without a `DragService` it does nothing.
 */
@Directive({
	selector: "[rqDraggable]",
	host: {
		class: DRAGGABLE_CLASS,
		"[class.rq-ghost]": "ghost()",
		"[class.rq-nudge]": "nudged()",
		"[class.rq-carried]": "carried()",
		"(pointerdown)": "press($event)",
	},
})
export class Draggable {
	private readonly drag = inject(DragService, { optional: true });
	private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

	/** The tile. */
	readonly rqDraggable = input.required<TileId>();

	/** The tile is in the air, and this is what stays behind. */
	protected readonly ghost = computed(
		() => this.drag?.dragged().includes(this.rqDraggable()) ?? false,
	);
	protected readonly nudged = computed(() => this.drag?.nudged() === this.rqDraggable());
	/** The keyboard holds the tile. */
	protected readonly carried = computed(
		() => this.drag?.carried().includes(this.rqDraggable()) ?? false,
	);

	constructor() {
		effect((onCleanup) => {
			const remove = this.drag?.registerTile(this.rqDraggable(), this.element);
			if (remove) {
				onCleanup(remove);
			}
		});
	}

	protected press(event: PointerEvent): void {
		this.drag?.press(this.rqDraggable(), this.element, event);
	}
}
