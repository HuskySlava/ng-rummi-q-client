import { TestBed } from "@angular/core/testing";
import type { MeldBadge as Badge } from "../../../game/badges";
import { ICONS } from "../../../shared/ui/icon/icons";
import { MeldBadge } from "./meld-badge";

describe("MeldBadge", () => {
	async function render(badge: Badge): Promise<HTMLElement> {
		const fixture = TestBed.createComponent(MeldBadge);
		fixture.componentRef.setInput("badge", badge);
		await fixture.whenStable();
		return fixture.nativeElement as HTMLElement;
	}

	const icon = (element: HTMLElement) => element.querySelector("path")?.getAttribute("d");

	it("shows a value, and says what it is", async () => {
		const element = await render({ kind: "value", value: 18 });
		expect(element.textContent?.trim()).toBe("18");
		expect(element.getAttribute("role")).toBe("img");
		expect(element.getAttribute("aria-label")).toBe("Worth 18");
		expect(element.classList).toContain("rq-badge-value");
	});

	it("shows a check or a cross, which are not only two colours", async () => {
		const good = await render({ kind: "valid", label: "Valid meld" });
		expect(icon(good)).toBe(ICONS.check);
		expect(good.getAttribute("aria-label")).toBe("Valid meld");
		const bad = await render({ kind: "invalid", label: "A run is one colour." });
		expect(icon(bad)).toBe(ICONS.close);
		expect(bad.getAttribute("aria-label")).toBe("A run is one colour.");
	});
});
