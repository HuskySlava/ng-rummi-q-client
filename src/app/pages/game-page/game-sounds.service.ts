import { computed, effect, inject, Injectable, untracked } from "@angular/core";
import type { TileId } from "../../game/tiles";
import type { StateMessage } from "../../shared/api/protocol";
import { SoundService } from "../../shared/sound/sound.service";
import { RoomConnection } from "../room-shell/room-connection";
import { DragService } from "./drag/drag.service";
import { GameStore } from "./game-store";
import { cuesFor } from "./motion/game-cues";
import { GameMotion, type MotionMoment } from "./motion/game-motion";
import { TurnClock } from "./turn-clock.service";

/** The clock ticks from this many seconds on. */
const TICKS_FROM = 5;

/**
 * The one place that says which sound belongs to what happens in the game. The sounds of tiles go
 * along with their motion: a drop is heard when the tile lands. For one game screen.
 */
@Injectable()
export class GameSounds {
	private readonly clock = inject(TurnClock);
	private readonly connection = inject(RoomConnection);
	private readonly drag = inject(DragService);
	private readonly sound = inject(SoundService);
	private readonly store = inject(GameStore);

	private last: StateMessage | null = null;
	/** The connection was lost, so the next state brings old news. */
	private resuming = false;
	/** The latest state that only says where the game is. What it brings is silent. */
	private baseline: StateMessage | null = null;

	private selected: ReadonlySet<TileId> = new Set();
	/** The latest touch whose click came already. */
	private usedTap: readonly TileId[] = [];
	/** The second that ticked last, together with its turn. */
	private ticked = "";

	constructor() {
		inject(GameMotion).listen((moment) => this.follow(moment));
		effect(() => {
			if (this.connection.reconnecting()) {
				this.resuming = true;
			}
		});
		effect(() => {
			const state = this.connection.state();
			untracked(() => this.compare(state));
		});
		const lifted = computed(() => this.drag.dragged().length > 0);
		effect(() => {
			if (lifted()) {
				untracked(() => this.sound.play("pickup"));
			}
		});
		effect(() => {
			const selection = this.store.selection();
			untracked(() => this.select(selection));
		});
		effect(() => {
			const left = this.clock.secondsLeft();
			const turn = this.clock.endsAt();
			// Without a connection I couldn't do anything about it.
			const counts = this.store.isMyTurn() && this.store.connected();
			if (counts && left !== null && left > 0 && left <= TICKS_FROM) {
				untracked(() => this.tick(`${turn} ${left}`));
			}
		});
	}

	private follow(moment: MotionMoment): void {
		switch (moment.kind) {
			case "moved":
				this.sound.play("drop");
				break;
			case "placed":
				this.sound.play("opponentPlay");
				break;
			case "played":
			case "drawn":
				if (moment.state !== this.baseline) {
					this.sound.play(moment.kind === "played" ? "opponentPlay" : "draw");
				}
				break;
			case "invalid":
				this.sound.play("invalid");
				break;
		}
	}

	/** Plays what a new state says about the turn and the end. */
	private compare(state: StateMessage | null): void {
		const last = this.last;
		this.last = state;
		if (!state) {
			return;
		}
		if (this.resuming || last?.lobby.code !== state.lobby.code) {
			this.resuming = false;
			this.baseline = state;
			return;
		}
		if (cuesFor(last, state).some((cue) => cue.kind === "turn" && cue.mine)) {
			this.sound.play("myTurn");
		}
		if (!last.result && state.result) {
			this.sound.play(state.result.winner_seat === state.you.seat ? "win" : "lose");
		}
	}

	/** A finger that holds still lifts a tile and then selects it. That is one sound. */
	private select(selection: ReadonlySet<TileId>): void {
		const added = [...selection].filter((id) => !this.selected.has(id));
		this.selected = selection;
		const tap = this.drag.tapped();
		const heard = new Set([...this.drag.dragged(), ...(tap === this.usedTap ? [] : tap)]);
		this.usedTap = tap;
		if (added.some((id) => !heard.has(id))) {
			this.sound.play("pickup");
		}
	}

	private tick(second: string): void {
		if (second !== this.ticked) {
			this.ticked = second;
			this.sound.play("tick");
		}
	}
}
