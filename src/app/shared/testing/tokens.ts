// For specs only: the app must never import this file.
import { readText } from "./files";

const DARK_MEDIA = /@media \(prefers-color-scheme: dark\)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/;
const ANY_MEDIA = /@media[^{}]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g;

/** For specs only: a CSS value in one way of writing it. */
export function normalise(value: string): string {
	return value.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * For specs only: every variable that `_tokens.css` sets for exactly this selector; the last one
 * wins, as in CSS. `media` reads the rules for a system with a dark theme instead of the others.
 */
export async function readTokens(selector: string, media = false): Promise<Map<string, string>> {
	const css = (await readText("src/styles/_tokens.css")).replace(/\/\*[\s\S]*?\*\//g, "");
	const rules = media ? (DARK_MEDIA.exec(css)?.[1] ?? "") : css.replace(ANY_MEDIA, "");
	const found = new Map<string, string>();
	for (const [, selectors, body] of rules.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		if (selectors.split(",").some((one) => one.trim() === selector)) {
			for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
				found.set(name, normalise(value));
			}
		}
	}
	return found;
}
