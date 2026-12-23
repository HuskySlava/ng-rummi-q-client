import { ChangeDetectionStrategy, Component } from "@angular/core";
import type { TileId } from "../../../shared/models/tile";
import { Tile } from "../../../shared/ui/tile/tile";

/** A tile of the background, with its place and its way. */
export interface Drifter {
	readonly tile: TileId;
	/** The lane that it is in: beside the column of the page, on this side. */
	readonly side: "left" | "right";
	/** Where it is in the free width of its lane, from 0 to 1. */
	readonly across: number;
	/** How far down the screen it is, in %. */
	readonly top: number;
	/** How it is turned at first, in degrees. At the end of its way it is turned as far back. */
	readonly turn: number;
	/** How far it goes down, or up below 0, in widths of a tile. */
	readonly down: number;
	/** How long one way takes. 1 is about a minute. */
	readonly pace: number;
	/** Whether it begins at the end of its way. */
	readonly back: boolean;
}

/** All of them. Fixed, so the page looks the same on every visit. */
export const DRIFTERS: readonly Drifter[] = [
	{ tile: "r07a", side: "left", across: 0.7, top: 8, turn: 8, down: 1, pace: 1, back: false },
	{ tile: "k03a", side: "left", across: 0, top: 34, turn: -6, down: 1, pace: 1.36, back: true },
	{ tile: "j1", side: "left", across: 1, top: 58, turn: 5, down: -1, pace: 1.29, back: false },
	{
		tile: "b05a",
		side: "left",
		across: 0.3,
		top: 84,
		turn: 10,
		down: -1,
		pace: 1.14,
		back: true,
	},
	{
		tile: "b11a",
		side: "right",
		across: 0.4,
		top: 16,
		turn: -12,
		down: -1,
		pace: 1.21,
		back: true,
	},
	{
		tile: "p09a",
		side: "right",
		across: 1,
		top: 48,
		turn: 14,
		down: -1,
		pace: 1.07,
		back: false,
	},
	{ tile: "r12a", side: "right", across: 0, top: 78, turn: -10, down: 1, pace: 1.43, back: true },
];

/**
 * A few faint tiles that drift slowly beside the column of the welcome page, and never behind it.
 * Where there is no room beside it they don't show. Only decoration: it takes no input.
 */
@Component({
	selector: "app-tile-drift",
	imports: [Tile],
	template: `
		@for (lane of lanes; track lane.side) {
			<div
				class="lane"
				[class.left]="lane.side === 'left'"
				[class.right]="lane.side === 'right'"
			>
				@for (one of lane.drifters; track one.tile) {
					<span
						class="drifter"
						[class.back]="one.back"
						[style.--across]="one.across"
						[style.--top]="one.top + '%'"
						[style.--turn]="one.turn + 'deg'"
						[style.--down]="one.down"
						[style.--pace]="one.pace"
						><rq-tile [tile]="one.tile" size="l"
					/></span>
				}
			</div>
		}
	`,
	styleUrl: "./tile-drift.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { "aria-hidden": "true" },
})
export class TileDrift {
	protected readonly lanes = (["left", "right"] as const).map((side) => ({
		side,
		drifters: DRIFTERS.filter((one) => one.side === side),
	}));
}
