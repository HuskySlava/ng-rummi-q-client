/** The characters of a lobby code, from `docs/PROTOCOL.md`: none that look alike. */
export const LOBBY_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** How many characters a lobby code has. */
export const LOBBY_CODE_LENGTH = 6;

/** Makes a code from typed or pasted text: upper case, without refused characters, at most 6 long. */
export function cleanLobbyCode(raw: string): string {
	return (
		[...raw]
			.map((char) => char.toUpperCase())
			// Some letters grow in upper case ("ß" becomes "SS"), so the length counts too.
			.filter((char) => char.length === 1 && LOBBY_CODE_ALPHABET.includes(char))
			.slice(0, LOBBY_CODE_LENGTH)
			.join("")
	);
}
