import { Routes } from "@angular/router";
import { devRoutes } from "./dev.routes";
import { hasLobbyCode, needsPlayer } from "./pages/lobby-page/lobby.guard";
import { WelcomePage } from "./pages/welcome-page/welcome-page";
import { titleWithCode } from "./shared/a11y/page-title";
import { TEXT } from "./shared/text";

/**
 * Every address of the app. Only the first screen is in the first download. `PageTitle` adds the
 * name of the game to the titles, and the first screen has only that.
 */
export const routes: Routes = [
	{ path: "", pathMatch: "full", component: WelcomePage },
	// The lobby and the game share one connection, which lives in the shell.
	{
		path: "",
		loadComponent: () => import("./pages/room-shell/room-shell").then((m) => m.RoomShell),
		children: [
			{
				path: "lobby/:code",
				title: titleWithCode(TEXT.titles.lobby),
				canMatch: [hasLobbyCode],
				canActivate: [needsPlayer],
				loadComponent: () =>
					import("./pages/lobby-page/lobby-page").then((m) => m.LobbyPage),
			},
			{
				path: "game/:code",
				title: titleWithCode(TEXT.titles.game),
				canMatch: [hasLobbyCode],
				canActivate: [needsPlayer],
				loadComponent: () => import("./pages/game-page/game-page").then((m) => m.GamePage),
			},
		],
	},
	{
		path: "leaderboard",
		title: TEXT.titles.leaderboard,
		loadComponent: () =>
			import("./pages/leaderboard-page/leaderboard-page").then((m) => m.LeaderboardPage),
	},
	{
		path: "how",
		title: TEXT.titles.how,
		loadComponent: () => import("./pages/how-page/how-page").then((m) => m.HowPage),
	},
	...devRoutes,
	// The last one: it takes every address that is left.
	{
		path: "**",
		title: TEXT.titles.notFound,
		loadComponent: () =>
			import("./pages/not-found-page/not-found-page").then((m) => m.NotFoundPage),
	},
];
