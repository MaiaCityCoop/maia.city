// Hedges, flower beds and the ribbons of flowers in the Hofgarten. Each has a solid body that is
// always there, and tufts of leaves or flowers that stand on it near the viewer.
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { tileLayer } from './model';
import { chance } from './species';

type Pt = [number, number];
/** The kinds of plots, in the order the bake counts them (munich/bake/props.ts). */
const KINDS = ['hedge', 'flowers', 'parterre'] as const;
export type Plot = { kind: (typeof KINDS)[number]; tall: number; rings: Pt[][] };
/** One card standing on a bed or a hedge. `kind` 0 is a hedge's twig, 1 a flower. */
export type Tuft = {
	x: number;
	y: number;
	z: number;
	kind: 0 | 1;
	size: number;
	lean: Pt;
	patch: number;
};

export function readPlots(arrays: Arrays): Plot[] {
	const { plots, plotAt } = arrays as { plots: Uint16Array; plotAt: Int32Array };
	const list: Plot[] = [];
	let point = 0;
	for (let at = 0; at < plots.length; ) {
		const [kind, tall, count] = plots.subarray(at, at + 3) as unknown as [number, number, number];
		const rings = [...plots.subarray(at + 3, at + 3 + count)].map((size) => {
			const ring = Array.from(
				{ length: size },
				(_, k): Pt => [plotAt[(point + k) * 2]! / 100, plotAt[(point + k) * 2 + 1]! / 100]
			);
			point += size;
			return open(ring);
		});
		list.push({ kind: KINDS[kind]!, tall: tall / 100, rings });
		at += 3 + count;
	}
	return list;
}

/** Without the repeated last point, and with the outside to the left of every edge. */
function open(ring: Pt[]): Pt[] {
	const [a, b] = [ring[0]!, ring.at(-1)!];
	const list = Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02 ? ring.slice(0, -1) : ring;
	return list;
}

const areaOf = (ring: Pt[]) =>
	ring.reduce((sum, [x, z], i) => {
		const [u, v] = ring[(i + 1) % ring.length]!;
		return sum + x * v - u * z;
	}, 0) / 2;

/** A ring moved inwards by some metres, corner by corner. */
export function inset(ring: Pt[], by: number): Pt[] {
	const turn = Math.sign(areaOf(ring)) || 1;
	const n = ring.length;
	return ring.map((p, i) => {
		const [a, b] = [ring[(i + n - 1) % n]!, ring[(i + 1) % n]!];
		const side = (q: Pt, r: Pt): Pt => {
			const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
			return [(-(r[1] - q[1]) / l) * turn, ((r[0] - q[0]) / l) * turn];
		};
		const [m, k] = [side(a, p), side(p, b)];
		const corner = Math.max(1 + m[0] * k[0] + m[1] * k[1], 0.4);
		return [p[0] + ((m[0] + k[0]) / corner) * by, p[1] + ((m[1] + k[1]) / corner) * by];
	});
}

/** Lawns' flower ribbons: from this far inside the edge to that far. */
const RIBBON = [0.75, 1.85] as const;

/** The outline a plot's plants really fill. */
export const planted = (plot: Plot): Pt[][] =>
	plot.kind === 'parterre'
		? [inset(plot.rings[0]!, RIBBON[0]), inset(plot.rings[0]!, RIBBON[1])]
		: plot.rings;

class Body {
	pos: number[] = [];
	normal: number[] = [];
	leaf: number[] = [];
	index: number[] = [];
	put(x: number, y: number, z: number, n: number[], leaf: number[]): number {
		this.pos.push(x, y, z);
		this.normal.push(...n);
		this.leaf.push(...leaf);
		return this.pos.length / 3 - 1;
	}
}

/** Metres one picture of leaves covers on a hedge. */
const TILE = 0.9;

/** A flower bed's points say which patch and which kind of bed; a hedge's where its leaves lie. */
function raise(b: Body, plot: Plot, patch: number, height: HeightAt): void {
	const hedge = plot.kind === 'hedge';
	const top = hedge ? plot.tall : 0.035;
	const say = (u: number, v: number) =>
		hedge
			? [u / TILE, v / TILE, tileLayer('hedge')]
			: [patch, plot.kind === 'parterre' ? 2 : 1, -1];
	const rings = planted(plot);
	const shoulder = hedge ? 0.09 : 0.2;
	const caps = rings.map((r, i) => inset(r, i ? -shoulder : shoulder));
	// A bed runs out flat into the lawn; an upright edge looked like a black plastic border.
	const feet = hedge ? rings : rings.map((r, i) => inset(r, i ? 0.3 : -0.3));
	rings.forEach((ring, r) => {
		// The sides of a ring and of a hole both face away from the leaves.
		const out = (Math.sign(areaOf(ring)) || 1) * (r ? -1 : 1);
		let along = 0;
		for (let i = 0; i < ring.length; i++) {
			const j = (i + 1) % ring.length;
			const [p, q] = [ring[i]!, ring[j]!];
			const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
			if (long < 1e-3) continue;
			const n: Pt = [((q[1] - p[1]) / long) * out, (-(q[0] - p[0]) / long) * out];
			const rows: [Pt, Pt, number, number][] = [
				[feet[r]![i]!, feet[r]![j]!, hedge ? -0.15 : -0.07, hedge ? 0 : 2],
				[p, q, hedge ? top - shoulder : top * 0.6, hedge ? 0.25 : 3],
				[caps[r]![i]!, caps[r]![j]!, top, 1]
			];
			const ids = rows.map(([a, c, up, lift]) =>
				[a, c].map((v, k) =>
					b.put(v[0], height(v[0], v[1]) + up, v[1], [n[0], lift, n[1]], say(along + k * long, up))
				)
			);
			for (let k = 0; k < 2; k++) {
				const [[a, c], [d, e]] = [ids[k]!, ids[k + 1]!] as [[number, number], [number, number]];
				b.index.push(a, c, e, a, e, d);
			}
			along += long;
		}
	});
	const flat = caps.map((ring) => ring.map(([x, z]) => new Vector2(x, z)));
	const first = b.pos.length / 3;
	for (const v of flat.flat()) b.put(v.x, height(v.x, v.y) + top, v.y, [0, 1, 0], say(v.x, v.y));
	for (const [i, j, k] of ShapeUtils.triangulateShape(flat[0]!, flat.slice(1)) as [
		number,
		number,
		number
	][])
		b.index.push(first + i, first + j, first + k);
}

/** Turns every triangle so that it is seen from the side its corners' normals point to. */
function facing({ pos, normal, index }: Body): number[] {
	const at = (i: number) => [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!] as const;
	for (let t = 0; t < index.length; t += 3) {
		const [a, b, c] = [index[t]!, index[t + 1]!, index[t + 2]!];
		const [p, q, r] = [at(a), at(b), at(c)];
		const [u, v] = [q, r].map((o) => [o[0] - p[0], o[1] - p[1], o[2] - p[2]] as const);
		const out =
			(u![1] * v![2] - u![2] * v![1]) * normal[a * 3]! +
			(u![2] * v![0] - u![0] * v![2]) * normal[a * 3 + 1]! +
			(u![0] * v![1] - u![1] * v![0]) * normal[a * 3 + 2]!;
		if (out < 0) [index[t + 1], index[t + 2]] = [c, b];
	}
	return index;
}

/** One mesh for all hedges or for all beds, few enough triangles to be drawn always. */
export function bodies(plots: Plot[], hedge: boolean, height: HeightAt): BufferGeometry {
	const b = new Body();
	plots.forEach((plot, i) => {
		if ((plot.kind === 'hedge') === hedge) raise(b, plot, i * 3, height);
	});
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(b.pos), 3));
	geometry.setAttribute('normal', new BufferAttribute(new Float32Array(b.normal), 3));
	geometry.setAttribute('leaf', new BufferAttribute(new Float32Array(b.leaf), 3));
	geometry.setIndex(new BufferAttribute(new Uint32Array(facing(b)), 1));
	return geometry;
}

function inside(rings: Pt[][], x: number, z: number): boolean {
	let hit = false;
	for (const ring of rings)
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			const [[ax, az], [bx, bz]] = [ring[i]!, ring[j]!];
			if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
		}
	return hit;
}

function flowers(plot: Plot, patch: number, height: HeightAt, out: Tuft[]): void {
	const rings = planted(plot);
	const step = plot.kind === 'parterre' ? 0.36 : 0.46;
	const [xs, zs] = [0, 1].map((k) => rings[0]!.map((p) => p[k]!));
	for (let x = Math.min(...xs!); x < Math.max(...xs!); x += step)
		for (let z = Math.min(...zs!); z < Math.max(...zs!); z += step) {
			const px = x + (chance(x, z) - 0.5) * step * 0.8;
			const pz = z + (chance(z, x) - 0.5) * step * 0.8;
			if (!inside(rings, px, pz)) continue;
			// Each bed is a mix of three colours, as gardeners plant it; large beds change every few metres.
			const band = plot.kind === 'parterre' ? 0 : Math.floor(px / 4) + Math.floor(pz / 3);
			const flower = patch + band + Math.floor(chance(px, pz) * 3);
			const size = 0.4 + chance(px, 9) * 0.14;
			out.push({
				x: px,
				y: height(px, pz) + 0.05,
				z: pz,
				kind: 1,
				size,
				lean: [0, 0],
				patch: flower
			});
		}
}

function twigs(plot: Plot, height: HeightAt, out: Tuft[]): void {
	plot.rings.forEach((ring, r) => {
		const turn = (Math.sign(areaOf(ring)) || 1) * (r ? -1 : 1);
		for (let i = 0; i < ring.length; i++) {
			const [p, q] = [ring[i]!, ring[(i + 1) % ring.length]!];
			const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
			const n: Pt = [((q[1] - p[1]) / (long || 1)) * turn, (-(q[0] - p[0]) / (long || 1)) * turn];
			const count = Math.round(long * 7);
			for (let k = 0; k < count; k++) {
				const t = (k + chance(p[0], k)) / count;
				const [x, z] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
				// Most twigs stick out along the upper edge, where a hedge is cut last.
				const up = plot.tall * (1 - 0.92 * chance(z, k) ** 2.2);
				out.push({
					x: x - n[0] * 0.05,
					y: height(x, z) + up - 0.06,
					z: z - n[1] * 0.05,
					kind: 0,
					size: 0.15 + chance(k, x) * 0.12,
					lean: [n[0], n[1]],
					patch: 0
				});
			}
		}
	});
}

export function tuftsOf(plots: Plot[], height: HeightAt): Tuft[] {
	const out: Tuft[] = [];
	plots.forEach((plot, i) =>
		plot.kind === 'hedge' ? twigs(plot, height, out) : flowers(plot, i * 3, height, out)
	);
	return out;
}
