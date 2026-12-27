// Heads: neck, skull and face as one skin laid over a field of bone, muscle and gristle, with ears
// and, before the eye, real lids around a real ball. Brows, lips and beards get their colour in the
// shader, which also gives every seed proportions of its own (heads.glsl.ts). Seven people sat for
// it, none of them real.
import { B } from '../motion/bones';
import { ear } from './ear';
import { ball, inEye, lids } from './eyes';
import { trunkOf } from './grow/anatomy';
import { type Face, HeadField, MOUTH } from './grow/face';
import { soft } from './grow/field';
import { headHold } from './grow/holds';
import { CROWN, type Grade, type Laid, laid, type Tag } from './grow/mask';
import { HEADS, HEADS_OF, isMeasured, measuredHead } from '../measured';
import { FACE_MARK, type Fine, MARKS, PAINT } from './paint';
import { Shape, type V3 } from './shape';

export { type Hair, hairOf, HEM } from './hair';

export const FACES: readonly Face[] = [
	{ sex: 'man' },
	{ sex: 'man', jaw: 0.7, chin: 0.5, nose: 0.5, wings: 0.7, brow: 1, cheek: -0.4, full: 0.35 },
	{
		sex: 'man',
		jaw: -0.4,
		chin: 0.4,
		nose: 1.5,
		wings: 0.9,
		brow: 0.7,
		full: 0.1,
		lips: -1,
		old: true
	},
	{ sex: 'woman' },
	{ sex: 'woman', jaw: 0.25, chin: -0.5, nose: -0.6, wings: 0.4, cheek: 0.8, full: 0.3, lips: 0.8 },
	{ sex: 'woman', jaw: 0.3, chin: 0.2, nose: 0.6, wings: 0.4, full: 0.7, lips: -0.9, old: true },
	{
		sex: 'woman',
		jaw: 0.4,
		chin: -1.2,
		nose: -1.8,
		wings: -0.6,
		cheek: 0.3,
		full: 0.6,
		child: true
	}
];
/** Which of them men, women and children take turns with. */
export const FACES_OF = {
	man: [0, 1],
	oldMan: [2],
	woman: [3, 4],
	oldWoman: [5],
	child: [6]
} as const;

/** The faces of the body this city shows (measured/switch.ts), and how many there can be. */
export const facesOf = (who: keyof typeof FACES_OF): readonly number[] =>
	isMeasured() ? HEADS_OF[who] : FACES_OF[who];
export const FACE_COUNT = Math.max(FACES.length, HEADS.length);

const GRADE = (fine: Fine): Grade => (fine === 'closest' ? 'closest' : fine ? 'fine' : 'plain');
/** Rows from the line between the lips down go along with the jaw. */
const JAW = new Set<Tag>(['lower']);

/**
 * Under a collar the skin keeps clear of the cloth, and under hair, which starts behind the ears,
 * of the hair.
 */
function tucked([x, y, z]: V3, fine: Fine): V3 {
	const far = Math.hypot(x, z - 0.012) || 1;
	const front = (0.012 - z) / far / 2 + 0.5;
	const inn =
		(fine ? 0.007 : 0.02) * soft(1.475, 1.43, y) +
		0.0035 * soft(1.575, 1.6, y) * soft(0.45, 0.3, front) * soft(1.76, 1.74, y);
	const k = 1 - inn / far;
	return [x * k, y, 0.012 + (z - 0.012) * k];
}

/** Rings of corners; triangles that meet in one share it. */
type Corner = Shape['corners'][number];
type Skin = Corner[][];

function skinned(field: HeadField, rings: readonly Laid[], fine: Fine, code: number): Skin {
	const fuzz = fine === 'closest' ? 0.0014 : fine ? 0.003 : 0.006;
	const lipLine = rings.findIndex((r) => r.tag === 'upper');
	const at = (p: V3, n: V3, shade: number, mark: number): Corner => ({
		...{ p, n, shade, mark },
		paint: PAINT.skin,
		hold: headHold(p)
	});
	return rings.map(({ tag, points }, r) => {
		const across = points.length;
		const half = across / 2;
		const own = points.slice(0, half + 1).map((p) => {
			// Few corners stand round a mouth further off: one that looks into the crease between the
			// lips would smear its shade over half a cheek. The line itself is painted there.
			const lips = fine !== 'closest' && Math.abs(p[1] - MOUTH) < 0.014 && p[2] < -0.05;
			const n = field.out(p, lips ? 0.01 : fuzz);
			const jaw = r < lipLine && p[1] > 1.53 && (JAW.has(tag!) || p[1] < 1.59);
			const mark = code + (jaw ? FACE_MARK.jaw : 0) + (tag === 'up' ? FACE_MARK.lid : 0);
			return at(tucked(p, fine), n, Math.max(field.open(p, n), lips ? 0.85 : 0), mark / MARKS);
		});
		// The left half is the right one in a mirror: what comes after the front runs back to the nape.
		const twin = own.slice(1, -1).reverse();
		return [
			...own,
			...twin.map(({ p, n, shade, mark }) =>
				at([-p[0], p[1], p[2]], [-n[0], n[1], n[2]], shade, mark ?? 0)
			)
		];
	});
}

/** Four corners between two rings, cut along the shorter way, so that no crease runs against the face. */
function square(p: Corner, q: Corner, t: Corner, u: Corner): Corner[] {
	const [one, two] = [
		Math.hypot(p.p[0] - t.p[0], p.p[1] - t.p[1], p.p[2] - t.p[2]),
		Math.hypot(q.p[0] - u.p[0], q.p[1] - u.p[1], q.p[2] - u.p[2])
	];
	return one <= two ? [p, q, t, p, t, u] : [p, q, u, q, t, u];
}
/** The strip between a chain of many corners and the two that go on for them; no gap opens. */
function fan(many: readonly Corner[], a: Corner, b: Corner, isBelow: boolean): Corner[] {
	const middle = many.length >> 1;
	const out: Corner[] = isBelow ? [many[middle]!, b, a] : [a, b, many[middle]!];
	for (let i = 0; i + 1 < many.length; i++) {
		const [one, two, end] = [many[i]!, many[i + 1]!, i < middle ? a : b];
		out.push(...(isBelow ? [one, two, end] : [end, two, one]));
	}
	return out;
}

function sew(s: Shape, skin: Skin, rings: readonly Laid[], open: boolean): void {
	const across = skin[0]!.length;
	const every = Array.from({ length: across }, (_, i) => i);
	for (let r = 0; r + 1 < skin.length; r++) {
		const [low, high] = [skin[r]!, skin[r + 1]!];
		const [fewLow, fewHigh] = [rings[r]!.few, rings[r + 1]!.few];
		const kept = fewLow ?? fewHigh ?? every;
		for (const [k, i] of kept.entries()) {
			const j = kept[(k + 1) % kept.length]!;
			const [a, b] = [rings[r]!.degrees[i]!, rings[r]!.degrees[j]!];
			if (open && rings[r]!.tag === 'low' && inEye(a) && inEye(b) && a * b > 0) continue;
			const chain = (ring: Skin[0]) =>
				Array.from({ length: ((j - i + across) % across) + 1 }, (_, n) => ring[(i + n) % across]!);
			let three: Corner[];
			if (!fewLow === !fewHigh) three = square(low[i]!, low[j]!, high[j]!, high[i]!);
			else if (fewHigh) three = fan(chain(low), high[i]!, high[j]!, true);
			else three = fan(chain(high), low[i]!, low[j]!, false);
			s.corners.push(...three);
		}
	}
	const top = skin.at(-1)!;
	const crown: Corner = { ...top[0]!, p: CROWN, n: [0, 1, 0], shade: 1, hold: headHold(CROWN) };
	const last = rings.at(-1)!.few ?? every;
	for (const [k, i] of last.entries())
		s.corners.push(top[i]!, top[last[(k + 1) % last.length]!]!, crown);
}

export function headOf(fine: Fine, face = 0): Shape {
	if (isMeasured()) return measuredHead(fine, face);
	const f = FACES[face] ?? FACES[0]!;
	const grade = GRADE(fine);
	const open = grade === 'closest';
	const field = new HeadField(f, trunkOf(f.sex));
	const wide = f.old ? 0.86 : f.child ? 1.12 : f.sex === 'woman' ? 1.05 : 0.97;
	const code =
		(f.sex === 'man' ? FACE_MARK.man : 0) +
		(f.old ? FACE_MARK.old : 0) +
		(open ? FACE_MARK.eyes : 0) +
		(f.child ? FACE_MARK.child : 0);
	const s = new Shape().with(PAINT.skin, [B.head, 0, 0]).marked(code / MARKS);
	const rings = laid(field, grade, wide);
	const skin = skinned(field, rings, fine, code);
	sew(s, skin, rings, open);
	for (const side of [1, -1]) ear(s, side, fine);
	if (open) {
		const [low, up] = ['low', 'up'].map((tag) => rings.find((r) => r.tag === tag)!);
		lids(s, low!, up!, code, f.sex === 'man' ? 0.0042 : 0.0062);
		for (const side of [1, -1]) ball(s, side, true);
	}
	return s;
}
