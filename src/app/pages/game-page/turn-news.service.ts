import {
	effect,
	inject,
	Injectable,
	signal,
	untracked,
	type WritableSignal,
} from "@angular/core";
import type { StateMessage } from "../../shared/api/protocol";
import { T_BASE } from "../../shared/motion/motion-tokens";
import type { Message } from "../../shared/ui/message/message-parts";
import { ToastService } from "../../shared/ui/toast/toast.service";
import { RoomConnection } from "../room-shell/room-connection";
import { DragService } from "./drag/drag.service";
import { isMyTurn } from "./game-view";
import {
	describeLast,
	iRanOutOfTime,
	isNewMove,
	timeoutText,
	turnStarted,
} from "./turn-events";
import { TurnTitle } from "./turn-title.service";

/** How long the line about the last move stays. */
export const LINE_MS = 4000;
/** How long the banner "Your turn" stays: 2 seconds after it slid in. */
export const BANNER_MS = T_BASE + 2000;

/**
 * Tells me what just happened: the move of another player, that my turn started, that my time ran
 * out, and why the server refused something. It compares the states of the server, so each of these
 * comes once. For one game screen.
 */
@Injectable()
export class TurnNews {
	private readonly connection = inject(RoomConnection);
	private readonly drag = inject(DragService);
	private readonly title = inject(TurnTitle);
	private readonly toasts = inject(ToastService);

	private readonly currentLine = signal<{ readonly id: number; readonly text: Message } | null>(
		null,
	);
	private readonly currentBanner = signal<object | null>(null);
	private lines = 0;

	/** What another player just did, or `null`. The id is a new one for every move. */
	readonly line = this.currentLine.asReadonly();
	/** Set for a moment when my turn starts. A new object for every turn. */
	readonly banner = this.currentBanner.asReadonly();

	private last: StateMessage | null = null;
	/** Refusals up to this count are old. */
	private seenRefusals = untracked(this.connection.refusal)?.count ?? 0;

	constructor() {
		// Runs before the page draws the new state, so a tile that is dragged still has its place.
		effect(() => {
			const state = this.connection.state();
			untracked(() => this.compare(state));
		});
		effect(() => {
			const refusal = this.connection.refusal();
			untracked(() => {
				if (refusal && refusal.count > this.seenRefusals) {
					this.seenRefusals = refusal.count;
					this.toasts.show(refusal.error.message);
				}
			});
		});
		effect(() => {
			if (this.connection.failure() !== null) {
				untracked(() => {
					this.currentLine.set(null);
					this.endTurn();
				});
			}
		});
		clearAfter(this.currentLine, LINE_MS);
		clearAfter(this.currentBanner, BANNER_MS);
	}

	private compare(state: StateMessage | null): void {
		const last = this.last;
		this.last = state;
		if (!state || !isMyTurn(state)) {
			this.endTurn();
		}
		if (!state?.game?.last) {
			this.currentLine.set(null);
		}
		if (!state) {
			return;
		}
		if (state.game?.last && isNewMove(last, state)) {
			const text = describeLast(state.game.last, state.seats, state.you.seat);
			this.currentLine.set(text === null ? null : { id: ++this.lines, text });
		}
		if (iRanOutOfTime(last, state)) {
			this.drag.cancel();
			// `GameAnnouncer` says it, and which tile I drew.
			this.toasts.show(timeoutText(last, state), { silent: true });
		}
		if (turnStarted(last, state)) {
			this.currentBanner.set({});
			this.title.call();
		}
	}

	private endTurn(): void {
		this.currentBanner.set(null);
		this.title.restore();
	}
}

/** Takes something away when it was there for a while. Something new gets the full time. */
function clearAfter<T>(shown: WritableSignal<T | null>, ms: number): void {
	effect((onCleanup) => {
		if (shown() !== null) {
			const timer = setTimeout(() => shown.set(null), ms);
			onCleanup(() => clearTimeout(timer));
		}
	});
}
