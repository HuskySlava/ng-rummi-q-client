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
		["\u{1f469}\u200d\u{1f467}\u200d\u{1f466} Us", "\u{1f469}\u200d\u{1f467}\u200d\u{1f466}"],
		["e\u0301a", "E\u0301"],
		["", ""],
	])("shows the first letter of %j", async (name, letter) => {
		expect((await render(name)).textContent).toBe(letter);
	});

	it("works in a browser without Intl.Segmenter", async () => {
		vi.stubGlobal("Intl", { Segmenter: undefined });
		const element = await render("🦊 Fox");
		vi.unstubAllGlobals();
		expect(element.textContent).toBe("🦊");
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
