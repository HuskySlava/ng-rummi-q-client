import { inject } from "@angular/core";
import { type CanActivateFn, type CanMatchFn, Router } from "@angular/router";
import { SessionService } from "../../shared/api/session.service";
import { parseLobbyCode } from "../../shared/lobby-code";

/** Lets a player into a lobby. Sends anyone without a name to the first screen, with the code. */
export const needsPlayer: CanActivateFn = (route) => {
	if (inject(SessionService).player()) {
		return true;
	}
	const join = parseLobbyCode(route.paramMap.get("code") ?? "");
	return inject(Router).createUrlTree(["/"], { queryParams: { join } });
};

/** For a route like `lobby/:code`: matches it only when the second part is a valid code. */
export const hasLobbyCode: CanMatchFn = (_, segments) => {
	const path = segments[1]?.path ?? "";
	// The pages only change the case, so spaces around the code aren't allowed here.
	return parseLobbyCode(path) === path.toUpperCase();
};
