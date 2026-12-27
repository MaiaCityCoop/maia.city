// Where the mallards are: in twos to sixes, paddling about in the quiet water beside the gravel or
// asleep on it. Each swims a small bent round of its own that never leaves the water.
import type { Pt } from '../../../city/geo';
import { chance } from '../../people/random';
import { placeAt } from '../course';
import type { Camp, Site } from '../lawn/plan';
import { rimAt } from '../shore/rims';

export type Duck = {
	x: number;
	y: number;
	z: number;
	turn: number;
	drake: boolean;
	swims: boolean;
	/** Half the width of its round in metres, and where in it it began. */
	wide: number;
	phase: number;
	/** Seconds from one look under the water to the next. */
	dips: number;
};

const FLOCKS = 58;
/** Metres a second they paddle, about. */
const PACE = 0.16;

/** A place in a flock's reach where it can swim or rest; null when none is found. */
function spot(site: Site, camps: readonly Camp[], seed: number, swims: boolean): Pt | null {
	const { floor, rims } = site;
	const s = 40 + chance(seed, 401) * 2020;
	const side = chance(seed, 402) < 0.72 ? 1 : -1;
	const rim = rimAt(side > 0 ? rims.right : rims.left, s);
	for (let v = rim + 1; v > 3; v -= 0.6) {
		const [x, z] = placeAt(s, side * v);
		const dry = floor.dry(x, z);
		if (dry === null || (swims ? dry > -0.3 : dry > 0.32 || dry < 0.07)) continue;
		if (camps.some((c) => Math.hypot(c.x - x, c.z - z) < 6)) return null;
		return [x, z];
	}
	return null;
}

/** Whether a whole round about a place stays on the water, or a sleeper on the gravel. */
function good({ floor }: Site, x: number, z: number, swims: boolean, wide: number): boolean {
	if (!swims) return (floor.dry(x, z) ?? -1) > 0.05 && floor.dry(x, z)! < 0.5;
	for (let k = 0; k < 8; k++) {
		const a = (k / 8) * Math.PI * 2;
		const [r, q] = [wide * 1.1, wide * 0.7];
		if ((floor.dry(x + Math.cos(a) * r, z + Math.sin(a) * r) ?? 1) > -0.16) return false;
		if ((floor.dry(x + Math.cos(a) * q, z + Math.sin(a) * q) ?? 1) > -0.16) return false;
	}
	return (floor.dry(x, z) ?? 1) < -0.16;
}

export function ducksOf(site: Site, camps: readonly Camp[]): Duck[] {
	const out: Duck[] = [];
	for (let i = 0; i < FLOCKS; i++) {
		const seed = 70000 + i * 16;
		const swims = chance(seed, 403) < 0.68;
		const mid = spot(site, camps, seed, swims);
		if (!mid) continue;
		const many = 2 + Math.floor(chance(seed, 404) * 5);
		for (let k = 0; k < many; k++) {
			const own = seed + k;
			// On a ring each has its place, so that no round meets another.
			const [a, r] = [(k / many) * Math.PI * 2 + chance(own, 405), many > 2 ? 2.5 : 1.5];
			const far = swims ? r : r * 0.45;
			const [x, z] = [mid[0] + Math.cos(a) * far, mid[1] + Math.sin(a) * far];
			const wide = 0.45 + 0.35 * chance(own, 406);
			if (!good(site, x, z, swims, wide)) continue;
			const near = out.slice(-6).some((d) => Math.hypot(d.x - x, d.z - z) < (swims ? 2 : 0.5));
			if (near || camps.some((c) => Math.hypot(c.x - x, c.z - z) < 3.2)) continue;
			const { here } = site.floor.sheet!;
			const y = site.floor.river(x, z) && swims ? here.level : site.floor.at(x, z) + 0.045;
			out.push({
				...{ x, y, z, swims, wide, drake: chance(own, 407) < 0.55 },
				...{ turn: chance(own, 408) * 6.28, phase: chance(own, 409) * 6.28 },
				dips: 11 + 26 * chance(own, 410)
			});
		}
	}
	return out;
}

const now = { x: 0, y: 0, z: 0, turn: 0, tip: 0 };
/** Where a mallard is at a time; the same object every time. `tip` is how far it stands on its head. */
export function swimAt(d: Duck, time: number): typeof now {
	Object.assign(now, { x: d.x, y: d.y, z: d.z, turn: d.turn, tip: 0 });
	if (!d.swims) return now;
	// An eight that lies on its side: round one half to the left, round the other to the right.
	const a = d.phase + (time * PACE) / (d.wide * 1.35);
	const [c, s] = [Math.cos(d.turn), Math.sin(d.turn)];
	const [u, v] = [d.wide * Math.sin(a), d.wide * 0.45 * Math.sin(2 * a)];
	const [du, dv] = [Math.cos(a), 0.9 * Math.cos(2 * a)];
	now.x += u * c + v * s;
	now.z += v * c - u * s;
	now.turn = Math.atan2(du * c + dv * s, dv * c - du * s);
	now.y += 0.006 * Math.sin(time * 1.9 + d.phase * 3);
	// Now and then the head goes down to the weed and the tail stands up.
	const t = (time + d.phase * 9) % d.dips;
	if (t < 3) now.tip = 1.15 * Math.min(t / 0.5, (3 - t) / 0.5, 1);
	return now;
}
