import { inject, Injectable, InjectionToken, type OnDestroy, signal } from "@angular/core";
import { ApiConfig } from "./api-config";
import { OWN_MESSAGES, withoutToken } from "./api-error";
import type {
	ArrangingMessage,
	ClientMessage,
	ErrorCode,
	GameAction,
	ProtocolError,
	StateMessage,
} from "./protocol";
import {
	isArrangingMessage,
	isErrorMessage,
	isPongMessage,
	isStateMessage,
} from "./protocol-guards";
import { SessionService } from "./session.service";

const PING_MS = 20_000;
const RETRY_MS = [500, 1000, 2000, 4000, 8000] as const;

/** After these, trying again can't help. */
const FINAL_CODES: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
	"unauthorized",
	"not_found",
	"lobby_full",
	"game_in_progress",
]);

/** Opens a WebSocket. Specs replace it with a fake. */
export const WEB_SOCKET_FACTORY = new InjectionToken<(url: string) => WebSocket>(
	"WEB_SOCKET_FACTORY",
	{ providedIn: "root", factory: () => (url) => new WebSocket(url) },
);

/** The timers and the randomness that `GameSocket` uses. */
export interface SocketClock {
	setTimeout(run: () => void, ms: number): number;
	clearTimeout(id: number): void;
	setInterval(run: () => void, ms: number): number;
	clearInterval(id: number): void;
	/** From 0 up to 1, like `Math.random`. */
	random(): number;
}

/** Injects the clock of `GameSocket`. Specs replace it with a fake. */
export const SOCKET_CLOCK = new InjectionToken<SocketClock>("SOCKET_CLOCK", {
	providedIn: "root",
	factory: () => ({
		setTimeout: (run, ms) => window.setTimeout(run, ms),
		clearTimeout: (id) => window.clearTimeout(id),
		setInterval: (run, ms) => window.setInterval(run, ms),
		clearInterval: (id) => window.clearInterval(id),
		random: () => Math.random(),
	}),
});

/** Where the connection is. Actions work only while it is `open`. */
export type SocketStatus = "connecting" | "open" | "reconnecting" | "closed";

/** The latest error. `count` goes up with every error, so the same one twice is seen twice. */
export interface SocketError {
	readonly error: ProtocolError;
	readonly count: number;
}

/**
 * The live connection to one lobby. It says `hello`, keeps the connection open, and comes back by
 * itself after a drop.
 *
 * After sending `leave`, call `close()`. Otherwise a reconnect can take a seat again.
 */
@Injectable({ providedIn: "root" })
export class GameSocket implements OnDestroy {
	private readonly wsBase = inject(ApiConfig).wsBase;
	private readonly session = inject(SessionService);
	private readonly createSocket = inject(WEB_SOCKET_FACTORY);
	private readonly clock = inject(SOCKET_CLOCK);

	private readonly currentStatus = signal<SocketStatus>("closed");
	private readonly currentState = signal<StateMessage | null>(null);
	private readonly currentArranging = signal<ArrangingMessage | null>(null);
	private readonly currentError = signal<SocketError | null>(null);
	private readonly currentDrops = signal(0);
	private readonly currentRefused = signal(0);

	/** The socket in use. Events from any other socket are ignored. */
	private socket: WebSocket | null = null;
	private code = "";
	private retries = 0;
	private errorCount = 0;
	private pingTimer: number | null = null;
	private retryTimer: number | null = null;
	/** The latest action on this connection. An error doesn't say what it is about. */
	private lastAction: GameAction["type"] | null = null;
	/** The server on this connection doesn't take `arrange`, for example because it is an older one. */
	private refusesArrange = false;

	/** Where the connection is. */
	readonly status = this.currentStatus.asReadonly();
	/** The latest `state` message. It stays during a reconnect and after `close()`. */
	readonly state = this.currentState.asReadonly();
	/** The latest `arranging` message, or `null` when a `state` came after it. */
	readonly arranging = this.currentArranging.asReadonly();
	/** The latest `error` message. */
	readonly lastError = this.currentError.asReadonly();
	/** Goes up when the connection is lost, and with every try to open it again that fails. */
	readonly drops = this.currentDrops.asReadonly();
	/** How many messages of the server were refused, because they don't follow the protocol. */
	readonly refused = this.currentRefused.asReadonly();

	/** Connects to a lobby, instead of the current one if there is one. Needs a player. */
	connect(code: string): void {
		this.close();
		this.code = code;
		this.retries = 0;
		this.currentState.set(null);
		this.currentArranging.set(null);
		this.currentError.set(null);
		if (!this.session.player()) {
			this.giveUpWithoutPlayer();
			return;
		}
		this.currentStatus.set("connecting");
		this.open();
	}

	/**
	 * Sends an action. It is dropped unless `status` is `open`. An `arrange` is also dropped once the
	 * server refused one as a bad request.
	 */
	send(message: GameAction): void {
		const refused = message.type === "arrange" && this.refusesArrange;
		if (this.currentStatus() === "open" && !refused) {
			this.lastAction = message.type;
			this.write(message);
		}
	}

	/** Disconnects and stops trying. */
	close(): void {
		this.stopTimers();
		const socket = this.socket;
		this.socket = null;
		socket?.close();
		this.currentStatus.set("closed");
	}

	ngOnDestroy(): void {
		this.close();
	}

	private open(): void {
		const url = `${this.wsBase}/lobbies/${encodeURIComponent(this.code)}/ws`;
		const socket = this.createSocket(url);
		this.socket = socket;
		const whenCurrent = (run: () => void) => {
			if (this.socket === socket) {
				run();
			}
		};
		socket.onopen = () => whenCurrent(() => this.opened());
		socket.onmessage = (event) => whenCurrent(() => this.received(event.data));
		// A failed connection fires `error` and then `close`, so `close` is enough.
		socket.onclose = () => whenCurrent(() => this.dropped());
	}

	private opened(): void {
		const player = this.session.player();
		if (!player) {
			this.giveUpWithoutPlayer();
			return;
		}
		this.lastAction = null;
		this.refusesArrange = false;
		this.write({ type: "hello", token: player.token });
		this.currentStatus.set("open");
		this.pingTimer = this.clock.setInterval(() => this.write({ type: "ping" }), PING_MS);
	}

	private received(data: unknown): void {
		const message = parse(data);
		if (isStateMessage(message)) {
			// Not reset on open: a server that accepts and then drops us must not be hammered.
			this.retries = 0;
			this.currentArranging.set(null);
			const known = this.currentState();
			if (!known || message.version >= known.version) {
				this.currentState.set(message);
			}
		} else if (isArrangingMessage(message)) {
			this.currentArranging.set(message);
		} else if (isErrorMessage(message)) {
			if (this.isAboutArrange(message.error.code)) {
				return;
			}
			this.report(message.error);
			if (FINAL_CODES.has(message.error.code)) {
				this.close();
			}
		} else if (!isPongMessage(message)) {
			this.refuse();
		}
	}

	/**
	 * Whether an error is the answer to an `arrange`. The player didn't ask for that one, so they
	 * don't hear of it: it can lose a race with the end of the turn, and an older server doesn't
	 * know it.
	 */
	private isAboutArrange(code: ErrorCode): boolean {
		if (this.lastAction !== "arrange") {
			return false;
		}
		if (code === "bad_request") {
			this.refusesArrange = true;
			return true;
		}
		return code === "not_your_turn";
	}

	/** Only counts the message. The console never gets what is in it: that could be anything. */
	private refuse(): void {
		this.currentRefused.update((count) => count + 1);
		console.warn(`Refused a server message (${this.currentRefused()} so far).`);
	}

	private dropped(): void {
		this.stopTimers();
		this.socket = null;
		this.currentStatus.set("reconnecting");
		this.currentDrops.update((count) => count + 1);
		const base = RETRY_MS[Math.min(this.retries, RETRY_MS.length - 1)];
		this.retries++;
		const delay = Math.round(base * (0.8 + 0.4 * this.clock.random()));
		this.retryTimer = this.clock.setTimeout(() => {
			this.retryTimer = null;
			this.open();
		}, delay);
	}

	private giveUpWithoutPlayer(): void {
		this.report({ code: "unauthorized", message: OWN_MESSAGES.unauthorized });
		this.close();
	}

	private report(error: ProtocolError): void {
		this.errorCount++;
		this.currentError.set({
			error: withoutToken(error, this.session.player()?.token),
			count: this.errorCount,
		});
	}

	private write(message: ClientMessage): void {
		this.socket?.send(JSON.stringify(message));
	}

	private stopTimers(): void {
		if (this.pingTimer !== null) {
			this.clock.clearInterval(this.pingTimer);
			this.pingTimer = null;
		}
		if (this.retryTimer !== null) {
			this.clock.clearTimeout(this.retryTimer);
			this.retryTimer = null;
		}
	}
}

function parse(data: unknown): unknown {
	if (typeof data !== "string") {
		return null;
	}
	try {
		return JSON.parse(data) as unknown;
	} catch {
		return null;
	}
}
