import { type HttpRequest, provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { GameSocket, SOCKET_CLOCK, WEB_SOCKET_FACTORY } from "../shared/api/game-socket";
import { LobbyApi } from "../shared/api/lobby-api";
import { SessionService } from "../shared/api/session.service";
import { fakeStorage } from "../shared/testing/fake-storage";
import { FakeClock, FakeWebSocket } from "../shared/testing/fake-web-socket";
import { protocolExamples } from "../shared/testing/protocol-examples";

const TOKEN = "tok_4f9c1f0e2d7a4c6b8a3e5d1c9b7f2a60";
const ADA = { player_id: "p_8Qz4mB2x", name: "Ada", token: TOKEN };
const CODE = "K7QM2P";
const CONSOLE = ["debug", "error", "info", "log", "trace", "warn"] as const;

describe("the token", () => {
	let examples: Record<string, unknown>;
	let requests: HttpRequest<unknown>[];
	let sockets: FakeWebSocket[];
	let clock: FakeClock;
	let written: unknown[][];

	beforeAll(async () => {
		examples = await protocolExamples();
	});

	beforeEach(() => {
		requests = [];
		sockets = [];
		written = [];
		vi.stubGlobal("localStorage", fakeStorage());
		for (const method of CONSOLE) {
			vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
				written.push(args);
			});
		}
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	/** Starts the app's services, as a visit does. What was saved is still there. */
	function start(): void {
		TestBed.resetTestingModule();
		clock = new FakeClock();
		TestBed.configureTestingModule({
			providers: [
				provideHttpClient(
					withInterceptors([
						(request, next) => {
							requests.push(request);
							return next(request);
						},
					]),
				),
				provideHttpClientTesting(),
				{ provide: SOCKET_CLOCK, useValue: clock },
				{
					provide: WEB_SOCKET_FACTORY,
					useValue: (url: string) => {
						const socket = new FakeWebSocket(url);
						sockets.push(socket);
						return socket;
					},
				},
			],
		});
	}

	async function settle(): Promise<void> {
		for (let i = 0; i < 20; i++) {
			await Promise.resolve();
		}
	}

	/** Answers the request that waits. */
	async function answer(method: string, url: string, body: object, status = 200): Promise<void> {
		await settle();
		const call = TestBed.inject(HttpTestingController).expectOne({ method, url });
		call.flush(body, { status, statusText: "Answer" });
		await settle();
	}

	/** A visit with my player saved and checked. */
	async function visit(): Promise<void> {
		start();
		const created = TestBed.inject(SessionService).ensurePlayer("Ada");
		await answer("POST", "/api/players", ADA, 201);
		await created;
		start();
		TestBed.inject(SessionService);
		await answer("GET", "/api/players/me", { player_id: ADA.player_id, name: "Ada" });
		expect(TestBed.inject(SessionService).player()?.token).toBe(TOKEN);
	}

	/** Everything in a value as one text, also what `JSON.stringify` leaves out of an error. */
	const textOf = (value: unknown): string =>
		value instanceof Error
			? `${value.message} ${value.stack} ${JSON.stringify(value)}`
			: (JSON.stringify(value) ?? String(value));

	it("goes out only in the Authorization header and in hello", async () => {
		await visit();
		const api = TestBed.inject(LobbyApi);
		const game = TestBed.inject(GameSocket);
		const lobby = api.createLobby(60, true, true);
		await answer("POST", "/api/lobbies", { code: CODE }, 201);
		await lobby;
		const info = api.lobbyInfo(CODE);
		await answer("GET", `/api/lobbies/${CODE}`, examples["lobby_info"] as object);
		await info;
		const best = api.leaderboard();
		await answer("GET", "/api/leaderboard", examples["leaderboard"] as object);
		await best;
		const health = api.health();
		await answer("GET", "/api/health", { ok: true });
		await health;

		game.connect(CODE);
		sockets[0].onopen?.();
		sockets[0].receive(examples["s_state_playing"]);
		game.send({ type: "draw" });
		clock.advance(20_000);
		sockets[0].onclose?.();
		clock.advance(500);
		sockets[1].onopen?.();
		game.send({ type: "leave" });

		const withToken = requests.filter((one) => one.headers.has("Authorization"));
		expect(withToken.map((one) => `${one.method} ${one.url}`)).toEqual([
			"GET /api/players/me",
			"POST /api/lobbies",
		]);
		expect(requests.length).toBe(6);
		for (const { urlWithParams, body, headers } of requests) {
			expect(urlWithParams).not.toContain(TOKEN);
			expect(textOf(body)).not.toContain(TOKEN);
			for (const name of headers.keys()) {
				const values = headers.getAll(name)?.join() ?? "";
				expect(values.includes(TOKEN)).toBe(name === "Authorization");
			}
		}

		expect(sockets.length).toBe(2);
		for (const { url, sent } of sockets) {
			expect(url).not.toContain(TOKEN);
			expect(sent.length).toBeGreaterThan(1);
			expect(sent[0]).toEqual({ type: "hello", token: TOKEN });
			expect(textOf(sent.slice(1))).not.toContain(TOKEN);
		}
		expect(location.href).not.toContain(TOKEN);
		expect(written).toEqual([]);
	});

	it.each([
		["message", { message: `No player has ${TOKEN}.` }],
		["detail", { message: "No.", detail: TOKEN }],
	])("isn't in an error that has it as the %s", async (_, leak) => {
		await visit();
		const game = TestBed.inject(GameSocket);
		const failed = TestBed.inject(LobbyApi)
			.createLobby(60, true, true)
			.catch((error: unknown) => error);
		await answer("POST", "/api/lobbies", { error: { code: "bad_request", ...leak } }, 400);
		const error = await failed;
		expect(error).toMatchObject({ code: "bad_request" });
		expect(textOf(error)).not.toContain(TOKEN);

		game.connect(CODE);
		sockets[0].onopen?.();
		sockets[0].receive({ type: "error", error: { code: "not_host", ...leak } });
		expect(game.lastError()?.error).toEqual({
			code: "not_host",
			message: "Something went wrong. Try again.",
		});
		expect(written).toEqual([]);
	});

	it("isn't logged with a message that is refused", async () => {
		await visit();
		const game = TestBed.inject(GameSocket);
		game.connect(CODE);
		sockets[0].onopen?.();
		sockets[0].receive({ type: "state", token: TOKEN });
		sockets[0].onmessage?.({ data: `{"token": ${TOKEN}` });
		expect(game.refused()).toBe(2);
		expect(written.length).toBe(2);
		expect(textOf(written)).not.toContain(TOKEN);
	});
});
