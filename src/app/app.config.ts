import { provideHttpClient, withFetch, withInterceptors } from "@angular/common/http";
import {
	ApplicationConfig,
	inject,
	provideAppInitializer,
	provideBrowserGlobalErrorListeners,
} from "@angular/core";
import {
	provideRouter,
	TitleStrategy,
	withComponentInputBinding,
	withPreloading,
	withViewTransitions,
} from "@angular/router";

import { routes } from "./app.routes";
import { PageTitle } from "./shared/a11y/page-title";
import { SessionService } from "./shared/api/session.service";
import { MotionService } from "./shared/motion/motion.service";
import { PreloadWhenIdle } from "./shared/preload-when-idle";
import { SoundService } from "./shared/sound/sound.service";
import { serverTimeInterceptor } from "./shared/time/server-time.interceptor";

/** What the whole app is provided with: the router, HTTP, and what must run from the start. */
export const appConfig: ApplicationConfig = {
	providers: [
		provideBrowserGlobalErrorListeners(),
		provideRouter(
			routes,
			withComponentInputBinding(),
			withPreloading(PreloadWhenIdle),
			withViewTransitions({ skipInitialTransition: true }),
		),
		{ provide: TitleStrategy, useExisting: PageTitle },
		provideHttpClient(withFetch(), withInterceptors([serverTimeInterceptor])),
		// Starts the check of a saved player. It returns nothing, so a slow server can't delay the app.
		provideAppInitializer(() => {
			inject(SessionService);
			// Tells the styles about reduced motion, also on screens where nothing else needs it.
			inject(MotionService);
			// Waits for the first tap or key press, on any page.
			inject(SoundService).start();
		}),
	],
};
