import { computed, DOCUMENT, inject, Injectable, signal, untracked } from "@angular/core";
import { firstSeamMeld, hasPlaced, isSplit, nextTip, type Tip, TIPS } from "../../game/coach";
import { check, type Draft, FIRST_MELD_MIN } from "../../game/draft";
import type { StateMessage } from "../api/protocol";

const STORAGE_KEY = "rq-coach";

/** What is remembered of the tips. */
interface CoachRecord {
	/** The lobby of my first game, or `null` before it. */
	readonly code: string | null;
	/** The tips that I don't need any more. */
	readonly done: readonly Tip[];
	/** No tips any more: the first game is over, or I skipped them. */
	readonly over: boolean;
}

const NOTHING: CoachRecord = { code: null, done: [], over: false };

/** The game as the page last told it. */
interface Seen {
	readonly state: StateMessage;
	/** My turn, or `null` when it isn't. */
	readonly draft: Draft | null;
}

/**
 * Knows which tip of my first game helps now, and remembers which ones I don't need any more. The
 * game page tells it what happens, and shows the tip.
 */
@Injectable({ providedIn: "root" })
export class Coach {
	private readonly document = inject(DOCUMENT);
	private readonly record = signal(this.load());
	private readonly seen = signal<Seen | null>(null);
	/** The tips that were really on the screen in this turn. */
	private readonly shownThisTurn = new Set<Tip>();

	/** The tip that helps now, or `null`. */
	readonly tip = computed((): Tip | null => {
		const { code, done, over } = this.record();
		const seen = this.seen();
		if (over || !seen?.draft || seen.state.lobby.code !== code) {
			return null;
		}
		const { draft } = seen;
		return nextTip({
			myTurn: true,
			melded: draft.melded,
			placed: hasPlaced(draft),
			seam: firstSeamMeld(draft) !== null,
			check: check(draft),
			done: new Set(done),
		});
	});

	/** The game page has a new state or a change of my turn, or it goes away. */
	follow(state: StateMessage | null, draft: Draft | null): void {
		const before = untracked(this.seen);
		this.seen.set(state && { state, draft });
		if (!state) {
			this.shownThisTurn.clear();
			return;
		}
		this.meet(state);
		const { code, over } = untracked(this.record);
		if (over || state.lobby.code !== code) {
			return;
		}
		if (before?.draft && before.state.lobby.code === code) {
			if (!draft || moveOf(before.state) !== moveOf(state)) {
				this.turnEnded(state);
			} else if (isSplit(before.draft.melds, draft.melds)) {
				this.finish("seam");
			}
		}
		if (draft && hasPlaced(draft)) {
			this.finish("drag");
			if (this.shownThisTurn.has("thirty") && check(draft).firstMeldValue >= FIRST_MELD_MIN) {
				this.finish("thirty");
			}
		}
	}

	/** This tip is on the screen now. Returns whether that is new in this turn. */
	shown(tip: Tip): boolean {
		const isNew = !this.shownThisTurn.has(tip);
		this.shownThisTurn.add(tip);
		return isNew;
	}

	/** I don't need the tip on the screen any more. */
	gotIt(): void {
		const tip = untracked(this.tip);
		if (tip) {
			this.finish(tip);
		}
	}

	/** Ends the tips for good. */
	skip(): void {
		this.change({ over: true });
	}

	/** Starts all tips again: in the game that is open now, or else in the next one. */
	restart(): void {
		this.shownThisTurn.clear();
		this.change(NOTHING);
		const seen = untracked(this.seen);
		if (seen) {
			this.meet(seen.state);
		}
	}

	/** The first game that I see is the one with tips. They end with it. */
	private meet({ lobby }: StateMessage): void {
		const { code, over } = untracked(this.record);
		if (over) {
			return;
		}
		if (lobby.status === "playing" && code === null) {
			this.change({ code: lobby.code });
		} else if (
			(lobby.status === "playing" && code !== lobby.code) ||
			(lobby.status === "finished" && code === lobby.code)
		) {
			this.change({ over: true });
		}
	}

	private turnEnded({ game, you }: StateMessage): void {
		// The move of another player can hide mine, and then I don't know what I did.
		const action = game?.last?.seat === you.seat ? game.last.action : null;
		// The first tip is only for my first turn.
		this.finish("drag");
		if (action === "play") {
			this.finish("end");
		}
		if (this.shownThisTurn.has("thirty") && (action === "draw" || action === "pass")) {
			this.finish("thirty");
		}
		if (this.shownThisTurn.has("seam")) {
			this.finish("seam");
		}
		this.shownThisTurn.clear();
	}

	private finish(tip: Tip): void {
		const { done } = untracked(this.record);
		if (!done.includes(tip)) {
			this.change({ done: [...done, tip] });
		}
	}

	private change(change: Partial<CoachRecord>): void {
		const next = { ...untracked(this.record), ...change };
		this.record.set(next);
		try {
			this.document.defaultView?.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
		} catch {
			// Storage is blocked or full: it still holds until the page closes.
		}
	}

	private load(): CoachRecord {
		try {
			const saved: unknown = JSON.parse(
				this.document.defaultView?.localStorage.getItem(STORAGE_KEY) ?? "null",
			);
			if (typeof saved !== "object" || saved === null) {
				return NOTHING;
			}
			const { code, done, over } = saved as Record<string, unknown>;
			return {
				code: typeof code === "string" ? code : null,
				done: TIPS.filter((tip) => Array.isArray(done) && done.includes(tip)),
				over: over === true,
			};
		} catch {
			// Storage is blocked, or the text is not JSON.
			return NOTHING;
		}
	}
}

/** Changes with every move, but not when a player only comes or goes. */
function moveOf({ game }: StateMessage): string {
	return JSON.stringify(game && [game.last, game.pool, game.table]);
}
