import { TestBed } from "@angular/core/testing";
import { OnlineService } from "./online.service";

describe("OnlineService", () => {
	let onLine: boolean;

	beforeEach(() => {
		onLine = true;
		vi.spyOn(navigator, "onLine", "get").mockImplementation(() => onLine);
	});

	afterEach(() => vi.restoreAllMocks());

	function change(value: boolean): void {
		onLine = value;
		window.dispatchEvent(new Event(value ? "online" : "offline"));
	}

	it.each([true, false])("starts with what the browser says: %s", (value) => {
		onLine = value;
		expect(TestBed.inject(OnlineService).online()).toBe(value);
	});

	it("follows the browser, until it is destroyed", () => {
		const { online } = TestBed.inject(OnlineService);
		change(false);
		expect(online()).toBe(false);
		change(true);
		expect(online()).toBe(true);
		TestBed.resetTestingModule();
		change(false);
		expect(online()).toBe(true);
	});
});
