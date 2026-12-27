// The hair that shows under a hat: it starts at the rim and grows from there, instead of a whole
// head of hair of which most would lie inside the hat.
import type { Fine } from '../models/paint';
import { MARKS } from '../models/paint';
import type { Shape, V3 } from '../models/shape';
import { unit } from '../models/shape';
import { chance } from '../random';
import type { Cut } from './hair-cuts';
import { hangs, mix, path, plus, soft, STRAND, strip, told } from './hair-grow';
import type { Skull } from './hair-scalp';

export const toward = (round: number, up: number): V3 => [
	Math.sin(round) * Math.cos(up),
	Math.sin(up),
	-Math.cos(round) * Math.cos(up)
];
/** Pressed down by the hat, and short: to the edge of the hair above ear and nape. */
const SHORT: Cut = {
	...{ flow: 'ahead', top: 0.03, side: 0.024, nape: 0.016, high: 0.004, beside: 0.005 },
	...{ rise: 0.15, wild: 0.4, tufts: 110, wide: 0.011, steps: 3 }
};
/** Or long: it falls out of the hat on to shoulders and back. */
const LONG: Cut = {
	...{ flow: 'parted', part: 0, top: 0.4, side: 0.4, nape: 0.4, to: 1.43, high: 0.008 },
	...{ beside: 0.013, wild: 0.15, curl: 0.002, wave: 0.15, tufts: 118, wide: 0.015, steps: 5 }
};
export type Under = 'short' | 'long';

/** The lowest place at one side of the head where hair still grows. */
function edgeAt(skull: Skull, round: number, from: number): number {
	let up = from;
	while (up > -1.1 && skull.field(toward(round, up - 0.03)) > 0.52) up -= 0.03;
	return up;
}

/** Behind the tufts a closed curtain, so that nobody looks through at the coat's collar. */
function curtain(s: Shape, skull: Skull, rim: (round: number) => number, fine: Fine): void {
	const [many, steps] = fine === 'closest' ? [22, 6] : fine ? [12, 4] : [9, 2];
	const mark = (STRAND.own + STRAND.under + STRAND.width + STRAND.id) / MARKS;
	const plain: Cut = { ...LONG, wild: 0, curl: 0, to: 1.5 };
	const grid = Array.from({ length: many + 1 }, (_, i) => {
		const round = mix(1.12, Math.PI * 2 - 1.12, i / many);
		const way = toward(round, rim(round > Math.PI ? round - Math.PI * 2 : round) + 0.05);
		const side = Math.min(i, many - i) * (fine ? 0.6 : 1);
		return path(plain, skull, { way, id: 0, depth: 0.35, wide: 0, inside: 0.02 }, steps).map(
			({ p, n }, k) => {
				const out = unit(plus(n, unit([p[0], 0, p[2]]), 0.5));
				const full = Math.min(side, (steps - k) * 0.5, 1);
				const own = { paint: s.paint, hold: hangs(p), mark, shade: 0.6 };
				return { p, n: out, ...own, told: told([0, -1, 0], out, 0, full) };
			}
		);
	});
	for (let i = 0; i < many; i++)
		for (let k = 0; k < steps; k++) {
			const [a, b] = [grid[i]!, grid[i + 1]!];
			s.corners.push(a[k]!, b[k]!, b[k + 1]!, a[k]!, b[k + 1]!, a[k + 1]!);
		}
}

/** `rim` says at which angle over ear height the hat ends at every side of the head. */
export function hairUnder(
	s: Shape,
	skull: Skull,
	rim: (round: number) => number,
	kind: Under,
	fine: Fine
): void {
	const cut = kind === 'short' ? SHORT : LONG;
	const steps = fine === 'closest' ? cut.steps : kind === 'short' ? 2 : 4;
	const many = Math.round(cut.tufts * (fine === 'closest' ? 1 : 0.3));
	const wider = fine === 'closest' ? 1 : 1.95;
	if (kind === 'long') curtain(s, skull, rim, fine);
	// From far off the curtain and the painted scalp are hair enough.
	if (!fine) return;
	for (let i = 0; i < many; i++) {
		const r = (salt: number) => chance(i + 2300, salt);
		// From temple to temple round the back.
		const round = mix(0.98, Math.PI, r(1)) * (i % 2 ? 1 : -1);
		const high = rim(round) + 0.05;
		if (skull.field(toward(round, high)) < 0.52) continue;
		const low = edgeAt(skull, round, high);
		const up = kind === 'short' ? mix(high, low, ((i >> 1) % 3) * 0.3 + 0.2 * r(2)) : high;
		const way = toward(round, up);
		const depth = 0.45 + 0.5 * r(3);
		const root = {
			way,
			id: (i * 5 + 11) % 400,
			depth,
			wide: cut.wide * wider * (0.75 + 0.5 * r(4)),
			inside: 0.03
		};
		const light = soft(0.05, 0.9, depth);
		strip(
			s,
			path(cut, skull, root, steps),
			root,
			(r(5) - 0.5) * 0.6,
			(v) => light * (0.6 + 0.4 * soft(0, 0.3, v))
		);
	}
}
