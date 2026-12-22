import type { ErrorCode, StateMessage } from "../../shared/api/protocol";
import { TEXT } from "../../shared/text";
import type { Message } from "../../shared/ui/message/message-parts";

/** How many seats a lobby has. */
export const SEATS_TOTAL = 4;

const MIN_PLAYERS = 2;

/** A seat with a player or a bot on it. */
export interface TakenSlot {
	readonly taken: true;
	readonly seat: number;
	readonly name: string;
	readonly bot: boolean;
	readonly ready: boolean;
	readonly isHost: boolean;
	readonly isYou: boolean;
}

/** A seat that nobody has taken yet. */
export interface FreeSlot {
	readonly taken: false;
	readonly seat: number;
}

/** One of the four places in the lobby. */
export type SeatSlot = TakenSlot | FreeSlot;

/** All four seats in order. The server lists only the taken ones. */
export function seatSlots(state: StateMessage): SeatSlot[] {
	return Array.from({ length: SEATS_TOTAL }, (_, seat): SeatSlot => {
		const found = state.seats.find((one) => one.seat === seat);
		if (!found) {
			return { taken: false, seat };
		}
		return {
			taken: true,
			seat,
			name: found.name,
			bot: found.bot,
			ready: found.bot || found.ready,
			isHost: seat === state.lobby.host_seat,
			isYou: seat === state.you.seat,
		};
	});
}

/** Why the game can't start yet, or `null` when it can. */
export function startProblem(state: StateMessage): Message | null {
	if (state.seats.length < MIN_PLAYERS) {
		return TEXT.lobby.needPlayers;
	}
	const waitingFor = seatSlots(state).find((slot) => slot.taken && !slot.ready);
	if (!waitingFor?.taken) {
		return null;
	}
	return waitingFor.isYou ? TEXT.lobby.waitingForYou : TEXT.common.waitingFor(waitingFor.name);
}

/** The number of bots that `?bots=` asks for: 1 to 3, or 0 for anything else. */
export function botCount(raw: unknown): number {
	return typeof raw === "string" && /^[1-3]$/.test(raw) ? Number(raw) : 0;
}

const FINAL_ERRORS: Partial<Record<ErrorCode, string>> = {
	lobby_full: TEXT.lobbyErrors.full,
	game_in_progress: TEXT.lobbyErrors.started,
};

/** Our own words for an error that ends the visit, or `null` when we have none. */
export function finalErrorText(code: ErrorCode): string | null {
	return FINAL_ERRORS[code] ?? null;
}
