import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { StateMessage, TurnSeconds } from "../../shared/api/protocol";
import { playingExample } from "../../shared/testing/fake-game-socket";
import { ServerClock } from "../../shared/time/server-clock";
import { RoomConnection } from "../room-shell/room-connection";
import { TurnClock } from "./turn-clock.service";

describe("TurnClock", () => {
	let example: StateMessage;
	let clock: TurnClock;
	const state = signal<StateMessage | null>(null);

	beforeAll(async () => {
		example = await playingExample();
	});

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
		vi.setSystemTime("2030-01-01T12:00:00Z");
		state.set(null);
		TestBed.configureTestingModule({
			providers: [TurnClock, { provide: RoomConnection, useValue: { state } }],
		});
		clock = TestBed.inject(TurnClock);
		TestBed.tick();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	function endAt(turn_ends_at: string | null, turn_seconds: TurnSeconds = 60): void {
		state.set({
			...example,
			lobby: { ...example.lobby, turn_seconds },
			game: { ...example.game!, turn_ends_at },
		});
		TestBed.tick();
	}

	function pass(ms: number): number | null {
		vi.advanceTimersByTime(ms);
		TestBed.tick();
		return clock.secondsLeft();
	}

	it("counts down to 0 and stops there", () => {
		endAt("2030-01-01T12:00:02.500Z");
		expect(clock.secondsLeft()).toBe(3);
		expect([400, 100, 900, 100, 1000].map(pass)).toEqual([3, 2, 2, 1, 0]);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("drains in small steps", () => {
		endAt("2030-01-01T12:01:00Z");
		expect(clock.time()?.fraction).toBe(1);
		pass(100);
		expect(clock.time()?.fraction).toBeCloseTo(59.9 / 60, 6);
		pass(14_900);
		expect(clock.time()).toEqual({ fraction: 0.75, secondsLeft: 45, urgent: false });
		pass(35_000);
		expect(clock.time()?.urgent).toBe(true);
	});

	it("follows the server's clock, and takes a new offset only with the next state", () => {
		const server = TestBed.inject(ServerClock);
		// With the rounding of the header the server is 14.5 seconds ahead.
		server.noteResponse("Tue, 01 Jan 2030 12:00:14 GMT");
		endAt("2030-01-01T12:01:00Z");
		expect(clock.secondsLeft()).toBe(46);
		expect(clock.time()?.fraction).toBeCloseTo(45.5 / 60, 6);
		// Now it is half a second behind.
		server.noteResponse("Tue, 01 Jan 2030 11:59:59 GMT");
		expect(pass(100)).toBe(46);
		endAt("2030-01-01T12:01:00Z");
		expect(clock.secondsLeft()).toBe(61);
	});

	it("is right after a long sleep", () => {
		endAt("2030-01-01T12:01:00Z");
		vi.setSystemTime("2030-01-01T12:00:57Z");
		expect(pass(100)).toBe(3);
	});

	it("starts again with the next turn", () => {
		endAt("2030-01-01T12:00:02Z");
		pass(1000);
		endAt("2030-01-01T12:00:31Z");
		expect(clock.secondsLeft()).toBe(30);
		expect(vi.getTimerCount()).toBe(1);
	});

	it("is null without a state, without a timer and after the end", () => {
		expect(clock.time()).toBeNull();
		endAt(null);
		expect(clock.time()).toBeNull();
		// The server sends an end for a player who is away.
		endAt("2030-01-01T12:00:30Z", 0);
		expect(clock.time()).toBeNull();
		state.set({ ...example, lobby: { ...example.lobby, status: "finished" } });
		TestBed.tick();
		expect(clock.secondsLeft()).toBeNull();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("leaves no timer behind", () => {
		endAt("2030-01-01T12:00:30Z");
		expect(vi.getTimerCount()).toBe(1);
		TestBed.resetTestingModule();
		expect(vi.getTimerCount()).toBe(0);
	});
});
