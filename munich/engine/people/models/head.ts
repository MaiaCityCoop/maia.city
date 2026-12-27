// Heads: neck, skull and face as one skin over a field of brow, cheekbones, nose, lips, jaw and
// chin, with ears and eyeballs. Eyes, brows and lips get their colour in the shader, which also
// opens the lids. Seven people sat for it, none of them real.
import { B } from '../motion/bones';
import { FACE_MARK, type Fine, MARKS, PAINT } from './paint';
import { type Hold, oval, type Ring, Shape, type V3 } from './shape';
import { earOf, type Face, headOf as swellings, SKULL, trunkOf } from './grow/anatomy';
import { Field, soft } from './grow/field';
import { headHold } from './grow/holds';
import { wrap } from './grow/wrap';

export { type Hair, hairOf, HEM } from './hair';

export const FACES: readonly Face[] = [
	{ sex: 'man' },
	{ sex: 'man', jaw: 0.9, chin: 0.5, nose: 0.4, wings: 0.8, brow: 1, cheek: -0.4, full: 0.3 },
	{ sex: 'man', jaw: -0.3, chin: 0.2, nose: 1.2, wings: 0.7, brow: 0.6, full: 0.8, old: true },
	{ sex: 'woman' },
	{ sex: 'woman', jaw: 0.6, chin: -0.5, nose: -0.6, wings: 0.4, cheek: 0.8, full: 0.6 },
	{ sex: 'woman', jaw: 0.2, chin: 0.3, nose: 0.7, wings: 0.3, full: 0.7, old: true },
	{ sex: 'woman', jaw: 0.5, chin: -1, nose: -1.4, wings: -0.2, cheek: 0.4, full: 0.7 }
];
/** Which of them men, women and children take turns with. */
export const FACES_OF = {
	man: [0, 1],
	oldMan: [2],
	woman: [3, 4],
	oldWoman: [5],
	child: [6]
} as const;

const ROWS = [
	...[1.375, 1.41, 1.44, 1.462, 1.485, 1.508, 1.526, 1.538, 1.546, 1.553, 1.56, 1.567, 1.573],
	...[1.579, 1.5845, 1.5885, 1.5915, 1.5955, 1.601, 1.607, 1.613, 1.619, 1.6255, 1.632, 1.6385],
	...[1.6445, 1.65, 1.656, 1.662, 1.668, 1.675, 1.683, 1.695, 1.71, 1.727, 1.743, 1.7555, 1.7625]
];
/** For a street's width: throat, chin, mouth, tip of the nose, eyes, brow, crown. */
const PLAIN = [
	1.4, 1.46, 1.52, 1.552, 1.572, 1.5905, 1.607, 1.6225, 1.638, 1.656, 1.676, 1.705, 1.735, 1.757
];

const SHOULDERS: Record<Face['sex'], Field> = {
	man: new Field([...trunkOf('man'), SKULL]),
	woman: new Field([...trunkOf('woman'), SKULL])
};

export function headOf(fine: Fine, face = 0): Shape {
	const f = FACES[face] ?? FACES[0]!;
	const close = fine === 'closest';
	const field = new Field([...trunkOf(f.sex), ...swellings(f)]);
	const code =
		(f.sex === 'man' ? FACE_MARK.man : 0) +
		(f.old ? FACE_MARK.old : 0) +
		(fine ? FACE_MARK.eyes : 0);
	const s = new Shape().with(PAINT.skin).marked(code / MARKS);
	const rings = wrap({
		field,
		whole: field,
		rows: close
			? ROWS
			: fine
				? ROWS.filter((y, i) => i % 2 === 0 || (y > 1.58 && y < 1.66))
				: PLAIN,
		sides: close ? 46 : fine ? 30 : 14,
		dense: fine ? 0.6 : 0.35,
		axis: (y) => [0, 0.014 - 0.02 * soft(1.5, 1.6, y) + 0.016 * soft(1.68, 1.76, y)],
		most: (y) => (y < 1.5 ? 0.116 : 0.2),
		// Under a collar the skin keeps clear of the cloth.
		ease: (y, front) =>
			-0.007 * soft(1.475, 1.44, y) - 0.012 * soft(1.53, 1.495, y) * soft(0.93, 0.8, front),
		hold: headHold,
		melts: 0
	});
	// Shoulders and collar darken the throat.
	for (const ring of rings)
		ring.shades = ring.points.map((p, i) => {
			const n = ring.normals![i]!;
			return p[1] > 1.6
				? ring.shades![i]!
				: Math.min(ring.shades![i]!, SHOULDERS[f.sex].open(p, n));
		});
	const top = rings[rings.length - 1]!;
	const crown: Ring = {
		points: top.points.map((): V3 => [0, 1.7645, 0.012]),
		normals: top.points.map((): V3 => [0, 1, 0]),
		holds: top.holds!
	};
	s.loft([...rings, crown]);
	for (const side of [1, -1]) ear(s, side, fine);
	if (fine) for (const side of [1, -1]) eye(s, side, close);
	return s;
}

const EAR = new Field(earOf());
function ear(s: Shape, side: number, fine: Fine): void {
	const list =
		fine === 'closest' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : fine ? [0, 2, 4, 6, 8] : [0, 4, 8];
	const own = (): Hold => [B.head, 0, 0];
	s.loft(
		wrap({
			field: EAR,
			rows: list.map((i) => [1.612, 1.617, 1.624, 1.633, 1.644, 1.655, 1.665, 1.671, 1.6745][i]!),
			sides: fine === 'closest' ? 10 : fine ? 7 : 4,
			axis: (y) => [side * 0.0735, 0.0045 + (y - 1.612) * 0.17],
			most: () => 0.028,
			hold: own,
			melts: 0
		})
	);
}

/** The front half of an eyeball. The lids lie a millimetre before it. */
function eye(s: Shape, side: number, close: boolean): void {
	const [sides, rows, r] = [close ? 10 : 7, close ? 5 : 3, 0.0118];
	const at: V3 = [side * 0.031, 1.653, -0.0732];
	const mark = s.mark;
	s.with(PAINT.eye, [B.head, 0, 0]).marked((side > 0 ? 1 : 0) / MARKS);
	// Rings from the rim to the pupil, seen from the front.
	s.loft(
		Array.from({ length: rows + 1 }, (_, k): Ring => {
			const a = (k / rows) * Math.PI * 0.5;
			const [out, ahead] = [Math.cos(a) * r, Math.sin(a) * r];
			const points = oval([0, 0, 0], out, out, sides, 2).map(
				([x, , z]): V3 => [at[0] + x, at[1] + z, at[2] - ahead]
			);
			return {
				points,
				normals: points.map(([x, y, z]): V3 => [(x - at[0]) / r, (y - at[1]) / r, (z - at[2]) / r])
			};
		})
	);
	s.with(PAINT.skin).marked(mark);
}
