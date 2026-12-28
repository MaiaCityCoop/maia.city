// What spectators have with them, sewn and turned by code: a scarf round the neck and one drawn
// between two hands, a cup of beer, a phone, a yellow vest, a drum, a big flag on its pole.
import { isMeasured } from '../../people/measured';
import { beanieOfStands, legsOfStands, pufferOfStands } from '../../people/measured/stands';
import { type Library, type Packed, pack } from '../../people/library';
import { made } from '../../people/made';
import { type Fine, PAINT, trunkOf } from '../../people/models/body';
import { oval, type Ring, Shape, type V3 } from '../../people/models/shape';
import { smallTrunk } from '../../people/models/small';
import { B } from '../../people/motion/bones';
import { MODELS } from '../../people/pieces';
import { type Look, Wardrobe } from '../../people/wardrobe';
import { PAINTS } from './fan.glsl';
import { calmHair } from './hair';
import { armsWithHands } from './hand';

/** Share of the way along a scarf or across a flag, as a mark that travels with the paint. */
const along = (u: number) => 0.02 + 0.46 * u;

/** Once round the neck, both ends hanging down the chest. */
function neckScarf(fine: boolean): Shape {
	const s = new Shape().with(PAINTS.scarf, [B.chest, 0, 0]);
	const sides = fine ? 14 : 7;
	const loop = (y: number, wide: number, deep: number, z: number): Ring => ({
		points: oval([0, y, z], wide, deep, sides, 2.1),
		marks: Array.from({ length: sides }, (_, i) => along(i / sides))
	});
	s.loft([
		loop(1.45, 0.1, 0.09, 0.015),
		loop(1.468, 0.128, 0.112, 0.016),
		loop(1.512, 0.12, 0.104, 0.018),
		loop(1.545, 0.088, 0.078, 0.02)
	]);
	const rows = fine ? 6 : 2;
	for (const [x, low] of [
		[-0.064, 1.03],
		[0.056, 1.12]
	] as const) {
		const ring = (t: number): Ring => {
			const y = 1.44 + (low - 1.44) * t;
			const z = -0.108 - 0.034 * Math.sin(Math.min(t * 1.5, 1) * Math.PI * 0.5);
			const w = 0.03 + 0.01 * t;
			const points: V3[] = [
				[x + w, y, z + 0.012],
				[x + w * 0.9, y, z - 0.012],
				[x - w * 0.9, y, z - 0.014],
				[x - w, y, z + 0.01]
			];
			return { points, marks: points.map(() => along(0.5 + t * 0.5)) };
		};
		s.loft(Array.from({ length: rows + 1 }, (_, i) => ring(1 - i / rows)));
	}
	return s;
}
/** The same for somebody ten metres off, in a single chunk of the library. */
function smallScarf(): Shape {
	const s = new Shape().with(PAINTS.scarf, [B.chest, 0, 0]);
	const loop = (y: number, wide: number, deep: number): Ring => ({
		points: oval([0, y, 0.016], wide, deep, 5, 2),
		marks: [0, 1, 2, 3, 4].map((i) => along(i / 5))
	});
	s.loft([loop(1.45, 0.112, 0.1), loop(1.49, 0.136, 0.122), loop(1.545, 0.09, 0.08)]);
	for (const [x, low] of [
		[-0.064, 1.03],
		[0.056, 1.12]
	] as const) {
		const from = s.corners.length;
		const at = (dx: number, y: number, z: number): V3 => [x + dx, y, z];
		s.quad(
			at(0.04, low, -0.145),
			at(-0.04, low, -0.145),
			at(-0.04, 1.48, -0.1),
			at(0.04, 1.48, -0.1)
		);
		for (const c of s.corners.slice(from)) c.mark = along(0.5 + (1.48 - c.p[1]));
	}
	return s;
}
/** 1.35 m of knitted cloth from hand to hand; it hangs through a little. */
function heldScarf(fine: boolean): Shape {
	const s = new Shape().with(PAINTS.scarf, [B.held, 0, 0]);
	const n = fine ? 12 : 4;
	const at = (i: number, low: boolean, back: number): V3 => {
		const u = i / n;
		const x = (u - 0.5) * 1.42;
		const sag = 0.07 * (1 - (2 * u - 1) ** 2);
		const fold = 0.014 * Math.sin(u * 19);
		// The upper hem lies in the fingers, so that no open hand stands over it.
		return [x, (low ? -0.125 : 0.08) - sag, fold * (low ? 1.6 : 0.4) + back];
	};
	for (const back of [0.004, -0.004])
		for (let i = 0; i < n; i++) {
			const four: [V3, V3, V3, V3] = [
				at(i, true, back),
				at(i + 1, true, back),
				at(i + 1, false, back),
				at(i, false, back)
			];
			if (back < 0) four.reverse();
			const from = s.corners.length;
			s.quad(...four);
			for (const c of s.corners.slice(from)) c.mark = along(c.p[0] / 1.42 + 0.5);
		}
	return s;
}
const smallCup = (): Shape =>
	new Shape()
		.with(PAINTS.cup, [B.handR, 0, 0])
		.marked(0.3)
		.box([0.17, 0.775, -0.035], [0.066, 0.066, 0.135]);
/** Half a litre in a clear cup; the hand holds it from the side. */
function cup(fine: boolean): Shape {
	const s = new Shape().with(PAINTS.cup, [B.handR, 0, 0]);
	const sides = fine ? 14 : 5;
	// The hand bone hangs down, the forearm lies level when one holds a cup: up is ahead of the palm.
	const at = (h: number, r: number): Ring => ({
		points: Array.from({ length: sides }, (_, i): V3 => {
			const a = (i / sides) * Math.PI * 2;
			return [0.17 + Math.cos(a) * r, 0.775 + Math.sin(a) * r, 0.035 - h];
		}),
		marks: Array.from({ length: sides }, () => along(h / 0.135))
	});
	return s.loft([
		at(0, 0.001),
		at(0.001, 0.03),
		at(0.118, 0.041),
		at(0.135, 0.043),
		at(0.128, 0.001)
	]);
}
function phone(): Shape {
	// As far into the fingers as the phones of the street (people/models/carry.ts).
	const [x, y, z] = isMeasured() ? [0.166, 0.757, -0.041] : [0.186, 0.745, -0.052];
	return new Shape()
		.with(PAINTS.phone, [B.handR, 0, 0])
		.marked(0.1)
		.box([x, y, z], [0.074, 0.15, 0.009])
		.marked(0.4)
		.box([x, y, z - 0.0065], [0.066, 0.14, 0.006]);
}
/** A drum of 45 cm that hangs before the belly on a strap. */
function drum(fine: boolean): Shape {
	const s = new Shape().with(PAINTS.drum, [B.hips, 0, 0]);
	const sides = fine ? 20 : 8;
	const ring = (y: number, r: number): Ring => ({
		points: oval([0, y, -0.42], r, r, sides, 2),
		marks: Array.from({ length: sides }, () => along((y - 0.72) / 0.34))
	});
	return s.loft([ring(0.72, 0.24), ring(1.05, 0.24), ring(1.06, 0.225), ring(1.055, 0.001)]);
}
/** The pole goes through both fists; its own nought is the lower one. */
function pole(): Shape {
	return new Shape().with(PAINT.white, [B.held, 0, 0]).tube(
		[
			[0, -0.4, 0],
			[0, 3.9, 0]
		],
		0.017,
		5
	);
}
export const FLAG = { long: 2.6, high: 1.8 } as const;
function flag(fine: boolean): Shape {
	const s = new Shape().with(PAINTS.flag, [B.held, 0, 0]);
	const [nx, ny] = fine ? [14, 5] : [8, 2];
	const at = (i: number, j: number): V3 => [(i / nx) * FLAG.long, 2.08 + (j / ny) * FLAG.high, 0];
	for (let i = 0; i < nx; i++)
		for (let j = 0; j < ny; j++) {
			const from = s.corners.length;
			s.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
			for (const c of s.corners.slice(from)) c.mark = along((c.p[1] - 2.08) / FLAG.high);
		}
	return s;
}
const vest = (s: Shape): Shape => {
	for (const c of s.corners)
		if (c.paint === PAINT.top || c.paint === PAINT.open) c.paint = PAINTS.vest;
	return s;
};

type Make = { make: (fine: boolean) => Shape; small?: () => Shape };
const NEW: Record<string, Make> = {
	'scarf-neck': { make: neckScarf, small: smallScarf },
	'scarf-held': { make: heldScarf },
	cup: { make: cup, small: smallCup },
	mobile: { make: phone },
	drum: { make: drum },
	pole: { make: pole },
	flag: { make: flag },
	vest: { make: (f: Fine) => vest(trunkOf('jacket', f)), small: () => vest(smallTrunk('jacket')) }
};
type Three = readonly [Packed, Packed, Packed];
const kept = new Map<string, Three>();
/** What is moulded once and lies on the shelf for good: fine, plain and small. */
function three(name: string, make: () => Three): Three {
	const known = kept.get(name) ?? make();
	kept.set(name, known);
	return known;
}
const sewn = (name: string): Three =>
	three(name, () => {
		const { make, small = () => make(false) } = NEW[name]!;
		const own = (grade: string, of: () => Shape) => made(`fan ${name} ${grade}`, () => pack(of()));
		return [own('true', () => make(true)), own('false', () => make(false)), own('small', small)];
	});
/** What replaces a city's thing far off: made once, or every new crowd would lay its own on the shelf. */
const flat = new Map<string, Packed>();
const SLEEVES = ['long', 'thick', 'short', 'long-w', 'thick-w', 'short-w', 'none'] as const;
/** The city's sleeves with hands that hold up when thousands raise them. */
const sleeves = (name: (typeof SLEEVES)[number]): Three =>
	three(name, () => {
		const [cut, woman] = name.split('-') as ['long' | 'thick' | 'short' | 'none', string?];
		const sex = woman || cut === 'none' ? 'woman' : 'man';
		const make = (grade: 'fine' | 'plain' | 'small') =>
			made(`fan ${name} ${grade}`, () => pack(armsWithHands(cut, sex, grade)));
		return [make('fine'), make('plain'), make('small')];
	});
/** Moulds all of it, a thing at a time, for whoever opens the chest beside a running picture. */
export function* mouldFans(): Generator<void> {
	for (const name of Object.keys(NEW)) {
		sewn(name);
		yield;
	}
	for (const name of SLEEVES) {
		sleeves(name);
		yield;
	}
	for (const _ of calmHair()) yield;
}

/** The city's chest of clothes with the stadium's own things in it. */
export class FanWardrobe extends Wardrobe {
	private readonly own = new Map<string, number>();
	constructor(library: Library) {
		super(library);
		for (const name of Object.keys(NEW)) {
			const [fine, plain, far] = sewn(name);
			this.own.set(name, library.add(fine));
			library.add(plain);
			library.add(far);
		}
		for (const name of SLEEVES) this.hands(library, name);
		if (isMeasured()) this.packed(library);
		const closest = this.closest();
		for (const [name, near, fine] of calmHair()) {
			const id = super.id(name);
			library.pieces[closest[id]!] = library.pieces[library.add(near)]!;
			library.pieces[id] = library.pieces[library.add(fine)]!;
		}
	}
	private hands(library: Library, name: (typeof SLEEVES)[number]): void {
		const id = super.id(name);
		sleeves(name).forEach((model, k) => {
			library.pieces[id + k] = library.pieces[library.add(model)]!;
		});
	}
	/** Far off, whoever stands packed together wears one chunk a thing. */
	private packed(library: Library): void {
		const swap = (name: string, make: () => Shape) => {
			const model = flat.get(name) ?? made(`fan ${name} stood`, () => pack(make()));
			flat.set(name, model);
			library.pieces[super.id(name) + 2] = library.pieces[library.add(model)]!;
		};
		for (const { name } of MODELS) {
			const wear = /^(trousers|tights)(-|$)/.exec(name)?.[1] as 'trousers' | 'tights' | undefined;
			if (wear) swap(name, () => legsOfStands(wear));
			else if (/^hair-beanie/.test(name)) swap(name, beanieOfStands);
			else if (/^puffer/.test(name))
				swap(name, () => pufferOfStands(name.endsWith('-w') ? 'woman' : 'man'));
		}
	}
	override id(name: string): number {
		return this.own?.get(name) ?? super.id(name);
	}
	override worn(look: Look, name: string): number {
		return this.own.get(name) ?? super.worn(look, name);
	}
}
