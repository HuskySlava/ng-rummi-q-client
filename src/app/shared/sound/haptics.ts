import { DOCUMENT, inject, Injectable } from "@angular/core";
import type { SoundName } from "./sounds";

/** What is felt along with a sound, in ms: how long to vibrate, or on, off and on again. */
export const PATTERNS: Partial<Record<SoundName, VibratePattern>> = {
	pickup: 8,
	drop: 12,
	invalid: [12, 40, 12],
};

/** Vibrates the device, where that is possible. */
@Injectable({ providedIn: "root" })
export class Haptics {
	private readonly document = inject(DOCUMENT);

	/** Vibrates once, or does nothing on a device that can't. */
	vibrate(pattern: VibratePattern): void {
		const navigator = this.document.defaultView?.navigator;
		if (typeof navigator?.vibrate === "function") {
			navigator.vibrate(pattern);
		}
	}
}
