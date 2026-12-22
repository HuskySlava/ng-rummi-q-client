import { DOCUMENT, inject, Injectable } from "@angular/core";
import type { LobbyStatus } from "../api/protocol";

const STORAGE_KEY = "rq-last-game";
const STATUSES: readonly unknown[] = ["waiting", "playing", "finished"] satisfies LobbyStatus[];

interface LastGameRecord {
	readonly code: string;
	readonly status: LobbyStatus;
}

/**
 * Remembers the lobby I was in last and how I last saw it, also after a reload. That tells a game
 * that ended while I was away from one that never was.
 */
@Injectable({ providedIn: "root" })
export class LastGame {
	private readonly document = inject(DOCUMENT);
	/** Holds until the page closes when storage is blocked. */
	private current = this.load();

	/** How I last saw this lobby, or `null` when it wasn't my last one. */
	statusOf(code: string): LobbyStatus | null {
		return this.current?.code === code ? this.current.status : null;
	}

	/** Remembers a lobby instead of the one before. */
	save(code: string, status: LobbyStatus): void {
		if (this.statusOf(code) === status) {
			return;
		}
		this.current = { code, status };
		try {
			this.document.defaultView?.localStorage.setItem(
				STORAGE_KEY,
				JSON.stringify(this.current),
			);
		} catch {
			// Storage is blocked or full.
		}
	}

	/** Forgets the lobby, because I have no seat there any more. */
	clear(): void {
		this.current = null;
		try {
			this.document.defaultView?.localStorage.removeItem(STORAGE_KEY);
		} catch {
			// Storage is blocked: there is nothing to remove.
		}
	}

	private load(): LastGameRecord | null {
		try {
			const saved: unknown = JSON.parse(
				this.document.defaultView?.localStorage.getItem(STORAGE_KEY) ?? "null",
			);
			return isRecord(saved) ? { code: saved.code, status: saved.status } : null;
		} catch {
			// Storage is blocked, or the text is not JSON.
			return null;
		}
	}
}

function isRecord(value: unknown): value is LastGameRecord {
	return (
		typeof value === "object" &&
		value !== null &&
		"code" in value &&
		typeof value.code === "string" &&
		"status" in value &&
		STATUSES.includes(value.status)
	);
}
