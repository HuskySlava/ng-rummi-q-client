import { TestBed } from "@angular/core/testing";
import { FakeWait } from "../../testing/fake-wait";
import { TOAST_MS, ToastService } from "./toast.service";

describe("ToastService", () => {
	let service: ToastService;
	let speech: FakeWait;

	beforeEach(() => {
		vi.useFakeTimers();
		speech = new FakeWait();
		TestBed.configureTestingModule({ providers: [speech.provider] });
		speech.listen();
		service = TestBed.inject(ToastService);
	});

	afterEach(() => vi.useRealTimers());

	const text = () => service.toast()?.text;

	it("shows a message for 4 seconds", () => {
		expect(TOAST_MS).toBe(4000);
		expect(service.toast()).toBeNull();
		service.show("One.");
		vi.advanceTimersByTime(3999);
		expect(text()).toBe("One.");
		vi.advanceTimersByTime(1);
		expect(service.toast()).toBeNull();
	});

	it("replaces the old one, and gives the new one the full time", () => {
		service.show("One.");
		vi.advanceTimersByTime(3000);
		service.show("Two.");
		expect(text()).toBe("Two.");
		vi.advanceTimersByTime(3999);
		expect(text()).toBe("Two.");
		vi.advanceTimersByTime(1);
		expect(service.toast()).toBeNull();
	});

	it("shows the same text as a new message", () => {
		service.show("One.");
		const first = service.toast();
		service.show("One.");
		expect(service.toast()).not.toBe(first);
	});

	it("is read out, unless something else says it", () => {
		service.show("One.");
		expect(speech.heard()).toBe("One.");
		service.show("Two.", { silent: true });
		expect(text()).toBe("Two.");
		expect(speech.heard()).toBe("");
	});

	it("is dismissed at once, and leaves no timer", () => {
		service.show("One.");
		service.dismiss();
		expect(service.toast()).toBeNull();
		expect(vi.getTimerCount()).toBe(0);
		service.show("Two.");
		TestBed.resetTestingModule();
		expect(vi.getTimerCount()).toBe(0);
	});
});
