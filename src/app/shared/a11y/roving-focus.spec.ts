import { Component, signal, viewChild } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { RovingFocus } from "./roving-focus";

@Component({
	imports: [RovingFocus],
	template: `
		<div class="host" [rqRovingFocus]="selector()">
			@for (row of rows(); track $index) {
				<div class="row">
					@for (id of row; track id) {
						<button [attr.data-tile]="id">{{ id }}</button>
					}
				</div>
			}
		</div>
		<button id="other">Other</button>
	`,
})
class Host {
	readonly selector = signal(".row");
	readonly rows = signal([["a", "b", "c"], ["d"], [], ["e", "f"]]);
	readonly roving = viewChild.required(RovingFocus);
}

describe("RovingFocus", () => {
	let fixture: ComponentFixture<Host>;
	let element: HTMLElement;

	beforeEach(async () => {
		fixture = TestBed.createComponent(Host);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		await fixture.whenStable();
	});

	const tile = (id: string) => element.querySelector<HTMLElement>(`[data-tile="${id}"]`)!;
	const focused = () => document.activeElement?.getAttribute("data-tile");
	const stops = () =>
		[...element.querySelectorAll('.host [tabindex="0"]')].map((one) =>
			one.getAttribute("data-tile"),
		);

	function press(key: string, more: KeyboardEventInit = {}): boolean {
		const event = new KeyboardEvent("keydown", {
			key,
			bubbles: true,
			cancelable: true,
			...more,
		});
		document.activeElement?.dispatchEvent(event);
		return event.defaultPrevented;
	}

	async function setRows(rows: string[][]): Promise<void> {
		fixture.componentInstance.rows.set(rows);
		await fixture.whenStable();
	}

	it("is one stop for Tab, which remembers where I was", () => {
		expect(stops()).toEqual(["a"]);
		tile("e").focus();
		element.querySelector<HTMLElement>("#other")?.focus();
		expect(stops()).toEqual(["e"]);
	});

	it("moves with the arrow keys, Home and End, and stops at the ends", () => {
		tile("a").focus();
		const way = [
			["ArrowLeft", "a"],
			["ArrowRight", "b"],
			["End", "c"],
			["ArrowRight", "c"],
			["ArrowDown", "d"],
			["ArrowDown", "e"],
			["ArrowRight", "f"],
			["ArrowDown", "f"],
			["Home", "e"],
			["ArrowUp", "d"],
		];
		for (const [key, id] of way) {
			expect(press(key)).toBe(true);
			expect([key, focused()]).toEqual([key, id]);
		}
	});

	it("leaves other keys alone", () => {
		tile("a").focus();
		expect(press("Enter")).toBe(false);
		expect(press("ArrowRight", { ctrlKey: true })).toBe(false);
		expect(focused()).toBe("a");
	});

	it("gives the focus to a neighbour when a tile goes", async () => {
		tile("b").focus();
		await setRows([["a", "c"], ["d"]]);
		expect(focused()).toBe("c");
		expect(stops()).toEqual(["c"]);
	});

	it("keeps the focus on a tile that moves to another row", async () => {
		tile("b").focus();
		await setRows([
			["a", "c"],
			["d", "b"],
		]);
		expect(focused()).toBe("b");
	});

	it("doesn't take a focus that is somewhere else", async () => {
		tile("b").focus();
		element.querySelector<HTMLElement>("#other")?.focus();
		await setRows([["a", "c"]]);
		expect(document.activeElement?.id).toBe("other");
	});

	it("focuses its tile when asked, or itself without tiles", async () => {
		fixture.componentInstance.roving().focus();
		expect(focused()).toBe("a");
		await setRows([]);
		fixture.componentInstance.roving().focus();
		expect(document.activeElement).toBe(element.querySelector(".host"));
	});

	it("reads the rows from where the tiles are", async () => {
		fixture.componentInstance.selector.set("");
		await setRows([["a", "b", "c", "d", "e"]]);
		["a", "b", "c", "d", "e"].forEach((id, i) => {
			const rect = new DOMRect((i % 3) * 40, Math.floor(i / 3) * 60, 40, 50);
			vi.spyOn(tile(id), "getBoundingClientRect").mockReturnValue(rect);
		});
		tile("b").focus();
		press("ArrowDown");
		expect(focused()).toBe("e");
		press("Home");
		expect(focused()).toBe("d");
		press("ArrowUp");
		expect(focused()).toBe("a");
	});
});
