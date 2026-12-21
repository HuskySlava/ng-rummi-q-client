import { Component, signal, viewChild } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import type { DropTarget } from "../game-store";
import type { Row } from "./drag-math";
import { type DropArea, DragService, type DropZoneSpec } from "./drag.service";
import { DropZone } from "./drop-zone";

@Component({
	imports: [DropZone],
	template: `<div [rqDropZone]="spec()"></div>`,
})
class Host {
	readonly spec = signal<DropZoneSpec>({ kind: "meld", meld: 1 });
	readonly zone = viewChild.required(DropZone);
}

describe("DropZone", () => {
	let fixture: ComponentFixture<Host>;
	let areas: Set<DropArea>;
	const target = signal<DropTarget | null>(null);
	const row = signal<Row | null>(null);

	const fake: Pick<DragService, "target" | "row" | "registerZone"> = {
		target,
		row,
		registerZone: (area) => {
			areas.add(area);
			return () => areas.delete(area);
		},
	};

	async function render(providers: unknown[]): Promise<void> {
		areas = new Set();
		target.set(null);
		row.set(null);
		TestBed.configureTestingModule({ providers });
		fixture = TestBed.createComponent(Host);
		await fixture.whenStable();
	}

	const element = () => (fixture.nativeElement as HTMLElement).querySelector("div")!;
	const zone = () => fixture.componentInstance.zone();

	it("registers itself, and removes itself at the end", async () => {
		await render([{ provide: DragService, useValue: fake }]);
		const [area] = areas;
		expect(area.element).toBe(element());
		expect(area.spec()).toEqual({ kind: "meld", meld: 1 });
		fixture.destroy();
		expect(areas.size).toBe(0);
	});

	it.each<[DropZoneSpec, DropTarget, boolean]>([
		[{ kind: "meld", meld: 1 }, { kind: "meld", meld: 1, index: 2 }, true],
		[{ kind: "meld", meld: 1 }, { kind: "meld", meld: 0, index: 2 }, false],
		[{ kind: "meld", meld: 1, index: 2 }, { kind: "meld", meld: 1, index: 2 }, true],
		[{ kind: "meld", meld: 1, index: 1 }, { kind: "meld", meld: 1, index: 2 }, false],
		[{ kind: "newMeld" }, { kind: "newMeld" }, true],
		[{ kind: "newMeld" }, { kind: "rack", index: 0 }, false],
		[{ kind: "rack" }, { kind: "rack", index: 0 }, true],
		[{ kind: "rack", index: 1 }, { kind: "rack", index: 0 }, false],
	])("%o lights up for %o: %s", async (spec, at, active) => {
		await render([{ provide: DragService, useValue: fake }]);
		fixture.componentInstance.spec.set(spec);
		target.set(at);
		await fixture.whenStable();
		expect(element().classList.contains("rq-drop-active")).toBe(active);
		expect(zone().index()).toBe(active && at.kind !== "newMeld" ? at.index : null);
	});

	it("makes room only in the row of the pointer", async () => {
		await render([{ provide: DragService, useValue: fake }]);
		const slides = () => [0, 1, 2, 3, 4].map((i) => zone().slide(i));
		expect(slides()).toEqual([0, 0, 0, 0, 0]);
		target.set({ kind: "meld", meld: 1, index: 1 });
		row.set({ start: 0, end: 3 });
		expect(slides()).toEqual([-1, 1, 1, 0, 0]);
	});

	it("draws one line, in the row of the pointer", async () => {
		await render([{ provide: DragService, useValue: fake }]);
		const lines = () =>
			[0, 1, 2, 3, 4].flatMap((i) => [
				...(zone().lineBefore(i) ? [`before ${i}`] : []),
				...(zone().lineAfter(i) ? [`after ${i}`] : []),
			]);
		expect(lines()).toEqual([]);
		target.set({ kind: "meld", meld: 1, index: 1 });
		row.set({ start: 0, end: 3 });
		expect(lines()).toEqual(["before 1"]);
		target.set({ kind: "meld", meld: 1, index: 3 });
		expect(lines()).toEqual(["after 2"]);
		row.set({ start: 3, end: 5 });
		expect(lines()).toEqual(["before 3"]);
		target.set({ kind: "meld", meld: 1, index: 5 });
		expect(lines()).toEqual(["after 4"]);
	});

	it("does nothing without the service", async () => {
		await render([]);
		expect(zone().active()).toBe(false);
		expect(zone().slide(0)).toBe(0);
		expect(zone().lineAfter(0)).toBe(false);
	});
});
