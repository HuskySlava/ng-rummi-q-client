import {
	ChangeDetectionStrategy,
	Component,
	computed,
	DestroyRef,
	effect,
	inject,
	input,
	signal,
	untracked,
} from "@angular/core";
import { Router } from "@angular/router";
import { toApiError } from "../../shared/api/api-error";
import { GameSocket, type SocketStatus } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { GameAction, ProtocolError, StateMessage } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { Icon } from "../../shared/ui/icon/icon";
import { Invite } from "./invite/invite";
import { botCount, finalErrorText, SEATS_TOTAL, seatSlots, startProblem } from "./lobby-view";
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
	imports: [Icon, Invite, SeatCard],
	templateUrl: "./lobby-page.html",
	styleUrl: "./lobby-page.css",
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LobbyPage {
	private readonly api = inject(LobbyApi);
	private readonly destroyRef = inject(DestroyRef);
	private readonly router = inject(Router);
	private readonly session = inject(SessionService);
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
	/** Goes up with every lobby that this page opens, so a late answer for another one is ignored. */
	private visit = 0;
	/** The page is on its way to another screen and must do nothing more. */
	private leaving = false;
	/** Errors up to this count are old. */
	private seenErrors = 0;

	protected readonly failure = signal<string | null>(null);
	/** Why the last action was refused. */
	protected readonly notice = signal<string | null>(null);

	protected readonly online = computed(() => this.socket.status() === "open");
	protected readonly reconnecting = computed(() => this.socket.status() === "reconnecting");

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
	protected readonly startProblem = computed(() => {
		const state = this.state();
		return state ? startProblem(state) : null;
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
			case "setup":
				return "Setting up your game…";
			case "opening":
				return "Opening the game…";
			case "connecting":
				return "Connecting…";
			case "lobby": {
				const taken = this.slots().filter((slot) => slot.taken);
				const ready = taken.filter((slot) => slot.ready);
				return `${taken.length} of ${SEATS_TOTAL} players, ${ready.length} ready`;
			}
		}
	});

	constructor() {
		// The order matters: a new code resets the page before anything else looks at it.
		effect(() => {
			const code = this.code();
			untracked(() => void this.enter(code));
		});
		effect(() => {
			const state = this.state();
			untracked(() => this.stateChanged(state));
		});
		effect(() => {
			const latest = this.socket.lastError();
			untracked(() => {
				if (latest && latest.count > this.seenErrors) {
					this.seenErrors = latest.count;
					this.refused(latest.error);
				}
			});
		});
		effect(() => {
			const state = this.state();
			const status = this.socket.status();
			untracked(() => this.continueSetup(state, status));
		});
		effect(() => {
			if (this.reconnecting()) {
				untracked(() => void this.checkStillThere());
			}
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
		this.socket.send({ type: "leave" });
		this.socket.close();
		this.goHome();
	}

	protected goHome(): void {
		void this.router.navigate(["/"]);
	}

	private act(message: GameAction): void {
		this.notice.set(null);
		this.socket.send(message);
	}

	/** Opens the lobby with this code, or keeps the connection that is already there. */
	private async enter(code: string): Promise<void> {
		const visit = ++this.visit;
		this.leaving = false;
		this.seenErrors = this.socket.lastError()?.count ?? 0;
		this.failure.set(null);
		this.notice.set(null);
		this.setup.set(this.bots() > 0 ? "wanted" : "off");

		if (this.state() && this.socket.status() !== "closed") {
			return;
		}
		this.socket.close();
		// A browser can't tell an unknown code from a broken connection, so ask first.
		const missing = await this.isMissing(code);
		if (!this.isCurrent(visit)) {
			return;
		}
		if (missing) {
			this.failNotFound();
		} else {
			this.socket.connect(code);
		}
	}

	/** After a drop: the server may have removed the lobby, and then no retry can help. */
	private async checkStillThere(): Promise<void> {
		const visit = this.visit;
		const missing = await this.isMissing(this.code());
		if (missing && this.isCurrent(visit) && this.reconnecting()) {
			this.failNotFound();
		}
	}

	/** Any other answer or error says nothing: I may have a seat in a full or running game. */
	private async isMissing(code: string): Promise<boolean> {
		try {
			await this.api.lobbyInfo(code);
			return false;
		} catch (error) {
			return toApiError(error).code === "not_found";
		}
	}

	private isCurrent(visit: number): boolean {
		return visit === this.visit && !this.leaving && !this.destroyRef.destroyed;
	}

	private failNotFound(): void {
		this.fail(finalErrorText("not_found") ?? "");
	}

	private fail(text: string): void {
		this.socket.close();
		this.setup.set("off");
		this.failure.set(text);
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

	private refused(error: ProtocolError): void {
		if (this.leaving) {
			return;
		}
		if (error.code === "unauthorized") {
			this.leaving = true;
			this.socket.close();
			this.session.forget();
			void this.router.navigate(["/"], { queryParams: { join: this.code() } });
			return;
		}
		// The socket closes itself after an error that no retry can fix.
		if (this.socket.status() === "closed") {
			this.fail(finalErrorText(error.code) ?? error.message);
			return;
		}
		this.setup.set("off");
		this.notice.set(error.message);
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
