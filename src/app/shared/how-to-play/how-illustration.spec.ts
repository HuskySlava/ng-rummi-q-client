import { TestBed } from "@angular/core/testing";
import { classify } from "../../game/melds";
import { readText } from "../testing/files";
import { HOW_CARDS } from "./how-cards";
import { HowIllustration } from "./how-illustration";

describe("HowIllustration", () => {
	async function render(card: number): Promise<HTMLElement> {
		const fixture = TestBed.createComponent(HowIllustration);
		fixture.componentRef.setInput("card", HOW_CARDS[card]);
		await fixture.whenStable();
		return fixture.nativeElement as HTMLElement;
	}

	it.each([0, 1, 2, 3, 4])(
		"draws card %i with real tiles, hidden from screen readers",
		async (card) => {
			const element = await render(card);
			const tiles = HOW_CARDS[card].melds.flatMap((meld) => meld.tiles);
			expect(element.querySelectorAll("rq-tile").length).toBe(tiles.length);
			expect(element.querySelector("img")).toBeNull();
			expect(element.getAttribute("aria-hidden")).toBe("true");
		},
	);

	it("ends every card with valid melds", () => {
		const kinds = HOW_CARDS.map((card) =>
			card.melds.map((meld) => classify(meld.tiles.map((tile) => tile.id)).kind),
		);
		expect(kinds).toEqual([
			["run", "group"],
			["run"],
			["group"],
			["run"],
			["run", "run", "run"],
		]);
	});

	it("fills the meter up to 30", async () => {
		const [meld] = HOW_CARDS[3].melds;
		expect(classify(meld.tiles.map((tile) => tile.id)).value).toBe(30);
		const element = await render(3);
		expect([...element.querySelectorAll(".sum")].map((one) => one.textContent)).toEqual([
			"9",
			"19",
			"30",
		]);
		expect((await render(1)).querySelector(".meter")).toBeNull();
	});

	it("shows what the joker stands for", async () => {
		const element = await render(4);
		expect(element.querySelector(".caption")?.textContent).toBe(
			"The joker stands for black 10.",
		);
	});

	it("animates only transform and opacity, and has a style for every move", async () => {
		const css = await readText("src/app/shared/how-to-play/how-illustration.css");
		const frames = [...css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)].map(
			(match) => match[1],
		);
		const properties = frames.flatMap((one) =>
			[...one.matchAll(/([\w-]+): /g)].map((match) => match[1]),
		);
		expect([...new Set(properties)].sort()).toEqual(["opacity", "transform"]);
		const moves = HOW_CARDS.flatMap((card) => card.melds.flatMap((meld) => meld.tiles));
		for (const { move } of moves.filter((one) => one.move !== "still")) {
			expect(css).toContain(`.${move}`);
		}
	});
});
