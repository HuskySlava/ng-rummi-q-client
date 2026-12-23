import { readText } from "../testing/files";
import { rackColumns, rackRows, TILE_GAP, TILE_MAX, TILE_MIN, tileWidth } from "./tile-width";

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

describe("rackRows", () => {
	/** What a phone, a phone on its side, a tablet and a wide screen leave, with their tiles. */
	it.each([
		[344, 36, 2],
		[344, 36, 3],
		[568, 36, 2],
		[568, 36, 3],
		[736, 44, 2],
		[736, 44, 3],
		[880, 56, 2],
		[880, 56, 3],
	])("are even in %i px with tiles of %i px, in up to %i rows", (width, maxTile, maxRows) => {
		for (let tiles = 1; tiles <= 30; tiles++) {
			const rows = rackRows(tiles, width, maxRows, maxTile);
			const all = `${tiles} tiles: ${rows.join(", ")}`;
			expect(
				rows.reduce((sum, row) => sum + row, 0),
				all,
			).toBe(tiles);
			expect(rows.length, all).toBeLessThanOrEqual(maxRows);
			expect(rows[0] - rows[rows.length - 1], all).toBeLessThanOrEqual(1);
			expect(
				[...rows].sort((a, b) => b - a),
				all,
			).toEqual(rows);
			if (rows.length > 1) {
				expect(Math.min(...rows), all).toBeGreaterThan(1);
			}
		}
	});

	it.each([
		[0, 880, 2, 56, []],
		[14, 780, 2, 56, [7, 7]],
		[14, 880, 2, 56, [14]],
		[15, 880, 2, 56, [8, 7]],
		[8, 344, 2, 44, [4, 4]],
		[23, 344, 3, 36, [8, 8, 7]],
	])("puts %i tiles in %i px, with up to %i rows of %i px", (tiles, width, most, tile, rows) => {
		expect(rackRows(tiles, width, most, tile)).toEqual(rows);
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

	it("are one step up with the setting for larger tiles, on every screen", async () => {
		const css = await readText("src/styles/_tokens.css");
		const steps = [36, 44, 56, 68];
		const px = (step: string) =>
			Number(new RegExp(`\\t--tile-w-${step}: (\\d+)px;`).exec(css)?.[1]);
		const larger = [
			...css.matchAll(
				/^\t?html\[data-tile-size="larger"\] \{\s*--tile-max: var\(--tile-w-(\w+)\);/gm,
			),
		].map((match) => px(match[1]));
		const auto = [...css.matchAll(/^\t:root \{\s*--tile-max: var\(--tile-w-(\w+)\);/gm)].map(
			(match) => px(match[1]),
		);
		expect(larger).toEqual([36, ...auto].map((size) => steps[steps.indexOf(size) + 1]));
		expect(larger).toEqual([44, 56, 68, 44]);
	});

	it.each([
		[14, 44],
		[21, 44],
		[24, 39],
		[30, 30],
	])("still fit on the smallest screen when they are larger: %i tiles", (tiles, expected) => {
		const tile = tileWidth(344, tiles, 3, 44);
		expect(tile).toBe(expected);
		const columns = rackColumns(tiles, 3);
		expect(columns * (tile + TILE_GAP) - TILE_GAP).toBeLessThanOrEqual(344);
	});
});
