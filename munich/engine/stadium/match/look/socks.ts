// Stockings to below the knee with a guard under them, wrapped round the same leg as everything
// else people wear (people/models/grow).
import { legOf, trunkOf } from '../../../people/models/grow/anatomy';
import { Field, soft } from '../../../people/models/grow/field';
import { legHold } from '../../../people/models/grow/holds';
import { heights, hem, wrap } from '../../../people/models/grow/wrap';
import { type Fine, PAINT } from '../../../people/models/paint';
import { Shape } from '../../../people/models/shape';
import { wholeField } from '../../../people/models/trunk';

const ROWS = [0.05, 0.09, 0.12, 0.16, 0.21, 0.26, 0.31, 0.35, 0.39, 0.425, 0.44];

export function socks(fine: Fine): Shape {
	const s = new Shape().with(PAINT.shirt);
	const field = new Field([...legOf('man'), ...trunkOf('man').slice(0, 6)]);
	const close = fine === 'closest';
	for (const side of [-1, 1]) {
		const rings = wrap({
			field,
			whole: wholeField('man'),
			rows: heights(ROWS, 0.05, 0.445, close ? 1 : fine ? 2 : 4),
			sides: close ? 18 : fine ? 10 : 6,
			axis: (y) => [side * 0.09, 0.01 * soft(0.3, 0.08, y)],
			// The guard is a flat shell on the shin.
			ease: (y, front) =>
				0.0045 + 0.0075 * soft(0.86, 0.96, front) * soft(0.1, 0.15, y) * soft(0.4, 0.34, y),
			most: () => 0.15,
			hold: legHold,
			melts: 0.86
		});
		s.loft([...rings, hem(rings.at(-1)!, 0.004, 0.012, false)[0]!]);
	}
	return s;
}
