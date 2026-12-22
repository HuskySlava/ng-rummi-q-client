import { SHORTCUTS } from "../pages/game-page/shortcuts.service";
import { listFiles, readText } from "../shared/testing/files";

/** The keys in the first column of the table under "Keyboard shortcuts". */
function shortcutKeys(markdown: string): string[] {
	const section = markdown.split(/^## Keyboard shortcuts$/m)[1]?.split(/^## /m)[0] ?? "";
	return [...section.matchAll(/^\| *`([^`]+)` *\|/gm)].map((match) => match[1]);
}

/** The names in the headings of the third level, such as "### `Tile`". */
function headings(markdown: string): string[] {
	return [...markdown.matchAll(/^### `(\w+)`$/gm)].map((match) => match[1]);
}

/** Every exported class. */
function exportedClasses(code: string): string[] {
	return [...code.matchAll(/^export (?:default |abstract )*class (\w+)/gm)].map(
		(match) => match[1],
	);
}

/** Every exported class that is a component, a directive or a service. */
function decoratedClasses(code: string): string[] {
	const pattern =
		/^@(?:Component|Directive|Injectable)\([\s\S]*?^export (?:default |abstract )*class (\w+)/gm;
	return [...code.matchAll(pattern)].map((match) => match[1]);
}

describe("the names in the documents", () => {
	it("has every shortcut of the game in the README, and no other", async () => {
		const keys = shortcutKeys(await readText("README.md"));
		expect([...keys].sort()).toEqual(SHORTCUTS.map((one) => one.keyLabel).sort());
	});

	describe("docs/COMPONENTS.md", () => {
		let named: string[];
		let code: string[];

		beforeAll(async () => {
			named = headings(await readText("docs/COMPONENTS.md"));
			const files = (await listFiles("src/app/shared")).filter((file) =>
				/(?<!\.spec)\.ts$/.test(file),
			);
			code = await Promise.all(files.map(readText));
		});

		it("names only classes that exist, each of them once", () => {
			const classes = code.flatMap(exportedClasses);
			expect(named.filter((name) => !classes.includes(name))).toEqual([]);
			expect(named.filter((name, index) => named.indexOf(name) !== index)).toEqual([]);
		});

		it("names every shared component, directive and service", () => {
			const classes = code.flatMap(decoratedClasses);
			expect(classes.length).toBeGreaterThan(30);
			expect(classes.filter((name) => !named.includes(name))).toEqual([]);
		});
	});

	it("are found with patterns that work", () => {
		const readme = [
			"## Before",
			"| `A` | No |",
			"## Keyboard shortcuts",
			"| Key | Does |",
			"|---|---|",
			"| `D` | Draw |",
			"| Not a key | No |",
			"| `Esc` | Clear |",
			"## After",
			"| `B` | No |",
		].join("\n");
		expect(shortcutKeys(readme)).toEqual(["D", "Esc"]);
		expect(shortcutKeys("| `D` | Draw |")).toEqual([]);

		expect(headings("### `Tile`\n### Tile\n## `Icon`\ntext ### `Logo`\n")).toEqual(["Tile"]);

		const code = [
			'@Injectable({ providedIn: "root" })',
			"export abstract class A {}",
			"@Component({",
			'\tselector: "rq-b",',
			"})",
			"export class B<T> {}",
			"export class C {}",
			"class Hidden {}",
		].join("\n");
		expect(exportedClasses(code)).toEqual(["A", "B", "C"]);
		expect(decoratedClasses(code)).toEqual(["A", "B"]);
	});
});
