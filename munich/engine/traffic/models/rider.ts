// Whoever rides a bicycle: one body bent towards the bars, sleeves that hang from the arms, a head
// with a face. The legs are bones that hang straight down here; the shader bends them to the pedal.
import type { Bike } from './bikes';
import type { Motion, P3, Shape } from './shape';

/** Bones of the leg, as long as the shader believes; and the pedals' axle they hang from. */
const [THIGH, SHIN, BB] = [0.44, 0.45, 0.29];

/** Hips, waist, chest, shoulders, collar: height, along the bike, half the width, half the depth. */
const SPINE: number[][] = [
	[0.89, -0.215, 0.09, 0.08],
	[0.93, -0.205, 0.158, 0.125],
	[0.99, -0.19, 0.172, 0.135],
	[1.0, -0.185, 0.182, 0.142],
	[1.08, -0.145, 0.168, 0.128],
	[1.17, -0.1, 0.166, 0.122],
	[1.27, -0.055, 0.186, 0.128],
	[1.35, -0.02, 0.198, 0.12],
	[1.4, 0.0, 0.178, 0.1],
	[1.435, 0.015, 0.115, 0.082],
	[1.46, 0.03, 0.07, 0.07],
	[1.49, 0.04, 0.062, 0.064]
];
/** The head from chin to crown: height, half the width, how far forward, how far back. */
const HEAD: number[][] = [
	[-0.118, 0.02, 0.066, -0.03],
	[-0.105, 0.042, 0.082, 0.0],
	[-0.08, 0.056, 0.089, 0.03],
	[-0.05, 0.065, 0.088, 0.062],
	[-0.02, 0.071, 0.09, 0.082],
	[0.012, 0.074, 0.083, 0.094],
	[0.045, 0.076, 0.089, 0.098],
	[0.08, 0.071, 0.078, 0.091],
	[0.108, 0.053, 0.052, 0.068],
	[0.125, 0.02, 0.018, 0.028]
];

export function rider(shape: Shape, b: Bike, fine: 0 | 1 | 2): void {
	const n = [12, 7, 5][fine]!;
	const z = b.pedals;
	const head: P3 = [0, 1.63, z + (b.cargo ? 0.06 : 0.085)];
	if (fine === 2) {
		shape.of('shirt').bar([0, 0.98, z - 0.17], [0, 1.46, z], 0.15, 0.17, 5, true);
		for (const s of [-1, 1])
			shape.bar([s * 0.2, 1.38, z], [s * 0.26, 1.06, b.bar - 0.13], 0.05, 0.04, 3);
		shape.of('skin').egg(head, [0.08, 0.13, 0.1], n, 3);
		shape.of('helmet').egg([0, head[1] + 0.05, head[2] - 0.03], [0.09, 0.09, 0.1], n, 3);
		for (const s of [-1, 1]) leg(shape, s, z, 3, fine);
		return;
	}
	torso(shape, z, fine ? 8 : 18);
	shape.of('skin').bar([0, 1.44, z + 0.03], [0, 1.56, z + 0.06], 0.052, 0.05, n);
	skull(shape, head, fine);
	for (const s of [-1, 1]) {
		arm(shape, s, z, b.bar, n);
		leg(shape, s, z, n, fine);
	}
}

/** Rings of points around a line that goes up; a fold here and there keeps cloth from looking blown up. */
function torso(shape: Shape, z: number, n: number): void {
	const rows = SPINE.map(([y, dz, w, d], k) =>
		Array.from({ length: n + 1 }, (_, i): P3 => {
			const t = ((i % n) / n) * Math.PI * 2;
			const fold = k > 2 && k < 9 ? 1 + 0.035 * Math.sin(i * 2.4 + k * 1.9) : 1;
			const [c, s] = [Math.cos(t) * fold, Math.sin(t) * fold];
			// Wider than round: a back is flat, not a barrel.
			const flat = Math.abs(c) ** 0.8 * Math.sign(c);
			return [flat * w!, y! + s * d! * 0.25, z + dz! - s * d!];
		})
	);
	shape.of('trousers').grid(rows.slice(0, 3));
	shape.of('shirt').grid(rows.slice(2));
}

function skull(shape: Shape, [x, y, z]: P3, fine: 0 | 1): void {
	const n = fine ? 8 : 16;
	const rows = HEAD.filter((_, i) => !fine || i % 2 === 0 || i === HEAD.length - 1);
	const at = (grow: number, back: number) =>
		rows.map(([dy, w, front, rear]) =>
			Array.from({ length: n + 1 }, (_, i): P3 => {
				const t = ((i % n) / n) * Math.PI * 2;
				const [c, s] = [Math.cos(t), -Math.sin(t)];
				const deep = s > 0 ? front! : rear!;
				return [x + c * (w! + grow), y + dy! * (1 + grow * 3), z + s * (deep + grow) - back];
			})
		);
	shape.of('skin').grid(at(0, 0));
	// Hair, or a cap: over the crown and down the back, open at the face.
	const cap = at(0.014, 0.006);
	const last = rows.length - 1;
	shape.of('helmet').grid(cap, (r, c) => {
		const turn = ((c + 0.5) / n) * Math.PI * 2;
		const low = rows[r]![0]!;
		// Lower over the temples than over the brow, and down to the neck behind the ears.
		const line = Math.sin(turn) < -0.25 ? 0.078 - 0.05 * Math.abs(Math.cos(turn)) : -0.06;
		return low > line || r >= last - 1 ? 'helmet' : null;
	});
	if (fine) return;
	// Nose, ears, and the shade under the brow where the eyes are.
	shape.of('skin').egg([x, y - 0.018, z + 0.093], [0.012, 0.024, 0.017], 6, 5);
	for (const s of [-1, 1]) {
		shape.of('skin').egg([x + s * 0.074, y - 0.008, z - 0.006], [0.009, 0.029, 0.018], 6, 5);
		shape.of('helmet').egg([x + s * 0.03, y + 0.014, z + 0.0815], [0.014, 0.0055, 0.006], 6, 4);
	}
	shape.of('helmet').egg([x, y - 0.066, z + 0.0875], [0.021, 0.0025, 0.004], 6, 3);
}

/** A sleeve in one piece from the shoulder over the elbow to the cuff, and the hand on the grip. */
function arm(shape: Shape, s: number, z: number, bar: number, n: number): void {
	const shoulder: P3 = [s * 0.165, 1.375, z + 0.0];
	const elbow: P3 = [s * 0.265, 1.185, (z + bar) / 2 - 0.045];
	const wrist: P3 = [s * 0.275, 1.075, bar - 0.17];
	const mix = (a: P3, b: P3, t: number): P3 => [
		a[0] + (b[0] - a[0]) * t,
		a[1] + (b[1] - a[1]) * t,
		a[2] + (b[2] - a[2]) * t
	];
	const line: [P3, number][] = [
		[mix(shoulder, elbow, -0.12), 0.05],
		[mix(shoulder, elbow, 0.08), 0.066],
		[mix(shoulder, elbow, 0.4), 0.057],
		[mix(shoulder, elbow, 0.8), 0.051],
		[mix(mix(shoulder, elbow, 0.97), mix(elbow, wrist, 0.03), 0.5), 0.05],
		[mix(elbow, wrist, 0.25), 0.047],
		[mix(elbow, wrist, 0.7), 0.04],
		[mix(elbow, wrist, 0.97), 0.037]
	];
	shape.of('shirt');
	const ring = (i: number): P3[] => {
		const [a, b] = [line[Math.max(i - 1, 0)]![0], line[Math.min(i + 1, line.length - 1)]![0]];
		const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
		const long = Math.hypot(d[0]!, d[1]!, d[2]!);
		const [dx, dy, dz] = [d[0]! / long, d[1]! / long, d[2]! / long];
		// Two directions square to the arm; the first one always points outwards.
		const k = Math.hypot(dy, dz);
		const [uy, uz] = [dz / k, -dy / k];
		const v: P3 = [k, (-dx * dy) / k, (-dx * dz) / k];
		const [c, r] = line[i]!;
		return Array.from({ length: n + 1 }, (_, j): P3 => {
			const t = ((j % n) / n) * Math.PI * 2;
			const [cs, sn] = [Math.cos(t) * r, Math.sin(t) * r];
			return [c[0] + v[0] * cs, c[1] + v[1] * cs + uy * sn, c[2] + v[2] * cs + uz * sn];
		});
	};
	shape.grid(line.map((_, i) => ring(i)));
	shape
		.of('skin')
		.egg([s * 0.275, 1.058, bar - 0.135], [0.038, 0.027, 0.05], Math.min(n, 8), 5, 1.2);
}

/** Thigh and shin with the shoe, hanging from the pedal axle's height until the shader moves them. */
function leg(shape: Shape, side: number, z: number, n: number, fine: number): void {
	const x = side * 0.095;
	const o: P3 = [x, BB, z];
	const [thigh, shin]: [Motion, Motion] = side > 0 ? ['thighL', 'shinL'] : ['thighR', 'shinR'];
	const p = (y: number, dz = 0): P3 => [x, BB + y, z + dz];
	shape.of('trousers', thigh, o).bar(p(0.02), p(-THIGH), 0.088, 0.062, n, true);
	shape.of('trousers', shin, o);
	if (fine < 2) shape.egg(p(0), [0.062, 0.062, 0.062], n, 5);
	shape.bar(p(0.02), p(-SHIN * 0.45), 0.062, 0.057, n);
	shape.bar(p(-SHIN * 0.45), p(-SHIN + 0.08), 0.057, 0.043, n, true);
	shape.of('leather', shin, o);
	if (fine > 1) return;
	shape.egg(
		[x, BB - SHIN - 0.03, z + 0.05],
		[0.042, 0.045, 0.125],
		fine ? 6 : 10,
		fine ? 4 : 6,
		1.3
	);
	// A pale sole.
	if (!fine)
		shape
			.of('grey', shin, o)
			.egg([x, BB - SHIN - 0.066, z + 0.052], [0.044, 0.014, 0.13], 10, 4, 1.6);
}
