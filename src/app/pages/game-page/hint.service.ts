import { computed, DestroyRef, inject, Injectable, linkedSignal, signal } from "@angular/core";
import { findHint, type Hint } from "../../game/hint";
import { meldNumber, tileNames } from "../../game/spoken";
import type { TileId } from "../../game/tiles";
import { TEXT } from "../../shared/text";
import { GameStore } from "./game-store";

/** How long a hint is shown. */
export const HINT_SHOWN_MS = 3000;
/** How long after a hint the next one can come. */
export const HINT_COOLDOWN_MS = 5000;

/** Suggests a move for a moment, and moves nothing. For one game screen. */
@Injectable()
export class HintService {
	private readonly store = inject(GameStore);

	/** What the last press found. Any change of my turn clears it. */
	private readonly result = linkedSignal<unknown, { readonly hint: Hint | null } | null>({
		source: this.store.draft,
		computation: () => null,
	});
	private readonly cooling = signal(false);

	/** The suggestion that is shown now, or `null`. */
	readonly hint = computed(() => this.result()?.hint ?? null);
	/** The suggested tiles of my rack. */
	readonly tiles = computed((): ReadonlySet<TileId> => new Set(suggested(this.hint())));
	/** The meld on the table that the suggested tile fits, or `null`. */
	readonly meld = computed(() => {
		const hint = this.hint();
		return hint?.kind === "extend" ? hint.meld : null;
	});
	/** What to say when there is no suggestion, or an empty text. */
	readonly message = computed(() => {
		const result = this.result();
		return result && !result.hint ? TEXT.hints.none : "";
	});
	/** The same for a screen reader: the suggestion in words, or that there is none. */
	readonly announcement = computed(() => {
		const hint = this.hint();
		if (!hint) {
			return this.message();
		}
		const names = tileNames(suggested(hint));
		return hint.kind === "extend"
			? TEXT.hints.extend(names, meldNumber(this.store.draft()?.melds ?? [], hint.meld))
			: TEXT.hints.meld(names);
	});
	/** Whether the last hint was so recent that there is no new one yet. */
	readonly coolingDown = this.cooling.asReadonly();

	private hideTimer: ReturnType<typeof setTimeout> | undefined;
	private coolTimer: ReturnType<typeof setTimeout> | undefined;

	constructor() {
		inject(DestroyRef).onDestroy(() => {
			clearTimeout(this.hideTimer);
			clearTimeout(this.coolTimer);
		});
	}

	/** Looks for a move and shows it. Only on my turn, and not again right after. */
	show(): void {
		const draft = this.store.draft();
		if (!draft || this.cooling()) {
			return;
		}
		this.result.set({ hint: findHint(draft.rack, draft.melds, draft.melded) });
		this.cooling.set(true);
		this.hideTimer = setTimeout(() => this.result.set(null), HINT_SHOWN_MS);
		this.coolTimer = setTimeout(() => this.cooling.set(false), HINT_COOLDOWN_MS);
	}
}

function suggested(hint: Hint | null): readonly TileId[] {
	if (!hint) {
		return [];
	}
	return hint.kind === "extend" ? [hint.tile] : hint.tiles;
}
