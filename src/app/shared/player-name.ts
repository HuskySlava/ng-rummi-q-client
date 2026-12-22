import { TEXT } from "./text";

const MAX_LENGTH = 20;

/** Says what is wrong with a player's name, or `null` when the server will take it. */
export function nameProblem(raw: string): string | null {
	const name = raw.trim();
	if (name === "") {
		return TEXT.name.empty;
	}
	if (/\p{Cc}/u.test(name)) {
		return TEXT.name.hidden;
	}
	// Counts whole characters, as the server does: `name.length` counts an emoji as two.
	if ([...name].length > MAX_LENGTH) {
		return TEXT.name.tooLong(MAX_LENGTH);
	}
	return null;
}
