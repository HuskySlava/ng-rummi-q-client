import {
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	computed,
	effect,
	ElementRef,
	inject,
	input,
	linkedSignal,
	untracked,
	viewChild,
} from "@angular/core";
import { Router } from "@angular/router";
import type { TileId } from "../../game/tiles";
import { MotionService } from "../../shared/motion/motion.service";
import { ConfirmDialog } from "../../shared/ui/confirm-dialog/confirm-dialog";
import { TileStack } from "../../shared/ui/tile-stack/tile-stack";
import { Toast, type ToastMessage } from "../../shared/ui/toast/toast";
import { RoomConnection } from "../room-shell/room-connection";
import { DragLayer } from "./drag/drag-layer/drag-layer";
import { DragService } from "./drag/drag.service";
import { DropZone } from "./drag/drop-zone";
import { GameMenu } from "./game-menu/game-menu";
import { GameFinish } from "./game-over/game-finish.service";
import { GameOver } from "./game-over/game-over";
import { GameSounds } from "./game-sounds.service";
import { GameStore } from "./game-store";
import { GameTable } from "./game-table/game-table";
import { HintService } from "./hint.service";
import { GameMotion } from "./motion/game-motion";
import { PlayerPill } from "./player-pill/player-pill";
import { type ShortcutAction, ShortcutsService } from "./shortcuts.service";
import { TileRack } from "./tile-rack/tile-rack";
import { TurnClock } from "./turn-clock.service";
import { TurnControls } from "./turn-controls/turn-controls";

type View = "failed" | "connecting" | "lobby" | "game";

const NO_TILES: readonly TileId[] = [];

/** The game at `/game/:code`: the other players, the table, my rack and the buttons of my turn. */
@Component({
	selector: "app-game-page",
	imports: [
		ConfirmDialog,
		DragLayer,
		DropZone,
		GameMenu,
		GameOver,
		GameTable,
		PlayerPill,
		TileRack,
		TileStack,
		Toast,
		TurnControls,
	],
	templateUrl: "./game-page.html",
	styleUrl: "./game-page.css",
	providers: [
		GameStore,
		GameMotion,
		GameFinish,
		DragService,
		HintService,
		ShortcutsService,
		TurnClock,
		GameSounds,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: { "[class.rq-dragging]": "dragging()" },
})
export class GamePage {
	private readonly connection = inject(RoomConnection);
	private readonly drag = inject(DragService);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly router = inject(Router);
	protected readonly motion = inject(GameMotion);
	protected readonly store = inject(GameStore);
	protected readonly hints = inject(HintService);
	protected readonly finish = inject(GameFinish);
	protected readonly reducedMotion = inject(MotionService).reduced;
	private readonly shelf = viewChild<ElementRef<HTMLElement>>("shelf");

	/** Tiles slide apart only during a drag. After it, `GameMotion` moves them. */
	protected readonly dragging = computed(() => this.drag.dragged().length > 0);

	/** The lobby's code, from the address. An address may have it in lower case. */
	readonly code = input.required({ transform: (code: string) => code.toUpperCase() });

	/** The page is on its way to the lobby. */
	private leaving = false;

	protected readonly failure = this.connection.failure;
	protected readonly reconnecting = this.connection.reconnecting;
	protected readonly online = this.connection.online;

	/** After the end nobody's tiles are shown, also not mine. */
	protected readonly rack = computed(() => (this.store.result() ? NO_TILES : this.store.rack()));

	protected readonly view = computed((): View => {
		if (this.failure() !== null) {
			return "failed";
		}
		const status = this.connection.state()?.lobby.status;
		if (!status) {
			return "connecting";
		}
		return status === "waiting" ? "lobby" : "game";
	});

	/** Every refused action. The number is new each time, so the same text shows again. */
	protected readonly toast = computed((): ToastMessage | null => {
		const refusal = this.connection.refusal();
		return refusal && { id: refusal.count, text: refusal.error.message };
	});

	/** What the buttons, the keys and the menu can do now. */
	protected readonly available = computed((): ReadonlySet<ShortcutAction> => {
		const { store } = this;
		const playing = this.view() === "game" && store.result() === null;
		const possible: Record<ShortcutAction, boolean> = {
			draw: store.canDraw(),
			// Also while something is wrong: then the press shows what.
			end: store.mainAction().kind === "end",
			undo: store.canUndo(),
			sort: true,
			hint: store.isMyTurn() && !this.hints.coolingDown(),
			clear: store.selection().size > 0,
		};
		const actions = Object.keys(possible) as ShortcutAction[];
		return new Set(playing ? actions.filter((action) => possible[action]) : []);
	});

	/**
	 * The news of the game, or a hint when that is newer. A hint that goes leaves nothing behind, so
	 * old news isn't read again.
	 */
	private readonly news = linkedSignal<{ readonly game: string; readonly hint: string }, string>({
		source: () => ({ game: this.store.announcement(), hint: this.hints.announcement() }),
		computation: ({ game, hint }, previous) => {
			if (!previous || previous.source.game !== game) {
				return game;
			}
			return hint || (previous.source.hint ? "" : previous.value);
		},
	});

	/** What the one live region says. */
	protected readonly announcement = computed(() => {
		const view = this.view();
		if (view === "failed") {
			return this.failure();
		}
		if (this.reconnecting()) {
			return "Reconnecting…";
		}
		switch (view) {
			case "connecting":
				return "Connecting…";
			case "lobby":
				return "Opening the lobby…";
			case "game":
				return this.news();
		}
	});

	constructor() {
		inject(ShortcutsService).listen((action) => this.run(action));
		// It listens to the game by itself.
		inject(GameSounds);
		// The order matters: a new code resets the page before anything else looks at it.
		effect(() => {
			const code = this.code();
			untracked(() => {
				this.leaving = false;
				void this.connection.enter(code);
			});
		});
		effect(() => {
			if (this.view() === "lobby" && !this.leaving) {
				this.leaving = true;
				// Replaces the game, so Back doesn't return to it.
				const code = untracked(this.code);
				void this.router.navigate(["/lobby", code], { replaceUrl: true });
			}
		});
		// A moved tile is a new element, so the focus that was on the old one is lost.
		afterRenderEffect(() => {
			const moved = this.store.moved();
			if (moved) {
				this.host.nativeElement
					.querySelector<HTMLElement>(`[data-tile="${moved.tile}"]`)
					?.focus({ preventScroll: true });
			}
		});
		let wasOver = false;
		afterRenderEffect(() => {
			const isOver = this.store.result() !== null;
			if (wasOver && !isOver) {
				this.focusGame();
			}
			wasOver = isOver;
		});
	}

	/** The sheet with the result goes, and the focus that was in it must not get lost. */
	private focusGame(): void {
		const { ownerDocument } = this.host.nativeElement;
		const active = ownerDocument.activeElement;
		if (!active || active === ownerDocument.body || active.closest("app-game-over")) {
			untracked(this.shelf)?.nativeElement.focus({ preventScroll: true });
		}
	}

	/** Does what a button, a key or a row of the menu stands for, if it is possible now. */
	protected run(action: ShortcutAction): void {
		if (!this.available().has(action)) {
			return;
		}
		switch (action) {
			case "draw":
				this.store.requestDraw();
				break;
			case "end":
				this.endTurn();
				break;
			case "undo":
				this.store.undo();
				break;
			case "sort":
				this.store.toggleSort();
				break;
			case "hint":
				this.hints.show();
				break;
			case "clear":
				this.store.clearSelection();
				break;
		}
	}

	/** Ends my turn, or shows which melds are in the way. */
	private endTurn(): void {
		const action = this.store.mainAction();
		if (action.kind === "end" && action.blocked) {
			this.motion.shakeProblems();
		} else {
			this.store.endTurn();
		}
	}

	protected leave(): void {
		this.connection.leave();
	}

	protected goHome(): void {
		this.connection.goHome();
	}
}
