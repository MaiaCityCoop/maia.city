// A city bicycle, 1.8 m long, and the hoop it is locked to. It leans its front wheel to -z.
import { Shape, type V3 } from './shape';
import { CODE, of, RUBBER, STEEL, type Stuff } from './stuff';

const FRAME: Stuff = { colour: 0xffffff, code: CODE.tint, gloss: 0.6 };

export function bike(fine: boolean): Shape {
	const s = new Shape();
	const [front, rear]: V3[] = [
		[0, 0.34, -0.56],
		[0, 0.34, 0.5]
	];
	const sides = fine ? 16 : 8;
	for (const hub of [front!, rear!]) {
		of(s, RUBBER).wheel(hub, 0.335, 0.017, sides);
		of(s, STEEL);
		for (let k = 0; k < (fine ? 5 : 2); k++) {
			const a = (k / (fine ? 5 : 2)) * Math.PI;
			const [c, q] = [Math.cos(a) * 0.32, Math.sin(a) * 0.32];
			s.tube(
				[
					[0, hub[1] + q, hub[2] + c],
					[0, hub[1] - q, hub[2] - c]
				],
				0.0035,
				3,
				false
			);
		}
	}
	const [crank, seat, neck]: V3[] = [
		[0, 0.3, 0.08],
		[0, 0.82, 0.24],
		[0, 0.78, -0.38]
	];
	of(s, FRAME);
	const r = 0.017;
	const n = fine ? 5 : 3;
	s.tube([crank!, seat!], r, n)
		.tube([crank!, neck!], r + 0.003, n)
		.tube([seat!, neck!], r, n);
	s.tube([crank!, rear!], 0.011, n).tube([[0, 0.76, 0.22], rear!], 0.009, n);
	s.tube([[0, 0.86, -0.41], [0, 0.6, -0.47], front!], 0.014, n);
	of(s, STEEL).tube([neck!, [0, 1.02, -0.36]], 0.011, n);
	s.tube(
		[
			[-0.29, 1.02, -0.22],
			[-0.2, 1.05, -0.34],
			[0.2, 1.05, -0.34],
			[0.29, 1.02, -0.22]
		],
		0.012,
		n
	);
	s.tube(
		[
			[0, 0.82, 0.24],
			[0, 0.93, 0.28]
		],
		0.012,
		n
	);
	of(s, RUBBER).box([0, 0.96, 0.3], [0.15, 0.05, 0.26]);
	if (!fine) return s;
	s.box([0, 0.31, 0.08], [0.24, 0.025, 0.07]);
	for (const x of [-0.29, 0.29])
		s.tube(
			[
				[x, 1.02, -0.24],
				[x, 1.01, -0.12]
			],
			0.016,
			5
		);
	of(s, { colour: 0x1c1d1f, gloss: 0.4 });
	for (const hub of [front!, rear!]) {
		// Mudguards: an arc over each wheel.
		const arc = Array.from({ length: 6 }, (_, k): V3 => {
			const a = 0.25 + (k / 5) * 2.4;
			return [0, hub[1] + Math.sin(a) * 0.37, hub[2] + Math.cos(a) * 0.37];
		});
		s.tube(arc, 0.02, 3, false);
	}
	return of(s, STEEL).box([0, 0.72, 0.5], [0.13, 0.015, 0.32]);
}

export function hoop(fine: boolean): Shape {
	const s = of(new Shape(), STEEL);
	const path: V3[] = [
		[0, 0, -0.38],
		[0, 0.72, -0.38],
		[0, 0.82, -0.28],
		[0, 0.82, 0.28],
		[0, 0.72, 0.38],
		[0, 0, 0.38]
	];
	return s.tube(path, 0.024, fine ? 7 : 4);
}
