const MAX_LENGTH = 20;

/** Says what is wrong with a player's name, or `null` when the server will take it. */
export function nameProblem(raw: string): string | null {
	const name = raw.trim();
	if (name === "") {
		return "Enter your name to play.";
	}
	if (/\p{Cc}/u.test(name)) {
		return "Remove the control characters.";
	}
	// Counts whole characters, as the server does: `name.length` counts an emoji as two.
	if ([...name].length > MAX_LENGTH) {
		return `Use ${MAX_LENGTH} characters or fewer.`;
	}
	return null;
}
