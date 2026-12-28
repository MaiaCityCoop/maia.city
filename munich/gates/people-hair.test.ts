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
import { EDGE, IDS, STRAND } from '../engine/people/measured/hair-grow';
import { CARD, LOCKS, TONES } from '../engine/people/measured/hair-locks';
import { HEART, skullOf } from '../engine/people/measured/hair-scalp';
import { dot } from '../engine/people/measured/hair-strip';
import { type Fine, MARKS } from '../engine/people/models/paint';
import { cross, type Shape, type V3 } from '../engine/people/models/shape';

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
const lockOf = (c: Corner) => LOCKS[Math.floor(codeOf(c) / CARD.lock) % LOCKS.length]!;
const isCurl = (c: Corner) => !isUnder(c) && /curl|tight/.test(lockOf(c));
/** Hair that is tied begins at its band, and says so in its tone. */
const isTied = (c: Corner) => Math.floor(codeOf(c) / CARD.tone) >= TONES.free;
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
/** Metres from the middle of the skull to the closed hair, straight through a place. */
const coverAt = (cap: readonly Corner[], p: V3): number => {
	const way = wayTo(p);
	let far = 0;
	for (let i = 0; i < cap.length; i += 3) {
		const [a, b, c] = [cap[i]!.p, cap[i + 1]!.p, cap[i + 2]!.p];
		const [u, v, o] = [0, 1, 2].map((k) => [b[k]! - a[k]!, c[k]! - a[k]!, HEART[k]! - a[k]!]);
		const [e, f, g] = [0, 1, 2].map((col) => [u![col]!, v![col]!, o![col]!] as V3);
		const q = cross(way, f!);
		const det = dot(e!, q);
		if (Math.abs(det) < 1e-12) continue;
		const s = dot(g!, q) / det;
		const w = cross(g!, e!);
		const t = dot(way, w) / det;
		if (s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6) far = Math.max(far, dot(f!, w) / det);
	}
	return far;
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
				// Where it is told nothing grows its shader draws nothing.
				const drawn = new Set(cap.filter((c) => c.told![1] > 0.12).map((c) => key(c.p)));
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
					return drawn.has(one) && skull.field(wayTo(p)) > 0.53;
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
	test('no card floats: each begins on the skin or on the closed hair, and curls lie in it', () => {
		for (const name of NAMES) {
			// A strip is six corners a step; where one does not go on from the last, a card begins.
			const tufts = cornersOf(name).filter((c) => !isUnder(c));
			const begins = tufts.filter(
				(c, i) => i % 6 === 0 && String(tufts[i - 1]?.p) !== String(c.p) && c.told![1] === 0
			);
			const closed = cornersOf(name).filter(isUnder);
			const off = begins
				.filter((c) => !isTied(c) && !isCurl(c))
				.map((c) => {
					const other = tufts[tufts.indexOf(c) + 1]!;
					const root = c.p.map((v, k) => (v + other.p[k]!) / 2) as unknown as V3;
					const far = Math.hypot(...root.map((v, k) => v - HEART[k]!));
					return Math.min(Math.abs(clear(root)), Math.max(far - coverAt(closed, root), 0));
				});
			const middle = off.reduce((a, b) => a + b, 0) / Math.max(off.length, 1);
			expect([name, begins.length > 60 || !!CUTS[name]!.rings]).toEqual([name, true]);
			// The ground has corners every two centimetres and the hair on it is round.
			const said = [off.filter((v) => v > 0.01).length, middle < 0.003 ? 'on it' : middle];
			expect([name, ...said]).toEqual([name, 0, 'on it']);
			const curls = cornersOf(name).filter(isCurl);
			const cut = CUTS[name]!;
			const most = 1.3 * Math.max(cut.high, cut.beside) + cut.wide;
			const stands = curls.filter((c) => clear(c.p) > most || clear(c.p) < -0.0015);
			expect([name, stands.map((c) => [...c.p, clear(c.p)].map((v) => v.toFixed(4)))]).toEqual([
				name,
				[]
			]);
		}
	});
});

describe('hair on the measured head, counted', () => {
	test('costs what its distance allows', () => {
		for (const name of NAMES) {
			// Men with short hair may wear a beard, glasses and a backpack as well.
			const hangs = !!CUTS[name]!.to || !!CUTS[name]!.tie;
			for (const [fine, most] of [
				['closest', hangs ? 2464 : 2208],
				[true, 448],
				[false, hangs ? 96 : 64]
			] as const)
				expect([name, fine, cornersOf(name, fine).length / 3 <= most]).toEqual([name, fine, true]);
		}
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
