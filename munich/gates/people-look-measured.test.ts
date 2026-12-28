// People who pass for people, on the measured body: what people-look.test.ts asks of the grown one.
// Where that one knows by heart how high a chin or a hip is, this one reads it off the person.
import './folk/measured';
import { expect, test } from 'bun:test';
import type { Packed } from '../engine/people/library';
import { STUBS } from '../engine/people/look/strands.glsl';
import { form, HEADS, measuredHair } from '../engine/people/measured';
import { CUTS } from '../engine/people/measured/hair-cuts';
import { THIN } from '../engine/people/measured/hair-more';
import { FACE_MARK, MARKS, PAINT } from '../engine/people/models/paint';
import { type Look, ownPiece } from '../engine/people/wardrobe';
import {
	asksOfClothes,
	asksOfCrowds,
	asksOfFalls,
	asksOfWays,
	made,
	reach,
	shoeUnder
} from './folk/look';

asksOfCrowds();
asksOfClothes();
asksOfFalls();
asksOfWays();

const FACES = HEADS.map((_, i) => made(i ? `head-${i}` : 'head', 'closest'));
/** How far ahead a face reaches at a height; right in the middle a ray would miss both halves. */
const ahead = (m: Packed, x: number, y: number) => reach(m, y, 0, [x || 4e-4, 0]);
const steps = (from: number, to: number) =>
	Array.from({ length: Math.round((to - from) * 1000) + 1 }, (_, k) => from + k / 1000);

test('a face has a nose, brows, eye sockets, lips and a chin, and no two are the same', () => {
	const noses = FACES.map((m, i) => {
		const line = (from: number, to: number, x = 0) => steps(from, to).map((y) => ahead(m, x, y));
		const nose = Math.max(...line(1.598, 1.63));
		const tip = steps(1.598, 1.63).find((y) => ahead(m, 0, y) === nose)!;
		// The bridge between the eyes lies back, and the hollow of the eye under the bone of the brow.
		expect([i, nose - Math.min(...line(1.645, 1.67)) > 0.013]).toEqual([i, true]);
		const brow = Math.max(...line(1.668, 1.69, 0.0305));
		expect([i, brow - Math.min(...line(1.659, 1.672, 0.0305)) > 0.0015]).toEqual([i, true]);
		// Under the lower lip a face goes in before the chin comes out, and under the chin is the throat.
		const lip = Math.max(...line(1.565, 1.582));
		const chin = Math.max(...line(1.54, 1.552));
		const low = steps(1.545, 1.572).map((y) => {
			const straight = chin + ((lip - chin) * (y - 1.545)) / 0.027;
			return straight - ahead(m, 0, y);
		});
		expect([i, Math.max(...low) > 0.002]).toEqual([i, true]);
		expect([i, chin - ahead(m, 0, 1.512) > 0.01]).toEqual([i, true]);
		return nose - ahead(m, 0.04, tip);
	});
	expect(Math.min(...noses)).toBeGreaterThan(0.02);
	expect(noses.reduce((a, b) => a + b, 0) / noses.length).toBeGreaterThan(0.024);
	const rays = FACES.map((m) =>
		[1.55, 1.58, 1.604, 1.623, 1.64, 1.676].flatMap((y) =>
			[0.01, 0.6, 1.2].map((a) => reach(m, y, a, [0, 0]))
		)
	);
	for (const [i, own] of rays.entries())
		for (const other of rays.slice(0, i))
			expect(Math.max(...own.map((v, k) => Math.abs(v - other[k]!)))).toBeGreaterThan(0.0015);
});

test('shirts and jackets drop from the chest: no corset, no bell at the hip', () => {
	const wide = (m: Packed, y: number) =>
		[Math.PI / 2, Math.PI * 1.5].reduce((sum, a) => sum + reach(m, y, a, [0, 0.006]), 0);
	for (const [end, kind] of [
		['', 'man'],
		['-w', 'woman']
	] as const) {
		const { trunk } = form(kind);
		const body = (y: number) => 2 * trunk.reach(Math.PI / 2, y);
		for (const cut of ['shirt', 'jacket']) {
			const cloth = made(cut + end, 'closest');
			const [chest, waist, hip] = [1.29, 1.1, 0.9].map((y) => wide(cloth, y)) as [
				number,
				number,
				number
			];
			// It goes in at the waist by less than half of what the body under it does.
			const own = body(1.29) - body(1.1);
			expect([cut + end, chest - waist < own / 2]).toEqual([cut + end, true]);
			expect([cut + end, waist / chest > 0.95]).toEqual([cut + end, true]);
			// Women have hips here: cloth stands off what is worn under it, not off the chest.
			const over = (hip - wide(made(`trousers${end}`, 'closest'), 0.9)) / 2;
			expect([cut + end, over > 0, over < (cut === 'shirt' ? 0.016 : 0.03)]).toEqual([
				...[cut + end, true, true]
			]);
			expect([cut + end, hip / waist < 1.2]).toEqual([cut + end, true]);
		}
	}
});

test('the strap of a bag lies on a pullover as well, and never in it', () => {
	for (const woman of [false, true])
		for (const bag of ['satchel', 'backpack'])
			for (const fine of [true, 'closest'] as const) {
				const look = { pieces: ['shirt', bag], worn: 'knit', woman } as unknown as Look;
				const [knit, { data }] = [
					made(ownPiece(look, 'shirt'), fine),
					made(ownPiece(look, bag), fine)
				];
				const gaps: number[] = [];
				for (let i = 0; i < data.length; i += 24) {
					// Every corner of a triangle, and its middle, where it could sink in.
					const three = [0, 8, 16].map((k) => [...data.slice(i + k, i + k + 3)]);
					const middle = [0, 1, 2].map((k) => three.reduce((sum, p) => sum + p[k]! / 3, 0));
					const paint = Math.floor(data[i + 4]!);
					if (paint !== (bag === 'satchel' ? PAINT.bag : PAINT.black)) continue;
					for (const [x, y, z] of [...three, middle] as [number, number, number][])
						if (z < -0.05 && y > 1.12 && y < 1.36 && Math.abs(x) < 0.12)
							gaps.push(-z - ahead(knit, x, y));
				}
				const who = [woman, bag, fine];
				expect([...who, gaps.length > 12]).toEqual([...who, true]);
				expect([...who, Math.min(...gaps) > -0.001]).toEqual([...who, true]);
				expect([...who, Math.max(...gaps) < 0.045]).toEqual([...who, true]);
			}
});

test('hair falls to both sides of a face, never across an eye', () => {
	for (const name of Object.keys(CUTS))
		for (const fine of ['closest', true, false] as const) {
			const { corners } = measuredHair(name, fine);
			const hair = corners.filter((c) => c.paint === 1);
			if (!THIN[name]) expect(hair.length).toBeGreaterThan(0);
			let across = 0;
			for (let k = 0; k < hair.length; k += 3) {
				const three = hair.slice(k, k + 3).map(({ p }) => p);
				if (three.some((p) => p[2] > -0.06)) continue;
				// Nine places across each eye and three up it, between the lids.
				for (const side of [1, -1])
					for (let n = 0; n < 27; n++)
						if (
							isIn(three, side * (0.0205 + (n % 9) * 0.00275), 1.647 + Math.floor(n / 9) * 0.0045)
						)
							across++;
			}
			expect([name, fine, across]).toEqual([name, fine, 0]);
		}
});
/** Whether a triangle seen from the front lies over a place. */
function isIn(three: readonly (readonly number[])[], x: number, y: number): boolean {
	const turns = [0, 1, 2].map((k) => {
		const [a, b] = [three[k]!, three[(k + 1) % 3]!];
		return (b[0]! - a[0]!) * (y - a[1]!) - (b[1]! - a[1]!) * (x - a[0]!);
	});
	return turns.every((t) => t > 0) || turns.every((t) => t < 0);
}

test('trousers lie on the shoe and hair grows down before the ear', () => {
	for (const name of ['trousers', 'trousers-w'])
		for (const fine of [true, 'closest'] as const) {
			const { data } = made(name, fine);
			// The lowest point of the hem in front, looked for along the edges too, as a leg further off
			// has few corners, and how high the shoe is right under it.
			let hem = [0, 1, 0];
			const corner = (i: number) => [data[i]!, data[i + 1]!, data[i + 2]!];
			for (let i = 0; i < data.length; i += 8) {
				if (Math.floor(data[i + 4]!) !== 3) continue;
				const [a, b] = [corner(i), corner(i % 24 === 16 ? i - 16 : i + 8)];
				for (let t = 0; t < 1; t += 0.125) {
					const at = a.map((v, k) => v + (b[k]! - v) * t);
					const front = at[2]! < -0.02 && Math.abs(Math.abs(at[0]!) - 0.09) < 0.025;
					if (front && at[1]! < hem[1]!) hem = at;
				}
			}
			const gap = hem[1]! - shoeUnder(data, hem[0]!, hem[2]!);
			expect([name, fine, gap < 0.015, gap > -0.02]).toEqual([name, fine, true, true]);
		}
	// Tufts go down before the ear, and where they end the skin is painted with stubble: with men
	// below the top of the ear, with everybody else as a down.
	const tufts = measuredHair('crop', 'closest').corners.filter(
		({ p }) => Math.abs(p[0]) > 0.06 && p[2] < -0.008 && p[2] > -0.045
	);
	const burn = Math.min(...tufts.map(({ p }) => p[1]));
	const top = Math.max(...FACES.flatMap(earsOf));
	expect(burn).toBeLessThan(STUBS.others + 0.012);
	expect(Math.max(...STUBS.man)).toBeLessThan(top);
	expect((STUBS.man[0] + STUBS.man[1]) / 2).toBeLessThan(1.65);
	expect(Math.min(...STUBS.man)).toBeGreaterThan(top - 0.03);
});
/** How high each corner of an ear is. */
const earsOf = ({ data }: Packed): number[] => {
	const out: number[] = [];
	for (let i = 0; i < data.length; i += 8) {
		const code = Math.round((data[i + 4]! % 1) * MARKS);
		if (data[i + 4]! < 1 && code & FACE_MARK.ear) out.push(data[i + 1]!);
	}
	return out;
};
