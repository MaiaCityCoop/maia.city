// The shoulder bag of the measured crowd. It hangs behind the left hip, where the arm swings past
// it, and its strap lies on the clothes all the way: over the back, the shoulder and the chest and
// around the side under the arm.
import { trunkHold } from '../models/grow/holds';
import { type Fine, PAINT } from '../models/paint';
import { oval, type Ring, Shape, type V3 } from '../models/shape';
import { standsAside, standsOff, strap, type Wearer } from '../models/strap';
import { B } from '../motion/bones';

/** Where the middle of the bag is beside the spine, how high its top is, and how far it is turned. */
const [BESIDE, TOP, TURN] = [-0.085, 0.985, -0.42];

/** The bag alone, its back at z 0 and its top at y 0. */
function pouch(fine: Fine): Shape {
	const s = new Shape().with(PAINT.bag, [B.hips, B.chest, 0.3]);
	const close = fine === 'closest';
	const band = (y: number, wide: number, deep: number, shade = 1): Ring => ({
		points: oval([0, y, deep + 0.004], wide, deep, close ? 14 : fine ? 8 : 6, 3.4),
		shade
	});
	s.loft([
		band(-0.232, 0.1, 0.016, 0.4),
		band(-0.226, 0.122, 0.032, 0.7),
		...(fine ? [band(-0.19, 0.134, 0.042)] : []),
		band(-0.11, 0.136, 0.042),
		band(-0.03, 0.13, 0.03),
		...(fine ? [band(-0.008, 0.126, 0.02, 0.85)] : []),
		band(0, 0.118, 0.01, 0.6)
	]);
	if (!fine) return s;
	// The flap lies over the front down to two thirds, with a small clasp.
	const flap = (y: number, z: number, wide: number): Ring => ({
		points: [-1, -0.4, 0.4, 1].map((k): V3 => [k * wide, y - 0.012 * k * k, z - 0.012 * k * k])
	});
	s.loft(
		[
			flap(-0.15, 0.094, 0.112),
			flap(-0.11, 0.097, 0.13),
			flap(-0.04, 0.078, 0.134),
			flap(0.004, 0.03, 0.128),
			flap(0.003, 0.004, 0.122)
		],
		false
	);
	return close ? s.with(PAINT.steel).box([0, -0.138, 0.097], [0.024, 0.014, 0.004]) : s;
}

/** Behind the hip, on a strap over the other shoulder. */
export function satchelBehind(fine: Fine, who: Wearer): Shape {
	const s = new Shape();
	const lies = Math.max(...[-0.14, -0.04].map((x) => standsOff(who, x, 0.95, 2, 1)));
	const at: V3 = [BESIDE, TOP, lies + 0.006];
	s.join(pouch(fine), at, TURN);
	if (!fine) return s;
	const [c, n] = [Math.cos(TURN), Math.sin(TURN)];
	const corner = (x: number, y: number): V3 => [
		at[0] + x * c + 0.03 * n,
		y,
		at[2] - x * n + 0.03 * c
	];
	const over = (x: number, less: number) => standsOff(who, x, 0.012, 1, 1) - less;
	s.with(PAINT.bag);
	const steps = fine === 'closest' ? 4 : 2;
	const side = (y: number, z: number, turned: number) => ({
		p: [-standsAside(who, y, z, 0.011) - 0.004, y, z] as V3,
		out: [-1, 0, turned] as V3
	});
	strap(
		s,
		[
			[0.03, 1.08, false],
			[0.05, 1.2, false],
			[0.082, 1.33, false],
			[0.112, over(0.112, 0.04), false],
			[0.118, over(0.118, 0), false],
			[0.118, over(0.118, 0), true],
			[0.1, over(0.1, 0.05), true],
			[0.045, 1.34, true],
			[-0.04, 1.215, true],
			[-0.125, 1.11, true]
		],
		0.012,
		who,
		{
			head: [{ p: corner(0.115, TOP - 0.012), out: [0, 0, 1] }],
			tail: [
				side(1.06, -0.045, -0.5),
				side(1.025, 0.015, 0),
				side(1.0, 0.07, 0.5),
				{ p: corner(-0.12, TOP - 0.012), out: [-0.7, 0, 0.7] }
			],
			steps,
			holds: trunkHold
		}
	);
	return s;
}
