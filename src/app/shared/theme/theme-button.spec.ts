import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ICONS } from "../ui/icon/icons";
import { ThemeButton } from "./theme-button";
import { type Theme, ThemeService } from "./theme-service";

describe("ThemeButton", () => {
	it("goes from system to light to dark and back, and says which one is on", async () => {
		const theme = signal<Theme>("system");
		TestBed.configureTestingModule({
			providers: [
				{ provide: ThemeService, useValue: { theme, set: (next: Theme) => theme.set(next) } },
			],
		});
		const fixture = TestBed.createComponent(ThemeButton);
		await fixture.whenStable();
		const button = (fixture.nativeElement as HTMLElement).querySelector("button")!;

		const seen: unknown[] = [];
		for (let i = 0; i < 4; i++) {
			seen.push([button.getAttribute("aria-label"), button.querySelector("path")?.getAttribute("d")]);
			button.click();
			await fixture.whenStable();
		}
		expect(seen).toEqual([
			["Theme: system", ICONS.system],
			["Theme: light", ICONS.sun],
			["Theme: dark", ICONS.moon],
			["Theme: system", ICONS.system],
		]);
	});
});
