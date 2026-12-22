import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { PLAYER_STORAGE, type PlayerStorage, SessionService } from "./session.service";

const KEY = "rummi-q.player";
const ADA = { player_id: "p_1", name: "Ada", token: "tok_1" };
const LINUS = { player_id: "p_2", name: "Linus", token: "tok_2" };
const UNAUTHORIZED = { error: { code: "unauthorized", message: "Unknown token." } };

/** Lets everything that waits on settled promises run. */
async function settle(): Promise<void> {
	for (let i = 0; i < 20; i++) {
		await Promise.resolve();
	}
}

describe("SessionService", () => {
	let saved: Map<string, string>;
	let http: HttpTestingController;

	function start(
		getStorage: () => PlayerStorage = () => ({
			getItem: (key) => saved.get(key) ?? null,
			setItem: (key, value) => void saved.set(key, value),
			removeItem: (key) => void saved.delete(key),
		}),
	): SessionService {
		TestBed.configureTestingModule({
			providers: [
				provideHttpClient(),
				provideHttpClientTesting(),
				{ provide: PLAYER_STORAGE, useValue: getStorage },
			],
		});
		http = TestBed.inject(HttpTestingController);
		return TestBed.inject(SessionService);
	}

	const savedPlayer = (): unknown => JSON.parse(saved.get(KEY) ?? "null");
	const expectCheck = () => http.expectOne({ method: "GET", url: "/api/players/me" });
	const expectCreate = () => http.expectOne({ method: "POST", url: "/api/players" });

	beforeEach(() => {
		saved = new Map();
	});

	afterEach(() => http.verify());

	describe("without a saved player", () => {
		it("creates one and saves it", async () => {
			const session = start();
			expect(session.player()).toBeNull();

			const result = session.ensurePlayer("  Ada ");
			await settle();
			const call = expectCreate();
			expect(call.request.body).toEqual({ name: "Ada" });
			expect(call.request.headers.has("Authorization")).toBe(false);
			call.flush(ADA, { status: 201, statusText: "Created" });

			expect(await result).toEqual(ADA);
			expect(session.player()).toEqual(ADA);
			expect(savedPlayer()).toEqual(ADA);
		});

		it("shares one request between calls at the same time", async () => {
			const session = start();
			const results = Promise.all([session.ensurePlayer("Ada"), session.ensurePlayer("Ada")]);
			await settle();
			expectCreate().flush(ADA);
			expect(await results).toEqual([ADA, ADA]);
		});

		it("can try again after a failure", async () => {
			const session = start();
			const failed = session.ensurePlayer("Ada");
			await settle();
			expectCreate().error(new ProgressEvent("error"));
			await expect(failed).rejects.toMatchObject({ code: "network" });
			expect(session.player()).toBeNull();

			const result = session.ensurePlayer("Ada");
			await settle();
			expectCreate().flush(ADA);
			expect(await result).toEqual(ADA);
		});

		it("refuses an answer that is not a player", async () => {
			const session = start();
			const result = session.ensurePlayer("Ada");
			await settle();
			expectCreate().flush({ name: "Ada" });
			await expect(result).rejects.toMatchObject({ code: "internal" });
			expect(session.player()).toBeNull();
			expect(saved.size).toBe(0);
		});

		it.each(["{", "null", '{"name":"Ada"}'])("removes the malformed value %s", (text) => {
			saved.set(KEY, text);
			expect(start().player()).toBeNull();
			expect(saved.has(KEY)).toBe(false);
		});
	});

	describe("with a saved player", () => {
		beforeEach(() => void saved.set(KEY, JSON.stringify(ADA)));

		it("keeps a valid one and creates no other", async () => {
			const session = start();
			expect(session.player()).toEqual(ADA);
			const call = expectCheck();
			expect(call.request.headers.get("Authorization")).toBe("Bearer tok_1");
			call.flush({ player_id: "p_1", name: "Ada" });

			expect(await session.ensurePlayer("Other")).toEqual(ADA);
			expect(savedPlayer()).toEqual(ADA);
		});

		it("takes over a changed name", async () => {
			const session = start();
			expectCheck().flush({ player_id: "p_1", name: "Ada L" });
			await settle();
			expect(session.player()).toEqual({ ...ADA, name: "Ada L" });
			expect(savedPlayer()).toEqual({ ...ADA, name: "Ada L" });
		});

		it("forgets a refused one, and the next call creates a new one", async () => {
			const session = start();
			expectCheck().flush(UNAUTHORIZED, { status: 401, statusText: "Unauthorized" });
			await settle();
			expect(session.player()).toBeNull();
			expect(saved.has(KEY)).toBe(false);

			const result = session.ensurePlayer("Linus");
			await settle();
			expectCreate().flush(LINUS);
			expect(await result).toEqual(LINUS);
		});

		it("keeps it when the check can't reach the server or the server fails", async () => {
			const session = start();
			expectCheck().error(new ProgressEvent("error"));
			await settle();
			expect(session.player()).toEqual(ADA);

			TestBed.resetTestingModule();
			const again = start();
			expectCheck().flush("Oops", { status: 500, statusText: "Error" });
			await settle();
			expect(again.player()).toEqual(ADA);
			expect(savedPlayer()).toEqual(ADA);
		});

		it("waits for a running check before it decides", async () => {
			const session = start();
			const result = session.ensurePlayer("Linus");
			await settle();
			http.expectNone("/api/players");

			expectCheck().flush(UNAUTHORIZED, { status: 401, statusText: "Unauthorized" });
			await settle();
			expectCreate().flush(LINUS);
			expect(await result).toEqual(LINUS);
			expect(savedPlayer()).toEqual(LINUS);
		});

		it("replaces it only once the new one is there", async () => {
			const session = start();
			expectCheck().flush({ player_id: "p_1", name: "Ada" });
			const results = Promise.all([
				session.replacePlayer(" Linus "),
				session.replacePlayer("Linus"),
			]);
			const call = expectCreate();
			expect(call.request.body).toEqual({ name: "Linus" });
			expect(session.player()).toEqual(ADA);
			expect(savedPlayer()).toEqual(ADA);
			call.flush(LINUS);
			expect(await results).toEqual([LINUS, LINUS]);
			expect(session.player()).toEqual(LINUS);
			expect(savedPlayer()).toEqual(LINUS);
		});

		it("keeps it when the new one can't be created", async () => {
			const session = start();
			expectCheck().flush({ player_id: "p_1", name: "Ada" });
			const result = session.replacePlayer("Linus");
			expectCreate().error(new ProgressEvent("error"));
			await expect(result).rejects.toMatchObject({ code: "network" });
			expect(session.player()).toEqual(ADA);
			expect(savedPlayer()).toEqual(ADA);
		});

		it("does not keep a new player that arrives after I was forgotten", async () => {
			const session = start();
			expectCheck().flush({ player_id: "p_1", name: "Ada" });
			const late = session.replacePlayer("Linus");
			const call = expectCreate();
			session.forget();
			call.flush(LINUS);
			await expect(late).rejects.toMatchObject({ code: "unauthorized" });
			expect(session.player()).toBeNull();
			expect(saved.size).toBe(0);
		});

		it("starts a new request after I was forgotten, and keeps only that player", async () => {
			const session = start();
			expectCheck().flush({ player_id: "p_1", name: "Ada" });
			const late = session.replacePlayer("Ada");
			const first = expectCreate();
			session.forget();
			const result = session.replacePlayer("Linus");
			const second = expectCreate();
			first.flush(ADA);
			await expect(late).rejects.toMatchObject({ code: "unauthorized" });
			second.flush(LINUS);
			expect(await result).toEqual(LINUS);
			expect(savedPlayer()).toEqual(LINUS);
		});

		it("keeps a new player when the server refuses the old one meanwhile", async () => {
			const session = start();
			const result = session.replacePlayer("Linus");
			expectCheck().flush(UNAUTHORIZED, { status: 401, statusText: "Unauthorized" });
			await settle();
			expectCreate().flush(LINUS);
			expect(await result).toEqual(LINUS);
			expect(session.player()).toEqual(LINUS);
		});

		it("does not bring back a player forgotten during the check", async () => {
			const session = start();
			session.forget();
			expect(saved.has(KEY)).toBe(false);
			expectCheck().flush({ player_id: "p_1", name: "Ada L" });
			await settle();
			expect(session.player()).toBeNull();
			expect(saved.has(KEY)).toBe(false);
		});
	});

	describe("when storage fails", () => {
		const fail = (): never => {
			throw new Error("blocked");
		};
		const empty: PlayerStorage = {
			getItem: () => null,
			setItem: () => undefined,
			removeItem: () => undefined,
		};

		it.each<[string, () => PlayerStorage]>([
			["getting it", fail],
			["reading", () => ({ ...empty, getItem: fail })],
			["writing", () => ({ ...empty, setItem: fail })],
			["removing", () => ({ ...empty, removeItem: fail })],
			["everything", () => ({ getItem: fail, setItem: fail, removeItem: fail })],
		])("keeps the player in memory: %s", async (_, getStorage) => {
			const session = start(getStorage);
			expect(session.player()).toBeNull();
			const result = session.ensurePlayer("Ada");
			await settle();
			expectCreate().flush(ADA);
			expect(await result).toEqual(ADA);
			expect(session.player()).toEqual(ADA);

			session.forget();
			expect(session.player()).toBeNull();
		});
	});
});
