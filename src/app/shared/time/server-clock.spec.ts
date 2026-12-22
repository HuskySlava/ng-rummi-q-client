import { TestBed } from "@angular/core/testing";
import { ServerClock } from "./server-clock";

describe("ServerClock", () => {
	const NOW = Date.parse("2030-01-01T12:00:00Z");
	let clock: ServerClock;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		clock = TestBed.inject(ServerClock);
	});

	afterEach(() => vi.useRealTimers());

	it("is my own clock without an answer", () => {
		clock.sync();
		expect(clock.now()).toBe(NOW);
	});

	it.each([
		["ahead", "Tue, 01 Jan 2030 12:00:20 GMT", 20_500],
		["behind", "Tue, 01 Jan 2030 11:59:30 GMT", -29_500],
	])("follows a server that is %s", (_, header, offset) => {
		clock.noteResponse(header);
		clock.sync();
		expect(clock.now()).toBe(NOW + offset);
		vi.setSystemTime(NOW + 5000);
		expect(clock.now()).toBe(NOW + 5000 + offset);
	});

	it.each([null, "", "soon"])("keeps the last good answer after the header %j", (header) => {
		clock.noteResponse("Tue, 01 Jan 2030 12:00:20 GMT");
		clock.noteResponse(header);
		clock.sync();
		expect(clock.now()).toBe(NOW + 20_500);
	});

	it("uses an answer only from the next sync on", () => {
		clock.noteResponse("Tue, 01 Jan 2030 12:00:20 GMT");
		expect(clock.now()).toBe(NOW);
		clock.sync();
		expect(clock.now()).toBe(NOW + 20_500);
	});
});
