// Heads and hands of the measured body by the ruler: what people-heads.test.ts asks of the grown
// one, with the places read off each head itself, for no two have them at the same height. Where
// the eyes, the mouth and the chin lie, lids that lie round a ball, skin without a hole, hair that
// leaves the face open, hands as long as a face, and what a head may cost.
import './folk/measured';
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { paintStrands } from '../engine/people/look/strand-paint';
import { HEADS, measuredArm, measuredHair, measuredHead } from '../engine/people/measured';
import { KINDS } from '../engine/people/measured/contract';
import { eyesOf, read } from '../engine/people/measured/file';
import { CUTS } from '../engine/people/measured/hair-cuts';
import { STRAND } from '../engine/people/measured/hair-grow';
import { LOCKS } from '../engine/people/measured/hair-locks';
import { THIN } from '../engine/people/measured/hair-more';
import { JAW_SHARE } from '../engine/people/measured/mouth';
import { FACE_MARK, type Fine, MARKS, PAINT } from '../engine/people/models/paint';
import { Shape, type V3 } from '../engine/people/models/shape';

type Corner = Shape['corners'][number];
const plain = gunzipSync(readFileSync(new URL('../assets/people.bin', import.meta.url)));
const file = read(
	plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer
);
const codeOf = ({ mark }: Corner) => Math.round((mark ?? 0) * MARKS);
const has = (c: Corner, bit: number) => (codeOf(c) & bit) > 0;
const most = (list: readonly number[]) => list.reduce((a, b) => Math.max(a, b), -Infinity);
const least = (list: readonly number[]) => list.reduce((a, b) => Math.min(a, b), Infinity);
const heads = HEADS.map(({ kind }, i) => {
	const { corners } = measuredHead('closest', i);
	const { at, r } = eyesOf(file, kind);
	const { lash, inside, edge } = FACE_MARK;
	const skin = corners.filter((c) => c.paint === PAINT.skin && !has(c, lash | inside | edge));
	return { kind, i, corners, skin, eye: at, ball: r };
});

/** The lowest place of the chin: not further back than a finger behind its foremost point. */
function chinOf(skin: readonly Corner[]): number {
	const line = skin.filter(({ p }) => Math.abs(p[0]) < 0.006).map(({ p }) => p);
	const front = least(line.filter((p) => p[1] > 1.525 && p[1] < 1.555).map((p) => p[2]));
	return least(line.filter((p) => p[1] > 1.49 && p[2] < front + 0.017).map((p) => p[1]));
}
/** The line between the lips in the middle of a face. */
function mouthOf(corners: readonly Corner[]): number {
	const own = corners.filter(
		(c) =>
			has(c, FACE_MARK.inside) && c.shade === 0.8 && c.told![0] < 0.5 && Math.abs(c.p[0]) < 0.004
	);
	return own.reduce((sum, { p }) => sum + p[1], 0) / own.length;
}

describe('measured heads', () => {
	test('have eyes half way up, the mouth a third above the chin, and none is a ball', () => {
		for (const { i, corners, skin, eye } of heads) {
			const [top, chin] = [most(skin.map(({ p }) => p[1])), chinOf(skin)];
			const share = (y: number) => (y - chin) / (top - chin);
			expect([i, share(eye[1]) > 0.45, share(eye[1]) < 0.54]).toEqual([i, true, true]);
			const mouth = share(mouthOf(corners));
			expect([i, mouth > 0.13, mouth < 0.24]).toEqual([i, true, true]);
			// Without the ears: broad as three quarters of its length.
			const bone = skin.filter((c) => c.p[1] > 1.69 && !has(c, FACE_MARK.ear)).map(({ p }) => p);
			const long = most(bone.map((p) => p[2])) - least(bone.map((p) => p[2]));
			const round = (2 * most(bone.map((p) => p[0]))) / long;
			expect([i, round > 0.7, round < 0.86]).toEqual([i, true, true]);
		}
	});

	test('have lids that lie round a ball, and further off painted eyes', () => {
		for (const { i, corners, skin, eye, ball } of heads) {
			const off = ({ p }: Corner) =>
				Math.hypot(Math.abs(p[0]) - eye[0], p[1] - eye[1], p[2] - eye[2]) - ball;
			const lids = least(skin.filter(({ p }) => p[2] < -0.05).map(off));
			expect([i, lids > -0.001 ? 'round it' : lids]).toEqual([i, 'round it']);
			expect(corners.some((c) => c.paint === PAINT.eye)).toBe(true);
			expect(corners.some((c) => c.paint === PAINT.skin && has(c, FACE_MARK.lash))).toBe(true);
			// The jaw goes along when somebody speaks.
			const jaw = skin.filter(({ p, told }) => p[1] < 1.6 && told![1] > 0.2 * JAW_SHARE);
			expect(jaw.length).toBeGreaterThan(60);
			expect(measuredHead(false, i).corners.some((c) => c.paint === PAINT.eye)).toBe(false);
		}
	});

	test('have edges of the lids that face whoever looks into the eye, so that they are lit from there', () => {
		for (const { i, corners } of heads) {
			let [seen, all] = [0, 0];
			for (let k = 0; k < corners.length; k += 3) {
				const three = corners.slice(k, k + 3);
				if (!has(three[0]!, FACE_MARK.edge) || three[0]!.paint) continue;
				const [a, b, c] = three.map(({ p }) => p) as [V3, V3, V3];
				const ahead = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
				if (Math.abs(ahead) < 1e-8) continue;
				all++;
				if (ahead < 0) seen++;
			}
			expect(all).toBeGreaterThan(40);
			expect([i, seen / all > 0.85 ? 'lit' : seen / all]).toEqual([i, 'lit']);
		}
	});

	test('have skin without a hole: it ends at the collar, round both eyes, between the lips, and nowhere else', () => {
		const key = ({ p }: Corner) => p.map((v) => Math.round(v * 2e5)).join();
		for (const { i, skin } of heads) {
			const sides = new Map<string, number>();
			for (let k = 0; k < skin.length; k += 3)
				for (let j = 0; j < 3; j++) {
					const [a, b] = [key(skin[k + j]!), key(skin[k + ((j + 1) % 3)]!)];
					const one = a < b ? `${a}|${b}` : `${b}|${a}`;
					if (a !== b) sides.set(one, (sides.get(one) ?? 0) + (a < b ? 1 : -1));
				}
			const ends = [...sides]
				.filter(([, n]) => n)
				.map(([one]) => one.split('|') as [string, string]);
			expect([i, rings(ends)]).toEqual([i, 4]);
			const high = ends
				.flat()
				.map((one) => one.split(',').map((v) => Number(v) / 2e5) as unknown as V3);
			const loose = high.filter(([x, y]) => y > 1.52 && (Math.abs(x) > 0.05 || y > 1.67));
			expect([i, loose]).toEqual([i, []]);
		}
	});
});

/** How many closed rings pairs of points make up; a line with an end counts a hundred. */
function rings(ends: readonly [string, string][]): number {
	const next = new Map<string, string[]>();
	for (const [a, b] of ends)
		for (const [from, to] of [
			[a, b],
			[b, a]
		] as const)
			next.set(from, [...(next.get(from) ?? []), to]);
	const done = new Set<string>();
	let many = 0;
	for (const start of next.keys()) {
		if (done.has(start)) continue;
		const todo = [start];
		let whole = true;
		for (let at = todo.pop(); at !== undefined; at = todo.pop()) {
			if (done.has(at)) continue;
			done.add(at);
			whole &&= next.get(at)!.length === 2;
			todo.push(...next.get(at)!);
		}
		many += whole ? 1 : 100;
	}
	return many;
}

/** Cut level at a height, into how many pieces the skin of an arm falls apart. */
function pieces(corners: readonly Corner[], y: number): number {
	const ends: [string, string][] = [];
	for (let i = 0; i < corners.length; i += 3) {
		const cut = [0, 1, 2].flatMap((k) => {
			const [a, b] = [corners[i + k]!.p, corners[i + ((k + 1) % 3)]!.p];
			if (a[1] < y === b[1] < y) return [];
			const [low, high] = a[1] < b[1] ? [a, b] : [b, a];
			const t = (y - low[1]) / (high[1] - low[1]);
			return [[0, 2].map((n) => Math.round((low[n]! + (high[n]! - low[n]!) * t) * 1e5)).join()];
		});
		if (cut.length === 2 && cut[0] !== cut[1]) ends.push([cut[0]!, cut[1]!]);
	}
	return rings(ends) % 100;
}

describe('measured hands, hair and heads together', () => {
	test('a hand is as long as a face and has fingers that stand apart', () => {
		for (const kind of KINDS) {
			const arm = new Shape();
			measuredArm(arm, { kind, right: true, fine: 'closest' });
			const low = least(arm.corners.map(({ p }) => p[1]));
			expect([kind, 0.892 - low > 0.155, 0.892 - low < 0.195]).toEqual([kind, true, true]);
			// Somewhere below the palm its skin falls apart into four, side by side.
			const cuts = Array.from({ length: 16 }, (_, k) =>
				pieces(arm.corners, low + 0.02 + k * 0.003)
			);
			expect([kind, most(cuts) >= 4]).toEqual([kind, true]);
		}
	});

	test('hair covers the crown and leaves the face open, and no lock hangs before an eye', () => {
		for (const [name, { flow }] of Object.entries(CUTS))
			for (const fine of ['closest', true, false] as const) {
				const hair = measuredHair(name, fine).corners.filter((c) => c.paint === PAINT.hair);
				// Those whose hair has gone keep a wreath round a bare crown.
				const high = !!THIN[name] || most(hair.map(({ p }) => p[1])) > 1.766;
				expect([name, high]).toEqual([name, true]);
				// Between throat and brow. Hair combed ahead or aside may touch the brow, but not a lid.
				const ends = ['back', 'tied'].includes(flow) ? 1.685 : 1.659;
				const inFace = hair.filter(
					({ p }) => Math.abs(p[0]) < 0.045 && p[2] < -0.05 && p[1] < ends && p[1] > 1.5
				);
				expect([name, fine, inFace.map(({ p }) => p)]).toEqual([name, fine, []]);
			}
	});

	test('hair frays towards its ends: every tuft says how far along it one is, and only its tip is thin', () => {
		for (const [name, { rings }] of Object.entries(CUTS)) {
			if (THIN[name]?.tufts === 0 || rings) continue;
			// A strip is six corners a step, two of them at its near end first (hair-strip.ts).
			const tufts = measuredHair(name, 'closest').corners.filter(
				(c) => c.paint === PAINT.hair && Math.floor(codeOf(c) / STRAND.under) % 2 === 0
			);
			const along = tufts.map((c) => c.told![1]);
			expect([name, along.every((v) => v >= 0 && v <= 1)]).toEqual([name, true]);
			for (let k = 0; k < tufts.length; k += 6) expect(along[k + 2]! > along[k]!).toBe(true);
			const ends = along.filter((v) => v === 1).length;
			const begins = along.filter((v) => v < 0.16).length;
			expect([name, ends > 100, begins > 100]).toEqual([name, true, true]);
		}
		// There, and not before, the painted strands of every lock end one after the other.
		const [{ width, height, data }] = paintStrands();
		for (const lock of ['wisps', 'long', 'short'] as const) {
			const from = LOCKS.indexOf(lock) * width * height;
			const closed = [0.25, 0.7, 0.85, 0.99].map((v) => {
				const row = from + Math.floor(v * height) * width;
				const all = Array.from({ length: width }, (_, x) => data[(row + x) * 4]! / 255);
				return all.reduce((a, b) => a + b, 0) / width;
			});
			expect([lock, closed[0]! > 0.75, closed[3]! < 0.02]).toEqual([lock, true, true]);
			for (let k = 1; k < closed.length; k++) expect(closed[k]!).toBeLessThan(closed[k - 1]!);
		}
	});

	test('head and hair cost what their distance allows', () => {
		const count = (s: Shape) => s.corners.length / 3;
		for (const [fine, limit] of [
			['closest', 5900],
			[true, 1450],
			[false, 390]
		] as [Fine, number][]) {
			const head = most(HEADS.map((_, i) => count(measuredHead(fine, i))));
			const hair = most(Object.keys(CUTS).map((name) => count(measuredHair(name, fine))));
			expect([fine, head + hair <= limit ? 'within' : head + hair]).toEqual([fine, 'within']);
		}
	});
});
