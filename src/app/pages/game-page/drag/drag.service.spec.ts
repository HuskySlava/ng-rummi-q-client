import { TestBed } from "@angular/core/testing";
import type { TileId } from "../../../game/tiles";
import { type DropTarget, GameStore } from "../game-store";
import {
	DRAGGABLE_CLASS,
	DragService,
	type DropZoneSpec,
	MOUSE_START_PX,
	REDUCED_FADE_MS,
	REDUCED_MOTION,
	SETTLE_MS,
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
	let elements: Map<string, HTMLElement>;
	let table: HTMLElement;
	let rack: HTMLElement;
	let overlay: HTMLElement;
	let removeTile: Map<TileId, () => void>;

	beforeEach(() => {
		vi.useFakeTimers();
		selection = [];
		locked = new Set();
		kinds = new Set(["meld", "newMeld", "rack"]);
		reduced = false;
		place = vi.fn(() => true);
		elements = new Map();
		removeTile = new Map();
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
				{ provide: REDUCED_MOTION, useValue: () => reduced },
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
		drag.registerZone({ element, spec: () => spec });
		return element;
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
			expect(elements.get("k01a")?.setPointerCapture).toHaveBeenCalledExactlyOnceWith(POINTER);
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
			vi.advanceTimersByTime(SETTLE_MS);
			expect(lifted()).toBe("");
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
			vi.advanceTimersByTime(SETTLE_MS);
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
			expect(place).toHaveBeenCalledExactlyOnceWith(["k01a"], { kind: "meld", meld: 2, index: 1 });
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

		it("settles at the new place of the tile, after the render", () => {
			press("k01a");
			move(260, 125);
			up(260, 125);
			// The store moved it, so it is a new element.
			tile(table, "k01a", 204, 102);
			TestBed.tick();
			expect(overlay.style.transform).toBe("translate(204px, 102px)");
			expect(overlay.style.transition).toContain("--ease-spring");
			expect(lifted()).toBe("k01a");
			vi.advanceTimersByTime(SETTLE_MS);
			expect(lifted()).toBe("");
			expect(overlay.style.transform).toBe("");
		});

		it("sends every copy of a selection to its own tile", () => {
			selection = ["k01a", "k02a"];
			const copies = selection.map(() => box(overlay, new DOMRect()));
			const { x, y } = press("k02a");
			move(x, y - 100);
			key("Escape");
			expect(overlay.style.transform).toBe("translate(64px, 325px)");
			expect(copies.map((copy) => copy.style.transform)).toEqual([
				"translate(-44px, 0px)",
				"translate(0px, 0px)",
			]);
			vi.advanceTimersByTime(SETTLE_MS);
			expect(copies.map((copy) => copy.style.transform)).toEqual(["", ""]);
		});

		it("lets go of a settling tile when the next one is pressed", () => {
			press("k01a");
			move(260, 125);
			up(260, 125);
			const { x, y } = press("k02a");
			expect(lifted()).toBe("");
			TestBed.tick();
			move(x + 6, y);
			vi.advanceTimersByTime(SETTLE_MS * 2);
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

	describe("no drop", () => {
		function expectFlight(id: TileId): void {
			const { left, top } = elements.get(id)!.getBoundingClientRect();
			expect(overlay.style.transform).toBe(`translate(${left}px, ${top}px)`);
			expect(overlay.style.transition).toContain("var(--ease)");
			expect(drag.target()).toBeNull();
			vi.advanceTimersByTime(SETTLE_MS);
			expect(lifted()).toBe("");
			expect(overlay.style.transform).toBe("");
		}

		it("flies back from anywhere else", () => {
			press("k01a");
			move(200, 30);
			frame();
			expect(drag.target()).toBeNull();
			up(200, 30);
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
			press("k01a");
			move(260, 125);
			frame();
			removeTile.get("k01a")?.();
			frame();
			expect(overlay.style.opacity).toBe("0");
			vi.advanceTimersByTime(SETTLE_MS);
			expect(lifted()).toBe("");
			expect(overlay.style.opacity).toBe("");
			up(260, 125);
			expect(place).not.toHaveBeenCalled();
		});

		it("offers only the rack when it isn't my turn", () => {
			kinds = new Set(["rack"]);
			press("k01a");
			for (const [x, y] of [
				[100, 125],
				[260, 125],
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

		it("doesn't tilt or fly with reduced motion", () => {
			reduced = true;
			const { x, y } = press("k01a");
			move(x + 10, y);
			frame(2);
			move(x + 200, y - 150);
			frame();
			expect(overlay.style.transform).toContain("rotate(0deg)");
			const last = overlay.style.transform;
			key("Escape");
			expect(overlay.style.transform).toBe(last);
			expect(overlay.style.opacity).toBe("0");
			vi.advanceTimersByTime(REDUCED_FADE_MS);
			expect(lifted()).toBe("");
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

		it("leave out what is scrolled out of the table", () => {
			// This meld is behind the rack, and the rack is what the player sees.
			zone(table, new DOMRect(200, 310, 130, 50), { kind: "meld", meld: 5 });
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
			["a release elsewhere", () => up(200, 30)],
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
