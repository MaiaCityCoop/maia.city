// The measured crowd where hundreds stand close together, in the stadium: legs, sleeves and woollen
// hats of one chunk of the library each, thirty-two triangles, with the sizes of small.ts.
import type { Legwear, Sleeves } from '../models/body';
import type { Sex } from '../models/grow/anatomy';
import { armHold, trouserHold, trunkHold } from '../models/grow/holds';
import { PAINT } from '../models/paint';
import { type Hold, oval, Shape, type V3 } from '../models/shape';
import { B } from '../motion/bones';
import { mane, mirror, ring, rowsOf, type Tube, tube } from './small';

/** Three sides a leg, a bend at the knee and a pointed shoe. */
export function legsOfStands(wear: Legwear): Shape {
	const s = new Shape();
	const bare = wear === 'bare' || wear === 'skirt';
	const skin = bare || wear === 'shorts' || wear === 'cropped';
	const by = wear === 'trousers' ? 0.012 : 0;
	const knee: Tube = [0.5, 0.089, 0.066 + by, -0.092 - by, 0.076 + by];
	for (const right of [false, true]) {
		const low: Tube = [0.06, 0.093, 0.046 + by, -0.056 - by, 0.066 + by];
		const hip: Tube = [0.95, 0.082, 0.096, -0.13, 0.112];
		s.with(skin ? PAINT.skin : PAINT.bottom).loft(tube([low, knee], right, trouserHold, 3));
		s.with(bare ? PAINT.skin : PAINT.bottom).loft(tube([knee, hip], right, trouserHold, 3));
		const x = mirror(0.095, right);
		const tip: V3 = [x, 0.02, -0.18];
		s.with(PAINT.shoe, [right ? B.footR : B.footL, 0, 0]).loft([
			{ points: oval([x, 0.085, 0.025], 0.05, 0.075, 3, 2) },
			{ points: [tip, tip, tip] }
		]);
	}
	return s;
}

/** A quilted jacket: hem, chest, shoulders and collar, five sides. */
export function pufferOfStands(sex: Sex): Shape {
	const rows = rowsOf('puffer', sex).filter((_, i) => i !== 1 && i !== 3);
	return new Shape().with(PAINT.top).loft(rows.map((row) => ring(row, trunkHold, 0, 5)));
}

/** Sleeves without hands: the stadium has its own (stadium/crowd/hand.ts), eight triangles both. */
export function sleevesOfStands(cut: Sleeves): Shape {
	const s = new Shape();
	const by = cut === 'thick' ? 0.012 : 0.003;
	const cloth = cut === 'none' ? PAINT.skin : PAINT.top;
	for (const right of [false, true]) {
		const cuff: Tube = [0.88, 0.194, 0.038 + by, -0.044 - by, 0.042 + by];
		const elbow: Tube = [1.13, 0.189, 0.052 + by, -0.058 - by, 0.06 + by];
		const [low, over, top] = tube(
			[cuff, elbow, [1.42, 0.184, 0.05 + by, -0.05 - by, 0.07 + by]],
			right,
			armHold,
			3
		) as [ReturnType<typeof tube>[0], ReturnType<typeof tube>[0], ReturnType<typeof tube>[0]];
		// The upper end slopes with the shoulder and lies in the trunk.
		const points = top.points.map(([x, y, z]): V3 => [x, y - 0.75 * (Math.abs(x) - 0.184), z]);
		s.with(cut === 'short' ? PAINT.skin : cloth).loft([low, over]);
		s.with(cloth).loft([over, { ...top, points }]);
	}
	return s;
}

const ON_HEAD: Hold = [B.head, 0, 0];
/** A woollen hat down over the ears, without the hair that shows under it. */
export const beanieOfStands = (): Shape =>
	mane(new Shape().with(PAINT.accent, ON_HEAD), 1.61, 0.112, 0.085, 1.69);
