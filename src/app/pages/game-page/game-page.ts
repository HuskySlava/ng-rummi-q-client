import {
	afterRenderEffect,
	ChangeDetectionStrategy,
	Component,
	computed,
	effect,
	ElementRef,
	inject,
	input,
	untracked,
} from "@angular/core";
import { Router } from "@angular/router";
import { TileStack } from "../../shared/ui/tile-stack/tile-stack";
import { Toast, type ToastMessage } from "../../shared/ui/toast/toast";
import { RoomConnection } from "../room-shell/room-connection";
import { DragLayer } from "./drag/drag-layer/drag-layer";
import { DragService } from "./drag/drag.service";
import { DropZone } from "./drag/drop-zone";
import { GameMenu } from "./game-menu/game-menu";
import { GameOver } from "./game-over/game-over";
import { GameStore } from "./game-store";
import { GameTable } from "./game-table/game-table";
import { GameMotion } from "./motion/game-motion";
import { PlayerPill } from "./player-pill/player-pill";
import { TileRack } from "./tile-rack/tile-rack";
import { TurnControls } from "./turn-controls/turn-controls";

type View = "failed" | "connecting" | "lobby" | "game";

/** The game at `/game/:code`: the other players, the table, my rack and the buttons of my turn. */
@Component({
	selector: "app-game-page",
	imports: [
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
	providers: [GameStore, GameMotion, DragService],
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

	/** Tiles slide apart only during a drag. After it, `GameMotion` moves them. */
	protected readonly dragging = computed(() => this.drag.dragged().length > 0);

	/** The lobby's code, from the address. An address may have it in lower case. */
	readonly code = input.required({ transform: (code: string) => code.toUpperCase() });

	/** The page is on its way to the lobby. */
	private leaving = false;

	protected readonly failure = this.connection.failure;
	protected readonly reconnecting = this.connection.reconnecting;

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
				return this.store.announcement();
		}
	});

	constructor() {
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
	}

	/** Ends my turn, or shows which melds are in the way. */
	protected endTurn(): void {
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
