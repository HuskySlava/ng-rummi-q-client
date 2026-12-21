import { TestBed } from "@angular/core/testing";
import { TileStack } from "./tile-stack";

describe("TileStack", () => {
	it.each([
		{ count: 0, tiles: 0, label: "0 hidden tiles" },
		{ count: 1, tiles: 1, label: "1 hidden tile" },
		{ count: 2, tiles: 2, label: "2 hidden tiles" },
		{ count: 14, tiles: 3, label: "14 hidden tiles" },
	])("shows $count as a fan of $tiles", async ({ count, tiles, label }) => {
		const fixture = TestBed.createComponent(TileStack);
		fixture.componentRef.setInput("count", count);
		await fixture.whenStable();
		const element = fixture.nativeElement as HTMLElement;

		expect(element.getAttribute("role")).toBe("img");
		expect(element.getAttribute("aria-label")).toBe(label);
		expect(element.textContent?.trim()).toBe(String(count));
		expect(element.querySelector(".fan")?.getAttribute("aria-hidden")).toBe("true");
		expect(element.querySelectorAll("rq-tile").length).toBe(tiles);
		expect(element.querySelectorAll("rq-tile.face-down").length).toBe(tiles);
	});
});
