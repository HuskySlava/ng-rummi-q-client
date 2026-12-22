import {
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
import { Modal } from "../../../shared/a11y/modal";
import { FRAMES } from "../../../shared/motion/frames";
import { TEXT } from "../../../shared/text";
import { Avatar } from "../../../shared/ui/avatar/avatar";
import { MessageText } from "../../../shared/ui/message/message";
import { PlayerName } from "../../../shared/ui/player-name/player-name";
import type { GameOverView } from "../game-view";
import { CountUp } from "./count-up";

/**
 * The end of the game: a sheet from the bottom that says who won and why, with the scores and what
 * to do next. It lies above everything, so the confetti must be raised once it is open.
 */
@Component({
	selector: "app-game-over",
	imports: [Avatar, MessageText, Modal, PlayerName],
	templateUrl: "./game-over.html",
	styleUrl: "./game-over.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameOver implements OnInit {
	/** Who won, why, and the scores. */
	readonly result = input.required<GameOverView>();
	/** Whether I may start the next game. */
	readonly isHost = input(false);
	/** Whether I missed the end. */
	readonly endedAway = input(false);
	/** Whether the scores count up when the sheet opens. */
	readonly animateScores = input(false);
	/** Whether nothing may move. A win then glows, because there is no confetti. */
	readonly reducedMotion = input(false);
	/** The next game is asked for, and the server hasn't answered yet. */
	readonly rematchPending = input(false);
	/** Whether the server can be reached. */
	readonly connected = input(true);
	/** Why the last wish was refused, or `null`. */
	readonly error = input<string | null>(null);

	/** The sheet is open. */
	readonly opened = output<void>();
	/** Close the sheet, to see the table. */
	readonly dismiss = output<void>();
	/** Play again with the same players. */
	readonly rematch = output<void>();
	/** Leave the game. */
	readonly leave = output<void>();

	protected readonly words = TEXT.result;
	protected readonly common = TEXT.common;
	protected readonly endedAwayText = TEXT.lobbyErrors.endedAway;
	private readonly title = viewChild.required<ElementRef<HTMLElement>>("title");
	private readonly count = new CountUp(inject(FRAMES));

	constructor() {
		inject(DestroyRef).onDestroy(() => this.count.stop());
	}

	ngOnInit(): void {
		if (this.animateScores() && !this.reducedMotion()) {
			this.count.start();
		}
	}

	protected start(): void {
		// The sheet is still below the screen, and the page must not scroll there.
		this.title().nativeElement.focus({ preventScroll: true });
		this.opened.emit();
	}

	/** The score to show now. */
	protected shown(score: number): number {
		return this.reducedMotion() ? score : this.count.of(score);
	}
}
