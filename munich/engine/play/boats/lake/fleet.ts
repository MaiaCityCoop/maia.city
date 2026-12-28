// The boats out on the lake. Everyone has a round of their own: along the shore, around an island,
// a small one in the middle, one in helpless circles, one asleep and adrift. Rounds and starting
// times are tried until nobody ever comes near a bank or another boat; after that a boat's place
// is a plain function of time that comes back to its beginning.
import { ISLANDS, toBank } from '../../../lake/place';
import { ripple } from '../../../lake/shore/ripple';
import { swing } from '../../../move/wish';
import type { Season, Weather } from '../../../../film/types';
import { between, chance, clamp } from '../../../people/random';
import { made } from '../../../render/queue';
import { BERTHS } from './berths';
import type { Kind } from './boats';
import type { Float } from './float';

export type Crew = 'couple' | 'family' | 'friends' | 'alone' | 'asleep' | 'circles';
type Round = {
	kind: Kind;
	crew: Crew;
	/** Middle, size, how often it goes round in one period, its shape and its rests. */
	x: number;
	z: number;
	size: number;
	laps: number;
	from: number;
	bends: readonly (readonly [number, number, number])[];
	rests: readonly (readonly [number, number, number])[];
	seed: number;
};

/** Seconds until everything begins anew. */
const PERIOD = 720;
const MOST = 30;
const TURN = Math.PI * 2;
/** Metres between two boats' middles, and from a middle to the bank and to the boats at rest. */
const APART = 5.2;
const SHY = 3.2;
const HARBOUR = 6.5;

const CREWS: readonly (readonly [Kind, Crew])[] = [
	['row', 'couple'],
	['pedal', 'family'],
	['row', 'friends'],
	['pedal', 'couple'],
	['row', 'circles'],
	['pedal', 'friends'],
	['row', 'asleep'],
	['row', 'family'],
	['pedal', 'couple'],
	['row', 'alone']
];
const AGAIN: Partial<Record<Crew, Crew>> = { asleep: 'couple', circles: 'friends' };
/** Places people like: open water in the south, middle and north, and around each island. */
const REACHES = [
	[1590, -2420, 34],
	[1560, -2300, 30],
	[1622, -2560, 24],
	[1500, -2440, 34],
	[1640, -2600, 22],
	[1600, -2500, 26],
	[1520, -2620, 26],
	[1570, -2650, 26],
	[1540, -2380, 30],
	[1610, -2350, 24]
] as const;

/** How many boats are out. */
export function howMany(season: Season, weather: Weather, hour: number): number {
	const year = { spring: 0.62, summer: 1, autumn: 0.5, winter: 0 }[season];
	const sky = { clear: 1, cloudy: 0.72, overcast: 0.55, fog: 0.4, rain: 0.12, storm: 0, snow: 0 }[
		weather as string
	];
	// The hire opens at ten; the last ones come in at dusk.
	const day = clamp((hour - 9.8) / 2.6, 0, 1) * clamp((20.9 - hour) / 2.2, 0, 1);
	const all = MOST * year * (sky ?? 0.7) * day;
	return all < 1 ? 0 : Math.round(clamp(all, sky && sky > 0.3 ? 12 : 2, MOST));
}

type Place = { x: number; z: number; tx: number; tz: number };
/** A round's place and direction at an angle of it. */
function on(r: Round, a: number, out: Place): Place {
	let [far, bend] = [r.size, 0];
	for (const [k, share, phase] of r.bends) {
		far += r.size * share * Math.cos(k * a + phase);
		bend -= r.size * share * k * Math.sin(k * a + phase);
	}
	const [cos, sin] = [Math.cos(a), Math.sin(a)];
	out.x = r.x + far * cos;
	out.z = r.z + far * sin;
	out.tx = bend * cos - far * sin;
	out.tz = bend * sin + far * cos;
	return out;
}
const way: Place = { x: 0, z: 0, tx: 0, tz: 0 };

/** Rounds that have been found, by how many were asked for: they are always the same. */
const known = new Map<number, readonly Round[]>();
/** Looks for them, a few tries at a time. */
export function* roundsOf(most = MOST): Generator<void, readonly Round[]> {
	const old = known.get(most);
	if (old) return old;
	const samples = Math.round(PERIOD / 2.5);
	const rounds: Round[] = [];
	const kept: Float32Array[] = [];
	for (let i = 0; i < most; i++) {
		let found: { round: Round; path: Float32Array } | null = null;
		for (let go = 0; go < 400 && !found; go++) {
			const round = think(i, go);
			const path = trace(round, samples);
			if (path && kept.every((other) => apart(path, other))) found = { round, path };
			if (go % 6 === 5) yield;
		}
		if (!found) break;
		rounds.push(found.round);
		kept.push(found.path);
		yield;
	}
	known.set(most, rounds);
	return rounds;
}

function think(i: number, go: number): Round {
	const r = (salt: number) => chance(i * 977 + go, salt);
	const [kind, first] = CREWS[i % CREWS.length]!;
	// One asleep and one that only turns are enough for a lake.
	const crew = i < CREWS.length ? first : (AGAIN[first] ?? first);
	const lazy = crew === 'asleep' || crew === 'circles';
	const isle = !lazy && r(1) < 0.3 ? ISLANDS[Math.floor(r(2) * ISLANDS.length)]! : null;
	const [cx, cz, wide] = REACHES[Math.floor(r(3) * REACHES.length)]!;
	const size = lazy ? 3.2 + r(4) * 1.6 : isle ? 34 + r(4) * 34 : 9 + r(4) * wide * 0.8;
	// So many laps that the pace is that of people in no hurry.
	const slow = kind === 'row' ? 0.4 + 0.18 * r(5) : 0.34 + 0.14 * r(5);
	const laps =
		crew === 'asleep'
			? 1
			: crew === 'circles'
				? 17
				: Math.max(Math.round((slow * PERIOD) / (TURN * size)), 1);
	return {
		...{ kind, crew, size, seed: i },
		x: isle ? isle.middle[0] : cx + (r(6) - 0.5) * wide * 1.4,
		z: isle ? isle.middle[1] : cz + (r(7) - 0.5) * wide * 1.4,
		laps: laps * (r(8) < 0.5 ? 1 : -1),
		from: r(9) * TURN,
		bends: lazy
			? [[2, 0.12, r(10) * TURN]]
			: [
					[2, 0.24 * r(10), r(11) * TURN],
					[3, 0.1 * r(12), r(13) * TURN]
				],
		// They stop to talk, to look, to eat; the pace swells and falls with it.
		rests: [2, 5].map((k) => [k, laps / k, r(14 + k) * TURN] as const)
	};
}

function trace(round: Round, samples: number): Float32Array | null {
	const path = new Float32Array(samples * 2);
	for (let s = 0; s < samples; s++) {
		const { x, z } = on(round, angle(round, (s / samples) * PERIOD), way);
		if (toBank(x, z) > -SHY || BERTHS.some((b) => near(b.x - x, b.z - z, HARBOUR))) return null;
		path[s * 2] = x;
		path[s * 2 + 1] = z;
	}
	return path;
}

export class Fleet {
	readonly period = PERIOD;
	readonly rounds: readonly Round[];
	/** How far the player has shoved each boat from its round, metres. */
	readonly shoved: Float32Array;
	/** What the last at() found: metres a second, and how fast it turns. */
	speed = 0;
	turning = 0;
	/** Metres it has gone since its round began. */
	gone = 0;

	constructor(most = MOST) {
		this.rounds = made(roundsOf(most));
		this.shoved = new Float32Array(this.rounds.length * 2);
	}

	get count(): number {
		return this.rounds.length;
	}

	/** Where boat `i` is at a second, and how it lies there. */
	at(i: number, time: number, out: Float): Float {
		const r = this.rounds[i]!;
		const a = angle(r, time);
		const rate = pace(r, time);
		on(r, a, way);
		const sign = Math.sign(r.laps);
		const long = Math.hypot(way.tx, way.tz);
		const heading = Math.atan2(way.tx * sign, -way.tz * sign);
		this.speed = Math.max(rate * sign, 0) * long;
		this.gone = Math.abs(a - r.from) * r.size;
		out.x = way.x + this.shoved[i * 2]!;
		out.z = way.z + this.shoved[i * 2 + 1]!;
		const own = chance(i, 21) * TURN;
		if (r.crew === 'asleep') out.yaw = own + 0.7 * Math.sin((time / PERIOD) * TURN * 3 + own);
		// Nobody rows quite straight: the bow swings a little with every other stroke.
		else out.yaw = heading + 0.05 * Math.sin((time / PERIOD) * TURN * 97 + own);
		on(r, a + sign * 0.02, way);
		const next = Math.atan2(way.tx * sign, -way.tz * sign);
		this.turning = (swing(heading, next) / 0.02) * Math.abs(rate);
		this.lie(i, time, out);
		return out;
	}

	/** On the ripple, rocking with those aboard. */
	private lie(i: number, time: number, out: Float): void {
		const [ax, az] = [Math.sin(out.yaw), -Math.cos(out.yaw)];
		const fore = ripple(out.x + ax * 1.4, out.z + az * 1.4, time);
		const aft = ripple(out.x - ax * 1.4, out.z - az * 1.4, time);
		const phase = chance(i, 22) * TURN;
		const beat = (n: number) => Math.sin((time * TURN) / n + phase * n);
		out.y = (fore + aft) / 2 + 0.004 * beat(1.7);
		out.pitch = (fore - aft) * 0.35 + 0.004 + 0.012 * Math.min(this.speed, 1.2) * beat(2.4);
		out.roll =
			between(0.012, 0.022, chance(i, 23)) * beat(1.43) * (0.55 + 0.45 * beat(11)) +
			(chance(i, 24) - 0.5) * 0.035 -
			this.turning * this.speed * 0.02;
	}
}

const angle = (r: Round, time: number): number => {
	const t = (((time % PERIOD) + PERIOD) % PERIOD) / PERIOD;
	let a = r.laps * TURN * t;
	const sign = Math.sign(r.laps);
	for (const [k, much, phase] of r.rests) a += (sign * much * Math.sin(k * TURN * t + phase)) / 2;
	return r.from + a;
};
/** Radians of its round a second. */
const pace = (r: Round, time: number): number => {
	const t = time / PERIOD;
	let v = r.laps;
	const sign = Math.sign(r.laps);
	for (const [k, much, phase] of r.rests)
		v += (sign * much * k * Math.cos(k * TURN * t + phase)) / 2;
	return (v * TURN) / PERIOD;
};
const near = (dx: number, dz: number, far: number): boolean => dx * dx + dz * dz < far * far;
function apart(a: Float32Array, b: Float32Array): boolean {
	for (let i = 0; i < a.length; i += 2)
		if (near(a[i]! - b[i]!, a[i + 1]! - b[i + 1]!, APART)) return false;
	return true;
}
