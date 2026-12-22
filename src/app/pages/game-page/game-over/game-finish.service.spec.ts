import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { StateMessage } from "../../../shared/api/protocol";
import { ConfettiService } from "../../../shared/confetti/confetti.service";
import { MotionService } from "../../../shared/motion/motion.service";
import { finishedExample, playingExample } from "../../../shared/testing/fake-game-socket";
import { RoomConnection } from "../../room-shell/room-connection";
import { GameFinish } from "./game-finish.service";

describe("GameFinish", () => {
	let playing: StateMessage;
	let won: StateMessage;
	let lost: StateMessage;
	let finish: GameFinish;
	const state = signal<StateMessage | null>(null);
	const reconnecting = signal(false);
	const reduced = signal(false);
	const confetti = { raise: vi.fn(), start: vi.fn(), stop: vi.fn() };

	beforeAll(async () => {
		playing = await playingExample();
		won = await finishedExample();
		lost = { ...won, result: { ...won.result!, winner_seat: 0 } };
	});

	beforeEach(() => {
		state.set(null);
		reconnecting.set(false);
		reduced.set(false);
		vi.clearAllMocks();
		TestBed.configureTestingModule({
			providers: [
				GameFinish,
				{ provide: RoomConnection, useValue: { state, reconnecting } },
				{ provide: MotionService, useValue: { reduced } },
				{ provide: ConfettiService, useValue: confetti },
			],
		});
		finish = TestBed.inject(GameFinish);
	});

	function receive(...states: (StateMessage | null)[]): void {
		for (const one of states) {
			state.set(one);
			TestBed.tick();
		}
	}

	it("throws confetti once for my win", () => {
		receive(playing, won, { ...won, version: 98 });
		expect(confetti.start).toHaveBeenCalledTimes(1);
		expect(finish.live()).toBe(true);
		expect(finish.pulsing()).toBeNull();
	});

	it("lets the winner pulse when it is someone else", () => {
		receive(playing, lost);
		expect(confetti.start).not.toHaveBeenCalled();
		expect(finish.live()).toBe(true);
		expect(finish.pulsing()).toBe(0);
	});

	it("lets nobody pulse with reduced motion", () => {
		reduced.set(true);
		receive(playing, lost);
		expect(finish.pulsing()).toBeNull();
	});

	it("does nothing when the game was over before I came", () => {
		receive(won, { ...won, version: 98 });
		expect(confetti.start).not.toHaveBeenCalled();
		expect(finish.live()).toBe(false);
	});

	it("does nothing when the game ended in another lobby or while I was away", () => {
		receive({ ...playing, lobby: { ...playing.lobby, code: "ABCDEF" } }, won);
		receive(playing);
		reconnecting.set(true);
		TestBed.tick();
		reconnecting.set(false);
		receive(won);
		expect(confetti.start).not.toHaveBeenCalled();
		expect(finish.live()).toBe(false);
	});

	it("goes on when the connection comes back after the end", () => {
		receive(playing, lost);
		reconnecting.set(true);
		TestBed.tick();
		reconnecting.set(false);
		receive({ ...lost, version: 98 });
		expect(finish.live()).toBe(true);
		expect(finish.pulsing()).toBe(0);
	});

	it("starts afresh with a rematch", () => {
		receive(playing, lost);
		confetti.stop.mockClear();
		receive(playing);
		expect(confetti.stop).toHaveBeenCalled();
		expect(finish.live()).toBe(false);
		expect(finish.pulsing()).toBeNull();
		receive(won);
		expect(confetti.start).toHaveBeenCalledTimes(1);
	});

	it("puts the confetti above the sheet", () => {
		receive(playing, won);
		finish.sheetOpened();
		expect(confetti.raise).toHaveBeenCalledTimes(1);
	});

	it("stops the confetti when the page goes", () => {
		receive(playing, won);
		confetti.stop.mockClear();
		TestBed.resetTestingModule();
		expect(confetti.stop).toHaveBeenCalledTimes(1);
	});
});
