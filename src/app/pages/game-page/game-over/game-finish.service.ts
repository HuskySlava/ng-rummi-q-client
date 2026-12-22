import { DestroyRef, effect, inject, Injectable, signal, untracked } from "@angular/core";
import type { StateMessage } from "../../../shared/api/protocol";
import { ConfettiService } from "../../../shared/confetti/confetti.service";
import { MotionService } from "../../../shared/motion/motion.service";
import { RoomConnection } from "../../room-shell/room-connection";
import { gameOver } from "../game-view";

/**
 * Celebrates the end of a game once, and only when I see it happen: not when I open a game that is
 * over already, and not for what happened while I was away. For one game screen.
 */
@Injectable()
export class GameFinish {
	private readonly confetti = inject(ConfettiService);
	private readonly connection = inject(RoomConnection);
	private readonly motion = inject(MotionService);

	private readonly seenLive = signal(false);
	private readonly pulsingSeat = signal<number | null>(null);

	/** Whether I saw this game end. */
	readonly live = this.seenLive.asReadonly();
	/** The seat of the other player who just won, or `null`. */
	readonly pulsing = this.pulsingSeat.asReadonly();

	private last: StateMessage | null = null;
	/** The connection was lost, so the next state brings old news. */
	private resuming = false;

	constructor() {
		effect(() => {
			if (this.connection.reconnecting()) {
				this.resuming = true;
			}
		});
		// Runs before the page draws the new state, so the scores never flash.
		effect(() => {
			const state = this.connection.state();
			untracked(() => this.compare(state));
		});
		inject(DestroyRef).onDestroy(() => this.confetti.stop());
	}

	/** The sheet with the result is open, and the confetti must fall in front of it. */
	sheetOpened(): void {
		this.confetti.raise();
	}

	private compare(state: StateMessage | null): void {
		const last = this.last;
		const known = !this.resuming && last !== null && last.lobby.code === state?.lobby.code;
		this.last = state;
		if (state) {
			this.resuming = false;
		}
		const over = state && gameOver(state);
		if (!over || last?.lobby.code !== state.lobby.code) {
			this.clear();
		}
		if (!over || !known || gameOver(last)) {
			return;
		}
		this.seenLive.set(true);
		if (over.iWon) {
			this.confetti.start();
		} else if (!this.motion.reduced()) {
			this.pulsingSeat.set(over.winnerSeat);
		}
	}

	private clear(): void {
		this.seenLive.set(false);
		this.pulsingSeat.set(null);
		this.confetti.stop();
	}
}
