// Who is on the bridge. On warm evenings dozens sit on the broad feet of the arches with their
// legs towards the tracks and wait for the sun to go down; others lean on the railing, walk over,
// or stand on the platform below and look along the rails for their train.
import type { Pt } from '../../../city/geo';
import { type Person, someone } from '../../people/crowd';
import type { Loop, Ways } from '../../people/loops';
import { chance } from '../../people/random';
import { SEAT, upper } from '../bridge/shape';
import { ARCH, at, EDGE, HEADING, RAMPS, SPAN, SPANS, street } from '../plan';
import { edges, HIGH, isOpen } from '../platform/plan';
import { RAIL } from '../field/tracks';

/** Everyone of the bridge comes from this number on, so nobody has a twin in the city. */
const SEED = 7_900_000;
/** The people's code sits everybody on a seat 45 cm high with the feet at nought. */
const CHAIR = 0.45;
const WEST = HEADING - Math.PI / 2;

/** Metres from the middle of a pier to those who sit side by side on its plate. */
const ROW = [0.31, 0.93] as const;
/** On the plate between two arches side by side, and one on each slope beside it. */
function sitters(): Person[] {
	const out: Person[] = [];
	const put = (s: number, t: number, over: number, seed: number, rank: number, way: number) => {
		const [x, z] = at(s, t);
		const luck = chance(seed, 6);
		out.push(
			someone(seed, {
				...{ x, z, y: over - CHAIR, rank: Math.min(rank, 0.98), place: 'park', seated: true },
				heading: way,
				doing: luck < 0.42 ? 'sit' : luck < 0.76 ? 'rest' : 'dine',
				arms:
					luck < 0.1 ? 'phone' : luck > 0.92 ? 'photo' : luck > 0.68 && luck < 0.76 ? 'folded' : ''
			})
		);
	};
	for (let i = 0; i <= SPANS; i++)
		for (const side of [-1, 1])
			for (const way of [-1, 1]) {
				const seed = SEED + i * 64 + (side > 0 ? 32 : 0) + (way > 0 ? 8 : 0);
				// The first and the last plate are only half as long.
				if (i * SPAN + way < 0 || i * SPAN + way > SPAN * SPANS) continue;
				const late = side > 0 ? 0.25 : 0;
				ROW.forEach((off, k) => {
					const one = seed + k;
					const own = off + (chance(one, 1) - 0.5) * 0.08 + (i % SPANS ? 0 : 0.12);
					// Most look west; on the eastern arches many turn to the pavement and the towers.
					const west = side < 0 || chance(one, 4) < 0.35;
					const lean = 0.1 + 0.05 * chance(one, 5);
					// Neighbours turn to each other a little, as people do who talk.
					const turn = (k ? -way : way) * (west ? 1 : -1) * 0.28 + (chance(one, 7) - 0.5) * 0.5;
					const face = (west ? WEST : WEST + Math.PI) + turn;
					const t = side * ARCH + (west ? -lean : lean);
					put(i * SPAN + way * own, t, SEAT, one, 0.06 + 0.5 * chance(one, 2) + late, face);
				});
				// Who comes late climbs higher and leans against the rising iron, feet down the slope.
				const one = seed + 4;
				const off = 2.28 + 0.3 * chance(one, 1);
				const face = (way > 0 ? HEADING + Math.PI : HEADING) + (chance(one, 7) - 0.5) * 0.16;
				const rank = 0.2 + 0.5 * chance(one, 2) + late;
				put(i * SPAN + way * off, side * ARCH, upper(off / SPAN) + 0.08, one, rank, face);
			}
	return out;
}

/** At the western railing, alone and in twos, some with a phone held up to the sun. */
function standing(): Person[] {
	const out: Person[] = [];
	for (let n = 0; n < 34; n++) {
		const seed = SEED + 2000 + n;
		const s = 5 + ((n + chance(seed, 1) * 0.7) / 34) * 166;
		if (isOpen(s, -1) || isOpen(s - 1.4, -1) || isOpen(s + 1.4, -1)) continue;
		const two = chance(seed, 2) < 0.4;
		for (let k = 0; k < (two ? 2 : 1); k++) {
			const [x, z] = at(s + k * 0.7, -(EDGE - 0.42 - 0.12 * chance(seed, 3 + k)));
			const luck = chance(seed, 8 + k);
			out.push(
				someone(seed + k * 500, {
					...{ x, z, place: 'market', rank: chance(seed, 5) },
					heading: WEST + (two ? (k ? -0.45 : 0.45) : 0) + (chance(seed, 6 + k) - 0.5) * 0.5,
					doing: two && k ? 'talk' : 'stand',
					arms: luck < 0.2 ? 'photo' : luck < 0.38 ? 'folded' : luck < 0.5 ? 'phone' : ''
				})
			);
		}
	}
	return out;
}

/** Along the platform, a step behind the white line. */
function waiting(city: (x: number, z: number) => number, land: (x: number, z: number) => number) {
	return Array.from({ length: 44 }, (_, n): Person => {
		const seed = SEED + 3000 + n;
		const t = -84 + ((n + chance(seed, 1)) / 44) * 148;
		const [a, b] = edges(t);
		const north = chance(seed, 2) < 0.55;
		const s = north ? b - 1.6 - chance(seed, 3) * 1.8 : a + 1.6 + chance(seed, 3) * 1.8;
		const [x, z] = at(s, t);
		const look = north ? HEADING : HEADING + Math.PI;
		const luck = chance(seed, 4);
		return someone(seed, {
			...{ x, z, place: 'square', rank: chance(seed, 5) },
			y: land(x, z) + RAIL + HIGH - city(x, z),
			heading: look + (chance(seed, 6) - 0.5) * 1.8,
			doing: chance(seed, 7) < 0.2 ? 'talk' : 'stand',
			arms: luck < 0.4 ? 'phone' : luck < 0.5 ? 'folded' : ''
		});
	}).filter((p) => Math.abs(p.x - at(126, 0)[0]) > 5.5 || Math.abs(p.z - at(126, 0)[1]) > 9);
}

const STEP = 0.8;
/** One closed way over the bridge: north on the right half of a pavement, back on the left one. */
function ring(ways: Ways, side: 1 | -1, height: (x: number, z: number) => number): Loop {
	const [from, to] = [RAMPS.from + 6, RAMPS.to - 6];
	const all: Pt[] = [];
	const put = (s: number, t: number) => {
		const wave = 0.12 * Math.sin(s * 0.17 + side) + 0.08 * Math.sin(s * 0.061);
		const p = street(s, side * (t + wave));
		all.push([p.x, p.z]);
	};
	const [inner, outer] = side > 0 ? [5.75, 6.55] : [6.55, 5.75];
	for (let s = from; s < to; s += STEP) put(s, outer);
	for (let s = to; s > from; s -= STEP) put(s, inner);
	const start = ways.at.length / 4;
	all.forEach((p, i) => {
		const [a, b] = [all[(i + all.length - 2) % all.length]!, all[(i + 2) % all.length]!];
		ways.at.push(p[0], height(...p), p[1], Math.atan2(b[0] - a[0], a[1] - b[1]));
	});
	const [xs, zs] = [all.map((p) => p[0]), all.map((p) => p[1])];
	const loop: Loop = {
		...{ start, count: all.length, step: STEP, pace: side > 0 ? 1.36 : 1.28 },
		...{ name: `bridge ${side > 0 ? 'east' : 'west'}`, place: 'walk', gates: [] },
		...{ minX: Math.min(...xs), maxX: Math.max(...xs) },
		...{ minZ: Math.min(...zs), maxZ: Math.max(...zs) }
	};
	ways.loops.push(loop);
	return loop;
}

function walkers(ways: Ways, height: (x: number, z: number) => number): Person[] {
	const out: Person[] = [];
	for (const side of [-1, 1] as const) {
		const loop = ring(ways, side, height);
		const long = loop.count * loop.step;
		const count = 46;
		for (let n = 0; n < count; n++) {
			const seed = SEED + 4000 + (side > 0 ? 500 : 0) + n;
			const start = ((n + chance(seed, 1) * 0.6) / count) * long;
			const luck = chance(seed, 2);
			const rank = chance(seed, 3);
			const more = { loop, start, place: 'walk' as const, rank };
			out.push(someone(seed, { ...more, arms: luck < 0.14 ? 'phone' : '', side: 0 }));
			if (luck > 0.72) out.push(someone(seed + 200, { ...more, side: 0.62 }));
		}
	}
	return out;
}

export function everybody(
	city: (x: number, z: number) => number,
	land: (x: number, z: number) => number
): { people: Person[]; ways: Ways } {
	const ways: Ways = { at: [], loops: [] };
	const people = [...sitters(), ...standing(), ...waiting(city, land), ...walkers(ways, city)];
	return { people, ways };
}

type Now = { hour: number; season: string; rain: number; wet: number; snowfall: number };
const curve = (points: readonly (readonly [number, number])[], hour: number): number => {
	for (let i = 1; i < points.length; i++) {
		const [a, b] = [points[i - 1]!, points[i]!];
		if (hour <= b[0]) return a[1] + ((b[1] - a[1]) * (hour - a[0])) / (b[0] - a[0]);
	}
	return points[points.length - 1]![1];
};
/** When the sun goes down, by the city's clock. */
const SUNSET: Record<string, number> = { spring: 19.4, summer: 20.9, autumn: 18.8, winter: 16.7 };

/** Share of the places on the arches that is taken: it peaks with the sunset, rain clears it. */
export function sittingNow({ hour, season, rain, wet, snowfall }: Now): number {
	const mild = { summer: 1, spring: 0.72, autumn: 0.4 }[season] ?? 0;
	const to = hour - (SUNSET[season] ?? 20);
	const share = curve(
		[
			[-24, 0],
			[-12, 0],
			[-8, 0.12],
			[-4, 0.3],
			[-1.6, 0.85],
			[-0.6, 1],
			[0.6, 0.95],
			[1.8, 0.55],
			[3.2, 0.2],
			[5, 0]
		],
		to
	);
	return share * mild * (1 - Math.min(rain * 4 + snowfall * 4 + wet * 0.8, 1));
}
/** Share of the walkers, and of those who wait below. */
export function passingNow({ hour, rain, snowfall }: Now): number {
	const share = curve(
		[
			[0, 0.25],
			[2, 0.05],
			[5, 0.05],
			[7.5, 0.8],
			[10, 0.5],
			[13, 0.55],
			[17.5, 1],
			[21, 0.8],
			[24, 0.25]
		],
		hour
	);
	return share * (1 - 0.45 * Math.min(rain + snowfall * 0.4, 1));
}
