import { TestBed } from "@angular/core/testing";
import { ANIMATOR } from "../../motion/animator";
import { SettingsService } from "../../services/settings.service";
import { FakeAnimator } from "../../testing/fake-animator";
import { fakeStorage } from "../../testing/fake-storage";
import { TileStack } from "./tile-stack";

describe("TileStack", () => {
	it.each([
		{ count: 0, tiles: 0, label: "0 hidden tiles" },
		{ count: 1, tiles: 1, label: "1 hidden tile" },
		{ count: 2, tiles: 2, label: "2 hidden tiles" },
		{ count: 14, tiles: 3, label: "14 hidden tiles" },
	])("shows $count as a fan of $tiles", async ({ count, tiles, label }) => {
		const fixture = TestBed.createComponent(TileStack);
		fixture.componentRef.setInput("count", count);
		await fixture.whenStable();
		const element = fixture.nativeElement as HTMLElement;

		expect(element.getAttribute("role")).toBe("img");
		expect(element.getAttribute("aria-label")).toBe(label);
		expect(element.textContent?.trim()).toBe(String(count));
		expect(element.querySelector(".fan")?.getAttribute("aria-hidden")).toBe("true");
		expect(element.querySelectorAll("rq-tile").length).toBe(tiles);
		expect(element.querySelectorAll("rq-tile.face-down").length).toBe(tiles);
	});

	describe("when the count changes", () => {
		let animator: FakeAnimator;

		beforeEach(() => {
			vi.stubGlobal("localStorage", fakeStorage());
			animator = new FakeAnimator();
			TestBed.configureTestingModule({
				providers: [{ provide: ANIMATOR, useValue: animator }],
			});
		});

		afterEach(() => {
			vi.unstubAllGlobals();
			document.documentElement.removeAttribute("data-motion");
		});

		async function count(from: number, to: number, dips: boolean): Promise<HTMLElement> {
			const fixture = TestBed.createComponent(TileStack);
			fixture.componentRef.setInput("dips", dips);
			fixture.componentRef.setInput("count", from);
			await fixture.whenStable();
			expect(animator.all).toEqual([]);
			fixture.componentRef.setInput("count", to);
			await fixture.whenStable();
			return fixture.nativeElement as HTMLElement;
		}

		it("dips when a tile leaves", async () => {
			const element = await count(62, 61, true);
			expect(animator.all.map((one) => one.element)).toEqual([element.querySelector(".fan")]);
			expect(animator.all[0].frames.map((frame) => frame["transform"])).toEqual([
				"none",
				"translateY(4px)",
				"none",
			]);
		});

		it("stays still when tiles come", async () => {
			await count(20, 62, true);
			expect(animator.all).toEqual([]);
		});

		it("stays still unless it is asked to dip", async () => {
			await count(62, 61, false);
			expect(animator.all).toEqual([]);
		});

		it("stays still under reduced motion", async () => {
			TestBed.inject(SettingsService).setMotion("off");
			await count(62, 61, true);
			expect(animator.all).toEqual([]);
		});
	});
});
