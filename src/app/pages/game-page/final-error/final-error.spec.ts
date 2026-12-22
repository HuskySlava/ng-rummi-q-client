import { TestBed } from "@angular/core/testing";
import { FinalError } from "./final-error";

describe("FinalError", () => {
	it("says what is wrong, takes the focus, and only leads home", async () => {
		const fixture = TestBed.createComponent(FinalError);
		const element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		fixture.componentRef.setInput("text", "The connection was lost.");
		const home = vi.fn();
		fixture.componentInstance.home.subscribe(home);
		await fixture.whenStable();

		const title = element.querySelector("h1");
		expect(title?.textContent).toBe("The connection was lost.");
		expect(document.activeElement).toBe(title);
		const buttons = [...element.querySelectorAll("button")];
		expect(buttons.map((one) => one.textContent?.trim())).toEqual(["Back to start"]);
		expect(buttons[0].classList).toContain("btn-accent");
		buttons[0].click();
		expect(home).toHaveBeenCalledTimes(1);
		element.remove();
	});
});
