import type { LastMove, SeatState, StateMessage } from "../../shared/api/protocol";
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
	const who = { name: seats.find((one) => one.seat === last.seat)?.name ?? "A player" };
	switch (last.action) {
		case "play":
			return [who, ` played ${last.tiles.length} ${last.tiles.length === 1 ? "tile" : "tiles"}`];
		case "draw":
			return [who, " drew a tile"];
		case "pass":
			return [who, " passed"];
		case "timeout":
			return [who, " ran out of time"];
	}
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
	return (
		isNewMove(previous, next) && last?.action === "timeout" && last.seat === next.you.seat
	);
}

/** What to tell me after that. With an empty pool there was no tile to draw. */
export function timeoutText(previous: StateMessage | null, next: StateMessage): string {
	const had = new Set(previous?.you.rack);
	const drew = next.you.rack.some((id) => !had.has(id));
	return `Time ran out. ${drew ? "You drew a tile." : "You passed."}`;
}
