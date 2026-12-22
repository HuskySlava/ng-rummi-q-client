import { TestBed } from "@angular/core/testing";
import { readText } from "../../testing/files";
import { PlayerName } from "./player-name";

describe("PlayerName", () => {
	it.each(["Ada", "<b>Ada</b>", "\u202eadA", " two  spaces "])(
		"shows %j as typed",
		async (name) => {
			const fixture = TestBed.createComponent(PlayerName);
			fixture.componentRef.setInput("name", name);
			await fixture.whenStable();
			const element = fixture.nativeElement as HTMLElement;
			expect([...element.querySelectorAll("*")].map((one) => one.localName)).toEqual(["bdi"]);
			expect(element.textContent).toBe(name);
		},
	);

	it("is cut by the styles", async () => {
		const css = await readText("src/app/shared/ui/player-name/player-name.css");
		for (const rule of ["overflow: hidden", "text-overflow: ellipsis", "white-space: nowrap"]) {
			expect(css).toContain(`${rule};`);
		}
		expect(css).toContain("min-width: 0;");
	});
});
