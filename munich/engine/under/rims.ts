// What stands round the stairs down to a station and lets nobody through: the granite walls on
// three sides and the post with the letters. Told from the same openings and the same measures the
// walls are drawn from (entrances.ts, mouths.ts), for the walker's space.
import type { Pt } from '../../city/geo';
import { type Body, box, post } from '../body';
import { type Solids, solidsOf as lotOf } from '../move/solids';

/** Height and thickness of the wall round the stairs, how far it reaches into the ground, and the
 * post: how high, how thick, and metres to the side of the top step and before it. */
export const [WALL, THICK, FOOT, POST] = [1.02, 0.2, 0.5, 3.5];
const [ROUND, ASIDE, ON] = [0.045, 0.42, 0.3];

/** An opening in the pavement: the top step lies between corners 0 and 1, the foot between 3, 2. */
export type Rim = { ring: readonly Pt[]; y: number; down: Pt; top: Pt };

/** Where the post stands: just outside the wall, right of whoever goes down. */
export function postOf({ ring, down: [dx, dz], top }: Rim): Pt {
	const tr = ring[1]!;
	const side = (tr[0] - top[0]) * -dz + (tr[1] - top[1]) * dx > 0 ? 1 : -1;
	return [tr[0] - dz * side * ASIDE + dx * ON, tr[1] + dx * side * ASIDE + dz * ON];
}

export function bodiesOf(rims: readonly Rim[]): Body[] {
	return rims.flatMap((rim) => {
		const { ring, y } = rim;
		const [tl, tr, br, bl] = ring as [Pt, Pt, Pt, Pt];
		// The wall's thickness lies outside the opening, whichever way round the corners run.
		const middle: Pt = [(tl[0] + br[0]) / 2, (tl[1] + br[1]) / 2];
		const walls = (
			[
				[tr, br],
				[br, bl],
				[bl, tl]
			] as const
		).map(([a, b]) => {
			const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
			const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
			const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
			const out = (x - middle[0]) * uz - (z - middle[1]) * ux > 0 ? 1 : -1;
			const off = (out * THICK) / 2;
			return box(
				'wall',
				[x + uz * off, y, z - ux * off],
				[long / 2, THICK / 2, WALL + 0.1],
				Math.atan2(uz, ux)
			);
		});
		return [...walls, post('sign', ...at(postOf(rim), y), ROUND, POST)];
	});
}
const at = ([x, z]: Pt, y: number): [number, number, number] => [x, y, z];

export const solidsOf = (rims: readonly Rim[]): Solids => lotOf(bodiesOf(rims));
