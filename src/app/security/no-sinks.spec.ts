import { listFiles, readText } from "../shared/testing/files";

// Written so that no pattern matches itself: this file is scanned too.
/** What can turn a text into elements or code. */
const SINKS = [
	/inner[H]TML/,
	/outer[H]TML/,
	/insertAdjacent[H]TML/,
	/bypassSecurity[T]rust/,
	/\beva[l]\(/,
	/new [F]unction\b/,
	/document\.[w]rite/,
];
/** What can lead to an address from outside. The router with fixed paths can't. */
const NAVIGATION = [
	/navigateBy[U]rl/,
	/window\.[o]pen\b/,
	/\blocation\.([a]ssign|[r]eplace)\b/,
	/\blocation(\.[h]ref)?\s*=(?!=)/,
];
/** Loads the fixed address `/`. */
const RELOAD_FILE = "src/app/shared/settings/forget-device.ts";

/** Every match as `file:line`. */
function find(path: string, text: string, patterns: readonly RegExp[]): string[] {
	return text
		.split("\n")
		.flatMap((line, index) =>
			patterns.some((pattern) => pattern.test(line)) ? [`${path}:${index + 1}`] : [],
		);
}

describe("the source", () => {
	async function scan(
		patterns: readonly RegExp[],
		included: (path: string) => boolean = () => true,
	): Promise<string[]> {
		const files = [...(await listFiles("src")), ...(await listFiles("public"))].filter(
			included,
		);
		expect(files.length).toBeGreaterThan(100);
		const found = await Promise.all(
			files.map(async (path) => find(path, await readText(path), patterns)),
		);
		return found.flat();
	}

	it("never makes elements or code from a text", async () => {
		expect(await scan(SINKS)).toEqual([]);
	});

	it("never goes to an address that isn't fixed", async () => {
		const inApp = (path: string) => !path.endsWith(".spec.ts") && path !== RELOAD_FILE;
		expect(await scan(NAVIGATION, inApp)).toEqual([]);
	});

	it("is searched with patterns that work", () => {
		const html = "HTML";
		const sinks = [
			`a.inner${html} = b`,
			`<p [outer${html}]="b">`,
			`a.insertAdjacent${html}("beforeend", b)`,
			`a.${"bypass"}SecurityTrustUrl(b)`,
			`${"eval"}(b)`,
			`new ${"Function"}("a", b)`,
			`document.${"write"}ln(b)`,
		];
		expect(find("a.ts", sinks.join("\n"), SINKS)).toEqual(sinks.map((_, i) => `a.ts:${i + 1}`));
		SINKS.forEach((pattern, index) => expect(sinks[index]).toMatch(pattern));
		const moves = [
			"router.navigateByUrl(a)",
			"window.open(a)",
			"location.assign(a)",
			"document.location.replace(a)",
			"location.href = a",
			"window.location = a",
		];
		expect(find("a.ts", moves.join("\n"), NAVIGATION).length).toBe(moves.length);
		expect(find("a.ts", "if (location.href === a) {}", NAVIGATION)).toEqual([]);
	});
});
