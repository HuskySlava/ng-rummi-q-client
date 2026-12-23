import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FakeClock, FakeWebSocket } from "../testing/fake-web-socket";
import { protocolExamples } from "../testing/protocol-examples";
import { ApiConfig } from "./api-config";
import { GameSocket, SOCKET_CLOCK, WEB_SOCKET_FACTORY } from "./game-socket";
import type { PlayerCreated } from "./protocol";
import { SessionService } from "./session.service";

const ADA: PlayerCreated = { player_id: "p_1", name: "Ada", token: "tok_1" };
const HELLO = { type: "hello", token: "tok_1" };
const PING = { type: "ping" };

describe("GameSocket", () => {
	const player = signal<PlayerCreated | null>(null);
	let example: object;
	let sockets: FakeWebSocket[];
	let clock: FakeClock;
	let game: GameSocket;

	const latest = () => sockets[sockets.length - 1];
	const state = (version: number) => ({ ...example, version });
	const error = (code: string) => ({ type: "error", error: { code, message: "No." } });

	/** Connects and gets as far as `open`. */
	function open(): FakeWebSocket {
		game.connect("K7QM2P");
		latest().onopen?.();
		return latest();
	}

	/** Checks that the next socket opens after exactly this time. */
	function expectRetryAfter(ms: number): void {
		const count = sockets.length;
		clock.advance(ms - 1);
		expect(sockets.length).toBe(count);
		clock.advance(1);
		expect(sockets.length).toBe(count + 1);
	}

	beforeAll(async () => {
		example = (await protocolExamples())["s_state_playing"] as object;
	});

	beforeEach(() => {
		player.set(ADA);
		sockets = [];
		clock = new FakeClock();
		TestBed.configureTestingModule({
			providers: [
				{ provide: ApiConfig, useValue: { httpBase: "/api", wsBase: "ws://host/api" } },
				{ provide: SessionService, useValue: { player } },
				{ provide: SOCKET_CLOCK, useValue: clock },
				{
					provide: WEB_SOCKET_FACTORY,
					useValue: (url: string) => {
						sockets.push(new FakeWebSocket(url));
						return latest();
					},
				},
			],
		});
		game = TestBed.inject(GameSocket);
	});

	describe("connecting", () => {
		it("says hello first, then is open", () => {
			expect(game.status()).toBe("closed");
			game.connect("K7QM2P");
			expect(latest().url).toBe("ws://host/api/lobbies/K7QM2P/ws");
			expect(game.status()).toBe("connecting");
			expect(latest().sent).toEqual([]);

			latest().onopen?.();
			expect(latest().sent).toEqual([HELLO]);
			expect(game.status()).toBe("open");
		});

		it("escapes the code", () => {
			game.connect("a/b");
			expect(latest().url).toBe("ws://host/api/lobbies/a%2Fb/ws");
		});

		it("opens nothing without a player", () => {
			player.set(null);
			game.connect("K7QM2P");
			expect(sockets).toEqual([]);
			expect(game.status()).toBe("closed");
			expect(game.lastError()?.error.code).toBe("unauthorized");
		});

		it("gives up when the player is forgotten before it opens", () => {
			game.connect("K7QM2P");
			player.set(null);
			latest().onopen?.();
			expect(latest().sent).toEqual([]);
			expect(latest().closed).toBe(true);
			expect(game.status()).toBe("closed");
			expect(clock.pending).toBe(0);
		});

		it("replaces the first lobby with the second", () => {
			const first = open();
			first.receive(state(41));
			first.receive(error("not_your_turn"));

			game.connect("ABCDEF");
			expect(first.closed).toBe(true);
			expect(latest().url).toContain("/ABCDEF/");
			expect(game.status()).toBe("connecting");
			expect(game.state()).toBeNull();
			expect(game.lastError()).toBeNull();
			expect(clock.pending).toBe(0);

			latest().onopen?.();
			latest().receive(state(1));
			expect(game.state()?.version).toBe(1);
		});
	});

	describe("messages", () => {
		it("keeps the latest state and ignores a lower version", () => {
			const socket = open();
			socket.receive(state(41));
			expect(game.state()).toEqual(state(41));

			socket.receive(state(40));
			expect(game.state()?.version).toBe(41);

			const same = { ...state(41), you: { seat: 1, rack: [], melded: true } };
			socket.receive(same);
			expect(game.state()).toEqual(same);

			socket.receive(state(43));
			expect(game.state()?.version).toBe(43);
		});

		it("still ignores a lower version after a reconnect", () => {
			open().receive(state(41));
			latest().onclose?.();
			expect(game.state()?.version).toBe(41);
			clock.advance(500);
			latest().onopen?.();
			latest().receive(state(40));
			expect(game.state()?.version).toBe(41);
			latest().receive(state(42));
			expect(game.state()?.version).toBe(42);
		});

		it("counts the same error twice", () => {
			const socket = open();
			socket.receive(error("not_your_turn"));
			const first = game.lastError();
			expect(first?.error).toEqual({ code: "not_your_turn", message: "No." });
			socket.receive(error("not_your_turn"));
			expect(game.lastError()?.count).toBe((first?.count ?? 0) + 1);
			expect(game.status()).toBe("open");
		});

		describe("that don't follow the protocol", () => {
			let warn: ReturnType<typeof vi.spyOn>;

			beforeEach(() => {
				warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
			});

			afterEach(() => warn.mockRestore());

			/** The example with a change in its game, or elsewhere. */
			const bad = (game: object, more: object = {}) => {
				const full = example as { game: object };
				return JSON.stringify({
					...example,
					version: 99,
					game: { ...full.game, ...game },
					...more,
				});
			};
			const you = (rack: unknown[]) => ({ you: { seat: 1, rack, melded: true } });
			const seats = (...numbers: number[]) => {
				const [first] = (example as { seats: object[] }).seats;
				return { seats: numbers.map((seat) => ({ ...first, seat })) };
			};

			it.each<[string, () => unknown]>([
				["an unknown tile", () => bad({}, you(["x99z"]))],
				["the same tile twice", () => bad({}, you(["r01a", "r01a"]))],
				["5 seats", () => bad({}, seats(0, 1, 2, 3, 4))],
				["seat 99", () => bad({}, seats(0, 99))],
				["turn of seat 99", () => bad({ turn_seat: 99 })],
				["a rack of 500 tiles", () => bad({}, you(Array(500).fill("r01a")))],
				["a table of 500 melds", () => bad({ table: Array(500).fill(["r01a"]) })],
				["a negative pool", () => bad({ pool: -1 })],
				["an end of the turn that is no date", () => bad({ turn_ends_at: "soon" })],
				["half a state", () => '{"type":"state","version":99}'],
				["an unknown type", () => '{"type":"news"}'],
				["an unknown error", () => JSON.stringify(error("teapot"))],
				["no object", () => "null"],
				["no JSON", () => '{"secret'],
				["no text", () => new ArrayBuffer(1)],
			])("are refused and only counted: %s", (_, data) => {
				const socket = open();
				socket.receive(state(41));
				socket.receive(error("not_your_turn"));
				const before = [game.state(), game.lastError(), game.status(), game.drops()];

				socket.onmessage?.({ data: data() });
				expect(game.refused()).toBe(1);
				[game.state(), game.lastError(), game.status(), game.drops()].forEach(
					(now, index) => expect(now).toBe(before[index]),
				);
				expect(warn.mock.calls).toEqual([["Refused a server message (1 so far)."]]);

				socket.onmessage?.({ data: data() });
				expect(warn.mock.calls[1]).toEqual(["Refused a server message (2 so far)."]);
			});

			it("don't make the next retry come sooner", () => {
				open().onclose?.();
				expectRetryAfter(500);
				latest().onopen?.();
				latest().receive({ type: "news" });
				latest().onclose?.();
				expectRetryAfter(1000);
			});

			it("aren't a pong, an old state or a state with extra fields", () => {
				const socket = open();
				socket.receive({ type: "pong" });
				socket.receive({ ...state(41), extra: 1 });
				socket.receive(state(40));
				expect(game.state()?.version).toBe(41);
				expect(game.refused()).toBe(0);
				expect(warn).not.toHaveBeenCalled();
			});
		});

		describe("about a table that is being arranged", () => {
			const arranging = { type: "arranging", seat: 0, table: [["r07a"], ["r08a", "r09b"]] };
			const arrange = { type: "arrange", table: [["r07a"]] } as const;

			it("keeps the latest, and every state ends it, also an older one", () => {
				const socket = open();
				for (const version of [41, 41, 40]) {
					socket.receive(arranging);
					expect(game.arranging()).toEqual(arranging);
					socket.receive(state(version));
					expect(game.arranging()).toBeNull();
				}
				expect(game.state()?.version).toBe(41);
				expect(game.refused()).toBe(0);
			});

			it("forgets it with another lobby", () => {
				open().receive(arranging);
				game.connect("ABCDEF");
				expect(game.arranging()).toBeNull();
			});

			it("is silent when an arrange comes too late", () => {
				const socket = open();
				game.send(arrange);
				socket.receive(error("not_your_turn"));
				expect(game.lastError()).toBeNull();
				game.send(arrange);
				expect(socket.sent).toEqual([HELLO, arrange, arrange]);
			});

			it("sends no more of them to a server that doesn't know it, until a reconnect", () => {
				const socket = open();
				game.send(arrange);
				socket.receive(error("bad_request"));
				expect(game.lastError()).toBeNull();
				game.send(arrange);
				game.send({ type: "draw" });
				expect(socket.sent).toEqual([HELLO, arrange, { type: "draw" }]);

				socket.onclose?.();
				clock.advance(500);
				latest().onopen?.();
				game.send(arrange);
				expect(latest().sent).toEqual([HELLO, arrange]);
			});

			it.each(["bad_request", "not_your_turn"])("still reports %s for a play", (code) => {
				const socket = open();
				game.send(arrange);
				game.send({ type: "play", table: [["r07a"]] });
				socket.receive(error(code));
				expect(game.lastError()?.error.code).toBe(code);
			});

			it("still reports any other error after an arrange", () => {
				const socket = open();
				game.send(arrange);
				socket.receive(error("internal"));
				expect(game.lastError()?.error.code).toBe("internal");
			});

			it("forgets what was sent before a reconnect", () => {
				open();
				game.send(arrange);
				latest().onclose?.();
				clock.advance(500);
				latest().onopen?.();
				latest().receive(error("bad_request"));
				expect(game.lastError()?.error.code).toBe("bad_request");
			});
		});

		it("sends an action only while open", () => {
			game.send({ type: "draw" });
			game.connect("K7QM2P");
			game.send({ type: "draw" });
			const socket = latest();
			socket.onopen?.();
			game.send({ type: "ready", ready: true });
			expect(socket.sent).toEqual([HELLO, { type: "ready", ready: true }]);

			socket.onclose?.();
			game.send({ type: "draw" });
			clock.advance(500);
			latest().onopen?.();
			expect(socket.sent.length).toBe(2);
			expect(latest().sent).toEqual([HELLO]);

			game.close();
			game.send({ type: "draw" });
			expect(latest().sent).toEqual([HELLO]);
		});
	});

	describe("ping", () => {
		it("goes out every 20 seconds", () => {
			const socket = open();
			clock.advance(19_999);
			expect(socket.sent).toEqual([HELLO]);
			clock.advance(1);
			expect(socket.sent).toEqual([HELLO, PING]);
			clock.advance(20_000);
			expect(socket.sent).toEqual([HELLO, PING, PING]);
		});

		it("stops after a disconnect", () => {
			const socket = open();
			socket.onclose?.();
			expect(clock.pending).toBe(1);
			clock.advance(60_000);
			expect(socket.sent).toEqual([HELLO]);
		});
	});

	describe("reconnecting", () => {
		it("waits longer each time, up to 8 seconds", () => {
			game.connect("K7QM2P");
			for (const ms of [500, 1000, 2000, 4000, 8000, 8000]) {
				latest().onclose?.();
				expect(game.status()).toBe("reconnecting");
				expectRetryAfter(ms);
				expect(game.status()).toBe("reconnecting");
			}
			latest().onopen?.();
			expect(game.status()).toBe("open");
			expect(latest().sent).toEqual([HELLO]);
		});

		it("counts the drop and every try that fails", () => {
			open();
			expect(game.drops()).toBe(0);
			for (const count of [1, 2, 3]) {
				latest().onclose?.();
				expect(game.drops()).toBe(count);
				clock.advance(8000);
			}
			game.close();
			expect(game.drops()).toBe(3);
		});

		it.each([
			[0, 400],
			[1, 600],
		])("spreads the delay: random %d waits %d ms", (random, ms) => {
			clock.randomValue = random;
			open().onclose?.();
			expectRetryAfter(ms);
		});

		it("starts again from 0.5 s after a state, but not after only an open", () => {
			open().onclose?.();
			expectRetryAfter(500);
			latest().onopen?.();
			latest().onclose?.();
			expectRetryAfter(1000);
			latest().onopen?.();
			latest().receive(state(41));
			latest().onclose?.();
			expectRetryAfter(500);
		});
	});

	describe("giving up", () => {
		it.each(["unauthorized", "not_found", "lobby_full", "game_in_progress"])(
			"stops for good on %s",
			(code) => {
				const socket = open();
				socket.receive(error(code));
				expect(game.lastError()?.error.code).toBe(code);
				expect(game.status()).toBe("closed");
				expect(socket.closed).toBe(true);
				expect(clock.pending).toBe(0);

				socket.onclose?.();
				clock.advance(60_000);
				expect(sockets.length).toBe(1);
				expect(game.status()).toBe("closed");
			},
		);
	});

	describe("close", () => {
		function expectStopped(): void {
			const count = sockets.length;
			expect(game.status()).toBe("closed");
			expect(clock.pending).toBe(0);
			clock.advance(60_000);
			expect(sockets.length).toBe(count);
		}

		it("stops while connecting", () => {
			game.connect("K7QM2P");
			game.close();
			expect(latest().closed).toBe(true);
			expectStopped();
		});

		it("stops while open and keeps the last state", () => {
			open().receive(state(41));
			game.close();
			expect(latest().closed).toBe(true);
			expect(game.state()?.version).toBe(41);
			expectStopped();
		});

		it("stops while waiting to retry", () => {
			open().onclose?.();
			game.close();
			expectStopped();
		});

		it("happens when the service is destroyed", () => {
			const socket = open();
			TestBed.resetTestingModule();
			expect(socket.closed).toBe(true);
			expectStopped();
		});

		it("ignores late events from the old socket", () => {
			const old = open();
			game.close();
			old.onopen?.();
			old.receive(state(41));
			old.receive(error("not_your_turn"));
			old.onclose?.();
			expect(old.sent).toEqual([HELLO]);
			expect(game.state()).toBeNull();
			expect(game.lastError()).toBeNull();
			expectStopped();
		});
	});
});
