// For specs only: the app must never import this file.

function channels(hex: string): number[] {
	const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
	if (!match) {
		throw new Error(`Not a colour like #1a2b3c: ${JSON.stringify(hex)}`);
	}
	return match.slice(1).map((part) => parseInt(part, 16));
}

/** For specs only: red, green and blue of a colour as amounts of light, from 0 to 1. */
export function linearChannels(hex: string): number[] {
	return channels(hex).map((channel) => {
		const part = channel / 255;
		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
}

/** The relative luminance of WCAG 2. */
function luminance(hex: string): number {
	const [red, green, blue] = linearChannels(hex);
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** For specs only: how well two colours can be told apart, from 1 to 21, as in WCAG 2. */
export function contrast(a: string, b: string): number {
	const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
	return (light + 0.05) / (dark + 0.05);
}

/** For specs only: `color-mix(in srgb, a, b share%)`. */
export function mix(a: string, b: string, share: number): string {
	const other = channels(b);
	const mixed = channels(a).map((one, i) => Math.round(one + ((other[i] - one) * share) / 100));
	return `#${mixed.map((one) => one.toString(16).padStart(2, "0")).join("")}`;
}
