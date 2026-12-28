// The measured body in assets/people.bin: joints where the skeleton has them, proportions of real
// people, no skin that clothes always cover, a small file, and the same bytes from the same source.
//
// Where the numbers come from, for grown people. US Army survey ANSUR II (Gordon and others, 2014)
// and the one before it (Natick, 1988): head breadth 154 mm of men, 148 of women; head length 199
// and 187; pupils 64 and 62 apart; chin to nasion 122 and 112; circumference of the neck 398 and
// 330, which is about 120 and 106 across; hand 193 and 181 long. Men are 1.756 m there, women
// 1.629. In the file everybody stands 1.76 m tall, so a woman's measures are 1.05 to 1.08 times
// hers; the ranges here leave room for that and for the spread between people.
import './folk/grown';
import { afterEach, describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { mayRead, WHEEL } from '../bake/people/wheel';
import {
	FACE_MODES,
	type Field,
	GRADES,
	KINDS,
	type Kind,
	type Skin
} from '../engine/people/measured/contract';
import { eyesOf, formOf, read, skinOf } from '../engine/people/measured/file';
import {
	bodyShown,
	givePeople,
	HEADS,
	isMeasured,
	measuredArm,
	measuredHead,
	showBody
} from '../engine/people/measured';
import { EYE } from '../engine/people/models/grow/face';
import { Shape } from '../engine/people/models/shape';
import { JOINT } from '../engine/people/motion/bones';

const HERE = new URL('../', import.meta.url).pathname;
const packed = readFileSync(`${HERE}assets/people.bin`);
const plain = gunzipSync(packed);
const file = read(plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength));
const GROWN = ['man', 'man-middle', 'man-old', 'woman', 'woman-middle', 'woman-old'] as const;

/** Metres across, from the circumferences above. */
const NECKS = { man: [0.108, 0.13], woman: [0.095, 0.118] } as const;

type P = readonly [number, number, number];
const pointsOf = (skin: Skin, field?: Field): P[] =>
	Array.from({ length: skin.points.length / 3 }, (_, i) => i)
		.filter((i) => !field || skin.fields[field][i]! > 0.6)
		.map((i) => [skin.points[i * 3]!, skin.points[i * 3 + 1]!, skin.points[i * 3 + 2]!]);
const span = (points: readonly P[], axis: number): [number, number] => {
	const own = points.map((p) => p[axis]!);
	return [Math.min(...own), Math.max(...own)];
};
const wide = (points: readonly P[], axis: number) => {
	const [low, high] = span(points, axis);
	return high - low;
};
const head = (kind: Kind) => skinOf(file, 'head', kind, {}, 'closest');
/** The middle of a limb at a height. */
const middle = (points: readonly P[], y: number, half: number) => {
	const own = points.filter((p) => Math.abs(p[1] - y) < half);
	return [0, 2].map((k) => {
		const [low, high] = span(own, k);
		return (low + high) / 2;
	});
};

describe('the measured body', () => {
	test('stands in the skeleton of the city', () => {
		for (const kind of KINDS) {
			const { at } = eyesOf(file, kind);
			for (const k of [0, 1, 2]) expect(Math.abs(at[k]! - EYE[k]!)).toBeLessThan(0.001);
		}
		for (const kind of GROWN) {
			const arm = pointsOf(skinOf(file, 'arm', kind, {}, 'closest'));
			const leg = pointsOf(skinOf(file, 'leg', kind, {}, 'closest'));
			for (const [points, bone, half, off] of [
				[arm, 'foreR', 0.02, 0.018],
				[arm, 'handR', 0.014, 0.012],
				[leg, 'shinR', 0.02, 0.016],
				[leg, 'footR', 0.012, 0.03]
			] as const) {
				const [x, y, z] = JOINT[bone];
				const [mx, mz] = middle(points, y, half);
				expect([kind, bone, Math.abs(mx! - x) < off, Math.abs(mz! - z) < off]).toEqual([
					kind,
					bone,
					true,
					true
				]);
			}
			// Half bent it reaches 14 to 19 cm below its wrist; straight it is 18 to 20 cm long.
			const [low] = span(arm, 1);
			expect(Math.abs(JOINT.handR[1] - low - 0.165)).toBeLessThan(0.025);
			// The sole is on the ground.
			expect(Math.abs(span(leg, 1)[0])).toBeLessThan(0.02);
		}
	});

	test('has the proportions of people', () => {
		for (const kind of GROWN) {
			const skin = head(kind);
			const all = pointsOf(skin);
			const ears = pointsOf(skin, 'ear');
			const skull = all.filter((p) => p[1] > 1.69);
			const crown = span(all, 1)[1];
			const chin = chinOf(skin);
			const [low, high] = span(ears, 1);
			const ranges: [string, number, number, number][] = [
				['head breadth', wide(skull, 0), 0.142, 0.166],
				[
					'head length',
					wide(
						all.filter((p) => p[1] > 1.66),
						2
					),
					0.183,
					0.215
				],
				['head height', crown - chin, 0.215, 0.246],
				// Eyes lie half way between crown and chin, a finger either way.
				['eye line', (EYE[1] - chin) / (crown - chin), 0.46, 0.55],
				// Ears reach from the brow to the base of the nose.
				['ear', high - low, 0.052, 0.078],
				['top of the ear', high, 1.652, 1.69],
				['foot of the ear', low, 1.59, 1.625],
				// The neck where it is narrowest.
				['neck', neckOf(skin), ...(kind.startsWith('man') ? NECKS.man : NECKS.woman)]
			];
			const wrong = ranges.filter(([, v, least, most]) => !(v >= least && v <= most));
			expect([kind, wrong]).toEqual([kind, []]);
		}
	});

	test('makes children of children, not of small grown people', () => {
		for (const kind of ['boy-6', 'girl-6'] as const) {
			const child = eyesOf(file, kind);
			// Their eyes are larger in the face, and their jaw is narrow for the skull.
			expect(child.r).toBeGreaterThan(eyesOf(file, kind === 'boy-6' ? 'man' : 'woman').r * 1.08);
		}
	});
});

describe('what is kept of it', () => {
	test('holds no skin that clothes always cover', () => {
		for (const kind of KINDS) {
			const child = /boy|girl/.test(kind);
			for (const p of pointsOf(head(kind))) expect(p[1]).toBeGreaterThan(1.36);
			const hem = span(pointsOf(skinOf(file, 'leg', kind, {}, 'closest')), 1)[1];
			expect(hem).toBeLessThan(child ? 0.601 : 0.76);
			for (const [x, y] of pointsOf(skinOf(file, 'arm', kind, {}, 'closest'))) {
				expect(y).toBeLessThan(1.46);
				expect(x).toBeGreaterThan(0.08);
			}
		}
	});

	test('cuts cloth outside of the body', () => {
		for (const kind of GROWN)
			for (const [name, hull] of Object.entries(formOf(file, kind, {}))) {
				if (name === 'trunk') continue;
				const skin = pointsOf(skinOf(file, name as 'arm' | 'leg', kind, {}, 'closest'));
				const [from, to] = name === 'arm' ? [0.95, 1.3] : [0.14, 0.7];
				for (const [x, y, z] of skin.filter((p) => p[1] > from && p[1] < to)) {
					const [ax, az] = hull.axis(y);
					const reach = hull.reach(Math.atan2(x - ax, z - az), y);
					expect(reach - Math.hypot(x - ax, z - az)).toBeGreaterThan(0.006);
				}
			}
	});

	test('changes with every mode, and each grade is a part of the finer one', () => {
		const mean = head('woman').points;
		for (const mode of FACE_MODES) {
			const own = skinOf(file, 'head', 'woman', { [mode]: 1 }, 'closest').points;
			let most = 0;
			for (let k = 0; k < own.length; k++) most = Math.max(most, Math.abs(own[k]! - mean[k]!));
			expect([mode, most > 0.0005, most < 0.045]).toEqual([mode, true, true]);
		}
		const sizes = GRADES.map(
			(grade) => skinOf(file, 'head', 'man', {}, grade).triangles.length / 3
		);
		expect(sizes[0]).toBeLessThanOrEqual(3600);
		expect(sizes[1]).toBeLessThanOrEqual(880);
		expect(sizes[2]).toBeLessThanOrEqual(240);
	});
});

describe('its file', () => {
	test('is small and says what it was made from', () => {
		expect(packed.length).toBeLessThan(700 * 1024);
		expect(file.meta.source).toBe(WHEEL.sha256);
	});

	test('is read from the allowed files only', () => {
		const good = ['mpfb2/3dobjs/base.obj', 'mpfb2/targets/nose/nose-base-up.target.gz'];
		expect(good.map(mayRead)).toEqual([true, true]);
		for (const path of [
			...['mpfb2/targets/genitals/a.target.gz', 'mpfb2/textures/mpfb_face.jpg'],
			...['mpfb2/targets/breast/a.target.gz', 'mpfb2/targets/pelvis/bulge-incr.target.gz'],
			...['soma/a.npz', 'cached/a.pth', 'mpfb2/walkcycles/a.json', '../models/a.py']
		])
			expect([path, mayRead(path)]).toEqual([path, false]);
	});

	// The source is 48 MB and not in the repository: where it lies, the bake is held to its word.
	test.if(existsSync(`${HERE}.cache/people/anny-0.6.2.whl`))(
		'comes out the same every time',
		async () => {
			const { bake } = await import('../bake/people');
			const print = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
			expect(print(await bake())).toBe(print(packed));
		},
		120_000
	);
});

/** The lowest place of the chin: not further back than a finger behind its foremost point. */
function chinOf(skin: Skin): number {
	const line = pointsOf(skin).filter(([x]) => Math.abs(x) < 0.006);
	const front = Math.min(...line.filter((p) => p[1] > 1.525 && p[1] < 1.555).map((p) => p[2]));
	return Math.min(...line.filter((p) => p[1] > 1.49 && p[2] < front + 0.017).map((p) => p[1]));
}
/** How broad the neck is where it is narrowest, between collar and jaw. */
function neckOf(skin: Skin): number {
	let least = 9;
	for (let y = 1.475; y < 1.55; y += 0.005) {
		let far = 0;
		const { points, triangles } = skin;
		for (let t = 0; t < triangles.length; t += 3)
			for (let k = 0; k < 3; k++) {
				const [i, j] = [triangles[t + k]! * 3, triangles[t + ((k + 1) % 3)]! * 3];
				const [a, b] = [points[i + 1]!, points[j + 1]!];
				if (a < y === b < y) continue;
				far = Math.max(far, points[i]! + ((points[j]! - points[i]!) * (y - a)) / (b - a));
			}
		if (far > 0) least = Math.min(least, far * 2);
	}
	return least;
}

describe('its front door', () => {
	const bytes = plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength);
	const before = bodyShown();
	afterEach(() => {
		showBody(before);
		givePeople(null);
	});

	test('shows the grown body unless the measured one is asked for and here', () => {
		for (const [asked, here, measured] of [
			['grown', false, false],
			['grown', true, false],
			['measured', false, false],
			['measured', true, true]
		] as const) {
			showBody(asked);
			givePeople(here ? bytes : null);
			expect([asked, here, isMeasured()]).toEqual([asked, here, measured]);
		}
	});

	test('keeps heads and hands within what one person may cost', () => {
		showBody('measured');
		givePeople(bytes);
		const most = { closest: 4100, true: 1000, false: 230 };
		for (const fine of ['closest', true, false] as const)
			for (const face of HEADS.keys()) {
				const triangles = measuredHead(fine, face).corners.length / 3;
				expect([fine, face, triangles <= most[`${fine}`]]).toEqual([fine, face, true]);
			}
		const arm = new Shape();
		measuredArm(arm, { kind: 'man', right: true, fine: 'closest' });
		// A hand goes from the finger tips up into the sleeve, and no further.
		const high = arm.corners.map(({ p }) => p[1]);
		expect(Math.max(...high)).toBeLessThan(0.9301);
		expect(arm.corners.length / 3).toBeLessThan(900);
	});
});
