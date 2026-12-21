import { inject } from "@angular/core";
import { type CanActivateFn, Router } from "@angular/router";
import { SessionService } from "../../shared/api/session.service";
import { cleanLobbyCode } from "../../shared/lobby-code";

/** Lets a player into a lobby. Sends anyone without a name to the first screen, with the code. */
export const needsPlayer: CanActivateFn = (route) => {
	if (inject(SessionService).player()) {
		return true;
	}
	const join = cleanLobbyCode(route.paramMap.get("code") ?? "");
	return inject(Router).createUrlTree(["/"], { queryParams: { join } });
};
