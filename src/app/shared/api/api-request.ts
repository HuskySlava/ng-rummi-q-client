import { firstValueFrom, type Observable } from "rxjs";
import { ownError, toApiError } from "./api-error";
import type { Guard } from "./protocol-guards";

/** Runs one HTTP call and checks its answer. Rejects only with `ApiError`. */
export async function request<T>(call: Observable<unknown>, guard: Guard<T>): Promise<T> {
	let body: unknown;
	try {
		body = await firstValueFrom(call);
	} catch (error) {
		throw toApiError(error);
	}
	if (!guard(body)) {
		throw ownError("internal");
	}
	return body;
}

/** The header that proves who the player is. Only for the calls that need it. */
export function bearer(token: string): { Authorization: string } {
	return { Authorization: `Bearer ${token}` };
}
