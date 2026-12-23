import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ANIMATOR } from "../../../shared/motion/animator";
import { SettingsService } from "../../../shared/services/settings.service";
import { FakeAnimator } from "../../../shared/testing/fake-animator";
import { fakeStorage } from "../../../shared/testing/fake-storage";
import { readText } from "../../../shared/testing/files";
import { CodeField } from "./code-field";

describe("CodeField", () => {
	let fixture: ComponentFixture<CodeField>;
	let element: HTMLElement;
	let field: HTMLInputElement;
	let completed: string[];
	let animator: FakeAnimator;

	beforeEach(async () => {
		animator = new FakeAnimator();
		TestBed.configureTestingModule({ providers: [{ provide: ANIMATOR, useValue: animator }] });
		fixture = TestBed.createComponent(CodeField);
		completed = [];
		fixture.componentInstance.completed.subscribe((code) => completed.push(code));
		await fixture.whenStable();
		element = fixture.nativeElement as HTMLElement;
		field = element.querySelector("input")!;
	});

	/** What a key press does: the browser changes the text, then tells the input. */
	async function type(text: string): Promise<void> {
		field.value = text;
		field.dispatchEvent(new Event("input"));
		await fixture.whenStable();
	}

	/** jsdom has no `ClipboardEvent`. */
	async function paste(text: string): Promise<Event> {
		const event = new Event("paste", { cancelable: true });
		Object.assign(event, { clipboardData: { getData: () => text } });
		field.dispatchEvent(event);
		await fixture.whenStable();
		return event;
	}

	const boxes = () => [...element.querySelectorAll(".box")];
	const shown = () => boxes().map((box) => box.textContent?.trim());
	const active = () =>
		boxes().flatMap((box, index) => (box.classList.contains("active") ? [index] : []));

	it("is one named input; the boxes are only for the eye", () => {
		expect(element.querySelectorAll("input").length).toBe(1);
		expect(field.getAttribute("aria-label")).toBe("Game code");
		expect(element.querySelector(".boxes")?.getAttribute("aria-hidden")).toBe("true");
		expect(shown()).toEqual(["", "", "", "", "", ""]);
	});

	it("moves on when typing and back when deleting", async () => {
		expect(active()).toEqual([0]);
		await type("K");
		expect(active()).toEqual([1]);
		await type("K7");
		expect(active()).toEqual([2]);
		expect(shown()).toEqual(["K", "7", "", "", "", ""]);

		await type("K");
		expect(active()).toEqual([1]);
		expect(shown()).toEqual(["K", "", "", "", "", ""]);
	});

	it("stays on the last box when all are full", async () => {
		await type("K7QM2P");
		expect(active()).toEqual([5]);
	});

	it("turns lower case into upper case", async () => {
		await type("k7");
		expect(field.value).toBe("K7");
		expect(fixture.componentInstance.value()).toBe("K7");
	});

	it.each(["I", "L", "O", "0", "1", "-", " "])("refuses %j, also in the input", async (char) => {
		await type("K7");
		await type(`K7${char}`);
		expect(field.value).toBe("K7");
		expect(fixture.componentInstance.value()).toBe("K7");
	});

	it("ignores a seventh character", async () => {
		await type("K7QM2P");
		await type("K7QM2PX");
		expect(field.value).toBe("K7QM2P");
		expect(completed).toEqual(["K7QM2P"]);
	});

	it.each(["K7QM2P", "k7q-m2p", " K7QM2P\n"])(
		"fills every box from the paste %j",
		async (text) => {
			await type("AB");
			const event = await paste(text);
			expect(event.defaultPrevented).toBe(true);
			expect(field.value).toBe("K7QM2P");
			expect(shown().join("")).toBe("K7QM2P");
			expect(completed).toEqual(["K7QM2P"]);
		},
	);

	it("keeps the code when a paste has nothing valid", async () => {
		await type("K7");
		await paste("0-1");
		expect(field.value).toBe("K7");
	});

	it("says once that the player completed the code", async () => {
		await type("K7QM2");
		expect(completed).toEqual([]);
		await type("K7QM2P");
		await type("K7QM2P");
		expect(completed).toEqual(["K7QM2P"]);
	});

	it("says nothing when the parent sets the code", async () => {
		fixture.componentRef.setInput("value", "K7QM2P");
		await fixture.whenStable();
		expect(field.value).toBe("K7QM2P");
		expect(completed).toEqual([]);
	});

	it("keeps the caret at the end", async () => {
		await type("K7Q");
		field.setSelectionRange(0, 0);
		field.click();
		expect(field.selectionStart).toBe(3);
	});

	it("can't be changed while read-only", async () => {
		fixture.componentRef.setInput("readonly", true);
		await fixture.whenStable();
		expect(field.readOnly).toBe(true);
		await paste("K7QM2P");
		expect(field.value).toBe("");
	});

	describe("bounces", () => {
		const bounced = () => animator.all.map((one) => boxes().indexOf(one.element));

		it("each box that is filled by typing", async () => {
			await type("K");
			await type("K7");
			expect(bounced()).toEqual([0, 1]);
			expect(animator.all[0].frames.map((frame) => frame["transform"])).toEqual([
				"none",
				"translateY(-2px)",
				"none",
			]);
			await type("K");
			expect(bounced()).toEqual([0, 1]);
		});

		it("only the new boxes of a paste", async () => {
			await type("K7");
			animator.clear();
			await paste("K7QM2P");
			expect(bounced()).toEqual([2, 3, 4, 5]);
		});

		it("nothing when the parent sets the code", async () => {
			fixture.componentRef.setInput("value", "K7QM2P");
			await fixture.whenStable();
			expect(bounced()).toEqual([]);
		});

		it("nothing under reduced motion", async () => {
			vi.stubGlobal("localStorage", fakeStorage());
			TestBed.inject(SettingsService).setMotion("off");
			await type("K7");
			expect(bounced()).toEqual([]);
			document.documentElement.removeAttribute("data-motion");
			vi.unstubAllGlobals();
		});
	});

	it("takes a press anywhere on the boxes", async () => {
		const css = await readText("src/app/pages/welcome-page/code-field/code-field.css");
		const input = /^\.field \{([^}]*)\}/m.exec(css)?.[1];
		expect(input).toContain("\twidth: 100%;");
		expect(input).toContain("\theight: 100%;");
	});

	it("marks a wrong code", async () => {
		expect(field.hasAttribute("aria-invalid")).toBe(false);
		fixture.componentRef.setInput("invalid", true);
		await fixture.whenStable();
		expect(field.getAttribute("aria-invalid")).toBe("true");
	});
});
