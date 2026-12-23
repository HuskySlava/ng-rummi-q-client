import { listFiles, readText } from "../shared/testing/files";

const POLICY =
	"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
	"img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; " +
	"form-action 'none'";

describe("index.html", () => {
	let page: Document;

	beforeAll(async () => {
		page = new DOMParser().parseFromString(await readText("src/index.html"), "text/html");
	});

	it("has the content policy, before anything that loads or runs", () => {
		const policies = page.querySelectorAll('meta[http-equiv="Content-Security-Policy"]');
		expect([...policies].map((one) => one.getAttribute("content"))).toEqual([POLICY]);
		for (const other of page.querySelectorAll("script, link, style, base")) {
			const order = policies[0].compareDocumentPosition(other);
			expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		}
	});

	it("sends no referrer", () => {
		expect(page.querySelector('meta[name="referrer"]')?.getAttribute("content")).toBe(
			"no-referrer",
		);
	});

	it("runs only script files of its own, and the theme before the first paint", async () => {
		const files = await listFiles("public");
		const scripts = [...page.querySelectorAll("script")];
		expect(scripts.map((one) => one.getAttribute("src"))).toEqual(["/theme-init.js"]);
		for (const script of scripts) {
			expect(script.textContent).toBe("");
			expect(files).toContain(`public${script.getAttribute("src")}`);
			expect(script.getAttributeNames()).toEqual(["src"]);
		}
	});

	it("has the place for the nonce of the styles, which nginx fills in", async () => {
		expect(page.querySelector("app-root")?.getAttribute("ngCspNonce")).toBe("__CSP_NONCE__");
		expect(await readText("docker/nginx.conf.template")).toContain(
			'sub_filter "__CSP_NONCE__" "$request_id";',
		);
	});

	it("is shipped without comments and source maps", async () => {
		const served = ["src/index.html", ...(await listFiles("public"))];
		expect(served.length).toBeGreaterThan(4);
		for (const file of served) {
			expect(await readText(file), file).not.toMatch(/<!--|\/\*|(^|\s)\/\//);
		}
		const { projects } = JSON.parse(await readText("angular.json"));
		const [project] = Object.values<{
			architect: { build: { configurations: { production: { sourceMap: unknown } } } };
		}>(projects);
		expect(project.architect.build.configurations.production.sourceMap).toBe(false);
	});

	it("has no inline handler, and the build adds none", async () => {
		const names = [...page.querySelectorAll("*")].flatMap((one) => one.getAttributeNames());
		expect(names.filter((name) => name.startsWith("on"))).toEqual([]);
		// Critical styles would come with an `onload`, which the policy blocks.
		expect(await readText("angular.json")).toContain('"inlineCritical": false');
	});
});
