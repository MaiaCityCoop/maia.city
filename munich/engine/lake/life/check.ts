// What the gate measures on the birds: how long they are, whether their skin faces the light,
// which feather lies on top and whether the neck keeps its length. Never loaded by the lake.
import { Vector3 } from 'three';
import type { Kind } from './birds/kinds';
import { TEXELS } from './birds/maker';
import { modelOf } from './birds/model';
import { jobsOf } from './birds/painter';
import { ALONG, BONE, NECK } from './birds/skeleton';
import { PER_FEATHER } from './birds/tiles';

/** Metres from bill to tail with the neck stretched, least and most, from field guides. */
export const LONG: Record<string, readonly [number, number]> = {
	greylag: [0.76, 0.89],
	drake: [0.5, 0.65],
	hen: [0.5, 0.65],
	coot: [0.34, 0.42],
	swan: [1.4, 1.6],
	heron: [0.84, 1.02],
	pigeon: [0.3, 0.36],
	sparrow: [0.135, 0.165],
	swallow: [0.16, 0.19]
};

/** The direction a model's packed normal stands for. */
function unpacked(packed: number): Vector3 {
	const [x, z] = [((packed % 2048) / 2047) * 2 - 1, (Math.floor(packed / 2048) / 2047) * 2 - 1];
	const y = 1 - Math.abs(x) - Math.abs(z);
	if (y >= 0) return new Vector3(x, y, z);
	const over = (a: number, b: number) => (1 - Math.abs(b)) * (a < 0 ? -1 : 1);
	return new Vector3(over(x, z), y, over(z, x));
}

/** The share of triangles whose winding looks away from their normals. */
export function turnedAway(kind: Kind): number {
	const step = TEXELS * 4;
	const { data } = modelOf(kind, 1);
	let [wrong, all] = [0, 0];
	for (let i = 0; i < data.length; i += step * 3) {
		const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromArray(data, i + k * step));
		const face = b!.sub(a!).cross(c!.sub(a!));
		if (face.length() < 1e-12) continue;
		all++;
		const [one, two] = [unpacked(data[i + 3]!), unpacked(data[i + step + 3]!)];
		if (one.dot(face) < 0 && two.dot(face) < 0) wrong++;
	}
	return wrong / all;
}

/** How light the root of the feather is that lies on top at a place of the body's picture. */
export function onTop(kind: Kind, layer: number, u: number, v: number): number {
	const { feathers } = jobsOf(kind, layer)[0]!;
	let top = 0;
	for (let i = 0; i < feathers.length; i += PER_FEATHER) {
		const [x, y, turn, , long, wide, m, girth, r, g, b] = feathers.slice(i, i + 11) as number[];
		const [du, dv] = [(u - x!) * m!, (v - y!) * girth!];
		const along = (-du * Math.cos(turn!) + dv * Math.sin(turn!)) / (long! * m!) + 1;
		const across = (du * Math.sin(turn!) + dv * Math.cos(turn!)) / (0.5 * wide! * girth!);
		if (along > 0.05 && along < 0.98 && Math.abs(across) < 0.85) top = (r! + g! + b!) / 3;
	}
	return top;
}

/** Metres along the neck of a posed bird; `at` moves a point of the resting model by a bone. */
export function neckLong(
	{ shape: { trunk, neck } }: Kind,
	at: (bone: number, point: readonly [number, number, number]) => Vector3
): number {
	const root = trunk[trunk.length - 1]!;
	const point = (s: number) =>
		[
			0,
			root[1] + Math.sin(neck.lean) * neck.long * s,
			-root[0] - Math.cos(neck.lean) * neck.long * s
		] as const;
	let long = 0;
	for (let i = 0; i < NECK - 1; i++)
		long += at(BONE.neck + i + 1, point(ALONG[i + 1]!)).distanceTo(
			at(BONE.neck + i, point(ALONG[i]!))
		);
	return long;
}
