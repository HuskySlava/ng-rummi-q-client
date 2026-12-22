import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { fakeDialog } from "../testing/fake-dialog";
import { FakeWait, liveRegions } from "../testing/fake-wait";
import { Modal } from "./modal";

@Component({
	imports: [Modal],
	template: `
		<h1>Page</h1>
		@if (opener()) {
			<button id="opener">Open</button>
		}
		@if (shown()) {
			<dialog rqModal (opened)="log('opened')" (dismiss)="log('dismiss')">
				<button id="first">First</button>
				<button disabled>Blocked</button>
				<button tabindex="-1">Skipped</button>
				<div hidden><button>Hidden</button></div>
				<a id="last" href="#">Last</a>
			</dialog>
		}
	`,
})
class Host {
	readonly opener = signal(true);
	readonly shown = signal(false);
	readonly logged: string[] = [];

	log(text: string): void {
		this.logged.push(text);
	}
}

describe("Modal", () => {
	let fixture: ComponentFixture<Host>;
	let element: HTMLElement;
	let home: HTMLElement;

	const get = (selector: string) => element.querySelector<HTMLElement>(selector)!;
	const dialog = () => element.querySelector("dialog")!;

	beforeEach(async () => {
		fakeDialog();
		const speech = new FakeWait();
		TestBed.configureTestingModule({ providers: [speech.provider] });
		home = speech.listen();
		fixture = TestBed.createComponent(Host);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		await fixture.whenStable();
		get("#opener").focus();
		await show(true);
	});

	afterEach(() => home.remove());

	async function show(shown: boolean): Promise<void> {
		fixture.componentInstance.shown.set(shown);
		await fixture.whenStable();
	}

	function tab(shiftKey = false): boolean {
		const init = { key: "Tab", shiftKey, bubbles: true, cancelable: true };
		const event = new KeyboardEvent("keydown", init);
		document.activeElement?.dispatchEvent(event);
		return event.defaultPrevented;
	}

	it("opens with the focus and the live region inside", () => {
		expect(dialog().open).toBe(true);
		expect(document.activeElement).toBe(get("#first"));
		expect(liveRegions().map((one) => one.parentElement)).toEqual([dialog()]);
		expect(fixture.componentInstance.logged).toEqual(["opened"]);
	});

	it("keeps Tab inside, in both directions", () => {
		expect(tab(true)).toBe(true);
		expect(document.activeElement).toBe(get("#last"));
		// Between the ends the browser does it.
		expect(tab(true)).toBe(false);
		expect(tab()).toBe(true);
		expect(document.activeElement).toBe(get("#first"));
		expect(tab()).toBe(false);
	});

	it("asks to close with Escape, and stays until the parent agrees", () => {
		const cancel = new Event("cancel", { cancelable: true });
		dialog().dispatchEvent(cancel);
		expect(cancel.defaultPrevented).toBe(true);
		expect(dialog().open).toBe(true);
		expect(fixture.componentInstance.logged).toEqual(["opened", "dismiss"]);
	});

	it("tells when the browser closed it anyway", () => {
		dialog().close();
		dialog().dispatchEvent(new Event("close"));
		expect(fixture.componentInstance.logged).toEqual(["opened", "dismiss"]);
	});

	it("gives back the focus and the live region", async () => {
		await show(false);
		expect(document.activeElement).toBe(get("#opener"));
		expect(liveRegions().map((one) => one.parentElement)).toEqual([home]);
		expect(fixture.componentInstance.logged).toEqual(["opened"]);
	});

	it("focuses the title when the opener is gone", async () => {
		fixture.componentInstance.opener.set(false);
		await show(false);
		expect(document.activeElement).toBe(get("h1"));
	});
});
