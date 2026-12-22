import { ChangeDetectionStrategy, Component, inject, input, output } from "@angular/core";
import type { TileId } from "../../../game/tiles";
import { LongPress } from "../../../shared/long-press";
import { DragService } from "../drag/drag.service";
import { clickedHalf, type MeldEnd } from "../game-view";

/**
 * A place between two tiles where the selected ones can go. It lies over the edges of both, so
 * nothing moves when it comes. The parent of this element must have a position. It is no stop for
 * Tab: with the keyboard, tiles are picked up and dropped by `KeyboardPlay`.
 *
 * While it is `idle` it can't be seen, and a press is one on the tile below. It is there for a
 * double-click, which splits a meld, and for a long press.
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
			[class.idle]="idle()"
			[attr.aria-label]="idle() ? null : label()"
			[attr.aria-hidden]="idle() ? 'true' : null"
			tabindex="-1"
			(mousedown)="keepFocus($event)"
			(pointerdown)="drag?.pressThrough(tiles(), button, $event)"
			(click)="press($event, button)"
			(longPress)="hold($event, button)"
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
	/** Nothing is selected, so nothing can go here. */
	readonly idle = input(false);

	/** The selected tiles should go here. */
	readonly insert = output<void>();
	/**
	 * A shift-click or a long press, which is meant for the tile under this gap: the one before it
	 * for `start`, the one after it for `end`.
	 */
	readonly extend = output<MeldEnd>();
	/** An idle gap was clicked, which is meant for the tile under it. */
	readonly under = output<MeldEnd>();
	/** An idle gap was double-clicked. */
	readonly split = output<void>();
	/** A finger stayed on an idle gap. */
	readonly longPress = output<void>();

	protected readonly drag = inject(DragService, { optional: true });

	/** The last click was on the idle gap. It selected a tile, so the gap may not be idle now. */
	private clicked = false;

	protected press(event: MouseEvent, button: HTMLElement): void {
		const again = this.clicked && event.detail === 2;
		this.clicked = this.idle() && event.detail === 1 && !event.shiftKey;
		if (again) {
			this.split.emit();
		} else if (event.shiftKey && event.detail > 0) {
			// A key can't aim at the tile below, so shift means nothing there.
			this.extend.emit(clickedHalf(event, button));
		} else if (this.idle()) {
			this.under.emit(clickedHalf(event, button));
		} else {
			this.insert.emit();
		}
	}

	protected hold(event: PointerEvent, button: HTMLElement): void {
		if (this.idle()) {
			this.longPress.emit();
		} else {
			this.extend.emit(clickedHalf(event, button));
		}
	}

	/** An idle gap is hidden from screen readers, so it must not get the focus. */
	protected keepFocus(event: Event): void {
		if (this.idle()) {
			event.preventDefault();
		}
	}
}
