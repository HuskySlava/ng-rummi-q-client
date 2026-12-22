import { HttpErrorResponse } from "@angular/common/http";
import type { ErrorCode } from "./protocol";
import { isErrorBody } from "./protocol-guards";

/** The messages for errors that come without one from the server. */
export const OWN_MESSAGES = {
	network: "Can't reach the server. Check your connection and try again.",
	bad_request: "Check what you entered and try again.",
	unauthorized: "Enter your name to play.",
	not_found: "Nothing found. Check the code and try again.",
	rate_limited: "Too many tries. Wait a moment and try again.",
	internal: "Something went wrong. Try again.",
} as const satisfies Partial<Record<ErrorCode | "network", string>>;

const CODE_BY_STATUS: ReadonlyMap<number, keyof typeof OWN_MESSAGES> = new Map([
	[400, "bad_request"],
	[401, "unauthorized"],
	[404, "not_found"],
	[429, "rate_limited"],
]);

/** The one error type of all server calls. `network` means that no answer came. */
export class ApiError extends Error {
	override readonly name = "ApiError";

	constructor(
		readonly code: ErrorCode | "network",
		message: string,
		readonly detail?: string,
	) {
		super(message);
	}
}

/** Makes an `ApiError` with our own message for the code. */
export function ownError(code: keyof typeof OWN_MESSAGES): ApiError {
	return new ApiError(code, OWN_MESSAGES[code]);
}

/** What an `ApiError` and an error of the WebSocket have in common. */
interface ErrorText<Code> {
	readonly code: Code;
	readonly message: string;
	readonly detail?: string;
}

/**
 * The error as it is, or with our own message when the server put my token in it. An error is shown
 * on the screen, and the token must never be.
 */
export function withoutToken<Code extends ErrorCode | "network">(
	error: ErrorText<Code>,
	token: string | undefined,
): ErrorText<Code> {
	const { code, message, detail } = error;
	if (!token || !(message.includes(token) || detail?.includes(token))) {
		return error;
	}
	const own: Partial<Record<ErrorCode | "network", string>> = OWN_MESSAGES;
	return { code, message: own[code] ?? OWN_MESSAGES.internal };
}

/** Whether the server didn't answer, or is broken. Then only trying again later helps. */
export function isUnreachable(error: ApiError): boolean {
	return error.code === "network" || error.code === "internal";
}

/** Turns anything a server call can throw into an `ApiError`. */
export function toApiError(error: unknown): ApiError {
	if (error instanceof ApiError) {
		return error;
	}
	if (!(error instanceof HttpErrorResponse)) {
		return ownError("internal");
	}
	if (error.status === 0) {
		return ownError("network");
	}
	const body: unknown = error.error;
	if (isErrorBody(body)) {
		return new ApiError(body.error.code, body.error.message, body.error.detail);
	}
	return ownError(CODE_BY_STATUS.get(error.status) ?? "internal");
}
