import { TestBed } from "@angular/core/testing";
import { GameOver } from "./game-over";

describe("GameOver", () => {
	it("shows the winner and the scores, and goes home", async () => {
		const fixture = TestBed.createComponent(GameOver);
		fixture.componentRef.setInput("result", {
			title: "Ada wins",
			scores: [
				{ seat: 0, name: "Ada", score: 21 },
				{ seat: 1, name: "You", score: -21 },
			],
		});
		const home = vi.fn();
		fixture.componentInstance.home.subscribe(home);
		await fixture.whenStable();

		const element = fixture.nativeElement as HTMLElement;
		expect(element.querySelector("h2")?.textContent).toBe("Game over");
		expect(element.querySelector(".winner")?.textContent).toBe("Ada wins");
		const scores = [...element.querySelectorAll("li")].map((line) =>
			[...line.querySelectorAll("span")].map((one) => one.textContent),
		);
		expect(scores).toEqual([
			["Ada", "21"],
			["You", "-21"],
		]);
		element.querySelector("button")?.click();
		expect(home).toHaveBeenCalledTimes(1);
	});
});
