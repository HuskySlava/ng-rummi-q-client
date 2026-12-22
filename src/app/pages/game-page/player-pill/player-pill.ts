import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import type { TurnTime } from "../../../shared/time/turn-timer";
import { TimerRing } from "../../../shared/timer-ring/timer-ring";
import { Avatar } from "../../../shared/ui/avatar/avatar";
import type { Opponent } from "../game-view";
import { RollingCount } from "../rolling-count/rolling-count";

/** Another player in the top bar: name, tile count, whether it is their turn, and the time left. */
@Component({
	selector: "app-player-pill",
	imports: [Avatar, RollingCount, TimerRing],
	template: `
		<div
			class="player"
			[class.on-turn]="player().onTurn && !ring()"
			[class.offline]="!player().connected"
			[class.pulse]="pulsing()"
		>
			<span class="picture">
				<rq-avatar [name]="player().name" [seat]="player().seat" />
				@if (ring(); as time) {
					<rq-timer-ring [fraction]="time.fraction" [urgent]="time.urgent" />
				}
			</span>
			<p class="text">
				<span class="name" [title]="player().name">{{ player().name }}</span>
				<span class="count"
					><rq-rolling-count [value]="player().tiles" [delay]="countDelay()" />
					{{ player().tiles === 1 ? "tile" : "tiles" }}</span
				>
				@if (!player().connected) {
					<span class="away"><span class="visually-hidden">, </span>away</span>
				}
				@if (player().onTurn) {
					<span class="visually-hidden">, on turn</span>
				}
			</p>
			@if (player().onTurn) {
				<span class="rq-turn-marker" data-motion-key="turn" aria-hidden="true"></span>
			}
		</div>
	`,
	styleUrl: "./player-pill.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerPill {
	/** The player to show. */
	readonly player = input.required<Opponent>();
	/** What is left of the turn, whoever's turn it is, or `null` without a timer. */
	readonly time = input<TurnTime | null>(null);
	/** How long a new tile count waits, in ms: a drawn tile is still on its way. */
	readonly countDelay = input(0);
	/** The player just won: the pill pulses once when this becomes true. */
	readonly pulsing = input(false);

	protected readonly ring = computed(() => (this.player().onTurn ? this.time() : null));
}
