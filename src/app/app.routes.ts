import { Routes } from "@angular/router";
import { needsPlayer } from "./pages/lobby-page/lobby.guard";
import { WelcomePage } from "./pages/welcome-page/welcome-page";

/** Every address of the app. Only the first screen is in the first download. */
export const routes: Routes = [
	{ path: "", component: WelcomePage },
	{
		path: "lobby/:code",
		canActivate: [needsPlayer],
		loadComponent: () => import("./pages/lobby-page/lobby-page").then((m) => m.LobbyPage),
	},
	{
		path: "game",
		loadComponent: () => import("./pages/game-page/game-page").then((m) => m.GamePage),
	},
	{
		path: "leaderboard",
		loadComponent: () =>
			import("./pages/leaderboard-page/leaderboard-page").then((m) => m.LeaderboardPage),
	},
	// For developers: nothing links to it.
	{
		path: "dev/tiles",
		loadComponent: () => import("./pages/dev-tiles-page/dev-tiles-page").then((m) => m.DevTilesPage),
	},
];
