import { listFiles, readText } from "./files";

interface Manifest {
	readonly icons: readonly {
		readonly src: string;
		readonly sizes: string;
		readonly type: string;
		readonly purpose: string;
	}[];
	readonly [field: string]: unknown;
}

describe("the installed app", () => {
	const manifest = async () =>
		JSON.parse(await readText("public/manifest.webmanifest")) as Manifest;

	it("has a name and opens in its own window", async () => {
		expect(await manifest()).toMatchObject({
			id: "/",
			name: "Rummi Q",
			short_name: "Rummi Q",
			start_url: "/",
			scope: "/",
			display: "standalone",
		});
	});

	it("has the colour of the page", async () => {
		const background = /--bg: (#\w{6});/.exec(await readText("src/styles/_tokens.css"))?.[1];
		expect(background).toBeDefined();
		const { theme_color, background_color } = await manifest();
		const lower = (colour: unknown) => String(colour).toLowerCase();
		expect([theme_color, background_color].map(lower)).toEqual(
			[background, background].map(lower),
		);
	});

	it("has icons that exist, also one that can be cut to a shape", async () => {
		const { icons } = await manifest();
		const files = await listFiles("public");
		for (const { src, sizes, type } of icons) {
			expect(files).toContain(`public${src}`);
			expect([sizes, type]).toEqual(["any", "image/svg+xml"]);
			expect(await readText(`public${src}`)).toMatch(
				/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/,
			);
		}
		expect(icons.map(({ purpose }) => purpose).sort()).toEqual(["any", "maskable"]);
	});

	it("is linked from the page, which uses the whole screen", async () => {
		const html = new DOMParser().parseFromString(await readText("src/index.html"), "text/html");
		const meta = (name: string) =>
			html.querySelector(`meta[name="${name}"]`)?.getAttribute("content");
		expect(html.querySelector('link[rel="manifest"]')?.getAttribute("href")).toBe(
			"manifest.webmanifest",
		);
		expect(meta("viewport")).toContain("viewport-fit=cover");
		expect(meta("viewport")).not.toMatch(/user-scalable|maximum-scale/);
		expect(meta("apple-mobile-web-app-capable")).toBe("yes");
		expect(meta("apple-mobile-web-app-title")).toBe("Rummi Q");
		expect(meta("apple-mobile-web-app-status-bar-style")).toBe("default");
		expect(meta("mobile-web-app-capable")).toBe("yes");
	});
});
