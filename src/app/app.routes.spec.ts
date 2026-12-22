import { TestBed } from "@angular/core/testing";
import { provideRouter, Router, TitleStrategy } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { routes } from "./app.routes";
import { devRoutes } from "./dev.routes";
import { devRoutes as productionRoutes } from "./dev.routes.prod";
import { hasLobbyCode, needsPlayer } from "./pages/lobby-page/lobby.guard";
import { RoomShell } from "./pages/room-shell/room-shell";
import { WelcomePage } from "./pages/welcome-page/welcome-page";
import { PageTitle } from "./shared/a11y/page-title";
import { SessionService } from "./shared/api/session.service";
import { readText } from "./shared/testing/files";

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
		["/lobby/K7QM2", "Page not found · Rummi Q", "app-not-found-page"],
		["/lobby/K7QM20", "Page not found · Rummi Q", "app-not-found-page"],
		["/lobby/K7QM2P%20", "Page not found · Rummi Q", "app-not-found-page"],
		["/game/%2F%2Fevil.example", "Page not found · Rummi Q", "app-not-found-page"],
	])("opens %s", async (url, title, page) => {
		TestBed.configureTestingModule({
			providers: [provideRouter(routes), { provide: TitleStrategy, useExisting: PageTitle }],
		});
		const harness = await RouterTestingHarness.create(url);
		expect((harness.fixture.nativeElement as HTMLElement).querySelector(page)).not.toBeNull();
		expect(document.title).toBe(title);
	});

	it.each(["/lobby/K7QM2P", "/game/k7qm2p"])("knows %s", async (url) => {
		const session = { player: () => null };
		TestBed.configureTestingModule({
			providers: [
				provideRouter([{ path: "", pathMatch: "full", children: [] }, ...routes.slice(1)]),
				{ provide: SessionService, useValue: session },
			],
		});
		// Without a player it goes on to the first screen, with the code.
		await RouterTestingHarness.create(url);
		expect(TestBed.inject(Router).url).toBe("/?join=K7QM2P");
	});

	it("has no page for developers in a production build", async () => {
		expect(devRoutes.map((route) => route.path)).toEqual(["dev/tiles"]);
		expect(routes).toEqual(expect.arrayContaining([...devRoutes]));
		expect(productionRoutes).toEqual([]);
		const { projects } = JSON.parse(await readText("angular.json"));
		const [project] = Object.values<{
			architect: { build: { configurations: { production: { fileReplacements: unknown } } } };
		}>(projects);
		expect(project.architect.build.configurations.production.fileReplacements).toEqual([
			{ replace: "src/app/dev.routes.ts", with: "src/app/dev.routes.prod.ts" },
		]);
	});

	it("takes unknown addresses with the last route", () => {
		expect(routes.findIndex((route) => route.path === "**")).toBe(routes.length - 1);
	});

	it("keeps the lobby and the game in one shell, and both need a player", async () => {
		expect(await shell?.loadComponent?.()).toBe(RoomShell);
		expect(
			shell?.children?.map((route) => [route.path, route.canMatch, route.canActivate]),
		).toEqual([
			["lobby/:code", [hasLobbyCode], [needsPlayer]],
			["game/:code", [hasLobbyCode], [needsPlayer]],
		]);
	});
});
