// Where two rounds of people lead the same way through one narrow place. They are planned so that
// nobody meets there, but whoever has waited for a tram comes at another time than planned, so in
// these places people keep their distance to those of the other round as well (wait.ts).
import type { Ways } from '../../people/loops';
import type { Squares } from './crossings';

/** Metres between the middles of two lanes below which nobody can stand beside somebody. */
const BESIDE = 0.54;
/** So far somebody's shoulder is from a place of the other lane, which lie a stride apart. */
const REACH = 0.75;
/** Metres by which two lanes may differ in length before they are told anew. */
const DRIFT = 0.15;
/** The least that two directions have in common that are the same. */
const SAME = 0.8;

/** A stretch of a round that begins at `from` and is `far` metres long. Whoever is there on the
 * `other` round is `more` metres further on their own. */
export type Strip = { from: number; far: number; other: number; more: number };

type Open = Strip & { last: number };

/** All strips, looked up by the round, seen from both of the two: what one of them knows of the
 * other has to be the same, or each might wait for the other. `near` leaves out what lies away from
 * any crossing. */
export function* strips(
	{ at, loops }: Ways,
	squares: Squares,
	near: (loop: number, metres: number) => boolean
): Generator<void, Strip[][]> {
	const out: Strip[][] = loops.map(() => []);
	for (const [l, { start, count, step }] of loops.entries()) {
		let open: Open[] = [];
		for (let n = 0; n < count; n++) {
			if (!near(l, n * step)) continue;
			const i = (start + n) * 4;
			const [x, z, heading] = [at[i]!, at[i + 2]!, at[i + 3]!];
			const [fx, fz] = [Math.sin(heading), -Math.cos(heading)];
			open = open.filter(({ last }) => last >= n - 2);
			for (const j of squares.around(x, z, REACH)) {
				const { loop: other, at: metres } = squares.on(j, { x, z });
				if (other <= l) continue;
				const [dx, dz, its] = [at[j * 4]! - x, at[j * 4 + 2]! - z, at[j * 4 + 3]!];
				const along = dx * fx + dz * fz;
				if (Math.abs(along) > step / 2 || Math.abs(dx * fz - dz * fx) > BESIDE) continue;
				if (Math.sin(its) * fx - Math.cos(its) * fz < SAME) continue;
				const more = metres - along - n * step;
				const own = open.find((o) => o.other === other && Math.abs(o.more - more) < DRIFT);
				// Up to the next place they lie together still.
				if (own) [own.far, own.last] = [(n + 1) * step - own.from, n];
				else {
					const made = { from: n * step, far: step, other, more, last: n };
					open.push(made);
					out[l]!.push(made);
				}
			}
		}
		if (l % 4 === 3) yield;
	}
	const seen = out.map((own) =>
		own.map(({ from, far, other, more }) => ({ from, far, other, more }))
	);
	out.forEach((own, l) => {
		for (const { from, far, other, more } of own)
			seen[other]!.push({ from: from + more, far, other: l, more: -more });
	});
	return seen;
}
