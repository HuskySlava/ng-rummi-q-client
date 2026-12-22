/** How far a finger goes for a swipe, in px. */
const FAR_PX = 48;
/** How far it goes when it is fast. */
const FLICK_PX = 24;
/** What is fast, in px per ms. */
const FLICK_SPEED = 0.5;
/** How much more it must go sideways than up or down. */
const SIDEWAYS = 1.5;

/**
 * What a finger that went this far in this time means: 1 for the next card, -1 for the previous
 * one, 0 for nothing. A swipe to the left brings the next one.
 */
export function swipeStep(dx: number, dy: number, ms: number): -1 | 0 | 1 {
	const far = Math.abs(dx);
	const counts =
		far > SIDEWAYS * Math.abs(dy) &&
		(far >= FAR_PX || (far >= FLICK_PX && far >= FLICK_SPEED * ms));
	if (!counts) {
		return 0;
	}
	return dx < 0 ? 1 : -1;
}
