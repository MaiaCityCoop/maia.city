// Every strand of a head is asked of one comb (measured/hair-comb.ts), by the triangles and by the
// paint alike. So the closed skins of hair, which are all there is of it from some metres on, have no
// seam, no patches and no lone bright points, and nothing hangs where no hair grows.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { COMB } from '../engine/people/look/comb.glsl';
import { paintStrands } from '../engine/people/look/strand-paint';
import { read } from '../engine/people/measured/file';
import { measuredHairOf } from '../engine/people/measured/hair';
import { COMBS, SKIN_OF, strandAt } from '../engine/people/measured/hair-comb';
import { CUTS } from '../engine/people/measured/hair-cuts';
import { STRAND } from '../engine/people/measured/hair-grow';
import { EXTRA, THIN } from '../engine/people/measured/hair-more';
import { thinHairOf } from '../engine/people/measured/hair-old';
import { HEART } from '../engine/people/measured/hair-scalp';
import { dot } from '../engine/people/measured/hair-strip';
import { hairFor } from '../engine/people/measured/who-hair';
import { type Fine, MARKS } from '../engine/people/models/paint';
import { cross, Shape, type V3 } from '../engine/people/models/shape';
import { stylesOf } from '../engine/people/models/styles';
import { SKIN } from '../engine/people/skin';
import { seenFromBehind, specksOf } from './hair-seen';

const here = (path: string) => new URL(path, import.meta.url).pathname;
const plain = gunzipSync(readFileSync(here('../assets/people.bin')));
const file = read(
	plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer
);
type Corner = Shape['corners'][number];
const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const isClosed = (c: Corner) => Math.floor(Math.round(c.mark! * MARKS) / STRAND.under) % 2 === 1;
const names = Object.keys(CUTS).filter((name) => !name.startsWith('under'));
const growing = names.map((name) => [name, (f: Fine) => measuredHairOf(file, name, f)] as const);
const thin = ['wreath', 'receding'].map(
	(name) => [`thin ${name}`, (f: Fine) => thinHairOf(file, THIN[name]!, f)] as const
);
const all = [...growing, ...thin];

describe('hair from some metres on', () => {
	test('is one closed skin: broad cards would be patches and tufts on it', () => {
		for (const [name, make] of all) {
			const loose = make(true).corners.filter((c) => !isClosed(c)).length / 3;
			const { rings, tie } = CUTS[name] ?? {};
			// Curls have an outline of their own, and a tail ends in points.
			if (rings) continue;
			expect([name, loose <= (tie?.tail ? 48 : 0)]).toEqual([name, true]);
		}
	});

	test('ends above the neck in one line, and no tip of it hangs further down', () => {
		// The way out of a head runs along the neck: a side of the net that went on there by one
		// step hung four centimetres further down, as two dark tufts below the hair.
		for (const [name, make] of all) {
			const { to } = CUTS[name] ?? {};
			if (to) continue;
			for (const fine of ['closest', true] as const) {
				const low = make(fine)
					.corners.filter(
						(c) => isClosed(c) && c.p[2] > 0.02 && c.p[2] < 0.09 && Math.abs(c.p[0]) < 0.07
					)
					.map(({ p }) => p[1]);
				expect([name, fine, Math.min(...low) > 1.562]).toEqual([name, fine, true]);
			}
		}
	});

	test('has no lone bright points in its closed skin', () => {
		const levels = paintStrands();
		for (const [size, fine] of [
			[0.0022, 'closest'],
			[0.0055, true]
		] as const)
			for (const [name, make] of all) {
				const only = new Shape();
				only.corners.push(...make(fine).corners.filter(isClosed));
				const { bright } = specksOf(seenFromBehind(only, size, levels));
				expect([name, fine, bright < 0.004 || bright]).toEqual([name, fine, true]);
			}
	});
});

/** Metres from the middle of the skull to a list of faces on one way; 0 where there are none. */
function reachOf(faces: readonly Corner[], way: V3, from: V3 = HEART): number {
	let far = 0;
	for (let i = 0; i < faces.length; i += 3) {
		const [a, b, c] = [faces[i]!.p, faces[i + 1]!.p, faces[i + 2]!.p];
		const [u, v, o] = [less(b, a), less(c, a), less(from, a)];
		const h = cross(way, v);
		const det = dot(u, h);
		if (Math.abs(det) < 1e-12) continue;
		const [s, g] = [dot(o, h) / det, cross(o, u)];
		const t = dot(way, g) / det;
		if (s >= 0 && t >= 0 && s + t <= 1) far = Math.max(far, dot(v, g) / det);
	}
	return far;
}

describe('the sheet of long hair', () => {
	const long = names.filter((name) => CUTS[name]!.to && name !== 'underhat');
	const whatOf = (c: Corner) => Math.floor(Math.round(c.mark! * MARKS) / STRAND.width) % 4;

	test('lies over the volume on the scalp, which never comes out through it', () => {
		// Where it did, a dark lozenge lay on the back of the head.
		for (const name of long) {
			const closed = measuredHairOf(file, name, 'closest').corners.filter(isClosed);
			const [volume, sheet] = [SKIN_OF.volume, SKIN_OF.sheet].map((what) =>
				closed.filter((c) => whatOf(c) === what)
			) as [Corner[], Corner[]];
			let most = 0;
			for (let up = 0.4; up < 1.5; up += 0.06)
				for (let round = 0; round < 2 * Math.PI; round += 0.06 / Math.cos(up)) {
					const flat = Math.cos(up);
					const way: V3 = [Math.sin(round) * flat, Math.sin(up), -Math.cos(round) * flat];
					const over = reachOf(sheet, way);
					if (over) most = Math.max(most, reachOf(volume, way) - over);
				}
			expect([name, most < 0.0005 || most]).toEqual([name, true]);
		}
	});

	test('lies under its cards, which would show a hard edge wherever they dip into it', () => {
		for (const name of long) {
			const { corners } = measuredHairOf(file, name, 'closest');
			const sheet = corners.filter((c) => isClosed(c) && whatOf(c) === SKIN_OF.sheet);
			const [all, deep] = [[] as number[], [] as number[]];
			for (let i = 0; i < corners.length; i += 3) {
				const card = corners.slice(i, i + 3);
				const along = card.reduce((sum, c) => sum + c.told![1] / 3, 0);
				// It fades in at its root and is thin at its tip.
				if (isClosed(card[0]!) || along < 0.2 || along > 0.9) continue;
				const at = [0, 1, 2].map((k) =>
					card.reduce((sum, c) => sum + c.p[k]! / 3, 0)
				) as unknown as V3;
				const out = card.reduce<V3>(
					(sum, { n }) => [sum[0] + n[0], sum[1] + n[1], sum[2] + n[2]],
					[0, 0, 0]
				);
				const far = Math.hypot(...out);
				const under = reachOf(sheet, [out[0] / far, out[1] / far, out[2] / far], at);
				all.push(under);
				if (under > 0.001 && under < 0.02) deep.push(under);
			}
			const share = deep.length / all.length;
			expect([name, share < 0.05 || share]).toEqual([name, true]);
		}
	});

	test('has no gap at the back of the head, wherever the parting is', () => {
		// Beside a parting at the side all strands went off to that side at once: seven and a half
		// centimetres without one.
		for (const name of long) {
			const sheet = measuredHairOf(file, name, 'closest').corners.filter(
				(c) => isClosed(c) && whatOf(c) === SKIN_OF.sheet
			);
			let widest = 0;
			for (let i = 0; i < sheet.length; i += 3)
				for (const [a, b] of [
					[0, 1],
					[1, 2],
					[2, 0]
				] as const) {
					const [p, q] = [sheet[i + a]!.p, sheet[i + b]!.p];
					if (p[2] > 0.03 && p[1] > 1.6) widest = Math.max(widest, Math.abs(p[0] - q[0]));
				}
			expect([name, widest < 0.045 || widest]).toEqual([name, true]);
		}
	});
});

describe('long hair and a padded jacket', () => {
	test('whose collar stands up go together only if it ends above it or is pinned up', () => {
		// The collar cut straight through hair that hung over it, and it came out again below.
		const long = [...stylesOf('long'), ...EXTRA.long!];
		const who = { woman: true, child: false, dark: false, padded: true };
		for (let i = 0; i < 400; i++) {
			const [age, a, b] = [(i % 20) / 20, (i * 0.618) % 1, (i * 0.381) % 1];
			for (const kind of ['long', 'fringe', 'beanie'] as const) {
				const { hair, style } = hairFor(kind, { ...who, age }, a, b);
				if (hair === 'long') expect(CUTS[long[style]!]!.to).toBeGreaterThan(1.54);
				else if (hair === 'beanie') expect(style).toBeLessThan(2);
				else expect(['bun', 'short']).toContain(hair);
			}
		}
	});
});

/** The body of a function of the shader, as code that can be run here. */
function run(name: string, args: string[]): (...given: unknown[]) => [number, number] {
	const from = COMB.indexOf(`vec2 ${name}(`);
	const body = COMB.slice(COMB.indexOf('{', from) + 1, COMB.indexOf('\n}', from))
		.replace(
			/vec3 heart = vec3\((.*?)\), r = heart \+ normalize\(at - heart\) \* ([\d.]+);/,
			'const r = ball(at, [$1], $2);'
		)
		.replace(/COMB_AT\[comb\]/, 'table("COMB_AT", comb)')
		.replace(/COMB_ON\[comb\]/, 'table("COMB_ON", comb)')
		.replace(
			/vec2 (\w) = vec2\((floor|fract)\(x\), \2\(at\.y\)\), (\w) = vec2\((floor|fract)\(x\), \4\(at\.y\)\);/,
			'const $1 = xy($2(x), $2(at.y)), $3 = xy($4(x), $4(at.y));'
		)
		.replace(
			/vec2 u = f \* f \* \(3\.0 - 2\.0 \* f\);/,
			'const u = xy(f.x * f.x * (3 - 2 * f.x), f.y * f.y * (3 - 2 * f.y));'
		)
		.replace(/\b(float|vec[234]) (?=\w+ =)/g, 'let ')
		.replace(/return vec2\((.*)\) \* fade;/, 'return faded([$1], fade);')
		.replace(/\bvec2\(/g, 'xy(');
	const known = {
		...{ abs: Math.abs, max: Math.max, min: Math.min, exp: Math.exp, floor: Math.floor },
		atan: Math.atan2,
		xy: (x: number, y = x) => ({ x, y }),
		faded: ([x, y]: [number, number], k: number) => ({ x: x * k, y: y * k }),
		length: ({ x, y }: { x: number; y: number }) => Math.hypot(x, y),
		fract: (v: number) => v - Math.floor(v),
		mod: (a: number, b: number) => a - b * Math.floor(a / b),
		mix: (a: number, b: number, t: number) => a + (b - a) * t,
		smoothstep: (a: number, b: number, v: number) => {
			const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
			return t * t * (3 - 2 * t);
		},
		cityHash: ({ x, y }: { x: number; y: number }) => {
			const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
			return v - Math.floor(v);
		},
		ball: (at: V3, heart: V3, far: number) => {
			const d = at.map((v, k) => v - heart[k]!);
			const [x, y, z] = d.map((v, k) => heart[k]! + (v / Math.hypot(...d)) * far);
			return { x, y, z };
		},
		table: (name: string, i: number) => {
			const text = COMB.slice(COMB.indexOf(`${name}[`));
			const rows = [...text.slice(text.indexOf('](')).matchAll(/vec[34]\(([^)]*)\)/g)];
			const [x, y, z, w] = rows[i]![1]!.split(',').map(Number);
			return { x, y, z, w };
		}
	};
	const made = new Function(...Object.keys(known), ...args, body);
	return (...given) => {
		const { x, y } = made(...Object.values(known), ...given) as { x: number; y: number };
		return [x, y];
	};
}

describe('the paint of hair', () => {
	test('asks the same comb as the triangles', () => {
		const paint = run('strandAt', ['at', 'comb']);
		for (const [i, comb] of COMBS.entries())
			for (let k = 0; k < 60; k++) {
				const [round, up] = [k * 2.4, Math.asin(((k * 0.618) % 1) * 1.6 - 0.6)];
				const at: V3 = [
					0.1 * Math.sin(round) * Math.cos(up),
					1.66 + 0.1 * Math.sin(up),
					-0.1 * Math.cos(round) * Math.cos(up) + 0.004
				];
				const [a, b] = [paint(at, i), strandAt(comb, at)];
				const turned = a[0] - b[0];
				expect(Math.abs(turned - Math.round(turned))).toBeLessThan(0.0005);
				expect(Math.abs(a[1] - b[1])).toBeLessThan(0.0005);
			}
	});

	test('draws no strand finer than a pixel, so none can glint alone', () => {
		const combs = run('combs', ['at', 'many', 'lean']);
		for (const many of [40, 117, 311, 701])
			for (let k = 0; k < 200; k++) {
				const at = { x: k * 0.00317, y: k * 0.071 };
				expect(combs(at, many, 0.9 / many).map(Math.abs)).toEqual([0, 0]);
				const [high, steep] = combs(at, many, 0);
				expect(Math.abs(high)).toBeLessThanOrEqual(0.5);
				// Its slope is the slope of its height, so relief and light belong together.
				const step = 1e-4 / many;
				const next = combs({ x: at.x + step, y: at.y }, many, 0)[0];
				if (Math.floor(at.x * many) === Math.floor((at.x + step) * many))
					expect(Math.abs((next - high) / step - steep)).toBeLessThan(many * 0.01);
			}
	});

	test('gives nothing a name that others who draw with it use as well', () => {
		const define = /^\s*(?:float|bool|int|void|vec[234]|mat[34]) (\w+)\([^;]*\{/gm;
		const own = new Set([...SKIN.matchAll(define)].map((m) => m[1]!));
		expect(own.has('strandAt')).toBe(true);
		expect([...SKIN.matchAll(define)].length).toBe(own.size);
		const folders = ['move/crew', 'play/boats/crew', 'stadium/crowd', 'stadium/match/look'];
		for (const folder of [...folders, 'wiesn/inside/life'])
			for (const name of readdirSync(here(`../engine/${folder}`)).filter((f) =>
				f.endsWith('.ts')
			)) {
				const text = readFileSync(here(`../engine/${folder}/${name}`), 'utf8');
				const twice = [...text.matchAll(define)].map((m) => m[1]!).filter((f) => own.has(f));
				expect([folder, name, twice]).toEqual([folder, name, []]);
			}
	});
});
