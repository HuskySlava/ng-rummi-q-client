import type { LastMove, StateMessage } from "../shared/api/protocol";
import { TEXT } from "../shared/text";
import type { Message } from "../shared/ui/message/message-parts";
import type { MoveTarget, Table } from "./draft";
import { classify } from "./melds";
import { isJoker, tileColor, type TileId, tileNumber } from "./tiles";

const MIN_MELD = 3;
const WORDS = TEXT.spoken;

/** The spoken name of a tile, such as "red 7" or "joker". Throws on a bad id. */
export function tileName(id: TileId): string {
	if (isJoker(id)) {
		return WORDS.joker;
	}
	const color = tileColor(id);
	if (color === null) {
		throw new Error(`Unknown tile id: ${JSON.stringify(id)}`);
	}
	return WORDS.tile(color, tileNumber(id));
}

/** The names of tiles in a row, such as "red 7, joker". */
export function tileNames(tiles: readonly TileId[]): string {
	return tiles.map(tileName).join(", ");
}

/** The spoken number of a meld, from 1. Emptied melds aren't shown, so they don't count. */
export function meldNumber(melds: Table, index: number): number {
	return melds.slice(0, index + 1).filter((meld) => meld.length > 0).length;
}

/** The colour of a run, and its first and last number. */
export function runEnds(run: readonly TileId[]): {
	readonly color: string;
	readonly from: number;
	readonly to: number;
} {
	// A joker can be at either end, so the ends follow from a tile that isn't one.
	const plain = run.findIndex((id) => !isJoker(id));
	const from = tileNumber(run[plain]) - plain;
	return { color: tileColor(run[plain]) ?? "", from, to: from + run.length - 1 };
}

/** What a meld is called, such as "Meld 2, run, red 7 to 9, valid". */
export function meldName(tiles: readonly TileId[], number: number): string {
	switch (classify(tiles).kind) {
		case "run": {
			const { color, from, to } = runEnds(tiles);
			return WORDS.run(number, color, from, to);
		}
		case "group":
			return WORDS.group(number, tileNames(tiles));
		case "invalid":
			return WORDS.invalid(number, tileNames(tiles));
	}
}

/**
 * What a meld is called while someone else is still building it. It isn't called wrong yet: then it
 * is only "Meld 2, red 7, red 8".
 */
export function openMeldName(tiles: readonly TileId[], number: number): string {
	return classify(tiles).kind === "invalid"
		? WORDS.shortPart(number, tileNames(tiles))
		: meldName(tiles, number);
}

/** What is wrong with a meld, such as "Meld 2 is not valid: a run is one colour.", or `null`. */
export function meldProblem(tiles: readonly TileId[], number: number): string | null {
	const { reason } = classify(tiles);
	return reason ? WORDS.problem(number, reason) : null;
}

/** What my rack is called, such as "Your rack, 14 tiles". */
export function rackName(count: number): string {
	return WORDS.rack(count);
}

/**
 * What a player is called, such as "Ada, 9 tiles, playing now", or "You, 9 tiles" for me. With a
 * hidden count, which is `null`, nothing says that there is one: "Ada, playing now".
 */
export function playerName(player: {
	readonly name: string;
	readonly tiles: number | null;
	readonly connected: boolean;
	readonly onTurn: boolean;
	readonly isYou: boolean;
}): Message {
	const name = player.isYou ? null : player.name;
	return WORDS.player(name, player.tiles, player.connected, player.onTurn);
}

/** A place that tiles can go to, such as "Meld 2, position 3." */
export function placeName(to: MoveTarget, melds: Table): string {
	switch (to.kind) {
		case "meld":
			return WORDS.placeInMeld(meldNumber(melds, to.meld), to.index + 1);
		case "newMeld":
			return WORDS.placeNewMeld;
		case "rack":
			return WORDS.placeRack;
	}
}

/**
 * Where a tile went, and which of the changed melds are wrong now. A meld with fewer than 3 tiles
 * is still being built, so it isn't called wrong yet.
 */
export function describeDrop(before: Table, after: Table, tile: TileId): string[] {
	const meld = after.findIndex((tiles) => tiles.includes(tile));
	const number = meldNumber(after, meld);
	const sentences: string[] = [];
	if (meld < 0) {
		sentences.push(WORDS.droppedInRack);
	} else if (meld >= before.length) {
		sentences.push(WORDS.droppedInNewMeld(number));
	} else {
		sentences.push(WORDS.droppedInMeld(number, after[meld].indexOf(tile) + 1));
	}
	after.forEach((tiles, index) => {
		if (tiles.length >= MIN_MELD && tiles.join(" ") !== before[index]?.join(" ")) {
			sentences.push(meldProblem(tiles, meldNumber(after, index)) ?? "");
		}
	});
	return sentences.filter(Boolean);
}

/**
 * The two melds that a split made. `first` is the index of the first part, and the second is the
 * next one. A part with fewer than 3 tiles isn't called wrong yet, as in `describeDrop`.
 */
export function describeSplit(melds: Table, first: number): string[] {
	const parts = [first, first + 1].map((index) => {
		const tiles = melds[index];
		const number = meldNumber(melds, index);
		const name =
			tiles.length < MIN_MELD
				? WORDS.shortPart(number, tileNames(tiles))
				: meldName(tiles, number);
		return `${name}.`;
	});
	return [WORDS.split, ...parts];
}

/** Says what is wrong with melds. `problems` has the texts, by the index of the meld in `melds`. */
export function describeProblems(melds: Table, problems: ReadonlyMap<number, string>): string[] {
	return [...problems].map(([index, text]) => WORDS.problem(meldNumber(melds, index), text));
}

/**
 * What to say after a new state: the last move, then whose turn it is or who won. `previous` is
 * `null` for the first state and for the first one after a reconnect: then the moves are old news.
 */
export function describeState(previous: StateMessage | null, next: StateMessage): Message[] {
	if (previous && next.version <= previous.version) {
		return [];
	}
	const { status } = next.lobby;
	const was = previous?.lobby.status;
	if (!previous || !next.game || (status === "playing" && was !== "playing")) {
		return standing(next);
	}
	const ended = was === "playing" && status === "finished";
	const turned = status === "playing" && previous.game?.turn_seat !== next.game.turn_seat;
	if (!ended && !turned) {
		return [];
	}
	const { last } = next.game;
	// A game can also end because the others left, and then the last move was told already.
	const isNew = last !== null && (!ended || last.seat === previous.game?.turn_seat);
	return [...(isNew ? moveText(last, previous, next) : []), ...standing(next)];
}

/** Whose turn it is, or who won. */
function standing(state: StateMessage): Message[] {
	const mine = state.you.seat;
	if (state.lobby.status === "finished" && state.result) {
		const { winner_seat } = state.result;
		return [winner_seat === mine ? WORDS.youWin : WORDS.wins(nameOf(state, winner_seat))];
	}
	if (state.lobby.status === "playing" && state.game) {
		const { turn_seat } = state.game;
		return [turn_seat === mine ? WORDS.yourTurn : WORDS.turnOf(nameOf(state, turn_seat))];
	}
	return [];
}

function moveText(last: LastMove, previous: StateMessage, next: StateMessage): Message[] {
	const isMe = last.seat === next.you.seat;
	const who = isMe ? null : nameOf(next, last.seat);
	const had = new Set(previous.you.rack);
	const drawn = isMe ? next.you.rack.filter((id) => !had.has(id)) : [];
	switch (last.action) {
		case "play":
			return [WORDS.played(who, tileNames(last.tiles))];
		case "draw":
			return [WORDS.drew(who, drawn.length > 0 ? tileNames(drawn) : WORDS.aTile)];
		case "pass":
			return [WORDS.passed(who)];
		case "timeout":
			if (who !== null) {
				return [WORDS.timedOut(who)];
			}
			return [
				WORDS.timeOut,
				drawn.length > 0 ? WORDS.drew(null, tileNames(drawn)) : WORDS.passed(null),
			];
	}
}

function nameOf(state: StateMessage, seat: number): string {
	return state.seats.find((one) => one.seat === seat)?.name ?? TEXT.news.someone;
}
