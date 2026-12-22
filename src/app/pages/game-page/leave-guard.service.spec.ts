import { TestBed } from "@angular/core/testing";
import { GameSocket } from "../../shared/api/game-socket";
import type { StateMessage } from "../../shared/api/protocol";
import {
	FakeGameSocket,
	finishedExample,
	playingExample,
	waitingExample,
} from "../../shared/testing/fake-game-socket";
import { RoomConnection } from "../room-shell/room-connection";
import { LeaveGuard } from "./leave-guard.service";

describe("LeaveGuard", () => {
	let playing: StateMessage;
	let socket: FakeGameSocket;

	beforeAll(async () => {
		playing = await playingExample();
	});

	beforeEach(() => {
		socket = new FakeGameSocket();
		TestBed.configureTestingModule({
			providers: [
				LeaveGuard,
				{ provide: GameSocket, useValue: socket },
				{ provide: RoomConnection, useValue: { state: socket.state } },
			],
		});
		TestBed.inject(LeaveGuard);
	});

	/** Whether the browser would ask when the tab is closed now. */
	function asks(): boolean {
		TestBed.tick();
		const event = new Event("beforeunload", { cancelable: true });
		window.dispatchEvent(event);
		return event.defaultPrevented;
	}

	it("asks only while a game is running", async () => {
		expect(asks()).toBe(false);
		socket.receive(await waitingExample());
		expect(asks()).toBe(false);
		socket.receive(playing);
		expect(asks()).toBe(true);
		socket.receive(await finishedExample());
		expect(asks()).toBe(false);
		socket.receive(playing);
		expect(asks()).toBe(true);
	});

	it("still asks while the connection is lost for a moment", () => {
		socket.receive(playing);
		socket.status.set("reconnecting");
		expect(asks()).toBe(true);
	});

	it("doesn't ask after I left, or after a final error", () => {
		socket.receive(playing);
		expect(asks()).toBe(true);
		socket.close();
		expect(asks()).toBe(false);
	});

	it("doesn't ask when the page is gone", () => {
		socket.receive(playing);
		expect(asks()).toBe(true);
		TestBed.resetTestingModule();
		const event = new Event("beforeunload", { cancelable: true });
		window.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(false);
	});
});
