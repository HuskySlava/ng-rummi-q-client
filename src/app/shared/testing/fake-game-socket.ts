// For specs only: the app must never import this file.
import { signal } from "@angular/core";
import type { GameSocket, SocketError, SocketStatus } from "../api/game-socket";
import type {
	ArrangeMessage,
	ArrangingMessage,
	ErrorCode,
	GameAction,
	SeatState,
	StateMessage,
} from "../api/protocol";
import { isStateMessage } from "../api/protocol-guards";
import { protocolExamples } from "./protocol-examples";

/** For specs only: a `GameSocket` without a network. The spec plays the server. */
export class FakeGameSocket implements Pick<
	GameSocket,
	"status" | "state" | "arranging" | "lastError" | "drops" | "connect" | "send" | "close"
> {
	readonly drops = signal(0);
	readonly status = signal<SocketStatus>("closed");
	readonly state = signal<StateMessage | null>(null);
	readonly arranging = signal<ArrangingMessage | null>(null);
	readonly lastError = signal<SocketError | null>(null);

	/** Every call in order: `connect CODE`, `close`, or the message that was sent. */
	readonly calls: (string | GameAction)[] = [];
	private errors = 0;

	/** Only the messages, without `arrange`: a timer sends those, in between. */
	get sent(): GameAction[] {
		return this.messages.filter(({ type }) => type !== "arrange");
	}

	/** The tables that were shown to the others with `arrange`. */
	get arranged(): ArrangeMessage["table"][] {
		return this.messages.flatMap((one) => (one.type === "arrange" ? [one.table] : []));
	}

	private get messages(): GameAction[] {
		return this.calls.filter((call) => typeof call !== "string");
	}

	connect(code: string): void {
		this.calls.push(`connect ${code}`);
		this.state.set(null);
		this.arranging.set(null);
		this.lastError.set(null);
		this.status.set("connecting");
	}

	/** Like the real one, it drops the message unless the connection is open. */
	send(message: GameAction): void {
		if (this.status() === "open") {
			this.calls.push(message);
		}
	}

	close(): void {
		this.calls.push("close");
		this.status.set("closed");
	}

	/** The server sends a state, which ends what someone was arranging. */
	receive(state: StateMessage): void {
		this.status.set("open");
		this.arranging.set(null);
		this.state.set(state);
	}

	/** The server shows the table as the player on this seat has it now. */
	arrange(seat: number, table: ArrangingMessage["table"]): void {
		this.arranging.set({ type: "arranging", seat, table });
	}

	/** The connection is lost, or a try to open it again fails. */
	drop(): void {
		this.status.set("reconnecting");
		this.drops.update((count) => count + 1);
	}

	/** The server refuses something. A final error also ends the connection. */
	refuse(code: ErrorCode, message: string, final = false): void {
		this.lastError.set({ error: { code, message }, count: ++this.errors });
		if (final) {
			this.status.set("closed");
		}
	}
}

async function stateExample(name: string): Promise<StateMessage> {
	const example = (await protocolExamples())[name];
	if (!isStateMessage(example)) {
		throw new Error(`The example ${name} is not a state message.`);
	}
	return example;
}

/** For specs only: the waiting lobby from `docs/PROTOCOL.md`. */
export function waitingExample(): Promise<StateMessage> {
	return stateExample("s_state_waiting");
}

/** For specs only: the running game from `docs/PROTOCOL.md`. It is my turn, on seat 1. */
export function playingExample(): Promise<StateMessage> {
	return stateExample("s_state_playing");
}

/** For specs only: the finished game from `docs/PROTOCOL.md`. I won, on seat 1. */
export function finishedExample(): Promise<StateMessage> {
	return stateExample("s_state_finished");
}

/** For specs only: a taken seat. Bots are ready, people are not unless the spec says so. */
export function seat(index: number, name: string, more: Partial<SeatState> = {}): SeatState {
	return {
		seat: index,
		name,
		bot: false,
		ready: more.bot ?? false,
		connected: true,
		tiles: 0,
		melded: false,
		...more,
	};
}
