import { inject, Injectable, InjectionToken } from "@angular/core";
import type { PreloadingStrategy, Route } from "@angular/router";
import { catchError, EMPTY, Observable, switchMap } from "rxjs";

/** Runs something once, when the browser has nothing better to do. Returns what cancels it. */
export type IdleSource = (run: () => void) => () => void;

/** After this time in ms it runs also in a browser that can't tell when it is idle. */
const NO_IDLE_WAIT = 1000;

/** The idle time of the browser. Specs replace it with a fake. */
export const IDLE = new InjectionToken<IdleSource>("IDLE", {
	providedIn: "root",
	factory: () => (run) => {
		// Safari doesn't have it.
		if (typeof requestIdleCallback !== "function") {
			const timer = setTimeout(run, NO_IDLE_WAIT);
			return () => clearTimeout(timer);
		}
		const id = requestIdleCallback(() => run());
		return () => cancelIdleCallback(id);
	},
});

/** Loads the other screens after the first one, when the browser is idle, so they open at once. */
@Injectable({ providedIn: "root" })
export class PreloadWhenIdle implements PreloadingStrategy {
	private readonly idle = inject(IDLE);

	preload(_route: Route, load: () => Observable<unknown>): Observable<unknown> {
		return new Observable<void>((idle) => this.idle(() => idle.next())).pipe(
			switchMap(load),
			// The screen loads again when the player opens it.
			catchError(() => EMPTY),
		);
	}
}
