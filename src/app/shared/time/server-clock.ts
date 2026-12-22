import { Injectable } from "@angular/core";

/** The `Date` header has whole seconds, so on average the server is half a second further. */
const HEADER_ROUNDING_MS = 500;

/**
 * The time as the server has it. The HTTP answers say how far off my own clock is. Without such an
 * answer it is my own clock.
 */
@Injectable({ providedIn: "root" })
export class ServerClock {
	/** From the latest answer. */
	private measured = 0;
	/** What `now` adds. */
	private offset = 0;

	/** Takes the `Date` header of an answer that just came. Without a valid one nothing changes. */
	noteResponse(dateHeader: string | null): void {
		const date = dateHeader === null ? NaN : Date.parse(dateHeader);
		if (!Number.isNaN(date)) {
			this.measured = date + HEADER_ROUNDING_MS - Date.now();
		}
	}

	/** Starts to use the latest answer. Not done by itself, or the time could jump during a turn. */
	sync(): void {
		this.offset = this.measured;
	}

	/** The server's time in ms since 1970. */
	now(): number {
		return Date.now() + this.offset;
	}
}
