// The street over the tracks: carriageway, kerbs and the two broad pavements, and under them the
// cross girders with their brackets that hang from the arches. The ramps on both sides are the
// same street between walls of stone.
import type { Form, V3 } from '../kit/form';
import { at, EDGE, KERB, level, NORTH, RAMPS, ROAD, SPAN, SPANS, street, WALK } from '../plan';
import { ASPHALT, BAR, CAP, DARK, KERBSTONE, PAINT, PAVING, PLATE, STONE } from './paint';
import type { HeightAt } from '../../../city/height';

/** Panels between two hangers in one span. */
export const PANELS = 8;
export const PANEL = SPAN / PANELS;

/** From the bridge's own frame into the city; heights are over the pavement. */
export const onDeck = ([s, y, t]: V3): V3 => {
	const [x, z] = at(s, t);
	return [x, level(s) + y, z];
};
/** The same for heights that do not follow the street. */
export const upright = ([s, y, t]: V3): V3 => {
	const [x, z] = at(s, t);
	return [x, y, z];
};
/** The same along the street with its bends. */
export const onRoad = ([s, y, t]: V3): V3 => {
	const { x, z } = street(s, t);
	return [x, level(s) + y, z];
};

/** Heights across the street, from its middle to the edge: a gentle camber, a kerb, the pavement. */
const PROFILE: readonly (readonly [t: number, y: number, kind: 'road' | 'kerb' | 'walk'])[] = [
	[0, -KERB + 0.05, 'road'],
	[1.8, -KERB + 0.035, 'road'],
	[ROAD, -KERB, 'kerb'],
	[ROAD + 0.03, 0.0, 'kerb'],
	[ROAD + 0.2, 0.005, 'walk'],
	[WALK, 0.0, 'walk'],
	[EDGE, 0.02, 'walk']
];
const STUFF = { road: ASPHALT, kerb: KERBSTONE, walk: PAVING };

export function surface(f: Form, fine: boolean): void {
	f.place = onRoad;
	const stops: number[] = [];
	for (let s = RAMPS.from; s < RAMPS.to; s += fine ? 3.625 : 14.5) stops.push(s);
	stops.push(RAMPS.to);
	for (let i = 1; i < stops.length; i++) {
		const [a, b] = [stops[i - 1]!, stops[i]!];
		for (const side of [-1, 1])
			for (let k = 1; k < PROFILE.length; k++) {
				const [[t0, y0, kind], [t1, y1]] = [PROFILE[k - 1]!, PROFILE[k]!];
				const corner = (s: number, t: number, y: number): V3 => [s, y, side * t];
				const uv = (s: number, t: number) => [s, side * t] as const;
				f.of(STUFF[kind]);
				const four: [V3, V3, V3, V3] = [
					corner(a, t0, y0),
					corner(b, t0, y0),
					corner(b, t1, y1),
					corner(a, t1, y1)
				];
				const way = [uv(a, t0), uv(b, t0), uv(b, t1), uv(a, t1)];
				if (side > 0) f.quad(four[3], four[2], four[1], four[0], [...way].reverse());
				else f.quad(...four, way);
			}
	}
	if (fine) lines(f);
	f.place = null;
}

/** The dashes in the middle of the carriageway and the worn line at its edges. */
function lines(f: Form): void {
	f.of(PAINT);
	const strip = (a: number, b: number, t: number, wide: number, y: number) =>
		f.quad([a, y, t + wide / 2], [b, y, t + wide / 2], [b, y, t - wide / 2], [a, y, t - wide / 2]);
	for (let s = RAMPS.from + 6; s < RAMPS.to - 6; s += 6) strip(s, s + 3, 0, 0.12, -KERB + 0.056);
}

/** A plate that hangs under the pavement, seen from the tracks as one long dark line. */
export function underside(f: Form, fine: boolean): void {
	f.place = onDeck;
	const n = SPANS * PANELS;
	for (let i = 0; i < n; i++) {
		const [a, b] = [i * PANEL, (i + 1) * PANEL];
		// Buckled plates carry the street; from below they are the dark between the girders.
		f.of(DARK);
		f.quad([a, -0.42, -EDGE], [b, -0.42, -EDGE], [b, -0.42, EDGE], [a, -0.42, EDGE]);
		for (const side of [-1, 1]) {
			f.of(PLATE);
			f.bar([a, -0.2, side * EDGE], [b, -0.2, side * EDGE], [0, 1, 0], 0.44, 0.03, a);
			f.of(BAR);
			f.bar([a, 0.03, side * EDGE], [b, 0.03, side * EDGE], [0, 0, 1], 0.16, 0.025, a);
			f.bar([a, -0.42, side * EDGE], [b, -0.42, side * EDGE], [0, 0, 1], 0.14, 0.02, a);
		}
		if (!fine) continue;
		f.of(DARK);
		for (const t of [-2.7, -0.9, 0.9, 2.7]) {
			f.bar([a, -0.6, t], [b, -0.6, t], [0, 1, 0], 0.36, 0.02, a);
			f.bar([a, -0.78, t], [b, -0.78, t], [0, 0, 1], 0.16, 0.02, a);
		}
	}
	for (let i = 0; i <= n; i++) girder(f, i * PANEL, fine);
	f.place = null;
}

/** A cross girder of plate and angles; outside the arches it runs out in a bracket. */
function girder(f: Form, s: number, fine: boolean): void {
	const [low, high] = [-1.05, -0.42];
	f.of(PLATE);
	const web = (t0: number, t1: number, y0: number, y1: number) => {
		for (const k of [-1, 1]) {
			const x = s + k * 0.008;
			const four: V3[] = [
				[x, y0, t0],
				[x, y1, t1],
				[x, high, t1],
				[x, high, t0]
			];
			const uv = four.map(([, y, t]) => [t, y + 0.735] as const);
			if (k > 0) f.quad(four[3]!, four[2]!, four[1]!, four[0]!, [...uv].reverse(), 0.31);
			else f.quad(four[0]!, four[1]!, four[2]!, four[3]!, uv, 0.31);
		}
	};
	web(-4.25, 4.25, low, low);
	f.bar([s, low, -4.3], [s, low, 4.3], [1, 0, 0], 0.24, 0.024);
	for (const side of [-1, 1]) {
		if (side > 0) web(4.25, EDGE, low, -0.6);
		else web(-EDGE, -4.25, -0.6, low);
		f.bar([s, low, side * 4.25], [s, -0.6, side * EDGE], [1, 0, 0], 0.18, 0.02);
		if (fine) f.bar([s, -0.42, side * 4.4], [s, low, side * 4.4], [1, 0, 0], 0.16, 0.05);
	}
}

/** Walls of stone from the land up to the ramps, with a coping to lean on. */
export function ramps(f: Form, land: HeightAt): void {
	f.place = null;
	const wall = (from: number, to: number) => {
		const n = Math.ceil((to - from) / 4);
		for (let i = 0; i < n; i++) {
			const [a, b] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
			for (const side of [-1, 1]) {
				const [p, q] = [street(a, side * EDGE), street(b, side * EDGE)];
				const [lp, lq] = [land(p.x, p.z) - 0.5, land(q.x, q.z) - 0.5];
				const [hp, hq] = [level(a) + 0.02, level(b) + 0.02];
				if (hp < lp + 0.45 && hq < lq + 0.45) continue;
				const four: V3[] = [
					[p.x, lp, p.z],
					[q.x, lq, q.z],
					[q.x, hq, q.z],
					[p.x, hp, p.z]
				];
				const uv = [
					[a, lp],
					[b, lq],
					[b, hq],
					[a, hp]
				] as const;
				f.of(STONE);
				if (side > 0) f.quad(four[1]!, four[0]!, four[3]!, four[2]!, [uv[1], uv[0], uv[3], uv[2]]);
				else f.quad(four[0]!, four[1]!, four[2]!, four[3]!, uv);
				f.of(CAP);
				f.place = onRoad;
				f.box([a, -0.16, side * EDGE - 0.12], [b, 0.05, side * EDGE + 0.12], 'ns');
				f.place = null;
			}
		}
	};
	wall(RAMPS.from, 0);
	wall(NORTH, RAMPS.to);
}
