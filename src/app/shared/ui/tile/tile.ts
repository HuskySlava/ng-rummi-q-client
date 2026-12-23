import {
	booleanAttribute,
	ChangeDetectionStrategy,
	Component,
	computed,
	input,
} from "@angular/core";
import { parseTile, TileColor, TileId, tileName } from "../../models/tile";
import { TEXT } from "../../text";

/**
 * How a tile looks at rest, when picked, in a bad meld, just after it was played, and while another
 * player can still take it back.
 */
export type TileState = "rest" | "selected" | "invalid" | "played" | "placing";

/** The fixed tile widths: 36, 44 and 56 px. */
export type TileSize = "s" | "m" | "l";

interface Mark {
	readonly name: "circle" | "square" | "triangle" | "diamond" | "star";
	/** Path data in a 16 by 16 box. */
	readonly path: string;
}

const MARKS: Record<TileColor, Mark> = {
	red: { name: "circle", path: "M8 0a8 8 0 1 1 0 16a8 8 0 1 1 0-16z" },
	blue: { name: "square", path: "M1 1h14v14H1z" },
	black: { name: "triangle", path: "M8 1L16 15H0z" },
	orange: { name: "diamond", path: "M8 0L16 8L8 16L0 8z" },
	joker: {
		name: "star",
		path:
			"M8 0L9.66 4L13.66 2.34L12 6.34L16 8L12 9.66L13.66 13.66L9.66 12" +
			"L8 16L6.34 12L2.34 13.66L4 9.66L0 8L4 6.34L2.34 2.34L6.34 4z",
	},
};

/**
 * Draws one tile. It only shows: the parent owns clicks, focus and dragging.
 * Everything scales from `--tile-w`, which it inherits unless `size` is set.
 */
@Component({
	selector: "rq-tile",
	templateUrl: "./tile.html",
	styleUrl: "./tile.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		role: "img",
		"[attr.aria-label]": "label()",
		"[class]": "classes()",
	},
})
export class Tile {
	/** The tile id. It may be left out when the tile is face down. */
	readonly tile = input<TileId>("");

	/** Which state to show. */
	readonly state = input<TileState>("rest");

	/** Lifts the tile and lets it glow, because a hint suggests it. */
	readonly hinted = input(false);

	/** Hides what the tile is, also from the DOM. */
	readonly faceDown = input(false, { transform: booleanAttribute });

	/** A fixed size. Without it the tile inherits `--tile-w`. */
	readonly size = input<TileSize>();

	protected readonly face = computed(() => {
		if (this.faceDown()) {
			return null;
		}
		const { color, number } = parseTile(this.tile());
		return { color, number, mark: MARKS[color] };
	});

	protected readonly label = computed(() =>
		this.faceDown() ? TEXT.spoken.hiddenTile : tileName(this.tile()),
	);

	protected readonly classes = computed(() => {
		const face = this.face();
		const size = this.size();
		const classes = [`state-${this.state()}`, face ? `color-${face.color}` : "face-down"];
		if (size) {
			classes.push(`size-${size}`);
		}
		if (this.hinted()) {
			classes.push("hinted");
		}
		return classes.join(" ");
	});
}
