import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { GameSocket } from "../../shared/api/game-socket";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { LastMove, LobbyStatus, StateMessage } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { OnlineService } from "../../shared/connection/online.service";
import {
	FakeGameSocket,
	finishedExample,
	playingExample,
} from "../../shared/testing/fake-game-socket";
import { protocolExamples } from "../../shared/testing/protocol-examples";
import { RoomConnection } from "../room-shell/room-connection";
import { GameStore, RACK_STORAGE, type RackStorage } from "./game-store";

const CODE = "K7QM2P";
const KEY = `rq-rack-${CODE}`;
const ME = 1;
const ADA = 0;

const RUN = "r05a r06a r07a";
const GROUP = "b11a k11a p11a";

const tiles = (text: string) => text.split(" ").filter(Boolean);

interface Options {
	rack?: string;
	table?: string[];
	turn?: number;
	melded?: boolean;
	status?: LobbyStatus;
	code?: string;
	host?: number;
	last?: LastMove;
	hints?: boolean;
}

describe("GameStore", () => {
	let example: StateMessage;
	let finished: StateMessage;
	let socket: FakeGameSocket;
	let connection: RoomConnection;
	let store: GameStore;
	let saved: Map<string, string>;
	let version: number;
	const network = signal(true);

	beforeAll(async () => {
		example = await playingExample();
		finished = await finishedExample();
	});

	beforeEach(() => {
		version = 0;
		network.set(true);
		saved = new Map();
	});

	function state(options: Options = {}): StateMessage {
		const { rack = "r08a r04a k01a", table = [RUN, GROUP], turn = ME, melded = true } = options;
		const { status = "playing", code = CODE, host = ADA, last = example.game!.last } = options;
		return {
			...example,
			version: ++version,
			lobby: { ...example.lobby, code, status, host_seat: host, hints: options.hints },
			you: { seat: ME, rack: tiles(rack), melded },
			game: { ...example.game!, table: table.map(tiles), turn_seat: turn, last },
			result: status === "finished" ? finished.result : null,
		};
	}

	/** Makes the store with a socket that has this state already. */
	function start(options: Options = {}, storage?: () => RackStorage): void {
		TestBed.resetTestingModule();
		socket = new FakeGameSocket();
		const memory: RackStorage = {
			getItem: (key) => saved.get(key) ?? null,
			setItem: (key, value) => void saved.set(key, value),
			removeItem: (key) => void saved.delete(key),
		};
		TestBed.configureTestingModule({
			providers: [
				GameStore,
				provideRouter([]),
				{ provide: GameSocket, useValue: socket },
				{ provide: LobbyApi, useValue: { lobbyInfo: () => Promise.resolve() } },
				{ provide: SessionService, useValue: {} },
				{ provide: OnlineService, useValue: { online: network } },
				{ provide: RACK_STORAGE, useValue: storage ?? (() => memory) },
			],
		});
		connection = TestBed.inject(RoomConnection);
		socket.receive(state(options));
		void connection.enter(options.code ?? CODE);
		store = TestBed.inject(GameStore);
		TestBed.tick();
	}

	function receive(options: Options = {}): void {
		socket.receive(state(options));
		TestBed.tick();
	}

	/** Selects tiles, all but the first as with shift. */
	function select(...ids: string[]): void {
		ids.forEach((id, index) => store.pressTile(id, index > 0, "end"));
	}

	const table = () => store.table().map((meld) => meld.join(" "));
	const rack = () => store.rack().join(" ");
	const selection = () => [...store.selection()].sort().join(" ");
	const action = () => store.mainAction();

	it.each([
		[true, true],
		[false, false],
		[undefined, true],
	])("with hints %s from the server, offers them: %s", (hints, offered) => {
		start({ hints });
		expect(store.hintsOffered()).toBe(offered);
	});

	describe("the turn", () => {
		it("shows the server's table and rack when it isn't mine", () => {
			start({ turn: ADA });
			expect(store.isMyTurn()).toBe(false);
			expect(table()).toEqual([RUN, GROUP]);
			expect(rack()).toBe("r08a r04a k01a");
			expect(action()).toEqual({ kind: "waiting", name: "Ada" });
			receive({ turn: ADA, table: [RUN], rack: "r08a" });
			expect(table()).toEqual([RUN]);
			expect(rack()).toBe("r08a");
		});

		it("starts a draft when it becomes mine, and drops it after", () => {
			start({ turn: ADA });
			receive();
			expect(store.isMyTurn()).toBe(true);
			select("r08a");
			store.pressMeld(0, "end");
			expect(table()).toEqual([`${RUN} r08a`, GROUP]);
			expect([...store.playedTiles()]).toEqual(["r08a"]);

			receive({ turn: 2, table: [`${RUN} r08a`, GROUP], rack: "r04a k01a" });
			expect(store.isMyTurn()).toBe(false);
			expect(table()).toEqual([`${RUN} r08a`, GROUP]);
			expect(rack()).toBe("r04a k01a");
			expect(store.playedTiles().size).toBe(0);
		});

		it("keeps the draft and the selection when the table is the same after a reconnect", () => {
			start();
			select("r08a");
			store.pressMeld(0, "end");
			select("r04a");
			socket.status.set("reconnecting");
			receive();
			expect(table()).toEqual([`${RUN} r08a`, GROUP]);
			expect(rack()).toBe("r04a k01a");
			expect(selection()).toBe("r04a");
			store.undo();
			expect(table()).toEqual([RUN, GROUP]);
		});

		it("starts again with a tile that I got in the meantime: that is another turn", () => {
			start();
			select("r08a");
			store.pressMeld(0, "end");
			receive({ rack: "b02a r08a r04a k01a" });
			expect(table()).toEqual([RUN, GROUP]);
			expect(rack()).toBe("r08a r04a k01a b02a");
			expect(store.canUndo()).toBe(false);
		});

		it.each([
			["it is the turn of another player", ADA, "b02a r08a r04a k01a"],
			["I passed, and it is my turn again", ME, "r08a r04a k01a"],
		])("drops everything when my time ran out and %s", (_, turn, mine) => {
			start();
			select("r08a");
			store.pressMeld(0, "end");
			select("r04a");
			socket.status.set("reconnecting");
			receive({ turn, rack: mine, last: { seat: ME, action: "timeout", tiles: [] } });
			expect(table()).toEqual([RUN, GROUP]);
			expect(rack().startsWith("r08a r04a k01a")).toBe(true);
			expect(selection()).toBe("");
			expect(store.canUndo()).toBe(false);
		});

		it("starts again when the table has changed", () => {
			start();
			select("r08a");
			store.pressMeld(0, "end");
			receive({ table: [RUN] });
			expect(table()).toEqual([RUN]);
			expect(rack()).toBe("r08a r04a k01a");
			expect(store.canUndo()).toBe(false);
		});

		it("forgets everything in another lobby", async () => {
			start();
			select("r08a");
			store.pressMeld(0, "end");
			select("r04a");
			void connection.enter("ABCDEF");
			receive({ code: "ABCDEF", rack: "k01a r04a r08a" });
			expect(table()).toEqual([RUN, GROUP]);
			expect(rack()).toBe("k01a r04a r08a");
			expect(selection()).toBe("");
		});
	});

	describe("the rack order", () => {
		it("stays across states, with new tiles at the end", () => {
			start({ turn: ADA });
			select("k01a");
			store.pressRack("r08a");
			expect(rack()).toBe("k01a r08a r04a");
			receive({ turn: ADA, rack: "b09a r08a r04a k01a" });
			expect(rack()).toBe("k01a r08a r04a b09a");
			receive({ rack: "b09a r08a k01a" });
			expect(rack()).toBe("k01a r08a b09a");
		});

		it("is saved, and used again after a reload", () => {
			start();
			store.toggleSort();
			TestBed.tick();
			expect(saved.get(KEY)).toBe(JSON.stringify(["r04a", "r08a", "k01a"]));
			start({ rack: "r08a r04a k01a b02a" });
			expect(rack()).toBe("r04a r08a k01a b02a");
		});

		it("is saved for each lobby", () => {
			saved.set("rq-rack-ABCDEF", JSON.stringify(["k01a"]));
			start();
			expect(rack()).toBe("r08a r04a k01a");
		});

		it("is removed at the end, and a rematch starts fresh", () => {
			start();
			store.toggleSort();
			receive({ status: "finished" });
			expect(saved.has(KEY)).toBe(false);
			receive({ rack: "k01a b02a r04a" });
			expect(rack()).toBe("k01a b02a r04a");
		});

		it.each(["not json", "{}", "[1, null]"])("ignores a saved %s", (text) => {
			saved.set(KEY, text);
			start();
			expect(rack()).toBe("r08a r04a k01a");
		});

		it("works without storage", () => {
			start({}, () => {
				throw new Error("Blocked");
			});
			store.toggleSort();
			TestBed.tick();
			receive();
			expect(rack()).toBe("r04a r08a k01a");
		});

		it("sorts by colour, then by number, also during a draft", () => {
			start({ rack: "k01a r08a r04a" });
			select("r04a");
			store.pressNewMeld();
			expect(store.sortBy()).toBe("color");
			store.toggleSort();
			expect(rack()).toBe("r08a k01a");
			expect(store.sortBy()).toBe("number");
			store.toggleSort();
			expect(rack()).toBe("k01a r08a");
			expect(table()).toEqual([RUN, GROUP, "r04a"]);
			store.undo();
			expect(rack()).toBe("k01a r04a r08a");
		});
	});

	describe("the selection", () => {
		beforeEach(() => start());

		it("selects with one press and unselects with the second", () => {
			select("r08a");
			expect(selection()).toBe("r08a");
			select("r08a");
			expect(selection()).toBe("");
		});

		it("changes to another rack tile", () => {
			select("r08a");
			select("r04a");
			expect(selection()).toBe("r04a");
		});

		it("extends and shrinks one by one", () => {
			select("r08a", "r04a", "r07a");
			expect(selection()).toBe("r04a r07a r08a");
			store.pressTile("r04a", true, "end");
			expect(selection()).toBe("r07a r08a");
			store.pressTile("r07a", false, "end");
			expect(selection()).toBe("r08a");
		});

		it("ignores a tile that isn't there", () => {
			select("p13a");
			expect(selection()).toBe("");
		});
	});

	describe("the moves", () => {
		beforeEach(() => start());

		it.each([
			["r04a", "start", `r04a ${RUN}`],
			["r08a", "end", `${RUN} r08a`],
		] as const)("adds %s at the %s of a meld", (tile, end, meld) => {
			select(tile);
			store.pressMeld(0, end);
			expect(table()).toEqual([meld, GROUP]);
			expect(selection()).toBe("");
			expect(store.moved()).toEqual({ tile });
		});

		it("takes a press on a table tile as one on its meld", () => {
			select("r04a");
			store.pressTile("r05a", false, "start");
			expect(table()[0]).toBe(`r04a ${RUN}`);
		});

		it("inserts into a gap", () => {
			select("k01a");
			store.pressGap(0, 1);
			expect(table()[0]).toBe("r05a k01a r06a r07a");
		});

		it("moves within a meld to the gap that was pressed", () => {
			select("b11a");
			store.pressGap(1, 2);
			expect(table()[1]).toBe("k11a b11a p11a");
		});

		it("puts a tile where it makes the meld valid, whatever was pressed", () => {
			select("r04a");
			store.pressMeld(0, "end");
			expect(table()[0]).toBe(`r04a ${RUN}`);
			select("r08a");
			store.pressGap(0, 1);
			expect(table()[0]).toBe(`r04a ${RUN} r08a`);
			store.undo();
			expect(table()[0]).toBe(`r04a ${RUN}`);
		});

		it("starts a meld", () => {
			select("r07a");
			store.pressNewMeld();
			expect(table()).toEqual(["r05a r06a", GROUP, "r07a"]);
		});

		it("moves several tiles in their order on the screen, as one step", () => {
			select("k01a", "r08a", "r07a");
			store.pressNewMeld();
			expect(table()).toEqual(["r05a r06a", GROUP, "r07a r08a k01a"]);
			expect(rack()).toBe("r04a");
			store.undo();
			expect(table()).toEqual([RUN, GROUP]);
			expect(store.canUndo()).toBe(false);
		});

		it("inserts several tiles, also some of the same meld", () => {
			select("r05a", "k01a");
			store.pressGap(0, 2);
			expect(table()[0]).toBe("r06a r05a k01a r07a");
		});

		it("takes tiles back with a press on a rack tile", () => {
			select("r08a", "r04a");
			store.pressNewMeld();
			select("r08a", "r04a");
			store.pressTile("k01a", false, "end");
			expect(rack()).toBe("r08a r04a k01a");
			expect(selection()).toBe("");
		});

		it("takes tiles back to the place in the rack that was pressed", () => {
			select("r08a");
			store.pressNewMeld();
			select("r08a");
			store.pressRack("k01a");
			expect(rack()).toBe("r04a r08a k01a");
			select("r04a");
			store.pressNewMeld();
			select("r04a");
			store.pressRack(null);
			expect(rack()).toBe("r08a k01a r04a");
		});

		it("takes nothing back when one tile isn't mine", () => {
			select("r08a");
			store.pressNewMeld();
			select("r08a", "r07a");
			store.pressRack(null);
			expect(table()).toEqual([RUN, GROUP, "r08a"]);
			expect(selection()).toBe("r07a r08a");
			store.pressTile("k01a", false, "end");
			expect(table()).toEqual([RUN, GROUP, "r08a"]);
			expect(selection()).toBe("k01a");
		});

		it("does nothing without a selection", () => {
			store.pressMeld(0, "end");
			store.pressNewMeld();
			store.pressRack(null);
			expect(table()).toEqual([RUN, GROUP]);
			expect(store.canUndo()).toBe(false);
		});

		it("resets the whole turn", () => {
			select("r08a");
			store.pressMeld(0, "end");
			select("r05a");
			store.pressNewMeld();
			store.reset();
			expect(table()).toEqual([RUN, GROUP]);
			expect(rack()).toBe("r08a r04a k01a");
			expect(store.canUndo()).toBe(false);
		});
	});

	describe("place", () => {
		beforeEach(() => start());

		it("puts a tile into a meld, a new meld and the rack", () => {
			expect(store.place(["r08a"], { kind: "meld", meld: 0, index: 3 })).toBe(true);
			expect(table()).toEqual([`${RUN} r08a`, GROUP]);
			expect(store.moved()).toEqual({ tile: "r08a" });
			expect(store.place(["r04a"], { kind: "newMeld" })).toBe(true);
			expect(table()).toEqual([`${RUN} r08a`, GROUP, "r04a"]);
			expect(store.place(["r08a"], { kind: "rack", index: 0 })).toBe(true);
			expect(table()).toEqual([RUN, GROUP, "r04a"]);
			expect(rack()).toBe("r08a k01a");
		});

		it.each([
			[0, 3, "k11a p11a b11a"],
			[0, 2, "k11a b11a p11a"],
			[2, 0, "p11a b11a k11a"],
			[2, 1, "b11a p11a k11a"],
		])("moves tile %i of a group to its gap %i", (from, index, expected) => {
			const id = tiles(GROUP)[from];
			expect(store.place([id], { kind: "meld", meld: 1, index })).toBe(true);
			expect(table()[1]).toBe(expected);
		});

		it("leaves a tile of a run where it belongs", () => {
			expect(store.place(["r05a"], { kind: "meld", meld: 0, index: 3 })).toBe(false);
			expect(table()).toEqual([RUN, GROUP]);
		});

		it("joins a whole meld to another one, as one step", () => {
			start({ table: ["r08b r09a r10a", RUN] });
			expect(store.place(tiles(RUN), { kind: "meld", meld: 0, index: 3 })).toBe(true);
			expect(table()).toEqual([`${RUN} r08b r09a r10a`, ""]);
			store.undo();
			expect(table()).toEqual(["r08b r09a r10a", RUN]);
		});

		it.each([0, 1])("changes nothing at gap %i, beside the tile", (index) => {
			select("k01a");
			expect(store.place(["r05a"], { kind: "meld", meld: 0, index })).toBe(false);
			expect(store.place(["r08a"], { kind: "rack", index })).toBe(false);
			expect(store.canUndo()).toBe(false);
			expect(selection()).toBe("k01a");
		});

		it("moves several tiles as one step, and clears the selection", () => {
			select("r05a", "r08a");
			expect(store.place(["r05a", "r08a"], { kind: "meld", meld: 0, index: 2 })).toBe(true);
			expect(table()[0]).toBe("r06a r05a r08a r07a");
			expect(selection()).toBe("");
			store.undo();
			expect(table()).toEqual([RUN, GROUP]);
			expect(store.canUndo()).toBe(false);
		});

		it.each([
			["r08a", 3, "r04a k01a r08a"],
			["r08a", 2, "r04a r08a k01a"],
			["k01a", 0, "k01a r08a r04a"],
			["k01a", 1, "r08a k01a r04a"],
		])("moves %s in the rack to gap %i", (id, index, expected) => {
			expect(store.place([id], { kind: "rack", index })).toBe(true);
			expect(rack()).toBe(expected);
			expect(store.canUndo()).toBe(false);
		});

		it("finds the place in the rack when the gap is before a tile that moves too", () => {
			expect(store.place(["r08a", "r04a"], { kind: "rack", index: 1 })).toBe(false);
			expect(store.place(["r08a", "k01a"], { kind: "rack", index: 2 })).toBe(true);
			expect(rack()).toBe("r04a r08a k01a");
		});

		it("takes a tile back to the gap that is shown, past those on the table", () => {
			store.place(["r08a", "r04a"], { kind: "newMeld" });
			expect(rack()).toBe("k01a");
			expect(store.place(["r08a"], { kind: "rack", index: 1 })).toBe(true);
			expect(rack()).toBe("k01a r08a");
		});

		it("takes nothing back that isn't mine", () => {
			expect(store.place(["r05a"], { kind: "rack", index: 0 })).toBe(false);
			expect(table()).toEqual([RUN, GROUP]);
		});
	});

	describe("a whole meld", () => {
		it("is split, and the second part comes right after the first", () => {
			start();
			select("k01a");
			store.split(0, 1);
			expect(table()).toEqual(["r05a", "r06a r07a", GROUP]);
			expect(selection()).toBe("");
			expect(store.moved()).toEqual({ tile: "r06a", split: 0 });
			store.undo();
			expect(table()).toEqual([RUN, GROUP]);
		});

		it("isn't split at its ends", () => {
			start();
			store.split(0, 0);
			store.split(0, 3);
			expect(store.canUndo()).toBe(false);
		});

		it("is left alone when I may not move its tiles", () => {
			start({ melded: false, rack: "k01a k02a k03a" });
			store.split(0, 1);
			expect(table()).toEqual([RUN, GROUP]);
			expect([...store.movableMelds()]).toEqual([]);
			store.place(["k01a", "k02a"], { kind: "newMeld" });
			expect([...store.movableMelds()]).toEqual([2]);
			store.split(2, 1);
			expect(table()).toEqual([RUN, GROUP, "k01a", "k02a"]);
			receive({ turn: ADA });
			expect(store.movableMelds().size).toBe(0);
		});

		it("is selected as one, then not, and joins with a press", () => {
			start({ table: ["r08b r09a r10a", RUN] });
			select("k01a");
			store.selectMeld(1);
			expect(selection()).toBe(RUN);
			store.selectMeld(1);
			expect(selection()).toBe("");
			store.selectMeld(1);
			store.pressTile("r10a", false, "end");
			expect(table()[0]).toBe(`${RUN} r08b r09a r10a`);
		});

		it("isn't selected when it isn't my turn", () => {
			start({ turn: ADA });
			store.selectMeld(0);
			expect(selection()).toBe("");
		});
	});

	describe("the sets in my rack", () => {
		const RACK = "k13a r01a b01a r02a j1 k01a r03a";
		const breaks = () => [...store.rackBreaks()].join(" ");

		beforeEach(() => {
			start({ rack: RACK });
			store.toggleSort();
			store.toggleSort();
			expect(store.sortBy()).toBe("sets");
			expect(breaks()).toBe("");
			store.toggleSort();
		});

		it("come first, with a gap after them, and colour is next", () => {
			expect(rack()).toBe("r01a r02a r03a b01a k01a k13a j1");
			expect(breaks()).toBe("b01a");
			expect(store.sortBy()).toBe("color");
			store.toggleSort();
			expect(breaks()).toBe("");
		});

		it("stay while tiles are played, taken back and drawn", () => {
			select("r02a");
			store.pressNewMeld();
			expect(rack()).toBe("r01a r03a b01a k01a k13a j1");
			expect(breaks()).toBe("b01a");
			store.undo();
			expect(breaks()).toBe("b01a");
			receive({ rack: `${RACK} p05a` });
			expect(rack()).toBe("r01a r02a r03a b01a k01a k13a j1 p05a");
			expect(breaks()).toBe("b01a");
		});

		it("are forgotten when I move a tile in my rack, or get a new one", () => {
			store.place(["k13a"], { kind: "rack", index: 0 });
			expect(breaks()).toBe("");
			store.toggleSort();
			store.toggleSort();
			store.toggleSort();
			expect(breaks()).toBe("b01a");
			receive({ status: "finished" });
			receive({ rack: RACK });
			expect(breaks()).toBe("");
		});
	});

	describe("the badges", () => {
		it("are only on what I changed in my turn", () => {
			start();
			expect(store.badges()).toEqual([null, null]);
			store.place(["r08a"], { kind: "meld", meld: 0, index: 3 });
			expect(store.badges()).toEqual([{ kind: "valid", label: "Valid meld" }, null]);
			receive({ turn: ADA });
			expect(store.badges()).toEqual([]);
		});
	});

	describe("the wish to draw", () => {
		beforeEach(() => start());

		const move = () => store.place(["r08a"], { kind: "meld", meld: 0, index: 3 });

		it("draws at once when nothing was moved", () => {
			store.requestDraw();
			expect(store.drawQuestion()).toBe(false);
			expect(socket.sent).toEqual([{ type: "draw" }]);
		});

		it("asks after a move, and a yes takes all back and draws once", () => {
			move();
			store.requestDraw();
			expect(store.drawQuestion()).toBe(true);
			expect(socket.sent).toEqual([]);
			store.answerDraw(true);
			store.answerDraw(true);
			expect(store.drawQuestion()).toBe(false);
			expect(table()).toEqual([RUN, GROUP]);
			expect(socket.sent).toEqual([{ type: "draw" }]);
		});

		it("keeps the moves after a no", () => {
			move();
			store.requestDraw();
			store.answerDraw(false);
			expect(store.drawQuestion()).toBe(false);
			expect(table()[0]).toBe(`${RUN} r08a`);
			expect(socket.sent).toEqual([]);
		});

		it("is forgotten when my turn ends or the connection is lost", () => {
			move();
			store.requestDraw();
			expect(store.drawQuestion()).toBe(true);
			socket.status.set("reconnecting");
			expect(store.drawQuestion()).toBe(false);
			socket.status.set("open");
			expect(store.drawQuestion()).toBe(false);
			store.requestDraw();
			expect(store.drawQuestion()).toBe(true);
			receive({ turn: ADA });
			expect(store.drawQuestion()).toBe(false);
			store.answerDraw(true);
			expect(socket.sent).toEqual([]);
		});
	});

	describe("what can be dragged", () => {
		it("is the rack and, once I have melded, the table", () => {
			start();
			expect(store.canLift(["r08a", "r05a"])).toBe(true);
			expect(store.canLift(["p13a"])).toBe(false);
			expect(store.canLift([])).toBe(false);
		});

		it("is only what I played before my first meld", () => {
			start({ melded: false });
			store.place(["r08a"], { kind: "newMeld" });
			expect(store.canLift(["r08a", "r04a"])).toBe(true);
			expect(store.canLift(["r05a"])).toBe(false);
			expect(store.canLift(["r08a", "r05a"])).toBe(false);
		});

		it("is only the rack when it isn't my turn, and only to the rack", () => {
			start({ turn: ADA });
			expect(store.canLift(["r08a"])).toBe(true);
			expect(store.canLift(["r05a"])).toBe(false);
			expect(store.canPlace(["r08a"], "rack")).toBe(true);
			expect(store.canPlace(["r08a"], "meld")).toBe(false);
			expect(store.canPlace(["r08a"], "newMeld")).toBe(false);
		});

		it("is only the rack while the server answers", () => {
			start();
			store.place(["r08a"], { kind: "meld", meld: 0, index: 3 });
			expect(store.canPlace(["r08a"], "meld")).toBe(true);
			store.endTurn();
			expect(store.canLift(["r08a"])).toBe(false);
			expect(store.canLift(["r05a"])).toBe(false);
			expect(store.canLift(["r04a"])).toBe(true);
			expect(store.canPlace(["r04a"], "meld")).toBe(false);
			expect(store.canPlace(["r04a"], "rack")).toBe(true);
		});

		it("goes to the rack only when all of it is mine", () => {
			start();
			store.place(["r08a"], { kind: "newMeld" });
			expect(store.canPlace(["r08a", "r04a"], "rack")).toBe(true);
			expect(store.canPlace(["r08a", "r05a"], "rack")).toBe(false);
		});

		it("is the selection in the order of the screen, or one tile outside it", () => {
			start();
			select("k01a", "r08a", "r07a");
			expect(store.dragIds("k01a")).toEqual(["r07a", "r08a", "k01a"]);
			expect(store.dragIds("r04a")).toEqual(["r04a"]);
		});
	});

	describe("when it isn't my turn", () => {
		beforeEach(() => start({ turn: ADA }));

		it("leaves the table alone", () => {
			select("r05a");
			expect(selection()).toBe("");
			select("r08a");
			store.pressTile("r07a", false, "end");
			store.pressMeld(0, "end");
			store.pressGap(0, 1);
			store.pressNewMeld();
			expect(table()).toEqual([RUN, GROUP]);
			expect(selection()).toBe("r08a");
			store.draw();
			store.endTurn();
			expect(socket.sent).toEqual([]);
		});

		it("still sorts and reorders the rack", () => {
			select("k01a", "r08a");
			store.pressRack(null);
			expect(rack()).toBe("r04a r08a k01a");
			store.toggleSort();
			store.toggleSort();
			expect(rack()).toBe("k01a r04a r08a");
		});

		it("takes table tiles out of the selection when my turn ends", () => {
			receive();
			select("r07a", "r08a");
			receive({ turn: 2 });
			expect(selection()).toBe("r08a");
		});
	});

	describe("while another player arranges the table", () => {
		const STEP = ["r05a r06a", GROUP, "r07a k05a"];
		const arrange = (melds: string[], seat = ADA) => {
			socket.arrange(seat, melds.map(tiles));
			TestBed.tick();
		};

		beforeEach(() => start({ turn: ADA }));

		it("shows their table, and which tiles aren't final", () => {
			expect(store.arranging()).toBe(false);
			expect(store.placing().size).toBe(0);
			arrange(STEP);
			expect(store.arranging()).toBe(true);
			expect(table()).toEqual(STEP);
			expect([...store.placing()]).toEqual(["k05a"]);
		});

		it.each([
			["their play", { turn: 2, table: STEP }, STEP],
			["their draw", { turn: 2 }, [RUN, GROUP]],
			["a state in the same turn", { turn: ADA }, [RUN, GROUP]],
			["my turn", { turn: ME }, [RUN, GROUP]],
		])("ends with %s", (_, options, expected) => {
			arrange(STEP);
			receive(options);
			expect(table()).toEqual(expected);
			expect(store.arranging()).toBe(false);
			expect(store.placing().size).toBe(0);
		});

		it("finds nothing wrong with their melds, and lets me touch only my rack", () => {
			arrange(STEP);
			expect(store.meldProblems().size).toBe(0);
			expect(store.badges()).toEqual([]);
			expect(store.movableMelds().size).toBe(0);
			select("k05a");
			expect(selection()).toBe("");
			select("r08a");
			store.pressNewMeld();
			store.pressMeld(2, "end");
			expect(table()).toEqual(STEP);
			store.toggleSort();
			expect(rack()).toBe("r04a r08a k01a");
			expect(store.place(["k01a"], { kind: "rack", index: 0 })).toBe(true);
			expect(rack()).toBe("k01a r04a r08a");
			expect(socket.sent).toEqual([]);
		});

		it("never takes it for the table of my turn", () => {
			receive();
			arrange(STEP, ME);
			arrange(STEP);
			expect(table()).toEqual([RUN, GROUP]);
			expect(store.arranging()).toBe(false);
		});
	});

	it("knows while the server has to answer my turn", () => {
		start();
		expect(store.awaitingAnswer()).toBe(false);
		store.draw();
		expect(store.awaitingAnswer()).toBe(true);
		receive({ turn: ADA });
		expect(store.awaitingAnswer()).toBe(false);
	});

	describe("the main button", () => {
		const DRAW = { kind: "draw", blocked: false, toFix: 0, reason: null };
		const END = { kind: "end", blocked: false, toFix: 0, reason: null };
		const blocked = (reason: string) => ({ kind: "end", blocked: true, toFix: 0, reason });
		const toFix = (count: number) => ({
			kind: "end",
			blocked: true,
			toFix: count,
			reason: null,
		});

		it("is Draw until I move something, and again when all is back", () => {
			start();
			expect(action()).toEqual(DRAW);
			select("r08a");
			store.pressMeld(0, "end");
			expect(action()).toEqual(END);
			select("r08a");
			store.pressRack(null);
			expect(action()).toEqual(DRAW);
		});

		it("counts the melds that are wrong, and says why only at the meld", () => {
			start();
			select("r08a");
			store.pressNewMeld();
			expect(action()).toEqual(toFix(1));
			expect([...store.meldProblems()]).toEqual([[2, "This meld needs 3 tiles."]]);
			for (const id of ["r04a", "k01a"]) {
				select(id);
				store.pressNewMeld();
			}
			expect(action()).toEqual(toFix(3));
			network.set(false);
			expect(action()).toEqual(blocked("You're offline"));
		});

		it("counts the melds first when the turn has a problem of its own too", () => {
			start({ melded: false });
			select("r08a");
			store.pressNewMeld();
			// It isn't worth 30 either.
			expect(action()).toEqual(toFix(1));
		});

		it("needs a tile from my rack", () => {
			start({ table: [RUN, `${GROUP} r11a`] });
			select("b11a");
			store.pressMeld(1, "end");
			expect(action()).toEqual(blocked("Play a tile from your rack."));
			expect(store.meldProblems().size).toBe(0);
		});

		it("needs 30 for the first meld", () => {
			start({ melded: false, rack: "k05a k06a k07a r12a b12a p12a" });
			expect(store.firstMeld()).toBe(0);
			select("k05a", "k06a", "k07a");
			store.pressNewMeld();
			expect(store.firstMeld()).toBe(18);
			expect(action()).toEqual(blocked("Your first meld needs 30 points."));
			select("r12a", "b12a", "p12a");
			store.pressNewMeld();
			expect(store.firstMeld()).toBe(54);
			expect(action()).toEqual(END);
		});

		it("accepts exactly 30", () => {
			start({ melded: false, rack: "k09a k10a k11b" });
			select("k09a", "k10a", "k11b");
			store.pressNewMeld();
			expect(store.firstMeld()).toBe(30);
			expect(action()).toEqual(END);
		});

		it("doesn't let the first meld touch the table", () => {
			start({ melded: false });
			select("r08a");
			store.pressMeld(0, "end");
			expect(action()).toEqual(toFix(1));
			expect([...store.meldProblems()]).toEqual([
				[0, "Play your first meld without changing the table."],
			]);
		});

		it("has no first-meld value once I have melded, or when it isn't my turn", () => {
			start();
			expect(store.firstMeld()).toBeNull();
			receive({ melded: false, turn: ADA });
			expect(store.firstMeld()).toBeNull();
		});

		it.each([
			["Reconnecting…", (on: boolean) => socket.status.set(on ? "open" : "reconnecting")],
			["You're offline", (on: boolean) => network.set(on)],
		])("waits for the connection: %s", (reason, connect) => {
			start();
			connect(false);
			expect(action()).toEqual({ kind: "draw", blocked: true, toFix: 0, reason });
			connect(true);
			expect(action()).toEqual(DRAW);
			select("r08a");
			store.pressMeld(0, "end");
			connect(false);
			expect(action()).toEqual(blocked(reason));
			connect(true);
			expect(action()).toEqual(END);
			expect(socket.sent).toEqual([]);
		});
	});

	describe.each([
		["reconnecting", (on: boolean) => socket.status.set(on ? "open" : "reconnecting")],
		["offline", (on: boolean) => network.set(on)],
	])("while %s", (_, connect) => {
		const NOW = [`${RUN} r08a`, GROUP];

		beforeEach(() => {
			start();
			select("r08a");
			store.pressMeld(0, "end");
			select("r04a");
			connect(false);
		});

		it("does nothing, and keeps my moves", () => {
			expect(store.connected()).toBe(false);
			expect(store.isMyTurn()).toBe(true);
			expect(store.editable()).toBe(false);
			expect(store.canUndo()).toBe(false);
			expect(store.canDraw()).toBe(false);
			expect(store.canLift(["r04a"])).toBe(false);
			expect(store.canPlace(["r04a"], "rack")).toBe(false);
			expect(store.canPlace(["r04a"], "meld")).toBe(false);
			expect(store.movableMelds().size).toBe(0);

			store.pressMeld(0, "start");
			store.pressNewMeld();
			store.pressRack(null);
			store.pressTile("k01a", false, "end");
			store.selectMeld(1);
			store.split(1, 1);
			store.place(["r04a"], { kind: "newMeld" });
			store.place(["r04a"], { kind: "rack", index: 2 });
			store.undo();
			store.reset();
			store.toggleSort();
			store.requestDraw();
			store.draw();
			store.endTurn();
			expect(table()).toEqual(NOW);
			expect(rack()).toBe("r04a k01a");
			expect(selection()).toBe("r04a");
			expect(store.sortBy()).toBe("color");
			expect(store.drawQuestion()).toBe(false);
			expect(socket.sent).toEqual([]);
		});

		it("goes on after it", () => {
			connect(true);
			store.pressMeld(0, "start");
			expect(table()).toEqual([`r04a ${RUN} r08a`, GROUP]);
			store.undo();
			store.undo();
			expect(table()).toEqual([RUN, GROUP]);
		});
	});

	describe("the messages", () => {
		it("draws once", () => {
			start();
			store.endTurn();
			expect(socket.sent).toEqual([]);
			store.draw();
			store.draw();
			expect(socket.sent).toEqual([{ type: "draw" }]);
			expect(action()).toEqual({ kind: "draw", blocked: true, toFix: 0, reason: null });
		});

		it("plays the whole table once, without empty melds", () => {
			start();
			select("r08a");
			store.pressNewMeld();
			select("r08a");
			store.pressMeld(0, "end");
			store.draw();
			store.endTurn();
			store.endTurn();
			const play = { type: "play", table: [tiles(`${RUN} r08a`), tiles(GROUP)] };
			expect(socket.sent).toEqual([play]);
		});

		it("doesn't play a turn that isn't valid", () => {
			start();
			select("r08a");
			store.pressNewMeld();
			store.endTurn();
			expect(socket.sent).toEqual([]);
		});

		it("blocks the table until the answer, and keeps the draft after a refusal", () => {
			start();
			select("r08a");
			store.pressMeld(0, "end");
			store.endTurn();
			expect(store.canUndo()).toBe(false);
			store.undo();
			select("r04a");
			store.pressMeld(0, "start");
			expect(table()[0]).toBe(`${RUN} r08a`);

			socket.refuse("invalid_play", "A meld on the table is not valid.");
			expect(table()[0]).toBe(`${RUN} r08a`);
			expect(store.canUndo()).toBe(true);
			store.pressMeld(0, "start");
			store.endTurn();
			expect(socket.sent.length).toBe(2);
			expect(socket.sent[1]).toEqual({
				type: "play",
				table: [tiles(`r04a ${RUN} r08a`), tiles(GROUP)],
			});
		});

		it("can send again after a drop", () => {
			start();
			store.draw();
			socket.status.set("reconnecting");
			receive();
			store.draw();
			expect(socket.sent.length).toBe(2);
		});
	});

	describe("a rematch", () => {
		const HOST = { status: "finished", host: ME, rack: "" } as const;

		it("is asked for once, exactly as the protocol says", async () => {
			start(HOST);
			expect(store.isHost()).toBe(true);
			store.rematch();
			store.rematch();
			expect(store.rematchPending()).toBe(true);
			expect(socket.sent).toEqual([(await protocolExamples())["c_rematch"]]);
			// Someone else leaves.
			receive(HOST);
			store.rematch();
			expect(socket.sent.length).toBe(1);
			receive({ host: ME });
			expect(store.rematchPending()).toBe(false);
		});

		it("can be asked for again after an error or a drop", () => {
			start(HOST);
			store.rematch();
			socket.refuse("internal", "Something went wrong.");
			expect(store.rematchPending()).toBe(false);
			store.rematch();
			expect(store.rematchPending()).toBe(true);
			socket.status.set("reconnecting");
			expect(store.rematchPending()).toBe(false);
			store.rematch();
			expect(store.rematchPending()).toBe(false);
			expect(socket.sent.length).toBe(2);
		});

		it("is only for the host, and only after the end", () => {
			start({ status: "finished" });
			expect(store.isHost()).toBe(false);
			store.rematch();
			start({ host: ME });
			store.rematch();
			expect(socket.sent).toEqual([]);
		});

		it("forgets the selection and the moves, also of the same tiles", () => {
			start();
			select("r08a");
			store.pressMeld(0, "end");
			select("r04a");
			receive({ status: "finished" });
			receive();
			expect(selection()).toBe("");
			expect(rack()).toBe("r08a r04a k01a");
			expect(table()).toEqual([RUN, GROUP]);
			expect(store.canUndo()).toBe(false);
		});
	});

	it("shows the pool, the players and the result", () => {
		start();
		expect(store.pool()).toBe(62);
		expect(store.players().map((one) => one.name)).toEqual(["Ada", "Linus", "Bot Juno"]);
		expect(store.players().map((one) => one.isYou)).toEqual([false, true, false]);
		expect(store.result()).toBeNull();
		receive({ status: "finished", rack: "" });
		expect(store.result()?.title).toBe("You win!");
	});

	it("is empty before the first state", () => {
		start();
		void connection.enter("ABCDEF");
		expect(store.table()).toEqual([]);
		expect(store.players()).toEqual([]);
	});
});
