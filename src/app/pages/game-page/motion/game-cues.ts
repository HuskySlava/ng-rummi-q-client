import type { Table } from "../../../game/draft";
import type { TileId } from "../../../game/tiles";
import type { StateMessage } from "../../../shared/api/protocol";

/** Something that happened between two states of the server, and that the screen should show. */
export type Cue =
	/** A new game: my rack comes from the pool. */
	| { readonly kind: "deal" }
	/** I got tiles from the pool. */
	| { readonly kind: "myDraw"; readonly tiles: readonly TileId[] }
	/** Another player put tiles on the table. */
	| { readonly kind: "play"; readonly seat: number; readonly tiles: readonly TileId[] }
	/** Another player got a tile from the pool. */
	| { readonly kind: "draw"; readonly seat: number }
	/** The turn went to someone else. */
	| { readonly kind: "turn"; readonly mine: boolean };

/** Which tiles came to the table and which left it. Those that only moved on it are in neither. */
export function tableChange(
	before: Table,
	after: Table,
): { readonly came: readonly TileId[]; readonly went: readonly TileId[] } {
	const had = new Set(before.flat());
	const has = new Set(after.flat());
	return {
		came: after.flat().filter((id) => !had.has(id)),
		went: before.flat().filter((id) => !has.has(id)),
	};
}

/**
 * What happened between two states, in the order in which to show it. Without an earlier state of
 * the same lobby only a game that just began says anything: the rest was there already.
 */
export function cuesFor(earlier: StateMessage | null, next: StateMessage): Cue[] {
	const prev = earlier?.lobby.code === next.lobby.code ? earlier : null;
	const { game, you } = next;
	const playing = next.lobby.status === "playing";
	if (!game) {
		return [];
	}
	const cues: Cue[] = [];
	const wasPlaying = prev?.lobby.status === "playing";
	const began = playing && game.last === null && (!wasPlaying || Boolean(prev?.game?.last));
	if (began) {
		cues.push({ kind: "deal" });
	}
	if (!prev?.game) {
		return cues;
	}
	if (!began) {
		// The server keeps the tiles of my draft in my rack until it accepts the play.
		const had = new Set(prev.you.rack);
		const drawn = you.rack.filter((id) => !had.has(id));
		if (drawn.length > 0) {
			cues.push({ kind: "myDraw", tiles: drawn });
		}

		const { last } = game;
		if (last?.action === "play" && last.seat !== you.seat) {
			const there = new Set(prev.game.table.flat());
			const tiles = last.tiles.filter((id) => !there.has(id));
			if (tiles.length > 0) {
				cues.push({ kind: "play", seat: last.seat, tiles });
			}
		}

		// Not from `last`: who runs out of time also draws. Only when the counts are hidden, `last`
		// and the pool have to tell.
		const counts = new Map(prev.seats.map(({ seat, tiles }) => [seat, tiles]));
		const poolShrank = game.pool < prev.game.pool;
		const tookOne = last?.action === "draw" || last?.action === "timeout";
		for (const { seat, tiles } of next.seats) {
			if (seat === you.seat) {
				continue;
			}
			const before = counts.get(seat);
			const drew =
				tiles === null || before === null
					? poolShrank && tookOne && last.seat === seat
					: tiles > (before ?? tiles);
			if (drew) {
				cues.push({ kind: "draw", seat });
			}
		}
	}
	if (playing && (!wasPlaying || prev.game.turn_seat !== game.turn_seat)) {
		cues.push({ kind: "turn", mine: game.turn_seat === you.seat });
	}
	return cues;
}
