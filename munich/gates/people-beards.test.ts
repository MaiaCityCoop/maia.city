// Beards, hats and thin hair of the measured body by the ruler: beards grow out of a man's own skin
// and nowhere else, hats sit on every head without cutting into it, and everybody wears what suits
// their years.
import './folk/grown';
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { someone } from '../engine/people/crowd';
import { groundCover } from '../engine/people/look/ground.glsl';
import { givePeople, showBody } from '../engine/people/measured';
import { beardFrom } from '../engine/people/measured/beard';
import {
	BEARD_FROM,
	BEARDS,
	beardAt,
	beardOf,
	beardPiece,
	GROWN
} from '../engine/people/measured/beard-field';
import { read, skinOf } from '../engine/people/measured/file';
import { STRAND } from '../engine/people/measured/hair-grow';
import { EXTRA, THIN } from '../engine/people/measured/hair-more';
import { left, thinHairOf } from '../engine/people/measured/hair-old';
import { HEART, settle, skullOf } from '../engine/people/measured/hair-scalp';
import { HAT_STYLES, type HatKind, measuredHatOf } from '../engine/people/measured/hats';
import { HEADS } from '../engine/people/measured/who';
import { hairFor, thinOf } from '../engine/people/measured/who-hair';
import { type Fine, MARKS } from '../engine/people/models/paint';
import type { V3 } from '../engine/people/models/shape';
import { stylesOf } from '../engine/people/models/styles';
import { GLOVES, People, THINNED, WOMANS } from '../engine/people/table';
import { lookOf } from '../engine/people/wardrobe';

const plain = gunzipSync(readFileSync(new URL('../assets/people.bin', import.meta.url).pathname));
const file = read(
	plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer
);
const skull = skullOf(file);
const men = HEADS.filter((h) => h.kind.startsWith('man'));
const GRADES: readonly Fine[] = ['closest', true, false];
const HATS = (Object.keys(HAT_STYLES) as HatKind[]).flatMap((kind) =>
	Array.from({ length: HAT_STYLES[kind] }, (_, style) => [kind, style] as const)
);
const wayTo = ([x, y, z]: V3): V3 => {
	const d: V3 = [x - HEART[0], y - HEART[1], z - HEART[2]];
	const long = Math.hypot(...d);
	return [d[0] / long, d[1] / long, d[2] / long];
};
/** Metres a point lies outside the skull, seen from its heart. */
const clear = (p: V3) => {
	const [far, skin] = [p, skull.over(wayTo(p))].map((q) =>
		Math.hypot(...q.map((v, k) => v - HEART[k]!))
	) as [number, number];
	return far - skin;
};

describe('beards', () => {
	test('grow on jaw, chin and lip, and nowhere on forehead, nose or nape', () => {
		const much = (x: number, y: number, z: number) => Math.max(...Object.values(beardAt(x, y, z)));
		expect(much(0, 1.54, -0.09)).toBeGreaterThan(0.9);
		expect(much(0.06, 1.58, -0.03)).toBeGreaterThan(0.6);
		expect(much(0.012, 1.594, -0.095)).toBeGreaterThan(0.6);
		for (const [x, y, z] of [
			...[[0, 1.7, -0.08] as const, [0, 1.625, -0.1] as const],
			...[[0.045, 1.63, -0.06] as const, [0, 1.594, 0.1] as const, [0, 1.55, 0.09] as const]
		])
			expect(much(x, y, z)).toBe(0);
	});

	test('stand out of the skin of the man who wears them', () => {
		for (const { kind, shares } of [men[0]!, men.at(-1)!]) {
			const head = settle(file, skinOf(file, 'head', kind, shares, 'closest'));
			// The lower half of the face is where they grow.
			const points: V3[] = [];
			for (let i = 0; i < head.points.length; i += 3) {
				const [x, y, z] = [head.points[i]!, head.points[i + 1]!, head.points[i + 2]!];
				if (y > 1.48 && y < 1.67 && z < 0.04) points.push([x, y, z]);
			}
			for (const grown of GROWN) {
				const hair = beardFrom(file, { kind, shares }, grown, 'closest');
				expect(hair.corners.length).toBeGreaterThan(300);
				let off = 0;
				for (let i = 0; i < hair.corners.length; i += 7) {
					const [x, y, z] = hair.corners[i]!.p;
					let near = 9;
					for (const [a, b, c] of points) near = Math.min(near, Math.hypot(x - a, y - b, z - c));
					off = Math.max(off, near);
				}
				// A long one hangs a few centimetres below the chin, no other does.
				expect([grown, off < (grown === 'long' ? 0.06 : 0.03)]).toEqual([grown, true]);
			}
		}
	});

	test('are as frequent as in the street, and chosen by the number of the face', () => {
		const share = (kind: (typeof BEARDS)[number]) =>
			Array.from({ length: 4000 }, (_, i) => beardOf(i / 4000)).filter((k) => k === kind).length /
			4000;
		expect(share('none') + share('shadow')).toBeGreaterThan(0.35);
		expect(share('long')).toBeLessThan(0.12);
		expect(BEARD_FROM.length).toBe(BEARDS.length);
		for (let i = 0; i < 200; i++)
			expect(beardPiece(3, i / 200) !== null).toBe(
				(GROWN as readonly string[]).includes(beardOf(i / 200))
			);
	});
});

describe('hats', () => {
	test('sit on the head and never in it, at every distance', () => {
		for (const [kind, style] of HATS)
			for (const fine of GRADES) {
				const cloth = measuredHatOf(file, kind, fine, style).corners.filter(
					(c) => c.paint !== 1 && c.p[1] > 1.69
				);
				expect(cloth.length).toBeGreaterThan(60);
				const deepest = Math.min(...cloth.map((c) => clear(c.p)));
				expect([kind, style, fine, deepest > -0.0015]).toEqual([kind, style, fine, true]);
			}
	});

	test('cost what their distance allows', () => {
		for (const [kind, style] of HATS)
			for (const [i, fine] of GRADES.entries())
				expect([
					...[kind, style, fine],
					measuredHatOf(file, kind, fine, style).corners.length / 3 <= [3500, 900, 200][i]!
				]).toEqual([kind, style, fine, true]);
	});
});

describe('thin hair', () => {
	test('leaves the crown bare and keeps the wreath', () => {
		const at = (name: string, p: V3) => {
			const way = wayTo(p);
			return left(THIN[name]!, skull.field(way), skull.over(way));
		};
		for (const name of ['wreath', 'receding', 'shaved'])
			expect([name, at(name, [0, 1.76, 0.05]) < 0]).toEqual([name, true]);
		expect(at('shorn', [0, 1.76, 0.05])).toBeGreaterThan(0);
		for (const name of Object.keys(THIN))
			expect([name, at(name, [0, 1.66, 0.1]) > 0]).toEqual([name, true]);
	});

	test('has no tuft where none grows', () => {
		for (const thin of Object.values(THIN))
			for (const c of thinHairOf(file, thin, 'closest').corners) {
				// A card begins where it is told 0. The closed ground is a net over all of the head, and
				// where it is told 0 its shader draws nothing: only what it does draw is asked here.
				const isGround = Math.floor(Math.round(c.mark! * MARKS) / STRAND.under) % 2 === 1;
				if (isGround ? groundCover(c.told![1], 1) < 0.12 : c.told![1] !== 0) continue;
				const way = wayTo(c.p);
				expect(left(thin, skull.field(way), skull.over(way))).toBeGreaterThan(-0.008);
				expect(Math.round((c.mark ?? 0) * MARKS)).toBeLessThan(STRAND.id * 490);
			}
	});
});

describe('the closed ground under the cards', () => {
	test('draws not one strand where no hair grows, and is closed where all of it does', () => {
		for (const strand of [0, 0.5, 1]) {
			expect(groundCover(0, strand)).toBe(0);
			expect(groundCover(1, strand)).toBe(1);
		}
	});
});

describe('who wears which hair', () => {
	const all = (who: Parameters<typeof hairFor>[1], kind: Parameters<typeof hairFor>[0] = 'short') =>
		Array.from({ length: 400 }, (_, i) =>
			hairFor(kind, who, (i % 20) / 20, Math.floor(i / 20) / 20)
		);
	const names = [...stylesOf('short'), ...EXTRA.short!];
	const adult = { child: false, dark: false };

	test('fits their years: no bald children, few bald young men, many old ones', () => {
		const bald = (age: number, child = false) =>
			all({ ...adult, woman: false, age, child }).filter((h) =>
				['wreath', 'receding', 'shaved'].includes(names[h.style]!)
			).length / 400;
		expect(bald(0.2, true)).toBe(0);
		expect(bald(0.2)).toBe(0);
		expect(bald(0.6)).toBeGreaterThan(0.1);
		expect(bald(0.95)).toBeGreaterThan(0.4);
	});

	test('the skin of a head is told of thin hair by the style somebody wears', () => {
		for (const h of all({ ...adult, woman: false, age: 0.9 }))
			expect(h.thin).toBe(h.hair === 'short' ? thinOf(h.style) : 0);
		expect(all({ ...adult, woman: true, age: 0.3 }).every((h) => h.thin === 0)).toBe(true);
	});

	test('long hair under a knitted hat is a womans', () => {
		expect(all({ ...adult, woman: false, age: 0.3 }, 'beanie').every((h) => h.style < 2)).toBe(
			true
		);
		expect(all({ ...adult, woman: true, age: 0.3 }, 'beanie').every((h) => h.style > 1)).toBe(true);
	});

	test('a bald head reaches the table beside all other flags, and only with the measured body', () => {
		const flags = (seed: number) => {
			const person = someone(seed, {});
			const look = lookOf(person, 'winter');
			const table = new People([person], { at: [], loops: [] }, () => 0);
			table.dress(0, look, 7, 3);
			// The last number of the last of a person's six rows.
			return { look, w: table.rows[23]! };
		};
		const seeds = Array.from({ length: 300 }, (_, i) => i * 13 + 5);
		showBody('measured');
		givePeople(
			plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer
		);
		try {
			let bald = 0;
			for (const seed of seeds) {
				const { look, w } = flags(seed);
				if (!look.thin) continue;
				bald++;
				expect(Math.floor(w / THINNED) % 8).toBe(look.thin);
				expect(Math.floor(w / GLOVES) % 2).toBe(look.gloves ? 1 : 0);
				expect(Math.floor(w / WOMANS) % 2).toBe(look.woman ? 1 : 0);
				expect(w % 64).toBe(7);
			}
			expect(bald).toBeGreaterThan(3);
		} finally {
			givePeople(null);
			showBody('grown');
		}
		for (const seed of seeds.slice(0, 80)) expect(flags(seed).look.thin).toBeUndefined();
	});
});
