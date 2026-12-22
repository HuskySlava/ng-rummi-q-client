import type { TileId } from "../../game/tiles";
import type { LastMove, StateMessage } from "../../shared/api/protocol";
import { tileName } from "../../shared/models/tile";

const MAX_SEATS = 4;

/** What to say while this device has no network. */
export const OFFLINE_TEXT = "You're offline";
/** What to say while the lost connection is being opened again. */
export const RECONNECTING_TEXT = "Reconnecting…";

/** Another player, as the top bar shows them. */
export interface Opponent {
	readonly seat: number;
	readonly name: string;
	readonly tiles: number;
	readonly connected: boolean;
	readonly onTurn: boolean;
}

/** What one player won or lost. */
export interface PlayerScore {
	readonly seat: number;
	readonly name: string;
	readonly score: number;
	readonly isWinner: boolean;
	readonly isYou: boolean;
}

/** The end of a game, in words and in order. */
export interface GameOverView {
	readonly title: string;
	/** Why the game ended, as a sentence. */
	readonly reason: string;
	readonly iWon: boolean;
	readonly winnerSeat: number;
	/** The winner first, then the highest score, then the lowest seat. */
	readonly scores: readonly PlayerScore[];
}

/**
 * What the place of the main button shows. A `reason` says why the button can't be pressed.
 * Without one it can still be `blocked` for a moment, while the server answers.
 */
export type MainAction =
	| { readonly kind: "draw" | "end"; readonly blocked: boolean; readonly reason: string | null }
	| { readonly kind: "waiting"; readonly name: string };

/** Which end of a meld tiles are added to. */
export type MeldEnd = "start" | "end";

/** Whether it is my turn in a running game. */
export function isMyTurn(state: StateMessage): boolean {
	return state.lobby.status === "playing" && state.game?.turn_seat === state.you.seat;
}

/** The name of the player on a seat. */
export function seatName(state: StateMessage, seat: number): string {
	return state.seats.find((one) => one.seat === seat)?.name ?? "a player";
}

/** The other players, in turn order after me. */
export function opponents(state: StateMessage): Opponent[] {
	const mine = state.you.seat;
	const distance = (seat: number) => (seat - mine + MAX_SEATS) % MAX_SEATS;
	return state.seats
		.filter((one) => one.seat !== mine)
		.sort((a, b) => distance(a.seat) - distance(b.seat))
		.map(({ seat, name, tiles, connected }) => ({
			seat,
			name,
			tiles,
			connected,
			onTurn: state.lobby.status === "playing" && state.game?.turn_seat === seat,
		}));
}

/** Who won and the scores, or `null` while there is no result. */
export function gameOver(state: StateMessage): GameOverView | null {
	const { result, you } = state;
	if (state.lobby.status !== "finished" || !result) {
		return null;
	}
	const winnerSeat = result.winner_seat;
	const iWon = winnerSeat === you.seat;
	const winner = seatName(state, winnerSeat);
	return {
		title: iWon ? "You win!" : `${winner} wins`,
		reason:
			result.reason === "rack_empty"
				? `${iWon ? "You" : winner} played every tile.`
				: "The pool ran out. Lowest rack wins.",
		iWon,
		winnerSeat,
		scores: result.scores
			.map(({ seat, score }) => ({
				seat,
				score,
				name: seatName(state, seat),
				isWinner: seat === winnerSeat,
				isYou: seat === you.seat,
			}))
			.sort(
				(a, b) =>
					Number(b.isWinner) - Number(a.isWinner) || b.score - a.score || a.seat - b.seat,
			),
	};
}

/**
 * What to say to a screen reader after a new state: the last move, then whose turn, or who won and
 * why. Not that my own time ran out: a toast says that.
 */
export function announcement(state: StateMessage): string {
	const last = state.game?.last;
	const toasted = last?.action === "timeout" && last.seat === state.you.seat;
	const sentences = last && !toasted ? [lastMoveText(state, last)] : [];
	const over = gameOver(state);
	if (over) {
		sentences.push(over.iWon ? over.title : `${over.title}.`, over.reason);
	} else if (state.game) {
		sentences.push(
			isMyTurn(state) ? "Your turn" : `Waiting for ${seatName(state, state.game.turn_seat)}`,
		);
	}
	return sentences.join(" ");
}

function lastMoveText(state: StateMessage, last: LastMove): string {
	const who = last.seat === state.you.seat ? "You" : seatName(state, last.seat);
	switch (last.action) {
		case "play":
			return `${who} played ${tileNames(last.tiles)}.`;
		case "draw":
			return `${who} drew a tile.`;
		case "pass":
			return `${who} passed.`;
		case "timeout":
			return `${who} ran out of time.`;
	}
}

function tileNames(tiles: readonly TileId[]): string {
	return tiles.map(tileName).join(", ");
}

/** Which end of a meld is nearer to a tile in it. For the middle one, the pressed half decides. */
export function nearerEnd(index: number, count: number, half: MeldEnd): MeldEnd {
	const before = index;
	const after = count - 1 - index;
	if (before === after) {
		return half;
	}
	return before < after ? "start" : "end";
}

/** Which half of an element a click is on. A key press has no place, so it counts as the end. */
export function clickedHalf(event: MouseEvent, element: Element): MeldEnd {
	// `detail` counts the clicks of a pointer. It is 0 for a key.
	if (event.detail === 0) {
		return "end";
	}
	const { left, width } = element.getBoundingClientRect();
	return event.clientX < left + width / 2 ? "start" : "end";
}
