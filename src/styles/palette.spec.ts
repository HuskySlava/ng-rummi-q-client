import { Deficiency, seenDifference } from "../app/shared/testing/color-vision";
import { contrast } from "../app/shared/testing/contrast";
import { readTokens } from "../app/shared/testing/tokens";

/** Two tile colours that look less different than this are too easy to mix up. */
const LEAST_DIFFERENCE = 18;
/** WCAG AA, for signs and large text. */
const LEAST_CONTRAST = 3;

const COLORS = ["--tile-red", "--tile-blue", "--tile-black", "--tile-orange"];
const PAIRS = COLORS.flatMap((one, i) => COLORS.slice(i + 1).map((other) => [one, other]));
const DEFICIENCIES: Deficiency[] = ["protanopia", "deuteranopia", "tritanopia"];

const THEMES = [
	{ place: "light", selector: ":root", media: false },
	{ place: "dark by system", selector: ":root", media: true },
	{ place: "forced dark", selector: 'html[data-theme="dark"]', media: false },
];

async function read(selector: string, media: boolean): Promise<(token: string) => string> {
	const tokens = await readTokens(selector, media);
	return (token) => tokens.get(token) ?? expect.fail(`No ${token}`);
}

describe("the four tile colours", () => {
	it.each(THEMES)("differ for the colour-blind: $place", async ({ selector, media }) => {
		const get = await read(selector, media);
		const seen = PAIRS.flatMap(([one, other]) =>
			DEFICIENCIES.map((as) => ({
				pair: `${one} and ${other} with ${as}`,
				is: seenDifference(get(one), get(other), as),
			})),
		);
		expect(seen.length).toBe(6 * 3);
		expect(seen.filter(({ is }) => is < LEAST_DIFFERENCE)).toEqual([]);
	});

	it("stand out from the tile faces of both themes", async () => {
		const faces = await Promise.all(
			THEMES.map(async ({ selector, media }) => (await read(selector, media))("--tile-face")),
		);
		expect(new Set(faces).size).toBe(2);
		for (const { place, selector, media } of THEMES) {
			const get = await read(selector, media);
			for (const color of COLORS) {
				for (const face of faces) {
					expect(
						contrast(get(color), face),
						`${color} on ${face}, ${place}`,
					).toBeGreaterThanOrEqual(LEAST_CONTRAST);
				}
			}
		}
	});

	it.each<Deficiency>(["protanopia", "deuteranopia"])(
		"would fail with the old fourth colour, which looks like the blue: %s",
		(as) => {
			expect(seenDifference("#0b5fd6", "#7b2cbf", as)).toBeLessThan(LEAST_DIFFERENCE);
		},
	);
});
