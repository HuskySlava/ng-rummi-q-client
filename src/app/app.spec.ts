import { TestBed } from "@angular/core/testing";
import { App } from "./app";
import { ToastService } from "./shared/ui/toast/toast.service";

describe("App", () => {
	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [App],
		}).compileComponents();
	});

	it("should create the app", () => {
		const fixture = TestBed.createComponent(App);
		const app = fixture.componentInstance;
		expect(app).toBeTruthy();
	});

	it("shows the page inside main and leaves the h1 to the page", async () => {
		const fixture = TestBed.createComponent(App);
		await fixture.whenStable();
		const compiled = fixture.nativeElement as HTMLElement;
		expect(compiled.querySelector("main router-outlet")).not.toBeNull();
		expect(compiled.querySelector("h1")).toBeNull();
	});

	it("shows the toast once, outside of the page", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		const fixture = TestBed.createComponent(App);
		TestBed.inject(ToastService).show("Not valid.");
		await fixture.whenStable();
		const toasts = (fixture.nativeElement as HTMLElement).querySelectorAll("rq-toast");
		expect([...toasts].map((one) => one.textContent?.trim())).toEqual(["Not valid."]);
		expect(toasts[0].closest("main")).toBeNull();
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});
});
