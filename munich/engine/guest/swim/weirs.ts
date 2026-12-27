// The weirs a swimmer must never reach, and what keeps them away: a rope with buoys across the river
// some way above each, as before every real one. A rope leads to the bank at both of its ends. The
// crests are where the baked river falls (bake/water/profile.ts and the map's own lines).
import type { Pt } from '../../../city/geo';
import { waterAt } from '../../water/surface';

export type Weir = {
	name: string;
	/** Both ends of the crest. */
	from: Pt;
	to: Pt;
	/** Metres from the crest up the river to the rope. */
	rope: number;
	/** Where a rope is tied that closes the whole river, above a weir that lies along its bank. */
	tied?: readonly [Pt, Pt];
};

export const WEIRS: readonly Weir[] = [
	{ name: 'Corneliuswehr', from: [316, 991], to: [362, 1057], rope: 20 },
	{
		...{ name: 'Wehr am Wehrsteg', from: [889, 421], to: [959, 295], rope: 12 },
		tied: [
			[825, 431],
			[870, 456]
		]
	},
	{ name: 'Praterwehr', from: [1052, 73], to: [1086, 99], rope: 26 },
	{ name: 'the fall of the Schwabinger Bach', from: [897, -887], to: [922, -889], rope: 9 },
	{
		...{ name: 'the weir of the Eisbach', from: [2242, -2418], to: [2251, -2433], rope: 11 },
		tied: [
			[2225.5, -2420.5],
			[2231, -2409.5]
		]
	},
	{ name: 'the lower weir of the Eisbach', from: [2279, -2480], to: [2296, -2481], rope: 11 },
	{ name: 'the fall of the Entenbach', from: [1087, -1887], to: [1094, -1893], rope: 5 },
	// Both brooks come three metres lower into the lake's own land, which begins here.
	{ name: 'the Schwabinger Bach at the lake', from: [1208, -2420], to: [1223, -2414], rope: 31 },
	{ name: 'the brook that feeds the lake', from: [1509, -2032], to: [1519, -2032], rope: 8 },
	{ name: 'the fall at the Praterinsel', from: [1283, 50], to: [1277, 71], rope: 8 },
	{ name: 'the fall of the mill stream', from: [1157, 242], to: [1170, 237], rope: 7 }
];

/** Metres below a crest in which the water rolls back and holds whoever is in it. */
export const ROLLS = 6;
/** Metres in which a bank is looked for from the end of a crest. */
const BEYOND = 60;

export type Rope = {
	weir: Weir;
	/** Its two ends at the banks, and the way up the river, square to it. */
	a: Pt;
	b: Pt;
	up: Pt;
	long: number;
	/** How far below the rope the water still holds a body: a negative number of metres. */
	holds: number;
};

const wet = (x: number, z: number): boolean => (waterAt(x, z, 0)?.depth ?? 0) > 0.12;

/** The rope over a weir, laid from bank to bank; null where no water lies above it. */
export function ropeOf(weir: Weir): Rope | null {
	const [one, two] = weir.tied ?? tiedAt(weir) ?? [];
	if (!one || !two) return null;
	const [dx, dz] = [two[0] - one[0], two[1] - one[1]];
	const long = Math.hypot(dx, dz);
	if (long < 2) return null;
	const above = (p: Pt, up: Pt) => (p[0] - one[0]) * up[0] + (p[1] - one[1]) * up[1];
	// Square to the rope itself, which need not run beside the crest.
	const way: Pt = [-dz / long, dx / long];
	const crest: Pt = [(weir.from[0] + weir.to[0]) / 2, (weir.from[1] + weir.to[1]) / 2];
	const up: Pt = above(crest, way) < 0 ? way : [-way[0], -way[1]];
	const holds = Math.min(above(weir.from, up), above(weir.to, up)) - ROLLS;
	return { weir, a: one, b: two, up, long, holds };
}

/** Both ends of a rope beside the crest, at the banks; null where no water lies above it. */
function tiedAt(weir: Weir): readonly [Pt, Pt] | null {
	const [[ax, az], [bx, bz]] = [weir.from, weir.to];
	const long = Math.hypot(bx - ax, bz - az);
	const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
	const mid: Pt = [(ax + bx) / 2, (az + bz) / 2];
	const level = (side: number, far: number) => {
		let sum = 0;
		let n = 0;
		for (let s = -0.4; s <= 0.4; s += 0.1) {
			const x = mid[0] + ux * s * long - uz * side * far;
			const z = mid[1] + uz * s * long + ux * side * far;
			const w = waterAt(x, z, 0);
			if (!w) continue;
			sum += w.level;
			n++;
		}
		return n ? sum / n : Number.NaN;
	};
	const [left, right] = [level(1, 5), level(-1, 5)];
	if (Number.isNaN(left) && Number.isNaN(right)) return null;
	const side = Number.isNaN(right) || left > right ? 1 : -1;
	const up: Pt = [-uz * side, ux * side];
	const end = (way: number) => anchor(mid, [ux * way, uz * way], up, long / 2, weir.rope);
	return [end(-1), end(1)];
}

/** Where one end of a rope is tied: at the bank nearest to the end of the crest, up the river. */
function anchor(mid: Pt, out: Pt, up: Pt, half: number, far: number): Pt {
	let s = half;
	const at = (): Pt => [mid[0] + out[0] * s + up[0] * far, mid[1] + out[1] * s + up[1] * far];
	while (s > 0 && !wet(...at())) s -= 0.25;
	const from = at();
	if (s < half) return from;
	let best: Pt = from;
	let least: number = BEYOND;
	for (let i = 0; i < 24; i++) {
		const [dx, dz] = [Math.sin((i / 12) * Math.PI), Math.cos((i / 12) * Math.PI)];
		if (dx * out[0] + dz * out[1] < 0.1 || dx * up[0] + dz * up[1] < -0.35) continue;
		let d = 0;
		while (d < least && wet(from[0] + dx * (d + 0.25), from[1] + dz * (d + 0.25))) d += 0.25;
		if (d >= least) continue;
		least = d;
		best = [from[0] + dx * d, from[1] + dz * d];
	}
	return best;
}

/** Metres along a rope from its end `a`, and metres above it: negative is towards the weir. */
export function besideRope(rope: Rope, x: number, z: number): [along: number, above: number] {
	const [dx, dz] = [x - rope.a[0], z - rope.a[1]];
	const [ux, uz] = [(rope.b[0] - rope.a[0]) / rope.long, (rope.b[1] - rope.a[1]) / rope.long];
	return [dx * ux + dz * uz, dx * rope.up[0] + dz * rope.up[1]];
}

/** Metres by which the river pulls the middle of a rope down towards the weir. */
export const sag = ({ long }: Rope, along: number): number => {
	const s = Math.min(Math.max(along / long, 0), 1);
	return 4 * s * (1 - s) * Math.min(long * 0.035, 1.7);
};

/** The rope behind which a place lies: there one is between the buoys and the rolling water. */
export function behindRope(ropes: readonly Rope[], x: number, z: number): Rope | null {
	for (const rope of ropes) {
		const [along, above] = besideRope(rope, x, z);
		const behind = above + sag(rope, along) < 0 && above > rope.holds;
		if (behind && along > -3 && along < rope.long + 3) return rope;
	}
	return null;
}
