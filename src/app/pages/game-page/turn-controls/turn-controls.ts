import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import { FIRST_MELD_MIN, type SortBy } from "../../../game/draft";
import { TEXT } from "../../../shared/text";
import { Icon } from "../../../shared/ui/icon/icon";
import { MessageText } from "../../../shared/ui/message/message";
import type { MainAction } from "../game-view";
import { MainButton } from "../main-button/main-button";

const SORT_LABELS: Record<SortBy, string> = {
	color: TEXT.actions.sortByColor,
	number: TEXT.actions.sortByNumber,
	sets: TEXT.actions.sortIntoSets,
};

/**
 * The buttons of my turn: draw or end the turn, undo, sort and hint. They are in a column, or in one
 * row inside of an element with the class `buttons-below`.
 */
@Component({
	selector: "app-turn-controls",
	imports: [Icon, MainButton, MessageText],
	templateUrl: "./turn-controls.html",
	styleUrl: "./turn-controls.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TurnControls {
	/** What the main button does, or whom I wait for. */
	readonly action = input.required<MainAction>();
	/** What my first melds are worth so far, or `null` to show nothing. */
	readonly firstMeld = input<number | null>(null);
	/** Whether there is a move to take back. */
	readonly canUndo = input(false);
	/** What the next sort is by. */
	readonly sortBy = input<SortBy>("color");
	/** Whether this game has hints. Without them there is no button for one. */
	readonly hints = input(true);
	/** Whether the last hint was too recent for another one. */
	readonly hintCooling = input(false);
	/** Whether a hint is shown, so that the next press plays it. */
	readonly hintPlayable = input(false);
	/** Whether nothing can be done now, because there is no connection. */
	readonly locked = input(false);

	/** End my turn by drawing. */
	readonly draw = output<void>();
	/**
	 * End my turn with the table as it is. Also comes while the action is blocked, so that the
	 * parent can show what is wrong.
	 */
	readonly endTurn = output<void>();
	/** Take back the last move. */
	readonly undo = output<void>();
	/** Sort my rack. */
	readonly sort = output<void>();
	/** Suggest a move, or play the one that is shown. Also comes while it is too early for one. */
	readonly hint = output<void>();
	/** Show me the first meld that is wrong. */
	readonly fix = output<void>();

	protected readonly words = TEXT.actions;
	protected readonly firstMeldMin = FIRST_MELD_MIN;
	protected readonly meter = computed(() => {
		const points = this.firstMeld();
		return points === null ? "" : TEXT.actions.firstMeld(points, FIRST_MELD_MIN);
	});
	protected readonly sortLabel = computed(() => SORT_LABELS[this.sortBy()]);
	protected readonly turn = computed(() => {
		const action = this.action();
		return action.kind === "waiting" ? null : action;
	});
	protected readonly waitingFor = computed(() => {
		const action = this.action();
		return TEXT.common.waitingFor(action.kind === "waiting" ? action.name : "");
	});

	protected pressMain(): void {
		if (this.action().kind === "draw") {
			this.draw.emit();
		} else {
			this.endTurn.emit();
		}
	}
}
