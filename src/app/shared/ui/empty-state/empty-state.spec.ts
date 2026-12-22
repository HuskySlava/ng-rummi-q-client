import { ComponentFixture, TestBed } from "@angular/core/testing";
import { EmptyState } from "./empty-state";

describe("EmptyState", () => {
	let fixture: ComponentFixture<EmptyState>;
	let element: HTMLElement;

	async function render(inputs: Record<string, unknown> = {}): Promise<void> {
		fixture = TestBed.createComponent(EmptyState);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		const all = { heading: "Nothing here.", actionLabel: "Back to start", ...inputs };
		Object.entries(all).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
		await fixture.whenStable();
	}

	afterEach(() => element.remove());

	it("has words and one accent button", async () => {
		await render({ text: "Check the code." });
		const action = vi.fn();
		fixture.componentInstance.action.subscribe(action);
		expect(element.querySelector("h1")?.textContent).toBe("Nothing here.");
		expect(element.querySelector("p")?.textContent).toBe("Check the code.");
		const buttons = [...element.querySelectorAll("button")];
		expect(buttons.map((one) => one.textContent?.trim())).toEqual(["Back to start"]);
		expect(buttons[0].classList).toContain("btn-accent");
		buttons[0].click();
		expect(action).toHaveBeenCalledTimes(1);
	});

	it("leaves out what isn't there, and leaves the focus alone", async () => {
		await render();
		expect(element.querySelector("p")).toBeNull();
		expect(element.contains(document.activeElement)).toBe(false);
	});

	it("can be a part of a page, and can take the focus", async () => {
		await render({ inPage: true, takeFocus: true });
		expect(element.querySelector("h1")).toBeNull();
		expect(document.activeElement).toBe(element.querySelector("h2"));
	});
});
