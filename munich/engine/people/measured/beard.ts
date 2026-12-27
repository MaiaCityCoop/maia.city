// Beards as hair: tufts that grow out of a man's own jaw, chin and upper lip, over the ground that
// look/beard.glsl.ts paints on the skin under them. look/strands.glsl.ts cuts them into hairs.
import type { Fine } from '../models/paint';
import { MARKS, PAINT } from '../models/paint';
import { cross, type Hold, Shape, unit, type V3 } from '../models/shape';
import { B } from '../motion/bones';
import { chance } from '../random';
import { beardAt, type GROWN, roundAt } from './beard-field';
import { gradeOf, type Skin } from './contract';
import { type PeopleFile, skinOf } from './file';
import { IDS, mix, plus, soft, STRAND, told } from './hair-grow';
import { settle } from './hair-scalp';
import type { Head } from './who';

type Grown = (typeof GROWN)[number];
const HEAD: Hold = [B.head, 0, 0];
/** Numbers of tufts from here on are beards: hair of the head has all below. Five of them, because
 * the next ones would no longer count as hair: paint and mark have to stay under 1.9 together. */
const BEARD_ID = IDS;

/** Metres of hair on cheek, chin and upper lip, how far it stands off, and tufts before the eye. */
const KINDS: Record<
	Grown,
	{ cheek: number; chin: number; lip: number; rise: number; tufts: number; steps: number }
> = {
	short: { cheek: 0.008, chin: 0.013, lip: 0.009, rise: 0.4, tufts: 330, steps: 1 },
	long: { cheek: 0.014, chin: 0.036, lip: 0.014, rise: 0.45, tufts: 270, steps: 2 },
	round: { cheek: 0.008, chin: 0.018, lip: 0.011, rise: 0.4, tufts: 130, steps: 2 },
	lip: { cheek: 0.004, chin: 0.004, lip: 0.014, rise: 0.35, tufts: 60, steps: 2 }
};

type Place = { p: V3; n: V3; much: number; onLip: boolean };

/** How densely that kind of beard grows at a place. */
function manyAt(kind: Grown, [x, y, z]: V3): number {
	const { jaw, lip } = beardAt(x, y, z);
	// Tufts end where the jaw does: up the cheek single whiskers are paint, or they lie there like flakes.
	const up = Math.min(Math.max((y - (kind === 'long' ? 1.575 : 1.562)) / 0.026, 0), 1);
	const full = jaw * (Math.abs(x) > 0.03 ? 1 - up : 1);
	return kind === 'lip' ? lip : Math.max(full * (kind === 'round' ? roundAt(x, y) : 1), lip);
}

/** Tufts strewn over the skin as densely as the beard grows there: the same ones every time. */
function places(skin: Skin, kind: Grown, many: number, least: number): Place[] {
	const { points: p, normals: n, triangles: t, fields } = skin;
	const at = (from: Float32Array, k: number): V3 => [
		from[k * 3]!,
		from[k * 3 + 1]!,
		from[k * 3 + 2]!
	];
	const all: { three: [number, number, number]; share: number }[] = [];
	let sum = 0;
	for (let k = 0; k < t.length; k += 3) {
		const three: [number, number, number] = [t[k]!, t[k + 1]!, t[k + 2]!];
		const [a, b, c] = three.map((i) => at(p, i)) as [V3, V3, V3];
		if (a[1] > 1.66 || a[1] < 1.5 || a[2] > 0.01) continue;
		const red = Math.max(...three.map((i) => fields.lip[i]!));
		// Nothing on the lips, and a finger's breadth free before the ear.
		if (red > 0.45 || three.some((i) => fields.ear[i]! > 0.05)) continue;
		const own = manyAt(kind, plus(plus(plus([0, 0, 0], a, 1 / 3), b, 1 / 3), c, 1 / 3));
		if (own < least) continue;
		const side = cross(
			[b[0] - a[0], b[1] - a[1], b[2] - a[2]],
			[c[0] - a[0], c[1] - a[1], c[2] - a[2]]
		);
		sum += Math.hypot(...side) * own;
		all.push({ three, share: sum });
	}
	const out: Place[] = [];
	let k = 0;
	for (let i = 0; i < many && all.length; i++) {
		const want = ((i + 0.2 + 0.6 * chance(i, 3)) / many) * sum;
		while (k < all.length - 1 && all[k]!.share < want) k++;
		const [u, v] = [chance(i, 1), chance(i, 2)];
		const [s, r] = u + v > 1 ? [1 - u, 1 - v] : [u, v];
		const between = (from: Float32Array): V3 => {
			const [a, b, c] = all[k]!.three.map((j) => at(from, j)) as [V3, V3, V3];
			return plus(plus(plus([0, 0, 0], a, 1 - s - r), b, s), c, r);
		};
		const place = between(p);
		const { jaw, lip } = beardAt(...place);
		const much = manyAt(kind, place);
		// A triangle may reach further than the beard does.
		if (much > least - 0.09) out.push({ p: place, n: unit(between(n)), much, onLip: lip > jaw });
	}
	return out;
}

/** Which way a beard is combed: from the nose to both sides, down the cheeks, forward under the chin. */
function combed({ p, n, onLip }: Place, r: number): V3 {
	const side = Math.sign(p[0]) || 1;
	if (onLip) return [side * (0.5 + 26 * Math.abs(p[0])) + 0.25 * r, -0.75, -0.1];
	const under = soft(-0.35, -0.85, n[1]);
	return [-p[0] * 5 + 0.35 * r, mix(-1, -0.45, under), mix(-0.22, -0.75, under)];
}

function tuft(s: Shape, place: Place, kind: Grown, i: number, wide: number, steps: number): void {
	const own = KINDS[kind];
	const r = (salt: number) => chance(i + 5100, salt) * 2 - 1;
	const { p, n, much, onLip } = place;
	const chin = soft(0.034, 0.016, Math.abs(p[0])) * soft(1.572, 1.55, p[1]);
	const long =
		(onLip ? own.lip : mix(own.cheek, own.chin, chin)) * (0.8 + 0.25 * r(1)) * (0.45 + 0.55 * much);
	const comb = combed(place, r(2));
	const along = comb[0] * n[0] + comb[1] * n[1] + comb[2] * n[2];
	const way = unit(plus(comb, n, -along));
	const across = unit(cross(way, n));
	// It rises off the skin first and then lies over the tufts below it; a long one hangs.
	const lift = own.rise * 0.0085 * (0.7 + 0.35 * r(3)) * (0.35 + 0.65 * much);
	const at = (v: number): V3 => {
		const on = plus(plus(p, way, long * v), n, lift * (1 - (1 - v) ** 2));
		const hangs = chin * Math.max(long - 0.012, 0) * v * v;
		return [on[0] * (1 - 14 * hangs), on[1] - hangs * 0.5, on[2]];
	};
	const mark =
		(STRAND.own + STRAND.width * (wide > 0.011 ? 1 : 0) + STRAND.id * (BEARD_ID + (i % 5))) / MARKS;
	const light = 0.82 + 0.18 * r(4);
	const rows = Array.from({ length: steps + 1 }, (_, k) => {
		const v = k / steps;
		const here = at(v);
		const [e, f] = [at(Math.max(v - 0.2, 0)), at(Math.min(v + 0.2, 1))];
		const run = unit([f[0] - e[0], f[1] - e[1], f[2] - e[2]]);
		const half = (wide / 2) * (1 - 0.35 * v) * (0.9 + 0.4 * r(5));
		const out = unit(plus(n, [0, 0.35, 0], 1));
		return [-1, 1].map((q) => {
			const m = unit(plus(out, across, 0.4 * q));
			const c = { paint: PAINT.hair, hold: HEAD, mark, shade: light * mix(0.8, 1, v) };
			return {
				p: plus(here, across, half * q),
				n: m,
				...c,
				told: told(run, m, q < 0 ? 0 : 1, 0.08 + 0.84 * v)
			};
		});
	});
	for (let k = 0; k < steps; k++) {
		const [[a, b], [c, d]] = [rows[k]!, rows[k + 1]!] as [(typeof rows)[0], (typeof rows)[0]];
		s.corners.push(a!, b!, d!, a!, d!, c!);
	}
}

/** The skin of the head asked for last, in each grade: four beards are made on every one. */
let last: { of: Head['shares'] | null; skins: Map<Fine, Skin> } = { of: null, skins: new Map() };
function skinNow(file: PeopleFile, { kind, shares }: Head, fine: Fine): Skin {
	if (last.of !== shares) last = { of: shares, skins: new Map() };
	const had = last.skins.get(fine);
	if (had) return had;
	const skin = settle(file, skinOf(file, 'head', kind, shares, gradeOf(fine)));
	last.skins.set(fine, skin);
	return skin;
}

export function beardFrom(
	file: PeopleFile,
	{ kind, shares }: Head,
	grown: Grown,
	fine: Fine
): Shape {
	const s = new Shape().with(PAINT.hair, HEAD);
	const skin = skinNow(file, { kind, shares }, fine);
	const own = KINDS[grown];
	const many = Math.round(own.tufts * (fine === 'closest' ? 1 : fine ? 0.36 : 0.07));
	const wide = fine === 'closest' ? 0.0068 : fine ? 0.0135 : 0.024;
	const steps = fine === 'closest' ? own.steps : 1;
	// On larger triangles they keep further inside, or some would hang under the chin on bare skin.
	const least = fine === 'closest' ? 0.34 : 0.55;
	places(skin, grown, many, least).forEach((place, i) => {
		// Under the chin the wide ones would hang down one by one: there the ground is enough.
		if (fine === 'closest' || place.n[1] > -0.45) tuft(s, place, grown, i, wide, steps);
	});
	return s;
}
