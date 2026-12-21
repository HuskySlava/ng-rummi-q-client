import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { StateMessage } from "../../shared/api/protocol";
import { playingExample } from "../../shared/testing/fake-game-socket";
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

	function endAt(turn_ends_at: string | null): void {
		state.set({ ...example, game: { ...example.game!, turn_ends_at } });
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
		expect([499, 1, 999, 1, 1000].map(pass)).toEqual([3, 2, 2, 1, 0]);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("starts again with the next turn", () => {
		endAt("2030-01-01T12:00:02Z");
		pass(1000);
		endAt("2030-01-01T12:00:31Z");
		expect(clock.secondsLeft()).toBe(30);
		expect(vi.getTimerCount()).toBe(1);
	});

	it("is null without a state, without a timer and after the end", () => {
		expect(clock.secondsLeft()).toBeNull();
		endAt(null);
		expect(clock.secondsLeft()).toBeNull();
		state.set({ ...example, lobby: { ...example.lobby, status: "finished" } });
		TestBed.tick();
		expect(clock.secondsLeft()).toBeNull();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("leaves no timer behind", () => {
		endAt("2030-01-01T12:00:30Z");
		TestBed.resetTestingModule();
		expect(vi.getTimerCount()).toBe(0);
	});
});
