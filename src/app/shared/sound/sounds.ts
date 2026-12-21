import type { Note } from "./audio-engine";

/** Everything that can be heard. */
export type SoundName =
	| "pickup"
	| "drop"
	| "draw"
	| "myTurn"
	| "invalid"
	| "opponentPlay"
	| "win"
	| "lose"
	| "tick";

const DROP: Note = { wave: "triangle", from: 220, at: 0, length: 0.06, gain: 0.9 };

/** The notes of each sound, as "Sound" in `docs/DESIGN.md` says: short and soft. */
export const SOUNDS: Record<SoundName, readonly Note[]> = {
	pickup: [{ wave: "triangle", from: 420, at: 0, length: 0.03, gain: 0.6 }],
	drop: [DROP],
	draw: [{ wave: "sine", from: 300, to: 600, at: 0, length: 0.12, gain: 0.5 }],
	// C5, E5.
	myTurn: [
		{ wave: "sine", from: 523, at: 0, length: 0.14, gain: 0.6 },
		{ wave: "sine", from: 659, at: 0.12, length: 0.22, gain: 0.6 },
	],
	invalid: [
		{ wave: "triangle", from: 130, to: 90, at: 0, length: 0.08, gain: 0.9 },
		{ wave: "triangle", from: 130, to: 90, at: 0.12, length: 0.08, gain: 0.9 },
	],
	opponentPlay: [{ ...DROP, gain: DROP.gain / 2 }],
	// C5, E5, G5, C6.
	win: [
		{ wave: "triangle", from: 523, at: 0, length: 0.18, gain: 0.6 },
		{ wave: "triangle", from: 659, at: 0.12, length: 0.18, gain: 0.6 },
		{ wave: "triangle", from: 784, at: 0.24, length: 0.18, gain: 0.6 },
		{ wave: "triangle", from: 1047, at: 0.36, length: 0.4, gain: 0.6 },
	],
	// G4, D4.
	lose: [
		{ wave: "sine", from: 392, at: 0, length: 0.22, gain: 0.6 },
		{ wave: "sine", from: 294, at: 0.2, length: 0.36, gain: 0.6 },
	],
	tick: [{ wave: "sine", from: 1200, at: 0, length: 0.02, gain: 0.25 }],
};
