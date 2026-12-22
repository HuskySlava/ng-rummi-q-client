import { firstValueFrom, type Observable } from "rxjs";
import { ApiError, ownError, toApiError, withoutToken } from "./api-error";
import type { Guard } from "./protocol-guards";

/**
 * Runs one HTTP call and checks its answer. Rejects only with `ApiError`. A call that sends the
 * token must pass it here too, so no error can show it.
 */
export async function request<T>(
	call: Observable<unknown>,
	guard: Guard<T>,
	token?: string,
): Promise<T> {
	let body: unknown;
	try {
		body = await firstValueFrom(call);
	} catch (error) {
		const { code, message, detail } = withoutToken(toApiError(error), token);
		throw new ApiError(code, message, detail);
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
