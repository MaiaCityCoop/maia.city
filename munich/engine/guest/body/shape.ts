// The whole body as two shapes: the one its owner sees, and a plain one for shadows and mirrors.
// The hand is grown once and kept; clothes are cut anew when the weather asks for others.
import type { BufferGeometry } from 'three';
import { made } from '../../render/queue';
import { Clay, STUFF } from './clay';
import { buildCoat, cuffOf } from './cloth/coat';
import { buildHead } from './cloth/head';
import { buildLegs } from './cloth/legs';
import type { Outfit } from './cloth/outfit';
import { bareArm } from './hand/arm';
import { type Brush, growing } from './hand/form';
import { add } from './hand/measure';
import { plainHand } from './hand/plain';

export type Shape = {
	body: BufferGeometry;
	plain: BufferGeometry;
	hand: BufferGeometry;
	brush: Brush;
};

type Hand = ReturnType<typeof growing> extends Generator<unknown, infer H> ? H : never;
let grown: Hand | null = null;

/** The hand, for whoever has a picture to keep moving meanwhile. */
export function* growHand(): Generator<void, Hand> {
	return (grown ??= yield* growing());
}

export const buildShape = (outfit: Outfit): Shape => made(shaping(outfit));

/** The same in pieces. */
export function* shaping(outfit: Outfit): Generator<void, Shape> {
	const grown = yield* growHand();
	const hand = new Clay().add(grown.clay);
	const { hand: places, spot, back } = grown.brush;
	const brush = { hand: [...places], spot: [...spot], back: [...back] };
	bareArm(hand, brush, grown.rim, cuffOf(outfit) + 0.05);
	yield;
	const body = new Clay().add(hand).add(hand.twin());
	yield;
	buildCoat(body, outfit);
	yield;
	buildLegs(body);
	yield;
	const plain = new Clay();
	const one = plainHand(cuffOf(outfit) + 0.03);
	plain.add(one).add(one.twin());
	buildCoat(plain, outfit, 0.34);
	buildLegs(plain, 0.34);
	buildHead(plain);
	yield;
	return { body: body.build(), plain: slim(plain).build(), hand: hand.build(), brush };
}

/** The shape for shadows stays under the skin of the other one, which would lie in it otherwise. */
function slim(clay: Clay): Clay {
	for (const c of clay.corners) {
		const k = c.stuff === STUFF.skin ? -0.002 : c.stuff > 6 ? 0 : -0.008;
		c.p = add(c.p, c.n, k);
	}
	return clay;
}
