import type { Routes } from "@angular/router";

/** Pages for developers. Nothing links to them, and a production build has `dev.routes.prod.ts`. */
export const devRoutes: Routes = [
	{
		path: "dev/tiles",
		title: "Tiles",
		loadComponent: () =>
			import("./pages/dev-tiles-page/dev-tiles-page").then((m) => m.DevTilesPage),
	},
];
