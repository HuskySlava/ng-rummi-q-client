import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ANIMATOR } from "../../../shared/motion/animator";
import { EASE, T_BASE } from "../../../shared/motion/motion-tokens";
import { type MotionSetting, SettingsService } from "../../../shared/services/settings.service";
import { FakeAnimator } from "../../../shared/testing/fake-animator";
import { RollingCount } from "./rolling-count";

describe("RollingCount", () => {
	let fixture: ComponentFixture<RollingCount>;
	let element: HTMLElement;
	let animator: FakeAnimator;
	const setting = signal<MotionSetting>("on");

	beforeEach(async () => {
		setting.set("on");
		animator = new FakeAnimator();
		TestBed.configureTestingModule({
			providers: [
				{ provide: ANIMATOR, useValue: animator },
				{ provide: SettingsService, useValue: { motion: setting } },
			],
		});
		fixture = TestBed.createComponent(RollingCount);
		element = fixture.nativeElement as HTMLElement;
		await set(9);
	});

	afterEach(() => document.documentElement.removeAttribute("data-motion"));

	async function set(value: number, delay = 0): Promise<void> {
		fixture.componentRef.setInput("value", value);
		fixture.componentRef.setInput("delay", delay);
		await fixture.whenStable();
	}

	const now = () => element.querySelector(".now");
	const old = () => element.querySelector(".old");

	it("shows its first number at once", () => {
		expect(now()?.textContent).toBe("9");
		expect(old()).toBeNull();
		expect(animator.all).toEqual([]);
	});

	it.each([10, 8])(
		"rolls to %i: the old number leaves upward, the new one follows",
		async (value) => {
			await set(value);
			expect(now()?.textContent).toBe(`${value}`);
			expect(old()?.textContent).toBe("9");
			// Only the new number is read out.
			expect(old()?.getAttribute("aria-hidden")).toBe("true");
			const [leave, enter] = animator.all;
			expect(leave.element).toBe(old());
			expect(leave.frames.at(-1)).toEqual({ transform: "translateY(-100%)", opacity: 0 });
			expect(enter.element).toBe(now());
			expect(enter.frames[0]).toEqual({ transform: "translateY(100%)", opacity: 0 });
			expect(enter.options).toEqual({
				delay: 0,
				duration: T_BASE,
				easing: EASE,
				fill: "both",
			});
		},
	);

	it("waits for the delay", async () => {
		await set(10, 420);
		expect(animator.all.map((one) => one.options.delay)).toEqual([420, 420]);
	});

	it("leaves nothing behind", async () => {
		await set(10);
		const all = [...animator.all];
		await animator.finishAll();
		await fixture.whenStable();
		expect(old()).toBeNull();
		expect(now()?.hasAttribute("style")).toBe(false);
		// `both` would hold the last frame for ever.
		expect(all.map((one) => one.status)).toEqual(["cancelled", "cancelled"]);
	});

	it("starts again with a change during a roll", async () => {
		await set(10);
		await set(11);
		expect(animator.all.map((one) => one.status)).toEqual([
			"cancelled",
			"cancelled",
			"running",
			"running",
		]);
		expect(old()?.textContent).toBe("10");
		await animator.finishAll();
		await fixture.whenStable();
		expect(old()).toBeNull();
		expect(now()?.textContent).toBe("11");
	});

	it("changes at once with reduced motion", async () => {
		setting.set("off");
		await set(10);
		expect(now()?.textContent).toBe("10");
		expect(old()).toBeNull();
		expect(animator.all).toEqual([]);
	});

	it("stops when it goes away", async () => {
		await set(10);
		fixture.destroy();
		expect(animator.running).toEqual([]);
	});
});
