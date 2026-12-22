import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import type { TileId } from "../../../../game/tiles";
import { readText } from "../../../../shared/testing/files";
import { DragService } from "../drag.service";
import { DragLayer } from "./drag-layer";

describe("DragLayer", () => {
	let fixture: ComponentFixture<DragLayer>;
	let element: HTMLElement;
	let overlay: HTMLElement | null;
	const dragged = signal<readonly TileId[]>([]);
	const lead = signal<TileId | null>(null);

	beforeEach(async () => {
		overlay = null;
		dragged.set([]);
		lead.set(null);
		const fake: Pick<DragService, "dragged" | "lead" | "registerOverlay"> = {
			dragged,
			lead,
			registerOverlay: (stack) => {
				overlay = stack;
				return () => (overlay = null);
			},
		};
		TestBed.configureTestingModule({ providers: [{ provide: DragService, useValue: fake }] });
		fixture = TestBed.createComponent(DragLayer);
		element = fixture.nativeElement as HTMLElement;
		await fixture.whenStable();
	});

	const copies = () => [...element.querySelectorAll<HTMLElement>(".copy")];

	it("is only for the eye, and empty at rest", () => {
		expect(element.getAttribute("aria-hidden")).toBe("true");
		expect(element.querySelector("rq-tile")).toBeNull();
	});

	it("registers the element that moves, and removes it at the end", () => {
		expect(overlay).toBe(element.querySelector(".stack"));
		fixture.destroy();
		expect(overlay).toBeNull();
	});

	it("fans the tiles around the one that is held", async () => {
		dragged.set(["r07a", "r08a", "j1"]);
		lead.set("r08a");
		await fixture.whenStable();
		// The service finds a copy by its place in the list.
		expect([...(overlay?.children ?? [])]).toEqual(copies());
		const names = copies().map((one) =>
			one.querySelector("rq-tile")?.getAttribute("aria-label"),
		);
		expect(names).toEqual(["red 7", "red 8", "joker"]);
		expect(copies().map((one) => one.style.getPropertyValue("--fan"))).toEqual([
			"-1",
			"0",
			"1",
		]);
		expect(element.querySelector("[data-tile]")).toBeNull();
	});

	it("lets the pointer through", async () => {
		const css = await readText("src/app/pages/game-page/drag/drag-layer/drag-layer.css");
		expect(css).toMatch(/:host\s*\{[^}]*position: fixed;[^}]*pointer-events: none;/);
	});

	it("stops the browser's own gestures on tiles only", async () => {
		const css = await readText("src/styles/_drag.css");
		expect(css.match(/touch-action/g)?.length).toBe(1);
		expect(css).toMatch(/\.rq-draggable\s*\{[^}]*touch-action: none;/);
	});
});
