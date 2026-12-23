import { listFiles, readText } from "./files";
import { protocolExamples } from "./protocol-examples";

async function exampleNames(): Promise<string[]> {
	const text = await readText("docs/PROTOCOL.md");
	return [...text.matchAll(/^<!-- example: (\w+) -->\r?$/gm)].map((match) => match[1]);
}

describe("protocolExamples", () => {
	it("parses every example in the document", async () => {
		const examples = await protocolExamples();
		expect(Object.keys(examples).length).toBe((await exampleNames()).length);
	});

	it("has no name twice", async () => {
		const names = await exampleNames();
		expect(names.length).toBe(new Set(names).size);
	});

	it("has at least 22 examples", async () => {
		const examples = await protocolExamples();
		expect(Object.keys(examples).length).toBeGreaterThanOrEqual(22);
	});
});

describe("listFiles", () => {
	it("lists the docs by their path from the repo root", async () => {
		expect(await listFiles("docs")).toEqual(
			expect.arrayContaining(["docs/DESIGN.md", "docs/PROTOCOL.md", "docs/RULES.md"]),
		);
	});
});
