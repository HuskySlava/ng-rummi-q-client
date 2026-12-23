/** The last seconds of a turn, when the ring and the line change their colour. */
const URGENT_MS = 10_000;

/** How much of a turn is left. */
export interface TurnTime {
	/** From 1 at the start down to 0. */
	readonly fraction: number;
	/** Whole seconds, rounded up. */
	readonly secondsLeft: number;
	/** Whether it is almost over. */
	readonly urgent: boolean;
}

/** How much of the turn is left at `now`, in ms since 1970, or `null` without a timer. */
export function turnTime(endsAt: string | null, turnSeconds: number, now: number): TurnTime | null {
	const end = endsAt === null ? NaN : Date.parse(endsAt);
	if (turnSeconds <= 0 || Number.isNaN(end)) {
		return null;
	}
	const left = Math.max(0, end - now);
	return {
		fraction: Math.min(1, left / (turnSeconds * 1000)),
		secondsLeft: Math.ceil(left / 1000),
		urgent: left <= URGENT_MS,
	};
}

/** Whether both look the same. */
export function sameTurnTime(a: TurnTime | null, b: TurnTime | null): boolean {
	return (
		a?.fraction === b?.fraction && a?.secondsLeft === b?.secondsLeft && a?.urgent === b?.urgent
	);
}
