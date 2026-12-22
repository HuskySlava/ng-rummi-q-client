import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FRAMES } from "../../../shared/motion/frames";
import { fakeDialog } from "../../../shared/testing/fake-dialog";
import { FakeFrames } from "../../../shared/testing/fake-frames";
import type { GameOverView } from "../game-view";
import { GameOver } from "./game-over";

const LOST: GameOverView = {
	title: "Ada wins",
	reason: "Ada played every tile.",
	iWon: false,
	winnerSeat: 0,
	scores: [
		{ seat: 0, name: "Ada", score: 21, isWinner: true, isYou: false },
		{ seat: 1, name: "Linus", score: -21, isWinner: false, isYou: true },
	],
};
const WON: GameOverView = { ...LOST, title: "You win!", iWon: true, winnerSeat: 1 };

describe("GameOver", () => {
	let frames: FakeFrames;
	let fixture: ComponentFixture<GameOver>;
	let element: HTMLElement;

	beforeEach(() => fakeDialog());

	async function render(inputs: Record<string, unknown> = {}): Promise<void> {
		frames = new FakeFrames();
		TestBed.configureTestingModule({
			providers: [{ provide: FRAMES, useValue: frames.source }],
		});
		fixture = TestBed.createComponent(GameOver);
		await set({ result: LOST, ...inputs });
		element = fixture.nativeElement as HTMLElement;
	}

	async function set(inputs: Record<string, unknown>): Promise<void> {
		Object.entries(inputs).forEach(([name, value]) =>
			fixture.componentRef.setInput(name, value),
		);
		await fixture.whenStable();
	}

	async function frame(ms: number): Promise<void> {
		frames.run(ms);
		await fixture.whenStable();
	}

	const text = (selector: string) => element.querySelector(selector)?.textContent?.trim();
	const texts = (selector: string) =>
		[...element.querySelectorAll(selector)].map((one) => one.textContent?.trim());
	const button = (label: string) =>
		[...element.querySelectorAll("button")].find((one) => one.textContent?.trim() === label);

	it("says who won and why, with a row for each player", async () => {
		await render();
		expect(text("h2")).toBe("Ada wins");
		expect(text(".reason")).toBe("Ada played every tile.");
		expect(texts("rq-avatar")).toEqual(["A", "L"]);
		expect(texts(".name")).toEqual(["Ada", "You"]);
		expect(texts(".points")).toEqual(["21", "-21"]);
		expect(texts(".points.winner")).toEqual(["21"]);
	});

	it("is a dialog that is named by its headline, which has the focus", async () => {
		await render();
		const dialog = element.querySelector("dialog")!;
		expect(dialog.open).toBe(true);
		const title = element.querySelector("h2")!;
		expect(dialog.getAttribute("aria-labelledby")).toBe(title.id);
		expect(document.activeElement).toBe(title);
	});

	it("wants to close with Escape, and with its button", async () => {
		await render();
		const dismiss = vi.fn();
		fixture.componentInstance.dismiss.subscribe(dismiss);
		element.querySelector("dialog")?.dispatchEvent(new Event("cancel", { cancelable: true }));
		button("Show table")?.click();
		expect(dismiss).toHaveBeenCalledTimes(2);
	});

	it("shows an error, and is described by it", async () => {
		await render();
		expect(text(".error")).toBe("");
		await set({ error: "Only the host can do this." });
		expect(text(".error")).toBe("Only the host can do this.");
		const ids = element.querySelector("dialog")?.getAttribute("aria-describedby")?.split(" ");
		expect(ids).toEqual([".reason", ".error"].map((one) => element.querySelector(one)?.id));
	});

	it("says when I missed the end", async () => {
		await render();
		expect(text(".away")).toBeUndefined();
		await set({ endedAway: true });
		expect(text(".away")).toBe("This game ended while you were away.");
		const ids = element.querySelector("dialog")?.getAttribute("aria-describedby")?.split(" ");
		expect(ids?.[0]).toBe(element.querySelector(".away")?.id);
	});

	it("counts the scores up to exactly the end, and tells a screen reader only that", async () => {
		await render({ animateScores: true });
		expect(texts(".points")).toEqual(["0", "0"]);
		expect(texts("li .visually-hidden")).toEqual(["21", "-21"]);
		expect(element.querySelector(".points")?.getAttribute("aria-hidden")).toBe("true");
		await frame(0);
		await frame(400);
		expect(texts(".points")).toEqual(["11", "-10"]);
		// The same result comes again.
		await set({ result: { ...LOST } });
		await frame(800);
		expect(texts(".points")).toEqual(["21", "-21"]);
		expect(frames.pending).toBe(0);
	});

	it("doesn't count with reduced motion, and stops when it goes", async () => {
		await render({ animateScores: true, reducedMotion: true });
		expect(texts(".points")).toEqual(["21", "-21"]);
		expect(frames.pending).toBe(0);
		TestBed.resetTestingModule();
		await render({ animateScores: true });
		expect(frames.pending).toBe(1);
		await set({ reducedMotion: true });
		expect(texts(".points")).toEqual(["21", "-21"]);
		fixture.destroy();
		expect(frames.pending).toBe(0);
	});

	it("lets the host play again, and leave", async () => {
		await render({ isHost: true });
		const rematch = vi.fn();
		const leave = vi.fn();
		fixture.componentInstance.rematch.subscribe(rematch);
		fixture.componentInstance.leave.subscribe(leave);
		expect(text(".waiting")).toBeUndefined();
		expect(texts(".btn-accent")).toEqual(["Play again"]);
		button("Play again")?.click();
		expect(rematch).toHaveBeenCalledTimes(1);
		button("Leave")?.click();
		expect(leave).toHaveBeenCalledTimes(1);
	});

	it("lets the others wait, or leave", async () => {
		await render();
		expect(text(".waiting")).toBe("Waiting for the host…");
		expect(texts("button")).toEqual(["Show table", "Leave"]);
		expect(element.querySelector(".btn-accent")).toBeNull();
	});

	it("can't ask twice, or without a connection, but can always leave", async () => {
		await render({ isHost: true, rematchPending: true });
		expect(button("Play again")?.disabled).toBe(true);
		await set({ rematchPending: false });
		expect(button("Play again")?.disabled).toBe(false);
		await set({ connected: false });
		expect(button("Play again")?.disabled).toBe(true);
		expect(button("Leave")?.disabled).toBe(false);
	});

	it.each([
		[WON, true, true],
		[WON, false, false],
		[LOST, true, false],
	])("glows only for my win with reduced motion", async (result, reducedMotion, glows) => {
		await render({ result, reducedMotion });
		expect(element.querySelector("h2")?.classList.contains("glow")).toBe(glows);
	});
});
