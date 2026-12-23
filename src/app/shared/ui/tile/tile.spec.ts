import { ComponentFixture, TestBed } from "@angular/core/testing";
import { readText } from "../../testing/files";
import { readTokens } from "../../testing/tokens";
import { Tile, TileSize, TileState } from "./tile";

type Inputs = { tile?: string; state?: TileState; faceDown?: boolean; size?: TileSize };

const STATES: TileState[] = ["rest", "selected", "invalid", "played", "placing"];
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
		["p10a", "orange 10", "10", "diamond", "color-orange"],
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

	it("keeps the glow of a played tile, instead of fading it out", async () => {
		const css = await readText("src/app/shared/ui/tile/tile.css");
		const glow = /:host\(\.state-played\)::before[^{]*\{([^}]*)\}/.exec(css)?.[1];
		expect(glow).toContain("opacity: 0.7;");
		expect(glow).toContain("animation: glow-in var(--t-fade) var(--ease);");
		expect(css).toMatch(/@keyframes glow-in \{\s*from \{\s*opacity: 0;\s*\}\s*\}/);
	});

	it("lifts a tile that isn't final, with a soft outline", async () => {
		const css = await readText("src/app/shared/ui/tile/tile.css");
		const outline = /^:host\(\.state-placing\)::before \{([^}]*)\}/m.exec(css)?.[1];
		expect(outline).toContain("box-shadow: 0 0 0 calc(var(--unit) * 2) var(--accent);");
		const lifted = css.indexOf(":host(.state-placing),\n:host(.hinted) {");
		// After the hover, or the pointer would let it sink.
		expect(lifted).toBeGreaterThan(css.indexOf(":host(:hover) {"));
		expect(css.slice(lifted).split("}")[0]).toContain("translate: 0 calc(var(--unit) * -4);");
		// A copy in the air has the place of the lifted tile already.
		expect(await readText("src/styles/_motion.css")).toMatch(
			/\.rq-flight rq-tile\.state-placing \{\s*translate: none;/,
		);
		expect(await readText("src/styles/_turn.css")).toContain(
			'[data-motion="reduced"] rq-tile.state-placing,',
		);
		expect(await readText("src/styles/_a11y.css")).toMatch(
			/rq-tile\.state-placing \.face\[class\] \{\s*outline: var\(--ring-w\) solid Highlight;/,
		);
	});

	it("rests unless told otherwise", async () => {
		expect(classesWith(await render({ tile: "r07a" }), "state-")).toEqual(["state-rest"]);
	});

	it.each(SIZES)("has a class for the size %s", async (size) => {
		const element = await render({ tile: "r07a", size });
		expect(classesWith(element, "size-")).toEqual([`size-${size}`]);
	});

	// jsdom has no layout, so the sizes are worked out from the styles.
	it.each<[TileSize, number]>([
		["s", 7.92],
		["m", 9.68],
		["l", 12.32],
	])("has a mark of 22%% of the width at the size %s: %d px", async (size, expected) => {
		const css = await readText("src/app/shared/ui/tile/tile.css");
		const find = (pattern: RegExp) => pattern.exec(css) ?? expect.fail(`No ${pattern}`);
		const rule = (start: RegExp) => css.slice(find(start).index).split("}")[0];
		const share = (text: string, property: string) => {
			const value = new RegExp(`\\s${property}: calc\\(var\\(--tile-w\\) \\* ([\\d.]+)\\);`);
			return Number(value.exec(text)?.[1]);
		};

		const sizeRule = new RegExp(`\\.size-${size}\\) \\{\\s*--tile-w: var\\((--[\\w-]+)\\)`);
		const token = find(sizeRule)[1];
		const width = parseFloat((await readTokens(":root")).get(token) ?? "");
		const mark = rule(/^\.mark \{/m);
		expect(width * share(mark, "width")).toBeCloseTo(expected);
		expect(width * share(mark, "height")).toBeCloseTo(expected);

		const number = rule(/^\.number \{/m);
		expect(share(number, "font-size")).toBe(0.52);
		expect(number).toContain("line-height: 1;");

		// Both fit in their row. The border is one of the 44 parts of the width, on each side.
		const [, upper, lower] = find(/grid-template-rows: (\d+)fr (\d+)fr;/).map(Number);
		const inside = (width * 4) / 3 - (width / 44) * 2;
		expect(width * 0.52).toBeLessThan((inside * upper) / (upper + lower));
		expect(expected).toBeLessThan((inside * lower) / (upper + lower));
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
