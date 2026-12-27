// Haus der Kunst, 1937: a long low temple of pale limestone beside the Eisbach, a hall of columns
// along the street and another towards the park. The outline is the map's, which calls the whole
// house 8.5 metres high; columns and heights here are by eye. The broad stair in front of it was
// taken away in 1971, so only a few steps are left.
import type { Clay } from '../../landmarks/kit/clay';
import { lathe, box, cap, cornice, ledge, moulding } from '../../landmarks/kit/shapes';
import { DARK, dim, PANES, skin } from '../../landmarks/kit/skins';
import { wall } from '../../landmarks/kit/openings';
import type { Model } from '../../landmarks/models/model';
import { FLAT_ROOF, house, ringOf, steps, walls } from './kit';

const LIME = skin('ashlar', 0xc4beb0);
const SMOOTH = skin('plain', 0xcbc5b5);
const FOOT = -2.5;
/** Pavement of the hall of columns, and the columns' height above it. */
const [FLOOR, COLUMN] = [0.7, 11.8];
const ROOF = FLOOR + COLUMN + 3.6;

/** A plain drum without base or flutes, only a plate on top, as Troost had them. */
function pillar(c: Clay, x: number, z: number): void {
	c.at(x, FLOOR, z, 0, () => {
		const r = 0.88;
		lathe(
			c,
			[
				[r * 1.04, 0],
				[r, 1],
				[r * 0.9, COLUMN - 0.7],
				[r * 1.02, COLUMN - 0.5]
			],
			SMOOTH,
			{ sides: c.detail ? 24 : 8 }
		);
		box(c, [0, COLUMN - 0.5, 0], [2.1, 0.5, 2.1], SMOOTH);
	});
}

/** One long hall of columns between two solid corners; z grows out towards the street. */
function hall(c: Clay, x0: number, x1: number, back: number, front: number, n: number): void {
	const w = x1 - x0;
	const depth = front - back;
	c.at(x0, 0, back, 0, () => {
		box(c, [w / 2, FOOT, depth / 2], [w, FLOOR - FOOT, depth], SMOOTH);
		const doors = [0.42, 0.46, 0.5, 0.54, 0.58].map((t) => ({
			x: w * t,
			y: FLOOR,
			w: 2.4,
			h: 5.2,
			head: 'flat' as const
		}));
		wall(c, [0, FLOOR, w, ROOF - 1], doors, dim(LIME, 0.94), {
			glass: PANES,
			lights: 2,
			bars: [0.7],
			frame: DARK
		});
		for (let i = 0; i < n; i++) pillar(c, 1.6 + (i * (w - 3.2)) / (n - 1), depth - 1.5);
		// Beam, blank frieze and a plate that hangs over; the ceiling is in the shade of its beams.
		const top = FLOOR + COLUMN;
		box(c, [w / 2, top, depth - 1.45], [w, 3, 2.6], LIME, 'up');
		box(c, [w / 2, top + 3, depth / 2], [w + 0.9, 0.6, depth + 0.9], SMOOTH, 'n');
		c.flat(
			[
				[0, top + 0.9, 0],
				[w, top + 0.9, 0],
				[w, top + 0.9, depth - 2.7],
				[0, top + 0.9, depth - 2.7]
			],
			dim(SMOOTH, 0.55)
		);
		// Between ceiling and roof the hall is solid at both its ends.
		for (const x of [w, 0]) {
			const [p, q] = x ? [depth - 2.7, 0] : [0, depth - 2.7];
			c.along([x, p], [x, q], top, (l) => wall(c, [0, 0.9, l, 3], [], LIME));
		}
		c.at(0, FLOOR, depth, 0, () => {
			for (let i = 0; i < 3; i++)
				box(
					c,
					[w / 2, -(i + 1) * 0.17 - 2, i * 0.18 - 0.4],
					[w, 2.17, 0.8 + i * 0.36],
					SMOOTH,
					'n down'
				);
		});
	});
}

export const kunst: Model = {
	name: 'Haus der Kunst',
	at: [779, -747],
	reach: 88,
	make(c, ground) {
		const y = ground(779, -725);
		c.flood = { ground: y, reach: 22, level: 0.85 };
		c.at(779, y, -741, Math.atan2(0.283, 0.959), () => {
			hall(c, -56.4, 50.8, 21.4, 27.6, 22);
			c.at(-2, 0, -5.8, Math.PI, () => hall(c, -53, 53, 27.8, 33, 22));
			for (const [x0, x1] of [
				[-66, -56.4],
				[50.8, 61]
			] as const) {
				house(c, [x0, -33.8, x1, 22.2], FOOT, ROOF, { stone: LIME, trim: SMOOTH });
			}
			house(c, [-80, -23.8, -66, 12.4], FOOT, ROOF - 3.2, { stone: LIME, trim: SMOOTH });
			house(c, [61, -23.4, 76.2, 12.4], FOOT, ROOF - 3.2, { stone: LIME, trim: SMOOTH });
			cap(c, ringOf([-56.4, -33.6, 50.8, 21.4]), ROOF - 0.4, FLAT_ROOF);
			// The great hall in the middle looks over the roofs with a band of glass.
			const upper = ringOf([-26, -20, 21, 9]);
			walls(c, upper, [ROOF - 1, ROOF + 3.6], { stone: LIME });
			moulding(c, upper, ROOF + 3, cornice(0.4, 0.6), SMOOTH);
			cap(c, upper, ROOF + 3.6, dim(PANES, 0.5));
			moulding(c, ringOf([-66, -33.8, 61, 22]), 0.2, ledge(0.2, 0.6), SMOOTH);
			steps(c, ringOf([-80, -23.8, -66, 12.4]), 0, 1, SMOOTH);
		});
	}
};
