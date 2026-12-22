import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter, type Route, TitleStrategy } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { routes } from "../../app.routes";
import { FakeWait } from "../testing/fake-wait";
import { PageTitle } from "./page-title";

@Component({ template: "" })
class Blank {}

/** The same addresses and titles, but nothing to load and nobody to ask. */
function blank({ path, pathMatch, title, children }: Route): Route {
	return children
		? { path, children: children.map(blank) }
		: { path, pathMatch, title, component: Blank };
}

describe("PageTitle", () => {
	let speech: FakeWait;
	let before: string;

	beforeEach(() => {
		before = document.title;
		speech = new FakeWait();
		TestBed.configureTestingModule({
			providers: [
				provideRouter(routes.map(blank)),
				{ provide: TitleStrategy, useExisting: PageTitle },
				speech.provider,
			],
		});
		speech.listen();
	});

	afterEach(() => (document.title = before));

	it.each([
		["/", "Rummi Q"],
		["/lobby/k7qm2p", "Lobby K7QM2P · Rummi Q"],
		["/game/K7QM2P", "Game K7QM2P · Rummi Q"],
		["/leaderboard", "Leaderboard · Rummi Q"],
		["/dev/tiles", "Tiles · Rummi Q"],
	])("titles %s", async (url, title) => {
		await RouterTestingHarness.create(url);
		expect(document.title).toBe(title);
		// A screen reader reads the first page by itself.
		expect(speech.heard()).toBe("");
	});

	it("reads a new title, once", async () => {
		const harness = await RouterTestingHarness.create("/");
		await harness.navigateByUrl("/leaderboard");
		expect(speech.heard()).toBe("Leaderboard");
		await harness.navigateByUrl("/leaderboard?x=1");
		expect(speech.heard()).toBe("");
		await harness.navigateByUrl("/");
		expect(speech.heard()).toBe("Rummi Q");
	});
});
