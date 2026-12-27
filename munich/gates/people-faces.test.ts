// Faces of the measured body by the ruler: eyes that are awake and shut to the last gap, lips that
// touch, a neck narrower than the head on it, nails on five fingers, and grades that agree.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { givePeople, HEADS, measuredArm, measuredHead, showBody } from '../engine/people/measured';
import { eyesOf, read } from '../engine/people/measured/file';
import { NOSTRIL } from '../engine/people/measured/head';
import { JAW_SHARE } from '../engine/people/measured/mouth';
import { FACE_MARK, MARKS, PAINT } from '../engine/people/models/paint';
import { Shape } from '../engine/people/models/shape';

const plain = gunzipSync(readFileSync(new URL('../assets/people.bin', import.meta.url).pathname));
const bytes = plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength);
const file = read(bytes as ArrayBuffer);

type Corner = Shape['corners'][number];
const codeOf = ({ mark }: Corner) => Math.round((mark ?? 0) * MARKS);
const has = (c: Corner, bit: number) => (codeOf(c) & bit) > 0;
const skinOf = ({ corners }: Shape) =>
	corners.filter((c) => c.paint === PAINT.skin && !has(c, FACE_MARK.lash | FACE_MARK.inside));
const right = (list: readonly Corner[]) => list.filter(({ p }) => p[0] > 0);

/** Lets the shader's lid fall: the corner turns about the ball by what it was told. */
function shut({ p, told }: Corner, [, cy, cz]: readonly number[]): number[] {
	const [y, z, a] = [p[1] - cy!, p[2] - cz!, -(told?.[0] ?? 0)];
	return [p[0], cy! + y * Math.cos(a) - z * Math.sin(a), cz! + y * Math.sin(a) + z * Math.cos(a)];
}

const heads: Shape[] = [];
beforeAll(() => {
	showBody('measured');
	givePeople(bytes as ArrayBuffer);
	for (const i of HEADS.keys()) heads.push(measuredHead('closest', i));
});
afterAll(() => showBody('grown'));

describe('measured faces', () => {
	test('look out of open eyes, and a blink shuts them', () => {
		for (const [i, head] of heads.entries()) {
			const { at, r } = eyesOf(file, HEADS[i]!.kind);
			const rim = right(head.corners).filter((c) => has(c, FACE_MARK.edge) && c.shade > 0.5);
			const mid = rim.filter(({ p }) => Math.abs(p[0] - at[0]) < 0.006);
			const [up, low] = [true, false].map((is) => mid.filter((c) => has(c, FACE_MARK.lid) === is));
			const top = Math.max(...up!.map(({ p }) => p[1]));
			const floor = Math.max(...low!.map(({ p }) => p[1]));
			// Six millimetres are half asleep, thirteen are a fright.
			expect([i, top - floor > 0.0055, top - floor < 0.0135]).toEqual([i, true, true]);
			expect(top - at[1]).toBeGreaterThan(r * 0.08);
			const fallen = Math.max(...up!.map((c) => shut(c, at)[1]!));
			expect([i, fallen - floor < 0.0016]).toEqual([i, true]);
		}
	});

	test('have lips that touch when nobody speaks, and only the lower one goes with the jaw', () => {
		for (const [i, head] of heads.entries()) {
			// The rims of the lips; teeth, which stand behind them, are told 1.
			const inside = head.corners.filter(
				(c) => has(c, FACE_MARK.inside) && c.shade === 0.8 && c.told![0] < 0.5
			);
			expect(inside.length).toBeGreaterThan(20);
			const low = inside.filter(({ told }) => told![1] > 0.45 * JAW_SHARE);
			const up = inside.filter(({ told }) => told![1] <= 0.45 * JAW_SHARE);
			// The line of one lip, read where the other one has a corner.
			const line = [...up].sort((a, b) => a.p[0] - b.p[0]).map(({ p }) => p);
			for (const { p } of low.filter((c) => Math.abs(c.p[0]) < 0.012)) {
				const k = line.findIndex((q) => q[0] > p[0]);
				const [a, b] = [line[k - 1]!, line[k]!];
				const y = a[1] + ((b[1] - a[1]) * (p[0] - a[0])) / (b[0] - a[0]);
				expect([i, Math.abs(y - p[1]) < 0.0012]).toEqual([i, true]);
			}
		}
	});

	test('sit on necks narrower than they are', () => {
		for (const [i, head] of heads.entries()) {
			const across = (from: number, to: number) => {
				const own = skinOf(head).filter(({ p }) => p[1] > from && p[1] < to && p[2] < 0.03);
				return 2 * Math.max(...own.filter((c) => !has(c, FACE_MARK.ear)).map(({ p }) => p[0]));
			};
			expect([i, across(1.503, 1.53) / across(1.64, 1.68) < 1]).toEqual([i, true]);
		}
	});

	test('grow narrower from the cheeks to the jaw, women more so than men', () => {
		const shares = heads.map((head, i) => {
			const skin = skinOf(head).filter((c) => !has(c, FACE_MARK.ear) && c.p[2] < 0);
			const wide = (y: number) =>
				Math.max(...skin.filter(({ p }) => Math.abs(p[1] - y) < 0.005).map(({ p }) => p[0]));
			const share = wide(1.58) / wide(1.63);
			expect([i, share < 0.97]).toEqual([i, true]);
			return share;
		});
		const mean = (kind: RegExp) => {
			const own = shares.filter((_, i) => kind.test(HEADS[i]!.kind));
			return own.reduce((sum, v) => sum + v, 0) / own.length;
		};
		expect(mean(/^woman/)).toBeLessThan(mean(/^man/) - 0.01);
	});
});

describe('measured faces from further off, and hands', () => {
	test('have eyes, a mouth and nostrils also from three metres', () => {
		for (const i of HEADS.keys()) {
			const { corners } = measuredHead(true, i);
			const at = (p: Corner['p']) => `${p.map((v) => Math.round(v * 1e5))}`;
			const lips = corners.filter(
				(c) => c.paint === PAINT.skin && c.p[1] < 1.6 && c.told && c.told[0] > 0.3
			);
			expect(new Set(lips.map(({ p }) => at(p))).size).toBeGreaterThan(14);
			expect(corners.some(({ paint }) => paint === PAINT.eye)).toBe(true);
			const dark = right(corners).filter(({ p, told }) => p[1] < 1.62 && told?.[1] === NOSTRIL);
			expect([i, dark.length > 2]).toEqual([i, true]);
			// A corner under the lower lip that is red and looks down would run to the chin as a dark drip.
			const under = lips.filter(({ told }) => told![1] > 0.45 * JAW_SHARE);
			expect([i, under.filter(({ n }) => n[1] < -0.45).length]).toEqual([i, 0]);
		}
	});

	test('keep a whole mouth in the coarsest net', () => {
		for (const i of HEADS.keys()) {
			const { corners } = measuredHead(false, i);
			const middle = corners.filter(
				(c) => has(c, FACE_MARK.inside) && c.shade === 0.8 && Math.abs(c.p[0]) < 0.001
			);
			const high = middle.map(({ p }) => p[1]);
			expect([i, middle.length > 1]).toEqual([i, true]);
			expect([i, Math.max(...high) - Math.min(...high) < 0.0015]).toEqual([i, true]);
		}
	});

	test('go with hands that have a nail on every finger', () => {
		const arm = new Shape();
		measuredArm(arm, { kind: 'woman', right: true, fine: 'closest' });
		const nails: Corner[][] = [];
		for (let k = 0; k < arm.corners.length; k += 3) {
			const three = arm.corners.slice(k, k + 3);
			if (three.every(({ told }) => told && told[0] > 0 && told[1] > 0.3)) nails.push(three);
		}
		// Five of them stand apart from each other: no two parts of one are 9 mm from the next.
		const fingers: Corner['p'][][] = [];
		for (const three of nails) {
			const near = fingers.filter((f) =>
				f.some((q) => three.some(({ p }) => Math.hypot(...p.map((v, n) => v - q[n]!)) < 0.004))
			);
			const all = [...near.flat(), ...three.map(({ p }) => p)];
			for (const f of near) fingers.splice(fingers.indexOf(f), 1);
			fingers.push(all);
		}
		expect(fingers.length).toBe(5);
	});
});
