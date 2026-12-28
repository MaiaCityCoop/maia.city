// How the clothes of the measured body are cut, by a tailor's ruler: a coat has shoulders, a waist,
// a vent that opens in a step and folds that begin where cloth is held; trousers crease in the
// crook of the knee and at the groin and lie taut over the kneecap; a beard thins out at its edge.
import './folk/measured';
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { type Packed, pack } from '../engine/people/library';
import { read } from '../engine/people/measured/file';
import { HEADS } from '../engine/people/measured/who';
import { headHold } from '../engine/people/models/grow/holds';
import { legsOf, trunkOf } from '../engine/people/models/body';
import type { Fine } from '../engine/people/models/paint';
import type { Shape, V3 } from '../engine/people/models/shape';
import { B, JOINT, moved, solve } from '../engine/people/motion/bones';
import { walkPose } from '../engine/people/motion/gait';
import { form } from '../engine/people/measured';
import { beardFrom } from '../engine/people/measured/beard';
import { beardAt, GROWN, roundAt } from '../engine/people/measured/beard-field';
import { body as clothBody } from '../engine/people/measured/cloth';
import { STANCES } from '../engine/people/motion/stances';
import { made, reach } from './folk/look';

const SEXES = ['man', 'woman'] as const;
const coat = (sex: (typeof SEXES)[number], fine: Fine = 'closest') => trunkOf('coat', fine, sex);
const TURN = Math.PI * 2;
/** How far out a model is at a height, by its number of turns from the front, from its middle. */
const far = (m: Packed, turn: number, y: number) => reach(m, y, turn * TURN, [0, 0.006]);
const wide = (m: Packed, y: number) => far(m, 0.25, y) + far(m, 0.75, y);

/** The highest cloth over a place out from the neck, on the line of the shoulder. */
function over(corners: Shape['corners'], x: number, z = 0.012): number {
	let best = 0;
	for (let i = 0; i < corners.length; i += 3) {
		const [a, b, c] = [corners[i]!.p, corners[i + 1]!.p, corners[i + 2]!.p];
		const whole = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
		const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / whole;
		const v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / whole;
		if (u >= 0 && v >= 0 && u + v <= 1)
			best = Math.max(best, a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]));
	}
	return best;
}

/** Edges with cloth on one side only, as pairs of corners. */
function rims(s: Shape): [Corner, Corner][] {
	const id = ({ p }: Corner) => p.map((v) => Math.round(v * 5000)).join();
	const seen = new Map<string, { n: number; edge: [Corner, Corner] }>();
	for (let i = 0; i < s.corners.length; i++) {
		const [a, b] = [s.corners[i]!, s.corners[i % 3 === 2 ? i - 2 : i + 1]!];
		const [ka, kb] = [id(a), id(b)];
		if (ka === kb) continue;
		const e = seen.get(ka < kb ? ka + kb : kb + ka) ?? { n: 0, edge: [a, b] };
		e.n++;
		seen.set(ka < kb ? ka + kb : kb + ka, e);
	}
	return [...seen.values()].filter(({ n }) => n === 1).map(({ edge }) => edge);
}
type Corner = Shape['corners'][number];
/** Where a corner is while its bones are somewhere. */
const stands = (bones: ReturnType<typeof solve>, { p, hold }: Corner) =>
	moved(bones[hold[0]]!, p).lerp(moved(bones[hold[1]]!, p), hold[2]);

/** A model as it lies on a body in a pose. */
function stood({ triangles, data }: Packed, bones: ReturnType<typeof solve>): Packed {
	const out = data.slice();
	for (let i = 0; i < data.length; i += 8) {
		const p: V3 = [data[i]!, data[i + 1]!, data[i + 2]!];
		// Above the bones other things are kept.
		const both = data[i + 5]! % 1024;
		const at = moved(bones[both % 32]!, p);
		at.lerp(moved(bones[Math.floor(both / 32) % 32]!, p), data[i + 6]!);
		out.set([at.x, at.y, at.z], i);
	}
	return { triangles, data: out };
}

describe('a long coat', () => {
	test('has shoulders: it runs out from the collar nearly level before it falls', () => {
		for (const sex of SEXES) {
			const { corners } = coat(sex);
			// From where the collar ends to the armhole, along the top of the shoulder.
			const slope = (Math.atan2(over(corners, 0.13) - over(corners, 0.17), 0.04) * 360) / TURN;
			expect([sex, slope > 4, slope < 17]).toEqual([sex, true, true]);
		}
	});

	test('goes in at the waist and out again below it, a womans more than a mans', () => {
		const shapes = SEXES.map((sex) => {
			const m = pack(coat(sex));
			const waist = Math.min(...[0.98, 1.02, 1.06, 1.1, 1.14, 1.18].map((y) => wide(m, y)));
			// The small of the back is hollow under the blades and over the seat.
			const back = far(m, 0.46, 1.3) - far(m, 0.46, 1.09);
			return { taken: wide(m, 1.29) - waist, swings: wide(m, 0.56) - waist, back };
		});
		const [man, woman] = shapes as [(typeof shapes)[0], (typeof shapes)[0]];
		expect(man.taken).toBeGreaterThan(0.03);
		expect(woman.taken).toBeGreaterThan(0.04);
		for (const { swings, back } of shapes) {
			expect(swings).toBeGreaterThan(0.09);
			expect(back).toBeGreaterThan(0.01);
		}
	});

	test('is as wide beside the hands from some metres off as it is near by', () => {
		for (const sex of SEXES) {
			const [near, further] = (['closest', true] as const).map((fine) => pack(coat(sex, fine)));
			// Hands hang there: a coat that swings out further hides them.
			for (const y of [0.76, 0.82, 0.88])
				expect([sex, y, wide(further!, y) - wide(near!, y) < 0.03]).toEqual([sex, y, true]);
		}
	});

	test('lets no trousers come through it at any distance, in no step and however one stands', () => {
		const poses = [
			...[0.1, 0.35, 0.6, 0.85].map((p) => [`walk${p}`, walkPose(p, 1.42)] as const),
			...STANCES.filter((s) => /stand|lounge/.test(s.name)).map((s) => [s.name, s.at(0.1)] as const)
		];
		for (const sex of SEXES)
			for (const fine of ['closest', true, false] as const) {
				const wear = [coat(sex, fine), legsOf('trousers', fine, sex)].map(pack);
				for (const [name, pose] of poses) {
					const bones = solve(pose);
					const [over, under] = wear.map((m) => stood(m, bones));
					const hip = moved(bones[B.hips]!, [0, 0.9, 0.006]);
					let out = 0;
					for (const y of [-0.06, -0.03, 0, 0.03, 0.06])
						for (let i = 0; i < 24; i++) {
							const [turn, from] = [((i + 0.37) / 24) * TURN, [hip.x, hip.z] as const];
							const [far, within] = [over, under].map((m) => reach(m!, hip.y + y, turn, from));
							if (far) out = Math.max(out, within! - far);
						}
					expect([sex, fine, name, out > 0.001]).toEqual([sex, fine, name, false]);
				}
			}
	});
});

describe('the skirt of a long coat', () => {
	test('has a vent behind that lies closed while one stands and opens in a step', () => {
		for (const sex of SEXES)
			for (const fine of ['closest', true] as const) {
				const slit = rims(coat(sex, fine)).filter(
					([a, b]) =>
						Math.max(Math.abs(a.p[0]), Math.abs(b.p[0])) < 0.05 &&
						a.p[2] > 0.05 &&
						Math.abs(a.p[1] - b.p[1]) > 0.03
				);
				const heights = slit.flatMap(([a, b]) => [a.p[1], b.p[1]]);
				const long = Math.max(...heights) - Math.min(...heights);
				expect([sex, fine, long > 0.2, long < 0.36]).toEqual([sex, fine, true, true]);
				/** From the edge of the left half to that of the right one at the hem; below 0 they overlap. */
				const gap = (phase?: number) => {
					const bones = solve(phase === undefined ? {} : walkPose(phase, 1.42));
					const low = Math.min(...heights) + 0.03;
					const at = (side: number) =>
						slit
							.flat()
							.filter(({ p, hold }) => p[1] < low && (hold[2] - 0.5) * side > 0)
							.map((c) => stands(bones, c));
					const [left, right] = [at(-1), at(1)];
					expect([left.length > 0, right.length > 0]).toEqual([true, true]);
					const [a, b] = [left[0]!, right[0]!];
					return { side: b.x - a.x, off: a.distanceTo(b) };
				};
				expect(gap().side).toBeLessThan(0);
				expect(Math.max(...[0.02, 0.27, 0.52, 0.77].map((p) => gap(p).off))).toBeGreaterThan(0.05);
			}
	});

	test('falls in folds that begin where it is held and are deepest at the hem', () => {
		for (const sex of SEXES) {
			const m = pack(coat(sex));
			/** How far each place around stands out over the mean of what lies half a fold away. */
			const waves = (y: number) => {
				const line = Array.from({ length: 48 }, (_, i) => far(m, i / 48, y));
				return line.map((v, i) => v - (line.at(i - 3)! + line[(i + 3) % 48]!) / 2);
			};
			const deep = (y: number) => {
				const all = waves(y);
				return Math.sqrt(all.reduce((sum, v) => sum + v * v, 0) / all.length);
			};
			const low = waves(0.58);
			const backs = low.filter(
				(v, i) => v > 0.004 && v >= low.at(i - 1)! && v > low[(i + 1) % 48]!
			);
			expect([sex, backs.length > 4, backs.length < 12]).toEqual([sex, true, true]);
			expect(deep(0.58)).toBeGreaterThan(1.25 * deep(0.75));
			expect(Math.max(...low)).toBeLessThan(0.04);
			// No two halves alike, or it is a lampshade.
			const twin = low.map((v, i) => Math.abs(v - low[(48 - i) % 48]!));
			expect(Math.max(...twin)).toBeGreaterThan(0.004);
		}
	});
});

const legs = (sex: (typeof SEXES)[number], fit = '') =>
	made(`trousers${fit}${sex === 'woman' ? '-w' : ''}`, 'closest');
const seated = solve(STANCES.find(({ name }) => name === 'sit')!.at(0.2));
const KNEE = 0.485;
/**
 * How rough the right leg is along a line down its cloth: how far each place stands off the
 * straight between its neighbours two centimetres above and below it, metres, on the average.
 */
const rough = (m: Packed, turn: number, from: number, to: number) => {
	const n = Math.round((to - from) / 0.01);
	const line = Array.from({ length: n + 5 }, (_, i) =>
		reach(m, from + (i - 2) * 0.01, turn * TURN, [0.09, 0.012])
	);
	const off = line.slice(2, -2).map((v, i) => Math.abs(v - (line[i]! + line[i + 4]!) / 2));
	return off.reduce((sum, v) => sum + v, 0) / off.length;
};

describe('trousers', () => {
	test('cloth finds the body from the middle of a limb, on whichever side that is nearer', () => {
		// A calf lies behind the axis of its leg. Rays from there once took the way to its back for
		// the way to the shin, and every trouser leg stood three centimetres off it.
		const { leg, arm } = form('man');
		for (const [hull, around, y] of [
			[leg, { legs: true }, 0.4],
			[leg, { legs: true }, 0.3],
			[arm, { arms: true }, 1.0]
		] as const) {
			const [x, z] = hull.axis(y);
			for (let i = 0; i < 12; i++) {
				const a = (i / 12) * TURN;
				const far = clothBody('man', around).reach([x, y, z], [Math.sin(a), 0, Math.cos(a)], 0.3);
				expect(Math.abs(far - hull.reach(a, y))).toBeLessThan(0.009);
			}
		}
	});

	test('a leg narrows to the knee instead of falling from the thigh like a pipe', () => {
		for (const sex of SEXES) {
			const m = legs(sex);
			const deep = (y: number) =>
				reach(m, y, 0, [0.09, 0.012]) + reach(m, y, Math.PI, [0.09, 0.012]);
			expect([sex, deep(KNEE) < 0.172, deep(KNEE) > 0.13]).toEqual([sex, true, true]);
		}
	});

	test('creases fan out of the crook of the knee and leave the kneecap smooth', () => {
		for (const sex of SEXES) {
			const m = legs(sex);
			const [low, high] = [KNEE - 0.06, KNEE + 0.06];
			const cap = rough(m, 0, low, high);
			for (const turn of [0.3, 0.4, 0.5]) {
				const crook = rough(m, turn, low, high);
				expect([sex, turn, crook > 0.0012, crook > 2 * cap]).toEqual([sex, turn, true, true]);
			}
		}
	});
});

describe('trousers of somebody who sits', () => {
	test('sitting down makes the creases of the crook deeper and draws the cloth over the kneecap', () => {
		for (const sex of SEXES) {
			const { corners } = legsOf('trousers', 'closest', sex);
			const knee = moved(seated[B.shinR]!, JOINT.shinR);
			/** The farthest a corner of the bent knee is from its joint, seen from the side. */
			const off = (is: (p: V3) => boolean) =>
				Math.max(
					...corners
						.filter(({ p }) => p[0] > 0.02 && Math.abs(p[1] - KNEE) < 0.07 && is(p))
						.map((c) => {
							const p = stands(seated, c);
							return Math.hypot(p.y - knee.y, p.z - knee.z);
						})
				);
			// A bent knee with its cloth is no thicker than a hand is long.
			expect(off((p) => p[2] < -0.04)).toBeLessThan(0.112);
			// Smooth cloth is drawn in less the further it is from the joint. In creases a valley is
			// drawn in more than the ridge that lies nearer.
			const under = corners
				.filter(({ p }) => p[0] > 0.02 && p[2] > 0.03 && p[1] > KNEE + 0.02 && p[1] < KNEE + 0.1)
				.map((c) => ({
					turn: Math.atan2(c.p[0] - 0.09, 0.006 - c.p[2]),
					y: c.p[1],
					drawn: stands(seated, c).distanceTo(moved(seated[B.thighR]!, c.p))
				}));
			const deeper = under.flatMap((a) =>
				under
					.filter((b) => Math.abs(a.turn - b.turn) < 0.1 && a.y > b.y + 0.008)
					.map((b) => a.drawn - b.drawn)
			);
			expect(Math.max(...deeper)).toBeGreaterThan(0.004);
		}
	});

	test('from the crotch folds run out over the thigh, where a hip bends', () => {
		for (const sex of SEXES) {
			const m = legs(sex);
			const lap = [0.02, 0.08, 0.14].map((turn) => rough(m, turn, 0.68, 0.83));
			expect([sex, Math.max(...lap) > 0.0012]).toEqual([sex, true]);
		}
	});
});

describe('a beard', () => {
	const plain = gunzipSync(readFileSync(new URL('../assets/people.bin', import.meta.url).pathname));
	const file = read(
		plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer
	);
	const man = HEADS.find((h) => h.kind.startsWith('man'))!;
	/** Whether the paint under a beard of that kind covers a place. */
	const painted = (kind: string, x: number, y: number, z: number) => {
		const { jaw, lip } = beardAt(x, y, z);
		return Math.max(jaw * (kind === 'round' ? roundAt(x, y) : 1), lip) > 0.25;
	};
	/** How many hairs or tufts grow past the edge of the paint: in three strips of 7 mm. */
	const past = (kind: (typeof GROWN)[number], is: (p: V3) => boolean) => {
		const { corners } = beardFrom(file, man, kind, 'closest');
		const strips = [0, 0, 0];
		for (let i = 0; i < corners.length; i += 3) {
			const [x, y, z] = corners[i]!.p;
			if (!is([x, y, z]) || painted(kind, x, y, z)) continue;
			let off = 0;
			while (off < 0.02 && ![-1, 1].some((up) => painted(kind, x, y + up * off, z))) off += 0.001;
			strips[Math.min(Math.floor(off / 0.007), 2)]!++;
		}
		return strips as [number, number, number];
	};

	test('thins out over cheek and neck past the line its paint ends at', () => {
		for (const kind of ['short', 'long'] as const)
			for (const [name, is] of [
				['cheek', ([x, y]: V3) => Math.abs(x) > 0.03 && y > 1.585],
				['neck', ([, y]: V3) => y < 1.555]
			] as const) {
				const [near, further, away] = past(kind, is);
				expect([kind, name, near > 10, further > 2]).toEqual([kind, name, true, true]);
				expect([kind, name, further < 0.8 * near, away < 0.25 * near]).toEqual([
					...[kind, name],
					...[true, true]
				]);
			}
	});

	test('turns with the skin it grows on, or it sinks into the neck on one side', () => {
		for (const kind of GROWN)
			for (const { p, hold, told } of beardFrom(file, man, kind, 'closest').corners) {
				// The skin is asked where a tuft grows out of it, the rest of it follows its root.
				if (told![1] > 0.2) continue;
				const own = headHold(p);
				expect(Math.abs(hold[2] - own[2])).toBeLessThan(0.15);
				if (own[2] > 0.15) expect(hold.slice(0, 2)).toEqual(own.slice(0, 2));
			}
	});

	test('costs no more than it did, near and further off', () => {
		for (const { kind, shares } of HEADS.filter((h) => h.kind.startsWith('man')))
			for (const grown of GROWN) {
				const cost = (fine: Fine) =>
					beardFrom(file, { kind, shares }, grown, fine).corners.length / 3;
				expect([grown, cost('closest') <= 448, cost(true) <= 64]).toEqual([grown, true, true]);
			}
	});
});
