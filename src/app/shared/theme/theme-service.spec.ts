import { TestBed } from "@angular/core/testing";
import { SettingsService } from "../services/settings.service";
import { readText } from "../testing/files";
import { ThemeService } from "./theme-service";

const KEY = "rq-theme";

type FakeStorage = Pick<Storage, "getItem" | "setItem">;

// A fake, because Node's own `localStorage` can hide the one from jsdom.
function fakeStorage(): FakeStorage {
	const values = new Map<string, string>();
	return {
		getItem: (key) => values.get(key) ?? null,
		setItem: (key, value) => void values.set(key, value),
	};
}

describe("theme", () => {
	let storage: FakeStorage;
	const attribute = () => document.documentElement.getAttribute("data-theme");

	beforeEach(() => {
		storage = fakeStorage();
		vi.stubGlobal("localStorage", storage);
		document.documentElement.removeAttribute("data-theme");
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		document.documentElement.removeAttribute("data-theme");
	});

	describe("ThemeService", () => {
		it("follows the system by default", () => {
			expect(TestBed.inject(ThemeService).theme()).toBe("system");
			expect(attribute()).toBeNull();
		});

		it.each(["light", "dark"] as const)("applies a saved %s theme", (theme) => {
			storage.setItem(KEY, theme);
			expect(TestBed.inject(ThemeService).theme()).toBe(theme);
			expect(attribute()).toBe(theme);
		});

		it("follows the system when the saved value is not a theme", () => {
			storage.setItem(KEY, "sepia");
			expect(TestBed.inject(ThemeService).theme()).toBe("system");
			expect(attribute()).toBeNull();
		});

		it("changes the signal, the saved value and the attribute", () => {
			const service = TestBed.inject(ThemeService);

			service.set("dark");
			expect(service.theme()).toBe("dark");
			expect(storage.getItem(KEY)).toBe("dark");
			expect(attribute()).toBe("dark");

			service.set("system");
			expect(service.theme()).toBe("system");
			expect(storage.getItem(KEY)).toBe("system");
			expect(attribute()).toBeNull();
		});

		it("still changes the theme when storage is blocked", () => {
			const blocked = vi.fn(() => {
				throw new Error("blocked");
			});
			vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
			const service = TestBed.inject(ThemeService);
			expect(service.theme()).toBe("system");

			service.set("dark");
			expect(service.theme()).toBe("dark");
			expect(attribute()).toBe("dark");
			expect(blocked).toHaveBeenCalledTimes(2);
		});
	});

	describe("inline script in index.html", () => {
		async function runScript(): Promise<void> {
			const html = await readText("src/index.html");
			const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
			expect(script).toBeTruthy();
			new Function("localStorage", "document", script ?? "")(storage, document);
		}

		it("applies the theme that the service saved", async () => {
			TestBed.inject(ThemeService).set("dark");
			document.documentElement.removeAttribute("data-theme");
			await runScript();
			expect(attribute()).toBe("dark");
		});

		it.each(["sepia", "system"])("ignores the saved value %s", async (value) => {
			storage.setItem(KEY, value);
			await runScript();
			expect(attribute()).toBeNull();
		});

		describe("with the other settings", () => {
			const root = document.documentElement;
			const others = () => ["data-motion", "data-tile-size"].map((name) => root.getAttribute(name));
			const clear = () =>
				["data-motion", "data-tile-size"].forEach((name) => root.removeAttribute(name));

			beforeEach(clear);
			afterEach(clear);

			it("applies what the service saved", async () => {
				const settings = TestBed.inject(SettingsService);
				settings.setMotion("off");
				settings.setTileSize("larger");
				clear();
				await runScript();
				expect(others()).toEqual(["reduced", "larger"]);
			});

			it.each(["{}", "null", "not json", '{"motion":"on","tileSize":"auto"}'])(
				"applies only the theme with a saved %s",
				async (text) => {
					storage.setItem(KEY, "dark");
					storage.setItem("rummi-q.settings", text);
					await runScript();
					expect(attribute()).toBe("dark");
					expect(others()).toEqual([null, null]);
				},
			);
		});
	});
});
