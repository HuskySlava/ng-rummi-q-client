import { provideHttpClient, withFetch } from "@angular/common/http";
import {
	ApplicationConfig,
	inject,
	provideAppInitializer,
	provideBrowserGlobalErrorListeners,
} from "@angular/core";
import { provideRouter, withComponentInputBinding } from "@angular/router";

import { routes } from "./app.routes";
import { SessionService } from "./shared/api/session.service";

export const appConfig: ApplicationConfig = {
	providers: [
		provideBrowserGlobalErrorListeners(),
		provideRouter(routes, withComponentInputBinding()),
		provideHttpClient(withFetch()),
		// Starts the check of a saved player. It returns nothing, so a slow server can't delay the app.
		provideAppInitializer(() => {
			inject(SessionService);
		}),
	],
};
