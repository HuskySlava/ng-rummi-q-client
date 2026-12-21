import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Toast, TOAST_MS, ToastMessage } from "./toast";

describe("Toast", () => {
	let fixture: ComponentFixture<Toast>;
	let element: HTMLElement;

	beforeEach(() => {
		vi.useFakeTimers();
		fixture = TestBed.createComponent(Toast);
		element = fixture.nativeElement as HTMLElement;
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	function show(message: ToastMessage | null): void {
		fixture.componentRef.setInput("message", message);
		fixture.detectChanges();
	}

	function wait(ms: number): void {
		vi.advanceTimersByTime(ms);
		fixture.detectChanges();
	}

	const text = () => element.querySelector("p")?.textContent;

	it("shows a message for a few seconds, in an alert", () => {
		show(null);
		expect(element.getAttribute("role")).toBe("alert");
		expect(text()).toBeUndefined();
		show({ id: 1, text: "Not valid." });
		expect(text()).toBe("Not valid.");
		wait(TOAST_MS - 1);
		expect(text()).toBe("Not valid.");
		wait(1);
		expect(text()).toBeUndefined();
	});

	it("shows the same text again, in a new element and for the whole time", () => {
		show({ id: 1, text: "Not valid." });
		const first = element.querySelector("p");
		wait(TOAST_MS - 1);
		show({ id: 2, text: "Not valid." });
		expect(element.querySelector("p")).not.toBe(first);
		wait(TOAST_MS - 1);
		expect(text()).toBe("Not valid.");
		wait(1);
		expect(text()).toBeUndefined();
	});
});
