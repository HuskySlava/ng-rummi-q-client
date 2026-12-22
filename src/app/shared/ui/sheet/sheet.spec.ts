import { Component } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { fakeDialog } from "../../testing/fake-dialog";
import { Sheet } from "./sheet";

@Component({
	imports: [Sheet],
	template: `<rq-sheet heading="Settings" (dismiss)="dismissed = dismissed + 1"
		><p>Inside</p></rq-sheet
	>`,
})
class Host {
	dismissed = 0;
}

describe("Sheet", () => {
	let fixture: ComponentFixture<Host>;
	let element: HTMLElement;
	const dialog = () => element.querySelector("dialog")!;

	beforeEach(async () => {
		fakeDialog();
		fixture = TestBed.createComponent(Host);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		await fixture.whenStable();
	});

	afterEach(() => element.remove());

	it("is a dialog that is named by its title, which has the focus", () => {
		expect(dialog().open).toBe(true);
		const title = element.querySelector("h2")!;
		expect(title.textContent).toBe("Settings");
		expect(dialog().getAttribute("aria-labelledby")).toBe(title.id);
		expect(document.activeElement).toBe(title);
		expect(dialog().textContent).toContain("Inside");
	});

	it.each<[string, () => void, number]>([
		["Escape", () => dialog().dispatchEvent(new Event("cancel", { cancelable: true })), 1],
		["its button", () => element.querySelector("button")?.click(), 1],
		["a click beside it", () => dialog().click(), 1],
		["a click inside", () => element.querySelector("p")?.click(), 0],
	])("wants to close with %s, or not", (_, act, times) => {
		act();
		expect(fixture.componentInstance.dismissed).toBe(times);
	});
});
