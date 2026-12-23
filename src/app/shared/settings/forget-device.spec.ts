import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { effect } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { GameSocket } from "../api/game-socket";
import { SessionService } from "../api/session.service";
import { Coach } from "../coach/coach-service";
import { LastGame } from "../services/last-game.service";
import { SettingsService } from "../services/settings.service";
import { FakeGameSocket } from "../testing/fake-game-socket";
import { fakeStorage } from "../testing/fake-storage";
import { listFiles, readText } from "../testing/files";
import { ThemeService } from "../theme/theme-service";
import { ForgetDevice, RELOAD_HOME } from "./forget-device";

const ADA = { player_id: "p_1", name: "Ada", token: "tok_1" };
const LINUS = { player_id: "p_2", name: "Linus", token: "tok_2" };

describe("ForgetDevice", () => {
	let local: Map<string, string>;
	let session: Map<string, string>;
	let socket: FakeGameSocket;
	let reload: ReturnType<typeof vi.fn<() => void>>;

	beforeEach(() => {
		local = new Map([["other.app", "stays"]]);
		session = new Map([["other.app", "stays"]]);
		vi.stubGlobal("localStorage", fakeStorage(local));
		vi.stubGlobal("sessionStorage", fakeStorage(session));
		socket = new FakeGameSocket();
		reload = vi.fn();
		TestBed.configureTestingModule({
			providers: [
				ForgetDevice,
				provideHttpClient(),
				provideHttpClientTesting(),
				{ provide: GameSocket, useValue: socket },
				{ provide: RELOAD_HOME, useValue: reload },
			],
		});
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.unstubAllGlobals();
		["data-theme", "data-tile-size"].forEach((name) =>
			document.documentElement.removeAttribute(name),
		);
	});

	const forget = () => TestBed.inject(ForgetDevice).run();
	const create = () => TestBed.inject(HttpTestingController).expectOne("/api/players");

	it("removes all that the app stored, before the page loads again", async () => {
		const player = TestBed.inject(SessionService).ensurePlayer("Ada");
		await Promise.resolve();
		create().flush(ADA);
		await player;
		TestBed.inject(ThemeService).set("dark");
		TestBed.inject(SettingsService).setTileSize("larger");
		TestBed.inject(Coach).skip();
		TestBed.inject(LastGame).save("K7QM2P", "playing");
		session.set("rq-rack-K7QM2P", "[]");
		session.set("rq-rack-ABCDEF", "[]");
		expect([...local.keys()].sort()).toEqual([
			"other.app",
			"rq-coach",
			"rq-last-game",
			"rq-theme",
			"rummi-q.player",
			"rummi-q.settings",
		]);

		let left: string[] = [];
		reload.mockImplementation(() => {
			left = [...local.keys(), ...session.keys()];
		});
		forget();
		expect(reload).toHaveBeenCalledTimes(1);
		expect(left).toEqual(["other.app", "other.app"]);
		expect(TestBed.inject(SessionService).player()).toBeNull();
	});

	it("knows the keys of every file that stores something", async () => {
		const files = (await listFiles("src/app")).filter(
			(path) => path.endsWith(".ts") && !/\.spec\.ts$|\/testing\//.test(path),
		);
		let stores = 0;
		for (const path of files) {
			const code = await readText(path);
			if (/\.setItem\(/.test(code)) {
				stores++;
				const key = /STORAGE_KEY = "([^"]+)"|return `([^`]+)`;\n\}\n$/.exec(code);
				expect(key?.[1] ?? key?.[2], path).toMatch(/^(rq-|rummi-q\.)/);
			}
		}
		expect(stores).toBe(6);
	});

	it("knows every key in the sources, also of what is only read", async () => {
		const files = [...(await listFiles("src/app")), ...(await listFiles("public"))].filter(
			(path) => /\.[jt]s$/.test(path) && !/\.spec\.ts$|\/testing\//.test(path),
		);
		const keys: string[] = [];
		for (const path of files) {
			const code = await readText(path);
			const uses = code.matchAll(/\b(?:getItem|setItem|removeItem)\(\s*([^,)]+)/g);
			for (const [, argument] of uses) {
				if (argument === "STORAGE_KEY") {
					keys.push(/\bSTORAGE_KEY = "([^"]+)"/.exec(code)?.[1] ?? `${path}: no key`);
				} else if (argument.startsWith("storageKey(")) {
					keys.push(/function storageKey[^`]*`([^`]+)`/.exec(code)?.[1] ?? path);
				} else if (/^"[^"]+"$/.test(argument)) {
					keys.push(argument.slice(1, -1));
				} else if (argument !== "key" || !path.endsWith("/forget-device.ts")) {
					keys.push(`${path}: ${argument}`);
				}
			}
			// The other ways to store something.
			expect(code, path).not.toMatch(/indexedDB|\.cookie\b|caches\.open|Storage\[/);
		}
		expect([...new Set(keys)].sort()).toEqual([
			"rq-coach",
			"rq-last-game",
			"rq-rack-${code}",
			"rq-theme",
			"rummi-q.player",
			"rummi-q.settings",
		]);
	});

	it("leaves an open lobby, then closes the connection", () => {
		socket.status.set("open");
		forget();
		expect(socket.calls).toEqual([{ type: "leave" }, "close"]);
	});

	it("sends nothing without a lobby", () => {
		forget();
		expect(socket.sent).toEqual([]);
		expect(reload).toHaveBeenCalledTimes(1);
	});

	it("also removes what is stored because the connection closed", () => {
		socket.status.set("open");
		TestBed.runInInjectionContext(() =>
			effect(() => local.set("rq-last-game", socket.status())),
		);
		TestBed.tick();
		forget();
		expect([...local.keys()]).toEqual(["other.app"]);
	});

	it("doesn't save a player who arrives too late", async () => {
		const late = TestBed.inject(SessionService).replacePlayer("Linus");
		const call = create();
		forget();
		call.flush(LINUS);
		await expect(late).rejects.toMatchObject({ code: "unauthorized" });
		expect([...local.keys()]).toEqual(["other.app"]);
	});

	it("works when storage is blocked", () => {
		const blocked = {
			get length(): number {
				throw new Error("blocked");
			},
		};
		vi.stubGlobal("localStorage", blocked);
		vi.stubGlobal("sessionStorage", blocked);
		expect(forget).not.toThrow();
		expect(reload).toHaveBeenCalledTimes(1);
	});
});
