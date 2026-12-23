import { effect, inject, Injectable, untracked } from "@angular/core";
import type { Table } from "../../game/draft";
import { describeDrop, describeProblems, describeSplit, describeState } from "../../game/spoken";
import { AnnounceService } from "../../shared/a11y/announce.service";
import type { StateMessage } from "../../shared/api/protocol";
import { joinMessages, type Message } from "../../shared/ui/message/message-parts";
import { RoomConnection } from "../room-shell/room-connection";
import { ConnectionNotice } from "./connection-banner/connection-notice.service";
import { GameStore } from "./game-store";
import { gameOver } from "./game-view";
import { HintService } from "./hint.service";
import { describeMoving, isNewMove } from "./turn-events";

/**
 * Says what happens in the game: the moves, whose turn it is, where my tiles went, hints, the
 * connection and the result. For one game screen.
 */
@Injectable()
export class GameAnnouncer {
	private readonly announce = inject(AnnounceService);
	private readonly connection = inject(RoomConnection);
	private readonly store = inject(GameStore);

	private last: StateMessage | null = null;
	/** The connection was lost, so the next state brings old news. */
	private resuming = false;

	/** The end of the game, until the sheet with the result is there to say it in. */
	private end: Message = "";
	private endSeen = false;
	private sheetOpen = false;

	/** The state that `movingSaid` belongs to. */
	private turn: StateMessage | null = null;
	/** Whether it was said in this turn that someone is moving tiles. */
	private movingSaid = false;

	private melds: Table | null = null;
	private moved = untracked(this.store.moved);

	constructor() {
		effect(() => {
			const online = this.connection.online();
			const state = this.connection.state();
			untracked(() => this.follow(state, online));
		});
		// After the one above, so whose turn it is comes first.
		effect(() => {
			const state = this.connection.state();
			const seat = this.connection.arranging()?.seat ?? null;
			untracked(() => this.followMoving(state, seat));
		});
		effect(() => {
			const moved = this.store.moved();
			const melds = this.store.draft()?.melds ?? null;
			untracked(() => this.followMove(moved, melds));
		});
		const notice = inject(ConnectionNotice);
		const hints = inject(HintService);
		effect(() => this.say(notice.text() ?? ""));
		effect(() => this.say(hints.text()));
	}

	/** The sheet with the result is open, and the result can be said in it. */
	resultOpened(): void {
		this.sheetOpen = true;
		this.sayEnd();
	}

	/** My turn can't end like this. `reason` is for when no meld is wrong. */
	refuseEnd(reason: string | null): void {
		const problems = describeProblems(this.store.table(), this.store.meldProblems());
		this.say(problems.length > 0 ? problems.join(" ") : (reason ?? ""));
	}

	/** Says what is wrong with one meld, by its index in the table. */
	sayProblem(meld: number): void {
		const text = this.store.meldProblems().get(meld);
		if (text !== undefined) {
			this.say(describeProblems(this.store.table(), new Map([[meld, text]])).join(" "));
		}
	}

	private follow(state: StateMessage | null, online: boolean): void {
		if (!online) {
			this.resuming = true;
		}
		if (state === this.last) {
			return;
		}
		const previous = this.resuming ? null : this.last;
		this.last = state;
		if (!state) {
			return;
		}
		// Without a connection it is still the state from before.
		this.resuming = !online;
		const text = joinMessages(describeState(previous, state));
		if (!gameOver(state)) {
			this.end = "";
			this.endSeen = false;
			this.sheetOpen = false;
			this.say(text);
		} else if (!this.endSeen) {
			this.endSeen = true;
			this.end = text;
			if (this.sheetOpen) {
				this.sayEnd();
			}
		}
	}

	/** Says once in each turn of another player that they are moving tiles. */
	private followMoving(state: StateMessage | null, seat: number | null): void {
		const before = this.turn;
		this.turn = state;
		if (
			before?.lobby.code !== state?.lobby.code ||
			before?.game?.turn_seat !== state?.game?.turn_seat ||
			(state !== null && isNewMove(before, state))
		) {
			this.movingSaid = false;
		}
		if (state && seat !== null && !this.movingSaid) {
			this.movingSaid = true;
			this.say(describeMoving(seat, state.seats));
		}
	}

	private followMove(moved: GameAnnouncer["moved"], melds: Table | null): void {
		const before = this.melds;
		const isNew = moved !== this.moved;
		this.melds = melds;
		this.moved = moved;
		// Without a change of the table I only put my rack in another order.
		if (isNew && moved && before && melds && before !== melds) {
			const said =
				moved.split === undefined
					? describeDrop(before, melds, moved.tile)
					: describeSplit(melds, moved.split);
			this.say(said.join(" "));
		}
	}

	private sayEnd(): void {
		this.say(this.end);
		this.end = "";
	}

	private say(text: Message): void {
		untracked(() => this.announce.say(text));
	}
}
