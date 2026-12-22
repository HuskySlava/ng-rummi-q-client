import {
	computed,
	DestroyRef,
	DOCUMENT,
	effect,
	ElementRef,
	inject,
	Injectable,
	signal,
	untracked,
} from "@angular/core";
import type { Draft, MoveTarget } from "../../game/draft";
import {
	type CursorAt,
	type CursorKey,
	firstPlace,
	isCursorKey,
	legalPlaces,
	moveCursor,
} from "../../game/drop-cursor";
import { placeName, tileNames } from "../../game/spoken";
import type { TileId } from "../../game/tiles";
import { AnnounceService } from "../../shared/a11y/announce.service";
import { TEXT } from "../../shared/text";
import { DragService } from "./drag/drag.service";
import { type DropTarget, GameStore } from "./game-store";

/** Tiles that the keyboard picked up, and the places where they can go. */
interface Held {
	readonly ids: readonly TileId[];
	/** The tile that keeps the focus. */
	readonly tile: TileId;
	/** The turn that the places belong to. */
	readonly draft: Draft;
	readonly rows: readonly (readonly MoveTarget[])[];
	readonly at: CursorAt;
}

/**
 * Moves tiles with the keyboard: Space picks up, the arrow keys choose a place, Space or Enter
 * drops and Escape cancels. What may be lifted and what a drop does is the same as for a drag. For
 * one game screen.
 */
@Injectable()
export class KeyboardPlay {
	private readonly announce = inject(AnnounceService);
	private readonly document = inject(DOCUMENT);
	private readonly drag = inject(DragService);
	private readonly store = inject(GameStore);

	private readonly held = signal<Held | null>(null);
	/** Whether tiles are picked up. */
	readonly holding = computed(() => this.held() !== null);

	/** The keys that went down here. A button would take their release as a click. */
	private readonly used = new Set<string>();

	constructor() {
		const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
		// Before the tiles and the shortcuts, which leave alone what is used here.
		const capture = { capture: true };
		host.addEventListener("keydown", this.onKeyDown, capture);
		host.addEventListener("keyup", this.onKeyUp, capture);
		host.addEventListener("focusin", this.onFocus, capture);
		host.addEventListener("pointerdown", this.onPointer, capture);
		inject(DestroyRef).onDestroy(() => {
			host.removeEventListener("keydown", this.onKeyDown, capture);
			host.removeEventListener("keyup", this.onKeyUp, capture);
			host.removeEventListener("focusin", this.onFocus, capture);
			host.removeEventListener("pointerdown", this.onPointer, capture);
		});
		// Another turn or another table: the places are no longer right.
		effect(() => {
			const draft = this.store.draft();
			const connected = this.store.connected();
			untracked(() => {
				const held = this.held();
				if (held && (held.draft !== draft || !connected)) {
					this.cancel();
				}
			});
		});
	}

	private readonly onKeyDown = (event: KeyboardEvent): void => {
		const { key } = event;
		if (
			event.defaultPrevented ||
			event.ctrlKey ||
			event.altKey ||
			event.metaKey ||
			this.document.querySelector("dialog[open]")
		) {
			return;
		}
		const held = this.held();
		if (held) {
			this.pressHolding(event, held);
			return;
		}
		const tile = key === " " ? tileOf(event.target) : null;
		if (tile === null) {
			return;
		}
		this.use(event);
		if (event.repeat) {
			return;
		}
		if (event.shiftKey) {
			this.store.pressTile(tile, true, "end");
		} else {
			this.pickUp(tile);
		}
	};

	private readonly onKeyUp = (event: KeyboardEvent): void => {
		if (this.used.delete(event.key)) {
			event.preventDefault();
		}
	};

	private readonly onFocus = (event: Event): void => {
		const held = this.held();
		if (held && tileOf(event.target) !== held.tile) {
			this.cancel();
		}
	};

	private readonly onPointer = (): void => {
		if (this.held()) {
			this.cancel();
		}
	};

	private pressHolding(event: KeyboardEvent, held: Held): void {
		const { key } = event;
		if (key === "Tab") {
			// The focus moves on as always.
			this.cancel();
		} else if (key === "Escape") {
			this.use(event);
			this.cancel();
		} else if (key === " " || key === "Enter") {
			this.use(event);
			if (!event.repeat) {
				this.drop(held);
			}
		} else if (isCursorKey(key)) {
			this.use(event);
			this.move(held, key);
		}
	}

	private use(event: KeyboardEvent): void {
		event.preventDefault();
		if (event.key === " " || event.key === "Enter") {
			this.used.add(event.key);
		}
	}

	private pickUp(tile: TileId): void {
		const ids = this.store.dragIds(tile);
		const draft = this.store.draft();
		if (!draft) {
			this.announce.say(TEXT.spoken.notYourTurn);
			return;
		}
		const rows = this.store.canLift(ids)
			? legalPlaces(draft, ids)
					.map((row) => row.filter((to) => this.store.canPlace(ids, to.kind)))
					.filter((row) => row.length > 0)
			: [];
		if (rows.length === 0) {
			this.announce.say(TEXT.spoken.cantMove);
			return;
		}
		this.announce.say(TEXT.spoken.pickedUp(tileNames(ids)));
		this.show({ ids, tile, draft, rows, at: firstPlace(rows) });
	}

	private move(held: Held, key: CursorKey): void {
		this.show({ ...held, at: moveCursor(held.rows, held.at, key) });
	}

	/** Shows the cursor and says where it is. */
	private show(held: Held): void {
		this.held.set(held);
		this.drag.carry(held.ids, shownTarget(held));
		this.announce.say(placeName(targetOf(held), held.draft.melds));
	}

	/** The page says where the tiles went, and gives the focus to the first one there. */
	private drop(held: Held): void {
		this.putAway();
		if (!this.store.place(held.ids, shownTarget(held))) {
			this.announce.say(TEXT.spoken.cancelled);
		}
	}

	private cancel(): void {
		this.putAway();
		this.announce.say(TEXT.spoken.cancelled);
	}

	private putAway(): void {
		this.held.set(null);
		this.drag.carry([], null);
	}
}

function tileOf(target: EventTarget | null): TileId | null {
	const element = target instanceof Element ? target.closest("[data-tile]") : null;
	return element?.getAttribute("data-tile") ?? null;
}

function targetOf({ rows, at }: Held): MoveTarget {
	return rows[at.row][at.column];
}

/** The same place in the list as it is shown, which still has the held tiles in it. */
function shownTarget(held: Held): DropTarget {
	const to = targetOf(held);
	if (to.kind === "rack") {
		return { kind: "rack", index: held.draft.rack.length };
	}
	if (to.kind === "newMeld") {
		return to;
	}
	const meld = held.draft.melds[to.meld];
	const next = meld.filter((id) => !held.ids.includes(id))[to.index];
	return { ...to, index: next === undefined ? meld.length : meld.indexOf(next) };
}
