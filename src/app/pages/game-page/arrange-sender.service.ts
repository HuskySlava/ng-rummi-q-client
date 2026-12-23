import { DestroyRef, effect, inject, Injectable, untracked } from "@angular/core";
import { type Draft, sameTable, type Table, toArrangeMessage } from "../../game/draft";
import { GameSocket } from "../../shared/api/game-socket";
import { GameStore } from "./game-store";

/** How long my table must stay the same before the others see it. */
export const ARRANGE_WAIT_MS = 150;
/** The least time between two messages: at most 4 a second. */
export const ARRANGE_GAP_MS = 250;

/**
 * Shows the other players my table while I build my turn. It sends the table once I pause, never
 * too often, and always the last change. For one game screen.
 */
@Injectable()
export class ArrangeSender {
	private readonly socket = inject(GameSocket);
	private readonly store = inject(GameStore);

	/** The start of the turn that `sent` belongs to. */
	private startTable: Table | null = null;
	/** The table that the others see. */
	private sent: Table = [];
	/** A table that they should see soon. */
	private next: Table | null = null;
	private wait: ReturnType<typeof setTimeout> | undefined;
	private gap: ReturnType<typeof setTimeout> | undefined;

	constructor() {
		effect(() => {
			const draft = this.store.draft();
			const free = this.isFree();
			untracked(() => this.follow(draft, free));
		});
		inject(DestroyRef).onDestroy(() => {
			this.cancel();
			clearTimeout(this.gap);
		});
	}

	/** Without a connection nothing arrives, and a turn that is on its way has the last table. */
	private isFree(): boolean {
		return this.store.connected() && !this.store.awaitingAnswer();
	}

	private follow(draft: Draft | null, free: boolean): void {
		if (draft && draft.startTable !== this.startTable) {
			// Another turn. The others see its start already.
			this.cancel();
			this.sent = draft.startTable;
		}
		this.startTable = draft?.startTable ?? null;
		if (!draft || !free) {
			this.cancel();
			return;
		}
		const { table } = toArrangeMessage(draft);
		if (sameTable(table, this.sent)) {
			this.cancel();
		} else if (!this.next || !sameTable(table, this.next)) {
			this.cancel();
			this.next = table;
			this.wait = setTimeout(() => {
				this.wait = undefined;
				this.send();
			}, ARRANGE_WAIT_MS);
		}
	}

	/** Sends what waits, unless it has to wait longer. The end of either time calls this. */
	private send(): void {
		const draft = this.store.draft();
		const table = this.next;
		if (!table || this.wait !== undefined || this.gap !== undefined) {
			return;
		}
		// The effect may not have run yet.
		if (!draft || draft.startTable !== this.startTable || !this.isFree()) {
			return;
		}
		this.next = null;
		this.sent = table;
		this.socket.send({ type: "arrange", table });
		this.gap = setTimeout(() => {
			this.gap = undefined;
			this.send();
		}, ARRANGE_GAP_MS);
	}

	private cancel(): void {
		clearTimeout(this.wait);
		this.wait = undefined;
		this.next = null;
	}
}
