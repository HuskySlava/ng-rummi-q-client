import { TestBed } from "@angular/core/testing";
import { Choice } from "./choice";

describe("Choice", () => {
	it("shows the answer now, and tells about another one", async () => {
		const fixture = TestBed.createComponent<Choice<string>>(Choice);
		fixture.componentRef.setInput("legend", "Motion");
		fixture.componentRef.setInput("name", "motion");
		fixture.componentRef.setInput("options", [
			{ value: "on", label: "On" },
			{ value: "off", label: "Reduced" },
		]);
		fixture.componentRef.setInput("value", "on");
		const picked: string[] = [];
		fixture.componentInstance.valueChange.subscribe((value) => picked.push(value));
		await fixture.whenStable();

		const element = fixture.nativeElement as HTMLElement;
		const radios = [...element.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
		expect(element.querySelector("legend")?.textContent).toBe("Motion");
		expect(radios.map((one) => one.closest("label")?.textContent?.trim())).toEqual([
			"On",
			"Reduced",
		]);
		expect(radios.map((one) => one.name)).toEqual(["motion", "motion"]);
		expect(radios.map((one) => one.checked)).toEqual([true, false]);

		radios[1].click();
		expect(picked).toEqual(["off"]);
		fixture.componentRef.setInput("value", "off");
		await fixture.whenStable();
		expect(radios.map((one) => one.checked)).toEqual([false, true]);
	});
});
