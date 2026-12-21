import { TestBed } from "@angular/core/testing";
import { routes } from "../../app.routes";
import { DevTilesPage } from "./dev-tiles-page";

describe("DevTilesPage", () => {
	let page: HTMLElement;

	// The page is heavy, so it is rendered once and the tests read a copy.
	beforeAll(async () => {
		const fixture = TestBed.createComponent(DevTilesPage);
		await fixture.whenStable();
		page = (fixture.nativeElement as HTMLElement).cloneNode(true) as HTMLElement;
		fixture.destroy();
	});

	it("shows all 106 tiles in every theme, size and state", () => {
		const seen = new Set<string>();
		for (const theme of ["light", "dark"]) {
			const sheets = [...page.querySelectorAll(`[data-theme="${theme}"] .sheet`)];
			expect(sheets.length).toBe(12);
			for (const sheet of sheets) {
				const tiles = [...sheet.querySelectorAll("rq-tile")];
				expect(tiles.length).toBe(106);
				const looks = new Set(
					tiles.map((tile) => tile.className.replace(/color-\w+/, "").trim()),
				);
				expect(looks.size).toBe(1);
				seen.add(`${theme} ${[...looks][0]}`);
			}
		}
		expect(seen.size).toBe(24);
	});

	it("shows face-down tiles and stacks in both themes", () => {
		for (const extras of page.querySelectorAll(".extras")) {
			expect(extras.querySelectorAll(".row > rq-tile.face-down").length).toBe(3);
			expect(extras.querySelectorAll("rq-tile-stack").length).toBe(4);
		}
		expect(page.querySelectorAll(".extras").length).toBe(2);
	});

	it("is loaded only when its route is opened", async () => {
		const route = routes.find(({ path }) => path === "dev/tiles");
		expect(route?.component).toBeUndefined();
		expect(await route?.loadComponent?.()).toBe(DevTilesPage);
	});
});
