import type { GameResult, LastMove, StateMessage } from "../../shared/api/protocol";
import { finishedExample, playingExample, seat } from "../../shared/testing/fake-game-socket";
import { announcement, clickedHalf, gameOver, isMyTurn, nearerEnd, opponents } from "./game-view";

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

	it("lists the others in turn order after me", () => {
		const state: StateMessage = {
			...withGame(0, null),
			seats: [
				seat(0, "Ada", { tiles: 9 }),
				seat(1, "Linus"),
				seat(2, "Bot Juno", { bot: true }),
				seat(3, "Grace", { connected: false }),
			],
		};
		expect(opponents(state).map((one) => one.name)).toEqual(["Bot Juno", "Grace", "Ada"]);
		expect(opponents(state).map((one) => one.onTurn)).toEqual([false, false, true]);
		expect(opponents(state)[1].connected).toBe(false);
		expect(opponents(state)[2].tiles).toBe(9);
	});

	it("marks nobody's turn after the end", () => {
		const state = { ...finished, game: { ...finished.game!, turn_seat: 0 } };
		expect(opponents(state).some((one) => one.onTurn)).toBe(false);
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

	it.each<[number, GameResult["reason"], string, string]>([
		[0, "rack_empty", "Ada wins", "Ada played every tile."],
		[0, "pool_empty", "Ada wins", "The pool ran out. Lowest rack wins."],
		[1, "pool_empty", "You win!", "The pool ran out. Lowest rack wins."],
	])("says that seat %i won with %s", (winner_seat, reason, title, text) => {
		expect(gameOver(withResult({ winner_seat, reason }))).toMatchObject({ title, reason: text });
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

	it.each<[LastMove["action"], number, string[], string]>([
		["play", 0, ["r09b", "j1"], "Ada played red 9, joker. Your turn"],
		["draw", 0, [], "Ada drew a tile. Your turn"],
		["pass", 0, [], "Ada passed. Your turn"],
		["timeout", 0, [], "Ada ran out of time. Your turn"],
		["draw", 1, [], "You drew a tile. Your turn"],
		// The toast says it.
		["timeout", 1, [], "Your turn"],
	])("announces %s by seat %i", (action, by, tiles, text) => {
		expect(announcement(withGame(1, { seat: by, action, tiles }))).toBe(text);
	});

	it("announces whom I wait for, and the result", () => {
		expect(announcement(withGame(2, null))).toBe("Waiting for Bot Juno");
		expect(announcement(finished)).toBe("You played red 10. You win! You played every tile.");
		expect(announcement(withResult({ winner_seat: 0, reason: "pool_empty" }))).toBe(
			"You played red 10. Ada wins. The pool ran out. Lowest rack wins.",
		);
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
