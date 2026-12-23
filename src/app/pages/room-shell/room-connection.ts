import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from "@angular/core";
import { Router } from "@angular/router";
import { toApiError } from "../../shared/api/api-error";
import { GameSocket, type SocketError } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { StateMessage } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { LastGame } from "../../shared/services/last-game.service";
import { TEXT } from "../../shared/text";
import { finalErrorText } from "../lobby-page/lobby-view";

/** Why there is no such lobby: it never was, or my game there ended and the server removed it. */
export type Gone = "missing" | "ended";

/**
 * Opens the connection to one lobby for the lobby and the game screen, and says when it can't work.
 * `RoomShell` provides it, next to the socket that it uses.
 */
@Injectable({ providedIn: "root" })
export class RoomConnection {
	private readonly api = inject(LobbyApi);
	private readonly destroyRef = inject(DestroyRef);
	private readonly lastGame = inject(LastGame);
	private readonly router = inject(Router);
	private readonly session = inject(SessionService);
	private readonly socket = inject(GameSocket);

	private readonly code = signal("");
	/** Goes up with every `enter`, so a late answer for another visit is ignored. */
	private readonly visit = signal(0);
	/** False before the first `enter`, and once the player is on the way out. */
	private active = false;
	/** Errors up to this count are old. */
	private seenErrors = 0;
	private readonly currentFailure = signal<string | null>(null);
	private readonly currentRefusal = signal<SocketError | null>(null);
	private readonly currentGone = signal<Gone | null>(null);
	private readonly missedEnd = signal(false);
	/** The connection is new, so the next state can tell what I missed. */
	private fresh = false;

	/** The latest state of this lobby. The socket may still hold one of another lobby. */
	readonly state = computed(() => {
		const state = this.socket.state();
		return state?.lobby.code === this.code() ? state : null;
	});
	/** The table as another player on turn has it now, or `null`. It is not the real one. */
	readonly arranging = computed(() => {
		const arranging = this.socket.arranging();
		const state = this.state();
		const onTurn = state?.lobby.status === "playing" ? state.game?.turn_seat : undefined;
		const theirs = arranging?.seat === onTurn && onTurn !== state?.you.seat;
		return theirs ? arranging : null;
	});
	/** Why this lobby can't be opened, or `null`. Nothing helps but going back. */
	readonly failure = this.currentFailure.asReadonly();
	/** Set next to `failure` when the server doesn't know the lobby. */
	readonly gone = this.currentGone.asReadonly();
	/** What helps then, or an empty text. */
	readonly goneHelp = computed(() =>
		this.gone() === "missing" ? TEXT.lobbyErrors.missingHelp : "",
	);
	/** Whether the game in `state` ended while I was away. */
	readonly endedAway = this.missedEnd.asReadonly();
	/** The latest error since `enter` that left the connection open. */
	readonly refusal = this.currentRefusal.asReadonly();
	/** Whether actions reach the server. */
	readonly online = computed(() => this.socket.status() === "open");
	/** Whether the connection was lost and is being opened again. */
	readonly reconnecting = computed(() => this.socket.status() === "reconnecting");

	constructor() {
		effect(() => {
			const latest = this.socket.lastError();
			untracked(() => {
				if (this.active && latest && latest.count > this.seenErrors) {
					this.seenErrors = latest.count;
					this.refused(latest);
				}
			});
		});
		effect(() => {
			const visit = this.visit();
			// Also after every try that failed: the lobby can go at any time.
			this.socket.drops();
			if (this.reconnecting()) {
				this.fresh = true;
				untracked(() => void this.checkStillThere(visit));
			}
		});
		effect(() => {
			const state = this.state();
			untracked(() => this.remember(state));
		});
	}

	/** Opens the lobby with this code, or keeps the connection that is already there. */
	async enter(code: string): Promise<void> {
		const visit = this.visit() + 1;
		this.visit.set(visit);
		this.active = true;
		this.seenErrors = this.socket.lastError()?.count ?? 0;
		this.currentFailure.set(null);
		this.currentRefusal.set(null);
		this.currentGone.set(null);
		this.code.set(code);

		if (this.state() && this.socket.status() !== "closed") {
			return;
		}
		this.socket.close();
		this.fresh = true;
		this.missedEnd.set(false);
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

	/** Tells the server that I leave, disconnects and goes to the first screen. */
	leave(): void {
		this.active = false;
		this.socket.send({ type: "leave" });
		this.socket.close();
		this.goHome();
	}

	/** Goes to the first screen. */
	goHome(): void {
		void this.router.navigate(["/"]);
	}

	/** After a drop: the server may have removed the lobby, and then no retry can help. */
	private async checkStillThere(visit: number): Promise<void> {
		if (!this.isCurrent(visit)) {
			return;
		}
		const before = this.socket.state();
		const missing = await this.isMissing(this.code());
		// With another state I was connected since then, so the answer is too old.
		const stillLost = this.reconnecting() && this.socket.state() === before;
		if (missing && this.isCurrent(visit) && stillLost) {
			this.failNotFound();
		}
	}

	/** Compares a state with how I last saw this lobby, before it takes the place of that. */
	private remember(state: StateMessage | null): void {
		// A closed socket still holds its last state, and that is no news.
		if (!state || !this.online()) {
			return;
		}
		const { code, status } = state.lobby;
		const before = this.lastGame.statusOf(code);
		if (status !== "finished") {
			this.missedEnd.set(false);
		} else if (this.fresh && before !== "finished") {
			this.missedEnd.set(before !== null);
		}
		this.fresh = false;
		this.lastGame.save(code, status);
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
		return visit === this.visit() && this.active && !this.destroyRef.destroyed;
	}

	private failNotFound(): void {
		const code = this.code();
		const ended = this.lastGame.statusOf(code) === "playing";
		this.currentGone.set(ended ? "ended" : "missing");
		this.fail(ended ? TEXT.lobbyErrors.endedAway : TEXT.lobbyErrors.missing(code));
	}

	private fail(text: string): void {
		this.socket.close();
		this.currentFailure.set(text);
	}

	private refused(latest: SocketError): void {
		const { code } = latest.error;
		if (code === "unauthorized") {
			this.active = false;
			this.socket.close();
			this.session.forget();
			void this.router.navigate(["/"], { queryParams: { join: this.code() } });
			return;
		}
		if (code === "not_found") {
			this.failNotFound();
			return;
		}
		// The socket closes itself after an error that no retry can fix.
		if (this.socket.status() === "closed") {
			this.fail(finalErrorText(code) ?? TEXT.lobbyErrors.connectionLost);
			return;
		}
		this.currentRefusal.set(latest);
	}
}
