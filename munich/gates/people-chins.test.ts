// Chins of the measured people: a jaw is bone. It goes along whole when its head turns, nods or is
// carried ahead, and only the neck under it twists; when somebody speaks it goes down and back; and
// under it lies its shade.
import './folk/measured';
import { describe, expect, test } from 'bun:test';
import { OWN_HEAD } from '../engine/people/heads.glsl';
import { CHIN, JAWS } from '../engine/people/look/chin.glsl';
import { CLOTH } from '../engine/people/look/cloth.glsl';
import { HEADS, measuredHead } from '../engine/people/measured';
import { JAW_SHARE } from '../engine/people/measured/mouth';
import { headHold, TWIST } from '../engine/people/models/grow/holds';
import { FACE_MARK, type Fine, MARKS, PAINT } from '../engine/people/models/paint';
import type { Hold, Shape, V3 } from '../engine/people/models/shape';
import { B } from '../engine/people/motion/bones';
import { shaderOf } from './folk/shader';

type Corner = Shape['corners'][number];
type Place = { x: number; y: number; z: number };
const FINES: readonly Fine[] = ['closest', true, false];
const NECK: V3 = [0, 1.5, 0.012];
const placeOf = ([x, y, z]: V3): Place => ({ x, y, z });
const shareOf = ([first, second, t]: Hold) =>
	first === B.head ? 1 - t : second === B.head ? t : 0;
const { lash, inside, edge } = FACE_MARK;
const isSkin = ({ paint, mark }: Corner) =>
	paint === PAINT.skin && !(Math.round((mark ?? 0) * MARKS) & (lash | inside | edge));
/** How far a corner goes along with the jaw, 0 to 1. On the nape the same number is about hair. */
const jawOf = ({ p, told }: Corner) =>
	p[1] < 1.63 && p[2] < -0.01 && told![1] <= JAW_SHARE + 0.004 ? told![1] / JAW_SHARE : 0;
/** The jaw itself, and not the soft skin between it and the throat. */
const isBone = ({ p }: Corner) => Math.hypot(p[0], p[2] - TWIST.middle) > 0.08;
const all = HEADS.flatMap(({ kind }, i) =>
	FINES.map((fine) => ({
		who: `${i} ${kind} ${fine}`,
		skin: measuredHead(fine, i).corners.filter(isSkin)
	}))
);
const chinOf = (skin: readonly Corner[]): V3 =>
	skin.filter((c) => jawOf(c) > 0.9).reduce((a, b) => (b.p[1] < a.p[1] ? b : a)).p;
const mouthOf = (skin: readonly Corner[]): V3 =>
	skin.filter((c) => Math.abs(c.p[0]) < 0.004 && c.told![0] > 0.8 && c.p[2] < -0.08)[0]!.p;

const { carriedHead, throatAt } = shaderOf<{
	carriedHead: (girth: number, seed: number, r: Place) => void;
	throatAt: (r: Place) => number;
}>(OWN_HEAD, 'bellOf', 'sunkOf', 'jawAt', 'throatAt', 'carriedHead');
const carried = (p: V3, girth: number, seed: number): Place => {
	const r = placeOf(p);
	carriedHead(girth, seed, r);
	return r;
};

describe('a jaw', () => {
	test('goes along whole with a head that turns', () => {
		for (const { who, skin } of all) {
			const left = skin.filter((c) => jawOf(c) > 0.7 && shareOf(c.hold) < (isBone(c) ? 0.95 : 0.8));
			expect([who, left.map(({ p }) => p)]).toEqual([who, []]);
			// Its edge back to the corner under the ear as well: no notch there.
			const rim = skin.filter((c) => jawOf(c) > 0.15 && c.p[1] > 1.55 && shareOf(c.hold) < 0.9);
			expect([who, rim.map(({ p }) => p)]).toEqual([who, []]);
		}
	});

	test('leaves the twist to the neck, all the way from the collar, and none is left under one', () => {
		const share = (y: number, z: number, x = 0.004) => shareOf(headHold([x, y, z]));
		// Right under a chin, down the throat and down the nape.
		for (const [z, top] of [
			[-0.08, 1.525],
			[-0.05, 1.555],
			[0.06, 1.56]
		] as const) {
			const steps = Array.from({ length: 121 }, (_, k) => share(1.44 + k / 1000, z));
			expect(share(top, z)).toBeGreaterThan(0.99);
			expect(share(1.46, z)).toBeLessThan(0.01);
			// Never much more than a quarter of the turn on one centimetre of skin.
			for (let k = 10; k < steps.length; k++) {
				expect(steps[k]! - steps[k - 10]!).toBeLessThan(0.27);
				expect(steps[k]!).toBeGreaterThanOrEqual(steps[k - 1]! - 1e-9);
			}
		}
		// What slopes down to the shoulders stays where they are.
		expect(share(1.51, 0.02, 0.09)).toBeLessThan(0.02);
	});
});

describe('a chin', () => {
	test('keeps its distance from the mouth on every body, however its head is carried', () => {
		for (const { who, skin } of all.filter(({ who }) => who.endsWith('closest'))) {
			const [chin, mouth] = [chinOf(skin), mouthOf(skin)];
			for (const girth of [0.96, 1.07, 1.25])
				for (const seed of [0.01, 0.17]) {
					const [a, b] = [carried(chin, girth, seed), carried(mouth, girth, seed)];
					const longer = a.y - b.y - (chin[1] - mouth[1]);
					const ahead = b.z - a.z - (mouth[2] - chin[2]);
					// A heavy one hangs a little lower, but pushes nothing out ahead.
					expect([who, girth, Math.abs(longer) < (girth > 1.2 ? 0.006 : 0.003)]).toEqual([
						...[who, girth, true]
					]);
					expect([who, girth, Math.abs(ahead) < 0.002]).toEqual([who, girth, true]);
				}
		}
	});

	test('leaves the throat behind a high collar, which does not go along', () => {
		for (const { who, skin } of all.filter(({ who }) => who.endsWith('closest'))) {
			// As large as the head of the smallest child is drawn (figure.ts).
			const large = /boy|girl/.test(who) ? (who.includes('6') ? 1.32 : 1.2) : 1;
			const throat = skin.filter(({ p }) => Math.abs(p[0]) < 0.015 && p[2] < 0 && p[1] < 1.515);
			for (const girth of [1, 1.2]) {
				const ahead = throat.map(({ p }) => {
					const [r, own] = [carried(p, girth, 0.187), 1 - throatAt(placeOf(p))];
					const t = Math.min(Math.max((r.y - 1.46) / 0.07, 0), 1);
					return NECK[2] + (r.z - NECK[2]) * (1 + (large - 1) * t * t * (3 - 2 * t) * own);
				});
				// The collar of the padded jacket stands 7.9 cm before the middle, and wider on
				// whoever is heavy (fitTrunk in build.ts).
				const collar = -0.0795 * (0.6 + 0.4 * girth);
				expect([who, girth, Math.min(...ahead) > collar]).toEqual([who, girth, true]);
			}
			// The jaw itself is as large as the rest of its head.
			const jaw = skin.filter((c) => jawOf(c) > 0.7 && isBone(c));
			expect([who, Math.max(...jaw.map(({ p }) => throatAt(placeOf(p)))) < 0.35]).toEqual([
				who,
				true
			]);
		}
	});

	test('of somebody heavy has a fuller throat behind it, and nothing hangs below its own edge', () => {
		const throat: V3 = [0, 1.52, -0.045];
		const [thin, heavy] = [carried(throat, 1, 0.1), carried(throat, 1.25, 0.1)];
		expect(thin.z - heavy.z).toBeGreaterThan(0.005);
		// There are few corners under a chin: one that sank would come out from the front as a tooth.
		for (const { who, skin } of all) {
			const sunk = skin.filter(({ p }) => carried(p, 1, 0.1).y - carried(p, 1.25, 0.1).y > 0.002);
			expect([who, sunk.map(({ p }) => p)]).toEqual([who, []]);
		}
	});

	test('goes down and back when somebody speaks, and nothing behind the ears goes with it', () => {
		const { spoken } = shaderOf<{ spoken: (told: number, y: number, z: number) => number }>(
			OWN_HEAD,
			'spoken'
		);
		for (const { who, skin } of all) {
			const chin = skin.filter((c) => jawOf(c) > 0.9);
			const lazy = chin.filter(({ p, told }) => spoken(told![1], p[1], p[2]) < 0.85);
			expect([who, lazy.length]).toEqual([who, 0]);
			const odd = skin.filter(
				({ p, told }) => (p[2] > -0.004 || p[1] > 1.632) && spoken(told![1], p[1], p[2]) > 0
			);
			expect([who, odd.map(({ p }) => p)]).toEqual([who, []]);
		}
		const [, down, back] = /const vec2 SPEAKS = vec2\((-?[\d.]+), (-?[\d.]+)\)/.exec(OWN_HEAD)!;
		expect(Number(down)).toBeLessThan(-0.008);
		expect(Number(back)).toBeGreaterThan(0.002);
		expect(OWN_HEAD.match(/SPEAKS/g)!.length).toBe(3);
	});
});

/** How much of the sky, and how far in the shadow, the skin at a place of the neck is. */
const { chinSky, chinDeep, neckHere, aroundNeck } = shaderOf<{
	aroundNeck: (x: number, y: number, z: number) => number;
	neckHere: (...at: [...V3, told: number, low: number, steep: number]) => number;
	chinSky: (x: number, y: number, z: number, low: number, steep: number) => number;
	chinDeep: (...at: [...V3, ...sun: V3, low: number, steep: number]) => number;
}>(CHIN, 'chinSky', 'chinDeep', 'neckHere', 'aroundNeck');
/** Ways to the sun in the head's own frame: ahead is -z. */
const sunAt = (high: number, side: number): V3 => {
	const [h, s] = [(high * Math.PI) / 180, (side * Math.PI) / 180];
	return [Math.cos(h) * Math.sin(s), Math.sin(h), -Math.cos(h) * Math.cos(s)];
};

describe('under a chin', () => {
	const [low, steep] = JAWS.man;
	const throat = (y: number, x = 0): V3 => [x, y, -0.052];

	test('it is darker than on the cheek, most right under it, and softly less down to the collar', () => {
		const down = [1.522, 1.51, 1.495, 1.48, 1.46].map((y) => chinSky(...throat(y), low, steep));
		expect(down[0]!).toBeLessThan(0.5);
		expect(down[2]!).toBeGreaterThan(0.45);
		expect(down[2]!).toBeLessThan(0.8);
		expect(down[4]!).toBeGreaterThan(0.85);
		for (let k = 1; k < down.length; k++) expect(down[k]!).toBeGreaterThan(down[k - 1]!);
		// Neither cheeks, nor the skin before the ears, nor the nape lie under anything much.
		for (const p of [
			[0.062, 1.56, -0.03],
			[0.066, 1.6, 0],
			[0, 1.52, 0.058]
		] as V3[])
			expect(neckHere(...p, 0, low, steep) * (1 - chinSky(...p, low, steep))).toBeLessThan(0.12);
	});

	test('the jaw throws its shadow on the neck, by where the sun stands', () => {
		const deep = (p: V3, sun: V3) => chinDeep(...p, ...sun, low, steep);
		// Late in the morning it covers the throat; a sun on the horizon shines in under it.
		expect(deep(throat(1.51), sunAt(50, 20))).toBeGreaterThan(0.004);
		expect(deep(throat(1.5), sunAt(8, 0))).toBeLessThan(-0.01);
		// Its edge comes further down the higher the sun stands.
		const edgeAt = (high: number) => {
			for (let y = 1.52; y > 1.4; y -= 0.001) if (deep(throat(y), sunAt(high, 0)) < 0) return y;
			return 1.4;
		};
		const edges = [20, 35, 50, 65].map(edgeAt);
		for (let k = 1; k < edges.length; k++) expect(edges[k]!).toBeLessThan(edges[k - 1]! - 0.003);
		// From the left it falls to the right: more of that side of the neck lies in it.
		const from = sunAt(35, -60);
		expect(deep(throat(1.5, 0.03), from)).toBeGreaterThan(deep(throat(1.5, -0.03), from));
	});

	test('its shadow goes on over the collar and the chest in the cut of a shirt, without a seam', () => {
		// The very line at which look/cloth.glsl.ts lets a shirt begin.
		expect(CLOTH).toContain('r.y - (woman ? 1.508 - 0.07 * dip : 1.518 - 0.05 * dip)');
		for (const [[low, steep], side, front] of [
			[JAWS.man, 1.518, 1.468],
			[JAWS.woman, 1.508, 1.438]
		] as const)
			for (const [x, y, z] of [
				[0, front, -0.06],
				[0.045, (side + front) / 2, -0.04],
				[0.065, side, 0]
			] as const) {
				// Skin right above that line and cloth right below it know the same of the jaw.
				expect(neckHere(x, y + 0.004, z, 0, low, steep)).toBeGreaterThan(0.99);
				expect(aroundNeck(x, y - 0.004, z)).toBeGreaterThan(0.99);
			}
		// On the shoulder and further down the chest the shadows of the city are enough.
		expect(aroundNeck(0.18, 1.45, 0)).toBe(0);
		expect(aroundNeck(0, 1.355, -0.1)).toBe(0);
	});
});

describe('the edge of a jaw', () => {
	test('is as high as theirs over men, women and children, and no cheek lies under it', () => {
		for (const { who, skin } of all.filter(({ who }) => who.endsWith('closest'))) {
			const [, kind] = who.split(' ');
			const whose = /boy|girl/.test(kind!) ? 'child' : /woman/.test(kind!) ? 'woman' : 'man';
			const [low, steep] = JAWS[whose];
			expect([who, Math.abs(chinOf(skin)[1] - low) < 0.012]).toEqual([who, true]);
			// Cheeks look to the side, and lie further out than any neck.
			const cheeks = skin.filter(
				({ p, n }) => p[1] > 1.56 && p[2] < -0.02 && Math.abs(p[0]) > 0.045 && n[1] > -0.3
			);
			const dark = cheeks.filter(({ p, told }) => {
				const seen = chinSky(...p, low, steep);
				return neckHere(...p, told![1], low, steep) * (1 - seen) > 0.12;
			});
			expect(cheeks.length).toBeGreaterThan(20);
			expect([who, dark.map(({ p }) => p)]).toEqual([who, []]);
			// Nor does the skin that turns under right at the edge: the sun still reaches it.
			const turning = skin.filter(
				(c) => jawOf(c) > 0.27 && Math.abs(c.p[0]) > 0.04 && c.p[2] < 0 && c.n[1] > -0.65
			);
			const under = turning.map(({ p, told }) => neckHere(...p, told![1], low, steep));
			expect([who, turning.length > 20, Math.max(...under) < 0.3]).toEqual([who, true, true]);
		}
	});
});
