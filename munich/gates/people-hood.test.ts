// Hair under a hood stays under it: no lock comes out through the cloth.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { read } from '../engine/people/measured/file';
import { HAT_STYLES, measuredHatOf } from '../engine/people/measured/hats';
import { PAINT } from '../engine/people/models/paint';
import type { V3 } from '../engine/people/models/shape';

const plain = gunzipSync(readFileSync(new URL('../assets/people.bin', import.meta.url).pathname));
const file = read(
	plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer
);
type Three = [V3, V3, V3];
const from: V3 = [0, 1.66, 0.01];
const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const across = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
/** How far the cloth is from the middle of the head on this way, 0 where there is none. */
function clothAt(cloth: readonly Three[], way: V3): number {
	let far = 0;
	for (const [a, b, c] of cloth) {
		const [e, g] = [less(b, a), less(c, a)];
		const h = across(way, g);
		const q = dot(e, h);
		if (Math.abs(q) < 1e-12) continue;
		const s = less(from, a);
		const w = across(s, e);
		const [u, v] = [dot(s, h) / q, dot(way, w) / q];
		if (u >= 0 && v >= 0 && u + v <= 1) far = Math.max(far, dot(g, w) / q);
	}
	return far;
}
/** The farthest that any corner or middle of a face of hair stands outside the cloth. */
function farthestOut(fine: 'closest' | true, style: number): number {
	const { corners } = measuredHatOf(file, 'hood', fine, style);
	const [hair, cloth]: [Three[], Three[]] = [[], []];
	for (let i = 0; i < corners.length; i += 3) {
		const three = [corners[i]!.p, corners[i + 1]!.p, corners[i + 2]!.p] as Three;
		(corners[i]!.paint === PAINT.hair ? hair : cloth).push(three);
	}
	expect(hair.length).toBeGreaterThan(30);
	let most = 0;
	for (const three of hair) {
		const [a, b, c] = three;
		const middle: V3 = [
			(a[0] + b[0] + c[0]) / 3,
			(a[1] + b[1] + c[1]) / 3,
			(a[2] + b[2] + c[2]) / 3
		];
		for (const p of [...three, middle]) {
			const way = less(p, from);
			const long = Math.sqrt(dot(way, way));
			const at = clothAt(cloth, [way[0] / long, way[1] / long, way[2] / long]);
			if (at) most = Math.max(most, long - at);
		}
	}
	return most;
}

describe('hair under a hood', () => {
	test('does not come out through the cloth', () => {
		for (const fine of ['closest', true] as const)
			for (let style = 0; style < HAT_STYLES.hood; style++) {
				const out = farthestOut(fine, style);
				expect([fine, style, out < 0.0005 ? 'under it' : out]).toEqual([fine, style, 'under it']);
			}
	});
});
