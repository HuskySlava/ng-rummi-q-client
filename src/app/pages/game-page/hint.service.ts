import { computed, DestroyRef, inject, Injectable, linkedSignal, signal } from "@angular/core";
import { findHint, type Hint } from "../../game/hint";
import { hintText } from "../../game/hint-text";
import type { TileId } from "../../game/tiles";
import { GameStore } from "./game-store";

/** How long a hint is shown: enough to hear it to the end and to press again. */
export const HINT_SHOWN_MS = 8000;
/** How long after the press for a hint the next one can come. */
export const HINT_COOLDOWN_MS = 5000;

/** Suggests a move for a while, and plays it with a second press. For one game screen. */
@Injectable()
export class HintService {
	private readonly store = inject(GameStore);

	/** What the last press found. Any change of my turn clears it. */
	private readonly result = linkedSignal<unknown, { readonly hint: Hint | null } | null>({
		source: this.store.draft,
		computation: () => null,
	});
	private readonly cooling = signal(false);

	/** The suggestion that is shown now, or `null`. The next press plays it. */
	readonly hint = computed(() => this.result()?.hint ?? null);
	/** The suggested tiles of my rack. */
	readonly tiles = computed((): ReadonlySet<TileId> => new Set(suggested(this.hint())));
	/** The meld on the table that the suggested tile fits, or `null`. */
	readonly meld = computed(() => {
		const hint = this.hint();
		return hint?.kind === "extend" ? hint.meld : null;
	});
	/** What to do, in words, also when nothing was found. Empty while there is nothing to say. */
	readonly text = computed(() => {
		const result = this.result();
		return result ? hintText(result.hint, this.store.draft()?.melds ?? []) : "";
	});
	/** Whether a press does nothing now: the last one was too recent, or found nothing. */
	readonly coolingDown = computed(
		() => this.hint() === null && (this.cooling() || this.result() !== null),
	);

	private hideTimer: ReturnType<typeof setTimeout> | undefined;
	private coolTimer: ReturnType<typeof setTimeout> | undefined;

	constructor() {
		inject(DestroyRef).onDestroy(() => this.clearTimers());
	}

	/** Plays the hint that is shown. Without one it looks for a move and shows it. */
	press(): void {
		const draft = this.store.draft();
		if (!draft || this.coolingDown()) {
			return;
		}
		const hint = this.hint();
		if (hint) {
			this.play(hint);
			return;
		}
		// A hint that a move cleared can still have its timer, which would end this one too early.
		this.clearTimers();
		this.result.set({ hint: findHint(draft.rack, draft.melds, draft.melded) });
		this.cooling.set(true);
		this.hideTimer = setTimeout(() => this.result.set(null), HINT_SHOWN_MS);
		this.coolTimer = setTimeout(() => this.cooling.set(false), HINT_COOLDOWN_MS);
	}

	/** Makes the move. That changes my turn, which clears the hint. */
	private play(hint: Hint): void {
		if (hint.kind === "extend") {
			const { tile, meld, index } = hint;
			this.store.place([tile], { kind: "meld", meld, index });
		} else {
			this.store.place(hint.tiles, { kind: "newMeld" });
		}
	}

	private clearTimers(): void {
		clearTimeout(this.hideTimer);
		clearTimeout(this.coolTimer);
	}
}

function suggested(hint: Hint | null): readonly TileId[] {
	if (!hint) {
		return [];
	}
	return hint.kind === "extend" ? [hint.tile] : hint.tiles;
}
