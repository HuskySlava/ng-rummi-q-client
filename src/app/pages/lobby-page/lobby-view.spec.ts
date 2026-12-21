import type { SeatState, StateMessage } from "../../shared/api/protocol";
import { seat, waitingExample } from "../../shared/testing/fake-game-socket";
import { botCount, finalErrorText, seatSlots, startProblem } from "./lobby-view";

describe("lobby view", () => {
	let example: StateMessage;

	beforeAll(async () => {
		example = await waitingExample();
	});

	const withSeats = (...seats: SeatState[]): StateMessage => ({ ...example, seats });

	describe("seatSlots", () => {
		it("marks the host, me and the bot, and adds the free seat", () => {
			const person = { taken: true, bot: false };
			expect(seatSlots(example)).toEqual([
				{ ...person, seat: 0, name: "Ada", ready: true, isHost: true, isYou: false },
				{ ...person, seat: 1, name: "Linus", ready: false, isHost: false, isYou: true },
				{
					taken: true,
					seat: 2,
					name: "Bot Juno",
					bot: true,
					ready: true,
					isHost: false,
					isYou: false,
				},
				{ taken: false, seat: 3 },
			]);
		});

		it("keeps a gap where a seat was left", () => {
			const slots = seatSlots(withSeats(seat(1, "Linus"), seat(3, "Grace")));
			expect(slots.map((slot) => (slot.taken ? slot.name : null))).toEqual([
				null,
				"Linus",
				null,
				"Grace",
			]);
		});
	});

	describe("startProblem", () => {
		const ada = seat(0, "Ada", { ready: true });

		it("needs two players first", () => {
			expect(startProblem(withSeats(seat(1, "Linus")))).toBe("Need 2 players");
		});

		it("names the first player who isn't ready", () => {
			const state = withSeats(ada, seat(2, "Grace"), seat(3, "Alan"));
			expect(startProblem(state)).toBe("Waiting for Grace");
		});

		it("says you when it is me", () => {
			expect(startProblem(example)).toBe("Waiting for you");
		});

		it("is nothing when everyone is ready, and a bot always is", () => {
			const bot = seat(2, "Bot Juno", { bot: true, ready: false });
			expect(startProblem(withSeats(ada, bot))).toBeNull();
		});
	});

	it.each([
		["1", 1],
		["3", 3],
		["0", 0],
		["4", 0],
		["1.5", 0],
		["-1", 0],
		["abc", 0],
		["", 0],
		[undefined, 0],
		[["1", "2"], 0],
	])("reads ?bots=%s as %s", (raw, count) => {
		expect(botCount(raw)).toBe(count);
	});

	it("has a text for each final error, and none for others", () => {
		expect(finalErrorText("lobby_full")).toBe("This game is full.");
		expect(finalErrorText("game_in_progress")).toBe("This game has already started.");
		expect(finalErrorText("not_found")).toBe("No game with this code.");
		expect(finalErrorText("not_ready")).toBeNull();
	});
});
