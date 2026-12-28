// The ground of the whole city as it is seen from afar (engine/stream/ground/far.ts): its heights at
// every 32 metres, and what lies there at every four.
import { WORLD } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import type { TileId } from '../../../city/tile';
import { kindOf } from '../../../engine/ground/kinds';
import { WHOLE } from '../../../engine/stream/ground/data';
import {
	DOT,
	DOTS,
	halved,
	HIGH,
	LOW,
	MOST,
	SQUARE,
	WIDE
} from '../../../engine/stream/ground/far';
import { wound } from '../../../engine/stream/wire';
import { type Homes, WORDS } from './cells';
import { wideField } from './field';

/** Metres around a corner in which the sunken ground lies under everything, and by how much. */
const [AROUND, UNDER] = [128, 2.5];
/** Dots along one side of a picture's dot at which the map is asked what lies there. */
const FINER = 2;

/** What lies at every point of a grid `DOT / FINER` metres apart: the last piece drawn there. */
function painted({ pieces, kinds, xz, index }: Arrays): Uint8Array {
	const step = DOT / FINER;
	const [wide, high] = [DOTS[0] * FINER, DOTS[1] * FINER];
	const out = new Uint8Array(wide * high).fill(kindOf('grass'));
	for (let p = 0; p < pieces!.length; p += WORDS) {
		const [, zone, x0, z0, size, v0, , i0, n] = pieces!.subarray(p, p + WORDS) as unknown as Nine;
		// The centre is there twice, and the plain one is all one sees from afar.
		if (zone === 1) continue;
		const at = (i: number): [number, number] => {
			const v = (v0 + index![i]!) * 2;
			return [
				(x0 + (xz![v]! / 65535) * size - WORLD.minX) / step - 0.5,
				(z0 + (xz![v + 1]! / 65535) * size - WORLD.minZ) / step - 0.5
			];
		};
		for (let i = i0; i < i0 + n; i += 3)
			fill(out, wide, high, at(i), at(i + 1), at(i + 2), kinds![p / WORDS]!);
	}
	return out;
}
type Nine = [number, number, number, number, number, number, number, number, number];
type Pt = readonly [number, number];

function fill(
	out: Uint8Array,
	wide: number,
	high: number,
	a: Pt,
	b: Pt,
	c: Pt,
	kind: number
): void {
	const turn = Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
	if (!turn) return;
	const side = (p: Pt, q: Pt, x: number, z: number) =>
		((q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0])) * turn >= -1e-9;
	const [r0, r1] = [Math.ceil(Math.min(a[1], b[1], c[1])), Math.floor(Math.max(a[1], b[1], c[1]))];
	const [c0, c1] = [Math.ceil(Math.min(a[0], b[0], c[0])), Math.floor(Math.max(a[0], b[0], c[0]))];
	for (let r = Math.max(r0, 0); r <= Math.min(r1, high - 1); r++)
		for (let x = Math.max(c0, 0); x <= Math.min(c1, wide - 1); x++)
			if (side(a, b, x, r) && side(b, c, x, r) && side(c, a, x, r)) out[r * wide + x] = kind;
}

function heights(land: HeightAt): Record<'high' | 'deep' | 'lean', Uint8Array> {
	const corners = (WIDE + 1) * (HIGH + 1);
	const place = (k: number) =>
		[
			WORLD.minX + (k % (WIDE + 1)) * SQUARE,
			WORLD.minZ + Math.floor(k / (WIDE + 1)) * SQUARE
		] as const;
	const cm = (y: number) => Math.round((y - LOW) * 100);
	const high = Uint16Array.from({ length: corners }, (_, k) => cm(land(...place(k))));
	const reach = AROUND / SQUARE;
	const deep = high.map((_, k) => {
		const [i, j] = [k % (WIDE + 1), Math.floor(k / (WIDE + 1))];
		let low = Infinity;
		for (let b = Math.max(j - reach, 0); b <= Math.min(j + reach, HIGH); b++)
			for (let a = Math.max(i - reach, 0); a <= Math.min(i + reach, WIDE); a++)
				low = Math.min(low, high[b * (WIDE + 1) + a]!);
		return low - UNDER * 100;
	});
	const lean = new Uint8Array(corners * 2);
	for (let k = 0; k < corners; k++) {
		const [x, z] = place(k);
		const across = (land(x - SQUARE / 2, z) - land(x + SQUARE / 2, z)) / SQUARE;
		const along = (land(x, z - SQUARE / 2) - land(x, z + SQUARE / 2)) / SQUARE;
		const long = 127 / Math.hypot(across, 1, along);
		lean[k * 2] = Math.trunc(across * long) + 128;
		lean[k * 2 + 1] = Math.trunc(along * long) + 128;
	}
	return { high: wound(high), deep: wound(deep), lean };
}

/** The file, and in which order the tiles have their numbers. */
export function farGround(
	map: Arrays,
	field: Uint8Array,
	land: HeightAt,
	homes: Homes
): { arrays: Arrays; order: TileId[] } {
	const order: TileId[] = [];
	const tile = Uint8Array.from({ length: WIDE * HIGH }, (_, k) => {
		const [x, z] = [(k % WIDE) + 0.5, Math.floor(k / WIDE) + 0.5];
		const id = homes.at(WORLD.minX + x * SQUARE, WORLD.minZ + z * SQUARE).slice(0, WHOLE);
		if (!order.includes(id)) order.push(id);
		return order.indexOf(id);
	});
	if (order.length > MOST) throw new Error(`${order.length} tiles, and room for ${MOST}`);
	return {
		arrays: {
			...heights(land),
			tile,
			kinds: halved(painted(map), DOTS[0] * FINER, DOTS[1] * FINER, FINER),
			field: wideField(field)
		},
		order
	};
}
