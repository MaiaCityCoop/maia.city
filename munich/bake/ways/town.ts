// What the search for ways has to know about the town: who stands at a point, where a front is
// straight, which houses nobody may cut, where stairs lie and where the map draws a way in.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import { type Outline, readOutlines } from '../../city/outlines';
import { type Arrays, unpack } from '../../city/pack';
import { type House, readHouses } from '../../engine/facades/houses';
import { frontsOf, type Front } from '../../engine/facades/layout';
import { standing } from '../../engine/isar/north/stand/replaced';
import { kioskOf } from '../../engine/isar/stand';
import { enter, WAYS } from '../../engine/landmarks/passages';
import { atLake, bodiesOf, replaced } from '../../engine/landmarks/replaced';
import { bodiesHere } from '../../engine/places/replaced';
import { replacedHere } from '../../engine/riverside/replaced';

const BIN = 16;
const key = (x: number, z: number) => Math.floor(x / BIN) * 65536 + Math.floor(z / BIN);

/** Things by the squares they touch. */
export class Bins<T> {
	private readonly bins = new Map<number, T[]>();
	put(item: T, minX: number, minZ: number, maxX = minX, maxZ = minZ): void {
		for (let i = Math.floor(minX / BIN); i <= Math.floor(maxX / BIN); i++)
			for (let j = Math.floor(minZ / BIN); j <= Math.floor(maxZ / BIN); j++) {
				const bin = this.bins.get(i * 65536 + j);
				if (bin) bin.push(item);
				else this.bins.set(i * 65536 + j, [item]);
			}
	}
	at(x: number, z: number): readonly T[] {
		return this.bins.get(key(x, z)) ?? NONE;
	}
	near(x: number, z: number, r: number): T[] {
		const out = new Set<T>();
		for (let i = Math.floor((x - r) / BIN); i <= Math.floor((x + r) / BIN); i++)
			for (let j = Math.floor((z - r) / BIN); j <= Math.floor((z + r) / BIN); j++)
				for (const it of this.bins.get(i * 65536 + j) ?? NONE) out.add(it);
		return [...out];
	}
}
const NONE: never[] = [];

/** A front, and where each of its stretches begins on it. */
export type Face = { front: Front; starts: number[] };
export type Body = {
	h: House;
	/** x, z of every corner, ring after ring, and where each ring begins. */
	rings: Pt[][];
	/** A landmark, a church, or a house some place brings itself: nobody cuts through it. */
	shut: boolean;
	/** Parts of one building draw the same number. */
	kin: number;
	/** The same rings with the ways cut that a model brings itself: the yards behind are open. */
	open?: Pt[][];
};

/** The landmarks that have ways of their own, as they are once those are cut. */
function entered(list: readonly Outline[]): Map<number, Pt[][]> {
	const out = new Map<number, Pt[][]>();
	for (const [name, ways] of Object.entries(WAYS))
		for (const body of bodiesOf(name, list)) {
			// A house gives its corners when asked; a copy of its fields would have none.
			const own = { ...body, ring: body.ring };
			enter(own, ways);
			out.set(body.i, [own.ring]);
		}
	return out;
}

type Under = {
	plans: { entrances: { ring: Pt[]; indoors: boolean }[] }[];
	mouths: { top: Pt; down: Pt; run: number; wide: number }[];
};
/** Points all over the stairs that lead down to trains, where they are baked. */
export function wellsOf(assets: string): Pt[] {
	const file = `${assets}under.bin`;
	if (!existsSync(file)) return [];
	const bytes = new Uint8Array(gunzipSync(readFileSync(file)));
	const { plans, mouths } = unpack<Under>(bytes.buffer).meta;
	const out: Pt[] = [];
	const spread = (a: Pt, b: Pt, d: Pt) => {
		for (let i = 0; i <= 8; i++)
			for (let j = 0; j <= 4; j++) {
				const [s, t] = [i / 8, j / 4];
				out.push([a[0] + b[0] * s + d[0] * t, a[1] + b[1] * s + d[1] * t]);
			}
	};
	for (const { ring, indoors } of plans.flatMap((p) => p.entrances)) {
		if (indoors) continue;
		const [a, b, , d] = ring as [Pt, Pt, Pt, Pt];
		spread(a, [b[0] - a[0], b[1] - a[1]], [d[0] - a[0], d[1] - a[1]]);
	}
	for (const { top, down, run, wide } of mouths) {
		const a: Pt = [top[0] + (down[1] * wide) / 2, top[1] - (down[0] * wide) / 2];
		spread(a, [down[0] * run, down[1] * run], [-down[1] * wide, down[0] * wide]);
	}
	return out;
}

const inRing = (ring: readonly Pt[], x: number, z: number) => {
	let hit = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [a, b] = [ring[i]!, ring[j]!];
		if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0])
			hit = !hit;
	}
	return hit;
};

/** A church itself, not the low cloister or the parish house built onto it. */
export const isChurch = (h: House) => h.style === 'solemn' && h.eaves > 9.5;

function holds({ rings }: Body, x: number, z: number): boolean {
	let hit = false;
	for (const ring of rings) if (inRing(ring, x, z)) hit = !hit;
	return hit;
}

/** Houses other places bring themselves, and the models everyone knows. */
export function untouched(list: readonly Outline[]): Set<number> {
	const gone = new Set(replaced(list));
	for (const theirs of [atLake, standing, kioskOf, replacedHere, bodiesHere])
		for (const i of theirs(list)) gone.add(i);
	return gone;
}

export type Files = {
	buildings: Arrays;
	streets: { meta: { kinds: string[] }; arrays: Arrays };
	/** Corners of the stairs down to the stations. */
	wells: readonly Pt[];
	height: HeightAt;
};
/** Ways one takes on foot or with a bicycle or a delivery; only those lead into yards. */
const SMALL = /^(service|footway|path|pedestrian|living_street|cycleway|track|steps)$/;

export class Town {
	readonly bodies: Body[] = [];
	private readonly bins = new Bins<Body>();
	/** Ends of the ways on the map, where a passage through a house was cut off. */
	readonly ends = new Bins<Pt>();
	/** Points on stairs, half a metre apart. */
	readonly stairs = new Bins<Pt>();
	readonly height: HeightAt;

	constructor({ buildings, streets, wells, height }: Files) {
		this.height = height;
		const list = readOutlines(buildings);
		const gone = untouched(list);
		const opened = entered(list);
		for (const h of readHouses(buildings)) {
			// An archway high enough lets everybody through already.
			if (h.bottom >= 2) continue;
			const rings = h.rings.map((ring) => ring.map((s): Pt => [s.ax, s.az]));
			const shut = gone.has(h.i) || isChurch(h);
			const body = { h, rings, shut, kin: h.seed, open: opened.get(h.i) };
			this.bodies.push(body);
			const [xs, zs] = [0, 1].map((k) => rings[0]!.map((p) => p[k]!)) as [number[], number[]];
			this.bins.put(body, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
		}
		this.map(streets);
		for (const p of wells) this.stairs.put(p, ...p);
	}

	private map({ meta, arrays }: Files['streets']): void {
		const [info, points] = [arrays.info!, arrays.points!];
		for (let at = 0, p = 0; at < info.length; at += 5) {
			const kind = meta.kinds[info[at]!]!;
			const line = Array.from(
				{ length: info[at + 4]! },
				(_, k): Pt => [points[(p + k) * 2]! / 100, points[(p + k) * 2 + 1]! / 100]
			);
			p += line.length;
			if (!SMALL.test(kind) || line.length < 2) continue;
			for (const end of [line[0]!, line.at(-1)!]) this.ends.put(end, ...end);
			if (kind !== 'steps') continue;
			for (let k = 1; k < line.length; k++) {
				const [a, b] = [line[k - 1]!, line[k]!];
				const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2);
				for (let i = 0; i <= n; i++) {
					const s: Pt = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
					this.stairs.put(s, ...s);
				}
			}
		}
	}

	/** Whose wall or room this is, or undefined in the open. */
	who(x: number, z: number): Body | undefined {
		return this.bins.at(x, z).find((body) => holds(body, x, z));
	}

	/** Every house in the patch of points given: some lie over each other on the map. */
	crossed(points: readonly Pt[]): Body[] {
		const out = new Set<Body>();
		for (const [x, z] of points)
			for (const body of this.bins.at(x, z)) if (!out.has(body) && holds(body, x, z)) out.add(body);
		return [...out];
	}

	/** Metres to the nearest of these points, up to `most`. */
	static off(points: Bins<Pt>, x: number, z: number, most: number): number {
		let best = most;
		for (const p of points.near(x, z, most)) best = Math.min(best, Math.hypot(p[0] - x, p[1] - z));
		return best;
	}

	facesOf({ h }: Body): Face[] {
		return frontsOf(h).map((front) => {
			let u = 0;
			const starts = front.stretches.map((s) => (u += s.length) - s.length);
			return { front, starts };
		});
	}
}
