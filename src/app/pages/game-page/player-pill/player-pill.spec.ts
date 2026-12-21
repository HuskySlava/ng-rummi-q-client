import { TestBed } from "@angular/core/testing";
import type { Opponent } from "../game-view";
import { PlayerPill } from "./player-pill";

describe("PlayerPill", () => {
	const ADA: Opponent = { seat: 0, name: "Ada", tiles: 9, connected: true, onTurn: false };

	async function render(more: Partial<Opponent> = {}): Promise<HTMLElement> {
		const fixture = TestBed.createComponent(PlayerPill);
		fixture.componentRef.setInput("player", { ...ADA, ...more });
		await fixture.whenStable();
		return fixture.nativeElement as HTMLElement;
	}

	const spoken = (element: HTMLElement) =>
		element.querySelector(".text")?.textContent?.replace(/\s+/g, " ").replaceAll(" ,", ",").trim();
	const classes = (element: HTMLElement) => element.querySelector(".player")?.classList;

	it("shows the avatar, the name and the tile count", async () => {
		const element = await render();
		expect(element.querySelector("rq-avatar")?.textContent).toBe("A");
		expect(spoken(element)).toMatch(/^Ada ?9 tiles$/);
		expect(classes(element)).not.toContain("on-turn");
		expect(classes(element)).not.toContain("offline");
	});

	it("counts one tile", async () => {
		expect(spoken(await render({ tiles: 1 }))).toMatch(/1 tile$/);
	});

	it("marks the turn, also in words", async () => {
		const element = await render({ onTurn: true });
		expect(classes(element)).toContain("on-turn");
		expect(spoken(element)).toContain(", on turn");
	});

	it("dims a disconnected player, also in words", async () => {
		const element = await render({ connected: false });
		expect(classes(element)).toContain("offline");
		expect(spoken(element)).toContain(", offline");
	});
});
