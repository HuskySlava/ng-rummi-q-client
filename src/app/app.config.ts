import { provideHttpClient, withFetch } from "@angular/common/http";
import {
	ApplicationConfig,
	inject,
	provideAppInitializer,
	provideBrowserGlobalErrorListeners,
} from "@angular/core";
import { provideRouter, withComponentInputBinding, withViewTransitions } from "@angular/router";

import { routes } from "./app.routes";
import { SessionService } from "./shared/api/session.service";
import { MotionService } from "./shared/motion/motion.service";

export const appConfig: ApplicationConfig = {
	providers: [
		provideBrowserGlobalErrorListeners(),
		provideRouter(
			routes,
			withComponentInputBinding(),
			withViewTransitions({ skipInitialTransition: true }),
		),
		provideHttpClient(withFetch()),
		// Starts the check of a saved player. It returns nothing, so a slow server can't delay the app.
		provideAppInitializer(() => {
			inject(SessionService);
			// Tells the styles about reduced motion, also on screens where nothing else needs it.
			inject(MotionService);
		}),
	],
};
