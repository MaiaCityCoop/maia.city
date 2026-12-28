// Clothes of the measured crowd, cut over the smooth hull of the body. Cloth rests on shoulders,
// chest, blades, belly and seat and falls from there; a sleeve is set in on the bone of the
// shoulder, on the very plane the trunk is cut along, so that neither stands off the other.
import { B } from '../motion/bones';
import { type FoldName, heightAt } from '../look/folds';
import type { Sex } from '../models/grow/anatomy';
import { soft } from '../models/grow/field';
import { armHold } from '../models/grow/holds';
import { hem, rounds } from '../models/grow/wrap';
import type { Fine } from '../models/paint';
import { type Hold, type Ring, type Shape, unit, type V3 } from '../models/shape';
import type { Kind } from './contract';
import { form, yoke } from '.';
import { type Around, Hulled } from './cloth-field';
import { clipped, type Corner } from './skin';

const kept = new Map<string, Hulled>();
/** The body under a garment; asked for by every cut, made once. */
export function body(
	kind: Kind,
	around: Around,
	alone: 'arm' | 'trunk' | '' = '',
	padded = false
): Hulled {
	const key = `${kind} ${Object.keys(around)} ${alone} ${padded}`;
	const neck = kind.startsWith('woman') ? 0.057 : 0.066;
	if (!kept.has(key))
		kept.set(key, new Hulled(form(kind), yoke(kind), around, alone, neck, padded));
	return kept.get(key)!;
}
const ALL: Around = { trunk: true, arms: true, legs: true, head: true };
/** Everything that throws shade on what is worn. */
export const wholeBody = (kind: Kind) => body(kind, ALL);

/** The armhole: a plane that leans out from the armpit to the bone of the shoulder. */
const PIT = { x: 0.162, y: 1.335 } as const;
const TIP: Record<Sex, number> = { man: 0.189, woman: 0.18 };
const TOP = 1.458;
/** The way along the armhole upwards, and how far a point is on the trunk's side of it. */
function armhole(sex: Sex) {
	const [dx, dy] = [TIP[sex] - PIT.x, TOP - PIT.y];
	const long = Math.hypot(dx, dy);
	const [ux, uy] = [dx / long, dy / long];
	return {
		lean: Math.atan2(uy, ux),
		inside: ([x, y]: V3) =>
			-(Math.abs(x) - PIT.x) * uy + (y - PIT.y) * ux + 3 * Math.max(PIT.y - y, 0)
	};
}

/** Share of the arm in what moves a point near the armhole: half on it, all or none a hand away. */
const shareOf = (sex: Sex, p: V3) =>
	soft(-0.055, 0.055, -armhole(sex).inside(p)) * soft(PIT.y - 0.03, PIT.y + 0.03, p[1]);

/** On the seam the arm's bone comes first, so that a broad build moves both sides of it alike. */
function atSeam(sex: Sex, p: V3, own: Hold, isEdge: boolean): Hold {
	if (p[1] < 1.3) return own;
	const [chest, upper] = [B.chest, p[0] < 0 ? B.upperL : B.upperR];
	const share = shareOf(sex, p);
	return isEdge ? [upper, chest, 1 - share] : [chest, upper, share];
}

/** Whether two of three corners are one place. */
const isFlat = (a: V3, b: V3, c: V3) =>
	[a, b, c].some((p, k, all) => all[(k + 1) % 3]!.every((v, n) => Math.abs(v - p[n]!) < 1e-6));

/** Heights a trunk needs a row at, so that its arms' holes end sharp at the armpit. */
export const PIT_ROWS = [PIT.y - 0.004, PIT.y + 0.024] as const;

const between = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** From afar the edge of a hole needs no corner that lies hardly `beside` the line past it. */
function fewer(
	s: Shape,
	cuts: [Corner, Corner][],
	old: readonly Corner[],
	beside: number
): [Corner, Corner][] {
	const same = (a: Corner, b: Corner) => between(a.p, b.p) < 1e-4;
	let left = cuts;
	for (const [v] of cuts) {
		const [to, from] = [left.find((c) => same(c[1], v)), left.find((c) => same(c[0], v))];
		if (!to || !from || old.some((c) => same(c, v))) continue;
		const [u, w] = [to[0], from[1]];
		const [a, b, c] = [between(u.p, v.p), between(v.p, w.p), between(u.p, w.p)];
		// Heron: the height of the triangle over the line past the corner.
		const half = (a + b + c) / 2;
		const area = Math.sqrt(Math.max(half * (half - a) * (half - b) * (half - c), 0));
		if ((2 * area) / (c || 1) > beside) continue;
		const near = a < b ? u : w;
		for (const [i, own] of s.corners.entries())
			if (same(own, v)) s.corners[i] = { ...own, p: near.p, n: near.n, hold: near.hold };
		left = [...left.filter((cut) => cut !== to && cut !== from), [u, w]];
	}
	const whole = s.corners.splice(0);
	for (let k = 0; k < whole.length; k += 3)
		if (!isFlat(whole[k]!.p, whole[k + 1]!.p, whole[k + 2]!.p))
			s.corners.push(...whole.slice(k, k + 3));
	return left;
}

/**
 * Cuts the arms' holes into a trunk and tells the cloth along them which bones it follows. Sleeve and
 * trunk never quite meet when an arm swings, so the holes are shut with a dark lid behind the seam.
 * Corners nearer to the line than `snap` count as lying on it, or it would leave slivers.
 */
export function openArms(s: Shape, sex: Sex, field: Hulled, snap = 0, beside = 0): void {
	const hole = armhole(sex);
	const inside = (p: V3) => (Math.abs(hole.inside(p)) < snap ? 0 : hole.inside(p));
	const all = s.corners.splice(0);
	const cuts: [Corner, Corner][] = [];
	for (let i = 0; i < all.length; i += 3) {
		const three = all.slice(i, i + 3) as Corner[];
		const kept = clipped(three, inside);
		const left = kept.map((c): Corner => {
			const isEdge = c.p[1] > PIT.y - 0.01 && inside(c.p) < 0.004;
			const hold = atSeam(sex, c.p, c.hold, isEdge);
			return { ...c, hold, n: isEdge ? field.out(c.p) : c.n };
		});
		for (let k = 0; k < left.length; k += 3)
			if (!isFlat(left[k]!.p, left[k + 1]!.p, left[k + 2]!.p))
				s.corners.push(...left.slice(k, k + 3));
		if (!left.length || three.every((c) => inside(c.p) >= 0)) continue;
		// What is left has three or four corners in a row; two neighbours of them lie on the cut.
		const ring = left.length > 3 ? [0, 1, 2, 5] : [0, 1, 2];
		const [round, onCut] = [ring.map((j) => left[j]!), ring.map((j) => !three.includes(kept[j]!))];
		const k = onCut.findIndex((v, j) => v && onCut[(j + 1) % round.length]);
		if (k >= 0) cuts.push([round[k]!, round[(k + 1) % round.length]!]);
	}
	const edge = snap ? fewer(s, cuts, all, beside) : cuts;
	for (const side of [-1, 1]) {
		const own = edge.filter(([a]) => a.p[0] * side > 0);
		const mean = (k: 0 | 1 | 2) => own.reduce((sum, [a]) => sum + a.p[k], 0) / own.length;
		const p: V3 = [mean(0), mean(1), mean(2)];
		const hold: Hold = [B.chest, side < 0 ? B.upperL : B.upperR, 0.5];
		for (const [a, b] of own)
			if (!snap) s.corners.push(b, a, { ...a, p, hold, n: [side, 0, 0], shade: 0.5 });
			else if (!isFlat(a.p, b.p, own[0]![0].p)) s.corners.push(b, a, own[0]![0]);
	}
}

export type SleeveCut = {
	/** Where it ends, and how much air it has at the shoulder, on the arm and at its hem. */
	from: number;
	top: number;
	ease: number;
	flare: number;
	/** Metres it may come in per metre it hangs down. */
	hang: number;
	/** Share of the fold map its points follow. */
	folds: number;
	/** Where it begins, when that is not the shoulder. */
	to?: number;
	/** Sewn to a jacket or a coat, which has pads on its shoulders. */
	padded?: true;
};
/** A bare arm for the distance: the skin's own net has too few corners there to stay in a sleeve. */
export const bareArm = (from: number, to: number): SleeveCut => ({
	...{ from, to, top: -0.0075, ease: -0.0075, flare: 0, hang: 9, folds: 0 }
});
export const CUTS: Record<'long' | 'thick' | 'short' | 'none', Record<Sex, SleeveCut>> = {
	long: {
		man: { from: 0.888, top: 0.003, ease: 0.004, flare: 0, hang: 0.1, folds: 0.7 },
		woman: { from: 0.893, top: 0.002, ease: 0.002, flare: 0, hang: 0.12, folds: 0.6 }
	},
	thick: {
		man: { from: 0.88, top: 0.01, ease: 0.011, flare: 0.002, hang: 0.12, folds: 0.5, padded: true },
		woman: {
			from: 0.885,
			top: 0.009,
			ease: 0.008,
			flare: 0.002,
			hang: 0.13,
			folds: 0.5,
			padded: true
		}
	},
	short: {
		man: { from: 1.235, top: 0.003, ease: 0.006, flare: 0.004, hang: 0.05, folds: 0.4 },
		woman: { from: 1.29, top: 0.002, ease: 0.003, flare: 0.003, hang: 0.05, folds: 0.3 }
	},
	// What has no sleeves is cut a hand over the shoulder, as many tops for women are.
	none: {
		man: { from: 1.338, top: 0.002, ease: 0.004, flare: 0.004, hang: 0.05, folds: 0 },
		woman: { from: 1.343, top: 0.002, ease: 0.003, flare: 0.004, hang: 0.05, folds: 0 }
	}
};
/** Turns of the planes over the shoulder, as shares of the way from the armhole to level. */
const TURNS = {
	padded: [0, 0.24, 0.52, 0.84],
	closest: [0, 0.36, 0.8],
	fine: [0, 0.62],
	plain: [0, 0.7]
};
const LOWER = {
	closest: [1.285, 1.23, 1.18, 1.14, 1.1, 1.035, 0.965],
	fine: [1.2, 1.1],
	plain: [1.12]
};
const SIDES = { closest: 13, fine: 7, plain: 5 };
export const gradeName = (fine: Fine) => (fine === 'closest' ? fine : fine ? 'fine' : 'plain');

/** The middle of a hanging right arm. */
const middle = (y: number): readonly [number, number] => [
	y > 1.15 ? 0.183 + (1.43 - y) * 0.028 : 0.191 + (1.15 - y) * 0.012,
	0.013 - 0.05 * Math.max(1.12 - y, 0)
];

/** A sleeve as rings from the cuff to the armhole. */
export function sleeveRings(
	kind: Kind,
	sex: Sex,
	right: boolean,
	c: SleeveCut,
	fine: Fine
): Ring[] {
	const field = body(kind, { trunk: true, arms: true }, 'arm', c.padded);
	const whole = wholeBody(kind);
	const grade = gradeName(fine);
	const side = right ? 1 : -1;
	const { lean } = armhole(sex);
	const sides = SIDES[grade];
	const map: FoldName = right ? 'sleeveA' : 'sleeveB';
	const angles = rounds(sides);
	const { to } = c;
	// What ends right below the armhole needs no more than that.
	const round = fine === 'closest' && c.padded ? 'padded' : grade;
	const turns = fine === true && c.from > 1.3 ? [0] : TURNS[round];
	const rows: { o: V3; up: V3; y: number; seam: number }[] = [
		...(to ? [] : turns).map((t) => {
			const a = lean * (1 - t);
			const way: V3 = [Math.cos(a), Math.sin(a), 0];
			const [mx, mz] = middle(PIT.y);
			const far = 0.052 + (mx - PIT.x - 0.052) * t;
			return {
				o: [PIT.x + way[0] * far, PIT.y + way[1] * far, mz] as V3,
				up: way,
				...{ y: PIT.y + 0.1 * (1 - t), seam: 1 - t }
			};
		}),
		...[...(to ? [to] : []), ...LOWER[grade].filter((y) => y > c.from + 0.02), c.from].map((y) => {
			const [mx, mz] = middle(y);
			return { o: [mx, y, mz] as V3, up: [1, 0, 0] as V3, y, seam: 0 };
		})
	];
	let above: number[] | null = null;
	let high = 9;
	const rings = rows.map(({ o, up, y, seam }): Ring => {
		// The angle goes round from the back over the inside to the front, as everywhere here.
		const ways = angles.map((a): V3 => {
			const out = Math.sin(a);
			return [out * up[0], out * up[1], -Math.cos(a)];
		});
		const own = ways.map((way, i) => {
			const inner = Math.max(-Math.sin(angles[i]!), 0);
			const most = seam ? 0.056 + 0.05 * (1 - inner) : 0.085;
			const ease =
				c.top +
				(c.ease - c.top) * soft(1.42, 1.27, y) +
				c.flare * soft(c.from + 0.07, c.from, y) +
				(fine === 'closest' ? 0 : (fine ? 0.002 : 0.008) * soft(1.42, 1.34, y));
			let far = Math.min(field.reach(o, way, most) + ease * (1 - 0.7 * inner * seam), most + ease);
			// It hangs from what is above it, on the outside more than where it touches the trunk.
			if (above && !seam) far = Math.max(far, above[i]! - c.hang * (high - y));
			return far;
		});
		if (seam < 1) above = own;
		high = y;
		const points = ways.map((way, i): V3 => {
			const fold =
				fine === 'closest' && c.folds
					? c.folds * heightAt(map, angles[i]!, y) * soft(1.4, 1.34, y) * (1 - seam)
					: 0;
			const far = own[i]! + fold;
			return [o[0] + way[0] * far, o[1] + way[1] * far, o[2] + way[2] * far];
		});
		return { points };
	});
	const done = finished(rings.reverse(), side, sex, field, whole);
	const under: [number, number] =
		grade === 'plain' ? [0.016, 0.007] : c.padded ? [0.007, 0.0085] : [0.007, 0.0025];
	return to ? done : tucked(done, side, lean, under, grade === 'plain', c.from > 1.2);
}

/**
 * The sleeve goes on a little under the cloth of the shoulder, so that nobody looks between them.
 * Under a pad it lies deeper: an arm that hangs lifts it, and it would come up through the shoulder.
 */
function tucked(
	rings: Ring[],
	side: number,
	lean: number,
	[far, deep]: readonly [number, number],
	isPlain: boolean,
	isShort: boolean
): Ring[] {
	const top = rings[rings.length - 1]!;
	const into: V3 = [side * 0.13, 1.4, 0.012];
	const points = top.points.map(([x, y, z], i): V3 => {
		const [nx, ny, nz] = top.normals![i]!;
		return [
			x - side * Math.sin(lean) * far - nx * deep,
			y + Math.cos(lean) * far - ny * deep,
			z - nz * deep
		];
	});
	const under = { ...top, points };
	if (!isPlain) return [...rings, under];
	// A long sleeve ends deep enough in it; into a short one one looks from the front.
	if (!isShort) return [...rings.slice(0, -1), under];
	// Few corners never quite meet, so further off a sleeve is shut inside the shoulder.
	const shut: Ring = {
		...top,
		points: points.map((): V3 => into),
		holds: points.map((): Hold => [side > 0 ? B.upperR : B.upperL, B.chest, 0.5])
	};
	return [...rings.slice(0, -1), under, shut];
}

/** Normals, shade and bones for rings made on the right side; the left ones are their mirror. */
function finished(rings: Ring[], side: number, sex: Sex, field: Hulled, whole: Hulled): Ring[] {
	const n = rings[0]!.points.length;
	return rings.map((ring, r) => {
		const [low, high] = [rings[Math.max(r - 1, 0)]!, rings[Math.min(r + 1, rings.length - 1)]!];
		const normals = ring.points.map((p, i): V3 => {
			const [a, b] = [ring.points[(i + 1) % n]!, ring.points[(i + n - 1) % n]!];
			const [c, d] = [high.points[i]!, low.points[i]!];
			const [ax, ay, az] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
			const [bx, by, bz] = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
			const own = unit([ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]);
			const melt = soft(1.33, 1.4, p[1]);
			if (!melt) return own;
			const f = field.out(p);
			return unit([0, 1, 2].map((k) => own[k]! + (f[k]! - own[k]!) * melt) as unknown as V3);
		});
		const flip = <T extends readonly number[]>(v: T) => [v[0]! * side, v[1]!, v[2]!] as V3;
		const holds = ring.points.map((p): Hold => {
			if (p[1] < 1.3) return armHold(flip(p));
			const share = 1 - (1 - shareOf(sex, p)) * soft(1.3, 1.36, p[1]);
			return [side > 0 ? B.upperR : B.upperL, B.chest, 1 - share];
		});
		const done: Ring = {
			points: ring.points.map(flip),
			normals: normals.map(flip),
			holds,
			shades: ring.points.map((p, i) => whole.open(p, normals[i]!))
		};
		if (side > 0) return done;
		// Mirrored rings run the other way round.
		const back = <T>(list: T[]) => list.map((_, i) => list[(n - i) % n]!);
		return {
			points: back(done.points),
			normals: back(done.normals!),
			holds: back(done.holds!),
			shades: back(done.shades!)
		};
	});
}

/**
 * With a hem that is turned in; at the top of the arm a narrow one, for there cloth moves in itself.
 * A few steps off a short sleeve is shut around the arm, so that nobody looks into it from below.
 */
export const lined = (rings: Ring[], fine: Fine, thick = 0.003): Ring[] => {
	const low = rings[0]!.points[0]![1];
	if (!fine) return rings;
	if (fine === true && low > 1.2) return [hem(rings[0]!, 0.021, 0.02, true)[0]!, ...rings];
	const deep = low > 1.32 ? 0.007 : low > 1.27 ? 0.011 : fine === true ? 0.022 : 0.03;
	const [edge, inner] = hem(rings[0]!, fine === true ? 0.006 : thick, deep, true);
	return [inner!, ...(fine === true ? [] : [edge!]), ...rings];
};
