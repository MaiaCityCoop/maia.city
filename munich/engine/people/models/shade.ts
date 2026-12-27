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
				[0.54, 0.16, 0.13, 0],
				[1.05, 0.105, 0.085, 0],
				[1.36, 0.15, 0.08, 1],
				[1.46, 0.07, 0.045, 1]
			] as const)
		: ([
				[0.82, 0.135, 0.085, 0],
				[1.08, 0.115, 0.085, 0],
				[1.36, 0.16, 0.085, 1],
				[1.46, 0.075, 0.045, 1]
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
			[x * 0.09, 0.88, 0, 0.068, of(B.thighL, B.thighR)],
			[x * 0.092, 0.48, 0, 0.046, of(B.shinL, B.shinR)],
			[x * 0.095, 0.03, -0.04, 0.04, of(B.footL, B.footR)]
		]);
		limb(s, [
			[x * 0.19, 1.405, 0.01, 0.042, of(B.upperL, B.upperR)],
			[x * 0.19, 1.13, 0.012, 0.034, of(B.foreL, B.foreR)],
			[x * 0.185, 0.76, -0.02, 0.026, of(B.handL, B.handR)]
		]);
	}
	const head: Hold = [B.head, 0, 0];
	return s.loft([
		{ points: oval([0, 1.46, 0.012], 0.042, 0.042, 4), hold: head },
		{ points: oval([0, 1.64, 0.004], 0.07, 0.088, 4), hold: head },
		{ points: oval([0, 1.755, 0.006], 0.03, 0.04, 4), hold: head }
	]);
}
