// Where feet have worn the lawn: from the path down to the gravel, always by the shortest way, and
// more of them near the bridges.
import type { Pt } from '../../../city/geo';
import { unrest } from '../../water/shore';
import { chance } from '../../people/random';
import { ISLE, placeAt } from '../course';
import { MADE, type Skin } from '../ribbon';
import { rimAt } from '../shore/rims';
import type { Site } from './plan';

/** Metres along the river from one trodden track to the next, on the average. */
const APART = 46;

/** The way from the water's edge up the bank to the nearest path, or null where there is none. */
function track({ near, rims }: Site, s: number, side: 1 | -1, slant: number): Pt[] | null {
	const rim = rimAt(side > 0 ? rims.right : rims.left, s);
	const line: Pt[] = [];
	for (let out = side > 0 ? -7 : -2; out < 58; out += 1.5) {
		const along = s + slant * (out + 7) + 1.6 * unrest(out, s, 9, 41);
		const [x, z] = placeAt(along, side * (rim + out));
		line.push([x, z]);
		if (out > 0 && near.off(x, z) < 0.2) return line;
	}
	return null;
}

export function tracksOf(site: Site): Skin[] {
	const out: Skin[] = [];
	for (let s = 40, i = 0; s < ISLE - 40; s += APART * (0.5 + chance(i, 242)), i++) {
		const right = track(site, s, 1, (chance(i, 241) - 0.5) * 0.9);
		if (right) out.push({ line: right, half: 0.24 + 0.2 * chance(i, 243), made: MADE.trodden });
		const left = i % 3 === 0 && track(site, s, -1, (chance(i, 244) - 0.5) * 0.7);
		if (left) out.push({ line: left, half: 0.22, made: MADE.trodden });
	}
	return out;
}
