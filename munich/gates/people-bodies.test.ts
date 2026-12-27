// The whole figure of the measured body: how weight, height and years spread over a crowd, what one
// number carries to the shader, and the many ways to stand.
import { expect, test } from 'bun:test';
import { buildFrom, HEAVIER, MEAN_WEIGHT, packed, PLAIN } from '../engine/people/build';
import { type Figure, figureOf } from '../engine/people/figure';
import { HEADS, isMeasured } from '../engine/people/measured';
import { armsOf } from '../engine/people/models/arms';
import { legsOf } from '../engine/people/models/legs';
import { B, JOINT, moved, solve } from '../engine/people/motion/bones';
import { clip, idleOf } from '../engine/people/motion/clips';
import { IDLE } from '../engine/people/motion/idle';
import { STANCES } from '../engine/people/motion/stances';
import { chance } from '../engine/people/random';
import { someone } from '../engine/people/crowd';
import { PICTURES } from '../engine/people/pictures';
import { MODELS } from '../engine/people/pieces';
import { type Look, lookOf } from '../engine/people/wardrobe';

const crowd = (woman: boolean, child: boolean, age?: number): Figure[] =>
	Array.from({ length: 600 }, (_, i) => {
		const r = (n: number) => chance(i * 7 + 3, n);
		return figureOf(r, woman, child, age ?? r(2), true);
	});
const mean = (list: readonly number[]) => list.reduce((s, v) => s + v, 0) / list.length;
const spread = (list: readonly number[]) => Math.sqrt(mean(list.map((v) => (v - mean(list)) ** 2)));
const weight = (f: Figure) => (f.girth - 1) / HEAVIER;

test('a street has slim and heavy, short and tall people, and years show in the middle', () => {
	for (const woman of [false, true]) {
		const all = crowd(woman, false);
		const weights = all.map(weight);
		expect(Math.abs(mean(weights) - MEAN_WEIGHT)).toBeLessThan(0.35);
		expect(spread(weights)).toBeGreaterThan(0.7);
		expect(Math.min(...weights)).toBeLessThan(0);
		expect(Math.max(...weights)).toBeGreaterThan(3.2);
		const heights = all.map((f) => f.height);
		expect(Math.abs(mean(heights) - (woman ? 1.65 : 1.79))).toBeLessThan(0.025);
		expect(spread(heights)).toBeGreaterThan(0.045);
		const [young, late] = [0.1, 0.8].map((age) => mean(crowd(woman, false, age).map(weight)));
		expect(late! - young!).toBeGreaterThan(0.6);
	}
});

test('heads are of the age and the sex of the body they sit on', () => {
	const kinds = (list: Figure[]) =>
		new Set(list.flatMap((f) => f.faces.map((i) => HEADS[i]!.kind)));
	expect([...kinds(crowd(true, false, 0.2))]).toEqual(['woman']);
	expect([...kinds(crowd(false, false, 0.6))]).toEqual(['man-middle']);
	expect([...kinds(crowd(false, false, 0.95))]).toEqual(['man-old']);
	for (const f of crowd(false, true)) {
		expect(f.faces.length).toBeGreaterThan(0);
		for (const i of f.faces) expect(HEADS[i]!.kind).toBe(f.height < 1.29 ? 'boy-6' : 'boy-11');
	}
});

test('children are small people with a large head, the smaller the larger', () => {
	const all = crowd(false, true);
	for (const { height, head } of all) {
		expect(height).toBeGreaterThan(1);
		expect(height).toBeLessThan(1.52);
		// Metres from chin to crown: a head hardly grows while the body does.
		const tall = head * 0.225 * (height / 1.77);
		expect(tall).toBeGreaterThan(0.165);
		expect(tall).toBeLessThan(0.225);
	}
});

test('one number brings girth and build to the shader, as exactly as a float can say it', () => {
	expect(packed(1.08, { shoulders: 1, belly: 3, stoop: 2 }, false)).toBe(
		1.08 + 2 * (4 + 3 * 8 + 2 * 64)
	);
	expect(buildFrom(packed(1, PLAIN, false)).measured).toBe(false);
	for (const woman of [false, true])
		for (const { girth, build } of crowd(woman, false)) {
			const back = buildFrom(Math.fround(packed(girth, build, true)));
			expect(back.measured).toBe(true);
			expect(Math.abs(back.girth - girth)).toBeLessThan(0.004);
			expect(Math.abs(back.shoulders - Math.min(Math.max(build.shoulders, -3), 4))).toBeLessThan(
				0.51
			);
			expect(Math.abs(back.hips - Math.min(Math.max(build.hips!, -3), 4))).toBeLessThan(0.51);
			expect(Math.abs(back.belly - Math.min(build.belly, 7))).toBeLessThan(0.51);
			expect(Math.abs(back.clear - Math.min(build.clear!, 7))).toBeLessThan(0.51);
		}
});

test('whoever waits has both feet flat on one spot, whichever way they stand', () => {
	expect(IDLE.length).toBe(6);
	for (const s of IDLE)
		for (const side of ['L', 'R'] as const)
			for (const z of [0.06, -0.15]) {
				const at = Array.from({ length: s.poses }, (_, k) =>
					moved(solve(s.at(k / s.poses))[B[`foot${side}`]]!, [JOINT[`foot${side}`][0], 0, z])
				);
				for (const p of at) {
					expect(Math.abs(p.y), `${s.name} ${side} ${z}`).toBeLessThan(0.002);
					expect(p.distanceTo(at[0]!), `${s.name} ${side} ${z}`).toBeLessThan(0.003);
				}
			}
});

test('they stand in nine ways, hands beside the thighs, elbows a little bent', () => {
	const ways = Array.from({ length: 900 }, (_, i) => idleOf('stand', i * 13 + 5));
	expect(new Set(ways).size).toBe(9);
	for (const way of new Set(ways)) expect(ways.filter((w) => w === way).length).toBeGreaterThan(50);
	expect(idleOf('talk', 3)).toBe(clip('talk'));
	for (const s of IDLE)
		for (const phase of [0, 0.3, 0.7]) {
			const bones = solve(s.at(phase));
			for (const side of ['L', 'R'] as const) {
				const hip = moved(bones[B.hips]!, [JOINT[`foot${side}`][0], 0.9, 0]);
				const wrist = moved(bones[B[`hand${side}`]]!, JOINT[`hand${side}`]);
				expect(Math.abs(wrist.x - hip.x), `${s.name} ${side}`).toBeLessThan(0.2);
				const [upper, fore] = [B[`upper${side}`], B[`fore${side}`]].map(
					(b) => bones[b]!.elements.slice(4, 7) as [number, number, number]
				) as [[number, number, number], [number, number, number]];
				const bend = Math.acos(upper[0] * fore[0] + upper[1] * fore[1] + upper[2] * fore[2]);
				expect(bend, `${s.name} ${side}`).toBeGreaterThan(0.12);
				expect(bend, `${s.name} ${side}`).toBeLessThan(0.5);
			}
		}
});

test('hands of whoever sits lie on their thighs and do not hang in the air', () => {
	for (const name of ['sit', 'rest']) {
		const { at, poses } = STANCES.find((s) => s.name === name)!;
		for (let k = 0; k < poses; k++) {
			const bones = solve(at(k / poses));
			for (const side of ['L', 'R'] as const) {
				const palm = moved(bones[B[`hand${side}`]]!, [JOINT[`hand${side}`][0], 0.77, 0]);
				// As the thigh sees it: the leg is 9 to 10 cm thick there, a hand 3.
				palm.applyMatrix4(bones[B[`thigh${side}`]]!.clone().invert());
				expect(-palm.z, `${name} ${side} ${k}`).toBeGreaterThan(0.095);
				expect(-palm.z, `${name} ${side} ${k}`).toBeLessThan(0.14);
				expect(palm.y).toBeGreaterThan(JOINT[`shin${side}`][1] - 0.03);
			}
		}
	}
});

test('from far away men, women and children still look like themselves', () => {
	const loop = {} as never;
	const seen = new Set<string>();
	const long = (l: Look) => l.pieces.some((p) => /^hair-(long|fringe)/.test(p));
	for (const season of ['summer', 'winter'] as const)
		for (let i = 0; i < 500; i++)
			for (const kind of ['adult', 'child'] as const) {
				const look = lookOf(someone(i * 11 + 2, { kind, loop }), season);
				expect(PICTURES).toContain(look.picture);
				seen.add(look.picture);
				if (kind === 'child') expect(look.picture).toMatch(/^(child|shorts|shortsWoman|dress)$/);
				if (look.picture === 'shirtMan') expect(long(look)).toBe(false);
				if (look.picture === 'jacketWoman') expect(long(look)).toBe(true);
			}
	for (const name of ['shirt', 'shirtMan', 'jacket', 'jacketWoman', 'shortsWoman', 'child'])
		expect([...seen]).toContain(name);
});

/** The least and the most of x, y and z over all corners of a model. */
function box(data: Float32Array): number[] {
	const all = [2, 2, 2, -2, -2, -2];
	for (let i = 0; i < data.length; i += 8)
		if (data[i + 1])
			for (let k = 0; k < 3; k++) {
				all[k] = Math.min(all[k]!, data[i + k]!);
				all[k + 3] = Math.max(all[k + 3]!, data[i + k]!);
			}
	return all;
}

test('nobody changes shape where the models of 24 metres and more take over', () => {
	// The grown body was never this strict: its small shirts hang over the belt of tucked ones.
	const most = isMeasured() ? 0.055 : 0.19;
	for (const { name, make, small } of MODELS) {
		if (!small) continue;
		const [near, far] = [make(false), small()];
		expect(far.triangles, name).toBeLessThanOrEqual(120);
		if (!near.triangles || !/^(jacket|shirt|coat|dress|puffer|midi|long|thick|short)/.test(name))
			continue;
		const [a, b] = [box(near.data), box(far.data)];
		// Not the top: the trunk ends in the collar, sleeves inside the shoulder.
		for (const k of [0, 1, 2, 3, 5])
			expect(Math.abs(a[k]! - b[k]!), `${name} ${k}`).toBeLessThan(most);
	}
});

test('no skin hangs on a bone further down than where it lies', () => {
	const joints = [
		[B.foreR, B.foreL, 1.14],
		[B.shinR, B.shinL, 0.5]
	] as const;
	const share = ([a, b, second]: readonly [number, number, number], bone: number) =>
		(a === bone ? 1 - second : 0) + (b === bone ? second : 0);
	for (const sex of ['man', 'woman'] as const)
		for (const fine of ['closest', true, false] as const)
			for (const [name, shape] of [
				...(['none', 'short', 'long'] as const).map((c) => [c, armsOf(c, fine, sex)] as const),
				...(['trousers', 'bare', 'shorts'] as const).map((c) => [c, legsOf(c, fine, sex)] as const)
			])
				for (const { p, hold } of shape.corners)
					for (const [right, left, joint] of joints) {
						const lower = share(hold, right) + share(hold, left);
						const off = lower * Math.max(p[1] - joint, 0);
						expect(off, `${name} ${sex} ${fine} at ${p}`).toBeLessThan(0.045);
					}
});
