// Where things stand and how many there are, counted in the baked map and in the plan of the
// streets, the way the city itself places them. Whoever cannot be counted gets no number.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { heightField, type HeightMeta } from '../../city/height';
import { readOutlines, Walls } from '../../city/outlines';
import { type Arrays, unpack } from '../../city/pack';
import type { Place, Thing } from '../../library/catalogue';
import { slug } from '../../library/words';
import { ROOT } from './find';

/** What was found out about a thing, by its id. */
export type Findings = Record<string, Partial<Thing>>;
type Say = (trouble: string) => void;
type Pt = readonly [x: number, z: number];

export function asset<M = any>(name: string): { meta: M; arrays: Arrays } {
	const bytes = gunzipSync(readFileSync(`${ROOT}assets/${name}.bin`));
	return unpack<M>(new Uint8Array(bytes).buffer);
}
export const land = () => {
	const { meta, arrays } = asset<HeightMeta>('terrain');
	return heightField(meta, arrays.cm as Int16Array);
};

/** The lake has no stop of its own, and nobody would look for it under 'Chinesischer Turm'. */
const LAKE = { name: 'Kleinhesseloher See', x: 1560, z: -2450, reach: 480 };
const { stopAt } = await import('../../engine/move/stops');
/** What people would say this place is near to. */
export function near(x: number, z: number): string {
	if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.reach) return LAKE.name;
	for (const reach of [150, 400, 900]) {
		const stop = stopAt(x, z, reach);
		if (stop) return stop;
	}
	const [north, east] = [z < -900 ? 'north' : z > 900 ? 'south' : '', x > 900 ? 'east' : 'west'];
	return `${north}${north && Math.abs(x) < 900 ? '' : east} of the centre`;
}

const MOST = 4;
/** The places with the most of them, each at one that really stands there. */
export function placesOf(all: readonly Pt[]): Place[] {
	const by = new Map<string, Pt[]>();
	for (const at of all) {
		const name = near(...at);
		const list = by.get(name);
		if (list) list.push(at);
		else by.set(name, [at]);
	}
	const dense = [...by].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
	return dense.slice(0, MOST).map(([name, list]) => {
		const mean = [0, 1].map((k) => list.reduce((sum, p) => sum + p[k]!, 0) / list.length);
		const off = (p: Pt) => Math.hypot(p[0] - mean[0]!, p[1] - mean[1]!);
		const [x, z] = list.reduce((a, b) => (off(b) < off(a) ? b : a));
		const round = (v: number) => Math.round(v * 10) / 10;
		return { name, x: round(x), z: round(z), often: list.length };
	});
}
const standing = (all: readonly Pt[]): Partial<Thing> => ({
	places: placesOf(all),
	often: all.length
});

/** Points sorted by what stands there. */
class Heaps {
	private readonly by = new Map<string, Pt[]>();
	add(kind: string, at: Pt): void {
		const list = this.by.get(kind);
		if (list) list.push(at);
		else this.by.set(kind, [at]);
	}
	findings = (id: (kind: string) => string): Findings =>
		Object.fromEntries([...this.by].map(([kind, all]) => [id(kind), standing(all)]));
}

async function trees(): Promise<Findings> {
	const { SPECIES } = await import('../../engine/plants/species');
	const { at, trees: sizes, bushAt, bushes } = asset('props').arrays as Record<string, Int32Array>;
	const heaps = new Heaps();
	const count = (points: Int32Array, step: number, of: Int32Array) => {
		for (let i = 0; i < of.length / 3; i++) {
			const [x, z] = [points[i * step + step - 2]!, points[i * step + step - 1]!];
			heaps.add(SPECIES[of[i * 3]!]!, [x / 100, z / 100]);
		}
	};
	// Trees come first among the map's single things: kind, x, z. Bushes have a list of their own.
	count(at!, 3, sizes!);
	count(bushAt!, 2, bushes!);
	return heaps.findings((kind) => `trees.species.${kind}`);
}

async function houses(): Promise<Findings> {
	const { STYLES } = await import('../../engine/facades/styles');
	const { arrays } = asset('buildings');
	const style = arrays.style!;
	const heaps = new Heaps();
	const seen = new Set<number>();
	for (const { i, ring } of readOutlines(arrays)) {
		if (seen.has(i)) continue;
		seen.add(i);
		heaps.add(STYLES[style[i * 4]!]!, ring[0]!);
	}
	return heaps.findings((kind) => `houses.${kind}`);
}

/** The streets furnished as the city does it. Tables, chairs and parasols are taken in for winter. */
async function furniture(): Promise<Findings> {
	const { populate } = await import('../../engine/people/plan');
	const baked = {
		ground: asset('ground'),
		buildings: asset('buildings'),
		props: asset('props'),
		streets: asset('streets'),
		lines: asset('lines')
	};
	const walls = new Walls(readOutlines(baked.buildings.arrays));
	const { things, people } = populate({ baked, height: land(), walls });
	const heaps = new Heaps();
	const summer = new Set<string>();
	for (const { kind, x, z, summer: stored } of things) {
		heaps.add(kind, [x, z]);
		if (stored) summer.add(kind);
	}
	const id = (kind: string) => `engine/people/catalog.ts/${kind}`;
	const out = heaps.findings(id);
	for (const kind of summer) out[id(kind)]!.seasons = ['spring', 'summer', 'autumn'];
	out.people = standing(people.map(({ x, z }): Pt => [x, z]));
	return out;
}

async function stations(): Promise<Findings> {
	const { halls } = asset('under').meta as {
		halls: { place: string; platforms: { ring: [number, number][] }[] }[];
	};
	return Object.fromEntries(
		halls.map(({ place, platforms }) => {
			const all = platforms.flatMap(({ ring }) => ring);
			const mean = (k: 0 | 1) => all.reduce((sum, p) => sum + p[k], 0) / all.length;
			return [`stations.${slug(place)}`, standing([[mean(0), mean(1)]])];
		})
	);
}

async function bridges(): Promise<Findings> {
	const { DECKS } = await import('../../engine/riverside/decks');
	return Object.fromEntries(
		DECKS.map(({ name, from, to }) => {
			const middle: Pt = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
			return [`bridges:${name}`, standing([middle])];
		})
	);
}

/** Boats lie at the hire of the Kleinhesseloher See, whichever kinds the moorings are given to. */
async function boats(): Promise<Findings> {
	const { HIRE } = await import('../../engine/lake/place');
	return { 'family:boats': { places: placesOf(HIRE.moorings.map(({ x, z }): Pt => [x, z])) } };
}

/** Everything that can be counted. What fails is told, and its things simply have no number. */
export async function count(say: Say = console.warn): Promise<Findings> {
	const out: Findings = {};
	for (const counted of [trees, houses, furniture, stations, bridges, boats])
		try {
			Object.assign(out, await counted());
		} catch (error) {
			say(`${counted.name} are not counted: ${(error as Error).message}`);
		}
	return out;
}

/** Every name findings may use for a thing: its family, its name or key there, its table, its id. */
function namesOf({ family, name, id, slot, from }: Thing): string[] {
	const key = (slot ?? id).split('.').at(-1);
	const tables = from.map((path) => `${path}/${key}`);
	return [`family:${family}`, `${family}:${name}`, `${slug(family)}.${key}`, ...tables, id];
}
const AT_THE_LAKE = /^engine\/(?:lake|play\/boats)\//;

/** Lays the findings over the things. What stands at the lake is found there, counted or not. */
export function dress(things: readonly Thing[], found: Findings): Thing[] {
	return things.map((thing) => {
		// A kept version stands nowhere until it is chosen, but it may have been weighed.
		const more = thing.plug
			? found[thing.id]
			: Object.assign({}, ...namesOf(thing).map((n) => found[n]));
		const all: Thing = { ...thing, ...more };
		const places = all.places.map((p) => (p.name ? p : { ...p, name: near(p.x, p.z) }));
		const made = all.from.filter((path) => path.startsWith('engine/'));
		if (!places.length && made.length && made.every((path) => AT_THE_LAKE.test(path)))
			places.push({ name: LAKE.name, x: LAKE.x, z: LAKE.z, often: 1 });
		return { ...all, places };
	});
}
