import {
	computed,
	effect,
	inject,
	Injectable,
	InjectionToken,
	linkedSignal,
	signal,
	untracked,
} from "@angular/core";
import { type MeldBadge, meldBadges } from "../../game/badges";
import {
	check,
	type Draft,
	dropTiles,
	hasMoved,
	type MoveTarget,
	orderRack,
	refreshDraft,
	reset,
	sameTable,
	type SortBy,
	sortOrder,
	splitMeld,
	startDraft,
	type Table,
	toPlayMessage,
	undo,
} from "../../game/draft";
import { problemText } from "../../game/problem-text";
import { mergeOrder, moveInOrder } from "../../game/rack-order";
import { groupRack, rackBreaks } from "../../game/rack-sets";
import type { TileId } from "../../game/tiles";
import { GameSocket } from "../../shared/api/game-socket";
import type { GameAction, LobbyStatus, StateMessage } from "../../shared/api/protocol";
import { OnlineService } from "../../shared/connection/online.service";
import { TEXT } from "../../shared/text";
import { RoomConnection } from "../room-shell/room-connection";
import { gameOver, isMyTurn, type MainAction, type MeldEnd, players, seatName } from "./game-view";
import { iRanOutOfTime } from "./turn-events";

/** The part of `Storage` that the store uses. */
export type RackStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Gets the storage for the rack order. A function, because reading `sessionStorage` can throw. */
export const RACK_STORAGE = new InjectionToken<() => RackStorage>("RACK_STORAGE", {
	providedIn: "root",
	factory: () => () => sessionStorage,
});

/**
 * Where tiles are put. `index` is the gap in the list as it is shown, from 0 to its length, so it
 * also counts the tiles that are being moved. `meld` is an index in `GameStore.table`.
 */
export type DropTarget =
	| { readonly kind: "meld"; readonly meld: number; readonly index: number }
	| { readonly kind: "newMeld" }
	| { readonly kind: "rack"; readonly index: number };

/** Why tiles change their places: I moved some, I took moves back, or I sorted my rack. */
export type ChangeCause = "move" | "undo" | "sort";

/**
 * Runs a change of the places of tiles, with something around it. It must call `change` at once.
 * `tiles` are those that I moved myself: others may only make room.
 */
export type ChangeWrapper = (
	cause: ChangeCause,
	change: () => void,
	tiles: readonly TileId[],
) => void;

/** What I did last on the table or in my rack. */
export interface LatestMove {
	/** The first tile that moved. After a split, the first one of the second part. */
	readonly tile: TileId;
	/** After a split: the index of the first part in `GameStore.table`. The second is the next one. */
	readonly split?: number;
}

/** What I add to the server's state. */
interface Board {
	readonly code: string;
	readonly status: LobbyStatus | null;
	/** All tiles that the server has in my rack, in my order. Also those I moved to the table. */
	readonly order: readonly TileId[];
	/** My turn, or `null` when it isn't. */
	readonly draft: Draft | null;
	readonly selection: ReadonlySet<TileId>;
	/** The runs and groups that the last sort found in my rack. Another order forgets them. */
	readonly sets: readonly (readonly TileId[])[];
}

const NO_BOARD: Board = {
	code: "",
	status: null,
	order: [],
	draft: null,
	selection: new Set(),
	sets: [],
};

/** What each way to sort is followed by. */
const NEXT_SORT: Record<SortBy, SortBy> = { color: "number", number: "sets", sets: "color" };

/** Joins the server's state with my turn, my rack order and my selection. For one game screen. */
@Injectable()
export class GameStore {
	private readonly connection = inject(RoomConnection);
	private readonly network = inject(OnlineService);
	private readonly socket = inject(GameSocket);
	private readonly storage = inject(RACK_STORAGE);

	private readonly state = this.connection.state;

	/**
	 * Whether I can do anything now. Without a connection the table and my rack are read-only, and
	 * my turn stays as it is.
	 */
	readonly connected = computed(() => this.connection.online() && this.network.online());

	private readonly board = linkedSignal<StateMessage | null, Board>({
		source: this.state,
		computation: (state, previous) =>
			this.nextBoard(state, previous?.source ?? null, previous?.value ?? NO_BOARD),
	});
	/** My turn as it is now, or `null` when it isn't mine. A new object for every change. */
	readonly draft = computed(() => this.board().draft);
	private readonly checked = computed(() => {
		const draft = this.draft();
		return draft && check(draft);
	});

	/** My turn is on its way to the server. Any answer or change of the connection ends that. */
	private readonly pending = linkedSignal({
		source: () => [this.state(), this.socket.lastError(), this.socket.status()],
		computation: () => false,
	});
	/** Whether the server still has to answer how I ended my turn. */
	readonly awaitingAnswer = this.pending.asReadonly();
	/** Whether the server would take a draw now: with moved tiles, these go back first. */
	readonly canDraw = computed(() => this.draft() !== null && !this.pending() && this.connected());
	/** I want to draw, but moved tiles. The question goes when I can't draw any more. */
	private readonly askingDraw = linkedSignal({
		source: this.canDraw,
		computation: () => false,
	});
	private readonly nextSort = signal<SortBy>("color");
	private readonly lastMoved = signal<LatestMove | null>(null);

	/** Whether another player is moving tiles, so that `table` isn't the real one yet. */
	readonly arranging = computed(() => this.connection.arranging() !== null);
	/**
	 * The melds to show: mine in my turn, and otherwise those that another player is arranging. It can
	 * hold empty melds, so that a move doesn't change the index of the others. A split does: the melds
	 * after it go up by one. A new state with the same melds changes nothing here.
	 */
	readonly table = computed<Table>(
		() =>
			this.draft()?.melds ??
			this.connection.arranging()?.table ??
			this.state()?.game?.table ??
			[],
		{ equal: sameTable },
	);
	/** The tiles in `table` that another player put there and can still take back. */
	readonly placing = computed((): ReadonlySet<TileId> => {
		const real = new Set(this.state()?.game?.table.flat());
		const table = this.connection.arranging()?.table ?? [];
		return new Set(table.flat().filter((id) => !real.has(id)));
	});
	/** The tiles in my rack, in my order. */
	readonly rack = computed(() => this.draft()?.rack ?? this.board().order);
	/** The selected tiles. */
	readonly selection = computed(() => this.board().selection);
	/** The tiles I put on the table in this turn. */
	readonly playedTiles = computed((): ReadonlySet<TileId> => {
		const draft = this.draft();
		const mine = new Set(draft?.startRack);
		return new Set(draft?.melds.flat().filter((id) => mine.has(id)));
	});
	/** Whether it is my turn. */
	readonly isMyTurn = computed(() => this.draft() !== null);
	/** Whether I can change the table. */
	readonly editable = computed(() => this.isMyTurn() && this.connected());
	/** Every player in seat order, me included. */
	readonly players = computed(() => {
		const state = this.state();
		return state ? players(state) : [];
	});
	/** How many tiles are left to draw. */
	readonly pool = computed(() => this.state()?.game?.pool ?? 0);
	/** What is wrong with a meld, by its index in `table`. */
	readonly meldProblems = computed((): ReadonlyMap<number, string> => {
		const draft = this.draft();
		const texts = new Map<number, string>();
		for (const problem of this.checked()?.problems ?? []) {
			if (draft && problem.meld !== undefined && !texts.has(problem.meld)) {
				texts.set(problem.meld, problemText(problem, draft));
			}
		}
		return texts;
	});
	/** The badge of each meld in `table`. Without my turn there are none. */
	readonly badges = computed((): readonly (MeldBadge | null)[] => {
		const draft = this.draft();
		return draft ? meldBadges(draft) : [];
	});
	/** The melds in `table` that I may take apart or move as a whole now. */
	readonly movableMelds = computed(
		(): ReadonlySet<number> =>
			new Set(this.table().flatMap((meld, index) => (this.canLift(meld) ? [index] : []))),
	);
	/** The tiles of my rack with a small gap before them, after a sort into sets. */
	readonly rackBreaks = computed(() => rackBreaks(this.rack(), this.board().sets));
	/** Whether to ask me if I really want to take my tiles back and draw. */
	readonly drawQuestion = computed(() => {
		const draft = this.draft();
		return this.askingDraw() && draft !== null && hasMoved(draft);
	});
	private readonly connectionProblem = computed(() => {
		if (!this.network.online()) {
			return TEXT.common.offline;
		}
		return this.connection.online() ? null : TEXT.common.reconnecting;
	});
	/** What the main button does now, or whom I wait for. */
	readonly mainAction = computed((): MainAction => {
		const state = this.state();
		const draft = this.draft();
		if (!draft) {
			return {
				kind: "waiting",
				name: state?.game ? seatName(state, state.game.turn_seat) : "",
			};
		}
		const kind = hasMoved(draft) ? "end" : "draw";
		const offline = this.connectionProblem();
		const toFix = kind === "end" && offline === null ? this.meldProblems().size : 0;
		// What is wrong with a meld is said at the meld. Here those are only counted.
		const problem =
			kind === "end" && toFix === 0
				? this.checked()?.problems.find(({ meld }) => meld === undefined)
				: undefined;
		const reason = offline ?? (problem ? problemText(problem, draft) : null);
		return { kind, toFix, reason, blocked: toFix > 0 || reason !== null || this.pending() };
	});
	/** What my first melds are worth so far, or `null` when that doesn't matter. */
	readonly firstMeld = computed(() => {
		const draft = this.draft();
		return draft && !draft.melded ? (this.checked()?.firstMeldValue ?? 0) : null;
	});
	/** Whether there is a move to take back. */
	readonly canUndo = computed(
		() => this.connected() && !this.pending() && (this.draft()?.history.length ?? 0) > 0,
	);
	/** What the next `toggleSort` sorts by. */
	readonly sortBy = this.nextSort.asReadonly();
	/** The end of the game, or `null` before it. */
	readonly result = computed(() => {
		const state = this.state();
		return state && gameOver(state);
	});
	/** Whether I am the host, who alone may start a rematch. */
	readonly isHost = computed(() => {
		const state = this.state();
		return state !== null && state.lobby.host_seat === state.you.seat;
	});
	/** Whether this game has hints. Its creator chose that, and an older server doesn't say it. */
	readonly hintsOffered = computed(() => this.state()?.lobby.hints !== false);
	private readonly status = computed(() => this.state()?.lobby.status);
	/** A rematch is asked for. Another state of the same end, such as someone who leaves, changes nothing. */
	private readonly askedRematch = linkedSignal({
		source: () => [this.status(), this.socket.lastError(), this.socket.status()],
		computation: () => false,
	});
	/** Whether the server still has to answer my wish for a rematch. */
	readonly rematchPending = this.askedRematch.asReadonly();
	/** My latest move. A new object for every one. */
	readonly moved = this.lastMoved.asReadonly();

	/** Every change that I make to the places of tiles goes through this. */
	private commit: ChangeWrapper = (_, change) => change();

	constructor() {
		effect(() => this.saveOrder(this.board()));
	}

	/** Puts something around every change that I make, such as motion. */
	wrapChanges(wrapper: ChangeWrapper): void {
		this.commit = wrapper;
	}

	/**
	 * A tile was pressed. `extend` adds it to the selection or takes it out. Otherwise, with other
	 * tiles selected, the tile stands for its meld or for the rack.
	 */
	pressTile(id: TileId, extend: boolean, end: MeldEnd): void {
		const { selection, order } = this.board();
		const meld = this.table().findIndex((tiles) => tiles.includes(id));
		if (!this.connected() || (meld >= 0 ? !this.isMyTurn() : !order.includes(id))) {
			return;
		}
		if (extend || selection.has(id)) {
			const next = new Set(selection);
			if (!next.delete(id)) {
				next.add(id);
			}
			this.select(next);
		} else if (selection.size === 0) {
			this.select([id]);
		} else if (meld >= 0) {
			this.pressMeld(meld, end);
		} else if (!this.move(this.selectedInOrder(), { kind: "rack" })) {
			this.select([id]);
		}
	}

	/** Adds the selected tiles at one end of a meld. */
	pressMeld(meld: number, end: MeldEnd): void {
		this.pressGap(meld, end === "start" ? 0 : (this.table()[meld]?.length ?? 0));
	}

	/** Puts the selected tiles before the tile that is at `index` in a meld now. */
	pressGap(meld: number, index: number): void {
		this.place(this.selectedInOrder(), { kind: "meld", meld, index });
	}

	/** Starts a meld with the selected tiles. */
	pressNewMeld(): void {
		this.place(this.selectedInOrder(), { kind: "newMeld" });
	}

	/**
	 * Puts the selected tiles before a tile of my rack, or at its end for `null`. That works for
	 * rack tiles at any time, and for tiles on the table when I played them in this turn.
	 */
	pressRack(before: TileId | null): void {
		this.moveToRack(this.selectedInOrder(), before);
	}

	/** Selects a whole meld, or nothing when it is selected already. */
	selectMeld(meld: number): void {
		const tiles = this.table()[meld] ?? [];
		if (this.editable()) {
			const { selection } = this.board();
			const same = selection.size === tiles.length && tiles.every((id) => selection.has(id));
			this.select(same ? [] : tiles);
		}
	}

	/** Selects nothing. */
	clearSelection(): void {
		this.select([]);
	}

	/** Splits a meld before the tile that is at `index` now. The second part comes right after it. */
	split(meld: number, index: number): void {
		const draft = this.draft();
		const tiles = this.table()[meld] ?? [];
		if (!draft || !this.canLift(tiles)) {
			return;
		}
		const next = splitMeld(draft, meld, index);
		if (next !== draft) {
			// Only one tile counts as moved, so a split is one sound. The others still glide.
			this.changeDraft("move", () => next, [tiles[index]]);
			this.lastMoved.set({ tile: tiles[index], split: meld });
		}
	}

	/**
	 * Moves tiles to a place, in the order given, or to the one place in the meld where they make it
	 * valid. A whole meld joins another one like this. Returns whether anything changed.
	 */
	place(ids: readonly TileId[], target: DropTarget): boolean {
		const moving = new Set(ids);
		switch (target.kind) {
			case "meld": {
				const { meld, index } = target;
				const before = this.table()[meld]?.slice(0, index) ?? [];
				const leaving = before.filter((id) => moving.has(id)).length;
				return this.move(ids, { kind: "meld", meld, index: index - leaving });
			}
			case "newMeld":
				return this.move(ids, { kind: "newMeld" });
			case "rack": {
				const rack = this.rack();
				const before = rack.slice(target.index).find((id) => !moving.has(id)) ?? null;
				const next = moveInOrder(rack, ids, before);
				const same = next.length === rack.length && next.every((id, i) => id === rack[i]);
				return !same && this.moveToRack(ids, before);
			}
		}
	}

	/**
	 * Whether I may pick these tiles up together: my rack at any time, on my turn also the tiles I
	 * played in it, and all others on the table once I have melded. Nothing without a connection.
	 */
	canLift(ids: readonly TileId[]): boolean {
		const rack = this.rack();
		const draft = this.pending() ? null : this.draft();
		const played = this.playedTiles();
		const table = draft?.melded ? draft.melds.flat() : [];
		return (
			this.connected() &&
			ids.length > 0 &&
			ids.every(
				(id) =>
					rack.includes(id) || (draft !== null && played.has(id)) || table.includes(id),
			)
		);
	}

	/** Whether these tiles may be dropped on this kind of place now. */
	canPlace(ids: readonly TileId[], kind: DropTarget["kind"]): boolean {
		if (kind !== "rack") {
			return this.editable() && !this.pending();
		}
		const { order } = this.board();
		return this.connected() && ids.every((id) => order.includes(id));
	}

	/** The tiles that go along when this one is dragged: the whole selection when it is in it. */
	dragIds(id: TileId): readonly TileId[] {
		return this.selection().has(id) ? this.selectedInOrder() : [id];
	}

	/** Takes back my last move. */
	undo(): void {
		if (this.canUndo()) {
			this.changeDraft("undo", undo);
		}
	}

	/** Takes back all my moves. */
	reset(): void {
		if (this.canUndo()) {
			this.changeDraft("undo", reset);
		}
	}

	/** Sorts my rack: by colour, the next time by number, then into sets, and so on. */
	toggleSort(): void {
		if (!this.connected()) {
			return;
		}
		const by = this.nextSort();
		const rack = this.rack();
		const sets = by === "sets" ? groupRack(rack).sets : [];
		this.setOrder(sortOrder(this.board().order, rack, by), "sort", sets);
		this.nextSort.set(NEXT_SORT[by]);
	}

	/** Draws a tile, or asks first when that would take back what I moved. */
	requestDraw(): void {
		if (this.canDraw() && this.mainAction().kind === "end") {
			this.askingDraw.set(true);
		} else {
			this.draw();
		}
	}

	/** The answer to `drawQuestion`. Yes takes my tiles back and draws. */
	answerDraw(yes: boolean): void {
		const asked = this.drawQuestion();
		this.askingDraw.set(false);
		if (asked && yes) {
			this.reset();
			this.draw();
		}
	}

	/** Ends my turn by drawing a tile. */
	draw(): void {
		const action = this.mainAction();
		if (action.kind === "draw" && !action.blocked) {
			this.send({ type: "draw" });
		}
	}

	/** Ends my turn with the table as it is now. */
	endTurn(): void {
		const action = this.mainAction();
		const draft = this.draft();
		if (draft && action.kind === "end" && !action.blocked) {
			this.send(toPlayMessage(draft));
		}
	}

	/** Asks for a new game with the same players, once. Only for the host, after the end. */
	rematch(): void {
		const possible = this.result() !== null && this.isHost() && this.connected();
		if (possible && !this.rematchPending()) {
			this.socket.send({ type: "rematch" });
			this.askedRematch.set(true);
		}
	}

	private send(message: GameAction): void {
		this.socket.send(message);
		this.pending.set(true);
	}

	/** Puts tiles of mine before a tile of my rack, or at its end. Returns whether that is allowed. */
	private moveToRack(ids: readonly TileId[], before: TileId | null): boolean {
		const { order } = this.board();
		if (!this.connected() || ids.length === 0 || ids.some((id) => !order.includes(id))) {
			return false;
		}
		const played = this.playedTiles();
		if (ids.some((id) => played.has(id)) && !this.move(ids, { kind: "rack" })) {
			return false;
		}
		const next = moveInOrder(order, ids, before);
		const same = next.every((id, index) => id === order[index]);
		this.setOrder(next, "move", same ? this.board().sets : [], same ? [] : ids);
		this.select([]);
		this.lastMoved.set({ tile: ids[0] });
		return true;
	}

	/** Moves tiles in my turn. Returns whether anything changed. */
	private move(ids: readonly TileId[], to: MoveTarget): boolean {
		const draft = this.draft();
		if (!draft || !this.connected() || this.pending()) {
			return false;
		}
		const next = dropTiles(draft, ids, to);
		if (next === draft) {
			return false;
		}
		this.changeDraft("move", () => next, ids);
		this.lastMoved.set({ tile: ids[0] });
		return true;
	}

	/** Changes my turn. The selection was for the table as it was, so it goes. */
	private changeDraft(
		cause: ChangeCause,
		change: (draft: Draft) => Draft,
		tiles: readonly TileId[] = [],
	): void {
		const update = () =>
			this.board.update((board) => ({
				...board,
				draft: board.draft && change(board.draft),
				selection: new Set(),
			}));
		this.commit(cause, update, tiles);
	}

	/** The selection as it is on the screen: the table first, then the rack. */
	private selectedInOrder(): TileId[] {
		const { selection } = this.board();
		return [...this.table().flat(), ...this.rack()].filter((id) => selection.has(id));
	}

	private select(ids: Iterable<TileId>): void {
		this.board.update((board) => ({ ...board, selection: new Set(ids) }));
	}

	private setOrder(
		order: readonly TileId[],
		cause: ChangeCause,
		sets: Board["sets"],
		tiles: readonly TileId[] = [],
	): void {
		const update = () =>
			this.board.update((board) => ({
				...board,
				order,
				sets,
				draft: board.draft && orderRack(board.draft, order),
			}));
		this.commit(cause, update, tiles);
	}

	private nextBoard(state: StateMessage | null, before: StateMessage | null, last: Board): Board {
		if (!state) {
			return NO_BOARD;
		}
		const { code, status } = state.lobby;
		const same = last.code === code;
		// A rematch deals new tiles, so the old order means nothing.
		const rematch = same && last.status === "finished" && status === "playing";
		const known = rematch ? [] : same ? last.order : this.loadOrder(code);
		const order = mergeOrder(known, state.you.rack);
		// Then nothing of that turn is left, also when I was away and it is my turn again.
		const timedOut = iRanOutOfTime(before, state);

		let draft: Draft | null = null;
		if (isMyTurn(state)) {
			const mine = { you: { ...state.you, rack: order }, game: state.game };
			const goesOn = same && !timedOut && last.draft;
			draft = goesOn ? refreshDraft(goesOn, mine) : startDraft(mine);
		}
		const usable = new Set([...order, ...(draft?.melds.flat() ?? [])]);
		const kept = same && !rematch;
		const selection = new Set(
			kept && !timedOut ? [...last.selection].filter((id) => usable.has(id)) : [],
		);
		const sets = kept ? last.sets : [];
		return { code, status, order, draft, selection, sets };
	}

	private loadOrder(code: string): TileId[] {
		try {
			const saved: unknown = JSON.parse(this.storage().getItem(storageKey(code)) ?? "[]");
			return Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : [];
		} catch {
			// Storage is blocked, or the text is not JSON.
			return [];
		}
	}

	private saveOrder({ code, status, order }: Board): void {
		if (status === null) {
			return;
		}
		untracked(() => {
			try {
				if (status === "playing") {
					this.storage().setItem(storageKey(code), JSON.stringify(order));
				} else {
					this.storage().removeItem(storageKey(code));
				}
			} catch {
				// Storage is blocked or full: the order still holds until the page closes.
			}
		});
	}
}

function storageKey(code: string): string {
	return `rq-rack-${code}`;
}
