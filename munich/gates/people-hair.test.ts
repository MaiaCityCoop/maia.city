// Hair of the measured body by the ruler: it grows out of the scalp and never through it, covers it
// without a hole or a seam, starts as a thin line and not as an edge, costs what its distance
// allows, and is the same every time.
import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { pack } from '../engine/people/library';
import { read } from '../engine/people/measured/file';
import { measuredHairOf } from '../engine/people/measured/hair';
import { CUTS } from '../engine/people/measured/hair-cuts';
import { CURLS, EDGE, IDS, STRAND } from '../engine/people/measured/hair-grow';
import { HEART, skullOf } from '../engine/people/measured/hair-scalp';
import { type Fine, MARKS } from '../engine/people/models/paint';
import type { Shape, V3 } from '../engine/people/models/shape';

const plain = gunzipSync(readFileSync(new URL('../assets/people.bin', import.meta.url).pathname));
const bytes = () => plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength);
const file = read(bytes() as ArrayBuffer);
const skull = skullOf(file);
const NAMES = Object.keys(CUTS);
type Corner = Shape['corners'][number];
const kept = new Map<string, Corner[]>();
const cornersOf = (name: string, fine: Fine = 'closest') => {
	const key = `${name} ${fine}`;
	if (!kept.has(key))
		kept.set(
			key,
			measuredHairOf(file, name, fine).corners.filter((c) => c.paint === 1)
		);
	return kept.get(key)!;
};
const codeOf = (c: Corner) => Math.round((c.mark ?? 0) * MARKS);
const isUnder = (c: Corner) => Math.floor(codeOf(c) / STRAND.under) % 2 === 1;
const isCurl = (c: Corner) =>
	isUnder(c) &&
	Math.floor(codeOf(c) / STRAND.width) % 4 === 1 &&
	Math.floor(codeOf(c) / STRAND.id) >= CURLS;
/** The under layer on the skull, without what hangs from it. */
const isCap = (c: Corner) => isUnder(c) && Math.floor(codeOf(c) / STRAND.width) % 4 !== 1;
const wayTo = ([x, y, z]: V3): V3 => {
	const d: V3 = [x - HEART[0], y - HEART[1], z - HEART[2]];
	const long = Math.hypot(...d);
	return [d[0] / long, d[1] / long, d[2] / long];
};
/** Metres outside the skin itself, and below the collar outside the clothes. */
const clear = (p: V3) => {
	const on = skull.over(wayTo(p));
	const [far, skin] = [p, on].map((q) => Math.hypot(...q.map((v, k) => v - HEART[k]!))) as [
		number,
		number
	];
	return p[1] > 1.5 ? far - skin : skull.outside(p, false).d;
};
const key = (p: V3) => p.map((v) => Math.round(v * 1e5)).join();

describe('hair on the measured head', () => {
	test('has the cuts one meets in Munich', () => {
		expect(NAMES.length).toBeGreaterThanOrEqual(13);
	});

	test('no corner of it lies inside skin or cloth', () => {
		for (const name of NAMES) {
			const deep = cornersOf(name).filter((c) => clear(c.p) < -0.0015);
			// At its two edges a strip that lies on a bowed place may dip in by a hair.
			expect([name, deep.length / cornersOf(name).length < 0.01]).toEqual([name, true]);
		}
	});

	test('its under layer covers the whole scalp, and both halves meet', () => {
		for (const name of NAMES)
			for (const fine of ['closest', true, false] as const) {
				const cap = cornersOf(name, fine).filter(isCap);
				const sides = new Map<string, number>();
				for (let i = 0; i < cap.length; i += 3)
					for (let k = 0; k < 3; k++) {
						const [a, b] = [key(cap[i + k]!.p), key(cap[i + ((k + 1) % 3)]!.p)];
						if (a === b) continue;
						const one = a < b ? `${a}|${b}` : `${b}|${a}`;
						sides.set(one, (sides.get(one) ?? 0) + (a < b ? 1 : -1));
					}
				// It may only be open where hair begins.
				const open = [...sides].filter(([, n]) => n).flatMap(([one]) => one.split('|'));
				const inside = open.filter((one) => {
					const p = one.split(',').map((v) => Number(v) / 1e5) as unknown as V3;
					return skull.field(wayTo(p)) > 0.53;
				});
				expect([name, fine, open.length > 6, inside.length]).toEqual([name, fine, true, 0]);
			}
	});

	test('no flat side of the under layer cuts into the head further off', () => {
		for (const name of NAMES)
			for (const fine of [true, false] as const) {
				const cap = cornersOf(name, fine).filter(isCap);
				let deepest = 1;
				for (let i = 0; i < cap.length; i += 3) {
					const [a, b, c] = [cap[i]!.p, cap[i + 1]!.p, cap[i + 2]!.p];
					const middle = [0, 1, 2].map((k) => (a[k]! + b[k]! + c[k]!) / 3) as unknown as V3;
					if (skull.field(wayTo(middle)) > 0.55) deepest = Math.min(deepest, clear(middle));
				}
				// Skin that comes through would be a bald spot which nobody has from nearer by.
				expect([name, fine, deepest > 0 ? 'outside' : deepest]).toEqual([name, fine, 'outside']);
			}
	});
});

describe('hair on the measured head, from its line on', () => {
	test('it begins with single hairs, over about a centimetre', () => {
		expect(EDGE.to - EDGE.from).toBeGreaterThanOrEqual(0.008);
		expect(EDGE.to - EDGE.from).toBeLessThanOrEqual(0.0165);
		expect(EDGE.skin).toBeGreaterThanOrEqual(0.008);
		expect(EDGE.skin).toBeLessThanOrEqual(0.0175);
		for (const name of NAMES) {
			// What the paint is told there: 0 on the line, and 1 three centimetres further in.
			const cap = cornersOf(name).filter(isCap);
			const [low, high] = [
				Math.min(...cap.map((c) => c.told![1])),
				Math.max(...cap.map((c) => c.told![1]))
			];
			expect([name, low < 0.1, high]).toEqual([name, true, 1]);
		}
	});
});

describe('tufts on the measured head', () => {
	test('no tuft floats: each begins on the scalp or at its band, and curls lie in the hair', () => {
		for (const name of NAMES) {
			// A strip is six corners a step; where one does not go on from the last, a tuft begins.
			const tufts = cornersOf(name).filter((c) => !isUnder(c));
			const begins = tufts.filter((_, i) => {
				const last = tufts[i - (i % 6) - 1];
				const first = tufts[i - (i % 6)]!;
				return [0, 1, 3].includes(i % 6) && String(last?.p) !== String(first.p);
			});
			const loose = begins.filter(
				(c) => Math.floor(codeOf(c) / STRAND.id) < 400 && Math.abs(clear(c.p)) > 0.004
			);
			expect([name, begins.length > 90 || !!CUTS[name]!.rings, loose.length]).toEqual([
				...[name, true, 0]
			]);
			const curls = cornersOf(name).filter(isCurl);
			const cut = CUTS[name]!;
			const most = 1.3 * Math.max(cut.high, cut.beside) + cut.wide;
			const off = curls.filter((c) => clear(c.p) > most || clear(c.p) < -0.0015);
			expect([name, off.map((c) => [...c.p, clear(c.p)].map((v) => v.toFixed(4)))]).toEqual([
				name,
				[]
			]);
		}
	});
});

describe('hair on the measured head, counted', () => {
	test('costs what its distance allows', () => {
		for (const name of NAMES)
			for (const [fine, most] of [
				['closest', 3600],
				[true, 700],
				[false, 150]
			] as const)
				expect([name, fine, cornersOf(name, fine).length / 3 <= most]).toEqual([name, fine, true]);
	});

	test('is the same every time, and says so in numbers the table can hold', () => {
		const print = (own: typeof file) =>
			createHash('sha256')
				.update(new Uint8Array(pack(measuredHairOf(own, 'waves', true)).data.buffer))
				.digest('hex');
		expect(print(read(bytes() as ArrayBuffer))).toBe(print(file));
		for (const c of cornersOf('knot')) {
			expect(codeOf(c) % 2).toBe(1);
			expect(codeOf(c)).toBeLessThan(STRAND.id * IDS);
		}
	});
});
