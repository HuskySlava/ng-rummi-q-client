import { listFiles, readText } from "../shared/testing/files";

const EXPORT =
	/^export (?:default )?(?:(?:abstract|async) )*(function|class|const)\b\*?(?: enum\b)? ?(\w*)/;

/** The index of the line above a declaration and its decorators. */
function lineAbove(lines: readonly string[], declaration: number): number {
	let at = declaration - 1;
	for (;;) {
		if (/^\}\)$/.test(lines[at] ?? "")) {
			// The end of a decorator with several lines: goes up to its start.
			while (at >= 0 && !/^@\w+\(/.test(lines[at])) {
				at--;
			}
			at--;
		} else if (/^@\w+(?:\(.*\))?$/.test(lines[at] ?? "")) {
			at--;
		} else {
			return at;
		}
	}
}

/** Whether a doc comment that says something ends on this line. */
function endsDocComment(lines: readonly string[], end: number): boolean {
	if (!lines[end]?.endsWith("*/")) {
		return false;
	}
	let start = end;
	while (start > 0 && !lines[start].includes("/*")) {
		start--;
	}
	return lines[start].startsWith("/**") && /\w/.test(lines.slice(start, end + 1).join(" "));
}

/** Every export of a function, a class or a const without a doc comment, as `line name`. */
function uncommented(code: string): string[] {
	const lines = code.split(/\r?\n/);
	const found: string[] = [];
	let lastFunction = "";
	lines.forEach((line, index) => {
		const match = EXPORT.exec(line);
		if (!match) {
			return;
		}
		const [, kind, name] = match;
		// The comment of the first signature is for all overloads.
		const overload = kind === "function" && name !== "" && name === lastFunction;
		lastFunction = kind === "function" ? name : "";
		if (!overload && !endsDocComment(lines, lineAbove(lines, index))) {
			found.push(`${index + 1} ${name || "default"}`);
		}
	});
	return found;
}

describe("the doc comments", () => {
	it("are above every exported function, class and const", async () => {
		const files = (await listFiles("src/app")).filter((file) => /(?<!\.spec)\.ts$/.test(file));
		expect(files.length).toBeGreaterThan(100);
		const found: string[] = [];
		for (const file of files) {
			found.push(...uncommented(await readText(file)).map((one) => `${file}:${one}`));
		}
		expect(found).toEqual([]);
	});

	it("are found above decorators and overloads", () => {
		const good = [
			"/** One line. */",
			"export const a = 1;",
			"/**",
			" * More lines.",
			" */",
			"@Component({",
			'\tselector: "app-b",',
			"})",
			"export class B {}",
			"/** One line for the decorator too. */",
			'@Injectable({ providedIn: "root" })',
			"export abstract class C {}",
			"/** For both signatures. */",
			"export function d(one: string): void;",
			"export function d(one: number): void;",
			"/** Later. */",
			"export async function e() {}",
			"/** The default. */",
			"export default class F {}",
			"export type G = string;",
			"const hidden = 1;",
		];
		expect(uncommented(good.join("\n"))).toEqual([]);
	});

	it("are missed when there are none right above", () => {
		const bad = [
			"export const a = 1;",
			"// Not a doc comment.",
			"export function b() {}",
			"/* Not one either. */",
			"export async function c() {}",
			"/** Too far away. */",
			"",
			"export abstract class D {}",
			"@Component({",
			'\tselector: "app-e",',
			"})",
			"export class E {}",
			"/** */",
			"export default function () {}",
		];
		const expected = ["1 a", "3 b", "5 c", "8 D", "12 E", "14 default"];
		expect(uncommented(bad.join("\n"))).toEqual(expected);
	});
});
