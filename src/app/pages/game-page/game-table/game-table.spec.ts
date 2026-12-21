import { TestBed } from "@angular/core/testing";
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
		expect(melds()[0].querySelector(".problem")).toBeNull();
		expect(melds()[1].querySelector(".problem")?.textContent).toBe("A meld needs 3 tiles.");
		melds()[1].querySelector<HTMLElement>('[data-tile="k11a"]')?.click();
		melds()[1].querySelector<HTMLElement>("app-tile-gap button")?.click();
		melds()[1].click();
		expect(calls).toEqual([
			{ id: "k11a", extend: false, end: "end" },
			{ meld: 2, index: 1 },
			{ meld: 2, end: "end" },
		]);
	});

	it("has a place for a new meld", async () => {
		await render({ table: TABLE, editable: true });
		expect(newMeld()?.textContent).toBe("New meld");
		newMeld()?.click();
		expect(calls).toEqual(["new"]);
	});

	it("says what to do when it is empty", async () => {
		await render({ table: [[]], editable: true });
		expect(element.querySelector(".empty")?.textContent).toBe("Drag tiles here to start a meld");
		expect(newMeld()).not.toBeNull();
	});

	it("has no buttons when it isn't my turn", async () => {
		await render({ table: TABLE, editable: false, selection: new Set(["r01a"]) });
		expect(element.querySelector("button")).toBeNull();
		expect(element.querySelectorAll("rq-tile").length).toBe(4);
	});
});
