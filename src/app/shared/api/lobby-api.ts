import { HttpClient } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { ApiConfig } from "./api-config";
import { ownError } from "./api-error";
import { bearer, request } from "./api-request";
import type {
	CreateLobbyRequest,
	Health,
	Leaderboard,
	LobbyCreated,
	LobbyInfo,
	TurnSeconds,
} from "./protocol";
import { isHealth, isLeaderboard, isLobbyCreated, isLobbyInfo } from "./protocol-guards";
import { SessionService } from "./session.service";

/** The HTTP calls about lobbies and the leaderboard. Every one rejects with `ApiError`. */
@Injectable({ providedIn: "root" })
export class LobbyApi {
	private readonly http = inject(HttpClient);
	private readonly base = inject(ApiConfig).httpBase;
	private readonly session = inject(SessionService);

	/** Creates a lobby. Needs a player: call `SessionService.ensurePlayer()` first. */
	async createLobby(
		turnSeconds: TurnSeconds,
		hints: boolean,
		tileCounts: boolean,
	): Promise<LobbyCreated> {
		const player = this.session.player();
		if (!player) {
			throw ownError("unauthorized");
		}
		const body: CreateLobbyRequest = {
			turn_seconds: turnSeconds,
			hints,
			tile_counts: tileCounts,
		};
		return request(
			this.http.post<unknown>(`${this.base}/lobbies`, body, {
				headers: bearer(player.token),
			}),
			isLobbyCreated,
			player.token,
		);
	}

	/** Looks up a lobby for the join screen. */
	lobbyInfo(code: string): Promise<LobbyInfo> {
		const url = `${this.base}/lobbies/${encodeURIComponent(code)}`;
		return request(this.http.get<unknown>(url), isLobbyInfo);
	}

	/** Asks whether the server is there. */
	health(): Promise<Health> {
		return request(this.http.get<unknown>(`${this.base}/health`), isHealth);
	}

	/** Gets the best players. */
	leaderboard(): Promise<Leaderboard> {
		return request(this.http.get<unknown>(`${this.base}/leaderboard`), isLeaderboard);
	}
}
