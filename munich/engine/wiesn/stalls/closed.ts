// What stands behind the tents and has walls all round: nobody walks through a lorry. Awnings,
// parasols and the open stalls stop nobody. The walker learns of them when the fair is built, for
// finding the places of all five thousand takes more than a second.
import type { HeightAt } from '../../../city/height';
import { box } from '../../body';
import { type Solids, solidsOf } from '../../move/solids';
import { toCity, TURN } from '../site';
import { backyards, SIZE } from './yards';

/** How tall each closed kind is, by its number in yards.ts: small tent, container, caravan, kitchen
 * and lorry. */
const TALL: Partial<Record<number, number>> = { 0: 3.5, 1: 3.1, 2: 3.1, 3: 4, 7: 3.8 };

export const closed = () => backyards().filter(({ kind }) => TALL[kind] !== undefined);

export const shedsOn = (height: HeightAt): Solids =>
	solidsOf(
		closed().map(({ a, b, turn, kind, long, wide }) => {
			const [half, deep] = SIZE[kind]!;
			const [x, z] = toCity(a, b);
			const size = [half * long, deep * wide, TALL[kind]!] as const;
			return box('shed', [x, height(x, z), z], size, turn + TURN + Math.PI / 2);
		})
	);
