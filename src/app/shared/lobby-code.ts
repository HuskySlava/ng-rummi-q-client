/** The characters of a lobby code, from `docs/PROTOCOL.md`: none that look alike. */
export const LOBBY_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** How many characters a lobby code has. */
export const LOBBY_CODE_LENGTH = 6;

const CODE = new RegExp(`^[${LOBBY_CODE_ALPHABET}]{${LOBBY_CODE_LENGTH}}$`);
/** Checks before the change of case: "ß" would become "SS", two valid characters. */
const CODE_ANY_CASE = new RegExp(CODE.source, "i");

/** Whether a value is a lobby code as the server writes it, in upper case. */
export function isLobbyCode(value: unknown): value is string {
	return typeof value === "string" && CODE.test(value);
}

/**
 * Reads a code from an address, in any case and with spaces around it. Unlike `cleanLobbyCode` it
 * repairs nothing: anything that isn't a code is `null`.
 */
export function parseLobbyCode(text: string): string | null {
	const code = text.trim();
	return CODE_ANY_CASE.test(code) ? code.toUpperCase() : null;
}

/** The link that invites people to a lobby, or `null` when the code isn't valid. */
export function inviteLink(origin: string, code: string): string | null {
	return isLobbyCode(code) ? `${origin}/lobby/${code}` : null;
}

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
