// For specs only: the app must never import this file.
import { linearChannels } from "./contrast";

/** For specs only: the kinds of colour blindness, without red, green or blue cones. */
export type Deficiency = "protanopia" | "deuteranopia" | "tritanopia";

type Matrix = readonly (readonly [number, number, number])[];

/** Machado, Oliveira and Fernandes 2009, at full strength. For linear red, green and blue. */
const SEEN_AS: Record<Deficiency, Matrix> = {
	protanopia: [
		[0.152286, 1.052583, -0.204868],
		[0.114503, 0.786281, 0.099216],
		[-0.003882, -0.048116, 1.051998],
	],
	deuteranopia: [
		[0.367322, 0.860646, -0.227968],
		[0.280085, 0.672501, 0.047413],
		[-0.01182, 0.04294, 0.968881],
	],
	tritanopia: [
		[1.255528, -0.076749, -0.178779],
		[-0.078411, 0.930809, 0.147602],
		[0.004733, 0.691367, 0.3039],
	],
};

/** Linear sRGB to CIE XYZ, for the white of D65. */
const TO_XYZ: Matrix = [
	[0.4124564, 0.3575761, 0.1804375],
	[0.2126729, 0.7151522, 0.072175],
	[0.0193339, 0.119192, 0.9503041],
];
const WHITE = [0.95047, 1, 1.08883];

const multiply = (matrix: Matrix, vector: readonly number[]) =>
	matrix.map((row) => row.reduce((sum, factor, i) => sum + factor * vector[i], 0));

/** CIE Lab, in which a distance is about as large as the difference looks. */
function lab(linear: readonly number[]): [number, number, number] {
	const [x, y, z] = multiply(TO_XYZ, linear).map((value, i) => {
		const part = value / WHITE[i];
		return part > 216 / 24389 ? Math.cbrt(part) : ((24389 / 27) * part + 16) / 116;
	});
	return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/**
 * For specs only: how different two colours look to someone with this colour blindness (CIE 1976).
 * 0 is the same colour, and black and white are 100 apart.
 */
export function seenDifference(a: string, b: string, as: Deficiency): number {
	const [one, other] = [a, b].map((hex) =>
		lab(
			multiply(SEEN_AS[as], linearChannels(hex)).map((part) =>
				Math.min(1, Math.max(0, part)),
			),
		),
	);
	return Math.hypot(...one.map((part, i) => part - other[i]));
}
