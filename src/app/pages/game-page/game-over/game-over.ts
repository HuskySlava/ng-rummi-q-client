import {
	afterNextRender,
	ChangeDetectionStrategy,
	Component,
	DestroyRef,
	type ElementRef,
	inject,
	input,
	type OnInit,
	output,
	viewChild,
} from "@angular/core";
import { FRAMES } from "../../../shared/motion/frames";
import { Avatar } from "../../../shared/ui/avatar/avatar";
import type { GameOverView } from "../game-view";
import { CountUp } from "./count-up";

/**
 * The end of the game: a sheet from the bottom that says who won and why, with the scores and what
 * to do next. It isn't a `<dialog>`, because that would lie above the confetti.
 */
@Component({
	selector: "app-game-over",
	imports: [Avatar],
	templateUrl: "./game-over.html",
	styleUrl: "./game-over.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { role: "region", "aria-labelledby": "game-over-title" },
})
export class GameOver implements OnInit {
	/** Who won, why, and the scores. */
	readonly result = input.required<GameOverView>();
	/** Whether I may start the next game. */
	readonly isHost = input(false);
	/** Whether the scores count up when the sheet opens. */
	readonly animateScores = input(false);
	/** Whether nothing may move. A win then glows, because there is no confetti. */
	readonly reducedMotion = input(false);
	/** The next game is asked for, and the server hasn't answered yet. */
	readonly rematchPending = input(false);
	/** Whether the server can be reached. */
	readonly connected = input(true);

	/** Play again with the same players. */
	readonly rematch = output<void>();
	/** Leave the game. */
	readonly leave = output<void>();

	private readonly title = viewChild.required<ElementRef<HTMLElement>>("title");
	private readonly count = new CountUp(inject(FRAMES));

	constructor() {
		// The sheet is still below the screen, and the page must not scroll there.
		afterNextRender(() => this.title().nativeElement.focus({ preventScroll: true }));
		inject(DestroyRef).onDestroy(() => this.count.stop());
	}

	ngOnInit(): void {
		if (this.animateScores() && !this.reducedMotion()) {
			this.count.start();
		}
	}

	/** The score to show now. */
	protected shown(score: number): number {
		return this.reducedMotion() ? score : this.count.of(score);
	}
}
