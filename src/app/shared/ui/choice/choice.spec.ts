import { TestBed } from "@angular/core/testing";
import { readText } from "../../testing/files";
import { Choice } from "./choice";

describe("Choice", () => {
	it("shows the answer now, and tells about another one", async () => {
		const fixture = TestBed.createComponent<Choice<string>>(Choice);
		fixture.componentRef.setInput("legend", "Motion");
		fixture.componentRef.setInput("name", "motion");
		fixture.componentRef.setInput("options", [
			{ value: "on", label: "On" },
			{ value: "off", label: "Reduced" },
		]);
		fixture.componentRef.setInput("value", "on");
		const picked: string[] = [];
		fixture.componentInstance.valueChange.subscribe((value) => picked.push(value));
		await fixture.whenStable();

		const element = fixture.nativeElement as HTMLElement;
		const radios = [...element.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
		expect(element.querySelector("legend")?.textContent).toBe("Motion");
		expect(radios.map((one) => one.closest("label")?.textContent?.trim())).toEqual([
			"On",
			"Reduced",
		]);
		expect(radios.map((one) => one.name)).toEqual(["motion", "motion"]);
		expect(radios.map((one) => one.checked)).toEqual([true, false]);

		radios[1].click();
		expect(picked).toEqual(["off"]);
		fixture.componentRef.setInput("value", "off");
		await fixture.whenStable();
		expect(radios.map((one) => one.checked)).toEqual([false, true]);
	});

	describe("with numbers", () => {
		async function create() {
			const fixture = TestBed.createComponent<Choice<number>>(Choice);
			fixture.componentRef.setInput("legend", "Time");
			fixture.componentRef.setInput("name", "time");
			fixture.componentRef.setInput("options", [
				{ value: 30, label: "30 s" },
				{ value: 0, label: "None" },
			]);
			fixture.componentRef.setInput("value", 30);
			await fixture.whenStable();
			const element = fixture.nativeElement as HTMLElement;
			const radios = [...element.querySelectorAll<HTMLInputElement>("input")];
			return { fixture, radios, group: element.querySelector("fieldset")! };
		}

		it("gives them back as numbers, also 0", async () => {
			const { fixture, radios } = await create();
			const picked: number[] = [];
			fixture.componentInstance.valueChange.subscribe((value) => picked.push(value));
			radios[1].click();
			fixture.componentRef.setInput("value", 0);
			await fixture.whenStable();
			expect(radios.map((one) => one.checked)).toEqual([false, true]);
			radios[0].click();
			expect(picked).toEqual([0, 30]);
		});

		it("can be disabled as a whole", async () => {
			const { fixture, radios, group } = await create();
			expect(group.disabled).toBe(false);
			fixture.componentRef.setInput("disabled", true);
			await fixture.whenStable();
			expect(group.disabled).toBe(true);
			expect(radios.map((one) => one.matches(":disabled"))).toEqual([true, true]);
			expect(radios.map((one) => one.checked)).toEqual([true, false]);
			expect(group.querySelector(".chosen")?.textContent).toBe("30 s");
			expect(group.querySelector(".thumb")).not.toBeNull();
		});
	});

	describe("as a segmented control", () => {
		async function create(count = 3, value = "b") {
			const fixture = TestBed.createComponent<Choice<string>>(Choice);
			const options = ["a", "b", "c", "d"]
				.slice(0, count)
				.map((one) => ({ value: one, label: one.toUpperCase() }));
			fixture.componentRef.setInput("legend", "Letter");
			fixture.componentRef.setInput("name", "letter");
			fixture.componentRef.setInput("options", options);
			fixture.componentRef.setInput("value", value);
			const picked: string[] = [];
			fixture.componentInstance.valueChange.subscribe((one) => {
				picked.push(one);
				fixture.componentRef.setInput("value", one);
			});
			const element = fixture.nativeElement as HTMLElement;
			// Only what is on the page can have the focus.
			document.body.append(element);
			await fixture.whenStable();
			const radios = [...element.querySelectorAll<HTMLInputElement>("input")];
			const track = element.querySelector<HTMLElement>(".track")!;

			/** Presses a key on the answer now. */
			async function key(name: string, more: KeyboardEventInit = {}): Promise<KeyboardEvent> {
				const init = { key: name, bubbles: true, cancelable: true, ...more };
				const event = new KeyboardEvent("keydown", init);
				radios.find((one) => one.checked)?.dispatchEvent(event);
				await fixture.whenStable();
				return event;
			}
			return { fixture, element, radios, track, picked, key };
		}

		it.each([
			["Home", "a", 0],
			["End", "c", 2],
		])("picks and focuses with %s, once", async (name, value, place) => {
			const { radios, picked, key } = await create();
			radios[1].focus();
			// Or the page would scroll.
			expect((await key(name)).defaultPrevented).toBe(true);
			expect(picked).toEqual([value]);
			expect(radios.findIndex((one) => one.checked)).toBe(place);
			expect(document.activeElement).toBe(radios[place]);

			expect((await key(name)).defaultPrevented).toBe(true);
			expect(picked).toEqual([value]);
		});

		it.each(["ctrlKey", "metaKey", "altKey", "shiftKey"])(
			"leaves Home and End with %s alone",
			async (modifier) => {
				const { picked, key } = await create();
				expect((await key("Home", { [modifier]: true })).defaultPrevented).toBe(false);
				expect((await key("End", { [modifier]: true })).defaultPrevented).toBe(false);
				expect(picked).toEqual([]);
			},
		);

		// The browser moves between the inputs of one name. jsdom doesn't, so this is what it needs.
		it("leaves the arrow keys and Tab to the browser", async () => {
			const { radios, picked, key } = await create();
			for (const name of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Tab", " "]) {
				expect((await key(name)).defaultPrevented, name).toBe(false);
			}
			expect(picked).toEqual([]);
			expect(radios.map((one) => one.name)).toEqual(["letter", "letter", "letter"]);
		});

		// A browser stops once at the inputs of one name: at the checked one.
		it("is one stop for Tab", async () => {
			const { element, radios } = await create();
			expect(radios.filter((one) => one.checked).length).toBe(1);
			expect(element.querySelector("[tabindex]")).toBeNull();
			const stops = [...element.querySelectorAll<HTMLElement>("*")].filter(
				(one) => one.tabIndex >= 0,
			);
			expect(stops).toEqual(radios);
		});

		it("has names for screen readers, and hides the thumb from them", async () => {
			const { element, radios } = await create();
			const legend = element.querySelector("fieldset")?.firstElementChild;
			expect(legend?.tagName).toBe("LEGEND");
			expect(legend?.textContent).toBe("Letter");
			const names = radios.map((one) => one.labels?.[0]?.textContent?.trim());
			expect(names).toEqual(["A", "B", "C"]);
			expect(element.querySelector(".thumb")?.getAttribute("aria-hidden")).toBe("true");
		});

		it("puts the thumb under the answer", async () => {
			const { fixture, track } = await create(4, "a");
			const places: string[][] = [];
			for (const value of ["a", "b", "c", "d"]) {
				fixture.componentRef.setInput("value", value);
				await fixture.whenStable();
				places.push(
					["--at", "--col", "--row"].map((name) => track.style.getPropertyValue(name)),
				);
			}
			expect(places).toEqual([
				["0", "0", "0"],
				["1", "1", "0"],
				["2", "0", "1"],
				["3", "1", "1"],
			]);
			expect(track.style.getPropertyValue("--count")).toBe("4");
		});

		it("has no thumb for an answer that isn't there", async () => {
			const { track } = await create(3, "z");
			expect(track.querySelector(".thumb, .chosen")).toBeNull();
		});

		it.each([
			[2, false],
			[3, false],
			[4, true],
		])("with %s answers can be two by two: %s", async (count, expected) => {
			const { track } = await create(count);
			expect(track.classList.contains("two-by-two")).toBe(expected);
		});
	});

	describe("its styles", () => {
		let css: string;

		beforeAll(async () => {
			css = await readText("src/app/shared/ui/choice/choice.css");
		});

		/** What is inside the first rule with this selector at the start of a line. */
		function rule(selector: string): string {
			const from = css.indexOf(`\n${selector} {`);
			return from < 0 ? "" : css.slice(from, css.indexOf("}", from));
		}

		it("are two by two on a small screen, in one track", () => {
			const media = css.split("@media (max-width: 479.98px), (max-height: 500px) {")[1];
			expect(media).toMatch(
				/^\s*\.two-by-two \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/,
			);
			expect(media).toContain(
				"transform: translate(calc(var(--col) * 100%), calc(var(--row) * 100%));",
			);
		});

		it("are high enough for a finger", () => {
			expect(rule(".option")).toContain("min-height: var(--touch);");
		});

		it("hide the input from the eye only", () => {
			expect(rule(".radio")).toContain("opacity: 0;");
			expect(css).not.toMatch(/display: none|visibility: hidden|accent-color/);
		});

		it("show the focus on the segment", () => {
			expect(rule(".radio:focus-visible + .segment")).toContain(
				"outline: var(--ring-w) solid var(--accent);",
			);
		});

		it("fade the whole track when it is disabled", () => {
			expect(rule(".group:disabled .track")).toContain("opacity: 0.5;");
		});

		it("let the thumb glide, but not with reduced motion", () => {
			expect(rule(".thumb")).toContain("transition: transform var(--t-base) var(--ease);");
			expect(css).toMatch(
				/@media \(prefers-reduced-motion: reduce\) \{\s*\.thumb \{\s*transition: none;/,
			);
			expect(rule(':host-context([data-motion="reduced"]) .thumb')).toContain(
				"transition: none;",
			);
		});
	});
});
