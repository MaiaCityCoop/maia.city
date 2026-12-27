// Who is on the southern walk: groups on their towels and blankets, people at the water's edge and
// up to their knees in it, and those who run and walk the long round over both road bridges. The
// lawns fill and empty with the sun; a lone runner is out in any weather.
import { type Person, someone } from '../../people/crowd';
import type { Loop } from '../../people/loops';
import { chance } from '../../people/random';
import type { Look } from '../../people/wardrobe';
import type { Season } from '../../../film/types';
import { JOG } from '../../lake/life/folk/moves';
import type { Lane } from '../../lake/life/folk/round';
import { BLADES, type Camp, type Site } from '../lawn/plan';
import { placeAt } from '../course';
import { rimAt } from '../shore/rims';
import { MOVE } from './poses';

/** A person, and what is changed about their looks afterwards. */
export type Guest = {
	person: Person;
	wears?: (look: Look, season: Season) => void;
	/** Colour of the bicycle under them. */
	rides?: number;
	/** What somebody on a way does there instead of walking. */
	moves?: string;
};

/** The people's own scenes that stand here for the lawns; the walkers keep that of the parks. */
export const LAWN = 'table';
/** All on foot in one direction go at one pace, so nobody walks through who is before them. Nobody
 * walks slower: the row of the slowest walk is lent to those who lie on their belly. */
export const LANES: readonly Lane[] = [
	{ name: 'joggers', pace: JOG.pace },
	{ name: 'joggers back', pace: 2.08 },
	{ name: 'walkers', pace: 1.3 },
	{ name: 'walkers back', pace: 1.26 },
	{ name: 'strollers', pace: 1.3 },
	{ name: 'strollers back', pace: 1.26 },
	{ name: 'riders', pace: 4.3 },
	{ name: 'riders back', pace: 3.9 }
];

const SWIM = [0x1c2b4a, 0x8c2f39, 0x14171c, 0x1f6f78, 0xc9552f, 0x2f5d3a, 0xd8a33a, 0x5b3a78];
const one = <T>(list: readonly T[], seed: number, salt: number): T =>
	list[Math.floor(chance(seed, salt) * list.length)]!;

/** Trunks, or a suit with short legs; feet bare. Only in summer, and only grown people. */
export function bathing(look: Look, seed: number): void {
	const hair = look.pieces.find((p) => p.startsWith('hair-')) ?? 'hair-short';
	const glasses = look.pieces.filter((p) => p === 'sunglasses');
	look.pieces = ['shirt', 'shorts', 'none', 'head', hair, ...glasses];
	const cloth = one(SWIM, seed, 251);
	look.colours[2] = look.woman ? cloth : look.colours[0]!;
	look.colours[5] = look.colours[2]!;
	look.colours[3] = cloth;
	look.colours[4] = look.colours[0]!;
	look.right = look.left = -1;
	look.umbrella = 9;
	look.shade = 'shade';
}

const sporty = (look: Look, seed: number, season: Season): void => {
	const cold = season === 'winter';
	const hair = cold ? 'hair-beanie' : one(['hair-bun', 'hair-short', 'hair-cap'], seed, 252);
	look.pieces = [
		cold ? 'jacket' : 'shirt',
		!cold && chance(seed, 253) < 0.6 ? 'shorts' : 'tights',
		cold ? 'long' : 'short',
		'head',
		hair
	];
	look.colours[2] = one([0xe4572e, 0x1f6f8b, 0xd9e021, 0x2b2d42, 0xf2f2f2], seed, 254);
	look.colours[3] = one([0x15171c, 0x22252d, 0x2a3040], seed, 255);
	look.colours[4] = one([0xf2f2f0, 0xff6b35, 0x3fa7d6], seed, 256);
	look.picture = cold ? 'jacket' : 'shorts';
	look.right = look.left = -1;
	look.umbrella = 9;
	look.shade = 'shade';
};

const FRAMES = [0x2b3238, 0x8c2f39, 0x2f5f8a, 0xd9d2c0, 0x3f6b4a, 0x1c1e22, 0xc9962f] as const;
/** On a bicycle nobody has a hand free, nor a long skirt. */
function riding(look: Look): void {
	const bare = (p: string) => (p === 'bare' || p === 'skirt' ? 'shorts' : p);
	const cut = (p: string) => (/^(dress|midi|coat)$/.test(p) ? 'shirt' : p);
	look.pieces = look.pieces
		.filter((p) => !/satchel|shopping|suitcase|phone/.test(p))
		.map((p) => cut(bare(p)));
	look.right = look.left = -1;
	look.umbrella = 9;
	look.shade = 'shade';
	look.picture = 'sitLight';
}

const CARD: Record<string, string> = {
	[MOVE.back]: 'talkLight',
	[MOVE.belly]: 'talkLight',
	[MOVE.lean]: 'sitLight',
	[MOVE.knees]: 'sitLight'
};
/** On the ground nobody wears a skirt that would stand up by itself, nor carries a bag. */
export function onGround(person: Person, swims: boolean): Guest {
	return {
		person,
		wears: (look, season) => {
			if (swims && season === 'summer') bathing(look, person.seed);
			else {
				look.pieces = look.pieces.filter(
					(p) => !/backpack|satchel|shopping|suitcase|phone/.test(p)
				);
				look.right = look.left = -1;
			}
			look.picture = CARD[person.doing] ?? 'shorts';
		}
	};
}

/** Those who belong to one group: on their own towels, or around the blanket. */
export function group(site: { floor: Pick<Site['floor'], 'dry' | 'at'> }, camp: Camp): Guest[] {
	const { floor } = site;
	const { x, z, heading, rank, seed, kind, turn } = camp;
	const out: Guest[] = [];
	const sit = (across: number, along: number, face: number, doing: string, swims: boolean) => {
		const px = x + Math.cos(turn) * across + Math.sin(turn) * along;
		const pz = z - Math.sin(turn) * across + Math.cos(turn) * along;
		if ((floor.dry(px, pz) ?? 1) < 0.16) return;
		const [dx, dz] = [Math.sin(face), -Math.cos(face)];
		const fall =
			(floor.at(px + dx * 0.8, pz + dz * 0.8) - floor.at(px - dx * 0.8, pz - dz * 0.8)) / 1.6;
		const lies = doing === MOVE.back || doing === MOVE.belly;
		// Nobody lies where the ground would run through them.
		const how = lies && Math.abs(fall) > 0.1 ? MOVE.knees : doing;
		const n = seed + out.length;
		const y = 0.03 + (floor.dry(px, pz) === null ? BLADES : 0);
		const spot = { x: px, z: pz, heading: face, y };
		const person = someone(n, { ...spot, doing: how, place: LAWN, rank, seated: true });
		out.push(onGround(person, swims));
	};
	const how = (salt: number) =>
		one([MOVE.back, MOVE.back, MOVE.belly, MOVE.lean, MOVE.knees], seed, salt);
	if (kind === 'towels') {
		sit(-0.62, -0.06, heading, how(261), true);
		if (chance(seed, 212) < 0.62) sit(0.62, 0.04, heading - 0.1, how(262), true);
		return out;
	}
	const many = kind === 'party' ? 4 : 2 + Math.floor(chance(seed, 263) * 2);
	const swims = chance(seed, 264) < 0.45;
	for (let k = 0; k < many; k++) {
		const a = (k / many) * Math.PI * 2 + chance(seed, 265) * 2;
		const face =
			kind === 'party' ? turnTo(-Math.cos(a), -Math.sin(a), turn) : heading + 0.3 * (k - 1);
		const [across, along] =
			kind === 'party' ? [Math.cos(a) * 0.95, Math.sin(a) * 0.85] : [(k - 0.5) * 0.72, 0.05 * k];
		sit(across, along, face, chance(seed + k, 266) < 0.5 ? MOVE.lean : MOVE.knees, swims);
	}
	return out;
}
/** The heading that looks along a way told in the blanket's own frame. */
function turnTo(across: number, along: number, turn: number): number {
	const dx = Math.cos(turn) * across + Math.sin(turn) * along;
	const dz = -Math.sin(turn) * across + Math.cos(turn) * along;
	return Math.atan2(dx, -dz);
}

/** The lawns are never as full as this but in summer, when the river is warm enough to go in. */
export const COLD = 0.44;
/** At the edge and in the shallows, up to the knees, looking out over the river. */
function waders({ floor, rims }: Site): Guest[] {
	const out: Guest[] = [];
	for (let i = 0; i < 150; i++) {
		const s = 60 + chance(i, 271) * 1780;
		const [wx, wz] = placeAt(s, 0);
		const deep = -0.05 - 0.42 * chance(i, 272) ** 1.6;
		let v = rimAt(rims.right, s);
		let at = placeAt(s, v);
		for (; v > 4; v -= 0.4) {
			at = placeAt(s, v);
			const dry = floor.dry(...at);
			if (dry !== null && dry < deep) break;
		}
		const [x, z] = at;
		if (v < 6 || (floor.dry(x, z) ?? 9) < -0.6) continue;
		const heading = Math.atan2(wx - x, z - wz) + (chance(i, 273) - 0.5) * 2.4;
		const dog = chance(i, 275) < 0.12;
		// Even a warm day in April fills the lawns to less than this: then only dogs go in.
		const rank = (dog ? 0.12 : COLD) + (0.98 - COLD) * chance(i, 274);
		const seed = 60000 + i * 4;
		const spot = { x, z, heading, place: LAWN, rank } as const;
		if (dog) {
			out.push({ person: someone(seed, { ...spot, kind: 'dog', doing: 'dogStand' }) });
			continue;
		}
		out.push(onGround(someone(seed, { ...spot, doing: 'stand', seated: true }), true));
		if (chance(i, 276) > 0.4) continue;
		const near = { ...spot, x: x + 0.9, z: z + 0.35, heading: heading + 0.5 };
		if ((floor.dry(near.x, near.z) ?? 9) < -0.6) continue;
		out.push(onGround(someone(seed + 1, { ...near, doing: 'stand', seated: true }), true));
	}
	return out;
}

export function onTheWay(loops: readonly Loop[]): Guest[] {
	const out: Guest[] = [];
	loops.forEach((loop, l) => {
		if (loop.name.startsWith('drifts')) return;
		const long = loop.count * loop.step;
		const runs = loop.name.startsWith('joggers');
		const rides = loop.name.startsWith('riders');
		const many = Math.round(long / (runs ? 150 : rides ? 95 : 72));
		let at = chance(l, 281) * 40;
		for (let n = 0; n < many; n++) {
			const seed = 72000 + l * 100 + n;
			at += (long / many) * (0.25 + 1.5 * chance(seed, 282));
			// On the long rounds the first of them comes out in snow and rain as well.
			const first = !n && long > 1100;
			const rank = first ? (runs ? 0.002 : 0.05) : 0.03 + 0.97 * chance(seed, 283);
			const base = { loop, start: at, place: 'park' as const, rank };
			const walker = (more: Partial<Person>, k = 0) => someone(seed * 8 + k, { ...base, ...more });
			if (runs) {
				out.push({ person: walker({ side: 0.7 }), wears: (k, season) => sporty(k, seed, season) });
				continue;
			}
			if (rides) {
				const tint = one(FRAMES, seed, 286);
				out.push({ person: walker({ side: 0.34 }), wears: riding, rides: tint });
				continue;
			}
			const kind = chance(seed, 285);
			if (kind < 0.42)
				out.push(
					{ person: walker({ side: 0.95 }) },
					{ person: walker({ side: 0.33, start: at + 0.12 }, 1) }
				);
			else if (kind < 0.68)
				out.push(
					{ person: walker({ side: 0.6, arms: 'carry' }) },
					{ person: walker({ kind: 'dog', side: 1.15, start: at + 0.5 }, 1) }
				);
			else if (kind < 0.76) out.push({ person: walker({ kind: 'pram', arms: 'push', side: 0.7 }) });
			else out.push({ person: walker({ side: 0.7 }) });
		}
	});
	return out;
}

export const guests = (site: Site, camps: readonly Camp[], loops: readonly Loop[]): Guest[] => [
	...onTheWay(loops),
	...camps.flatMap((camp) => group(site, camp)),
	...waders(site)
];
