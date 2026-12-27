// The city a phone gets. It cannot carry all of Munich, so it is given the streets, the houses and
// the river as everybody has them, and of the places that bring something of their own only those
// one can walk to from where the page opens. Whoever goes farther opens the page anew at the other
// place: then its memory is empty again, and only what stands there is built.
import type { Outline } from '../city/outlines';
import { bodiesAtHacker } from './hacker/seam';
import { standing } from './isar/north/stand/replaced';
import { kioskOf } from './isar/stand';
import { atLandmarks } from './landmarks/replaced';
import { type Listed, PARTS, type Place } from './parts';
import { bodiesHere } from './places/replaced';
import { replacedHere } from './riverside/replaced';
import type { Rung } from './small';
import type { PartName } from './solid/register';
import { bodiesAtStadium } from './stadium/seam';
import { wiesnBodies } from './wiesn/seam';

export type { Rung };
type Eye = { x: number; z: number };

/** Metres around the place the page opens at in which everything is built. */
export const REACH = 1200;

/** Less for what weighs much and is only something when one stands there: people lying by the river
 * are a chest of bodies and clothes of their own. */
const CLOSE: Partial<Record<PartName, number>> = {
	'Eisbach wave': 600,
	'Isar walk, north': 600,
	'people on the Isar walk, north': 600,
	'Isar walk, south': 600
};
/** Metres from the place the page opens at up to which a part is built. */
export const reachOf = (name: PartName): number => CLOSE[name] ?? REACH;

/** What even the smallest city has: the land, the streets, the houses and the rivers come anyway. */
const BARE: ReadonlySet<PartName> = new Set(['sky', 'faces of the houses', 'riverside', 'trees']);

/** What is spread over the whole city and weighs most: a phone does without, wherever it opens. */
const HEAVY: ReadonlySet<PartName> = new Set(['gateways and yards', 'traffic', 'stops', 'games']);

const far = ([x, z]: Place, eye: Eye): number => Math.hypot(x - eye.x, z - eye.z);
/** The point of a part that is nearest to the eye; none if it stands all over the city. */
function nearest({ at, along }: Listed, eye: Eye): Place | undefined {
	const all = at ? [at] : (along ?? []);
	return all.length ? all.reduce((a, b) => (far(b, eye) < far(a, eye) ? b : a)) : undefined;
}

/** What has to be built for somebody who opens the page here; without a rung, all of it. */
export function needed(list: readonly Listed[], eye: Eye, rung?: Rung): Listed[] {
	if (!rung) return [...list];
	return list.filter((it) => {
		if (HEAVY.has(it.name) || (rung === 'bare' && !BARE.has(it.name))) return false;
		const at = nearest(it, eye);
		return !at || far(at, eye) < reachOf(it.name);
	});
}

/** What is built of a list, the names of what is not, and for a small city where it stands. */
export function split(list: readonly Listed[], eye: Eye, rung?: Rung) {
	const here = needed(list, eye, rung);
	const left = new Set(list.filter((it) => !here.includes(it)).map(({ name }) => name));
	return { here, left, small: rung && { rung, x: eye.x, z: eye.z } };
}

/** The places that are not built but would be on a page opened there, each with its point nearest to
 * the eye. */
export function leftOut(eye: Eye, rung?: Rung): { name: PartName; at: Place }[] {
	const here = new Set(needed(PARTS, eye, rung));
	return PARTS.filter((it) => !here.has(it)).flatMap((it) => {
		const at = nearest(it, eye);
		if (!at || !needed([it], { x: at[0], z: at[1] }, rung).length) return [];
		return [{ name: it.name, at }];
	});
}

/** The plain houses each part takes the place of. Where the part is missing they stay. */
const TAKES: Partial<Record<PartName, (list: readonly Outline[]) => Iterable<number>>> = {
	landmarks: atLandmarks,
	Hackerbrücke: bodiesAtHacker,
	'Stadium on Grünwalder Straße': bodiesAtStadium,
	Theresienwiese: wiesnBodies,
	riverside: replacedHere,
	'beer garden and temple hill': bodiesHere,
	'Friedensengel and Muffatwerk': standing,
	'Isar walk, south': kioskOf
};
/** The numbers of the plain houses that stay, because what takes their place is not built. */
export function staying(list: readonly Outline[], left: ReadonlySet<PartName>): Set<number> {
	const taken = (missing: boolean) =>
		(Object.entries(TAKES) as [PartName, NonNullable<(typeof TAKES)[PartName]>][])
			.filter(([name]) => left.has(name) === missing)
			.flatMap(([, theirs]) => [...theirs(list)]);
	const stay = new Set(left.size ? taken(true) : []);
	if (stay.size) for (const i of taken(false)) stay.delete(i);
	return stay;
}
