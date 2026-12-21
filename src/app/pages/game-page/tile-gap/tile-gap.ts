import { ChangeDetectionStrategy, Component, inject, input, output } from "@angular/core";
import type { TileId } from "../../../game/tiles";
import { LongPress } from "../../../shared/long-press";
import { DragService } from "../drag/drag.service";
import { clickedHalf, type MeldEnd } from "../game-view";

/**
 * A place between two tiles where the selected ones can go. It lies over the edges of both, so
 * nothing moves when it comes. The parent of this element must have a position.
 */
@Component({
	selector: "app-tile-gap",
	imports: [LongPress],
	template: `
		<button
			#button
			type="button"
			class="button"
			rqLongPress
			[attr.aria-label]="label()"
			(pointerdown)="drag?.pressThrough(tiles(), button, $event)"
			(click)="press($event, button)"
			(longPress)="extend.emit(half($event, button))"
		></button>
	`,
	styleUrl: "./tile-gap.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TileGap {
	/** The spoken name, such as "Insert between red 7 and red 8". */
	readonly label = input.required<string>();
	/** The tiles beside the gap. It lies over their edges, so they can also be dragged from here. */
	readonly tiles = input<readonly (TileId | null)[]>([]);

	/** The selected tiles should go here. */
	readonly insert = output<void>();
	/**
	 * A shift-click or a long press, which is meant for the tile under this gap: the one before it
	 * for `start`, the one after it for `end`.
	 */
	readonly extend = output<MeldEnd>();

	protected readonly drag = inject(DragService, { optional: true });
	protected readonly half = clickedHalf;

	protected press(event: MouseEvent, button: HTMLElement): void {
		// A key can't aim at the tile below, so shift means nothing there.
		if (event.shiftKey && event.detail > 0) {
			this.extend.emit(clickedHalf(event, button));
		} else {
			this.insert.emit();
		}
	}
}
