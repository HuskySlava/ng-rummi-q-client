import { readText } from "./files";

// Anchored to whole lines: the intro of the document mentions the comment inside a sentence.
const EXAMPLE = /^<!-- example: (\w+) -->\r?\n```json\r?\n([\s\S]*?)\r?\n```/gm;

/** For specs only: the JSON examples in `docs/PROTOCOL.md`, parsed, by name. */
export async function protocolExamples(): Promise<Record<string, unknown>> {
	const text = await readText("docs/PROTOCOL.md");
	const examples: Record<string, unknown> = {};
	for (const [, name, json] of text.matchAll(EXAMPLE)) {
		if (Object.hasOwn(examples, name)) {
			throw new Error(`Protocol example "${name}" is there twice.`);
		}
		try {
			examples[name] = JSON.parse(json) as unknown;
		} catch (error) {
			throw new Error(`Protocol example "${name}" is not valid JSON: ${String(error)}`);
		}
	}
	return examples;
}
