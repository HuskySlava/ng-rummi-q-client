// For specs only: the app must never import this file.
import { AudioEngine, type Note } from "../sound/audio-engine";
import { type SoundName, SOUNDS } from "../sound/sounds";

/** For specs only: records what it should do, and makes no sound. The spec sets its clock. */
export class FakeAudioEngine extends AudioEngine {
	state: "none" | "running" | "suspended" = "none";
	/** The audio clock, in seconds. */
	time = 0;
	/** Every `open` and `suspend`, in order. */
	readonly calls: ("open" | "suspend")[] = [];
	/** Every sound with its start, in order. */
	readonly played: { readonly name: SoundName; readonly at: number }[] = [];

	/** Only the names of the sounds. */
	get names(): SoundName[] {
		return this.played.map((one) => one.name);
	}

	now(): number {
		return this.time;
	}

	open(): void {
		this.calls.push("open");
		this.state = "running";
	}

	suspend(): void {
		this.calls.push("suspend");
		if (this.state === "running") {
			this.state = "suspended";
		}
	}

	play(notes: readonly Note[], at: number): void {
		const name = (Object.keys(SOUNDS) as SoundName[]).find((one) => SOUNDS[one] === notes);
		if (!name) {
			throw new Error("These notes are not one of the sounds.");
		}
		this.played.push({ name, at });
	}
}
