import { ChangeDetectionStrategy, Component, inject, input, output, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { Modal } from "../../../shared/a11y/modal";
import { SoundButton } from "../../../shared/sound/sound-button/sound-button";
import { ThemeButton } from "../../../shared/theme/theme-button";
import { Icon } from "../../../shared/ui/icon/icon";
import { type ShortcutAction, SHORTCUTS } from "../shortcuts.service";

/** The menu of the game: all actions with their keys, reset the turn, theme, sound, leave. */
@Component({
	selector: "app-game-menu",
	imports: [Icon, Modal, RouterLink, SoundButton, ThemeButton],
	templateUrl: "./game-menu.html",
	styleUrl: "./game-menu.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameMenu {
	/** Whether there is a move to take back. */
	readonly canReset = input(false);
	/** The actions that are possible now. */
	readonly available = input<ReadonlySet<ShortcutAction>>(new Set<ShortcutAction>());

	/** Take back all moves of this turn. */
	readonly resetTurn = output<void>();
	/** Do what a key does. */
	readonly action = output<ShortcutAction>();
	/** Leave the game. */
	readonly leave = output<void>();

	protected readonly shortcuts = SHORTCUTS;
	protected readonly open = signal(false);

	/** The page "How to play" comes later; its link shows as soon as the route exists. */
	protected readonly hasHowToPlay = inject(Router).config.some((route) => route.path === "how");

	protected close(): void {
		this.open.set(false);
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
