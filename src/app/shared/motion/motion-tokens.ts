// The Web Animations API can't read CSS variables, so the values of `_tokens.css` are here again.

/** `--t-fast` in ms. Also every fade under reduced motion. */
export const T_FAST = 120;
/** `--t-base` in ms: a tile that settles. */
export const T_BASE = 220;
/** `--t-slow` in ms: the deal, and tiles from the pool or another player. */
export const T_SLOW = 420;

/** `--ease`: for almost everything. */
export const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
/** `--ease-spring`: for a dropped tile. */
export const EASE_SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

/** Between two tiles of a sorted rack, in ms. */
export const SORT_STAGGER = 15;
/** Between two tiles from the pool, in ms. */
export const DEAL_STAGGER = 40;
/** Between two tiles that another player puts down, in ms. */
export const PLAY_STAGGER = 60;

/** How far the pool dips when a tile leaves it, in px. */
export const DIP_PX = 4;
/** How far a box of the lobby code bounces when it is filled, in px. */
export const BOUNCE_PX = 2;

/** How far an invalid meld shakes, in px. */
export const SHAKE_PX = 6;
/** How often it does. */
export const SHAKE_TIMES = 3;
/** How long it takes in all, in ms. */
export const SHAKE_MS = 300;

/** How large a meld gets when it pulses. */
export const PULSE_SCALE = 1.04;
