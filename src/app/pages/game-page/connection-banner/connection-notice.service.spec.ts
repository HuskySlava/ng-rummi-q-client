import { computed, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { SocketStatus } from "../../../shared/api/game-socket";
import { OnlineService } from "../../../shared/connection/online.service";
import { RoomConnection } from "../../room-shell/room-connection";
import { BACK_MS, ConnectionNotice } from "./connection-notice.service";

describe("ConnectionNotice", () => {
	let notice: ConnectionNotice;
	const status = signal<SocketStatus>("open");
	const state = signal<object | null>(null);
	const failure = signal<string | null>(null);
	const network = signal(true);

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		status.set("open");
		state.set({});
		failure.set(null);
		network.set(true);
		TestBed.configureTestingModule({
			providers: [
				ConnectionNotice,
				{ provide: OnlineService, useValue: { online: network } },
				{
					provide: RoomConnection,
					useValue: {
						state,
						failure,
						online: computed(() => status() === "open"),
						reconnecting: computed(() => status() === "reconnecting"),
					},
				},
			],
		});
		notice = TestBed.inject(ConnectionNotice);
		TestBed.tick();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	function become(next: SocketStatus): string | null {
		status.set(next);
		TestBed.tick();
		return notice.text();
	}

	function setNetwork(online: boolean): string | null {
		network.set(online);
		TestBed.tick();
		return notice.text();
	}

	function pass(ms: number): string | null {
		vi.advanceTimersByTime(ms);
		TestBed.tick();
		return notice.text();
	}

	it("says nothing while all is well", () => {
		expect(notice.text()).toBeNull();
	});

	it("stays while reconnecting, and then says for 2 seconds that I am back", () => {
		expect(become("reconnecting")).toBe("Reconnecting…");
		expect(pass(60_000)).toBe("Reconnecting…");
		expect(become("open")).toBe("Back online");
		expect(pass(BACK_MS - 1)).toBe("Back online");
		expect(pass(1)).toBeNull();
	});

	it("puts offline before reconnecting", () => {
		become("reconnecting");
		expect(setNetwork(false)).toBe("You're offline");
		expect(pass(60_000)).toBe("You're offline");
		expect(setNetwork(true)).toBe("Reconnecting…");
		expect(become("open")).toBe("Back online");
	});

	it("isn't back before the network is, too", () => {
		become("reconnecting");
		setNetwork(false);
		expect(become("open")).toBe("You're offline");
		expect(setNetwork(true)).toBe("Back online");
	});

	it("doesn't say that I am back when only the network was away", () => {
		expect(setNetwork(false)).toBe("You're offline");
		expect(setNetwork(true)).toBeNull();
	});

	it("doesn't say that I am back on the first connection", () => {
		state.set(null);
		become("connecting");
		expect(become("reconnecting")).toBe("Reconnecting…");
		expect(become("open")).toBeNull();
	});

	it("forgets the loss when another lobby is opened", () => {
		become("reconnecting");
		become("connecting");
		expect(become("open")).toBeNull();
	});

	it("drops Back online when the connection goes again", () => {
		become("reconnecting");
		become("open");
		expect(become("reconnecting")).toBe("Reconnecting…");
		expect(vi.getTimerCount()).toBe(0);
	});

	it("leaves the word to the final error", () => {
		become("reconnecting");
		failure.set("No game with this code.");
		setNetwork(false);
		expect(notice.text()).toBeNull();
	});
});
