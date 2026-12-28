// What people make: steps in the step of the picture, trolley cases, and the murmur of all others.
import type { Air } from '../../part';
import { crowdAt, SCENES } from '../../people/crowd';
import { chance } from '../../people/random';
import type { People, Place } from '../../people/table';
import { lookOf } from '../../people/wardrobe';
import { GROUNDS, SHOES, type Shoe, type Under } from '../rows';
import type { Source } from '../sources';
import { type Ask, fadeAt, farFrom, type Here, type Say, Spare } from './ask';

/** Metres within which single steps are heard, cases, and voices as a murmur. */
const [STEPS, CASES, VOICES] = [24, 25, 75] as const;
/** The most cases one hears at a time; a third would make a clatter of what may be a story. */
const ROLL = 2;
/** Metres somebody may step aside at once (plan/courtesy.ts), and how much longer than the middle of
 * the way its outer side is in a bend. */
const [ASIDE, BENDS] = [3, 1.5] as const;
/** What the ground of each scene is made of, as far as the map's kinds of ways tell. */
const FLOOR: Partial<Record<string, Under>> = { park: 'gravel', old: 'setts', market: 'stone' };

export function shoeOf(seed: number, season: Air['season'], child: boolean): Shoe {
	const dice = chance(seed, 81);
	if (child) return 'rubber';
	if (season === 'winter') return dice < 0.55 ? 'boot' : dice < 0.75 ? 'leather' : 'rubber';
	return dice < 0.58 ? 'rubber' : dice < 0.86 ? 'leather' : 'heel';
}

type Cluster = { x: number; y: number; z: number; many: number; seated: number };

/** The steps of one person who walks past, and the case behind them. */
function walkers(people: People, place: Place, cases: Case[]) {
	/** 0 not looked yet, 1 none, 2 pulls a trolley case. */
	const pulls = new Uint8Array(people.list.length);
	return (i: number, far: number, here: Here, say: Say) => {
		const p = people.list[i]!;
		const pace = people.speed(i);
		// Whoever waits for a tram makes no steps.
		if (pace < 0.1 || p.kind === 'dog' || p.kind === 'wheelchair') return;
		const { season, wet, snow } = here.air;
		const under: Under = snow > 0.45 ? 'snow' : (FLOOR[p.place] ?? 'stone');
		const run = people.gone(i, here.time);
		const round = people.stride(i);
		if (far < STEPS)
			say({
				...{ kind: 'step', id: i, x: place.x, y: place.y + 0.03, z: place.z, a: pace / round },
				b: run / round + chance(p.seed, 30),
				c: GROUNDS.indexOf(under) * 8 + SHOES.indexOf(shoeOf(p.seed, season, p.kind === 'child')),
				d: snow > 0.45 ? 0 : wet,
				louder: (p.kind === 'child' ? -5 : 0) + fadeAt(far, STEPS)
			});
		if (far > CASES) return;
		if (!pulls[i]) pulls[i] = lookOf(p, 'summer').pieces.includes('suitcase') ? 2 : 1;
		if (pulls[i] === 1) return;
		// It rolls three quarters of a metre behind.
		const back = 0.75;
		const [x, z] = [
			place.x - Math.sin(place.heading) * back,
			place.z + Math.cos(place.heading) * back
		];
		const ground = GROUNDS.indexOf(under);
		const at = { kind: 'case', id: i, x, y: place.y + 0.15, z } as const;
		const louder = fadeAt(far, CASES);
		cases.push({ far, source: { ...at, a: pace, b: run - back, c: ground, d: wet, louder } });
	};
}

type Case = { far: number; source: Source };
/** Says the nearest ones. Who is about to be overtaken by the next one fades, so nobody breaks off. */
export function nearest(cases: Case[], say: Say): void {
	cases.sort((a, b) => a.far - b.far);
	const next = cases[ROLL]?.far ?? Number.POSITIVE_INFINITY;
	for (const { far, source } of cases.slice(0, ROLL)) {
		const fades = 30 * (1 - Math.min((next - far) / 3, 1));
		say({ ...source, louder: (source.louder ?? 0) - fades });
	}
}

export function peopleSounds(people: People): Ask {
	const crowd = new Float32Array(SCENES.length);
	const place: Place = { x: 0, y: 0, z: 0, heading: 0 };
	const clusters = Array.from(
		{ length: 6 },
		(): Cluster => ({ x: 0, y: 0, z: 0, many: 0, seated: 0 })
	);
	const talks = SCENES.map((s) =>
		s === 'table' ? 0.8 : s === 'square' || s === 'market' ? 0.5 : 0.22
	);
	const table = SCENES.indexOf('table');

	// Those who sit cost nothing to ask, and may be seated elsewhere at any time.
	const paces = people.list.map(({ loop }) => loop?.pace ?? 0);
	const spare = new Spare(paces.length, Math.max(...paces.map((p) => p * BENDS), 0));
	const cases: Case[] = [];
	const walks = walkers(people, place, cases);
	const gather = (i: number, far: number, here: Here) => {
		// Four corners close by, two halves farther off; the weight fades in and out, never jumps.
		const [dx, dz] = [place.x - here.x, place.z - here.z];
		const inner = Math.min(Math.max((20 - far) / 6, 0), 1);
		const outer = Math.min(Math.max((VOICES - far) / 15, 0), 1) * (1 - inner);
		const kind = people.scene[i]!;
		const put = (c: Cluster, share: number) => {
			const w = share * talks[kind]!;
			c.x += place.x * w;
			c.y += (place.y + 1.4) * w;
			c.z += place.z * w;
			c.many += w;
			if (kind === table) c.seated += share;
		};
		if (inner > 0) put(clusters[(dx > 0 ? 1 : 0) + (dz > 0 ? 2 : 0)]!, inner);
		if (outer > 0) put(clusters[4 + (dx > dz ? 1 : 0)]!, outer);
	};
	return (here, say) => {
		if (here.below || here.above > 160) return;
		crowdAt(here.air, crowd);
		spare.begin(here);
		cases.length = 0;
		for (const c of clusters) c.x = c.y = c.z = c.many = c.seated = 0;
		for (const b of people.blocks) {
			const dx = Math.max(b.minX - here.x, here.x - b.maxX, 0);
			const dz = Math.max(b.minZ - here.z, here.z - b.maxZ, 0);
			if (dx * dx + dz * dz > VOICES * VOICES) continue;
			for (let i = b.from; i < b.to; i++) {
				if (!spare.due(i) || people.rank(i) >= crowd[people.scene[i]!]!) continue;
				people.whereIs(i, here.time, place);
				const far = farFrom(here, place.x, place.y + 1, place.z);
				if (paces[i]!) spare.keep(i, far - VOICES - ASIDE);
				if (far > VOICES) continue;
				if (far < Math.max(CASES, STEPS)) walks(i, far, here, say);
				if (people.list[i]!.kind === 'adult') gather(i, far, here);
			}
		}
		nearest(cases, say);
		clusters.forEach((c, id) => {
			if (c.many < 0.4) return;
			const at = { x: c.x / c.many, y: c.y / c.many, z: c.z / c.many };
			const lively = 0.35 + 0.4 * Math.min(c.seated / 30, 1);
			say({ kind: 'murmur', id, ...at, a: c.many, b: lively } satisfies Source);
			if (c.seated > 1) say({ kind: 'table', id, ...at, y: at.y - 0.6, a: c.seated / 3.2 });
		});
	};
}
