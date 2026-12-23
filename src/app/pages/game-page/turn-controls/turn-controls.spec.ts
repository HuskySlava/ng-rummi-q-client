import { TestBed } from "@angular/core/testing";
import { readText } from "../../../shared/testing/files";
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
		fixture.componentInstance.fix.subscribe(() => calls.push("fix"));
		await fixture.whenStable();
	}

	const DRAW: MainAction = { kind: "draw", blocked: false, toFix: 0, reason: null };
	const END: MainAction = { kind: "end", blocked: false, toFix: 0, reason: null };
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
		await render({ ...END, blocked: true, reason: "Your first meld needs 30 points." });
		expect(main()?.getAttribute("aria-disabled")).toBe("true");
		const reason = element.querySelector(`#${main()?.getAttribute("aria-describedby")}`);
		expect(reason?.textContent?.trim()).toBe("Your first meld needs 30 points.");
		expect(reason?.querySelector("button")).toBeNull();
		// It can still be pressed, so that the parent can say it.
		expect(main()?.disabled).toBe(false);
		main()?.click();
		expect(calls).toEqual(["end"]);
	});

	it.each([
		[1, "1 meld to fix"],
		[3, "3 melds to fix"],
	])("counts %i wrong melds in a line that leads to them", async (toFix, words) => {
		await render({ ...END, blocked: true, toFix });
		const reason = element.querySelector(`#${main()?.getAttribute("aria-describedby")}`);
		expect(reason?.textContent?.trim()).toBe(words);
		expect(button(words).classList).not.toContain("btn-accent");
		button(words).click();
		expect(calls).toEqual(["fix"]);
	});

	it("keeps the height of that line when it is empty", async () => {
		const css = await readText("src/app/pages/game-page/turn-controls/turn-controls.css");
		for (const name of ["reason", "fix"]) {
			expect(css).toMatch(
				new RegExp(String.raw`^\.${name} \{[^}]*min-height: var\(--space-24\);`, "m"),
			);
		}
	});

	it("can't be pressed while a draw is on its way", async () => {
		await render({ ...DRAW, blocked: true });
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

	describe("in a game without hints", () => {
		it("has no Hint button, and the others still work", async () => {
			await render(END, { canUndo: true, hints: false });
			expect(button("Hint")).toBeUndefined();
			expect(element.querySelectorAll(".tool").length).toBe(2);
			button("Undo").click();
			button("Sort").click();
			expect(calls).toEqual(["undo", "sort"]);
		});

		it("lets the two others share the row, without a hole", async () => {
			await render(DRAW);
			expect(element.querySelector(".buttons")?.classList).not.toContain("no-hint");
			await render(DRAW, { hints: false });
			expect(element.querySelector(".buttons")?.classList).toContain("no-hint");
			const css = await readText("src/app/pages/game-page/turn-controls/turn-controls.css");
			expect(css).toMatch(
				/^\.buttons\.no-hint \{\s*grid-template-columns: repeat\(2, 1fr\);/m,
			);
			expect(css).toMatch(
				/^:host-context\(\.buttons-below\) \.buttons\.no-hint \{\s*grid-template-columns: 1fr repeat\(2, auto\);/m,
			);
		});
	});

	it("locks sort and hint without a connection", async () => {
		await render(DRAW, { locked: true });
		expect(button("Sort").disabled).toBe(true);
		expect(button("Hint").disabled).toBe(true);
	});

	describe("on an upright phone, where only the icons show", () => {
		const CSS = "src/app/pages/game-page/turn-controls/turn-controls.css";
		const BELOW = String.raw`^:host-context\(\.buttons-below\)`;

		it("has buttons with names for a screen reader", async () => {
			await render(END, { canUndo: true });
			const tools = [...element.querySelectorAll(".tool")];
			const names = tools.map(
				(one) => one.getAttribute("aria-label") ?? one.textContent?.trim(),
			);
			expect(names).toEqual(["Undo", "Sort by colour", "Hint"]);
			// The word is hidden from the eye only, or "Undo" and "Hint" would have no name.
			const label = new RegExp(String.raw`${BELOW} \.tool-label \{([^}]*)\}`, "m");
			const hidden = label.exec(await readText(CSS))?.[1];
			expect(hidden).toContain("clip-path: inset(50%);");
			expect(hidden).not.toMatch(/display|visibility/);
		});

		it("has buttons of at least 44 px", async () => {
			await render(END);
			for (const one of element.querySelectorAll(".tool")) {
				expect(one.classList).toContain("btn");
			}
			const button = /^\.btn \{([^}]*)\}/m.exec(await readText("src/styles/_controls.css"));
			expect(button?.[1]).toContain("min-width: var(--touch);");
			expect(button?.[1]).toContain("min-height: var(--touch);");
			expect(await readText("src/styles/_tokens.css")).toContain("--touch: 44px;");
			const own = [...(await readText(CSS)).matchAll(/\.tool \{([^}]*)\}/g)];
			expect(own.length).toBeGreaterThan(0);
			for (const [, rules] of own) {
				expect(rules).not.toMatch(/width|height|scale/);
			}
		});

		it("has the buttons right below the rack, and the lines under them", async () => {
			const css = await readText(CSS);
			expect(css).toMatch(
				new RegExp(String.raw`${BELOW} \{\s*display: flex;\s*flex-wrap: wrap;`, "m"),
			);
			const buttons = new RegExp(String.raw`${BELOW} \.buttons \{([^}]*)\}`, "m").exec(css);
			expect(buttons?.[1]).toContain("flex: 1 0 100%;");
			expect(buttons?.[1]).toContain("order: -1;");
			// An empty meter takes no room beside the reason.
			await render(END);
			expect(meter()?.classList).toContain("no-value");
			await render(END, { firstMeld: 0 });
			expect(meter()?.classList).not.toContain("no-value");
			expect(css).toMatch(
				new RegExp(String.raw`${BELOW} \.no-value \{\s*display: none;`, "m"),
			);
		});
	});

	it("says that the next press plays the hint, while there is one", async () => {
		await render(DRAW);
		expect(button("Hint").hasAttribute("aria-label")).toBe(false);
		await render(DRAW, { hintPlayable: true });
		expect(button("Hint").getAttribute("aria-label")).toBe("Play the hint");
		button("Hint").click();
		expect(calls).toEqual(["hint"]);
	});
});
