import { ComponentFixture, TestBed } from "@angular/core/testing";
import { readText } from "../../testing/files";
import { Icon } from "./icon";
import { IconName, ICONS } from "./icons";

const NAMES: IconName[] = [
	"back",
	"next",
	"menu",
	"settings",
	"copy",
	"share",
	"check",
	"close",
	"sound-on",
	"sound-off",
	"sort",
	"undo",
	"hint",
	"hint-off",
	"count",
	"count-off",
	"expand",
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

	it("draws its line only when asked, and not under reduced motion", async () => {
		expect((await render("check"))?.querySelector(".draws")).toBeNull();
		const fixture = TestBed.createComponent(Icon);
		fixture.componentRef.setInput("name", "check");
		fixture.componentRef.setInput("draws", true);
		await fixture.whenStable();
		const path = (fixture.nativeElement as HTMLElement).querySelector("path.draws");
		expect(path?.getAttribute("pathLength")).toBe("1");
		const source = (await readText("src/app/shared/ui/icon/icon.ts")).replace(/\s+/g, " ");
		const none = ".draws { animation: none; }";
		expect(source).toContain(`@media (prefers-reduced-motion: reduce) { ${none} }`);
		expect(source).toContain(`:host-context([data-motion="reduced"]) ${none}`);
	});

	it("is 24 px unless a size is given", async () => {
		expect((await render("back"))?.getAttribute("width")).toBe("24");
		const large = await render("back", 32);
		expect(large?.getAttribute("width")).toBe("32");
		expect(large?.getAttribute("height")).toBe("32");
	});
});
