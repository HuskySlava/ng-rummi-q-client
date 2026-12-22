import { HttpErrorResponse } from "@angular/common/http";
import { ApiError, isUnreachable, ownError, toApiError } from "./api-error";

describe("isUnreachable", () => {
	it("is true only when the server doesn't answer or is broken", () => {
		expect(isUnreachable(ownError("network"))).toBe(true);
		expect(isUnreachable(toApiError(new HttpErrorResponse({ status: 503 })))).toBe(true);
		for (const code of ["not_found", "unauthorized", "rate_limited", "bad_request"] as const) {
			expect(isUnreachable(ownError(code))).toBe(false);
		}
	});
});

describe("toApiError", () => {
	it("returns an ApiError as it is", () => {
		const error = new ApiError("not_found", "Gone.");
		expect(toApiError(error)).toBe(error);
	});

	it("maps a request without an answer to network", () => {
		const error = toApiError(new HttpErrorResponse({ status: 0, error: new TypeError("x") }));
		expect(error).toBeInstanceOf(ApiError);
		expect(error.code).toBe("network");
		expect(error.message).toBe("Can't reach the server. Check your connection and try again.");
	});

	it("uses the protocol's error body as sent", () => {
		const body = { error: { code: "lobby_full", message: "Full.", detail: "four" } };
		const error = toApiError(new HttpErrorResponse({ status: 409, error: body }));
		expect(error).toMatchObject({ code: "lobby_full", message: "Full.", detail: "four" });
	});

	it.each([
		[400, "bad_request"],
		[401, "unauthorized"],
		[404, "not_found"],
		[429, "rate_limited"],
		[409, "internal"],
		[500, "internal"],
		[502, "internal"],
		[200, "internal"],
	])("maps status %i without a protocol body to %s", (status, code) => {
		for (const body of ["<h1>Oops</h1>", null, { error: { code: "teapot", message: "" } }]) {
			const error = toApiError(new HttpErrorResponse({ status, error: body }));
			expect(error.code).toBe(code);
			expect(error.message).not.toBe("");
			expect(error.detail).toBeUndefined();
		}
	});

	it.each([[new Error("secret")], ["text"], [null], [undefined]])(
		"maps the unknown value %s to internal",
		(value) => {
			expect(toApiError(value)).toMatchObject({
				code: "internal",
				message: "Something went wrong. Try again.",
			});
		},
	);
});
