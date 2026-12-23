import { readText, runShell } from "../shared/testing/files";
import { protocolExamples } from "../shared/testing/protocol-examples";

const SCRIPT = "docker/16-trusted-proxies.envsh";
const NAMES = ["API_UPSTREAM", "REAL_IP_RANGES", "TLS_LISTEN", "TRUSTED_RANGES"];
const POLICY =
	"default-src 'self'; script-src 'self'; style-src 'self' 'nonce-$request_id'; " +
	"img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; " +
	"form-action 'none'; frame-ancestors 'none'";

/** One directive, and what is in its braces if it has some. */
interface Directive {
	readonly text: string;
	readonly inside: readonly Directive[];
}

/** Reads a config of nginx: directives end with `;` or have braces, and quotes hide both. */
function parse(config: string): Directive[] {
	const tokens = config.match(/#[^\n]*|"(?:\\.|[^"\\])*"|[^\s;{}"#]+|[;{}]/g) ?? [];
	let at = 0;
	const block = (): Directive[] => {
		const found: Directive[] = [];
		let words: string[] = [];
		while (at < tokens.length) {
			const token = tokens[at++];
			if (token.startsWith("#")) {
				continue;
			}
			if (token === "}") {
				break;
			}
			if (token === ";" || token === "{") {
				found.push({ text: words.join(" "), inside: token === "{" ? block() : [] });
				words = [];
			} else {
				words.push(token);
			}
		}
		return found;
	};
	return block();
}

const texts = (all: readonly Directive[]) => all.map((one) => one.text);

/** What is in the braces after this text. */
function inside(all: readonly Directive[], text: string): readonly Directive[] {
	const found = all.filter((one) => one.text === text);
	expect(found.length, text).toBe(1);
	return found[0].inside;
}

/** The value of a `map` with patterns, of which the first that matches counts. */
function lookUp(map: readonly Directive[], key: string): string | undefined {
	const rows = map.map(({ text }) => /^("[^"]*"|\S+) (.*)$/.exec(text)?.slice(1) ?? []);
	const bare = (text = "") => text.replace(/^"|"$/g, "");
	const hit = rows.find(
		([pattern]) =>
			bare(pattern).startsWith("~") && new RegExp(bare(pattern).slice(1)).test(key),
	);
	return bare((hit ?? rows.find(([pattern]) => pattern === "default"))?.[1]);
}

describe("the nginx template", () => {
	let template: string;
	let empty: Directive[];
	let server: readonly Directive[];
	let api: readonly Directive[];

	/** The config as the image makes it, with the real script. */
	async function render(env: Record<string, string>): Promise<Directive[]> {
		const { status, exported } = await runShell(SCRIPT, {
			API_UPSTREAM: "server:3000",
			...env,
		});
		expect(status).toBe(0);
		const config = NAMES.reduce(
			(text, name) => text.replaceAll(`\${${name}}`, () => exported.get(name) ?? "?"),
			template,
		);
		expect(config).not.toMatch(/\$\{/);
		return parse(config);
	}

	beforeAll(async () => {
		template = await readText("docker/nginx.conf.template");
		empty = await render({});
		server = inside(empty, "server");
		api = inside(server, "location /api/");
	});

	it("names only variables that the image fills in", async () => {
		const used = [...template.matchAll(/\$\{(\w+)\}/g)].map((match) => match[1]);
		expect([...used].sort()).toEqual(NAMES);
		const filter = /NGINX_ENVSUBST_FILTER='([^']*)'/.exec(await readText("Dockerfile"))?.[1];
		expect(filter).toBe(`^(${NAMES.join("|")})$`);
	});

	describe("the trusted proxies", () => {
		const GEO = "geo $realip_remote_addr $from_trusted_proxy";
		const realIp = (config: Directive[]) =>
			texts(config).filter((text) => text.startsWith("set_real_ip_from"));

		it("are nobody with an empty list", () => {
			expect(realIp(empty)).toEqual([]);
			expect(texts(inside(empty, GEO))).toEqual(["default 0"]);
			expect(texts(empty)).toContain("real_ip_header CF-Connecting-IP");
		});

		it.each([
			["commas", "192.0.2.0/24,198.51.100.7,2001:db8::/32"],
			["commas and spaces", " 192.0.2.0/24, 198.51.100.7,, 2001:db8::/32 "],
			["lines", "192.0.2.0/24\r\n198.51.100.7\n\t2001:db8::/32\n"],
		])("are the ranges of a list with %s", async (_, list) => {
			const config = await render({ TRUSTED_PROXIES: list });
			expect(realIp(config)).toEqual([
				"set_real_ip_from 192.0.2.0/24",
				"set_real_ip_from 198.51.100.7",
				"set_real_ip_from 2001:db8::/32",
			]);
			expect(texts(inside(config, GEO))).toEqual([
				"default 0",
				"192.0.2.0/24 1",
				"198.51.100.7 1",
				"2001:db8::/32 1",
			]);
		});

		it.each([
			"::1",
			"2001:db8:1:2:3:4:5:6/128",
			"fe80::1:2/64",
			"10.0.0.0/8",
			"255.255.255.255/32",
		])("can be %s", async (range) => {
			expect(realIp(await render({ TRUSTED_PROXIES: range }))).toEqual([
				`set_real_ip_from ${range}`,
			]);
		});

		it.each([
			"0.0.0.0/0",
			"::/0",
			"192.0.2.0/00",
			"192.0.2.0/33",
			"192.0.2.0/24/8",
			"2001:db8::/129",
			"192.0.2.256",
			"192.0.2",
			"1::2::3",
			":::",
			"12345::",
			"proxy.example",
			"unix:",
			"*",
			"192.0.2.1;",
			"192.0.2.1;}",
			"$(id)",
			"`id`",
			"192.0.2.1, all",
		])("can't be %s: the container doesn't start", async (list) => {
			const { status, stderr, exported } = await runShell(SCRIPT, { TRUSTED_PROXIES: list });
			expect(status).toBe(1);
			expect(stderr).toMatch(/^16-trusted-proxies: [^\n]+\n$/);
			expect(exported.size).toBe(0);
		});

		it("gives the server one address, and never what the browser sent", () => {
			const sent = texts(api).filter((text) => text.startsWith("proxy_set_header X-"));
			expect(sent).toEqual([
				"proxy_set_header X-Forwarded-For $remote_addr",
				"proxy_set_header X-Forwarded-Proto $forwarded_proto",
			]);
			expect(template).not.toContain("proxy_add_x_forwarded_for");
			expect(template).not.toContain("http_x_forwarded_for");
		});

		it("believes https only from them", () => {
			const map = 'map "$from_trusted_proxy:$http_x_forwarded_proto" $forwarded_proto';
			expect(texts(inside(empty, map))).toEqual(["default $scheme", '"1:https" https']);
			expect(texts(inside(empty, "map $forwarded_proto $hsts"))).toEqual([
				'default ""',
				'https "max-age=31536000"',
			]);
		});
	});

	describe("TLS", () => {
		it("is off without a folder", () => {
			expect(texts(server).filter((text) => /^listen|^ssl/.test(text))).toEqual([
				"listen 8080",
			]);
		});

		it.each(["/no/such/folder", "relative", "/tmp;}", "/tmp/$(id)"])(
			"stops the start with the folder %s",
			async (TLS_DIR) => {
				const { status, stderr } = await runShell(SCRIPT, { TLS_DIR });
				expect(status).toBe(1);
				expect(stderr).toMatch(/^16-trusted-proxies: [^\n]+\n$/);
			},
		);

		it("allows only new versions", async () => {
			expect(await readText(SCRIPT)).toContain("ssl_protocols TLSv1.2 TLSv1.3;");
		});
	});

	describe("the headers", () => {
		const headers = () =>
			new Map(
				texts(server).flatMap((text) => {
					const match = /^add_header (\S+) (.*) always$/.exec(text);
					return match ? [[match[1], match[2].replace(/^"|"$/g, "")] as const] : [];
				}),
			);

		it("are these, with every response", () => {
			expect([...headers()]).toEqual([
				["Content-Security-Policy", POLICY],
				["X-Content-Type-Options", "nosniff"],
				["Referrer-Policy", "no-referrer"],
				["X-Frame-Options", "DENY"],
				["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
				["Strict-Transport-Security", "$hsts"],
				["Cache-Control", "$cache_control"],
			]);
			// Not named, so our own pages may open the share sheet for an invite.
			expect(headers().get("Permissions-Policy")).not.toContain("web-share");
			// A location with its own header would lose all the others.
			expect(template.match(/^\s*add_header\b/gm)?.length).toBe(headers().size);
		});

		it("come once, also when the server sends them", () => {
			const hidden = texts(api)
				.filter((text) => text.startsWith("proxy_hide_header "))
				.map((text) => text.split(" ")[1]);
			expect(hidden).toEqual([...headers().keys()]);
		});

		it("have the policy of index.html, but stricter", async () => {
			const page = new DOMParser().parseFromString(
				await readText("src/index.html"),
				"text/html",
			);
			const meta = page.querySelector('meta[http-equiv="Content-Security-Policy"]');
			const rules = (policy: string) =>
				policy.split("; ").filter((rule) => !/^(style-src|frame-ancestors) /.test(rule));
			expect(rules(meta?.getAttribute("content") ?? "")).toEqual(rules(POLICY));
			expect(POLICY).not.toContain("unsafe");
		});

		it("have the nonce that the page gets", () => {
			const page = texts(inside(server, "location /"));
			expect(page).toContain('sub_filter "__CSP_NONCE__" "$request_id"');
			expect(page).toContain("sub_filter_once off");
			expect(page).toContain("try_files $uri /index.html");
		});

		it("don't tell the version, and no redirect tells the inner port", () => {
			expect(texts(server)).toContain("server_tokens off");
			expect(texts(server)).toContain("absolute_redirect off");
		});
	});

	describe("the cache", () => {
		const YEAR = "public, max-age=31536000, immutable";

		it.each([
			["200:/main-2WMU5CPC.js", YEAR],
			["206:/main-2WMU5CPC.js", YEAR],
			["304:/styles-KKWN2O3Z.css", YEAR],
			["404:/main-2WMU5CPC.js", "no-store"],
			["429:/main-2WMU5CPC.js", "no-store"],
			["500:/index.html", "no-store"],
			["200:/index.html", "no-cache"],
			["200:/manifest.webmanifest", "no-cache"],
			["200:/theme-init.js", "no-cache"],
			["200:/icons/icon.svg", "no-cache"],
			["200:/api/leaderboard", "no-store"],
			["200:/api/main-2WMU5CPC.js", "no-store"],
			["101:/api/lobbies/K7QM2P/ws", "no-store"],
			["301:/api", "no-store"],
			["404:/api/nothing", "no-store"],
			["200:/healthz", "no-store"],
		])("for %s is %s", (key, expected) => {
			const map = inside(empty, 'map "$status:$uri" $cache_control');
			expect(lookUp(map, key)).toBe(expected);
		});
	});

	describe("the way to the server", () => {
		const allowed = () => {
			const check = api.find((one) => one.text.startsWith("if ($request_uri !~ "));
			expect(check?.inside.map((one) => one.text)).toEqual(["return 404"]);
			return new RegExp(/"(.*)"/.exec(check?.text ?? "")?.[1] ?? "(?!)");
		};

		it("is only for /api/", () => {
			const proxied = server.filter((one) =>
				one.inside.some(({ text }) => text.startsWith("proxy_pass ")),
			);
			expect(texts(proxied)).toEqual(["location /api/"]);
			// Without a path of its own, nginx passes the address on as it came.
			expect(texts(api)).toContain("proxy_pass http://server:3000");
		});

		it("takes every address of the protocol", async () => {
			const { code } = (await protocolExamples())["lobby_created"] as { code: string };
			const paths = [
				...(await readText("docs/PROTOCOL.md")).matchAll(/`(?:GET|POST) (\/api[^`]*)`/g),
			].map((match) => match[1].replace("{code}", code));
			expect(paths.length).toBeGreaterThan(6);
			for (const path of [...paths, "/api/health?a=1&b=%20"]) {
				expect(path).toMatch(allowed());
			}
		});

		it.each([
			"/api/../x",
			"/api/%2e%2e/x",
			"/api/x/%2e%2e/y",
			"/api/x%2fy",
			"/api/x;y",
			"/x/../api/y",
			"//api/x",
			"/apix",
			"http://other.example/api/x",
		])("refuses %s", (path) => {
			expect(path).not.toMatch(allowed());
		});

		it("has limits and timeouts", () => {
			expect(texts(empty)).toContain(
				"limit_conn_zone $binary_remote_addr zone=per_address:10m",
			);
			expect(texts(server)).toEqual(
				expect.arrayContaining([
					"client_header_timeout 10s",
					"client_body_timeout 10s",
					"limit_conn per_address 100",
					"limit_conn_status 429",
				]),
			);
			expect(texts(api)).toEqual(
				expect.arrayContaining([
					"client_max_body_size 16k",
					"proxy_connect_timeout 5s",
					"proxy_read_timeout 75s",
					"proxy_http_version 1.1",
					"proxy_set_header Upgrade $http_upgrade",
					"proxy_set_header Connection $connection_upgrade",
				]),
			);
		});
	});

	it("has the health check of the image", () => {
		expect(texts(inside(server, "location = /healthz"))).toContain('return 200 "ok\\n"');
	});
});
