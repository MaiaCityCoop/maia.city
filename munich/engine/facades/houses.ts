// The baked buildings, read back into houses: outlines whose edges know what touches them.
import type { Arrays } from '../../city/pack';
import type { Crest } from './crest';
import type { Footing, Land } from './foot';
import { COVERS, STYLES, type Cover, type Style } from './styles';

export type Facing = 'yard' | 'street' | 'shops' | 'joined';
const FACING: Facing[] = ['yard', 'street', 'shops', 'joined'];
type Rgb = readonly [number, number, number];

/** A straight stretch of wall from a to b, seen from outside from left to right. */
export type Stretch = {
	ax: number;
	az: number;
	bx: number;
	bz: number;
	length: number;
	/** Up to where a neighbour hides it, in metres over the house's ground. */
	cover: number;
	facing: Facing;
};
export type House = {
	i: number;
	/** The ground's height at its lowest corner; the other heights count from there. */
	base: number;
	bottom: number;
	eaves: number;
	top: number;
	core: boolean;
	/** 0..1, the same in every visit. */
	seed: number;
	style: Style;
	cover: Cover;
	modern: boolean;
	wall: Rgb;
	roof: Rgb;
	rings: Stretch[][];
	/** Where its roof lies in the baked arrays: first point, first and last index. */
	at: { point: number; from: number; to: number };
	/** Where the top of a wall meets the roof, which may begin lower than the eaves. */
	crest?: Crest;
	/** The land around it and the ways through it; without them it stands on level ground. */
	land?: Land;
	/** The ground floor of its n-th front, if it was worked out before (stream/houses/data.ts). */
	feet?: (front: number) => Footing;
};

export type Baked = {
	info: Float32Array;
	tint: Uint8Array;
	style: Uint8Array;
	rings: Uint16Array;
	points: Int32Array;
	runs: Uint8Array;
	run: Uint16Array;
	roofAt: Uint32Array;
	roofXZ: Int32Array;
	roofY: Int16Array;
	roofIndex: Uint16Array;
};

/** Reads on through the points and runs, which lie one after the other for all houses. */
class Reader {
	private point = 0;
	private run = 0;
	constructor(private c: Baked) {}

	ring(size: number): Stretch[] {
		const { points, runs, run } = this.c;
		const out: Stretch[] = [];
		for (let k = 0; k < size; k++) {
			const p = this.point + k;
			const q = this.point + ((k + 1) % size);
			const [ax, az] = [points[p * 2]! / 100, points[p * 2 + 1]! / 100];
			const [dx, dz] = [points[q * 2]! / 100 - ax, points[q * 2 + 1]! / 100 - az];
			const whole = Math.hypot(dx, dz);
			let from = 0;
			for (let r = 0; r < runs[p]!; r++, this.run++) {
				const end = run[this.run * 3]! / 65535;
				const length = (end - from) * whole;
				if (length > 0.01)
					out.push({
						ax: ax + dx * from,
						az: az + dz * from,
						bx: ax + dx * end,
						bz: az + dz * end,
						length,
						cover: run[this.run * 3 + 1]! / 100,
						facing: FACING[run[this.run * 3 + 2]!]!
					});
				from = end;
			}
		}
		this.point += size;
		return out;
	}
}

export function readHouses(arrays: Arrays): House[] {
	const c = arrays as unknown as Baked;
	const reader = new Reader(c);
	const out: House[] = [];
	const tone = (at: number): Rgb => [c.tint[at]!, c.tint[at + 1]!, c.tint[at + 2]!];
	for (let at = 0; at < c.rings.length; ) {
		const i = c.rings[at]!;
		const count = c.rings[at + 1]!;
		const rings: Stretch[][] = [];
		for (let r = 0; r < count; r++) rings.push(reader.ring(c.rings[at + 2 + r]!));
		at += 2 + count;
		out.push({
			i,
			base: c.info[i * 6]!,
			bottom: c.info[i * 6 + 1]!,
			eaves: c.info[i * 6 + 2]!,
			top: c.info[i * 6 + 3]!,
			core: c.info[i * 6 + 4]! > 0,
			seed: c.info[i * 6 + 5]!,
			style: STYLES[c.style[i * 4]!]!,
			cover: COVERS[c.style[i * 4 + 2]!]!,
			modern: c.style[i * 4 + 3]! > 0,
			wall: tone(i * 6),
			roof: tone(i * 6 + 3),
			rings,
			at: { point: c.roofAt[i * 2]!, from: c.roofAt[i * 2 + 1]!, to: c.roofAt[i * 2 + 3]! }
		});
	}
	return out;
}

/** A steady number in 0..1 for the n-th choice about a house. */
export function pick(seed: number, n: number): number {
	const v = Math.sin((seed + 0.137) * 1213.7 + n * 78.233) * 43758.5453;
	return v - Math.floor(v);
}
