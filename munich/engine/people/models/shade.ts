// A body only its shadow is ever seen of: one piece of under a hundred triangles that moves with
// the same bones. Nobody can tell from a shadow what kind of collar somebody wears.
import { B } from '../motion/bones';
import { type Hold, oval, Shape } from './shape';

type Joint = readonly [x: number, y: number, z: number, thick: number, bone: number];

function limb(s: Shape, joints: readonly Joint[]): void {
	s.loft(
		joints.map(([x, y, z, r, bone]) => ({
			points: oval([x, y, z], r, r * 1.1, 3, 2),
			hold: [bone, 0, 0] as Hold
		}))
	);
}

export function shade(skirt: boolean): Shape {
	const s = new Shape();
	const trunk = skirt
		? ([
				[0.5, 0.2, 0.16, 0],
				[1.05, 0.15, 0.11, 0],
				[1.4, 0.185, 0.095, 1],
				[1.49, 0.08, 0.07, 1]
			] as const)
		: ([
				[0.8, 0.17, 0.12, 0],
				[1.08, 0.16, 0.11, 0],
				[1.4, 0.2, 0.1, 1],
				[1.49, 0.085, 0.075, 1]
			] as const);
	s.loft(
		trunk.map(([y, rx, rz, up]) => ({
			points: oval([0, y, 0.004], rx, rz, 5),
			hold: [up ? B.chest : B.hips, 0, 0] as Hold
		}))
	);
	for (const right of [false, true]) {
		const x = right ? 1 : -1;
		const of = (l: number, r: number) => (right ? r : l);
		limb(s, [
			[x * 0.09, 0.88, 0, 0.085, of(B.thighL, B.thighR)],
			[x * 0.092, 0.48, 0, 0.062, of(B.shinL, B.shinR)],
			[x * 0.095, 0.03, -0.04, 0.05, of(B.footL, B.footR)]
		]);
		limb(s, [
			[x * 0.19, 1.43, 0.005, 0.06, of(B.upperL, B.upperR)],
			[x * 0.19, 1.13, 0.01, 0.048, of(B.foreL, B.foreR)],
			[x * 0.185, 0.76, -0.02, 0.035, of(B.handL, B.handR)]
		]);
	}
	const head: Hold = [B.head, 0, 0];
	return s.loft([
		{ points: oval([0, 1.5, 0], 0.06, 0.07, 4), hold: head },
		{ points: oval([0, 1.63, -0.005], 0.085, 0.105, 4), hold: head },
		{ points: oval([0, 1.77, 0], 0.03, 0.04, 4), hold: head }
	]);
}
