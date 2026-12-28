// The kitchens and stalls between the trees: dark timber under deep shingle roofs, open counters
// with light behind them, trays and mugs in rows, chalk boards nobody can quite read from here.
import { Group, type Material, Mesh } from 'three';
import type { HeightAt } from '../../../city/height';
import { Mould, type V3 } from '../../lake/seehaus/mould';
import { built, lamplit, painted } from '../../lake/seehaus/skins';
import { made } from '../../render/queue';
import { type Hut, HUTS } from '../site';
import { dappled } from './dapple';

type Clays = { roof: Mould; wood: Mould; paint: Mould; lamp: Mould };
/** From a hut's own frame (along, up, out from its middle) to the city's. */
type At = (u: number, y: number, v: number) => V3;

const OVER = 1.5;
const [TOP, LINTEL] = [1.04, 2.3];

/** A hipped roof that hollows out to deep eaves; courses of shingles cast their own thin shade. */
function roof(c: Clays, h: Hut, at: At): void {
	const [l, d] = [h.long + OVER, h.deep + OVER];
	const low = h.eaves - 0.35;
	const rows = Math.round(Math.hypot(d, h.ridge - low) / 0.32);
	const ring = (t: number): V3[] => {
		const in_ = d * t;
		const y = low + (h.ridge - low) * t ** 1.25;
		return [
			at(-l + in_, y, d - in_),
			at(l - in_, y, d - in_),
			at(l - in_, y, in_ - d),
			at(in_ - l, y, in_ - d)
		];
	};
	for (let k = 0; k < rows; k++) {
		const [a, b] = [ring(k / rows), ring((k + 1) / rows)];
		for (let i = 0; i < 4; i++) {
			const j = (i + 1) % 4;
			const tone = 0.84 + ((k * 5 + i * 3) % 7) * 0.05;
			const lift = ([x, y, z]: V3): V3 => [x, y + 0.04, z];
			c.roof.tint = [tone, tone, tone];
			c.roof.shift = [((k * 7 + i) % 9) * 0.31, k * 0.57];
			c.roof.quad(lift(a[i]!), lift(a[j]!), b[j]!, b[i]!, [1, 1, 0.7, 0.7]);
			c.roof.tint = [0.3, 0.3, 0.3];
			c.roof.quad(a[i]!, a[j]!, lift(a[j]!), lift(a[i]!));
		}
	}
	const [edge, under] = [ring(0), low - 0.16];
	const foot = [
		...([at(-l, under, d), at(l, under, d), at(l, under, -d), at(-l, under, -d)] as const)
	];
	c.wood.tint = [0.5, 0.42, 0.34];
	for (let i = 0; i < 4; i++)
		c.wood.quad(foot[i]!, foot[(i + 1) % 4]!, edge[(i + 1) % 4]!, edge[i]!);
	c.wood.tint = [0.42, 0.36, 0.3];
	c.wood.quad(foot[3]!, foot[2]!, foot[1]!, foot[0]!, [0.7, 0.7, 0.7, 0.7]);
	// The ridge piece.
	c.roof.tint = [0.7, 0.7, 0.7];
	c.roof.tube([at(-l + d, h.ridge + 0.02, 0), at(l - d, h.ridge + 0.02, 0)], 0.1, 6);
}

/** One long side: posts and struts, a counter, the lit kitchen behind it, boards with prices. */
function counter(c: Clays, h: Hut, at: At, side: 1 | -1): void {
	const l = h.long;
	const q = (u: number, y: number, v: number) => at(u * side, y, side * (h.deep + v));
	const wall = (y0: number, y1: number, v: number, m = c.wood, u0 = -l, u1 = l) =>
		m.quad(q(u0, y0, v), q(u1, y0, v), q(u1, y1, v), q(u0, y1, v));
	c.wood.tint = [0.34, 0.42, 0.33];
	wall(-0.4, TOP, 0);
	c.wood.tint = [0.62, 0.5, 0.38];
	wall(LINTEL, h.eaves, 0);
	slab(c.paint, q, [-l, l], [TOP, TOP + 0.05], [-0.62, 0.3], [0.56, 0.57, 0.57]);
	for (const k of [0, 1, 2])
		slab(
			c.paint,
			q,
			[-l + 0.1, l - 0.1],
			[TOP - 0.13, TOP - 0.105],
			[0.28 + k * 0.1, 0.305 + k * 0.1],
			[0.6, 0.6, 0.6]
		);
	c.lamp.tint = [0.42, 0.34, 0.25];
	wall(TOP, LINTEL + 0.3, -1.9, c.lamp);
	c.lamp.tint = [1, 0.95, 0.85];
	for (let u = -l + 1.2; u < l; u += 2.3)
		slab(c.lamp, q, [u - 0.5, u + 0.5], [LINTEL - 0.04, LINTEL], [-1.1, -1], [1, 0.95, 0.85]);
	// Shelves of mugs behind, a row of trays and glasses on the counter.
	slab(c.wood, q, [-l + 0.3, l - 0.3], [TOP + 0.55, TOP + 0.58], [-1.85, -1.5], [0.5, 0.4, 0.3]);
	for (let u = -l + 0.4; u < l - 0.4; u += 0.15) {
		const luck = Math.sin(u * 12.9 + h.x) * 0.5 + 0.5;
		if (luck > 0.25) mug(c.paint, q(u, TOP + 0.58, -1.7), [0.42, 0.46, 0.46]);
		if (luck > 0.62) mug(c.paint, q(u, TOP + 0.05, -0.16), [0.62, 0.33, 0.04], true);
	}
	const posts = Math.max(Math.round(l / 1.25), 2);
	for (let i = 0; i <= posts; i++) {
		const u = -l + (2 * l * i) / posts;
		slab(c.wood, q, [u - 0.08, u + 0.08], [-0.3, h.eaves], [-0.06, 0.1], [0.5, 0.36, 0.25]);
		if (i < posts) board(c, q, u + l / posts, i);
	}
}

/** A litre glass as one sees it over a counter: a round body, foam on it when it is full. */
function mug(m: Mould, at: V3, tint: V3, full = false): void {
	const body = [
		[0.05, 0],
		[0.052, 0.16]
	] as const;
	m.tint = tint;
	m.turned(at, body, 8);
	m.tint = full ? [0.85, 0.82, 0.72] : [0.2, 0.22, 0.22];
	m.turned(
		[at[0], at[1] + 0.16, at[2]],
		full
			? [
					[0.052, 0],
					[0.05, 0.03],
					[0.001, 0.035]
				]
			: [
					[0.052, 0],
					[0.001, 0]
				],
		8
	);
}

type Q = (u: number, y: number, v: number) => V3;
/** A box between two values of each axis. */
function slab(
	m: Mould,
	q: Q,
	[a, b]: [number, number],
	[y0, y1]: [number, number],
	[v0, v1]: [number, number],
	tint: V3
): void {
	m.tint = tint;
	m.quad(q(a, y0, v1), q(b, y0, v1), q(b, y1, v1), q(a, y1, v1));
	m.quad(q(a, y1, v1), q(b, y1, v1), q(b, y1, v0), q(a, y1, v0));
	m.quad(q(b, y0, v1), q(b, y0, v0), q(b, y1, v0), q(b, y1, v1));
	m.quad(q(a, y0, v0), q(a, y0, v1), q(a, y1, v1), q(a, y1, v0));
	m.quad(q(a, y0, v0), q(b, y0, v0), q(b, y0, v1), q(a, y0, v1), [0.6, 0.6, 0.6, 0.6]);
}

/** A dark board over the counter with a drawn line for every dish. */
function board(c: Clays, q: Q, u: number, n: number): void {
	slab(
		c.paint,
		q,
		[u - 0.72, u + 0.72],
		[LINTEL + 0.08, LINTEL + 0.62],
		[0.02, 0.07],
		[0.035, 0.045, 0.04]
	);
	for (let k = 0; k < 5; k++) {
		const y = LINTEL + 0.54 - k * 0.095;
		const long = 0.5 + 0.35 * Math.abs(Math.sin(k * 2.1 + n * 1.7));
		slab(
			c.paint,
			q,
			[u - 0.64, u - 0.64 + long],
			[y - 0.028, y],
			[0.07, 0.074],
			[0.72, 0.71, 0.64]
		);
		slab(c.paint, q, [u + 0.48, u + 0.64], [y - 0.028, y], [0.07, 0.074], [0.72, 0.71, 0.64]);
	}
}

/** Boards standing upright, with a dark joint between each two. */
function* closed(c: Clays, h: Hut, at: At): Generator<void> {
	const [l, d] = [h.long, h.deep];
	const ring: [number, number][] = [
		[-l, d],
		[l, d],
		[l, -d],
		[-l, -d]
	];
	for (let i = 0; i < 4; i++) {
		yield;
		const side = i === 0 ? 1 : i === 2 ? -1 : 0;
		if (side && h.sells.includes(side)) {
			counter(c, h, at, side);
			continue;
		}
		const [a, b] = [ring[i]!, ring[(i + 1) % 4]!];
		const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.24);
		for (let k = 0; k < n; k++) {
			const p = (t: number, y: number) =>
				at(a[0] + ((b[0] - a[0]) * t) / n, y, a[1] + ((b[1] - a[1]) * t) / n);
			const shade = 0.72 + 0.34 * Math.abs(Math.sin(k * 2.7 + i));
			c.wood.shift = [k * 0.37, k * 1.3];
			c.wood.tint = [0.07, 0.06, 0.05];
			c.wood.quad(p(k + 0.95, -0.4), p(k + 1, -0.4), p(k + 1, h.eaves), p(k + 0.95, h.eaves));
			c.wood.tint = [0.72 * shade, 0.62 * shade, 0.52 * shade];
			c.wood.quad(
				p(k, -0.4),
				p(k + 1, -0.4),
				p(k + 1, h.eaves),
				p(k, h.eaves),
				[0.7, 0.7, 0.95, 0.95]
			);
		}
	}
}

/** Moulds them wall by wall, a few milliseconds at a time. */
export function* mouldHuts(height: HeightAt): Generator<void, Mesh[]> {
	const c: Clays = {
		...{ roof: new Mould(), wood: new Mould() },
		...{ paint: new Mould(), lamp: new Mould() }
	};
	for (const h of HUTS) {
		const y0 = height(h.x, h.z);
		const [cos, sin] = [Math.cos(h.turn), Math.sin(h.turn)];
		const at: At = (u, y, v) => [h.x + u * cos - v * sin, y0 + y, h.z + u * sin + v * cos];
		roof(c, h, at);
		yield;
		yield* closed(c, h, at);
	}
	const skins: [Mould, Material][] = [
		[c.roof, dappled(built('oak', 0x8a8076, 0.95))],
		[c.wood, dappled(built('oak', 0x9a8a76))],
		[c.paint, painted(0xffffff, 0.45)],
		[c.lamp, lamplit(1.6)]
	];
	const meshes: Mesh[] = [];
	for (const [mould, material] of skins) {
		yield;
		const mesh = new Mesh(mould.geometry(), material);
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.matrixAutoUpdate = false;
		meshes.push(mesh);
	}
	return meshes;
}

export class Huts {
	readonly object = new Group();

	constructor(
		height: HeightAt,
		private readonly meshes: Mesh[] = made(mouldHuts(height))
	) {
		this.object.add(...meshes);
	}

	update(): void {}

	dispose(): void {
		for (const mesh of this.meshes) mesh.geometry.dispose();
	}
}
