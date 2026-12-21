import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import type { GameOverView } from "../game-view";

/** The end of the game: who won, and the scores. */
@Component({
	selector: "app-game-over",
	template: `
		<h2>Game over</h2>
		<p class="winner">{{ result().title }}</p>
		<ol class="scores">
			@for (one of result().scores; track one.seat) {
				<li class="score">
					<span class="name">{{ one.name }}</span>
					<span>{{ one.score }}</span>
				</li>
			}
		</ol>
		<button type="button" class="btn btn-accent btn-lg" (click)="home.emit()">Back home</button>
	`,
	styleUrl: "./game-over.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameOver {
	/** Who won and the scores. */
	readonly result = input.required<GameOverView>();

	/** Go to the first screen. */
	readonly home = output<void>();
}
