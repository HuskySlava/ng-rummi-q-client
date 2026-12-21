import { readText } from "../app/shared/testing/files";

type Row = { token: string; light: string; dark: string };

const DARK_MEDIA = /@media \(prefers-color-scheme: dark\)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/;
const ANY_MEDIA = /@media[^{}]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g;

function normalise(value: string): string {
	return value.replace(/\s+/g, " ").trim().toLowerCase();
}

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

/** Every variable that the rules for exactly this selector set; the last one wins, as in CSS. */
function variables(css: string, selector: string): Map<string, string> {
	const found = new Map<string, string>();
	for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		if (selectors.split(",").some((one) => one.trim() === selector)) {
			for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
				found.set(name, normalise(value));
			}
		}
	}
	return found;
}

describe("colour tokens", () => {
	it("reads every row of the table in the design doc", async () => {
		const lines = await tableLines();
		expect(lines.length).toBeGreaterThan(0);
		expect(lines.flatMap(parseRow).length).toBe(lines.length);
	});

	it.each([
		{ place: "light by default", theme: "light", media: false, selector: ":root" },
		{ place: "forced light", theme: "light", media: false, selector: 'html[data-theme="light"]' },
		{ place: "dark by system", theme: "dark", media: true, selector: ":root" },
		{ place: "forced dark", theme: "dark", media: false, selector: 'html[data-theme="dark"]' },
		{ place: "light part of a page", theme: "light", media: false, selector: '[data-theme="light"]' },
		{ place: "dark part of a page", theme: "dark", media: false, selector: '[data-theme="dark"]' },
	] as const)("match the design doc: $place", async ({ theme, media, selector }) => {
		const css = (await readText("src/styles/_tokens.css")).replace(/\/\*[\s\S]*?\*\//g, "");
		const rules = media ? (DARK_MEDIA.exec(css)?.[1] ?? "") : css.replace(ANY_MEDIA, "");
		const defined = variables(rules, selector);

		const rows = (await tableLines()).flatMap(parseRow);
		const expected = rows.map((row) => [row.token, normalise(row[theme])]);
		const actual = rows.map((row) => [row.token, defined.get(row.token)]);
		expect(actual).toEqual(expected);
	});
});
