// The long stand's own outline over the street: a dozen blades of dark concrete that rise behind its
// wall to a sharp corner above the roof and run out over it to nothing at the front edge.
import { at } from '../plan/edge';
import type { Wall } from '../plan/ground';
import { standOf } from '../plan/places';
import { ROOFS } from '../plan/things';
import type { Form, V3 } from './form';

const roof = ROOFS.find((r) => r.stand === 'long')!;
const { edge } = standOf('long');
/** Inner and outer face of the foot behind the wall, the highest corner, where the blade ends. */
const [IN, OUT, HIGH, TIP] = [roof.back + 0.08, roof.back + 1.95, 13.9, roof.front + 1.1];
/** Half the thickness at the foot and at the tip. */
const [FOOT, EDGE] = [0.26, 0.14];

/** Where they stand along the stand: between them the stair towers have their place. */
const FINS: readonly number[] = Array.from(
	{ length: Math.floor((roof.to - 4.5) / roof.beam.every) + 1 },
	(_, i) => 4.5 + i * roof.beam.every
);

const cover = (d: number) =>
	roof.thick +
	roof.low.front +
	((roof.low.back - roof.low.front) * (d - roof.front)) / (roof.back - roof.front);
const ridge = (d: number) => HIGH + ((cover(TIP) + 0.12 - HIGH) * (OUT - d)) / (OUT - TIP);

export function fins(f: Form): void {
	f.of('wall', 0x9a9d9f, 0.9);
	for (const s of FINS) {
		const p = (side: number, d: number, y: number): V3 => {
			const half = d >= IN ? FOOT : EDGE + ((FOOT - EDGE) * (d - TIP)) / (IN - TIP);
			const q = at(edge, s + side * half, d);
			return [q.x, y, q.z];
		};
		for (const side of [-1, 1]) {
			f.both(p(side, IN, 0), p(side, OUT, 0), p(side, OUT, HIGH), p(side, IN, ridge(IN)));
			f.both(
				p(side, TIP, cover(TIP)),
				p(side, IN, cover(IN)),
				p(side, IN, ridge(IN)),
				p(side, TIP, ridge(TIP))
			);
		}
		f.both(p(-1, OUT, 0), p(1, OUT, 0), p(1, OUT, HIGH), p(-1, OUT, HIGH));
		f.both(p(-1, IN, 0), p(1, IN, 0), p(1, IN, cover(IN)), p(-1, IN, cover(IN)));
		f.both(p(-1, TIP, ridge(TIP)), p(1, TIP, ridge(TIP)), p(1, OUT, HIGH), p(-1, OUT, HIGH));
		f.both(
			p(-1, TIP, cover(TIP)),
			p(1, TIP, cover(TIP)),
			p(1, TIP, ridge(TIP)),
			p(-1, TIP, ridge(TIP))
		);
	}
}

/** Their feet, for whoever walks behind the stand. */
export const feet = (): Wall[] =>
	FINS.map((s) => {
		const [a, b] = [at(edge, s, IN), at(edge, s, OUT)];
		const how = { low: 0, high: HIGH, thick: FOOT * 2, kind: 'wall' as const, name: 'fin' };
		return { from: [a.x, a.z], to: [b.x, b.z], ...how };
	});
