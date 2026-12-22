import { listMarkdown, pathExists } from "./files";

describe("listMarkdown", () => {
	it("lists the documents of the repo, and none of its packages", async () => {
		const files = await listMarkdown();
		expect(files).toEqual(expect.arrayContaining(["CLAUDE.md", "README.md", "docs/RULES.md"]));
		expect(files.filter((file) => !file.endsWith(".md"))).toEqual([]);
		expect(files.filter((file) => /(?:^|\/)(?:node_modules|dist)\//.test(file))).toEqual([]);
	});
});

describe("pathExists", () => {
	it.each(["README.md", "docs", "docs/RULES.md", "src/app/app.ts"])("finds %s", async (path) => {
		expect(await pathExists(path)).toBe(true);
	});

	it.each(["readme.md", "Docs/RULES.md", "docs/rules.md", "docs/NOTHING.md", "README.md/more"])(
		"doesn't find %s",
		async (path) => {
			expect(await pathExists(path)).toBe(false);
		},
	);
});
