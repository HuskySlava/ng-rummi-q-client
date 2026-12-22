import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { ApiError, ownError } from "../../shared/api/api-error";
import { GameSocket } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { StateMessage } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { FakeGameSocket, playingExample } from "../../shared/testing/fake-game-socket";
import { RoomConnection } from "./room-connection";

const CODE = "K7QM2P";
const NOT_FOUND = new ApiError("not_found", "Lobby not found.");

describe("RoomConnection", () => {
	let example: StateMessage;
	let socket: FakeGameSocket;
	let lobbyInfo: ReturnType<typeof vi.fn<(code: string) => Promise<unknown>>>;
	let forget: ReturnType<typeof vi.fn>;
	let navigate: ReturnType<typeof vi.fn>;
	let connection: RoomConnection;

	beforeAll(async () => {
		example = await playingExample();
	});

	beforeEach(() => {
		socket = new FakeGameSocket();
		lobbyInfo = vi.fn(() => Promise.resolve());
		forget = vi.fn();
		navigate = vi.fn(() => Promise.resolve(true));
		TestBed.configureTestingModule({
			providers: [
				{ provide: GameSocket, useValue: socket },
				{ provide: LobbyApi, useValue: { lobbyInfo } },
				{ provide: Router, useValue: { navigate } },
				{ provide: SessionService, useValue: { forget } },
			],
		});
		connection = TestBed.inject(RoomConnection);
		TestBed.tick();
	});

	async function settle(): Promise<void> {
		TestBed.tick();
		for (let i = 0; i < 10; i++) {
			await Promise.resolve();
		}
		TestBed.tick();
	}

	const connects = () => socket.calls.filter((call) => String(call).startsWith("connect"));

	it("asks for the lobby first and connects once", async () => {
		void connection.enter(CODE);
		expect(connects()).toEqual([]);
		await settle();
		expect(lobbyInfo).toHaveBeenCalledExactlyOnceWith(CODE);
		expect(connects()).toEqual([`connect ${CODE}`]);
		expect(connection.online()).toBe(false);
		socket.receive(example);
		expect(connection.online()).toBe(true);
		expect(connection.state()).toBe(example);
	});

	it("keeps a socket that is already on this lobby", async () => {
		socket.receive(example);
		await connection.enter(CODE);
		expect(socket.calls).toEqual([]);
		expect(lobbyInfo).not.toHaveBeenCalled();
	});

	it("opens a socket again that was closed on this lobby", async () => {
		socket.receive(example);
		socket.status.set("closed");
		await connection.enter(CODE);
		expect(connects()).toEqual([`connect ${CODE}`]);
	});

	it("connects when the server can't be asked first", async () => {
		lobbyInfo.mockRejectedValue(ownError("network"));
		await connection.enter(CODE);
		expect(connects()).toEqual([`connect ${CODE}`]);
	});

	it("never connects to an unknown code", async () => {
		lobbyInfo.mockRejectedValue(NOT_FOUND);
		await connection.enter(CODE);
		expect(connects()).toEqual([]);
		expect(connection.failure()).toBe("No game with this code.");
		lobbyInfo.mockResolvedValue(undefined);
		await connection.enter("ABCDEF");
		expect(connection.failure()).toBeNull();
	});

	it("ignores the late answer for another lobby, and its state", async () => {
		let answer!: () => void;
		lobbyInfo.mockReturnValueOnce(new Promise<void>((resolve) => (answer = resolve)));
		void connection.enter(CODE);
		void connection.enter("ABCDEF");
		answer();
		await settle();
		expect(connects()).toEqual(["connect ABCDEF"]);
		socket.receive(example);
		expect(connection.state()).toBeNull();
	});

	it("connects to nothing when I have left before the answer", async () => {
		void connection.enter(CODE);
		connection.leave();
		await settle();
		expect(connects()).toEqual([]);
	});

	it("leaves: tells the server, closes, and goes home", async () => {
		socket.receive(example);
		await connection.enter(CODE);
		connection.leave();
		expect(socket.calls).toEqual([{ type: "leave" }, "close"]);
		expect(navigate).toHaveBeenCalledExactlyOnceWith(["/"]);
	});

	describe("after a drop", () => {
		beforeEach(async () => {
			socket.receive(example);
			await connection.enter(CODE);
			await settle();
		});

		it("notices when the lobby is gone", async () => {
			lobbyInfo.mockRejectedValue(NOT_FOUND);
			socket.status.set("reconnecting");
			expect(connection.reconnecting()).toBe(true);
			await settle();
			expect(lobbyInfo).toHaveBeenCalledTimes(1);
			expect(connection.failure()).toBe("No game with this code.");
			expect(socket.status()).toBe("closed");
		});

		it("waits when it is still there", async () => {
			socket.status.set("reconnecting");
			await settle();
			expect(connection.failure()).toBeNull();
			expect(socket.calls).toEqual([]);
		});

		it("asks again for the next screen, which comes while it is down", async () => {
			let answer!: (error: ApiError) => void;
			lobbyInfo.mockReturnValueOnce(new Promise((_, reject) => (answer = reject)));
			socket.status.set("reconnecting");
			await settle();
			lobbyInfo.mockRejectedValueOnce(NOT_FOUND);
			await connection.enter(CODE);
			await settle();
			expect(connection.failure()).toBe("No game with this code.");
			answer(NOT_FOUND);
			await settle();
			expect(lobbyInfo).toHaveBeenCalledTimes(2);
		});
	});

	describe("errors", () => {
		beforeEach(() => socket.receive(example));

		it("reports each one, also the same twice, but none from before", async () => {
			socket.refuse("not_ready", "Old.");
			await connection.enter(CODE);
			await settle();
			expect(connection.refusal()).toBeNull();
			socket.refuse("invalid_play", "Not valid.");
			await settle();
			const first = connection.refusal();
			expect(first?.error.message).toBe("Not valid.");
			socket.refuse("invalid_play", "Not valid.");
			await settle();
			expect(connection.refusal()?.count).toBe((first?.count ?? 0) + 1);
			await connection.enter(CODE);
			await settle();
			expect(connection.refusal()).toBeNull();
		});

		it.each([
			["lobby_full", "This game is full."],
			["game_in_progress", "This game has already started."],
			["not_host", "The connection was lost."],
		] as const)("fails after a final %s", async (code, text) => {
			await connection.enter(CODE);
			socket.refuse(code, "Server text.", true);
			await settle();
			expect(connection.failure()).toBe(text);
			expect(connection.refusal()).toBeNull();
		});

		it("asks for a name again when the server doesn't know me", async () => {
			await connection.enter(CODE);
			socket.refuse("unauthorized", "Who are you?", true);
			await settle();
			expect(forget).toHaveBeenCalledTimes(1);
			expect(navigate).toHaveBeenCalledExactlyOnceWith(["/"], { queryParams: { join: CODE } });
			expect(connection.failure()).toBeNull();
		});
	});
});
