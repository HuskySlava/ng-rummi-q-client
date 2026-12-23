import { listMarkdown, pathExists, runShell } from "./files";

describe("runShell", () => {
	const SCRIPT = "docker/16-trusted-proxies.envsh";

	it("gives what a script exports, also with several lines", async () => {
		const { status, stderr, exported } = await runShell(SCRIPT, {
			TRUSTED_PROXIES: "192.0.2.1 192.0.2.2",
		});
		expect([status, stderr]).toEqual([0, ""]);
		expect(exported.get("TRUSTED_RANGES")).toBe("192.0.2.1 1;\n192.0.2.2 1;");
		expect(exported.get("TLS_LISTEN")).toBe("");
	});

	it("tells when a script stops the shell, and why", async () => {
		const { status, stderr, exported } = await runShell(SCRIPT, { TRUSTED_PROXIES: "nobody" });
		expect(status).toBe(1);
		expect(stderr).toContain("nobody");
		expect(exported.size).toBe(0);
	});
});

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
