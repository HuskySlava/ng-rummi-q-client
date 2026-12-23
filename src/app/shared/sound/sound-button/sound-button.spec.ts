import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { readText } from "../../testing/files";
import { ICONS } from "../../ui/icon/icons";
import { SoundService } from "../sound.service";
import { SoundButton } from "./sound-button";

describe("SoundButton", () => {
	it("is a switch that says and shows whether sound is on", async () => {
		const on = signal(true);
		const toggle = vi.fn(() => on.update((value) => !value));
		TestBed.configureTestingModule({
			providers: [{ provide: SoundService, useValue: { on, toggle } }],
		});
		const fixture = TestBed.createComponent(SoundButton);
		await fixture.whenStable();
		const button = (fixture.nativeElement as HTMLElement).querySelector("button")!;
		const shown = () => [
			button.getAttribute("aria-checked"),
			button.querySelector("path")?.getAttribute("d"),
		];

		expect(button.getAttribute("role")).toBe("switch");
		expect(button.classList).not.toContain("btn-accent");
		expect(shown()).toEqual(["true", ICONS["sound-on"]]);
		button.click();
		await fixture.whenStable();
		expect(toggle).toHaveBeenCalledOnce();
		expect(shown()).toEqual(["false", ICONS["sound-off"]]);
		expect(button.getAttribute("aria-label")).toBe("Sound");
		expect(button.querySelector(".thumb")?.closest('[aria-hidden="true"]')).not.toBeNull();
	});

	describe("the styles of every switch", () => {
		let css: string;

		beforeAll(async () => {
			css = await readText("src/styles/_switch.css");
		});

		it("are in the app", async () => {
			expect(await readText("src/styles/styles.css")).toContain("_switch.css");
		});

		it("show that it is disabled", () => {
			expect(css).toMatch(/^\.switch:disabled \{\s*opacity: 0\.5;\s*cursor: not-allowed;/m);
		});

		it("put the thumb on the left for off and on the right for on", () => {
			const thumb = /^\.switch \.thumb \{([^}]*)\}/m.exec(css)?.[1];
			expect(thumb).toContain("transition: transform var(--t-base) var(--ease);");
			expect(thumb).not.toMatch(/\stransform:/);
			expect(css).toMatch(
				/^\.switch\[aria-checked="true"\] \.thumb \{[^}]*transform: translateX\(100%\);/m,
			);
		});

		it("don't let it glide with reduced motion", () => {
			expect(css).toMatch(
				/@media \(prefers-reduced-motion: reduce\) \{\s*\.switch \.thumb \{\s*transition: none;/,
			);
			expect(css).toMatch(
				/^\[data-motion="reduced"\] \.switch \.thumb \{\s*transition: none;/m,
			);
		});
	});
});
