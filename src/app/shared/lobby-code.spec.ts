import { cleanLobbyCode, LOBBY_CODE_ALPHABET, LOBBY_CODE_LENGTH } from "./lobby-code";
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
});
