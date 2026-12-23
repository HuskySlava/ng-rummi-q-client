import { type Box, placeTip, type TipSurroundings } from "./tip-place";

const box = (left: number, top: number, width: number, height: number): Box => ({
	left,
	top,
	width,
	height,
});

/** A phone: the table from 100 to 500, and the shelf below it. */
const PHONE: TipSurroundings = {
	tip: { width: 200, height: 80 },
	screen: { width: 360, height: 700 },
	gap: 8,
	table: box(0, 100, 360, 400),
	shelf: box(0, 500, 360, 200),
	anchor: null,
};

describe("placeTip", () => {
	it("puts the first tip low on the table, in the middle", () => {
		expect(placeTip("drag", PHONE)).toEqual({ left: 80, top: 412 });
	});

	it("puts the tip about points below the meld", () => {
		const anchor = box(100, 200, 120, 60);
		expect(placeTip("thirty", { ...PHONE, anchor })).toEqual({ left: 60, top: 268 });
	});

	it("leaves room for the grips between the meld and the tip about seams", () => {
		const anchor = box(100, 200, 120, 60);
		expect(placeTip("seam", { ...PHONE, anchor })).toEqual({ left: 60, top: 276 });
	});

	it.each(["thirty", "seam"] as const)(
		"puts the tip %s above the meld when there is no room below",
		(kind) => {
			const anchor = box(100, 420, 120, 60);
			expect(placeTip(kind, { ...PHONE, anchor })).toEqual({ left: 60, top: 332 });
		},
	);

	it("puts it low on the table when there is no meld to point at", () => {
		expect(placeTip("thirty", PHONE)).toEqual({ left: 80, top: 412 });
	});

	it("puts the last tip over the button, but above the shelf", () => {
		const anchor = box(100, 620, 120, 48);
		expect(placeTip("end", { ...PHONE, anchor })).toEqual({ left: 60, top: 412 });
	});

	it("stays inside the screen", () => {
		const right = box(300, 620, 60, 48);
		expect(placeTip("end", { ...PHONE, anchor: right }).left).toBe(152);
		const left = box(0, 200, 40, 60);
		expect(placeTip("thirty", { ...PHONE, anchor: left }).left).toBe(8);
		const away = box(100, 900, 120, 60);
		expect(placeTip("thirty", { ...PHONE, anchor: away }).top).toBe(612);
		const wide = { width: 400, height: 80 };
		expect(placeTip("drag", { ...PHONE, tip: wide }).left).toBe(8);
	});
});
