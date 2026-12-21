import { TestBed } from "@angular/core/testing";
import { LobbyPage } from "./lobby-page";

describe("LobbyPage", () => {
	it.each(["K7QM2P", "k7qm2p"])("shows the code %s in upper case", async (code) => {
		const fixture = TestBed.createComponent(LobbyPage);
		fixture.componentRef.setInput("code", code);
		await fixture.whenStable();
		const element = fixture.nativeElement as HTMLElement;
		expect(element.querySelector("h1")?.textContent).toBe("K7QM2P");
	});
});
