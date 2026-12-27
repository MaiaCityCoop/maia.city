// A carriage for two behind a bicycle: a bench with a back between two wheels, a footboard, thin
// mudguards, and a folded roof on four bows. The bicycle in front is the traffic's own, with
// whoever pedals it.
import { bike } from '../../traffic/models/bikes';
import { MOTION, type P3, Shape, STUFF } from '../../traffic/models/shape';
import { BENCH, RICKSHAW } from './rickshaw';

/** Metres the bicycle stands ahead of the middle of the whole. */
export const AHEAD = RICKSHAW.length / 2 - 0.9;
const AXLE = RICKSHAW.length / 2 - RICKSHAW.nose - RICKSHAW.base;
const WHEEL = 0.33;
/** Half the way between its wheels. */
const TRACK = 0.52;

/** What of a rider is not a leg: near a guest somebody of the city's own people sits there. */
const PERSON: readonly number[] = [STUFF.skin, STUFF.shirt, STUFF.trousers, STUFF.helmet];

/** Near it is the bicycle with legs on its pedals; far off with its whole rider. */
function front(fine: 0 | 1): Shape {
	const all = bike('bike', fine);
	if (fine) return all;
	const kept = all.faces.filter(
		({ stuff, motion }) =>
			!PERSON.includes(stuff) || (motion >= MOTION.thighL && motion <= MOTION.shinR)
	);
	all.faces.splice(0, all.faces.length, ...kept);
	return all;
}

export function carriage(fine: 0 | 1): Shape {
	const shape = new Shape().add(front(fine), ([x, y, z]) => [x, y, z + AHEAD]);
	const sides = fine ? 4 : 8;
	for (const side of [1, -1]) wheel(shape, side * TRACK, fine);
	const bar = (a: P3, b: P3, r = 0.014) => shape.bar(a, b, r, r, sides, true);
	shape.of('steel');
	bar([-TRACK, WHEEL, AXLE], [TRACK, WHEEL, AXLE], 0.018);
	for (const s of [1, -1]) {
		// The drawbar on either side of the back wheel, and the frame under the bench.
		bar([s * 0.1, 0.42, 0.05], [s * 0.36, 0.4, BENCH.ahead + 0.5]);
		bar([s * 0.4, 0.34, BENCH.ahead + 0.62], [s * 0.4, 0.42, AXLE - 0.3]);
		bar([s * 0.4, 0.42, AXLE - 0.3], [s * 0.42, 1.12, AXLE - 0.42]);
	}
	body(shape);
	roof(shape, bar);
	return shape;
}

function body(shape: Shape): void {
	const { up, ahead } = BENCH;
	shape.of('box').box([-0.44, 0.33, ahead + 0.2], [0.44, 0.36, ahead + 0.66]);
	// The paint of the bench's box, and the cushions on it.
	shape.of('paint').box([-0.46, 0.4, AXLE - 0.28], [0.46, up - 0.09, ahead + 0.2]);
	shape.box([-0.47, up - 0.1, AXLE - 0.36], [0.47, up + 0.42, AXLE - 0.3]);
	shape.of('leather').box([-0.44, up - 0.09, AXLE - 0.26], [0.44, up, ahead + 0.18]);
	shape.box([-0.44, up, AXLE - 0.31], [0.44, up + 0.46, AXLE - 0.22]);
	for (const s of [1, -1]) {
		shape
			.of('paint')
			.box([s * 0.47 - 0.015, up - 0.1, AXLE - 0.3], [s * 0.47 + 0.015, up + 0.16, ahead + 0.14]);
		shape
			.of('leather')
			.box([s * 0.47 - 0.03, up + 0.16, AXLE - 0.28], [s * 0.47 + 0.03, up + 0.2, ahead + 0.12]);
	}
	shape.of('taillight').box([-0.4, 0.55, AXLE - 0.37], [-0.34, 0.6, AXLE - 0.35]);
	shape.box([0.34, 0.55, AXLE - 0.37], [0.4, 0.6, AXLE - 0.35]);
}

/** Cloth over bows from behind the bench to over the knees. */
function roof(shape: Shape, bar: (a: P3, b: P3, r?: number) => unknown): void {
	const top = RICKSHAW.height;
	const rows: P3[][] = [];
	for (const [z, y] of [
		[AXLE - 0.46, top - 0.62],
		[AXLE - 0.42, top - 0.22],
		[AXLE - 0.2, top - 0.04],
		[AXLE + 0.3, top],
		[AXLE + 0.72, top - 0.09]
	] as const)
		rows.push([0.5, 0.42, 0, -0.42, -0.5].map((x, i): P3 => [x, y - (i % 4 ? 0 : 0.09), z]));
	shape.of('shirt').grid(rows);
	shape.grid(rows.map((row) => row.map(([x, y, z]): P3 => [x, y - 0.012, z]).reverse()));
	shape.of('steel');
	for (const s of [1, -1]) {
		bar([s * 0.46, 0.8, AXLE - 0.34], [s * 0.49, top - 0.12, AXLE - 0.3], 0.01);
		bar([s * 0.46, 0.8, AXLE - 0.3], [s * 0.49, top - 0.16, AXLE + 0.7], 0.01);
	}
}

function wheel(shape: Shape, x: number, fine: 0 | 1): void {
	const n = fine ? 12 : 24;
	const pivot: P3 = [x, WHEEL, AXLE];
	const at = (i: number, off: number, r: number): P3 => {
		const a = (i / n) * Math.PI * 2;
		return [x + off, WHEEL + Math.sin(a) * r, AXLE + Math.cos(a) * r];
	};
	const ring = (r: number, off: number) => Array.from({ length: n + 1 }, (_, i) => at(i, off, r));
	shape.of('tyre', 'wheel', pivot);
	shape.grid([
		ring(WHEEL - 0.03, -0.02),
		ring(WHEEL, 0),
		ring(WHEEL - 0.03, 0.02),
		ring(WHEEL - 0.03, -0.02)
	]);
	shape.of('chrome', 'wheel', pivot);
	for (let i = 0; i < n; i += fine ? 3 : 2)
		shape.bar(pivot, at(i, 0, WHEEL - 0.03), 0.003, 0.003, 3);
	// A mudguard over it, open below.
	shape.of('plastic');
	const guard = (r: number, off: number) =>
		Array.from({ length: 9 }, (_, i): P3 => {
			const a = 0.35 + (i / 8) * (Math.PI - 0.7);
			return [x + off, WHEEL + Math.sin(a) * r, AXLE + Math.cos(a) * r];
		});
	shape.grid([guard(WHEEL + 0.04, -0.035), guard(WHEEL + 0.05, 0), guard(WHEEL + 0.04, 0.035)]);
	shape.grid([guard(WHEEL + 0.035, 0.035), guard(WHEEL + 0.045, 0), guard(WHEEL + 0.035, -0.035)]);
}
