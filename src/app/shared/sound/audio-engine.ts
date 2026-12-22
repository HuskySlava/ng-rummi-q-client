import { DOCUMENT, inject, Injectable } from "@angular/core";

/** One tone of a sound. Times are in seconds, pitches in Hz. */
export interface Note {
	readonly wave: OscillatorType;
	readonly from: number;
	/** The pitch at the end, for a slide. */
	readonly to?: number;
	/** After the start of the sound. */
	readonly at: number;
	readonly length: number;
	/** From 0 to 1, before the master volume. */
	readonly gain: number;
}

/** Plays notes. Not the browser's own API, because jsdom has none: specs use a fake. */
@Injectable({ providedIn: "root", useFactory: () => inject(WebAudioEngine) })
export abstract class AudioEngine {
	/** `none` until `open`. Only a `running` engine can be heard. */
	abstract readonly state: "none" | "running" | "suspended";
	/** The time of the audio clock, in seconds. It stands still unless the engine runs. */
	abstract now(): number;
	/** Starts the engine, or wakes it up. Browsers allow that only after a tap or key press. */
	abstract open(): void;
	/** Lets the engine sleep until the next `open`. */
	abstract suspend(): void;
	/** Plays the notes of one sound, from `at` on the audio clock. */
	abstract play(notes: readonly Note[], at: number): void;
}

/** How loud everything is. */
export const MASTER_GAIN = 0.25;
/** How long a note takes to get loud. Without that it would crackle. */
const RISE_S = 0.004;
/** An exponential fall can't reach zero. */
const SILENCE = 0.0001;

const ignore = () => undefined;

/** The engine that the browser has: one `AudioContext`, made by the first `open`. */
@Injectable({ providedIn: "root" })
export class WebAudioEngine extends AudioEngine {
	private readonly document = inject(DOCUMENT);
	private output: { readonly context: AudioContext; readonly master: GainNode } | null = null;

	get state(): "none" | "running" | "suspended" {
		if (!this.output) {
			return "none";
		}
		// Safari also has `interrupted`, for example during a call.
		return this.output.context.state === "running" ? "running" : "suspended";
	}

	now(): number {
		return this.output?.context.currentTime ?? 0;
	}

	open(): void {
		this.output ??= this.create();
		// The browser can refuse it. Then the next tap tries again.
		this.output?.context.resume().catch(ignore);
	}

	suspend(): void {
		this.output?.context.suspend().catch(ignore);
	}

	play(notes: readonly Note[], at: number): void {
		if (!this.output) {
			return;
		}
		const { context, master } = this.output;
		for (const note of notes) {
			const start = at + note.at;
			const end = start + note.length;
			const oscillator = context.createOscillator();
			const envelope = context.createGain();
			oscillator.type = note.wave;
			oscillator.frequency.setValueAtTime(note.from, start);
			if (note.to !== undefined) {
				oscillator.frequency.exponentialRampToValueAtTime(note.to, end);
			}
			envelope.gain.setValueAtTime(0, start);
			envelope.gain.linearRampToValueAtTime(note.gain, start + RISE_S);
			envelope.gain.exponentialRampToValueAtTime(SILENCE, end);
			oscillator.connect(envelope);
			envelope.connect(master);
			oscillator.onended = () => {
				oscillator.disconnect();
				envelope.disconnect();
			};
			oscillator.start(start);
			oscillator.stop(end);
		}
	}

	private create() {
		const Context = this.document.defaultView?.AudioContext;
		if (typeof Context !== "function") {
			return null;
		}
		try {
			const context = new Context();
			const master = context.createGain();
			master.gain.value = MASTER_GAIN;
			master.connect(context.destination);
			return { context, master };
		} catch {
			// The device has no audio: the game is silent.
			return null;
		}
	}
}
