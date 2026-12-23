import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { ANIMATOR } from "../../../shared/motion/animator";
import { T_BASE } from "../../../shared/motion/motion-tokens";
import { SettingsService } from "../../../shared/services/settings.service";
import { FakeAnimator } from "../../../shared/testing/fake-animator";
import { fakeStorage } from "../../../shared/testing/fake-storage";
import { readText } from "../../../shared/testing/files";
import { TEXT } from "../../../shared/text";
import { MainButton } from "./main-button";

describe("MainButton", () => {
	let animator: FakeAnimator;
	let fixture: ComponentFixture<MainButton>;
	let element: HTMLElement;

	beforeEach(async () => {
		vi.stubGlobal("localStorage", fakeStorage());
		animator = new FakeAnimator();
		TestBed.configureTestingModule({ providers: [{ provide: ANIMATOR, useValue: animator }] });
		fixture = TestBed.createComponent(MainButton);
		element = fixture.nativeElement as HTMLElement;
		// jsdom has no layout: the button is as wide as its new label says.
		Object.defineProperty(button(), "offsetWidth", {
			get: () => (label() === TEXT.actions.draw ? 138 : 166),
		});
		await show("draw");
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		document.documentElement.removeAttribute("data-motion");
	});

	const button = () => element.querySelector("button")!;
	const label = () => element.querySelector("button > span:not(.old)")?.textContent;
	const old = () => element.querySelector(".old");

	async function show(kind: "draw" | "end"): Promise<void> {
		fixture.componentRef.setInput("kind", kind);
		await fixture.whenStable();
	}

	it("is just there at first", () => {
		expect(button().textContent?.trim()).toBe(TEXT.actions.draw);
		expect(old()).toBeNull();
		expect(animator.all).toEqual([]);
	});

	it("cross-fades the labels, with only the new one in its name", async () => {
		await show("end");
		expect(label()).toBe(TEXT.actions.end);
		expect(old()?.textContent).toBe(TEXT.actions.draw);
		expect(old()?.getAttribute("aria-hidden")).toBe("true");
		expect(animator.running.map((one) => [one.element.className, one.frames])).toEqual([
			["old", [{ opacity: 1 }, { opacity: 0 }]],
			["", [{ opacity: 0 }, { opacity: 1 }]],
			[button().className, [{ width: "138px" }, { width: "166px" }]],
		]);
		expect(animator.running.every((one) => one.options.duration === T_BASE)).toBe(true);
		await animator.finishAll();
		await fixture.whenStable();
		expect(old()).toBeNull();
	});

	it("turns around in the middle", async () => {
		await show("end");
		await show("draw");
		expect(label()).toBe(TEXT.actions.draw);
		expect(old()?.textContent).toBe(TEXT.actions.end);
		expect(animator.running.length).toBeLessThanOrEqual(3);
	});

	it("stays the same button, so it keeps the focus", async () => {
		const before = button();
		await show("end");
		expect(button()).toBe(before);
	});

	it("only changes its label under reduced motion", async () => {
		TestBed.inject(SettingsService).setMotion("off");
		await show("end");
		expect(button().textContent?.trim()).toBe(TEXT.actions.end);
		expect(old()).toBeNull();
		expect(animator.all).toEqual([]);
	});

	it("is narrower beside the other buttons of an upright phone", async () => {
		const css = await readText("src/app/pages/game-page/main-button/main-button.css");
		expect(css).toMatch(/^\.main \{[^}]*padding-inline: var\(--space-48\);/m);
		expect(css).toMatch(
			/^:host-context\(\.buttons-below\) \.main \{\s*padding-inline: var\(--space-24\);/m,
		);
	});

	it("leaves nothing running behind", async () => {
		await show("end");
		fixture.destroy();
		expect(animator.running).toEqual([]);
	});
});
