import {
	type AST,
	ASTWithSource,
	Interpolation,
	type LiteralPrimitive,
	parseTemplate,
	RecursiveAstVisitor,
	type TmplAstBoundAttribute,
	type TmplAstBoundText,
	TmplAstRecursiveVisitor,
	type TmplAstText,
	type TmplAstTextAttribute,
	tmplAstVisitAll,
} from "@angular/compiler";
import { listFiles, readText } from "./testing/files";
import { TEXT } from "./text";
import { type Message, plainText } from "./ui/message/message-parts";

type AnyFunction = (...values: never[]) => Message;
/** For each function in the texts, the values of an example. */
type Samples<T> = {
	readonly [K in keyof T]?: T[K] extends AnyFunction
		? Parameters<T[K]>
		: T[K] extends string | readonly string[]
			? never
			: Samples<T[K]>;
};

/** The longest names and numbers that are usual. */
const SAMPLES: Samples<typeof TEXT> = {
	titles: { page: ["leaderboard"] },
	common: { waitingFor: ["Ada"] },
	lobbyErrors: { missing: ["K7QM2P"] },
	name: { tooLong: [20] },
	lobby: {
		players: [3, 4, 2],
		turnTime: [60],
		withoutHints: [TEXT.lobby.turnTime(120)],
		hiddenCounts: [TEXT.lobby.withoutHints(TEXT.lobby.turnTime(120))],
		removeBot: ["Ada"],
	},
	game: { tileWord: [2] },
	table: {
		insertBetween: ["orange 12", "orange 13"],
		splitBetween: ["orange 12", "orange 13"],
		worth: [30],
	},
	actions: { firstMeld: [24, 30], toFix: [3] },
	problems: { firstMeldLow: [30] },
	hints: {
		run: ["orange 6, joker, 8, 9, 10", 40],
		group: ["red 8, blue 8, black 8, orange 8", 32],
		addToRun: ["orange 13", "orange"],
		addToOneRun: ["orange 13", "orange", 10, 12],
		addToGroup: ["orange 13", 13],
	},
	news: {
		played: ["Ada", 3],
		drew: ["Ada"],
		passed: ["Ada"],
		timedOut: ["Ada"],
		moving: ["Ada"],
	},
	spoken: {
		tile: ["red", 7],
		hiddenTiles: [14],
		rack: [14],
		player: ["Ada", 14, false, true],
		run: [2, "red", 7, 9],
		group: [2, "red 7, blue 7, black 7"],
		invalid: [2, "red 7, blue 8"],
		problem: [2, TEXT.problems.runColors],
		placeInMeld: [2, 3],
		droppedInNewMeld: [2],
		droppedInMeld: [2, 3],
		shortPart: [2, "red 7, red 8"],
		pickedUp: ["red 7"],
		turnOf: ["Ada"],
		wins: ["Ada"],
		played: ["Ada", "red 7, red 8, red 9"],
		drew: ["Ada", "a tile"],
		passed: ["Ada"],
		timedOut: ["Ada"],
	},
	result: { wins: ["Ada"], playedAll: ["Ada"] },
	leaderboard: { won: [12, 20] },
	settings: { nameChanged: ["Ada"] },
	how: { place: [1, 5] },
};

/** Every text with its path. A function gives its example. */
function allTexts(value: unknown, sample: unknown, path: string): { path: string; text: string }[] {
	if (typeof value === "string") {
		return [{ path, text: value }];
	}
	if (typeof value === "function") {
		if (!Array.isArray(sample)) {
			throw new Error(`${path} has no example in SAMPLES.`);
		}
		const make = value as (...values: unknown[]) => Message;
		return [{ path, text: plainText(make(...sample)) }];
	}
	const samples = (sample ?? {}) as Record<string, unknown>;
	return Object.entries(value as object).flatMap(([key, one]) =>
		allTexts(one, samples[key], path === "" ? key : `${path}.${key}`),
	);
}

/** Names of people, of the game and of keys keep their capital. */
const NAMES = /\b(?:Rummi Q|Ada|K7QM2P|Arrow|Space|Shift|Enter|Escape|Esc)\b/g;
/** Said in every other app, and nobody needs it. */
const FILLERS = /\b(?:please|sorry|oops|successfully|invalid|error|failed|click|unable)\b/i;
const MAX_LENGTH = 60;

describe("the texts", () => {
	const texts = allTexts(TEXT, SAMPLES, "");
	const breaking = (breaks: (text: string) => boolean) =>
		texts.filter(({ text }) => breaks(text)).map(({ path, text }) => `${path}: ${text}`);

	it("are all here", () => {
		expect(texts.length).toBeGreaterThan(150);
		expect(breaking((text) => text.trim() !== text || text === "")).toEqual([]);
	});

	it("have no exclamation mark, except the one of the winner", () => {
		expect(breaking((text) => text.includes("!"))).toEqual(["result.youWin: You win!"]);
	});

	it("are short", () => {
		expect(breaking((text) => text.length > MAX_LENGTH)).toEqual([]);
	});

	it("are in sentence case", () => {
		const isTitle = (text: string) => /[^.?!:·] [A-Z][a-z]/.test(text.replace(NAMES, "x"));
		expect(breaking(isTitle)).toEqual([]);
	});

	it("are plain", () => {
		expect(breaking((text) => FILLERS.test(text))).toEqual([]);
		expect(breaking((text) => text.includes("..."))).toEqual([]);
	});

	it("say in every error what is wrong or what to do, as a sentence", () => {
		const groups = ["errors", "lobbyErrors", "name", "problems"];
		const errors = texts.filter(({ path }) => groups.includes(path.split(".")[0]));
		expect(errors.length).toBeGreaterThan(20);
		expect(errors.filter(({ text }) => !/^[A-Z].*\.$/.test(text))).toEqual([]);
	});
});

/** The attributes and inputs that are shown or read out. */
const SHOWN = [
	"aria-label",
	"aria-description",
	"aria-roledescription",
	"aria-valuetext",
	"title",
	"alt",
	"placeholder",
	"label",
	"heading",
	"legend",
	"actionLabel",
	"text",
	"message",
];
const LETTERS = /\p{L}{2}/u;

/** Collects the words that are written in a template and don't come from `TEXT`. */
class LiteralFinder extends TmplAstRecursiveVisitor {
	readonly found: string[] = [];

	override visitText(node: TmplAstText): void {
		this.add(node.value);
	}

	override visitBoundText(node: TmplAstBoundText): void {
		this.search(node.value);
	}

	override visitTextAttribute(node: TmplAstTextAttribute): void {
		if (SHOWN.includes(node.name)) {
			this.add(node.value);
		}
	}

	override visitBoundAttribute(node: TmplAstBoundAttribute): void {
		if (SHOWN.includes(node.name)) {
			this.search(node.value);
		}
	}

	private search(value: AST): void {
		const ast = value instanceof ASTWithSource ? value.ast : value;
		if (ast instanceof Interpolation) {
			ast.strings.forEach((text) => this.add(text));
		}
		const add = (text: string) => this.add(text);
		const visitor = new (class extends RecursiveAstVisitor {
			override visitLiteralPrimitive(literal: LiteralPrimitive): void {
				if (typeof literal.value === "string") {
					add(literal.value);
				}
			}
		})();
		visitor.visit(ast);
	}

	private add(text: string): void {
		if (LETTERS.test(text)) {
			this.found.push(text.trim());
		}
	}
}

function literals(template: string, file: string): string[] {
	const { nodes, errors } = parseTemplate(template, file);
	expect(errors ?? []).toEqual([]);
	const finder = new LiteralFinder();
	tmplAstVisitAll(finder, nodes);
	return finder.found;
}

describe("the words on the screen", () => {
	/** Only for developers, and not in a production build. */
	const forDevelopers = /\/dev-tiles-page\/|\/dev\.routes/;

	async function sources(ending: string): Promise<{ file: string; text: string }[]> {
		const files = (await listFiles("src/app")).filter(
			(file) =>
				file.endsWith(ending) &&
				!/\.spec\.ts$|\/testing\//.test(file) &&
				!forDevelopers.test(file),
		);
		return Promise.all(files.map(async (file) => ({ file, text: await readText(file) })));
	}

	it("are never written in a template", async () => {
		const pages = await sources(".html");
		const inline = (await sources(".ts")).flatMap(({ file, text }) =>
			[...text.matchAll(/\btemplate: `([^`]*)`/g)].map((match) => ({ file, text: match[1] })),
		);
		expect(pages.length).toBeGreaterThan(10);
		expect(inline.length).toBeGreaterThan(10);
		const found = [...pages, ...inline].flatMap(({ file, text }) =>
			literals(text, file).map((one) => `${file}: ${one}`),
		);
		expect(found).toEqual([]);
	});

	it("are never written in the code", async () => {
		const found = (await sources(".ts"))
			.filter(({ file }) => file !== "src/app/shared/text.ts")
			.flatMap(({ file, text }) =>
				text
					.split("\n")
					// A sentence, or what is read out or shown at once.
					.filter((line) => /["`][A-Z][a-z']+ [a-z]|\b(?:say|show)\(\[?["`]\w/.test(line))
					// Only developers read comments, thrown errors and the console.
					.filter((line) => !/^\s*(?:\/\/|\/?\*)|Error\(|console\.warn\(|<!--/.test(line))
					.map((line) => `${file}: ${line.trim()}`),
			);
		expect(found).toEqual([]);
	});

	it("are all used", async () => {
		const all = [...(await sources(".html")), ...(await sources(".ts"))]
			.filter(({ file }) => file !== "src/app/shared/text.ts")
			.map(({ text }) => text)
			.join("\n");
		const unused = Object.entries(TEXT).flatMap(([group, texts]) =>
			// Some groups are read by a key, such as `TEXT.actions[action]`.
			typeof texts === "string" || all.includes(`TEXT.${group}[`)
				? []
				: Object.keys(texts)
						.filter((key) => !new RegExp(`\\.${key}\\b`).test(all))
						.map((key) => `${group}.${key}`),
		);
		// `OWN_MESSAGES` passes these on, and they are read by the code of the error.
		expect(unused.filter((path) => !path.startsWith("errors."))).toEqual([]);
	});

	it("are searched in a way that works", () => {
		const template = `
			<p title="A tip" class="big">Hello {{ name }} there</p>
			@if (a) { <b [attr.aria-label]="'Theme: ' + b">{{ c ? 'Yes' : d }}</b> } @else { Last }
			<i [class.x]="'not shown'">{{ e }} · {{ f }}</i>
		`;
		expect(literals(template, "a.html").sort()).toEqual(
			["A tip", "Hello", "there", "Theme:", "Yes", "Last"].sort(),
		);
	});
});
