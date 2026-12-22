import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { LayoutService, type Orientation } from "../../../shared/layout/layout.service";
import { ALL_TILE_IDS } from "../../../shared/models/tile";
import { readText } from "../../../shared/testing/files";
import { TileRack } from "./tile-rack";

describe("TileRack", () => {
	let element: HTMLElement;
	let calls: unknown[];
	const orientation = signal<Orientation>("landscape");

	beforeEach(() => {
		orientation.set("landscape");
		const layout: Partial<LayoutService> = { orientation };
		TestBed.configureTestingModule({
			providers: [{ provide: LayoutService, useValue: layout }],
		});
	});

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

	const style = (name: string) =>
		Number(element.querySelector<HTMLElement>(".rows")?.style.getPropertyValue(name));
	const names = () =>
		[...element.querySelectorAll("button")].map((one) => one.getAttribute("aria-label"));
	const button = (name: string) =>
		element.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;

	it.each([
		[0, 7, 7],
		[14, 7, 7],
		[17, 7, 9],
		[21, 7, 11],
		[30, 10, 15],
		[35, 12, 18],
	])(
		"with %i tiles has room for %i in a row, or %i on its side",
		async (count, upright, side) => {
			orientation.set("portrait");
			await render(ALL_TILE_IDS.slice(0, count));
			expect(element.querySelectorAll("rq-tile").length).toBe(count);
			expect(style("--rack-cols")).toBe(upright);
			orientation.set("landscape");
			await fixture.whenStable();
			expect(style("--rack-cols")).toBe(side);
		},
	);

	it("lets a finger scroll on the tiles only while they don't fit", async () => {
		await render(ALL_TILE_IDS.slice(0, 14));
		expect(element.classList).not.toContain("rq-rack-scrolls");
		const width = vi.spyOn(element, "scrollWidth", "get").mockReturnValue(404);
		vi.spyOn(element, "clientWidth", "get").mockReturnValue(360);
		fixture.componentRef.setInput("tiles", ALL_TILE_IDS.slice(0, 35));
		await fixture.whenStable();
		expect(element.classList).toContain("rq-rack-scrolls");
		width.mockReturnValue(360);
		window.dispatchEvent(new Event("resize"));
		await fixture.whenStable();
		expect(element.classList).not.toContain("rq-rack-scrolls");
		expect(await readText("src/styles/_touch.css")).toMatch(
			/\.rq-rack-scrolls \.rq-draggable,[^}]*touch-action: pan-x;/,
		);
	});

	/** The tiles whose slot, or whose own class, has this class. */
	const tilesWith = (selector: string) =>
		[...element.querySelectorAll(selector)].map((one) =>
			one.closest(".slot")?.querySelector("[data-tile]")?.getAttribute("data-tile"),
		);

	it("has a small gap after a set, so that no row begins with it", async () => {
		const tiles = ALL_TILE_IDS.slice(0, 14);
		await render(tiles);
		expect(tilesWith(".break")).toEqual([]);
		expect(style("--rack-breaks")).toBe(0);
		fixture.componentRef.setInput("breaks", new Set([tiles[0], tiles[3], tiles[7], tiles[12]]));
		await fixture.whenStable();
		expect(tilesWith(".break")).toEqual([tiles[3], tiles[7], tiles[12]]);
		expect(tilesWith(".before-break")).toEqual([tiles[2], tiles[6], tiles[11]]);
		// No row of seven has all three.
		expect(style("--rack-breaks")).toBe(2);
	});

	it("lifts the tiles of a hint", async () => {
		await render(["r01a", "j1", "r03a"]);
		fixture.componentRef.setInput("hinted", new Set(["r01a", "r03a", "k13a"]));
		await fixture.whenStable();
		expect(tilesWith("rq-tile.hinted")).toEqual(["r01a", "r03a"]);
	});

	it.each([
		[["r01a", "j1"], "Your rack, 2 tiles"],
		[["r01a"], "Your rack, 1 tile"],
	])("is a list with a name, and one stop for Tab", async (tiles, name) => {
		await render(tiles, "r01a");
		const list = element.querySelector('[role="application"] > ul[role="list"]');
		expect(list?.getAttribute("aria-label")).toBe(name);
		expect([...(list?.children ?? [])].every((one) => one.tagName === "LI")).toBe(true);
		const stops = [...element.querySelectorAll<HTMLElement>("button")].filter(
			(one) => one.tabIndex === 0,
		);
		expect(stops.map((one) => one.getAttribute("aria-label"))).toEqual(["red 1"]);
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

	it("has one end, after the last tile", async () => {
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
