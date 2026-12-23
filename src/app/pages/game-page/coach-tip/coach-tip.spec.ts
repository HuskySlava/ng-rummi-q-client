import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import type { Tip } from "../../../game/coach";
import { Coach } from "../../../shared/coach/coach-service";
import { FakeWait } from "../../../shared/testing/fake-wait";
import { CoachTip } from "./coach-tip";

@Component({
	imports: [CoachTip],
	template: `
		<div data-motion-zone="table">
			<div data-meld="1"></div>
			<p class="problem">{{ problem() }}</p>
		</div>
		<app-coach-tip
			[tip]="tip()"
			[table]="table()"
			[meld]="meld()"
			(gotIt)="heard.push('got it')"
			(skip)="heard.push('skip')"
		/>
		<div data-motion-zone="shelf"><button data-motion-key="main">End turn</button></div>
	`,
})
class Host {
	readonly tip = signal<Tip>("drag");
	readonly table = signal<string[][]>([]);
	readonly meld = signal<number | null>(null);
	readonly problem = signal("");
	readonly heard: string[] = [];
}

describe("CoachTip", () => {
	let fixture: ComponentFixture<Host>;
	let element: HTMLElement;
	let speech: FakeWait;
	let shown: ReturnType<typeof vi.fn<(tip: Tip) => boolean>>;

	beforeEach(async () => {
		speech = new FakeWait();
		shown = vi.fn(() => true);
		TestBed.configureTestingModule({
			providers: [{ provide: Coach, useValue: { shown } }, speech.provider],
		});
		speech.listen();
		fixture = TestBed.createComponent(Host);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1000);
		vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(800);
		put('[data-motion-zone="table"]', 0, 100, 1000, 400);
		put('[data-motion-zone="shelf"]', 0, 500, 1000, 300);
		put('[data-meld="1"]', 100, 200, 100, 50);
		put('[data-motion-key="main"]', 800, 600, 100, 50);
		await fixture.whenStable();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		element.remove();
	});

	function put(selector: string, x: number, y: number, width: number, height: number): void {
		const target = element.querySelector(selector) ?? expect.fail(`No ${selector}`);
		const rect = new DOMRect(x, y, width, height);
		vi.spyOn(target, "getBoundingClientRect").mockReturnValue(rect);
	}

	const tip = () => element.querySelector<HTMLElement>("app-coach-tip")!;
	const place = () => [tip().style.left, tip().style.top];

	it("says its text once, and doesn't take the focus", async () => {
		expect(tip().querySelector("p")?.textContent).toBe(
			"Drag tiles to the table to make a meld.",
		);
		expect(speech.heard()).toBe("Drag tiles to the table to make a meld.");
		expect(tip().contains(document.activeElement)).toBe(false);
		fixture.componentInstance.table.set([["r07a"]]);
		await fixture.whenStable();
		expect(shown).toHaveBeenCalledExactlyOnceWith("drag");
		expect(speech.heard()).toBe("");
	});

	it("is silent when the tip was there before in this turn", async () => {
		speech.heard();
		shown.mockReturnValue(false);
		fixture.componentInstance.tip.set("end");
		await fixture.whenStable();
		expect(shown).toHaveBeenLastCalledWith("end");
		expect(tip().querySelector("p")?.textContent).toBe("Looks good. End your turn.");
		expect(speech.heard()).toBe("");
	});

	it("is next to what it is about", async () => {
		expect(place()).toEqual(["500px", "492px"]);
		fixture.componentInstance.tip.set("thirty");
		fixture.componentInstance.meld.set(1);
		await fixture.whenStable();
		expect(place()).toEqual(["150px", "258px"]);
		fixture.componentInstance.tip.set("seam");
		await fixture.whenStable();
		expect(place()).toEqual(["150px", "266px"]);
		fixture.componentInstance.tip.set("end");
		await fixture.whenStable();
		expect(place()).toEqual(["850px", "492px"]);
	});

	it("is below the problem text of the meld, when there is one", async () => {
		put(".problem", 100, 250, 108, 44);
		fixture.componentInstance.tip.set("thirty");
		fixture.componentInstance.meld.set(1);
		await fixture.whenStable();
		expect(place()).toEqual(["150px", "258px"]);
		fixture.componentInstance.problem.set("This meld needs 3 tiles.");
		fixture.componentInstance.table.set([["r07a"]]);
		await fixture.whenStable();
		expect(place()).toEqual(["154px", "302px"]);
	});

	it.each<[string, () => void]>([
		[
			"the table scrolls",
			() => element.querySelector("div")?.dispatchEvent(new Event("scroll")),
		],
		["the window changes", () => window.dispatchEvent(new Event("resize"))],
	])("moves along when %s", async (_, act) => {
		fixture.componentInstance.tip.set("thirty");
		fixture.componentInstance.meld.set(1);
		await fixture.whenStable();
		put('[data-meld="1"]', 100, 150, 100, 50);
		act();
		await fixture.whenStable();
		expect(place()).toEqual(["150px", "208px"]);
	});

	it("tells which button was pressed", () => {
		const buttons = [...tip().querySelectorAll("button")];
		expect(buttons.map((one) => one.textContent?.trim())).toEqual(["Got it", "Skip tips"]);
		buttons.forEach((one) => one.click());
		expect(fixture.componentInstance.heard).toEqual(["got it", "skip"]);
	});
});
