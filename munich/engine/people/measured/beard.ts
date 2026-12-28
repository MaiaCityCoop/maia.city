// Beards as hair: tufts that grow out of a man's own jaw, chin and upper lip, over the ground that
// look/beard.glsl.ts paints on the skin under them. look/strands.glsl.ts cuts them into hairs.
import type { Fine } from '../models/paint';
import { MARKS, PAINT } from '../models/paint';
import { headHold } from '../models/grow/holds';
import { cross, Shape, unit, type V3 } from '../models/shape';
import { chance } from '../random';
import { beardAt, type GROWN, roundAt } from './beard-field';
import { gradeOf, type Skin } from './contract';
import { type PeopleFile, skinOf } from './file';
import { IDS, mix, plus, soft, STRAND, told } from './hair-grow';
import { settle } from './hair-scalp';
import type { Head } from './who';

type Grown = (typeof GROWN)[number];
/** Numbers of tufts from here on are beards: hair of the head has all below. Five of them, because
 * the next ones would no longer count as hair: paint and mark have to stay under 1.9 together. */
const BEARD_ID = IDS;

/** Metres of hair on cheek, chin and upper lip, how far it stands off, tufts before the eye, and how
 * many of single whiskers lie past the line where the paint of its ground ends. */
type Own = Record<'cheek' | 'chin' | 'lip' | 'rise' | 'tufts' | 'steps' | 'loose', number>;
const KINDS: Record<Grown, Own> = {
	short: { cheek: 0.008, chin: 0.013, lip: 0.009, rise: 0.4, tufts: 235, steps: 1, loose: 205 },
	long: { cheek: 0.015, chin: 0.033, lip: 0.014, rise: 0.45, tufts: 176, steps: 2, loose: 102 },
	round: { cheek: 0.008, chin: 0.018, lip: 0.011, rise: 0.4, tufts: 125, steps: 2, loose: 80 },
	lip: { cheek: 0.004, chin: 0.004, lip: 0.014, rise: 0.35, tufts: 60, steps: 2, loose: 0 }
};

type Place = { p: V3; n: V3; much: number; onLip: boolean };
type Many = (p: V3) => number;

/** How densely that kind of beard grows at a place. */
function manyAt(kind: Grown, [x, y, z]: V3): number {
	const { jaw, lip } = beardAt(x, y, z);
	// Tufts end where the jaw does: up the cheek single whiskers are paint, or they lie there like flakes.
	const up = Math.min(Math.max((y - (kind === 'long' ? 1.575 : 1.562)) / 0.026, 0), 1);
	const full = jaw * (Math.abs(x) > 0.03 ? 1 - up : 1);
	return kind === 'lip' ? lip : Math.max(full * (kind === 'round' ? roundAt(x, y) : 1), lip);
}

/** Metres past the paint in which whiskers get fewer and fewer. */
const FADES = 0.019;
/** Tufts keep to where the beard is at least that dense; on large triangles further inside. */
const LEAST = { closest: 0.34, fine: 0.55 };
/**
 * How many single whiskers grow at a place: past the edge of the paint on cheek and neck fewer and
 * fewer, and up the cheek also on the paint, which would lie there without a hair.
 */
const looseAt =
	(kind: Grown): Many =>
	([x, y, z]) => {
		const round = kind === 'round';
		// Round the mouth it ends sideways, elsewhere up the cheek and down the neck.
		const ground = (off: number) =>
			round
				? beardAt(x, y, z).jaw * roundAt(Math.max(Math.abs(x) - off, 0), y)
				: Math.max(beardAt(x, y - off, z).jaw, beardAt(x, y + off, z).jaw);
		if (ground(0) > 0.3) return manyAt(kind, [x, y, z]) < LEAST.closest ? 0.24 : 0;
		let off = 0;
		while (off < FADES && ground(off) < 0.3) off += 0.001;
		return Math.max(1 - off / FADES, 0) ** 2;
	};

/** Tufts strewn over the skin as densely as the beard grows there: the same ones every time. */
function places(skin: Skin, manyHere: Many, many: number, least: number): Place[] {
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
		const own = manyHere(plus(plus(plus([0, 0, 0], a, 1 / 3), b, 1 / 3), c, 1 / 3));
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
		const much = manyHere(place);
		// A triangle may reach further than the beard does.
		if (much > least - 0.09) out.push({ p: place, n: unit(between(n)), much, onLip: lip > jaw });
	}
	return out;
}

/** Which way a beard is combed: from the nose to both sides, down the cheeks, forward under the chin. */
function combed({ p, n, onLip }: Place, r: number, kind: Grown): V3 {
	const side = Math.sign(p[0]) || 1;
	if (onLip) {
		// At the corners of the mouth it turns down into the beard; alone it runs out in two points.
		const turns = kind === 'lip' ? 0 : soft(0.011, 0.025, Math.abs(p[0]));
		const out = (0.5 + 26 * Math.abs(p[0])) * mix(1, 0.12, turns);
		return [side * out + 0.25 * r, mix(-0.75, -1.2, turns), -0.1];
	}
	const under = soft(-0.35, -0.85, n[1]);
	// A long one is too heavy to stand out ahead.
	const ahead = kind === 'long' ? -0.35 : -0.75;
	return [-p[0] * 5 + 0.35 * r, mix(-1, -0.45, under), mix(-0.22, ahead, under)];
}

/** How much a place belongs to the chin, where a beard is longest. */
const onChin = ([x, y]: V3) => soft(0.034, 0.016, Math.abs(x)) * soft(1.572, 1.55, y);

function tuft(s: Shape, place: Place, kind: Grown, i: number, wide: number, steps: number): void {
	const own = KINDS[kind];
	const r = (salt: number) => chance(i + 5100, salt) * 2 - 1;
	const { p, n, much, onLip } = place;
	// It goes along with the skin it grows on: under the jaw that stays with the neck a little.
	const hold = headHold(p);
	const chin = onChin(p);
	const long =
		(onLip ? own.lip : mix(own.cheek, own.chin, chin)) * (0.8 + 0.25 * r(1)) * (0.45 + 0.55 * much);
	const comb = combed(place, r(2), kind);
	const along = comb[0] * n[0] + comb[1] * n[1] + comb[2] * n[2];
	const way = unit(plus(comb, n, -along));
	const across = unit(cross(way, n));
	// It rises off the skin first and then lies over the tufts below it; a long one hangs.
	const hang = (kind === 'long' ? 0.8 : 0.5) * long * underJaw(place);
	const lift =
		own.rise *
			(onLip && kind !== 'lip' ? 0.0055 : 0.0085) *
			(0.7 + 0.35 * r(3)) *
			(0.35 + 0.65 * much) +
		hang;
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
			const c = { paint: PAINT.hair, hold, mark, shade: light * mix(0.8, 1, v) };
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
		// The last piece runs out in a point, to one side or the other, and on the lip always down.
		const tip = (onLip ? d!.p[1] < c!.p[1] : i % 2) ? d! : c!;
		if (k === steps - 1) s.corners.push(a!, b!, tip);
		else s.corners.push(a!, b!, d!, a!, d!, c!);
	}
}

/** How far under the jaw a place lies: there hair hangs off the skin instead of lying on it. */
const underJaw = ({ n }: Place) => soft(-0.15, -0.6, n[1]);

/** A single whisker: one pointed triangle, finer the further out it grows. */
function whisker(s: Shape, place: Place, i: number): void {
	const r = (salt: number) => chance(i + 9400, salt) * 2 - 1;
	const { p, n, much } = place;
	const hold = headHold(p);
	const comb = combed(place, r(2) * 1.8, 'short');
	const along = comb[0] * n[0] + comb[1] * n[1] + comb[2] * n[2];
	const way = unit(plus(unit(plus(comb, n, -along)), n, 0.12 + 0.7 * underJaw(place)));
	const across = unit(cross(way, n));
	const [long, half] = [mix(0.005, 0.0095, much) * (1 + 0.35 * r(1)), mix(0.0003, 0.0007, much)];
	const mark = (STRAND.own + STRAND.id * (BEARD_ID + (i % 5))) / MARKS;
	const out = unit(plus(n, [0, 0.35, 0], 1));
	const corner = (q: number, v: number) => ({
		p: plus(plus(plus(p, way, long * v), n, 0.0003), across, half * q),
		n: out,
		...{ paint: PAINT.hair, hold, mark, shade: 1 },
		told: told(way, out, q < 0 ? 0 : 1, 0.2 + 0.5 * v)
	});
	s.corners.push(corner(-1, 0), corner(1, 0), corner(i % 2 ? 0.2 : -0.2, 1));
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
	const s = new Shape().with(PAINT.hair);
	// From ten metres on the ground of it, which is painted on the skin, is beard enough.
	if (!fine) return s;
	const skin = skinNow(file, { kind, shares }, fine);
	const own = KINDS[grown];
	const many = Math.round(own.tufts * (fine === 'closest' ? 1 : 0.18));
	const wide = fine === 'closest' ? 0.0078 : 0.0185;
	// On larger triangles they keep further inside, or some would hang under the chin on bare skin.
	const least = fine === 'closest' ? LEAST.closest : LEAST.fine;
	places(skin, (p) => manyAt(grown, p), many, least).forEach((place, i) => {
		// Under the chin the wide ones would hang down one by one: there the ground is enough.
		if (fine !== 'closest' && place.n[1] <= -0.45) return;
		// Only what is long enough to hang bends on its way.
		const bends = fine === 'closest' && (place.onLip || onChin(place.p) > 0.05);
		tuft(s, place, grown, i, wide, bends ? own.steps : 1);
	});
	// From some metres on single whiskers are finer than the picture.
	if (fine === 'closest')
		places(skin, looseAt(grown), own.loose, 0.05).forEach((place, i) => whisker(s, place, i));
	return s;
}
