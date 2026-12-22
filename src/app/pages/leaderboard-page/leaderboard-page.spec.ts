import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { ApiError } from "../../shared/api/api-error";
import { LobbyApi } from "../../shared/api/lobby-api";
import type { Leaderboard, LeaderboardEntry } from "../../shared/api/protocol";
import { isLeaderboard } from "../../shared/api/protocol-guards";
import { SessionService } from "../../shared/api/session.service";
import { FakeWait } from "../../shared/testing/fake-wait";
import { protocolExamples } from "../../shared/testing/protocol-examples";
import { LeaderboardPage } from "./leaderboard-page";

const entry = (name: string, score: number): LeaderboardEntry => ({
	name,
	games: 12,
	wins: 7,
	score,
});

describe("LeaderboardPage", () => {
	let fixture: ComponentFixture<LeaderboardPage>;
	let element: HTMLElement;
	/** The requests that wait for an answer. */
	let requests: { resolve(answer: Leaderboard): void; reject(error: ApiError): void }[];
	let speech: FakeWait;
	const announced = () => speech.heard();
	const player = signal<{ name: string } | null>(null);
	const navigate = vi.fn(() => Promise.resolve(true));

	beforeEach(async () => {
		requests = [];
		speech = new FakeWait();
		player.set(null);
		navigate.mockClear();
		const leaderboard = () =>
			new Promise<Leaderboard>((resolve, reject) => requests.push({ resolve, reject }));
		TestBed.configureTestingModule({
			providers: [
				{ provide: LobbyApi, useValue: { leaderboard } },
				{ provide: SessionService, useValue: { player } },
				{ provide: Router, useValue: { navigate } },
				speech.provider,
			],
		});
		speech.listen();
		fixture = TestBed.createComponent(LeaderboardPage);
		element = fixture.nativeElement as HTMLElement;
		await fixture.whenStable();
	});

	async function settle(): Promise<void> {
		await Promise.resolve();
		await Promise.resolve();
		await fixture.whenStable();
	}

	async function answer(...entries: LeaderboardEntry[]): Promise<void> {
		requests.at(-1)?.resolve({ entries });
		await settle();
	}

	async function fail(): Promise<void> {
		requests.at(-1)?.reject(new ApiError("network", "No connection."));
		await settle();
	}

	const text = (selector: string) => element.querySelector(selector)?.textContent?.trim();
	const texts = (selector: string) =>
		[...element.querySelectorAll(selector)].map((one) => one.textContent?.trim());
	const busy = () => element.querySelector(".board")?.getAttribute("aria-busy");

	it("shows six empty rows while it loads", () => {
		expect(element.querySelectorAll(".skeleton").length).toBe(6);
		expect(element.querySelector(".skeleton")?.closest('[aria-hidden="true"]')).not.toBeNull();
		expect(busy()).toBe("true");
		expect(announced()).toBe("Loading…");
		expect(element.querySelector('[role="status"]')).toBeNull();
		expect(element.querySelector("li, table")).toBeNull();
	});

	it("shows what the server sends, in its order", async () => {
		const example = (await protocolExamples())["leaderboard"];
		if (!isLeaderboard(example)) {
			return expect.fail("The example is not a leaderboard.");
		}
		await answer(...example.entries, entry("Grace", 40), entry("Linus", 40), entry("Bo", -21));
		expect(texts(".rank")).toEqual(["1", "2", "3", "4"]);
		expect(texts("rq-avatar")).toEqual(["A", "G", "L", "B"]);
		expect(texts(".name")).toEqual(["Ada", "Grace", "Linus", "Bo"]);
		expect(texts(".wins")[0]).toBe("7 of 12 won");
		expect(texts(".score")).toEqual(["Score 310", "Score 40", "Score 40", "Score -21"]);
		const larger = [...element.querySelectorAll("li")].map((row) =>
			row.classList.contains("top"),
		);
		expect(larger).toEqual([true, true, true, false]);
		expect(busy()).toBe("false");
		expect(element.querySelector(".skeleton, .btn-accent")).toBeNull();
	});

	it("says when there are no games", async () => {
		announced();
		await answer();
		expect(text(".message")).toBe("No games yet. Be the first.");
		expect(announced()).toBe("No games yet. Be the first.");
		expect(element.querySelector("li, .skeleton")).toBeNull();
	});

	it("says when it fails, and tries again", async () => {
		await fail();
		expect(text(".message p")).toBe("Couldn't load the leaderboard. Check your connection.");
		expect(texts(".btn-accent")).toEqual(["Try again"]);
		element.querySelector<HTMLElement>(".btn-accent")?.click();
		await settle();
		expect(requests.length).toBe(2);
		expect(element.querySelectorAll(".skeleton").length).toBe(6);
		expect(document.activeElement).toBe(element.querySelector("h1"));
		await answer(entry("Ada", 310));
		expect(texts(".name")).toEqual(["Ada"]);
		expect(element.querySelector(".message")).toBeNull();
	});

	it("marks only the first row with my name", async () => {
		await answer(entry("Ada", 310), entry("Linus", 40), entry("Linus", 20));
		expect(element.querySelector(".you")).toBeNull();
		player.set({ name: "Grace" });
		await settle();
		expect(element.querySelector(".you")).toBeNull();
		player.set({ name: "Linus" });
		await settle();
		const marked = [...element.querySelectorAll("li")].map(
			(row) => row.querySelector(".you") !== null,
		);
		expect(marked).toEqual([false, true, false]);
		expect(text(".you")).toBe("You");
	});

	it("goes back to the first screen", () => {
		element.querySelector<HTMLElement>(".back")?.click();
		expect(navigate).toHaveBeenCalledExactlyOnceWith(["/"]);
	});
});
