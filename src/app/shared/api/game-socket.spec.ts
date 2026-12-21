import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { protocolExamples } from "../testing/protocol-examples";
import { ApiConfig } from "./api-config";
import { GameSocket, SOCKET_CLOCK, type SocketClock, WEB_SOCKET_FACTORY } from "./game-socket";
import type { PlayerCreated } from "./protocol";
import { SessionService } from "./session.service";

const ADA: PlayerCreated = { player_id: "p_1", name: "Ada", token: "tok_1" };
const HELLO = { type: "hello", token: "tok_1" };
const PING = { type: "ping" };

class FakeSocket {
	onopen: (() => void) | null = null;
	onmessage: ((event: { data: unknown }) => void) | null = null;
	onclose: (() => void) | null = null;
	readonly sent: unknown[] = [];
	closed = false;

	constructor(readonly url: string) {}

	send(text: string): void {
		this.sent.push(JSON.parse(text));
	}

	close(): void {
		this.closed = true;
	}

	receive(message: unknown): void {
		this.onmessage?.({ data: JSON.stringify(message) });
	}
}

class FakeClock implements SocketClock {
	now = 0;
	randomValue = 0.5;
	private nextId = 1;
	private readonly timers = new Map<number, { at: number; every?: number; run: () => void }>();

	get pending(): number {
		return this.timers.size;
	}

	setTimeout(run: () => void, ms: number): number {
		this.timers.set(this.nextId, { at: this.now + ms, run });
		return this.nextId++;
	}

	setInterval(run: () => void, ms: number): number {
		this.timers.set(this.nextId, { at: this.now + ms, every: ms, run });
		return this.nextId++;
	}

	clearTimeout(id: number): void {
		this.timers.delete(id);
	}

	clearInterval(id: number): void {
		this.timers.delete(id);
	}

	random(): number {
		return this.randomValue;
	}

	advance(ms: number): void {
		const end = this.now + ms;
		for (;;) {
			const [next] = [...this.timers].sort(([, a], [, b]) => a.at - b.at);
			if (!next || next[1].at > end) {
				break;
			}
			const [id, timer] = next;
			this.now = timer.at;
			if (timer.every === undefined) {
				this.timers.delete(id);
			} else {
				timer.at += timer.every;
			}
			timer.run();
		}
		this.now = end;
	}
}

describe("GameSocket", () => {
	const player = signal<PlayerCreated | null>(null);
	let example: object;
	let sockets: FakeSocket[];
	let clock: FakeClock;
	let game: GameSocket;

	const latest = () => sockets[sockets.length - 1];
	const state = (version: number) => ({ ...example, version });
	const error = (code: string) => ({ type: "error", error: { code, message: "No." } });

	/** Connects and gets as far as `open`. */
	function open(): FakeSocket {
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
						sockets.push(new FakeSocket(url));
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

		it("ignores what it doesn't know", () => {
			const socket = open();
			socket.onmessage?.({ data: "{" });
			socket.onmessage?.({ data: new ArrayBuffer(1) });
			socket.receive(null);
			socket.receive({ type: "pong" });
			socket.receive({ type: "news" });
			socket.receive({ type: "state", version: 99 });
			socket.receive(error("teapot"));
			expect(game.state()).toBeNull();
			expect(game.lastError()).toBeNull();
			expect(game.status()).toBe("open");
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
