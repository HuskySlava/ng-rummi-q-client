import { DOCUMENT } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { LayoutService } from "./layout.service";

const COMPACT = "(max-width: 599.98px)";
const NARROW = "(max-width: 399.98px)";
const PORTRAIT = "(orientation: portrait)";
const TOUCH = "(any-pointer: coarse)";
const TOUCH_FIRST = "(pointer: coarse)";

/** Media queries that the spec answers. */
class FakeMedia {
	readonly listeners = new Map<string, Set<() => void>>();
	private readonly queries = new Map<string, { matches: boolean }>();

	constructor(private readonly matching: readonly string[]) {}

	readonly matchMedia = (media: string) => {
		const listeners = new Set<() => void>();
		const query = {
			matches: this.matching.includes(media),
			addEventListener: (_: string, listener: () => void) => listeners.add(listener),
			removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
		};
		this.listeners.set(media, listeners);
		this.queries.set(media, query);
		return query;
	};

	change(media: string, matches: boolean): void {
		this.queries.get(media)!.matches = matches;
		this.listeners.get(media)?.forEach((listener) => listener());
	}
}

describe("LayoutService", () => {
	afterEach(() => vi.unstubAllGlobals());

	function start(...matching: string[]) {
		const media = new FakeMedia(matching);
		vi.stubGlobal("matchMedia", media.matchMedia);
		return { media, layout: TestBed.inject(LayoutService) };
	}

	it.each([
		["a phone, upright", [COMPACT, PORTRAIT], true, "portrait"],
		["a small phone on its side", [COMPACT], true, "landscape"],
		["a tablet, upright", [PORTRAIT], false, "portrait"],
		["a desktop", [], false, "landscape"],
	])("knows %s", (_, matching, compact, orientation) => {
		const { layout } = start(...matching);
		expect(layout.compact()).toBe(compact);
		expect(layout.orientation()).toBe(orientation);
	});

	it("follows a change", () => {
		const { media, layout } = start(COMPACT, PORTRAIT);
		media.change(PORTRAIT, false);
		expect(layout.orientation()).toBe("landscape");
		expect(layout.compact()).toBe(true);
		media.change(COMPACT, false);
		expect(layout.compact()).toBe(false);
	});

	it("knows a narrow phone, and follows a change", () => {
		const { media, layout } = start(COMPACT, NARROW);
		expect(layout.narrow()).toBe(true);
		media.change(NARROW, false);
		expect(layout.narrow()).toBe(false);
		expect(layout.compact()).toBe(true);
	});

	it("knows a touch screen, also one that comes later", () => {
		const { media, layout } = start();
		expect(layout.touch()).toBe(false);
		media.change(TOUCH, true);
		expect(layout.touch()).toBe(true);
	});

	it("knows whether touch comes first, and not only next to a mouse", () => {
		const { media, layout } = start(TOUCH);
		expect(layout.touchFirst()).toBe(false);
		media.change(TOUCH_FIRST, true);
		expect(layout.touchFirst()).toBe(true);
		media.change(TOUCH_FIRST, false);
		expect(layout.touchFirst()).toBe(false);
	});

	it("starts with touch first on a phone", () => {
		expect(start(TOUCH, TOUCH_FIRST).layout.touchFirst()).toBe(true);
	});

	it("stops listening when it goes", () => {
		const { media } = start();
		const count = () => [...media.listeners.values()].map((listeners) => listeners.size);
		expect(count()).toEqual([1, 1, 1, 1, 1]);
		TestBed.resetTestingModule();
		expect(count()).toEqual([0, 0, 0, 0, 0]);
	});

	it("is wide, on its side and without touch when there are no media queries", () => {
		vi.stubGlobal("matchMedia", undefined);
		expect(TestBed.inject(DOCUMENT).defaultView?.matchMedia).toBeUndefined();
		const layout = TestBed.inject(LayoutService);
		expect(layout.compact()).toBe(false);
		expect(layout.narrow()).toBe(false);
		expect(layout.orientation()).toBe("landscape");
		expect(layout.touch()).toBe(false);
		expect(layout.touchFirst()).toBe(false);
	});
});
