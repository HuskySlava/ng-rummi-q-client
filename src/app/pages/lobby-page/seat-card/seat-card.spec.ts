import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ICONS } from "../../../shared/ui/icon/icons";
import type { SeatSlot, TakenSlot } from "../lobby-view";
import { SeatCard } from "./seat-card";

const LINUS: TakenSlot = {
	taken: true,
	seat: 1,
	name: "Linus",
	bot: false,
	ready: false,
	isHost: false,
	isYou: false,
};
const JUNO: TakenSlot = { ...LINUS, seat: 2, name: "Bot Juno", bot: true, ready: true };
const FREE: SeatSlot = { taken: false, seat: 2 };

describe("SeatCard", () => {
	let fixture: ComponentFixture<SeatCard>;
	let element: HTMLElement;

	async function render(slot: SeatSlot, canManage = false, disabled = false): Promise<void> {
		fixture = TestBed.createComponent(SeatCard);
		element = fixture.nativeElement as HTMLElement;
		document.body.append(element);
		fixture.componentRef.setInput("canManage", canManage);
		fixture.componentRef.setInput("disabled", disabled);
		await show(slot);
	}

	async function show(slot: SeatSlot): Promise<void> {
		fixture.componentRef.setInput("slot", slot);
		await fixture.whenStable();
	}

	const tags = () => [...element.querySelectorAll(".pill")].map((tag) => tag.textContent?.trim());
	const ready = () => element.querySelector(".ready")?.textContent?.trim();
	const button = () => element.querySelector("button");
	const buttons = () => [...element.querySelectorAll("button")];
	const labels = () => buttons().map((one) => one.textContent?.trim());

	it("shows a player with the letter and the colour of the seat", async () => {
		await render(LINUS);
		const avatar = element.querySelector(".avatar");
		expect(avatar?.textContent).toBe("L");
		expect(avatar?.getAttribute("data-seat")).toBe("1");
		expect(element.querySelector(".name")?.textContent).toBe("Linus");
		expect(tags()).toEqual([]);
		expect(ready()).toBe("Not ready");
	});

	it("marks me and the host", async () => {
		await render({ ...LINUS, isYou: true, isHost: true, ready: true });
		expect(tags()).toEqual(["You", "Host"]);
		expect(element.querySelectorAll(".pill svg").length).toBe(1);
		expect(ready()).toBe("Ready");
	});

	it("marks a bot", async () => {
		await render(JUNO);
		expect(tags()).toEqual(["Bot"]);
		expect(element.querySelectorAll(".pill svg").length).toBe(1);
		expect(ready()).toBe("Ready");
	});

	it("shows a free seat", async () => {
		await render(FREE);
		expect(element.querySelector(".free")?.textContent?.trim()).toBe("Waiting…");
		expect(element.querySelector(".taken")).toBeNull();
	});

	it("lets only the host fill a free seat, with a bot or an invite", async () => {
		await render(FREE);
		expect(button()).toBeNull();

		await render(FREE, true);
		const calls: string[] = [];
		fixture.componentInstance.addBot.subscribe(() => calls.push("bot"));
		fixture.componentInstance.invite.subscribe(() => calls.push("invite"));
		expect(labels()).toEqual(["Add bot", "Invite"]);
		expect(element.textContent).not.toContain("Waiting…");
		buttons()[0].click();
		expect(calls).toEqual(["bot"]);
		buttons()[1].click();
		expect(calls).toEqual(["bot", "invite"]);
	});

	it("says that the link was copied", async () => {
		await render(FREE, true);
		fixture.componentRef.setInput("copied", true);
		await fixture.whenStable();
		expect(labels()).toEqual(["Add bot", "Copied"]);
	});

	it("shares the invite where that is possible, also without a connection", async () => {
		await render(FREE, true, true);
		expect(buttons()[1].querySelector("svg")).toBeNull();
		fixture.componentRef.setInput("shares", true);
		await fixture.whenStable();
		expect(labels()).toEqual(["Add bot", "Share invite"]);
		expect(buttons()[1].querySelector("path")?.getAttribute("d")).toBe(ICONS.share);
		const invited = vi.fn();
		fixture.componentInstance.invite.subscribe(invited);
		buttons()[1].click();
		expect(invited).toHaveBeenCalledTimes(1);
	});

	it("lets only the host remove a bot, and never a person", async () => {
		await render(JUNO);
		expect(button()).toBeNull();
		await render(LINUS, true);
		expect(button()).toBeNull();

		await render(JUNO, true);
		const removed = vi.fn();
		fixture.componentInstance.removeBot.subscribe(removed);
		expect(button()?.getAttribute("aria-label")).toBe("Remove Bot Juno");
		button()?.click();
		expect(removed).toHaveBeenCalledTimes(1);
	});

	it("can block the buttons for bots, but not the link", async () => {
		await render(JUNO, true, true);
		expect(buttons().map((one) => one.disabled)).toEqual([true]);
		await render(FREE, true, true);
		expect(buttons().map((one) => one.disabled)).toEqual([true, false]);
	});

	it("moves the focus to Add bot when I removed the bot", async () => {
		await render(JUNO, true);
		button()?.focus();
		button()?.click();
		await show(FREE);
		expect(document.activeElement?.textContent?.trim()).toBe("Add bot");
	});

	it("leaves the focus alone when the bot went by itself", async () => {
		await render(JUNO, true);
		await show(FREE);
		expect(document.activeElement).toBe(document.body);
	});
});
