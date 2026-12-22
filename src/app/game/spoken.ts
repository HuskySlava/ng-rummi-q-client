import type { LastMove, StateMessage } from "../shared/api/protocol";
import type { Message, NamePart } from "../shared/ui/message/message-parts";
import type { MoveTarget, Table } from "./draft";
import { classify } from "./melds";
import { isJoker, tileColor, type TileId, tileNumber } from "./tiles";

const MIN_MELD = 3;

/** The spoken name of a tile, such as "red 7" or "joker". Throws on a bad id. */
export function tileName(id: TileId): string {
	if (isJoker(id)) {
		return "joker";
	}
	const color = tileColor(id);
	if (color === null) {
		throw new Error(`Unknown tile id: ${JSON.stringify(id)}`);
	}
	return `${color} ${tileNumber(id)}`;
}

/** The names of tiles in a row, such as "red 7, joker". */
export function tileNames(tiles: readonly TileId[]): string {
	return tiles.map(tileName).join(", ");
}

/** The spoken number of a meld, from 1. Emptied melds aren't shown, so they don't count. */
export function meldNumber(melds: Table, index: number): number {
	return melds.slice(0, index + 1).filter((meld) => meld.length > 0).length;
}

/** What a meld is called, such as "Meld 2, run, red 7 to 9, valid". */
export function meldName(tiles: readonly TileId[], number: number): string {
	switch (classify(tiles).kind) {
		case "run": {
			// A joker can be at either end, so the ends follow from a tile that isn't one.
			const plain = tiles.findIndex((id) => !isJoker(id));
			const start = tileNumber(tiles[plain]) - plain;
			const end = start + tiles.length - 1;
			return `Meld ${number}, run, ${tileColor(tiles[plain])} ${start} to ${end}, valid`;
		}
		case "group":
			return `Meld ${number}, group, ${tileNames(tiles)}, valid`;
		case "invalid":
			return `Meld ${number}, not valid, ${tileNames(tiles)}`;
	}
}

/** What is wrong with a meld, such as "Meld 2 is not valid: a run is one colour.", or `null`. */
export function meldProblem(tiles: readonly TileId[], number: number): string | null {
	const { reason } = classify(tiles);
	return reason
		? `Meld ${number} is not valid: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`
		: null;
}

/** What my rack is called, such as "Your rack, 14 tiles". */
export function rackName(count: number): string {
	return `Your rack, ${tileCount(count)}`;
}

/** What another player is called, such as "Ada, 9 tiles, playing now". */
export function playerName(player: {
	readonly name: string;
	readonly tiles: number;
	readonly connected: boolean;
	readonly onTurn: boolean;
}): Message {
	const away = player.connected ? "" : ", away";
	const playing = player.onTurn ? ", playing now" : "";
	return [{ name: player.name }, `, ${tileCount(player.tiles)}${away}${playing}`];
}

/** A place that tiles can go to, such as "Meld 2, position 3." */
export function placeName(to: MoveTarget, melds: Table): string {
	switch (to.kind) {
		case "meld":
			return `Meld ${meldNumber(melds, to.meld)}, position ${to.index + 1}.`;
		case "newMeld":
			return "New meld.";
		case "rack":
			return "Your rack.";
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
		sentences.push("Back in your rack.");
	} else if (meld >= before.length) {
		sentences.push(`Dropped in a new meld, meld ${number}.`);
	} else {
		sentences.push(`Dropped in meld ${number}, position ${after[meld].indexOf(tile) + 1}.`);
	}
	after.forEach((tiles, index) => {
		if (tiles.length >= MIN_MELD && tiles.join(" ") !== before[index]?.join(" ")) {
			sentences.push(meldProblem(tiles, meldNumber(after, index)) ?? "");
		}
	});
	return sentences.filter(Boolean);
}

/** What is wrong with each meld on the table, however short it is. */
export function describeProblems(melds: Table): string[] {
	return melds.flatMap((tiles, index) => {
		const problem = tiles.length > 0 ? meldProblem(tiles, meldNumber(melds, index)) : null;
		return problem ? [problem] : [];
	});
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
		return [winner_seat === mine ? "You win." : [nameOf(state, winner_seat), " wins."]];
	}
	if (state.lobby.status === "playing" && state.game) {
		const { turn_seat } = state.game;
		return [turn_seat === mine ? "Your turn." : [nameOf(state, turn_seat), "'s turn."]];
	}
	return [];
}

function moveText(last: LastMove, previous: StateMessage, next: StateMessage): Message[] {
	const isMe = last.seat === next.you.seat;
	const did = (what: string): Message =>
		isMe ? `You ${what}` : [nameOf(next, last.seat), ` ${what}`];
	const had = new Set(previous.you.rack);
	const drawn = isMe ? next.you.rack.filter((id) => !had.has(id)) : [];
	switch (last.action) {
		case "play":
			return [did(`played ${tileNames(last.tiles)}.`)];
		case "draw":
			return [did(`drew ${drawn.length > 0 ? tileNames(drawn) : "a tile"}.`)];
		case "pass":
			return [did("passed.")];
		case "timeout":
			if (!isMe) {
				return [did("ran out of time.")];
			}
			return [
				"Time ran out.",
				drawn.length > 0 ? `You drew ${tileNames(drawn)}.` : "You passed.",
			];
	}
}

function nameOf(state: StateMessage, seat: number): NamePart {
	return { name: state.seats.find((one) => one.seat === seat)?.name ?? "A player" };
}

function tileCount(count: number): string {
	return `${count} ${count === 1 ? "tile" : "tiles"}`;
}
