import { contrast, mix } from "../app/shared/testing/contrast";
import { listFiles, readText } from "../app/shared/testing/files";
import { readTokens } from "../app/shared/testing/tokens";

/** WCAG AA, for text and for signs like the mark of a joker. */
const TEXT = 4.5;
const SIGN = 3;

const SURFACES = ["--bg", "--surface", "--surface-2", "--table", "--table-light"];
const ON_SURFACES = ["--text", "--text-2", "--accent", "--good", "--bad"];
const INKS = ["--tile-red", "--tile-blue", "--tile-black"];

type Get = (token: string) => string;
type Pair = [name: string, ink: string, ground: string, least: number];

function pairs(get: Get): Pair[] {
	const plain = (ink: string, ground: string, least = TEXT): Pair => [
		`${ink} on ${ground}`,
		get(ink),
		get(ground),
		least,
	];
	return [
		...ON_SURFACES.flatMap((ink) => SURFACES.map((ground) => plain(ink, ground))),
		...INKS.map((ink) => plain(ink, "--tile-face")),
		// The numbers are large and bold. DESIGN.md allows 3:1 for the orange ones.
		plain("--tile-orange", "--tile-face", SIGN),
		plain("--tile-joker", "--tile-face", SIGN),
		// Where a tile ends and the table begins, at the edges and in the light.
		plain("--tile-edge", "--table", SIGN),
		plain("--tile-edge", "--table-light", SIGN),
		// The letter of the fourth avatar.
		plain("--tile-black", "--tile-orange"),
		plain("--on-accent", "--accent"),
		// The main button under the pointer, and pressed.
		...[12, 20].map((share): Pair => {
			const ground = mix(get("--accent"), get("--text"), share);
			return [
				`--on-accent on --accent with ${share}% --text`,
				get("--on-accent"),
				ground,
				TEXT,
			];
		}),
		// Another button, pressed.
		plain("--text", "--line"),
		// The toast and the banner, and the badges of a meld.
		plain("--bg", "--text"),
		plain("--surface", "--good"),
		plain("--surface", "--bad"),
		// The glow behind the winner.
		["--text on the glow", get("--text"), mix(get("--surface"), get("--accent"), 20), TEXT],
	];
}

describe("contrast", () => {
	it.each([
		{ place: "light", selector: ":root", media: false },
		{ place: "dark by system", selector: ":root", media: true },
		{ place: "forced dark", selector: 'html[data-theme="dark"]', media: false },
	])("is enough for every pair of colours: $place", async ({ selector, media }) => {
		const tokens = await readTokens(selector, media);
		const get: Get = (token) => tokens.get(token) ?? expect.fail(`No ${token}`);
		const weak = pairs(get)
			.map(([name, ink, ground, least]) => ({ name, least, is: contrast(ink, ground) }))
			.filter((pair) => pair.is < pair.least);
		expect(weak).toEqual([]);
	});

	it("is checked for every colour that a text has", async () => {
		const known = [
			...ON_SURFACES,
			"--on-accent",
			"--bg",
			"--surface",
			"--tile-face",
			"--tile-black",
			"--ink",
		];
		const unknown: string[] = [];
		for (const path of (await listFiles("src")).filter((one) => one.endsWith(".css"))) {
			for (const [, token] of (await readText(path)).matchAll(
				/[\s;{]color:\s*var\((--[\w-]+)/g,
			)) {
				if (!known.includes(token)) {
					unknown.push(`${path}: ${token}`);
				}
			}
		}
		expect(unknown).toEqual([]);
	});
});

describe("styles for everyone", () => {
	it("never hide the focus", async () => {
		const paths = (await listFiles("src")).filter((one) => one.endsWith(".css"));
		expect(paths.length).toBeGreaterThan(0);
		for (const path of paths) {
			expect(await readText(path), path).not.toMatch(/outline(-style|-width)?:\s*(none|0)\b/);
		}
	});

	it("work with the system's own colours", async () => {
		const css = await readText("src/styles/_a11y.css");
		const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
		expect(forced).toMatch(/^@media/);
		for (const part of [
			":focus-visible",
			"rq-tile",
			".backing",
			".rq-line-before",
			".on-turn",
			"dialog",
			"rq-choice",
			"rq-sound-button",
		]) {
			expect(forced).toContain(part);
		}
		expect(await readText("src/styles/styles.css")).toContain("_a11y.css");
	});

	it("have a page in English", async () => {
		expect(await readText("src/index.html")).toMatch(/<html[^>]* lang="en"/);
	});
});
