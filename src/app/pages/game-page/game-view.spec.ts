import type { LastMove, StateMessage } from "../../shared/api/protocol";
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

	it("sums up the end, the highest score first", () => {
		expect(gameOver(playing)).toBeNull();
		expect(gameOver(finished)).toEqual({
			title: "You win!",
			scores: [
				{ seat: 1, name: "You", score: 58 },
				{ seat: 0, name: "Ada", score: -21 },
				{ seat: 2, name: "Bot Juno", score: -37 },
			],
		});
		const lost = { ...finished, result: { ...finished.result!, winner_seat: 0 } };
		expect(gameOver(lost)?.title).toBe("Ada wins");
	});

	it.each<[LastMove["action"], number, string[], string]>([
		["play", 0, ["r09b", "j1"], "Ada played red 9, joker. Your turn"],
		["draw", 0, [], "Ada drew a tile. Your turn"],
		["pass", 0, [], "Ada passed. Your turn"],
		["timeout", 0, [], "Ada ran out of time. Your turn"],
		["draw", 1, [], "You drew a tile. Your turn"],
	])("announces %s by seat %i", (action, by, tiles, text) => {
		expect(announcement(withGame(1, { seat: by, action, tiles }))).toBe(text);
	});

	it("announces whom I wait for, and the result", () => {
		expect(announcement(withGame(2, null))).toBe("Waiting for Bot Juno");
		expect(announcement(finished)).toBe("You played red 10. You win!");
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
