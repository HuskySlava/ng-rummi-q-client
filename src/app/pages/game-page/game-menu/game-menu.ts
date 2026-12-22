import {
	ChangeDetectionStrategy,
	Component,
	DOCUMENT,
	ElementRef,
	inject,
	input,
	output,
	signal,
	viewChild,
} from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { SoundButton } from "../../../shared/sound/sound-button/sound-button";
import { ThemeButton } from "../../../shared/theme/theme-button";
import { Icon } from "../../../shared/ui/icon/icon";
import { type ShortcutAction, SHORTCUTS } from "../shortcuts.service";

/** The menu of the game: all actions with their keys, reset the turn, theme, sound, leave. */
@Component({
	selector: "app-game-menu",
	imports: [Icon, RouterLink, SoundButton, ThemeButton],
	templateUrl: "./game-menu.html",
	styleUrl: "./game-menu.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		"(document:click)": "clickAnywhere($event)",
		"(keydown.escape)": "escape($event)",
	},
})
export class GameMenu {
	private readonly document = inject(DOCUMENT);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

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

	private readonly toggleButton = viewChild.required<ElementRef<HTMLButtonElement>>("toggleButton");
	protected readonly open = signal(false);

	/** The page "How to play" comes later; its link shows as soon as the route exists. */
	protected readonly hasHowToPlay = inject(Router).config.some((route) => route.path === "how");

	protected close(): void {
		if (!this.open()) {
			return;
		}
		this.open.set(false);
		// Leaves the focus alone when the player has moved on to something else.
		const active = this.document.activeElement;
		if (
			active === null ||
			active === this.document.body ||
			this.host.nativeElement.contains(active)
		) {
			this.toggleButton().nativeElement.focus();
		}
	}

	protected clickAnywhere(event: Event): void {
		if (!(event.target instanceof Node && this.host.nativeElement.contains(event.target))) {
			this.close();
		}
	}

	/** Escape closes the menu, and does nothing else then. */
	protected escape(event: Event): void {
		if (this.open()) {
			event.preventDefault();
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
