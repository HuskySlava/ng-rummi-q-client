import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { ApiConfig } from "../../shared/api/api-config";
import { ApiError, ownError } from "../../shared/api/api-error";
import { SOCKET_CLOCK, WEB_SOCKET_FACTORY } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { StateMessage } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { playingExample } from "../../shared/testing/fake-game-socket";
import { fakeStorage } from "../../shared/testing/fake-storage";
import { FakeClock, FakeWebSocket } from "../../shared/testing/fake-web-socket";
import { RoomConnection } from "./room-connection";

const CODE = "K7QM2P";
const NOT_FOUND = new ApiError("not_found", "Lobby not found.");

/** With the real `GameSocket`, so that its retries count. */
describe("RoomConnection with a socket that drops", () => {
	let example: StateMessage;
	let sockets: FakeWebSocket[];
	let clock: FakeClock;
	let lobbyInfo: ReturnType<typeof vi.fn<(code: string) => Promise<unknown>>>;
	let connection: RoomConnection;

	beforeAll(async () => {
		example = await playingExample();
	});

	beforeEach(async () => {
		vi.stubGlobal("localStorage", fakeStorage());
		sockets = [];
		clock = new FakeClock();
		lobbyInfo = vi.fn(() => Promise.resolve());
		const player = signal({ player_id: "p_1", name: "Ada", token: "tok_1" });
		TestBed.configureTestingModule({
			providers: [
				{ provide: ApiConfig, useValue: { wsBase: "ws://test/api" } },
				{ provide: SOCKET_CLOCK, useValue: clock },
				{
					provide: WEB_SOCKET_FACTORY,
					useValue: (url: string) => {
						sockets.push(new FakeWebSocket(url));
						return sockets.at(-1);
					},
				},
				{ provide: LobbyApi, useValue: { lobbyInfo } },
				{ provide: Router, useValue: { navigate: vi.fn() } },
				{ provide: SessionService, useValue: { player, forget: vi.fn() } },
			],
		});
		connection = TestBed.inject(RoomConnection);
		void connection.enter(CODE);
		await settle();
		connect();
		await settle();
		lobbyInfo.mockClear();
	});

	afterEach(() => vi.unstubAllGlobals());

	async function settle(): Promise<void> {
		TestBed.tick();
		for (let i = 0; i < 10; i++) {
			await Promise.resolve();
		}
		TestBed.tick();
	}

	const latest = () => sockets.at(-1) ?? expect.fail("No socket");

	function connect(): void {
		latest().onopen?.();
		latest().receive(example);
	}

	async function drop(): Promise<void> {
		latest().onclose?.();
		await settle();
	}

	it("stops for good when the lobby is gone", async () => {
		lobbyInfo.mockRejectedValue(NOT_FOUND);
		await drop();
		expect(connection.failure()).toBe("This game ended while you were away.");
		clock.advance(60_000);
		await settle();
		expect(sockets.length).toBe(1);
		expect(clock.pending).toBe(0);
		expect(lobbyInfo).toHaveBeenCalledTimes(1);
	});

	it.each<[string, () => Promise<unknown>]>([
		["the lobby is there", () => Promise.resolve()],
		["the network is down", () => Promise.reject(ownError("network"))],
		["the server has a problem", () => Promise.reject(ownError("internal"))],
	])("goes on when %s, and asks after every failure", async (_, answer) => {
		lobbyInfo.mockImplementation(answer);
		for (const count of [1, 2, 3]) {
			await drop();
			expect(lobbyInfo).toHaveBeenCalledTimes(count);
			expect(connection.failure()).toBeNull();
			expect(connection.reconnecting()).toBe(true);
			clock.advance(10_000);
			expect(sockets.length).toBe(count + 1);
		}
	});

	it("asks also when a socket opens and closes before its first state", async () => {
		await drop();
		clock.advance(10_000);
		latest().onopen?.();
		await settle();
		lobbyInfo.mockRejectedValue(NOT_FOUND);
		await drop();
		expect(connection.gone()).toBe("ended");
	});

	it("ignores a late answer when I am connected again", async () => {
		let answer!: (error: ApiError) => void;
		lobbyInfo.mockReturnValueOnce(new Promise((_, reject) => (answer = reject)));
		await drop();
		clock.advance(10_000);
		connect();
		await settle();
		answer(NOT_FOUND);
		await settle();
		expect(connection.failure()).toBeNull();
		expect(connection.online()).toBe(true);
	});
});
