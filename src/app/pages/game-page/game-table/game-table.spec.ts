import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { TileId } from "../../../game/tiles";
import { readText } from "../../../shared/testing/files";
import { DragService } from "../drag/drag.service";
import { GameTable } from "./game-table";

describe("GameTable", () => {
	let element: HTMLElement;
	let calls: unknown[];

	async function render(inputs: Record<string, unknown>): Promise<void> {
		const fixture = TestBed.createComponent(GameTable);
		element = fixture.nativeElement as HTMLElement;
		for (const [name, value] of Object.entries(inputs)) {
			fixture.componentRef.setInput(name, value);
		}
		calls = [];
		fixture.componentInstance.tilePress.subscribe((press) => calls.push(press));
		fixture.componentInstance.meldPress.subscribe((press) => calls.push(press));
		fixture.componentInstance.gapPress.subscribe((press) => calls.push(press));
		fixture.componentInstance.linePress.subscribe((meld) => calls.push(`line ${meld}`));
		fixture.componentInstance.split.subscribe((split) => calls.push({ split }));
		fixture.componentInstance.newMeld.subscribe(() => calls.push("new"));
		await fixture.whenStable();
	}

	const TABLE = [["r07a", "r08a"], [], ["b11a", "k11a"]];
	const melds = () => [...element.querySelectorAll<HTMLElement>(".meld")];
	const newMeld = () => element.querySelector<HTMLButtonElement>(".new-meld");

	it("skips empty melds but keeps the index of the others", async () => {
		await render({
			table: TABLE,
			editable: true,
			selection: new Set(["r01a"]),
			problems: new Map([[2, "A meld needs 3 tiles."]]),
		});
		expect(melds().length).toBe(2);
		const problems = [...element.querySelectorAll(".item .problem")];
		expect(problems.map((one) => one.textContent)).toEqual(["", "A meld needs 3 tiles."]);
		melds()[1].querySelector<HTMLElement>('[data-tile="k11a"]')?.click();
		melds()[1].querySelector<HTMLElement>("app-tile-gap button")?.click();
		melds()[1].click();
		expect(calls).toEqual([
			{ id: "k11a", extend: false, end: "end" },
			{ meld: 2, index: 1 },
			{ meld: 2, end: "end" },
		]);
	});

	it("gives each meld its badge, its hint and its line", async () => {
		await render({
			table: TABLE,
			editable: true,
			badges: [null, null, { kind: "valid", label: "Valid meld" }],
			movable: new Set([2]),
			hinted: 2,
		});
		expect(melds()[0].querySelector("app-meld-badge, .line, app-tile-gap")).toBeNull();
		expect(melds()[0].classList).not.toContain("rq-hinted");
		expect(melds()[1].querySelector("app-meld-badge")).not.toBeNull();
		expect(melds()[1].classList).toContain("rq-hinted");
		melds()[1].querySelector<HTMLElement>(".line")?.click();
		const gap = melds()[1].querySelector<HTMLElement>("app-tile-gap button");
		for (const detail of [1, 2]) {
			gap?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail }));
		}
		expect(calls).toEqual([
			"line 2",
			{ id: "k11a", extend: false, end: "end" },
			{ split: { meld: 2, index: 1 } },
		]);
	});

	it("is a list of melds, numbered as they are shown", async () => {
		await render({ table: [["r07a", "r08a", "r09b"], [], ["b11a", "k11a"]], editable: true });
		const list = element.querySelector('[role="application"] > ul[role="list"]');
		expect([...(list?.children ?? [])].map((one) => one.tagName)).toEqual(["LI", "LI"]);
		const names = [...element.querySelectorAll(".meld ul")].map((one) =>
			one.getAttribute("aria-label"),
		);
		expect(names).toEqual([
			"Meld 1, run, red 7 to 9, valid",
			"Meld 2, not valid, blue 11, black 11",
		]);
		// The place for a new meld is no part of the list.
		expect(newMeld()?.closest('[role="application"]')).toBeNull();
		expect(newMeld()?.getAttribute("tabindex")).toBe("-1");
	});

	it("shows the melds that another player is building, without a word of what is wrong", async () => {
		await render({ table: TABLE, arranging: true, placing: new Set(["k11a"]) });
		const placing = [...element.querySelectorAll("rq-tile.state-placing")];
		expect(placing.map((one) => one.getAttribute("aria-label"))).toEqual(["black 11"]);
		const names = [...element.querySelectorAll(".meld ul")].map((one) =>
			one.getAttribute("aria-label"),
		);
		expect(names).toEqual(["Meld 1, red 7, red 8", "Meld 2, blue 11, black 11"]);
		expect(element.querySelector(".bad, app-meld-badge")).toBeNull();
		const problems = [...element.querySelectorAll(".problem")];
		expect(problems.map((one) => one.textContent)).toEqual(["", ""]);
	});

	it("is one stop for Tab, also when it isn't my turn", async () => {
		await render({ table: TABLE, editable: false });
		const stops = [...element.querySelectorAll("[tabindex='0']")];
		expect(stops.map((one) => one.getAttribute("aria-label"))).toEqual(["red 7"]);
	});

	it("has a place for a new meld", async () => {
		await render({ table: TABLE, editable: true, selection: new Set(["r01a"]) });
		expect(newMeld()?.classList).not.toContain("away");
		expect(newMeld()?.textContent.trim()).toBe("New meld");
		newMeld()?.click();
		expect(calls).toEqual(["new"]);
	});

	describe("the place for a new meld", () => {
		const dragged = signal<readonly TileId[]>([]);
		const carried = signal<readonly TileId[]>([]);

		beforeEach(async () => {
			dragged.set([]);
			carried.set([]);
			const register = () => () => undefined;
			const fake: Partial<DragService> = {
				dragged,
				carried,
				nudged: signal(null),
				target: signal(null),
				row: signal(null),
				registerTile: register,
				registerZone: register,
				registerScroller: register,
			};
			TestBed.configureTestingModule({
				providers: [{ provide: DragService, useValue: fake }],
			});
			await render({ table: TABLE, editable: true });
		});

		it("is away with nothing held or selected, but keeps its room", async () => {
			expect(newMeld()?.classList).toContain("away");
			const css = await readText("src/app/pages/game-page/game-table/game-table.css");
			const away = /^\.new-meld\.away \{([^}]*)\}/m.exec(css)?.[1];
			expect(away).toContain("visibility: hidden;");
			expect(away).not.toContain("display");
		});

		it.each([
			["dragged", dragged],
			["carried", carried],
		])("shows while tiles are %s", (_, tiles) => {
			tiles.set(["r01a"]);
			TestBed.tick();
			expect(newMeld()?.classList).not.toContain("away");
			tiles.set([]);
			TestBed.tick();
			expect(newMeld()?.classList).toContain("away");
		});
	});

	it("says what to do when it is empty", async () => {
		await render({ table: [[]], editable: true });
		expect(element.querySelector(".empty")?.textContent).toBe(
			"Drag tiles here to start a meld",
		);
		expect(newMeld()).not.toBeNull();
	});

	it("has no buttons when it isn't my turn", async () => {
		await render({ table: TABLE, editable: false, selection: new Set(["r01a"]) });
		expect(element.querySelector("button")).toBeNull();
		expect(element.querySelectorAll("rq-tile").length).toBe(4);
	});

	describe("the surface", () => {
		let css: string;

		beforeAll(async () => {
			css = await readText("src/app/pages/game-page/game-table/game-table.css");
		});

		it("has a light in the middle and a line at the top and the bottom", () => {
			const host = /^:host \{([^}]*)\}/m.exec(css)?.[1];
			expect(host).toContain("background-color: var(--table);");
			expect(host).toMatch(/radial-gradient\([^;]*var\(--table-light\), var\(--table\)/);
			expect(host?.match(/inset [^;,]*var\(--table-edge\)/g)?.length).toBe(2);
		});

		it("holds the first row a third of the way down, until the melds need the room", () => {
			expect(css).toMatch(/^:host::before \{\s*content: "";\s*flex: 0 1 33\.333%;/m);
			expect(css).toMatch(/^\.melds \{[^}]*\sflex: none;/m);
			expect(css).toMatch(/^\.empty \{[^}]*\sflex: none;/m);
		});

		it("has the melds in the middle of a column", () => {
			const melds = /^\.melds \{([^}]*)\}/m.exec(css)?.[1];
			expect(melds).toContain("justify-content: center;");
			expect(melds).toContain("align-self: center;");
			expect(melds).toContain("max-width: var(--table-max);");
		});
	});
});
