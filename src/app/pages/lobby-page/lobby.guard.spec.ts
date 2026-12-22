import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import type { PlayerCreated } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { needsPlayer } from "./lobby.guard";

@Component({ template: "" })
class Blank {}

describe("needsPlayer", () => {
	async function open(url: string, player: PlayerCreated | null): Promise<string> {
		TestBed.configureTestingModule({
			providers: [
				provideRouter([
					{ path: "", component: Blank },
					{ path: "lobby/:code", component: Blank, canActivate: [needsPlayer] },
				]),
				{ provide: SessionService, useValue: { player: signal(player) } },
			],
		});
		await RouterTestingHarness.create(url);
		return TestBed.inject(Router).url;
	}

	it("lets a player in", async () => {
		const ada = { player_id: "p_1", name: "Ada", token: "tok_1" };
		expect(await open("/lobby/K7QM2P?bots=2", ada)).toBe("/lobby/K7QM2P?bots=2");
	});

	it.each(["K7QM2P", "k7qm2p"])(
		"sends /lobby/%s without a player to the first screen",
		async (code) => {
			expect(await open(`/lobby/${code}`, null)).toBe("/?join=K7QM2P");
		},
	);
});
