import { readText } from "../app/shared/testing/files";
import { normalise, readTokens } from "../app/shared/testing/tokens";

type Row = { token: string; light: string; dark: string };

/** The lines of the colour table, without its header and separator. */
async function tableLines(): Promise<string[]> {
	const doc = await readText("docs/DESIGN.md");
	const section = doc.split(/^### Colour\s*$/m)[1].split(/^##/m)[0];
	return section
		.split(/\r?\n/)
		.filter((line) => line.startsWith("|"))
		.slice(2);
}

function parseRow(line: string): Row[] {
	const match = /^\|\s*`(--[\w-]+)`\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|\s*$/.exec(line);
	return match ? [{ token: match[1], light: match[2], dark: match[3] }] : [];
}

describe("colour tokens", () => {
	it("reads every row of the table in the design doc", async () => {
		const lines = await tableLines();
		expect(lines.length).toBeGreaterThan(0);
		expect(lines.flatMap(parseRow).length).toBe(lines.length);
	});

	it("has the light and the lines of the table in the design doc", async () => {
		const tokens = (await tableLines()).flatMap(parseRow).map((row) => row.token);
		expect(tokens).toEqual(
			expect.arrayContaining(["--table-light", "--table-edge", "--shelf-edge"]),
		);
	});

	it.each([
		{ place: "light by default", theme: "light", media: false, selector: ":root" },
		{
			place: "forced light",
			theme: "light",
			media: false,
			selector: 'html[data-theme="light"]',
		},
		{ place: "dark by system", theme: "dark", media: true, selector: ":root" },
		{ place: "forced dark", theme: "dark", media: false, selector: 'html[data-theme="dark"]' },
		{
			place: "light part of a page",
			theme: "light",
			media: false,
			selector: '[data-theme="light"]',
		},
		{
			place: "dark part of a page",
			theme: "dark",
			media: false,
			selector: '[data-theme="dark"]',
		},
	] as const)("match the design doc: $place", async ({ theme, media, selector }) => {
		const defined = await readTokens(selector, media);
		const rows = (await tableLines()).flatMap(parseRow);
		const expected = rows.map((row) => [row.token, normalise(row[theme])]);
		const actual = rows.map((row) => [row.token, defined.get(row.token)]);
		expect(actual).toEqual(expected);
	});
});
