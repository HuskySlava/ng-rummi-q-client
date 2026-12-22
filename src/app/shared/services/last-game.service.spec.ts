import { TestBed } from "@angular/core/testing";
import { fakeStorage } from "../testing/fake-storage";
import { LastGame } from "./last-game.service";

const KEY = "rq-last-game";

describe("LastGame", () => {
	let values: Map<string, string>;

	beforeEach(() => {
		values = new Map();
		vi.stubGlobal("localStorage", fakeStorage(values));
	});

	afterEach(() => vi.unstubAllGlobals());

	it("knows only the last lobby, also after a reload", () => {
		const first = TestBed.inject(LastGame);
		expect(first.statusOf("K7QM2P")).toBeNull();
		first.save("ABCDEF", "finished");
		first.save("K7QM2P", "playing");
		expect(JSON.parse(values.get(KEY) ?? "")).toEqual({ code: "K7QM2P", status: "playing" });

		TestBed.resetTestingModule();
		const next = TestBed.inject(LastGame);
		expect(next.statusOf("K7QM2P")).toBe("playing");
		expect(next.statusOf("ABCDEF")).toBeNull();
	});

	it("forgets it", () => {
		const last = TestBed.inject(LastGame);
		last.save("K7QM2P", "playing");
		last.clear();
		expect(last.statusOf("K7QM2P")).toBeNull();
		expect(values.has(KEY)).toBe(false);
	});

	it.each(["not json", "null", "[]", '{"code":"K7QM2P"}', '{"code":"K7QM2P","status":"lost"}'])(
		"ignores a saved %s",
		(text) => {
			values.set(KEY, text);
			expect(TestBed.inject(LastGame).statusOf("K7QM2P")).toBeNull();
		},
	);

	it("lasts until the page closes when storage is blocked", () => {
		const blocked = () => {
			throw new Error("blocked");
		};
		vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
		const last = TestBed.inject(LastGame);
		last.save("K7QM2P", "waiting");
		expect(last.statusOf("K7QM2P")).toBe("waiting");
		last.clear();
		expect(last.statusOf("K7QM2P")).toBeNull();
	});
});
