import { listMarkdown, pathExists, readText } from "../shared/testing/files";

/** On GitHub this leads from the README to the pages of the workflows, which are not files. */
const ACTIONS = "../../actions/";

/** A document without its code, where a link is only an example. */
function withoutCode(markdown: string): string {
	return markdown
		.replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[`~]*[ \t]*$/gm, "")
		.replace(/(?<!`)(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/g, "");
}

/** Where the links and images of a document go, except to other sites and inside the document. */
function relativeLinks(markdown: string): string[] {
	const text = withoutCode(markdown);
	const inline = text.matchAll(/\]\(\s*(<[^>\n]*>|[^\s)]+)[^)\n]*\)/g);
	const references = text.matchAll(/^ {0,3}\[[^\]\n]+\]:[ \t]*(<[^>\n]*>|\S+)/gm);
	return [...inline, ...references]
		.map(([, target]) => target.replace(/^<|>$/g, ""))
		.filter((target) => !/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(target));
}

/** The path from the repo root that a link in a file means, or `null` when it leaves the repo. */
function resolve(file: string, link: string): string | null {
	const path = file.split("/").slice(0, -1);
	for (const part of decodeURIComponent(link.replace(/[?#].*$/, "")).split("/")) {
		if (part === ".." && path.pop() === undefined) {
			return null;
		}
		if (part !== ".." && part !== "." && part !== "") {
			path.push(part);
		}
	}
	return path.join("/");
}

describe("the links in the documents", () => {
	it("all go to something that exists", async () => {
		const files = await listMarkdown();
		const broken: string[] = [];
		let links = 0;
		for (const file of files) {
			for (const link of relativeLinks(await readText(file))) {
				links++;
				const path = resolve(file, link);
				if (!link.startsWith(ACTIONS) && (path === null || !(await pathExists(path)))) {
					broken.push(`${file}: ${link}`);
				}
			}
		}
		expect(broken).toEqual([]);
		expect(links).toBeGreaterThan(10);
	});

	it("are found in every form, and not in code", () => {
		const markdown = [
			'[a](a.md) and [`b`](docs/b.md#part) and ![c](<c d.svg> "Title")',
			"[![badge](badge.svg)](../page)",
			"[ref]: ./ref.md",
			"[site](https://example.com) [mail](mailto:a@b.c) [part](#part)",
			"`[code](code.md)` and ``[more](`more.md)``",
			"```md",
			"[fenced](fenced.md)",
			"```",
			"[last](last.md?raw=1)",
		].join("\n");
		expect(relativeLinks(markdown)).toEqual([
			"a.md",
			"docs/b.md#part",
			"c d.svg",
			"badge.svg",
			"../page",
			"last.md?raw=1",
			"./ref.md",
		]);
	});

	it("start at the folder of their document", () => {
		expect(resolve("README.md", "docs/a.md#part")).toBe("docs/a.md");
		expect(resolve("docs/a.md", "../b%20c.md?raw=1")).toBe("b c.md");
		expect(resolve("docs/a.md", "./b.md")).toBe("docs/b.md");
		expect(resolve("docs/a.md", "../../b.md")).toBeNull();
	});
});
