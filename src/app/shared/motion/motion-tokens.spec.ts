import { readText } from "../testing/files";
import { EASE, EASE_SPRING, SHAKE_MS, SHAKE_TIMES, T_BASE, T_FAST, T_SLOW } from "./motion-tokens";

describe("motion tokens", () => {
	it.each([
		["--t-fast", `${T_FAST}ms`],
		["--t-base", `${T_BASE}ms`],
		["--t-slow", `${T_SLOW}ms`],
		["--ease", EASE],
		["--ease-spring", EASE_SPRING],
	])("have the same %s as the styles", async (name, value) => {
		expect(await readText("src/styles/_tokens.css")).toContain(`\t${name}: ${value};`);
	});

	it("shake as the design doc says", async () => {
		expect(SHAKE_TIMES).toBe(3);
		expect(await readText("docs/DESIGN.md")).toContain(`shakes 6 px, three times, in ${SHAKE_MS} ms`);
	});
});

describe("the motion styles", () => {
	it("change screens with a rise, and only fade with reduced motion", async () => {
		const css = await readText("src/styles/_motion.css");
		expect(css).toMatch(/@keyframes rq-screen-in \{[^@]*translateY\(var\(--space-12\)\)/);
		expect(css).toMatch(/::view-transition \{[^}]*pointer-events: none;/);
		const media = css.split("@media (prefers-reduced-motion: reduce)")[1];
		expect(media).toMatch(/^[^@]*animation-duration: var\(--t-fade\);[^@]*rq-screen-fade-in;/);
		expect(css).toMatch(
			/:root\[data-motion="reduced"\]::view-transition-new\(root\) \{\s*animation-name: rq-screen-fade-in;/,
		);
	});

	it("follow the app's own setting wherever they follow the system", async () => {
		for (const file of [
			"src/styles/_base.css",
			"src/styles/_controls.css",
			"src/styles/_drag.css",
			"src/app/pages/game-page/game-over/game-over.css",
			"src/app/pages/game-page/game-table/game-table.css",
			"src/app/pages/leaderboard-page/leaderboard-page.css",
			"src/app/pages/lobby-page/seat-card/seat-card.css",
			"src/app/pages/welcome-page/tile-drift/tile-drift.css",
		]) {
			expect(await readText(file), file).toContain('[data-motion="reduced"]');
		}
	});
});
