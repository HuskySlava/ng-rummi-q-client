import {
	afterNextRender,
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	effect,
	ElementRef,
	inject,
	Injector,
	input,
	linkedSignal,
	untracked,
	viewChild,
} from "@angular/core";
import { Router } from "@angular/router";
import { firstNewMeld, firstSeamMeld } from "../../game/coach";
import type { TileId } from "../../game/tiles";
import { AnnounceService } from "../../shared/a11y/announce.service";
import { Coach } from "../../shared/coach/coach-service";
import { LayoutService } from "../../shared/layout/layout.service";
import { MotionService } from "../../shared/motion/motion.service";
import { TEXT } from "../../shared/text";
import { ConfirmDialog } from "../../shared/ui/confirm-dialog/confirm-dialog";
import { EmptyState } from "../../shared/ui/empty-state/empty-state";
import { MessageText } from "../../shared/ui/message/message";
import type { Message } from "../../shared/ui/message/message-parts";
import { TileStack } from "../../shared/ui/tile-stack/tile-stack";
import { RoomConnection } from "../room-shell/room-connection";
import { ArrangeSender } from "./arrange-sender.service";
import { CoachTip } from "./coach-tip/coach-tip";
import { ConnectionNotice } from "./connection-banner/connection-notice.service";
import { DragLayer } from "./drag/drag-layer/drag-layer";
import { DragService } from "./drag/drag.service";
import { DropZone } from "./drag/drop-zone";
import { FinalError } from "./final-error/final-error";
import { GameAnnouncer } from "./game-announcer.service";
import { GameMenu } from "./game-menu/game-menu";
import { GameFinish } from "./game-over/game-finish.service";
import { GameOver } from "./game-over/game-over";
import { GameSounds } from "./game-sounds.service";
import { GameStore } from "./game-store";
import { GameTable } from "./game-table/game-table";
import { HintService } from "./hint.service";
import { KeyboardPlay } from "./keyboard-play.service";
import { LeaveGuard } from "./leave-guard.service";
import { GameMotion } from "./motion/game-motion";
import { PlayerPill } from "./player-pill/player-pill";
import { type ShortcutAction, ShortcutsService } from "./shortcuts.service";
import { TileRack } from "./tile-rack/tile-rack";
import { TurnClock } from "./turn-clock.service";
import { TurnControls } from "./turn-controls/turn-controls";
import { TurnLine } from "./turn-line/turn-line";
import { TurnNews } from "./turn-news.service";
import { TurnTitle } from "./turn-title.service";

type View = "failed" | "connecting" | "lobby" | "game";

const NO_TILES: readonly TileId[] = [];

/** The game at `/game/:code`: the players, the table, my rack and the buttons of my turn. */
@Component({
	selector: "app-game-page",
	imports: [
		CoachTip,
		ConfirmDialog,
		DragLayer,
		DropZone,
		EmptyState,
		FinalError,
		GameMenu,
		GameOver,
		GameTable,
		MessageText,
		PlayerPill,
		TileRack,
		TileStack,
		TurnControls,
		TurnLine,
	],
	templateUrl: "./game-page.html",
	styleUrl: "./game-page.css",
	providers: [
		GameStore,
		GameMotion,
		GameFinish,
		DragService,
		KeyboardPlay,
		HintService,
		ShortcutsService,
		TurnClock,
		GameSounds,
		ArrangeSender,
		ConnectionNotice,
		LeaveGuard,
		TurnNews,
		TurnTitle,
		GameAnnouncer,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		"[class.rq-dragging]": "dragging()",
		"[class.buttons-below]": "buttonsBelow()",
		"[class.buttons-side]": "!buttonsBelow()",
	},
})
export class GamePage {
	private readonly announce = inject(AnnounceService);
	private readonly coach = inject(Coach);
	private readonly injector = inject(Injector);
	private readonly connection = inject(RoomConnection);
	private readonly drag = inject(DragService);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly keyboard = inject(KeyboardPlay);
	private readonly layout = inject(LayoutService);
	private readonly router = inject(Router);
	protected readonly motion = inject(GameMotion);
	protected readonly store = inject(GameStore);
	protected readonly clock = inject(TurnClock);
	protected readonly news = inject(TurnNews);
	protected readonly notice = inject(ConnectionNotice);
	protected readonly hints = inject(HintService);
	protected readonly finish = inject(GameFinish);
	protected readonly reducedMotion = inject(MotionService).reduced;
	private readonly announcer = inject(GameAnnouncer);
	private readonly tileRack = viewChild(TileRack);

	protected readonly words = TEXT.game;
	protected readonly common = TEXT.common;
	protected readonly appName = TEXT.appName;
	protected readonly yourTurn = TEXT.titles.yourTurn;
	protected readonly keysHelp = TEXT.game.keysHelp.join(" ");

	/** Tiles slide apart only while some are held. After it, `GameMotion` moves them. */
	protected readonly dragging = computed(
		() => this.drag.dragged().length > 0 || this.keyboard.holding(),
	);

	/** On an upright phone the buttons are under the rack, and everywhere else beside it. */
	protected readonly buttonsBelow = computed(
		() => this.layout.compact() && this.layout.orientation() === "portrait",
	);

	/** The lobby's code, from the address. An address may have it in lower case. */
	readonly code = input.required({ transform: (code: string) => code.toUpperCase() });

	/** The page is on its way to the lobby. */
	private leaving = false;

	protected readonly failure = this.connection.failure;
	protected readonly gone = this.connection.gone;
	protected readonly goneHelp = this.connection.goneHelp;
	protected readonly endedAway = this.connection.endedAway;

	/**
	 * The tip of my first game to show now. Not while tiles are held, and not under a dialog. The one
	 * about seams also waits while tiles are selected, because then there are none.
	 */
	protected readonly tip = computed(() => {
		const free = this.store.editable() && !this.dragging() && !this.announce.dialogOpen();
		const tip = free ? this.coach.tip() : null;
		return tip === "seam" && this.store.selection().size > 0 ? null : tip;
	});
	/** The meld that the tip is about, if it is about one. */
	protected readonly tipMeld = computed(() => {
		const draft = this.store.draft();
		return draft && (this.tip() === "seam" ? firstSeamMeld(draft) : firstNewMeld(draft));
	});

	/** After the end nobody's tiles are shown, also not mine. */
	protected readonly rack = computed(() => (this.store.result() ? NO_TILES : this.store.rack()));

	/** Whether the player closed the sheet with the result, to look at the table. */
	protected readonly resultClosed = linkedSignal({
		source: () => this.store.result() !== null,
		computation: () => false,
	});
	/** The result while its sheet is open. */
	protected readonly shownResult = computed(() =>
		this.resultClosed() ? null : this.store.result(),
	);
	/** Why the server refused something after the end. A toast would be under the sheet. */
	protected readonly resultError = linkedSignal<
		{ readonly over: boolean; readonly refusal: ReturnType<RoomConnection["refusal"]> },
		string | null
	>({
		source: () => ({
			over: this.store.result() !== null,
			refusal: this.connection.refusal(),
		}),
		computation: ({ over, refusal }, previous) => {
			if (!over || !previous?.source.over) {
				return null;
			}
			return refusal === previous.source.refusal
				? previous.value
				: (refusal?.error.message ?? null);
		},
	});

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

	/** What the pill on the table says: the hint while there is one, otherwise the news. */
	protected readonly pill = computed(
		(): { readonly id: string | number; readonly text: Message } | null => {
			const text = this.hints.text();
			return text ? { id: text, text } : this.news.line();
		},
	);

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
			hint: store.hintsOffered() && store.editable() && !this.hints.coolingDown(),
			clear: store.selection().size > 0,
		};
		const actions = Object.keys(possible) as ShortcutAction[];
		return new Set(playing ? actions.filter((action) => possible[action]) : []);
	});

	/** What to say while there is no game to see. */
	private readonly status = computed(() => {
		switch (this.view()) {
			case "failed":
				return this.failure() ?? "";
			case "connecting":
				return TEXT.common.connecting;
			case "lobby":
				return TEXT.game.opening;
			case "game":
				return "";
		}
	});

	constructor() {
		inject(ShortcutsService).listen((action) => this.run(action));
		// They follow the game by themselves.
		inject(GameSounds);
		inject(ArrangeSender);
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
			const status = this.status();
			untracked(() => this.announce.say(status));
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
		effect(() => {
			const state = this.connection.state();
			const draft = this.store.draft();
			untracked(() => this.coach.follow(state, draft));
		});
		inject(DestroyRef).onDestroy(() => this.coach.follow(null, null));
		// A moved tile is a new element, so the focus that was on the old one is lost.
		afterRenderEffect(() => {
			const moved = this.store.moved();
			if (moved) {
				this.host.nativeElement
					.querySelector<HTMLElement>(`[data-tile="${moved.tile}"]`)
					?.focus({ preventScroll: true });
			}
		});
	}

	/** The link "Skip to your rack". As a real link it would leave the page. */
	protected skipToRack(event: Event): void {
		event.preventDefault();
		this.tileRack()?.focusTile();
	}

	/** A button of the tip was pressed. The focus goes on to the rack if the tip had it. */
	protected closeTip(how: "gotIt" | "skip"): void {
		const element = this.host.nativeElement;
		const hadFocus = element.querySelector("app-coach-tip :focus") !== null;
		this.coach[how]();
		if (!hadFocus) {
			return;
		}
		afterNextRender(
			() => {
				// Another tip can be there now, and its buttons keep the focus.
				if (!element.querySelector("app-coach-tip")) {
					this.tileRack()?.focusTile();
				}
			},
			{ injector: this.injector },
		);
	}

	protected resultOpened(): void {
		this.finish.sheetOpened();
		this.announcer.resultOpened();
	}

	protected rematch(): void {
		this.resultError.set(null);
		this.store.rematch();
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
				this.hints.press();
				break;
			case "clear":
				this.store.clearSelection();
				break;
		}
	}

	/** Ends my turn, or shows and says which melds are in the way. */
	private endTurn(): void {
		const action = this.store.mainAction();
		if (action.kind === "end" && action.blocked) {
			this.motion.shakeProblems();
			this.announcer.refuseEnd(action.reason);
		} else {
			this.store.endTurn();
		}
	}

	/** Leads to the first meld that is wrong: shows it, gives it the focus and says why. */
	protected showProblem(): void {
		const [meld] = this.store.meldProblems().keys();
		if (meld === undefined) {
			return;
		}
		this.motion.showMeld(meld);
		this.host.nativeElement
			.querySelector<HTMLElement>(`[data-meld="${meld}"] [data-tile]`)
			?.focus({ preventScroll: true });
		this.announcer.sayProblem(meld);
	}

	protected leave(): void {
		this.connection.leave();
	}

	protected goHome(): void {
		this.connection.goHome();
	}
}
