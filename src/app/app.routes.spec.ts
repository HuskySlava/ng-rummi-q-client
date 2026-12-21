import { routes } from "./app.routes";
import { needsPlayer } from "./pages/lobby-page/lobby.guard";
import { WelcomePage } from "./pages/welcome-page/welcome-page";

describe("routes", () => {
	it("loads only the first screen at once", () => {
		const eager = routes.filter((route) => !route.loadComponent);
		expect(eager.map((route) => [route.path, route.component])).toEqual([["", WelcomePage]]);
		expect(routes.filter((route) => route.component).length).toBe(1);
	});

	it("needs a player for a lobby", () => {
		const lobby = routes.find((route) => route.path === "lobby/:code");
		expect(lobby?.canActivate).toEqual([needsPlayer]);
	});
});
