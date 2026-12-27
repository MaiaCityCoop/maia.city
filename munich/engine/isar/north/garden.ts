// The beer garden in front of the Muffathalle: tables and benches on the trodden gravel between the
// trunks, as the garden round the Chinese Tower has them, and whoever sits there.
import { chance } from '../../people/random';
import { someone } from '../../people/crowd';
import { Furniture } from '../../places/garden/furniture';
import { seatsAt, type TableSet } from '../../places/garden/plan';
import { type Guest, LAWN } from '../folk/cast';
import type { Walk } from './opened';
import { GARDEN, toRing } from './plan';
import { rootsOf } from './ways';

/** The rows run along the hall. */
const TURN = 0.41;
const [LONG, WIDE] = [3.1, 2.7];
/** Half of what one table takes with its benches. */
const HALF = [1.15, 0.95] as const;

export function tablesIn({ trunks }: Pick<Walk, 'trunks'>): TableSet[] {
	const out: TableSet[] = [];
	const [c, s] = [Math.cos(TURN), Math.sin(TURN)];
	for (let j = 0; j < 12; j++)
		for (let i = 0; i < 12; i++) {
			// A way for the trays is left after every third table.
			const [u, v] = [i * LONG + Math.floor(i / 3) * 1.1 - 6, j * WIDE - 2];
			const seed = 700 + j * 20 + i;
			const x = GARDEN[0]![0] + c * u - s * v + (chance(seed, 1) - 0.5) * 0.3;
			const z = GARDEN[0]![1] + s * u + c * v + (chance(seed, 2) - 0.5) * 0.3;
			const corners = [-1, 1].flatMap((a) =>
				[-1, 1].map((b) => {
					const [p, q] = [a * HALF[0], b * HALF[1]];
					return toRing(GARDEN, x + c * p - s * q, z + s * p + c * q);
				})
			);
			if (Math.max(...corners) > -0.3) continue;
			const near = [...trunks.near(x, z)];
			if (near.some((t) => Math.hypot(t.x - x, t.z - z) < rootsOf(t.tall) + 1.3)) continue;
			const turn = TURN + (chance(seed, 3) - 0.5) * 0.08;
			out.push({ x, z, turn, rank: 0.05 + 0.9 * chance(seed, 4), seed });
		}
	return out;
}

/** The tables, drawn by the garden's own code. */
export const tables = (walk: Walk): Furniture => new Furniture(tablesIn(walk), walk.land.at);

export const drinkers = (walk: Walk): Guest[] =>
	seatsAt(tablesIn(walk)).map(({ x, z, heading, rank, seed }) => ({
		person: someone(seed, {
			...{ x, z, heading, rank, seated: true },
			...{ doing: 'sit', place: LAWN }
		})
	}));
