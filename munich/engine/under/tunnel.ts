// The way between two stations as geometry: a cross-section drawn along the track. Alone a track
// lies in a round tube of concrete rings; where its twin runs close by, both share a wide box with
// a row of posts between them. The tracks themselves run on through the stations.
import { InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute } from 'three';
import { railOf, type Ways } from './data';
import { type Line, spot } from './line';
import type { System } from './places';

import { box, CONCRETE, GAUGE, overhead, rail, SLAB, type Strip, third, tube } from './section';
import { boxAt, type Mesh, sweep } from './sweep';

const here = spot();

/** A stretch of one track: it starts with a station and ends where the next one begins. */
export type Stretch = {
	track: number;
	/** Where the station begins and ends, and where the next one begins. */
	from: number;
	open: number;
	to: number;
	/** Side of the platform in that station, seen in the direction of travel. */
	left: boolean;
	/** The track whose tunnel it is, and metres this one is ahead of it; it is drawn once, there. */
	lent?: { track: number; by: number };
};

export function stretchesOf(ways: Ways): Stretch[] {
	return ways.tracks.flatMap((t, track): Stretch[] => {
		const rails = t.stops.map(({ station }) => railOf(ways, t, station)!);
		const other = ways.tracks.findIndex((o) => o.name === t.along);
		const lent = t.stops.map(({ station, at }) => {
			const { rails: own } = ways.halls.find((h) => h.place === station)!;
			if (own.some((r) => r.track === t.name)) return undefined;
			return { track: other, by: at - own.find((r) => r.track === t.along)!.at };
		});
		const list: Stretch[] = [
			{ track, from: 0, open: 0, to: rails[0]!.from, left: true },
			...rails.map((r, i) => ({
				track,
				from: r.from,
				open: r.to,
				to: rails[i + 1]?.from ?? t.line.length,
				left: r.left
			}))
		];
		// Between two stations it shares with another track there is one tunnel, not two.
		return list.map((s, i) => {
			const [a, b] = [i ? lent[i - 1] : lent[i], i < lent.length ? lent[i] : lent[i - 1]];
			return a && b ? { ...s, lent: a } : s;
		});
	});
}

/** How far the nearest other track of the same tunnel is at a place, and on which side. */
function twinAt(ways: Ways, track: number, s: number): { off: number; side: number } {
	const own = ways.tracks[track]!;
	const { x, y, z } = own.line.read(s, spot());
	let best = { off: Infinity, side: 1 };
	for (const other of ways.tracks) {
		if (other === own || other.system !== own.system) continue;
		const hit = other.line.nearest(x, z);
		if (hit.off < 2.4 || hit.off >= best.off || hit.at < 1 || hit.at > other.line.length - 1)
			continue;
		const there = other.line.read(hit.at, here);
		if (Math.abs(there.y - y) > 1.2) continue;
		const { dx, dz } = own.line.read(s, spot());
		best = { off: hit.off, side: (there.x - x) * -dz + (there.z - z) * dx > 0 ? 1 : -1 };
	}
	return best;
}

const WOOD: [number, number, number] = [0.12, 0.115, 0.105];

function trackBed(out: Mesh, line: Line, system: System, { from, open, to, left }: Stretch): void {
	const places: number[] = [];
	for (let s = from; s < to; s += 4) places.push(s);
	places.push(to);
	for (const strip of [...rail(1), ...rail(-1)]) sweep(out, line, places, strip);
	const half = 1.93;
	const slab: Strip = {
		points: [
			[half, SLAB],
			[-half, SLAB]
		],
		...CONCRETE,
		grain: 2
	};
	const wide: Strip = {
		points: [
			[2.7, SLAB],
			[-2.7, SLAB]
		],
		...CONCRETE,
		grain: 2
	};
	const inStation = places.filter((s) => s <= open + 0.01);
	if (open > from) sweep(out, line, [...inStation, open], slab);
	sweep(out, line, [open, ...places.filter((s) => s > open + 0.01)], wide);
	const side = left ? 1 : -1;
	if (system === 'u') for (const strip of third(side)) sweep(out, line, places, strip);
	else for (const strip of overhead(4.15)) sweep(out, line, places, strip);
	// Blocks of concrete under the rails, sixty-five centimetres apart, only where one comes near.
	for (let s = from + 0.3; s < to; s += 0.65) {
		if (s > open + 160 && s < to - 160) continue;
		for (const m of [-GAUGE, GAUGE])
			boxAt(out, line, s, [m - 0.24, m + 0.24, SLAB, -0.165, 0.26], WOOD, [0.9, 0, 0, 0]);
	}
	if (system === 'u')
		for (let s = from + 2; s < to; s += 4.5) {
			const [a, b] = side > 0 ? [1.5, 1.62] : [-1.62, -1.5];
			boxAt(out, line, s, [a, b, SLAB, 0.2, 0.1], [0.2, 0.19, 0.17], [0.8, 0, 0, 0]);
		}
}

function walls(
	out: Mesh,
	line: Line,
	ways: Ways,
	system: System,
	{ track, open, to }: Stretch
): void {
	/** Runs of the same section, eight metres at a time. */
	type Run = { key: string; places: number[]; strips: Strip[]; side: number; half: number };
	const runs: Run[] = [];
	const n = Math.max(1, Math.round((to - open) / 8));
	for (let i = 0; i < n; i++) {
		const [a, b] = [open + ((to - open) * i) / n, open + ((to - open) * (i + 1)) / n];
		const twin = twinAt(ways, track, (a + b) / 2);
		const shared = twin.off < 7.5;
		const half = shared ? Math.max(Math.round(twin.off * 2) / 4, 1.95) : 0;
		const key = shared ? `${twin.side} ${half}` : 'tube';
		const last = runs.at(-1);
		if (last?.key === key) last.places.push(b);
		else
			runs.push({
				key,
				places: [a, b],
				strips: shared ? box(system, twin.side, half) : tube(),
				side: twin.side,
				half
			});
	}
	for (const { places, strips, side, half, key } of runs) {
		for (const strip of strips) sweep(out, line, places, strip);
		if (key === 'tube') continue;
		const high = system === 'u' ? 4.1 : 5.1;
		const [a, b] = side > 0 ? [half - 0.2, half + 0.2] : [-half - 0.2, -half + 0.2];
		for (let s = places[0]! + 3; s < places.at(-1)!; s += 6)
			boxAt(out, line, s, [a, b, SLAB, high, 0.6], CONCRETE.colour, [0.92, 0, 0, 1]);
	}
}

/** The lamps themselves; their light is in dark.glsl.ts, which hangs them at the same places. */
function lamps(out: Mesh, line: Line, { open, to }: Stretch, every: number): void {
	for (let k = Math.ceil(open / every - 0.5); (k + 0.5) * every < to; k++) {
		const s = (k + 0.5) * every;
		if (s < open + 3 || s > to - 3) continue;
		boxAt(out, line, s, [2.36, 2.46, 2.4, 2.62, 0.7], [0.1, 0.1, 0.1], [0.6, 0, 0, 0]);
		boxAt(out, line, s, [2.3, 2.36, 2.46, 2.54, 0.6], [0.95, 1, 0.86], [0.4, 0, 1, 0]);
	}
}

/** Builds one stretch in four pieces. The ends of the stations around it travel with every corner. */
export function* buildStretch(
	ways: Ways,
	part: Stretch,
	every: number
): Generator<void, InstancedBufferGeometry> {
	const out: Mesh = { pos: [], nor: [], track: [], ahead: [], colour: [], stuff: [], index: [] };
	const { line, system } = ways.tracks[part.track]!;
	trackBed(out, line, system, part);
	yield;
	walls(out, line, ways, system, part);
	yield;
	lamps(out, line, part, every);
	yield;
	const g = new InstancedBufferGeometry();
	g.instanceCount = 1;
	const set = (name: string, list: number[], size: number) =>
		g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
	set('position', out.pos, 3);
	set('normal', out.nor, 3);
	set('aTrack', out.track, 3);
	set('aAhead', out.ahead, 2);
	set('aColour', out.colour, 3);
	set('aStuff', out.stuff, 4);
	const zero = new Float32Array((out.pos.length / 3) * 2);
	g.setAttribute('uv', new BufferAttribute(zero, 2));
	g.setAttribute('aHow', new BufferAttribute(zero, 2));
	g.setAttribute(
		'aPorts',
		new InstancedBufferAttribute(new Float32Array([part.open, part.to, part.track]), 3)
	);
	g.setIndex(out.index);
	g.computeBoundingSphere();
	return g;
}
