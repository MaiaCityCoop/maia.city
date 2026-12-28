// Chins as they are seen: the edge from the front, the sky that is left under it and the shadow it
// throws, each against what straight lines find on the very heads (folk/rays.ts).
import './folk/measured';
import { describe, expect, test } from 'bun:test';
import { OWN_HEAD } from '../engine/people/heads.glsl';
import { CHIN, JAWS } from '../engine/people/look/chin.glsl';
import { HEADS, measuredHead } from '../engine/people/measured';
import { type Fine, PAINT } from '../engine/people/models/paint';
import type { Shape, V3 } from '../engine/people/models/shape';
import { Rays } from './folk/rays';
import { shaderOf } from './folk/shader';

type Place = { x: number; y: number; z: number };
type Corner = Shape['corners'][number];
const { carriedHead, sunkOf } = shaderOf<{
	carriedHead: (girth: number, seed: number, r: Place) => void;
	sunkOf: (seed: number) => number;
}>(OWN_HEAD, 'bellOf', 'sunkOf', 'jawAt', 'throatAt', 'carriedHead');
const SEED = 0.17;
const skinOf = (i: number, fine: Fine) =>
	measuredHead(fine, i).corners.filter(({ paint }) => paint === PAINT.skin);
const carried = (skin: readonly Corner[], girth: number) =>
	skin.map(({ p: [x, y, z] }): V3 => {
		const r = { x, y, z };
		carriedHead(girth, SEED, r);
		return [r.x, r.y, r.z];
	});
const each = <T>(of: (i: number, who: string) => T) =>
	HEADS.map(({ kind }, i) => of(i, `${i} ${kind}`));

/** Where the edge of a chin ends against the neck behind it, every 3 mm, seen by somebody at 1 m. */
function edgeOf(rays: Rays): number[] {
	const eye: V3 = [0, 1.58, -1.1];
	return Array.from({ length: 33 }, (_, k) => {
		const far = (y: number) => rays.first(eye, [(k - 16) * 0.003 + 0.0002, y - 1.58, 0.99]);
		// From the throat up: there the chin begins where something stands well before it.
		for (let y = 1.497; y < 1.575; y += 0.002) {
			if (far(y - 0.002) - far(y) < 0.005) continue;
			let [low, high] = [y - 0.002, y];
			for (let n = 0; n < 4; n++) {
				const middle = (low + high) / 2;
				if (far(low) - far(middle) > 0.003) high = middle;
				else low = middle;
			}
			return high;
		}
		return NaN;
	});
}
/** The most, in millimetres, by which that edge leaves a bow laid through what is 12 mm around. */
function uneven(edge: readonly number[]): number {
	const near = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
	const miss = edge.slice(4, -4).map((y, k) => {
		const around = near.map((d) => edge[k + 4 + d]!);
		// The height at its middle of the parabola that fits best.
		const flat = around.reduce((a, v) => a + v, 0);
		const bent = around.reduce((a, v, j) => a + v * near[j]! ** 2, 0);
		return Math.abs(y - (flat * 708 - bent * 60) / (9 * 708 - 60 * 60));
	});
	return 1000 * Math.max(...miss.filter((v) => !Number.isNaN(v)));
}

describe('from the front', () => {
	test('the chin of somebody heavy ends in as smooth a bow as that of somebody slim', () => {
		const box = ([x, y, z]: V3) => Math.abs(x) < 0.056 && y > 1.47 && y < 1.6 && z < 0;
		const torn = each((i, who) => {
			const skin = skinOf(i, 'closest');
			const [slim, heavy] = [1, 1.15].map((girth) =>
				uneven(edgeOf(new Rays(carried(skin, girth), box)))
			);
			// Teeth, or a point in its middle, stand out by one to three millimetres.
			return heavy! > Math.max(slim! + 0.35, 1.05) ? `${who}: ${slim} ${heavy}` : '';
		});
		expect(torn.filter(Boolean)).toEqual([]);
	});
});

const { chinSky, chinDeep, neckHere } = shaderOf<{
	neckHere: (...at: [...V3, told: number, low: number, steep: number]) => number;
	chinSky: (x: number, y: number, z: number, low: number, steep: number) => number;
	chinDeep: (...at: [...V3, ...sun: V3, low: number, steep: number]) => number;
}>(CHIN, 'chinSky', 'chinDeep', 'neckHere');
const kindOf = (who: string) =>
	/boy|girl/.test(who) ? 'child' : /woman/.test(who) ? 'woman' : 'man';
const jawOf = (who: string) => JAWS[kindOf(who)];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Skin of a neck that stays when the jaw above it moves, and that of the throat right behind a
 * chin, which already goes along a little. */
const onNeck = ({ p, n, told }: Corner) =>
	p[1] > 1.47 && p[1] < 1.555 && told![1] < 0.05 && n[1] > -0.45;
const behindChin = ({ p, n }: Corner) =>
	Math.abs(p[0]) < 0.022 && p[1] > 1.5 && p[1] < 1.545 && p[2] > -0.057 && n[1] > -0.8;
/** Places on such skin, and for each what lines from it find on the whole head. */
function neckOf(i: number, every: number, where = onNeck) {
	const skin = skinOf(i, 'closest');
	const places = carried(skin, 1.07);
	const rays = new Rays(places, ([, y]) => y > 1.44);
	const seen = new Set<string>();
	const spots = skin.flatMap(({ p, n, told }, k) => {
		const [x, y, z] = places[k]!;
		const key = [x, y, z].map((v) => v.toFixed(4)).join();
		if (!where(skin[k]!) || z > 0.045 || z < -0.07 || seen.has(key)) return [];
		seen.add(key);
		const off: V3 = [x + n[0] * 0.0015, y + n[1] * 0.0015, z + n[2] * 0.0015];
		// Where the shader finds it under a head that was carried ahead and down (people-glsl.ts).
		const spot: V3 = [x, y + 0.015 * sunkOf(SEED), z + 0.02 * sunkOf(SEED)];
		return [{ p, n, spot, told: told![1], hits: (way: V3) => rays.first(off, way, 0.002) < 9 }];
	});
	return spots.filter((_, k) => k % every === 0);
}

describe('under a chin', () => {
	test('there is as much of the sky as one really sees from there, over the whole throat', () => {
		const sky = Array.from({ length: 64 }, (_, k): V3 => {
			const [y, turn] = [(k + 0.5) / 64, k * 2.399963];
			const flat = Math.sqrt(1 - y * y);
			return [Math.cos(turn) * flat, y, Math.sin(turn) * flat];
		});
		const real = ({ n, hits }: ReturnType<typeof neckOf>[number]) => {
			const ways = sky.filter((way) => dot(n, way) > 0);
			const all = ways.reduce((a, way) => a + dot(n, way), 0);
			return ways.reduce((a, way) => a + (hits(way) ? 0 : dot(n, way)), 0) / all;
		};
		const parts = { middle: 0, beside: 0, side: 0 };
		const sums = { man: { ...parts }, woman: { ...parts }, child: { ...parts } };
		const count = { man: { ...parts }, woman: { ...parts }, child: { ...parts } };
		each((i, who) => {
			const [low, steep] = jawOf(who);
			const whose = kindOf(who);
			for (const spot of neckOf(i, 4)) {
				const x = Math.abs(spot.spot[0]);
				const part = x < 0.012 ? 'middle' : x < 0.03 ? 'beside' : 'side';
				sums[whose][part] += chinSky(...spot.spot, low, steep) - real(spot);
				count[whose][part]++;
			}
		});
		for (const whose of ['man', 'woman', 'child'] as const)
			for (const part of ['middle', 'beside', 'side'] as const) {
				expect(count[whose][part]).toBeGreaterThan(5);
				const off = sums[whose][part] / count[whose][part];
				expect([whose, part, off, Math.abs(off) < 0.09]).toEqual([whose, part, off, true]);
			}
	});
});

/** Before noon, at noon, late in the day, from ahead and from either side: ahead is -z. */
const SUNS = [
	[25, 37],
	[25, -60],
	[40, 0],
	[58, -29],
	[58, 75],
	[70, 15]
].map(([high, side]): V3 => {
	const [h, s] = [(high! * Math.PI) / 180, (side! * Math.PI) / 180];
	return [Math.cos(h) * Math.sin(s), Math.sin(h), -Math.cos(h) * Math.cos(s)];
});
/** How much of the sun we keep off such a place. */
function keptOff({ p, spot, told }: ReturnType<typeof neckOf>[number], sun: V3, who: string) {
	const [low, steep] = jawOf(who);
	return chinDeep(...spot, ...sun, low, steep) > 0.0018 ? neckHere(...p, told, low, steep) : 0;
}

describe('the sun', () => {
	test('is kept off where a jaw, or the cheek and head over it, really stand before it', () => {
		const none = { wrong: 0, all: 0, dark: 0, shown: 0 };
		const sums = { man: { ...none }, woman: { ...none }, child: { ...none } };
		each((i, who) => {
			const sum = sums[kindOf(who)];
			for (const place of neckOf(i, 2))
				for (const sun of SUNS) {
					// By how much light falls there: where it only grazes nobody sees a fault.
					const light = dot(place.n, sun);
					if (light < 0.05) continue;
					const [shown, real] = [keptOff(place, sun, who), place.hits(sun)];
					sum.wrong += light * Math.abs(shown - Number(real));
					sum.all += light;
					// Round on the side away from the sun it is dark all the way down to the collar.
					if (!real || place.spot[0] * sun[0] > -0.02) continue;
					sum.dark++;
					sum.shown += shown;
				}
		});
		for (const whose of ['man', 'woman', 'child'] as const) {
			const { wrong, all, dark, shown } = sums[whose];
			expect(dark).toBeGreaterThan(60);
			expect([whose, wrong / all, wrong / all < 0.075]).toEqual([whose, wrong / all, true]);
			expect([whose, shown / dark, shown / dark > 0.8]).toEqual([whose, shown / dark, true]);
		}
	});

	test('leaves no lit rim on the throat right behind the chin', () => {
		const all = each((i, who) => {
			const [low, steep] = jawOf(who);
			return neckOf(i, 1, behindChin)
				.filter(({ n, hits }) => SUNS.some((sun) => dot(n, sun) > 0.1 && hits(sun)))
				.map(({ p, told }) => ({ who, p, own: neckHere(...p, told, low, steep) }));
		}).flat();
		expect(all.length).toBeGreaterThan(200);
		expect(all.filter(({ own }) => own < 0.9)).toEqual([]);
	});
});
