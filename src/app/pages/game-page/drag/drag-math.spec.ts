import {
	clipRect,
	edgeSpeed,
	inside,
	meldPlaces,
	nearestGap,
	nearestPlace,
	nearestRow,
	nearestZone,
	type Rect,
	tilt,
} from "./drag-math";

const rect = (left: number, top: number, width: number, height: number): Rect => ({
	left,
	top,
	right: left + width,
	bottom: top + height,
});

/** Tiles of 40 by 50 with 4 px between them, and 10 px between rows. */
const tiles = (count: number, perRow = count): Rect[] =>
	Array.from({ length: count }, (_, i) =>
		rect((i % perRow) * 44, Math.floor(i / perRow) * 60, 40, 50),
	);

describe("nearestGap", () => {
	it.each([
		[-500, 0],
		[0, 0],
		[19, 0],
		[21, 1],
		[42, 1],
		[63, 1],
		[65, 2],
		[107, 2],
		[109, 3],
		[900, 3],
	])("finds the gap at x = %i in one row", (x, gap) => {
		expect(nearestGap(tiles(3), { x, y: 25 })).toBe(gap);
	});

	it.each([
		[0, 25, 0],
		[900, 25, 3],
		[0, 54, 0],
		[0, 56, 3],
		[42, 85, 4],
		[900, 85, 5],
		[42, 900, 4],
		[42, -900, 1],
	])("chooses the row first at %i, %i", (x, y, gap) => {
		expect(nearestGap(tiles(5, 3), { x, y })).toBe(gap);
	});

	it.each([
		["the end of the first row", 900, 25, 7, { start: 0, end: 7 }],
		["the start of the second row", 0, 85, 7, { start: 7, end: 14 }],
		["the second place of the second row", 42, 85, 8, { start: 7, end: 14 }],
	])("finds %s of two even rows", (_, x, y, gap, row) => {
		expect(nearestGap(tiles(14, 7), { x, y })).toBe(gap);
		expect(nearestRow(tiles(14, 7), { x, y })).toEqual(row);
	});

	it("is 0 in an empty list", () => {
		expect(nearestGap([], { x: 100, y: 100 })).toBe(0);
	});
});

describe("nearestRow", () => {
	it("tells the tiles of the row", () => {
		expect(nearestRow(tiles(5, 3), { x: 0, y: 0 })).toEqual({ start: 0, end: 3 });
		expect(nearestRow(tiles(5, 3), { x: 0, y: 100 })).toEqual({ start: 3, end: 5 });
		expect(nearestRow([], { x: 0, y: 0 })).toEqual({ start: 0, end: 0 });
	});
});

describe("meldPlaces", () => {
	/** Three tiles from 0 to 128. */
	const meld = meldPlaces(tiles(3), rect(0, 0, 128, 58));

	it.each([
		["left", -20, 25, true],
		["left", -21, 25, false],
		["right", 168, 25, true],
		["right", 169, 25, false],
		["top", 60, -25, true],
		["top", 60, -26, false],
		["bottom", 60, 75, true],
		["bottom", 60, 76, false],
	])("has a band with a %s side: %i, %i is %s", (_, x, y, taken) => {
		expect(nearestPlace(meld, { x, y })).toBe(taken ? meld[0] : null);
	});

	it("reaches to the end of a short meld", () => {
		const [short] = meldPlaces(tiles(1), rect(0, 0, 128, 58));
		expect(short.box).toEqual(rect(0, 0, 40, 50));
		expect(inside(short.band, { x: 128, y: 25 })).toBe(true);
		expect(inside(short.band, { x: 129, y: 25 })).toBe(false);
	});

	it("has a place for each row of a wrapped meld", () => {
		const places = meldPlaces(tiles(5, 3), rect(0, 0, 128, 118));
		expect(places.map(({ box }) => box)).toEqual([rect(0, 0, 128, 50), rect(0, 60, 84, 50)]);
		expect(places.map(({ band }) => band)).toEqual([
			rect(-20, -25, 188, 100),
			rect(-20, 35, 148, 100),
		]);
	});

	it("is empty without tiles", () => {
		expect(meldPlaces([], rect(0, 0, 128, 58))).toEqual([]);
	});
});

describe("nearestPlace", () => {
	const place = (left: number) => {
		const box = rect(left, 0, 100, 50);
		return { box, band: rect(left - 40, -25, 180, 100) };
	};
	const left = place(0);
	const right = place(120);

	it("finds the nearer one where two bands meet, and the first in the middle", () => {
		expect(nearestPlace([left, right], { x: 109, y: 25 })).toBe(left);
		expect(nearestPlace([left, right], { x: 111, y: 25 })).toBe(right);
		expect(nearestPlace([left, right], { x: 110, y: 25 })).toBe(left);
		expect(nearestPlace([right, left], { x: 110, y: 25 })).toBe(right);
	});

	it("finds nothing outside every band", () => {
		expect(nearestPlace([left, right], { x: 50, y: 80 })).toBeNull();
		expect(nearestPlace([], { x: 0, y: 0 })).toBeNull();
	});
});

describe("nearestZone", () => {
	const left = { rect: rect(0, 0, 100, 100), gap: false };
	const right = { rect: rect(120, 0, 100, 100), gap: false };
	const gap = { rect: rect(40, 0, 20, 100), gap: true };

	it("finds the closest one within reach", () => {
		const find = (x: number, y: number) => nearestZone([left, right], { x, y }, 24);
		expect(find(50, 50)).toBe(left);
		expect(find(108, 50)).toBe(left);
		expect(find(112, 50)).toBe(right);
		expect(find(244, 50)).toBe(right);
		expect(find(245, 50)).toBeNull();
		// 20 px away in both directions is further than 24 px.
		expect(find(240, 120)).toBeNull();
	});

	it("prefers a gap to the list under it, in any order", () => {
		const point = { x: 50, y: 50 };
		expect(nearestZone([left, gap], point, 24)).toBe(gap);
		expect(nearestZone([gap, left], point, 24)).toBe(gap);
		expect(nearestZone([gap, left], { x: 10, y: 50 }, 24)).toBe(left);
	});

	it("finds nothing without zones", () => {
		expect(nearestZone([], { x: 0, y: 0 }, 24)).toBeNull();
	});
});

describe("clipRect", () => {
	const clip = rect(0, 0, 100, 100);

	it("keeps the part inside", () => {
		expect(clipRect(rect(10, 10, 20, 20), clip)).toEqual(rect(10, 10, 20, 20));
		expect(clipRect(rect(-10, 90, 50, 50), clip)).toEqual(rect(0, 90, 40, 10));
	});

	it("is null outside", () => {
		expect(clipRect(rect(0, 100, 50, 50), clip)).toBeNull();
	});
});

describe("tilt", () => {
	it("grows with the speed, up to 4 degrees each way", () => {
		expect(tilt(0)).toBe(0);
		expect(tilt(500)).toBe(2);
		expect(tilt(9000)).toBe(4);
		expect(tilt(-9000)).toBe(-4);
	});
});

describe("edgeSpeed", () => {
	it.each([
		[99, 0],
		[100, -300],
		[124, -150],
		[148, 0],
		[300, 0],
		[452, 0],
		[476, 150],
		[500, 300],
		[501, 0],
	])("at y = %i is %i", (y, speed) => {
		expect(edgeSpeed(y, { top: 100, bottom: 500 })).toBe(speed);
	});
});
