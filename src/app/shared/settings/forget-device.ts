import { ApplicationRef, DOCUMENT, inject, Injectable, InjectionToken } from "@angular/core";
import { GameSocket } from "../api/game-socket";
import { SessionService } from "../api/session.service";

/** What every key of this app in the browser's storage starts with. Others may share the origin. */
const KEY_PREFIXES = ["rq-", "rummi-q."];

/**
 * Loads the first screen afresh, so nothing stays in memory. The only place that leaves the app by
 * an address, and the address is fixed. Specs replace it.
 */
export const RELOAD_HOME = new InjectionToken<() => void>("RELOAD_HOME", {
	providedIn: "root",
	factory: () => {
		const document = inject(DOCUMENT);
		return () => document.location.replace("/");
	},
});

/**
 * Forgets me on this device: leaves the lobby, and removes my player and all else that the app
 * stored. The server is not told. A component must provide it, to get the socket of its own page.
 */
@Injectable()
export class ForgetDevice {
	private readonly app = inject(ApplicationRef);
	private readonly document = inject(DOCUMENT);
	private readonly reloadHome = inject(RELOAD_HOME);
	private readonly session = inject(SessionService);
	private readonly socket = inject(GameSocket);

	/** Does it at once, and starts the app again. */
	run(): void {
		this.socket.send({ type: "leave" });
		this.socket.close();
		this.session.forget();
		// What waits for the next render runs now. It could store something again, and the game
		// would still ask whether I want to leave the page.
		this.app.tick();
		clearKeys(() => this.document.defaultView?.localStorage);
		clearKeys(() => this.document.defaultView?.sessionStorage);
		this.reloadHome();
	}
}

/** Takes a function, because reading `localStorage` can itself throw. */
function clearKeys(getStorage: () => Storage | undefined): void {
	try {
		const storage = getStorage();
		const keys = Array.from({ length: storage?.length ?? 0 }, (_, index) =>
			storage?.key(index),
		);
		for (const key of keys) {
			if (key && KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
				storage?.removeItem(key);
			}
		}
	} catch {
		// Storage is blocked: the app couldn't store anything either.
	}
}
