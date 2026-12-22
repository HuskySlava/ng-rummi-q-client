import { ComponentFixture, TestBed } from "@angular/core/testing";
import { fakeDialog } from "../../testing/fake-dialog";
import { ConfirmDialog } from "./confirm-dialog";

describe("ConfirmDialog", () => {
	let fixture: ComponentFixture<ConfirmDialog>;
	let element: HTMLElement;
	let before: HTMLButtonElement;
	let answers: boolean[];

	beforeEach(async () => {
		fakeDialog();
		before = document.createElement("button");
		document.body.append(before);
		before.focus();
		fixture = TestBed.createComponent(ConfirmDialog);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		fixture.componentRef.setInput("question", "Leave?");
		fixture.componentRef.setInput("yesLabel", "Leave now");
		fixture.componentRef.setInput("noLabel", "Stay");
		answers = [];
		fixture.componentInstance.answer.subscribe((yes) => answers.push(yes));
		await fixture.whenStable();
	});

	afterEach(() => before.remove());

	const dialog = () => element.querySelector("dialog")!;
	const button = (label: string) =>
		[...element.querySelectorAll("button")].find((one) => one.textContent.trim() === label)!;

	it("opens with the question, and the focus on the safe answer", () => {
		expect(dialog().open).toBe(true);
		const label = element.querySelector(`#${dialog().getAttribute("aria-labelledby")}`);
		expect(label?.textContent).toBe("Leave?");
		expect(document.activeElement).toBe(button("Stay"));
		expect(element.querySelector(".btn-accent")).toBeNull();
	});

	it("tells the answer", () => {
		button("Leave now").click();
		button("Stay").click();
		expect(answers).toEqual([true, false]);
	});

	it("takes Escape as a no, and leaves the closing to the parent", () => {
		const cancel = new Event("cancel", { cancelable: true });
		dialog().dispatchEvent(cancel);
		expect(answers).toEqual([false]);
		expect(cancel.defaultPrevented).toBe(true);
	});

	it("gives the focus back when it goes", () => {
		fixture.destroy();
		expect(document.activeElement).toBe(before);
	});
});
