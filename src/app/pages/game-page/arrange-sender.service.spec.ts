import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { GameSocket } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { StateMessage } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { OnlineService } from "../../shared/connection/online.service";
import { FakeGameSocket, playingExample } from "../../shared/testing/fake-game-socket";
import { RoomConnection } from "../room-shell/room-connection";
import { ARRANGE_GAP_MS, ARRANGE_WAIT_MS, ArrangeSender } from "./arrange-sender.service";
import { GameStore, RACK_STORAGE } from "./game-store";
import { HintService } from "./hint.service";

const ME = 1;
const ADA = 0;
const RUN = ["r05a", "r06a", "r07a"];
const GROUP = ["b11a", "k11a", "p11a"];
const START = [RUN, GROUP];
const NEW_MELD = { kind: "newMeld" } as const;

describe("ArrangeSender", () => {
	let example: StateMessage;
	let socket: FakeGameSocket;
	let store: GameStore;
	let version: number;
	const network = signal(true);

	beforeAll(async () => {
		example = await playingExample();
	});

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		vi.stubGlobal("localStorage", undefined);
		version = 0;
		network.set(true);
		socket = new FakeGameSocket();
		const storage = {
			getItem: () => null,
			setItem: () => undefined,
			removeItem: () => undefined,
		};
		TestBed.configureTestingModule({
			providers: [
				ArrangeSender,
				GameStore,
				HintService,
				provideRouter([]),
				{ provide: GameSocket, useValue: socket },
				{ provide: LobbyApi, useValue: { lobbyInfo: () => Promise.resolve() } },
				{ provide: SessionService, useValue: {} },
				{ provide: OnlineService, useValue: { online: network } },
				{ provide: RACK_STORAGE, useValue: () => storage },
			],
		});
		socket.receive(state());
		void TestBed.inject(RoomConnection).enter(example.lobby.code);
		store = TestBed.inject(GameStore);
		TestBed.inject(ArrangeSender);
		TestBed.tick();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	function state(turn = ME, table = START): StateMessage {
		return {
			...example,
			version: ++version,
			you: { seat: ME, rack: ["r08a", "r04a", "k01a"], melded: true },
			game: { ...example.game!, table, turn_seat: turn },
		};
	}

	function pass(ms: number): void {
		TestBed.tick();
		vi.advanceTimersByTime(ms);
		TestBed.tick();
	}

	function receive(next: StateMessage): void {
		socket.receive(next);
		TestBed.tick();
	}

	const place = (id: string) => store.place([id], NEW_MELD);
	const filled = () => store.table().filter((meld) => meld.length > 0);

	it("sends nothing before I change the table", () => {
		pass(5000);
		expect(socket.arranged).toEqual([]);
	});

	it.each<[string, () => unknown, string[][]]>([
		["a placed tile", () => place("r08a"), [RUN, GROUP, ["r08a"]]],
		["a tile that moved", () => place("r05a"), [["r06a", "r07a"], GROUP, ["r05a"]]],
		["a split", () => store.split(0, 1), [["r05a"], ["r06a", "r07a"], GROUP]],
	])("sends the table after %s", (_, change, table) => {
		change();
		pass(5000);
		expect(socket.arranged).toEqual([table]);
	});

	it("sends the table after a played hint, but not for the hint itself", () => {
		const hints = TestBed.inject(HintService);
		hints.press();
		pass(1000);
		expect(socket.arranged).toEqual([]);
		hints.press();
		pass(1000);
		expect(socket.arranged).toEqual([filled()]);
		expect(socket.arranged).not.toEqual([START]);
	});

	it.each<[string, () => unknown]>([
		["a tile that I took back", () => store.place(["r08a"], { kind: "rack", index: 0 })],
		["Undo", () => store.undo()],
		["Reset", () => store.reset()],
	])("sends the table as it was at first after %s", (_, change) => {
		place("r08a");
		pass(1000);
		change();
		pass(1000);
		expect(socket.arranged).toEqual([[RUN, GROUP, ["r08a"]], START]);
	});

	it("waits until I pause, and then sends only the last table", () => {
		place("r08a");
		pass(ARRANGE_WAIT_MS - 1);
		expect(socket.arranged).toEqual([]);
		place("r04a");
		pass(ARRANGE_WAIT_MS - 1);
		expect(socket.arranged).toEqual([]);
		pass(1);
		expect(socket.arranged).toEqual([[RUN, GROUP, ["r08a"], ["r04a"]]]);
	});

	it("leaves time between two messages, and doesn't lose the last one", () => {
		place("r08a");
		pass(ARRANGE_WAIT_MS);
		place("r04a");
		pass(ARRANGE_GAP_MS - 1);
		expect(socket.arranged.length).toBe(1);
		pass(1);
		expect(socket.arranged.length).toBe(2);
		expect(socket.arranged[1]).toEqual([RUN, GROUP, ["r08a"], ["r04a"]]);
	});

	it("never sends more than 4 a second", () => {
		const times: number[] = [];
		for (let now = 0; now < 5000; now += 10) {
			if (now % 160 === 0) {
				if ((now / 160) % 2 === 0) {
					place("k01a");
				} else {
					store.undo();
				}
			}
			pass(10);
			if (socket.arranged.length > times.length) {
				times.push(now);
			}
		}
		expect(times.length).toBeGreaterThan(5);
		const gaps = times.slice(1).map((time, index) => time - times[index]);
		expect(Math.min(...gaps)).toBeGreaterThanOrEqual(ARRANGE_GAP_MS);
		pass(1000);
		expect(socket.arranged.at(-1)).toEqual(filled());
	});

	it("sends nothing when the table is again the one that they see", () => {
		place("r08a");
		pass(100);
		store.undo();
		pass(1000);
		expect(socket.arranged).toEqual([]);
	});

	it("sends nothing for my rack, which doesn't make the table wait either", () => {
		store.toggleSort();
		store.place(["k01a"], { kind: "rack", index: 0 });
		pass(1000);
		expect(socket.arranged).toEqual([]);
		place("r08a");
		pass(ARRANGE_WAIT_MS - 50);
		store.toggleSort();
		pass(50);
		expect(socket.arranged.length).toBe(1);
	});

	it("sends nothing when it isn't my turn, also not what still waited", () => {
		place("r08a");
		TestBed.tick();
		receive(state(ADA));
		store.toggleSort();
		pass(1000);
		expect(socket.arranged).toEqual([]);
	});

	it("starts each turn from its own table", () => {
		place("r08a");
		pass(1000);
		receive(state(ADA));
		receive(state(ME));
		pass(1000);
		expect(socket.arranged.length).toBe(1);
		place("r08a");
		pass(1000);
		expect(socket.arranged.length).toBe(2);
	});

	it("doesn't send again for another state in my turn", () => {
		place("r08a");
		pass(1000);
		receive(state());
		pass(1000);
		expect(socket.arranged.length).toBe(1);
	});

	it.each<[string, () => void, () => void]>([
		["the server", () => socket.drop(), () => socket.receive(state())],
		["the network", () => network.set(false), () => network.set(true)],
	])("waits for %s, and then sends what is new", (_, lose, find) => {
		place("r08a");
		pass(100);
		lose();
		pass(5000);
		expect(socket.arranged).toEqual([]);
		find();
		pass(ARRANGE_WAIT_MS);
		expect(socket.arranged).toEqual([[RUN, GROUP, ["r08a"]]]);
	});

	it("sends nothing while my turn is on its way, but after a refusal", () => {
		store.place(["r08a"], { kind: "meld", meld: 0, index: 3 });
		pass(100);
		store.endTurn();
		pass(5000);
		expect(socket.sent.map(({ type }) => type)).toEqual(["play"]);
		expect(socket.arranged).toEqual([]);
		socket.refuse("invalid_play", "Not valid.");
		pass(ARRANGE_WAIT_MS);
		expect(socket.arranged).toEqual([[[...RUN, "r08a"], GROUP]]);
	});

	it("sends nothing after the page is gone", () => {
		place("r08a");
		TestBed.tick();
		TestBed.resetTestingModule();
		vi.advanceTimersByTime(5000);
		expect(socket.arranged).toEqual([]);
	});
});
