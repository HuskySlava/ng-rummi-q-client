import { readText } from "../testing/files";
import { rackColumns, TILE_GAP, TILE_MAX, TILE_MIN, tileWidth } from "./tile-width";

describe("rackColumns", () => {
	it.each([
		[0, 3, 7],
		[14, 2, 7],
		[14, 3, 7],
		[21, 2, 11],
		[21, 3, 7],
		[22, 3, 8],
		[30, 2, 15],
		[30, 3, 10],
	])("puts %i tiles in %i rows of %i", (tiles, rows, expected) => {
		expect(rackColumns(tiles, rows)).toBe(expected);
	});
});

describe("tileWidth", () => {
	it.each([
		[360, 14, 36],
		[360, 21, 36],
		[360, 30, 32],
		[390, 14, 36],
		[390, 21, 36],
		[390, 30, 35],
		[768, 14, 44],
		[768, 21, 44],
		[768, 30, 44],
		[1280, 14, 56],
		[1280, 21, 56],
		[1280, 30, 56],
	])("in %i px with %i tiles is %i px", (width, tiles, expected) => {
		expect(tileWidth(width, tiles)).toBe(expected);
	});

	/** What the padding of the rack leaves on a screen of 360 px. */
	const SMALLEST = 344;
	const rowWidth = (columns: number, tile: number) => columns * (tile + TILE_GAP) - TILE_GAP;

	it("fits 30 tiles in three rows on the smallest screen", () => {
		expect(tileWidth(SMALLEST, 30)).toBe(30);
		expect(rowWidth(rackColumns(30, 3), 30)).toBeLessThanOrEqual(SMALLEST);
	});

	it("fits 14 tiles in two rows on the smallest screen", () => {
		const tile = tileWidth(SMALLEST, 14, 2);
		expect(rowWidth(7, tile)).toBeLessThanOrEqual(SMALLEST);
	});

	it("never goes below the smallest tile", () => {
		for (const width of [0, 200, 320]) {
			expect(tileWidth(width, 30)).toBe(TILE_MIN);
		}
		expect(tileWidth(SMALLEST, 60)).toBe(TILE_MIN);
	});
});

describe("the tile sizes in the styles", () => {
	it("are the same", async () => {
		const css = await readText("src/styles/_tokens.css");
		const px = (name: string) => Number(new RegExp(`\\t${name}: (\\d+)px;`).exec(css)?.[1]);
		expect(px("--tile-min")).toBe(TILE_MIN);
		expect(px("--tile-gap")).toBe(TILE_GAP);

		const sizeAt = (rule: RegExp) => px(`--tile-w-${rule.exec(css)?.[1]}`);
		const sizes = TILE_MAX.map(([minWidth]) =>
			minWidth === 0
				? sizeAt(/^:root \{[^}]*--tile-max: var\(--tile-w-(\w)\);/m)
				: sizeAt(
						new RegExp(
							`@media \\(min-width: ${minWidth}px\\) \\{\\s*:root \\{\\s*--tile-max: var\\(--tile-w-(\\w)\\);`,
						),
					),
		);
		expect(sizes).toEqual(TILE_MAX.map(([, tile]) => tile));
	});
});
