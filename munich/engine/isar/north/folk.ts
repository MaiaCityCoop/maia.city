// Who is on the northern walk: walkers, runners, people with dogs and prams on both banks, somebody
// on every third bench, and the groups on the lawns and the gravel. How many of them come out is
// told by the hour, the season and the weather; they are drawn as the people of the southern walk.
import type { WebGLRenderer } from 'three';
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import { type Around, clearOf, Posts } from '../../lake/life/folk/clear';
import { roundOf, smoothRound, waysOf } from '../../lake/life/folk/round';
import { someone } from '../../people/crowd';
import type { Ways } from '../../people/loops';
import { trunkOf } from '../../people/plan/sizes';
import { chance } from '../../people/random';
import { bridged, DECKS, frameOf, onDeck } from '../../riverside/decks';
import { Bathers } from '../folk';
import { type Guest, group } from '../folk/cast';
import { passing, THERE } from '../folk/passing';
import type { Thing } from '../things';
import { bodyOf } from '../things/bodies';
import type { Stuff } from './furniture';
import { drinkers } from './garden';
import { LIES, STEP } from './grid';
import type { Land } from './land';
import type { Walk } from './opened';
import { atWalk, between, HOME } from './plan';
import type { Streets, Trunks } from './ways';

type Path = { line: Pt[]; kind: string; levels: [] };
const WALKED = new Set(['path', 'footway', 'track', 'cycleway', 'pedestrian', 'service', 'steps']);
/** Metres down the river between two places everybody comes by. */
const APART = 110;
/** How much longer than the straight line a way may be before people turn back instead. */
const DETOUR = 1.7;

/** Every mapped path that touches the walk, whole, across streets and bridges too. */
export function pathsOf({ meta, arrays }: Streets): Path[] {
	const { kinds } = meta as { kinds: string[] };
	const { info, points } = arrays as { info: Uint16Array; points: Int32Array };
	const out: Path[] = [];
	for (let i = 0, at = 0; i < info.length; i += 5) {
		const [n, from, kind] = [info[i + 4]!, at, kinds[info[i]!]!];
		at += n;
		if (!WALKED.has(kind)) continue;
		const line = Array.from(
			{ length: n },
			(_, k): Pt => [points[(from + k) * 2]! / 100, points[(from + k) * 2 + 1]! / 100]
		);
		if (line.some(([x, z]) => atWalk(x, z))) out.push({ line, kind, levels: [] });
	}
	return out;
}

/** On both banks the path nearest to the river, and in the park another under the high bank. */
export function stops({ grid, aside }: Land): Pt[][] {
	const out: Pt[][] = [[], [], []];
	for (let z = HOME[0]![0] - 60; z > HOME.at(-1)![0] + 20; z -= APART) {
		const r = Math.round(z / STEP);
		const [, west, east] = between(HOME, z) as [number, number, number];
		const [wet, dry]: [number[], number[]] = [[], []];
		for (let c = Math.ceil(west / STEP); c * STEP < east; c++) {
			const i = grid.index(c, r);
			if (i >= 0 && grid.lies[i] === LIES.water) wet.push(c * STEP);
			else if (i >= 0 && grid.lies[i] && aside[i]! < -0.4) dry.push(c * STEP);
		}
		const middle = wet[wet.length >> 1];
		if (middle === undefined) continue;
		const left = dry.filter((x) => x < middle);
		const right = dry.filter((x) => x > middle);
		if (left.length) out[0]!.push([left.at(-1)!, r * STEP]);
		if (right.length) out[1]!.push([right[0]!, r * STEP]);
		const high = right.filter((x) => x > right[0]! + 45);
		if (high.length) out[2]!.push([high[high.length >> 1]!, r * STEP]);
	}
	return out;
}

/** Metres everybody keeps from the river's own ground. */
const DRY = 0.6;
const inRiver = ({ grid }: Land, x: number, z: number): number =>
	grid.river && !onDeck(x, z) ? grid.river.edge(x, z) : -DRY;

/** Whether a piece of a path runs out into the river, as some do that the map leads under a bridge. */
function wades(land: Land, a: Readonly<Pt>, b: Readonly<Pt>): boolean {
	const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
	for (let k = 0; k <= n; k++) {
		const t = k / Math.max(n, 1);
		if (inRiver(land, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) > 0.7) return true;
	}
	return false;
}

/** The same line, moved aside where it would come closer to the river than one likes to walk. */
const ashore = (land: Land, line: readonly Readonly<Pt>[]): Pt[] =>
	line.map(([x, z]) => {
		for (let k = 0; k < 3; k++) {
			const near = inRiver(land, x, z) + DRY;
			if (near <= 0) break;
			const dx = inRiver(land, x + 0.5, z) - inRiver(land, x - 0.5, z);
			const dz = inRiver(land, x, z + 0.5) - inRiver(land, x, z - 0.5);
			const long = Math.hypot(dx, dz) || 1;
			x -= (dx / long) * near;
			z -= (dz / long) * near;
		}
		return [x, z];
	});

/** Metres broad up to which a bridge is one way for all, and how far before it that way leads there. */
const [SLIM, LEAD] = [9, 12] as const;
const slim = DECKS.filter((d) => d.wide < SLIM).map((d) => ({ ...d, ...frameOf(d) }));
/** Over a narrow bridge everybody goes along its middle, wherever the map has drawn the path. */
const midway = (line: readonly Pt[]): Pt[] =>
	line.map(([x, z]) => {
		for (const { from, long, ux, uz, wide } of slim) {
			const [dx, dz] = [x - from[0], z - from[1]];
			const [s, off] = [dx * ux + dz * uz, dz * ux - dx * uz];
			const t = 1 - Math.max(-s, s - long, 0) / LEAD;
			if (t <= 0 || Math.abs(off) > wide / 2 + 1) continue;
			const by = off * t * t * (3 - 2 * t);
			return [x + uz * by, z - ux * by];
		}
		return [x, z];
	});

/** Every trunk, and whatever else stands beside the paths. */
function standsBy(trunks: Trunks, things: readonly Thing[]): Around {
	const posts = new Posts();
	for (const thing of things) {
		const body = bodyOf(thing);
		if (body) posts.body(body);
	}
	return function* (x, z) {
		for (const t of trunks.near(x, z)) yield { x: t.x, z: t.z, r: trunkOf(t.tall) + 0.08 };
		yield* posts.near(x, z);
	};
}

/** Rounds out along the river and back; where no path goes on, one ends and the next begins. */
export function* roundsOf(
	paths: readonly Path[],
	{ land, trunks }: Pick<Walk, 'land' | 'trunks'>,
	ground: HeightAt,
	things: readonly Thing[] = []
): Generator<void, Ways> {
	const all: Ways = { at: [], loops: [] };
	const near = standsBy(trunks, things);
	const lay = (corners: readonly Pt[]) => {
		if (corners.length < 2) return;
		const line = roundOf(paths, [...corners, ...corners.slice(1, -1).reverse()]);
		if (line.length < 4) return;
		const even = smoothRound(line, 1).map(([x, z]): Pt => [x, z]);
		const round = midway(ashore(land, clearOf(even, near)));
		const { at, loops } = waysOf(round, THERE, ground);
		const before = all.at.length / 4;
		for (const v of at) all.at.push(v);
		all.loops.push(...loops.map((loop) => ({ ...loop, start: loop.start + before })));
	};
	for (const line of stops(land)) {
		let run: Pt[] = [];
		for (const next of line) {
			yield;
			const last = run.at(-1);
			if (last) {
				const way = roundOf(paths, [last, next]);
				const long = way.reduce((sum, p, i) => {
					const q = way[(i + 1) % way.length]!;
					return sum + Math.hypot(p[0] - q[0], p[1] - q[1]);
				}, 0);
				const far = long / 2 > Math.hypot(last[0] - next[0], last[1] - next[1]) * DETOUR;
				if (far || way.some((p, i) => wades(land, p, way[(i + 1) % way.length]!))) {
					lay(run);
					run = [];
				}
			}
			run.push(next);
			if (run.length > 7) {
				lay(run);
				run = [next];
			}
		}
		lay(run);
	}
	return all;
}

/** One or two on a bench, with nobody on most of them. */
export function onBenches(things: readonly Thing[]): Guest[] {
	const out: Guest[] = [];
	things.forEach(({ kind, x, z, turn = 0 }, i) => {
		const seed = 190000 + i * 4;
		if (kind !== 'bench' || chance(seed, 86) > 0.45) return;
		const sits = (off: number, k: number) => {
			const [px, pz] = [x + Math.cos(turn) * off, z - Math.sin(turn) * off];
			const spot = { x: px, z: pz, heading: Math.PI - turn - off * 0.4, seated: true };
			const rank = 0.05 + 0.9 * chance(seed, 87);
			out.push({ person: someone(seed + k, { ...spot, doing: 'sit', place: 'park', rank }) });
		};
		sits(-0.36, 0);
		if (chance(seed, 88) < 0.5) sits(0.34, 1);
	});
	return out;
}

/** Everybody of the walk, drawn. */
export function* folk(
	renderer: WebGLRenderer,
	walk: Walk,
	streets: Streets,
	{ things, camps }: Stuff,
	height: HeightAt
): Generator<void, Bathers> {
	const { land } = walk;
	const over = bridged(height);
	const ground: HeightAt = (x, z) => (onDeck(x, z) ? over(x, z) : height(x, z));
	const ways = yield* roundsOf(pathsOf(streets), walk, ground, things);
	const dry = (x: number, z: number) => (land.read(land.grid.wet, x, z, 250) > 5 ? 1 : 0);
	const floor = { at: height, dry };
	const all = [
		...passing(ways.loops),
		...onBenches(things),
		...drinkers(walk),
		...camps.flatMap((camp) => group({ floor }, camp))
	];
	yield;
	return yield* Bathers.gathered(renderer, ways, all, ground);
}
