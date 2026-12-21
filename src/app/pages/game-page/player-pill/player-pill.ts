import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { Avatar } from "../../../shared/ui/avatar/avatar";
import type { Opponent } from "../game-view";

/** Another player in the top bar: name, tile count, and whether it is their turn. */
@Component({
	selector: "app-player-pill",
	imports: [Avatar],
	template: `
		<div
			class="player"
			[class.on-turn]="player().onTurn"
			[class.offline]="!player().connected"
		>
			<rq-avatar [name]="player().name" [seat]="player().seat" />
			<p class="text">
				<span class="name" [title]="player().name">{{ player().name }}</span>
				<span class="count">{{ player().tiles }} {{ player().tiles === 1 ? "tile" : "tiles" }}</span>
				@if (player().onTurn) {
					<span class="visually-hidden">, on turn</span>
				}
				@if (!player().connected) {
					<span class="visually-hidden">, offline</span>
				}
			</p>
		</div>
	`,
	styleUrl: "./player-pill.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerPill {
	/** The player to show. */
	readonly player = input.required<Opponent>();
}
