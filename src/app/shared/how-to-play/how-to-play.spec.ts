import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FakeWait } from "../testing/fake-wait";
import { HowToPlay } from "./how-to-play";

const TEXTS = [
	"Make melds of 3 or more tiles.",
	"A run: one colour, numbers in a row.",
	"A group: one number, different colours.",
	"Your first play needs 30 points.",
	"After that, rearrange anything. Empty your rack to win.",
];

describe("HowToPlay", () => {
	let fixture: ComponentFixture<HowToPlay>;
	let element: HTMLElement;
	let speech: FakeWait;
	let home: HTMLElement;

	beforeEach(async () => {
		speech = new FakeWait();
		TestBed.configureTestingModule({ providers: [speech.provider] });
		home = speech.listen();
		fixture = TestBed.createComponent(HowToPlay);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		await fixture.whenStable();
	});

	afterEach(() => {
		element.remove();
		home.remove();
	});

	const text = () => element.querySelector(".text")?.textContent;
	const place = () => element.querySelector(".place")?.textContent;
	const button = (label: string) =>
		element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

	async function press(label: string): Promise<void> {
		button(label).click();
		await fixture.whenStable();
	}

	async function key(
		name: string,
		more: KeyboardEventInit = {},
		target: EventTarget = document.body,
	) {
		const init = { key: name, bubbles: true, cancelable: true, ...more };
		const event = new KeyboardEvent("keydown", init);
		target.dispatchEvent(event);
		await fixture.whenStable();
		return event;
	}

	async function pointer(type: string, clientX: number, clientY: number, pointerId = 1) {
		const init = { pointerId, isPrimary: true, bubbles: true, clientX, clientY };
		element.querySelector(".stage")?.dispatchEvent(new PointerEvent(type, init));
		await fixture.whenStable();
	}

	it("goes through the five cards with the buttons, and stops at both ends", async () => {
		expect(button("Previous").getAttribute("aria-disabled")).toBe("true");
		await press("Previous");
		const seen = [text()];
		for (let i = 0; i < 4; i++) {
			expect(button("Next").getAttribute("aria-disabled")).toBeNull();
			await press("Next");
			seen.push(text());
			expect(place()).toBe(`${i + 2} of 5`);
			expect(element.querySelector("rq-tile")).not.toBeNull();
			expect(element.querySelector("img")).toBeNull();
		}
		expect(seen).toEqual(TEXTS);
		expect(button("Next").getAttribute("aria-disabled")).toBe("true");
		await press("Next");
		expect(place()).toBe("5 of 5");
		await press("Previous");
		expect(place()).toBe("4 of 5");
	});

	it("reads out each card, but not when nothing changes", async () => {
		await press("Previous");
		expect(speech.heard()).toBe("");
		await press("Next");
		expect(speech.heard()).toBe(`2 of 5. ${TEXTS[1]}`);
	});

	it("goes with the arrow keys, wherever the focus is", async () => {
		expect((await key("ArrowRight")).defaultPrevented).toBe(true);
		await key("ArrowRight", {}, button("Next"));
		expect(place()).toBe("3 of 5");
		await key("ArrowLeft");
		await key("ArrowLeft");
		expect((await key("ArrowLeft")).defaultPrevented).toBe(false);
		await key("ArrowDown");
		expect(place()).toBe("1 of 5");
	});

	it("leaves alone keys that are meant for something else", async () => {
		for (const more of [
			{ ctrlKey: true },
			{ altKey: true },
			{ metaKey: true },
			{ shiftKey: true },
		]) {
			await key("ArrowRight", more);
		}
		const field = document.createElement("input");
		element.append(field);
		await key("ArrowRight", {}, field);
		const handle = (event: Event) => event.preventDefault();
		element.addEventListener("keydown", handle);
		await key("ArrowRight", {}, button("Next"));
		expect(place()).toBe("1 of 5");
	});

	it("lets go of the keys when it is gone", async () => {
		fixture.destroy();
		const event = new KeyboardEvent("keydown", {
			key: "ArrowRight",
			cancelable: true,
			bubbles: true,
		});
		document.body.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(false);
	});

	it("goes with a swipe", async () => {
		await pointer("pointerdown", 200, 100);
		await pointer("pointerup", 100, 110);
		expect(place()).toBe("2 of 5");
		await pointer("pointerdown", 100, 100);
		await pointer("pointerup", 200, 100);
		expect(place()).toBe("1 of 5");
	});

	it("does nothing for a scroll, a lost pointer or another finger", async () => {
		await pointer("pointerdown", 200, 100);
		await pointer("pointerup", 180, 300);
		await pointer("pointerdown", 200, 100);
		await pointer("pointercancel", 100, 100);
		await pointer("pointerup", 100, 100);
		await pointer("pointerdown", 200, 100);
		await pointer("pointerup", 100, 100, 2);
		expect(place()).toBe("1 of 5");
	});
});
