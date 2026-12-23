import type { LastMove, SeatState, StateMessage } from "../../shared/api/protocol";
import { TEXT } from "../../shared/text";
import type { Message } from "../../shared/ui/message/message-parts";
import { isMyTurn } from "./game-view";

/**
 * Whether someone moved between two states. The server also sends a state for other reasons, such as
 * a player who disconnects. Without an earlier state of the same lobby nothing is new.
 */
export function isNewMove(previous: StateMessage | null, next: StateMessage): boolean {
	return (
		previous !== null &&
		previous.lobby.code === next.lobby.code &&
		Boolean(next.game?.last) &&
		moveKey(previous) !== moveKey(next)
	);
}

/** Two bots can both draw, so `last` alone isn't enough. */
function moveKey({ game }: StateMessage): string {
	return JSON.stringify(game && [game.last, game.pool, game.table]);
}

/** The latest move of another player in one line, or `null` when it was mine. */
export function describeLast(
	last: LastMove,
	seats: readonly SeatState[],
	mySeat: number,
): Message | null {
	if (last.seat === mySeat) {
		return null;
	}
	const { news } = TEXT;
	const who = nameAt(last.seat, seats);
	switch (last.action) {
		case "play":
			return news.played(who, last.tiles.length);
		case "draw":
			return news.drew(who);
		case "pass":
			return news.passed(who);
		case "timeout":
			return news.timedOut(who);
	}
}

/** That another player is arranging the table now, in one line. */
export function describeMoving(seat: number, seats: readonly SeatState[]): Message {
	return TEXT.news.moving(nameAt(seat, seats));
}

function nameAt(seat: number, seats: readonly SeatState[]): string {
	return seats.find((one) => one.seat === seat)?.name ?? TEXT.news.someone;
}

/** Whether my turn began, also when I missed the turns of the others or it is a new game. */
export function turnStarted(previous: StateMessage | null, next: StateMessage): boolean {
	const wasMine =
		previous !== null && previous.lobby.code === next.lobby.code && isMyTurn(previous);
	return isMyTurn(next) && (!wasMine || isNewMove(previous, next));
}

/** Whether the time of my turn ran out between two states. */
export function iRanOutOfTime(previous: StateMessage | null, next: StateMessage): boolean {
	const last = next.game?.last;
	return isNewMove(previous, next) && last?.action === "timeout" && last.seat === next.you.seat;
}

/** What to tell me after that. With an empty pool there was no tile to draw. */
export function timeoutText(previous: StateMessage | null, next: StateMessage): string {
	const had = new Set(previous?.you.rack);
	const drew = next.you.rack.some((id) => !had.has(id));
	return drew ? TEXT.news.timeoutDrew : TEXT.news.timeoutPassed;
}
