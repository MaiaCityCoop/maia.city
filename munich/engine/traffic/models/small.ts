// What stands on two small wheels at the kerb: the electric scooter everybody rents, and the motor
// scooter. Both as they are left, on their stand and without anybody on them.
import { type P3, Shape } from './shape';
import { wheel } from './wheel';

export type Small = 'kick' | 'scooter';

export const small = (kind: Small, fine: 0 | 1 | 2): Shape =>
	kind === 'kick' ? kick(fine) : scooter(fine);

/** A wheel in the middle: the outer face of one side and its mirror image. */
function roller(s: Shape, z: number, r: number, width: number, fine: 0 | 1 | 2): void {
	const one = new Shape();
	const at = { x: width / 2, y: r, z, r, width: width / 2, rim: 0.62, spokes: 6 };
	wheel(one, { ...at, motion: z > 0 ? 'front' : 'wheel' }, fine === 0 ? 0 : 2);
	one.mirror();
	s.add(one);
}

function kick(fine: 0 | 1 | 2): Shape {
	const s = new Shape();
	const n = [10, 6, 4][fine]!;
	const [front, rear] = [0.43, -0.42];
	roller(s, front, 0.12, 0.055, fine);
	roller(s, rear, 0.12, 0.055, fine);
	const head: P3 = [0, 0.3, front - 0.05];
	const top: P3 = [0, 1.14, front - 0.2];
	s.of('plastic').box([-0.085, 0.1, -0.32], [0.085, 0.165, 0.27]);
	s.of('leather').box([-0.075, 0.165, -0.31], [0.075, 0.17, 0.25]);
	s.of('paint').bar([0, 0.15, 0.25], head, 0.036, 0.036, n);
	s.bar(head, top, 0.03, 0.024, n, true);
	s.of('steel').bar(head, [0, 0.12, front], 0.028, 0.03, n);
	s.of('plastic');
	s.bar([-0.24, 1.15, front - 0.24], [0.24, 1.15, front - 0.24], 0.014, 0.014, n, true);
	s.egg([0, 0.27, front + 0.01], [0.04, 0.02, 0.13], n, 4, 1.5);
	s.egg([0, 0.25, rear], [0.04, 0.02, 0.14], n, 4, 1.5);
	s.egg([0, 1.13, front - 0.16], [0.045, 0.05, 0.04], n, 4, 1.8);
	s.of('headlight').egg([0, 0.98, front - 0.125], [0.025, 0.03, 0.015], n, 4);
	s.of('taillight').box([-0.025, 0.24, rear - 0.15], [0.025, 0.27, rear - 0.14]);
	// The stand it leans on.
	s.of('steel').bar([0.03, 0.12, -0.05], [0.15, 0.01, -0.1], 0.008, 0.008, 4);
	return s;
}

function scooter(fine: 0 | 1 | 2): Shape {
	const s = new Shape();
	const n = [16, 9, 6][fine]!;
	const rings = [9, 5, 4][fine]!;
	const [front, rear] = [0.63, -0.62];
	roller(s, front, 0.225, 0.1, fine);
	roller(s, rear, 0.225, 0.11, fine);
	// The tail with the engine under it, and the floor between.
	s.of('paint');
	s.egg([0, 0.55, -0.5], [0.19, 0.2, 0.44], n, rings, 1.35);
	s.egg([0, 0.42, front + 0.01], [0.075, 0.07, 0.24], n, rings, 1.3);
	s.of('plastic').box([-0.17, 0.26, -0.22], [0.17, 0.33, 0.38]);
	// The shield in front of the legs, bent like a sheet: from the floor up to the bars.
	const rows = Array.from({ length: fine ? 4 : 8 }, (_, i, all = fine ? 3 : 7): P3[] => {
		const t = i / all;
		const [y, z] = [0.3 + t * 0.62, 0.4 + Math.sin(t * 2.4) * 0.075 - t * 0.04];
		const wide = 0.16 + Math.sin(t * Math.PI) * 0.07 - t * 0.03;
		return [1, 0.5, 0, -0.5, -1].map((k): P3 => [wide * k, y, z + 0.05 * (1 - k * k)]);
	});
	s.of('paint').grid(rows);
	s.of('plastic').grid(rows.map((row) => row.map(([x, y, z]): P3 => [x, y, z - 0.02]).reverse()));
	s.of('paint').egg([0, 1, 0.42], [0.13, 0.09, 0.11], n, rings, 1.3);
	s.of('headlight').egg([0, 1, 0.515], [0.06, 0.055, 0.025], n, rings);
	s.of('steel').bar([0, 0.4, front - 0.02], [0, 0.9, 0.43], 0.03, 0.03, n);
	s.of('plastic').bar([-0.33, 1.03, 0.33], [0.33, 1.03, 0.33], 0.015, 0.015, 6, true);
	s.of('leather').egg([0, 0.79, -0.32], [0.145, 0.055, 0.37], n, rings, 1.6);
	s.of('taillight').egg([0, 0.62, -0.92], [0.06, 0.035, 0.02], n, 4);
	s.of('plastic').box([-0.09, 0.3, -0.95], [0.09, 0.45, -0.93]);
	s.of('plate').quad(
		[0.1, 0.42, -0.955],
		[-0.1, 0.42, -0.955],
		[-0.1, 0.6, -0.94],
		[0.1, 0.6, -0.94],
		[
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 1]
		]
	);
	s.of('steel').bar([0.13, 0.28, -0.35], [0.14, 0.24, -0.86], 0.045, 0.05, 8, true);
	if (fine === 2) return s;
	for (const x of [-1, 1]) {
		s.of('chrome').bar([x * 0.2, 1.04, 0.34], [x * 0.3, 1.24, 0.36], 0.006, 0.006, 4);
		s.egg([x * 0.3, 1.27, 0.36], [0.05, 0.045, 0.012], 8, 4);
		s.of('left').egg([x * 0.17, 0.86, 0.47], [0.03, 0.025, 0.02], 6, 4);
	}
	return s;
}
