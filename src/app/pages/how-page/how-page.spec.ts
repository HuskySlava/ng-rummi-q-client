import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { HowPage } from "./how-page";

describe("HowPage", () => {
	it("has a title, the cards and a way back", async () => {
		TestBed.configureTestingModule({ providers: [provideRouter([])] });
		const fixture = TestBed.createComponent(HowPage);
		await fixture.whenStable();
		const element = fixture.nativeElement as HTMLElement;
		expect(element.querySelector("h1")?.textContent).toBe("How to play");
		expect(element.querySelector("rq-how-to-play .text")?.textContent).toBe(
			"Make melds of 3 or more tiles.",
		);
		const back = element.querySelector("a");
		expect([back?.textContent?.trim(), back?.getAttribute("href")]).toEqual(["Back", "/"]);
		const main = [...element.querySelectorAll(".btn-accent")];
		expect(main.map((one) => [one.textContent?.trim(), one.getAttribute("href")])).toEqual([
			["Start playing", "/"],
		]);
	});
});
