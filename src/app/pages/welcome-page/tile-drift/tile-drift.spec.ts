import { TestBed } from "@angular/core/testing";
import { readText } from "../../../shared/testing/files";
import { DRIFTERS, TileDrift } from "./tile-drift";

const CSS = "src/app/pages/welcome-page/tile-drift/tile-drift.css";

describe("TileDrift", () => {
	async function render(): Promise<HTMLElement> {
		const fixture = TestBed.createComponent(TileDrift);
		await fixture.whenStable();
		return fixture.nativeElement as HTMLElement;
	}

	it("shows a few tiles, hidden from screen readers and the keyboard", async () => {
		const element = await render();
		expect(element.getAttribute("aria-hidden")).toBe("true");
		expect(element.querySelectorAll("rq-tile").length).toBe(7);
		expect(element.querySelector("a, button, input, select, textarea, [tabindex]")).toBeNull();
	});

	it("never takes input", async () => {
		expect(await readText(CSS)).toMatch(/:host\s*\{[^}]*pointer-events: none;/);
	});

	it("stops under reduced motion", async () => {
		const css = await readText(CSS);
		expect(css).toMatch(
			/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.drifter\s*\{\s*animation: none;/,
		);
		expect(css).toMatch(
			/:host-context\(\[data-motion="reduced"\]\) \.drifter\s*\{\s*animation: none;/,
		);
	});

	it("puts each tile in the lane of its side, with its place and its way", async () => {
		const element = await render();
		for (const side of ["left", "right"]) {
			const drifters = DRIFTERS.filter((one) => one.side === side);
			const spans = [...element.querySelectorAll<HTMLElement>(`.lane.${side} > .drifter`)];
			const values = (name: string) => spans.map((one) => one.style.getPropertyValue(name));
			expect(spans.length).toBeGreaterThan(2);
			expect(values("--across")).toEqual(drifters.map((one) => `${one.across}`));
			expect(values("--top")).toEqual(drifters.map((one) => `${one.top}%`));
			expect(values("--turn")).toEqual(drifters.map((one) => `${one.turn}deg`));
			expect(values("--down")).toEqual(drifters.map((one) => `${one.down}`));
			expect(values("--pace")).toEqual(drifters.map((one) => `${one.pace}`));
		}
	});

	describe("keeps out of the column with the logo and the card", () => {
		const COLUMN = 420;
		const MARGIN = 24;
		const SLOT = 96;
		const DRIFT = 48;

		it.each([768, 1024, 1440, 1920])("on a screen of %i px", (screen) => {
			const lane = (screen - COLUMN) / 2 - MARGIN;
			const column = { from: (screen - COLUMN) / 2, to: (screen + COLUMN) / 2 };
			for (const { across, side, tile } of DRIFTERS) {
				const laneFrom = side === "left" ? 0 : screen - lane;
				// The whole way of the slot, from the left end to the right one.
				const from = laneFrom + across * (lane - SLOT - DRIFT);
				const to = from + SLOT + DRIFT;
				expect(from, tile).toBeGreaterThanOrEqual(laneFrom);
				expect(to, tile).toBeLessThanOrEqual(laneFrom + lane);
				if (side === "left") {
					expect(column.from - to, tile).toBeGreaterThanOrEqual(MARGIN);
				} else {
					expect(from - column.to, tile).toBeGreaterThanOrEqual(MARGIN);
				}
			}
		});

		it("has a slot that a tile fits in however it is turned", () => {
			expect(Math.hypot(56, (56 * 4) / 3)).toBeLessThan(SLOT);
		});

		it("has the same numbers in the styles", async () => {
			const css = await readText(CSS);
			const tokens = await readText("src/styles/_tokens.css");
			expect(tokens).toContain(`--width-column: ${COLUMN}px;`);
			expect(tokens).toContain(`--space-24: ${MARGIN}px;`);
			expect(tokens).toContain(`--space-48: ${DRIFT}px;`);
			expect(tokens).toContain("--tile-w-l: 56px;");
			const lane = /^\.lane \{([^}]*)\}/m.exec(css)?.[1];
			expect(lane).toContain(
				"width: calc((100% - var(--width-column)) / 2 - var(--space-24));",
			);
			expect(lane).toContain("overflow: hidden;");
			const drifter = /^\.drifter \{([^}]*)\}/m.exec(css)?.[1];
			expect(drifter).toContain("width: calc(var(--space-48) * 2);");
			expect(drifter).toContain("height: calc(var(--space-48) * 2);");
			expect(drifter).toContain("left: calc(var(--across) * (100% - var(--space-48) * 3));");
			expect(css).toMatch(
				/@keyframes drift \{\s*to \{\s*transform: translate\(var\(--space-48\),/,
			);
			// The column of the page is as wide, and in the middle.
			const page = await readText("src/app/pages/welcome-page/welcome-page.css");
			expect(page).toMatch(/^\.column \{[^}]*max-width: var\(--width-column\);/m);
			expect(page).toMatch(/^:host \{[^}]*place-items: center;/m);
		});

		it("isn't there where a lane has no room for a tile", async () => {
			expect(await readText(CSS)).toMatch(
				/@media \(max-width: 767\.98px\), \(max-height: 500px\) \{\s*:host \{\s*display: none;/,
			);
		});
	});
});
