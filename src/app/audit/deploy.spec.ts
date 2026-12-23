import { readText } from "../shared/testing/files";

/** The blocks under a top-level key of a YAML file with two-space indentation, by their names. */
function blocks(yaml: string, section: string): Map<string, string> {
	const body = yaml.split(new RegExp(`^${section}:\\n`, "m"))[1]?.split(/^\S/m)[0] ?? "";
	const parts = body.split(/^ {2}([\w-]+):\n/m).slice(1);
	const found = new Map<string, string>();
	for (let at = 0; at < parts.length; at += 2) {
		found.set(parts[at], parts[at + 1]);
	}
	return found;
}

describe("the deployment", () => {
	describe("YAML files", () => {
		it.each(["compose.yaml", ".github/workflows/ci.yml", ".github/dependabot.yml"])(
			"%s has content and no tabs",
			async (file) => {
				const text = await readText(file);
				expect(text.trim()).not.toBe("");
				expect(text).not.toContain("\t");
			},
		);

		it("has both jobs in the workflow", async () => {
			const jobs = blocks(await readText(".github/workflows/ci.yml"), "jobs");
			expect([...jobs.keys()]).toEqual(["test", "docker"]);
			for (const job of jobs.values()) {
				expect(job).toMatch(/^ {4}timeout-minutes: \d+$/m);
			}
			expect(jobs.get("docker")).toContain("push: false");
		});

		it("updates npm, the actions and the images", async () => {
			const text = await readText(".github/dependabot.yml");
			const found = [...text.matchAll(/package-ecosystem: (\S+)/g)].map((match) => match[1]);
			expect(found).toEqual(["npm", "github-actions", "docker"]);
		});
	});

	describe("compose.yaml", () => {
		let services: Map<string, string>;

		beforeAll(async () => {
			services = blocks(await readText("compose.yaml"), "services");
		});

		it("has the three services", () => {
			expect([...services.keys()]).toEqual(["redis", "server", "client"]);
		});

		it("publishes only the client", () => {
			const open = [...services].filter(([, text]) => /^ {4}ports:/m.test(text));
			expect(open.map(([name]) => name)).toEqual(["client"]);
			expect(services.get("client")).toContain('ports: ["8080:8080"]');
		});

		it.each(["redis", "server", "client"])("limits what %s can do", (name) => {
			const lines = services.get(name)?.split("\n") ?? [];
			for (const line of [
				"read_only: true",
				"tmpfs:",
				"cap_drop: [ALL]",
				'security_opt: ["no-new-privileges:true"]',
				"restart: unless-stopped",
				"networks: [game]",
			]) {
				expect(lines).toContain(`    ${line}`);
			}
			expect(services.get(name)).toMatch(/^ {4}mem_limit: \d+m$/m);
		});
	});

	describe("the nginx template", () => {
		let template: string;
		let headers: Map<string, string>;

		beforeAll(async () => {
			template = await readText("docker/nginx.conf.template");
			headers = new Map(
				[...template.matchAll(/^\tadd_header (\S+) "([^"]*)" always;$/gm)].map(
					([, name, value]) => [name, value],
				),
			);
		});

		it("sends the same content policy as index.html", async () => {
			const page = new DOMParser().parseFromString(
				await readText("src/index.html"),
				"text/html",
			);
			const policy = page
				.querySelector('meta[http-equiv="Content-Security-Policy"]')
				?.getAttribute("content");
			expect(policy).toBeTruthy();
			expect(headers.get("Content-Security-Policy")).toBe(policy);
		});

		it("sends the other security headers", () => {
			expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
			expect(headers.get("Referrer-Policy")).toBe("no-referrer");
			expect(headers.get("X-Frame-Options")).toBe("DENY");
			expect(headers.get("Permissions-Policy")).toBe(
				"camera=(), microphone=(), geolocation=()",
			);
			// Not named, so our own pages may open the share sheet for an invite.
			expect(headers.get("Permissions-Policy")).not.toContain("web-share");
		});

		it("sends every header with every response", () => {
			const lines = template.split("\n").filter((line) => /^\s*add_header\b/.test(line));
			expect(lines).toHaveLength(6);
			for (const line of lines) {
				expect(line).toMatch(/ always;$/);
			}
			// A location with its own header would lose all the others.
			const locations = [
				...template.replace(/\$\{\w+\}/g, "").matchAll(/\blocation [^{]*\{([^}]*)\}/g),
			];
			expect(locations).toHaveLength(4);
			for (const [, body] of locations) {
				expect(body).not.toContain("add_header");
			}
		});

		it("keeps only files with a hash in the name for ever", () => {
			const pattern = /"~(\S+)" "public, max-age=31536000, immutable";/.exec(template)?.[1];
			const hashed = new RegExp(pattern ?? "(?!)");
			expect("/main-2WMU5CPC.js").toMatch(hashed);
			expect("/styles-KKWN2O3Z.css").toMatch(hashed);
			expect("/theme-init.js").not.toMatch(hashed);
			expect("/index.html").not.toMatch(hashed);
		});

		it("has the health check, the deep links and the server", () => {
			expect(template).toContain("location = /healthz {");
			expect(template).toContain("try_files $uri /index.html;");
			expect(template).toContain("proxy_pass http://${API_UPSTREAM};");
			expect(template).toContain("proxy_set_header Upgrade $http_upgrade;");
		});
	});

	it("builds an image with only the built files and no root user", async () => {
		const lines = (await readText("Dockerfile")).split("\n");
		expect(lines).toContain("FROM node:22-alpine AS build");
		expect(lines).toContain("FROM nginxinc/nginx-unprivileged:1.27-alpine");
		expect(lines).toContain("USER 101");
		const copied = lines.filter((line) => line.startsWith("COPY --from="));
		expect(copied).toEqual(["COPY --from=build /src/dist/ng-rummi-q-client/browser /app"]);
	});
});
