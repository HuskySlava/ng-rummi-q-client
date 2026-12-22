import { TestBed } from "@angular/core/testing";
import { provideRouter, TitleStrategy } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { routes } from "./app.routes";
import { needsPlayer } from "./pages/lobby-page/lobby.guard";
import { RoomShell } from "./pages/room-shell/room-shell";
import { WelcomePage } from "./pages/welcome-page/welcome-page";
import { PageTitle } from "./shared/a11y/page-title";

describe("routes", () => {
	const shell = routes.find((route) => route.children);

	it("loads only the first screen at once", () => {
		const all = routes.flatMap((route) => [route, ...(route.children ?? [])]);
		const eager = all.filter((route) => !route.loadComponent);
		expect(eager.map((route) => [route.path, route.component])).toEqual([["", WelcomePage]]);
		expect(all.filter((route) => route.component).length).toBe(1);
	});

	it("shows the first screen only at the empty address", () => {
		expect(routes[0].pathMatch).toBe("full");
	});

	it.each([
		["/how", "How to play · Rummi Q", "app-how-page"],
		["/nowhere", "Page not found · Rummi Q", "app-not-found-page"],
		["/lobby", "Page not found · Rummi Q", "app-not-found-page"],
		["/a/b/c", "Page not found · Rummi Q", "app-not-found-page"],
	])("opens %s", async (url, title, page) => {
		TestBed.configureTestingModule({
			providers: [provideRouter(routes), { provide: TitleStrategy, useExisting: PageTitle }],
		});
		const harness = await RouterTestingHarness.create(url);
		expect((harness.fixture.nativeElement as HTMLElement).querySelector(page)).not.toBeNull();
		expect(document.title).toBe(title);
	});

	it("takes unknown addresses with the last route", () => {
		expect(routes.findIndex((route) => route.path === "**")).toBe(routes.length - 1);
	});

	it("keeps the lobby and the game in one shell, and both need a player", async () => {
		expect(await shell?.loadComponent?.()).toBe(RoomShell);
		expect(shell?.children?.map((route) => [route.path, route.canActivate])).toEqual([
			["lobby/:code", [needsPlayer]],
			["game/:code", [needsPlayer]],
		]);
	});
});
