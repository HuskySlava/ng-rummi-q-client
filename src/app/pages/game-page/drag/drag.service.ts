import { DestroyRef, inject, Injectable, signal } from "@angular/core";
import { tileNames } from "../../../game/spoken";
import type { TileId } from "../../../game/tiles";
import { AnnounceService } from "../../../shared/a11y/announce.service";
import { MOVE_LIMIT_PX } from "../../../shared/long-press";
import { type Box, boxOf } from "../../../shared/motion/flip-math";
import { T_BASE } from "../../../shared/motion/motion-tokens";
import { MotionService } from "../../../shared/motion/motion.service";
import { TEXT } from "../../../shared/text";
import { type DropTarget, GameStore } from "../game-store";
import { GameMotion } from "../motion/game-motion";
import {
	clipRect,
	edgeSpeed,
	inside,
	meldPlaces,
	nearestGap,
	nearestPlace,
	nearestRow,
	nearestZone,
	type Place,
	type Point,
	type Rect,
	type Row,
	tilt,
	type ZoneRect,
} from "./drag-math";

/** A place for tiles. Without `index` the place in the list follows the pointer. */
export type DropZoneSpec =
	| { readonly kind: "meld"; readonly meld: number; readonly index?: number }
	| { readonly kind: "newMeld" }
	| { readonly kind: "rack"; readonly index?: number };

/** What the service knows about an element that takes tiles. */
export interface DropArea {
	readonly element: HTMLElement;
	readonly spec: () => DropZoneSpec;
}

/** The class of every element that can be dragged. The tiles of a list are found by it. */
export const DRAGGABLE_CLASS = "rq-draggable";

/** How far a mouse or a pen moves before it drags. */
export const MOUSE_START_PX = 6;
/** How far a finger moves before it drags. */
export const TOUCH_START_PX = 10;
/** How long a finger holds still before the tile lifts. */
export const TOUCH_HOLD_MS = 120;
/** How far apart the dragged tiles are fanned: `--space-12`, as in the drag layer. */
export const FAN_PX = 12;

/** How near the pointer must be to the rack. */
const REACH_PX = 24;
const LIFTED_SCALE = 1.08;
/** How much of the newest speed counts in each frame, so the tilt doesn't jitter. */
const TILT_SMOOTHING = 0.2;

/** A meld that is dragged as one. */
interface WholeMeld {
	readonly index: number;
	readonly tiles: readonly TileId[];
}

/** From the press on a tile until the pointer is up again. */
interface Session {
	readonly pointerId: number;
	readonly touch: boolean;
	/** The tile under the pointer, or the nearest one of a whole meld. */
	readonly tile: TileId;
	/** The whole meld that is dragged by its line, or `null` for tiles. */
	readonly meld: WholeMeld | null;
	/** What was pressed: the tile, or a gap over its edge. */
	readonly element: HTMLElement;
	readonly start: Point;
	point: Point;
	/** From the corner of the tile to the pointer. */
	grab: Point;
	/** Of the tile. */
	size: Pick<Box, "width" | "height">;
	/** The copy follows the pointer. */
	lifted: boolean;
	/** The pointer went far enough for a real drag. Before that, a finger may still long-press. */
	travelled: boolean;
	/** The tile went back already, but the pointer is still down. */
	cancelled: boolean;
}

/** A place that tiles can go to, with the tiles that are in its list. */
interface Aim {
	readonly spec: DropZoneSpec;
	readonly slots: readonly Rect[];
}

/** A row of a meld, or the place for a new one. */
type TablePlace = Aim & Place;

/** The rack, or a gap in it. */
type RackZone = Aim & ZoneRect;

/** The table away from every meld. */
const FREE_SPACE: Aim = { spec: { kind: "newMeld" }, slots: [] };

/** Drags tiles with mouse, touch and pen, and drops them through the store. For one game screen. */
@Injectable()
export class DragService {
	private readonly announce = inject(AnnounceService);
	private readonly store = inject(GameStore);
	private readonly gameMotion = inject(GameMotion);
	private readonly motion = inject(MotionService);

	private readonly tiles = new Map<TileId, HTMLElement>();
	private readonly zones = new Set<DropArea>();
	private scroller: HTMLElement | null = null;
	private overlay: HTMLElement | null = null;

	private readonly draggedIds = signal<readonly TileId[]>([]);
	private readonly leadId = signal<TileId | null>(null);
	private readonly tappedIds = signal<readonly TileId[]>([]);
	private readonly nudgedId = signal<TileId | null>(null);
	private readonly currentTarget = signal<DropTarget | null>(null, { equal: sameTarget });
	private readonly currentRow = signal<Row | null>(null, { equal: sameRow });
	private readonly carriedIds = signal<readonly TileId[]>([]);

	/** The tiles in the air, in the order in which they will land. */
	readonly dragged = this.draggedIds.asReadonly();
	/** The one of them that the pointer holds. */
	readonly lead = this.leadId.asReadonly();
	/**
	 * What the last touch lifted, when it was only a tap or a long press. The click that follows
	 * belongs to the same touch. A new list for every such touch.
	 */
	readonly tapped = this.tappedIds.asReadonly();
	/** The tile that was just pulled but may not move. */
	readonly nudged = this.nudgedId.asReadonly();
	/** Where the tiles would land now. */
	readonly target = this.currentTarget.asReadonly();
	/** The row of the target's list that the pointer is at. */
	readonly row = this.currentRow.asReadonly();
	/** The tiles that the keyboard picked up. They stay in their places until they are dropped. */
	readonly carried = this.carriedIds.asReadonly();

	private session: Session | null = null;
	private holdTimer: ReturnType<typeof setTimeout> | undefined;
	private nudgeTimer: ReturnType<typeof setTimeout> | undefined;
	private clickTimer: ReturnType<typeof setTimeout> | undefined;

	private frame: number | undefined;
	private frameTime: number | null = null;
	private frameX = 0;
	private speed = 0;
	/** What is left of the scrolling after whole pixels. */
	private scrollRest = 0;

	private tablePlaces: readonly TablePlace[] = [];
	private rackZones: readonly RackZone[] = [];
	private tableRect: Rect | null = null;
	/** Something moved on the page, so the rectangles are no longer right. */
	private dirty = false;

	constructor() {
		inject(DestroyRef).onDestroy(() => {
			const session = this.session;
			this.endSession();
			if (session?.lifted) {
				releaseCapture(session);
			}
			this.putAway();
			this.stopSwallowing();
			clearTimeout(this.nudgeTimer);
		});
	}

	/** Adds a tile that can be dragged. Returns what removes it. */
	registerTile(id: TileId, element: HTMLElement): () => void {
		this.tiles.set(id, element);
		this.dirty = true;
		return () => {
			// After a move, the new element of the tile can come before the old one goes.
			if (this.tiles.get(id) === element) {
				this.tiles.delete(id);
			}
			this.dirty = true;
		};
	}

	/** Adds a place that takes tiles. Returns what removes it. */
	registerZone(zone: DropArea): () => void {
		this.zones.add(zone);
		this.dirty = true;
		return () => {
			this.zones.delete(zone);
			this.dirty = true;
		};
	}

	/** Sets the element that scrolls the table. Returns what removes it. */
	registerScroller(element: HTMLElement): () => void {
		this.scroller = element;
		return () => {
			if (this.scroller === element) {
				this.scroller = null;
			}
		};
	}

	/** Sets the element that follows the pointer. Its children are the copies of `dragged`. */
	registerOverlay(element: HTMLElement): () => void {
		this.overlay = element;
		return () => {
			if (this.overlay === element) {
				this.overlay = null;
			}
		};
	}

	/**
	 * The pointer went down on an element that covers the edges of these tiles. The tile under the
	 * pointer is pressed, if any: a neighbour can be missing, or be in another row.
	 */
	pressThrough(
		tiles: readonly (TileId | null)[],
		element: HTMLElement,
		event: PointerEvent,
	): void {
		const { x, y } = pointOf(event);
		const under = tiles.find((id) => {
			const rect = id === null ? null : this.tileRect(id);
			return rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
		});
		if (under) {
			this.press(under, element, event);
		}
	}

	/**
	 * The pointer went down on a tile. `element` is what got the event. It also gets the rest of
	 * them, so that its click and its long press go on working.
	 */
	press(tile: TileId, element: HTMLElement, event: PointerEvent): void {
		this.begin(tile, null, element, event);
	}

	/**
	 * The pointer went down on the line under a meld. The whole meld is dragged, whatever is
	 * selected, and only another meld takes it.
	 */
	pressMeld(
		index: number,
		tiles: readonly TileId[],
		element: HTMLElement,
		event: PointerEvent,
	): void {
		const slots = tiles.flatMap((id) => {
			const rect = this.tileRect(id);
			return rect ? [{ id, rect, gap: false }] : [];
		});
		const nearest = nearestZone(slots, pointOf(event), Infinity);
		if (nearest) {
			this.begin(nearest.id, { index, tiles }, element, event);
		}
	}

	/**
	 * Shows where tiles would land that the keyboard holds, in the same way as during a drag, and
	 * scrolls there. `null` puts them away.
	 */
	carry(ids: readonly TileId[], target: DropTarget | null): void {
		if (this.session) {
			return;
		}
		this.carriedIds.set(target ? ids : []);
		this.currentTarget.set(target);
		const lists = [...this.zones].filter(({ spec }) => !isGap(spec()));
		const list = target && lists.find(({ spec }) => sameList(spec(), target));
		if (!list) {
			this.currentRow.set(null);
			return;
		}
		const tiles = tilesIn(list.element);
		// The place at the end of a list is after its last tile.
		const near =
			target.kind === "newMeld" ? undefined : tiles[Math.min(target.index, tiles.length - 1)];
		const rect = near?.getBoundingClientRect();
		const slots = tiles.map((tile) => tile.getBoundingClientRect());
		this.currentRow.set(rect ? nearestRow(slots, middleOf(rect)) : null);
		const place = near ?? list.element;
		// The DOM of the tests can't scroll.
		if (typeof place.scrollIntoView === "function") {
			place.scrollIntoView({ block: "nearest", inline: "nearest" });
		}
	}

	private begin(
		tile: TileId,
		meld: WholeMeld | null,
		element: HTMLElement,
		event: PointerEvent,
	): void {
		if (!event.isPrimary || event.button !== 0) {
			return;
		}
		if (this.session) {
			if (this.session.pointerId !== event.pointerId) {
				return;
			}
			// The same pointer is down again, so its release got lost.
			this.endSession();
			this.putAway();
		}
		const start = pointOf(event);
		this.session = {
			pointerId: event.pointerId,
			touch: event.pointerType === "touch",
			tile,
			meld,
			element,
			start,
			point: start,
			grab: { x: 0, y: 0 },
			size: { width: 0, height: 0 },
			lifted: false,
			travelled: false,
			cancelled: false,
		};
		this.tappedIds.set([]);
		this.listen();
		if (this.session.touch) {
			this.holdTimer = setTimeout(() => this.lift(false), TOUCH_HOLD_MS);
		}
	}

	private listen(): void {
		window.addEventListener("pointermove", this.onMove);
		window.addEventListener("pointerup", this.onUp);
		window.addEventListener("pointercancel", this.onPointerCancel);
		window.addEventListener("keydown", this.onKey, { capture: true });
		window.addEventListener("scroll", this.onLayout, { capture: true, passive: true });
		window.addEventListener("resize", this.onLayout);
	}

	private endSession(): void {
		clearTimeout(this.holdTimer);
		this.stopFrames();
		this.session = null;
		window.removeEventListener("pointermove", this.onMove);
		window.removeEventListener("pointerup", this.onUp);
		window.removeEventListener("pointercancel", this.onPointerCancel);
		window.removeEventListener("keydown", this.onKey, { capture: true });
		window.removeEventListener("scroll", this.onLayout, { capture: true });
		window.removeEventListener("resize", this.onLayout);
	}

	private readonly onMove = (event: PointerEvent): void => {
		const session = this.session;
		if (event.pointerId !== session?.pointerId) {
			return;
		}
		if (event.pointerType === "mouse" && event.buttons === 0) {
			// The button went up where the page couldn't see it, such as in a menu.
			this.onPointerCancel(event);
			return;
		}
		session.point = pointOf(event);
		if (session.cancelled) {
			return;
		}
		const distance = Math.hypot(
			session.point.x - session.start.x,
			session.point.y - session.start.y,
		);
		if (!session.lifted && distance >= (session.touch ? TOUCH_START_PX : MOUSE_START_PX)) {
			this.lift(true);
		}
		if (session.lifted && !session.travelled && (!session.touch || distance > MOVE_LIMIT_PX)) {
			this.travel(session);
		}
	};

	private readonly onUp = (event: PointerEvent): void => {
		const session = this.session;
		if (event.pointerId !== session?.pointerId) {
			return;
		}
		session.point = pointOf(event);
		if (session.travelled || session.cancelled) {
			this.swallowClick();
		}
		if (session.travelled && !session.cancelled) {
			this.drop(session);
		} else if (session.lifted && !session.cancelled) {
			// It was a tap or a long press: the click does the rest.
			this.tappedIds.set([...this.draggedIds()]);
			this.letGo(session, null);
		}
		this.endSession();
	};

	private readonly onPointerCancel = (event: PointerEvent): void => {
		if (event.pointerId !== this.session?.pointerId) {
			return;
		}
		this.cancel();
		this.endSession();
	};

	private readonly onKey = (event: KeyboardEvent): void => {
		if (event.key === "Escape" && this.session?.lifted && !this.session.cancelled) {
			// Only the drag ends, not also an open menu.
			event.preventDefault();
			event.stopImmediatePropagation();
			this.cancel();
		}
	};

	private readonly onLayout = (): void => {
		this.dirty = true;
	};

	/** Picks the tiles up. `moved` is false when a finger only held still. */
	private lift(moved: boolean): void {
		const session = this.session;
		const element = session && this.tiles.get(session.tile);
		if (!session || !element) {
			return;
		}
		const ids = this.idsOf(session);
		if (!this.store.canLift(ids)) {
			// A slow tap on a locked tile is still a tap.
			if (moved) {
				this.nudge(session.tile);
				this.endSession();
			}
			return;
		}
		clearTimeout(this.holdTimer);
		session.lifted = true;
		const rest = boxOf(element);
		// The pointer can be on a tile that is still moving, or on the place where it will land.
		const seen = this.motion.boxOf(session.tile);
		const home = seen && contains(seen, session.start) ? seen : rest;
		session.grab = { x: session.start.x - home.left, y: session.start.y - home.top };
		session.size = { width: rest.width, height: rest.height };
		ids.forEach((id) => this.motion.finish(id));
		try {
			session.element.setPointerCapture(session.pointerId);
		} catch {
			// The pointer is gone already. The listeners on `window` work without the capture.
		}
		this.leadId.set(session.tile);
		this.draggedIds.set(ids);
		// The rack has its own tile size, and the copies are outside of it.
		this.overlay?.style.setProperty("--tile-w", `${rest.width}px`);
		// The only time that the page is measured during a pointer event. After this, the frames do it.
		this.measure();
		this.frameTime = null;
		this.frameX = session.point.x;
		this.speed = 0;
		this.scrollRest = 0;
		this.moveOverlay(session);
		this.frame = requestAnimationFrame(this.onFrame);
	}

	/** The real drag begins. A long press may have changed the selection since the lift. */
	private travel(session: Session): void {
		session.travelled = true;
		const ids = this.idsOf(session);
		if (this.store.canLift(ids)) {
			this.draggedIds.set(ids);
			this.announce.say(TEXT.spoken.pickedUp(tileNames(ids)));
		} else {
			this.cancel();
		}
	}

	private idsOf({ tile, meld }: Session): readonly TileId[] {
		return meld?.tiles ?? this.store.dragIds(tile);
	}

	/** Whether what is dragged may go to a place. A whole meld goes only to another one. */
	private takes(spec: DropZoneSpec): boolean {
		const own = this.session?.meld ?? null;
		const joins = own === null || (spec.kind === "meld" && spec.meld !== own.index);
		return joins && this.store.canPlace(this.draggedIds(), spec.kind);
	}

	private readonly onFrame = (time: number): void => {
		const session = this.session;
		if (!session) {
			return;
		}
		if (!this.canGoOn(session)) {
			this.cancel();
			return;
		}
		const seconds = this.frameTime === null ? 0 : (time - this.frameTime) / 1000;
		this.frameTime = time;
		if (session.travelled) {
			this.scrollTable(session.point, seconds);
			this.findTarget(session.point);
		}
		if (seconds > 0) {
			const speed = (session.point.x - this.frameX) / seconds;
			this.speed += (speed - this.speed) * TILT_SMOOTHING;
			this.frameX = session.point.x;
		}
		this.moveOverlay(session);
		this.frame = requestAnimationFrame(this.onFrame);
	};

	private stopFrames(): void {
		if (this.frame !== undefined) {
			cancelAnimationFrame(this.frame);
			this.frame = undefined;
		}
	}

	/** My turn can end during a drag, and the server can take the tile off the page. */
	private canGoOn(session: Session): boolean {
		return this.tiles.has(session.tile) && this.store.canLift(this.draggedIds());
	}

	private scrollTable(point: Point, seconds: number): void {
		if (!this.scroller || !this.tableRect) {
			return;
		}
		this.scrollRest += edgeSpeed(point.y, this.tableRect) * seconds;
		// Some browsers drop parts of a pixel, and then a slow scroll would stand still.
		const whole = Math.trunc(this.scrollRest);
		if (whole !== 0) {
			this.scrollRest -= whole;
			this.scroller.scrollTop += whole;
			this.dirty = true;
		}
	}

	private measure(): void {
		this.dirty = false;
		const table = this.scroller?.getBoundingClientRect() ?? null;
		const tablePlaces: TablePlace[] = [];
		const rackZones: RackZone[] = [];
		for (const { element, spec: getSpec } of this.zones) {
			const spec = getSpec();
			const gap = isGap(spec);
			if (spec.kind === "rack") {
				const slots = gap ? [] : slotsIn(element);
				rackZones.push({ spec, rect: element.getBoundingClientRect(), gap, slots });
			} else if (spec.kind === "newMeld") {
				const box = element.getBoundingClientRect();
				tablePlaces.push({ spec, box, band: box, slots: [] });
			} else if (!gap) {
				// The gaps inside a meld aren't measured: its tiles tell the same places.
				const slots = slotsIn(element);
				const places = meldPlaces(slots, element.getBoundingClientRect());
				tablePlaces.push(...places.map((place) => ({ ...place, spec, slots })));
			}
		}
		this.tableRect = table;
		// What is scrolled out of the table lies behind the rack or the top bar.
		this.tablePlaces = tablePlaces.filter(({ box }) => !table || clipRect(box, table));
		this.rackZones = rackZones;
	}

	private findTarget(point: Point): void {
		if (this.dirty) {
			this.measure();
		}
		// Only the nearest place counts. A whole meld over itself would jump to its neighbour.
		const place = this.placeAt(point);
		if (place && this.takes(place.spec)) {
			this.aim(place, point);
			return;
		}
		const allowed = this.rackZones.filter(({ spec }) => this.takes(spec));
		const hit = nearestZone(allowed, point, REACH_PX);
		if (!hit) {
			this.clearTarget();
			return;
		}
		const list = hit.gap ? allowed.find(({ gap }) => !gap) : hit;
		this.aim({ spec: hit.spec, slots: list?.slots ?? [] }, point);
	}

	/**
	 * What the point means on the table. A meld takes tiles around it, also past the edge of the
	 * table but never over the rack. The rest of the table is for a new meld.
	 */
	private placeAt(point: Point): Aim | null {
		if (this.tableRect && inside(this.tableRect, point)) {
			return nearestPlace(this.tablePlaces, point) ?? FREE_SPACE;
		}
		if (this.rackZones.some(({ gap, rect }) => !gap && inside(rect, point))) {
			return null;
		}
		const melds = this.tablePlaces.filter(({ spec }) => spec.kind === "meld");
		return nearestPlace(melds, point);
	}

	/** Makes a place the target. Without an index in it, the pointer chooses one. */
	private aim({ spec, slots }: Aim, point: Point): void {
		if (spec.kind === "newMeld") {
			this.currentTarget.set({ kind: "newMeld" });
			this.currentRow.set(null);
			return;
		}
		const index = spec.index ?? nearestGap(slots, point);
		this.currentTarget.set(
			spec.kind === "meld"
				? { kind: "meld", meld: spec.meld, index }
				: { kind: "rack", index },
		);
		this.currentRow.set(nearestRow(slots, point));
	}

	private clearTarget(): void {
		this.currentTarget.set(null);
		this.currentRow.set(null);
	}

	private moveOverlay({ point, grab }: Session): void {
		if (this.overlay) {
			const angle = this.motion.reduced() ? 0 : tilt(this.speed);
			this.overlay.style.transform =
				`translate(${point.x - grab.x}px, ${point.y - grab.y}px) ` +
				`rotate(${angle}deg) scale(${LIFTED_SCALE})`;
		}
	}

	private drop(session: Session): void {
		if (!this.canGoOn(session)) {
			this.cancel();
			return;
		}
		// The last frame can be older than the last move.
		this.findTarget(session.point);
		this.letGo(session, this.currentTarget());
	}

	/**
	 * Gives the drag up, if there is one: the tiles go back. The pointer can still be down, so the
	 * session goes on until it is up.
	 */
	cancel(): void {
		if (this.session?.lifted && !this.session.cancelled) {
			this.session.cancelled = true;
			if (this.session.travelled) {
				this.announce.say(TEXT.spoken.cancelled);
			}
			this.stopFrames();
			this.letGo(this.session, null);
		}
	}

	/**
	 * Puts the tiles down at the target, or back without one. `GameMotion` takes them from where
	 * they are now, in the same render in which the copies at the pointer go.
	 */
	private letGo(session: Session, target: DropTarget | null): void {
		const ids = this.draggedIds();
		const boxes = this.boxesInAir(session);
		ids.forEach((id, index) => {
			const box = boxes.get(id);
			const copy = this.overlay?.children[index]?.querySelector<HTMLElement>("rq-tile");
			if (box && copy && !this.tiles.has(id)) {
				// The server took it off the page, so it has no place to go to.
				this.motion.fly(box, box, { copy });
			}
		});
		this.putAway();
		const dropped = target !== null && this.store.place(ids, target);
		this.gameMotion.release(boxes, dropped);
	}

	/** Where the dragged tiles are, as if they were neither tilted nor bigger. */
	private boxesInAir({ point, grab, size }: Session): Map<TileId, Box> {
		const ids = this.draggedIds();
		const held = ids.findIndex((id) => id === this.leadId());
		return new Map(
			ids.map((id, index) => [
				id,
				{
					left: point.x - grab.x + (index - held) * FAN_PX,
					top: point.y - grab.y,
					...size,
				},
			]),
		);
	}

	/** Nothing is dragged any more. */
	private putAway(): void {
		this.clearTarget();
		this.draggedIds.set([]);
		this.leadId.set(null);
		this.overlay?.removeAttribute("style");
	}

	private nudge(tile: TileId): void {
		clearTimeout(this.nudgeTimer);
		this.nudgedId.set(tile);
		this.nudgeTimer = setTimeout(() => this.nudgedId.set(null), T_BASE);
	}

	private tileRect(id: TileId): Rect | null {
		return this.tiles.get(id)?.getBoundingClientRect() ?? null;
	}

	/** A browser can end a drag with a click, which would press the tile. */
	private swallowClick(): void {
		this.stopSwallowing();
		window.addEventListener("click", this.onClick, { capture: true });
		this.clickTimer = setTimeout(() => this.stopSwallowing(), 0);
	}

	private stopSwallowing(): void {
		clearTimeout(this.clickTimer);
		window.removeEventListener("click", this.onClick, { capture: true });
	}

	private readonly onClick = (event: MouseEvent): void => {
		this.stopSwallowing();
		event.preventDefault();
		event.stopImmediatePropagation();
	};
}

function pointOf(event: PointerEvent): Point {
	return { x: event.clientX, y: event.clientY };
}

function middleOf({ left, top, right, bottom }: Rect): Point {
	return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

/** Whether a zone is one place between two tiles, and not a whole list. */
function isGap(spec: DropZoneSpec): boolean {
	return spec.kind !== "newMeld" && spec.index !== undefined;
}

function contains({ left, top, width, height }: Box, { x, y }: Point): boolean {
	return x >= left && x <= left + width && y >= top && y <= top + height;
}

function tilesIn(element: HTMLElement): Element[] {
	return [...element.querySelectorAll(`.${DRAGGABLE_CLASS}`)];
}

function slotsIn(element: HTMLElement): Rect[] {
	return tilesIn(element).map((tile) => tile.getBoundingClientRect());
}

function releaseCapture({ element, pointerId }: Session): void {
	try {
		element.releasePointerCapture(pointerId);
	} catch {
		// The browser let go of it already.
	}
}

function sameList(a: DropZoneSpec, b: DropZoneSpec): boolean {
	return a.kind === b.kind && (a.kind !== "meld" || b.kind !== "meld" || a.meld === b.meld);
}

function sameTarget(a: DropTarget | null, b: DropTarget | null): boolean {
	if (a === null || b === null || a.kind === "newMeld" || b.kind === "newMeld") {
		return a?.kind === b?.kind;
	}
	return sameList(a, b) && a.index === b.index;
}

function sameRow(a: Row | null, b: Row | null): boolean {
	return a?.start === b?.start && a?.end === b?.end;
}
