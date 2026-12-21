import { TestBed } from "@angular/core/testing";
import { readText } from "../../../shared/testing/files";
import { TileDrift } from "./tile-drift";

const CSS = "src/app/pages/welcome-page/tile-drift/tile-drift.css";

describe("TileDrift", () => {
	it("shows a few tiles, hidden from screen readers and the keyboard", async () => {
		const fixture = TestBed.createComponent(TileDrift);
		await fixture.whenStable();
		const element = fixture.nativeElement as HTMLElement;
		expect(element.getAttribute("aria-hidden")).toBe("true");
		expect(element.querySelectorAll("rq-tile").length).toBe(7);
		expect(element.querySelector("a, button, input, select, textarea, [tabindex]")).toBeNull();
	});

	it("never takes input", async () => {
		expect(await readText(CSS)).toMatch(/:host\s*\{[^}]*pointer-events: none;/);
	});

	it("stops under reduced motion", async () => {
		expect(await readText(CSS)).toMatch(
			/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.drifter\s*\{\s*animation: none;/,
		);
	});
});
