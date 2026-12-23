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

const COMPOSE = ["compose.yaml", "compose.prod.yaml", "compose.tls.yaml"];

describe("the deployment", () => {
	describe("YAML files", () => {
		it.each([...COMPOSE, ".github/workflows/ci.yml", ".github/dependabot.yml"])(
			"%s has content and no tabs",
			async (file) => {
				const text = await readText(file);
				expect(text.trim()).not.toBe("");
				expect(text).not.toContain("\t");
			},
		);

		it("updates npm, the actions and the images", async () => {
			const text = await readText(".github/dependabot.yml");
			const found = [...text.matchAll(/package-ecosystem: (\S+)/g)].map((match) => match[1]);
			expect(found).toEqual(["npm", "github-actions", "docker", "docker-compose"]);
		});
	});

	describe("the workflow", () => {
		let text: string;
		let jobs: Map<string, string>;

		beforeAll(async () => {
			text = await readText(".github/workflows/ci.yml");
			jobs = blocks(text, "jobs");
		});

		it("has three jobs, each with a time limit", () => {
			expect([...jobs.keys()]).toEqual(["test", "audit", "docker"]);
			for (const job of jobs.values()) {
				expect(job).toMatch(/^ {4}timeout-minutes: \d+$/m);
			}
		});

		it("runs on every push, for pull requests and once a week", () => {
			const on = text.split(/^on:\n/m)[1].split(/^\S/m)[0];
			expect(on).toMatch(/^ {2}pull_request:\n {2}push:\n {2}schedule:\n/);
			expect(on).toMatch(/- cron: "\d+ \d+ \* \* \d"/);
			// Else the weekly run would stop the one of a push.
			expect(text).toContain("${{ github.event_name }}");
		});

		it("looks for known holes each time, and for the rest only where it was before", () => {
			const audit = jobs.get("audit");
			expect(audit).toContain("- run: npm audit --omit=dev --audit-level=high\n");
			expect(audit).not.toMatch(/^ {4}if:|continue-on-error|\|\|/m);
			for (const name of ["test", "docker"]) {
				expect(jobs.get(name)).toMatch(/^ {4}if: .*'pull_request'.*'refs\/heads\/main'/m);
			}
		});

		it("checks the image that it builds, and publishes nothing", () => {
			const docker = jobs.get("docker");
			expect(docker).toContain("push: false");
			expect(docker).toContain("load: true");
			const tag = /tags: (\S+)/.exec(docker ?? "")?.[1];
			expect(docker).toContain(`run: sh docker/check-image.sh ${tag}\n`);
		});
	});

	describe("compose.yaml", () => {
		let text: string;
		let services: Map<string, string>;

		beforeAll(async () => {
			text = await readText("compose.yaml");
			services = blocks(text, "services");
		});

		it("has the three services", () => {
			expect([...services.keys()]).toEqual(["redis", "server", "client"]);
		});

		it("publishes only the client", () => {
			const open = [...services].filter(([, one]) => /^ {4}ports:/m.test(one));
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
			]) {
				expect(lines).toContain(`    ${line}`);
			}
			expect(services.get(name)).toMatch(/^ {4}mem_limit: \d+m$/m);
		});

		it("keeps Redis away from the client and from the internet", () => {
			const networks = (name: string) =>
				/^ {4}networks: (.*)$/m.exec(services.get(name)!)?.[1];
			expect(networks("redis")).toBe("[data]");
			expect(networks("server")).toBe("[data, game]");
			expect(networks("client")).toBe("[game]");
			expect(blocks(text, "networks").get("data")).toContain("internal: true");
		});

		it("pins Redis", () => {
			expect(services.get("redis")).toMatch(
				/^ {4}image: redis:\d+\.\d+\.\d+-alpine\d+\.\d+$/m,
			);
		});
	});

	describe("compose.prod.yaml", () => {
		let text: string;
		let services: Map<string, string>;

		beforeAll(async () => {
			text = await readText("compose.prod.yaml");
			services = blocks(text, "services");
		});

		it("restarts all three services, and limits their logs", () => {
			expect([...services.keys()]).toEqual(["redis", "server", "client"]);
			for (const service of services.values()) {
				expect(service).toMatch(/^ {4}restart: unless-stopped$/m);
				expect(service).toMatch(/^ {4}logging: [&*]logging$/m);
			}
			expect(services.get("redis")).toMatch(/max-size: \d+m\n {8}max-file: "\d+"/);
		});

		it("opens the client only to the VPS itself, in place of the open port", () => {
			expect(text.match(/^ {4}ports:.*$/gm)).toEqual([
				'    ports: !override ["127.0.0.1:8080:8080"]',
			]);
			expect(services.get("client")).toContain("ports: !override");
		});

		it("doesn't start without the domain and the trusted proxies", () => {
			expect(services.get("server")).toMatch(
				/RQ_ALLOWED_ORIGINS: https:\/\/\$\{RQ_DOMAIN:\?[^}]+\}/,
			);
			expect(services.get("client")).toMatch(
				/TRUSTED_PROXIES: \$\{TRUSTED_PROXIES:\?[^}]+\}/,
			);
		});

		it("says where the ranges are, and names only the gateway of its own network", () => {
			expect(text).toContain("https://www.cloudflare.com/ips/");
			const addresses = text.match(/\d+\.\d+\.\d+\.\d+(\/\d+)?/g) ?? [];
			expect(new Set(addresses)).toEqual(
				new Set(["127.0.0.1", "172.30.58.1", "172.30.58.0/24"]),
			);
		});

		it("lets Redis remove only what has an end date", () => {
			expect(services.get("redis")).toContain('"--maxmemory-policy", "volatile-lru"');
		});
	});

	it("compose.tls.yaml opens only port 443, over IPv4, with a certificate it can't change", async () => {
		const services = blocks(await readText("compose.tls.yaml"), "services");
		expect([...services.keys()]).toEqual(["client"]);
		const client = services.get("client");
		expect(client).toContain('ports: !override ["0.0.0.0:443:8443"]');
		const folder = /TLS_DIR: (\S+)/.exec(client ?? "")?.[1];
		expect(client).toMatch(/- \$\{TLS_CERT_DIR:\?[^}]+\}:/);
		expect(client).toContain(`:${folder}:ro`);
	});

	it("keeps secrets out of the files, the repo and the image", async () => {
		for (const file of COMPOSE) {
			expect(await readText(file)).not.toMatch(/passw|secret|token:|api_key|BEGIN /i);
		}
		const lines = async (file: string) => (await readText(file)).split("\n");
		expect(await lines(".gitignore")).toEqual(
			expect.arrayContaining([".env", "*.pem", "*.key"]),
		);
		expect(await lines(".dockerignore")).toEqual(
			expect.arrayContaining([".env", "**/*.pem", "**/*.key"]),
		);
	});

	it("builds an image with only the built files, pinned bases and no root user", async () => {
		const text = await readText("Dockerfile");
		const lines = text.split("\n");
		expect(text.match(/^FROM .*$/gm)).toEqual([
			expect.stringMatching(/^FROM node:22\.\d+\.\d+-alpine\d+\.\d+ AS build$/),
			expect.stringMatching(
				/^FROM nginxinc\/nginx-unprivileged:\d+\.\d+\.\d+-alpine\d+\.\d+$/,
			),
		]);
		expect(lines).toContain("USER 101");
		expect(lines).toContain('ENV API_UPSTREAM=server:3000 TRUSTED_PROXIES="" TLS_DIR=""');
		// The entrypoint skips a script that isn't executable.
		expect(lines).toContain(
			"COPY --chmod=755 docker/16-trusted-proxies.envsh /docker-entrypoint.d/",
		);
		const copied = lines.filter((line) => line.startsWith("COPY --from="));
		expect(copied).toEqual(["COPY --from=build /src/dist/ng-rummi-q-client/browser /app"]);
	});
});
