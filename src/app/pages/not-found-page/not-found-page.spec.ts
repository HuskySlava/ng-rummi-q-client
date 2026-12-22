import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { NotFoundPage } from "./not-found-page";

describe("NotFoundPage", () => {
	it("says that nothing is here, and leads back to the start", async () => {
		const navigate = vi.fn(() => Promise.resolve(true));
		TestBed.configureTestingModule({
			providers: [{ provide: Router, useValue: { navigate } }],
		});
		const fixture = TestBed.createComponent(NotFoundPage);
		await fixture.whenStable();
		const element = fixture.nativeElement as HTMLElement;
		expect(element.querySelector("h1")?.textContent).toBe("There is nothing at this address.");
		const buttons = [...element.querySelectorAll("button")];
		expect(buttons.map((one) => one.textContent?.trim())).toEqual(["Back to start"]);
		buttons[0].click();
		expect(navigate).toHaveBeenCalledExactlyOnceWith(["/"]);
	});
});
