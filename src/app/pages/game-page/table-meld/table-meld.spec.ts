import { ComponentFixture, TestBed } from "@angular/core/testing";
import { TableMeld } from "./table-meld";

describe("TableMeld", () => {
	let fixture: ComponentFixture<TableMeld>;
	let element: HTMLElement;
	let calls: unknown[];

	async function render(inputs: Record<string, unknown> = {}): Promise<void> {
		fixture = TestBed.createComponent(TableMeld);
		element = fixture.nativeElement as HTMLElement;
		const all = { tiles: ["r07a", "r08a", "r09b"], index: 1, editable: true, ...inputs };
		for (const [name, value] of Object.entries(all)) {
			fixture.componentRef.setInput(name, value);
		}
		calls = [];
		fixture.componentInstance.tilePress.subscribe((press) => calls.push(press));
		fixture.componentInstance.meldPress.subscribe((end) => calls.push(end));
		fixture.componentInstance.gapPress.subscribe((index) => calls.push(index));
		await fixture.whenStable();
	}

	const meld = () => element.querySelector<HTMLElement>(".meld")!;
	const names = () =>
		[...element.querySelectorAll("button")].map((one) => one.getAttribute("aria-label"));
	const button = (name: string) =>
		element.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;

	function click(target: HTMLElement, clientX: number, shiftKey = false): void {
		vi.spyOn(target, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 40, 50));
		target.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1, clientX, shiftKey }));
	}

	it("shows the tiles, without gaps while nothing is selected", async () => {
		await render();
		expect(names()).toEqual(["red 7", "red 8", "red 9"]);
		expect(meld().getAttribute("aria-label")).toBe("Meld 2");
		expect(meld().getAttribute("aria-describedby")).toBeNull();
	});

	it("has a gap between two tiles while something is selected", async () => {
		await render({ selection: new Set(["r01a"]) });
		expect(names()).toEqual([
			"red 7",
			"Insert between red 7 and red 8",
			"red 8",
			"Insert between red 8 and red 9",
			"red 9",
		]);
		button("Insert between red 8 and red 9").click();
		expect(calls).toEqual([2]);
	});

	it("gives a shift-click on a gap to the tile below", async () => {
		await render({ selection: new Set(["r01a"]) });
		click(button("Insert between red 8 and red 9"), 5, true);
		click(button("Insert between red 8 and red 9"), 35, true);
		expect(calls).toEqual([
			{ id: "r08a", extend: true, end: "end" },
			{ id: "r09b", extend: true, end: "end" },
		]);
	});

	it("tells the nearer end for each tile, and the half for the middle one", async () => {
		await render();
		click(button("red 7"), 35);
		click(button("red 8"), 5);
		click(button("red 8"), 35);
		click(button("red 9"), 5);
		expect(calls).toEqual([
			{ id: "r07a", extend: false, end: "start" },
			{ id: "r08a", extend: false, end: "start" },
			{ id: "r08a", extend: false, end: "end" },
			{ id: "r09b", extend: false, end: "end" },
		]);
	});

	it("tells the nearer end for a click beside the tiles", async () => {
		await render();
		click(meld(), 5);
		click(meld(), 35);
		expect(calls).toEqual(["start", "end"]);
	});

	it("shows selected and played tiles", async () => {
		await render({ selection: new Set(["r08a"]), played: new Set(["r08a", "r09b"]) });
		const states = [...element.querySelectorAll("rq-tile")].map(
			(tile) => /state-(\w+)/.exec(tile.className)?.[1],
		);
		expect(states).toEqual(["rest", "selected", "played"]);
	});

	it("says what is wrong", async () => {
		await render({ problem: "A run is one colour." });
		const id = meld().getAttribute("aria-describedby");
		expect(element.querySelector(`#${id}`)?.textContent).toBe("A run is one colour.");
		expect(meld().classList).toContain("bad");
	});

	it("only shows its tiles when I can't change it", async () => {
		await render({ editable: false, selection: new Set(["r01a"]) });
		expect(names()).toEqual([]);
		expect(element.querySelectorAll("rq-tile").length).toBe(3);
		click(meld(), 5);
		expect(calls).toEqual([]);
	});
});
