import {
	cleanLobbyCode,
	inviteLink,
	isLobbyCode,
	LOBBY_CODE_ALPHABET,
	LOBBY_CODE_LENGTH,
	parseLobbyCode,
} from "./lobby-code";
import { readText } from "./testing/files";

describe("lobby code", () => {
	it("has the length and alphabet of the protocol", async () => {
		const doc = await readText("docs/PROTOCOL.md");
		const [, length, alphabet] = /lobby code has (\d+) characters from `(\w+)`/.exec(doc) ?? [];
		expect(LOBBY_CODE_LENGTH).toBe(Number(length));
		expect(LOBBY_CODE_ALPHABET).toBe(alphabet);
	});

	it.each([
		["a full code", "K7QM2P", "K7QM2P"],
		["lower case", "k7qm2p", "K7QM2P"],
		["characters that look alike", "KI7LQO0M12P", "K7QM2P"],
		["dashes and spaces", " k7q-m2p ", "K7QM2P"],
		["a letter that grows in upper case", "ß", ""],
		["more than 6 characters", "K7QM2PXY", "K7QM2P"],
		["nothing valid", "0-1", ""],
		["nothing", "", ""],
	])("cleans %s", (_, raw, code) => {
		expect(cleanLobbyCode(raw)).toBe(code);
	});

	it.each(["K7QM2P", "k7qm2p", " K7qm2P\n"])("reads %j", (text) => {
		expect(parseLobbyCode(text)).toBe("K7QM2P");
	});

	it.each([
		"",
		"K7QM2",
		"K7QM2PX",
		"K7QM2P\nX",
		"K7QM20",
		"K7QM2O",
		"K7QM21",
		"K7QM2I",
		"K7QM2L",
		"K7Q-M2P",
		"ßQM2P",
		"ſ7QM2P",
		"https://evil.example/lobby/K7QM2P",
		"//evil.example",
		"javascript:alert(1)",
	])("reads no code in %j, and makes no link of it", (text) => {
		expect(parseLobbyCode(text)).toBeNull();
		expect(isLobbyCode(text)).toBe(false);
		expect(inviteLink("https://rummi.example", text)).toBeNull();
	});

	it("is only valid as the server writes it", () => {
		expect(isLobbyCode("K7QM2P")).toBe(true);
		for (const value of ["k7qm2p", " K7QM2P", "K7QM2P\n", null, undefined, 5, ["K7QM2P"]]) {
			expect(isLobbyCode(value)).toBe(false);
		}
	});

	it("makes the invite link", () => {
		expect(inviteLink("https://rummi.example", "K7QM2P")).toBe(
			"https://rummi.example/lobby/K7QM2P",
		);
	});
});
