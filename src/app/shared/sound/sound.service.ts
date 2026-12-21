import { DestroyRef, DOCUMENT, inject, Injectable, untracked } from "@angular/core";
import { SettingsService } from "../services/settings.service";
import { AudioEngine } from "./audio-engine";
import { Haptics, PATTERNS } from "./haptics";
import { type SoundName, SOUNDS } from "./sounds";

/** How far apart sounds start that come at the same time, so that they are a quick patter. */
export const SPREAD_MS = 30;

const GESTURES = ["keydown", "pointerdown", "pointerup", "click"] as const;

/** Plays the sounds of the game and vibrates with them, unless the player turned that off. */
@Injectable({ providedIn: "root" })
export class SoundService {
	private readonly destroyRef = inject(DestroyRef);
	private readonly document = inject(DOCUMENT);
	private readonly engine = inject(AudioEngine);
	private readonly haptics = inject(Haptics);
	private readonly settings = inject(SettingsService);

	/** Whether the player wants sound and vibration. */
	readonly on = this.settings.sound;

	/** When the latest sound starts, on the audio clock. */
	private lastStart = -Infinity;
	private lastFelt: { readonly pattern: VibratePattern; readonly time: number } | null = null;

	/** Waits for the first tap or key press, and lets the audio sleep while the page is hidden. */
	start(): void {
		const { document } = this;
		// They stay: something like a phone call can stop the audio, and the next tap brings it back.
		for (const type of GESTURES) {
			document.addEventListener(type, this.onGesture, { capture: true });
		}
		document.addEventListener("visibilitychange", this.onVisibility);
		this.destroyRef.onDestroy(() => {
			for (const type of GESTURES) {
				document.removeEventListener(type, this.onGesture, { capture: true });
			}
			document.removeEventListener("visibilitychange", this.onVisibility);
		});
	}

	/** Plays a sound now. When it can't be heard now, it is dropped and not kept for later. */
	play(name: SoundName): void {
		if (!untracked(this.on) || this.document.hidden) {
			return;
		}
		const pattern = PATTERNS[name];
		if (pattern !== undefined) {
			this.vibrate(pattern);
		}
		if (this.engine.state !== "running") {
			return;
		}
		this.lastStart = Math.max(this.engine.now(), this.lastStart + SPREAD_MS / 1000);
		this.engine.play(SOUNDS[name], this.lastStart);
	}

	/** Turns sound and vibration on or off. Only for a tap or key press, which may start the audio. */
	toggle(): void {
		const on = !untracked(this.on);
		this.settings.setSound(on);
		if (on) {
			this.engine.open();
		}
	}

	/** Tiles that land together are felt as one. */
	private vibrate(pattern: VibratePattern): void {
		const time = performance.now();
		const last = this.lastFelt;
		this.lastFelt = { pattern, time };
		if (last?.pattern !== pattern || time - last.time >= SPREAD_MS) {
			this.haptics.vibrate(pattern);
		}
	}

	private readonly onGesture = (event: Event): void => {
		// A finger that goes down may only scroll, so for browsers just its release is a tap.
		const mouse = event instanceof PointerEvent && event.pointerType === "mouse";
		if ((event.type === "pointerdown" && !mouse) || (event.type === "pointerup" && mouse)) {
			return;
		}
		if (untracked(this.on) && !this.document.hidden && this.engine.state !== "running") {
			this.engine.open();
		}
	};

	private readonly onVisibility = (): void => {
		if (this.document.hidden) {
			this.engine.suspend();
		} else if (untracked(this.on) && this.engine.state !== "none") {
			this.engine.open();
		}
	};
}
