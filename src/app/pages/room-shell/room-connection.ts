import {
	computed,
	DestroyRef,
	effect,
	inject,
	Injectable,
	signal,
	untracked,
} from "@angular/core";
import { Router } from "@angular/router";
import { toApiError } from "../../shared/api/api-error";
import { GameSocket, type SocketError } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import { SessionService } from "../../shared/api/session.service";
import { finalErrorText } from "../lobby-page/lobby-view";

/**
 * Opens the connection to one lobby for the lobby and the game screen, and says when it can't work.
 * `RoomShell` provides it, next to the socket that it uses.
 */
@Injectable({ providedIn: "root" })
export class RoomConnection {
	private readonly api = inject(LobbyApi);
	private readonly destroyRef = inject(DestroyRef);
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

	/** The latest state of this lobby. The socket may still hold one of another lobby. */
	readonly state = computed(() => {
		const state = this.socket.state();
		return state?.lobby.code === this.code() ? state : null;
	});
	/** Why this lobby can't be opened, or `null`. Nothing helps but going back. */
	readonly failure = this.currentFailure.asReadonly();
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
			if (this.reconnecting()) {
				untracked(() => void this.checkStillThere(visit));
			}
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
		this.code.set(code);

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
		return visit === this.visit() && this.active && !this.destroyRef.destroyed;
	}

	private failNotFound(): void {
		this.fail(finalErrorText("not_found") ?? "");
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
		// The socket closes itself after an error that no retry can fix.
		if (this.socket.status() === "closed") {
			this.fail(finalErrorText(code) ?? "The connection was lost.");
			return;
		}
		this.currentRefusal.set(latest);
	}
}
