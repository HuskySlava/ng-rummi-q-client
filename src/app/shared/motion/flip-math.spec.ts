import { type Box, boxOf, flipFrames, nearestInside, sameBox, tileIn } from "./flip-math";

const box = (left: number, top: number, width = 40, height = 50): Box => ({
	left,
	top,
	width,
	height,
});
const NONE = { transform: "none" };

describe("flipFrames", () => {
	it("moves from the old box to the new one", () => {
		expect(flipFrames(box(10, 400), box(110, 100))).toEqual([
			{ transform: "translate(-100px, 300px)" },
			NONE,
		]);
	});

	it("also resizes, around the centre", () => {
		// From the centre (20, 25) to the centre (120, 150).
		expect(flipFrames(box(0, 0, 40, 50), box(80, 100, 80, 100))).toEqual([
			{ transform: "translate(-100px, -125px) scale(0.5, 0.5)" },
			NONE,
		]);
	});

	it("keeps the size when told so, and still works from the centre", () => {
		expect(flipFrames(box(0, 0, 40, 50), box(80, 100, 80, 100), { scale: false })).toEqual([
			{ transform: "translate(-100px, -125px)" },
			NONE,
		]);
	});

	it("resizes in place", () => {
		expect(flipFrames(box(0, 0, 20, 20), box(5, 5, 10, 10))?.[0]).toEqual({
			transform: "translate(0px, 0px) scale(2, 2)",
		});
	});

	it.each([
		["nothing", box(10, 20)],
		["less than half a pixel", box(10.3, 19.8)],
	])("is null when it moved by %s", (_, from) => {
		expect(flipFrames(from, box(10, 20))).toBeNull();
	});

	it("doesn't scale from or to a box without a size", () => {
		expect(flipFrames(box(20, 25, 0, 0), box(100, 100))?.[0]).toEqual({
			transform: "translate(-100px, -100px)",
		});
		expect(flipFrames(box(0, 0, 0, 0), box(0, 0, 0, 0))).toBeNull();
	});
});

describe("the boxes", () => {
	it("are measured", () => {
		const element = document.createElement("div");
		vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(1, 2, 3, 4));
		expect(boxOf(element)).toEqual(box(1, 2, 3, 4));
	});

	it("are the same when nobody sees a difference", () => {
		expect(sameBox(box(1, 2), box(1.2, 2))).toBe(true);
		expect(sameBox(box(1, 2), box(2, 2))).toBe(false);
		expect(sameBox(box(1, 2), box(1, 2, 41))).toBe(false);
	});

	it("hold a tile in the middle of a place", () => {
		expect(tileIn(box(100, 10, 90, 40))).toEqual(box(130, 10, 30, 40));
	});

	it("stay inside an area, at the nearest edge", () => {
		const area = box(0, 100, 400, 200);
		expect(nearestInside(box(10, 120), area)).toEqual(box(10, 120));
		// Partly outside is still seen.
		expect(nearestInside(box(10, 280), area)).toEqual(box(10, 280));
		expect(nearestInside(box(10, 500), area)).toEqual(box(10, 250));
		expect(nearestInside(box(500, 20), area)).toEqual(box(360, 100));
		expect(nearestInside(box(10, 500), box(0, 0, 0, 0))).toEqual(box(10, 500));
	});
});
