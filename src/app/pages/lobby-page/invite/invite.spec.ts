import { ComponentFixture, TestBed } from "@angular/core/testing";
import type { ShareResult } from "../../../shared/share/share.service";
import { FakeShare } from "../../../shared/testing/fake-share";
import { ICONS } from "../../../shared/ui/icon/icons";
import { ToastService } from "../../../shared/ui/toast/toast.service";
import { Invite } from "./invite";

const LINK = `${location.origin}/lobby/K7QM2P`;
const DATA = { title: "Rummi Q", text: "Join my game of Rummi Q", url: LINK };

describe("Invite", () => {
	let fixture: ComponentFixture<Invite>;
	let element: HTMLElement;
	let sharing: FakeShare;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		sharing = new FakeShare();
		TestBed.configureTestingModule({ providers: [sharing.provider] });
	});

	afterEach(() => vi.useRealTimers());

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
	const labels = () => buttons().map((one) => one.textContent?.trim());
	const label = () => labels()[0];
	const icon = () => buttons()[0].querySelector("path")?.getAttribute("d");
	const field = () => element.querySelector("input");
	const toast = () => TestBed.inject(ToastService).toast()?.text;

	async function press(index = 0): Promise<void> {
		buttons()[index].click();
		await settle();
	}

	async function sendFor(seat: number): Promise<void> {
		void fixture.componentInstance.send(seat);
		await settle();
	}

	function expectLinkSelected(): void {
		expect(field()?.value).toBe(LINK);
		expect(field()?.readOnly).toBe(true);
		expect(field()?.labels?.[0].textContent).toBe("Copy this link");
		expect(document.activeElement).toBe(field());
		expect([field()?.selectionStart, field()?.selectionEnd]).toEqual([0, LINK.length]);
	}

	describe("where the browser can't share, or on a desktop", () => {
		it("only copies", async () => {
			await render();
			expect(labels()).toEqual(["Copy invite link"]);
			expect(icon()).toBe(ICONS.copy);
			await press();
			expect(sharing.shared).toEqual([]);
		});

		it("copies the link and says so for 2 seconds", async () => {
			await render();
			expect(label()).toBe("Copy invite link");
			await press();
			expect(sharing.copied).toEqual([LINK]);
			expect(label()).toBe("Copied");
			// The check mark draws itself.
			expect(buttons()[0].querySelector("path.draws")).not.toBeNull();
			expect(field()).toBeNull();
			expect(toast()).toBeUndefined();

			await advance(1999);
			expect(label()).toBe("Copied");
			await advance(1);
			expect(label()).toBe("Copy invite link");
		});

		it("starts the 2 seconds again on a second press", async () => {
			await render();
			await press();
			await advance(1500);
			await press();
			await advance(1500);
			expect(label()).toBe("Copied");
			await advance(500);
			expect(label()).toBe("Copy invite link");
		});

		it("selects the link when it can't be copied, again on every press", async () => {
			sharing.copies = false;
			await render();
			expect(field()).toBeNull();
			await press();
			expectLinkSelected();
			expect(label()).toBe("Copy invite link");

			field()?.setSelectionRange(0, 0);
			buttons()[0].focus();
			await press();
			expectLinkSelected();
		});

		it("takes the field away when copying works after all", async () => {
			sharing.copies = false;
			await render();
			await press();
			sharing.copies = true;
			await press();
			expect(field()).toBeNull();
			expect(label()).toBe("Copied");
		});

		describe("for a seat", () => {
			const copiedFor = () => fixture.componentInstance.copiedFor();

			it("copies the same link, and marks only the seat for 2 seconds", async () => {
				await render();
				await sendFor(2);
				expect(sharing.copied).toEqual([LINK]);
				expect(copiedFor()).toBe(2);
				expect(label()).toBe("Copy invite link");
				await advance(1999);
				expect(copiedFor()).toBe(2);
				await advance(1);
				expect(copiedFor()).toBeNull();
			});

			it("marks only the last button that was pressed", async () => {
				await render();
				await sendFor(2);
				await press();
				expect(copiedFor()).toBe("link");
				expect(label()).toBe("Copied");
				await sendFor(3);
				expect(copiedFor()).toBe(3);
				expect(label()).toBe("Copy invite link");
			});

			it("selects the link when it can't be copied", async () => {
				sharing.copies = false;
				await render();
				await sendFor(2);
				expectLinkSelected();
				expect(copiedFor()).toBeNull();
			});
		});
	});

	describe("where sharing is possible", () => {
		beforeEach(() => (sharing.able = true));

		it("shares exactly the title, the sentence and the link", async () => {
			await render();
			expect(labels()).toEqual(["Share invite", "Copy link"]);
			expect(icon()).toBe(ICONS.share);
			// What the browser was asked about is what it gets.
			expect(sharing.asked).toEqual([DATA]);
			await press();
			await sendFor(2);
			expect(sharing.shared).toEqual([DATA, DATA]);
			expect(sharing.copied).toEqual([]);
			expect(labels()).toEqual(["Share invite", "Copy link"]);
			expect([field(), toast()]).toEqual([null, undefined]);
		});

		it("does nothing when the player closes the sheet", async () => {
			sharing.result = "closed";
			await render();
			await press();
			expect(sharing.shared.length).toBe(1);
			expect(sharing.copied).toEqual([]);
			expect(labels()).toEqual(["Share invite", "Copy link"]);
			expect([field(), toast()]).toEqual([null, undefined]);
		});

		it("copies the link when sharing fails, and says so in a toast", async () => {
			sharing.result = "failed";
			await render();
			await press();
			expect(sharing.copied).toEqual([LINK]);
			expect(toast()).toBe("Link copied");
			expect(labels()).toEqual(["Share invite", "Copy link"]);
			expect(field()).toBeNull();
		});

		it("selects the link when copying fails too, until the link gets out", async () => {
			sharing.result = "failed";
			sharing.copies = false;
			await render();
			await press();
			expectLinkSelected();
			expect(toast()).toBeUndefined();

			sharing.result = "closed";
			await press();
			expect(field()).not.toBeNull();
			sharing.result = "shared";
			await press();
			expect(field()).toBeNull();
		});

		it("still copies with the quiet button", async () => {
			await render();
			await press(1);
			expect(sharing.copied).toEqual([LINK]);
			expect(sharing.shared).toEqual([]);
			expect(labels()).toEqual(["Share invite", "Copied"]);
			await advance(2000);
			expect(labels()).toEqual(["Share invite", "Copy link"]);
		});

		it("does nothing more when the page went while the sheet was open", async () => {
			let end!: (result: ShareResult) => void;
			sharing.result = new Promise((resolve) => (end = resolve));
			await render();
			await press();
			fixture.destroy();
			end("failed");
			for (let i = 0; i < 10; i++) {
				await Promise.resolve();
			}
			expect(sharing.copied).toEqual([]);
			expect(toast()).toBeUndefined();
		});
	});

	it.each([true, false])("offers no link for a code that isn't valid: %s", async (able) => {
		sharing.able = able;
		await render();
		fixture.componentRef.setInput("code", "//evil.example");
		await settle();
		expect(buttons()).toEqual([]);
		await sendFor(2);
		expect(sharing.shared).toEqual([]);
		expect(sharing.copied).toEqual([]);
		expect(field()).toBeNull();
	});

	it("leaves no timer behind", async () => {
		await render();
		await press();
		fixture.destroy();
		expect(vi.getTimerCount()).toBe(0);
	});
});
