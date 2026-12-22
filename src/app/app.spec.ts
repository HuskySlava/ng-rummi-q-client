import { TestBed } from "@angular/core/testing";
import { App } from "./app";
import { AnnounceService } from "./shared/a11y/announce.service";
import { liveRegions } from "./shared/testing/fake-wait";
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

	it("has exactly one live region, also while a dialog is open and after it", async () => {
		const fixture = TestBed.createComponent(App);
		const element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		await fixture.whenStable();
		const announce = TestBed.inject(AnnounceService);
		const dialog = document.createElement("dialog");
		element.append(dialog);
		expect(liveRegions().length).toBe(1);
		expect(element.contains(liveRegions()[0])).toBe(true);
		expect(liveRegions()[0].closest("main, dialog")).toBeNull();
		announce.enter(dialog);
		expect(liveRegions().map((one) => one.parentElement)).toEqual([dialog]);
		announce.leave(dialog);
		dialog.remove();
		expect(liveRegions().length).toBe(1);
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
