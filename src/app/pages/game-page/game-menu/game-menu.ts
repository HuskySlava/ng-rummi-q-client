import {
	ChangeDetectionStrategy,
	Component,
	computed,
	inject,
	input,
	output,
	signal,
} from "@angular/core";
import { Modal } from "../../../shared/a11y/modal";
import { HowToPlay } from "../../../shared/how-to-play/how-to-play";
import { LayoutService } from "../../../shared/layout/layout.service";
import { SettingsSheet } from "../../../shared/settings/settings-sheet";
import { SoundButton } from "../../../shared/sound/sound-button/sound-button";
import { TEXT } from "../../../shared/text";
import { Icon } from "../../../shared/ui/icon/icon";
import { Sheet } from "../../../shared/ui/sheet/sheet";
import { type ShortcutAction, SHORTCUTS } from "../shortcuts.service";

/**
 * The menu of the game: all actions with their keys, reset the turn, sound, settings, how to play,
 * leave.
 */
@Component({
	selector: "app-game-menu",
	imports: [HowToPlay, Icon, Modal, SettingsSheet, Sheet, SoundButton],
	templateUrl: "./game-menu.html",
	styleUrl: "./game-menu.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameMenu {
	/** Whether there is a move to take back. */
	readonly canReset = input(false);
	/** The actions that are possible now. */
	readonly available = input<ReadonlySet<ShortcutAction>>(new Set<ShortcutAction>());
	/** Whether this game has hints. Without them there is no row for one. */
	readonly hints = input(true);

	/** Take back all moves of this turn. */
	readonly resetTurn = output<void>();
	/** Do what a key does. */
	readonly action = output<ShortcutAction>();
	/** Leave the game. */
	readonly leave = output<void>();

	protected readonly words = TEXT.menu;
	protected readonly common = TEXT.common;
	protected readonly shortcuts = computed(() =>
		this.hints() ? SHORTCUTS : SHORTCUTS.filter(({ action }) => action !== "hint"),
	);
	protected readonly open = signal(false);
	/** Without touch, Escape and a press outside are enough to close the menu. */
	protected readonly touch = inject(LayoutService).touch;

	/** What was opened from the menu, in its place. */
	protected readonly sheet = signal<"settings" | "how" | null>(null);

	protected close(): void {
		this.open.set(false);
	}

	/**
	 * The menu goes in the same render, and gives the focus back to its button. The sheet opens
	 * after that, so it gives the focus back there too.
	 */
	protected openSheet(sheet: "settings" | "how"): void {
		this.close();
		this.sheet.set(sheet);
	}

	/** The list fills the dialog, so a click on the dialog itself is one beside it. */
	protected clickBeside(event: Event, dialog: HTMLElement): void {
		if (event.target === dialog) {
			this.close();
		}
	}

	protected runAction(action: ShortcutAction): void {
		this.close();
		this.action.emit(action);
	}

	protected reset(): void {
		this.close();
		this.resetTurn.emit();
	}
}
