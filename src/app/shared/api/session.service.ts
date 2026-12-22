import { HttpClient } from "@angular/common/http";
import { inject, Injectable, InjectionToken, signal } from "@angular/core";
import { ApiConfig } from "./api-config";
import { ownError, toApiError } from "./api-error";
import { bearer, request } from "./api-request";
import type { CreatePlayerRequest, PlayerCreated } from "./protocol";
import { isMe, isPlayerCreated } from "./protocol-guards";

const STORAGE_KEY = "rummi-q.player";

/** The part of `Storage` that the session uses. */
export type PlayerStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Gets the storage for the player. A function, because reading `localStorage` can itself throw. */
export const PLAYER_STORAGE = new InjectionToken<() => PlayerStorage>("PLAYER_STORAGE", {
	providedIn: "root",
	factory: () => () => localStorage,
});

/**
 * Knows who I am: creates my player, remembers it, and checks a saved one when the app starts.
 * When storage fails, the player lasts until the page closes.
 */
@Injectable({ providedIn: "root" })
export class SessionService {
	private readonly http = inject(HttpClient);
	private readonly config = inject(ApiConfig);
	private readonly storage = inject(PLAYER_STORAGE);
	private readonly current = signal<PlayerCreated | null>(this.load());
	/** Settles when the saved player is checked. Never rejects. */
	private readonly checked: Promise<void>;
	private creating: Promise<PlayerCreated> | null = null;
	/** Goes up with every `forget`, so the late answer to a call from before isn't kept. */
	private generation = 0;

	/** My player, or `null` before there is one. */
	readonly player = this.current.asReadonly();

	constructor() {
		const saved = this.current();
		this.checked = saved ? this.check(saved) : Promise.resolve();
	}

	/**
	 * Returns my player, and creates one when there is none. An existing player keeps their name:
	 * call `forget()` first to start again with another. Rejects with `ApiError`.
	 */
	async ensurePlayer(name: string): Promise<PlayerCreated> {
		await this.checked;
		const player = this.current();
		if (player) {
			return player;
		}
		return this.createOnce(name);
	}

	/**
	 * Creates a new player with another name, and then takes them instead of the old one. The old
	 * one can't come back, so they stay until the new one is there. Rejects with `ApiError`.
	 */
	replacePlayer(name: string): Promise<PlayerCreated> {
		return this.createOnce(name);
	}

	/** Forgets my player here, also one that is being created. The server is not told. */
	forget(): void {
		this.generation++;
		this.creating = null;
		this.clear();
	}

	private clear(): void {
		this.current.set(null);
		this.removeSaved();
	}

	/** Calls at the same time share one request. */
	private createOnce(name: string): Promise<PlayerCreated> {
		if (this.creating) {
			return this.creating;
		}
		const creating = this.create(name).finally(() => {
			if (this.creating === creating) {
				this.creating = null;
			}
		});
		this.creating = creating;
		return creating;
	}

	private async create(name: string): Promise<PlayerCreated> {
		const { generation } = this;
		const body: CreatePlayerRequest = { name: name.trim() };
		const player = await request(
			this.http.post<unknown>(`${this.config.httpBase}/players`, body),
			isPlayerCreated,
		);
		if (generation !== this.generation) {
			throw ownError("unauthorized");
		}
		this.keep(player);
		return player;
	}

	private async check(saved: PlayerCreated): Promise<void> {
		const isCurrent = () => this.current()?.token === saved.token;
		try {
			const me = await request(
				this.http.get<unknown>(`${this.config.httpBase}/players/me`, {
					headers: bearer(saved.token),
				}),
				isMe,
				saved.token,
			);
			if (isCurrent() && me.name !== saved.name) {
				this.keep({ ...saved, name: me.name });
			}
		} catch (error) {
			// Any other error says nothing about the token, so the player stays.
			if (toApiError(error).code === "unauthorized" && isCurrent()) {
				// Not `forget`: a new player that is on its way takes this one's place.
				this.clear();
			}
		}
	}

	private keep(player: PlayerCreated): void {
		this.current.set(player);
		try {
			this.storage().setItem(STORAGE_KEY, JSON.stringify(player));
		} catch {
			// Storage is blocked or full: the player still holds until the page closes.
		}
	}

	private load(): PlayerCreated | null {
		try {
			const text = this.storage().getItem(STORAGE_KEY);
			if (text === null) {
				return null;
			}
			const saved: unknown = JSON.parse(text);
			if (isPlayerCreated(saved)) {
				return saved;
			}
		} catch {
			// Storage is blocked, or the text is not JSON.
		}
		this.removeSaved();
		return null;
	}

	private removeSaved(): void {
		try {
			this.storage().removeItem(STORAGE_KEY);
		} catch {
			// Storage is blocked: there is nothing to remove.
		}
	}
}
