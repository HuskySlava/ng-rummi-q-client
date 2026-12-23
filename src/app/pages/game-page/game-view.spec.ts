import type { GameResult, LastMove, StateMessage } from "../../shared/api/protocol";
import { finishedExample, playingExample, seat } from "../../shared/testing/fake-game-socket";
import type { Message } from "../../shared/ui/message/message-parts";
import { clickedHalf, gameOver, isMyTurn, nearerEnd, players } from "./game-view";

describe("game view", () => {
	let playing: StateMessage;
	let finished: StateMessage;

	beforeAll(async () => {
		playing = await playingExample();
		finished = await finishedExample();
	});

	function withGame(turn: number, last: LastMove | null): StateMessage {
		return { ...playing, game: { ...playing.game!, turn_seat: turn, last } };
	}

	it("knows my turn", () => {
		expect(isMyTurn(playing)).toBe(true);
		expect(isMyTurn(withGame(2, null))).toBe(false);
		expect(isMyTurn(finished)).toBe(false);
	});

	it("lists everyone by seat, me included", () => {
		const state: StateMessage = {
			...withGame(0, null),
			seats: [
				seat(3, "Grace", { connected: false }),
				seat(0, "Ada", { tiles: 9 }),
				seat(2, "Bot Juno", { bot: true }),
				seat(1, "Linus"),
			],
		};
		const shown = players(state);
		expect(shown.map((one) => one.name)).toEqual(["Ada", "Linus", "Bot Juno", "Grace"]);
		expect(shown.map((one) => one.isYou)).toEqual([false, true, false, false]);
		expect(shown.map((one) => one.onTurn)).toEqual([true, false, false, false]);
		expect(shown[0].tiles).toBe(9);
		expect(shown[3].connected).toBe(false);
		// The order of the server's list stays as it was.
		expect(state.seats[0].name).toBe("Grace");
	});

	it("keeps a hidden count hidden, but always knows mine", () => {
		const hidden = (mine: number | null): StateMessage => ({
			...playing,
			seats: playing.seats.map((one) => ({
				...one,
				tiles: one.seat === playing.you.seat ? mine : null,
			})),
		});
		expect(players(hidden(7)).map((one) => one.tiles)).toEqual([null, 7, null]);
		expect(players(hidden(0)).map((one) => one.tiles)).toEqual([null, 0, null]);
		// The rack of the example has 6 tiles.
		expect(players(hidden(null)).map((one) => one.tiles)).toEqual([null, 6, null]);
	});

	it("marks my own turn too", () => {
		const onTurn = players(playing).filter((one) => one.onTurn);
		expect(onTurn.map((one) => one.isYou)).toEqual([true]);
	});

	it("marks nobody's turn after the end", () => {
		const state = { ...finished, game: { ...finished.game!, turn_seat: 0 } };
		expect(players(state).some((one) => one.onTurn)).toBe(false);
	});

	function withResult(result: Partial<GameResult>): StateMessage {
		return { ...finished, result: { ...finished.result!, ...result } };
	}

	it("sums up the end", () => {
		expect(gameOver(finished)).toEqual({
			title: "You win!",
			reason: "You played every tile.",
			iWon: true,
			winnerSeat: 1,
			scores: [
				{ seat: 1, name: "Linus", score: 58, isWinner: true, isYou: true },
				{ seat: 0, name: "Ada", score: -21, isWinner: false, isYou: false },
				{ seat: 2, name: "Bot Juno", score: -37, isWinner: false, isYou: false },
			],
		});
	});

	it("has no end before the game is finished", () => {
		expect(gameOver(playing)).toBeNull();
		expect(gameOver({ ...playing, result: finished.result })).toBeNull();
		expect(gameOver({ ...finished, result: null })).toBeNull();
	});

	const ADA = { name: "Ada" };
	it.each<[number, GameResult["reason"], Message, Message]>([
		[0, "rack_empty", [ADA, " wins"], [ADA, " played every tile."]],
		[0, "pool_empty", [ADA, " wins"], "The pool ran out. Lowest rack wins."],
		[1, "pool_empty", "You win!", "The pool ran out. Lowest rack wins."],
	])("says that seat %i won with %s", (winner_seat, reason, title, text) => {
		expect(gameOver(withResult({ winner_seat, reason }))).toMatchObject({
			title,
			reason: text,
		});
	});

	it("puts the winner first, then the highest score, then the lowest seat", () => {
		const scores = [
			{ seat: 3, score: 0 },
			{ seat: 2, score: -5 },
			{ seat: 1, score: 0 },
			{ seat: 0, score: 0 },
		];
		const order = (winner_seat: number) =>
			gameOver(withResult({ winner_seat, scores }))?.scores.map((one) => one.seat);
		expect(order(1)).toEqual([1, 0, 3, 2]);
		expect(order(2)).toEqual([2, 0, 1, 3]);
	});

	it("finds the nearer end", () => {
		expect([0, 1, 2, 3].map((index) => nearerEnd(index, 4, "end"))).toEqual([
			"start",
			"start",
			"end",
			"end",
		]);
		expect(nearerEnd(1, 3, "start")).toBe("start");
		expect(nearerEnd(1, 3, "end")).toBe("end");
		expect(nearerEnd(0, 1, "start")).toBe("start");
	});

	it("finds the clicked half, and takes a key as the end", () => {
		const element = document.createElement("div");
		vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 0, 20, 5));
		const half = (clientX: number, detail: number) =>
			clickedHalf(new MouseEvent("click", { clientX, detail }), element);
		expect(half(19, 1)).toBe("start");
		expect(half(21, 1)).toBe("end");
		expect(half(0, 0)).toBe("end");
	});
});
