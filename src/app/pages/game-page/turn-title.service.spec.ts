import { TestBed } from "@angular/core/testing";
import { TurnTitle } from "./turn-title.service";

describe("TurnTitle", () => {
	let hidden: boolean;
	let title: TurnTitle;

	beforeEach(() => {
		hidden = true;
		vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
		document.title = "Rummi Q";
		TestBed.configureTestingModule({ providers: [TurnTitle] });
		title = TestBed.inject(TurnTitle);
	});

	afterEach(() => vi.restoreAllMocks());

	function show(visible: boolean): void {
		hidden = !visible;
		document.dispatchEvent(new Event("visibilitychange"));
	}

	it("changes the title of a tab in the background, until I come back", () => {
		title.call();
		title.call();
		expect(document.title).toBe("Your turn · Rummi Q");
		show(false);
		expect(document.title).toBe("Your turn · Rummi Q");
		show(true);
		expect(document.title).toBe("Rummi Q");
	});

	it("leaves the title of a tab that I see", () => {
		show(true);
		title.call();
		expect(document.title).toBe("Rummi Q");
	});

	it("puts the title back when my turn ends", () => {
		title.call();
		title.restore();
		expect(document.title).toBe("Rummi Q");
	});

	it("puts the title back when the page goes", () => {
		title.call();
		TestBed.resetTestingModule();
		expect(document.title).toBe("Rummi Q");
	});
});
