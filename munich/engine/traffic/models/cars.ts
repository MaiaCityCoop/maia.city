// Cars put together from a body, its panels and four wheels, in five degrees of detail.
import type { CarKind } from './bodies';
import { FEW_LINES, LEAST_LINES, MOST_LINES, NEAR_LINES, Skin, stationsOf } from './body';
import { made, type More } from './more';
import { cladding, details, lights } from './panels';
import { type P3, Shape } from './shape';
import { wheel } from './wheel';

/** Bodies with a chrome line under their windows. */
const BRIGHT = new Set<CarKind | More>(['estate', 'limousine']);

/** Seen from a tower a car is two boxes: the body, and the dark band of its windows. */
function toy(skin: Skin): Shape {
	const { b } = skin;
	const shape = new Shape();
	const [w, l] = [b.width / 2 - 0.03, b.length / 2 - 0.05];
	const at = (u: number) => b.length / 2 - u;
	const belt = b.belt[3]![1];
	const roof = Math.max(...b.top.map(([, y]) => y)) - 0.02;
	const [z0, z1] = [at(b.length - 0.12), at(b.screen[0])];
	const [r0, r1] = [at(b.hatch || b.blind ? b.length - 0.4 : b.back[0]), at(b.screen[1])];
	const loop = (x: number, y: number, za: number, zb: number): P3[] => [
		[x, y, zb],
		[x, y, za],
		[-x, y, za],
		[-x, y, zb]
	];
	const wrap = (low: P3[], high: P3[]) => {
		for (let i = 0; i < 4; i++) {
			const j = (i + 1) % 4;
			shape.quad(low[i]!, low[j]!, high[j]!, high[i]!);
		}
	};
	const [sill, edge] = [loop(w, 0.2, -l, l), loop(w, belt - 0.04, -l, l)];
	const [foot, top] = [loop(w - 0.07, belt, z0, z1), loop(w - 0.25, roof, r0, r1)];
	wrap(sill, edge);
	shape.quad(edge[0]!, edge[1]!, edge[2]!, edge[3]!);
	shape.of(b.blind ? 'paint' : 'glass');
	wrap(foot, top);
	shape.of('paint').quad(top[0]!, top[1]!, top[2]!, top[3]!);
	return shape;
}

/** A model at one of five degrees of detail, 0 the finest. */
export function car(kind: CarKind | More, fine: 0 | 1 | 2 | 3 | 4): Shape {
	const { body, face } = made(kind);
	const skin = new Skin(body);
	if (fine === 4) return toy(skin);
	const { b } = skin;
	// Only a near car has real gaps; further off thin lines do.
	if (!fine) skin.seams = face.doors;
	skin.plain = !BRIGHT.has(kind);
	const shape = new Shape();
	const most = MOST_LINES.map((j) => (j === 2.5 && b.brow ? b.brow : j)).sort((x, y) => x - y);
	const lines = [NEAR_LINES, most, FEW_LINES, LEAST_LINES][fine]!;
	const steps = [12, 5, 3, 1][fine]!;
	skin.drawn = { lines, steps };
	skin.half(shape, stationsOf(skin, fine), lines, steps);
	if (fine === 0) details(shape, skin, face);
	else lights(shape, skin, face, fine);
	if (b.clad && fine < 2) cladding(shape, skin, fine ? 6 : 16);
	const x = b.width / 2 - 0.02;
	for (const [i, axle] of b.axles.entries()) {
		const at = { x, y: b.wheel, z: b.length / 2 - axle, r: b.wheel, width: 0.2 };
		const motion = i ? ('wheel' as const) : ('front' as const);
		if (fine < 3) wheel(shape, { ...at, motion, spokes: face.spokes }, fine as 0 | 1 | 2);
	}
	shape.mirror({ left: 'right' });
	if (kind === 'estate') taxiSign(shape, skin, fine);
	return shape;
}
/** The yellow sign every taxi carries across its roof. */
function taxiSign(shape: Shape, skin: Skin, fine: number): void {
	if (fine > 2) return;
	const u = 2.75;
	const y = skin.section(u).at(-1)![1] - 0.01;
	const z = skin.b.length / 2 - u;
	shape.of('plastic', 'taxi', [0, y - 0.2, z]).box([-0.2, y, z - 0.07], [0.2, y + 0.03, z + 0.07]);
	shape.of('sign', 'taxi', [0, y - 0.2, z]);
	const p = (x: number, h: number, side: number): P3 => [
		x * (1 - h * 0.6),
		y + 0.03 + h,
		z + side * (0.055 - h * 0.25)
	];
	const uv: [number, number][] = [
		[0, 0],
		[1, 0],
		[1, 1],
		[0, 1]
	];
	shape.quad(p(-0.19, 0, 1), p(0.19, 0, 1), p(0.19, 0.13, 1), p(-0.19, 0.13, 1), uv);
	shape.quad(p(0.19, 0, -1), p(-0.19, 0, -1), p(-0.19, 0.13, -1), p(0.19, 0.13, -1), uv);
	shape.quad(p(0.19, 0, 1), p(0.19, 0, -1), p(0.19, 0.13, -1), p(0.19, 0.13, 1));
	shape.quad(p(-0.19, 0, -1), p(-0.19, 0, 1), p(-0.19, 0.13, 1), p(-0.19, 0.13, -1));
	shape.quad(p(-0.19, 0.13, 1), p(0.19, 0.13, 1), p(0.19, 0.13, -1), p(-0.19, 0.13, -1));
}
