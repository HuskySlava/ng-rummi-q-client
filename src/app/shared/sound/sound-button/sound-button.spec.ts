import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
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
	});
});
