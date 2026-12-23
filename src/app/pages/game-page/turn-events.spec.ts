import type { GameState, LastMove, StateMessage } from "../../shared/api/protocol";
import { finishedExample, playingExample } from "../../shared/testing/fake-game-socket";
import { plainText } from "../../shared/ui/message/message-parts";
import {
	describeLast,
	describeMoving,
	iRanOutOfTime,
	isNewMove,
	timeoutText,
	turnStarted,
} from "./turn-events";

const ADA = 0;
const ME = 1;
const JUNO = 2;
const JUNO_DREW: LastMove = { seat: JUNO, action: "draw", tiles: [] };
const MY_TIMEOUT: LastMove = { seat: ME, action: "timeout", tiles: [] };

describe("turn events", () => {
	let playing: StateMessage;
	let finished: StateMessage;

	beforeAll(async () => {
		playing = await playingExample();
		finished = await finishedExample();
	});

	const withGame = (
		game: Partial<GameState>,
		more: Partial<StateMessage> = {},
	): StateMessage => ({
		...playing,
		...more,
		game: { ...playing.game!, ...game },
	});
	const elsewhere = (state: StateMessage): StateMessage => ({
		...state,
		lobby: { ...state.lobby, code: "ABCDEF" },
	});

	describe("isNewMove", () => {
		it("is true when the last move, the pool or the table changed", () => {
			expect(isNewMove(playing, withGame({ last: JUNO_DREW }))).toBe(true);
			expect(isNewMove(playing, withGame({ pool: 61 }))).toBe(true);
			expect(isNewMove(playing, withGame({ table: [] }))).toBe(true);
		});

		it("is false for a state that came for another reason", () => {
			const seats = playing.seats.map((one) => ({ ...one, connected: false }));
			expect(isNewMove(playing, { ...structuredClone(playing), version: 42, seats })).toBe(
				false,
			);
		});

		it("is false at first, in another lobby, and in a new game", () => {
			expect(isNewMove(null, playing)).toBe(false);
			expect(isNewMove(elsewhere(playing), withGame({ last: JUNO_DREW }))).toBe(false);
			expect(isNewMove(finished, withGame({ last: null, table: [] }))).toBe(false);
		});
	});

	it.each<[LastMove, string | null]>([
		[{ seat: ADA, action: "play", tiles: ["r01a", "r02a", "r03a"] }, "Ada played 3 tiles"],
		[{ seat: ADA, action: "play", tiles: ["r01a"] }, "Ada played 1 tile"],
		[{ seat: ADA, action: "draw", tiles: [] }, "Ada drew a tile"],
		[{ seat: JUNO, action: "pass", tiles: [] }, "Bot Juno passed"],
		[{ seat: ADA, action: "timeout", tiles: [] }, "Ada ran out of time"],
		[{ seat: ME, action: "draw", tiles: [] }, null],
		[MY_TIMEOUT, null],
	])("describes %j", (last, text) => {
		const message = describeLast(last, playing.seats, ME);
		expect(message && plainText(message)).toBe(text);
		if (message) {
			expect(message[0]).toEqual({ name: last.seat === ADA ? "Ada" : "Bot Juno" });
		}
	});

	it("says who is moving tiles", () => {
		expect(describeMoving(ADA, playing.seats)).toEqual([{ name: "Ada" }, " is moving tiles"]);
		expect(plainText(describeMoving(3, playing.seats))).toBe("A player is moving tiles");
	});

	describe("turnStarted", () => {
		it("is true when the turn comes to me, also as the first thing I see", () => {
			expect(turnStarted(withGame({ turn_seat: ADA }), playing)).toBe(true);
			expect(turnStarted(null, playing)).toBe(true);
			expect(turnStarted(elsewhere(playing), playing)).toBe(true);
		});

		it("is true when a rematch begins with me, who also ended the last game", () => {
			expect(finished.game?.turn_seat).toBe(ME);
			expect(turnStarted(finished, withGame({ last: null }))).toBe(true);
		});

		it("is true when I missed a whole round", () => {
			expect(turnStarted(playing, withGame({ last: JUNO_DREW, pool: 59 }))).toBe(true);
		});

		it("is false while my turn goes on, for others, and after the end", () => {
			expect(turnStarted(playing, { ...playing, version: 42 })).toBe(false);
			expect(turnStarted(playing, withGame({ turn_seat: ADA }))).toBe(false);
			expect(turnStarted(null, finished)).toBe(false);
		});
	});

	describe("my timeout", () => {
		it("is seen once", () => {
			const next = withGame({ last: MY_TIMEOUT, pool: 61, turn_seat: JUNO });
			expect(iRanOutOfTime(playing, next)).toBe(true);
			expect(iRanOutOfTime(next, { ...next, version: 50 })).toBe(false);
			expect(iRanOutOfTime(null, next)).toBe(false);
		});

		it("isn't the timeout of another player, or another move of mine", () => {
			expect(iRanOutOfTime(playing, withGame({ last: { ...MY_TIMEOUT, seat: ADA } }))).toBe(
				false,
			);
			expect(
				iRanOutOfTime(playing, withGame({ last: { ...MY_TIMEOUT, action: "draw" } })),
			).toBe(false);
		});

		it("says what I got", () => {
			const you = { ...playing.you, rack: [...playing.you.rack, "p01a"] };
			expect(timeoutText(playing, { ...playing, you })).toBe(
				"Time ran out. You drew a tile.",
			);
			expect(timeoutText(playing, playing)).toBe("Time ran out. You passed.");
		});
	});
});
