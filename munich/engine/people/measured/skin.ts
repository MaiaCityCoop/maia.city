// Puts a piece of measured skin into a Shape, the form everything here is drawn from.
import { MARKS, PAINT } from '../models/paint';
import type { Hold, Shape, V3 } from '../models/shape';
import type { Skin } from './contract';

export type Put = {
	paint?: number;
	/** The left limb instead of the right one. */
	left?: boolean;
	/** What the shader should know of a point, as whole numbers over MARKS (models/paint.ts). */
	mark?: (i: number) => number;
	/** Two fields from 0 to 1 that go along to the shader, as vLock.xy. */
	told?: (i: number) => readonly [number, number];
	/** Which bones move it; without this the measured ones. */
	hold?: (p: V3, i: number) => Hold;
	/** Above 0 where skin is wanted; it is cut clean along 0. */
	wanted?: (p: V3) => number;
	/** The last word on where a point lies. */
	bent?: (p: V3, i: number) => V3;
};

/** Bones of the right side and their twins: the table of bones has the left ones three before. */
const twin = (bone: number) =>
	(bone >= 6 && bone <= 8) || (bone >= 12 && bone <= 14) ? bone - 3 : bone;

/** The two bones of a point and the share of the second, on its own side. */
export const heldBy = ([a, b, second]: Float32Array, left: boolean): Hold =>
	left ? [twin(a!), twin(b!), second!] : [a!, b!, second!];

export type Corner = Shape['corners'][number];
const mix = (a: V3, b: V3, t: number) => a.map((v, k) => v + (b[k]! - v) * t) as unknown as V3;

/** The bones of a place between two others: of all of theirs the two that hold it most. */
function held(a: Hold, b: Hold, t: number): Hold {
	if (a[0] === b[0] && a[1] === b[1]) return mix(a, b, t) as Hold;
	const shares = new Map<number, number>();
	for (const [bone, share] of [
		[a[0], (1 - t) * (1 - a[2])],
		[a[1], (1 - t) * a[2]],
		[b[0], t * (1 - b[2])],
		[b[1], t * b[2]]
	] as const)
		shares.set(bone, (shares.get(bone) ?? 0) + share);
	const [first, second] = [...shares].sort((x, y) => y[1] - x[1]);
	return [first![0], second![0], second![1] / (first![1] + second![1])];
}

/** A corner between two; what cannot be mixed comes from the first. */
const mid = (a: Corner, b: Corner, t: number): Corner => ({
	...a,
	p: mix(a.p, b.p, t),
	n: mix(a.n, b.n, t),
	shade: a.shade + (b.shade - a.shade) * t,
	hold: held(a.hold, b.hold, t)
});

/** What is left of a triangle on the wanted side of a line. */
export function clipped(three: Corner[], wanted: (p: V3) => number): Corner[] {
	const off = three.map((c) => wanted(c.p));
	if (off.every((v) => v >= 0)) return three;
	const left: Corner[] = [];
	for (const [k, c] of three.entries()) {
		const [next, a, b] = [three[(k + 1) % 3]!, off[k]!, off[(k + 1) % 3]!];
		if (a >= 0) left.push(c);
		if (a >= 0 !== b >= 0) left.push(mid(c, next, a / (a - b)));
	}
	return left.length < 3 ? [] : left.slice(2).flatMap((c, k) => [left[0]!, left[k + 1]!, c]);
}

export function put(s: Shape, skin: Skin, how: Put = {}): Shape {
	const { points, normals, triangles, fields, holds } = skin;
	const { paint = PAINT.skin, left, mark, told, hold, wanted, bent } = how;
	const k = left ? -1 : 1;
	const corners = Array.from({ length: points.length / 3 }, (_, i) => {
		const [x, y, z] = [points[i * 3]! * k, points[i * 3 + 1]!, points[i * 3 + 2]!];
		const p: V3 = bent ? bent([x, y, z], i) : [x, y, z];
		return {
			...{ p, paint, shade: fields.shade[i]!, mark: (mark?.(i) ?? 0) / MARKS },
			...(told && { told: told(i) }),
			n: [normals[i * 3]! * k, normals[i * 3 + 1]!, normals[i * 3 + 2]!] as V3,
			hold: hold?.(p, i) ?? heldBy(holds.subarray(i * 3, i * 3 + 3), !!left)
		};
	});
	for (let t = 0; t < triangles.length; t += 3) {
		const three = [triangles[t]!, triangles[t + 1]!, triangles[t + 2]!];
		if (left) three.reverse();
		const own = three.map((i) => corners[i]!);
		s.corners.push(...(wanted ? clipped(own, wanted) : own));
	}
	return s;
}
