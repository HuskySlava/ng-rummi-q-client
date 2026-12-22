import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Icon } from "./icon";
import { IconName, ICONS } from "./icons";

const NAMES: IconName[] = [
	"back",
	"next",
	"menu",
	"settings",
	"copy",
	"check",
	"close",
	"sound-on",
	"sound-off",
	"sun",
	"moon",
	"system",
	"sort",
	"undo",
	"hint",
	"bot",
	"crown",
];

describe("Icon", () => {
	async function render(name: IconName, size?: number): Promise<SVGElement | null> {
		const fixture: ComponentFixture<Icon> = TestBed.createComponent(Icon);
		fixture.componentRef.setInput("name", name);
		if (size !== undefined) {
			fixture.componentRef.setInput("size", size);
		}
		await fixture.whenStable();
		return (fixture.nativeElement as HTMLElement).querySelector("svg");
	}

	it("has exactly the documented icons", () => {
		expect(Object.keys(ICONS).sort()).toEqual([...NAMES].sort());
	});

	it.each(NAMES)("draws %s and hides it from screen readers", async (name) => {
		const svg = await render(name);
		expect(svg?.getAttribute("aria-hidden")).toBe("true");
		expect(svg?.getAttribute("stroke")).toBe("currentColor");
		expect(svg?.querySelector("path")?.getAttribute("d")).toBe(ICONS[name]);
		expect(ICONS[name]).not.toBe("");
	});

	it("is 24 px unless a size is given", async () => {
		expect((await render("back"))?.getAttribute("width")).toBe("24");
		const large = await render("back", 32);
		expect(large?.getAttribute("width")).toBe("32");
		expect(large?.getAttribute("height")).toBe("32");
	});
});
