import { Component, inject, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { ApiConfig } from "../../shared/api/api-config";
import { GameSocket, WEB_SOCKET_FACTORY } from "../../shared/api/game-socket";
import { SessionService } from "../../shared/api/session.service";
import { RoomShell } from "./room-shell";

@Component({ template: "" })
class Blank {}

@Component({ selector: "app-test-lobby", template: "" })
class Lobby {
	readonly socket = inject(GameSocket);
}

@Component({ selector: "app-test-game", template: "" })
class Game {
	readonly socket = inject(GameSocket);
}

describe("RoomShell", () => {
	it("keeps one connection from the lobby to the game, and closes it after both", async () => {
		// The real service on a fake WebSocket, so this also proves that it closes itself.
		const webSocket = { close: vi.fn(), send: vi.fn() };
		TestBed.configureTestingModule({
			providers: [
				provideRouter([
					{ path: "", pathMatch: "full", component: Blank },
					{
						path: "",
						component: RoomShell,
						children: [
							{ path: "lobby/:code", component: Lobby },
							{ path: "game/:code", component: Game },
						],
					},
				]),
				{ provide: ApiConfig, useValue: { httpBase: "/api", wsBase: "ws://host/api" } },
				{
					provide: SessionService,
					useValue: { player: signal({ player_id: "p_1", name: "Ada", token: "tok_1" }) },
				},
				{ provide: WEB_SOCKET_FACTORY, useValue: () => webSocket },
			],
		});
		const harness = await RouterTestingHarness.create("/lobby/K7QM2P");
		const find = <T>(type: new () => T): T =>
			harness.fixture.debugElement.query((node) => node.componentInstance instanceof type)
				.componentInstance as T;

		const { socket } = find(Lobby);
		expect(socket).not.toBe(TestBed.inject(GameSocket));
		socket.connect("K7QM2P");

		await harness.navigateByUrl("/game/K7QM2P");
		expect(find(Game).socket).toBe(socket);
		expect(webSocket.close).not.toHaveBeenCalled();
		expect(socket.status()).toBe("connecting");

		await harness.navigateByUrl("/");
		expect(webSocket.close).toHaveBeenCalledTimes(1);
		expect(socket.status()).toBe("closed");
	});
});
