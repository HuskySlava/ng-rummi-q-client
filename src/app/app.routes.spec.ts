import { routes } from "./app.routes";
import { needsPlayer } from "./pages/lobby-page/lobby.guard";
import { RoomShell } from "./pages/room-shell/room-shell";
import { WelcomePage } from "./pages/welcome-page/welcome-page";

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

	it("keeps the lobby and the game in one shell, and both need a player", async () => {
		expect(await shell?.loadComponent?.()).toBe(RoomShell);
		expect(shell?.children?.map((route) => [route.path, route.canActivate])).toEqual([
			["lobby/:code", [needsPlayer]],
			["game/:code", [needsPlayer]],
		]);
	});
});
