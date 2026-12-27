// The lines of the rowing boat: where its skin is at any place of its length and girth. The model
// is planked from them and the physics floats on them, so what one sees is what carries.
//
// Measured on photographs of the boats for hire at the Kleinhesseloher See: about 1.45 m wide, the
// bow 0.8 m from keel to gunwale and 0.35 m higher than the middle, planks overlapping, a straight raked stem, a small transom.
// Their length is assumed from boats of this make: 4.5 m.
import { smooth, type V3 } from './shape';

export const STERN = -2.15;
export const BOW = 2.12;
/** Half the beam at its widest, and where that is as a share of the length. */
const HALF = 0.72;
const WIDEST = 0.44;
/** The keel's lowest place under the calm water, with two people aboard. */
export const DRAFT = 0.17;

/** Half the width at the gunwale; `u` runs from the transom (0) to the stem (1). */
export const halfAt = (u: number): number =>
	u < WIDEST
		? HALF - 0.27 * ((WIDEST - u) / WIDEST) ** 2.1
		: HALF * Math.max(1 - ((u - WIDEST) / (1 - WIDEST)) ** 3, 0);

/** Height of the gunwale and of the keel over the calm water. */
export const sheerAt = (u: number): number => 0.34 + 0.13 * (1 - u) ** 3 + 0.42 * u ** 2.8;
export const keelAt = (u: number): number =>
	-DRAFT + 0.05 * smooth(0.4, 0, u) + 0.09 * smooth(0.7, 1, u) ** 2;

/** A point of the skin: `t` runs from the keel (0) to the gunwale (1). The left side is x > 0. */
export function skinAt(u: number, t: number): V3 {
	const [low, high] = [keelAt(u), sheerAt(u)];
	// Round in the middle, a V at the bow, a flat glass at the stern.
	const bow = smooth(0.5, 0.97, u);
	const stern = smooth(0.3, 0, u);
	const a = (t * Math.PI) / 2;
	const round = Math.sin(a) ** (0.82 + 0.28 * stern);
	const across = round + (t ** 1.1 - round) * bow;
	const lift = 1 - Math.cos(a) ** 1.16;
	const up = lift + (t - lift) * (bow * 0.85 + stern * 0.25);
	// The stem leans forward the higher it gets.
	const rake = 0.2 * smooth(0.82, 1, u) * t - 0.07 * smooth(0.12, 0, u) * t;
	return [halfAt(u) * across, low + (high - low) * up, STERN + (BOW - STERN) * u + rake];
}

/** Half the width of the hull at a place `z` along it and `y` over the calm water; 0 outside. */
export function halfWidth(z: number, y: number): number {
	const u = (z - STERN) / (BOW - STERN);
	if (u < 0 || u > 1 || y < keelAt(u) || y > sheerAt(u)) return 0;
	let [a, b] = [0, 1];
	for (let i = 0; i < 24; i++) {
		const t = (a + b) / 2;
		if (skinAt(u, t)[1] < y) a = t;
		else b = t;
	}
	return skinAt(u, a)[0];
}

/** What the hull pushes aside when it lies `deep` lower than drawn: cubic metres. */
export function displaced(deep = 0): number {
	let sum = 0;
	const [n, m] = [60, 14];
	for (let i = 0; i < n; i++) {
		const z = STERN + ((i + 0.5) / n) * (BOW - STERN);
		for (let k = 0; k < m; k++) {
			const y = -DRAFT + ((k + 0.5) / m) * (DRAFT + deep);
			sum += 2 * halfWidth(z, y);
		}
	}
	return (sum * (BOW - STERN) * (DRAFT + deep)) / (n * m);
}
