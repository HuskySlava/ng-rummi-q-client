import { ComponentFixture, TestBed } from "@angular/core/testing";
import { readText } from "../../testing/files";
import { Tile, TileSize, TileState } from "./tile";

type Inputs = { tile?: string; state?: TileState; faceDown?: boolean; size?: TileSize };

const STATES: TileState[] = ["rest", "selected", "invalid", "played"];
const SIZES: TileSize[] = ["s", "m", "l"];

describe("Tile", () => {
	let fixture: ComponentFixture<Tile>;

	async function render(inputs: Inputs): Promise<HTMLElement> {
		fixture = TestBed.createComponent(Tile);
		return update(inputs);
	}

	async function update(inputs: Inputs): Promise<HTMLElement> {
		for (const [name, value] of Object.entries(inputs)) {
			fixture.componentRef.setInput(name, value);
		}
		await fixture.whenStable();
		return fixture.nativeElement as HTMLElement;
	}

	const classesWith = (element: HTMLElement, prefix: string) =>
		[...element.classList].filter((name) => name.startsWith(prefix));

	it.each([
		["r07a", "red 7", "7", "circle", "color-red"],
		["b01b", "blue 1", "1", "square", "color-blue"],
		["k13b", "black 13", "13", "triangle", "color-black"],
		["p10a", "purple 10", "10", "diamond", "color-purple"],
		["j1", "joker", "", "star", "color-joker"],
		["j2", "joker", "", "star", "color-joker"],
	])("draws %s as %s", async (tile, label, text, mark, color) => {
		const element = await render({ tile });
		expect(element.getAttribute("role")).toBe("img");
		expect(element.getAttribute("aria-label")).toBe(label);
		expect(element.textContent?.trim()).toBe(text);
		expect(classesWith(element, "color-")).toEqual([color]);

		const marks = [...element.querySelectorAll("svg")];
		expect(marks.map((svg) => svg.getAttribute("data-mark"))).toEqual([mark]);
		expect(marks[0].getAttribute("aria-hidden")).toBe("true");
		expect(marks[0].querySelector("path")?.getAttribute("d")).toBeTruthy();
	});

	it("gives the joker's star eight points", async () => {
		const element = await render({ tile: "j1" });
		const path = element.querySelector("path")?.getAttribute("d") ?? "";
		const distances = [...path.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(([, x, y]) =>
			Math.hypot(Number(x) - 8, Number(y) - 8),
		);
		expect(distances.length).toBe(16);
		expect(distances.filter((distance) => distance > 7.9).length).toBe(8);
	});

	it.each(STATES)("has only its own class in the state %s", async (state) => {
		const element = await render({ tile: "r07a", state });
		expect(classesWith(element, "state-")).toEqual([`state-${state}`]);
	});

	it("rises and glows for a hint, and only glows with reduced motion", async () => {
		const element = await render({ tile: "r07a", state: "selected" });
		expect(element.classList).not.toContain("hinted");
		fixture.componentRef.setInput("hinted", true);
		await fixture.whenStable();
		expect(element.classList).toContain("hinted");
		expect(element.classList).toContain("state-selected");
		expect(await readText("src/styles/_turn.css")).toMatch(
			/\[data-motion="reduced"\] rq-tile\.hinted \{\s*translate: none;/,
		);
	});

	it("rests unless told otherwise", async () => {
		expect(classesWith(await render({ tile: "r07a" }), "state-")).toEqual(["state-rest"]);
	});

	it.each(SIZES)("has a class for the size %s", async (size) => {
		const element = await render({ tile: "r07a", size });
		expect(classesWith(element, "size-")).toEqual([`size-${size}`]);
	});

	it("has no size class without a size, so it inherits the width", async () => {
		expect(classesWith(await render({ tile: "r07a" }), "size-")).toEqual([]);
	});

	function expectHidden(element: HTMLElement): void {
		expect(element.getAttribute("aria-label")).toBe("hidden tile");
		expect(element.classList.contains("face-down")).toBe(true);
		expect(element.textContent?.trim()).toBe("");
		expect(element.querySelector("svg")).toBeNull();
		for (const one of [element, ...element.querySelectorAll("*")]) {
			// The classes are among them.
			for (const { name, value } of one.attributes) {
				expect(`${name}=${value}`).not.toMatch(/color-|r07a|red/);
			}
		}
	}

	it("keeps a face-down tile out of the DOM", async () => {
		expectHidden(await render({ tile: "r07a", faceDown: true }));
	});

	it("removes everything when it is turned face down", async () => {
		const element = await render({ tile: "r07a" });
		expect(element.textContent?.trim()).toBe("7");
		expectHidden(await update({ faceDown: true }));
	});

	it("needs no id when it is face down", async () => {
		expectHidden(await render({ faceDown: true }));
	});

	it("throws on a bad id when it is face up", () => {
		const bad = TestBed.createComponent(Tile);
		bad.componentRef.setInput("tile", "r14a");
		expect(() => bad.detectChanges()).toThrow("r14a");
	});
});
