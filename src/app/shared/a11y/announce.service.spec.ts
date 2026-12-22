import { TestBed } from "@angular/core/testing";
import { FakeWait, liveRegions } from "../testing/fake-wait";
import { ANNOUNCE_MS, ANNOUNCE_WAIT, AnnounceService } from "./announce.service";

describe("AnnounceService", () => {
	let wait: FakeWait;
	let service: AnnounceService;
	let home: HTMLElement;
	const region = () => liveRegions()[0];

	beforeEach(() => {
		wait = new FakeWait();
		TestBed.configureTestingModule({ providers: [wait.provider] });
		home = wait.listen();
		service = TestBed.inject(AnnounceService);
	});

	afterEach(() => document.body.replaceChildren());

	it("has one polite region, for screen readers only", () => {
		expect(liveRegions().length).toBe(1);
		expect(region().parentElement).toBe(home);
		expect(region().getAttribute("aria-live")).toBe("polite");
		expect(region().getAttribute("aria-atomic")).toBe("true");
		expect(region().className).toBe("visually-hidden");
	});

	it("reads texts of the same moment together", () => {
		service.say("Ada drew a tile.");
		service.say("Back online");
		service.say("  ");
		service.say("Your turn.");
		expect(wait.started).toBe(1);
		expect(region().textContent).toBe("");
		wait.pass();
		expect(region().textContent).toBe("Ada drew a tile. Back online. Your turn.");
		expect(wait.pending).toBe(false);
	});

	it("keeps names apart from the text around them", () => {
		const names = () => [...region().children].map((one) => [one.localName, one.textContent]);
		service.say(["Waiting for ", { name: "<b>Ada</b>" }]);
		service.say([{ name: "Bo" }, " wins."]);
		wait.pass();
		expect(region().textContent).toBe("Waiting for <b>Ada</b>. Bo wins.");
		expect(names()).toEqual([
			["bdi", "<b>Ada</b>"],
			["bdi", "Bo"],
		]);

		service.say([{ name: "Bo" }, " wins."]);
		wait.pass();
		service.say([{ name: "Bo" }, " wins."]);
		wait.pass();
		expect(region().textContent).toBe("Bo wins.\u00a0");
		expect(names()).toEqual([["bdi", "Bo"]]);
	});

	it("reads the same text again", () => {
		const seen = [1, 2, 3].map(() => {
			service.say("Not valid.");
			wait.pass();
			return region().textContent;
		});
		expect(seen[1]).not.toBe(seen[0]);
		expect(seen[2]).not.toBe(seen[1]);
		expect(seen.map((one) => one?.trim())).toEqual(Array(3).fill("Not valid."));
	});

	it("moves into the top dialog and back, and waits again after a move", () => {
		const [first, second] = [1, 2].map(() => {
			const dialog = document.createElement("dialog");
			document.body.append(dialog);
			return dialog;
		});
		service.say("Old.");
		wait.pass();
		service.enter(first);
		expect(region().parentElement).toBe(first);
		expect(region().textContent).toBe("");
		expect(wait.pending).toBe(false);

		service.say("Your turn.");
		service.enter(second);
		expect(wait.started).toBe(3);
		wait.pass();
		expect(region().parentElement).toBe(second);
		expect(region().textContent).toBe("Your turn.");

		// The lower one closes first.
		service.leave(first);
		expect(region().parentElement).toBe(second);
		expect(region().textContent).toBe("Your turn.");
		service.leave(second);
		service.leave(second);
		expect(region().parentElement).toBe(home);
		expect(liveRegions().length).toBe(1);
	});

	it("knows whether any dialog is open", () => {
		const [first, second] = [
			document.createElement("dialog"),
			document.createElement("dialog"),
		];
		expect(service.dialogOpen()).toBe(false);
		service.enter(first);
		service.enter(second);
		service.leave(second);
		expect(service.dialogOpen()).toBe(true);
		service.leave(first);
		expect(service.dialogOpen()).toBe(false);
	});

	it("goes with the app, and leaves no timer", () => {
		service.say("One.");
		TestBed.resetTestingModule();
		expect(wait.pending).toBe(false);
		expect(liveRegions()).toEqual([]);
	});

	it("waits with a real timer by default, which can be cancelled", () => {
		vi.useFakeTimers();
		TestBed.resetTestingModule();
		const run = vi.fn();
		TestBed.inject(ANNOUNCE_WAIT)(run, ANNOUNCE_MS);
		TestBed.inject(ANNOUNCE_WAIT)(run, ANNOUNCE_MS)();
		vi.advanceTimersByTime(ANNOUNCE_MS);
		expect(run).toHaveBeenCalledTimes(1);
		vi.useRealTimers();
	});
});
