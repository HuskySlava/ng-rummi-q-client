/** A place on the screen, in CSS pixels of the viewport. */
export interface Point {
	readonly x: number;
	readonly y: number;
}

/** The part of a `DOMRect` that dragging needs. */
export interface Rect {
	readonly left: number;
	readonly top: number;
	readonly right: number;
	readonly bottom: number;
}

/** One row of a list that wraps: its first tile, and the one after its last. */
export interface Row {
	readonly start: number;
	readonly end: number;
}

/** A place that can be hit. A gap lies over the list it belongs to. */
export interface ZoneRect {
	readonly rect: Rect;
	readonly gap: boolean;
}

/** A place on the table that takes tiles. */
export interface Place {
	/** What is seen: a row of tiles, or the place for a new meld. */
	readonly box: Rect;
	/** Where it takes a drop: `box` and some room around it. */
	readonly band: Rect;
}

const MAX_TILT_DEG = 4;
/** The speed in px/s at which a tile tilts the most. */
const FULL_TILT_SPEED = 1000;
const EDGE_PX = 48;
const MAX_EDGE_SPEED = 300;

/** The rows of a list that wraps, from top to bottom. */
function rowsOf(slots: readonly Rect[]): Row[] {
	const rows: Row[] = [];
	for (let start = 0; start < slots.length;) {
		let end = start + 1;
		while (end < slots.length && slots[end].top < slots[start].bottom) {
			end++;
		}
		rows.push({ start, end });
		start = end;
	}
	return rows;
}

/** The row of tiles that is nearest by height. An empty list has one empty row. */
export function nearestRow(slots: readonly Rect[], point: Point): Row {
	let best: Row = { start: 0, end: 0 };
	let bestDistance = Infinity;
	for (const row of rowsOf(slots)) {
		const { top, bottom } = slots[row.start];
		const distance = outside(point.y, top, bottom);
		if (distance < bestDistance) {
			best = row;
			bestDistance = distance;
		}
	}
	return best;
}

/**
 * Where a meld takes a drop, for each row of its tiles: half a tile to the left, above and below,
 * and one tile to the right. A short meld is wider than its tiles, and takes a drop up to its end.
 */
export function meldPlaces(slots: readonly Rect[], meld: Rect): Place[] {
	return rowsOf(slots).map(({ start, end }) => {
		const { left, top, right: firstRight, bottom } = slots[start];
		const { right } = slots[end - 1];
		const width = firstRight - left;
		const halfHeight = (bottom - top) / 2;
		return {
			box: { left, top, right, bottom },
			band: {
				left: left - width / 2,
				top: top - halfHeight,
				right: Math.max(right + width, meld.right),
				bottom: bottom + halfHeight,
			},
		};
	});
}

/** Of the places that take a drop at the point, the one that is seen nearest to it. */
export function nearestPlace<T extends Place>(places: readonly T[], point: Point): T | null {
	let best: T | null = null;
	let bestDistance = Infinity;
	for (const place of places) {
		const distance = distanceTo(place.box, point);
		if (inside(place.band, point) && distance < bestDistance) {
			best = place;
			bestDistance = distance;
		}
	}
	return best;
}

/** Whether a point is in a rectangle or on its edge. */
export function inside(rect: Rect, point: Point): boolean {
	return distanceTo(rect, point) === 0;
}

/** Where a tile lands in a list: before the tile with this index, or after all for the length. */
export function nearestGap(slots: readonly Rect[], point: Point): number {
	const { start, end } = nearestRow(slots, point);
	// The left edge of a tile is the nearer one up to its middle.
	const passed = slots
		.slice(start, end)
		.filter(({ left, right }) => point.x > (left + right) / 2);
	return start + passed.length;
}

/** The zone closest to the point, at most `reach` away. A gap wins from the list under it. */
export function nearestZone<T extends ZoneRect>(
	zones: readonly T[],
	point: Point,
	reach: number,
): T | null {
	let best: T | null = null;
	let bestDistance = reach;
	for (const zone of zones) {
		const distance = distanceTo(zone.rect, point);
		const wins = best === null || (zone.gap && !best.gap);
		if (distance < bestDistance || (distance === bestDistance && wins)) {
			best = zone;
			bestDistance = distance;
		}
	}
	return best;
}

/** The part of a rectangle inside another one, or `null` when there is none. */
export function clipRect(rect: Rect, clip: Rect): Rect | null {
	const left = Math.max(rect.left, clip.left);
	const top = Math.max(rect.top, clip.top);
	const right = Math.min(rect.right, clip.right);
	const bottom = Math.min(rect.bottom, clip.bottom);
	return left < right && top < bottom ? { left, top, right, bottom } : null;
}

/** How far a dragged tile tilts, in degrees, for a horizontal speed in px/s. */
export function tilt(speed: number): number {
	const part = Math.min(Math.max(speed / FULL_TILT_SPEED, -1), 1);
	return part * MAX_TILT_DEG;
}

/** How fast the table scrolls, in px/s, with the pointer at this height. Negative is up. */
export function edgeSpeed(y: number, { top, bottom }: Pick<Rect, "top" | "bottom">): number {
	const above = y - top;
	const below = bottom - y;
	const distance = Math.min(above, below);
	if (distance < 0 || distance >= EDGE_PX) {
		return 0;
	}
	const speed = MAX_EDGE_SPEED * (1 - distance / EDGE_PX);
	return above < below ? -speed : speed;
}

/** How far a point is outside a rectangle. */
function distanceTo({ left, top, right, bottom }: Rect, { x, y }: Point): number {
	return Math.hypot(outside(x, left, right), outside(y, top, bottom));
}

/** How far a value is outside a range. */
function outside(value: number, from: number, to: number): number {
	return Math.max(from - value, 0, value - to);
}
