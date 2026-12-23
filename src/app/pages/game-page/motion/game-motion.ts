import {
	DestroyRef,
	effect,
	ElementRef,
	inject,
	Injectable,
	signal,
	untracked,
} from "@angular/core";
import type { Table } from "../../../game/draft";
import type { TileId } from "../../../game/tiles";
import type { StateMessage } from "../../../shared/api/protocol";
import { type Box, boxOf, tileIn } from "../../../shared/motion/flip-math";
import {
	DEAL_STAGGER,
	EASE_SPRING,
	PLAY_STAGGER,
	SORT_STAGGER,
	T_BASE,
	T_SLOW,
} from "../../../shared/motion/motion-tokens";
import { type ItemMotion, MotionService } from "../../../shared/motion/motion.service";
import { RoomConnection } from "../../room-shell/room-connection";
import { GameStore } from "../game-store";
import { type Cue, cuesFor, tableChange } from "./game-cues";

const NO_TILES: ReadonlySet<TileId> = new Set();

/** A moment of the motion that something else can go along with. */
export type MotionMoment =
	/** A tile that I moved is at its new place. */
	| { readonly kind: "moved" }
	/** A tile that another player played, or that I drew, is at its place. `state` brought it. */
	| { readonly kind: "played" | "drawn"; readonly state: StateMessage }
	/** A tile that another player put down, and can still take back, is at its place. */
	| { readonly kind: "placed" }
	/** The melds that are wrong are shown, all at once. */
	| { readonly kind: "invalid" };

/** A table of the server as it was shown. */
interface Shown {
	readonly table: Table;
	/** Who was arranging it, or `null` for the real table. */
	readonly seat: number | null;
}

const NOTHING: Shown = { table: [], seat: null };

/**
 * Turns what happens in the game into motion: my own moves, and what the server says about the
 * others. For one game screen, whose elements it finds by their `data-motion-key`.
 */
@Injectable()
export class GameMotion {
	private readonly connection = inject(RoomConnection);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly motion = inject(MotionService);
	private readonly store = inject(GameStore);

	private readonly glowing = signal(NO_TILES);
	/** Another one each time the glow ends, so a tile that lands after that doesn't glow. */
	private glow = {};
	private readonly delays = signal<ReadonlyMap<number, number>>(new Map());

	/**
	 * The tiles that another player put on the table, once they are there. They stay until I move a
	 * tile or the next move comes.
	 */
	readonly played = this.glowing.asReadonly();
	/** How long the tile count of a seat waits before it rolls, in ms. Without an entry: not. */
	readonly countDelay = this.delays.asReadonly();

	private last: StateMessage | null = null;
	/** What the server showed last, also between two states. My own turn isn't in it. */
	private shown = NOTHING;
	/** The tiles that I moved and that are still on their way. */
	private readonly moving = new Set<TileId>();
	private tell: (moment: MotionMoment) => void = () => undefined;
	/** Refusals up to this count are old. */
	private seenRefusals = untracked(this.connection.refusal)?.count ?? 0;

	constructor() {
		this.store.wrapChanges((cause, change, tiles) => {
			if (cause !== "sort") {
				this.endGlow();
			}
			if (cause === "undo") {
				// What is still on its way turns around, so it never gets to where I put it.
				this.moving.clear();
			}
			tiles.forEach((id) => this.moving.add(id));
			this.flip(change, () =>
				cause === "sort"
					? this.staggeredRack()
					: tiles.map((id) => [id, { onLand: () => this.landed(id) }]),
			);
		});
		// Runs before the page draws what is new, so the old places can still be measured. A state and
		// the table that someone arranges can both be new, and then they are one change.
		effect(() => {
			const state = this.connection.state();
			const arranging = this.connection.arranging();
			untracked(() => {
				const { last, shown } = this;
				this.last = state;
				this.shown = {
					table: arranging?.table ?? state?.game?.table ?? [],
					seat: arranging?.seat ?? null,
				};
				const another = last?.lobby.code !== state?.lobby.code;
				if (another) {
					// Another game has tiles with the same ids.
					this.endGlow();
				}
				if (state) {
					this.show(last, state, another ? NOTHING : shown);
				}
			});
		});
		effect(() => {
			const refusal = this.connection.refusal();
			untracked(() => {
				if (refusal && refusal.count > this.seenRefusals) {
					this.seenRefusals = refusal.count;
					if (refusal.error.code === "invalid_play") {
						this.shakeRefused();
					}
				}
			});
		});
		inject(DestroyRef).onDestroy(() => this.motion.cancelAll());
	}

	/** Sets who is told when tiles land and when melds are shown to be wrong. */
	listen(listener: (moment: MotionMoment) => void): void {
		this.tell = listener;
	}

	/**
	 * Lets tiles go that were in the air. They start from these boxes, and go to their new place
	 * when the drop was good, or back to the old one.
	 */
	release(from: ReadonlyMap<TileId, Box>, dropped: boolean): void {
		const easing = dropped ? { easing: EASE_SPRING } : {};
		this.flip(
			() => undefined,
			() => [...from].map(([id, box]) => [id, { from: () => box, ...easing }]),
		);
	}

	/** Shakes the melds that stop my turn from ending. */
	shakeProblems(): void {
		this.shakeMelds([...this.store.meldProblems().keys()]);
	}

	/** Scrolls to a meld and its problem text, and lets the meld pulse once. */
	showMeld(index: number): void {
		const meld = this.find(`[data-meld="${index}"]`);
		const whole = meld?.closest("app-table-meld");
		if (!meld || !whole) {
			return;
		}
		const smooth = !untracked(this.motion.reduced);
		const away = isCutOff(whole);
		// The DOM of the tests can't scroll.
		if (typeof whole.scrollIntoView === "function") {
			whole.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" });
		}
		// Not before it is there to be seen.
		this.motion.pulse(meld, away && smooth ? T_SLOW : 0);
	}

	private shakeRefused(): void {
		const bad = [...this.store.meldProblems().keys()];
		if (bad.length > 0) {
			this.shakeMelds(bad);
			return;
		}
		// The server knows better, so it must be about what I put down.
		const mine = this.store.playedTiles();
		const touched = this.store
			.table()
			.flatMap((meld, index) => (meld.some((id) => mine.has(id)) ? [index] : []));
		this.shakeMelds(touched);
	}

	private endGlow(): void {
		this.glow = {};
		this.glowing.set(NO_TILES);
	}

	private landed(id: TileId): void {
		if (this.moving.delete(id)) {
			this.tell({ kind: "moved" });
		}
	}

	private shakeMelds(melds: readonly number[]): void {
		if (melds.length > 0) {
			this.tell({ kind: "invalid" });
		}
		for (const index of melds) {
			const meld = this.find(`[data-meld="${index}"]`);
			if (meld) {
				this.motion.shake(meld);
			}
		}
	}

	/** Shows what a new state brings, or a new step of someone who arranges the table. */
	private show(prev: StateMessage | null, next: StateMessage, before: Shown): void {
		const items: [string, ItemMotion][] = [];
		const delays = new Map<number, number>();
		const cues = cuesFor(prev, next);
		if (cues.length > 0) {
			this.endGlow();
		}
		const { glow } = this;
		// Those are at their place already, so they don't fly a second time.
		const placed = new Set(before.seat === null ? [] : before.table.flat());
		for (const cue of cues) {
			switch (cue.kind) {
				case "deal":
					items.push(...this.fromPool(this.store.rack()));
					break;
				case "myDraw": {
					const onLand = () => this.tell({ kind: "drawn", state: next });
					items.push(...this.fromPool(cue.tiles, onLand));
					delays.set(next.you.seat, T_SLOW);
					break;
				}
				case "play": {
					this.glowing.set(new Set(cue.tiles.filter((id) => placed.has(id))));
					const tiles = cue.tiles.filter((id) => !placed.has(id));
					items.push(
						...this.fromPill(cue.seat, tiles, (id) => {
							if (glow === this.glow) {
								this.glowing.update((ids) => new Set([...ids, id]));
							}
							this.tell({ kind: "played", state: next });
						}),
					);
					break;
				}
				case "draw": {
					const from = this.tileAt("pool");
					const to = this.tileAt(`seat-${cue.seat}`);
					if (from && to) {
						this.motion.fly(from, to, { duration: T_SLOW });
						delays.set(cue.seat, T_SLOW);
					}
					break;
				}
				case "turn":
					if (cue.mine) {
						items.push(["main", { duration: T_BASE }]);
					}
					break;
			}
		}
		if (prev !== next) {
			this.delays.set(delays);
		}
		items.push(...this.arranged(next, before, cues));
		this.flip(
			() => undefined,
			() => items,
		);
	}

	/**
	 * What someone who arranges the table put there since the last time. What they took back flies to
	 * their pill at once, because its element goes with the next render.
	 */
	private arranged(
		state: StateMessage,
		before: Shown,
		cues: readonly Cue[],
	): [string, ItemMotion][] {
		if (cues.some((cue) => cue.kind === "deal")) {
			return [];
		}
		const { seat, table } = this.shown;
		const { came, went } = tableChange(before.table, table);
		if (before.seat !== null) {
			this.toPill(before.seat, went);
		}
		if (seat === null) {
			return [];
		}
		if (before.seat !== seat || cues.length > 0) {
			// The next move began.
			this.endGlow();
		}
		const real = new Set(state.game?.table.flat());
		return this.fromPill(
			seat,
			came.filter((id) => !real.has(id)),
			(id) => {
				// It can also end its way because it was taken back.
				if (this.shown.table.some((meld) => meld.includes(id))) {
					this.tell({ kind: "placed" });
				}
			},
		);
	}

	private fromPill(
		seat: number,
		tiles: readonly TileId[],
		landed: (id: TileId) => void,
	): [string, ItemMotion][] {
		const from = once(() => this.tileAt(`seat-${seat}`));
		return tiles.map((id, index) => [
			id,
			{
				from,
				delay: index * PLAY_STAGGER,
				duration: T_SLOW,
				onLand: () => landed(id),
			},
		]);
	}

	private toPill(seat: number, tiles: readonly TileId[]): void {
		const to = tiles.length > 0 ? this.tileAt(`seat-${seat}`) : null;
		for (const id of tiles) {
			const element = this.find(`[data-motion-key="${id}"]`);
			if (element && to) {
				const from = this.motion.boxOf(id) ?? boxOf(element);
				this.motion.fly(from, to, { copy: element, duration: T_SLOW });
			}
		}
	}

	private flip(
		change: () => void,
		items: () => readonly (readonly [string, ItemMotion])[],
	): void {
		// The pills and the marker glide without being stretched, although the pill on turn is larger.
		const seats = this.connection.state()?.seats ?? [];
		const bar = ["turn", ...seats.map(({ seat }) => `pill-${seat}`)].map(
			(key) => [key, { scale: false }] as const,
		);
		this.motion.flip(
			this.elements,
			change,
			() => new Map<string, ItemMotion>([...bar, ...items()]),
		);
	}

	private fromPool(tiles: readonly TileId[], onLand?: () => void): [string, ItemMotion][] {
		const from = once(() => this.tileAt("pool"));
		return tiles.map((id, index) => [
			id,
			{ from, copy: "back", delay: index * DEAL_STAGGER, duration: T_SLOW, onLand },
		]);
	}

	private staggeredRack(): [string, ItemMotion][] {
		return this.store.rack().map((id, index) => [id, { delay: index * SORT_STAGGER }]);
	}

	/** The box of a tile in the middle of a place in the top bar. */
	private tileAt(place: string): Box | null {
		const element = this.find(`[data-motion-place="${place}"]`);
		return element && tileIn(boxOf(element));
	}

	private find(selector: string): HTMLElement | null {
		return this.host.nativeElement.querySelector<HTMLElement>(selector);
	}

	private readonly elements = (): ReadonlyMap<string, HTMLElement> =>
		new Map(
			[...this.host.nativeElement.querySelectorAll<HTMLElement>("[data-motion-key]")].map(
				(element) => [element.getAttribute("data-motion-key") ?? "", element],
			),
		);
}

/** Whether a part of an element is scrolled out of its zone. */
function isCutOff(element: Element): boolean {
	const zone = element.closest("[data-motion-zone]")?.getBoundingClientRect();
	const { top, bottom } = element.getBoundingClientRect();
	return zone !== undefined && (top < zone.top || bottom > zone.bottom);
}

/** Asks only the first time.Measuring between two animations would lay the page out again. */
function once<T>(ask: () => T): () => T {
	let answer: { readonly value: T } | undefined;
	return () => (answer ??= { value: ask() }).value;
}
