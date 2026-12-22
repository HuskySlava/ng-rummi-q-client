import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { Avatar } from "../../../shared/ui/avatar/avatar";
import type { Opponent } from "../game-view";
import { RollingCount } from "../rolling-count/rolling-count";

/** Another player in the top bar: name, tile count, and whether it is their turn. */
@Component({
	selector: "app-player-pill",
	imports: [Avatar, RollingCount],
	template: `
		<div
			class="player"
			[class.on-turn]="player().onTurn"
			[class.offline]="!player().connected"
			[class.pulse]="pulsing()"
		>
			<rq-avatar [name]="player().name" [seat]="player().seat" />
			<p class="text">
				<span class="name" [title]="player().name">{{ player().name }}</span>
				<span class="count"
					><rq-rolling-count [value]="player().tiles" [delay]="countDelay()" />
					{{ player().tiles === 1 ? "tile" : "tiles" }}</span
				>
				@if (player().onTurn) {
					<span class="visually-hidden">, on turn</span>
				}
				@if (!player().connected) {
					<span class="visually-hidden">, offline</span>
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
	/** How long a new tile count waits, in ms: a drawn tile is still on its way. */
	readonly countDelay = input(0);
	/** The player just won: the pill pulses once when this becomes true. */
	readonly pulsing = input(false);
}
