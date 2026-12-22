import { computed, DOCUMENT, effect, inject, Injectable } from "@angular/core";
import { GameSocket } from "../../shared/api/game-socket";
import { RoomConnection } from "../room-shell/room-connection";

/**
 * Lets the browser ask before the tab is closed or reloaded, only while a game is running. For one
 * game screen.
 */
@Injectable()
export class LeaveGuard {
	private readonly connection = inject(RoomConnection);
	private readonly socket = inject(GameSocket);

	constructor() {
		const window = inject(DOCUMENT).defaultView;
		// The socket is closed when I left, and when the connection was given up.
		const active = computed(
			() =>
				this.connection.state()?.lobby.status === "playing" &&
				this.socket.status() !== "closed",
		);
		effect((onCleanup) => {
			if (active() && window) {
				const ask = (event: Event) => event.preventDefault();
				window.addEventListener("beforeunload", ask);
				onCleanup(() => window.removeEventListener("beforeunload", ask));
			}
		});
	}
}
