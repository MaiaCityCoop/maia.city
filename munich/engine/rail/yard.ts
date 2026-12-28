// The tracks at Ostbahnhof and the way each train takes through them. The S3 and S5 come out of the
// tunnel, change their direction at the platform and go on to the south by St.-Martin-Straße; the
// others run on to the east. Which platform leads where follows from the points on the map: only
// the two edges of the middle platform meet both the tunnel and the south.
import { type Pt, WORLD } from '../../city/geo';
import { type Box, lay, linesOf, type Track } from '../hacker/field/tracks';
import type { Halt } from '../lines';
import type { Kit } from '../parts';
import { made } from '../render/queue';
import { type Leg, placeOn } from './legs';
import { Net } from './net';
import type { Hold, Visit } from './visits';

const YARD: Box = { west: 1300, east: 2816, north: 440, south: WORLD.maxZ };
/** Where the tracks from and to the tunnel come up, as mapped. */
const [UP, DOWN]: [Pt, Pt] = [
	[2057.4, 1241.9],
	[2027.5, 1237.1]
];
/** Where they leave the map to the east and to the south, a pair each. */
const EAST: Record<'out' | 'in', Pt> = { out: [2809, 458], in: [2789, 459] };
const SOUTH: Record<'out' | 'in', Pt> = { out: [1649.7, 3275], in: [1644.9, 3272] };
/** The middle of the four platform edges, from the houses outwards. */
const [CITY, TURN_IN, TURN_OUT, AWAY]: [Pt, Pt, Pt, Pt] = [
	[2204.4, 1074.3],
	[2208.8, 1077.7],
	[2219.7, 1086.4],
	[2223.4, 1089.3]
];
/** The ways through the yard, each as the trains drive it. */
const WAYS = {
	in: [EAST.in, CITY, DOWN],
	away: [UP, AWAY, EAST.out],
	/** Out of the tunnel to the platform, and from there to the south. */
	turnOut: [UP, TURN_OUT, EAST.out],
	south: [EAST.out, TURN_OUT, SOUTH.out],
	/** From the south to the platform, and from there into the tunnel. */
	turnIn: [SOUTH.in, TURN_IN, EAST.in],
	home: [EAST.in, TURN_IN, DOWN]
};
type Name = keyof typeof WAYS;
const NAMES = Object.keys(WAYS) as Name[];

/** The map's ground lies as high as the sleepers here, the rails a hand over it. */
export const SUNK = 0.28;
/** What the timetable calls the next station to the south. */
const SOUTHERN = 'St.Martin';
/** Seconds at a platform: on the way, where the driver walks to the other end, and at a halt. */
export const STAY = 34;
const [WALK, HALT] = [120, 26];
/** Metres per second: over the points, and on the open line to the south. */
const [SLOW, FAST] = [14, 16];
/** Seconds between a train that leaves a platform and the next that stops there. */
const CLEAR = 74;

type Land = (x: number, z: number) => number;
/** The ways as tracks, in the order of their names; none where the map lacks one. In pieces. */
export function* layEast(streets: Kit['baked']['streets'], land: Land): Generator<void, Track[]> {
	const lines = linesOf(streets, YARD);
	yield;
	const net = new Net(lines);
	const ways: ReturnType<Net['way']>[] = [];
	for (const name of NAMES) {
		yield;
		ways.push(net.way(WAYS[name]));
	}
	if (ways.some((w) => !w)) return [];
	const tracks: Track[] = [];
	for (const way of ways) {
		yield;
		tracks.push(lay([way!], (x, z) => land(x, z) - SUNK)[0]!);
	}
	return tracks;
}
export const eastern = (streets: Kit['baked']['streets'], land: Land): Track[] =>
	made(layEast(streets, land));

export type Side = 'tunnel' | 'east' | 'south' | 'none';
export const sideOf = (to: Halt | null, here: Halt): Side =>
	!to ? 'none' : to.name.includes(SOUTHERN) ? 'south' : to.x < here.x ? 'tunnel' : 'east';

type Stop = { at: Pt; stay: number; door: Leg['door'] };
/** A stretch of a run with its stops; the next begins where the last stop was. */
type Piece = { name: Name; stops: Stop[] };
export type Route = { pieces: Piece[]; fast: number; edge: string; stay: number };

/** How a train gets through the yard, or null for one that ends here and goes back as another. */
export function routeOf({ comes, goes, here }: Visit, stay: number): Route | null {
	const [from, to] = [sideOf(comes, here), sideOf(goes, here)];
	const far = from === 'south' ? comes : goes;
	const halt: Stop = { at: [far?.x ?? 0, far?.z ?? 0], stay: HALT, door: -1 };
	const turns = to === 'south' ? from === 'tunnel' : to === 'tunnel';
	const wait = turns ? WALK : STAY;
	if (to === 'south') {
		const stop: Stop = { at: TURN_OUT, stay: wait, door: turns ? 1 : -1 };
		const pieces: Piece[] = turns
			? [
					{ name: 'turnOut', stops: [stop] },
					{ name: 'south', stops: [halt] }
				]
			: [{ name: 'south', stops: [stop, halt] }];
		return { pieces, fast: FAST, edge: 'turn out', stay: wait };
	}
	if (from === 'south') {
		const stops: Stop[] = [halt, { at: TURN_IN, stay: wait, door: -1 }];
		const pieces: Piece[] = [{ name: 'turnIn', stops }];
		if (turns) pieces.push({ name: 'home', stops: [] });
		return { pieces, fast: FAST, edge: 'turn in', stay: wait };
	}
	if (to !== 'tunnel' && from !== 'tunnel') return null;
	const [name, at] = to === 'tunnel' ? (['in', CITY] as const) : (['away', AWAY] as const);
	return { pieces: [{ name, stops: [{ at, stay, door: -1 }] }], fast: SLOW, edge: name, stay };
}

/** The run of a train `half` its length long, and which of its legs ends at Ostbahnhof. */
export function legsOf(tracks: readonly Track[], { pieces }: Route, half: number) {
	const legs: Leg[] = [];
	let main = 0;
	pieces.forEach(({ name, stops }, i) => {
		const track = NAMES.indexOf(name);
		const own = tracks[track]!;
		const left = pieces[i - 1]?.stops.at(-1);
		let from = left ? placeOn(own, left.at) : -half;
		for (const { at, stay, door } of stops) {
			const to = placeOn(own, at);
			if (at === WAYS[name][1]) main = legs.length;
			legs.push({ track, from, to, stay, door });
			from = to;
		}
		if (i === pieces.length - 1) legs.push({ track, from, to: own.long + half, stay: 0, door: 0 });
	});
	return { legs, main };
}

/** What a train keeps from the others: its platform, and the rails from or to the tunnel. */
export function holdsOf({ edge, stay }: Route, { comes, goes, here }: Visit): Hold[] {
	const holds: Hold[] = [{ what: edge, at: -stay - CLEAR / 2, long: stay + CLEAR }];
	if (sideOf(comes, here) === 'tunnel') holds.push({ what: 'up', at: -stay - 30, long: 60 });
	if (sideOf(goes, here) === 'tunnel') holds.push({ what: 'down', at: -30, long: 60 });
	return holds;
}
