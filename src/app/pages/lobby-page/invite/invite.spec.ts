import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Invite } from "./invite";

const LINK = `${location.origin}/lobby/K7QM2P`;

describe("Invite", () => {
	let fixture: ComponentFixture<Invite>;
	let element: HTMLElement;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
	});

	afterEach(() => {
		vi.useRealTimers();
		// The stubs lie over the prototype, so deleting them brings the original back.
		Reflect.deleteProperty(navigator, "clipboard");
		Reflect.deleteProperty(navigator, "share");
	});

	function stub(name: "clipboard" | "share", value: unknown): void {
		Object.defineProperty(navigator, name, { value, configurable: true });
	}

	function stubClipboard(writeText: () => Promise<void>) {
		const write = vi.fn(writeText);
		stub("clipboard", { writeText: write });
		return write;
	}

	async function render(): Promise<void> {
		fixture = TestBed.createComponent(Invite);
		fixture.componentRef.setInput("code", "K7QM2P");
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		await settle();
	}

	async function settle(): Promise<void> {
		for (let i = 0; i < 10; i++) {
			await Promise.resolve();
		}
		fixture.detectChanges();
	}

	async function advance(ms: number): Promise<void> {
		vi.advanceTimersByTime(ms);
		await settle();
	}

	const buttons = () => [...element.querySelectorAll("button")];
	const label = () => buttons()[0].textContent?.trim();
	const field = () => element.querySelector("input");

	async function press(index = 0): Promise<void> {
		buttons()[index].click();
		await settle();
	}

	function expectLinkSelected(): void {
		expect(field()?.value).toBe(LINK);
		expect(field()?.readOnly).toBe(true);
		expect(document.activeElement).toBe(field());
		expect([field()?.selectionStart, field()?.selectionEnd]).toEqual([0, LINK.length]);
		expect(label()).toBe("Copy invite link");
	}

	it("copies the link and says so for 2 seconds", async () => {
		const write = stubClipboard(() => Promise.resolve());
		await render();
		expect(label()).toBe("Copy invite link");
		await press();
		expect(write).toHaveBeenCalledExactlyOnceWith(LINK);
		expect(label()).toBe("Copied");
		// The check mark draws itself.
		expect(buttons()[0].querySelector("path.draws")).not.toBeNull();
		expect(field()).toBeNull();

		await advance(1999);
		expect(label()).toBe("Copied");
		await advance(1);
		expect(label()).toBe("Copy invite link");
	});

	it("starts the 2 seconds again on a second press", async () => {
		stubClipboard(() => Promise.resolve());
		await render();
		await press();
		await advance(1500);
		await press();
		await advance(1500);
		expect(label()).toBe("Copied");
		await advance(500);
		expect(label()).toBe("Copy invite link");
	});

	describe("for a seat", () => {
		const copiedFor = () => fixture.componentInstance.copiedFor();

		async function copyFor(seat: number): Promise<void> {
			void fixture.componentInstance.copyLink(seat);
			await settle();
		}

		it("copies the same link, and marks only the seat for 2 seconds", async () => {
			const write = stubClipboard(() => Promise.resolve());
			await render();
			await copyFor(2);
			expect(write).toHaveBeenCalledExactlyOnceWith(LINK);
			expect(copiedFor()).toBe(2);
			expect(label()).toBe("Copy invite link");
			await advance(1999);
			expect(copiedFor()).toBe(2);
			await advance(1);
			expect(copiedFor()).toBeNull();
		});

		it("marks only the last button that was pressed", async () => {
			stubClipboard(() => Promise.resolve());
			await render();
			await copyFor(2);
			await press();
			expect(copiedFor()).toBe("link");
			expect(label()).toBe("Copied");
			await copyFor(3);
			expect(copiedFor()).toBe(3);
			expect(label()).toBe("Copy invite link");
		});

		it("selects the link when it can't be copied", async () => {
			stub("clipboard", undefined);
			await render();
			await copyFor(2);
			expectLinkSelected();
			expect(copiedFor()).toBeNull();
		});
	});

	it("offers no link for a code that isn't valid", async () => {
		const write = stubClipboard(() => Promise.resolve());
		await render();
		fixture.componentRef.setInput("code", "//evil.example");
		await settle();
		expect(buttons()).toEqual([]);
		void fixture.componentInstance.copyLink(2);
		await settle();
		expect(write).not.toHaveBeenCalled();
		expect(field()).toBeNull();
	});

	it("leaves no timer behind", async () => {
		stubClipboard(() => Promise.resolve());
		await render();
		await press();
		fixture.destroy();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("selects the link when there is no clipboard", async () => {
		stub("clipboard", undefined);
		await render();
		await press();
		expectLinkSelected();
	});

	it("selects the link when the clipboard refuses", async () => {
		stubClipboard(() => Promise.reject(new Error("No.")));
		await render();
		await press();
		expectLinkSelected();
	});

	it("has no Share where the browser can't", async () => {
		stub("share", undefined);
		await render();
		expect(buttons().length).toBe(1);
	});

	it("shares the link", async () => {
		const share = vi.fn(() => Promise.resolve());
		stub("share", share);
		await render();
		expect(buttons()[1].textContent?.trim()).toBe("Share");
		await press(1);
		expect(share).toHaveBeenCalledExactlyOnceWith({ title: "Rummi Q", url: LINK });
	});

	it("does nothing when sharing is cancelled", async () => {
		stub("share", () => Promise.reject(new DOMException("Cancelled.", "AbortError")));
		await render();
		await press(1);
		expect(field()).toBeNull();
	});

	it("selects the link when sharing fails", async () => {
		stub("share", () => Promise.reject(new DOMException("No.", "NotAllowedError")));
		await render();
		await press(1);
		expectLinkSelected();
	});
});
