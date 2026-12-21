import { TestBed } from "@angular/core/testing";
import { Logo } from "./logo";

describe("Logo", () => {
	it("reads as the name, with a tile that is only decoration", async () => {
		const fixture = TestBed.createComponent(Logo);
		await fixture.whenStable();
		const element = fixture.nativeElement as HTMLElement;
		expect(element.textContent?.trim()).toBe("Rummi Q");
		expect(element.querySelector(".tile")?.getAttribute("aria-hidden")).toBe("true");
	});
});
