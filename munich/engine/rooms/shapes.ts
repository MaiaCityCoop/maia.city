// A few shapes every room needs, in the room's own metres. The pictures lie on them in metres too:
// uv is the way along and up, so a picture of 2 m needs repeat 0.5.
//
// Let pieces overlap by 2 cm where they meet, a vault behind its wall for instance: edges that only
// touch let the sky through in fine bright dots.
import {
	BoxGeometry,
	BufferAttribute,
	BufferGeometry,
	CylinderGeometry,
	LatheGeometry,
	ShapeUtils,
	Vector2
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { V2, V3, Window } from './contract';
import { edge } from './openings';

type Hole = Pick<Window, 'at' | 'w' | 'h' | 'head'>;

/** Collects flat pieces: corners counter-clockwise as seen from the front. */
export class Sheet {
	private pos: number[] = [];
	private uv: number[] = [];
	private index: number[] = [];

	face(points: readonly V3[], uv: readonly V2[], cuts?: readonly number[][]): this {
		const first = this.pos.length / 3;
		for (const p of points) this.pos.push(...p);
		for (const p of uv) this.uv.push(...p);
		if (cuts) for (const [a, b, c] of cuts) this.index.push(first + a!, first + b!, first + c!);
		else for (let i = 2; i < points.length; i++) this.index.push(first, first + i - 1, first + i);
		return this;
	}

	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
		g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
		g.setIndex(this.index);
		g.computeVertexNormals();
		return g;
	}
}

const vectors = (ring: V2[]) => ring.map((p) => new Vector2(...p));

type Bay = { from: number; to: number; inside: V2[][] };
/**
 * Cuts a wall between its windows. In one piece, triangles would run from sill to sill along one
 * line, and daylight shows as fine dots where their edges do not quite meet.
 */
function bays(rings: V2[][], length: number): Bay[] {
	const spans = rings
		.map((ring) => {
			const xs = ring.map((p) => p[0]);
			return { low: Math.min(...xs), high: Math.max(...xs), inside: [ring] };
		})
		.sort((p, q) => p.low - q.low);
	const groups: typeof spans = [];
	for (const span of spans) {
		const last = groups.at(-1);
		if (last && span.low <= last.high) {
			last.high = Math.max(last.high, span.high);
			last.inside.push(...span.inside);
		} else groups.push(span);
	}
	if (!groups.length) return [{ from: 0, to: length, inside: [] }];
	const edges = groups.slice(1).map((g, i) => (groups[i]!.high + g.low) / 2);
	return groups.map(({ inside }, i) => ({
		from: i ? edges[i - 1]! : 0,
		to: edges[i] ?? length,
		inside
	}));
}

/**
 * A wall from a to b, left to right as one faces it from the room, with real openings. `deep` is
 * the thickness one sees in each opening; the wall's own face lies that much inside of the glass.
 */
export function pierced(
	a: V2,
	b: V2,
	[low, high]: V2,
	holes: readonly Hole[],
	deep = 0.4
): BufferGeometry {
	const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const [ux, uz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
	// Away from the room: to the left of the way from a to b, seen from above.
	const [ox, oz] = [uz, -ux];
	const place = (x: number, y: number, out = 0): V3 => [
		a[0] + ux * x + ox * out,
		y,
		a[1] + uz * x + oz * out
	];
	const sheet = new Sheet();
	const rings = holes.map((h) => {
		const at = (h.at[0] - a[0]) * ux + (h.at[2] - a[1]) * uz;
		return edge(h, 12).map(([x, y]): V2 => [at + x, Math.max(h.at[1] + y, low)]);
	});
	for (const { from, to, inside } of bays(rings, length)) {
		const outer: V2[] = [
			[from, low],
			[to, low],
			[to, high],
			[from, high]
		];
		const cuts = ShapeUtils.triangulateShape(vectors(outer), inside.map(vectors));
		const all = [outer, ...inside].flat();
		sheet.face(
			all.map(([x, y]) => place(x, y)),
			all,
			cuts
		);
	}
	for (const ring of rings)
		ring.forEach((p, i) => {
			const q = ring[(i + 1) % ring.length]!;
			sheet.face(
				[place(...q), place(...q, deep), place(...p, deep), place(...p)],
				[
					[q[0], q[1]],
					[q[0] + deep, q[1]],
					[p[0] + deep, p[1]],
					[p[0], p[1]]
				]
			);
		});
	return sheet.geometry();
}

/** A level piece, facing up (a floor) or down (a ceiling), over any outline. */
export function level(ring: readonly V2[], y: number, up = true): BufferGeometry {
	const points = ring.map((p) => new Vector2(p[0], p[1]));
	const flat = ShapeUtils.area(points) > 0 ? ring : [...ring].reverse();
	const cuts = ShapeUtils.triangulateShape(
		flat.map((p) => new Vector2(...p)),
		[]
	);
	return new Sheet()
		.face(
			flat.map(([x, z]): V3 => [x, y, z]),
			flat.map(([x, z]): V2 => [x, -z]),
			cuts.map(([a, b, c]) => (up ? [a!, c!, b!] : [a!, b!, c!]))
		)
		.geometry();
}

/** A barrel vault seen from below, along z from z0 to z1, its springing at y, `rise` high. */
export function barrel(
	[x0, x1]: V2,
	[z0, z1]: V2,
	y: number,
	rise: number,
	parts = 32
): BufferGeometry {
	const g = new BufferGeometry();
	const pos: number[] = [];
	const nor: number[] = [];
	const uv: number[] = [];
	const index: number[] = [];
	const half = (x1 - x0) / 2;
	const rows = Math.max(Math.round(Math.abs(z1 - z0) / 2), 1);
	for (let j = 0; j <= rows; j++)
		for (let i = 0; i <= parts; i++) {
			const a = (i / parts) * Math.PI;
			const [c, s] = [Math.cos(a), Math.sin(a)];
			const z = z0 + ((z1 - z0) * j) / rows;
			pos.push(x0 + half - c * half, y + s * rise, z);
			const size = Math.hypot(c * rise, s * half);
			nor.push((c * rise) / size, (-s * half) / size, 0);
			uv.push((a * (half + rise)) / 2, z);
		}
	const across = parts + 1;
	const flip = z1 > z0;
	for (let j = 0; j < rows; j++)
		for (let i = 0; i < parts; i++) {
			const k = j * across + i;
			const [p, q, r, t] = [k, k + 1, k + across, k + across + 1];
			index.push(...(flip ? [p, q, r, q, t, r] : [p, r, q, q, r, t]));
		}
	g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
	g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
	g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
	g.setIndex(index);
	return g;
}

/** Something turned on a lathe: radius and height from the foot up. */
export const turned = (profile: readonly V2[], [x, y, z]: V3, sides = 32): BufferGeometry =>
	new LatheGeometry(
		profile.map((p) => new Vector2(...p)),
		sides
	).translate(x, y, z);

export const post = ([x, y, z]: V3, r: number, h: number, sides = 24): BufferGeometry =>
	new CylinderGeometry(r, r, h, sides, 1, true).translate(x, y + h / 2, z);

/** A box standing on `at`, the middle of its foot. */
export const block = ([x, y, z]: V3, [w, h, d]: V3): BufferGeometry =>
	new BoxGeometry(w, h, d).translate(x, y + h / 2, z);

/** Joins pieces of one material: one call to draw instead of many. */
export function joined(parts: BufferGeometry[]): BufferGeometry {
	const plain = parts.map((g) => (g.index ? g.toNonIndexed() : g));
	const all = mergeGeometries(plain);
	if (!all) throw new Error('the pieces have different attributes');
	for (const g of [...parts, ...plain]) g.dispose();
	return all;
}
