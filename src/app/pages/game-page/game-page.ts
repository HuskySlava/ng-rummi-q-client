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
import { LayoutService } from "../../shared/layout/layout.service";
import { MotionService } from "../../shared/motion/motion.service";
import { ConfirmDialog } from "../../shared/ui/confirm-dialog/confirm-dialog";
import { TileStack } from "../../shared/ui/tile-stack/tile-stack";
import { ToastService } from "../../shared/ui/toast/toast.service";
import { RoomConnection } from "../room-shell/room-connection";
import { ConnectionNotice } from "./connection-banner/connection-notice.service";
import { DragLayer } from "./drag/drag-layer/drag-layer";
import { DragService } from "./drag/drag.service";
import { DropZone } from "./drag/drop-zone";
import { FinalError } from "./final-error/final-error";
import { GameMenu } from "./game-menu/game-menu";
import { GameFinish } from "./game-over/game-finish.service";
import { GameOver } from "./game-over/game-over";
import { GameSounds } from "./game-sounds.service";
import { GameStore } from "./game-store";
import { GameTable } from "./game-table/game-table";
import { HintService } from "./hint.service";
import { LeaveGuard } from "./leave-guard.service";
import { GameMotion } from "./motion/game-motion";
import { PlayerPill } from "./player-pill/player-pill";
import { type ShortcutAction, ShortcutsService } from "./shortcuts.service";
import { TileRack } from "./tile-rack/tile-rack";
import { TurnClock } from "./turn-clock.service";
import { TurnControls } from "./turn-controls/turn-controls";
import { TurnNews } from "./turn-news.service";
import { TurnTitle } from "./turn-title.service";

type View = "failed" | "connecting" | "lobby" | "game";

/** Words for the live region. With a new id they are read, also when they are the same. */
interface Announcement {
	readonly id: number;
	readonly text: string;
}

/** Something that can be news. Another object is another piece of news. */
interface Spoken {
	readonly text: string;
}

const NO_TILES: readonly TileId[] = [];

/** The game at `/game/:code`: the other players, the table, my rack and the buttons of my turn. */
@Component({
	selector: "app-game-page",
	imports: [
		ConfirmDialog,
		DragLayer,
		DropZone,
		FinalError,
		GameMenu,
		GameOver,
		GameTable,
		PlayerPill,
		TileRack,
		TileStack,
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
		ConnectionNotice,
		LeaveGuard,
		TurnNews,
		TurnTitle,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		"[class.rq-dragging]": "dragging()",
		"[class.buttons-below]": "buttonsBelow()",
		"[class.buttons-side]": "!buttonsBelow()",
	},
})
export class GamePage {
	private readonly connection = inject(RoomConnection);
	private readonly drag = inject(DragService);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly layout = inject(LayoutService);
	private readonly router = inject(Router);
	private readonly toasts = inject(ToastService);
	protected readonly motion = inject(GameMotion);
	protected readonly store = inject(GameStore);
	protected readonly clock = inject(TurnClock);
	protected readonly news = inject(TurnNews);
	protected readonly notice = inject(ConnectionNotice);
	protected readonly hints = inject(HintService);
	protected readonly finish = inject(GameFinish);
	protected readonly reducedMotion = inject(MotionService).reduced;
	private readonly shelf = viewChild<ElementRef<HTMLElement>>("shelf");

	/** Tiles slide apart only during a drag. After it, `GameMotion` moves them. */
	protected readonly dragging = computed(() => this.drag.dragged().length > 0);

	/** On an upright phone the buttons are under the rack, and everywhere else beside it. */
	protected readonly buttonsBelow = computed(
		() => this.layout.compact() && this.layout.orientation() === "portrait",
	);

	/** The lobby's code, from the address. An address may have it in lower case. */
	readonly code = input.required({ transform: (code: string) => code.toUpperCase() });

	/** The page is on its way to the lobby. */
	private leaving = false;

	protected readonly failure = this.connection.failure;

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

	/** What the buttons, the keys and the menu can do now. */
	protected readonly available = computed((): ReadonlySet<ShortcutAction> => {
		const { store } = this;
		const playing = this.view() === "game" && store.result() === null;
		const possible: Record<ShortcutAction, boolean> = {
			draw: store.canDraw(),
			// Also while something is wrong: then the press shows what.
			end: store.mainAction().kind === "end",
			undo: store.canUndo(),
			sort: store.connected(),
			hint: store.editable() && !this.hints.coolingDown(),
			clear: store.selection().size > 0,
		};
		const actions = Object.keys(possible) as ShortcutAction[];
		return new Set(playing ? actions.filter((action) => possible[action]) : []);
	});

	// Each is the same object for as long as its text is the same.
	private readonly spokenNotice = computed(() => spoken(this.notice.text()));
	private readonly spokenGame = computed(() => spoken(this.store.announcement()));
	private readonly spokenHint = computed(() => spoken(this.hints.announcement()));
	/**
	 * All that is new: the connection, a toast, the game or a hint. What goes leaves nothing behind,
	 * so old news isn't read again.
	 */
	private readonly latest = linkedSignal<readonly (Spoken | null)[], Announcement>({
		source: () => [
			this.spokenNotice(),
			this.toasts.toast(),
			this.spokenGame(),
			this.spokenHint(),
		],
		computation: (now, previous) => {
			const changed = now.filter((one, index) => !previous || one !== previous.source[index]);
			if (previous && changed.length === 0) {
				return previous.value;
			}
			const text = joinTexts(changed.filter((one) => one !== null));
			return { id: (previous?.value.id ?? 0) + 1, text };
		},
	});

	/** What the one live region says. */
	protected readonly announcement = computed((): Announcement => {
		switch (this.view()) {
			case "failed":
				return { id: 0, text: this.failure() ?? "" };
			case "connecting":
				return { id: 0, text: this.notice.text() ?? "Connecting…" };
			case "lobby":
				return { id: 0, text: this.notice.text() ?? "Opening the lobby…" };
			case "game":
				return this.latest();
		}
	});

	constructor() {
		inject(ShortcutsService).listen((action) => this.run(action));
		// They follow the game by themselves.
		inject(GameSounds);
		inject(LeaveGuard);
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
		effect(() => {
			if (!this.store.connected()) {
				untracked(() => this.drag.cancel());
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

function spoken(text: string | null): Spoken | null {
	return text ? { text } : null;
}

/** Puts several texts in a row, with a full stop after those that end with a word. */
function joinTexts(parts: readonly Spoken[]): string {
	return parts
		.map(({ text }, index) => (index < parts.length - 1 && /\w$/.test(text) ? `${text}.` : text))
		.join(" ");
}
