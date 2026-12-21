import { TestBed } from "@angular/core/testing";
import { readText } from "../../testing/files";
import { Avatar } from "./avatar";

describe("Avatar", () => {
	async function render(name: string, seat = 1): Promise<HTMLElement> {
		const fixture = TestBed.createComponent(Avatar);
		fixture.componentRef.setInput("name", name);
		fixture.componentRef.setInput("seat", seat);
		await fixture.whenStable();
		return fixture.nativeElement as HTMLElement;
	}

	it.each([
		["Linus", "L"],
		[" ada", "A"],
		["🦊 Fox", "🦊"],
		["", ""],
	])("shows the first letter of %j", async (name, letter) => {
		expect((await render(name)).textContent).toBe(letter);
	});

	it("knows its seat and is hidden from screen readers", async () => {
		const element = await render("Linus", 3);
		expect(element.getAttribute("data-seat")).toBe("3");
		expect(element.getAttribute("aria-hidden")).toBe("true");
	});

	it("has a tile colour for every seat", async () => {
		const css = await readText("src/app/shared/ui/avatar/avatar.css");
		expect([...css.matchAll(/--tile-(red|blue|black|purple)/g)].map((match) => match[1])).toEqual([
			"red",
			"blue",
			"black",
			"purple",
		]);
	});
});
