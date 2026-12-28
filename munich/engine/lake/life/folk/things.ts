// Small things in hands at the lake: a book, a bag of old bread, a stick, a dog's lead. Made with
// the shapes of munich/engine/people and added to its library.
import type { Library } from '../../../people/library';
import { shelved } from '../../../people/shelved';
import { PAINT } from '../../../people/models/body';
import { Shape, type V3 } from '../../../people/models/shape';
import { B, moved, type Pose, solve } from '../../../people/motion/bones';
import { Wardrobe } from '../../../people/wardrobe';
import { lapBag } from '../../../move/crew/bag';
import { read } from './moves';

/** Where a hand is on the standing body. */
const PALM = { L: [-0.186, 0.8, -0.03], R: [0.186, 0.8, -0.03] } as const;

/** A point between both hands of a pose, as the standing chest sees it. */
function between(pose: Pose): V3 {
	const bones = solve(pose);
	const back = bones[B.chest]!.clone().invert();
	const l = moved(bones[B.handL]!, PALM.L).applyMatrix4(back);
	const r = moved(bones[B.handR]!, PALM.R).applyMatrix4(back);
	return [(l.x + r.x) / 2, (l.y + r.y) / 2, (l.z + r.z) / 2];
}

function book(): Shape {
	const [x, y, z] = between(read(0));
	const s = new Shape();
	const rise = 0.55;
	for (const [paint, size, off] of [
		[PAINT.accent, 0.112, 0],
		[PAINT.white, 0.104, 0.008]
	] as const)
		for (const side of [-1, 1]) {
			const up = (v: number): V3 => [0, v * Math.sin(rise) + off, -v * Math.cos(rise)];
			const page = (u: number, v: number): V3 => {
				const p = up(v);
				return [x + side * u, y + 0.02 + p[1] + u * 0.22, z + p[2]];
			};
			s.with(paint, [B.chest, 0, 0]);
			const [a, b, c, d] = [page(0, -0.085), page(size, -0.085), page(size, 0.085), page(0, 0.085)];
			// Seen from above and from below.
			if (side > 0) s.quad(a, b, c, d).quad(d, c, b, a);
			else s.quad(d, c, b, a).quad(a, b, c, d);
		}
	return s;
}

/** A paper bag in the left hand. */
const bread = (): Shape =>
	new Shape().with(PAINT.accent, [B.handL, 0, 0]).box([-0.2, 0.72, -0.03], [0.11, 0.19, 0.075]);

const stick = (): Shape =>
	new Shape().with(PAINT.hair, [B.handR, 0, 0]).tube(
		[
			[0.186, 0.9, -0.02],
			[0.19, 0.62, -0.05],
			[0.2, 0.33, -0.12]
		],
		[0.007, 0.006, 0.003],
		4
	);

const THINGS = { book, bread, stick, lap: lapBag };
const thing = ([name, make]: [string, () => Shape]) => shelved(`shore ${name}`, make);
/** Moulds them one after the other; from then on they lie ready (people/shelved.ts). */
export function* mouldThings(): Generator<void> {
	for (const it of Object.entries(THINGS)) {
		thing(it);
		yield;
	}
}

/** The people's wardrobe with the lake's things in it. */
export class ShoreWardrobe extends Wardrobe {
	private readonly own = new Map<string, number>();

	constructor(library: Library) {
		super(library);
		for (const it of Object.entries(THINGS)) {
			const id = library.add(thing(it));
			// The same for all three distances.
			library.pieces.push(library.pieces[id]!, library.pieces[id]!);
			this.own.set(it[0], id);
		}
	}

	override id(name: string): number {
		return this.own?.get(name) ?? super.id(name);
	}
}
