import type { StateMessage } from "../../shared/api/protocol";
import { TEXT } from "../../shared/text";
import type { Message } from "../../shared/ui/message/message-parts";

/** A player, as the top bar shows them. */
export interface TablePlayer {
	readonly seat: number;
	readonly name: string;
	/** How many tiles they hold, or `null` when this game hides it. Mine is always there. */
	readonly tiles: number | null;
	readonly connected: boolean;
	readonly onTurn: boolean;
	readonly isYou: boolean;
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
	readonly title: Message;
	/** Why the game ended, as a sentence. */
	readonly reason: Message;
	readonly iWon: boolean;
	readonly winnerSeat: number;
	/** The winner first, then the highest score, then the lowest seat. */
	readonly scores: readonly PlayerScore[];
}

/**
 * What the place of the main button shows. `toFix` counts the melds that are wrong. When it is 0, a
 * `reason` says why the button can't be pressed. Without one it can still be `blocked` for a
 * moment, while the server answers.
 */
export type MainAction =
	| {
			readonly kind: "draw" | "end";
			readonly blocked: boolean;
			readonly toFix: number;
			readonly reason: string | null;
	  }
	| { readonly kind: "waiting"; readonly name: string };

/** Which end of a meld tiles are added to. */
export type MeldEnd = "start" | "end";

/** Whether it is my turn in a running game. */
export function isMyTurn(state: StateMessage): boolean {
	return state.lobby.status === "playing" && state.game?.turn_seat === state.you.seat;
}

/** The name of the player on a seat. */
export function seatName(state: StateMessage, seat: number): string {
	return state.seats.find((one) => one.seat === seat)?.name ?? TEXT.news.someoneInside;
}

/** Every player, me included, by seat. So the order is the same for everyone at the table. */
export function players(state: StateMessage): TablePlayer[] {
	const { you } = state;
	return [...state.seats]
		.sort((a, b) => a.seat - b.seat)
		.map(({ seat, name, tiles, connected }) => ({
			seat,
			name,
			tiles: seat === you.seat ? (tiles ?? you.rack.length) : tiles,
			connected,
			onTurn: state.lobby.status === "playing" && state.game?.turn_seat === seat,
			isYou: seat === you.seat,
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
	const words = TEXT.result;
	const playedAll = iWon ? words.youPlayedAll : words.playedAll(winner);
	return {
		title: iWon ? words.youWin : words.wins(winner),
		reason: result.reason === "rack_empty" ? playedAll : words.poolEmpty,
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
