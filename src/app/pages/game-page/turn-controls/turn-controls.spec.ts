import { TestBed } from "@angular/core/testing";
import type { MainAction } from "../game-view";
import { TurnControls } from "./turn-controls";

describe("TurnControls", () => {
	let element: HTMLElement;
	let calls: string[];

	async function render(action: MainAction, inputs: Record<string, unknown> = {}): Promise<void> {
		const fixture = TestBed.createComponent(TurnControls);
		element = fixture.nativeElement as HTMLElement;
		fixture.componentRef.setInput("action", action);
		for (const [name, value] of Object.entries(inputs)) {
			fixture.componentRef.setInput(name, value);
		}
		calls = [];
		fixture.componentInstance.draw.subscribe(() => calls.push("draw"));
		fixture.componentInstance.endTurn.subscribe(() => calls.push("end"));
		fixture.componentInstance.undo.subscribe(() => calls.push("undo"));
		fixture.componentInstance.sort.subscribe(() => calls.push("sort"));
		fixture.componentInstance.hint.subscribe(() => calls.push("hint"));
		await fixture.whenStable();
	}

	const DRAW: MainAction = { kind: "draw", blocked: false, reason: null };
	const END: MainAction = { kind: "end", blocked: false, reason: null };
	const WAITING: MainAction = { kind: "waiting", name: "Ada" };

	const main = () => element.querySelector<HTMLButtonElement>(".btn-accent");
	const meter = () => element.querySelector(".meter");
	const button = (label: string) =>
		[...element.querySelectorAll("button")].find((one) => one.textContent?.trim() === label)!;

	it("draws", async () => {
		await render(DRAW);
		expect(main()?.textContent?.trim()).toBe("Draw");
		main()?.click();
		expect(calls).toEqual(["draw"]);
	});

	it("ends the turn", async () => {
		await render(END);
		expect(main()?.textContent?.trim()).toBe("End turn");
		main()?.click();
		expect(calls).toEqual(["end"]);
	});

	it("says why it can't", async () => {
		await render({ kind: "end", blocked: true, reason: "A meld needs 3 tiles." });
		expect(main()?.getAttribute("aria-disabled")).toBe("true");
		const reason = element.querySelector(`#${main()?.getAttribute("aria-describedby")}`);
		expect(reason?.textContent).toBe("A meld needs 3 tiles.");
		// It can still be pressed, so that the parent can show which meld it is.
		expect(main()?.disabled).toBe(false);
		main()?.click();
		expect(calls).toEqual(["end"]);
	});

	it("can't be pressed while a draw is on its way", async () => {
		await render({ kind: "draw", blocked: true, reason: null });
		expect(main()?.disabled).toBe(true);
		expect(main()?.hasAttribute("aria-disabled")).toBe(false);
		main()?.click();
		expect(calls).toEqual([]);
	});

	it("says whom I wait for, instead of the main button", async () => {
		await render(WAITING);
		expect(main()).toBeNull();
		expect(element.querySelector(".waiting")?.textContent).toBe("Waiting for Ada");
		expect(button("Undo").disabled).toBe(true);
		expect(button("Sort").disabled).toBe(false);
	});

	it.each([
		[0, false],
		[18, false],
		[30, true],
		[41, true],
	])("shows a first meld of %i", async (value, good) => {
		await render(END, { firstMeld: value });
		expect(meter()?.textContent?.trim()).toBe(`First meld: ${value} of 30`);
		expect(meter()?.classList.contains("good")).toBe(good);
	});

	it("shows no meter without a value", async () => {
		await render(END);
		expect(meter()?.textContent?.trim()).toBe("");
	});

	it.each([
		["color", "Sort by colour"],
		["number", "Sort by number"],
		["sets", "Sort into sets"],
	])("undoes and sorts, and says how: %s", async (sortBy, label) => {
		await render(END, { canUndo: true, sortBy });
		button("Undo").click();
		button("Sort").click();
		expect(calls).toEqual(["undo", "sort"]);
		expect(button("Sort").getAttribute("aria-label")).toBe(label);
	});

	it("gives a hint, but only on my turn", async () => {
		await render(DRAW);
		button("Hint").click();
		expect(calls).toEqual(["hint"]);
		expect(button("Hint").classList).not.toContain("btn-accent");
		await render(WAITING);
		expect(button("Hint").disabled).toBe(true);
	});

	it("shows that a hint was too recent, without losing the focus", async () => {
		await render(DRAW, { hintCooling: true });
		expect(button("Hint").getAttribute("aria-disabled")).toBe("true");
		expect(button("Hint").disabled).toBe(false);
	});

	it("has a ring around the main button for the time, only on my turn", async () => {
		const ring = () => element.querySelector("rq-timer-ring");
		await render(DRAW, { time: { fraction: 0.75, secondsLeft: 45, urgent: false } });
		expect(ring()?.parentElement).toBe(main()?.parentElement);
		expect(ring()?.classList).toContain("button");
		expect(ring()?.classList).not.toContain("bad");
		expect(ring()?.querySelector(".left")?.getAttribute("stroke-dashoffset")).toBe("0.25");
		await render(END, { time: { fraction: 0.1, secondsLeft: 6, urgent: true } });
		expect(ring()?.classList).toContain("bad");
		await render(WAITING, { time: { fraction: 0.1, secondsLeft: 6, urgent: true } });
		expect(ring()).toBeNull();
		await render(DRAW);
		expect(ring()).toBeNull();
	});

	it("locks sort and hint without a connection", async () => {
		await render(DRAW, { locked: true });
		expect(button("Sort").disabled).toBe(true);
		expect(button("Hint").disabled).toBe(true);
	});

	it("shows a message instead of the reason", async () => {
		const action: MainAction = { kind: "end", blocked: true, reason: "A meld needs 3 tiles." };
		await render(action, { message: "No move found. Draw a tile." });
		const reason = element.querySelector("#turn-reason");
		expect(reason?.textContent).toBe("No move found. Draw a tile.");
	});
});
