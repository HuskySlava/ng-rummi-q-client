import { Component, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import type { TileId } from "../../../game/tiles";
import { DragService } from "./drag.service";
import { Draggable } from "./draggable";

@Component({
	imports: [Draggable],
	template: `@if (shown()) {
		<button [rqDraggable]="tile()"><span class="rq-drag-body">7</span></button>
	}`,
})
class Host {
	readonly shown = signal(true);
	readonly tile = signal<TileId>("r07a");
}

describe("Draggable", () => {
	let fixture: ComponentFixture<Host>;
	let calls: unknown[];
	const dragged = signal<readonly TileId[]>([]);
	const nudged = signal<TileId | null>(null);

	const carried = signal<readonly TileId[]>([]);

	const fake: Pick<DragService, "carried" | "dragged" | "nudged" | "press" | "registerTile"> = {
		carried,
		dragged,
		nudged,
		press: (id, element, event) => calls.push(["press", id, element, event.type]),
		registerTile: (id) => {
			calls.push(["add", id]);
			return () => calls.push(["remove", id]);
		},
	};

	async function render(providers: unknown[]): Promise<void> {
		calls = [];
		carried.set([]);
		dragged.set([]);
		nudged.set(null);
		TestBed.configureTestingModule({ providers });
		fixture = TestBed.createComponent(Host);
		await fixture.whenStable();
	}

	const button = () => (fixture.nativeElement as HTMLElement).querySelector("button")!;
	const down = () =>
		button()
			.querySelector("span")
			?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));

	it("registers its tile, and removes it at the end", async () => {
		await render([{ provide: DragService, useValue: fake }]);
		expect(calls).toEqual([["add", "r07a"]]);
		fixture.componentInstance.tile.set("r08a");
		await fixture.whenStable();
		fixture.componentInstance.shown.set(false);
		await fixture.whenStable();
		expect(calls).toEqual([
			["add", "r07a"],
			["remove", "r07a"],
			["add", "r08a"],
			["remove", "r08a"],
		]);
	});

	it("passes a press on", async () => {
		await render([{ provide: DragService, useValue: fake }]);
		down();
		expect(calls.at(-1)).toEqual(["press", "r07a", button(), "pointerdown"]);
	});

	it("shows that the keyboard holds it", async () => {
		await render([{ provide: DragService, useValue: fake }]);
		carried.set(["r07a"]);
		await fixture.whenStable();
		expect(button().classList).toContain("rq-carried");
	});

	it("shows a ghost and a nudge", async () => {
		await render([{ provide: DragService, useValue: fake }]);
		expect([...button().classList]).toEqual(["rq-draggable"]);
		dragged.set(["r01a", "r07a"]);
		await fixture.whenStable();
		expect(button().classList).toContain("rq-ghost");
		dragged.set(["r01a"]);
		nudged.set("r07a");
		await fixture.whenStable();
		expect(button().classList).not.toContain("rq-ghost");
		expect(button().classList).toContain("rq-nudge");
	});

	it("does nothing without the service", async () => {
		await render([]);
		down();
		expect([...button().classList]).toEqual(["rq-draggable"]);
	});
});
