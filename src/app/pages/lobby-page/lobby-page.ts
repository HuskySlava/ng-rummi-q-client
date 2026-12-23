import {
	ChangeDetectionStrategy,
	Component,
	computed,
	effect,
	inject,
	input,
	signal,
	untracked,
} from "@angular/core";
import { Router } from "@angular/router";
import { AnnounceService } from "../../shared/a11y/announce.service";
import { GameSocket, type SocketStatus } from "../../shared/api/game-socket";
import type { GameAction, StateMessage } from "../../shared/api/protocol";
import { TEXT } from "../../shared/text";
import { EmptyState } from "../../shared/ui/empty-state/empty-state";
import { Icon } from "../../shared/ui/icon/icon";
import { RoomConnection } from "../room-shell/room-connection";
import { Invite } from "./invite/invite";
import { botCount, SEATS_TOTAL, seatSlots, startProblem } from "./lobby-view";
import { SeatCard } from "./seat-card/seat-card";

/**
 * How far "Play with bots" is: `wanted` before the first state, `asked` once the bots are ordered,
 * `started` once `start` is sent. `off` is the normal lobby.
 */
type Setup = "off" | "wanted" | "asked" | "started";

type View = "failed" | "setup" | "opening" | "connecting" | "lobby";

/** The waiting room at `/lobby/:code`: invite people, add bots, get ready and start. */
@Component({
	selector: "app-lobby-page",
	imports: [EmptyState, Icon, Invite, SeatCard],
	templateUrl: "./lobby-page.html",
	styleUrl: "./lobby-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LobbyPage {
	private readonly announce = inject(AnnounceService);
	private readonly connection = inject(RoomConnection);
	private readonly router = inject(Router);
	private readonly socket = inject(GameSocket);

	/** The lobby's code, from the address. An address may have it in lower case. */
	readonly code = input.required({ transform: (code: string) => code.toUpperCase() });
	/** How many bots to start with at once, from `?bots=`. */
	readonly bots = input(0, { transform: botCount });

	/** The latest state of this lobby. The socket may still hold one of another lobby. */
	private readonly state = computed(() => {
		const state = this.socket.state();
		return state?.lobby.code === this.code() ? state : null;
	});

	private readonly setup = signal<Setup>("off");
	/** How many bots there must be before the game starts by itself. */
	private botsNeeded = 0;
	/** The page is on its way to another screen and must do nothing more. */
	private leaving = false;

	protected readonly words = TEXT.lobby;
	protected readonly common = TEXT.common;
	protected readonly failure = this.connection.failure;
	protected readonly goneHelp = this.connection.goneHelp;
	/** Why the last action was refused. */
	protected readonly notice = signal<string | null>(null);

	protected readonly online = this.connection.online;
	protected readonly reconnecting = this.connection.reconnecting;

	protected readonly view = computed((): View => {
		const state = this.state();
		if (this.failure() !== null) {
			return "failed";
		}
		if (this.setup() !== "off") {
			return "setup";
		}
		if (!state) {
			return "connecting";
		}
		return state.lobby.status === "waiting" ? "lobby" : "opening";
	});

	protected readonly slots = computed(() => {
		const state = this.state();
		return state ? seatSlots(state) : [];
	});
	private readonly me = computed(() => this.slots().find((slot) => slot.taken && slot.isYou));
	protected readonly ready = computed(() => {
		const me = this.me();
		return me?.taken === true && me.ready;
	});
	protected readonly isHost = computed(() => {
		const me = this.me();
		return me?.taken === true && me.isHost;
	});
	/** Why the game can't start now, or `null` when it can. */
	protected readonly startReason = computed(() => {
		if (!this.online()) {
			return TEXT.common.reconnecting;
		}
		const state = this.state();
		return state ? startProblem(state) : null;
	});
	protected readonly canStart = computed(() => this.startReason() === null);

	/**
	 * The time per turn, in words, and also that there are no hints and that the tile counts are
	 * hidden, when that is so. All of it was chosen when the lobby was created.
	 */
	protected readonly turnTime = computed(() => {
		const state = this.state();
		if (!state) {
			return "";
		}
		const { turn_seconds, hints, tile_counts } = state.lobby;
		const time = TEXT.lobby.turnTime(turn_seconds);
		const line = hints === false ? TEXT.lobby.withoutHints(time) : time;
		return tile_counts === false ? TEXT.lobby.hiddenCounts(line) : line;
	});

	/** What a screen reader says about the lobby. */
	private readonly announcement = computed(() => {
		const view = this.view();
		if (view === "failed") {
			return this.failure() ?? "";
		}
		if (this.reconnecting()) {
			return TEXT.common.reconnecting;
		}
		switch (view) {
			case "setup":
				return TEXT.lobby.settingUp;
			case "opening":
				return TEXT.lobby.opening;
			case "connecting":
				return TEXT.common.connecting;
			case "lobby": {
				const taken = this.slots().filter((slot) => slot.taken);
				const ready = taken.filter((slot) => slot.ready);
				return TEXT.lobby.players(taken.length, SEATS_TOTAL, ready.length);
			}
		}
	});

	constructor() {
		// The order matters: a new code resets the page before anything else looks at it.
		effect(() => {
			const code = this.code();
			untracked(() => this.enter(code));
		});
		effect(() => {
			const state = this.state();
			untracked(() => this.stateChanged(state));
		});
		effect(() => {
			const refusal = this.connection.refusal();
			untracked(() => {
				if (refusal && !this.leaving) {
					this.setup.set("off");
					this.notice.set(refusal.error.message);
					this.announce.say(refusal.error.message);
				}
			});
		});
		effect(() => {
			const state = this.state();
			const status = this.socket.status();
			untracked(() => this.continueSetup(state, status));
		});
		effect(() => {
			const text = this.announcement();
			untracked(() => this.announce.say(text));
		});
	}

	protected toggleReady(): void {
		this.act({ type: "ready", ready: !this.ready() });
	}

	protected addBot(): void {
		this.act({ type: "add_bot" });
	}

	protected removeBot(seat: number): void {
		this.act({ type: "remove_bot", seat });
	}

	protected start(): void {
		this.act({ type: "start" });
	}

	protected leave(): void {
		this.leaving = true;
		this.connection.leave();
	}

	protected goHome(): void {
		this.connection.goHome();
	}

	private act(message: GameAction): void {
		this.notice.set(null);
		this.socket.send(message);
	}

	/** Starts the page again for the lobby with this code. */
	private enter(code: string): void {
		this.leaving = false;
		this.notice.set(null);
		this.setup.set(this.bots() > 0 ? "wanted" : "off");
		void this.connection.enter(code);
	}

	private stateChanged(state: StateMessage | null): void {
		if (!state || this.leaving) {
			return;
		}
		this.notice.set(null);
		if (state.lobby.status !== "waiting") {
			this.leaving = true;
			// Replaces the lobby, so Back doesn't return to it.
			void this.router.navigate(["/game", this.code()], { replaceUrl: true });
		}
	}

	/** "Play with bots": adds the bots, sets me ready and starts, each of them once. */
	private continueSetup(state: StateMessage | null, status: SocketStatus): void {
		if (this.setup() === "off" || this.leaving || state?.lobby.status !== "waiting") {
			return;
		}
		if (this.setup() === "wanted") {
			if (status !== "open") {
				return;
			}
			if (!this.isHost()) {
				this.setup.set("off");
				return;
			}
			this.orderBots(state);
		}
		// What was sent before a drop may be lost, and another player may need time.
		const someoneElseWaits = state.seats.some(
			(seat) => !seat.bot && !seat.ready && seat.seat !== state.you.seat,
		);
		if (status !== "open" || someoneElseWaits) {
			this.setup.set("off");
			return;
		}
		if (
			this.setup() === "asked" &&
			countBots(state) >= this.botsNeeded &&
			startProblem(state) === null
		) {
			this.setup.set("started");
			this.socket.send({ type: "start" });
		}
	}

	private orderBots(state: StateMessage): void {
		const present = countBots(state);
		const free = SEATS_TOTAL - state.seats.length;
		const missing = Math.min(Math.max(this.bots() - present, 0), free);
		this.botsNeeded = present + missing;
		this.setup.set("asked");
		// Without `?bots=` in the address, a reload can't do this again.
		void this.router.navigate(["/lobby", this.code()], { replaceUrl: true });
		for (let i = 0; i < missing; i++) {
			this.socket.send({ type: "add_bot" });
		}
		if (!this.ready()) {
			this.socket.send({ type: "ready", ready: true });
		}
	}
}

function countBots(state: StateMessage): number {
	return state.seats.filter((seat) => seat.bot).length;
}
