import { DestroyRef, DOCUMENT, inject, Injectable, signal } from "@angular/core";

/** Knows whether this device has a network. That says nothing about the server. */
@Injectable({ providedIn: "root" })
export class OnlineService {
	private readonly current = signal(true);

	/** False while the browser says that there is no network. */
	readonly online = this.current.asReadonly();

	constructor() {
		const window = inject(DOCUMENT).defaultView;
		if (!window) {
			return;
		}
		const update = () => this.current.set(window.navigator.onLine);
		update();
		window.addEventListener("online", update);
		window.addEventListener("offline", update);
		inject(DestroyRef).onDestroy(() => {
			window.removeEventListener("online", update);
			window.removeEventListener("offline", update);
		});
	}
}
