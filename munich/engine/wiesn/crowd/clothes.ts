// What people put on for the fair: the dirndl with its white blouse and an apron, short leather
// breeches with braces over a checked shirt, knitted socks, and the hat with a tuft. Cut from the
// city's own clothes: which patch of cloth is which colour is told anew, and little is added.
import { type Library, type Packed, pack } from '../../people/library';
import { made } from '../../people/made';
import { armsOf, type Fine, legsOf, PAINT, trunkOf } from '../../people/models/body';
import { hairOf } from '../../people/models/head';
import type { Shape, V3 } from '../../people/models/shape';
import { smallArms, smallLegs, smallTrunk } from '../../people/models/small';
import { B } from '../../people/motion/bones';
import { type Look, Wardrobe } from '../../people/wardrobe';
import { TRACHT } from './tracht.glsl';

/** Paints every triangle anew by where its middle is; `n` counts them. */
function repaint(s: Shape, rule: (at: V3, paint: number, n: number) => number): Shape {
	const { corners } = s;
	for (let i = 0; i + 2 < corners.length; i += 3) {
		const [a, b, c] = [corners[i]!, corners[i + 1]!, corners[i + 2]!];
		const mid = [0, 1, 2].map((k) => (a.p[k]! + b.p[k]! + c.p[k]!) / 3) as unknown as V3;
		const paint = rule(mid, a.paint, i / 3);
		a.paint = b.paint = c.paint = paint;
	}
	return s;
}

/** A dark bodice over a white blouse, a coloured skirt, the apron before it. North is ahead. */
function dirndl(at: V3, paint: number): number {
	if (paint !== PAINT.top) return paint;
	const [x, y, z] = at;
	const ahead = z < 0;
	const neck = ahead ? 1.345 + 1.1 * Math.max(Math.abs(x) - 0.05, 0) : 1.44;
	if (y > neck && ahead && Math.abs(x) < 0.075) return PAINT.skin;
	if (y > neck || (y > 1.33 && Math.abs(x) > 0.135)) return PAINT.shirt;
	if (y > 1.05) return PAINT.top;
	return ahead && Math.abs(x) < 0.09 + (1.05 - y) * 0.17 ? PAINT.accent : PAINT.bottom;
}
/** Braces of leather with a bar across the chest; between them a checked shirt. */
const braces =
	(across: number) =>
	(at: V3, paint: number, n: number): number => {
		if (paint !== PAINT.top) return paint;
		const [x, y, z] = at;
		const off = Math.abs(x);
		if (y > 0.98 && off > 0.062 && off < 0.118) return PAINT.bottom;
		if (z < 0 && y > 1.2 && y < 1.265 && off < 0.09) return PAINT.bottom;
		const quad = Math.floor(n / 2);
		return ((quad % across) + Math.floor(quad / across)) % 2 ? PAINT.shirt : PAINT.top;
	};
const sleeves = (_: V3, paint: number, n: number) =>
	paint === PAINT.top && Math.floor(n / 2) % 2 ? PAINT.shirt : paint;
/** Knitted socks from the shoe to under the knee. */
export const socks = ([, y]: V3, paint: number) =>
	paint !== PAINT.skin ? paint : y > 0.6 ? PAINT.bottom : y < 0.43 && y > 0.08 ? PAINT.bag : paint;
/** Legs that show skin only below the thigh: breeches leave no hip bare, however one sits. */
export const covered = (legs: Shape): Shape =>
	repaint(legs, ([, y], paint) => (paint === PAINT.skin && y > 0.6 ? PAINT.bottom : paint));
const blouse = (_: V3, paint: number) => (paint === PAINT.top ? PAINT.shirt : paint);

/** A felt hat with a narrow brim, a cord and a tuft of chamois hair. */
function hat(fine: Fine): Shape {
	const s = hairOf('short', fine === 'closest' ? true : fine);
	const sides = fine ? 14 : 7;
	const hold = [B.head, 0, 0] as const;
	s.with(PAINT.accent, hold).turned(
		[0, 1.7, 0.008],
		[
			[0.135, 0.004],
			[0.142, 0.012],
			[0.098, 0.022],
			[0.1, 0.05],
			[0.09, 0.115],
			[0.05, 0.135],
			[0.001, 0.13]
		],
		sides
	);
	s.with(PAINT.black, hold).turned(
		[0, 1.7, 0.008],
		[
			[0.1015, 0.024],
			[0.1025, 0.045]
		],
		sides
	);
	if (fine)
		s.with(PAINT.hair, hold).tube(
			[
				[0.099, 1.735, 0.045],
				[0.106, 1.8, 0.068],
				[0.108, 1.845, 0.088]
			],
			[0.003, 0.007, 0.004],
			5
		);
	return s;
}

/** The city cuts its cloth with a ledge over the shoulder blades, which a crowd seen from behind
 * shows on every back: here a back goes up to the nape in one line. */
export function evenBack(s: Shape): Shape {
	const deep = new Map<number, number>();
	const at = (y: number) => Math.round(y * 50);
	for (const { p } of s.corners)
		if (Math.abs(p[0]) < 0.05) deep.set(at(p[1]), Math.max(deep.get(at(p[1])) ?? 0, p[2]));
	const [low, top] = [1.28, 1.45];
	const [from, to] = [deep.get(at(low)) ?? 0.155, 0.096];
	const done = new Set<V3>();
	for (const c of s.corners) {
		const [x, y, z] = c.p;
		const is = deep.get(at(y));
		if (done.has(c.p) || z < 0.02 || y <= low || y >= top || !is) continue;
		const t = (y - low) / (top - low);
		const line = from + (to - from) * t ** 1.5;
		const near = Math.min(Math.max((0.165 - Math.abs(x)) / 0.05, 0), 1);
		c.p = [x, y, z * (1 + near * Math.max(line / is - 1, 0))];
		done.add(c.p);
	}
	return s;
}

/** Leaves the cloth whole but marks it, for the shader that sews it (tracht.glsl.ts). */
const marked = (s: Shape, from: number, to: number): Shape =>
	repaint(s, (_, paint) => (paint === from ? to : paint));

type Make = { make: (fine: Fine) => Shape; small: () => Shape };
const NEW: Record<string, Make> = {
	dirndl: {
		make: (f) => marked(evenBack(trunkOf('midi', f, 'woman')), PAINT.top, TRACHT.dirndl),
		small: () => marked(smallTrunk('midi'), PAINT.top, TRACHT.dirndl)
	},
	blouse: {
		make: (f) => repaint(armsOf('short', f, 'woman'), blouse),
		small: () => repaint(smallArms('short'), blouse)
	},
	braces: {
		make: (f) => marked(evenBack(trunkOf('shirt', f)), PAINT.top, TRACHT.shirt),
		small: () => marked(smallTrunk('shirt'), PAINT.top, TRACHT.shirt)
	},
	checked: {
		make: (f) => marked(armsOf('long', f), PAINT.top, TRACHT.sleeve),
		small: () => marked(smallArms('long'), PAINT.top, TRACHT.sleeve)
	},
	rolled: {
		make: (f) => marked(armsOf('short', f), PAINT.top, TRACHT.sleeve),
		small: () => marked(smallArms('short'), PAINT.top, TRACHT.sleeve)
	},
	breeches: {
		make: (f) => marked(legsOf('shorts', f), PAINT.skin, TRACHT.leg),
		small: () => marked(smallLegs('shorts'), PAINT.skin, TRACHT.leg)
	},
	hat: { make: hat, small: () => hat(false) }
};
/** The same for the small pictures of the distance, which know no shader but only paint. */
const FAR: Record<string, () => Shape> = {
	dirndl: () => repaint(trunkOf('midi', false, 'woman'), dirndl),
	blouse: () => repaint(armsOf('short', false, 'woman'), blouse),
	braces: () => repaint(trunkOf('shirt', false), braces(12)),
	rolled: () => repaint(armsOf('short', false), sleeves),
	breeches: () => repaint(legsOf('shorts', false), socks)
};

const afar = new Map<string, Packed>();
function seenFar(name: string): Packed {
	const done = afar.get(name) ?? made(`fair ${name} far`, () => pack(FAR[name]!()));
	afar.set(name, done);
	return done;
}

type Sewn = { fine: Packed; plain: Packed; small: Packed; closest: Packed };
const kept = new Map<string, Sewn>();
function sew(name: string): Sewn {
	const { make, small } = NEW[name]!;
	const own = (fine: Fine) => made(`fair ${name} ${fine}`, () => pack(make(fine)));
	const done = kept.get(name) ?? {
		...{ fine: own(true), plain: own(false), closest: own('closest') },
		small: made(`fair ${name} small`, () => pack(small()))
	};
	kept.set(name, done);
	return done;
}
/** Makes the clothes one after the other, for whoever has no time to wait for all of them. */
export function* sewn(): Generator<void> {
	for (const name of Object.keys(NEW)) {
		sew(name);
		yield;
	}
	for (const name of Object.keys(FAR)) seenFar(name);
	yield;
}

export class FairWardrobe extends Wardrobe {
	private readonly own = new Map<string, number>();
	private readonly touch = new Map<number, number>();
	private readonly far = new Map<string, number>();
	private sat = '';
	/** While the pictures for the distance are taken, dress and shorts are the fair's. */
	posing = false;

	constructor(library: Library) {
		super(library);
		for (const name of Object.keys(NEW)) {
			const { fine, plain, small, closest } = sew(name);
			const id = library.add(fine);
			library.add(plain);
			library.add(small);
			this.own.set(name, id);
			this.touch.set(id, library.add(closest));
		}
		for (const name of Object.keys(FAR)) {
			const shape = seenFar(name);
			this.far.set(name, library.add(shape));
			// A picture may ask for any of the three; all are the same here.
			library.add(shape);
			library.add(shape);
		}
	}

	override id(name: string): number {
		const as = this.posing ? this.posed(name) : name;
		return (this.posing ? this.far.get(as) : this.own?.get(as)) ?? super.id(as);
	}
	private posed(name: string): string {
		const before = this.sat;
		// The picture after the padded jacket's is of a plain shirt over long trousers: it stays.
		if (name === 'puffer') this.sat = 'plain';
		if (before === 'plain' && name !== 'shorts') return name;
		if (name === 'dress' || name === 'shorts' || name === 'shirt') this.sat = name;
		if (name === 'dress') return 'dirndl';
		if (name === 'shirt') return 'braces';
		if (name === 'shorts') return 'breeches';
		return name === 'short' ? (before === 'dress' ? 'blouse' : 'rolled') : name;
	}
	override worn(look: Look, name: string): number {
		return this.own.get(name) ?? super.worn(look, name);
	}
	override closest(): Uint16Array {
		const out = super.closest();
		for (const [fine, near] of this.touch) out[fine] = near;
		return out;
	}
	override small(): Uint8Array {
		const out = super.small();
		for (const id of this.own.values()) out[id] = 1;
		return out;
	}
}
