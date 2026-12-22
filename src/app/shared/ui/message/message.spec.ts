import { TestBed } from "@angular/core/testing";
import { MessageText } from "./message";
import { joinMessages, type Message, plainText } from "./message-parts";

const ADA_WINS: Message = [{ name: "Ada" }, " wins."];

describe("MessageText", () => {
	async function render(message: Message): Promise<HTMLElement> {
		const fixture = TestBed.createComponent(MessageText);
		fixture.componentRef.setInput("message", message);
		await fixture.whenStable();
		return fixture.nativeElement as HTMLElement;
	}

	it("shows a plain text", async () => {
		const element = await render("Not <b>valid</b>.");
		expect(element.textContent).toBe("Not <b>valid</b>.");
		expect(element.children.length).toBe(0);
	});

	it("shows names as names, without extra spaces", async () => {
		const element = await render(["Waiting for ", { name: "Ada" }, " and ", { name: "Bo" }]);
		expect(element.textContent).toBe("Waiting for Ada and Bo");
		const names = [...element.querySelectorAll("rq-player-name bdi")];
		expect(names.map((one) => one.textContent)).toEqual(["Ada", "Bo"]);
	});
});

describe("messages", () => {
	it("become one plain text", () => {
		expect(plainText("Your turn.")).toBe("Your turn.");
		expect(plainText(ADA_WINS)).toBe("Ada wins.");
	});

	it("join with a space, and stay a text without names", () => {
		expect(joinMessages([])).toBe("");
		expect(joinMessages(["You passed.", "Your turn."])).toBe("You passed. Your turn.");
		expect(joinMessages(["You passed.", ADA_WINS])).toEqual([
			"You passed.",
			" ",
			{ name: "Ada" },
			" wins.",
		]);
	});
});
