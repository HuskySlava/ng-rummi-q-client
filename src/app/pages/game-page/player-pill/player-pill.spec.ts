import { TestBed } from "@angular/core/testing";
import type { TurnTime } from "../../../shared/time/turn-timer";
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

	it("marks a disconnected player as away, for everyone to see and hear", async () => {
		const element = await render({ connected: false });
		expect(classes(element)).toContain("offline");
		expect(element.querySelector(".away")?.classList).not.toContain("visually-hidden");
		expect(spoken(element)).toMatch(/9 tiles, away$/);
		expect((await render()).querySelector(".away")).toBeNull();
	});

	describe("the time", () => {
		async function renderTime(onTurn: boolean, time: TurnTime | null): Promise<HTMLElement> {
			const fixture = TestBed.createComponent(PlayerPill);
			fixture.componentRef.setInput("player", { ...ADA, onTurn });
			fixture.componentRef.setInput("time", time);
			await fixture.whenStable();
			return fixture.nativeElement as HTMLElement;
		}
		const LEFT: TurnTime = { fraction: 0.25, secondsLeft: 15, urgent: false };

		it("is a ring around the avatar of who is on turn", async () => {
			const element = await renderTime(true, LEFT);
			const ring = element.querySelector("rq-timer-ring");
			expect(ring?.parentElement?.querySelector("rq-avatar")).not.toBeNull();
			expect(ring?.querySelector(".left")?.getAttribute("stroke-dashoffset")).toBe("0.75");
			expect(ring?.classList).not.toContain("bad");
			// One ring is enough.
			expect(classes(element)).not.toContain("on-turn");
			expect(spoken(element)).toContain(", on turn");
		});

		it("is in another colour at the end", async () => {
			const element = await renderTime(true, { fraction: 0.1, secondsLeft: 6, urgent: true });
			expect(element.querySelector("rq-timer-ring")?.classList).toContain("bad");
		});

		it("isn't there for the others, or without a timer", async () => {
			expect((await renderTime(false, LEFT)).querySelector("rq-timer-ring")).toBeNull();
			const element = await renderTime(true, null);
			expect(element.querySelector("rq-timer-ring")).toBeNull();
			expect(classes(element)).toContain("on-turn");
		});
	});

	it("pulses when it is told to", async () => {
		const fixture = TestBed.createComponent(PlayerPill);
		fixture.componentRef.setInput("player", ADA);
		await fixture.whenStable();
		const element = fixture.nativeElement as HTMLElement;
		expect(classes(element)).not.toContain("pulse");
		fixture.componentRef.setInput("pulsing", true);
		await fixture.whenStable();
		expect(classes(element)).toContain("pulse");
	});
});
