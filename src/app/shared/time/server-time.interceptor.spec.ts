import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { LobbyApi } from "../api/lobby-api";
import { SessionService } from "../api/session.service";
import { ServerClock } from "./server-clock";
import { serverTimeInterceptor } from "./server-time.interceptor";

const DATE = "Tue, 01 Jan 2030 12:00:20 GMT";
const URL = "/api/leaderboard";

describe("serverTimeInterceptor", () => {
	let api: LobbyApi;
	let http: HttpTestingController;
	let noteResponse: ReturnType<typeof vi.fn<(header: string | null) => void>>;

	beforeEach(() => {
		noteResponse = vi.fn();
		TestBed.configureTestingModule({
			providers: [
				provideHttpClient(withInterceptors([serverTimeInterceptor])),
				provideHttpClientTesting(),
				{ provide: SessionService, useValue: { player: signal(null) } },
				{ provide: ServerClock, useValue: { noteResponse } },
			],
		});
		api = TestBed.inject(LobbyApi);
		http = TestBed.inject(HttpTestingController);
	});

	it("notes the time of an answer once, and passes the answer on", async () => {
		const result = api.leaderboard();
		http.expectOne(URL).flush({ entries: [] }, { headers: { Date: DATE } });
		expect(await result).toEqual({ entries: [] });
		expect(noteResponse).toHaveBeenCalledExactlyOnceWith(DATE);
	});

	it("notes the time of an error, and passes the error on", async () => {
		const result = api.leaderboard();
		http.expectOne(URL).flush(
			{ error: { code: "rate_limited", message: "Slow down." } },
			{ status: 429, statusText: "Too Many Requests", headers: { Date: DATE } },
		);
		await expect(result).rejects.toMatchObject({ code: "rate_limited" });
		expect(noteResponse).toHaveBeenCalledExactlyOnceWith(DATE);
	});

	it("has no time when the header is hidden", async () => {
		const result = api.leaderboard();
		http.expectOne(URL).flush({ entries: [] });
		await result;
		expect(noteResponse).toHaveBeenCalledExactlyOnceWith(null);
	});
});
