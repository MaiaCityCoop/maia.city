// The hair that shows under a hat: it starts at the rim and grows from there, instead of a whole
// head of hair of which most would lie inside the hat.
import type { Fine } from '../models/paint';
import type { Shape, V3 } from '../models/shape';
import { chance } from '../random';
import { combOf, strandAt } from './hair-comb';
import type { Cut } from './hair-cuts';
import { gradeFor } from './hair-ground';
import { FIELD, groundShare, mix, path, soft, strip } from './hair-grow';
import type { Lock } from './hair-locks';
import type { Skull } from './hair-scalp';
import { sheet } from './hair-sheet';
import { toward, under } from './hair-volume';

export { toward } from './hair-volume';

/** Pressed down by the hat, and short: to the edge of the hair above ear and nape. */
const SHORT: Cut = {
	...{ flow: 'ahead', top: 0.03, side: 0.024, nape: 0.016, high: 0.004, beside: 0.005 },
	...{ rise: 0.15, wild: 0.4, tufts: 64, wide: 0.022, steps: 3 }
};
/** Or long: it falls out of the hat on to shoulders and back. */
const LONG: Cut = {
	...{ flow: 'parted', part: 0, top: 0.4, side: 0.4, nape: 0.4, to: 1.43, high: 0.008 },
	...{ beside: 0.013, wild: 0.15, curl: 0.002, wave: 0.15, tufts: 76, wide: 0.03, steps: 6 }
};
export type Under = 'short' | 'long';
/** At which angle over ear height a hat ends at every side of the head. */
type Rim = (round: number) => number;

/** The lowest place at one side of the head where hair still grows. */
function edgeAt(skull: Skull, round: number, from: number): number {
	let up = from;
	while (up > -1.1 && skull.field(toward(round, up - 0.03)) > 0.52) up -= 0.03;
	return up;
}

/** Where under the rim the strand of each turn of the comb comes out; none does over the face. */
function comesOut(cut: Cut, skull: Skull, rim: Rim): (turn: number) => V3 | undefined {
	const found = Array.from({ length: 181 }, (_, i) => {
		const round = Math.PI * (0.32 + (i / 180) * 0.68);
		const way = toward(round, rim(round) + 0.05);
		return { way, turn: strandAt(combOf(cut), skull.over(way), 1)[0] };
	});
	return (turn) => {
		const wanted = Math.abs(turn);
		const near = found.reduce((a, b) =>
			Math.abs(b.turn - wanted) < Math.abs(a.turn - wanted) ? b : a
		);
		if (Math.abs(near.turn - wanted) > 0.012) return undefined;
		return [near.way[0] * (Math.sign(turn) || 1), near.way[1], near.way[2]];
	};
}

/** Short hair goes on under the hat as closed ground, or its tufts would be spots on a bald nape. */
function ground(s: Shape, skull: Skull, rim: Rim, fine: Fine): void {
	const grade = gradeFor(SHORT, fine);
	const rows = fine === 'closest' ? 4 : 3;
	under(
		s,
		SHORT,
		skull,
		{ ...grade, rows, sides: fine === 'closest' ? 24 : 12 },
		{
			inside: (way, on) => {
				const up = Math.asin(way[1]);
				const field = (skull.field(way) - 0.5) * FIELD;
				// Before the ears the skin has it painted.
				return up > rim(Math.atan2(way[0], -way[2])) + (fine === 'closest' ? 0.08 : 0.03) ||
					on[2] < -0.02
					? -1
					: field;
			},
			closed: () => 1,
			// A brim throws shade on what comes out below it.
			light: (way) =>
				mix(0.55, 1, soft(0, 0.34, rim(Math.atan2(way[0], -way[2])) - Math.asin(way[1])))
		}
	);
}

export function hairUnder(s: Shape, skull: Skull, rim: Rim, kind: Under, fine: Fine): void {
	const cut = kind === 'short' ? SHORT : LONG;
	const steps = fine === 'closest' ? cut.steps : 5;
	const many = Math.round(cut.tufts * (fine === 'closest' ? 1 : 0.13));
	const wider = fine === 'closest' ? 1 : 1.35;
	const grade = gradeFor(cut, fine);
	if (kind === 'long') sheet(s, cut, skull, grade, fine, comesOut(cut, skull, rim));
	else if (fine) ground(s, skull, rim, fine);
	// From far off the curtain, the ground and the painted scalp are hair enough.
	if (!fine || (kind === 'short' && fine !== 'closest')) return;
	for (let i = 0; i < many; i++) {
		const r = (salt: number) => chance(i + 2300, salt);
		// From temple to temple round the back.
		const round = mix(0.98, Math.PI, r(1)) * (i % 2 ? 1 : -1);
		const high = rim(round) + 0.05;
		if (skull.field(toward(round, high)) < 0.52) continue;
		const low = edgeAt(skull, round, high);
		// How far below the brim it begins, out of its shade.
		const down = kind === 'short' ? ((i >> 1) % 3) * 0.3 + 0.2 * r(2) : 0;
		const up = mix(high, low, down);
		const way = toward(round, up);
		const depth = 0.45 + 0.5 * r(3);
		const root = {
			way,
			id: (i * 5 + 11) % 400,
			depth,
			wide: cut.wide * wider * (0.75 + 0.5 * r(4)),
			inside: 0.03,
			lock: (kind === 'short' ? (i % 4 ? 'wisps' : 'shortC') : i % 3 ? 'long' : 'loose') as Lock
		};
		const light = mix(0.86, 1, depth);
		strip(
			s,
			path(cut, skull, root, steps, kind === 'short' ? groundShare(cut, 0) : undefined),
			root,
			(r(5) - 0.5) * 0.6,
			(v) => light * mix(0.62, 1, Math.min(down * 1.6 + soft(0, 0.4, v), 1))
		);
	}
}
