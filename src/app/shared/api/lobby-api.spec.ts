import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ApiError } from "./api-error";
import { LobbyApi } from "./lobby-api";
import type { PlayerCreated } from "./protocol";
import { SessionService } from "./session.service";

const ADA: PlayerCreated = { player_id: "p_1", name: "Ada", token: "tok_1" };

interface Call {
	readonly name: string;
	readonly run: (api: LobbyApi) => Promise<unknown>;
	readonly method: string;
	readonly url: string;
	readonly body: unknown;
	readonly authorization: string | null;
	readonly answer: object;
}

const CALLS: readonly Call[] = [
	{
		name: "createLobby with hints and hidden tile counts",
		run: (api) => api.createLobby(30, true, false),
		method: "POST",
		url: "/api/lobbies",
		body: { turn_seconds: 30, hints: true, tile_counts: false },
		authorization: "Bearer tok_1",
		answer: { code: "K7QM2P" },
	},
	{
		name: "createLobby without hints and with tile counts",
		run: (api) => api.createLobby(0, false, true),
		method: "POST",
		url: "/api/lobbies",
		body: { turn_seconds: 0, hints: false, tile_counts: true },
		authorization: "Bearer tok_1",
		answer: { code: "K7QM2P" },
	},
	{
		name: "lobbyInfo",
		run: (api) => api.lobbyInfo("K7/M2P"),
		method: "GET",
		url: "/api/lobbies/K7%2FM2P",
		body: null,
		authorization: null,
		answer: { code: "K7QM2P", status: "waiting", seats_taken: 2, seats_total: 4 },
	},
	{
		name: "health",
		run: (api) => api.health(),
		method: "GET",
		url: "/api/health",
		body: null,
		authorization: null,
		answer: { ok: true },
	},
	{
		name: "leaderboard",
		run: (api) => api.leaderboard(),
		method: "GET",
		url: "/api/leaderboard",
		body: null,
		authorization: null,
		answer: { entries: [{ name: "Ada", games: 12, wins: 7, score: -31 }] },
	},
];

describe("LobbyApi", () => {
	const player = signal<PlayerCreated | null>(null);
	let api: LobbyApi;
	let http: HttpTestingController;

	beforeEach(() => {
		player.set(ADA);
		TestBed.configureTestingModule({
			providers: [
				provideHttpClient(),
				provideHttpClientTesting(),
				{ provide: SessionService, useValue: { player } },
			],
		});
		api = TestBed.inject(LobbyApi);
		http = TestBed.inject(HttpTestingController);
	});

	afterEach(() => http.verify());

	describe.each(CALLS)("$name", ({ run, method, url, body, authorization, answer }) => {
		it("sends the request and returns the answer", async () => {
			const result = run(api);
			const call = http.expectOne({ method, url });
			expect(call.request.body).toEqual(body);
			expect(call.request.headers.get("Authorization")).toBe(authorization);
			call.flush(answer);
			expect(await result).toEqual(answer);
		});

		it("rejects with the server's error", async () => {
			const result = run(api);
			http.expectOne(url).flush(
				{ error: { code: "rate_limited", message: "Slow down.", detail: "x" } },
				{ status: 429, statusText: "Too Many Requests" },
			);
			const error = await result.catch((reason: unknown) => reason);
			expect(error).toBeInstanceOf(ApiError);
			expect(error).toMatchObject({
				code: "rate_limited",
				message: "Slow down.",
				detail: "x",
			});
		});

		it("rejects with network when no answer comes", async () => {
			const result = run(api);
			http.expectOne(url).error(new ProgressEvent("error"));
			await expect(result).rejects.toMatchObject({ code: "network" });
		});

		it("rejects with internal when the answer is malformed", async () => {
			const result = run(api);
			http.expectOne(url).flush({ unexpected: true });
			await expect(result).rejects.toMatchObject({ code: "internal" });
		});
	});

	it("creates no lobby without a player", async () => {
		player.set(null);
		await expect(api.createLobby(60, true, true)).rejects.toMatchObject({
			code: "unauthorized",
		});
		http.expectNone("/api/lobbies");
	});
});
