import { TestBed } from "@angular/core/testing";
import { ShareService } from "./share.service";

const DATA = { title: "Rummi Q", text: "Join my game", url: "https://rummi.example/lobby/K7QM2P" };

describe("ShareService", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		// The stubs lie over the prototype, so deleting them brings the original back.
		for (const name of ["share", "canShare", "clipboard"]) {
			Reflect.deleteProperty(navigator, name);
		}
	});

	function stub(name: "share" | "canShare" | "clipboard", value: unknown): void {
		Object.defineProperty(navigator, name, { value, configurable: true });
	}

	/** A device whose main pointer is a finger, or a mouse next to a touch screen. */
	function start(device: "touch" | "desktop"): ShareService {
		const matching = ["(any-pointer: coarse)", device === "touch" ? "(pointer: coarse)" : ""];
		vi.stubGlobal("matchMedia", (media: string) => ({
			matches: matching.includes(media),
			addEventListener: () => undefined,
			removeEventListener: () => undefined,
		}));
		return TestBed.inject(ShareService);
	}

	describe("canShare", () => {
		it("is true on touch when the browser only has share", () => {
			stub("share", vi.fn());
			stub("canShare", undefined);
			expect(start("touch").canShare(DATA)).toBe(true);
		});

		it.each([true, false])("asks the browser about exactly this data: %s", (answer) => {
			const canShare = vi.fn(() => answer);
			stub("share", vi.fn());
			stub("canShare", canShare);
			expect(start("touch").canShare(DATA)).toBe(answer);
			expect(canShare).toHaveBeenCalledExactlyOnceWith(DATA);
		});

		it("is false on a desktop that could share", () => {
			stub("share", vi.fn());
			stub("canShare", () => true);
			expect(start("desktop").canShare(DATA)).toBe(false);
		});

		it("is false when the browser has no share", () => {
			stub("share", undefined);
			stub("canShare", () => true);
			expect(start("touch").canShare(DATA)).toBe(false);
		});
	});

	describe("share", () => {
		it("passes on exactly the data, at once", async () => {
			const share = vi.fn(() => Promise.resolve());
			stub("share", share);
			const result = start("touch").share(DATA);
			// Before anything is awaited, or it no longer counts as a press.
			expect(share).toHaveBeenCalledExactlyOnceWith(DATA);
			expect(await result).toBe("shared");
		});

		it.each([
			["AbortError", "closed"],
			["NotAllowedError", "failed"],
		])("turns %s into %s", async (name, result) => {
			stub("share", () => Promise.reject(new DOMException("No.", name)));
			expect(await start("touch").share(DATA)).toBe(result);
		});

		it("fails when the browser has no share", async () => {
			stub("share", undefined);
			expect(await start("touch").share(DATA)).toBe("failed");
		});
	});

	describe("copy", () => {
		it("copies the text", async () => {
			const writeText = vi.fn(() => Promise.resolve());
			stub("clipboard", { writeText });
			expect(await start("desktop").copy(DATA.url)).toBe(true);
			expect(writeText).toHaveBeenCalledExactlyOnceWith(DATA.url);
		});

		it("is false when the clipboard refuses", async () => {
			stub("clipboard", { writeText: () => Promise.reject(new Error("No.")) });
			expect(await start("desktop").copy(DATA.url)).toBe(false);
		});

		it("is false when there is no clipboard", async () => {
			stub("clipboard", undefined);
			expect(await start("desktop").copy(DATA.url)).toBe(false);
		});
	});
});
