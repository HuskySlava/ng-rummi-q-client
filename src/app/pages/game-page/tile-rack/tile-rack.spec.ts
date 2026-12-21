import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ALL_TILE_IDS } from "../../../shared/models/tile";
import { TileRack } from "./tile-rack";

describe("TileRack", () => {
	let element: HTMLElement;
	let calls: unknown[];

	let fixture: ComponentFixture<TileRack>;

	async function render(tiles: readonly string[], ...selected: string[]): Promise<void> {
		fixture = TestBed.createComponent(TileRack);
		element = fixture.nativeElement as HTMLElement;
		fixture.componentRef.setInput("tiles", tiles);
		fixture.componentRef.setInput("selection", new Set(selected));
		calls = [];
		fixture.componentInstance.tilePress.subscribe((press) => calls.push(press));
		fixture.componentInstance.rackPress.subscribe((before) => calls.push(before));
		await fixture.whenStable();
	}

	const rows = () =>
		[...element.querySelectorAll(".row")].map((row) => row.querySelectorAll("rq-tile").length);
	const names = () =>
		[...element.querySelectorAll("button")].map((one) => one.getAttribute("aria-label"));
	const button = (name: string) =>
		element.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;

	it.each([
		[0, [0, 0]],
		[6, [6, 0]],
		[13, [7, 6]],
		[14, [7, 7]],
		[17, [9, 8]],
	])("puts %i tiles in two rows", async (count, expected) => {
		await render(ALL_TILE_IDS.slice(0, count));
		expect(rows()).toEqual(expected);
	});

	/** The tiles whose slot, or whose own class, has this class. */
	const tilesWith = (selector: string) =>
		[...element.querySelectorAll(selector)].map((one) =>
			one.closest(".slot")?.querySelector("[data-tile]")?.getAttribute("data-tile"),
		);

	it("has a small gap between sets, but not at the start of a row", async () => {
		const tiles = ALL_TILE_IDS.slice(0, 14);
		await render(tiles);
		expect(tilesWith(".break")).toEqual([]);
		fixture.componentRef.setInput("breaks", new Set([tiles[3], tiles[7], tiles[9]]));
		await fixture.whenStable();
		expect(tilesWith(".break")).toEqual([tiles[3], tiles[9]]);
	});

	it("lifts the tiles of a hint", async () => {
		await render(["r01a", "j1", "r03a"]);
		fixture.componentRef.setInput("hinted", new Set(["r01a", "r03a", "k13a"]));
		await fixture.whenStable();
		expect(tilesWith("rq-tile.hinted")).toEqual(["r01a", "r03a"]);
	});

	it("tells which tile was pressed", async () => {
		await render(["r01a", "j1"]);
		expect(names()).toEqual(["red 1", "joker"]);
		button("joker").click();
		button("red 1").dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));
		expect(calls).toEqual([
			{ id: "j1", extend: false },
			{ id: "r01a", extend: true },
		]);
	});

	it("has gaps around all tiles while something is selected", async () => {
		await render(["r01a", "j1"], "j1");
		expect(button("joker").getAttribute("aria-pressed")).toBe("true");
		expect(names()).toEqual([
			"Put at the start of the rack",
			"red 1",
			"Insert between red 1 and joker",
			"joker",
			"Put at the end of the rack",
		]);
		button("Put at the start of the rack").click();
		button("Insert between red 1 and joker").click();
		button("Put at the end of the rack").click();
		expect(calls).toEqual(["r01a", "j1", null]);
	});

	it("has one end, after the last tile of the second row", async () => {
		await render(ALL_TILE_IDS.slice(0, 9), "r01a");
		expect(names().filter((name) => name === "Put at the end of the rack").length).toBe(1);
		expect(names().at(-1)).toBe("Put at the end of the rack");
	});

	it("can take tiles back when it is empty", async () => {
		await render([], "r07a");
		expect(names()).toEqual(["Put at the end of the rack"]);
	});

	it("takes a click on the empty space as the end", async () => {
		await render(["r01a"]);
		element.click();
		expect(calls).toEqual([null]);
	});

	it("gives a shift-click on a gap to the tile below", async () => {
		await render(["r01a", "j1"], "j1");
		const click = (name: string, clientX: number) => {
			const gap = button(name);
			vi.spyOn(gap, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 24, 50));
			const init = { bubbles: true, shiftKey: true, detail: 1, clientX };
			gap.dispatchEvent(new MouseEvent("click", init));
		};
		click("Insert between red 1 and joker", 2);
		click("Insert between red 1 and joker", 20);
		click("Put at the start of the rack", 2);
		expect(calls).toEqual([
			{ id: "r01a", extend: true },
			{ id: "j1", extend: true },
		]);
	});
});
