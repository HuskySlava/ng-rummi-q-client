import { DOCUMENT, inject, Injectable, signal } from "@angular/core";

/** `off` turns travel and shaking off. `on` still follows the system when that asks for less. */
export type MotionSetting = "on" | "off";

/** `auto` fits the tiles to the screen. `larger` makes them one step bigger. */
export type TileSizeSetting = "auto" | "larger";

// The inline script in `src/index.html` reads the same key.
const STORAGE_KEY = "rummi-q.settings";

/** Holds the player's own settings and remembers them for the next visit. */
@Injectable({ providedIn: "root" })
export class SettingsService {
	private readonly document = inject(DOCUMENT);
	private readonly currentMotion = signal<MotionSetting>(
		this.load()["motion"] === "off" ? "off" : "on",
	);

	private readonly currentSound = signal(this.load()["sound"] !== false);
	private readonly currentTileSize = signal<TileSizeSetting>(
		this.load()["tileSize"] === "larger" ? "larger" : "auto",
	);

	/** Whether things may move. */
	readonly motion = this.currentMotion.asReadonly();
	/** Whether the game makes sounds and vibrates. */
	readonly sound = this.currentSound.asReadonly();
	/** How big the tiles are. */
	readonly tileSize = this.currentTileSize.asReadonly();

	constructor() {
		this.applyTileSize(this.currentTileSize());
	}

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

	/** Changes the size of the tiles now and remembers it. */
	setTileSize(tileSize: TileSizeSetting): void {
		this.currentTileSize.set(tileSize);
		this.applyTileSize(tileSize);
		this.save({ tileSize });
	}

	/** For the styles: the sizes are in `_tokens.css`. */
	private applyTileSize(tileSize: TileSizeSetting): void {
		const root = this.document.documentElement;
		if (tileSize === "larger") {
			root.setAttribute("data-tile-size", tileSize);
		} else {
			root.removeAttribute("data-tile-size");
		}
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
