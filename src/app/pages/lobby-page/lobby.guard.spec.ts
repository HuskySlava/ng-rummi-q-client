import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import type { PlayerCreated } from "../../shared/api/protocol";
import { SessionService } from "../../shared/api/session.service";
import { hasLobbyCode, needsPlayer } from "./lobby.guard";

@Component({ template: "" })
class Blank {}

/** What someone could put into the address in place of a code. */
const NO_CODES = [
	"%2F%2Fevil.example",
	"%2e%2e",
	"%2e%2e%2f%2e%2e",
	"javascript:alert(1)",
	"https:%2F%2Fevil.example",
	"%3Cscript%3E",
	"%C3%9F7QM2",
	"K7QM2%C3%9F",
	"K7QM20",
	"K7QM2O",
	"K7QM21",
	"K7QM2I",
	"K7QM2L",
];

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

	it.each(NO_CODES)("takes nothing of /lobby/%s along", async (code) => {
		expect(await open(`/lobby/${code}`, null)).toBe("/");
	});
});

describe("hasLobbyCode", () => {
	async function shown(url: string): Promise<string> {
		TestBed.configureTestingModule({
			providers: [
				provideRouter([
					{
						path: "lobby/:code",
						title: "a lobby",
						component: Blank,
						canMatch: [hasLobbyCode],
					},
					{
						path: "game/:code",
						title: "a game",
						component: Blank,
						canMatch: [hasLobbyCode],
					},
					{ path: "**", title: "nothing", component: Blank },
				]),
			],
		});
		await RouterTestingHarness.create(url);
		return document.title;
	}

	it("knows a code in both cases", async () => {
		expect(await shown("/lobby/K7QM2P")).toBe("a lobby");
		TestBed.resetTestingModule();
		expect(await shown("/game/k7qm2p")).toBe("a game");
	});

	it.each(NO_CODES.flatMap((code) => [`/lobby/${code}`, `/game/${code}`]))(
		"opens nothing for %s",
		async (url) => {
			expect(await shown(url)).toBe("nothing");
		},
	);
});
