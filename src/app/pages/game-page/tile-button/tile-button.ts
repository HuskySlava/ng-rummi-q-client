import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import type { TileId } from "../../../game/tiles";
import { LongPress } from "../../../shared/long-press";
import { tileName } from "../../../shared/models/tile";
import { Tile } from "../../../shared/ui/tile/tile";
import { Draggable } from "../drag/draggable";
import { clickedHalf, type MeldEnd } from "../game-view";

/** How a tile was pressed. */
export interface TilePress {
	/** With shift or a long press: changes the selection by this tile. */
	readonly extend: boolean;
	/** The half of the tile that was pressed. */
	readonly half: MeldEnd;
}

/** A tile that can be pressed, on the table or in the rack. */
@Component({
	selector: "app-tile-button",
	imports: [Draggable, LongPress, Tile],
	template: `
		<button
			#button
			type="button"
			class="button"
			rqLongPress
			[rqDraggable]="tile()"
			[attr.data-tile]="tile()"
			[attr.aria-label]="name()"
			[attr.aria-pressed]="selected()"
			(click)="pressed.emit({ extend: $event.shiftKey, half: half($event, button) })"
			(longPress)="pressed.emit({ extend: true, half: 'end' })"
		>
			<span class="rq-drag-body"
				><rq-tile
					[tile]="tile()"
					[state]="state()"
					[hinted]="hinted()"
					[attr.data-motion-key]="tile()"
			/></span>
		</button>
	`,
	styleUrl: "./tile-button.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TileButton {
	/** The tile. */
	readonly tile = input.required<TileId>();
	/** Whether the tile is selected. */
	readonly selected = input(false);
	/** Whether another player just put the tile on the table. */
	readonly played = input(false);
	/** Whether a hint suggests the tile. */
	readonly hinted = input(false);

	/** The tile was pressed. */
	readonly pressed = output<TilePress>();

	protected readonly name = computed(() => tileName(this.tile()));
	protected readonly state = computed(() => {
		if (this.selected()) {
			return "selected";
		}
		return this.played() ? "played" : "rest";
	});
	protected readonly half = clickedHalf;
}
