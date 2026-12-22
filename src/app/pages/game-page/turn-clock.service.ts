import { computed, effect, inject, Injectable, linkedSignal } from "@angular/core";
import { RoomConnection } from "../room-shell/room-connection";

/** Counts the seconds that are left in the turn, whoever's turn it is. For one game screen. */
@Injectable()
export class TurnClock {
	private readonly connection = inject(RoomConnection);

	/** When the turn ends, in ms since 1970, or `null` without a timer. */
	readonly endsAt = computed(() => {
		const state = this.connection.state();
		const end = state?.lobby.status === "playing" ? state.game?.turn_ends_at : null;
		return end ? Date.parse(end) : null;
	});
	private readonly now = linkedSignal({ source: this.endsAt, computation: () => Date.now() });

	/** Whole seconds that are left, rounded up, or `null` without a timer. */
	readonly secondsLeft = computed(() => {
		const end = this.endsAt();
		return end === null ? null : Math.max(0, Math.ceil((end - this.now()) / 1000));
	});

	constructor() {
		effect((onCleanup) => {
			const end = this.endsAt();
			const now = this.now();
			if (end === null || end <= now) {
				return;
			}
			// Until the number changes. After a timer that was a little early, another one follows.
			const timer = setTimeout(() => this.now.set(Date.now()), (end - now) % 1000 || 1000);
			onCleanup(() => clearTimeout(timer));
		});
	}
}
