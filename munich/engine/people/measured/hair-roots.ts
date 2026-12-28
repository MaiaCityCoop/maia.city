// Where the cards of a cut grow, how broad and how deep each lies, and which painted lock it shows:
// full ones below, thinner ones with more loose hairs over them, single hairs over all.
import { unit, type V3 } from '../models/shape';
import { chance } from '../random';
import type { Cut } from './hair-cuts';
import { FIELD, IDS, longAt, mix, napeOf, path, type Root, soft } from './hair-grow';
import type { Lock } from './hair-locks';
import { HEART, type Skull } from './hair-scalp';
import { toward } from './hair-volume';

/** The locks of a kind of hair, from the fullest that lie below to the thinnest that lie on top. */
const PILES: Record<string, readonly Lock[]> = {
	short: ['short', 'shortB', 'short', 'shortC'],
	long: ['long', 'longB', 'long', 'loose', 'looseB'],
	wave: ['wave', 'long', 'waveB', 'wave', 'looseB'],
	waved: ['wave', 'waveB'],
	// Over the forehead: ends of every length side by side, or a fringe would be a row of teeth.
	front: ['longB', 'loose', 'longB', 'looseB'],
	curl: ['curl', 'curlB', 'curl', 'curlB'],
	tight: ['tight', 'tightB', 'tight', 'tightB']
};
const pileOf = (cut: Cut): readonly Lock[] => {
	if (cut.rings) return PILES[cut.wide > 0.018 ? 'curl' : 'tight']!;
	if (cut.waves) return PILES[cut.to ? 'wave' : 'waved']!;
	return PILES[cut.to || cut.tie ? 'long' : 'short']!;
};
const lockAt = (cut: Cut, depth: number, i: number, front = false): Lock => {
	const pile = front && !cut.rings && !cut.waves && !cut.to ? PILES.front! : pileOf(cut);
	const at = ((depth - 0.4) / 0.6) * pile.length + 1.2 * (chance(i, 41) - 0.5);
	return pile[Math.min(Math.max(Math.floor(at), 0), pile.length - 1)]!;
};

const isShort = (cut: Cut) => !cut.rings && !cut.to && !cut.tie;

/** Along the upper rim of an ear. */
const overEar = ([x, y, z]: V3) => Math.abs(x) > 0.06 && y < 1.686 && Math.abs(z - 0.004) < 0.034;

/** Where hair is short, and along its lower rim, loose hairs lie on the ground instead of locks. */
const thinAt = (cut: Cut, long: number, inside: number) =>
	isShort(cut) && (long < 0.024 || inside < 0.012);

/** Where tufts grow: evenly strewn over the scalp, each with a depth and a breadth of its own. */
function roots(cut: Cut, skull: Skull): Root[] {
	const out: Root[] = [];
	const all = Math.round(cut.tufts / 0.43);
	for (let i = 0; i < all; i++) {
		const y = 1 - ((i + 0.5) / all) * 2;
		const flat = Math.sqrt(1 - y * y);
		const a = i * 2.399963;
		const r = (salt: number) => chance(i + 1, salt) - 0.5;
		const way = unit([
			Math.sin(a) * flat + r(11) * 0.09,
			y + r(12) * 0.09,
			Math.cos(a) * flat + r(13) * 0.09
		]);
		const inside = (skull.field(way) - 0.5) * FIELD;
		if (inside < 0.003) continue;
		const on = skull.over(way);
		// Below the skull the way out ends inside the neck. The crown of long hair is one closed sheet:
		// cards that began there would show their square ends.
		if (on[1] < 1.582 || (cut.to && on[1] > 1.742)) continue;
		const long = longAt(cut, on, skull.outside(on, false).n[1]);
		// Clipped hair is all ground: a card on it would be a scale. Nape and ears have a row of their own.
		if (long < 0.01 || (isShort(cut) && ((inside < 0.014 && napeOf(on) > 0.3) || overEar(on))))
			continue;
		const at = chance(i + 1, 14);
		const depth = at < 0.42 ? 0.5 + 0.22 * chance(i, 15) : 0.72 + 0.17 * chance(i, 15);
		// The outermost are few and thin, those at the edge short and fine.
		const own = (1.6 - 0.9 * depth) * (0.75 + 0.5 * chance(i + 1, 16));
		out.push({
			way,
			id: i % IDS,
			depth,
			inside,
			lock: thinAt(cut, long, inside)
				? i % 3
					? 'wisps'
					: 'shortC'
				: lockAt(cut, depth, i, on[2] < -0.02),
			wide: cut.wide * own * mix(0.7, 1, soft(0, 0.03, inside))
		});
	}
	return out;
}

/** Down the nape fine short ones lie side by side, or broad ones would end there as teeth. */
function napeRoots(cut: Cut, skull: Skull): Root[] {
	if (!isShort(cut)) return [];
	return Array.from({ length: 44 }, (_, i) => {
		const r = (salt: number) => chance(i + 3100, salt);
		const round = Math.PI + (((i * 17) % 44) / 43 - 0.5) * 1.5 + 0.05 * (r(1) - 0.5);
		const wanted = 0.5 + (0.003 + 0.013 * r(2)) / FIELD;
		let up = -0.3;
		while (up > -1.2 && skull.field(toward(round, up)) > wanted) up -= 0.012;
		const way = toward(round, up);
		return {
			...{ way, id: (i * 23 + 1) % IDS, depth: 0.45 + 0.4 * r(3), lock: 'wisps' as const },
			...{ inside: (skull.field(way) - 0.5) * FIELD, wide: 0.009 + 0.006 * r(4) }
		};
		// Where no line of hair was found it would grow out of the neck.
	}).filter(({ inside }) => inside > 0.002 && inside < 0.019);
}

/** Along the forehead and the temples hair grows close, in fine tufts. */
function edgeRoots(cut: Cut, skull: Skull): Root[] {
	const out: Root[] = [];
	const many = Math.round(cut.tufts * (cut.to ? 0.5 : 0.2) + 8);
	for (let i = 0; i < many; i++) {
		const r = (salt: number) => chance(i + 1200, salt);
		let round = ((i + r(1)) / many - 0.5) * 2.7;
		let up = 1.2;
		const wanted = 0.5 + (0.003 + 0.016 * r(2)) / FIELD;
		if (cut.to && i % 2) {
			// At the temples that line runs down, so there they are strewn by their height.
			up = mix(0.02, cut.fringe ? 0.4 : 0.72, r(5));
			const side = i % 4 > 1 ? 1 : -1;
			round = 0.3 * side;
			while (Math.abs(round) < 1.6 && skull.field(toward(round, up)) < wanted)
				round += 0.012 * side;
		} else while (up > -0.2 && skull.field(toward(round, up)) > wanted) up -= 0.012;
		const way = toward(round, up);
		const inside = (skull.field(way) - 0.5) * FIELD;
		if (cut.to && skull.over(way)[1] > 1.735) continue;
		out.push({
			way,
			id: (i * 7 + 3) % IDS,
			depth: 0.5 + 0.4 * r(3),
			inside,
			lock: cut.rings ? lockAt(cut, 0.8, i) : cut.to ? 'looseB' : i % 2 ? 'wisps' : 'looseB',
			wide: cut.wide * (cut.to || cut.tie ? 0.26 + 0.26 * r(4) : 0.45 + 0.4 * r(4))
		});
	}
	return out;
}

/** Both sides of a parting, so that it is a line of skin and not a bare strip. */
function partRoots(cut: Cut): Root[] {
	// From there long hair hangs as one closed sheet (hair-sheet.ts).
	if (cut.part === undefined || cut.to) return [];
	const many = 32;
	return Array.from({ length: many }, (_, i) => {
		const r = (salt: number) => chance(i + 1500, salt);
		const x = cut.part! + (i % 2 ? 1 : -1) * (0.0012 + 0.003 * r(1) + (i % 6 > 3 ? 0.008 : 0));
		const z = mix(-0.074, 0.086, (i + r(2)) / many);
		return {
			way: unit([x, 0.1 - 1.6 * z * z, z - HEART[2]]),
			...{ id: (i * 11 + 5) % IDS, depth: 0.55 + 0.35 * r(3), inside: 0.03 },
			...{ lock: 'short' as const, wide: cut.wide * (0.5 + 0.26 * r(4)) }
		};
	});
}

/** A fringe is a row of its own, side by side from temple to temple. */
function fringeRoots(cut: Cut): Root[] {
	if (!cut.fringe || !cut.to) return [];
	return Array.from({ length: 34 }, (_, i) => {
		const r = (salt: number) => chance(i + 1900, salt);
		return {
			way: toward((((i * 13) % 34) / 33 - 0.5) * 1.7 + 0.05 * (r(1) - 0.5), mix(0.78, 1.02, r(2))),
			id: (i * 17 + 9) % IDS,
			depth: 0.5 + 0.4 * r(3),
			inside: 0.03,
			lock: i % 3 ? 'longB' : 'loose',
			wide: cut.wide * (0.7 + 0.35 * r(4))
		};
	});
}

/** Before the ears short hair goes on for two fingers, close to the skin, and over them to their rim. */
function burnRoots(cut: Cut): Root[] {
	if (cut.to || cut.tie) return [];
	return Array.from({ length: 48 }, (_, i) => {
		const r = (salt: number) => chance(i + 1700, salt);
		const over = i % 4 > 1;
		const [y, z] = over
			? [mix(1.682, 1.7, r(1)), mix(-0.022, 0.036, r(2))]
			: [mix(1.668, 1.7, r(1)), mix(-0.03, -0.01, r(2))];
		const way = unit([i % 2 ? 0.07 : -0.07, y - HEART[1], z - HEART[2]]);
		return {
			...{ way, id: (i * 13 + 7) % IDS, depth: 0.3, inside: over ? 0.008 : 0 },
			...{
				lock: cut.rings ? lockAt(cut, 0.8, i) : ('wisps' as const),
				wide: (over ? 0.014 : 0.008) + 0.005 * r(3)
			}
		};
	});
}

/** Single hairs that stand off the others: from near by they are what makes an outline soft. */
function freeRoots(cut: Cut, skull: Skull): Root[] {
	if (Math.max(cut.top, cut.side) < 0.05) return [];
	return Array.from({ length: 14 }, (_, i) => {
		const r = (salt: number) => chance(i + 2700, salt);
		const way = toward((r(1) - 0.5) * 6.28, mix(0.15, 1.45, r(2)));
		return {
			...{ way, id: (i * 19 + 3) % IDS, inside: (skull.field(way) - 0.5) * FIELD },
			...{ depth: 0.95 + 0.2 * r(3), lock: 'single' as const, wide: 0.03, free: true }
		};
	}).filter(({ inside }) => inside > 0.03);
}

/**
 * What grows along the forehead under a fringe would run across it to the side; and hair that is
 * kept behind the ears does not come down over the forehead on its way there.
 */
function crosses(cut: Cut, skull: Skull, root: Root): boolean {
	if (cut.tucked)
		return path(cut, skull, root, 8).some(
			({ p }) => p[2] < -0.05 && p[1] > 1.68 && skull.above(p) < 0.47
		);
	if (!cut.fringe) return false;
	const [x, y, z] = skull.over(root.way);
	return z < -0.03 && y <= 1.716 && Math.abs(x) < 0.056;
}

/** All of them, in the order in which a grade with less to spend leaves some out. */
export function rootsOf(cut: Cut, skull: Skull, fills: number): Root[] {
	const fringe = [...fringeRoots(cut), ...burnRoots(cut)];
	const lines = [...edgeRoots(cut, skull), ...napeRoots(cut, skull), ...partRoots(cut)];
	// From afar one does not see where single cards begin.
	const seen = lines.filter((_, i) => !fills || (i % 4 === 0 && !cut.rings));
	const free = fills ? [] : freeRoots(cut, skull);
	const all = [...roots(cut, skull), ...seen, ...fringe, ...free];
	return all
		.filter((root) => !crosses(cut, skull, root))
		.map((root) => ({
			...root,
			// Curls stay sunk in it, or each would be a ring of its own.
			depth: cut.rings ? root.depth * (1 - 0.6 * fills) : mix(root.depth, 0.95, fills * 0.6)
		}));
}
