/** The name of a player inside a message. It is marked, so it can be shown as a name. */
export interface NamePart {
	readonly name: string;
}

/** A text for the player. When there are names in it, it is a list of texts and names. */
export type Message = string | readonly (string | NamePart)[];

/** A message as a list, whatever form it has. */
export function messageParts(message: Message): readonly (string | NamePart)[] {
	return typeof message === "string" ? [message] : message;
}

/** A message as one text, for an attribute or to compare. Elsewhere it would lose its names. */
export function plainText(message: Message): string {
	return messageParts(message)
		.map((part) => (typeof part === "string" ? part : part.name))
		.join("");
}

/** Puts messages in a row, with a space between them. */
export function joinMessages(messages: readonly Message[]): Message {
	if (messages.every((one) => typeof one === "string")) {
		return messages.join(" ");
	}
	return messages.flatMap((one, index) => [...(index > 0 ? [" "] : []), ...messageParts(one)]);
}
