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

	describe("with numbers", () => {
		async function create() {
			const fixture = TestBed.createComponent<Choice<number>>(Choice);
			fixture.componentRef.setInput("legend", "Time");
			fixture.componentRef.setInput("name", "time");
			fixture.componentRef.setInput("options", [
				{ value: 30, label: "30 s" },
				{ value: 0, label: "None" },
			]);
			fixture.componentRef.setInput("value", 30);
			await fixture.whenStable();
			const element = fixture.nativeElement as HTMLElement;
			const radios = [...element.querySelectorAll<HTMLInputElement>("input")];
			return { fixture, radios, group: element.querySelector("fieldset")! };
		}

		it("gives them back as numbers, also 0", async () => {
			const { fixture, radios } = await create();
			const picked: number[] = [];
			fixture.componentInstance.valueChange.subscribe((value) => picked.push(value));
			radios[1].click();
			fixture.componentRef.setInput("value", 0);
			await fixture.whenStable();
			expect(radios.map((one) => one.checked)).toEqual([false, true]);
			radios[0].click();
			expect(picked).toEqual([0, 30]);
		});

		it("can be disabled as a whole", async () => {
			const { fixture, radios, group } = await create();
			expect(group.disabled).toBe(false);
			fixture.componentRef.setInput("disabled", true);
			await fixture.whenStable();
			expect(group.disabled).toBe(true);
			expect(radios.map((one) => one.matches(":disabled"))).toEqual([true, true]);
			expect(radios.map((one) => one.checked)).toEqual([true, false]);
		});
	});
});
