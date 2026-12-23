import { TestBed } from "@angular/core/testing";
import type { TileId } from "../../../game/tiles";
import type { Box } from "../../../shared/motion/flip-math";
import { T_BASE } from "../../../shared/motion/motion-tokens";
import { MotionService } from "../../../shared/motion/motion.service";
import { readText } from "../../../shared/testing/files";
import { type DropTarget, GameStore } from "../game-store";
import { GameMotion } from "../motion/game-motion";
import {
	DRAGGABLE_CLASS,
	DragService,
	type DropZoneSpec,
	FAN_PX,
	MOUSE_START_PX,
	TOUCH_HOLD_MS,
	TOUCH_START_PX,
} from "./drag.service";

/** One frame of the fake `requestAnimationFrame`. */
const FRAME_MS = 16;
const POINTER = 7;

/** The page: a table of 400 by 300 with a meld, a gap and a new-meld slot, and the rack below. */
const TABLE = new DOMRect(0, 0, 400, 300);
const MELD = new DOMRect(20, 100, 128, 50);
const GAP = new DOMRect(50, 100, 24, 50);
const NEW_MELD = new DOMRect(200, 100, 130, 50);
const RACK = new DOMRect(0, 320, 400, 60);

describe("DragService", () => {
	let drag: DragService;
	let selection: TileId[];
	let locked: Set<TileId>;
	let kinds: Set<DropTarget["kind"]>;
	let reduced: boolean;
	let place: ReturnType<typeof vi.fn<(ids: readonly TileId[], target: DropTarget) => boolean>>;
	let release: ReturnType<typeof vi.fn<GameMotion["release"]>>;
	let fly: ReturnType<typeof vi.fn<MotionService["fly"]>>;
	let finish: ReturnType<typeof vi.fn<(key: string) => void>>;
	/** Where tiles are seen that are still moving. */
	let moving: Map<TileId, Box>;
	let elements: Map<string, HTMLElement>;
	let table: HTMLElement;
	let rack: HTMLElement;
	let overlay: HTMLElement;
	let removeTile: Map<TileId, () => void>;
	let removeZones: (() => void)[];

	beforeEach(() => {
		vi.useFakeTimers();
		selection = [];
		locked = new Set();
		kinds = new Set(["meld", "newMeld", "rack"]);
		reduced = false;
		place = vi.fn(() => true);
		release = vi.fn();
		fly = vi.fn();
		finish = vi.fn();
		moving = new Map();
		elements = new Map();
		removeTile = new Map();
		removeZones = [];
		const store: Pick<GameStore, "canLift" | "canPlace" | "dragIds" | "place"> = {
			canLift: (ids) => ids.every((id) => !locked.has(id)),
			canPlace: (_, kind) => kinds.has(kind),
			dragIds: (id) => (selection.includes(id) ? selection : [id]),
			place,
		};
		TestBed.configureTestingModule({
			providers: [
				DragService,
				{ provide: GameStore, useValue: store },
				{ provide: GameMotion, useValue: { release } },
				{
					provide: MotionService,
					useValue: {
						reduced: () => reduced,
						boxOf: (id: TileId) => moving.get(id) ?? null,
						finish,
						fly,
					},
				},
			],
		});
		drag = TestBed.inject(DragService);

		table = box(document.body, TABLE);
		drag.registerScroller(table);
		const meld = zone(table, MELD, { kind: "meld", meld: 2 });
		["r05a", "r06a", "r07a"].forEach((id, i) => tile(meld, id, 20 + i * 44, 100));
		zone(table, NEW_MELD, { kind: "newMeld" });
		rack = zone(document.body, RACK, { kind: "rack" });
		["k01a", "k02a", "k03a"].forEach((id, i) => tile(rack, id, 20 + i * 44, 325));
		overlay = box(document.body, new DOMRect());
		drag.registerOverlay(overlay);
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
		vi.restoreAllMocks();
		document.body.replaceChildren();
	});

	/** An element with a fixed place. */
	function box(parent: HTMLElement, rect: DOMRect): HTMLElement {
		const element = document.createElement("div");
		vi.spyOn(element, "getBoundingClientRect").mockReturnValue(rect);
		parent.append(element);
		return element;
	}

	function zone(parent: HTMLElement, rect: DOMRect, spec: DropZoneSpec): HTMLElement {
		const element = box(parent, rect);
		removeZones.push(drag.registerZone({ element, spec: () => spec }));
		return element;
	}

	/** A meld with tiles of 40 by 50, 4 px apart. */
	function addMeld(index: number, ids: readonly TileId[], x: number, y: number): void {
		const rect = new DOMRect(x, y, ids.length * 44 - 4, 50);
		const meld = zone(table, rect, { kind: "meld", meld: index });
		ids.forEach((id, i) => tile(meld, id, x + i * 44, y));
	}

	function tile(parent: HTMLElement, id: TileId, x: number, y: number): HTMLElement {
		const element = box(parent, new DOMRect(x, y, 40, 50));
		element.classList.add(DRAGGABLE_CLASS);
		element.setPointerCapture = vi.fn();
		element.releasePointerCapture = vi.fn();
		elements.set(id, element);
		removeTile.set(id, drag.registerTile(id, element));
		return element;
	}

	function event(type: string, x: number, y: number, init: PointerEventInit = {}): PointerEvent {
		return new PointerEvent(type, {
			bubbles: true,
			cancelable: true,
			isPrimary: true,
			pointerId: POINTER,
			pointerType: "mouse",
			buttons: type === "pointerup" ? 0 : 1,
			clientX: x,
			clientY: y,
			...init,
		});
	}

	/** Presses the middle of a tile. */
	function press(id: TileId, init?: PointerEventInit): { x: number; y: number } {
		const element = elements.get(id) ?? expect.fail(`No tile ${id}`);
		const { left, top } = element.getBoundingClientRect();
		const at = { x: left + 20, y: top + 25 };
		drag.press(id, element, event("pointerdown", at.x, at.y, init));
		return at;
	}

	function move(x: number, y: number, init?: PointerEventInit): void {
		window.dispatchEvent(event("pointermove", x, y, init));
	}

	function up(x: number, y: number, init?: PointerEventInit): void {
		window.dispatchEvent(event("pointerup", x, y, init));
	}

	function key(name: string): KeyboardEvent {
		const pressed = new KeyboardEvent("keydown", { key: name, cancelable: true });
		window.dispatchEvent(pressed);
		return pressed;
	}

	function frame(count = 1): void {
		vi.advanceTimersByTime(FRAME_MS * count);
	}

	/** Whether a click on the page still arrives. */
	function clickArrives(): boolean {
		const seen = vi.fn();
		rack.addEventListener("click", seen);
		rack.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
		rack.removeEventListener("click", seen);
		return seen.mock.calls.length > 0;
	}

	const lifted = () => drag.dragged().join(" ");
	const touch = { pointerType: "touch" };

	describe("the start", () => {
		it.each(["mouse", "pen"])("lifts with a %s after 6 px", (pointerType) => {
			const { x, y } = press("k01a", { pointerType });
			move(x + MOUSE_START_PX - 1, y, { pointerType });
			vi.advanceTimersByTime(1000);
			expect(lifted()).toBe("");
			move(x + MOUSE_START_PX, y, { pointerType });
			expect(lifted()).toBe("k01a");
			expect(drag.lead()).toBe("k01a");
			expect(elements.get("k01a")?.setPointerCapture).toHaveBeenCalledExactlyOnceWith(
				POINTER,
			);
		});

		it("lifts with a finger after 10 px", () => {
			const { x, y } = press("k01a", touch);
			move(x, y + TOUCH_START_PX - 1, touch);
			expect(lifted()).toBe("");
			move(x, y + TOUCH_START_PX, touch);
			expect(lifted()).toBe("k01a");
		});

		it("lifts with a finger that holds still for 120 ms", () => {
			press("k01a", touch);
			vi.advanceTimersByTime(TOUCH_HOLD_MS - 1);
			expect(lifted()).toBe("");
			vi.advanceTimersByTime(1);
			expect(lifted()).toBe("k01a");
		});

		it.each<[string, PointerEventInit]>([
			["the right button", { button: 2 }],
			["a second finger", { isPrimary: false }],
		])("ignores %s", (_, init) => {
			const { x, y } = press("k01a", init);
			move(x + 50, y, init);
			expect(lifted()).toBe("");
		});

		it("ignores other pointers during a drag", () => {
			const { x, y } = press("k01a");
			move(x + 10, y);
			press("k02a", { pointerId: 8 });
			move(MELD.x, MELD.y, { pointerId: 8 });
			up(MELD.x, MELD.y, { pointerId: 8 });
			expect(lifted()).toBe("k01a");
			expect(place).not.toHaveBeenCalled();
		});

		it("leaves a click alone", () => {
			const { x, y } = press("k01a");
			up(x + 2, y);
			expect(lifted()).toBe("");
			expect(clickArrives()).toBe(true);
		});

		it("leaves the click of a finger that only held still alone", () => {
			const { x, y } = press("k01a", touch);
			vi.advanceTimersByTime(TOUCH_HOLD_MS);
			move(x + 8, y, touch);
			up(x + 8, y, touch);
			expect(place).not.toHaveBeenCalled();
			expect(clickArrives()).toBe(true);
			expect(lifted()).toBe("");
			expect(release).toHaveBeenCalledOnce();
			// The next touch forgets it.
			expect(drag.tapped()).toEqual(["k01a"]);
			press("k02a", touch);
			expect(drag.tapped()).toEqual([]);
		});

		it("takes a moving tile from where it is seen, and stops it", () => {
			moving.set("k01a", { left: 10, top: 320, width: 40, height: 50 });
			const { x, y } = press("k01a");
			move(x + 10, y);
			expect(finish).toHaveBeenCalledExactlyOnceWith("k01a");
			// It was seen 10 px to the left of its place, and 5 px higher.
			expect(overlay.style.transform).toContain("translate(20px, 320px)");
		});

		it("takes a tile from its place when it is still far from it", () => {
			moving.set("k01a", { left: 300, top: 0, width: 40, height: 50 });
			const { x, y } = press("k01a");
			move(x + 10, y);
			expect(finish).toHaveBeenCalledExactlyOnceWith("k01a");
			expect(overlay.style.transform).toContain("translate(30px, 325px)");
		});

		it("takes what a long press selected before the finger moved", () => {
			const { x, y } = press("k02a", touch);
			vi.advanceTimersByTime(TOUCH_HOLD_MS);
			selection = ["k01a", "k02a"];
			move(x + 9, y, touch);
			expect(lifted()).toBe("k01a k02a");
		});

		it("stops when the button went up unseen", () => {
			const { x, y } = press("k01a");
			move(x + 50, y, { buttons: 0 });
			move(x + 60, y);
			expect(lifted()).toBe("");
		});

		it("works when the pointer can't be captured", () => {
			elements.get("k01a")!.setPointerCapture = () => {
				throw new DOMException("Gone", "NotFoundError");
			};
			const { x, y } = press("k01a");
			move(x + 10, y);
			expect(lifted()).toBe("k01a");
		});
	});

	describe("a press on a gap over the tiles", () => {
		it.each<[string, number, number, (TileId | null)[], string]>([
			["the tile before it", 55, 350, ["k01a", "k02a"], "k01a"],
			["the tile after it", 70, 350, ["k01a", "k02a"], "k02a"],
			["nothing between them", 62, 350, ["k01a", "k02a"], ""],
			["nothing where the neighbour is missing", 15, 350, [null, "k01a"], ""],
			["the only neighbour", 25, 350, [null, "k01a"], "k01a"],
			["nothing when the tile is in another row", 15, 350, ["r07a", "k01a"], ""],
		])("drags %s", (_, x, y, ids, expected) => {
			const gap = document.createElement("button");
			gap.setPointerCapture = vi.fn();
			drag.pressThrough(ids, gap, event("pointerdown", x, y));
			move(x, y - 10);
			expect(lifted()).toBe(expected);
			// The gap keeps the pointer, or its long press would miss the move.
			expect(gap.setPointerCapture).toHaveBeenCalledTimes(expected ? 1 : 0);
		});
	});

	describe("a whole meld", () => {
		const RUN = ["r05a", "r06a", "r07a"];
		const OTHER = ["b05a", "b06a", "b07a"];
		let line: HTMLElement;

		beforeEach(() => {
			line = document.createElement("button");
			line.setPointerCapture = vi.fn();
			addMeld(4, OTHER, 200, 200);
			// Under the second tile.
			drag.pressMeld(2, RUN, line, event("pointerdown", 84, 155));
		});

		it("lifts all its tiles, whatever is selected, held by the nearest one", () => {
			selection = ["k01a", "r06a"];
			move(84, 165);
			expect(drag.dragged()).toEqual(RUN);
			expect(drag.lead()).toBe("r06a");
			expect(line.setPointerCapture).toHaveBeenCalledExactlyOnceWith(POINTER);
		});

		it("joins another meld", () => {
			move(260, 225);
			frame();
			const target = { kind: "meld", meld: 4, index: 1 };
			expect(drag.target()).toEqual(target);
			up(260, 225);
			expect(place).toHaveBeenCalledExactlyOnceWith(RUN, target);
		});

		it.each<[string, number, number]>([
			["itself", 100, 125],
			["the new-meld slot", 260, 125],
			["the rack", 84, 350],
			["the empty table", 20, 280],
		])("flies back from %s", (_, x, y) => {
			move(x, y);
			frame();
			expect(drag.target()).toBeNull();
			up(x, y);
			expect(place).not.toHaveBeenCalled();
			expect(release).toHaveBeenCalledExactlyOnceWith(expect.any(Map), false);
		});

		it("doesn't jump to a neighbour from over itself", () => {
			addMeld(5, ["k05a", "k06a", "k07a"], 164, 100);
			// Over its own last tile, and in the band of the neighbour.
			move(146, 125);
			frame();
			expect(drag.target()).toBeNull();
			move(158, 125);
			frame();
			expect(drag.target()).toEqual({ kind: "meld", meld: 5, index: 0 });
		});

		it("doesn't lift when one of its tiles is locked", () => {
			locked = new Set(["r07a"]);
			move(84, 165);
			expect(lifted()).toBe("");
			expect(drag.nudged()).toBe("r06a");
		});

		it("leaves a click on the line alone", () => {
			up(85, 155);
			expect(clickArrives()).toBe(true);
			expect(release).not.toHaveBeenCalled();
		});
	});

	describe("a locked tile", () => {
		beforeEach(() => (locked = new Set(["r05a"])));

		it("nudges, and doesn't lift", () => {
			const { x, y } = press("r05a");
			move(x + 6, y);
			expect(drag.nudged()).toBe("r05a");
			expect(lifted()).toBe("");
			move(x + 100, y);
			up(x + 100, y);
			expect(place).not.toHaveBeenCalled();
			vi.advanceTimersByTime(T_BASE);
			expect(drag.nudged()).toBeNull();
		});

		it("nudges for a finger only after 10 px", () => {
			const { x, y } = press("r05a", touch);
			vi.advanceTimersByTime(1000);
			expect(drag.nudged()).toBeNull();
			move(x + 10, y, touch);
			expect(drag.nudged()).toBe("r05a");
			expect(lifted()).toBe("");
		});

		it("locks the whole selection", () => {
			selection = ["r05a", "k01a"];
			const { x, y } = press("k01a");
			move(x + 6, y);
			expect(drag.nudged()).toBe("k01a");
			expect(lifted()).toBe("");
		});
	});

	describe("a drop", () => {
		const cases: [string, number, number, DropTarget][] = [
			["the start of a meld", 25, 125, { kind: "meld", meld: 2, index: 0 }],
			["the middle of a meld", 100, 125, { kind: "meld", meld: 2, index: 2 }],
			["the end of a meld", 160, 125, { kind: "meld", meld: 2, index: 3 }],
			["the new-meld slot", 260, 125, { kind: "newMeld" }],
			["the rack", 84, 350, { kind: "rack", index: 1 }],
			["the end of the rack", 390, 350, { kind: "rack", index: 3 }],
		];

		it.each(cases)("on %s goes to the store", (_, x, y, target) => {
			const from = press("k03a");
			move(from.x, from.y - 10);
			move(x, y);
			frame();
			expect(drag.target()).toEqual(target);
			up(x, y);
			expect(place).toHaveBeenCalledExactlyOnceWith(["k03a"], target);
			expect(drag.target()).toBeNull();
		});

		it("on a gap goes to its place, and shows the row of the meld", () => {
			zone(table, GAP, { kind: "meld", meld: 2, index: 1 });
			press("k01a");
			move(60, 125);
			frame();
			expect(drag.target()).toEqual({ kind: "meld", meld: 2, index: 1 });
			expect(drag.row()).toEqual({ start: 0, end: 3 });
			up(60, 125);
			expect(place).toHaveBeenCalledExactlyOnceWith(["k01a"], {
				kind: "meld",
				meld: 2,
				index: 1,
			});
		});

		it("uses the last point, without waiting for a frame", () => {
			press("k01a");
			move(100, 125);
			frame();
			up(260, 125);
			expect(place).toHaveBeenCalledExactlyOnceWith(["k01a"], { kind: "newMeld" });
		});

		it("takes the whole selection, in the order of the screen", () => {
			selection = ["r07a", "k01a", "k02a"];
			press("k01a");
			move(260, 125);
			expect(lifted()).toBe("r07a k01a k02a");
			expect(drag.lead()).toBe("k01a");
			up(260, 125);
			expect(place).toHaveBeenCalledExactlyOnceWith(selection, { kind: "newMeld" });
		});

		it("lets the tile go from the pointer, once the store has moved it", () => {
			press("k01a");
			move(260, 125);
			up(260, 125);
			// It was held in its middle.
			const from = { left: 240, top: 100, width: 40, height: 50 };
			expect(release).toHaveBeenCalledExactlyOnceWith(new Map([["k01a", from]]), true);
			expect(release.mock.invocationCallOrder[0]).toBeGreaterThan(
				place.mock.invocationCallOrder[0],
			);
			// The copy goes in the same render in which the flight starts.
			expect(lifted()).toBe("");
			expect(overlay.hasAttribute("style")).toBe(false);
		});

		it("lets every tile of a selection go from its place in the fan", () => {
			selection = ["k01a", "k02a"];
			const { x, y } = press("k02a");
			move(x, y - 100);
			key("Escape");
			const lead = { left: 64, top: 225, width: 40, height: 50 };
			expect(release).toHaveBeenCalledExactlyOnceWith(
				new Map([
					["k01a", { ...lead, left: 64 - FAN_PX }],
					["k02a", lead],
				]),
				false,
			);
		});

		it("can lift the next tile at once", () => {
			press("k01a");
			move(260, 125);
			up(260, 125);
			const { x, y } = press("k02a");
			move(x + 6, y);
			expect(lifted()).toBe("k02a");
		});

		it("swallows one click", () => {
			press("k01a");
			move(260, 125);
			up(260, 125);
			expect(clickArrives()).toBe(false);
			expect(clickArrives()).toBe(true);
		});

		it("doesn't wait for a click that never comes", () => {
			press("k01a");
			move(260, 125);
			up(260, 125);
			vi.advanceTimersByTime(1);
			expect(clickArrives()).toBe(true);
		});
	});

	describe.each(["mouse", "touch", "pen"])("a drop near a meld with a %s", (pointerType) => {
		const init = { pointerType };

		function dropAt(x: number, y: number): void {
			press("k01a", init);
			move(x, y, init);
			frame();
			const target = drag.target();
			up(x, y, init);
			expect(place).toHaveBeenCalledExactlyOnceWith(["k01a"], target);
		}

		it.each([
			["left of it", 5, 125, 0],
			["left of the middle of its first tile", 38, 125, 0],
			["right of it", 185, 125, 3],
			["above its start", 25, 80, 0],
			["above its end", 140, 80, 3],
			["below its middle", 90, 170, 2],
		])("joins it from %s", (_, x, y, index) => {
			dropAt(x, y);
			expect(place.mock.calls[0][1]).toEqual({ kind: "meld", meld: 2, index });
		});

		it.each([
			["right of the band", 195, 125],
			["above the band", 100, 70],
			["below the band", 100, 180],
			["far from every meld", 300, 250],
		])("starts a new meld from %s", (_, x, y) => {
			dropAt(x, y);
			expect(place.mock.calls[0][1]).toEqual({ kind: "newMeld" });
		});

		it.each<[number, DropTarget]>([
			[155, { kind: "meld", meld: 2, index: 3 }],
			[157, { kind: "meld", meld: 5, index: 0 }],
		])("joins the nearer of two melds at x = %i", (x, target) => {
			addMeld(5, ["k05a", "k06a", "k07a"], 164, 100);
			dropAt(x, 125);
			expect(place.mock.calls[0][1]).toEqual(target);
		});
	});

	it("prefers the new-meld slot to the band of a meld above it", () => {
		addMeld(5, ["k05a", "k06a", "k07a"], 200, 34);
		press("k01a");
		move(210, 95);
		frame();
		expect(drag.target()).toEqual({ kind: "meld", meld: 5, index: 0 });
		move(210, 105);
		frame();
		expect(drag.target()).toEqual({ kind: "newMeld" });
	});

	describe("past the edge of the table", () => {
		beforeEach(() => {
			removeZones.forEach((remove) => remove());
			document.body.replaceChildren();
			table = box(document.body, new DOMRect(100, 60, 400, 240));
			drag.registerScroller(table);
			addMeld(0, ["r05a", "r06a", "r07a"], 116, 76);
			rack = zone(document.body, new DOMRect(0, 320, 600, 60), { kind: "rack" });
			tile(rack, "k01a", 20, 325);
			press("k01a");
		});

		function targetAt(x: number, y: number): DropTarget | null {
			move(x, y);
			frame();
			return drag.target();
		}

		it.each([
			["above", 126, 55],
			["left of", 98, 100],
		])("joins a meld from just %s the table", (_, x, y) => {
			const target: DropTarget = { kind: "meld", meld: 0, index: 0 };
			expect(targetAt(x, y)).toEqual(target);
			up(x, y);
			expect(place).toHaveBeenCalledExactlyOnceWith(["k01a"], target);
		});

		it.each([
			["above", 126, 45],
			["left of", 90, 100],
		])("flies back from %s the table and every band", (_, x, y) => {
			expect(targetAt(x, y)).toBeNull();
			up(x, y);
			expect(place).not.toHaveBeenCalled();
			expect(release).toHaveBeenCalledExactlyOnceWith(expect.any(Map), false);
		});

		it("joins a meld between the table and the rack, but not over the rack", () => {
			addMeld(1, ["b05a", "b06a", "b07a"], 116, 248);
			expect(targetAt(126, 310)).toEqual({ kind: "meld", meld: 1, index: 0 });
			expect(targetAt(126, 321)?.kind).toBe("rack");
		});

		it("doesn't join a meld that is scrolled out", () => {
			addMeld(1, ["b05a", "b06a", "b07a"], 300, 5);
			expect(targetAt(310, 58)).toBeNull();
			expect(targetAt(310, 65)).toEqual({ kind: "newMeld" });
		});
	});

	describe("the keyboard", () => {
		it("shows where the tiles would land, and leaves them in their places", () => {
			drag.carry(["k01a"], { kind: "meld", meld: 2, index: 3 });
			expect(drag.carried()).toEqual(["k01a"]);
			expect(drag.dragged()).toEqual([]);
			expect(drag.target()).toEqual({ kind: "meld", meld: 2, index: 3 });
			expect(drag.row()).toEqual({ start: 0, end: 3 });
			drag.carry([], null);
			expect(drag.carried()).toEqual([]);
			expect(drag.target()).toBeNull();
			expect(drag.row()).toBeNull();
		});

		it("waits while the pointer drags", () => {
			press("k01a");
			move(260, 125);
			drag.carry(["k02a"], { kind: "newMeld" });
			expect(drag.carried()).toEqual([]);
			expect(lifted()).toBe("k01a");
		});
	});

	describe("no drop", () => {
		function expectFlight(id: TileId): void {
			expect(release).toHaveBeenCalledExactlyOnceWith(expect.any(Map), false);
			expect([...release.mock.calls[0][0].keys()]).toEqual([id]);
			expect(drag.target()).toBeNull();
			expect(lifted()).toBe("");
			expect(overlay.hasAttribute("style")).toBe(false);
		}

		it("flies back from anywhere else", () => {
			press("k01a");
			move(450, 100);
			frame();
			expect(drag.target()).toBeNull();
			up(450, 100);
			expect(place).not.toHaveBeenCalled();
			expectFlight("k01a");
		});

		it("flies back when nothing changed", () => {
			place.mockReturnValue(false);
			press("k01a");
			move(30, 350);
			up(30, 350);
			expect(place).toHaveBeenCalledOnce();
			expectFlight("k01a");
		});

		it("flies back with Escape, which nothing else sees, and swallows the click", () => {
			const other = vi.fn();
			window.addEventListener("keydown", other);
			press("k01a");
			move(260, 125);
			frame();
			expect(key("Escape").defaultPrevented).toBe(true);
			expect(other).not.toHaveBeenCalled();
			window.removeEventListener("keydown", other);
			expectFlight("k01a");
			move(100, 125);
			frame();
			expect(drag.target()).toBeNull();
			up(260, 125);
			expect(place).not.toHaveBeenCalled();
			expect(clickArrives()).toBe(false);
		});

		it("flies back when the page gives the drag up, and does nothing without one", () => {
			drag.cancel();
			expect(release).not.toHaveBeenCalled();
			press("k01a");
			move(260, 125);
			frame();
			drag.cancel();
			expectFlight("k01a");
			up(260, 125);
			expect(place).not.toHaveBeenCalled();
		});

		it("leaves other keys alone, and Escape before the lift", () => {
			press("k01a");
			expect(key("Escape").defaultPrevented).toBe(false);
			move(260, 125);
			expect(key("a").defaultPrevented).toBe(false);
			expect(lifted()).toBe("k01a");
		});

		it("flies back with pointercancel", () => {
			press("k01a");
			move(260, 125);
			frame();
			window.dispatchEvent(event("pointercancel", 0, 0));
			expect(place).not.toHaveBeenCalled();
			expectFlight("k01a");
		});

		it("gives up when the tile gets locked, such as at the end of my turn", () => {
			press("k01a");
			move(260, 125);
			frame();
			locked.add("k01a");
			frame();
			up(260, 125);
			expect(place).not.toHaveBeenCalled();
			expectFlight("k01a");
		});

		it("fades out when the tile is gone", () => {
			const copy = document.createElement("rq-tile");
			box(overlay, new DOMRect()).append(copy);
			press("k01a");
			move(260, 125);
			frame();
			expect(fly).not.toHaveBeenCalled();
			removeTile.get("k01a")?.();
			frame();
			const at = { left: 240, top: 100, width: 40, height: 50 };
			expect(fly).toHaveBeenCalledExactlyOnceWith(at, at, { copy });
			expect(lifted()).toBe("");
			up(260, 125);
			expect(place).not.toHaveBeenCalled();
		});

		it("offers only the rack when it isn't my turn", () => {
			kinds = new Set(["rack"]);
			press("k01a");
			for (const [x, y] of [
				[100, 125],
				[260, 125],
				[300, 250],
			]) {
				move(x, y);
				frame();
				expect(drag.target()).toBeNull();
			}
			up(150, 350);
			expect(place).toHaveBeenCalledExactlyOnceWith(["k01a"], { kind: "rack", index: 3 });
		});
	});

	describe("the copy", () => {
		it("follows the pointer in frames, held where it was pressed", () => {
			const { x, y } = press("k01a");
			move(x + 10, y);
			frame();
			const before = overlay.style.transform;
			move(x + 100, y - 50);
			expect(overlay.style.transform).toBe(before);
			frame();
			expect(overlay.style.transform).toContain("translate(120px, 275px)");
			expect(overlay.style.transform).toContain("scale(1.08)");
		});

		it("is as big as the tile, which the rack makes smaller", () => {
			const { x, y } = press("k01a");
			move(x + 10, y);
			expect(overlay.style.getPropertyValue("--tile-w")).toBe("40px");
		});

		it("tilts with the speed and comes to rest", () => {
			const angle = () => Number(/rotate\((.+)deg\)/.exec(overlay.style.transform)?.[1]);
			const { x, y } = press("k01a");
			move(x + 10, y);
			frame(2);
			move(x + 150, y);
			frame();
			expect(angle()).toBeGreaterThan(0);
			expect(angle()).toBeLessThanOrEqual(4);
			frame(100);
			expect(angle()).toBeCloseTo(0);
			move(x, y);
			frame();
			expect(angle()).toBeLessThan(0);
		});

		it("doesn't tilt with reduced motion", () => {
			reduced = true;
			const { x, y } = press("k01a");
			move(x + 10, y);
			frame(2);
			move(x + 200, y - 150);
			frame();
			expect(overlay.style.transform).toContain("rotate(0deg)");
		});

		it("has the same fan as the one that tiles are let go from", async () => {
			const css = await readText("src/app/pages/game-page/drag/drag-layer/drag-layer.css");
			expect(css).toContain(`translateX(calc(var(--fan) * var(--space-${FAN_PX})))`);
		});
	});

	describe("the rectangles", () => {
		const measures = () => vi.mocked(rack.getBoundingClientRect).mock.calls.length;

		it("are measured at the lift, and again after a scroll, a resize or a new zone", () => {
			const { x, y } = press("k01a");
			expect(measures()).toBe(0);
			move(x + 10, y);
			expect(measures()).toBe(1);
			for (let i = 0; i < 5; i++) {
				move(x + 20 + i, y);
				frame();
			}
			expect(measures()).toBe(1);
			table.dispatchEvent(new Event("scroll"));
			frame(3);
			expect(measures()).toBe(2);
			window.dispatchEvent(new Event("resize"));
			frame(3);
			expect(measures()).toBe(3);
			zone(table, GAP, { kind: "meld", meld: 2, index: 1 });
			frame(3);
			expect(measures()).toBe(4);
		});

		it("aren't read while the pointer moves after the lift, only in the next frame", () => {
			const { x, y } = press("k01a");
			move(x + 10, y);
			const reads = vi.fn();
			for (const element of document.body.querySelectorAll("*")) {
				const rect = element.getBoundingClientRect();
				vi.spyOn(element, "getBoundingClientRect").mockImplementation(() => {
					reads();
					return rect;
				});
			}
			vi.spyOn(window, "getComputedStyle").mockImplementation(reads);
			const fromPoint = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
			Object.defineProperty(document, "elementFromPoint", {
				configurable: true,
				value: reads,
			});
			for (let i = 0; i < 5; i++) {
				move(100 + i, 125);
				table.dispatchEvent(new Event("scroll"));
			}
			expect(reads).not.toHaveBeenCalled();
			frame();
			expect(reads).toHaveBeenCalled();
			expect(drag.target()).toEqual({ kind: "meld", meld: 2, index: 2 });
			if (fromPoint) {
				Object.defineProperty(document, "elementFromPoint", fromPoint);
			} else {
				Reflect.deleteProperty(document, "elementFromPoint");
			}
		});

		it("leave out what is scrolled out of the table", () => {
			// This meld is behind the rack, and the rack is what the player sees.
			addMeld(5, ["k05a", "k06a", "k07a"], 200, 310);
			press("k01a");
			move(260, 315);
			frame();
			expect(drag.target()).toEqual({ kind: "rack", index: 3 });
		});
	});

	describe("near the edge of the table", () => {
		it("scrolls slowly down and up", () => {
			press("k01a");
			move(200, 299);
			frame(20);
			const down = table.scrollTop;
			expect(down).toBeGreaterThan(50);
			expect(down).toBeLessThan(150);
			move(200, 1);
			frame(10);
			expect(table.scrollTop).toBeLessThan(down);
		});

		it("stands still elsewhere", () => {
			press("k01a");
			move(200, 200);
			frame(20);
			move(200, 350);
			frame(20);
			expect(table.scrollTop).toBe(0);
		});
	});

	describe("the listeners on window", () => {
		let open: string[];

		beforeEach(() => {
			open = [];
			const add = window.addEventListener.bind(window);
			const remove = window.removeEventListener.bind(window);
			const listeners: [string, unknown][] = [];
			vi.spyOn(window, "addEventListener").mockImplementation(
				(type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
					listeners.push([type, listener]);
					open.push(type);
					add(type, listener, options as AddEventListenerOptions);
				},
			);
			vi.spyOn(window, "removeEventListener").mockImplementation(
				(type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
					const index = listeners.findIndex(([a, b]) => a === type && b === listener);
					if (index >= 0) {
						listeners.splice(index, 1);
						open.splice(index, 1);
					}
					remove(type, listener, options as EventListenerOptions);
				},
			);
		});

		it("come with the press and go with a click", () => {
			expect(open).toEqual([]);
			const { x, y } = press("k01a");
			expect([...open].sort()).toEqual([
				"keydown",
				"pointercancel",
				"pointermove",
				"pointerup",
				"resize",
				"scroll",
			]);
			up(x, y);
			expect(open).toEqual([]);
		});

		it.each<[string, () => void]>([
			["a drop", () => up(260, 125)],
			["a release elsewhere", () => up(450, 100)],
			["pointercancel", () => window.dispatchEvent(event("pointercancel", 0, 0))],
			[
				"Escape and the release",
				() => {
					key("Escape");
					up(260, 125);
				},
			],
		])("go after %s", (_, act) => {
			press("k01a");
			move(260, 125);
			frame();
			act();
			vi.advanceTimersByTime(1);
			expect(open).toEqual([]);
		});

		it("go with a nudge", () => {
			locked.add("k01a");
			press("k01a");
			move(260, 125);
			expect(open).toEqual([]);
		});

		it("go when the page is destroyed during a drag, with all timers", () => {
			press("k01a");
			move(260, 125);
			frame();
			TestBed.resetTestingModule();
			expect(open).toEqual([]);
			expect(vi.getTimerCount()).toBe(0);
			expect(elements.get("k01a")?.releasePointerCapture).toHaveBeenCalledWith(POINTER);
		});

		it("go when the page is destroyed right after a drop", () => {
			press("k01a");
			move(260, 125);
			up(260, 125);
			expect(open).toEqual(["click"]);
			TestBed.resetTestingModule();
			expect(open).toEqual([]);
			expect(vi.getTimerCount()).toBe(0);
		});
	});
});
