import { listFiles, readText } from "../shared/testing/files";

/** Something in a file that breaks a rule of `docs/DESIGN.md`, or that may do so for a reason. */
interface Finding {
	readonly file: string;
	readonly value: string;
}
interface Exception extends Finding {
	readonly reason: string;
}

const TOKENS = "src/styles/_tokens.css";

/** What the server calls the orange tiles. In two parts, so that this file doesn't have the word. */
const SERVER_COLOR = ["pur", "ple"].join("");
/** Where it may be: the mapping, the sentence about the mapping, and the rules of both repos. */
const SERVER_COLOR_FILES = ["docs/DESIGN.md", "docs/RULES.md", "src/app/game/tiles.ts"];

const COLOR_NAMES = `white|black|red|blue|green|${SERVER_COLOR}|gray|grey|yellow|orange|pink|silver`;
const RAW_COLOR = new RegExp(
	`#[0-9a-f]{3,8}\\b|\\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\\(|\\b(?:${COLOR_NAMES})\\b`,
	"i",
);
const FONT_SIZE = /^var\(--fs-\d+\)$/;
const SPACING = /^(?:margin|padding)(?:-[a-z-]+)?$|^(?:row-|column-)?gap$/;
const SPACE_TOKENS = /var\(--(?:space-\d+|safe-(?:top|right|bottom|left)|touch|tile-gap)\)/g;
const RAW_LENGTH = /\d(?:px|r?em|%|[sld]?v[hw])/;
const RAW_TIME = /(?<![\w-])\d*\.?\d+m?s\b/;
const CHEAP = ["opacity", "transform"];
/** A keyframe in TypeScript that changes the layout or the paint. */
const COSTLY_FRAME =
	/\b(width|height|top|right|bottom|left|margin\w*|padding\w*|color|background\w*|filter|boxShadow|clipPath)\s*:\s*`/g;

/** Only these may differ from the rules. One that nothing needs any more fails too. */
const EXCEPTIONS = {
	fontSizes: [
		{
			file: "src/app/shared/ui/avatar/avatar.css",
			value: "calc(var(--avatar-w, var(--space-48)) * 0.46)",
			reason: "The letter grows with its circle.",
		},
		{
			file: "src/app/shared/ui/tile/tile.css",
			value: "calc(var(--tile-w) * 0.52)",
			reason: "DESIGN.md: a number is 52% of the width of its tile.",
		},
		{
			file: "src/app/shared/ui/tile-stack/tile-stack.css",
			value: "var(--stack-count, calc(var(--tile-w) * 0.4))",
			reason: "The count grows with its tiles, or has a size of text where they are very small.",
		},
	],
	spacing: [
		{
			file: "src/app/pages/game-page/game-page.css",
			value: "0 max(var(--safe-right), var(--beside)) var(--safe-bottom) max(var(--safe-left), var(--beside))",
			reason: "On a wide screen the shelf is in the middle, under the table.",
		},
		{
			file: "src/app/pages/game-page/game-table/game-table.css",
			value: "var(--tile-w)",
			reason: "DESIGN.md: a meld takes a drop up to one tile from its end, so the next place is after that.",
		},
		{
			file: "src/app/pages/game-page/tile-rack/tile-rack.css",
			value: "var(--break-gap)",
			reason: "The gap between the sets of a sorted rack shrinks when there is no room.",
		},
		{
			file: "src/app/shared/how-to-play/how-illustration.css",
			value: "var(--space-24) var(--meld-gap)",
			reason: "A step of space with a name, because the way of a tile is worked out from it.",
		},
		{
			file: "src/app/shared/ui/logo/logo.ts",
			value: "0.04em",
			reason: "The dot of the wordmark grows with the word.",
		},
		{
			file: "src/app/shared/ui/tile-stack/tile-stack.css",
			value: "calc(var(--tile-w) * 0.1)",
			reason: "The count belongs to the tiles and grows with them.",
		},
		{
			file: "src/styles/_controls.css",
			value: "-1em",
			reason: "Takes back the width of the spinner, so the label stays where it is.",
		},
	],
	moves: [
		{
			file: "src/app/shared/ui/icon/icon.ts",
			value: "stroke-dashoffset",
			reason: "Draws the check mark, which is 24 px small. Nothing around it changes.",
		},
		{
			file: "src/app/shared/ui/tile/tile.css",
			value: "translate",
			reason: "As cheap as `transform`, which a drag needs for itself.",
		},
	],
	frames: [
		{
			file: "src/app/pages/game-page/main-button/main-button.ts",
			value: "width",
			reason: "The button gets as wide as its new label. Its place keeps its size.",
		},
	],
	indexes: [
		{
			file: "src/app/pages/welcome-page/code-field/code-field.html",
			value: "box",
			reason: "Always the same six boxes.",
		},
		{
			file: "src/app/shared/how-to-play/how-illustration.ts",
			value: "meld",
			reason: "The melds of a card never change.",
		},
		{
			file: "src/app/shared/how-to-play/how-illustration.ts",
			value: "sum",
			reason: "The sums of a card never change.",
		},
		{
			file: "src/app/shared/ui/message/message.ts",
			value: "part",
			reason: "The parts of a sentence have no names, and hold only text.",
		},
		{
			file: "src/app/shared/ui/tile-stack/tile-stack.html",
			value: "turn",
			reason: "Hidden tiles are all the same.",
		},
	],
} satisfies Record<string, readonly Exception[]>;

/** Every place with an accent button, and when it shows, so that a new one is thought about. */
const ACCENTS: Record<string, string> = {
	"src/app/pages/game-page/final-error/final-error.ts": "instead of the game",
	"src/app/pages/game-page/game-over/game-over.html": "in the dialog of the result",
	"src/app/pages/game-page/game-page.html":
		"when the result is closed, instead of the main button",
	"src/app/pages/game-page/main-button/main-button.ts": "in the game",
	"src/app/pages/how-page/how-page.ts": "at the end of the page",
	"src/app/pages/leaderboard-page/leaderboard-page.html": "when it can't load",
	"src/app/pages/lobby-page/lobby-page.html": "in the lobby, once the game can start",
	"src/app/pages/welcome-page/welcome-page.html": "in the form",
	"src/app/shared/ui/empty-state/empty-state.ts": "instead of a page or a form",
};

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

/** Every `property: value` of some CSS. */
function declarations(css: string): { readonly property: string; readonly value: string }[] {
	return [...withoutComments(css).matchAll(/(?<=[{;]\s*)([\w-]+)\s*:\s*([^;{}]+);/g)].map(
		([, property, value]) => ({ property, value: oneLine(value) }),
	);
}

/** What is inside each `@keyframes`. */
function keyframes(css: string): string[] {
	const text = withoutComments(css);
	return [...text.matchAll(/@keyframes [\w-]+\s*\{/g)].map((match) => {
		const from = match.index + match[0].length;
		let depth = 1;
		let at = from;
		for (; at < text.length && depth > 0; at++) {
			depth += text[at] === "{" ? 1 : text[at] === "}" ? -1 : 0;
		}
		return text.slice(from, at - 1);
	});
}

const rawColors = (css: string) =>
	declarations(css)
		.filter(({ value }) => RAW_COLOR.test(value.replace(/var\(--[\w-]+/g, "")))
		.map(({ value }) => value);

const rawFontSizes = (css: string) =>
	declarations(css)
		.filter(({ property, value }) => property === "font-size" && !FONT_SIZE.test(value))
		.map(({ value }) => value);

const rawSpacing = (css: string) =>
	declarations(css)
		.filter(({ property }) => SPACING.test(property))
		.map(({ value }) => value)
		.filter((value) => {
			const rest = value.replace(SPACE_TOKENS, "");
			return rest.includes("var(") || RAW_LENGTH.test(rest);
		});

const rawTimes = (css: string) =>
	declarations(css)
		.filter(({ property }) => /^(?:animation|transition)/.test(property))
		.map(({ value }) => value)
		.filter((value) => RAW_TIME.test(value.replace(/var\(--[\w-]+\)/g, "")));

/** Every property that moves or fades and isn't cheap to draw. */
function costlyMoves(css: string): string[] {
	const inFrames = keyframes(css)
		.flatMap(declarations)
		.map(({ property }) => property);
	const inTransitions = declarations(css)
		.filter(({ property }) => /^transition(?:-property)?$/.test(property))
		.flatMap(({ value }) => value.replace(/\([^()]*\)/g, "").split(","))
		.map((one) => one.trim().split(" ")[0]);
	return [...new Set([...inFrames, ...inTransitions])].filter(
		(property) => property !== "none" && !CHEAP.includes(property),
	);
}

describe("the design", () => {
	let sources: { readonly file: string; readonly text: string }[];
	let styles: typeof sources;

	beforeAll(async () => {
		const files = (await listFiles("src")).filter(
			(file) => /\.(ts|html|css)$/.test(file) && !/\.spec\.ts$|\/testing\//.test(file),
		);
		sources = await Promise.all(
			files.map(async (file) => ({ file, text: await readText(file) })),
		);
		styles = sources.flatMap(({ file, text }) => {
			if (file.endsWith(".css")) {
				return file === TOKENS ? [] : [{ file, text }];
			}
			return [...text.matchAll(/\bstyles: `([^`]*)`/g)].map((match) => ({
				file,
				text: match[1],
			}));
		});
		expect(sources.length).toBeGreaterThan(100);
		expect(styles.length).toBeGreaterThan(30);
	});

	function find(from: typeof sources, search: (text: string) => string[]): Finding[] {
		return from.flatMap(({ file, text }) => search(text).map((value) => ({ file, value })));
	}

	/** Nothing is found but the exceptions, and each of them is found. */
	function expectOnly(found: readonly Finding[], exceptions: readonly Exception[] = []): void {
		const keys = (list: readonly Finding[]) => [
			...new Set(list.map(({ file, value }) => `${file}: ${value}`)),
		];
		expect(keys(found).sort()).toEqual(keys(exceptions).sort());
	}

	it("has its colours only in the tokens", () => {
		expectOnly(find(styles, rawColors));
	});

	it("has the server's name for orange only where it is mapped", async () => {
		const files = [...(await listFiles("docs")), ...(await listFiles("src"))].filter((file) =>
			/\.(ts|html|css|md|json|svg)$/.test(file),
		);
		const found: string[] = [];
		for (const file of files) {
			if (`${file}\n${await readText(file)}`.toLowerCase().includes(SERVER_COLOR)) {
				found.push(file);
			}
		}
		expect(found).toEqual(SERVER_COLOR_FILES);
	});

	it("has only the six sizes of text", () => {
		expectOnly(find(styles, rawFontSizes), EXCEPTIONS.fontSizes);
	});

	it("has only the steps of space", () => {
		expectOnly(find(styles, rawSpacing), EXCEPTIONS.spacing);
	});

	it("moves only with the durations of the tokens", () => {
		expectOnly(find(styles, rawTimes));
	});

	it("moves only what is cheap to draw", () => {
		expectOnly(find(styles, costlyMoves), EXCEPTIONS.moves);
		const scripts = sources.filter(({ file }) => file.endsWith(".ts"));
		const frames = (text: string) => [...text.matchAll(COSTLY_FRAME)].map((match) => match[1]);
		expectOnly(find(scripts, frames), EXCEPTIONS.frames);
	});

	it("has one accent button at a time", () => {
		const found = sources.flatMap(({ file, text }) => {
			const count = file.endsWith(".css") ? 0 : text.split("btn-accent").length - 1;
			return count > 0 ? [[file, count]] : [];
		});
		expect(found).toEqual(Object.keys(ACCENTS).map((file) => [file, 1]));
	});

	it("draws a component only when its inputs or signals change", () => {
		const components = sources.filter(({ text }) => /^@Component\(/m.test(text));
		expect(components.length).toBeGreaterThan(30);
		const lazy = components.filter(({ text }) =>
			text.includes("changeDetection: ChangeDetectionStrategy.OnPush"),
		);
		expect(components.filter((one) => !lazy.includes(one)).map(({ file }) => file)).toEqual([]);
	});

	it("keeps the elements of a list by what they are, not by their place", () => {
		const loops = (text: string) => [...text.matchAll(/@for \((\w+) of [^;]+; track \$index/g)];
		expectOnly(
			find(sources, (text) => loops(text).map((match) => match[1])),
			EXCEPTIONS.indexes,
		);
	});

	it("has no styles for a class that nothing has", () => {
		const folder = (file: string) => file.slice(0, file.lastIndexOf("/") + 1);
		const others = sources.filter(({ file }) => !file.endsWith(".css"));
		const wordsOf = (list: typeof sources) =>
			new Set(list.flatMap((one) => one.text.match(/[\w-]+/g) ?? []));
		const everywhere = wordsOf(others);
		const found = styles.flatMap(({ file, text }) => {
			const own = wordsOf(others.filter((one) => folder(one.file) === folder(file)));
			const selectors = withoutComments(text).replace(/\{[^{}]*\}/g, "{}");
			return [...selectors.matchAll(/(:host\()?\.([a-z][\w-]*)/gi)]
				.filter(([, host, name]) => {
					// The parent can set one on the host, and a service or a directive those with `rq-`.
					const global = file.startsWith("src/styles/") || host || name.startsWith("rq-");
					const words = global ? everywhere : own;
					// Some are made of a name and a value, such as `size-` and `s`.
					return !words.has(name) && !words.has(name.replace(/[^-]+$/, ""));
				})
				.map(([, , value]) => ({ file, value }));
		});
		expectOnly(found);
	});

	it("leaves nothing in the console", () => {
		const logs = (text: string) => text.match(/\bconsole\.(?:log|debug|info)\b/g) ?? [];
		expectOnly(find(sources, (text) => [...logs(text)]));
	});

	it("is searched with patterns that work", () => {
		const css = `
			.a { color: #FFF; margin: 3px var(--space-4); font-size: 14px; transition: width .2s; }
			.b { color: var(--tile-black); border-color: black; gap: var(--other); padding: 0 auto; }
			@keyframes c { from { opacity: 0; } to { left: 1px; } }
			.d { background: rgb(0 0 0 / .5); transition: opacity var(--t-fast) var(--ease); }
		`;
		expect(rawColors(css)).toEqual(["#FFF", "black", "rgb(0 0 0 / .5)"]);
		expect(rawFontSizes(css)).toEqual(["14px"]);
		expect(rawSpacing(css)).toEqual(["3px var(--space-4)", "var(--other)"]);
		expect(rawTimes(css)).toEqual(["width .2s"]);
		expect(costlyMoves(css)).toEqual(["left", "width"]);
		expect("{ width: `${a}px` }").toMatch(new RegExp(COSTLY_FRAME.source));
	});
});
