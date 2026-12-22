import { TestBed } from "@angular/core/testing";
import { readText } from "../testing/files";
import { TimerRing } from "./timer-ring";

describe("TimerRing", () => {
	async function render(inputs: Record<string, unknown>): Promise<HTMLElement> {
		const fixture = TestBed.createComponent(TimerRing);
		for (const [name, value] of Object.entries(inputs)) {
			fixture.componentRef.setInput(name, value);
		}
		await fixture.whenStable();
		return fixture.nativeElement as HTMLElement;
	}

	it.each([
		[1, "0"],
		[0.75, "0.25"],
		[0, "1"],
	])("with %d left leaves out %s of the line", async (fraction, offset) => {
		const left = (await render({ fraction })).querySelector(".left");
		expect(left?.getAttribute("pathLength")).toBe("1");
		expect(left?.getAttribute("stroke-dashoffset")).toBe(offset);
	});

	it("is hidden from screen readers", async () => {
		const element = await render({ fraction: 1 });
		expect(element.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
	});

	it("changes its colour when it is urgent", async () => {
		expect((await render({ fraction: 0.5 })).classList).not.toContain("bad");
		expect((await render({ fraction: 0.1, urgent: true })).classList).toContain("bad");
		const css = await readText("src/app/shared/timer-ring/timer-ring.css");
		expect(css).toMatch(/:host\(\.bad\) \.left \{\s*stroke: var\(--bad\);/);
		expect(css).not.toMatch(/^\s*transition/m);
	});

	it("has the shape of a button when it is around one", async () => {
		expect((await render({ fraction: 1 })).classList).not.toContain("button");
		expect((await render({ fraction: 1, shape: "button" })).classList).toContain("button");
	});
});
