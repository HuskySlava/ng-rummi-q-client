import { ChangeDetectionStrategy, Component } from "@angular/core";
import { RouterOutlet } from "@angular/router";
import { GameSocket } from "../../shared/api/game-socket";
import { RoomConnection } from "./room-connection";

/**
 * Holds the lobby and the game, and gives both the same live connection.
 *
 * The socket is provided by the component and not by the route: Angular destroys a component's
 * providers when it goes away, so `GameSocket` closes itself when the player leaves both screens.
 */
@Component({
	selector: "app-room-shell",
	imports: [RouterOutlet],
	template: `<router-outlet />`,
	providers: [GameSocket, RoomConnection],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomShell {}
