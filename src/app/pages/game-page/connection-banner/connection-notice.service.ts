import { computed, effect, inject, Injectable, signal, untracked } from "@angular/core";
import { OnlineService } from "../../../shared/connection/online.service";
import { TEXT } from "../../../shared/text";
import { RoomConnection } from "../../room-shell/room-connection";

/** How long "Back online" stays. */
export const BACK_MS = 2000;

/** Says in a few words how the connection is, when that matters. For one game screen. */
@Injectable()
export class ConnectionNotice {
	private readonly connection = inject(RoomConnection);
	private readonly network = inject(OnlineService);

	private readonly back = signal(false);
	/** There was a game on the screen when the connection went. */
	private lost = false;

	/** The most important thing to say, or `null` when all is well or given up. */
	readonly text = computed(() => {
		if (this.connection.failure() !== null) {
			return null;
		}
		if (!this.network.online()) {
			return TEXT.common.offline;
		}
		if (this.connection.reconnecting()) {
			return TEXT.common.reconnecting;
		}
		return this.back() ? TEXT.common.backOnline : null;
	});

	constructor() {
		effect(() => {
			const reconnecting = this.connection.reconnecting();
			const open = this.connection.online();
			const network = this.network.online();
			untracked(() => this.follow(reconnecting, open, network));
		});
		effect((onCleanup) => {
			if (this.back()) {
				const timer = setTimeout(() => this.back.set(false), BACK_MS);
				onCleanup(() => clearTimeout(timer));
			}
		});
	}

	private follow(reconnecting: boolean, open: boolean, network: boolean): void {
		if (reconnecting) {
			this.lost = this.connection.state() !== null;
		} else if (!open) {
			// A first connection, or none any more.
			this.lost = false;
		}
		const isBack = open && network;
		this.back.set(isBack && (this.lost || this.back()));
		if (isBack) {
			this.lost = false;
		}
	}
}
