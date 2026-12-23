import { TestBed } from "@angular/core/testing";
import { readText } from "../../../shared/testing/files";
import { type TurnTime, turnTime } from "../../../shared/time/turn-timer";
import { TurnLine } from "./turn-line";

describe("TurnLine", () => {
	const END = "2030-01-01T12:01:00Z";

	/** The line of a turn of 60 seconds, with some of them left. */
	async function render(secondsLeft: number): Promise<HTMLElement> {
		const time: TurnTime =
			turnTime(END, 60, Date.parse(END) - secondsLeft * 1000) ?? expect.fail("No time");
		const fixture = TestBed.createComponent(TurnLine);
		fixture.componentRef.setInput("time", time);
		await fixture.whenStable();
		return fixture.nativeElement as HTMLElement;
	}
	const line = (element: HTMLElement) =>
		element.querySelector<HTMLElement>(".left") ?? expect.fail("No line");

	it.each([
		["full", 60, "scaleX(1)", false],
		["half", 30, "scaleX(0.5)", false],
		["just before the last 10 seconds", 10.5, "scaleX(0.175)", false],
		["in the last 10 seconds", 6, "scaleX(0.1)", true],
		["over", 0, "scaleX(0)", true],
	])("is %s", async (_, secondsLeft, transform, urgent) => {
		const left = line(await render(secondsLeft));
		expect(left.style.transform).toBe(transform);
		expect(left.classList.contains("urgent")).toBe(urgent);
	});

	it("is hidden from screen readers", async () => {
		expect((await render(60)).getAttribute("aria-hidden")).toBe("true");
	});

	it("shrinks to the left, and turns to the colour for problems", async () => {
		const css = await readText("src/app/pages/game-page/turn-line/turn-line.css");
		expect(css).toMatch(/\.left \{[^}]*background-color: var\(--accent\);/);
		expect(css).toMatch(/\.left \{[^}]*transform-origin: left;/);
		expect(css).toMatch(/\.urgent \{\s*background-color: var\(--bad\);/);
		expect(css).not.toMatch(/^\s*transition/m);
	});
});
