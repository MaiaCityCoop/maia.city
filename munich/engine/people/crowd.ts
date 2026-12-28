// Who is in the city: one row per person, with a lane or a fixed spot, a rank that says how busy
// it must be for them to come out, and a seed for everything about their looks.
import { made } from '../render/queue';
import { type Place, PLACES } from './chains';
import { type Loop, meetsGreen, type Ways } from './loops';
import { chance } from './random';

export type Kind = 'adult' | 'child' | 'dog' | 'pram' | 'wheelchair';
export type Person = {
	kind: Kind;
	/** A walker's loop, or null for someone who stays where they are. */
	loop: Loop | null;
	/** Metres along the loop at second 0, and to the side of it (right of the way is positive). */
	start: number;
	side: number;
	x: number;
	z: number;
	/** For people who stay: height of what they sit or stand on is added to the ground. */
	y: number;
	heading: number;
	/** What someone who stays is doing, by the name of the movement. */
	doing: string;
	/** Arms of their own, or ''. */
	arms: string;
	place: Scene;
	/** 0 comes out first, 1 only when it is fullest. */
	rank: number;
	seed: number;
	/** In a table or market seat: no umbrella, no coat bag. */
	seated: boolean;
};

/** The last three are in the yards: on balconies and at back doors, children, craftsmen. */
export const SCENES = [
	...PLACES,
	...(['square', 'table', 'market'] as const),
	...(['home', 'play', 'work'] as const)
] as const;
export type Scene = (typeof SCENES)[number];

/** People per metre of lane when it is fullest. */
const DENSITY: Record<Place, number> = {
	shop: 0.1,
	old: 0.06,
	walk: 0.05,
	park: 0.026,
	yard: 0.004
};
/** The least space between two people in a lane. */
const APART = 1.35;

export const someone = (seed: number, more: Partial<Person>): Person => ({
	kind: 'adult',
	loop: null,
	start: 0,
	side: 0,
	x: 0,
	z: 0,
	y: 0,
	heading: 0,
	doing: 'stand',
	arms: '',
	place: 'square',
	rank: chance(seed, 2),
	seed,
	seated: false,
	...more
});

/** What those who stand about do with their hands; whoever talks needs the right one. */
export function idleArms(seed: number, doing: string): string {
	const what = chance(seed, 35);
	if (doing === 'talk') return what < 0.22 ? 'hip' : '';
	if (doing !== 'stand') return '';
	const ways = [0.15, 'folded', 0.32, 'pockets', 0.38, 'behind', 0.48, 'hip', 0.56, 'phone'];
	const at = ways.findIndex((w) => typeof w === 'number' && what < w);
	return at < 0 ? '' : (ways[at + 1] as string);
}

/** One, two or three who walk together, or one with a dog, a pram or a wheelchair. */
function party(loop: Loop, start: number, seed: number): Person[] {
	const kind = chance(seed, 1);
	const base = { loop, start, place: loop.place, rank: chance(seed, 2) };
	const one = (more: Partial<Person>, n = 0) => someone(seed * 8 + n, { ...base, ...more });
	if (kind < 0.1 && loop.pairs)
		return [
			one({ side: -0.29, arms: 'handRight' }),
			one({ side: 0.29, arms: 'handLeft', start: start + (chance(seed, 3) - 0.5) * 0.06 }, 1)
		];
	if (kind < 0.26 && loop.pairs)
		return [
			one({ side: -0.3 }),
			one({ side: 0.3, start: start + (chance(seed, 3) - 0.5) * 0.3 }, 1)
		];
	if (kind < 0.31 && loop.pairs)
		return [
			one({ side: -0.31 }),
			one({ side: 0.29, start: start + 0.1 }, 1),
			one({ kind: 'child', side: 0.05, start: start + 1 }, 2)
		];
	// Where it is narrow a child walks ahead of one.
	if (kind > 0.26 && kind < 0.31) return [one({}), one({ kind: 'child', start: start + 1 }, 1)];
	if (kind > 0.31 && kind < 0.35) return [one({ kind: 'pram', arms: 'push' })];
	if (kind > 0.35 && kind < (loop.place === 'park' || loop.place === 'walk' ? 0.41 : 0.375))
		return [
			one({ side: -0.1, arms: 'carry' }),
			// Where it is narrow the dog walks ahead.
			one(
				{
					kind: 'dog',
					...(loop.pairs ? { side: 0.36, start: start + 0.35 } : { side: 0.08, start: start + 0.8 })
				},
				1
			)
		];
	if (kind > 0.41 && kind < 0.418) return [one({ kind: 'wheelchair', arms: 'wheels' })];
	return [one({ side: (chance(seed, 4) - 0.5) * 0.16 })];
}

export const fillLoops = (ways: Ways): Person[] => made(filling(ways));

/** The same step by step, loop by loop. */
export function* filling(ways: Ways): Generator<void, Person[]> {
	const people: Person[] = [];
	for (const [l, loop] of ways.loops.entries()) {
		const long = loop.count * loop.step;
		const gap = 1 / (DENSITY[loop.place] * (loop.busy ?? 1));
		// Most of a loop with lights is lost to red, so its slots are packed closer to begin with.
		const scale = loop.gates.length ? 0.5 : 1;
		let at = chance(l, 20) * gap * scale;
		for (let n = 0; at < long - APART * 1.5; n++) {
			const seed = l * 4096 + n;
			if (meetsGreen(loop, at) && meetsGreen(loop, at + 1)) {
				const group = party(loop, at, seed);
				people.push(...group);
				at += group.length > 2 || group[0]!.kind !== 'adult' ? 0.9 : 0;
			}
			const more = Math.min(-Math.log(1 - chance(seed, 21) * 0.98), 4);
			at += APART + Math.max(gap - APART, 0) * scale * more;
		}
		yield;
	}
	return people;
}

/** How full the city is over the day, 0 to 1, as straight lines between hours. */
const DAY: Record<Scene, readonly (readonly [number, number])[]> = {
	shop: [
		[0, 0.06],
		[2, 0.015],
		[4, 0.004],
		[6, 0.03],
		[8, 0.16],
		[10, 0.45],
		[12, 0.75],
		[14, 0.8],
		[17, 1],
		[19, 0.75],
		[20.5, 0.42],
		[22, 0.22],
		[24, 0.06]
	],
	old: [
		[0, 0.1],
		[2, 0.03],
		[4, 0.004],
		[6, 0.03],
		[8, 0.3],
		[10, 0.45],
		[12.5, 0.8],
		[15, 0.75],
		[18, 1],
		[21, 0.6],
		[23, 0.25],
		[24, 0.1]
	],
	walk: [
		[0, 0.07],
		[2, 0.02],
		[4, 0.006],
		[6, 0.12],
		[8, 0.8],
		[10, 0.5],
		[12.5, 0.8],
		[15, 0.6],
		[17.5, 1],
		[20, 0.5],
		[23, 0.15],
		[24, 0.07]
	],
	park: [
		[0, 0.02],
		[4, 0.002],
		[6, 0.08],
		[9, 0.35],
		[13, 0.8],
		[17, 1],
		[20, 0.6],
		[22, 0.12],
		[24, 0.02]
	],
	yard: [
		[0, 0.05],
		[4, 0.0],
		[7, 0.5],
		[12, 1],
		[18, 0.8],
		[22, 0.2],
		[24, 0.05]
	],
	square: [
		[0, 0.05],
		[2, 0.012],
		[4, 0.0],
		[8, 0.1],
		[10, 0.5],
		[11, 1],
		[12.2, 1],
		[13, 0.8],
		[17, 1],
		[20, 0.6],
		[22, 0.25],
		[24, 0.05]
	],
	table: [
		[0, 0.03],
		[1, 0],
		[8, 0],
		[9.5, 0.3],
		[12.5, 0.95],
		[15, 0.6],
		[18, 0.85],
		[20, 1],
		[22, 0.6],
		[24, 0.03]
	],
	market: [
		[0, 0],
		[8, 0],
		[10, 0.3],
		[12.5, 1],
		[15, 0.7],
		[18, 0.9],
		[19.5, 0.6],
		[21, 0.05],
		[24, 0]
	],
	home: [
		[0, 0.05],
		[1, 0],
		[7, 0],
		[9, 0.35],
		[13, 0.5],
		[16, 0.6],
		[18.5, 1],
		[21, 0.75],
		[24, 0.05]
	],
	play: [
		[0, 0],
		[10, 0],
		[12, 0.2],
		[14, 0.7],
		[15.5, 1],
		[17.8, 1],
		[19.5, 0.25],
		[20.5, 0],
		[24, 0]
	],
	work: [
		[0, 0],
		[7, 0],
		[8, 0.7],
		[10, 1],
		[12, 1],
		[13, 0.4],
		[14, 1],
		[16.5, 0.9],
		[18, 0.25],
		[19, 0],
		[24, 0]
	]
};

function onDay(scene: Scene, hour: number): number {
	const list = DAY[scene];
	for (let i = 1; i < list.length; i++) {
		const [a, b] = [list[i - 1]!, list[i]!];
		if (hour <= b[0]) return a[1] + ((b[1] - a[1]) * (hour - a[0])) / (b[0] - a[0]);
	}
	return list[list.length - 1]![1];
}

type Sky = { hour: number; season: string; rain: number; snowfall: number };
/** The share of everyone who could be there that is, for each scene. */
export function crowdAt(
	sky: Sky,
	out: Float32Array = new Float32Array(SCENES.length)
): Float32Array {
	const cold = sky.season === 'winter' ? 1 : sky.season === 'summer' ? 0 : 0.35;
	const foul = Math.min(sky.rain + sky.snowfall * 0.5, 1);
	for (let i = 0; i < SCENES.length; i++) {
		const scene = SCENES[i]!;
		const outside =
			scene === 'table' || scene === 'market'
				? 1
				: ['square', 'park', 'home', 'play'].includes(scene)
					? 0.6
					: 0.25;
		// In winter the tables and chairs of the cafes are put away.
		const chill = scene === 'table' && cold === 1 ? 0 : 1 - outside * 0.8 * cold;
		out[i] = onDay(scene, sky.hour) * chill * (1 - (0.3 + 0.68 * outside) * foul);
	}
	return out;
}
