import { listFiles, readText } from "../shared/testing/files";

const CHOICE = "src/app/shared/ui/choice/choice.ts";

/** The browser's own controls that look foreign here, also when the type is bound. */
const RADIO = /\btype\]?="'?radio\b/;
const FOREIGN = /\btype\]?="'?checkbox\b|<select\b/;

describe("the controls", () => {
	it("are our own: a native radio is only inside rq-choice, where it isn't seen", async () => {
		const files = (await listFiles("src")).filter(
			(file) => /\.(ts|html)$/.test(file) && !/\.spec\.ts$|\/testing\//.test(file),
		);
		expect(files.length).toBeGreaterThan(100);
		const radios: string[] = [];
		const foreign: string[] = [];
		for (const file of files) {
			const text = await readText(file);
			if (RADIO.test(text)) {
				radios.push(file);
			}
			if (FOREIGN.test(text)) {
				foreign.push(file);
			}
		}
		expect(radios).toEqual([CHOICE]);
		expect(foreign).toEqual([]);
	});

	it("are in the design as they are", async () => {
		const design = await readText("docs/DESIGN.md");
		expect(design).toContain("segmented control");
		expect(design).not.toMatch(/radio button/i);
	});

	it("are searched with patterns that work", () => {
		expect('<input type="radio" />').toMatch(RADIO);
		expect(`<input [type]="'radio'" />`).toMatch(RADIO);
		expect('<input type="checkbox" />').toMatch(FOREIGN);
		expect("<select>").toMatch(FOREIGN);
		expect('<input type="text" />').not.toMatch(FOREIGN);
	});
});
