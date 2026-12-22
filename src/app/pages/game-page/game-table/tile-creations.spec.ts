import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { moveTile, type MoveTarget, startDraft } from "../../../game/draft";
import { GameTable } from "./game-table";

const two = (number: number) => String(number).padStart(2, "0");
const group = (number: number, copy: string) => ["r", "b", "k"].map((c) => c + two(number) + copy);
const run = (from: number) => [from, from + 1, from + 2].map((number) => `p${two(number)}a`);

/** Twenty melds of three tiles. */
const TABLE = [
	...Array.from({ length: 13 }, (_, index) => group(index + 1, "a")),
	...[1, 4, 7, 10].map(run),
	...[1, 2, 3].map((number) => group(number, "b")),
];
const RACK = ["p13a", "p13b"];

describe("a table of 60 tiles", () => {
	let fixture: ComponentFixture<GameTable>;
	const start = startDraft({ you: { rack: RACK, melded: true }, game: { table: TABLE } });

	const tiles = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll("rq-tile")];

	beforeEach(async () => {
		fixture = TestBed.createComponent(GameTable);
		fixture.componentRef.setInput("table", start.melds);
		fixture.componentRef.setInput("editable", true);
		await fixture.whenStable();
		expect(tiles().length).toBe(60);
	});

	/** Shows another table, and tells how many of its tiles are new elements. */
	async function created(table: readonly (readonly string[])[]): Promise<number> {
		const before = new Set(tiles());
		fixture.componentRef.setInput("table", table);
		await fixture.whenStable();
		return tiles().filter((tile) => !before.has(tile)).length;
	}

	// Angular can't carry an element from one list to another, so only the moved tile is made again.
	it.each<[string, string, MoveTarget, number]>([
		["within a meld", "r01a", { kind: "meld", meld: 0, index: 2 }, 0],
		["from the rack", "p13a", { kind: "meld", meld: 12, index: 3 }, 1],
		["from the rack to a new meld", "p13a", { kind: "newMeld" }, 1],
		["from the first meld to the last", "r01a", { kind: "meld", meld: 19, index: 3 }, 1],
		["to a new meld", "k07a", { kind: "newMeld" }, 1],
	])("makes only what it must for a tile that moves %s", async (_, tile, to, count) => {
		const next = moveTile(start, tile, to);
		expect(next).not.toBe(start);
		expect(await created(next.melds)).toBe(count);
	});

	it("makes nothing for the same table from the server", async () => {
		expect(await created(structuredClone(TABLE))).toBe(0);
	});

	it("makes nothing when the first meld is gone", async () => {
		expect(await created(TABLE.slice(1))).toBe(0);
		expect(tiles().length).toBe(57);
	});
});
