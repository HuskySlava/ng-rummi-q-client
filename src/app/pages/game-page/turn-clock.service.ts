import { computed, effect, inject, Injectable, linkedSignal } from "@angular/core";
import { ServerClock } from "../../shared/time/server-clock";
import { sameTurnTime, turnTime } from "../../shared/time/turn-timer";
import { RoomConnection } from "../room-shell/room-connection";

/** How often the ring and the line of the time move on. */
const REFRESH_MS = 100;

/**
 * Follows the time that is left in the turn, whoever's turn it is, by the server's clock. For one
 * game screen.
 */
@Injectable()
export class TurnClock {
	private readonly clock = inject(ServerClock);
	private readonly connection = inject(RoomConnection);

	/** The server's time. Every state brings the latest offset, so it never jumps in between. */
	private readonly now = linkedSignal({
		source: this.connection.state,
		computation: () => {
			this.clock.sync();
			return this.clock.now();
		},
	});

	/** When the turn ends, as the server says it, or `null` when no game is running. */
	readonly endsAt = computed(() => {
		const state = this.connection.state();
		return state?.lobby.status === "playing" ? (state.game?.turn_ends_at ?? null) : null;
	});
	/** How much of the turn is left, or `null` without a timer. */
	readonly time = computed(
		() => turnTime(this.endsAt(), this.connection.state()?.lobby.turn_seconds ?? 0, this.now()),
		{ equal: sameTurnTime },
	);
	/** Whole seconds that are left, rounded up, or `null` without a timer. */
	readonly secondsLeft = computed(() => this.time()?.secondsLeft ?? null);

	constructor() {
		const running = computed(() => (this.secondsLeft() ?? 0) > 0);
		effect((onCleanup) => {
			if (!running()) {
				return;
			}
			// Always asks the clock and never counts, because a tab in the background is slow.
			const refresh = () => {
				this.now.set(this.clock.now());
				timer = setTimeout(refresh, REFRESH_MS);
			};
			let timer = setTimeout(refresh, REFRESH_MS);
			onCleanup(() => clearTimeout(timer));
		});
	}
}
