import { DOCUMENT, inject, Injectable, signal } from "@angular/core";

/** `off` turns travel and shaking off. `on` still follows the system when that asks for less. */
export type MotionSetting = "on" | "off";

const STORAGE_KEY = "rummi-q.settings";

/** Holds the player's own settings and remembers them for the next visit. */
@Injectable({ providedIn: "root" })
export class SettingsService {
	private readonly document = inject(DOCUMENT);
	private readonly currentMotion = signal<MotionSetting>(
		this.load()["motion"] === "off" ? "off" : "on",
	);

	private readonly currentSound = signal(this.load()["sound"] !== false);

	/** Whether things may move. */
	readonly motion = this.currentMotion.asReadonly();
	/** Whether the game makes sounds and vibrates. */
	readonly sound = this.currentSound.asReadonly();

	/** Changes the motion setting now and remembers it. */
	setMotion(motion: MotionSetting): void {
		this.currentMotion.set(motion);
		this.save({ motion });
	}

	/** Turns sound and vibration on or off now and remembers it. */
	setSound(sound: boolean): void {
		this.currentSound.set(sound);
		this.save({ sound });
	}

	/** What is saved, also fields that this version doesn't know. */
	private load(): Record<string, unknown> {
		try {
			const saved: unknown = JSON.parse(
				this.document.defaultView?.localStorage.getItem(STORAGE_KEY) ?? "{}",
			);
			return typeof saved === "object" && saved !== null && !Array.isArray(saved)
				? { ...saved }
				: {};
		} catch {
			// Storage is blocked, or the text is not JSON.
			return {};
		}
	}

	private save(change: Record<string, unknown>): void {
		const next = JSON.stringify({ ...this.load(), ...change });
		try {
			this.document.defaultView?.localStorage.setItem(STORAGE_KEY, next);
		} catch {
			// Storage is blocked or full: the setting still holds until the page closes.
		}
	}
}
