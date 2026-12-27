// Hands for people who stand with both arms in the air: fingers one can count from three metres, a
// blunt hand with a thumb from ten, never a point. Whoever sings or cheers closes them to a fist in
// the shader (fan.glsl.ts), so all fingers hang straight here and are parted from each other.
import { isMeasured } from '../../people/measured';
import { sleevesOfStands } from '../../people/measured/stands';
import { armsOf, type Fine } from '../../people/models/body';
import { PAINT } from '../../people/models/paint';
import { type Hold, oval, type Ring, Shape, type V3 } from '../../people/models/shape';
import { smallArms } from '../../people/models/small';
import type { Sleeves } from '../../people/models/arms';
import { B } from '../../people/motion/bones';

/** Height of the knuckles: fingers bend from here on. */
export const KNUCKLES = 0.812;
/** Middle of a hand's thickness at a height, for the right one. */
const across = (y: number): number => 0.194 - (0.89 - y) * 0.07;
/** z of the root of a finger, its length and thickness, how far it leans away from the others. */
const FINGERS = [
	[-0.0315, 0.072, 0.0086, -0.09],
	[-0.0112, 0.084, 0.009, -0.03],
	[0.0088, 0.079, 0.0088, 0.03],
	[0.0277, 0.062, 0.0078, 0.1]
] as const;

type Grade = 'fine' | 'plain' | 'small';
/** Second bone of a corner that belongs to four fingers in one block; its share is nought. */
export const BLOCK = 1;

/**
 * From a street's width on: two crossed blades with a blunt edge, so that both arms of somebody fit
 * into one chunk of the library.
 */
function blades(s: Shape, right: boolean, k: number): void {
	const side = right ? 1 : -1;
	const own: Hold = [right ? B.handR : B.handL, 0, 0];
	const from = s.with(PAINT.skin, own).corners.length;
	const at = (y: number, off: number, z: number): V3 => [side * (across(y) + off * k), y, z * k];
	s.quad(at(0.732, 0, 0.032), at(0.732, 0, -0.034), at(0.9, 0, -0.027), at(0.9, 0, 0.027));
	s.quad(at(0.732, -0.013, 0), at(0.732, 0.013, 0), at(0.9, 0.021, 0), at(0.9, -0.021, 0));
	for (const c of s.corners.slice(from)) if (c.p[1] < 0.8) c.hold = [own[0], BLOCK, 0];
}

/** One hand; its rings go up from the tips to the wrist. */
function hand(s: Shape, right: boolean, grade: 'fine' | 'plain', k: number): void {
	const side = right ? 1 : -1;
	const own: Hold = [right ? B.handR : B.handL, 0, 0];
	const wrist: Hold = [right ? B.foreR : B.foreL, right ? B.handR : B.handL, 0.45];
	const n = grade === 'fine' ? 8 : 6;
	const ring = (y: number, thick: number, wide: number, z = 0, shade = 0.92): Ring => ({
		points: oval([side * across(y), y, z], thick * k, wide * k, n, 2.7),
		hold: y > 0.885 ? wrist : own,
		shade
	});
	s.with(PAINT.skin, own);
	const block: Hold = [own[0], BLOCK, 0];
	const palm = [ring(0.808, 0.0118, 0.041, -0.002), ring(0.845, 0.0155, 0.038, -0.004)];
	const heel = [ring(0.9, 0.0215, 0.0275)];
	if (grade === 'plain') {
		const tips = { ...ring(0.728, 0.006, 0.027, -0.001, 0.78), hold: block };
		const last = { ...ring(0.745, 0.0092, 0.035, -0.001, 0.85), hold: block };
		s.loft([tips, last, ...palm, ...heel]).cap(tips, false);
	} else {
		s.loft([
			ring(0.792, 0.005, 0.034, -0.002),
			...palm,
			ring(0.87, 0.0178, 0.031, -0.002),
			...heel
		]);
		for (const finger of FINGERS) fingers(s, side, k, finger);
	}
	thumb(s, side, k, grade === 'fine' ? 5 : 4);
}

/** A finger as a bar of four sides that thins out at a blunt tip. */
function fingers(
	s: Shape,
	side: number,
	k: number,
	[z, long, thick, lean]: (typeof FINGERS)[number]
): void {
	const at = (t: number, r: number, shade: number): Ring => {
		const y = KNUCKLES + 0.008 - t * long;
		return {
			points: oval([side * across(y), y, (z + lean * t * long) * k], r * k, r * k, 5, 2.4),
			shade
		};
	};
	const tip = at(1, thick * 0.55, 0.95);
	s.loft([tip, at(0.88, thick * 0.92, 0.92), at(0.45, thick, 0.85), at(-0.05, thick, 0.7)]);
	s.cap(tip, false);
}

/** Away from the hand's front edge, ending beside the first knuckle. */
function thumb(s: Shape, side: number, k: number, sides: number): void {
	const way: readonly (readonly [y: number, z: number, r: number])[] = [
		[0.783, -0.0615, 0.006],
		[0.795, -0.0595, 0.0095],
		[0.825, -0.05, 0.0108],
		[0.862, -0.022, 0.012]
	];
	const rings = way.map(([y, z, r], i): Ring => {
		const middle: V3 = [side * (across(y) - 0.006), y, z * k];
		return { points: oval(middle, r * k, r * k, sides, 2), shade: 0.95 - 0.05 * i };
	});
	s.loft(rings).cap(rings[0]!, false);
}

/** Sleeves as the city sews them, with these hands instead of its own. */
export function armsWithHands(cut: Sleeves, sex: 'man' | 'woman', grade: Grade): Shape {
	const small = () => (isMeasured() ? sleevesOfStands(cut) : smallArms(cut));
	const from = grade === 'small' ? small() : armsOf(cut, (grade === 'fine') as Fine, sex);
	const s = new Shape();
	const { corners } = from;
	for (let i = 0; i < corners.length; i += 3) {
		const three = corners.slice(i, i + 3);
		const ofHand = three.some((c) => c.hold[0] === B.handL || c.hold[0] === B.handR);
		if (!ofHand) s.corners.push(...three);
	}
	const k = sex === 'woman' ? 0.9 : 1;
	for (const right of [false, true])
		if (grade === 'small') blades(s, right, k);
		else hand(s, right, grade, k);
	return s;
}
