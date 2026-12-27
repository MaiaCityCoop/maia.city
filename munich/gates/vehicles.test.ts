// Holds the shapes of what drives: no part inside out, a second body for every kind with the same
// size and seats, no model dearer than its budget, and lacquer that mirrors the right houses.
import { expect, test } from 'bun:test';
import { Vector3 } from 'three';
import { modelOf } from '../engine/traffic/drive';
import { type Sides, sidesOf } from '../engine/traffic/look/beside';
import { bike } from '../engine/traffic/models/bikes';
import { BODY, type CarKind } from '../engine/traffic/models/bodies';
import { car } from '../engine/traffic/models/cars';
import { buildModels } from '../engine/traffic/models/library';
import { kindOf, MORE, made, type More } from '../engine/traffic/models/more';
import { Shape, STUFF } from '../engine/traffic/models/shape';
import { small } from '../engine/traffic/models/small';
import { wheel } from '../engine/traffic/models/wheel';

test('no tube, wheel or rider is drawn inside out', () => {
	const bar = new Shape().bar([0, 0, 0], [0.3, 2, 0.1], 0.1, 0.08, 8, true);
	const egg = new Shape().egg([0, 0, 0], [1, 1, 1]);
	for (const s of [bar, egg, bike('bike', 0), bike('cargo', 0), small('kick', 0)]) {
		// Closed bodies hold a volume; one whose faces look inwards holds a negative one.
		let volume = 0;
		for (const { c } of s.faces) {
			const [a, b, d] = c.map(({ p }) => new Vector3(...p)) as [Vector3, Vector3, Vector3];
			volume += a.dot(b.cross(d)) / 6;
		}
		expect(volume).toBeGreaterThan(0.001);
	}
	// Whatever of a wheel lies square to its axle looks away from the car, the spokes too.
	for (const fine of [0, 1, 2] as const) {
		const one = new Shape();
		wheel(one, { x: 0.9, y: 0.33, z: 0, r: 0.33, width: 0.2 }, fine);
		expect(one.faces.filter(({ own }) => own[0] < -0.6)).toEqual([]);
	}
});

test('a car mirrors the houses that stand beside it', () => {
	// A lane of eight metres with a house of 15 m on its left and one of 20 m far on its right.
	const lane = { roof: (x: number) => (x > 4 ? 15 : x < -11 ? 20 : null) };
	const out: Sides = [0, 0, 0, 0];
	sidesOf(lane, { x: 0, y: 0, z: 0, fx: 0, fz: 1 }, out);
	expect(Math.abs(out[0] - 4)).toBeLessThan(0.3);
	expect(Math.abs(out[1] - 11)).toBeLessThan(0.6);
	expect(out.slice(2)).toEqual([15, 20]);
	// Turned round, left and right change places.
	sidesOf(lane, { x: 0, y: 0, z: 0, fx: 0, fz: -1 }, out);
	expect(Math.abs(out[1] - 4)).toBeLessThan(0.3);
	expect(out.slice(2)).toEqual([20, 15]);
});

test('every second body keeps the length, width, wheels and doors of its kind', () => {
	for (const model of Object.keys(MORE) as More[]) {
		const [one, two] = [BODY[kindOf(model)], made(model).body];
		const same = ({ length, width, wheel, axles }: typeof one) => ({ length, width, wheel, axles });
		expect(same(two)).toEqual(same(one));
		const doors = [made(kindOf(model)).face.doors, made(model).face.doors];
		for (const [i, u] of doors[1]!.entries())
			expect(Math.abs(u - doors[0]![i]!)).toBeLessThan(0.13);
	}
	// Both bodies are on the road, and every taxi is the one with the sign on its roof.
	const seen = new Set(Array.from({ length: 40 }, (_, i) => modelOf('estate', i)));
	expect([...seen].sort()).toEqual(['estate', 'touring']);
	const taxis = Array.from({ length: 40 }, (_, i) => modelOf('estate', i, true));
	expect(new Set(taxis)).toEqual(new Set(['estate']));
});

test('a wheel shows its whole tyre, with metal close around it', () => {
	for (const kind of Object.keys(BODY) as CarKind[])
		for (const fine of [0, 1] as const) {
			const { wheel: r, axles, length, width } = made(kind).body;
			const skin = car(kind, fine).faces.filter(
				({ stuff, c }) =>
					stuff === STUFF.paint && c.every(({ p }) => p[0] > width * 0.35 && p[1] < 1.4)
			);
			const covered = (y: number, z: number) =>
				skin.some(({ c }) => {
					const side = c.map(({ p }, i) => {
						const q = c[(i + 1) % 3]!.p;
						return (q[1] - p[1]) * (z - p[2]) - (q[2] - p[2]) * (y - p[1]);
					});
					return side.every((v) => v > 1e-9) || side.every((v) => v < -1e-9);
				});
			for (const axle of axles)
				for (let i = 0; i <= 8; i++) {
					const t = Math.PI * (0.113 + (0.78 * i) / 8);
					const at = (far: number) =>
						covered(r + Math.sin(t) * far, length / 2 - axle + Math.cos(t) * far);
					expect(at(r + 0.012)).toBe(false);
					expect(at(r + 0.1) || at(r + 0.115)).toBe(true);
				}
		}
});

type Corner = [number, number, number];
/** Places on a triangle: its corners, its middle and the middles of its edges. */
const SPOTS: readonly Corner[] = [
	[1, 0, 0],
	[0, 1, 0],
	[0, 0, 1],
	[0.34, 0.33, 0.33],
	[0.5, 0.5, 0],
	[0, 0.5, 0.5],
	[0.5, 0, 0.5]
];
test('no lamp and no plate sinks into the paint, near or far', () => {
	const kinds = [...Object.keys(BODY), ...Object.keys(MORE)] as (CarKind | More)[];
	const lies = new Set<number>([STUFF.headlight, STUFF.taillight, STUFF.plate, STUFF.left]);
	for (const kind of kinds)
		for (const fine of [0, 1, 2, 3] as const) {
			const ends = car(kind, fine).faces.filter(({ c }) => Math.abs(c[0].p[2]) > 1.2);
			const facing = (f: (typeof ends)[0], s: number) =>
				!f.motion && f.c[0].p[2] * s > 0 && f.own[2] * s > 0.02;
			for (const s of [1, -1]) {
				const paint = ends
					.filter((f) => f.stuff === STUFF.paint && facing(f, s))
					.map(({ c }) => c.map(({ p }) => p) as [Corner, Corner, Corner]);
				for (const f of ends.filter((q) => lies.has(q.stuff) && facing(q, s)))
					for (const w of SPOTS) {
						const [x, y, z] = [0, 1, 2].map((k) =>
							w.reduce((n, v, i) => n + v * f.c[i]!.p[k]!, 0)
						) as Corner;
						for (const [a, b, d] of paint) {
							const flat = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
							const u = ((x - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (y - a[1])) / flat;
							const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / flat;
							if (!(u >= 0 && v >= 0 && u + v <= 1)) continue;
							const over = (z - a[2] - (b[2] - a[2]) * u - (d[2] - a[2]) * v) * s;
							if (over < 0.001) throw new Error(`${kind} ${fine}: ${over} m at ${x}, ${y}`);
						}
					}
			}
		}
});

test('a van keeps a broad band of metal between its side windows and its roof', () => {
	for (const kind of ['van', 'crew'] as const)
		for (const fine of [0, 1] as const) {
			const side = car(kind, fine).faces.filter(({ own }) => Math.abs(own[0]) > 0.9);
			const top = (stuff: number) =>
				Math.max(
					...side.filter((f) => f.stuff === stuff).flatMap(({ c }) => c.map(({ p }) => p[1]))
				);
			expect(top(STUFF.paint) - top(STUFF.glass)).toBeGreaterThan(0.35);
		}
});

test('detail is there near the eye and gone far away', () => {
	for (const [model, list] of buildModels()) {
		const triangles = list.map((g) => g.index!.count / 3);
		expect(triangles[0]!).toBeLessThan(16000);
		for (let i = 1; i < triangles.length; i++)
			expect(triangles[i]!).toBeLessThan(triangles[i - 1]! * 0.85);
		// The second degree is what most of a street is made of.
		expect(triangles[1]!).toBeLessThan(2400);
		if (kindOf(model as CarKind) in BODY) expect(triangles[4]!).toBeLessThan(40);
		for (const g of list)
			for (const v of g.attributes.position!.array)
				if (!Number.isFinite(v)) throw new Error(`${model}: a corner nowhere`);
	}
});
