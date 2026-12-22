/** A place on the screen, in CSS pixels of the viewport. */
export interface Box {
	readonly left: number;
	readonly top: number;
	readonly width: number;
	readonly height: number;
}

/** Less than this is not worth an animation, in px. */
const TOLERANCE = 0.5;

/** The place of an element now, with everything that is moving it. */
export function boxOf(element: Element): Box {
	const { left, top, width, height } = element.getBoundingClientRect();
	return { left, top, width, height };
}

/** Whether two boxes look the same. */
export function sameBox(a: Box, b: Box): boolean {
	return (
		Math.abs(a.left - b.left) < TOLERANCE &&
		Math.abs(a.top - b.top) < TOLERANCE &&
		Math.abs(a.width - b.width) < TOLERANCE &&
		Math.abs(a.height - b.height) < TOLERANCE
	);
}

/**
 * The keyframes that show an element at `from` first and let it move to `to`, where it really is.
 * `null` when there is nothing to see. Works from the centres, which is where elements scale from.
 */
export function flipFrames(
	from: Box,
	to: Box,
	{ scale = true }: { readonly scale?: boolean } = {},
): Keyframe[] | null {
	const x = round(from.left + from.width / 2 - to.left - to.width / 2);
	const y = round(from.top + from.height / 2 - to.top - to.height / 2);
	// A box without a size has nothing to scale from or to.
	const sized = [from.width, from.height, to.width, to.height].every((side) => side > 0);
	const resized =
		scale &&
		sized &&
		(Math.abs(from.width - to.width) >= TOLERANCE ||
			Math.abs(from.height - to.height) >= TOLERANCE);
	if (Math.abs(x) < TOLERANCE && Math.abs(y) < TOLERANCE && !resized) {
		return null;
	}
	const size = resized
		? ` scale(${round(from.width / to.width)}, ${round(from.height / to.height)})`
		: "";
	return [{ transform: `translate(${x}px, ${y}px)${size}` }, { transform: "none" }];
}

/** The biggest box in the shape of a tile that fits the height of a place, in its middle. */
export function tileIn(place: Box): Box {
	const width = (place.height * 3) / 4;
	return {
		left: place.left + (place.width - width) / 2,
		top: place.top,
		width,
		height: place.height,
	};
}

/** A box, or the nearest one at the edge of an area when it is wholly outside. */
export function nearestInside(box: Box, area: Box): Box {
	const outside =
		box.left >= area.left + area.width ||
		box.left + box.width <= area.left ||
		box.top >= area.top + area.height ||
		box.top + box.height <= area.top;
	if (!outside || area.width === 0 || area.height === 0) {
		return box;
	}
	return {
		...box,
		left: clamp(box.left, area.left, area.left + area.width - box.width),
		top: clamp(box.top, area.top, area.top + area.height - box.height),
	};
}

function clamp(value: number, from: number, to: number): number {
	return Math.max(from, Math.min(value, to));
}

function round(value: number): number {
	// Adding 0 turns -0 into 0.
	return Math.round(value * 1000) / 1000 + 0;
}
