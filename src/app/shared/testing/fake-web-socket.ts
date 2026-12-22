// For specs only: the app must never import this file.
import type { SocketClock } from "../api/game-socket";

/** For specs only: a `WebSocket` without a network. The spec calls its handlers. */
export class FakeWebSocket {
	onopen: (() => void) | null = null;
	onmessage: ((event: { data: unknown }) => void) | null = null;
	onclose: (() => void) | null = null;
	readonly sent: unknown[] = [];
	closed = false;

	constructor(readonly url: string) {}

	send(text: string): void {
		this.sent.push(JSON.parse(text));
	}

	close(): void {
		this.closed = true;
	}

	receive(message: unknown): void {
		this.onmessage?.({ data: JSON.stringify(message) });
	}
}

/** For specs only: the timers of `GameSocket`, which run when the spec says so. */
export class FakeClock implements SocketClock {
	now = 0;
	randomValue = 0.5;
	private nextId = 1;
	private readonly timers = new Map<number, { at: number; every?: number; run: () => void }>();

	get pending(): number {
		return this.timers.size;
	}

	setTimeout(run: () => void, ms: number): number {
		this.timers.set(this.nextId, { at: this.now + ms, run });
		return this.nextId++;
	}

	setInterval(run: () => void, ms: number): number {
		this.timers.set(this.nextId, { at: this.now + ms, every: ms, run });
		return this.nextId++;
	}

	clearTimeout(id: number): void {
		this.timers.delete(id);
	}

	clearInterval(id: number): void {
		this.timers.delete(id);
	}

	random(): number {
		return this.randomValue;
	}

	advance(ms: number): void {
		const end = this.now + ms;
		for (;;) {
			const [next] = [...this.timers].sort(([, a], [, b]) => a.at - b.at);
			if (!next || next[1].at > end) {
				break;
			}
			const [id, timer] = next;
			this.now = timer.at;
			if (timer.every === undefined) {
				this.timers.delete(id);
			} else {
				timer.at += timer.every;
			}
			timer.run();
		}
		this.now = end;
	}
}
