import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Toast } from "./toast";
import { TOAST_MS, ToastService } from "./toast.service";

describe("Toast", () => {
	let fixture: ComponentFixture<Toast>;
	let element: HTMLElement;
	let service: ToastService;

	beforeEach(() => {
		vi.useFakeTimers();
		service = TestBed.inject(ToastService);
		fixture = TestBed.createComponent(Toast);
		element = fixture.nativeElement as HTMLElement;
		fixture.detectChanges();
	});

	afterEach(() => vi.useRealTimers());

	function show(text: string): void {
		service.show(text);
		fixture.detectChanges();
	}

	const buttons = () => [...element.querySelectorAll("button")];
	const texts = () => buttons().map((one) => one.textContent?.trim());

	it("shows one message at a time, until its time is over", () => {
		expect(texts()).toEqual([]);
		show("One.");
		show("Two.");
		expect(texts()).toEqual(["Two."]);
		vi.advanceTimersByTime(TOAST_MS);
		fixture.detectChanges();
		expect(texts()).toEqual([]);
	});

	it("shows the same text again in a new element", () => {
		show("One.");
		const [first] = buttons();
		show("One.");
		expect(buttons()[0]).not.toBe(first);
	});

	it("goes with a tap", () => {
		show("One.");
		buttons()[0].click();
		fixture.detectChanges();
		expect(texts()).toEqual([]);
		expect(service.toast()).toBeNull();
	});

	it("is no live region of its own: the page has one", () => {
		show("One.");
		expect(element.hasAttribute("role")).toBe(false);
		expect(element.querySelector("[role], [aria-live]")).toBeNull();
	});
});
