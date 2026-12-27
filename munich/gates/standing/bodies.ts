// Looks at all solid bodies of the city from many sides at once, as a camera very far away would,
// and asks of every spot it sees: is this the outside of something? Whoever sees the back of a wall
// looks through a hole, or at a triangle that is turned inside out.
import type { BufferGeometry } from 'three';
import { Blocks } from '../../engine/facades/blocks';
import { Clay } from '../../engine/landmarks/kit/clay';
import { MODELS } from '../../engine/landmarks/models';
import { BRIDGES } from '../../engine/riverside/bridges';
import { mould, siteOf, streetOf } from '../../engine/riverside/bridges/raise';
import { tramsOf } from '../../engine/riverside';
import { HOUSES } from '../../engine/riverside/houses';
import { bareOf } from '../../engine/riverside/decks';
import type { Fault } from './faults';
import { baked, gone, land, once } from './town';

export type Body = { name: string; at: ArrayLike<number>; index: ArrayLike<number> };

const bodyOf = (name: string, g: BufferGeometry): Body => {
	const { array, count } = g.attributes.position!;
	return {
		name,
		at: array,
		index: g.index?.array ?? Uint32Array.from({ length: count }, (_, i) => i)
	};
};

/** The famous buildings and the houses by the river, as whoever stands before them sees them. */
export const models = once((): Body[] =>
	[...MODELS, ...HOUSES].map((m) => {
		const clay = new Clay(1);
		m.make(clay, bareOf(land()));
		return bodyOf(m.name, clay.geometry());
	})
);
export const plainBodies = once((): Body[] => {
	const blocks = new Blocks(baked().buildings.arrays, (i) => gone().has(i));
	return blocks.geometries.map((g, i) => bodyOf(`houses ${i}`, g));
});
export const bridges = once((): Body[] => {
	const trams = tramsOf(baked().streets);
	return BRIDGES.flatMap((b) => {
		const site = siteOf(b, land());
		return [
			bodyOf(b.name, mould(b, site, 1)),
			bodyOf(`street on ${b.name}`, streetOf(b, site, trams))
		];
	});
});

type View = { turn: number; tilt: number; step: number };
type Seen = { back: Uint8Array; deep: Float32Array; from: Int32Array };

/** Metres along the picture, up the picture and into it, for a corner of a body. */
function camera({ turn, tilt }: View) {
	const [a, b] = [(turn * Math.PI) / 180, (tilt * Math.PI) / 180];
	const [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
	return (at: ArrayLike<number>, v: number): [number, number, number] => {
		const [x, y, z] = [at[v * 3]!, at[v * 3 + 1]!, at[v * 3 + 2]!];
		const ahead = x * sa + z * ca;
		return [x * ca - z * sa, y * cb + ahead * sb, ahead * cb - y * sb];
	};
}

/** Where backs are nearest to the eye, sorted into squares of twelve metres. */
export function backs(bodies: readonly Body[], view: View): Fault[] {
	const see = camera(view);
	const box = [Infinity, Infinity, -Infinity, -Infinity] as [number, number, number, number];
	const flat = bodies.map(({ at }) => {
		const out = new Float64Array(at.length);
		for (let v = 0; v < at.length / 3; v++) {
			const p = see(at, v);
			out.set(p, v * 3);
			box[0] = Math.min(box[0], p[0]);
			box[1] = Math.min(box[1], p[1]);
			box[2] = Math.max(box[2], p[0]);
			box[3] = Math.max(box[3], p[1]);
		}
		return out;
	});
	const { step } = view;
	const [wide, high] = [
		Math.ceil((box[2] - box[0]) / step) + 1,
		Math.ceil((box[3] - box[1]) / step) + 1
	];
	const seen: Seen = {
		back: new Uint8Array(wide * high),
		deep: new Float32Array(wide * high).fill(Infinity),
		from: new Int32Array(wide * high)
	};
	bodies.forEach(({ index }, b) => {
		for (let t = 0; t < index.length; t += 3)
			draw(
				flat[b]!,
				[index[t]!, index[t + 1]!, index[t + 2]!],
				{ box, step, wide, high },
				seen,
				b * 2 ** 22 + t / 3
			);
	});
	return gathered(bodies, seen, step);
}

type Sheet = { box: readonly number[]; step: number; wide: number; high: number };
function draw(p: Float64Array, corners: number[], s: Sheet, seen: Seen, id: number): void {
	const [a, b, c] = corners.map((v) => [
		(p[v * 3]! - s.box[0]!) / s.step - 0.5,
		(p[v * 3 + 1]! - s.box[1]!) / s.step - 0.5,
		p[v * 3 + 2]!
	]) as [number[], number[], number[]];
	const whole = (b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!);
	if (Math.abs(whole) < 1e-9) return;
	const x0 = Math.max(Math.ceil(Math.min(a[0]!, b[0]!, c[0]!)), 0);
	const x1 = Math.min(Math.floor(Math.max(a[0]!, b[0]!, c[0]!)), s.wide - 1);
	const y0 = Math.max(Math.ceil(Math.min(a[1]!, b[1]!, c[1]!)), 0);
	const y1 = Math.min(Math.floor(Math.max(a[1]!, b[1]!, c[1]!)), s.high - 1);
	for (let y = y0; y <= y1; y++)
		for (let x = x0; x <= x1; x++) {
			const u = ((x - a[0]!) * (c[1]! - a[1]!) - (y - a[1]!) * (c[0]! - a[0]!)) / whole;
			const v = ((b[0]! - a[0]!) * (y - a[1]!) - (b[1]! - a[1]!) * (x - a[0]!)) / whole;
			if (u < 0 || v < 0 || u + v > 1) continue;
			const deep = a[2]! + (b[2]! - a[2]!) * u + (c[2]! - a[2]!) * v;
			const k = y * s.wide + x;
			// A back right behind a front is the same thin wall seen from its good side.
			if (deep > seen.deep[k]! - (whole > 0 ? 0.02 : -0.02)) continue;
			seen.deep[k] = deep;
			seen.back[k] = whole > 0 ? 1 : 0;
			seen.from[k] = id;
		}
}

function gathered(bodies: readonly Body[], { back, from }: Seen, step: number): Fault[] {
	const out = new Map<string, Fault>();
	for (let k = 0; k < back.length; k++) {
		if (!back[k]) continue;
		const body = bodies[Math.floor(from[k]! / 2 ** 22)]!;
		const v = body.index[(from[k]! % 2 ** 22) * 3]!;
		const [x, z] = [body.at[v * 3]!, body.at[v * 3 + 2]!];
		const key = `${Math.floor(x / 12)},${Math.floor(z / 12)}`;
		const fault = out.get(key) ?? { x, z, much: 0, what: `m2 of ${body.name}` };
		fault.much += step * step;
		out.set(key, fault);
	}
	return [...out.values()];
}

/** Numbers that are none, and triangles of no area that are longer than a metre. */
export function broken(bodies: readonly Body[]): { none: Fault[]; slivers: Fault[] } {
	const [none, slivers]: [Fault[], Fault[]] = [[], []];
	for (const { name, at, index } of bodies) {
		let bad = 0;
		for (let i = 0; i < at.length; i++) if (!Number.isFinite(at[i]!)) bad++;
		if (bad) none.push({ x: 0, z: 0, much: bad, what: name });
		for (let t = 0; t < index.length; t += 3) {
			const p = [0, 1, 2].map((k) => [0, 1, 2].map((n) => at[index[t + k]! * 3 + n]!));
			const side = (a: number, b: number) =>
				[0, 1, 2].map((n) => p[b]![n]! - p[a]![n]!) as [number, number, number];
			const [u, v, w] = [side(0, 1), side(0, 2), side(1, 2)];
			const long = Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(...w));
			if (long < 1) continue;
			const size = Math.hypot(
				u[1] * v[2] - u[2] * v[1],
				u[2] * v[0] - u[0] * v[2],
				u[0] * v[1] - u[1] * v[0]
			);
			if (size < 0.001 * long) slivers.push({ x: p[0]![0]!, z: p[0]![2]!, much: long, what: name });
		}
	}
	return { none, slivers };
}
